import { Quaternion as Q, Vector3 as V, Euler } from 'three'
import { limit, wrap } from '../aircraft'
// The flying of the combat missions. It answers at once, keeps its height by itself and leans the
// way a helicopter does. The free flight keeps the full physics.
export type Stick = { x: number; y: number; lift: number; boost: boolean; aimYaw: number }
export class Flight {
  p = new V()
  v = new V()
  q = new Q()
  e = new Euler(0, 0, 0, 'YXZ')
  yaw = 0
  turn = 0
  pitch = 0
  bank = 0
  pitchRate = 0
  bankRate = 0
  // rotor
  phase = 0
  rpm = 400
  load = 0.5
  boost = 1
  boosting = false
  spent = false
  agl = 50
  landed = false
  g = 1
  kick = new V()
  // lifts over rising ground by itself
  assist = true
  private want = new V()
  private f = new V()
  private last = new V()
  step(dt: number, s: Stick, ground: (x: number, z: number) => number, power = 1) {
    // the nose follows the aim
    const off = wrap(s.aimYaw - this.yaw),
      rate = limit(off * 3.6, -2.05, 2.05)
    this.turn += (rate - this.turn) * (1 - Math.exp(-dt * 7))
    this.yaw = wrap(this.yaw + this.turn * dt)
    // reserves for a sprint
    this.boosting = s.boost && !this.spent && this.boost > 0 && (s.y > 0.1 || Math.abs(s.x) > 0.1)
    if (this.boosting) {
      this.boost = Math.max(0, this.boost - dt / 13)
      if (this.boost === 0) this.spent = true
    } else {
      this.boost = Math.min(1, this.boost + dt / 6.5)
      if (this.boost > 0.3) this.spent = false
    }
    const top = (this.boosting ? 118 : 70) * power,
      sn = Math.sin(this.yaw),
      cs = Math.cos(this.yaw)
    const ahead = s.y * (s.y < 0 ? 0.55 : 1) * top,
      side = s.x * (this.boosting ? 0.7 : 0.78) * top
    this.want.set(-sn * ahead + cs * side, 0, -cs * ahead - sn * side)
    this.f.copy(this.want).sub(this.v)
    this.f.y = 0
    const idle = Math.hypot(s.x, s.y) < 0.05,
      grip = idle ? 1.0 : 1.35,
      push = this.boosting ? 48 : 32
    this.f.multiplyScalar(grip).clampLength(0, push)
    this.v.x += this.f.x * dt
    this.v.z += this.f.z * dt
    // height
    let climb = s.lift * (s.lift > 0 ? 21 : 24) * (power * 0.4 + 0.6)
    const quick = Math.hypot(this.v.x, this.v.z)
    if (this.assist && quick > 12)
      for (const t of s.lift < 0 ? [0.5, 0.9] : [0.5, 0.9, 1.4, 2]) {
        const need = ground(this.p.x + this.v.x * t, this.p.z + this.v.z * t) + (s.lift < 0 ? 4 : 9) - this.p.y
        if (need > 0) climb = Math.max(climb, Math.min(34, need / t + 3))
      }
    this.v.y += limit((climb - this.v.y) * 2.6, -30, 26) * dt
    this.v.add(this.kick)
    this.kick.set(0, 0, 0)
    this.p.addScaledVector(this.v, dt)
    const h = ground(this.p.x, this.p.z)
    this.agl = this.p.y - h
    // lean into the push and into the turn
    const fwd = -(this.f.x * sn + this.f.z * cs),
      lat = this.f.x * cs - this.f.z * sn,
      speed = -(this.v.x * sn + this.v.z * cs),
      drift = this.v.x * cs - this.v.z * sn
    const pitch = limit(-fwd * 0.0155 - speed * 0.0034, -0.62, 0.5) + limit(this.v.y * 0.004, -0.1, 0.1),
      bank = limit(-lat * 0.022 - drift * 0.0036 + this.turn * limit(speed / 45, -1, 1) * 0.42, -0.95, 0.95)
    const spring = (x: number, v: number, to: number) => v + ((to - x) * 46 - v * 10.5) * dt
    this.pitchRate = spring(this.pitch, this.pitchRate, pitch)
    this.bankRate = spring(this.bank, this.bankRate, bank)
    this.pitch += this.pitchRate * dt
    this.bank += this.bankRate * dt
    if (this.landed) {
      this.pitch *= 1 - dt * 5
      this.bank *= 1 - dt * 5
    }
    this.e.set(this.pitch, this.yaw, this.bank, 'YXZ')
    this.q.setFromEuler(this.e)
    this.phase += (this.rpm / 60) * Math.PI * 2 * dt
    this.last.copy(this.v)
    this.g = 1 + this.f.length() / 20 + Math.max(0, climb - this.v.y) / 30
    this.load += (limit(0.42 + Math.abs(s.lift) * 0.2 + this.f.length() / 60 + (this.boosting ? 0.3 : 0), 0, 1.15) - this.load) * (1 - Math.exp(-dt * 5))
    return h
  }
}
