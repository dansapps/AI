import assert from 'node:assert/strict'
import { start, step, neutral, flat, forces } from '../src/physics'
import { kt, A, rad } from '../src/aircraft'
import { hover } from '../src/assist'
import { lake } from '../src/lake'
import { basis, rebase, geodetic } from '../src/geo'
import { interpolate } from '../src/scenery'
import { Pilot, settings } from '../src/input'
const round = (x: number) => +x.toFixed(5)
function report(name: string, ...vals: unknown[]) {
  console.log(
    name,
    JSON.stringify(vals, (_, v) => (typeof v === 'number' ? round(v) : v)),
  )
}
const trim = (v = 0, h = 100) => start(flat, 0, 0, h, v)
const still = trim()
still.assisted = false
const acc = still.force.length() / A.mass,
  ang = still.moment.length() / 920
assert(acc < 0.05 && ang < 0.01 && still.power > 109000 && still.power < A.engine)
report(
  'Hover at 100 m',
  acc,
  ang,
  still.thrust,
  still.power,
  still.rpm,
  still.trim,
  still.reaction,
  still.tail,
  still.e.z / rad,
)
const cruise = trim(45 * kt)
assert(cruise.force.length() < 1 && cruise.moment.length() < 1)
assert.equal(hover(cruise), 'Slow down for hover')
for (let n = 0; n < 7200; n++) step(cruise, neutral())
report('60s forward', cruise.p, cruise.v)
assert(Math.abs(cruise.p.y - 100) < 1)
const hold = trim()
hover(hold)
let maxH = 0,
  maxV = 0
for (let i = 0; i < 3600; i++) {
  step(hold, neutral())
  maxH = Math.max(maxH, Math.hypot(hold.p.x, hold.p.z))
  maxV = Math.max(maxV, Math.abs(hold.p.y - 100))
}
assert(maxH < 2 && maxV < 1)
step(hold, { ...neutral(), bank: 0.4 })
assert(!hold.hold)
report('30s hold maxima m + override', maxH, maxV, !hold.hold)
function load(pedal: number) {
  const s = trim()
  s.assisted = false
  for (let i = 0; i < 72; i++) step(s, { ...neutral(), collective: 1, pedal })
  report('Manual collective step at 600 ms', pedal, s.thrust, s.rpm, s.reaction, s.w.y, s.e.y / rad)
  assert(s.thrust > still.thrust && s.rpm < 400 && s.reaction > still.reaction)
  return s.w.y
}
assert(load(0) < 0 && load(0.265) > 0)
const over = trim()
for (let i = 0; i < 840; i++) step(over, { ...neutral(), collective: 1 })
report('Overload RPM', over.rpm)
assert(over.rpm < 395 && over.engine <= A.engine + 0.01)
const side = trim()
for (let i = 0; i < 120; i++) step(side, { ...neutral(), bank: 0.27 })
const impulse = side.v.x
for (let i = 0; i < 360; i++) step(side, neutral())
report('Sideways after release', impulse, side.v.x, side.e.y / rad)
assert(side.v.x < -0.5 && Math.abs(side.e.y) < 0.05)
const manual = trim()
manual.assisted = false
for (let i = 0; i < 60; i++) step(manual, { ...neutral(), pitch: 0.18 })
for (let i = 0; i < 120; i++) step(manual, neutral())
report('Manual cyclic pulse', manual.v, manual.actual)
assert(manual.v.z > 0.1)
const ground = { height: () => 98.2, water: () => false }
const ige = start(ground, 0, 0, 1.8, 0)
assert(ige.power < still.power && ige.density === still.density)
report('IGE / OGE shaft W', ige.power, still.power)
let curve = []
for (let k = 0; k <= 40; k++) {
  const s = trim(k * kt)
  curve.push(s.power / 1000)
  if (k) assert(Math.abs(curve[k] - curve[k - 1]) < 6)
}
report('0-40 kt kW', curve)
const head = trim(20 * kt)
head.v.setScalar(0)
head.wind.z = 20 * kt
forces(head, flat)
assert(Math.abs(head.power / 1000 - curve[20]) < 0.01)
const vrs = trim()
vrs.v.y = -7
forces(vrs, flat)
assert(vrs.vortex > 0.7)
vrs.v.x = 14
forces(vrs, flat)
assert(vrs.vortex === 0)
const park = start(flat, 0, 0, 0, 0)
for (let i = 0; i < 7200; i++) step(park, { ...neutral(), collective: -1 })
report('60s parked', park.p, park.v, park.contacts)
assert(park.contacts === 4 && Math.hypot(park.p.x, park.p.z) < 0.01 && park.v.length() < 0.001)
for (const slope of [0, 0.08]) {
  const surface = { height: (x: number) => x * slope, water: () => false }
  const s = trim(0, 1.8)
  s.v.y = -0.42
  s.trim.collective = 0.38
  let first = 0
  for (let n = 0; n < 1200; n++) {
    step(s, neutral(), surface)
    if (!first) first = s.contacts
  }
  report('Soft/slope landing', slope, first, s.contacts, s.impact, s.p)
  assert(first === 2 && s.contacts === 4 && !s.crash)
}
for (const water of [true, false]) {
  const s = trim(0, 2)
  s.v.y = -18
  const g = { ...flat, water: () => water }
  for (let i = 0; i < 50; i++) step(s, neutral(), g)
  report('Impact', s.crash)
  assert.equal(s.crash, water ? 'Water contact' : 'Hard landing')
  assert.equal(trim().crash, '')
}
function replay(fps: number) {
  const s = trim(43 * kt, 450)
  const pilot = new Pilot(settings())
  let time = 0
  for (let i = 0; i < fps * 60; i++) {
    time += 120
    while (time >= fps) {
      const k = s.tick
      if (k === 600) pilot.down.add('ArrowLeft')
      if (k === 661) pilot.down.clear()
      if (k === 890) pilot.down.add('KeyW')
      if (k === 913) pilot.down.clear()
      step(s, pilot.read(s, []), flat, 2)
      time -= fps
    }
  }
  assert(s.tick === 7200 && !s.crash)
  return s
}
const base = replay(30)
for (const fps of [60, 144]) {
  const s = replay(fps)
  const dp = s.p.distanceTo(base.p),
    da = s.q.angleTo(base.q) / rad
  report('60s replay vs 30', fps, dp, da)
  assert(dp < 0.1 && da < 0.1)
}
const a = basis(-71 * rad, 42 * rad),
  b = basis(-70.954 * rad, 42.02 * rad)
const test = trim(45 * kt)
test.p.set(3300, 230, 400)
const copy = test.p.clone(),
  q = test.q.clone(),
  v = test.v.clone()
rebase(test, a, b)
assert(test.p.clone().applyMatrix4(b).distanceTo(copy.clone().applyMatrix4(a)) < 0.0001)
const coord = geodetic(test.p.clone().applyMatrix4(b))
rebase(test, b, a)
assert(test.p.distanceTo(copy) < 0.0001 && test.q.angleTo(q) < 1e-6 && test.v.distanceTo(v) < 0.0001)
report('Re-anchor round trip delta', test.p.distanceTo(copy), test.q.angleTo(q), coord)
assert.equal(interpolate(new Float32Array([1, 2, 3, 4]), 1, 0.5, 0.5), 2.5)
assert(lake.water(0, -530) && lake.height(305, -1120) === 12)
