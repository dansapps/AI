import { start, step, neutral } from '../src/physics'
import { Pilot, settings } from '../src/input'
import { limit, wrap, kt } from '../src/aircraft'
import { lake } from '../src/lake'
import { hover } from '../src/assist'
import { writeFileSync } from 'node:fs'
const s = start(lake, 0, 0, 0, 0)
const pref = settings(),
  pilot = new Pilot(pref)
const frames: number[][] = []
const buttons = Array.from({ length: 8 }, () => ({ value: 0 }))
const axes = [0, 0, 0, 0]
const gp = { buttons, axes } as unknown as Gamepad
const invert = (x: number) =>
  x === 0 ? 0 : Math.sign(x) * (pref.dead + (1 - pref.dead) * Math.abs(x) ** (1 / pref.curve))
let max = 0,
  contact = false,
  lift = false,
  maxBank = 0,
  landing = 0
for (let tick = 0; tick < 120 * 124; tick += 4) {
  const t = tick / 120,
    c = neutral(),
    p = s.p,
    v = s.v
  const liftOff = t > 114,
    hold = (t >= 6 && t < 9) || (t >= 88 && t < 93)
  if (hold && !s.hold) hover(s)
  const destY =
    t < 10
      ? 18
      : t < 60
        ? 43
        : t < 86
          ? Math.max(18, 43 - (t - 60) * 1.3)
          : t < 93
            ? 18
            : liftOff
              ? 24
              : Math.max(12.9, 18 - (t - 93) * 0.68)
  const yaw = t < 7 ? 0 : t < 34 ? -0.085 : t < 53 ? -0.435 : -0.256
  const dx = 305 - p.x,
    dz = -1120 - p.z,
    dist = Math.hypot(dx, dz)
  const speed = Math.min(21, Math.sqrt(2.15 * dist), dist * 0.43)
  const vx = t < 10 ? 0 : t < 34 ? 1.8 : (speed * dx) / dist
  const vz = t < 10 ? 0 : t < 34 ? -20.6 : (speed * dz) / dist
  const ax = limit(0.46 * (vx - v.x), -1.8, 1.8),
    az = limit(0.46 * (vz - v.z), -2.25, 2.25)
  const sin = Math.sin(s.e.y),
    cos = Math.cos(s.e.y)
  if (!hold) {
    c.pitch = limit((az * cos + ax * sin) * 0.244)
    c.bank = limit((az * sin - ax * cos) * 0.19)
    c.pedal = limit(wrap(yaw - s.e.y) * 0.88 - s.w.y * 0.45, -0.45, 0.45)
    const targetVy = limit((destY - p.y) * 0.92, -1.8, 2.45)
    c.collective = limit((targetVy - v.y) * 0.6 - (s.force.y / 1350) * 0.85)
    if (t < 3) c.collective = limit((0.604 - s.trim.collective) * 15)
    if (t > 102 && !liftOff) c.collective = limit((0.25 - s.trim.collective) * 16)
    if (liftOff && t < 117) c.collective = limit((0.613 - s.trim.collective) * 15)
  }
  axes[0] = invert(-c.bank)
  axes[1] = invert(c.pitch)
  buttons[4].value = Math.max(0, c.pedal)
  buttons[5].value = Math.max(0, -c.pedal)
  buttons[6].value = Math.max(0, -c.collective)
  buttons[7].value = Math.max(0, c.collective)
  frames.push([tick, axes[0], axes[1], c.pedal, c.collective, +hold])
  for (let i = 0; i < 4; i++) step(s, pilot.read(s, [gp]), lake)
  if (t > 40 && s.contacts && !contact) {
    contact = true
    landing = dist
  }
  if (contact && s.agl > 4) lift = true
  max = Math.max(max, s.air.length() / kt)
  maxBank = Math.max(maxBank, Math.abs(s.e.z))
  if (t % 3 === 0)
    console.log(
      t,
      ...[p.x, p.y, p.z, v.x, v.y, v.z, s.e.y, s.e.z, s.trim.collective, s.agl].map((x) => x.toFixed(2)),
      s.contacts,
      s.hold ? 'hold' : '',
    )
  if (s.crash) {
    console.log('crash', t, s.crash, s.p)
    break
  }
}
console.log({ max, maxBank, landing, contact, lift, impact: s.impact })
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(frames))
if (!lift || s.crash || landing > 10 || max < 32) process.exitCode = 1
