import { newFrame, newLoc, ROUTE, TRACK, type EdgeId, type Branch } from '../track/TrackGraph.ts'
import { v3 } from '../core/math.ts'

export type LampKind = 'mast' | 'street' | 'tunnel' | 'flood' | 'rail' | 'bridge' | 'cliff' | 'station'
export interface Lamp { x: number; y: number; z: number; r: number; g: number; b: number; i: number; p: number; edge: EdgeId; s: number; lat: number; h: number; side: number; kind: LampKind }

export const LAMP_COLOR: Record<LampKind, [number, number, number]> = {
  mast: [1, 0.86, 0.66], street: [1, 0.76, 0.48], tunnel: [1, 0.47, 0.1], flood: [0.82, 1, 0.9], rail: [1, 0.8, 0.55], bridge: [0.72, 0.87, 1], cliff: [1, 0.72, 0.42], station: [0.85, 0.93, 1],
}
const f = newFrame(), P = v3()

function build(): Lamp[] {
  const out: Lamp[] = []
  const add = (edge: EdgeId, s: number, lat: number, h: number, i: number, kind: LampKind, side: number) => {
    TRACK.point(edge, s, lat, h, P, f)
    const [r, g, b] = LAMP_COLOR[kind]
    out.push({ x: P.x, y: P.y, z: P.z, r, g, b, i, p: TRACK.edges[edge].p0 + (edge === 2 ? s / TRACK.edges[2].length * (ROUTE.g2 - ROUTE.g1) : s), edge, s, lat, h, side, kind })
  }
  const run = (p0: number, p1: number, step: number, branch: Branch, fn: (e: EdgeId, s: number, i: number, p: number) => void) => {
    let i = 0
    for (let p = p0; p < p1; p += step, i++) { const l = TRACK.fromProgress(p, branch, newLoc()); fn(l.edge, l.s, i, p) }
  }
  run(-140, 640, 40, 'low', (e, s, i) => { const sd = i & 1 ? 1 : -1; TRACK.sample(e, s, f); add(e, s, (sd > 0 ? f.right : f.left) - sd * 1.4, 10.5, 330, 'mast', sd) })
  run(668, 2130, 36, 'low', (e, s) => { TRACK.sample(e, s, f); add(e, s, f.left + 2, 9, 235, 'street', -1) })
  run(2160, 3506, 24, 'low', (e, s, _i, p) => { TRACK.sample(e, s, f); add(e, s, -3.1, 5.62, 62, 'tunnel', -1); add(e, s, 3.1, 5.62, 62, 'tunnel', 1); void p })
  run(3540, 3720, 45, 'low', (e, s) => { TRACK.sample(e, s, f); add(e, s, f.right - 1.6, 11, 330, 'flood', 1) })
  run(3760, 5290, 42, 'low', (e, s, i) => { const sd = i & 1 ? 1 : -1; if (s > 130 && s < 235) return; add(e, s, sd * 5.6, 11, 330, 'flood', sd) })
  run(3760, 5280, 30, 'up', (e, s) => add(e, s, 4.4, 7, 140, 'rail', 1))
  run(5330, 5410, 40, 'low', (e, s) => { TRACK.sample(e, s, f); add(e, s, f.left + 1.6, 10, 300, 'bridge', -1) })
  run(5424, 7400, 32, 'low', (e, s, i) => { const sd = i & 1 ? 1 : -1; TRACK.sample(e, s, f); add(e, s, (sd > 0 ? f.right : f.left) - sd * 1.6, 9.5, 250, 'bridge', sd) })
  run(7420, 8130, 38, 'low', (e, s) => { TRACK.sample(e, s, f); add(e, s, f.left + 1.2, 7, 135, 'cliff', -1) })
  run(8150, 8900, 30, 'low', (e, s, i) => { const sd = i & 1 ? 1 : -1; TRACK.sample(e, s, f); add(e, s, (sd > 0 ? f.right : f.left) - sd * 1.6, 11, 340, 'station', sd) })
  return out.sort((a, b) => a.p - b.p)
}
export const LAMP_LIST: readonly Lamp[] = build()

const BUCKET = 50, ORIGIN = -400
const buckets: Lamp[][] = []
for (const l of LAMP_LIST) { const k = Math.floor((l.p - ORIGIN) / BUCKET); (buckets[k] ??= []).push(l) }

/** Diffuse irradiance from fixed lamps. Every fixture throws its light downward. */
export function lampIrradiance(x: number, y: number, z: number, nx: number, ny: number, nz: number, p: number, edge: number, o: number[]): void {
  o[0] = o[1] = o[2] = 0
  const k = Math.floor((p - ORIGIN) / BUCKET)
  for (let q = k - 1; q <= k + 1; q++) {
    const b = buckets[q]; if (!b) continue
    for (const l of b) {
      if ((edge === 1 && l.edge === 2) || (edge === 2 && l.edge === 1)) continue
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz + 0.6
      if (d2 > 5200) continue
      const d = Math.sqrt(d2), nl = (dx * nx + dy * ny + dz * nz) / d
      const down = dy / d
      const wrap = l.kind === 'tunnel' ? Math.max(0.1, nl * 0.75 + 0.25) : Math.max(0, nl)
      if (wrap <= 0) continue
      const spot = l.kind === 'tunnel' ? 0.3 + 0.7 * Math.max(0, down) : Math.pow(Math.max(0, down), 1.3)
      const e = l.i * wrap * spot / d2
      o[0] += e * l.r; o[1] += e * l.g; o[2] += e * l.b
    }
  }
}

/** Strongest lamps at a point, for moving objects. */
export function nearestLamps(x: number, y: number, z: number, p: number, edge: number, n: number, out: Lamp[]): number {
  const k = Math.floor((p - ORIGIN) / BUCKET)
  let c = 0
  for (let q = k - 1; q <= k + 1; q++) {
    const b = buckets[q]; if (!b) continue
    for (const l of b) {
      if ((edge === 1 && l.edge === 2) || (edge === 2 && l.edge === 1)) continue
      const w = l.i / ((l.x - x) ** 2 + (l.y - y) ** 2 + (l.z - z) ** 2 + 2)
      let i = c < n ? c++ : n
      while (i > 0 && (i === n || w > weights[i - 1])) { if (i === n && w <= weights[n - 1]) break; if (i < n) { weights[i] = weights[i - 1]; out[i] = out[i - 1] } i--; if (i === 0 || w <= weights[i - 1]) break }
      if (i < n) { weights[i] = w; out[i] = l }
    }
  }
  return c
}
const weights = new Float64Array(16)
