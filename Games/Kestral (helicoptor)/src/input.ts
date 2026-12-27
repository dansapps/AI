import { neutral, keys, type State } from './physics'
import { dt, limit } from './aircraft'
export const defaults = {
  pitchUp: 'ArrowDown',
  pitchDown: 'ArrowUp',
  bankLeft: 'ArrowLeft',
  bankRight: 'ArrowRight',
  raise: 'KeyW',
  lower: 'KeyS',
  leftPedal: 'KeyA',
  rightPedal: 'KeyD',
  trim: 'KeyT',
  hover: 'KeyH',
  camera: 'KeyC',
  overlays: 'KeyU',
  fullscreen: 'KeyF',
  pause: 'KeyP',
  reset: 'KeyR',
}
export function settings() {
  const axis = (axis: number, invert = false) => ({
    device: 0,
    axis,
    invert,
    center: 0,
    min: -1,
    max: 1,
  })
  return {
    bindings: { ...defaults } as Record<string, string>,
    dead: 0.09,
    curve: 1.45,
    axes: { pitch: axis(1), bank: axis(0, true), pedal: axis(-1), collective: axis(-1) },
    volume: 0.42,
    quality: 0,
    reduce: false,
    fov: 63,
  }
}
export type Settings = ReturnType<typeof settings>
export class Pilot {
  down = new Set<string>()
  smooth = neutral()
  touch = neutral()
  output = neutral()
  locked = false
  held = 0
  constructor(public prefs: Settings) {}
  clear() {
    this.down.clear()
    this.touch = neutral()
    this.smooth = neutral()
    this.held = 0
    this.locked = false
  }
  read(s: State, pads: (Gamepad | null)[]) {
    const { axes, bindings: b, dead, curve } = this.prefs
    const axis = (a: string, c: string) => Number(this.down.has(b[a])) - Number(this.down.has(b[c]))
    const gp = pads[0],
      button = (n: number) => gp?.buttons[n]?.value ?? 0
    this.held = this.down.has(b.reset) ? this.held + dt : 0
    for (const k of keys) {
      const raw =
        k === 'pitch'
          ? axis('pitchUp', 'pitchDown')
          : k === 'bank'
            ? axis('bankLeft', 'bankRight')
            : k === 'pedal'
              ? axis('leftPedal', 'rightPedal')
              : axis('raise', 'lower')
      const rate = k === 'collective' ? 8 : raw === 0 || raw * this.smooth[k] < 0 ? 4.9 : 1.72
      const x = (this.smooth[k] += limit(raw - this.smooth[k], -dt * rate, dt * rate))
      let v = Math.sign(x) * Math.abs(x) ** (k === 'collective' ? 1 : 1.48) + this.touch[k]
      const c = axes[k],
        value = pads[c.device]?.axes[c.axis]
      if (value !== undefined) {
        if (k === 'collective') {
          let lever = limit((value - c.min) / Math.max(0.02, c.max - c.min), 0, 1)
          if (c.invert) lever = 1 - lever
          if (Math.abs(lever - s.trim.collective) < 0.03) this.locked = true
          if (this.locked) v += limit((lever - s.trim.collective) * 28)
        } else {
          const y =
            (value - c.center) / Math.max(0.01, value > c.center ? c.max - c.center : c.center - c.min)
          v +=
            Math.sign(y) * limit((Math.abs(y) - dead) / (1 - dead), 0, 1) ** curve * (c.invert ? -1 : 1)
        }
      } else if (k === 'collective') v += button(7) - button(6)
      else if (k === 'pedal') v += button(4) - button(5)
      this.output[k] = limit(v)
    }
    return this.output
  }
}
