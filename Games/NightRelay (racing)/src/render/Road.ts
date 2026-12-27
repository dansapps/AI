import * as THREE from 'three'
import { clamp, smooth, v3, type V3 } from '../core/math.ts'
import { type EdgeId, type Frame, newFrame, ROUTE, TRACK, TrackGraph } from '../track/TrackGraph.ts'
import { Builder } from './Builder.ts'
import { patch, U } from './Shading.ts'
import type { TextureLab } from './TextureLab.ts'

/** A culled piece of the world. `p0…p1` is the race distance it covers. */
export interface Chunk { object: THREE.Object3D; p0: number; p1: number; edge: number; cast?: boolean }
export const CHUNK = 160

const f = newFrame()
export type ProfilePoint = [lat: number, h: number]

/** Sweep a profile along an edge. Each segment gets its own normals unless `soft` is set. */
export function sweep(b: Builder, edge: EdgeId, s0: number, s1: number, step: number, profile: (s: number, fr: Frame, p: number) => ProfilePoint[], o: { soft?: boolean; sky?: (h: number, p: number) => number; tile?: number; flip?: boolean } = {}): void {
  const n = Math.max(1, Math.ceil((s1 - s0) / step)), e = TRACK.edges[edge], tile = o.tile ?? 1
  let prev: number[] | null = null
  b.edge = edge
  for (let i = 0; i <= n; i++) {
    const s = s0 + (s1 - s0) * i / n
    TRACK.sample(edge, s, f)
    const p = TRACK.progress(edge, s), pts = profile(s, f, p), row: number[] = []
    b.p = p
    let len = 0
    const cover = 1 - f.cover
    for (let k = 0; k < pts.length - 1; k++) {
      const [l0, h0] = pts[k], [l1, h1] = pts[k + 1]
      const dl = l1 - l0, dh = h1 - h0, seg = Math.hypot(dl, dh) || 1e-6
      const nrm = (a: ProfilePoint, c: ProfilePoint): [number, number] => { const x = c[0] - a[0], y = c[1] - a[1], q = Math.hypot(x, y) || 1; return [-y / q, x / q] }
      let n0 = nrm(pts[k], pts[k + 1]), n1 = n0
      if (o.soft) {
        if (k > 0) { const q = nrm(pts[k - 1], pts[k]); n0 = [(n0[0] + q[0]) / 2, (n0[1] + q[1]) / 2] }
        if (k < pts.length - 2) { const q = nrm(pts[k + 1], pts[k + 2]); n1 = [(n1[0] + q[0]) / 2, (n1[1] + q[1]) / 2] }
      }
      const sg = o.flip ? -1 : 1
      for (const [pt, nn, u] of [[pts[k], n0, len], [pts[k + 1], n1, len + seg]] as [ProfilePoint, [number, number], number][]) {
        const [l, h] = pt, q = Math.hypot(nn[0], nn[1]) || 1, a = nn[0] / q * sg, c = nn[1] / q * sg
        b.sky = o.sky ? o.sky(h, p) : cover
        row.push(b.v(f.pos.x + f.r.x * l + f.u.x * h, f.pos.y + f.r.y * l + f.u.y * h, f.pos.z + f.r.z * l + f.u.z * h, f.r.x * a + f.u.x * c, f.r.y * a + f.u.y * c, f.r.z * a + f.u.z * c, u * tile, s * tile))
      }
      len += seg
    }
    if (prev) for (let k = 0; k < row.length; k += 2) { if (o.flip) b.quad(prev[k + 1], prev[k], row[k], row[k + 1]); else b.quad(prev[k], prev[k + 1], row[k + 1], row[k]) }
    prev = row
  }
  void e
}

/** Split an edge into culling chunks. */
export function chunks(edge: EdgeId, from: number, to: number, fn: (s0: number, s1: number, p0: number, p1: number) => void): void {
  const e = TRACK.edges[edge], a = clamp(from, 0, e.length), z = clamp(to, 0, e.length), n = Math.max(1, Math.round((z - a) / CHUNK))
  for (let i = 0; i < n; i++) { const s0 = a + (z - a) * i / n, s1 = a + (z - a) * (i + 1) / n; fn(s0, s1, TRACK.progress(edge, s0), TRACK.progress(edge, s1)) }
}

const ROAD_PARS = /* glsl */`
  varying vec4 vRoad;
  uniform sampler2D uRefl, uNoise; uniform mat4 uReflMat; uniform float uReflOn; uniform vec4 uReflPlane;
  uniform vec4 uCarPos[ 6 ], uCarDir[ 6 ];
  float paint = 0.0; float puddle = 0.0; float metalStrip = 0.0;
  float aaline( float x, float c, float w ) { float fw = max( fwidth( x ), 1e-4 ); return smoothstep( w * 0.5 + fw, w * 0.5 - fw * 0.2, abs( x - c ) ) * min( 1.0, w / fw ); }
  float aabox( float x, float a, float b ) { float fw = max( fwidth( x ), 1e-4 ); return smoothstep( a - fw, a + fw, x ) * ( 1.0 - smoothstep( b - fw, b + fw, x ) ); }
`
const ROAD_PRE = /* glsl */`
  { float lat = vUv.x, s = vUv.y, L = vRoad.x, R = vRoad.y, p = vRoad.z, kind = vRoad.w;
    vec4 macro = texture2D( uNoise, vec2( lat, s ) * 0.021 ), mic = texture2D( uNoise, vec2( lat * 0.23, s * 0.17 ) );
    float solid = aaline( lat, L + 0.95, 0.17 ) + aaline( lat, R - 0.95, 0.17 );
    float dash = aabox( mod( s, 12.0 ), 0.0, 4.0 );
    float far = 1.0 - smoothstep( 0.5, 3.0, fwidth( s ) ); dash = mix( 0.33, dash, far );
    float lanes = 0.0;
    if ( kind < 0.5 ) lanes = ( aaline( lat, -2.15, 0.15 ) + aaline( lat, 2.15, 0.15 ) ) * dash;
    else if ( kind < 1.5 ) lanes = aaline( lat, 0.0, 0.15 ) * dash;
    // Split and merge: a bold guide line along the old edge, then hatching up to the divider.
    float extra = 0.0;
    if ( p > 3570.0 && p < 3730.0 && kind < 0.5 ) {
      float wide = smoothstep( 1.2, 2.4, - 7.4 - L );
      solid = aaline( lat, L + 0.95, 0.17 ) + aaline( lat, R - 0.95, 0.17 );
      extra = aaline( lat, - 6.6, 0.24 ) * wide * mix( aabox( mod( s, 6.0 ), 0.0, 3.0 ), 1.0, smoothstep( 3650.0, 3660.0, p ) );
      float g = smoothstep( 3672.0, 3728.0, p ), hw = 0.12 + g * 0.7;
      extra += aabox( lat, - 7.7 - hw, - 7.7 + hw ) * step( 3672.0, p ) * aabox( mod( s + abs( lat + 7.7 ) * 1.4, 2.4 ), 0.0, 1.1 );
      lanes += aaline( lat, - 13.2, 0.15 ) * dash * smoothstep( 3660.0, 3690.0, p );
    }
    if ( p > 5290.0 && p < 5500.0 && kind < 0.5 ) {
      float wide = smoothstep( 1.2, 2.4, R - 7.4 );
      extra = aaline( lat, 6.6, 0.22 ) * wide * aabox( mod( s, 6.0 ), 0.0, 3.0 );
      extra += aabox( lat, 7.7 - 0.8, 7.7 + 0.8 ) * ( 1.0 - smoothstep( 5318.0, 5322.0, p ) ) * aabox( mod( s + abs( lat - 7.7 ) * 1.4, 2.4 ), 0.0, 1.1 );
    }
    float startLine = p > -0.5 && p < 20.0 ? aabox( p, 0.0, 0.6 ) : 0.0;
    float fin = p > 8396.0 && p < 8404.0 ? aabox( p, 8399.0, 8401.0 ) * step( 0.5, fract( ( floor( lat ) + floor( ( p - 8399.0 ) ) ) * 0.5 + 0.25 ) ) : 0.0;
    float wear = smoothstep( 0.24, 0.5, mic.r * 0.75 + nrPack.y * 0.1 + mic.a * 0.3 );
    paint = clamp( ( solid + lanes + extra ) * mix( 0.45, 1.0, wear ) + startLine + fin, 0.0, 1.0 );
    // Rumble strip outside the edge line.
    float rum = ( aabox( lat, L + 0.3, L + 0.72 ) + aabox( lat, R - 0.72, R - 0.3 ) ) * far;
    float rb = sin( s * 10.47 ) * rum; normal = normalize( normal + ( viewMatrix * vec4( normalize( dFdx( vWP ) * dFdx( s ) + dFdy( vWP ) * dFdy( s ) + 1e-6 ), 0.0 ) ).xyz * rb * 0.28 );
    // Polished wheel tracks, patches and drainage.
    float lane = mod( lat + 2.15, 4.3 ) - 2.15; float tk = ( abs( lane ) - 0.82 ) * 3.0; float track = exp( - tk * tk );
    float tone = 0.78 + macro.r * 0.5 - track * 0.1;
    float patchy = smoothstep( 0.6, 0.64, texture2D( uNoise, vec2( floor( lat * 0.28 ) * 0.21, floor( s * 0.06 ) * 0.137 ) ).r ); tone *= 1.0 - patchy * 0.16;
    float joint = 0.0;
    if ( ( p > 5400.0 && p < 7400.0 ) ) joint = aabox( mod( p, 48.0 ), 0.0, 0.34 ); else if ( ( p > 860.0 && p < 2140.0 ) || kind > 0.5 ) joint = aabox( mod( p, 36.0 ), 0.0, 0.26 );
    float grate = aabox( lat, R - 0.72, R - 0.2 ) * aabox( mod( s + 8.0, 28.0 ), 0.0, 1.1 ) * far;
    metalStrip = max( joint, grate );
    float teeth = step( 0.5, fract( lat * mix( 2.2, 7.0, grate ) ) );
    diffuseColor.rgb = vec3( 0.074, 0.076, 0.08 ) * tone * ( 0.62 + nrPack.y * 0.0 + ( diffuseColor.r ) * 0.6 );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.62, 0.62, 0.58 ) * ( 0.75 + 0.25 * mic.a ), paint * 0.86 );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.03 + 0.05 * teeth ), metalStrip );
    float low = smoothstep( 0.44, 0.66, macro.r * 0.66 + texture2D( uNoise, vec2( lat * 0.013, s * 0.0061 ) ).b * 0.5 + track * 0.05 + smoothstep( 2.2, 0.3, min( lat - L, R - lat ) ) * 0.16 );
    puddle = low * nrWet;
    float film = nrWet * ( 0.62 + 0.38 * low );
    nrRough = mix( 0.86 + ( nrPack.z - 0.5 ) * 0.25, 0.36 + ( nrPack.z - 0.5 ) * 0.2, film ); nrRough = mix( nrRough, 0.11, puddle * 0.85 );
    nrRough = mix( nrRough, nrRough * 0.8, paint ); nrRough = mix( nrRough, 0.34, metalStrip );
    diffuseColor.rgb *= mix( 1.0, 0.72, film ) * mix( 1.0, 0.7, puddle );
    vec3 flatN = normalize( ( viewMatrix * vec4( normalize( vWN ), 0.0 ) ).xyz );
    normal = normalize( mix( normal, flatN, puddle * 0.9 ) );
    if ( puddle > 0.05 && uRain > 0.0 ) { // Rain rings on standing water.
      vec2 q = vec2( lat, s ) * 7.5; vec2 ic = floor( q ); float hh = fract( sin( dot( ic, vec2( 12.99, 78.23 ) ) ) * 43758.5 ), ph = fract( uTime * 1.6 + hh );
      vec2 c = fract( q ) - 0.5 - ( vec2( hh, fract( hh * 7.7 ) ) - 0.5 ) * 0.5; float r = length( c ); float ring = sin( ( r - ph * 0.5 ) * 42.0 ) * smoothstep( 0.09, 0.0, abs( r - ph * 0.5 ) ) * ( 1.0 - ph );
      normal = normalize( normal + vec3( c.x, 0.0, c.y ) / max( r, 0.02 ) * ring * 0.07 * puddle * uRain * smoothstep( 0.4, 0.05, fwidth( q.x ) ) );
    }
    // Contact shadow, brake light spill and headlight pools of nearby cars.
    for ( int i = 0; i < 6; i ++ ) {
      vec3 d = vWP - uCarPos[ i ].xyz; if ( dot( d, d ) > 900.0 || abs( d.y ) > 3.0 ) continue;
      vec2 fw = uCarDir[ i ].xz; float z = dot( d.xz, fw ), x = dot( d.xz, vec2( - fw.y, fw.x ) );
      vec2 e = max( abs( vec2( x, z ) ) - vec2( 0.86, 2.15 ), 0.0 );
      float occ = exp( - dot( e, e ) * 7.0 ); float gone = uCarPos[ i ].w;
      nrOcc *= 1.0 - 0.88 * occ * gone;
      #ifdef NR_BAKED
        nrCarShade *= 1.0 - 0.8 * occ * gone;
      #endif
      float back = - z - 2.2;
      if ( back > 0.0 ) nrGlow += vec3( 1.0, 0.035, 0.012 ) * uCarDir[ i ].y * gone * exp( - x * x / ( 1.1 + back * back * 0.16 ) ) * back / ( 1.4 + back * back * back * 0.16 );
      float ahead = z - 2.4;
      if ( ahead > 0.0 && i > 0 ) nrGlow += vec3( 0.95, 0.97, 1.0 ) * uCarDir[ i ].w * gone * exp( - x * x / ( 0.8 + ahead * ahead * 0.05 ) ) * smoothstep( 0.0, 5.0, ahead ) * exp( - ahead * 0.085 ) * 1.5;
    }
  }
`
const ROAD_POST = /* glsl */`
  { float cosT = clamp( dot( normalize( vViewPosition ), normal ), 0.0, 1.0 );
    float F = 0.022 + 0.978 * pow( 1.0 - cosT, 5.0 );
    vec4 q = uReflMat * vec4( vWP, 1.0 ); vec2 ruv = q.xy / q.w;
    vec3 wn = ( vec4( normal, 0.0 ) * viewMatrix ).xyz;
    vec2 off = ( wn.xz - normalize( vWN ).xz );
    float dist = length( vViewPosition );
    float gloss = 1.0 - smoothstep( 0.1, 0.75, nrRough );
    ruv += vec2( off.x, off.y ) * mix( 0.05, 0.14, gloss ) * vec2( 1.0, 1.6 ) / ( 1.0 + dist * 0.03 );
    float lod = mix( 5.2, 1.0, gloss ) - dist * 0.006;
    float st = mix( 0.05, 0.012, gloss ) / ( 1.0 + dist * 0.02 );
    vec3 r = textureLod( uRefl, ruv, lod ).rgb * 0.34 + textureLod( uRefl, ruv + vec2( 0.0, st ), lod + 0.6 ).rgb * 0.24 + textureLod( uRefl, ruv - vec2( 0.0, st ), lod + 0.6 ).rgb * 0.24 + textureLod( uRefl, ruv + vec2( 0.0, st * 2.4 ), lod + 1.2 ).rgb * 0.1 + textureLod( uRefl, ruv - vec2( 0.0, st * 2.4 ), lod + 1.2 ).rgb * 0.08;
    float planeErr = abs( dot( vWP, uReflPlane.xyz ) + uReflPlane.w );
    vec2 ed = smoothstep( vec2( 0.0 ), vec2( 0.04 ), ruv ) * ( 1.0 - smoothstep( vec2( 0.96 ), vec2( 1.0 ), ruv ) );
    float ok = uReflOn * ed.x * ed.y * ( 1.0 - smoothstep( 1.2, 4.5, planeErr ) );
    float k = F * mix( 0.06, 0.9, gloss ) * ( 1.0 - paint * 0.35 );
    outgoingLight += ( r * k * mix( 1.0, nrCarShade, 0.6 ) - reflectedLight.indirectSpecular ) * ok;
    // Low sun on standing water stays a highlight instead of a white hole in the view of the road.
    vec3 hot = reflectedLight.directSpecular; outgoingLight += min( hot, vec3( 0.32 ) + hot * 0.12 ) - hot;
    outgoingLight += nrGlow * ( diffuseColor.rgb * 1.5 + vec3( 0.05 ) * gloss );
  }
`

export function roadMaterial(lab: TextureLab): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0x808080, roughness: 0.85, metalness: 0 })
  return patch(m, {
    baked: true, pack: lab.pack('asphalt'), packMode: 'uv', packScale: 0.78, packNormal: 0.42, packRough: 0, packAlbedo: 0.75, wet: 1, key: 'road',
    vertPars: 'attribute vec4 aRoad; varying vec4 vRoad;', vert: 'vRoad = aRoad;',
    pars: 'float nrCarShade = 1.0; vec3 nrGlow = vec3( 0.0 );' + ROAD_PARS, pre: ROAD_PRE, post: ROAD_POST, uniforms: { uNoise: { value: lab.noise() } },
  })
}

/** Lane surface for all four edges. Lateral vertices follow the changing width, so the seams at the split are exact. */
export function buildRoad(mat: THREE.Material): Chunk[] {
  const out: Chunk[] = [], span = 14
  for (const e of TRACK.edges) chunks(e.id, 0, e.length, (s0, s1, p0, p1) => {
    const b = new Builder(); b.useExt = true; b.edge = e.id
    const n = Math.ceil((s1 - s0) / 3)
    for (let i = 0; i <= n; i++) {
      const s = s0 + (s1 - s0) * i / n
      TRACK.sample(e.id, s, f)
      const p = TRACK.progress(e.id, s), L = f.left - 0.25, R = f.right + 0.25
      b.p = p
      for (let k = 0; k <= span; k++) {
        const lat = L + (R - L) * k / span
        b.sky = 1 - f.cover; b.occ = 1
        b.v(f.pos.x + f.r.x * lat, f.pos.y + f.r.y * lat, f.pos.z + f.r.z * lat, f.u.x, f.u.y, f.u.z, lat, s, [f.left, f.right, p, e.id === 2 ? 1 : 0])
        if (i && k) { const c = b.count - 1, w = span + 1; b.quad(c - w - 1, c - w, c, c - 1) }
      }
    }
    const mesh = new THREE.Mesh(b.geometry(), mat); mesh.receiveShadow = true; mesh.name = `road ${e.name} ${Math.round(p0)}`
    out.push({ object: mesh, p0, p1, edge: e.id })
  })
  return out
}

export interface BarrierMats { concrete: THREE.Material; steel: THREE.Material; dark: THREE.Material; glow: THREE.Material }

/** Barriers, rails, posts, reflectors, decks and piers. */
export function buildBarriers(m: BarrierMats, groundAt: (p: number, edge: number) => number): Chunk[] {
  const out: Chunk[] = []
  const P = v3(), Q = v3(), fr = newFrame()
  for (const e of TRACK.edges) chunks(e.id, 0, e.length, (s0, s1, p0, p1) => {
    const con = new Builder(), steel = new Builder(), dark = new Builder(), glow = new Builder(); glow.lit = false
    for (const side of [-1, 1]) {
      const inTunnel = (p: number) => p > ROUTE.tunnelIn && p < ROUTE.tunnelOut && e.id === 0
      const bridge = (p: number) => e.id === 3 && p > ROUTE.bridgeIn && p < ROUTE.bridgeOut
      const at = (fr2: Frame) => side < 0 ? fr2.left : fr2.right
      const o = (d: number) => side * d
      const prof = (_s: number, fr2: Frame, p: number): ProfilePoint[] => {
        const a = at(fr2)
        if (inTunnel(p)) return [[a, 0], [a + o(0.04), 0.3], [a + o(0.1), 0.34], [a + o(0.42), 0.34], [a + o(0.44), 0.34], [a + o(0.46), 0.33]]
        if (bridge(p)) return [[a, 0], [a + o(0.03), 0.36], [a + o(0.09), 0.42], [a + o(0.42), 0.42], [a + o(0.5), 0.36], [a + o(0.5), -0.6]]
        return [[a, 0], [a + o(0.1), 0.26], [a + o(0.24), 0.86], [a + o(0.44), 0.86], [a + o(0.52), 0.8], [a + o(0.6), -0.6]]
      }
      sweep(con, e.id, s0, s1, 4, prof, { flip: side > 0 ? false : true, tile: 0.25 })
      // Steel tubes and posts on exposed sections.
      const mid = (p0 + p1) / 2
      if (!inTunnel(mid)) {
        const hs = bridge(mid) ? [0.72, 1.06, 1.36] : e.id === 2 ? [1.1, 1.4] : p0 > 640 ? [1.14] : []
        for (const h of hs) sweep(steel, e.id, s0, s1, 6, (_s, fr2) => { const a = at(fr2) + o(0.32), r = 0.05; return [[a - r, h - r], [a - r, h + r], [a + r, h + r], [a + r, h - r], [a - r, h - r]] }, { soft: true, flip: false })
        if (hs.length) for (let s = Math.ceil(s0 / 4) * 4; s < s1; s += 4) {
          TRACK.point(e.id, s, 0, 0, P, fr); const a = at(fr) + o(0.34), top = hs[hs.length - 1]
          steel.p = TRACK.progress(e.id, s); steel.edge = e.id
          steel.beam(TRACK.point(e.id, s, a, 0.3, v3()), TRACK.point(e.id, s, a, top + 0.02, Q), 0.07, 0.1)
        }
      }
      for (let s = Math.ceil(s0 / 12) * 12; s < s1; s += 12) {
        TRACK.sample(e.id, s, fr)
        const lat = at(fr) + o(inTunnel(TRACK.progress(e.id, s)) ? 0.06 : 0.17), h = inTunnel(TRACK.progress(e.id, s)) ? 0.27 : 0.62
        TRACK.point(e.id, s, lat, h, P, fr)
        glow.box({ ...P }, fr.r, fr.u, { x: -fr.t.x, y: -fr.t.y, z: -fr.t.z }, 0.03, 0.05, 0.09)
      }
    }
    // Structure below elevated roads.
    const elevated = (p: number) => (e.id === 0 && p > 700 && p < 2090) || e.id === 2 || (e.id === 3 && p < ROUTE.bridgeOut - 10)
    if (elevated((p0 + p1) / 2)) {
      sweep(dark, e.id, s0, s1, 8, (_s, fr2, p) => { const t = e.id === 3 ? 2.2 : 1.5, k = smooth(0, 30, p - 690); return [[fr2.left - 0.6, -0.1], [fr2.left - 0.6, -0.5], [fr2.left + 1.8, -t * k - 0.3], [fr2.right - 1.8, -t * k - 0.3], [fr2.right + 0.6, -0.5], [fr2.right + 0.6, -0.1]] }, { sky: h => h > -0.6 ? 0.8 : 0.22, tile: 0.25 })
      const every = e.id === 3 ? 0 : 36
      if (every) for (let p = Math.ceil(p0 / every) * every; p < p1; p += every) {
        const s = e.id === 2 ? (p - ROUTE.g1) / (ROUTE.g2 - ROUTE.g1) * e.length : p - e.p0
        TRACK.point(e.id, s, 0, -1.4, P, fr)
        const g = groundAt(p, e.id); if (P.y - g < 1.2) continue
        // Express piers straddle the port road where the two cross.
        const low = TRACK.edges[1]; let blocked = false
        if (e.id === 2) for (let j = 0; j < low.count; j += 4) if (Math.hypot(low.x[j] - P.x, low.z[j] - P.z) < 13) { blocked = true; break }
        if (blocked) continue
        con.p = p; con.edge = e.id; con.sky = 0.6; con.lit = false
        const y0 = g - 3, h = (P.y - y0) / 2
        con.box({ x: P.x, y: y0 + h, z: P.z }, { x: fr.r.x, y: 0, z: fr.r.z }, v3(0, 1, 0), { x: -fr.t.x, y: 0, z: -fr.t.z }, e.id === 2 ? 1.5 : 2.6, h, 0.9, 0.25)
        con.lit = true
      }
    }
    const g = new THREE.Group(); g.name = `barrier ${e.name} ${Math.round(p0)}`
    for (const [b, mat] of [[con, m.concrete], [steel, m.steel], [dark, m.dark], [glow, m.glow]] as [Builder, THREE.Material][]) if (b.idx.length) { const me = new THREE.Mesh(b.geometry(), mat); me.receiveShadow = true; me.castShadow = b === con || b === steel; g.add(me) }
    out.push({ object: g, p0, p1, edge: e.id })
  })
  return out
}

/** Interior shell, fixtures, cable trays, niches, fans and portals. */
export function buildTunnel(mats: { tile: THREE.Material; concrete: THREE.Material; steel: THREE.Material; lamp: THREE.Material; green: THREE.Material; dark: THREE.Material }): Chunk[] {
  const out: Chunk[] = [], s = (p: number) => p - ROUTE.start
  const P = v3(), fr = newFrame()
  chunks(0, s(ROUTE.tunnelIn), s(ROUTE.tunnelOut), (s0, s1, p0, p1) => {
    const tile = new Builder(), con = new Builder(), steel = new Builder(), lamp = new Builder(), green = new Builder(), dark = new Builder(); lamp.lit = green.lit = false
    const wall = 7.88
    for (const side of [-1, 1]) {
      const o = (x: number) => side * x
      sweep(tile, 0, s0, s1, 4, () => [[o(wall), 0.3], [o(wall), 3.3]], { flip: side < 0, sky: () => 0, tile: 0.25 })
      sweep(con, 0, s0, s1, 4, () => [[o(wall), 3.3], [o(wall - 0.14), 3.32], [o(wall - 0.14), 3.5], [o(wall), 3.52], [o(wall - 0.1), 4.3], [o(wall - 0.7), 5.25], [o(wall - 1.9), 5.95], [o(wall - 3.6), 6.3], [0, 6.42]], { flip: side < 0, soft: true, sky: () => 0, tile: 0.25 })
      sweep(steel, 0, s0, s1, 8, () => [[o(6.0), 5.42], [o(6.6), 5.42], [o(6.6), 5.3], [o(6.0), 5.3], [o(6.0), 5.42]], { sky: () => 0 })
    }
    for (let p = Math.ceil((p0 - 2160) / 24) * 24 + 2160; p < p1; p += 24) for (const lat of [-3.1, 3.1]) {
      TRACK.point(0, s(p), lat, 5.66, P, fr); const back = { x: -fr.t.x, y: -fr.t.y, z: -fr.t.z }
      lamp.box({ ...P }, fr.r, fr.u, back, 0.17, 0.04, 2.1)
      steel.p = p; steel.sky = 0
      steel.box(TRACK.point(0, s(p), lat, 5.78, v3()), fr.r, fr.u, back, 0.27, 0.09, 2.25)
      for (const dz of [-1.6, 1.6]) steel.beam(TRACK.point(0, s(p) + dz, lat, 5.8, v3()), TRACK.point(0, s(p) + dz, lat, 6.4, v3()), 0.05)
    }
    for (let p = Math.ceil(p0 / 120) * 120; p < p1; p += 120) { // Emergency niches with a lit cabinet.
      const sd = (p / 120) & 1 ? 1 : -1
      TRACK.point(0, s(p), sd * 7.84, 1.75, P, fr); const back = { x: -fr.t.x, y: -fr.t.y, z: -fr.t.z }
      dark.p = p; dark.sky = 0
      dark.box({ ...P }, fr.r, fr.u, back, 0.06, 1.25, 1.1)
      green.box(TRACK.point(0, s(p), sd * 7.76, 2.72, v3()), fr.r, fr.u, back, 0.03, 0.16, 0.7)
      green.box(TRACK.point(0, s(p), sd * 7.6, 3.75, v3()), fr.r, fr.u, back, 0.24, 0.2, 0.03)
    }
    for (let p = Math.ceil(p0 / 210) * 210; p < p1; p += 210) for (const lat of [-1.05, 1.05]) { // Jet fans
      steel.p = p; steel.sky = 0
      const n = 14, r = 0.52
      for (const z of [-1.6, 1.6]) void z
      const rows: number[][] = []
      for (const [z, rr] of [[-1.7, r * 0.9], [-1.5, r], [1.5, r], [1.7, r * 0.9]]) {
        const row: number[] = []
        for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; TRACK.point(0, s(p) + z, lat + Math.cos(a) * rr, 5.72 + Math.sin(a) * rr, P, fr); row.push(steel.v(P.x, P.y, P.z, fr.r.x * Math.cos(a) + fr.u.x * Math.sin(a), fr.r.y * Math.cos(a) + fr.u.y * Math.sin(a), fr.r.z * Math.cos(a) + fr.u.z * Math.sin(a), i, z)) }
        rows.push(row)
      }
      for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < n; i++) steel.quad(rows[k][i + 1], rows[k][i], rows[k + 1][i], rows[k + 1][i + 1])
    }
    const g = new THREE.Group(); g.name = `tunnel ${Math.round(p0)}`
    for (const [b, mat] of [[tile, mats.tile], [con, mats.concrete], [steel, mats.steel], [lamp, mats.lamp], [green, mats.green], [dark, mats.dark]] as [Builder, THREE.Material][]) if (b.idx.length) { const me = new THREE.Mesh(b.geometry(), mat); g.add(me) }
    out.push({ object: g, p0, p1, edge: 0 })
  })
  // Portals: thick frames with a lit inner reveal.
  for (const [p, dir] of [[ROUTE.tunnelIn, -1], [ROUTE.tunnelOut, 1]] as [number, number][]) {
    const con = new Builder(), lamp = new Builder(); lamp.lit = false
    con.p = p; con.sky = 0.9
    const ring = (h0: number): ProfilePoint[] => [[-7.88, 0], [-7.88, 3.4], [-7.75, 4.4], [-7.1, 5.3], [-5.9, 6], [-4.2, 6.35], [0, 6.46], [4.2, 6.35], [5.9, 6], [7.1, 5.3], [7.75, 4.4], [7.88, 3.4], [7.88, 0]].map(([l, h]) => [l * (1 + h0 * 0.12), h * (1 + h0 * 0.14)] as ProfilePoint)
    TRACK.sample(0, s(p), fr)
    const pt = (l: number, h: number, z: number): V3 => ({ x: fr.pos.x + fr.r.x * l + fr.u.x * h + fr.t.x * z * dir, y: fr.pos.y + fr.r.y * l + fr.u.y * h + fr.t.y * z * dir, z: fr.pos.z + fr.r.z * l + fr.u.z * h + fr.t.z * z * dir })
    const a = ring(0), c = ring(1)
    for (let k = 0; k < a.length - 1; k++) {
      const q = [pt(...a[k], 1.4), pt(...a[k + 1], 1.4), pt(...c[k + 1], 1.4), pt(...c[k], 1.4)], w = [pt(...a[k], -0.2), pt(...a[k + 1], -0.2), pt(...a[k + 1], 1.4), pt(...a[k], 1.4)]
      if (dir > 0) { con.face(q[1], q[0], q[3], q[2]); con.face(w[0], w[1], w[2], w[3]) } else { con.face(q[0], q[1], q[2], q[3]); con.face(w[1], w[0], w[3], w[2]) }
    }
    // Head wall
    const W = 34, H = 17
    const outer: V3[] = [pt(-W, -1, 0.9), pt(-W, H * 0.62, 0.9), pt(-W * 0.45, H, 0.9), pt(W * 0.45, H, 0.9), pt(W, H * 0.62, 0.9), pt(W, -1, 0.9)]
    const inner = c.map(([l, h]) => pt(l, h, 0.9))
    const map = [0, 0, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 5]
    const add = (x: V3, y: V3, z: V3) => { const [t, u, vv] = dir > 0 ? [x, z, y] : [x, y, z]; const n = new THREE.Vector3().crossVectors(new THREE.Vector3(u.x - t.x, u.y - t.y, u.z - t.z), new THREE.Vector3(vv.x - t.x, vv.y - t.y, vv.z - t.z)).normalize(); const i = [t, u, vv].map(q => con.v(q.x, q.y, q.z, n.x, n.y, n.z, q.x * 0.2 + q.z * 0.2, q.y * 0.2)); con.tri(i[0], i[1], i[2]) }
    for (let k = 0; k < inner.length - 1; k++) { add(inner[k], inner[k + 1], outer[map[k + 1]]); if (map[k] !== map[k + 1]) add(inner[k], outer[map[k + 1]], outer[map[k]]) }
    for (let k = 1; k < a.length - 2; k++) { const x = pt(a[k][0] * 0.985, a[k][1] * 0.985, 1.1), y = pt(a[k + 1][0] * 0.985, a[k + 1][1] * 0.985, 1.1); lamp.beam(x, y, 0.09, 0.05) }
    const g = new THREE.Group(); g.name = 'portal'; g.add(new THREE.Mesh(con.geometry(), mats.concrete), new THREE.Mesh(lamp.geometry(), mats.lamp))
    out.push({ object: g, p0: p - 5, p1: p + 5, edge: 0 })
  }
  return out
}

/** Clearance rail: individually animated posts so the state reads from far away. */
export class ClearanceRail {
  readonly group = new THREE.Group()
  private posts: THREE.InstancedMesh; private bars: THREE.InstancedMesh
  private base: { m: THREE.Matrix4; p: number }[] = []
  private open = 0; private barMat: THREE.MeshBasicMaterial
  constructor(steel: THREE.Material) {
    const n = 22, fr = newFrame(), P = v3()
    this.barMat = new THREE.MeshBasicMaterial({ color: 0xffffff })
    this.posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 1.0, 0.14), steel, n)
    const g = this.posts.geometry; g.setAttribute('aBake', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4).fill(1), 4))
    this.bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.16, 3.7), this.barMat, n)
    for (let i = 0; i < n; i++) {
      const p = ROUTE.railFrom + (ROUTE.railTo - ROUTE.railFrom) * (i + 0.5) / n, lat = TrackGraph.railLat(p) - 0.1
      TRACK.point(0, p - ROUTE.start, lat, 0.5, P, fr)
      const slope = (TrackGraph.railLat(p + 1) - TrackGraph.railLat(p - 1)) / 2
      const t = new THREE.Vector3(fr.t.x + fr.r.x * slope, fr.t.y + fr.r.y * slope, fr.t.z + fr.r.z * slope).normalize(), u = new THREE.Vector3(fr.u.x, fr.u.y, fr.u.z), r = new THREE.Vector3().crossVectors(t, u)
      this.base.push({ m: new THREE.Matrix4().makeBasis(r, u, t.clone().negate()).setPosition(P.x, P.y, P.z), p })
      this.bars.setColorAt(i, new THREE.Color(1, 0.1, 0.05))
    }
    this.posts.frustumCulled = this.bars.frustumCulled = false
    this.group.add(this.posts, this.bars); this.update(0, false, 0)
  }
  update(dt: number, cleared: boolean, time: number): void {
    this.open = clamp(this.open + (cleared ? dt : -dt) * 1.6, 0, 1)
    const M = new THREE.Matrix4(), T = new THREE.Matrix4(), c = new THREE.Color()
    this.base.forEach((b, i) => {
      const k = smooth(0, 1, clamp(this.open * 2 - i / this.base.length, 0, 1))
      M.copy(b.m).multiply(T.makeTranslation(0, -1.05 * k, 0)); this.posts.setMatrixAt(i, M)
      M.copy(b.m).multiply(T.makeTranslation(0, 0.36 - 0.8 * k, 0)); this.bars.setMatrixAt(i, M)
      const run = 0.55 + 0.45 * Math.sin(time * 7 - i * 0.7)
      this.bars.setColorAt(i, cleared ? c.setRGB(0.1, 2.2 * run, 0.9 * run) : c.setRGB(3.4 * run, 0.22 * run, 0.06))
    })
    this.posts.instanceMatrix.needsUpdate = this.bars.instanceMatrix.needsUpdate = true; if (this.bars.instanceColor) this.bars.instanceColor.needsUpdate = true
  }
}
void U
