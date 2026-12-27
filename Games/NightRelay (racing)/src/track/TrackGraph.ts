import { clamp, lerp, sat, smooth, type V3, v3 } from '../core/math.ts'
import { TUNING } from '../data/tuning.ts'

/**
 * Road graph for Glasswater Run. Units are meters and radians.
 * Conventions: heading psi=0 faces -Z, +psi turns left. Curvature is positive to the left.
 * `lat` is positive to the driver's right. Positive bank raises the right edge.
 */
export type EdgeId = 0 | 1 | 2 | 3
export const TRUNK_A = 0, LOWER = 1, UPPER = 2, TRUNK_B = 3
export type Branch = 'low' | 'up'

export interface Edge {
  id: EdgeId; name: string; length: number; ds: number; count: number
  /** Shared race distance at both ends. Both branches map onto the same interval. */
  p0: number; p1: number
  x: Float64Array; y: Float64Array; z: Float64Array
  tx: Float64Array; ty: Float64Array; tz: Float64Array
  rx: Float64Array; ry: Float64Array; rz: Float64Array
  ux: Float64Array; uy: Float64Array; uz: Float64Array
  kappa: Float64Array; grade: Float64Array; bank: Float64Array
  left: Float64Array; right: Float64Array
  cover: Float32Array; mu: Float32Array; walled: Uint8Array
}

export interface Frame {
  pos: V3; t: V3; r: V3; u: V3
  kappa: number; grade: number; bank: number; left: number; right: number; cover: number; mu: number
}
export const newFrame = (): Frame => ({ pos: v3(), t: v3(), r: v3(), u: v3(), kappa: 0, grade: 0, bank: 0, left: -7, right: 7, cover: 0, mu: 1 })

export interface Loc { edge: EdgeId; s: number; lat: number; h: number }
export const newLoc = (): Loc => ({ edge: TRUNK_A, s: 0, lat: 0, h: 0 })

export const ROUTE = {
  start: -160, end: 8960, finish: 8400,
  tunnelIn: 2150, tunnelOut: 3510, g1: 3730, g2: 5290,
  bridgeIn: 5400, bridgeOut: 7400,
  widenFrom: 3560, widenTo: 3690, railFrom: 3640, railTo: 3724,
  half: 7.4, upHalf: 5.4, upCenter: -13.4, mergeCenter: 13.4, taperTo: 5500,
} as const

export const SECTORS = [0, 2150, 3730, 5350, 7400, 8400] as const
export const SECTOR_NAMES = ['Waterfront', 'Service tunnel', 'Harbor split', 'Cable bridge', 'Relay cliffs'] as const
export const GATES: readonly number[] = [0, 300, 650, 1100, 1600, 2150, 2700, 3200, 3730, 4100, 4600, 5050, 5350, 5900, 6500, 7000, 7400, 7900, 8400]

type Section = [length: number, kappa: number]
const deg = Math.PI / 180

/** Authored centerline: [end distance, signed curvature]. Lower road is the reference path. */
const REF: Section[] = (() => {
  const marks: [number, number][] = [
    [400, 0], [680, -1 / 330], [980, 1 / 1600], [1480, 1 / 400], [1640, 0], [1820, -1 / 450], [2250, 0],
    [2520, -1 / 320], [2940, 0], [3090, 1 / 125], [3230, 0], [3400, -1 / 260], [3880, 0],
    [4080, 1 / 226], [4170, 0], [4385, -1 / 243], [4655, 0], [4835, -1 / 206], [4925, 0], [5100, 1 / 215],
    [5420, 0], [5700, 1 / 1200], [5950, 1 / 520], [6050, 0], [6330, -1 / 480], [6430, 0], [6680, 1 / 500],
    [7150, 0], [7350, -1 / 600], [7560, 0], [7680, -1 / 240], [7820, -1 / 130], [7900, 0], [8000, 1 / 300], [8960, 0],
  ]
  let at: number = ROUTE.start
  return marks.map(([end, k]) => { const s: Section = [end - at, k]; at = end; return s })
})()

const REF_Y: [number, number][] = [
  [-200, 5], [600, 5], [880, 11], [1500, 11.5], [2050, 12.5], [2200, 12.5], [2580, 13.5], [2950, 1.4], [3230, 1.1], [3560, 3.6],
  [3730, 4], [3860, 2.6], [4300, 3], [4700, 5], [5100, 5.4], [5290, 7.6], [5400, 10], [5900, 26], [6400, 35], [6800, 34], [7400, 25],
  [7560, 23.5], [7700, 25], [7850, 21], [8050, 18], [9000, 18],
]

interface RawPath { n: number; ds: number; length: number; x: Float64Array; y: Float64Array; z: Float64Array; psi: Float64Array; k: Float64Array; g: Float64Array }

function gauss(src: Float64Array, sigma: number): Float64Array {
  const r = Math.ceil(sigma * 3), w = new Float64Array(r * 2 + 1), out = new Float64Array(src.length)
  let sum = 0
  for (let i = -r; i <= r; i++) sum += w[i + r] = Math.exp(-0.5 * (i / sigma) ** 2)
  for (let i = 0; i < src.length; i++) {
    let a = 0
    for (let j = -r; j <= r; j++) a += w[j + r] * src[clamp(i + j, 0, src.length - 1)]
    out[i] = a / sum
  }
  return out
}

/** Integrates curvature sections into a smooth arc-length parameterised path. */
function integrate(sections: Section[], heightAt: (s: number) => number, start: V3, psi0: number, kSigma: number, ySigma: number): RawPath {
  const length = sections.reduce((a, s) => a + s[0], 0)
  const n = Math.round(length), ds = length / n
  let k = new Float64Array(n + 1), y = new Float64Array(n + 1)
  const ends: number[] = []; sections.reduce((a, s, i) => ends[i] = a + s[0], 0)
  for (let i = 0; i <= n; i++) {
    // Average the step function over the sample's footprint so geometry varies continuously with section length.
    const a = Math.max(0, (i - 0.5) * ds), b = Math.min(length, (i + 0.5) * ds)
    let acc = 0
    for (let j = 0; j < sections.length; j++) {
      const lo = Math.max(a, j ? ends[j - 1] : 0), hi = Math.min(b, ends[j])
      if (hi > lo) acc += (hi - lo) * sections[j][1]
    }
    k[i] = acc / Math.max(1e-9, b - a)
    y[i] = heightAt(i * ds)
  }
  k = gauss(k, kSigma) as Float64Array<ArrayBuffer>; y = gauss(y, ySigma) as Float64Array<ArrayBuffer>
  const x = new Float64Array(n + 1), z = new Float64Array(n + 1), psi = new Float64Array(n + 1), g = new Float64Array(n + 1)
  x[0] = start.x; z[0] = start.z; psi[0] = psi0
  for (let i = 0; i <= n; i++) g[i] = (y[Math.min(n, i + 1)] - y[Math.max(0, i - 1)]) / ((Math.min(n, i + 1) - Math.max(0, i - 1)) * ds)
  for (let i = 1; i <= n; i++) {
    psi[i] = psi[i - 1] + (k[i] + k[i - 1]) * 0.5 * ds
    const m = (psi[i] + psi[i - 1]) * 0.5, dy = y[i] - y[i - 1], h = Math.sqrt(Math.max(0, ds * ds - dy * dy))
    x[i] = x[i - 1] - Math.sin(m) * h; z[i] = z[i - 1] - Math.cos(m) * h
  }
  return { n, ds, length, x, y, z, psi, k, g }
}

const piecewise = (knots: [number, number][]) => (d: number): number => {
  if (d <= knots[0][0]) return knots[0][1]
  for (let i = 1; i < knots.length; i++) if (d <= knots[i][0]) return lerp(knots[i - 1][1], knots[i][1], (d - knots[i - 1][0]) / (knots[i][0] - knots[i - 1][0]))
  return knots[knots.length - 1][1]
}

export const coverAt = (d: number): number => smooth(ROUTE.tunnelIn - 4, ROUTE.tunnelIn + 14, d) * (1 - smooth(ROUTE.tunnelOut - 14, ROUTE.tunnelOut + 4, d))

function halfWidth(d: number): number {
  if (d < 500) return lerp(9.6, 7.6, smooth(120, 500, d))
  if (d > 7980) return lerp(7.2, 8.8, smooth(7980, 8160, d))
  if (d > 7400) return lerp(7.6, 7.2, smooth(7400, 7480, d))
  return ROUTE.half
}

function makeEdge(id: EdgeId, name: string, raw: RawPath, i0: number, i1: number, p0: number, p1: number,
  bounds: (s: number, p: number) => [number, number], walled: (p: number) => boolean): Edge {
  const n = i1 - i0 + 1
  const f = () => new Float64Array(n)
  const e: Edge = {
    id, name, length: (n - 1) * raw.ds, ds: raw.ds, count: n, p0, p1,
    x: f(), y: f(), z: f(), tx: f(), ty: f(), tz: f(), rx: f(), ry: f(), rz: f(), ux: f(), uy: f(), uz: f(),
    kappa: f(), grade: f(), bank: f(), left: f(), right: f(), cover: new Float32Array(n), mu: new Float32Array(n), walled: new Uint8Array(n),
  }
  for (let j = 0; j < n; j++) {
    const i = i0 + j, psi = raw.psi[i], g = raw.g[i], c = Math.sqrt(1 - g * g), k = raw.k[i]
    const bank = 0.095 * Math.tanh(k * 230)
    e.x[j] = raw.x[i]; e.y[j] = raw.y[i]; e.z[j] = raw.z[i]
    const tx = -Math.sin(psi) * c, ty = g, tz = -Math.cos(psi) * c
    // Zero-twist right vector, then authored bank around the tangent.
    const r0x = Math.cos(psi), r0z = -Math.sin(psi)
    const u0x = -r0z * ty, u0y = r0z * tx - r0x * tz, u0z = r0x * ty
    const cb = Math.cos(bank), sb = Math.sin(bank)
    e.tx[j] = tx; e.ty[j] = ty; e.tz[j] = tz
    e.rx[j] = r0x * cb + u0x * sb; e.ry[j] = u0y * sb; e.rz[j] = r0z * cb + u0z * sb
    e.ux[j] = u0x * cb - r0x * sb; e.uy[j] = u0y * cb; e.uz[j] = u0z * cb - r0z * sb
    e.kappa[j] = k; e.grade[j] = g; e.bank[j] = bank
    const s = j * raw.ds, p = lerp(p0, p1, s / ((n - 1) * raw.ds))
    const [l, r] = bounds(s, p)
    e.left[j] = l; e.right[j] = r
    const cov = id === UPPER ? 0 : coverAt(p)
    e.cover[j] = cov
    e.mu[j] = lerp(TUNING.vehicle.wetGrip, TUNING.vehicle.dryGrip, cov)
    e.walled[j] = walled(p) ? 1 : 0
  }
  return e
}

function solveUpper(ref: RawPath): { raw: RawPath; error: number } {
  const i1 = ROUTE.g1 - ROUTE.start, i2 = ROUTE.g2 - ROUTE.start
  const at = (i: number, lat: number): V3 => v3(ref.x[i] + Math.cos(ref.psi[i]) * lat, ref.y[i], ref.z[i] - Math.sin(ref.psi[i]) * lat)
  const a = at(i1, ROUTE.upCenter), b = at(i2, ROUTE.mergeCenter)
  const dPsi = ref.psi[i2] - ref.psi[i1]
  const a1 = 25 * deg, a3 = 50 * deg, a2 = dPsi + a1 + a3
  const build = (u1: number, u2: number): RawPath => {
    const sec: Section[] = [[170, 0], [a1 * 420, -1 / 420], [u1, 0], [a2 * 380, 1 / 380], [u2, 0], [a3 * 128, -1 / 128], [110, 0]]
    const L = sec.reduce((q, s) => q + s[0], 0)
    const h = piecewise([[0, a.y], [25, a.y], [250, a.y + 13], [L * 0.45, a.y + 17], [L * 0.62, a.y + 17], [L - 330, a.y + 15], [L - 75, b.y], [L, b.y]])
    return integrate(sec, h, a, ref.psi[i1], 14, 26)
  }
  let u1 = 200, u2 = 200
  let raw = build(u1, u2)
  for (let it = 0; it < 12; it++) {
    const ex = raw.x[raw.n] - b.x, ez = raw.z[raw.n] - b.z
    if (Math.hypot(ex, ez) < 1e-4) break
    const p = build(u1 + 1, u2), q = build(u1, u2 + 1)
    const a11 = p.x[p.n] - raw.x[raw.n], a21 = p.z[p.n] - raw.z[raw.n], a12 = q.x[q.n] - raw.x[raw.n], a22 = q.z[q.n] - raw.z[raw.n]
    const det = a11 * a22 - a12 * a21
    u1 -= (ex * a22 - ez * a12) / det; u2 -= (ez * a11 - ex * a21) / det
    if (u1 < 1 || u2 < 1) throw new Error(`Express road does not close: straights ${u1.toFixed(1)}, ${u2.toFixed(1)}`)
    raw = build(u1, u2)
  }
  // Blend the tiny residual height so both deck ends meet the trunk exactly.
  const e0 = a.y - raw.y[0], e1 = b.y - raw.y[raw.n]
  for (let i = 0; i <= raw.n; i++) raw.y[i] += e0 * (1 - smooth(0, 120, i)) + e1 * smooth(raw.n - 120, raw.n, i)
  for (let i = 0; i <= raw.n; i++) raw.g[i] = (raw.y[Math.min(raw.n, i + 1)] - raw.y[Math.max(0, i - 1)]) / ((Math.min(raw.n, i + 1) - Math.max(0, i - 1)) * raw.ds)
  return { raw, error: Math.hypot(raw.x[raw.n] - b.x, raw.z[raw.n] - b.z) }
}

export class TrackGraph {
  readonly edges: Edge[]
  readonly closure: number

  constructor() {
    const R = ROUTE
    const ref = integrate(REF, s => piecewise(REF_Y)(s + R.start), v3(0, 0, 0), 0, 15, 36)
    // Center the world near the middle of the route so float precision is even at both ends.
    const mx = ref.x[4500], mz = ref.z[4500]
    for (let i = 0; i <= ref.n; i++) { ref.x[i] -= mx; ref.z[i] -= mz }
    const up = solveUpper(ref)
    this.closure = up.error
    const ix = (d: number) => d - R.start
    const out = R.half + 0.6 + 2 * R.upHalf
    this.edges = [
      makeEdge(0, 'approach', ref, 0, ix(R.g1), R.start, R.g1,
        (_s, p) => { const h = halfWidth(p); return [-lerp(h, out, smooth(R.widenFrom, R.widenTo, p)), h] }, p => p > R.tunnelIn && p < R.tunnelOut),
      makeEdge(1, 'port road', ref, ix(R.g1), ix(R.g2), R.g1, R.g2, () => [-R.half, R.half], p => p > 4080 && p < 4900),
      makeEdge(2, 'express', up.raw, 0, up.raw.n, R.g1, R.g2, () => [-R.upHalf, R.upHalf], () => false),
      makeEdge(3, 'bridge and cliffs', ref, ix(R.g2), ix(R.end), R.g2, R.end,
        (_s, p) => { const h = halfWidth(p); return [-h, lerp(out, h, smooth(R.g2 + 20, R.taperTo, p))] }, () => false),
    ]
  }

  /** Interpolated road frame. Extrapolates nothing: s is clamped to the edge. */
  sample(edge: EdgeId, s: number, o: Frame): Frame {
    const e = this.edges[edge]
    const f = clamp(s / e.ds, 0, e.count - 1.000001), i = f | 0, a = f - i, b = 1 - a, j = i + 1
    o.pos.x = e.x[i] * b + e.x[j] * a; o.pos.y = e.y[i] * b + e.y[j] * a; o.pos.z = e.z[i] * b + e.z[j] * a
    o.t.x = e.tx[i] * b + e.tx[j] * a; o.t.y = e.ty[i] * b + e.ty[j] * a; o.t.z = e.tz[i] * b + e.tz[j] * a
    o.r.x = e.rx[i] * b + e.rx[j] * a; o.r.y = e.ry[i] * b + e.ry[j] * a; o.r.z = e.rz[i] * b + e.rz[j] * a
    o.u.x = e.ux[i] * b + e.ux[j] * a; o.u.y = e.uy[i] * b + e.uy[j] * a; o.u.z = e.uz[i] * b + e.uz[j] * a
    o.kappa = e.kappa[i] * b + e.kappa[j] * a; o.grade = e.grade[i] * b + e.grade[j] * a; o.bank = e.bank[i] * b + e.bank[j] * a
    o.left = e.left[i] * b + e.left[j] * a; o.right = e.right[i] * b + e.right[j] * a
    o.cover = e.cover[i] * b + e.cover[j] * a; o.mu = e.mu[i] * b + e.mu[j] * a
    return o
  }

  kappaAt(edge: EdgeId, s: number): number { const e = this.edges[edge]; return e.kappa[clamp(Math.round(s / e.ds), 0, e.count - 1)] }

  progress(edge: EdgeId, s: number): number { const e = this.edges[edge]; return e.p0 + (e.p1 - e.p0) * sat(s / e.length) }

  /** Inverse of progress() along a chosen branch. */
  fromProgress(p: number, branch: Branch, o: Loc): Loc {
    const id: EdgeId = p < ROUTE.g1 ? 0 : p > ROUTE.g2 ? 3 : branch === 'up' ? 2 : 1
    const e = this.edges[id]
    o.edge = id; o.s = clamp((p - e.p0) / (e.p1 - e.p0), 0, 1) * e.length; return o
  }

  /** Move a distance in meters along the graph. At the split the given branch is used. */
  walk(loc: { edge: EdgeId; s: number }, ds: number, branch: Branch): void {
    let s = loc.s + ds, id = loc.edge
    for (let g = 0; g < 3; g++) {
      const L = this.edges[id].length
      if (s > L && id !== 3) { s -= L; id = id === 0 ? (branch === 'up' ? 2 : 1) : 3 }
      else if (s < 0 && id !== 0) { id = id === 3 ? (branch === 'up' ? 2 : 1) : 0; s += this.edges[id].length }
      else break
    }
    loc.edge = id; loc.s = clamp(s, 0, this.edges[id].length)
  }

  /**
   * Local search from the previous location. Graph identity is kept between ticks, so a car under the
   * express deck can never be matched to the deck itself.
   */
  locate(loc: Loc, p: V3, f: Frame): Loc {
    for (let hop = 0; hop < 3; hop++) {
      const e = this.edges[loc.edge]
      let s = loc.s, along = 0
      for (let it = 0; it < 3; it++) {
        this.sample(loc.edge, s, f)
        const dx = p.x - f.pos.x, dy = p.y - f.pos.y, dz = p.z - f.pos.z
        along = dx * f.t.x + dy * f.t.y + dz * f.t.z
        const lat = dx * f.r.x + dy * f.r.y + dz * f.r.z
        s += clamp(along / Math.max(0.3, 1 + f.kappa * lat), -40, 40)
        if (Math.abs(along) < 1e-4) break
        if (s < -0.0 || s > e.length) break
      }
      if (s > e.length && loc.edge !== 3) {
        this.lateral(loc, p, e.length, f)
        const over = s - e.length
        if (loc.edge === 0) loc.edge = loc.lat < -(ROUTE.half + 0.3) ? 2 : 1
        else loc.edge = 3
        loc.s = Math.min(over, 5)
        continue
      }
      if (s < 0 && loc.edge !== 0) {
        this.lateral(loc, p, 0, f)
        if (loc.edge === 3) loc.edge = loc.lat > ROUTE.half + 0.3 ? 2 : 1
        else loc.edge = 0
        loc.s = Math.max(this.edges[loc.edge].length - 5, this.edges[loc.edge].length + s)
        continue
      }
      this.lateral(loc, p, clamp(s, 0, e.length), f)
      return loc
    }
    this.lateral(loc, p, clamp(loc.s, 0, this.edges[loc.edge].length), f)
    return loc
  }

  private lateral(loc: Loc, p: V3, s: number, f: Frame): void {
    this.sample(loc.edge, s, f)
    const dx = p.x - f.pos.x, dy = p.y - f.pos.y, dz = p.z - f.pos.z
    loc.s = s
    loc.lat = dx * f.r.x + dy * f.r.y + dz * f.r.z
    loc.h = dx * f.u.x + dy * f.u.y + dz * f.u.z
  }

  /** World point for a road coordinate. */
  point(edge: EdgeId, s: number, lat: number, h: number, o: V3, f: Frame = scratch): V3 {
    this.sample(edge, s, f)
    o.x = f.pos.x + f.r.x * lat + f.u.x * h; o.y = f.pos.y + f.r.y * lat + f.u.y * h; o.z = f.pos.z + f.r.z * lat + f.u.z * h
    return o
  }

  /** Lateral position of the clearance rail while closed, or -Infinity where there is none. */
  static railLat(p: number): number {
    if (p < ROUTE.railFrom || p > ROUTE.g1) return -Infinity
    const from = -lerp(ROUTE.half, ROUTE.half + 0.6 + 2 * ROUTE.upHalf, smooth(ROUTE.widenFrom, ROUTE.widenTo, ROUTE.railFrom))
    return lerp(from, -ROUTE.half, sat((p - ROUTE.railFrom) / (ROUTE.railTo - ROUTE.railFrom)))
  }
}
const scratch = newFrame()

/** One immutable graph shared by simulation, AI and rendering. */
export const TRACK = new TrackGraph()
