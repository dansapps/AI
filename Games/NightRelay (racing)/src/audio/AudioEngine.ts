import { NightRelayScore } from './NightRelayScore.mjs'
import { clamp, damp, lerp, sat, smooth } from '../core/math.ts'
import type { GameEvent } from '../core/events.ts'
import type { Simulation } from '../sim/Simulation.ts'

export interface Volumes { master: number; music: number; engine: number; effects: number; warnings: number }
type Bus = 'engine' | 'rivals' | 'tires' | 'impacts' | 'equipment' | 'weather' | 'warnings' | 'score' | 'ui'
interface Loop { src: AudioBufferSourceNode; gain: GainNode }
interface Rival { src: AudioBufferSourceNode; wet: AudioBufferSourceNode; gain: GainNode; wetGain: GainNode; pan: PannerNode; low: BiquadFilterNode }
interface Manifest { [name: string]: { file: string; loop: boolean; seconds: number } }
const RPM = [1100, 2100, 3300, 4700, 6200, 7800]

/** Owns the shared context, every bus and the single score instance. Playback never blocks the race. */
export class AudioEngine {
  readonly ctx: AudioContext
  readonly score: NightRelayScore
  readonly status: { music: string[]; effects: string[]; ready: boolean } = { music: [], effects: [], ready: false }
  private bus = {} as Record<Bus, GainNode>; private master: GainNode; private limiter: DynamicsCompressorNode
  private buffers = new Map<string, AudioBuffer>(); private loops = new Map<string, Loop>(); private rivals: Rival[] = []
  private cabin: BiquadFilterNode; private reverb: ConvolverNode; private send: GainNode
  private scoreFade: GainNode; private duckT = 0; private lastTick = 9; private squeal = 0; private wantScore = false; private fadeToken = 0
  private vol: Volumes = { master: 0.85, music: 0.7, engine: 0.8, effects: 0.85, warnings: 1 }
  liveSources = 0

  constructor(base: URL) {
    const c = this.ctx = new AudioContext({ latencyHint: 'interactive' })
    this.limiter = c.createDynamicsCompressor(); Object.assign(this.limiter, {}); this.limiter.threshold.value = -5; this.limiter.knee.value = 4; this.limiter.ratio.value = 14; this.limiter.attack.value = 0.002; this.limiter.release.value = 0.12
    this.master = c.createGain(); this.master.connect(this.limiter).connect(c.destination)
    this.cabin = c.createBiquadFilter(); this.cabin.type = 'lowpass'; this.cabin.frequency.value = 2600; this.cabin.Q.value = 0.4; this.cabin.connect(this.master)
    this.reverb = c.createConvolver(); this.send = c.createGain(); this.send.gain.value = 0; this.send.connect(this.reverb).connect(this.master)
    for (const b of ['engine', 'rivals', 'tires', 'impacts', 'equipment', 'weather', 'warnings', 'score', 'ui'] as Bus[]) { const g = this.bus[b] = c.createGain(); g.connect(b === 'rivals' || b === 'weather' || b === 'tires' ? this.cabin : this.master); if (b === 'engine' || b === 'rivals' || b === 'impacts') g.connect(this.send) }
    this.scoreFade = c.createGain(); this.scoreFade.connect(this.bus.score)
    this.score = new NightRelayScore(c, this.scoreFade, new URL('audio/music/', base).href)
    void this.score.load().then(e => { this.status.music = e })
    void this.loadEffects(new URL('audio/sfx/', base))
    this.volumes(this.vol)
  }

  private async loadEffects(dir: URL): Promise<void> {
    try {
      const m = await (await fetch(new URL('manifest.json', dir))).json() as Manifest
      await Promise.all(Object.entries(m).map(async ([k, v]) => { try { const r = await fetch(new URL(v.file, dir)); if (!r.ok) throw new Error('HTTP ' + r.status); this.buffers.set(k, await this.ctx.decodeAudioData(await r.arrayBuffer())) } catch (e) { this.status.effects.push(`${k}: ${String(e)}`) } }))
      this.reverb.buffer = this.buffers.get('tunnel-ir') ?? null
    } catch (e) { this.status.effects.push('manifest: ' + String(e)) }
    this.status.ready = true
  }

  volumes(v: Volumes): void {
    this.vol = v; const t = this.ctx.currentTime, set = (g: GainNode, x: number) => g.gain.setTargetAtTime(x, t, 0.03)
    set(this.master, v.master); set(this.bus.engine, v.engine * 0.5); set(this.bus.rivals, v.engine * 0.8); set(this.bus.tires, v.effects * 0.55); set(this.bus.impacts, v.effects * 0.8); set(this.bus.equipment, v.effects * 0.62); set(this.bus.weather, v.effects * 0.6); set(this.bus.ui, v.effects * 0.6)
    // Warnings keep their own level so muting music or effects never hides a threat.
    set(this.bus.warnings, v.warnings * 0.75); set(this.bus.score, 1); this.score.setVolume(v.music)
  }

  resume(): Promise<void> { return this.ctx.resume().catch(() => undefined) }
  suspend(): void { void this.ctx.suspend().catch(() => undefined) }

  private loop(name: string, bus: Bus): Loop | null {
    const have = this.loops.get(name); if (have) return have
    const b = this.buffers.get(name); if (!b) return null
    const src = this.ctx.createBufferSource(), gain = this.ctx.createGain(); src.buffer = b; src.loop = true; gain.gain.value = 0; src.connect(gain).connect(this.bus[bus]); src.start(); this.liveSources++
    const l = { src, gain }; this.loops.set(name, l); return l
  }
  private level(name: string, bus: Bus, v: number, rate = 1, tc = 0.04): void { const l = this.loop(name, bus); if (!l) return; const t = this.ctx.currentTime; l.gain.gain.setTargetAtTime(v, t, tc); l.src.playbackRate.setTargetAtTime(clamp(rate, 0.2, 4), t, 0.02) }

  play(name: string, bus: Bus = 'equipment', gain = 1, pan = 0, rate = 1): void {
    const b = this.buffers.get(name); if (!b || this.ctx.state !== 'running') return
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = gain; s.connect(g)
    let out: AudioNode = g; if (pan) { const p = this.ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); out = p }
    out.connect(this.bus[bus]); this.liveSources++; s.onended = () => { this.liveSources--; s.disconnect(); g.disconnect(); if (out !== g) out.disconnect() }; s.start()
  }

  // ---- Score: one instance, one generation of playback at a time ----
  startScore(): void {
    this.wantScore = true; this.score.stop(); const id = ++this.fadeToken; this.scoreFade.gain.cancelScheduledValues(this.ctx.currentTime); this.scoreFade.gain.setValueAtTime(1, this.ctx.currentTime)
    void this.score.start().then(e => { this.status.music = e; if (!this.wantScore && id === this.fadeToken) this.score.stop() }).catch(e => { this.status.music = [String(e)] })
  }
  /** Fade, then clean up. Restarting during the fade cancels the pending stop. */
  endScore(seconds: number): Promise<void> {
    this.wantScore = false; const id = ++this.fadeToken, g = this.scoreFade.gain, t = this.ctx.currentTime
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + seconds)
    return new Promise(ok => setTimeout(() => { if (id === this.fadeToken) this.score.stop(); ok() }, seconds * 1000 + 40))
  }
  /** Advanced once per simulation tick, never by the render loop. */
  tick(dt: number): void { this.score.update(dt); if (this.duckT > 0) { this.duckT -= dt; if (this.duckT <= 0) this.score.setWarning(false) } }

  events(list: GameEvent[], sim: Simulation): void {
    const side = (i: number) => { const p = sim.player.v, q = sim.cars[i].v; const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z; return clamp((dx * p.right.x + dz * p.right.z) / 8, -0.85, 0.85) }
    const near = (i: number) => i === 0 ? 1 : clamp(1 - Math.hypot(sim.cars[i].v.pos.x - sim.player.v.pos.x, sim.cars[i].v.pos.z - sim.player.v.pos.z) / 90, 0, 1) * 0.6
    for (const e of list) switch (e.type) {
      case 'LockCommitted':
        if (e.target === 0) { this.score.engage(); this.score.setWarning(true); this.duckT = 0.35; this.lastTick = 9; const p = side(e.car); this.play('warn', 'warnings', 0.8, p); this.play('warn', 'warnings', 0.4); this.play('guard', 'equipment', 0.6, -0.3) }
        else if (e.car === 0) this.play('pulse-fire', 'equipment', 0.9)
        break
      case 'PulseHit': if (e.target === 0) { this.score.engage(); this.play('pulse-hit', 'impacts', 1.1) } else if (e.car === 0) { this.score.engage(); this.play('pulse-hit', 'impacts', 0.6, side(e.target)) } else this.play('pulse-hit', 'impacts', near(e.target) * 0.5, side(e.target)); break
      case 'AttackDeflected': if (e.car === 0 || e.target === 0) this.score.engage(); this.play('deflect', 'impacts', near(e.car), e.car ? side(e.car) : 0, e.perfect ? 1.12 : 1); break
      case 'LockEnded': if (e.target === 0 && e.how !== 'hit' && e.how !== 'shield') this.play('scan-lock', 'equipment', 0.5, 0, 0.8); break
      case 'DecoyReleased': this.play('decoy', 'equipment', near(e.car), e.car ? side(e.car) : -0.15); break
      case 'SlickDropped': this.play('oil-drop', 'equipment', near(e.car), e.car ? side(e.car) : 0); break
      case 'SlickHit': if (e.target === 0) { this.score.engage(); this.play('oil-hit', 'impacts', 1) } else this.play('oil-hit', 'impacts', near(e.target) * 0.8, side(e.target)); break
      case 'SlickArmed': { const p = sim.player, q = sim.cars[e.car], d = q.progress - p.progress; if (d > 0 && d < 110) { this.score.engage(); this.play('warn', 'warnings', 0.55, side(e.car), 0.8) } break }
      case 'ShieldRaised': this.play('shield', 'equipment', near(e.car), e.car ? side(e.car) : 0); break
      case 'ScanCompleted': if (e.car === 0) this.play('scan-lock', 'equipment', 1); break
      case 'PassSpent': if (e.car === 0) this.play('pass', 'equipment', 1); break
      case 'DeviceRejected': if (e.car === 0) this.play('deny', 'equipment', 0.8); break
      case 'VisorToggled': if (e.car === 0) { this.play('click', 'equipment', 0.9); this.play('servo', 'equipment', 0.4, 0, 1.5) } break
      case 'OverdriveOn': if (e.car === 0) this.play('paddle', 'equipment', 0.7, -0.2); break
      case 'ScanStarted': if (e.car === 0) this.play('paddle', 'equipment', 0.7, 0.2); break
      case 'ShiftStarted': if (e.car === 0) this.play(e.up ? 'shift-up' : 'shift-down', 'engine', e.up ? 0.7 : 0.55 + 0.3 * sat(sim.player.v.brake)); break
      case 'JointCrossed': this.play('joint', 'tires', 0.25 + 0.6 * sat(sim.player.v.speed / 70)); break
      case 'BarrierHit': { const k = sat(Math.sqrt(e.energy) / 320); this.play(`impact-${e.id % 3}`, 'impacts', e.car === 0 ? 0.35 + k * 0.8 : near(e.car) * k, e.car === 0 ? e.side * 0.5 : side(e.car), 0.92 + (e.id % 5) * 0.04); break }
      case 'CarContact': { const mine = e.car === 0 || e.target === 0, k = sat(Math.sqrt(e.energy) / 220), o = e.car === 0 ? e.target : e.car; this.play('contact', 'impacts', mine ? 0.4 + 0.7 * k : near(o) * k, mine ? side(o) : side(o)); break }
      default: break
    }
  }

  /** Telemetry-driven layers. `run` fades everything out in menus and when the engine is off. */
  frame(sim: Simulation, dt: number, run: number, rain: number, wiping: boolean): void {
    if (!this.status.ready || this.ctx.state !== 'running') return
    const v = sim.player.v, t = this.ctx.currentTime, sp = v.speed, cover = v.frame.cover, load = sat(v.throttle * (v.shift > 0 ? 0.25 : 1) + (v.boosting ? 0.2 : 0))
    let a = 0; while (a < RPM.length - 2 && v.rpm > RPM[a + 1]) a++
    const x = clamp((v.rpm - RPM[a]) / (RPM[a + 1] - RPM[a]), 0, 1)
    RPM.forEach((r, i) => { const w = i === a ? Math.cos(x * Math.PI / 2) : i === a + 1 ? Math.sin(x * Math.PI / 2) : 0, k = run * w * (0.42 + 0.4 * v.rpm / 8000); this.level(`engine-on-${i}`, 'engine', k * Math.sqrt(load) * 0.95, v.rpm / r, 0.03); this.level(`engine-off-${i}`, 'engine', k * Math.sqrt(1 - load) * 0.6, v.rpm / r, 0.03) })
    this.level('overdrive', 'engine', v.boosting ? 0.5 * run : 0, 0.8 + sp / 90, 0.06)
    this.squeal += ((v.skid * smooth(6, 14, sp)) - this.squeal) * damp(10, dt)
    const wet = 1 - cover
    this.level('tire-squeal', 'tires', run * this.squeal * lerp(0.75, 0.28, wet) * (1 - 0.5 * v.oil), 0.85 + sp / 160); this.level('tire-roll', 'tires', run * smooth(3, 60, sp) * 0.8, 0.6 + sp / 80); this.level('tire-wet', 'tires', run * wet * smooth(5, 65, sp) * 0.85, 0.8 + sp / 140)
    this.level('scrape', 'impacts', run * v.scrape * smooth(3, 40, sp) * 0.7, 0.8 + sp / 120, 0.02)
    this.level('wind', 'weather', run * smooth(12, 78, sp) * (0.95 + Math.abs(v.wind) / 2500 * 0.5), 0.75 + sp / 130); this.level('rain', 'weather', Math.max(run, 0.55) * rain * (0.5 + 0.4 * smooth(0, 50, sp)), 1); this.level('tunnel-air', 'weather', run * cover * smooth(5, 50, sp) * 0.9, 0.9 + sp / 200)
    this.send.gain.setTargetAtTime(cover * 0.42 * run, t, 0.12)
    const scan = sim.player.scanner, acq = scan.state === 'acquiring' && sim.player.scanValid; this.level('scan-tone', 'equipment', acq ? 0.35 * run : 0, 0.75 + scan.t / 1.5 * 0.9, 0.02)
    void wiping
    // Countdown ticks accelerate toward impact and stay centered enough to be heard on any speaker.
    const th = sim.threat; if (th && run > 0) { const step = Math.floor(th.left / (th.left < 0.55 ? 0.11 : 0.24)); if (step !== this.lastTick) { this.lastTick = step; this.play('warn-tick', 'warnings', 0.55, clamp(Math.sin(th.bearing) * 0.6, -0.6, 0.6), th.left < 0.55 ? 1.25 : 1) } }
    this.rivalVoices(sim, run)
  }

  private rivalVoices(sim: Simulation, run: number): void {
    const p = sim.player.v, L = this.ctx.listener, t = this.ctx.currentTime
    const pos = (n: AudioParam | undefined, v: number) => n?.setTargetAtTime(v, t, 0.02)
    pos(L.forwardX, 0); pos(L.forwardY, 0); pos(L.forwardZ, -1)
    for (let i = 1; i < 6; i++) {
      let r = this.rivals[i]
      if (!r) {
        const b = this.buffers.get(i & 1 ? 'rival-a' : 'rival-b'), w = this.buffers.get('tire-wet'); if (!b || !w) return
        const c = this.ctx, src = c.createBufferSource(), wet = c.createBufferSource(), gain = c.createGain(), wetGain = c.createGain(), low = c.createBiquadFilter(), pan = c.createPanner(); src.buffer = b; wet.buffer = w; src.loop = wet.loop = true; gain.gain.value = wetGain.gain.value = 0; low.type = 'lowpass'; low.frequency.value = 3200; pan.panningModel = 'equalpower'; pan.distanceModel = 'inverse'; pan.refDistance = 4; pan.rolloffFactor = 1.1
        src.connect(gain).connect(low); wet.connect(wetGain).connect(low); low.connect(pan).connect(this.bus.rivals); src.start(0, i * 0.13); wet.start(0, i * 0.3); this.liveSources += 2; r = this.rivals[i] = { src, wet, gain, wetGain, pan, low }
      }
      const c = sim.cars[i]; if (!c) { r.gain.gain.setTargetAtTime(0, t, 0.05); r.wetGain.gain.setTargetAtTime(0, t, 0.05); continue }
      const v = c.v, dx = v.pos.x - p.pos.x, dy = v.pos.y - p.pos.y, dz = v.pos.z - p.pos.z, d = Math.hypot(dx, dy, dz) || 1, X = dx * p.right.x + dz * p.right.z, Z = -(dx * p.fwd.x + dz * p.fwd.z)
      pos(r.pan.positionX, X); pos(r.pan.positionY, 0); pos(r.pan.positionZ, Z)
      const closing = ((v.vel.x - p.vel.x) * dx + (v.vel.y - p.vel.y) * dy + (v.vel.z - p.vel.z) * dz) / d, dop = 343 / (343 + clamp(closing, -80, 80)), on = run * (d < 160 ? 1 : 0)
      r.src.playbackRate.setTargetAtTime(clamp(v.rpm / 3600 * dop * (0.94 + i * 0.025), 0.3, 3), t, 0.03); r.gain.gain.setTargetAtTime(on * (0.35 + 0.65 * v.throttle) * 0.8, t, 0.05); r.wetGain.gain.setTargetAtTime(on * (1 - v.frame.cover) * smooth(8, 60, v.speed) * 0.6, t, 0.05)
    }
  }

  get activeLoops(): number { return this.loops.size + this.rivals.filter(Boolean).length * 2 }
  dispose(): void { this.score.dispose(); for (const l of this.loops.values()) { l.src.stop(); l.src.disconnect() } for (const r of this.rivals) if (r) { r.src.stop(); r.wet.stop() } void this.ctx.close() }
}
