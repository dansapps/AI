import { Vector3 } from 'three'
import type { State, Input } from './physics'
import { limit, wrap, A } from './aircraft'
const error = new Vector3()
export function hover(s: State) {
  if (!s.assisted) return 'Enable assistance first'
  if (s.hold) {
    s.hold = null
    return 'Hover released'
  }
  if (s.contacts || s.agl < 1.35) return 'Lift off before engaging hover hold'
  if (s.v.length() > 5) return 'Slow down for hover'
  s.hold = { p: s.p.clone(), yaw: s.e.y, gain: 0, integral: 0 }
  return 'Hover hold'
}
export function guide(s: State, i: Input, dt: number) {
  Object.assign(s.raw, i)
  const t = s.trim,
    a = s.assist,
    d = s.command
  if (
    s.hold &&
    (!s.assisted ||
      Math.max(Math.abs(i.pitch), Math.abs(i.bank), Math.abs(i.pedal), Math.abs(i.collective)) > 0.08)
  ) {
    t.collective = d.collective
    s.hold = null
  }
  t.collective = limit(t.collective + i.collective * 0.19 * dt, 0, 1)
  a.pitch = a.bank = a.pedal = a.collective = 0
  if (s.assisted) {
    const { w, e, hold: h } = s
    const speed = -s.air.z
    let pitch = -0.0000611 * speed * Math.abs(speed),
      roll = (s.tail + s.fin) / Math.max(s.thrust, 13240) - t.bank * A.tilt
    let yawRate =
      (limit(speed / 12, 0, 1) * 9.81 * Math.tan(limit(e.z - roll, -0.7, 0.7))) / Math.max(13, speed)
    if (h) {
      h.gain = Math.min(1, h.gain + dt * 1.8)
      error.copy(h.p).sub(s.p).multiplyScalar(0.24).addScaledVector(s.v, -0.88)
      const sn = Math.sin(e.y),
        cs = Math.cos(e.y)
      pitch += limit(error.z * cs + error.x * sn, -2, 2) * 0.102 * h.gain
      roll -= limit(error.x * cs - error.z * sn, -2, 2) * 0.102 * h.gain
      yawRate = limit(wrap(h.yaw - e.y) * 1.3, -0.55, 0.55)
      const errorY = h.p.y - s.p.y
      const drive = 0.028 * errorY - 0.053 * s.v.y
      if (Math.abs(drive + h.integral) < 0.18 || Math.sign(errorY) !== Math.sign(drive + h.integral))
        h.integral = limit(h.integral + errorY * dt * 0.004, -0.13, 0.13)
      a.collective = limit((drive + h.integral) * h.gain, -0.18, 0.18)
    }
    const f = limit((s.thrust - 2600) / 10000, 0, 1)
    a.pitch = limit((pitch - e.x) * 3.1 - 1.86 * w.x, -2, 2) * f
    a.bank = limit((roll - e.z) * 2.85 - 1.26 * w.z, -2, 2) * f
    a.pedal =
      limit(
        (s.reaction - s.fin * 4.35) /
          (A.tailArm * A.tailLimit * Math.max(0.5, ((s.rpm / A.rpm) ** 2 * s.density) / A.rho)) -
          0.72 * (w.y - yawRate),
        -0.75,
        0.88,
      ) - t.pedal
  }
  d.pitch = limit(t.pitch + a.pitch + (s.assisted ? limit(i.pitch * 1.28, -0.85, 0.85) : i.pitch * 0.46))
  d.bank = limit(t.bank + a.bank + (s.assisted ? limit(i.bank * 1.5, -0.92, 0.92) : i.bank * 0.46))
  d.pedal = limit(t.pedal + a.pedal + i.pedal * 0.56)
  d.collective = limit(t.collective + a.collective, 0, 1)
}
