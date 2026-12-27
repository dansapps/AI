import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { clamp, lerp, smooth } from '../core/math.ts'

/** Car-local layout in meters: x right, y up from the ground, -z forward. Left-hand drive. */
export const LAYOUT = {
  eye: [-0.33, 1.118, 0.55], wheel: [-0.33, 0.815, -0.03], wheelTilt: -0.36, wheelR: 0.178,
  cluster: [-0.33, 0.842, -0.352], clusterSize: [0.315, 0.118], clusterTilt: -0.3,
  map: [0.11, 0.765, -0.238], mapSize: [0.235, 0.17], mapTilt: -0.24, mapYaw: -0.26,
  mirror: [-0.15, 1.197, 0.185], mirrorSize: [0.228, 0.058],
  sideL: [-0.635, 0.935, -0.36], sideR: [0.6, 0.94, -0.4], sideSize: [0.142, 0.082],
  selector: [-0.075, 0.862, -0.29], start: [-0.105, 0.742, -0.246],
  pillarL: [[-0.675, 0.862, -0.76], [-0.585, 1.232, 0.27]], pillarR: [[0.675, 0.862, -0.76], [0.585, 1.232, 0.27]],
  wipers: [[-0.5, 0.02], [-0.12, 0.02]], wiperLen: [0.86, 0.8], pod: 0.134, shoulderL: [-0.52, 0.93, 0.62], shoulderR: [-0.14, 0.93, 0.62],
} as const

export type MatKey = 'leather' | 'suede' | 'carbon' | 'alloy' | 'black' | 'rubber' | 'amber' | 'gloss' | 'seat' | 'dark'
export interface Part { name: string; mat: MatKey; geo: THREE.BufferGeometry; pivot?: string }

const clean = (g: THREE.BufferGeometry): THREE.BufferGeometry => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); if (!n.attributes.uv) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); return n }
export const merge = (l: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(l.map(clean))!
type Place = { at?: readonly number[]; rx?: number; ry?: number; rz?: number }
const put = (g: THREE.BufferGeometry, o: Place = {}): THREE.BufferGeometry => { g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ'))); if (o.at) g.translate(o.at[0], o.at[1], o.at[2]); return g }
export const rbox = (w: number, h: number, d: number, r: number, o: Place = {}, seg = 3): THREE.BufferGeometry => put(new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w * 0.499, h * 0.499, d * 0.499)), o)
const cyl = (r0: number, r1: number, h: number, seg: number, o: Place = {}): THREE.BufferGeometry => put(new THREE.CylinderGeometry(r0, r1, h, seg), o)
const lathe = (p: [number, number][], seg: number, o: Place = {}): THREE.BufferGeometry => put(new THREE.LatheGeometry(p.map(([a, b]) => new THREE.Vector2(a, b)), seg), o)

/** Smooth surface from rows of points. Columns listed in `crease` are split to hold a hard edge. */
export function surface(rows: THREE.Vector3[][], flip = false, crease: number[] = []): THREE.BufferGeometry {
  const cuts = [0, ...crease, rows[0].length - 1], parts: THREE.BufferGeometry[] = []
  for (let c = 0; c < cuts.length - 1; c++) {
    const sub = rows.map(r => r.slice(cuts[c], cuts[c + 1] + 1)), R = sub.length, C = sub[0].length, pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = []
    const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3()
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) {
      let i0 = Math.max(0, i - 1), i1 = Math.min(R - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(C - 1, j + 1)
      a.subVectors(sub[i1][j], sub[i0][j]); b.subVectors(sub[i][j1], sub[i][j0])
      for (let q = 0; q < 6 && a.lengthSq() < 1e-12; q++) { i0 = Math.max(0, i0 - 1); i1 = Math.min(R - 1, i1 + 1); a.subVectors(sub[i1][j], sub[i0][j]) }
      for (let q = 0; q < 6 && b.lengthSq() < 1e-12; q++) { j0 = Math.max(0, j0 - 1); j1 = Math.min(C - 1, j1 + 1); b.subVectors(sub[i][j1], sub[i][j0]) }
      n.crossVectors(a, b).normalize(); if (flip) n.negate()
      const p = sub[i][j]; pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(j / (C - 1), i / (R - 1))
      if (i && j) { const k = i * C + j; if (flip) idx.push(k - C - 1, k, k - 1, k - C - 1, k - C, k); else idx.push(k - C - 1, k - 1, k, k - C - 1, k, k - C) }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); parts.push(clean(g))
  }
  return mergeGeometries(parts)!
}
/** Catmull-Rom resample of a 2D polyline. */
const refine = (p: [number, number][], n: number): [number, number][] => { const c = new THREE.CatmullRomCurve3(p.map(([a, b]) => new THREE.Vector3(a, b, 0)), false, 'centripetal'); return c.getPoints(n).map(v => [v.x, v.y]) }
const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Sweep an oval section along a 3D path. */
export function tube(path: THREE.Vector3[], rx: (t: number) => number, ry: (t: number) => number, seg: number, closed = false, normal = V3(0, 0, 1)): THREE.BufferGeometry {
  const rows: THREE.Vector3[][] = [], n = path.length
  for (let i = 0; i < n + (closed ? 1 : 0); i++) {
    const p = path[i % n], a = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]
    const t = V3(b.x - a.x, b.y - a.y, b.z - a.z).normalize(), u = V3(0, 0, 0).crossVectors(t, normal).normalize(), v = V3(0, 0, 0).crossVectors(u, t).normalize(), row: THREE.Vector3[] = [], k = (i % n) / (n - (closed ? 0 : 1))
    for (let j = 0; j <= seg; j++) { const g = j / seg * Math.PI * 2, x = Math.cos(g) * rx(k), y = Math.sin(g) * ry(k); row.push(V3(p.x + u.x * x + v.x * y, p.y + u.y * x + v.y * y, p.z + u.z * x + v.z * y)) }
    rows.push(row)
  }
  return surface(rows, false)
}

/** Windshield mapping shared by the glass, the rain mask and the wipers: x across, w meters up the glass. */
export const GLASS = { height: 1.16, y0: 0.852, z0: -0.815, y1: 1.262, z1: 0.27, half0: 0.7, half1: 0.585 }
export function glassPoint(x: number, w: number, lift = 0): THREE.Vector3 {
  const t = w / GLASS.height, sag = Math.sin(clamp(t, 0, 1) * Math.PI) * 0.045, bow = (x * x) * 0.16
  const dy = GLASS.y1 - GLASS.y0, dz = GLASS.z1 - GLASS.z0, l = Math.hypot(dy, dz), ny = dz / l, nz = -dy / l
  return V3(x, GLASS.y0 + dy * t + ny * (sag + lift), GLASS.z0 + dz * t + nz * (sag + lift) + bow)
}

function dash(parts: Part[]): void {
  const cx = LAYOUT.cluster[0], win = (x: number) => 1 - smooth(0.172, 0.2, Math.abs(x - cx))
  const rows: THREE.Vector3[][] = []
  const N = 96
  for (let i = 0; i <= N; i++) {
    const x = lerp(-0.745, 0.745, i / N), k = win(x), end = Math.pow(Math.abs(x) / 0.745, 4) * 0.05, crown = 0.012 * (1 - Math.pow(Math.abs(x - 0.25) / 0.9, 2))
    const p: [number, number][] = [[-0.86, 0.838], [-0.66, 0.866 + crown], [-0.47, 0.882 + crown], [lerp(-0.335, -0.45, k), lerp(0.884 + crown, 0.892, k)], [lerp(-0.293, -0.425, k), lerp(0.872 + crown, 0.884, k)], [lerp(-0.284, -0.42, k), lerp(0.848, 0.84, k)], [lerp(-0.3, -0.4, k), lerp(0.828, 0.8, k)]]
    rows.push(refine(p, 26).map(([z, y]) => V3(x, y, z + end)))
  }
  parts.push({ name: 'dash pad', mat: 'leather', geo: surface(rows, true) })
  const low: THREE.Vector3[][] = []
  for (let i = 0; i <= N; i++) {
    const x = lerp(-0.745, 0.745, i / N), k = win(x), end = Math.pow(Math.abs(x) / 0.745, 4) * 0.05, stack = 1 - smooth(0.14, 0.2, Math.abs(x - 0.11))
    const p: [number, number][] = [[lerp(-0.302, -0.4, k), lerp(0.8, 0.786, k)], [lerp(-0.268, -0.33, k), lerp(0.786, 0.772, k)], [-0.25 + stack * 0.012, 0.74], [-0.243 + stack * 0.02, 0.68], [-0.262 + stack * 0.03, 0.6], [-0.33 + stack * 0.06, 0.5], [-0.46, 0.42]]
    low.push(refine(p, 26).map(([z, y]) => V3(x, y, z + end)))
  }
  parts.push({ name: 'dash lower', mat: 'suede', geo: surface(low, true) })
  // Satin alloy blade in its recess, broken by the binnacle.
  for (const [a, b] of [[-0.735, -0.545], [-0.115, 0.735]]) {
    const r: THREE.Vector3[][] = [], back: THREE.Vector3[][] = [], n = Math.ceil((b - a) * 60)
    for (let i = 0; i <= n; i++) { const x = lerp(a, b, i / n), e = Math.pow(Math.abs(x) / 0.745, 4) * 0.05; r.push(refine([[-0.301, 0.8265], [-0.2855, 0.8262], [-0.2815, 0.8225], [-0.2815, 0.8055], [-0.2855, 0.802], [-0.301, 0.8015]], 14).map(([z, y]) => V3(x, y, z + e))); back.push([V3(x, 0.835, -0.303 + e), V3(x, 0.79, -0.303 + e)]) }
    parts.push({ name: 'alloy blade', mat: 'alloy', geo: surface(r, true) }, { name: 'blade recess', mat: 'black', geo: surface(back, true) })
  }
  // Binnacle: a hooded shell with a thin front lip and a black well around the display.
  const hood: THREE.Vector3[][] = [], inner: THREE.Vector3[][] = [], lip: THREE.Vector3[][] = []
  const arch = (u: number, w: number, h: number, y0: number): [number, number] => { const a = lerp(Math.PI, 0, u), c = Math.cos(a), s = Math.sin(a); return [cx + Math.sign(c) * Math.pow(Math.abs(c), 0.42) * w, y0 + Math.pow(Math.max(0, s), 0.55) * h] }
  for (let j = 0; j <= 40; j++) {
    const u = j / 40, A: THREE.Vector3[] = [], B: THREE.Vector3[] = [], C: THREE.Vector3[] = []
    for (let i = 0; i <= 14; i++) { const t = i / 14, z = lerp(-0.62, -0.268, t), [x, y] = arch(u, lerp(0.14, 0.196, smooth(0, 0.7, t)), lerp(0.012, 0.148, smooth(0, 0.85, t)), lerp(0.872, 0.79, smooth(0, 0.7, t))); A.push(V3(x, y, z)) }
    const [x0, y0] = arch(u, 0.196, 0.148, 0.79), [x1, y1] = arch(u, 0.186, 0.138, 0.79)
    for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI; C.push(V3(lerp(x0, x1, (1 - Math.cos(a)) / 2), lerp(y0, y1, (1 - Math.cos(a)) / 2), -0.268 + Math.sin(a) * 0.006)) }
    for (let i = 0; i <= 6; i++) { const t = i / 6, [x, y] = arch(u, lerp(0.186, 0.168, t), lerp(0.138, 0.118, t), lerp(0.79, 0.785, t)); B.push(V3(x, y, lerp(-0.268, -0.36, t))) }
    hood.push(A); inner.push(B); lip.push(C)
  }
  parts.push({ name: 'binnacle hood', mat: 'leather', geo: surface(hood, true) }, { name: 'binnacle well', mat: 'black', geo: surface(inner, true) }, { name: 'binnacle lip', mat: 'alloy', geo: surface(lip, true) })
  parts.push({ name: 'binnacle floor', mat: 'black', geo: merge([rbox(0.37, 0.012, 0.13, 0.004, { at: [cx, 0.786, -0.33] }), rbox(0.36, 0.15, 0.01, 0.003, { at: [cx, 0.85, -0.372], rx: LAYOUT.clusterTilt })]) })
  const [cw, ch] = LAYOUT.clusterSize, fr = 0.006
  const frame = (w: number, h: number, o: Place, d = 0.01): THREE.BufferGeometry => merge([rbox(w + fr * 2, fr, d, 0.002, { at: [0, h / 2 + fr / 2, 0] }), rbox(w + fr * 2, fr, d, 0.002, { at: [0, -h / 2 - fr / 2, 0] }), rbox(fr, h, d, 0.002, { at: [-w / 2 - fr / 2, 0, 0] }), rbox(fr, h, d, 0.002, { at: [w / 2 + fr / 2, 0, 0] })].map(g => put(g, o)))
  parts.push({ name: 'cluster frame', mat: 'black', geo: frame(cw, ch, { rx: LAYOUT.clusterTilt, at: LAYOUT.cluster }) })
  // Center stack: display, vents, toggles and selector plinth.
  const [mw, mh] = LAYOUT.mapSize, mo: Place = { rx: LAYOUT.mapTilt, ry: LAYOUT.mapYaw, at: LAYOUT.map }
  parts.push({ name: 'map bezel', mat: 'black', geo: merge([put(rbox(mw + 0.03, mh + 0.03, 0.02, 0.01, { at: [0, 0, -0.014] }), mo), frame(mw, mh, mo, 0.008)]) }, { name: 'map trim', mat: 'alloy', geo: put(merge([rbox(mw + 0.036, 0.004, 0.014, 0.002, { at: [0, mh / 2 + 0.016, -0.006] }), rbox(mw + 0.036, 0.004, 0.014, 0.002, { at: [0, -mh / 2 - 0.016, -0.006] })]), mo) })
  const vent = (x: number, y: number, z: number, w: number, h: number, ry: number): void => {
    const o: Place = { at: [x, y, z], ry, rx: -0.12 }, vanes: THREE.BufferGeometry[] = []
    for (let i = 0; i < 4; i++) vanes.push(rbox(w - 0.006, 0.0025, 0.022, 0.001, { at: [0, -h / 2 + h * (i + 0.5) / 4, -0.006], rx: 0.28 }))
    for (let i = 1; i < 4; i++) vanes.push(rbox(0.0022, h, 0.014, 0.001, { at: [-w / 2 + w * i / 4, 0, -0.022] }))
    parts.push({ name: 'vent well', mat: 'dark', geo: put(rbox(w, h, 0.004, 0.001, { at: [0, 0, -0.034] }), o) }, { name: 'vent vanes', mat: 'black', geo: put(merge(vanes), o) }, { name: 'vent frame', mat: 'alloy', geo: put(merge([rbox(w + 0.012, 0.004, 0.012, 0.0018, { at: [0, h / 2 + 0.002, 0] }), rbox(w + 0.012, 0.004, 0.012, 0.0018, { at: [0, -h / 2 - 0.002, 0] }), rbox(0.004, h, 0.012, 0.0018, { at: [-w / 2 - 0.004, 0, 0] }), rbox(0.004, h, 0.012, 0.0018, { at: [w / 2 + 0.004, 0, 0] })]), o) }, { name: 'vent knob', mat: 'amber', geo: put(cyl(0.004, 0.004, 0.012, 12, { rx: Math.PI / 2, at: [0, 0, 0.008] }), o) })
  }
  vent(0.33, 0.762, -0.252, 0.13, 0.042, -0.1); vent(0.6, 0.762, -0.226, 0.16, 0.042, 0.02); vent(-0.62, 0.762, -0.226, 0.15, 0.042, 0.02)
  const tg: THREE.BufferGeometry[] = [], tb: THREE.BufferGeometry[] = []
  for (let i = 0; i < 5; i++) { const x = 0.02 + i * 0.045; tb.push(rbox(0.036, 0.024, 0.01, 0.003, { at: [x, 0.648, -0.205], rx: -0.2 })); tg.push(cyl(0.0032, 0.0042, 0.026, 12, { rx: Math.PI / 2 - 0.5, at: [x, 0.65, -0.19] })) }
  parts.push({ name: 'toggle bases', mat: 'black', geo: merge(tb) }, { name: 'toggles', mat: 'alloy', geo: merge(tg) })
  parts.push({ name: 'selector plinth', mat: 'black', geo: lathe([[0, 0.012], [0.03, 0.012], [0.0335, 0.009], [0.0345, 0], [0.036, -0.02]], 48, { rx: 1.12, at: LAYOUT.selector }) })
  parts.push({ name: 'start bezel', mat: 'alloy', geo: lathe([[0.0165, 0.002], [0.0172, 0.005], [0.0205, 0.0055], [0.0225, 0.003], [0.023, -0.008]], 48, { rx: Math.PI / 2 - 0.12, at: LAYOUT.start }) })
  // Woven composite console and arm rest.
  const con: THREE.Vector3[][] = []
  for (let i = 0; i <= 30; i++) { const t = i / 30, z = lerp(-0.26, 0.75, t), y = lerp(0.62, 0.52, smooth(0, 0.45, t)) + smooth(0.55, 0.75, t) * 0.05, w = lerp(0.15, 0.11, t); con.push(refine([[-w - 0.015, y - 0.25], [-w - 0.004, y - 0.03], [-w + 0.015, y], [0, y + 0.004], [w - 0.015, y], [w + 0.004, y - 0.03], [w + 0.015, y - 0.25]], 24).map(([x, yy]) => V3(x + 0.11, yy, z))) }
  parts.push({ name: 'console', mat: 'carbon', geo: surface(con, false) }, { name: 'arm rest', mat: 'leather', geo: rbox(0.17, 0.06, 0.34, 0.025, { at: [0.11, 0.585, 0.56] }) })
  parts.push({ name: 'drive selector', mat: 'alloy', geo: merge([rbox(0.05, 0.022, 0.1, 0.01, { at: [0.11, 0.57, 0.16], rx: 0.1 }), cyl(0.012, 0.016, 0.03, 20, { at: [0.11, 0.555, 0.15] })]) })
}

function shell(parts: Part[]): void {
  // Pillars, header rail and roof lining.
  for (const [p, sx] of [[LAYOUT.pillarL, -1], [LAYOUT.pillarR, 1]] as const) {
    const a = V3(p[0][0], p[0][1] - 0.03, p[0][2] - 0.03), b = V3(p[1][0], p[1][1], p[1][2]), pts: THREE.Vector3[] = []
    for (let i = 0; i <= 18; i++) { const t = i / 18; pts.push(V3(lerp(a.x, b.x, t) - sx * Math.sin(t * Math.PI) * 0.004, lerp(a.y, b.y, t) + Math.sin(t * Math.PI) * 0.035, lerp(a.z, b.z, t))) }
    for (let i = 1; i <= 16; i++) { const t = i / 16; pts.push(V3(b.x - sx * 0.01 * t, b.y + 0.03 * Math.sin(t * 1.6), lerp(b.z, 1.1, t))) }
    parts.push({ name: 'a-pillar', mat: 'suede', geo: tube(pts, () => 0.026, t => 0.034 + 0.01 * smooth(0.5, 0.7, t), 16, false, V3(0.35 * sx, 0.2, 1)) })
    // Door: sill, inner panel, armrest, pull and alloy lever.
    const door: THREE.Vector3[][] = []
    for (let i = 0; i <= 24; i++) { const z = lerp(-0.62, 1.05, i / 24), bow = Math.sin(clamp((z + 0.62) / 1.67, 0, 1) * Math.PI) * 0.02; door.push(refine([[0.79, 0.895], [0.765, 0.906], [0.728, 0.898], [0.716, 0.87], [0.722, 0.8], [0.7, 0.72], [0.665, 0.69], [0.68, 0.655], [0.715, 0.6], [0.72, 0.4]], 30).map(([x, y]) => V3(sx * (x + bow), y, z))) }
    parts.push({ name: 'door', mat: 'leather', geo: surface(door, sx > 0) })
    parts.push({ name: 'door blade', mat: 'alloy', geo: rbox(0.006, 0.016, 0.95, 0.003, { at: [sx * 0.727, 0.815, 0.18] }) }, { name: 'door lever', mat: 'alloy', geo: rbox(0.012, 0.018, 0.11, 0.005, { at: [sx * 0.712, 0.765, -0.02], rz: sx * 0.2 }) })
    parts.push({ name: 'window seal', mat: 'rubber', geo: rbox(0.012, 0.01, 1.62, 0.003, { at: [sx * 0.775, 0.908, 0.2] }) })
    const b2 = [V3(sx * 0.76, 0.88, 0.98), V3(sx * 0.7, 1.05, 1.0), V3(sx * 0.585, 1.23, 0.98)]
    parts.push({ name: 'b-pillar', mat: 'suede', geo: tube(new THREE.CatmullRomCurve3(b2).getPoints(12), () => 0.03, () => 0.055, 14) })
    const c2 = [V3(sx * 0.7, 0.9, 1.75), V3(sx * 0.56, 1.08, 1.45), V3(sx * 0.5, 1.2, 1.1)]
    parts.push({ name: 'c-pillar', mat: 'suede', geo: tube(new THREE.CatmullRomCurve3(c2).getPoints(12), () => 0.05, () => 0.08, 14) })
    // Side display pod at the pillar base.
    const s = sx < 0 ? LAYOUT.sideL : LAYOUT.sideR, [sw, sh] = LAYOUT.sideSize, ry = sx < 0 ? 0.34 : -0.7
    parts.push({ name: 'side pod', mat: 'black', geo: merge([put(rbox(sw + 0.016, sh + 0.016, 0.014, 0.007, { at: [0, 0, -0.009] }), { ry, rx: -0.06, at: s }), rbox(0.03, 0.06, 0.03, 0.01, { at: [s[0], s[1] - 0.068, s[2] - 0.012] })]) }, { name: 'side pod trim', mat: 'alloy', geo: put(rbox(sw + 0.02, 0.003, 0.012, 0.0014, { at: [0, sh / 2 + 0.0095, -0.005] }), { ry, rx: -0.06, at: s }) })
  }
  const roof: THREE.Vector3[][] = []
  for (let i = 0; i <= 20; i++) { const z = lerp(0.27, 1.35, i / 20), y = 1.244 + Math.sin(clamp((z - 0.1) / 1.25, 0, 1) * Math.PI) * 0.028 - smooth(1.0, 1.35, z) * 0.07; roof.push(refine([[-0.6, y - 0.035], [-0.5, y - 0.008], [0, y + 0.006], [0.5, y - 0.008], [0.6, y - 0.035]], 20).map(([x, yy]) => V3(x, yy, z))) }
  parts.push({ name: 'roof lining', mat: 'suede', geo: surface(roof, true) }, { name: 'header rail', mat: 'suede', geo: tube([V3(-0.6, 1.232, 0.29), V3(-0.3, 1.253, 0.275), V3(0, 1.257, 0.27), V3(0.3, 1.253, 0.275), V3(0.6, 1.232, 0.29)], () => 0.02, () => 0.028, 14) })
  for (const x of [-0.33, 0.33]) parts.push({ name: 'sun visor', mat: 'suede', geo: rbox(0.34, 0.012, 0.13, 0.006, { at: [x, 1.244, 0.38], rx: -0.06 }) })
  parts.push({ name: 'overhead console', mat: 'black', geo: rbox(0.17, 0.02, 0.15, 0.008, { at: [0, 1.246, 0.47], rx: -0.03 }) })
  // Rear bulkhead, shelf and rear glass frame for the look-back view.
  parts.push({ name: 'rear shelf', mat: 'suede', geo: merge([rbox(1.36, 0.03, 0.66, 0.012, { at: [0, 0.9, 1.42] }), rbox(1.4, 0.5, 0.06, 0.02, { at: [0, 0.65, 1.12] }), rbox(1.1, 0.03, 0.05, 0.012, { at: [0, 1.185, 1.16] })]) })
  // Seats with separate bolsters.
  for (const x of [-0.33, 0.42]) {
    const s: THREE.BufferGeometry[] = [rbox(0.4, 0.13, 0.5, 0.05, { at: [x, 0.44, 0.5], rx: 0.12 }), rbox(0.38, 0.56, 0.1, 0.045, { at: [x, 0.74, 0.86], rx: 0.22 }), rbox(0.26, 0.17, 0.09, 0.04, { at: [x, 1.075, 0.955], rx: 0.18 })]
    for (const q of [-1, 1]) s.push(rbox(0.09, 0.44, 0.17, 0.04, { at: [x + q * 0.2, 0.72, 0.81], rx: 0.22, ry: q * -0.3 }), rbox(0.09, 0.12, 0.44, 0.04, { at: [x + q * 0.21, 0.49, 0.48], rx: 0.12 }))
    parts.push({ name: 'seat', mat: 'seat', geo: merge(s) }, { name: 'seat shell', mat: 'carbon', geo: rbox(0.46, 0.66, 0.05, 0.024, { at: [x, 0.74, 0.935], rx: 0.22 }) })
  }
  parts.push({ name: 'floor', mat: 'dark', geo: merge([rbox(1.5, 0.03, 2.1, 0.01, { at: [0, 0.2, 0.2] }), rbox(1.5, 0.6, 0.03, 0.01, { at: [0, 0.5, -0.72] })]) })
  // Interior mirror body and stalk.
  const m = LAYOUT.mirror, [w, h] = LAYOUT.mirrorSize
  parts.push({ name: 'mirror shell', mat: 'black', geo: merge([rbox(w + 0.018, h + 0.03, 0.02, 0.009, { at: [0, -0.004, -0.014] })]), pivot: 'mirror' }, { name: 'mirror rim', mat: 'alloy', geo: merge([rbox(w + 0.02, 0.0028, 0.016, 0.0012, { at: [0, h / 2 + 0.0105, -0.008] })]), pivot: 'mirror' })
  parts.push({ name: 'mirror stalk', mat: 'black', geo: tube([V3(m[0], m[1] + 0.01, m[2] - 0.02), V3(m[0] + 0.003, m[1] + 0.034, m[2] - 0.008), V3(m[0] + 0.006, 1.25, m[2] + 0.03)], () => 0.008, () => 0.008, 10) })
}

/** Closed rim path with a flattened base. */
export function rimPath(n = 128): THREE.Vector3[] {
  const R = LAYOUT.wheelR, out: THREE.Vector3[] = []
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + Math.PI / 2, x = Math.cos(a) * R; let y = Math.sin(a) * R; const lim = -0.134; if (y < lim + 0.03) { const t = smooth(lim + 0.03, -R, y); y = lerp(y, lim, t) } out.push(V3(x, y, 0)) }
  return out
}

function wheel(parts: Part[]): void {
  const path = rimPath(144), n = path.length
  const ang = (t: number) => Math.atan2(Math.cos(t * Math.PI * 2), -Math.sin(t * Math.PI * 2))
  const grip = (t: number) => { const a = Math.abs(ang(t)); const d = Math.abs(a < Math.PI / 2 ? a : Math.PI - a); return smooth(0.75, 0.2, d) }
  const rx = (t: number) => 0.0142 + grip(t) * 0.0026, ry = (t: number) => 0.0165 + grip(t) * 0.0028
  const full = tube(path, rx, ry, 26, true)
  // Split the rim into leather sides and carbon crown by triangle position.
  const split = (keep: (x: number, y: number) => boolean): THREE.BufferGeometry => { const p = full.attributes.position, s = full.attributes.normal, u = full.attributes.uv, a: number[] = [], b: number[] = [], c: number[] = []; for (let i = 0; i < p.count; i += 3) { const mx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, my = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3; if (keep(mx, my)) for (let k = 0; k < 3; k++) { a.push(p.getX(i + k), p.getY(i + k), p.getZ(i + k)); b.push(s.getX(i + k), s.getY(i + k), s.getZ(i + k)); c.push(u.getX(i + k), u.getY(i + k)) } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(c, 2)); return g }
  const top = (x: number, y: number) => y > 0 && Math.abs(Math.atan2(x, y)) < 0.62, mark = (x: number, y: number) => y > 0 && Math.abs(x) < 0.0065, base = (_x: number, y: number) => y < -0.118
  parts.push({ name: 'rim leather', mat: 'leather', geo: split((x, y) => !top(x, y) && !base(x, y)), pivot: 'wheel' }, { name: 'rim carbon', mat: 'carbon', geo: split((x, y) => (top(x, y) && !mark(x, y)) || base(x, y)), pivot: 'wheel' }, { name: 'rim mark', mat: 'amber', geo: split(mark), pivot: 'wheel' })
  const st: THREE.BufferGeometry[] = []
  for (let i = 0; i < n; i++) { const p = path[i], q = path[(i + 1) % n]; if (top(p.x, p.y) || base(p.x, p.y)) continue; const l = Math.hypot(p.x, p.y) || 1, t = i / n, inset = rx(t) + 0.0003; for (const z of [-0.0016, 0.0016]) st.push(rbox(0.0011, 0.0046, 0.0011, 0.0005, { at: [p.x - p.x / l * inset, p.y - p.y / l * inset, z], rz: Math.atan2(q.y - p.y, q.x - p.x) - Math.PI / 2 + (z > 0 ? 0.4 : -0.4) }, 1)) }
  parts.push({ name: 'rim stitching', mat: 'amber', geo: merge(st), pivot: 'wheel' })
  for (const s of [0.62, -0.62]) { const x = Math.sin(s) * LAYOUT.wheelR, y = Math.cos(s) * LAYOUT.wheelR; parts.push({ name: 'rim collar', mat: 'alloy', geo: put(new THREE.TorusGeometry(0.0163, 0.0012, 8, 28), { ry: Math.PI / 2, at: [0, 0, 0] }).applyMatrix4(new THREE.Matrix4().makeRotationZ(-s)).translate(x, y, 0).scale(1, 1, 1.12), pivot: 'wheel' }) }
  // Spokes: beveled plates with a dished face.
  const spoke = (pts: [number, number][], d: number): THREE.BufferGeometry => { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.0018, bevelThickness: 0.0018, bevelSegments: 3, curveSegments: 12 }); g.translate(0, 0, -d / 2); return g }
  const sp: THREE.BufferGeometry[] = []
  for (const sx of [-1, 1]) { const q = (a: [number, number][]) => { const r = a.map(([x, y]) => [x * sx, y] as [number, number]); return sx < 0 ? r.reverse() : r }; sp.push(spoke(q([[0.045, -0.026], [0.09, -0.03], [0.14, -0.034], [0.166, -0.04], [0.169, 0.018], [0.14, 0.022], [0.09, 0.034], [0.045, 0.038]]), 0.007).translate(0, 0, -0.006)) }
  parts.push({ name: 'spokes', mat: 'alloy', geo: merge(sp), pivot: 'wheel' })
  parts.push({ name: 'lower spoke', mat: 'alloy', geo: merge([spoke([[-0.03, -0.03], [-0.038, -0.124], [-0.022, -0.128], [-0.013, -0.03]], 0.006), spoke([[0.013, -0.03], [0.022, -0.128], [0.038, -0.124], [0.03, -0.03]], 0.006)]).translate(0, 0, -0.006), pivot: 'wheel' })
  parts.push({ name: 'spoke pods', mat: 'black', geo: merge([-1, 1].map(s => rbox(0.05, 0.052, 0.018, 0.0085, { at: [s * LAYOUT.pod, 0.008, 0.002] }))), pivot: 'wheel' })
  parts.push({ name: 'hub', mat: 'leather', geo: lathe([[0, 0.031], [0.02, 0.03], [0.036, 0.0265], [0.0405, 0.0225]], 56, { rx: Math.PI / 2 }), pivot: 'wheel' }, { name: 'hub ring', mat: 'black', geo: lathe([[0.0405, 0.0205], [0.0425, 0.0235], [0.0505, 0.0225], [0.054, 0.019], [0.056, 0.008], [0.056, -0.02], [0.05, -0.04]], 56, { rx: Math.PI / 2 }), pivot: 'wheel' })
  parts.push({ name: 'hub emblem', mat: 'alloy', geo: merge([put(new THREE.TorusGeometry(0.0125, 0.0009, 8, 36), { at: [0, 0, 0.0305] }), rbox(0.0022, 0.015, 0.002, 0.0008, { at: [-0.0032, 0, 0.0305], rz: 0.42 }), rbox(0.0022, 0.015, 0.002, 0.0008, { at: [0.0032, 0, 0.0305], rz: -0.42 })]), pivot: 'wheel' })
  parts.push({ name: 'column', mat: 'black', geo: tube([V3(-0.33, 0.8, -0.075), V3(-0.33, 0.772, -0.17), V3(-0.33, 0.74, -0.3)], t => 0.045 + t * 0.012, t => 0.038 + t * 0.01, 24, false, V3(0, 1, 0)) })
  // Paddles pivot near the hub.
  for (const sx of [-1, 1]) { const g = spoke((sx < 0 ? (a: [number, number][]) => a.map(([x, y]) => [-x, y] as [number, number]).reverse() : (a: [number, number][]) => a)([[0, -0.018], [0.05, -0.03], [0.078, -0.02], [0.084, 0.05], [0.066, 0.072], [0.03, 0.03], [0, 0.018]]), 0.004); parts.push({ name: 'paddle', mat: 'carbon', geo: g, pivot: sx < 0 ? 'paddleL' : 'paddleR' }) }
  // Guarded decoy switch (left) and pulse button (right).
  parts.push({ name: 'switch base', mat: 'alloy', geo: merge([rbox(0.024, 0.03, 0.006, 0.002, { at: [-LAYOUT.pod, 0.01, 0.0125] })]), pivot: 'wheel' }, { name: 'switch lever', mat: 'alloy', geo: merge([cyl(0.0022, 0.0032, 0.013, 14, { at: [0, 0.0065, 0] }), put(new THREE.SphereGeometry(0.0034, 14, 10), { at: [0, 0.0135, 0] })]), pivot: 'lever' })
  parts.push({ name: 'switch guard', mat: 'amber', geo: merge([rbox(0.019, 0.026, 0.002, 0.0009, { at: [0, -0.013, 0.014] }), rbox(0.002, 0.026, 0.014, 0.0009, { at: [-0.0085, -0.013, 0.0075] }), rbox(0.002, 0.026, 0.014, 0.0009, { at: [0.0085, -0.013, 0.0075] })]), pivot: 'guard' })
  parts.push({ name: 'pulse bezel', mat: 'alloy', geo: lathe([[0.0092, 0.001], [0.0098, 0.0035], [0.0122, 0.0035], [0.0135, 0.001], [0.0138, -0.004]], 40, { rx: Math.PI / 2, at: [LAYOUT.pod, 0.01, 0.0125] }), pivot: 'wheel' }, { name: 'pulse cap', mat: 'gloss', geo: lathe([[0, 0.0042], [0.0055, 0.0038], [0.0072, 0.002], [0.0076, -0.004]], 36, { rx: Math.PI / 2 }), pivot: 'pulseCap' })
  parts.push({ name: 'selector ring', mat: 'amber', geo: (() => { const g: THREE.BufferGeometry[] = [lathe([[0.022, 0.014], [0.0255, 0.013], [0.0265, 0.009], [0.0265, 0], [0.022, 0]], 60)]; for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; g.push(rbox(0.0014, 0.009, 0.0014, 0.0005, { at: [Math.cos(a) * 0.0268, 0.0055, Math.sin(a) * 0.0268], ry: -a }, 1)) } return merge(g) })(), pivot: 'selector' })
  parts.push({ name: 'start cap', mat: 'gloss', geo: lathe([[0, 0.006], [0.012, 0.0055], [0.0155, 0.004], [0.0162, 0], [0.0162, -0.006]], 44, { rx: Math.PI / 2 }), pivot: 'startCap' })
  parts.push({ name: 'visor rocker', mat: 'gloss', geo: rbox(0.036, 0.008, 0.05, 0.0035, {}), pivot: 'rocker' })
}

/** All fixed and pivoted cabin parts. Deterministic, so baked occlusion can be matched by vertex count. */
export function cockpitParts(): Part[] {
  const parts: Part[] = []
  dash(parts); shell(parts); wheel(parts)
  for (const p of parts) p.geo = clean(p.geo)
  return parts
}

/** Rest transform for every pivot in car space, used by the game and the bake. */
export function pivotMatrix(name: string): THREE.Matrix4 {
  const M = (p: readonly number[], rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(p[0], p[1], p[2]), w = M(LAYOUT.wheel, LAYOUT.wheelTilt)
  switch (name) {
    case 'wheel': return w
    case 'paddleL': return w.multiply(M([-0.055, 0.012, -0.03]))
    case 'paddleR': return w.multiply(M([0.055, 0.012, -0.03]))
    case 'lever': return w.multiply(M([-LAYOUT.pod, 0.008, 0.016], 1.15))
    case 'guard': return w.multiply(M([-LAYOUT.pod, 0.0235, 0.0155]))
    case 'pulseCap': return w.multiply(M([LAYOUT.pod, 0.01, 0.0145]))
    case 'selector': return M(LAYOUT.selector, 1.12).multiply(M([0, 0.012, 0]))
    case 'startCap': return M(LAYOUT.start, -0.12)
    case 'rocker': return M([0, 1.233, 0.45], 0.1)
    case 'mirror': return M(LAYOUT.mirror, 0.12, 0.34)
    default: return new THREE.Matrix4()
  }
}
