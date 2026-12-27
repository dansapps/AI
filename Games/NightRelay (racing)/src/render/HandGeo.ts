import * as THREE from 'three'
import { clamp } from '../core/math.ts'

/** Gloved right hand in its grip pose. Centimeters: origin on the rim, x outward, y along the rim, z toward the driver. */
type P = [number, number, number]
interface Bone { name: string; parent: string; at: P }
interface Cap { a: P; b: P; ra: number; rb: number; bone: string; k: number }
const J = {
  wrist: [5.9, -6.6, 5.0] as P, arm: [7.2, -10.6, 9.4] as P,
  i0: [4.35, 3.1, 0.6] as P, i1: [2.7, 3.5, -3.25] as P, i2: [-0.35, 3.5, -3.55] as P, i3: [-1.95, 3.35, -1.9] as P,
  m0: [4.9, 0.95, 0.15] as P, m1: [3.0, 1.2, -3.75] as P, m2: [-0.3, 1.25, -3.8] as P, m3: [-2.05, 1.15, -1.95] as P,
  r0: [4.85, -1.2, 0.1] as P, r1: [2.85, -1.1, -3.6] as P, r2: [-0.3, -1.0, -3.65] as P, r3: [-1.95, -1.0, -1.9] as P,
  p0: [4.4, -3.15, 0.45] as P, p1: [2.4, -3.2, -2.95] as P, p2: [-0.2, -3.05, -3.15] as P, p3: [-1.7, -2.95, -1.8] as P,
  t0: [4.7, -3.2, 4.2] as P, t1: [2.9, 0.2, 4.1] as P, t2: [0.75, 2.75, 3.35] as P, t3: [-1.15, 4.35, 2.75] as P,
}
export const HAND_BONES: Bone[] = [
  { name: 'hand', parent: '', at: J.wrist }, { name: 'index1', parent: 'hand', at: J.i0 }, { name: 'index2', parent: 'index1', at: J.i1 }, { name: 'index3', parent: 'index2', at: J.i2 },
  { name: 'middle1', parent: 'hand', at: J.m0 }, { name: 'ring1', parent: 'hand', at: J.r0 }, { name: 'little1', parent: 'hand', at: J.p0 }, { name: 'thumb1', parent: 'hand', at: J.t1 }, { name: 'thumb2', parent: 'thumb1', at: J.t2 },
]
const caps: Cap[] = [
  // Palm and back of the hand
  { a: J.wrist, b: [4.7, 1.9, 1.7], ra: 2.15, rb: 1.5, bone: 'hand', k: 1.4 }, { a: J.wrist, b: [5.05, -1.2, 1.4], ra: 2.2, rb: 1.6, bone: 'hand', k: 1.4 }, { a: J.wrist, b: [4.7, -3.0, 1.5], ra: 2.1, rb: 1.45, bone: 'hand', k: 1.4 },
  { a: J.wrist, b: J.t0, ra: 2.0, rb: 1.75, bone: 'hand', k: 1.2 }, { a: J.arm, b: J.wrist, ra: 2.7, rb: 2.25, bone: 'hand', k: 1.0 },
  { a: J.t0, b: J.t1, ra: 1.65, rb: 1.22, bone: 'hand', k: 1.0 }, { a: J.t1, b: J.t2, ra: 1.2, rb: 1.05, bone: 'thumb1', k: 0.45 }, { a: J.t2, b: J.t3, ra: 1.05, rb: 0.88, bone: 'thumb2', k: 0.3 },
  { a: [4.8, 1.8, 1.9], b: J.i0, ra: 1.35, rb: 1.16, bone: 'hand', k: 0.8 }, { a: J.i0, b: J.i1, ra: 1.12, rb: 0.98, bone: 'index1', k: 0.4 }, { a: J.i1, b: J.i2, ra: 0.98, rb: 0.9, bone: 'index2', k: 0.2 }, { a: J.i2, b: J.i3, ra: 0.9, rb: 0.78, bone: 'index3', k: 0.2 },
  { a: J.m0, b: J.m1, ra: 1.18, rb: 1.02, bone: 'middle1', k: 0.4 }, { a: J.m1, b: J.m2, ra: 1.02, rb: 0.94, bone: 'middle1', k: 0.2 }, { a: J.m2, b: J.m3, ra: 0.94, rb: 0.8, bone: 'middle1', k: 0.2 },
  { a: J.r0, b: J.r1, ra: 1.12, rb: 0.97, bone: 'ring1', k: 0.4 }, { a: J.r1, b: J.r2, ra: 0.97, rb: 0.9, bone: 'ring1', k: 0.2 }, { a: J.r2, b: J.r3, ra: 0.9, rb: 0.78, bone: 'ring1', k: 0.2 },
  { a: J.p0, b: J.p1, ra: 1.0, rb: 0.86, bone: 'little1', k: 0.4 }, { a: J.p1, b: J.p2, ra: 0.86, rb: 0.8, bone: 'little1', k: 0.2 }, { a: J.p2, b: J.p3, ra: 0.8, rb: 0.7, bone: 'little1', k: 0.2 },
]
/** Padded knuckles, cuff and seams are modeled in the field itself. */
const pads: { c: P; r: P; k: number }[] = [
  { c: [5.45, 3.0, 0.35], r: [0.62, 0.95, 1.2], k: 0.25 }, { c: [6.05, 0.95, -0.05], r: [0.62, 0.95, 1.25], k: 0.25 }, { c: [5.95, -1.2, -0.1], r: [0.6, 0.9, 1.2], k: 0.25 }, { c: [5.35, -3.1, 0.3], r: [0.55, 0.8, 1.1], k: 0.25 },
  { c: [3.55, 3.55, -2.6], r: [0.45, 0.72, 0.95], k: 0.15 }, { c: [3.95, 1.2, -3.0], r: [0.45, 0.75, 0.95], k: 0.15 }, { c: [3.8, -1.15, -2.9], r: [0.45, 0.7, 0.95], k: 0.15 }, { c: [3.2, -3.2, -2.35], r: [0.42, 0.62, 0.85], k: 0.15 },
]
const seg = (x: number, y: number, z: number, c: Cap): number => {
  const bx = c.b[0] - c.a[0], by = c.b[1] - c.a[1], bz = c.b[2] - c.a[2], px = x - c.a[0], py = y - c.a[1], pz = z - c.a[2]
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1)
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (c.ra + (c.rb - c.ra) * t)
}
const smin = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
function field(x: number, y: number, z: number): number {
  let d = 1e3
  for (const c of caps) d = smin(d, seg(x, y, z, c), c.k)
  for (const p of pads) { const dx = (x - p.c[0]) / p.r[0], dy = (y - p.c[1]) / p.r[1], dz = (z - p.c[2]) / p.r[2], l = Math.hypot(dx, dy, dz); d = smin(d, (l - 1) * Math.min(p.r[0], p.r[1], p.r[2]), p.k) }
  // Cuff band and a stitched groove above it.
  const ax = J.arm[0] - J.wrist[0], ay = J.arm[1] - J.wrist[1], az = J.arm[2] - J.wrist[2], al = Math.hypot(ax, ay, az), t = ((x - J.wrist[0]) * ax + (y - J.wrist[1]) * ay + (z - J.wrist[2]) * az) / al
  if (t > -0.8) { const g = Math.exp(-((t - 0.7) ** 2) * 14) * 0.16 - Math.exp(-((t - 0.05) ** 2) * 60) * 0.1; d -= g }
  if (t > 4.9) d = Math.max(d, t - 5.4)
  return d
}

/** Surface nets over the glove field, with gradient normals and nearest-bone skin weights. */
export function buildHand(cell = 0.3): { geometry: THREE.BufferGeometry; bones: Bone[] } {
  const lo: P = [-3.6, -14, -5.6], hi: P = [10.6, 6.4, 13.6], n = lo.map((l, i) => Math.ceil((hi[i] - l) / cell) + 1) as P
  const v = new Float32Array(n[0] * n[1] * n[2]), id = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k)
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) v[id(i, j, k)] = field(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell)
  const map = new Int32Array(v.length).fill(-1), pos: number[] = [], idx: number[] = []
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = 0, x = 0, y = 0, z = 0
    for (let e = 0; e < 12; e++) { const [a, b] = EDGES[e], va = v[id(i + (a & 1), j + (a >> 1 & 1), k + (a >> 2))], vb = v[id(i + (b & 1), j + (b >> 1 & 1), k + (b >> 2))]; if (va < 0 === vb < 0) continue; const t = va / (va - vb); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; c++ }
    if (!c) continue
    map[id(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / c) * cell, lo[1] + (j + y / c) * cell, lo[2] + (k + z / c) * cell)
  }
  const q = (a: number, b: number, c: number, d: number, f: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c) }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const a = v[id(i, j, k)] < 0
    if (a !== v[id(i + 1, j, k)] < 0) q(map[id(i, j - 1, k - 1)], map[id(i, j, k - 1)], map[id(i, j, k)], map[id(i, j - 1, k)], a)
    if (a !== v[id(i, j + 1, k)] < 0) q(map[id(i - 1, j, k - 1)], map[id(i - 1, j, k)], map[id(i, j, k)], map[id(i, j, k - 1)], a)
    if (a !== v[id(i, j, k + 1)] < 0) q(map[id(i - 1, j - 1, k)], map[id(i, j - 1, k)], map[id(i, j, k)], map[id(i - 1, j, k)], a)
  }
  const N = pos.length / 3, nor = new Float32Array(N * 3), si = new Uint16Array(N * 4), sw = new Float32Array(N * 4), out = new Float32Array(N * 3), ao = new Float32Array(N), uv = new Float32Array(N * 2)
  const names = HAND_BONES.map(b => b.name)
  for (let i = 0; i < N; i++) {
    let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; const e = 0.06
    let gx = field(x + e, y, z) - field(x - e, y, z), gy = field(x, y + e, z) - field(x, y - e, z), gz = field(x, y, z + e) - field(x, y, z - e); const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l
    const d = field(x, y, z); x -= gx * d; y -= gy * d; z -= gz * d
    nor.set([gx, gy, gz], i * 3); out.set([x * 0.01, y * 0.01, z * 0.01], i * 3); uv.set([x * 0.1, y * 0.1], i * 2)
    let occ = 0; for (let s = 1; s <= 5; s++) { const h = s * 0.32; occ += Math.max(0, h - field(x + gx * h, y + gy * h, z + gz * h)) / s } ao[i] = clamp(1 - occ * 0.42, 0.18, 1)
    const w = names.map(() => 0); for (const c of caps) { const s = Math.exp(-Math.max(0, seg(x, y, z, c)) * 3.4); w[names.indexOf(c.bone)] = Math.max(w[names.indexOf(c.bone)], s) }
    const best = w.map((a, k) => [Math.pow(a, 3), k] as const).sort((a, b) => b[0] - a[0]).slice(0, 4), sum = best.reduce((a, b) => a + b[0], 0) || 1
    best.forEach(([a, k], m) => { si[i * 4 + m] = k; sw[i * 4 + m] = a / sum })
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(out, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aAO', new THREE.BufferAttribute(ao, 1))
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setIndex(idx); g.computeBoundingSphere()
  return { geometry: g, bones: HAND_BONES }
}
const EDGES: [number, number][] = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
