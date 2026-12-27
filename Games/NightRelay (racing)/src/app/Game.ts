import * as THREE from 'three'
import type { GameEvent } from '../core/events.ts'
import { Loop } from '../core/Loop.ts'
import { clamp, smooth } from '../core/math.ts'
import { addProblem, loadProblems, type Mark, markLive, reviewLast, type SavedRace, saveRace, takeRace } from '../core/Report.ts'
import { type BestTimes, loadBest, loadSettings, saveBest, saveSettings, type Settings } from '../core/Store.ts'
import { DT, TUNING } from '../data/tuning.ts'
import { AudioEngine } from '../audio/AudioEngine.ts'
import { type Action, loadLayout } from '../input/Bindings.ts'
import { Input, Recorder } from '../input/Input.ts'
import type { ControlId } from '../render/Cockpit.ts'
import { WIPER_MODES } from '../render/Glass.ts'
import { QUALITY } from '../render/Pipeline.ts'
import { type FrameInput, View } from '../render/View.ts'
import { roadGap } from '../sim/Equipment.ts'
import { idleInput, type Mode, type PlayerInput, Simulation, type SimOptions } from '../sim/Simulation.ts'
import { ROUTE, SECTOR_NAMES } from '../track/TrackGraph.ts'
import { clock, type Gadget, Ui } from '../ui/Ui.ts'

export type State = 'boot' | 'menu' | 'garage' | 'ready' | 'intro' | 'race' | 'over'
interface Hint { id: string; text: string; until: number }

export class Game {
  readonly settings: Settings = loadSettings(); readonly best: BestTimes = loadBest()
  readonly input: Input; readonly ui: Ui; readonly view: View; readonly audio: AudioEngine; readonly loop = new Loop()
  sim!: Simulation; state: State = 'boot'; paused = false
  recorder = new Recorder(); playback: number[] | null = null; private playTick = 0; opts!: SimOptions
  private events: GameEvent[] = []; private fresh: GameEvent[] = []
  private power = 0; private antenna = 0; private overT = 0; private resultsShown = false; private margin: number | null = null
  private press = { pulse: 0, decoy: 0, shield: 0, clearance: 0, slick: 0 }; private note: { t: string; k: string; until: number } | null = null; private hint: Hint | null = null; private caption = { t: '', until: 0 }; private goUntil = 0
  private clockT = 0; private last = 0; private seed = 1; private pursuit = false; private parkHold: ControlId | null = null; private attackNext = false
  private mouse = new THREE.Vector2(); private mousePx = { x: 0, y: 0 }; private ray = new THREE.Raycaster(); private flash = 0; private hovering = ''
  frames: number[] = []; private scaleT = 0; private slow = 0; private channel = new MessageChannel(); devOn = false; private fpsText = ''; private fpsT = 0; private fpsN = 0
  /** Test hook: when set, wall time is replaced by a fixed step per frame. */
  manual = false
  /** Set once the picture cannot continue. The page then only shows what to do next. */
  halted = false
  private marks: Mark[] = []; private playMarks: Mark[] = []; private fails: Record<string, number> = {}; private beat = 0; private watched = 0; private blocked = -1e9; private beats = 0

  constructor(canvas: HTMLCanvasElement, root: HTMLElement) {
    this.input = new Input(canvas, () => this.settings)
    this.audio = new AudioEngine(new URL(import.meta.env.BASE_URL, document.baseURI))
    this.ui = new Ui(root, this.settings, this.input, {
      start: m => this.begin(m), garage: () => this.garage(), menu: () => this.menu(), resume: () => this.resume(), restart: () => this.begin(this.opts.mode), changed: () => this.applySettings(),
      sound: n => { void this.audio.resume(); this.audio.play(n, 'ui') }, problems: () => { const l = loadProblems(), p = l[l.length - 1]; return { count: l.length, last: p ? `Latest: ${p.kind} at ${(p.progress / 1000).toFixed(1)} km.` : '' } }, report: () => this.report(), attack: () => { this.attackNext = true },
      assets: () => { const a = this.audio.status, m = a.music.length ? `Music files with problems: ${a.music.join('; ')}. The race runs without them.` : 'Music: Slipstream and Break Contact are loaded.'; return [m, a.effects.length ? `Missing effects: ${a.effects.join('; ')}` : 'Effects: all synthesized for this game.'] },
    })
    this.view = new View(canvas, QUALITY[this.settings.quality])
    const c = canvas
    c.addEventListener('pointermove', e => { this.mousePx = { x: e.clientX, y: e.clientY }; this.mouse.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2) })
    c.addEventListener('pointerdown', () => { void this.audio.resume(); if (this.state === 'ready') { if (this.pick() === 'start') this.ignite() } else if (this.state === 'intro') this.skipIntro(); else if (this.state === 'garage') { const p = this.pick(); if (p) { this.operate(p); this.input.look.held = false } } })
    addEventListener('pointerup', () => { this.parkHold = null })
    c.addEventListener('contextmenu', e => e.preventDefault())
    addEventListener('keydown', e => { if (this.ui.screen !== 'ready' && this.state !== 'intro') return; if (['Enter', 'Space', 'NumpadEnter'].includes(e.code) || this.settings.bindings.throttle.keys.includes(e.code)) { if (e.repeat) return; if (this.state === 'ready') this.ignite(); else if (this.state === 'intro' && e.code !== 'KeyW') this.skipIntro() } })
    addEventListener('blur', () => this.pause()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause() })
    addEventListener('resize', () => this.fit())
    c.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lostPicture() })
    addEventListener('pagehide', () => { if (this.live() || this.paused) this.heartbeat(true) })
    setInterval(() => this.watch(), 500)
    this.input.onMenuPad = b => { void this.audio.resume(); if (this.state === 'ready' && b === 0) this.ignite(); else if (this.state === 'intro' && b === 0) this.skipIntro(); else if (this.ui.screen) this.ui.pad(b) }
    this.input.onDisconnect = () => { this.pause(); this.say('Controller disconnected', 'info') }
    this.channel.port1.onmessage = () => this.tickFrame()
    void loadLayout()
  }

  async boot(): Promise<void> {
    const report = this.ui.boot(); report('Starting', 0.02)
    this.fit(); this.sim = this.parked(); await this.view.init(report); this.view.setSim(this.sim); this.applySettings()
    report('Warming the shaders', 0.85); await new Promise(r => setTimeout(r, 0)); await this.view.prewarm(this.frameInput(0, 0))
    reviewLast(); this.menu(); this.last = this.beat = this.watched = performance.now()
    const saved = takeRace(); if (saved) this.restore(saved)
    this.schedule()
  }
  private fit(): void { this.view.resize(innerWidth, innerHeight, devicePixelRatio, this.settings.renderScale) }
  private schedule(): void { if (this.manual) return; if (this.settings.uncapped && !document.hidden) this.channel.port2.postMessage(0); else requestAnimationFrame(() => this.tickFrame()) }

  private quality = ''
  applySettings(): void {
    const s = this.settings, v = this.view; saveSettings(s)
    this.audio.volumes(s)
    if (this.quality !== s.quality) { this.quality = s.quality; v.pipe.quality = QUALITY[s.quality]; v.renderer.shadowMap.enabled = v.pipe.quality.shadows; if (v.fx) v.fx.density = v.pipe.quality.particles; this.fit() }
    if (!s.autoScale) v.pipe.setScale(s.renderScale)
    if (v.cockpit) v.cockpit.glass.reduced = s.reducedRain
    if (this.sim) { const p = this.sim.player; p.reserveAssist = s.reserveAssist; Object.assign(p.v.assists, this.assists()); if (this.state === 'race' || this.state === 'intro') this.marks.push({ at: this.recorder.rows.length / 2, assists: this.assists(), reserve: s.reserveAssist }) }
  }
  private assists() { const s = this.settings; return { stability: s.stability, counterSteer: s.counterSteer, corner: s.cornerAssist, autoAero: !s.aeroManual } }

  // ---- State changes ----
  private parked(): Simulation { const sim = new Simulation({ seed: 7, difficulty: this.settings.difficulty, mode: 'practice', formation: 1e9 }); const at = (i: number, p: number, lat: number) => { const c = sim.cars[i]; c.v.place(0, p - ROUTE.start, lat, 0); c.progress = p }; at(0, 96, 1.2); at(1, 112, 4.6); at(2, 74, -2.6); sim.phase = 'racing'; for (const c of sim.cars) c.v.controls.handbrake = false; return sim }
  menu(): void {
    this.leaveRace(); markLive(null); this.sim = this.parked(); this.view.setSim(this.sim); this.view.mode = 'orbit'; this.state = 'menu'; this.power = 1; this.antenna = 0; this.input.driving = false; this.paused = false
    const b = this.best.race[this.settings.difficulty]; this.ui.race(this.hudOff()); this.ui.threat(null); this.ui.menu(b ? `Best ${clock(b)}` : 'Six cars, 8.4 km')
  }
  garage(): void { this.sim = this.parked(); this.view.setSim(this.sim); this.view.mode = 'cockpit'; this.state = 'garage'; this.power = 1; this.antenna = 1; this.input.driving = false; this.input.clear(); this.applySettings(); this.ui.garage() }
  begin(mode: Mode, over: Partial<SimOptions> = {}, replay = false): void {
    this.leaveRace(0.15); void this.audio.resume()
    const s = this.settings; this.seed = over.seed ?? (this.manual ? 1 : 1 + Math.floor(performance.now() * 7919) % 100000)
    this.opts = { seed: this.seed, difficulty: mode === 'practice' ? 'touring' : s.difficulty, mode, pacing: s.pacing, reserveAssist: s.reserveAssist, assists: this.assists(), formation: mode === 'practice' ? 1.2 : 2.4, ...over }
    this.sim = new Simulation(this.opts); this.view.setSim(this.sim); this.view.mode = 'cockpit'; this.events.length = 0; this.recorder = new Recorder(); this.playTick = 0; this.playback = null
    this.power = 0; this.antenna = 0; this.overT = 0; this.resultsShown = false; this.margin = null; this.note = this.hint = null; this.goUntil = 0; this.caption.t = ''; this.pursuit = false; this.clockT = 0; this.paused = false; this.finishAt = 0; this.marks = []; this.playMarks = []; this.fails = {}; this.hintAt = {}
    this.loop.reset(); this.input.clear(); this.input.driving = false; this.state = 'ready'; this.ui.ready(this.kit())
    if (s.skipIntro && !replay) { this.ignite(); this.skipIntro() }
  }
  /** One press: starter, needle sweep, antenna, and the field rolls. Control arrives in 2.4 seconds. */
  ignite(): void { if (this.state !== 'ready') return; this.state = 'intro'; this.ui.close(); this.input.clear(); void this.audio.resume(); this.audio.play('click', 'equipment'); this.audio.play('starter', 'engine', 1.3); this.audio.play('servo', 'equipment', 0.7, 0.4); this.audio.startScore() }
  skipIntro(): void { if (this.state === 'intro' && this.sim.phase === 'formation') { if (!this.playback) this.marks.push({ at: this.recorder.rows.length / 2, skip: true }); this.sim.formationLeft = Math.min(this.sim.formationLeft, 0.12); this.power = Math.max(this.power, 0.98) } }
  private leaveRace(fade = 0.4): void { if (this.state === 'race' || this.state === 'intro' || this.state === 'over') { this.audio.score.setPursuit(false); void this.audio.endScore(fade) } this.input.driving = false }
  pause(why = ''): void { if (this.paused || this.manual || this.halted || (this.state !== 'race' && this.state !== 'intro')) return; this.paused = true; this.input.clear(); this.input.driving = false; this.audio.suspend(); this.ui.pause(why) }
  resume(): void { if (!this.paused) return; this.paused = false; this.ui.close(); this.loop.reset(); this.input.clear(); this.input.driving = this.state === 'race'; this.last = performance.now(); void this.audio.resume() }

  // ---- Garage picking ----
  private pick(): ControlId | null {
    const v = this.view, c = v.cockpit; const cam = v.camera, inner = new THREE.PerspectiveCamera(cam.fov, cam.aspect, 0.02, 5); inner.position.copy(v.rig.offset); inner.quaternion.copy(v.rig.quat); inner.updateMatrixWorld(true); inner.updateProjectionMatrix()
    this.ray.setFromCamera(this.mouse, inner); const hit = this.ray.intersectObjects(c.pickables.map(p => p.object), false)[0]; return hit ? c.pickables.find(p => p.object === hit.object)?.id ?? null : null
  }
  private operate(id: ControlId): void {
    this.audio.play('click', 'equipment', 0.8)
    if (id === 'start') { this.power = this.power > 0.5 ? 0 : 0.01; if (this.power) { this.audio.play('starter', 'engine'); this.audio.play('servo', 'equipment', 0.6) } this.antenna = 0; return }
    if (id === 'scanner' || id === 'overdrive') { this.parkHold = id; return }
    if (id === 'aero') { this.parkHold = id; this.settings.aeroManual = !this.settings.aeroManual; this.applySettings(); this.say(this.settings.aeroManual ? 'Aero brake: manual' : 'Aero brake: automatic', 'info'); return }
    if (id === 'wiper') { this.wiper(); return }
    this.parkEdge[id as 'pulse'] = true
  }
  private parkEdge: Partial<Record<'pulse' | 'decoy' | 'shield' | 'clearance' | 'visor' | 'slick', boolean>> = {}
  private wiper(): void { const g = this.view.cockpit.glass; g.mode = WIPER_MODES[(WIPER_MODES.indexOf(g.mode) + 1) % 4]; this.say(`Wipers: ${{ auto: 'automatic', slow: 'slow', fast: 'fast', off: 'off' }[g.mode]}`, 'info'); this.audio.play('click', 'equipment', 0.7) }

  // ---- Simulation tick ----
  private tick = (): void => {
    if (this.state === 'garage' || this.state === 'menu') {
      const i = idleInput(); if (this.state === 'garage') { for (const k of ['pulse', 'decoy', 'shield', 'clearance', 'visor', 'slick'] as const) { if (this.parkEdge[k]) i[k] = true } this.parkEdge = {}; i.scan = this.parkHold === 'scanner'; i.boost = this.parkHold === 'overdrive'; i.aero = this.parkHold === 'aero'; const l = this.input; i.steer = 0; void l }
      this.sim.stepParked(i, this.attackNext); this.attackNext = false; if (this.state === 'garage') this.pressTimers(i)
    } else {
      let i: PlayerInput
      if (this.playback) { for (const m of this.playMarks) if (m.at === this.playTick) this.applyMark(m); i = Recorder.read(this.playback, this.playTick++) }
      else { const raw = this.input.sample(DT); if (this.settings.simpleDefense && raw.decoy) this.defend(raw); i = Recorder.quantize(raw) }
      if (this.state === 'race' || this.state === 'intro') this.recorder.push(i)
      this.pressTimers(i); this.sim.step(i)
      this.guard('sound', () => { this.audio.tick(DT); if (this.sim.pursuit !== this.pursuit) { this.pursuit = this.sim.pursuit; this.audio.score.setPursuit(this.pursuit) } })
    }
    this.sim.drain(this.fresh)
  }
  /** One-button defense: shield for an imminent impact, decoy otherwise. */
  private defend(i: PlayerInput): void { const p = this.sim.player, t = this.sim.threat, sh = p.shield.state === 'ready' && p.energy >= TUNING.devices.shield.cost, dc = p.decoy.state === 'ready'; i.decoy = false; if (sh && (!dc || (t && t.left < 0.6) || (p.decoysSeen[0] ?? 0) > 1)) i.shield = true; else i.decoy = true }
  private pressTimers(i: PlayerInput): void { const p = this.press; for (const k of ['pulse', 'decoy', 'shield', 'clearance', 'slick'] as const) p[k] = i[k] ? 0.17 : Math.max(0, p[k] - DT) }

  private tickFrame(): void {
    const now = performance.now(), e = Math.min(0.25, (now - this.last) / 1000), gap = now - this.beat; this.last = this.beat = now
    // The display stopped asking for frames while racing. Hold the car instead of dropping the driver back in at speed.
    if (gap > 1500 && this.live()) { this.problem(now - this.watched > 1500 || now - this.blocked < 1000 ? 'page blocked' : 'display stalled', `No frame for ${(gap / 1000).toFixed(1)} s`); this.pause(`The picture stopped for ${(gap / 1000).toFixed(1)} seconds, so the race is paused.`) }
    try { if (!this.halted) this.frame(e) } finally { this.schedule() }
  }

  // ---- Staying alive ----
  private live(): boolean { return (this.state === 'race' || this.state === 'intro') && !this.paused && !this.halted && !this.manual && !document.hidden }
  problem(kind: string, detail: string): void { const p = this.sim?.player; addProblem(kind, detail, p?.progress ?? 0, this.sim?.time ?? 0) }
  private heartbeat(closed: boolean): void { markLive({ progress: this.sim.player.progress, time: this.sim.time, frameAge: Math.round(performance.now() - this.beat), closed }) }
  private watch(): void { const now = performance.now(); if (now - this.watched > 1500) this.blocked = now; this.watched = now; if (this.live() && ++this.beats % 4 === 0) this.heartbeat(false) }
  /** One failing part is logged and skipped, so sound or overlay trouble can never stop the picture. */
  private guard(part: 'race' | 'events' | 'sound' | 'picture' | 'overlay', f: () => void): void {
    try { f(); this.fails[part] = 0 } catch (e) {
      if (this.manual) throw e
      const n = this.fails[part] = (this.fails[part] ?? 0) + 1
      if (n === 1) { console.error(e); this.problem(`${part} error`, e instanceof Error ? `${e.message} ${(e.stack ?? '').split('\n').slice(1, 4).map(l => l.trim()).join(' ')}` : String(e)) }
      if (n === 45 && (part === 'race' || part === 'picture')) this.broken()
    }
  }
  private halt(): void { this.halted = true; this.input.clear(); this.input.driving = false; this.audio.suspend(); this.ui.race(this.hudOff()); this.ui.threat(null) }
  private broken(): void {
    this.halt(); const go = (f: () => void) => () => { this.halted = false; this.fails = {}; void this.audio.resume(); f() }
    this.ui.trouble('Something went wrong', 'The race hit an error it could not recover from. The details are in the problem log under Settings, View.', [['Restart', go(() => this.begin(this.opts.mode))], ['Main menu', go(() => this.menu())]])
  }
  private racing(): boolean { return (this.state === 'race' || this.state === 'intro') && !this.playback }
  /** The driver or browser took the graphics context away. Keep the race, then rebuild from a clean page. */
  private lostPicture(): void {
    if (this.halted) return
    const kept = this.racing() && saveRace({ opts: this.opts, rows: this.recorder.rows, marks: this.marks }); this.problem('graphics context lost', kept ? 'Race saved' : `During ${this.state}`); markLive(null); this.halt()
    this.ui.trouble('The graphics card dropped the picture', kept ? 'Your race is saved. It continues, paused, from the same spot.' : 'Reload to bring it back.', [[kept ? 'Continue the race' : 'Reload the game', () => location.reload()]])
  }
  private applyMark(m: Mark): void { const p = this.sim.player; if (m.skip) this.skipIntro(); if (m.assists) Object.assign(p.v.assists, m.assists); if (m.reserve !== undefined) p.reserveAssist = m.reserve }
  /** The simulation is deterministic, so replaying the inputs lands on the exact tick where the picture was lost. */
  private restore(r: SavedRace): void {
    const n = r.rows.length / 2; this.replay(r); this.fastForward(() => this.playTick >= n, 600)
    this.playback = null; this.marks = r.marks; this.playMarks = []; this.view.pipe.cutMotion(); this.pause('Your race is back where the picture stopped.')
  }
  private report(): void {
    const g = this.view.renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'), a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ problems: loadProblems(), browser: navigator.userAgent, graphics: x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) as string : '', window: [innerWidth, innerHeight, devicePixelRatio], quality: this.settings.quality, lastRace: this.opts ? { opts: this.opts, rows: this.recorder.rows, marks: this.marks } : null })], { type: 'application/json' })); a.download = 'night-relay-report.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }

  /** Test hook: advance the race without drawing, until a condition holds. */
  fastForward(done: (s: Simulation) => boolean, max = 170): boolean { while (!done(this.sim) && this.sim.time < max && !this.sim.player.finished) { this.tick(); this.handle(this.fresh); this.fresh.length = 0; this.clockT += DT; this.power = Math.min(1, this.power + DT / 1.7); this.antenna = Math.min(1, this.antenna + DT / 1.5); if (this.state === 'intro' && this.sim.phase === 'racing') this.state = 'race' } return done(this.sim) }

  frame(elapsed: number): void {
    const t0 = performance.now(); this.input.poll()
    if (this.input.take('pause')) { if (this.paused) this.resume(); else this.pause() }
    if (this.input.take('wiper')) this.wiper()
    let simDt = 0, alpha = 1
    if (!this.paused) {
      this.clockT += elapsed
      if (this.state === 'menu') { this.view.orbit.yaw = 2.62 + Math.sin(this.clockT * 0.07) * 0.5; this.view.orbit.pitch = 0.1 + 0.03 * Math.sin(this.clockT * 0.11) }
      if (this.state === 'intro' || (this.state === 'garage' && this.power > 0)) { this.power = Math.min(1, this.power + elapsed / 1.7); this.antenna = Math.min(1, this.antenna + elapsed / 1.5) }
      if (this.state !== 'ready') { this.guard('race', () => { alpha = this.loop.advance(elapsed, this.tick) }); simDt = this.loop.steps * DT } else simDt = Math.min(elapsed, 1 / 30)
      if (this.state === 'intro' && this.sim.phase === 'racing') { this.state = 'race'; this.input.driving = true; this.goUntil = this.clockT + 0.8; this.power = Math.max(this.power, 0.99); this.audio.play('go', 'ui') }
      if (this.state === 'race' && this.sim.player.finished) this.finished()
      if (this.state === 'over') this.wrap(elapsed)
    }
    this.guard('events', () => this.handle(this.fresh))
    const run = this.state === 'menu' ? 0 : this.state === 'garage' ? 0 : this.state === 'ready' ? 0 : this.paused ? 0 : smooth(0.35, 0.6, this.power) * (this.state === 'over' ? 0.55 : 1)
    this.guard('sound', () => this.audio.frame(this.sim, elapsed, run, this.view.rainAt?.(this.sim.player.progress) ?? 0, false))
    this.flash = Math.max(0, this.flash - elapsed * 2.2)
    this.guard('picture', () => this.view.frame(this.frameInput(this.paused ? 0 : elapsed, simDt, alpha))); this.fresh.length = 0
    this.guard('overlay', () => this.overlay(elapsed)); this.autoscale(elapsed, performance.now() - t0)
    this.frames.push(elapsed * 1000); if (this.frames.length > 90000) this.frames.length = 0
  }

  frameInput(dt: number, simDt: number, alpha = 1): FrameInput {
    const s = this.settings, p = this.sim.player, garage = this.state === 'garage', look = this.input.lookState()
    return {
      sim: this.sim, alpha, dt, simDt, events: this.fresh, look, softThermal: s.softThermal, flash: s.reducedMotion ? 0 : this.flash,
      seat: { hfov: s.hfov, height: s.seatHeight, forward: s.seatForward, motion: !s.stableCamera && !s.reducedMotion, lookSpeed: s.lookSpeed },
      cockpit: { mph: s.units === 'mph', power: this.power, antenna: this.antenna, steer: garage ? 0 : clamp(p.v.steer, -1, 1) * (1 - 0.52 * smooth(16, 62, p.v.speed)), held: { scan: p.cmd.scan, boost: p.cmd.boost, ...this.press }, highContrast: s.highContrast, startPulse: this.state === 'ready', place: p.place, count: this.sim.cars.length },
    }
  }

  // ---- Events to feedback ----
  private say(t: string, k: 'good' | 'bad' | 'info', sec = 1.6): void { this.note = { t, k, until: this.clockT + sec } }
  private cap(t: string): void { if (this.settings.captions) this.caption = { t, until: this.clockT + 1.8 } }
  private hintAt: Record<string, number> = {}
  /** Shows a hint until its action has been used once. Urgent ones replace whatever is up; the rest wait a while before they repeat. */
  private teach(id: string, text: string, sec = 4, urgent = false): void {
    if (this.settings.seenHints.includes(id) || this.hint?.id === id || (!urgent && (this.hint || this.clockT < (this.hintAt[id] ?? 0)))) return
    this.hint = { id, text, until: this.clockT + sec }; this.hintAt[id] = this.clockT + sec + 12
  }
  private learned(id: string): void { if (this.hint?.id === id) this.hint = null; if (!this.settings.seenHints.includes(id)) { this.settings.seenHints.push(id); saveSettings(this.settings) } }
  private key(a: Action): string { return `<span class="key">${this.input.glyph(a)}</span>` }

  private handle(list: GameEvent[]): void {
    if (!list.length) return
    const sim = this.sim, name = (i: number) => sim.cars[i].name
    this.guard('sound', () => this.audio.events(list, sim))
    for (const e of list) {
      if (this.state !== 'garage' && this.state !== 'menu') { this.events.push(e); if (this.events.length > 6000) this.events.splice(0, 1000) }
      switch (e.type) {
        case 'ScanCompleted': if (e.car === 0) { this.say(`${name(e.target)}'s clearance recorded`, 'good', 2.2); this.learned('scan') } break
        case 'ScanInterrupted': if (e.car === 0) this.cap('Reader link breaking'); break
        case 'PassSpent': if (e.car === 0) { this.say(e.use === 'express' ? 'Express route reserved. Keep left.' : 'Lock broken. Pass spent.', 'good', 2.4); this.learned(e.use) } break
        case 'LockCommitted': if (e.target === 0) { this.cap(`${name(e.car)} is locking on`); this.teach('defend', `${this.key('decoy')} Decoy ${this.settings.simpleDefense ? '' : `or ${this.key('shield')} Shield`}`, e.duration + 0.3, true) } break
        case 'LockEnded':
          if (this.hint?.id === 'defend' && e.target === 0) this.hint = null
          if (e.target === 0) { if (e.how === 'decoy') { this.say('Decoy taken', 'good'); this.learned('defend') } else if (e.how === 'sight' || e.how === 'range' || e.how === 'angle') this.say('Lock lost. Good driving.', 'good') }
          else if (e.car === 0 && e.how !== 'hit') this.say(e.how === 'shield' ? `${name(e.target)} shielded` : `${name(e.target)} broke the lock`, 'info')
          break
        case 'AttackDeflected': if (e.car === 0) { this.say(e.perfect ? 'Perfect block, +10 charge' : 'Blocked', 'good'); this.learned('defend'); if (!this.settings.reducedMotion) this.flash = 0.05 } break
        case 'PulseHit': if (e.target === 0) { this.say(`Hit by ${name(e.car)}`, 'bad'); this.cap('Drive disrupted'); this.flash = 0.09 } else if (e.car === 0) { this.say(`${name(e.target)} slowed`, 'good'); this.learned('pulse') } break
        case 'DecoyReleased': if (e.car === 0 && !e.fooled && sim.threat) this.say('They ignored the decoy', 'bad'); break
        case 'SlickArmed': { const c = sim.cars[e.car], d = c.progress - sim.player.progress; if (d > 0 && d < 130 && (!c.route || !sim.player.route || c.route === sim.player.route)) { this.say(`${name(e.car)} is dropping oil`, 'bad', 1.5); this.cap('Oil ahead') } break }
        case 'SlickHit': if (e.target === 0) { this.say('Oil! Easy on the wheel', 'bad', 1.7); this.cap('Tires slipping') } else if (e.car === 0) { this.say(`${name(e.target)} hit your oil`, 'good', 1.8); this.learned('slick') } break
        case 'DeviceRejected': if (e.car === 0) this.say(e.reason, 'bad', 1.1); break
        case 'CleanPass': if (e.car === 0) this.say('Clean pass, +8 charge', 'good'); break
        case 'OverdriveOn': if (e.car === 0) this.learned('boost'); break
        case 'Recovered': if (e.car === 0) { this.say('Back on the road', 'info'); this.learned('recover'); this.view.pipe.cutMotion() } break
        case 'VisorToggled': if (e.car === 0) this.cap(e.on ? 'Thermal visor up' : 'Thermal visor down'); break
        case 'CarFinished': if (e.car !== 0 && this.sim.player.finished && this.sim.player.place === 1 && this.margin === null) { this.margin = e.time - this.sim.player.finishTime; this.ui.updateMargin(`${this.margin.toFixed(3)} s`) } break
        default: break
      }
    }
  }

  private kit(): { key: string; name: string; what: string }[] {
    const k = (a: Action) => this.key(a), trial = this.opts.mode === 'trial'
    const all = [{ key: k('overdrive'), name: 'Boost', what: 'Hold for extra power' }, { key: k('pulse'), name: 'Pulse', what: 'Slows the car in your bracket' }, { key: k('slick'), name: 'Oil slick', what: 'Catches a car close behind' }, { key: k('decoy'), name: 'Decoy', what: 'Breaks a lock on you' }, { key: k('shield'), name: 'Shield', what: 'Blocks one hit' }, { key: k('scan'), name: 'Scan', what: 'Hold beside a rival to copy a pass' }, { key: k('clearance'), name: 'Pass', what: 'Opens the express road, or breaks a lock' }, { key: k('visor'), name: 'Visor', what: 'Shows heat through spray' }]
    return trial ? all.filter(q => /Boost|Pass|Visor/.test(q.name)) : all
  }
  /** State for the on-screen list. `hot` means pressing it now would do something useful. */
  private gadgets(): Gadget[] {
    const s = this.sim, p = s.player, D = TUNING.devices, race = this.opts.mode !== 'trial', t = !!s.threat, live = s.phase === 'racing' && !p.finished
    const row = (id: Action, name: string, d: { state: string; t: number; total: number }, cost: number, hot: boolean): Gadget => {
      const cd = d.state === 'cooldown', low = !cd && d.state !== 'active' && p.energy < cost
      return { id, key: this.input.glyph(id), name, state: d.state === 'active' ? 'on' : cd ? 'wait' : low ? 'low' : 'ready', fill: cd ? 1 - d.t / Math.max(0.1, d.total) : low ? p.energy / cost : 1, info: cd ? `${Math.ceil(d.t)} s` : low ? 'low' : d.state === 'active' ? 'on' : '', hot: live && hot && !cd && !low && d.state !== 'active' }
    }
    const behind = s.cars.some(c => { if (c === p || c.finished) return false; const g = roadGap(p, c); return g < -7 && -g / Math.max(15, c.v.fwdSpeed) < 2 && Math.abs(c.v.loc.lat - p.v.loc.lat) < 2 })
    const act = s.equipment.clearanceAction(p), out = [row('overdrive', 'Boost', p.overdrive, 5, p.energy > 85 && Math.abs(p.v.frame.kappa) < 0.0008 && p.v.speed > 35 && !t && p.overdrive.state !== 'active')]
    if (race) out.push(row('pulse', 'Pulse', p.pulse, D.pulse.cost, !s.truce && p.targetValid && p.targetHold > D.pulse.acquire), row('slick', 'Oil slick', p.slick, D.slick.cost, !s.truce && behind), row('decoy', 'Decoy', p.decoy, D.decoy.cost, t), row('shield', 'Shield', p.shield, D.shield.cost, t))
    if (race) out.push({ id: 'scan', key: this.input.glyph('scan'), name: 'Scan', state: p.evidence ? 'off' : p.scanner.state === 'acquiring' ? 'on' : 'ready', fill: p.evidence ? 0 : p.scanner.t / D.scanner.holdTime, info: p.evidence ? 'done' : '', hot: live && !p.evidence && p.scanValid })
    out.push({ id: 'clearance', key: this.input.glyph('clearance'), name: 'Pass', state: p.pass ? 'ready' : 'off', fill: p.pass ? 1 : 0, info: p.pass ? '' : p.reserved ? 'set' : p.passUse ? 'used' : 'none', hot: live && act !== 'none' }, row('visor', 'Visor', p.visor, 6, false))
    return out
  }

  /** Hints appear only when the opportunity is real and stop once the driver has done it. */
  private hints(): void {
    if (this.state !== 'race' || this.paused) return
    const s = this.sim, p = s.player, t = s.time; if (this.hint && this.clockT > this.hint.until) this.hint = null
    if (t < 5) this.teach('drive', `${this.key('throttle')} Accelerate ${this.input.device === 'pad' ? '' : `${this.key('left')}${this.key('right')} Steer`}`, 4)
    if (t > 5 && this.hint?.id === 'drive') this.learned('drive')
    if (!p.evidence && p.scanValid && p.scanner.state !== 'acquiring' && t > 2) this.teach('scan', `Hold ${this.key('scan')} beside ${s.cars[Math.max(0, p.scanTarget)].name} to copy the clearance`, 5)
    if (s.equipment.clearanceAction(p) === 'express') this.teach('express', `${this.key('clearance')} Spend the pass on the express road`, 7, true)
    if (t > 12 && p.energy > 70 && Math.abs(p.v.frame.kappa) < 0.0008 && p.v.speed > 40 && !s.threat) this.teach('boost', `Hold ${this.key('overdrive')} Overdrive`, 4)
    if (t > 20 && !s.truce && p.targetValid && p.targetHold > 0.6 && p.energy > 60 && p.targetRange < 40) this.teach('pulse', `${this.key('pulse')} Slow ${s.cars[p.target].name} down`, 4)
    if (t > 16 && !s.truce && p.slick.state === 'ready' && p.energy > 45 && !s.threat) { const b = s.cars.find(c => { const g = roadGap(p, c); return c !== p && g < -9 && g > -60 && Math.abs(c.v.loc.lat - p.v.loc.lat) < 1.5 }); if (b) this.teach('slick', `${this.key('slick')} Drop oil in front of ${b.name}`, 4) }
    if (p.v.speed < 2 && t > 6 && p.stuck > 1) this.teach('recover', `Hold ${this.key('recover')} to rejoin`, 4, true)
  }

  // ---- Finish ----
  private finishAt = 0
  private finished(): void {
    this.state = 'over'; markLive(null); this.overT = 0; this.input.driving = false; this.hint = null
    this.audio.score.setPursuit(false); this.finishAt = this.sim.player.finishTime; void this.audio.endScore(1.2)
    const p = this.sim.player, m = this.opts.mode, b = this.best; this.isBest = false
    if (!this.playback) {
      if (m === 'race') { const o = b.race[this.opts.difficulty]; if (!o || this.finishAt < o) { b.race[this.opts.difficulty] = this.finishAt; this.isBest = true } }
      if (m === 'trial') { const k = p.route === 'up' ? 'up' : 'low', o = b.trial[k]; if (!o || this.finishAt < o) { b.trial[k] = this.finishAt; this.isBest = true } }
      if (m !== 'practice') p.splits.forEach((s, i) => { const d = s - (p.splits[i - 1] ?? 0); if (!b.sectors[i] || d < b.sectors[i]) b.sectors[i] = d }); saveBest(b)
    }
  }
  private isBest = false
  private wrap(dt: number): void {
    this.overT += dt; if (this.overT < 1.7 || this.resultsShown) return
    this.resultsShown = true
    const s = this.sim, p = s.player, m = this.opts.mode, order = s.cars.filter(c => c.finished).sort((a, b) => a.finishTime - b.finishTime); let margin = 'Waiting for the next car'
    if (p.place > 1) margin = `${(p.finishTime - order[0].finishTime).toFixed(3)} s`; else if (order[1]) { this.margin = order[1].finishTime - p.finishTime; margin = `${this.margin.toFixed(3)} s` }
    const sec = p.splits.map((q, i) => q - (p.splits[i - 1] ?? 0)); let bi = -1, gain = 1e9; sec.forEach((q, i) => { const ref = REF[i] ?? q, g = q / ref; if (g < gain) { gain = g; bi = i } })
    const clean = p.contacts === 0 && p.barrierHits === 0 && p.recoveries === 0
    const best = m === 'race' ? this.best.race[this.opts.difficulty] ?? p.finishTime : m === 'trial' ? this.best.trial[p.route === 'up' ? 'up' : 'low'] : p.finishTime
    this.ui.results({ mode: m, place: p.place, count: s.cars.length, time: p.finishTime, margin, best, isBest: this.isBest, sector: bi >= 0 && m !== 'practice' ? { name: SECTOR_NAMES[bi], time: sec[bi] } : null, defenses: p.defenses, oiled: p.slicksLanded, overtakes: p.overtakes, contacts: p.contacts, walls: p.barrierHits, recoveries: p.recoveries, medals: { victory: p.place === 1, contract: p.evidence && p.place <= 3, clean, evidence: p.evidence } })
  }

  // ---- Overlay ----
  private hudOff() { return { on: false, pos: '', time: '', ahead: '', behind: '', hint: '', note: null, go: '', caption: '', recover: 0, fps: this.fpsText } }
  private overlay(dt: number): void {
    this.hints(); this.fpsT += dt; this.fpsN++
    if (this.fpsT > 0.5) { this.fpsText = this.settings.showFps ? `${Math.round(this.fpsN / this.fpsT)} fps · ${Math.round(this.view.pipe.scale * 100)}%` : ''; this.fpsT = 0; this.fpsN = 0 }
    if (this.note && this.clockT > this.note.until) this.note = null; if (this.caption.t && this.clockT > this.caption.until) this.caption.t = ''
    if (this.state === 'garage') {
      const id = this.pick(); const p = id && !this.input.look.held ? this.view.cockpit.pickables.find(q => q.id === id) : null; if (id !== this.hovering) { this.hovering = id ?? ''; document.body.style.cursor = id ? 'pointer' : '' }
      const map: Partial<Record<ControlId, Action>> = { decoy: 'decoy', pulse: 'pulse', shield: 'shield', scanner: 'scan', overdrive: 'overdrive', clearance: 'clearance', visor: 'visor', wiper: 'wiper', aero: 'aero', slick: 'slick' }
      this.ui.tip(p ? { ...this.mousePx, label: p.label, key: map[p.id] ? this.input.glyph(map[p.id]!) : '' } : null)
      this.ui.race({ ...this.hudOff(), on: true, note: this.note }); this.ui.rack(0, null); this.threatMark(); return
    }
    if (this.hovering) { this.hovering = ''; document.body.style.cursor = ''; this.ui.tip(null) }
    if (this.state === 'menu' || this.state === 'boot') { this.ui.race(this.hudOff()); this.ui.threat(null); return }
    if (this.state === 'ready') { this.ui.race({ ...this.hudOff(), on: true, hint: `<span class="key">${this.input.device === 'pad' ? 'A' : 'Enter'}</span> Press the starter` }); this.ui.rack(0, null); this.ui.threat(null); return }
    const s = this.sim, p = s.player, race = this.opts.mode === 'race', i = s.order.indexOf(0), gap = (o: number | undefined, sign: string) => { if (o === undefined) return ''; const c = s.cars[o], m = Math.abs(Number.isNaN(roadGap(p, c)) ? c.progress - p.progress : roadGap(p, c)); return `<i>${sign}</i><span>${c.name}</span><span>${(m / Math.max(12, p.v.speed)).toFixed(1)} s</span>` }
    const off = this.paused || (this.state === 'over' && this.resultsShown)
    this.ui.race({
      on: !off, pos: race ? `${p.place}<small>of ${s.cars.length}</small>` : this.opts.mode === 'trial' ? 'Time trial' : 'Practice', time: s.phase === 'formation' ? '0:00.0' : clock(p.finished ? p.finishTime : s.time).slice(0, p.finished ? undefined : -2),
      ahead: race && !p.finished ? gap(s.order[i - 1], '▲') : '', behind: race && !p.finished ? gap(s.order[i + 1], '▼') : '', hint: this.hint?.text ?? '', note: this.note, go: this.state === 'over' ? 'Finish' : this.clockT < this.goUntil ? 'Go' : '', caption: this.caption.t, recover: p.recoverHold, fps: this.fpsText,
    })
    this.ui.rack(p.energy, this.settings.gadgetList && !p.finished ? this.gadgets() : null)
    if (off) this.ui.threat(null); else this.threatMark()
    if (this.devOn) this.devPanel()
  }
  private threatMark(): void { const t = this.sim.threat; this.ui.threat(t ? { bearing: t.bearing, left: t.left, duration: t.duration, name: this.sim.cars[t.car].name } : null) }

  /** Resolution follows measured load. Physics rate and AI timing are never touched. */
  private autoscale(dt: number, cpu: number): void {
    const s = this.settings, p = this.view.pipe; if (!s.autoScale || this.manual || this.paused) return
    this.slow += ((dt > 0.0205 && cpu < 14 ? 1 : 0) - this.slow) * 0.03; this.scaleT += dt; if (this.scaleT < 0.75) return
    this.scaleT = 0
    if (this.slow > 0.35 && p.scale > 0.55) p.setScale(Math.max(0.55, p.scale - 0.06)); else if (this.slow < 0.04 && p.scale < s.renderScale) p.setScale(Math.min(s.renderScale, p.scale + 0.02))
  }

  private devPanel(): void {
    const s = this.sim, p = s.player, g = this.view.pipe.timer, i = this.view.renderer.info
    this.ui.dev([`tick ${s.tick} steps ${this.loop.steps} dropped ${this.loop.dropped.toFixed(2)} s seed ${this.seed}`, `p ${p.progress.toFixed(0)} edge ${p.v.loc.edge} lat ${p.v.loc.lat.toFixed(2)} v ${p.v.speed.toFixed(1)} beta ${p.v.slipBeta.toFixed(3)} skid ${p.v.skid.toFixed(2)} draft ${p.v.draft.toFixed(2)}`, `gpu ${Object.entries(g.ms).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(' | ')}`, `calls ${i.render.calls} tris ${(i.render.triangles / 1e6).toFixed(2)}M score ${this.audio.score.state} pursuit ${s.pursuit}`, ...s.cars.slice(1).map((c, k) => `${c.name.padEnd(5)} P${c.place} ${(c.progress - p.progress).toFixed(0).padStart(5)} m ${(c.v.speed * 3.6).toFixed(0)} km/h e${c.energy.toFixed(0)} ${s.drivers[k + 1]?.plan}${s.drivers[k + 1]!.ease < 1 ? ' [pace assist]' : ''}${s.drivers[k + 1]!.push > 0.02 ? ` push ${s.drivers[k + 1]!.push.toFixed(2)}` : ''}${s.drivers[k + 1]!.striking ? ' [move]' : ''}${s.drivers[k + 1]?.wantsPlayer ? ' [hunting]' : ''}`)].join('\n'))
  }
  /** Replays a recorded run. The same build, seed and rows reproduce it tick for tick. */
  replay(r: { opts: SimOptions; rows: number[]; marks?: Mark[] }): void { this.begin(r.opts.mode, r.opts, true); this.playback = r.rows; this.playMarks = r.marks ?? []; this.ignite() }
  enableDev(): void {
    this.view.pipe.timer.enabled = true
    addEventListener('keydown', e => {
      if (e.code === 'Backquote') { this.devOn = !this.devOn; if (!this.devOn) this.ui.dev('') }
      if (e.code === 'F2') { e.preventDefault(); const v = this.view; if (v.mode === 'free') v.mode = 'cockpit'; else { v.free.pos.copy(v.camera.position); v.mode = 'free' } }
      if (e.code === 'F4') { e.preventDefault(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ opts: this.opts, rows: this.recorder.rows, marks: this.marks })], { type: 'application/json' })); a.download = `night-relay-${this.seed}.json`; a.click() }
      if (e.code === 'F6') { e.preventDefault(); const f = document.createElement('input'); f.type = 'file'; f.accept = 'application/json'; f.onchange = () => { void f.files?.[0]?.text().then(t => { const r = JSON.parse(t) as SavedRace & { lastRace?: SavedRace }; this.replay(r.lastRace ?? r) }) }; f.click() }
      const f = this.view.free, k = e.shiftKey ? 12 : 3, d = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(f.pitch, f.yaw, 0, 'YXZ')); if (this.view.mode === 'free') { if (e.code === 'KeyI') f.pos.addScaledVector(d, k); if (e.code === 'KeyK') f.pos.addScaledVector(d, -k); if (e.code === 'KeyJ') f.yaw += 0.08; if (e.code === 'KeyL') f.yaw -= 0.08; if (e.code === 'KeyU') f.pitch += 0.06; if (e.code === 'KeyO') f.pitch -= 0.06 }
    })
  }
}
/** Clean reference sector times in seconds, used to name the best relative sector. */
const REF = [39.2, 27.1, 28.4, 32.1, 19.5]
