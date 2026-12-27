export interface V3 { x: number; y: number; z: number }
export interface Q4 { x: number; y: number; z: number; w: number }

export const v3 = (x = 0, y = 0, z = 0): V3 => ({ x, y, z })
export const q4 = (): Q4 => ({ x: 0, y: 0, z: 0, w: 1 })
export const set3 = (o: V3, x: number, y: number, z: number): V3 => { o.x = x; o.y = y; o.z = z; return o }
export const copy3 = (o: V3, a: V3): V3 => { o.x = a.x; o.y = a.y; o.z = a.z; return o }
export const dot3 = (a: V3, b: V3): number => a.x * b.x + a.y * b.y + a.z * b.z
export const len3 = (a: V3): number => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z)
export const dist3 = (a: V3, b: V3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
export const addScaled = (o: V3, a: V3, k: number): V3 => { o.x += a.x * k; o.y += a.y * k; o.z += a.z * k; return o }
export const cross3 = (o: V3, a: V3, b: V3): V3 => {
  const x = a.y * b.z - a.z * b.y, y = a.z * b.x - a.x * b.z, z = a.x * b.y - a.y * b.x
  o.x = x; o.y = y; o.z = z; return o
}
export const norm3 = (o: V3): V3 => { const l = len3(o) || 1; o.x /= l; o.y /= l; o.z /= l; return o }

/** Rotate v by q into o. */
export const rotate = (o: V3, q: Q4, v: V3): V3 => {
  const tx = 2 * (q.y * v.z - q.z * v.y), ty = 2 * (q.z * v.x - q.x * v.z), tz = 2 * (q.x * v.y - q.y * v.x)
  const x = v.x + q.w * tx + q.y * tz - q.z * ty
  const y = v.y + q.w * ty + q.z * tx - q.x * tz
  const z = v.z + q.w * tz + q.x * ty - q.y * tx
  o.x = x; o.y = y; o.z = z; return o
}
export const normQ = (q: Q4): Q4 => { const l = Math.hypot(q.x, q.y, q.z, q.w) || 1; q.x /= l; q.y /= l; q.z /= l; q.w /= l; return q }
/** Quaternion from an orthonormal basis (right, up, back). */
export const basisQ = (o: Q4, r: V3, u: V3, b: V3): Q4 => {
  const t = r.x + u.y + b.z
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; o.w = s / 4; o.x = (u.z - b.y) / s; o.y = (b.x - r.z) / s; o.z = (r.y - u.x) / s }
  else if (r.x > u.y && r.x > b.z) { const s = Math.sqrt(1 + r.x - u.y - b.z) * 2; o.w = (u.z - b.y) / s; o.x = s / 4; o.y = (u.x + r.y) / s; o.z = (b.x + r.z) / s }
  else if (u.y > b.z) { const s = Math.sqrt(1 + u.y - r.x - b.z) * 2; o.w = (b.x - r.z) / s; o.x = (u.x + r.y) / s; o.y = s / 4; o.z = (b.y + u.z) / s }
  else { const s = Math.sqrt(1 + b.z - r.x - u.y) * 2; o.w = (r.y - u.x) / s; o.x = (b.x + r.z) / s; o.y = (b.y + u.z) / s; o.z = s / 4 }
  return normQ(o)
}
export const nlerpQ = (o: Q4, a: Q4, b: Q4, t: number): Q4 => {
  const s = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -1 : 1
  o.x = a.x + (b.x * s - a.x) * t; o.y = a.y + (b.y * s - a.y) * t; o.z = a.z + (b.z * s - a.z) * t; o.w = a.w + (b.w * s - a.w) * t
  return normQ(o)
}

export const clamp = (v: number, a: number, b: number): number => v < a ? a : v > b ? b : v
export const sat = (v: number): number => v < 0 ? 0 : v > 1 ? 1 : v
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const smooth = (a: number, b: number, v: number): number => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t) }
export const approach = (v: number, target: number, step: number): number => v < target ? Math.min(target, v + step) : Math.max(target, v - step)
/** Frame-rate independent exponential smoothing factor. */
export const damp = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt)

/** Small seeded generator. Every driver owns a separate stream. */
export class Rng {
  private s: number
  constructor(seed: number) { this.s = (seed ^ 0x9e3779b9) >>> 0; for (let i = 0; i < 4; i++) this.next() }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0
    let t = this.s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  range(a: number, b: number): number { return a + (b - a) * this.next() }
  chance(p: number): boolean { return this.next() < p }
}
