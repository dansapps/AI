import { describe, expect, it } from 'vitest'
import { GLASS, LAYOUT } from '../src/render/CockpitGeo.ts'
import { WIPER_ARC } from '../src/render/Glass.ts'

describe('windshield wipers', () => {
  const [[lx, lw], [rx, rw]] = LAYOUT.wipers, [L, R] = LAYOUT.wiperLen, at = (x: number, w: number, r: number, a: number) => [x + Math.cos(a) * r, w + Math.sin(a) * r]
  const sweep = Array.from({ length: 41 }, (_, i) => i / 40), left = (s: number) => WIPER_ARC[0] + (WIPER_ARC[1] - WIPER_ARC[0]) * s, right = (s: number) => WIPER_ARC[0] + (WIPER_ARC[1] - 0.16 - WIPER_ARC[0]) * s
  it('has two blades of similar length', () => { expect(R / L).toBeGreaterThan(0.88); expect(R / L).toBeLessThan(1.05) })
  it('keeps both blades on the glass through the whole sweep', () => { for (const s of sweep) for (const [x, w] of [at(lx, lw, L, left(s)), at(rx, rw, R, right(s))]) { expect(Math.abs(x)).toBeLessThan(GLASS.half0); expect(w).toBeGreaterThan(0); expect(w).toBeLessThan(GLASS.height) } })
  it('never crosses the blades', () => {
    // The left blade must pass above every point of the right one wherever they overlap.
    for (const s of sweep) for (let r = 0; r <= R; r += 0.05) { const [x, w] = at(rx, rw, r, right(s)), t = (x - lx) / Math.cos(left(s)); if (Math.cos(left(s)) > 0.05 && t > 0 && t < L) expect(lw + Math.sin(left(s)) * t).toBeGreaterThan(w + 0.008) }
  })
})
