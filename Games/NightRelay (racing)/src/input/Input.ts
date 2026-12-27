import { approach, clamp } from '../core/math.ts'
import type { Settings } from '../core/Store.ts'
import { idleInput, type PlayerInput } from '../sim/Simulation.ts'
import { type Action, ACTIONS, keyName, padName } from './Bindings.ts'

type EdgeAction = 'slick' | 'pulse' | 'decoy' | 'shield' | 'clearance' | 'visor' | 'cycle' | 'wiper' | 'pause'
const EDGES: readonly EdgeAction[] = ['slick', 'pulse', 'decoy', 'shield', 'clearance', 'visor', 'cycle', 'wiper', 'pause']

/** Keys build to full lock in about 150 ms, reverse faster, and center smoothly. Short taps stay small. */
export function keySteer(now: number, dir: number, dt: number, speed: number): number { return approach(now, dir, dt * (dir === 0 ? 7.5 : Math.sign(dir) !== Math.sign(now) && now !== 0 ? 13 : 6.6) * speed) }
export const shapeSteer = (v: number): number => Math.sign(v) * Math.pow(Math.abs(v), 1.35)

/** Keyboard and gamepad to one control state. Continuous values are sampled per tick, taps are queued and consumed once. */
export class Input {
  device: 'keyboard' | 'pad' = 'keyboard'; padId = ''
  private down = new Set<string>(); private padDown = new Set<number>(); private padStale = new Set<number>(); private queue: Record<EdgeAction, number> = { slick: 0, pulse: 0, decoy: 0, shield: 0, clearance: 0, visor: 0, cycle: 0, wiper: 0, pause: 0 }
  private steer = 0; private padAxes = { steer: 0, throttle: 0, brake: 0, lx: 0, ly: 0 }
  /** True while the driving view has focus. Browser defaults are only blocked then. */
  driving = false
  look = { x: 0, y: 0, held: false }
  onCapture: ((r: { key?: string; pad?: number }) => void) | null = null
  onMenuPad: ((b: number) => void) | null = null
  onDisconnect: (() => void) | null = null
  private get: () => Settings; private offs: (() => void)[] = []; private hadPad = false

  constructor(el: HTMLElement, settings: () => Settings) {
    this.get = settings
    const on = <K extends keyof WindowEventMap>(t: EventTarget, k: K, f: (e: WindowEventMap[K]) => void, o?: AddEventListenerOptions) => { t.addEventListener(k, f as EventListener, o); this.offs.push(() => t.removeEventListener(k, f as EventListener, o)) }
    on(window, 'keydown', e => {
      if (this.onCapture) { e.preventDefault(); this.onCapture({ key: e.code }); return }
      const used = ACTIONS.some(a => this.get().bindings[a].keys.includes(e.code))
      if (this.driving && used) e.preventDefault()
      if (e.repeat || this.down.has(e.code)) return
      this.down.add(e.code); this.device = 'keyboard'
      for (const a of EDGES) if (this.get().bindings[a].keys.includes(e.code) && (this.driving || a === 'pause')) this.queue[a] = Math.min(2, this.queue[a] + 1)
    })
    on(window, 'keyup', e => { this.down.delete(e.code) })
    on(window, 'blur', () => this.clear())
    on(document, 'visibilitychange' as 'blur', () => { if (document.hidden) this.clear() })
    on(window, 'gamepaddisconnected', () => { this.padDown.clear(); this.padStale.clear(); this.padAxes = { steer: 0, throttle: 0, brake: 0, lx: 0, ly: 0 }; this.clear(); if (this.device === 'pad') { this.device = 'keyboard'; this.onDisconnect?.() } })
    let drag = false
    on(el, 'pointerdown', e => { if ((e.target as HTMLElement).tagName !== 'CANVAS') return; drag = true; this.look.held = true })
    on(window, 'pointermove', e => { if (!drag) return; const k = 0.0042 * this.get().lookSpeed; this.look.x = clamp(this.look.x - e.movementX * k, -2.4, 2.4); this.look.y = clamp(this.look.y - e.movementY * k, -0.75, 0.7) })
    on(window, 'pointerup', () => { drag = false; this.look.held = false })
  }

  clear(): void { this.down.clear(); for (const i of this.padDown) this.padStale.add(i); for (const a of EDGES) this.queue[a] = 0; this.steer = 0; this.look.held = false; this.padAxes.throttle = this.padAxes.brake = this.padAxes.steer = 0 }
  held(a: Action): boolean { const b = this.get().bindings[a]; return b.keys.some(k => this.down.has(k)) || b.pad.some(p => this.padDown.has(p) && !this.padStale.has(p)) }
  take(a: EdgeAction): boolean { if (this.queue[a] > 0) { this.queue[a]--; return true } return false }

  /** Poll pads once per rendered frame. Hot-plugging needs no setup. */
  poll(): void {
    const pads = navigator.getGamepads?.() ?? []; let pad: Gamepad | null = null; for (const p of pads) if (p?.connected && p.buttons.length >= 10 && (!pad || p.timestamp > pad.timestamp)) pad = p
    if (!pad) { if (this.hadPad) { this.padDown.clear(); this.padStale.clear(); this.hadPad = false } return }
    this.hadPad = true; this.padId = pad.id
    const s = this.get(), dz = (v: number) => { const a = Math.abs(v); return a <= s.padDead ? 0 : Math.sign(v) * Math.pow((a - s.padDead) / (1 - s.padDead), s.padCurve) }
    const now = new Set<number>(); pad.buttons.forEach((b, i) => { if (b.pressed || b.value > 0.5) now.add(i) })
    for (const i of now) if (!this.padDown.has(i)) {
      this.device = 'pad'
      if (this.onCapture) { this.onCapture({ pad: i }); continue }
      for (const a of EDGES) if (s.bindings[a].pad.includes(i) && (this.driving || a === 'pause')) this.queue[a] = Math.min(2, this.queue[a] + 1)
      if (!this.driving) this.onMenuPad?.(i)
    }
    this.padDown = now; for (const i of this.padStale) if (!now.has(i)) this.padStale.delete(i)
    const val = (a: Action) => Math.max(0, ...s.bindings[a].pad.map(i => pad!.buttons[i]?.value ?? 0)), ax = pad.axes
    this.padAxes = { steer: dz(ax[0] ?? 0), throttle: val('throttle'), brake: val('brake'), lx: dz(ax[2] ?? 0), ly: dz(ax[3] ?? 0) }
    if (Math.abs(this.padAxes.steer) > 0.2 || this.padAxes.throttle > 0.2) this.device = 'pad'
    if (Math.abs(this.padAxes.lx) + Math.abs(this.padAxes.ly) > 0.02) { this.look.x = -this.padAxes.lx * 1.9 * s.lookSpeed; this.look.y = -this.padAxes.ly * 0.5; this.look.held = true } else if (this.device === 'pad') this.look.held = false
  }
  /** Look target springs home when nothing is held. */
  lookState(): { x: number; y: number; held: boolean; rear: boolean } { if (!this.look.held) { this.look.x = 0; this.look.y = 0 } return { ...this.look, rear: this.driving && this.held('rear') } }

  /** Called exactly once per simulation tick. */
  sample(dt: number): PlayerInput {
    const o = idleInput(), s = this.get(), key = (a: Action) => s.bindings[a].keys.some(k => this.down.has(k)), dir = (key('right') ? 1 : 0) - (key('left') ? 1 : 0)
    this.steer = keySteer(this.steer, dir, dt, s.steerSpeed); const shaped = shapeSteer(this.steer)
    o.steer = Math.abs(this.padAxes.steer) > 0.001 ? this.padAxes.steer : shaped
    o.throttle = Math.max(key('throttle') ? 1 : 0, this.padAxes.throttle); o.brake = Math.max(key('brake') ? 1 : 0, this.padAxes.brake)
    o.handbrake = this.held('handbrake'); o.scan = this.held('scan'); o.boost = this.held('overdrive'); o.aero = this.held('aero'); o.recover = this.held('recover')
    o.pulse = this.take('pulse'); o.decoy = this.take('decoy'); o.shield = this.take('shield'); o.clearance = this.take('clearance'); o.visor = this.take('visor'); o.cycle = this.take('cycle'); o.slick = this.take('slick')
    return o
  }
  /** Legend for the active device. */
  glyph(a: Action): string { const b = this.get().bindings[a]; if (this.device === 'pad' && b.pad.length) return padName(b.pad[0], this.padId); return b.keys.length ? keyName(b.keys[0]) : b.pad.length ? padName(b.pad[0], this.padId) : 'Unbound' }
  dispose(): void { for (const f of this.offs) f(); this.offs = [] }
}

/** Compact per-tick input capture for replays, determinism checks and bug reports. */
export class Recorder {
  readonly rows: number[] = []
  push(i: PlayerInput): void { this.rows.push(Math.round(i.throttle * 255) | Math.round(i.brake * 255) << 8 | Math.round((i.steer + 1) * 2047) << 16, (i.handbrake ? 1 : 0) | (i.scan ? 2 : 0) | (i.boost ? 4 : 0) | (i.aero ? 8 : 0) | (i.recover ? 16 : 0) | (i.pulse ? 32 : 0) | (i.decoy ? 64 : 0) | (i.shield ? 128 : 0) | (i.clearance ? 256 : 0) | (i.visor ? 512 : 0) | (i.cycle ? 1024 : 0) | (i.slick ? 2048 : 0)) }
  static read(rows: readonly number[], tick: number): PlayerInput { const a = rows[tick * 2], b = rows[tick * 2 + 1]; if (a === undefined) return idleInput(); return { throttle: (a & 255) / 255, brake: (a >> 8 & 255) / 255, steer: (a >>> 16 & 4095) / 2047 - 1, handbrake: !!(b & 1), scan: !!(b & 2), boost: !!(b & 4), aero: !!(b & 8), recover: !!(b & 16), pulse: !!(b & 32), decoy: !!(b & 64), shield: !!(b & 128), clearance: !!(b & 256), visor: !!(b & 512), cycle: !!(b & 1024), slick: !!(b & 2048) } }
  /** Live play uses the quantized value too, so a recording reproduces the run exactly. */
  static quantize(i: PlayerInput): PlayerInput { const r = new Recorder(); r.push(i); return Recorder.read(r.rows, 0) }
}
