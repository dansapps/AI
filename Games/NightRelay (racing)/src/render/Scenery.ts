import * as THREE from 'three'
import { clamp, lerp, Rng, sat, smooth, v3, type V3 } from '../core/math.ts'
import { type EdgeId, newFrame, newLoc, ROUTE, TRACK } from '../track/TrackGraph.ts'
import { Builder } from './Builder.ts'
import { LAMP_LIST, LAMP_COLOR } from './Lamps.ts'
import { type BarrierMats, type Chunk, chunks, sweep } from './Road.ts'
import { FOG_FN, fogUniforms, patch, U } from './Shading.ts'
import { drawTexture, text } from './Text.ts'
import type { TextureLab } from './TextureLab.ts'

export interface Halo { x: number; y: number; z: number; r: number; g: number; b: number; size: number; blink?: number }
export interface SceneryMats extends BarrierMats { tile: THREE.Material; lamp: THREE.Material; green: THREE.Material; rock: THREE.Material; ground: THREE.Material; metal: THREE.Material; container: THREE.Material; city: THREE.Material; white: THREE.Material; red: THREE.Material }

export function makeMaterials(lab: TextureLab): SceneryMats {
  const std = (color: number, roughness: number, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness })
  const glow = (r: number, g: number, b: number) => { const m = new THREE.MeshBasicMaterial(); m.color.setRGB(r, g, b); return m }
  return {
    concrete: patch(std(0x8d9094, 0.85), { baked: true, pack: lab.pack('concrete'), packMode: 'uv', packScale: 0.8, packNormal: 0.7, packRough: 0.4, packAlbedo: 0.8, wet: 0.8, key: 'conc' }),
    steel: patch(std(0x8e969d, 0.42, 0.75), { baked: true, wet: 0.5, key: 'steel' }),
    dark: patch(std(0x26292d, 0.9), { baked: true, pack: lab.pack('concrete'), packMode: 'world', packScale: 0.12, packNormal: 0.5, packAlbedo: 0.8, key: 'dark' }),
    glow: patch(std(0xffffff, 0.4), { baked: true, key: 'refl', post: `{ float e = nrHead( vWP ); float retro = e * 5.0; vec3 c = step( 0.5, fract( vUv2x ) ) > 0.5 ? vec3( 1.0, 0.55, 0.16 ) : vec3( 1.0 ); outgoingLight = c * ( 0.06 + retro ); }`, pars: 'float vUv2x = 0.8;' }),
    tile: patch(std(0xb9b6ab, 0.3), { baked: true, pack: lab.pack('panel'), packMode: 'uv', packScale: 0.62, packNormal: 0.8, packRough: 0.45, packAlbedo: 0.9, key: 'tile', post: 'outgoingLight *= mix( 0.42, 1.0, smoothstep( 0.0, 0.35, vUv.x ) );', pre: '{ float band = smoothstep( 0.44, 0.46, vUv.x ) * ( 1.0 - smoothstep( 0.56, 0.58, vUv.x ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.62, 0.2, 0.03 ), band * 0.85 ); }' }),
    lamp: glow(9, 4.0, 0.72), green: glow(0.12, 2.2, 0.8), white: glow(5.4, 6.2, 7), red: glow(6, 0.35, 0.2),
    rock: patch(std(0x6b665e, 0.92), { baked: true, pack: lab.pack('rock'), packMode: 'world', packScale: 0.045, packNormal: 1.25, packRough: 0.4, packAlbedo: 1.3, wet: 0.85, key: 'rock' }),
    ground: patch(std(0x3c3f41, 0.92), { baked: true, pack: lab.pack('concrete'), packMode: 'world', packScale: 0.06, packNormal: 0.6, packRough: 0.4, packAlbedo: 1, wet: 1, key: 'ground' }),
    metal: patch(std(0x2f3e4a, 0.5, 0.35), { baked: true, wet: 0.6, key: 'metal' }),
    container: patch(std(0xffffff, 0.6, 0.15), { baked: true, pack: lab.pack('corrugated'), packMode: 'object', packScale: 0.98, packNormal: 0.8, packRough: 0.4, packAlbedo: 0.7, wet: 0.7, key: 'cont' }),
    city: patch(std(0x4a5159, 0.6), {
      baked: true, wet: 0.6, key: 'city', vertPars: 'attribute vec4 aSize; varying vec4 vSize;', vert: 'vSize = aSize;', pars: 'varying vec4 vSize; float hs( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }',
      post: `{ vec3 n = step( 0.5, abs( vON ) ); if ( n.y < 0.5 ) {
        vec3 q = vOP * vSize.xyz; float h = q.y + vSize.y * 0.5, w = ( n.x > 0.5 ? q.z : q.x ) + 200.0; float seed = floor( vSize.w * 8.0 + 0.5 ) * 0.125, kind = hs( vec2( seed, 3.0 ) );
        vec2 cs = kind < 0.4 ? vec2( 1.55, 3.4 ) : kind < 0.75 ? vec2( 2.6, 3.4 ) : vec2( 3.9, 3.6 );
        vec2 c = vec2( w, h ) / cs, id = floor( c ), g = fract( c ), fw = fwidth( c );
        float lod = smoothstep( 0.3, 0.95, max( fw.x, fw.y ) );
        vec2 lo = kind < 0.4 ? vec2( 0.1, 0.18 ) : vec2( 0.07, 0.3 ), hi = kind < 0.4 ? vec2( 0.9, 0.9 ) : vec2( 0.93, 0.86 );
        float win = smoothstep( lo.x, lo.x + fw.x + 0.015, g.x ) * ( 1.0 - smoothstep( hi.x - fw.x, hi.x + 0.015, g.x ) ) * smoothstep( lo.y, lo.y + fw.y + 0.015, g.y ) * ( 1.0 - smoothstep( hi.y - fw.y, hi.y + 0.015, g.y ) );
        float mull = 1.0 - ( 1.0 - smoothstep( 0.012, 0.012 + fw.x, abs( g.x - 0.5 ) ) ) * step( 0.4, kind ); win *= mull;
        // Rooms span several bays, so lit areas read as offices and corridors instead of confetti.
        float room = hs( vec2( floor( id.x / ( 2.0 + floor( kind * 4.0 ) ) ), id.y ) + seed * 17.0 + n.x * 31.0 ), fl = hs( vec2( id.y, seed + 2.0 ) ); float on = step( mix( 0.86, 0.45, fl * fl ), room );
        vec3 tint = mix( vec3( 1.0, 0.63, 0.3 ), vec3( 0.7, 0.87, 1.0 ), step( 0.7, hs( vec2( id.y, seed ) + 5.0 ) ) );
        float inside = mix( 0.55, 1.0, g.y ) * ( 0.75 + 0.25 * hs( id * 1.7 + seed ) ) * mix( 1.0, 0.35, step( 0.8, hs( id + seed * 3.0 ) ) );
        float lit = mix( win * on * inside, 0.15 * fl + 0.03, lod ) * step( 1.0, id.y );
        float shop = ( 1.0 - step( 1.0, id.y ) ) * step( 0.45, hs( vec2( floor( w / 9.0 ), seed ) ) ) * smoothstep( 0.08, 0.12, g.y ) * ( 1.0 - smoothstep( 0.72, 0.76, g.y ) );
        float slab = smoothstep( 0.06, 0.02, g.y ) * ( 1.0 - lod ); outgoingLight *= ( 1.0 + slab * 0.9 ) * mix( 1.0, 0.45, win * ( 1.0 - lod ) );
        float sx = fract( w / 3.0 ), shelf = 0.55 + 0.45 * hs( vec2( floor( w / 0.75 ), floor( g.y * 5.0 ) + seed ) ); shop *= mix( smoothstep( 0.02, 0.05, sx ) * smoothstep( 0.98, 0.95, sx ) * shelf, 0.6, smoothstep( 0.1, 0.5, fw.x ) ) * mix( 0.5, 1.0, g.y );
        outgoingLight += tint * lit * 0.8 + mix( vec3( 1.0, 0.68, 0.36 ), vec3( 0.5, 0.85, 1.0 ), step( 0.7, hs( vec2( floor( w / 9.0 ), seed + 4.0 ) ) ) ) * shop * 0.42; } }` }),
  }
}

const P = v3(), fr = newFrame()
const pt = (e: EdgeId, s: number, l: number, h: number): V3 => { TRACK.point(e, s, l, h, P, fr); return { x: P.x, y: P.y, z: P.z } }
/** Point beside the road at an absolute height. */
const flat = (e: EdgeId, s: number, l: number, y: number): V3 => { TRACK.sample(e, s, fr); const c = Math.hypot(fr.r.x, fr.r.z) || 1; return { x: fr.pos.x + fr.r.x / c * l, y, z: fr.pos.z + fr.r.z / c * l } }
const level = (e: EdgeId, s: number): { r: V3; u: V3; b: V3; pos: V3 } => { TRACK.sample(e, s, fr); const c = Math.hypot(fr.t.x, fr.t.z) || 1; const t = v3(fr.t.x / c, 0, fr.t.z / c); return { r: v3(-t.z, 0, t.x), u: v3(0, 1, 0), b: v3(-t.x, 0, -t.z), pos: { ...fr.pos } } }

function hash(x: number, y: number): number { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h) }
function noise(x: number, y: number): number { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v) }
const fbm = (x: number, y: number): number => noise(x, y) * 0.5 + noise(x * 2.1, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3) * 0.15 + noise(x * 9.1, y * 9.1) * 0.07

/** Height field patch from rows of points, with smooth normals from the surface itself. */
function grid(b: Builder, rows: V3[][], ps: number[], up: boolean): void {
  const R = rows.length, C = rows[0].length, first = b.count
  for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) {
    const a = rows[Math.max(0, i - 1)][j], c = rows[Math.min(R - 1, i + 1)][j], d = rows[i][Math.max(0, j - 1)], e = rows[i][Math.min(C - 1, j + 1)], q = rows[i][j]
    let nx = (c.y - a.y) * (e.z - d.z) - (c.z - a.z) * (e.y - d.y), ny = (c.z - a.z) * (e.x - d.x) - (c.x - a.x) * (e.z - d.z), nz = (c.x - a.x) * (e.y - d.y) - (c.y - a.y) * (e.x - d.x)
    const l = (Math.hypot(nx, ny, nz) || 1) * (up ? -1 : 1); nx /= l; ny /= l; nz /= l
    b.p = ps[i]; b.v(q.x, q.y, q.z, nx, ny, nz, j, i)
  }
  for (let i = 1; i < R; i++) for (let j = 1; j < C; j++) { const k = first + i * C + j; if (up) b.quad(k - C - 1, k - C, k, k - 1); else b.quad(k - C - 1, k - 1, k, k - C) }
}

/** Ground level used by piers. */
export function groundAt(p: number, edge: number): number {
  if (edge === 2) return p > 3990 && p < 5180 ? -4 : 3
  if (p < 2000) return 4.4
  if (p < 5400) return 3
  return -6
}

export class Scenery {
  readonly chunks: Chunk[] = []
  readonly halos: Halo[] = []
  readonly always = new THREE.Group()
  private socks: { pivot: THREE.Object3D; p: number; cone: THREE.Mesh }[] = []
  private flags: THREE.IUniform = U.uTime
  startLights: THREE.MeshBasicMaterial[] = []
  private m: SceneryMats; private rng = new Rng(77)

  constructor(m: SceneryMats) {
    this.m = m
    this.terrain(); this.lamps(); this.terminal(); this.city(); this.port(); this.bridge(); this.cliffs(); this.station(); this.signs(); this.offshore(); this.furniture()
  }

  private add(name: string, p0: number, p1: number, edge: number, parts: [Builder, THREE.Material, boolean?][]): void {
    const g = new THREE.Group(); g.name = name
    for (const [b, mat, cast] of parts) if (b.idx.length) { const me = new THREE.Mesh(b.geometry(), mat); me.castShadow = !!cast; me.receiveShadow = true; g.add(me) }
    this.chunks.push({ object: g, p0, p1, edge })
  }

  private terrain(): void {
    const { ground, rock, concrete } = this.m
    const strip = (name: string, e: EdgeId, p0: number, p1: number, step: number, mat: THREE.Material, lats: (p: number) => number[], h: (p: number, l: number, road: number) => number, up: (left: boolean) => boolean = () => true) => {
      const L = TRACK.edges[e]
      chunks(e, p0 - L.p0, p1 - L.p0, (s0, s1, a, z) => {
        const b = new Builder(); b.edge = e; const rows: V3[][] = [], ps: number[] = [], n = Math.ceil((s1 - s0) / step)
        for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n, p = L.p0 + s; TRACK.sample(e, s, fr); const y = fr.pos.y; rows.push(lats(p).map(l => flat(e, s, l, h(p, l, y)))); ps.push(p) }
        grid(b, rows, ps, up(rows[0][0].x < 0)); this.add(name, a, z, e, [[b, mat]])
      })
    }
    // Quay, promenade and port aprons. The right edge always ends in a wall to the water.
    const wallAt = (r: number) => [r, r + 0.4, r + 0.5]
    strip('terminal ground', 0, -160, 700, 20, ground, p => { TRACK.sample(0, p + 160, fr); return [-280, -120, -40, fr.left - 0.3] }, (_p, _l, y) => y - 0.12)
    strip('terminal quay', 0, -160, 700, 20, ground, p => { TRACK.sample(0, p + 160, fr); const r = lerp(40, 12, smooth(420, 700, p)); return [fr.right + 0.3, r - 8, ...wallAt(r)] }, (p, l, y) => l > lerp(40, 12, smooth(420, 700, p)) + 0.45 ? -4 : y - 0.12)
    strip('promenade', 0, 700, 2010, 24, ground, () => [-300, -140, -60, -20, 9, 9.4, 9.5], (p, l) => l > 9.45 ? -4 : lerp(4.8, 4.4, sat((p - 700) / 60)))
    const hill = (p: number, l: number, y: number): number => {
      const d = Math.abs(l), over = smooth(2135, 2175, p) * (1 - smooth(3480, 3520, p))
      const away = smooth(9, 70, d), r = l < 0 ? 1 : 0.62
      const open = y - 0.2 + away * (26 + 30 * fbm(p * 0.006, l * 0.012 + 9)) * r * smooth(1985, 2140, p) * (1 - smooth(3500, 3660, p))
      const cap = y + 13.5 + 16 * fbm(p * 0.01, l * 0.02) + away * 24 * r * fbm(p * 0.005 + 3, 2)
      let v = lerp(open, cap, over)
      if (l > 90) v = lerp(v, -6, smooth(90, 150, l))
      return v
    }
    strip('hill left', 0, 1990, 2151, 9, rock, () => [-300, -200, -140, -90, -60, -40, -28, -20, -14, -10.5, -8.4], hill)
    strip('hill right', 0, 1990, 2151, 9, rock, () => [8.4, 10.5, 14, 20, 30, 45, 70, 100, 150], hill)
    strip('hill top', 0, 2152, 3508, 22, rock, () => [-300, -160, -90, -50, -30, -12, 0, 12, 30, 60, 100, 150], hill)
    strip('cut left', 0, 3509, 3732, 10, rock, p => { TRACK.sample(0, p + 160, fr); const e = fr.left - 1; return [-300, -200, -140, -90, -60, -42, -32, -26, Math.min(-24, e - 3), e - 1, e] }, (p, l, y) => hill(p, Math.min(0, l + (Math.max(0, p - 3560) * 0.05)), y))
    strip('cut right', 0, 3509, 3732, 10, rock, () => [8.4, 10.5, 14, 20, 30, 45, 70, 100, 150], hill)
    strip('port apron', 1, 3730, 5290, 22, ground, () => [-260, -120, -40, -7.9], (_p, l, y) => l < -30 ? 2.8 : y - 0.13)
    strip('port quay', 1, 3730, 5290, 22, ground, () => [7.9, 30, 52, 52.4, 52.5], (_p, l, y) => l > 52.45 ? -4 : l > 20 ? 2.9 : y - 0.13)
    strip('abutment', 3, 5290, 5402, 12, ground, p => { TRACK.sample(3, p - 5290, fr); return [-120, -40, fr.left - 0.5] }, (_p, l, y) => l < -20 ? 3 : y - 0.2)
    strip('abutment right', 3, 5290, 5402, 12, ground, p => { TRACK.sample(3, p - 5290, fr); return [fr.right + 0.5, fr.right + 14, fr.right + 26] }, (_p, l, y) => l > 30 ? -5 : y - 0.2)
    // Cliffs: layered rock on the left, falling away to the sea on the right.
    const cliff = (p: number, k: number): [number, number] => {
      const enter = smooth(7385, 7460, p), H = (34 + 34 * fbm(p * 0.008, 1.3)) * enter * (1 - 0.75 * smooth(8090, 8200, p)) + 1
      const t = k / 13, step = Math.floor(t * 6 + noise(p * 0.03, k) * 0.8) / 6
      const out = 3.2 + step * 13 + (noise(p * 0.11, k * 0.9) - 0.5) * 3.4 * smooth(0, 2, k) + noise(p * 0.35, k * 2.2) * 0.9 * smooth(0, 1, k)
      return [out, H * Math.pow(t, 0.8) - 0.3]
    }
    const e3 = TRACK.edges[3]
    chunks(3, 7385 - e3.p0, e3.length, (s0, s1, a, z) => {
      const b = new Builder(), r = new Builder(); b.edge = r.edge = 3; const rows: V3[][] = [], low: V3[][] = [], ps: number[] = [], n = Math.ceil((s1 - s0) / 4)
      for (let i = 0; i <= n; i++) {
        const s = s0 + (s1 - s0) * i / n, p = e3.p0 + s; TRACK.sample(3, s, fr); const y = fr.pos.y, L = fr.left, Rr = fr.right
        const wide = smooth(8120, 8200, p) * 34
        const row: V3[] = [flat(3, s, L - 0.4, y - 0.25)]
        for (let k = 0; k <= 13; k++) { const [o, h] = cliff(p, k); row.push(flat(3, s, L - o - wide, y + h)) }
        row.push(flat(3, s, L - 60 - wide, y + 40 * smooth(7385, 7460, p) + 14 * fbm(p * 0.01, 4)), flat(3, s, L - 170, y + 70 * smooth(7385, 7460, p) * fbm(p * 0.004, 8) + 12))
        rows.push(row.reverse()); ps.push(p)
        const d = (k: number) => 1.5 + k * 3.4 + noise(p * 0.12, k + 20) * 3
        low.push([flat(3, s, Rr + 0.45, y - 0.25), ...[0, 1, 2, 3, 4, 5].map(k => flat(3, s, Rr + d(k), lerp(y - 0.6, -5, Math.pow(k / 5, 0.7))))])
      }
      grid(b, rows, ps, true); grid(r, low, ps, true)
      this.add('cliff', a, z, 3, [[b, rock], [r, rock]])
    })
    // Far ridges inland.
    const far = new Builder(); far.lit = false
    for (const [d, h, seed] of [[900, 170, 1], [1700, 330, 5]] as const) {
      const rows: V3[][] = [], ps: number[] = []
      for (let p = -700; p <= 9300; p += 110) { const l = TRACK.fromProgress(clamp(p, -160, 8900), 'low', newLoc()); const q = clamp(p, -160, 8900), base = flat(l.edge, l.s, -d, 0), lv = level(l.edge, l.s), ext = p - q, y = h * (0.35 + 0.9 * fbm(p * 0.0016 + seed, seed)); rows.push([v3(base.x - lv.r.x * 500 - lv.b.x * ext, y * 0.6, base.z - lv.r.z * 500 - lv.b.z * ext), v3(base.x - lv.b.x * ext, y, base.z - lv.b.z * ext), v3(base.x + lv.r.x * 260 - lv.b.x * ext, -10, base.z + lv.r.z * 260 - lv.b.z * ext)]); ps.push(p) }
      grid(far, rows, ps, true)
    }
    const fm = new THREE.Mesh(far.geometry(), rock); fm.name = 'ridges'; this.always.add(fm)
    void concrete
  }

  /** Lamp posts, arms and heads, instanced per kind, plus one halo per lamp. */
  private lamps(): void {
    const by = new Map<string, typeof LAMP_LIST[number][]>()
    for (const l of LAMP_LIST) { if (l.kind === 'tunnel') continue; const k = l.kind + Math.floor((l.p + 400) / 400) + 'e' + l.edge; (by.get(k) ?? by.set(k, []).get(k)!).push(l) }
    for (const list of by.values()) {
      const steel = new Builder(), head = new Builder(); head.lit = false
      for (const l of list) {
        const { r, u, b } = level(l.edge, l.s), base = l.kind === 'cliff' ? 0.3 : 0.4, out = l.side
        steel.p = l.p; steel.edge = l.edge; steel.sky = 1
        TRACK.sample(l.edge, l.s, fr); const lim = out < 0 ? fr.left - 0.32 : fr.right + 0.32
        const foot = pt(l.edge, l.s, lim, base), top = v3(foot.x, l.y + 0.35, foot.z)
        steel.beam(foot, top, 0.16, 0.16)
        steel.beam(top, v3(l.x, l.y + 0.16, l.z), 0.1, 0.1)
        steel.box(v3(l.x, l.y + 0.1, l.z), r, u, b, 0.42, 0.05, 0.17)
        head.box(v3(l.x, l.y + 0.035, l.z), r, u, b, 0.36, 0.018, 0.13)
        this.halos.push({ x: l.x, y: l.y, z: l.z, r: l.r, g: l.g, b: l.b, size: l.kind === 'flood' || l.kind === 'station' ? 3.4 : 2.5 })
      }
      const c = LAMP_COLOR[list[0].kind], mat = new THREE.MeshBasicMaterial(); mat.color.setRGB(c[0] * 9, c[1] * 9, c[2] * 9)
      const ps = list.map(l => l.p)
      this.add('lamps ' + list[0].kind, Math.min(...ps), Math.max(...ps), list[0].edge, [[steel, this.m.steel, true], [head, mat]])
    }
  }

  private boxes(name: string, p0: number, p1: number, edge: number, mat: THREE.Material, items: { c: V3; r: V3; b: V3; w: number; h: number; d: number; tint?: number; seed?: number; bake?: [number, number, number] }[], sized = false): void {
    if (!items.length) return
    const geo = new THREE.BoxGeometry(1, 1, 1), n = geo.attributes.position.count
    const bk = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const up = geo.attributes.normal.getY(i), y = geo.attributes.position.getY(i); const g = up > 0.5 ? 0.5 : y < 0 ? 0.5 : 0.12; bk[i * 4] = g * 0.5; bk[i * 4 + 1] = g * 0.45; bk[i * 4 + 2] = g * 0.38; bk[i * 4 + 3] = 1 }
    geo.setAttribute('aBake', new THREE.BufferAttribute(bk, 4))
    const me = new THREE.InstancedMesh(geo, mat, items.length), M = new THREE.Matrix4(), size = new Float32Array(items.length * 4), c = new THREE.Color()
    items.forEach((q, i) => {
      M.makeBasis(new THREE.Vector3(q.r.x * q.w, q.r.y * q.w, q.r.z * q.w), new THREE.Vector3(0, q.h, 0), new THREE.Vector3(q.b.x * q.d, q.b.y * q.d, q.b.z * q.d)).setPosition(q.c.x, q.c.y, q.c.z)
      me.setMatrixAt(i, M); size.set([q.w, q.h, q.d, q.seed ?? i], i * 4); if (q.tint !== undefined) me.setColorAt(i, c.setHex(q.tint))
    })
    if (sized) geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 4))
    me.computeBoundingSphere(); me.name = name; me.receiveShadow = true; me.castShadow = !sized
    const g = new THREE.Group(); g.name = name; g.add(me); this.chunks.push({ object: g, p0, p1, edge })
  }

  private gantry(p: number, h: number, dark = this.m.metal, extra?: (sign: (l: number, y: number, w: number, hh: number, mat: THREE.Material) => void) => void, edge: EdgeId = 0): void {
    const b = new Builder(), s = p - TRACK.edges[edge].p0; b.p = p; b.edge = edge
    TRACK.sample(edge, s, fr); const L = fr.left - 0.9, R = fr.right + 0.9
    for (const l of [L, R]) { b.beam(pt(edge, s, l, -0.6), pt(edge, s, l, h + 1.1), 0.34, 0.34) }
    for (const y of [h, h + 1.1]) b.beam(pt(edge, s, L, y), pt(edge, s, R, y), 0.16, 0.16)
    for (let l = L; l < R - 0.8; l += 1.6) { b.beam(pt(edge, s, l, h), pt(edge, s, l + 0.8, h + 1.1), 0.07); b.beam(pt(edge, s, l + 0.8, h + 1.1), pt(edge, s, l + 1.6, h), 0.07) }
    this.add('gantry', p - 1, p + 1, edge, [[b, dark, true]])
    const g = this.chunks[this.chunks.length - 1].object
    extra?.((l, y, w, hh, mat) => { const me = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), mat), q = pt(edge, s, l, y); TRACK.sample(edge, s, fr); me.matrixAutoUpdate = false; me.matrix.makeBasis(new THREE.Vector3(fr.r.x, fr.r.y, fr.r.z), new THREE.Vector3(fr.u.x, fr.u.y, fr.u.z), new THREE.Vector3(-fr.t.x, -fr.t.y, -fr.t.z)).setPosition(q.x - fr.t.x * 0.25, q.y - fr.t.y * 0.25, q.z - fr.t.z * 0.25); me.matrixWorldNeedsUpdate = true; g.add(me) })
  }

  private signMat(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, gain = 1.5): THREE.MeshBasicMaterial {
    const m = new THREE.MeshBasicMaterial({ map: drawTexture(w, h, draw) }); m.color.setScalar(gain); return m
  }

  private signs(): void {
    const arrow = (g: CanvasRenderingContext2D, x: number, y: number, s: number, turn: number, c: string) => { g.save(); g.translate(x, y); g.rotate(turn); g.fillStyle = c; g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.62, -s * 0.25); g.lineTo(s * 0.2, -s * 0.25); g.lineTo(s * 0.2, s * 0.9); g.lineTo(-s * 0.2, s * 0.9); g.lineTo(-s * 0.2, -s * 0.25); g.lineTo(-s * 0.62, -s * 0.25); g.closePath(); g.fill(); g.restore() }
    const board = (dist: string) => {
      const ex = this.signMat(768, 256, (g, w, h) => { g.fillStyle = '#06241f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#58f2c0'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16); arrow(g, 92, 128, 74, -0.6, '#8dffd9'); text(g, 'EXPRESS', 178, 88, 92, { weight: 700, align: 'left', stretch: 'semi-condensed', color: '#dffff4' }); text(g, 'CLEARANCE ONLY', 180, 172, 50, { weight: 600, align: 'left', color: '#8dffd9', stretch: 'semi-condensed' }); text(g, dist, w - 34, 214, 44, { align: 'right', color: '#dffff4' }) }, 1.7)
      const lo = this.signMat(768, 256, (g, w, h) => { g.fillStyle = '#0d1b2c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#dbe7f2'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16); arrow(g, 92, 128, 74, 0, '#fff'); text(g, 'PORT ROAD', 178, 88, 88, { weight: 700, align: 'left', stretch: 'semi-condensed' }); text(g, 'OPEN TO ALL', 180, 172, 50, { align: 'left', color: '#a9c0d6', stretch: 'semi-condensed' }); text(g, dist, w - 34, 214, 44, { align: 'right' }) }, 1.7)
      return { ex, lo }
    }
    const a = board('250 m'), b = board('100 m')
    this.gantry(3310, 4.35, this.m.metal, s => { s(-3.3, 4.85, 5.1, 1.7, a.ex); s(3.1, 4.85, 5.1, 1.7, a.lo) })
    this.gantry(3462, 4.35, this.m.metal, s => { s(-3.3, 4.85, 5.1, 1.7, b.ex); s(3.1, 4.85, 5.1, 1.7, b.lo) })
    this.gantry(3580, 7, this.m.metal, s => { s(-5.6, 7.6, 6.6, 2.2, board('LEFT').ex); s(3.4, 7.6, 6.6, 2.2, board('AHEAD').lo) })
    // Start and finish.
    this.gantry(0, 7.4, this.m.metal, s => s(0, 8, 15, 2.1, this.signMat(1536, 214, (g, w, h) => { g.fillStyle = '#0a1017'; g.fillRect(0, 0, w, h); text(g, 'GLASSWATER FERRY TERMINAL', w / 2, h / 2 + 6, 104, { weight: 600, color: '#ffd9a0', stretch: 'semi-condensed', spacing: 6 }) }, 1.9)))
    this.gantry(ROUTE.finish, 7.6, this.m.metal, s => { s(0, 8.4, 16, 2.6, this.signMat(1536, 250, (g, w, h) => { g.fillStyle = '#0b1015'; g.fillRect(0, 0, w, h); for (let i = 0; i < 48; i++) for (let j = 0; j < 2; j++) if ((i + j) & 1) { g.fillStyle = '#dfe8ef'; g.fillRect(i * 32, j * 20, 32, 20); g.fillRect(i * 32, h - 40 + j * 20, 32, 20) } text(g, 'RELAY STATION', w / 2, h / 2 + 4, 118, { weight: 700, spacing: 14, color: '#e9f6ff' }) }, 2)) }, 3)
    // Chevrons on the outside of tight bends and countdown boards before braking zones.
    const chev = this.signMat(128, 128, (g, w, h) => { g.fillStyle = '#1a0d02'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffb02e'; g.lineWidth = 26; g.beginPath(); g.moveTo(86, 12); g.lineTo(38, 64); g.lineTo(86, 116); g.stroke() }, 1.5)
    const plane = new THREE.PlaneGeometry(1, 1)
    const placeRow = (e: EdgeId, s0: number, s1: number, left: boolean) => {
      const list: THREE.Matrix4[] = []
      for (let s = s0; s < s1; s += 13) {
        TRACK.sample(e, s, fr); const side = left ? 1 : -1, lat = (left ? fr.right : fr.left) + side * 0.34, y = e === 0 && s > 2300 && s < 3670 ? 1.15 : 1.35
        const q = pt(e, s, lat, y); TRACK.sample(e, s, fr)
        const inward = new THREE.Vector3(-fr.t.x - fr.r.x * side * 0.75, -fr.t.y, -fr.t.z - fr.r.z * side * 0.75).normalize(), up = new THREE.Vector3(fr.u.x, fr.u.y, fr.u.z), rt = new THREE.Vector3().crossVectors(up, inward).normalize()
        list.push(new THREE.Matrix4().makeBasis(rt.multiplyScalar(left ? 0.95 : -0.95), up.clone().multiplyScalar(0.95), inward).setPosition(q.x, q.y, q.z))
      }
      const me = new THREE.InstancedMesh(plane, chev, list.length); list.forEach((x, i) => me.setMatrixAt(i, x)); me.computeBoundingSphere()
      const g = new THREE.Group(); g.add(me); g.name = 'chevrons'; this.chunks.push({ object: g, p0: TRACK.progress(e, s0), p1: TRACK.progress(e, s1), edge: e })
    }
    chev.side = THREE.DoubleSide
    placeRow(0, 2925 + 160, 3110 + 160, true); placeRow(2, TRACK.edges[2].length - 270, TRACK.edges[2].length - 105, false); placeRow(3, 7600 - 5290, 7835 - 5290, false)
    placeRow(1, 150, 350, true); placeRow(1, 440, 655, false); placeRow(1, 925, 1105, false); placeRow(0, 480 + 160, 690 + 160, false)
    const count = (e: EdgeId, s: number, sides: number[]) => [150, 100, 50].forEach((d, i) => {
      const mat = this.signMat(96, 192, (g, w, h) => { g.fillStyle = '#e8eef2'; g.fillRect(0, 0, w, h); g.fillStyle = '#c9281e'; for (let k = 0; k <= 2 - i; k++) { g.save(); g.translate(0, 40 + k * 44); g.transform(1, -0.4, 0, 1, 0, 0); g.fillRect(8, 14, w - 16, 22); g.restore() } }, 0.9)
      for (const sd of sides) { TRACK.sample(e, s - d, fr); const q = pt(e, s - d, (sd < 0 ? fr.left : fr.right) + sd * 0.45, 1.7); TRACK.sample(e, s - d, fr); const me = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.5), mat); me.matrixAutoUpdate = false; me.matrix.makeBasis(new THREE.Vector3(fr.r.x, fr.r.y, fr.r.z), new THREE.Vector3(fr.u.x, fr.u.y, fr.u.z), new THREE.Vector3(-fr.t.x, -fr.t.y, -fr.t.z)).setPosition(q.x, q.y, q.z); const g = new THREE.Group(); g.add(me); this.chunks.push({ object: g, p0: TRACK.progress(e, s - d), p1: TRACK.progress(e, s - d), edge: e }) }
    })
    count(0, 2935 + 160, [1]); count(2, TRACK.edges[2].length - 270, [-1]); count(3, 7655 - 5290, [-1])
  }

  private terminal(): void {
    const rng = this.rng, bs: Parameters<Scenery['boxes']>[5] = []
    // Departure hall and sheds on the left.
    for (let p = -150; p < 560; p += 46) { const s = p + 160, { r, b } = level(0, s), h = 9 + rng.next() * 9, c = flat(0, s, -42 - rng.next() * 8, 5 + h / 2); bs.push({ c, r, b, w: 26, h, d: 42, seed: p }) }
    for (let i = 0; i < 26; i++) { const p = -150 + rng.next() * 800, s = p + 160, { r, b } = level(0, s), h = 16 + rng.next() * 44, c = flat(0, s, -90 - rng.next() * 150, 5 + h / 2); bs.push({ c, r, b, w: 22 + rng.next() * 16, h, d: 20 + rng.next() * 18, seed: i * 3.1 }) }
    this.boxes('terminal halls', -160, 650, 0, this.m.city, bs, true)
    // The night ferry, moored beside the straight.
    const hull = new Builder(), white = new Builder(), glow = new Builder(); glow.lit = false
    const fs = 330, { r, u, b } = level(0, fs), o = flat(0, fs, 58, 0), at = (x: number, y: number, z: number): V3 => v3(o.x + r.x * x + b.x * z, y, o.z + r.z * x + b.z * z)
    const ring = (y: number, w: number, L: number): V3[] => { const out: V3[] = []; for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); out.push(at(Math.sign(c) * Math.pow(Math.abs(c), 0.35) * w, y, Math.sign(sn) * Math.pow(Math.abs(sn), 0.8) * L)) } return out }
    const levels: [number, number, number][] = [[-2, 9, 68], [2, 10.5, 74], [7, 11.4, 78], [10.5, 11.6, 80]]
    for (let k = 0; k < levels.length - 1; k++) { const A = ring(...levels[k]), B = ring(...levels[k + 1]); hull.p = 170; for (let i = 0; i < 40; i++) { const j = (i + 1) % 40; hull.face(A[j], A[i], B[i], B[j]) } }
    white.p = 170
    this.add('ferry hull', 30, 330, 0, [[hull, this.m.metal]])
    const decks = [[10.5, 72, 4.2, 10.6], [14.7, 66, 3.6, 10.2], [18.3, 58, 3.4, 9.4], [21.7, 40, 3.2, 8.2], [24.9, 14, 3, 7]]
    this.boxes('ferry decks', 30, 330, 0, this.m.city, decks.map(([y, L, h, w], i) => ({ c: at(0, y + h / 2, -6), r, b, w: w * 2, h, d: L * 2, seed: 100 + i, tint: 0xdfe6ea })), true)
    const fun = new Builder(); fun.box(at(0, 31, 18), r, u, b, 2.4, 5, 5); fun.beam(at(0, 27, -14), at(0, 40, -14), 0.5); this.add('ferry funnel', 30, 330, 0, [[fun, this.m.metal]])
    for (const [x, y, z, c] of [[0, 40, -14, 0], [0, 12, -80, 1], [-11, 12, -40, 1], [-11, 12, 0, 1], [-11, 12, 40, 1]] as const) { const q = at(x, y, z); this.halos.push({ ...q, r: 1, g: c ? 0.85 : 0.15, b: c ? 0.6 : 0.1, size: 3, blink: c ? 0 : 1 }) }
    // Loading cranes beyond the hall.
    for (const [p, l] of [[-40, -78], [250, 34], [470, -70], [600, 30]] as const) this.crane(0, p + 160, l, 5, 0.8)
    // Tugs with working lights.
    for (const [p, l] of [[420, 110], [560, 150], [760, 90]] as const) { const q = flat(0, p + 160, l, 0), v = level(0, p + 160), t = new Builder(), w = new Builder(); w.lit = false; t.p = p; t.box(v3(q.x, 1, q.z), v.r, v.u, v.b, 3.2, 1.4, 8); t.box(v3(q.x, 4, q.z), v.r, v.u, v.b, 2, 1.8, 2.6); t.beam(v3(q.x, 5, q.z), v3(q.x, 11, q.z), 0.2); w.box(v3(q.x, 4.6, q.z), v.r, v.u, v.b, 2.05, 0.4, 2.65); this.add('tug', p - 40, p + 40, 0, [[t, this.m.metal], [w, this.m.glow]]); this.halos.push({ x: q.x, y: 11, z: q.z, r: 1, g: 0.9, b: 0.7, size: 4 }, { x: q.x, y: 9, z: q.z, r: 1, g: 0.2, b: 0.1, size: 2 }) }
    // Overhead boarding bridge.
    const br = new Builder(), bl = new Builder(); bl.lit = false; br.p = 200; br.beam(pt(0, 360, -40, 9), pt(0, 360, 46, 9), 3.4, 3); bl.beam(pt(0, 358.2, -40, 9.2), pt(0, 358.2, 46, 9.2), 0.05, 1.1); br.beam(pt(0, 360, -13, 0), pt(0, 360, -13, 8), 0.7); br.beam(pt(0, 360, 13, 0), pt(0, 360, 13, 8), 0.7)
    const warm = new THREE.MeshBasicMaterial(); warm.color.setRGB(1.5, 1.05, 0.62)
    this.add('boarding bridge', 190, 210, 0, [[br, this.m.metal, true], [bl, warm]])
  }

  private crane(e: EdgeId, s: number, lat: number, ground: number, k: number): void {
    const b = new Builder(), p = TRACK.progress(e, s); b.p = p; b.lit = false; b.edge = e
    const { r, b: z } = level(e, s), o = flat(e, s, lat, ground), q = (x: number, y: number, w: number): V3 => v3(o.x + (r.x * x + z.x * w) * k, ground + y * k, o.z + (r.z * x + z.z * w) * k)
    for (const w of [-9, 9]) {
      for (const x of [-9, 9]) b.beam(q(x, 0, w), q(x, 42, w), 1.3 * k)
      b.beam(q(-9, 12, w), q(9, 12, w), 1.1 * k); b.beam(q(-9, 42, w), q(9, 42, w), 1.2 * k); b.beam(q(-9, 12, w), q(9, 42, w), 0.6 * k); b.beam(q(9, 42, w), q(0, 64, w * 0.3), 0.8 * k); b.beam(q(-9, 42, w), q(0, 64, w * 0.3), 0.8 * k)
    }
    for (const y of [12, 42]) for (const x of [-9, 9]) b.beam(q(x, y, -9), q(x, y, 9), 1 * k)
    for (const w of [-2.6, 2.6]) b.beam(q(-26, 43, w), q(46, 43, w), 1.2 * k)
    for (let x = -24; x < 46; x += 6) { b.beam(q(x, 43, -2.6), q(x + 3, 43, 2.6), 0.4 * k) }
    b.beam(q(0, 64, 0), q(44, 44, 0), 0.4 * k); b.beam(q(0, 64, 0), q(22, 44, 0), 0.35 * k); b.beam(q(0, 64, 0), q(-24, 44, 0), 0.35 * k)
    b.box(q(8, 40, 0), r, v3(0, 1, 0), z, 1.6 * k, 1.5 * k, 2 * k)
    this.add('crane', p - 60, p + 60, e, [[b, this.m.metal]])
    for (const [x, y] of [[0, 65], [46, 44], [-26, 44]]) this.halos.push({ ...q(x, y, 0), r: 1, g: 0.12, b: 0.06, size: 2.6, blink: 1 })
    this.halos.push({ ...q(20, 41, 0), r: 1, g: 0.85, b: 0.6, size: 3.4 })
  }

  private city(): void {
    const rng = this.rng
    for (let k = 0; k < 7; k++) {
      const bs: Parameters<Scenery['boxes']>[5] = [], p0 = 640 + k * 190
      for (let i = 0; i < 34; i++) {
        const p = p0 + rng.next() * 190; if (p > 1960) continue
        const s = p + 160, row = i < 9 ? 0 : i < 20 ? 1 : 2, lat = -[34, 78, 150][row] - rng.next() * [10, 30, 110][row], { r, b } = level(0, s)
        const h = [14, 24, 34][row] + Math.pow(rng.next(), 2) * [16, 46, 84][row], w = 15 + rng.next() * 15, d = 15 + rng.next() * 16
        bs.push({ c: flat(0, s, lat, 4.4 + h / 2), r, b, w, h, d, seed: rng.next() * 50 })
        if (row > 0 && h > 50) { bs.push({ c: flat(0, s, lat, 4.4 + h + 3), r, b, w: w * 0.5, h: 6, d: d * 0.5, seed: 0.5 }); const q = flat(0, s, lat, 4.4 + h + 9); this.halos.push({ ...q, r: 1, g: 0.15, b: 0.08, size: 2.4, blink: 1 }) }
      }
      this.boxes('city ' + k, p0, p0 + 190, 0, this.m.city, bs, true)
    }
    // Rooftop signs, all from this fiction.
    const names: [number, number, number, string, string][] = [[905, -40, 26, 'HOTEL MERIDIEN 9', '#ff9d5c'], [1190, -46, 30, 'KESTREL LINE', '#7fd8ff'], [1450, -44, 30, 'NOCTURNE', '#ff6b7d'], [1720, -48, 32, 'GLASSWATER', '#ffe0a8']]
    for (const [p, l, y, s, c] of names) {
      const mat = this.signMat(1024, 160, (g, w, h) => { g.clearRect(0, 0, w, h); g.shadowColor = c; g.shadowBlur = 24; text(g, s, w / 2, h / 2 + 6, 104, { weight: 500, color: c, spacing: 8, stretch: 'semi-condensed' }) }, 2.6)
      mat.transparent = true; mat.depthWrite = false; mat.blending = THREE.AdditiveBlending
      const me = new THREE.Mesh(new THREE.PlaneGeometry(26, 4.06), mat), q = flat(0, p + 160, l + 14, y + 4), v = level(0, p + 160)
      const n = new THREE.Vector3(v.r.x * 0.62 + v.b.x * 0.78, 0, v.r.z * 0.62 + v.b.z * 0.78).normalize(), up = new THREE.Vector3(0, 1, 0)
      me.matrixAutoUpdate = false; me.matrix.makeBasis(new THREE.Vector3().crossVectors(up, n), up, n).setPosition(q.x, q.y, q.z); const g = new THREE.Group(); g.add(me); this.chunks.push({ object: g, p0: p, p1: p, edge: 0 })
    }
  }

  private port(): void {
    const rng = this.rng, L = TRACK.edges[1].length, pal = [0x7d2f22, 0x23506b, 0x2c5d49, 0x9a6a1f, 0x555c62, 0x3b3f58, 0x8a4322]
    const free = (q: V3): boolean => { const e = TRACK.edges[2]; for (let i = 0; i < e.count; i += 6) if (Math.hypot(e.x[i] - q.x, e.z[i] - q.z) < 13) return false; for (const t of [TRACK.edges[1], TRACK.edges[0], TRACK.edges[3]]) for (let i = 0; i < t.count; i += 5) if (Math.hypot(t.x[i] - q.x, t.z[i] - q.z) < 11.4) return false; return true }
    for (let k = 0; k < 8; k++) {
      const s0 = 180 + k * 150, items: Parameters<Scenery['boxes']>[5] = []
      for (let s = s0; s < s0 + 150 && s < L - 170; s += 13.4) for (const side of [-1, 1]) for (let row = 0; row < (side < 0 ? 4 : 2); row++) {
        const canyon = s > 330 && s < 1160
        if (!canyon && row === 0 && rng.next() < 0.6) continue
        if (row > 0 && rng.next() < 0.28) continue
        const lat = side * (11.6 + row * 6.4 + (row > 1 ? 14 : 0)), n = canyon && row === 0 ? 2 + Math.floor(rng.next() * 2.4) : 1 + Math.floor(rng.next() * 4), { r, b } = level(1, s), base = flat(1, s, lat, 0)
        TRACK.sample(1, s, fr); const y0 = fr.pos.y - 0.1
        if (!free(base)) continue
        for (let j = 0; j < n; j++) items.push({ c: v3(base.x, y0 + 1.3 + j * 2.62, base.z), r, b, w: 2.44, h: 2.59, d: 12.2, tint: pal[Math.floor(rng.next() * pal.length)] })
      }
      this.boxes('containers ' + k, ROUTE.g1 + s0, ROUTE.g1 + s0 + 150, 1, this.m.container, items)
    }
    for (const [s, l] of [[470, 40], [690, 44], [910, 40], [1180, 38]] as const) { const q = flat(1, s, l, 0); if (free(q)) this.crane(1, s, l, 3, 1) }
    const bs: Parameters<Scenery['boxes']>[5] = []
    for (let i = 0; i < 40; i++) { const s = rng.next() * L, { r, b } = level(1, s), h = 10 + rng.next() * 26, c = flat(1, s, -90 - rng.next() * 150, 3 + h / 2); bs.push({ c, r, b, w: 24 + rng.next() * 26, h, d: 22 + rng.next() * 24, seed: i * 2.7 }) }
    this.boxes('warehouses', 3760, 5250, 1, this.m.city, bs, true)
  }

  private bridge(): void {
    const e: EdgeId = 3, e3 = TRACK.edges[3], S = (p: number) => p - e3.p0
    const cable: { a: V3; b: V3 }[][] = []
    ;[5640, 6240, 6840].forEach((p, k) => {
      const con = new Builder(), glow = new Builder(); con.p = p; con.edge = e; glow.lit = false
      const { r, b } = level(e, S(p)), o = flat(e, S(p), 0, 0); TRACK.sample(e, S(p), fr); const deck = fr.pos.y, top = deck + 92
      const q = (x: number, y: number, z = 0): V3 => v3(o.x + r.x * x + b.x * z, y, o.z + r.z * x + b.z * z)
      for (const sd of [-1, 1]) { con.beam(q(sd * 15, -8), q(sd * 11.4, deck + 14), 4.2, 5.4); con.beam(q(sd * 11.4, deck + 13), q(sd * 3.2, top - 14), 3.2, 4.4); con.beam(q(sd * 3.2, top - 15), q(sd * 3.2, top), 2.8, 4) }
      con.beam(q(-13, deck - 5), q(13, deck - 5), 3, 4); con.beam(q(-10, deck + 24), q(10, deck + 24), 2, 2.6); con.beam(q(-3, top - 8), q(3, top - 8), 2.4, 3); con.box(q(0, -4), r, v3(0, 1, 0), b, 24, 3.4, 10)
      for (const sd of [-1, 1]) { glow.beam(q(sd * 9.35, deck + 15, 2.3), q(sd * 4.6, top - 16, 2.3), 0.1); glow.beam(q(sd * 9.35, deck + 15, -2.3), q(sd * 4.6, top - 16, -2.3), 0.1) }
      this.add('pylon', p - 260, p + 260, e, [[con, this.m.concrete, true], [glow, this.m.white]])
      this.halos.push({ ...q(0, top + 2), r: 1, g: 0.12, b: 0.08, size: 5, blink: 1 }); for (const sd of [-1, 1]) this.halos.push({ ...q(sd * 12, deck + 13), r: 0.75, g: 0.88, b: 1, size: 5 })
      const list: { a: V3; b: V3 }[] = []
      for (const sd of [-1, 1]) for (const dir of [-1, 1]) for (let i = 1; i <= 17; i++) { const sp = S(p) + dir * (14 + i * 15.2); if (sp < 4 || sp > S(7400)) continue; TRACK.sample(e, sp, fr); list.push({ a: q(sd * 3.2, top - 3 - (17 - i) * 2.5, dir * -2), b: pt(e, sp, (sd < 0 ? fr.left - 0.75 : fr.right + 0.75), 0.4) }) }
      cable[k] = list
    })
    const geo = new THREE.CylinderGeometry(0.085, 0.085, 1, 6, 1, true); geo.setAttribute('aBake', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 4).map((_, i) => i % 4 === 3 ? 1 : 0.35), 4))
    cable.forEach((list, k) => {
      const me = new THREE.InstancedMesh(geo, this.m.steel, list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0)
      list.forEach(({ a, b }, i) => { const d = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z), l = d.length(); Q.setFromUnitVectors(Y, d.normalize()); M.compose(new THREE.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), Q, new THREE.Vector3(1, l, 1)); me.setMatrixAt(i, M) })
      me.computeBoundingSphere(); const g = new THREE.Group(); g.add(me); g.name = 'stays'; const c = [5640, 6240, 6840][k]; this.chunks.push({ object: g, p0: c - 270, p1: c + 270, edge: e })
    })
    // Windsocks lean into a gust shortly before it reaches the road.
    for (const p of [5540, 5800, 6060, 6380, 6660, 6980, 7220]) {
      const b = new Builder(), side = (p / 20) & 1 ? 1 : -1; b.p = p; b.edge = e; TRACK.sample(e, S(p), fr); const lat = side < 0 ? fr.left - 0.5 : fr.right + 0.5, foot = pt(e, S(p), lat, 0.3), topY = pt(e, S(p), lat, 5.6)
      b.beam(foot, topY, 0.1); this.add('sock pole', p, p, e, [[b, this.m.steel]])
      const len = 3.2, c = new THREE.CylinderGeometry(0.44, 0.24, len, 12, 5, true); c.translate(0, -len / 2, 0)
      const cm = drawTexture(64, 256, (g, w, h) => { for (let i = 0; i < 5; i++) { g.fillStyle = i & 1 ? '#f4efe6' : '#ff5a1c'; g.fillRect(0, i * h / 5, w, h / 5 + 1) } })
      const mat = new THREE.MeshBasicMaterial({ map: cm, side: THREE.DoubleSide }); mat.color.setScalar(0.95)
      const cone = new THREE.Mesh(c, mat), pivot = new THREE.Object3D(); pivot.position.set(topY.x, topY.y, topY.z); TRACK.sample(e, S(p), fr); pivot.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(fr.r.x, fr.r.y, fr.r.z), new THREE.Vector3(fr.u.x, fr.u.y, fr.u.z), new THREE.Vector3(-fr.t.x, -fr.t.y, -fr.t.z))); pivot.add(cone)
      this.socks.push({ pivot, p, cone }); const g = new THREE.Group(); g.add(pivot); this.chunks.push({ object: g, p0: p, p1: p, edge: e })
    }
  }

  private cliffs(): void {
    // Rock nets and warning beacons on the tightening bend.
    for (let p = 7570; p < 7850; p += 28) { TRACK.sample(3, p - 5290, fr); const q = pt(3, p - 5290, fr.left - 0.3, 1.25); this.halos.push({ ...q, r: 1, g: 0.55, b: 0.12, size: 1.3, blink: 2 }) }
  }

  private station(): void {
    const e: EdgeId = 3, S = (p: number) => p - 5290, met = new Builder(), wh = new Builder(), glow = new Builder(); glow.lit = false; met.edge = wh.edge = e
    const mast = (p: number, l: number, H: number) => { const o = flat(e, S(p), l, 18); met.p = p; met.lit = false; const W = 3.4; for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) met.beam(v3(o.x + x * W, 17, o.z + z * W), v3(o.x + x * 0.5, 18 + H, o.z + z * 0.5), 0.34); for (let y = 0; y < H; y += 6) { const w = lerp(W, 0.5, y / H), w2 = lerp(W, 0.5, Math.min(1, (y + 6) / H)); for (const [a, c] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) { met.beam(v3(o.x + a[0] * w, 18 + y, o.z + a[1] * w), v3(o.x + c[0] * w2, 24 + y, o.z + c[1] * w2), 0.14); met.beam(v3(o.x + a[0] * w, 18 + y, o.z + a[1] * w), v3(o.x + c[0] * w, 18 + y, o.z + c[1] * w), 0.14) } } for (const y of [H, H * 0.66, H * 0.33]) this.halos.push({ x: o.x, y: 18 + y, z: o.z, r: 1, g: 0.12, b: 0.07, size: 3.6, blink: 1 }); met.lit = true }
    mast(8230, -52, 74); mast(8395, 46, 92); mast(8520, -60, 60); mast(8650, 40, 70)
    const g = new THREE.Group(); g.name = 'station'
    const white = this.m.concrete
    const sph = (p: number, l: number, R: number) => { const o = flat(e, S(p), l, 18 + R * 0.7), geo = new THREE.IcosahedronGeometry(R, 3); geo.setAttribute('aBake', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 4).map((_, i) => i % 4 === 3 ? 1 : 0.8), 4)); const me = new THREE.Mesh(geo, white); me.position.set(o.x, o.y, o.z); g.add(me) }
    sph(8290, -44, 11); sph(8470, -52, 15); sph(8560, 38, 9)
    const dish = (p: number, l: number, R: number, yaw: number) => { const o = flat(e, S(p), l, 18), pts: THREE.Vector2[] = []; for (let i = 0; i <= 12; i++) { const x = i / 12 * R; pts.push(new THREE.Vector2(x, x * x / (R * 1.7))) } const geo = new THREE.LatheGeometry(pts, 36); geo.setAttribute('aBake', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 4).map((_, i) => i % 4 === 3 ? 1 : 0.9), 4)); const m2 = (white as THREE.MeshStandardMaterial); const me = new THREE.Mesh(geo, m2); me.position.set(o.x, 18 + R * 1.3, o.z); me.rotation.set(-0.85, yaw, 0, 'YXZ'); g.add(me); const back = me.clone(); back.scale.set(-1, 1, 1); g.add(back); met.p = p; met.lit = false; met.beam(v3(o.x, 17, o.z), v3(o.x, 18 + R * 1.25, o.z), 1.6); met.lit = true; this.halos.push({ x: o.x, y: 18 + R * 2.1, z: o.z, r: 0.8, g: 0.92, b: 1, size: 2.4 }) }
    dish(8330, 34, 9, 0.7); dish(8440, 36, 12, 0.9); dish(8360, -40, 7, 0.4)
    this.chunks.push({ object: g, p0: 8200, p1: 8640, edge: e })
    this.add('station steel', 8180, 8700, e, [[met, this.m.metal], [glow, this.m.white]])
    const bs: Parameters<Scenery['boxes']>[5] = []
    for (const [p, l, w, h, d] of [[8215, -30, 16, 8, 30], [8300, 28, 14, 7, 26], [8400, -34, 18, 12, 40], [8480, 27, 12, 9, 34], [8600, -32, 18, 9, 40], [8700, 26, 14, 8, 30]] as const) { const { r, b } = level(e, S(p)); bs.push({ c: flat(e, S(p), l, 18 + h / 2 - 0.4), r, b, w, h, d, seed: p }) }
    this.boxes('station halls', 8180, 8760, e, this.m.city, bs, true)
    const gr = new Builder(); gr.edge = e; const rows: V3[][] = [], ps: number[] = []
    for (let p = 8110; p <= 8950; p += 20) { TRACK.sample(3, S(p), fr); rows.push([fr.right + 0.45, fr.right + 20, fr.right + 58, fr.right + 60].map((l, i) => flat(e, S(p), l, i > 2 ? -5 : 17.85))); ps.push(p) }
    grid(gr, rows, ps, true); this.add('station yard', 8110, 8950, e, [[gr, this.m.ground]])
    // Finish light arch
    const f0 = new Builder(); f0.lit = false; TRACK.sample(e, S(8400), fr); for (const l of [fr.left - 0.5, fr.right + 0.5]) f0.beam(pt(e, S(8400) - 0.3, l, 0.8), pt(e, S(8400) - 0.3, l, 7.4), 0.12); f0.beam(pt(e, S(8400) - 0.3, fr.left, 7.35), pt(e, S(8400) - 0.3, fr.right, 7.35), 0.12)
    this.add('finish arch', 8400, 8400, e, [[f0, this.m.white]])
  }

  private offshore(): void {
    const b = new Builder(); b.lit = false
    for (const [p, l] of [[900, 60], [1100, 90], [1340, 60], [1620, 85], [1880, 60], [5600, 120], [6100, -120], [6700, 130], [7200, -90]] as const) { const lo = TRACK.fromProgress(p, 'low', newLoc()), q = flat(lo.edge, lo.s, l, 0); b.beam(v3(q.x, -1, q.z), v3(q.x, 4, q.z), 1.3); b.beam(v3(q.x, 4, q.z), v3(q.x, 6.4, q.z), 0.4); this.halos.push({ x: q.x, y: 6.6, z: q.z, r: l > 0 ? 0.15 : 1, g: l > 0 ? 1 : 0.2, b: l > 0 ? 0.5 : 0.1, size: 3, blink: 1 }) }
    // Distant ships and shore lights across the water.
    const rng = new Rng(5)
    for (const [p, l] of [[700, 620], [1500, 900], [4500, 560], [6300, 700], [6900, -650], [7900, 700]] as const) { const lo = TRACK.fromProgress(p, 'low', newLoc()), q = flat(lo.edge, lo.s, l, 0), { r, b: z } = level(lo.edge, lo.s); b.box(v3(q.x, 5, q.z), r, v3(0, 1, 0), z, 9, 6, 60); b.box(v3(q.x + z.x * 40, 15, q.z + z.z * 40), r, v3(0, 1, 0), z, 8, 6, 9); for (let i = 0; i < 9; i++) this.halos.push({ x: q.x + z.x * (i * 13 - 55), y: 13 + (i > 6 ? 10 : 0), z: q.z + z.z * (i * 13 - 55), r: 1, g: 0.8, b: 0.55, size: 5 }) }
    for (let i = 0; i < 90; i++) { const p = 5300 + rng.next() * 2300, lo = TRACK.fromProgress(p, 'low', newLoc()), q = flat(lo.edge, lo.s, -700 - rng.next() * 500, 8 + rng.next() * 60); this.halos.push({ ...q, r: 1, g: 0.75, b: 0.45, size: 5 + rng.next() * 4 }) }
    const m = new THREE.Mesh(b.geometry(), this.m.metal); this.always.add(m)
  }

  private furniture(): void {
    // Flags that flex in the wind at the terminal and the station.
    const geo = new THREE.PlaneGeometry(2.6, 1.5, 14, 4); geo.translate(1.3, 0, 0)
    const mk = (c: string, c2: string) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: this.flags, uC: { value: new THREE.Color(c) }, uD: { value: new THREE.Color(c2) }, ...fogUniforms() }, vertexShader: 'uniform float uTime; varying vec2 vUv; varying float vS; varying vec3 vW; void main() { vUv = uv; vec3 p = position; float a = p.x * 2.3 - uTime * 9.0 + modelMatrix[3].x; float w = p.x * 0.16; p.z += sin( a ) * w; p.y += sin( a * 0.7 ) * w * 0.4 - p.x * 0.1; vS = cos( a ); vec4 q = modelMatrix * vec4( p, 1.0 ); vW = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }', fragmentShader: `uniform vec3 uC, uD; varying vec2 vUv; varying float vS; varying vec3 vW; ${FOG_FN} void main() { vec3 c = mix( uC, uD, step( 0.33, vUv.y ) * step( vUv.y, 0.66 ) ) * ( 0.32 + 0.16 * vS ); gl_FragColor = vec4( nrFog( c, vW, 1.0 ), 1.0 ); }` })
    const mats = [mk('#d8dee4', '#1c5d8a'), mk('#e08a2e', '#1b2430')]
    for (const [e, p] of [[0, 60], [0, 110], [0, 160], [0, 300], [3, 8180], [3, 8260], [3, 8340], [3, 8420]] as const) for (const sd of [-1, 1]) {
      const s = p - TRACK.edges[e].p0; TRACK.sample(e, s, fr); const l = sd < 0 ? fr.left - 2.2 : fr.right + 2.2, foot = pt(e, s, l, 0), top = v3(foot.x, foot.y + 8, foot.z), b = new Builder(); b.p = p; b.edge = e; b.beam(foot, top, 0.09)
      const fl = new THREE.Mesh(geo, mats[p > 5000 ? 1 : (p / 10) & 1]); fl.position.set(top.x, top.y - 0.85, top.z); const v = level(e, s); fl.rotation.y = Math.atan2(-v.r.z * 0.8 + v.b.z * -0.5, v.r.x * 0.8 + v.b.x * 0.5)
      this.add('flag', p, p, e, [[b, this.m.steel]]); this.chunks[this.chunks.length - 1].object.add(fl)
    }
  }

  update(gust: (p: number, t: number) => number, time: number): void {
    for (const s of this.socks) { const g = gust(s.p, time + 1.8), a = Math.abs(g); s.cone.rotation.set(Math.sin(time * 7 + s.p) * 0.06 + 0.18, 0, Math.sign(g || 1) * (0.25 + a * 1.2) + Math.sin(time * 11 + s.p) * 0.05 * (0.4 + a)) }
  }
}

/** Every lamp glow in one draw. Rain scatters more light, so halos grow with it. */
export function makeHalos(list: Halo[]): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1)
  g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv)
  const a = new Float32Array(list.length * 4), c = new Float32Array(list.length * 4)
  list.forEach((h, i) => { a.set([h.x, h.y, h.z, h.size], i * 4); c.set([h.r, h.g, h.b, h.blink ?? 0], i * 4) })
  g.setAttribute('aPos', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aCol', new THREE.InstancedBufferAttribute(c, 4)); g.instanceCount = list.length
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uRain: U.uRain, uFog: U.uFog },
    vertexShader: `attribute vec4 aPos, aCol; varying vec2 vUv; varying vec3 vC; uniform float uTime, uRain; uniform vec3 uFog;
      void main() { vUv = uv * 2.0 - 1.0; vec4 v = viewMatrix * vec4( aPos.xyz, 1.0 ); float d = length( v.xyz );
        float blink = aCol.w > 1.5 ? step( 0.5, fract( uTime * 1.6 + aPos.x * 0.013 ) ) : aCol.w > 0.5 ? 0.25 + 0.75 * smoothstep( 0.55, 0.9, sin( uTime * 2.4 + aPos.x ) ) : 1.0;
        float s = aPos.w * ( 0.75 + 0.55 * uRain ) * ( 1.0 + d * 0.0045 ); v.xyz *= max( 0.0, 1.0 - 0.5 / d ); v.xy += position.xy * s * 2.0;
        vC = aCol.rgb * blink * exp( - d * uFog.x * 0.75 ) * smoothstep( 3.0, 16.0, d ); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vC; void main() { float r = length( vUv ); float g = exp( - r * r * 26.0 ) * 1.5 + pow( max( 0.0, 1.0 - r ), 3.0 ) * 0.11; gl_FragColor = vec4( vC * g, 1.0 ); }`,
  })
  const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 20; me.name = 'halos'
  return me
}
void sweep
