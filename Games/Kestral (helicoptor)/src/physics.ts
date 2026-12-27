import { Vector3 as V, Quaternion as Q, Euler } from 'three'
import { A, dt, kt, limit, type Surface } from './aircraft'
import { guide } from './assist'
export const neutral = () => ({ pitch: 0, bank: 0, pedal: 0, collective: 0 })
export type Input = ReturnType<typeof neutral>
export class State {
  p = new V()
  v = new V()
  q = new Q()
  w = new V()
  tick = 0
  phase = 0
  tailPhase = 0
  rpm = A.rpm
  engine = 185000
  vi = 8
  bristles = Array.from({ length: 4 }, () => new V())
  command = neutral()
  assist = neutral()
  actual = neutral()
  trim = neutral()
  raw = neutral()
  assisted = true
  hold: null | { p: V; yaw: number; gain: number; integral: number } = null
  force = new V()
  moment = new V()
  air = new V()
  wind = new V()
  e = new Euler(0, 0, 0, 'YXZ')
  thrust = 0
  power = 0
  targetVi = 0
  reaction = 0
  fin = 0
  tail = 0
  density = A.rho
  agl = 0
  contacts = 0
  impact = 0
  arrival = ''
  crash = ''
  seed = 13487
  vortex = 0
}
export const flat: Surface = { height: () => 0, water: () => false }
const inv = new Q(),
  tmp = new V(),
  point = new V(),
  arm = new V(),
  flow = new V(),
  normal = new V(),
  load = new V(),
  disk = new V(),
  vel = new V(),
  spin = new Q()
const area = Math.PI * A.radius ** 2,
  solidity = (A.blades * A.chord) / (Math.PI * A.radius)
function at(s: State, x: number, y: number, z: number) {
  arm.set(x, y, z)
  return flow.crossVectors(s.w, arm).add(s.air)
}
function add(s: State, x: number, y: number, z: number) {
  load.set(x, y, z)
  s.force.add(load)
  s.moment.add(tmp.crossVectors(arm, load))
}
function contact(s: State, g: Surface, x: number, y: number, z: number, part = '') {
  arm.set(x, y, z)
  point.copy(arm).applyQuaternion(s.q).add(s.p)
  const X = point.x,
    Z = point.z,
    depth = g.height(X, Z) - point.y
  const br = s.bristles[Number(x > 0) * 2 + Number(z > 0)]
  if (depth < 0) {
    if (!part) br.setScalar(0)
    return
  }
  if (g.water(X, Z) || part) {
    s.crash = g.water(X, Z) ? 'Water contact' : part
    return
  }
  normal
    .set(g.height(X - 0.5, Z) - g.height(X + 0.5, Z), 1, g.height(X, Z - 0.5) - g.height(X, Z + 0.5))
    .normalize()
  vel.crossVectors(s.w, arm).applyQuaternion(s.q).add(s.v)
  const speed = vel.dot(normal),
    f = Math.max(0, A.spring * depth * normal.y - A.damper * speed)
  s.contacts++
  s.impact = Math.max(s.impact, -speed)
  if (speed < -0.26) s.arrival = speed < -1.65 ? 'Firm touchdown' : 'Touchdown'
  if (
    speed < -4.2 ||
    normal.y < 0.92 ||
    depth > 0.29 ||
    Math.abs(s.e.z) > 0.54 ||
    Math.abs(s.e.x) > 0.54 ||
    f > 67000
  )
    s.crash = 'Hard landing'
  vel.addScaledVector(normal, -speed)
  br.addScaledVector(vel, dt).clampLength(0, (A.friction * f) / 85000)
  load
    .copy(vel)
    .multiplyScalar(-10000)
    .addScaledVector(br, -85000)
    .clampLength(0, A.friction * f)
    .addScaledVector(normal, f)
    .applyQuaternion(inv)
  s.force.add(load)
  s.moment.add(tmp.crossVectors(arm, load))
}
export function forces(s: State, g: Surface) {
  inv.copy(s.q).invert()
  s.e.setFromQuaternion(s.q, 'YXZ')
  const { p, actual: c, w } = s,
    omega = (s.rpm * Math.PI) / 30,
    r = omega / A.omega
  const rho = (s.density = A.rho * Math.exp(-Math.max(0, p.y) / 9300))
  s.force.set(0, -A.mass * A.g, 0).applyQuaternion(inv)
  s.moment.set(0, 0, 0)
  s.air.copy(s.v).sub(s.wind).applyQuaternion(inv)
  s.agl = p.y - g.height(p.x, p.z)
  const u = at(s, 0, A.hubHeight, 0)
  disk.set(-c.bank * A.tilt, 1, c.pitch * A.tilt).normalize()
  const axial = u.dot(disk),
    planar2 = Math.max(0, u.lengthSq() - axial * axial),
    tip = omega * A.radius
  // Uniform-pitch blade element integral including advancing/retreating dynamic pressure
  const theta = A.pitchMin + A.pitchRange * c.collective
  s.thrust = Math.max(
    0,
    ((rho * area * solidity * A.liftSlope) / 2) *
      (theta * ((tip * tip) / 3 + 0.5 * planar2) - 0.5 * tip * (s.vi + axial)),
  )
  const h = Math.max(1, s.agl + A.hubHeight)
  const slope =
    s.agl < 10
      ? Math.hypot(
          g.height(p.x + 2, p.z) - g.height(p.x - 2, p.z),
          g.height(p.x, p.z + 2) - g.height(p.x, p.z - 2),
        )
      : 0
  const ge = 1 - (0.32 * limit(1 - h / (2 * A.radius), 0, 1) ** 2) / (1 + slope)
  const vh2 = s.thrust / (2 * rho * area)
  const down = -axial
  s.vortex =
    limit((down - 3) / 4, 0, 1) *
    limit((13 - down) / 4, 0, 1) *
    limit(1 - planar2 / 90, 0, 1) *
    limit((theta - 0.08) * 18, 0, 1)
  s.targetVi =
    (ge *
      Math.sqrt(Math.max(0, Math.hypot(0.5 * planar2, vh2) - 0.5 * planar2)) *
      (1 + 0.42 * s.vortex)) /
    (1 + Math.max(0, axial) * 0.048)
  add(s, disk.x * s.thrust, disk.y * s.thrust, disk.z * s.thrust)
  const profile = ((rho * area * solidity * 0.011) / 8) * tip * (tip * tip + 4.6 * planar2)
  const main = profile + s.thrust * Math.max(0, axial + 1.16 * s.vi)
  s.tail = (A.tailLimit * c.pedal * r * r * rho) / A.rho
  const tailPower = 1800 * r ** 3 + Math.abs(s.tail) ** 1.5 * 0.68
  s.power = (main + tailPower) / A.efficiency
  s.reaction = (s.engine * A.efficiency - tailPower) / Math.max(14, omega)
  s.moment.y -= s.reaction
  at(s, 0, A.tailHeight, A.tailArm)
  add(s, s.tail, 0, 0)
  at(s, 0, 0.32, 4.35)
  s.fin = -rho * 1.02 * flow.x * Math.hypot(flow.x, flow.z)
  add(s, s.fin, -rho * 0.47 * flow.y * Math.hypot(flow.y, flow.z), 0)
  const a = s.air
  s.force.x -= 0.5 * rho * A.area[0] * a.x * Math.abs(a.x)
  s.force.y -= 0.5 * rho * A.area[1] * a.y * Math.abs(a.y)
  s.force.z -= 0.5 * rho * A.area[2] * a.z * Math.abs(a.z)
  s.moment.x -= 3600 * w.x
  s.moment.y -= 1500 * w.y
  s.moment.z -= 2050 * w.z
  s.contacts = 0
  if (g.strike && p.y < 25) {
    if (g.strike(p.x, p.y - 0.66, p.z, 1.23)) s.crash = 'Structure strike'
    point.set(0, A.hubHeight, 0).applyQuaternion(s.q).add(p)
    if (g.strike(point.x, point.y, point.z, A.radius)) s.crash = 'Rotor strike'
    point.set(0, -0.38, A.tailArm).applyQuaternion(s.q).add(p)
    if (g.strike(point.x, point.y, point.z, 0.35)) s.crash = 'Tail strike'
  }
  if (s.agl < 9) {
    for (let side = -1; side <= 1; side += 2)
      for (let end = -1; end <= 1; end += 2)
        contact(s, g, side * A.skidHalfWidth, -A.skidDepth, end * A.skidHalfLength)
    contact(s, g, 0, -0.72, -1.48, 'Fuselage strike')
    contact(s, g, 0, -0.55, 5.5, 'Tail strike')
    for (let i = 0; i < 16; i++) {
      const x = A.radius * Math.sin((i * Math.PI) / 8),
        z = A.radius * Math.cos((i * Math.PI) / 8)
      contact(s, g, x, A.hubHeight - (x * disk.x + z * disk.z) / disk.y, z, 'Rotor strike')
    }
  }
  const [ix, iy, iz] = A.inertia
  s.moment.x += (iy - iz) * w.y * w.z
  s.moment.y += (iz - ix) * w.x * w.z
  s.moment.z += (ix - iy) * w.x * w.y
  s.force.applyQuaternion(s.q)
}
// Deterministic in-place step. Module scratch vectors are never retained by the state.
export function step(s: State, input: Input, g: Surface = flat, wind = 0, t = dt) {
  if (s.crash) return
  const time = s.tick * t + (s.seed % 1024) * 0.017,
    b = wind === 2 ? 1 : wind * 0.14
  s.wind.set(
    b * (6 + 1.7 * Math.sin(time * 0.67) + Math.sin(1.7 * time)),
    b * 0.65 * Math.sin(time * 0.87),
    b * (2 + 1.4 * Math.cos(time * 0.43)),
  )
  guide(s, input, t)
  const c = s.actual,
    d = s.command
  for (const k of keys)
    c[k] += ((d[k] - c[k]) * t) / (k === 'pitch' || k === 'bank' ? A.flapTime : A.servoTime)
  forces(s, g)
  if (s.crash) return
  const omega = (s.rpm * Math.PI) / 30
  s.vi += ((s.targetVi - s.vi) * t) / A.inflowTime
  const max = Math.min(A.engine * Math.min(1, s.density / 1.04), A.maxTorque * Math.max(omega, 12))
  const demand = limit(s.power + 47000 * (A.omega - omega), 0, max)
  s.engine += ((demand - s.engine) * t) / A.governorLag
  s.rpm = limit(
    s.rpm +
      (((t * (s.engine - s.power) * A.efficiency) / (A.rotorInertia * Math.max(omega, 12))) * 30) /
        Math.PI,
    0,
    550,
  )
  s.phase = (s.phase + omega * t) % (Math.PI * 2)
  s.tailPhase = (s.tailPhase + omega * t * A.gear) % (Math.PI * 2)
  s.v.addScaledVector(s.force, t / A.mass)
  s.p.addScaledVector(s.v, t)
  const [ix, iy, iz] = A.inertia,
    w = s.w
  w.x += (t * s.moment.x) / ix
  w.y += (t * s.moment.y) / iy
  w.z += (t * s.moment.z) / iz
  spin.set((w.x * t) / 2, (w.y * t) / 2, (w.z * t) / 2, 1)
  s.q.multiply(spin).normalize()
  s.tick++
}
export const keys = ['pitch', 'bank', 'pedal', 'collective'] as const
// Solve equilibrium for pitch, bank, two flap angles, pedal, collective and induced velocity.
export function start(g: Surface = flat, x = 0, z = 0, height = 244, speed = 45 * kt, heading = 0) {
  const s = new State(),
    pad = height === 0
  s.p.set(x, g.height(x, z) + (pad ? 1.6 : height), z)
  s.v.set(Math.sin(heading) * speed, 0, -Math.cos(heading) * speed)
  const y = [-0.03, 0.05, 0, -0.01, 0.405, 0.54, 7]
  function residual() {
    s.q.setFromEuler(s.e.set(y[0], -heading, y[1], 'YXZ'))
    Object.assign(s.actual, { pitch: y[2], bank: y[3], pedal: y[4], collective: y[5] })
    s.vi = y[6]
    forces(s, g)
    s.engine = s.power
    forces(s, g)
    return [...s.force.toArray(), ...s.moment.toArray(), s.vi - s.targetVi]
  }
  for (let n = 0; n < 9; n++) {
    const f = residual(),
      m = f.map((v) => [0, 0, 0, 0, 0, 0, 0, -v])
    for (let j = 0; j < 7; j++) {
      y[j] += 1e-6
      residual().forEach((v, i) => (m[i][j] = (v - f[i]) * 1e6))
      y[j] -= 1e-6
    }
    for (let j = 0; j < 7; j++) {
      let a = j
      for (let i = j + 1; i < 7; i++) if (Math.abs(m[i][j]) > Math.abs(m[a][j])) a = i
      ;[m[j], m[a]] = [m[a], m[j]]
      const div = m[j][j] || 1e-9
      for (let k = j; k < 8; k++) m[j][k] /= div
      for (let i = 0; i < 7; i++)
        if (i !== j) {
          const v = m[i][j]
          for (let k = j; k < 8; k++) m[i][k] -= v * m[j][k]
        }
    }
    y.forEach((v, i) => (y[i] = v + m[i][7]))
  }
  residual()
  if (pad) {
    s.p.y = g.height(x, z) + A.skidDepth
    s.q.setFromEuler(s.e.set(0, -heading, 0, 'YXZ'))
    s.actual.collective = 0.15
    s.vi = 4
    s.actual.pedal = 0.13
    forces(s, g)
    s.engine = s.power
  }
  s.trim = { ...s.actual }
  s.command = { ...s.actual }
  return s
}
