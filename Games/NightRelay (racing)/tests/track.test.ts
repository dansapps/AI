import { describe, expect, it } from 'vitest'
import { GATES, newFrame, newLoc, ROUTE, SECTORS, TRACK } from '../src/track/TrackGraph.ts'
import { v3 } from '../src/core/math.ts'

const f = newFrame()
describe('road graph', () => {
  it('joins every edge without a seam', () => {
    const p = v3(), q = v3(), near = (a: [0 | 1 | 2 | 3, number, number], b: [0 | 1 | 2 | 3, number, number]) => { TRACK.point(...a, 0, p); TRACK.point(...b, 0, q); return Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) }
    const L = TRACK.edges.map(e => e.length)
    expect(near([0, L[0], 0], [1, 0, 0])).toBeLessThan(0.01); expect(near([0, L[0], ROUTE.upCenter], [2, 0, 0])).toBeLessThan(0.05)
    expect(near([1, L[1], 0], [3, 0, 0])).toBeLessThan(0.01); expect(near([2, L[2], 0], [3, 0, ROUTE.mergeCenter])).toBeLessThan(0.05)
  })
  it('keeps frames orthonormal', () => { for (const e of TRACK.edges) for (let s = 0; s < e.length; s += 37) { TRACK.sample(e.id, s, f); expect(Math.abs(f.r.x * f.t.x + f.r.y * f.t.y + f.r.z * f.t.z)).toBeLessThan(1e-3); expect(Math.hypot(f.u.x, f.u.y, f.u.z)).toBeCloseTo(1, 3); expect(f.u.y).toBeGreaterThan(0.95) } })
  it.each([1, -1])('tracks a point driven along both branches (direction %i)', dir => {
    for (const b of ['low', 'up'] as const) {
      const l = newLoc(), p = v3(), w = { edge: 0 as 0 | 1 | 2 | 3, s: 10 }; if (dir < 0) { w.edge = 3; w.s = 3000 } l.edge = w.edge; l.s = w.s
      let last = dir > 0 ? -1e9 : 1e9
      for (let i = 0; i < 11000; i++) { TRACK.walk(w, dir, b); TRACK.point(w.edge, w.s, 1.1, 0.4, p); TRACK.locate(l, p, f); const pr = TRACK.progress(l.edge, l.s); if (w.s > 1.5 && w.s < TRACK.edges[w.edge].length - 1.5) { expect(l.edge).toBe(w.edge); expect(Math.abs(l.lat - 1.1)).toBeLessThan(0.08) } expect(dir * (pr - last)).toBeGreaterThan(-0.05); last = pr }
    }
  })
  it('never matches a car under the overpass to the express deck', () => { const l = newLoc(), p = v3(); l.edge = 1; for (let s = 100; s < 260; s++) { TRACK.point(1, s, 0, 0.4, p); l.s = s; TRACK.locate(l, p, f); expect(l.edge).toBe(1); expect(Math.abs(l.h - 0.4)).toBeLessThan(0.01) } })
  it('clears the port road by more than five meters', () => { const up = TRACK.edges[2], lo = TRACK.edges[1]; let min = 1e9; for (let i = 60; i < up.count - 60; i++) for (let j = 0; j < lo.count; j += 2) if (Math.hypot(up.x[i] - lo.x[j], up.z[i] - lo.z[j]) < 11) min = Math.min(min, up.y[i] - lo.y[j]); expect(min).toBeGreaterThan(6.5) })
  it('orders gates and places sector lines on gates', () => { for (let i = 1; i < GATES.length; i++) expect(GATES[i]).toBeGreaterThan(GATES[i - 1]); for (const s of SECTORS) expect(GATES).toContain(s) })
})
