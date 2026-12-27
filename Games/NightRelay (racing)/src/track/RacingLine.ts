import { clamp, lerp, sat } from '../core/math.ts'
import { TUNING } from '../data/tuning.ts'
import { torqueCurve } from '../sim/Torque.ts'
import { type Branch, type EdgeId, type Loc, newFrame, newLoc, ROUTE, TRACK } from './TrackGraph.ts'

const V = TUNING.vehicle, G = TUNING.physics.gravity, RHO = TUNING.physics.airDensity
const STEP = 4, MARGIN = V.halfWidth + 0.95

/** Minimum-curvature line and feasible speed for one route variant, indexed by distance along that variant. */
export interface LineData {
  branch: Branch; n: number; offset: number[]
  edge: Uint8Array; s: Float64Array
  lo: Float64Array; hi: Float64Array; lat: Float64Array; kappa: Float64Array; speed: Float64Array
  /** Feasible speed when holding a constant lane instead of using the full road width. */
  laneSpeed: Float64Array
  /** The same two profiles before engine power is considered: only corners and braking points limit them. */
  ceil: Float64Array; laneCeil: Float64Array
}

/** Best wheel force over all gears at a speed. */
function driveForce(v: number): number {
  let f = 0
  for (const g of V.gears) { const rpm = v / V.wheelRadius * g * V.finalDrive * 9.5493; if (rpm < V.redline) f = Math.max(f, V.torquePeak * torqueCurve(rpm) * g * V.finalDrive / V.wheelRadius * V.driveEff) }
  return f + Math.min(V.hybridForce, V.hybridPower / Math.max(4, v))
}

function at(d: number, branch: Branch): Loc { const l = newLoc(); TRACK.walk(l, d, branch); return l }

function build(branch: Branch): LineData {
  const order: EdgeId[] = [0, branch === 'up' ? 2 : 1, 3]
  const offset = [0, 0, 0, 0]
  let total = 0
  for (const id of order) { offset[id] = total; total += TRACK.edges[id].length }
  const n = Math.floor(total / STEP) + 1
  const mk = () => new Float64Array(n)
  const L: LineData = { branch, n, offset, edge: new Uint8Array(n), s: mk(), lo: mk(), hi: mk(), lat: mk(), kappa: mk(), speed: mk(), laneSpeed: mk(), ceil: mk(), laneCeil: mk() }
  const cx = mk(), cz = mk(), rx = mk(), rz = mk(), mu = mk(), bank = mk(), vk = mk(), grade = mk()
  const f = newFrame()
  for (let i = 0; i < n; i++) {
    const loc = at(i * STEP, branch)
    TRACK.sample(loc.edge, loc.s, f)
    L.edge[i] = loc.edge; L.s[i] = loc.s
    cx[i] = f.pos.x; cz[i] = f.pos.z; rx[i] = f.r.x; rz[i] = f.r.z; mu[i] = f.mu; bank[i] = f.bank; grade[i] = f.grade
    let lo = f.left + MARGIN, hi = f.right - MARGIN
    const p = TRACK.edges[loc.edge].p0 + loc.s
    if (loc.edge === 0 && p > ROUTE.widenFrom - 160) {
      if (branch === 'low') lo = Math.max(lo, -ROUTE.half + MARGIN)
      else hi = Math.min(hi, lerp(ROUTE.half, -(ROUTE.half + 0.6), sat((p - (ROUTE.widenFrom - 40)) / 170)) - MARGIN)
    }
    if (loc.edge === 3 && p < ROUTE.taperTo + 60) {
      if (branch === 'low') hi = Math.min(hi, ROUTE.half - MARGIN)
      else lo = Math.max(lo, lerp(ROUTE.half + 0.6, -ROUTE.half, sat((p - ROUTE.g2 - 10) / 150)) + MARGIN)
    }
    // The express deck is measured from its own center.
    if (hi < lo + 0.4) { const m = (lo + hi) / 2; lo = m - 0.2; hi = m + 0.2 }
    L.lo[i] = lo; L.hi[i] = hi; L.lat[i] = clamp(0, lo, hi)
  }
  for (let i = 1; i < n - 1; i++) vk[i] = (grade[i + 1] - grade[i - 1]) / (2 * STEP)
  minimumCurvature(L, cx, cz, rx, rz)
  const X = (i: number) => cx[i] + rx[i] * L.lat[i], Z = (i: number) => cz[i] + rz[i] * L.lat[i]
  const k0 = mk()
  for (let i = 2; i < n - 2; i++) {
    const ax = X(i) - X(i - 2), az = Z(i) - Z(i - 2), bx = X(i + 2) - X(i), bz = Z(i + 2) - Z(i)
    k0[i] = 2 * (az * bx - ax * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz) * Math.hypot(ax + bx, az + bz) || 1)
  }
  for (let i = 0; i < n; i++) { let a = 0, w = 0; for (let j = -3; j <= 3; j++) { const q = i + j; if (q > 1 && q < n - 2) { const g = 4 - Math.abs(j); a += k0[q] * g; w += g } } L.kappa[i] = w ? a / w : 0 }
  const kLane = mk()
  for (let i = 0; i < n; i++) kLane[i] = TRACK.kappaAt(L.edge[i] as EdgeId, L.s[i])
  const profile = (kap: Float64Array, out: Float64Array): void => {
    // Corner speed from actual grip, bank, crest load and downforce.
    for (let i = 0; i < n; i++) {
      const k = Math.max(1e-5, Math.abs(kap[i])), m = mu[i] * 0.965
      const g = m * G + G * Math.sin(bank[i]) * Math.sign(kap[i])
      const aero = m * 0.5 * RHO * V.downforceArea / V.mass, crest = m * vk[i]
      out[i] = Math.min(82, Math.sqrt(g / Math.max(g / 6800, k - aero - crest)))
    }
    for (let i = n - 2; i >= 0; i--) {
      const v2 = out[i + 1] ** 2, lat = Math.min(1, v2 * Math.abs(kap[i]) / (mu[i] * G))
      const a = 0.9 * mu[i] * G * Math.sqrt(Math.max(0.12, 1 - lat * lat)) + 0.5 * RHO * V.dragArea * v2 / V.mass + G * grade[i]
      out[i] = Math.min(out[i], Math.sqrt(v2 + 2 * Math.max(2, a) * STEP))
    }
  }
  profile(L.kappa, L.speed); profile(kLane, L.laneSpeed); L.ceil.set(L.speed); L.laneCeil.set(L.laneSpeed)
  // Forward pass: what the car can actually reach, so a pace fraction applies to straights as well as corners.
  for (const [kap, out] of [[L.kappa, L.speed], [kLane, L.laneSpeed]] as const) {
    out[0] = Math.min(out[0], 30)
    for (let i = 1; i < n; i++) { const v = out[i - 1], lat = Math.min(1, v * v * Math.abs(kap[i]) / (mu[i] * G)); const a = Math.min(driveForce(v) / V.mass, mu[i] * G * Math.sqrt(1 - lat * lat * 0.95)) - 0.5 * RHO * V.dragArea * v * v / V.mass - V.rollingCoef * G - G * grade[i]; out[i] = Math.min(out[i], Math.sqrt(Math.max(64, v * v + 2 * a * STEP))) }
  }
  return L
}

/**
 * Minimizes the squared second difference of the driven path inside the lane bounds.
 * The unconstrained problem is pentadiagonal, so an active-set loop around a direct solve converges quickly.
 */
function minimumCurvature(L: LineData, cx: Float64Array, cz: Float64Array, rx: Float64Array, rz: Float64Array): void {
  const n = L.n, d0 = new Float64Array(n), d1 = new Float64Array(n), d2 = new Float64Array(n), rhs = new Float64Array(n)
  const add = (i: number, j: number, v: number) => { const k = Math.abs(i - j), m = Math.max(i, j); if (k === 0) d0[m] += v; else if (k === 1) d1[m] += v; else d2[m] += v }
  const w = [1, -2, 1]
  for (let i = 1; i < n - 1; i++) {
    const dx = cx[i - 1] - 2 * cx[i] + cx[i + 1], dz = cz[i - 1] - 2 * cz[i] + cz[i + 1]
    for (let a = 0; a < 3; a++) {
      const p = i - 1 + a
      rhs[p] -= w[a] * (rx[p] * dx + rz[p] * dz)
      for (let b = 0; b <= a; b++) { const q = i - 1 + b; add(p, q, w[a] * w[b] * (rx[p] * rx[q] + rz[p] * rz[q])) }
    }
  }
  // A faint pull to the lane center keeps long straights well conditioned.
  for (let i = 0; i < n; i++) { const e = 3e-6; d0[i] += e; rhs[i] += e * (L.lo[i] + L.hi[i]) / 2 }
  const active = new Int8Array(n), x = L.lat, W = 1e3
  const l1 = new Float64Array(n), l2 = new Float64Array(n), D = new Float64Array(n), y = new Float64Array(n)
  for (let it = 0; it < 120; it++) {
    for (let i = 0; i < n; i++) { // banded LDL^T
      const a0 = d0[i] + (active[i] ? W : 0), b = rhs[i] + (active[i] ? W * (active[i] < 0 ? L.lo[i] : L.hi[i]) : 0)
      const e2 = i > 1 ? d2[i] / D[i - 2] : 0
      const e1 = i > 0 ? (d1[i] - (i > 1 ? e2 * D[i - 2] * l1[i - 1] : 0)) / D[i - 1] : 0
      l1[i] = e1; l2[i] = e2
      D[i] = a0 - (i > 0 ? e1 * e1 * D[i - 1] : 0) - (i > 1 ? e2 * e2 * D[i - 2] : 0)
      y[i] = b - (i > 0 ? e1 * y[i - 1] : 0) - (i > 1 ? e2 * y[i - 2] : 0)
    }
    for (let i = n - 1; i >= 0; i--) x[i] = y[i] / D[i] - (i + 1 < n ? l1[i + 1] * x[i + 1] : 0) - (i + 2 < n ? l2[i + 2] * x[i + 2] : 0)
    let changed = 0
    for (let i = 0; i < n; i++) {
      if (active[i]) {
        // Release a bound when the bending force pulls back inside.
        const over = active[i] < 0 ? L.lo[i] - x[i] : x[i] - L.hi[i]
        if (over < -1e-9) { active[i] = 0; changed++ }
      } else if (x[i] < L.lo[i] - 1e-4) { active[i] = -1; changed++ } else if (x[i] > L.hi[i] + 1e-4) { active[i] = 1; changed++ }
    }
    if (!changed) break
  }
  for (let i = 0; i < n; i++) x[i] = clamp(x[i], L.lo[i], L.hi[i])
}

export const LINES: Record<Branch, LineData> = { low: build('low'), up: build('up') }

export function lineIndex(L: LineData, edge: EdgeId, s: number): number { return clamp((L.offset[edge] + s) / STEP, 0, L.n - 1.001) }
export function sampleLine(L: LineData, arr: 'lat' | 'lo' | 'hi' | 'kappa' | 'speed' | 'laneSpeed' | 'ceil' | 'laneCeil', idx: number): number {
  const c = clamp(idx, 0, L.n - 1.001), i = c | 0, a = c - i, v = L[arr]
  return v[i] * (1 - a) + v[i + 1] * a
}
export const LINE_STEP = STEP
