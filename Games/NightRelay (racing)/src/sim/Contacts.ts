import { addScaled, clamp, dot3, sat, set3, smooth, type V3, v3 } from '../core/math.ts'
import type { EventLog } from '../core/events.ts'
import { DT, TUNING } from '../data/tuning.ts'
import { newFrame, ROUTE, TRACK, TrackGraph } from '../track/TrackGraph.ts'
import type { CarState } from './CarState.ts'
import type { Vehicle } from './Vehicle.ts'

const V = TUNING.vehicle, HL = V.halfLength, HW = V.halfWidth
const P = v3(), N = v3(), CV = v3(), fr = newFrame()
const HULL: [number, number][] = [[-HW, -HL], [HW, -HL], [-HW, HL], [HW, HL], [-HW, -HL * 0.4], [HW, -HL * 0.4], [-HW, HL * 0.4], [HW, HL * 0.4]]

function wall(c: CarState, pen: number, side: number, log: EventLog): void {
  const v = c.v
  addScaled(v.pos, N, pen * 0.8)
  v.pointVel(P, CV)
  const vn = dot3(CV, N)
  if (vn >= 0) return
  const rx = (P.x - v.pos.x), rz = (P.z - v.pos.z), arm = rx * N.z - rz * N.x
  const spin = 0.55
  const j = -(1.12 * vn) / (1 / V.mass + arm * arm / V.inertiaYaw * spin)
  v.impulse(P, N, j, spin)
  // Glancing friction acts along the barrier only and is deliberately small.
  const tv = dot3(v.vel, v.frame.t), hard = smooth(4, 14, -vn)
  const cut = Math.min(Math.abs(tv) * 0.2, (0.075 + 0.16 * hard) * j / V.mass)
  addScaled(v.vel, v.frame.t, -Math.sign(tv) * cut)
  // Turn the nose gently toward the barrier tangent so a scrape never traps the car.
  const head = dot3(v.fwd, v.frame.r) * Math.sign(dot3(v.fwd, v.frame.t))
  if (head * side > 0) addScaled(v.ang, v.up, head * clamp(-vn * 0.12, 0.02, 0.5))
  const energy = 0.5 * V.mass * vn * vn
  v.contactForce = Math.max(v.contactForce, j / V.mass / DT / 60)
  v.scrape = 1
  if (vn < -2.2) { c.barrierHits++; log.emit('BarrierHit', { car: c.index, energy, side, speed: -vn, x: P.x, y: P.y, z: P.z }) }
  else if (c.scrapeWait <= 0) { c.scrapes++; c.scrapeWait = 0.12; log.emit('Scrape', { car: c.index, energy, side, x: P.x, y: P.y, z: P.z }) }
}

/** Hull against the road boundary, clearance rail and the wedge at the split. */
export function barrierContacts(c: CarState, log: EventLog): void {
  const v = c.v, edge = v.loc.edge, e = TRACK.edges[edge], f0 = v.frame
  c.scrapeWait = Math.max(0, c.scrapeWait - DT)
  // Broad phase from the center.
  const reach = HL * Math.abs(dot3(v.fwd, f0.r)) + HW + 0.3, prog = e.p0 + v.loc.s
  const special = edge === 0 && prog > ROUTE.railFrom - 6
  if (!special && v.loc.lat - reach > f0.left && v.loc.lat + reach < f0.right) return
  let worstL = 0, worstR = 0, li = -1, ri = -1
  for (let i = 0; i < HULL.length; i++) {
    const [hx, hz] = HULL[i]
    set3(P, v.pos.x + v.right.x * hx - v.fwd.x * hz, v.pos.y + v.right.y * hx - v.fwd.y * hz, v.pos.z + v.right.z * hx - v.fwd.z * hz)
    const s = clamp(v.loc.s - hz, 0, e.length)
    const f = TRACK.sample(edge, s, fr)
    const lat = (P.x - f.pos.x) * f.r.x + (P.y - f.pos.y) * f.r.y + (P.z - f.pos.z) * f.r.z
    let lo = f.left, hi = f.right
    if (edge === 0) {
      const p = e.p0 + s
      if (!c.reserved) lo = Math.max(lo, TrackGraph.railLat(p))
      const from = ROUTE.g1 - 46
      if (p > from) { // Tapered crash cushion: the allowed overlap shrinks to zero before the split.
        const mid = -(ROUTE.half + 0.3), allow = 1.5 * (1 - sat((p - from) / 38)), w = 0.3
        if (!c.reserved || v.loc.lat > mid) lo = Math.max(lo, mid + w - allow); else hi = Math.min(hi, mid - w + allow)
      }
    }
    if (lo - lat > worstL) { worstL = lo - lat; li = i }
    if (lat - hi > worstR) { worstR = lat - hi; ri = i }
  }
  for (let k = 0; k < 2; k++) {
    const i = k ? ri : li, pen = k ? worstR : worstL
    if (i < 0) continue
    const [hx, hz] = HULL[i]
    set3(P, v.pos.x + v.right.x * hx - v.fwd.x * hz, v.pos.y + v.right.y * hx - v.fwd.y * hz, v.pos.z + v.right.z * hx - v.fwd.z * hz)
    const s = clamp(v.loc.s - hz, 0, e.length), a = clamp(s - 1, 0, e.length), b = clamp(s + 1, 0, e.length)
    const f = TRACK.sample(edge, s, fr)
    let slope = 0
    if (k) slope = (TRACK.sample(edge, b, FA).right - TRACK.sample(edge, a, FB).right) / (b - a)
    else {
      const railed = edge === 0 && !c.reserved && TrackGraph.railLat(e.p0 + s) > f.left
      slope = railed ? (TrackGraph.railLat(Math.min(ROUTE.g1, e.p0 + b)) - TrackGraph.railLat(Math.max(ROUTE.railFrom, e.p0 + a))) / (b - a)
        : (TRACK.sample(edge, b, FA).left - TRACK.sample(edge, a, FB).left) / (b - a)
    }
    if (!Number.isFinite(slope) || Math.abs(slope) > 0.25) slope = clamp(slope || 0, -0.25, 0.25)
    const sg = k ? -1 : 1, l = Math.hypot(1, slope)
    set3(N, sg * (f.r.x - f.t.x * slope) / l, sg * (f.r.y - f.t.y * slope) / l, sg * (f.r.z - f.t.z * slope) / l)
    wall(c, Math.min(pen, 0.5), k ? 1 : -1, log)
  }
}
const FA = newFrame(), FB = newFrame()

const corner = (v: Vehicle, i: number, o: V3): V3 => {
  const sx = i & 1 ? HW : -HW, sz = i & 2 ? HL : -HL
  return set3(o, v.pos.x + v.right.x * sx - v.fwd.x * sz, v.pos.y + v.right.y * sx - v.fwd.y * sz, v.pos.z + v.right.z * sx - v.fwd.z * sz)
}
const D = v3(), AX = v3(), BEST = v3(), Q = v3(), VA = v3(), VB = v3()

/** Oriented box contact between two cars in the road plane, with a speculative sweep over one tick. */
export function carContact(a: CarState, b: CarState, log: EventLog): void {
  const A = a.v, B = b.v
  if (A.ghost > 0 || B.ghost > 0) return
  set3(D, B.pos.x - A.pos.x, B.pos.y - A.pos.y, B.pos.z - A.pos.z)
  if (D.x * D.x + D.z * D.z > 26 || Math.abs(dot3(D, A.frame.u)) > 1.5) return
  let sep = -1e9
  for (let k = 0; k < 4; k++) {
    const src = k < 2 ? A : B, ax = k & 1 ? src.fwd : src.right
    set3(AX, ax.x, 0, ax.z); const l = Math.hypot(AX.x, AX.z) || 1; AX.x /= l; AX.z /= l
    const d = D.x * AX.x + D.z * AX.z
    const ra = HW * Math.abs(A.right.x * AX.x + A.right.z * AX.z) + HL * Math.abs(A.fwd.x * AX.x + A.fwd.z * AX.z)
    const rb = HW * Math.abs(B.right.x * AX.x + B.right.z * AX.z) + HL * Math.abs(B.fwd.x * AX.x + B.fwd.z * AX.z)
    const g = Math.abs(d) - ra - rb
    if (g > sep) { sep = g; const s = d < 0 ? -1 : 1; set3(BEST, AX.x * s, 0, AX.z * s) }
  }
  const closing = (A.vel.x - B.vel.x) * BEST.x + (A.vel.z - B.vel.z) * BEST.z
  if (sep > 0 && closing * DT <= sep) return
  // Contact point: average of vertices of either box inside the other.
  let n = 0; set3(Q, 0, 0, 0)
  for (let k = 0; k < 8; k++) {
    const src = k < 4 ? A : B, oth = k < 4 ? B : A
    corner(src, k & 3, P)
    const dx = P.x - oth.pos.x, dy = P.y - oth.pos.y, dz = P.z - oth.pos.z
    if (Math.abs(dx * oth.right.x + dy * oth.right.y + dz * oth.right.z) < HW + 0.12 && Math.abs(dx * oth.fwd.x + dy * oth.fwd.y + dz * oth.fwd.z) < HL + 0.12) { addScaled(Q, P, 1); n++ }
  }
  if (n) set3(P, Q.x / n, Q.y / n, Q.z / n); else set3(P, (A.pos.x + B.pos.x) / 2, (A.pos.y + B.pos.y) / 2, (A.pos.z + B.pos.z) / 2)
  if (sep < 0) { addScaled(A.pos, BEST, sep * 0.45); addScaled(B.pos, BEST, -sep * 0.45) }
  A.pointVel(P, VA); B.pointVel(P, VB)
  const vn = (VA.x - VB.x) * BEST.x + (VA.z - VB.z) * BEST.z
  if (vn <= 0) return
  const spin = 0.3
  const ra = (P.x - A.pos.x) * BEST.z - (P.z - A.pos.z) * BEST.x, rb = (P.x - B.pos.x) * BEST.z - (P.z - B.pos.z) * BEST.x
  const j = 1.1 * vn / (2 / V.mass + (ra * ra + rb * rb) / V.inertiaYaw * spin)
  A.impulse(P, BEST, -j, spin); B.impulse(P, BEST, j, spin)
  const jolt = j / V.mass / DT / 60
  A.contactForce = Math.max(A.contactForce, jolt); B.contactForce = Math.max(B.contactForce, jolt)
  if ((a.contactWith[b.index] ?? -9) < log.tick - 60 && vn > 0.4) {
    a.contacts++; b.contacts++
    log.emit('CarContact', { car: a.index, target: b.index, energy: 0.5 * V.mass * vn * vn, x: P.x, y: P.y, z: P.z })
  }
  a.contactWith[b.index] = b.contactWith[a.index] = log.tick
}
