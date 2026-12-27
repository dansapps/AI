import { Matrix4, Quaternion, Vector3 as V } from 'three'
import type { State } from './physics'
const a = 6378137,
  e2 = 0.0066943799901413165
export function ecef(lon: number, lat: number, h = 0, out = new V()) {
  const sn = Math.sin(lat),
    cs = Math.cos(lat),
    n = a / Math.sqrt(1 - e2 * sn * sn)
  return out.set((n + h) * cs * Math.cos(lon), (n + h) * cs * Math.sin(lon), (n * (1 - e2) + h) * sn)
}
export function geodetic(p: V) {
  const r = Math.hypot(p.x, p.y),
    lon = Math.atan2(p.y, p.x)
  let lat = Math.atan2(p.z, r * (1 - e2)),
    h = 0
  for (let k = 0; k < 5; k++) {
    const n = a / Math.sqrt(1 - e2 * Math.sin(lat) ** 2)
    h = r / Math.cos(lat) - n
    lat = Math.atan2(p.z, r * (1 - (e2 * n) / (n + h)))
  }
  return { lon, lat, h }
}
// Local east/up/south tangent basis to WGS84 Earth-centered, Earth-fixed.
export function basis(lon: number, lat: number) {
  const u = Math.cos(lon),
    v = Math.sin(lon),
    s = Math.sin(lat),
    c = Math.cos(lat)
  return new Matrix4()
    .makeBasis(new V(-v, u, 0), new V(c * u, c * v, s), new V(s * u, s * v, -c))
    .setPosition(ecef(lon, lat))
}
export function rebase(s: State, from: Matrix4, to: Matrix4) {
  const transform = to.clone().invert().multiply(from),
    rot = new Quaternion().setFromRotationMatrix(transform)
  s.p.applyMatrix4(transform)
  s.v.applyQuaternion(rot)
  s.q.premultiply(rot).normalize()
  s.wind.applyQuaternion(rot)
  s.e.setFromQuaternion(s.q, 'YXZ')
  s.bristles.forEach((b) => b.applyQuaternion(rot))
  if (s.hold) {
    s.hold.p.applyMatrix4(transform)
    const dir = new V(-Math.sin(s.hold.yaw), 0, -Math.cos(s.hold.yaw)).applyQuaternion(rot)
    s.hold.yaw = Math.atan2(-dir.x, -dir.z)
  }
  return rot
}
