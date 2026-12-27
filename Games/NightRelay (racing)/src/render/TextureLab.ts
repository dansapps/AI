import * as THREE from 'three'

const NOISE = /* glsl */`
  float h21( vec2 p ) { p = fract( p * vec2( 234.34, 435.345 ) ); p += dot( p, p + 34.23 ); return fract( p.x * p.y ); }
  vec2 h22( vec2 p ) { float n = h21( p ); return vec2( n, h21( p + n + 17.1 ) ); }
  float vn( vec2 p, float per ) { vec2 i = floor( p ), f = fract( p ); f = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
    float a = h21( mod( i, per ) ), b = h21( mod( i + vec2( 1, 0 ), per ) ), c = h21( mod( i + vec2( 0, 1 ), per ) ), d = h21( mod( i + 1.0, per ) );
    return mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y ); }
  float fbm( vec2 p, float per, int oct ) { float a = 0.5, s = 0.0, n = 0.0; for ( int i = 0; i < 8; i ++ ) { if ( i >= oct ) break; s += a * vn( p, per ); n += a; p *= 2.0; per *= 2.0; a *= 0.5; } return s / n; }
  /** x: distance to nearest feature, y: second nearest minus nearest, z: cell id */
  vec3 cell( vec2 p, float per ) { vec2 i = floor( p ), f = fract( p ); float a = 9.0, b = 9.0, id = 0.0;
    for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) { vec2 g = vec2( x, y ), o = h22( mod( i + g, per ) ); float d = length( g + o - f ); if ( d < a ) { b = a; a = d; id = h21( mod( i + g, per ) + 3.3 ); } else if ( d < b ) b = d; }
    return vec3( a, b - a, id ); }
`

/** Each recipe defines: vec3 surf(vec2 uv) returning height, roughness, albedo variation (0.5 = neutral). */
const RECIPES: Record<string, { size: number; strength: number; glsl: string }> = {
  asphalt: { size: 1024, strength: 2.6, glsl: `vec3 surf( vec2 u ) {
    vec3 c = cell( u * 96.0, 96.0 ), c2 = cell( u * 150.0 + 3.7, 150.0 ); float m = fbm( u * 8.0, 8.0, 4 );
    float stone = smoothstep( 0.62, 0.12, c.x ) * ( 0.55 + 0.45 * c.z ), fine = smoothstep( 0.6, 0.2, c2.x );
    float h = stone * 0.7 + fine * 0.3; float crack = smoothstep( 0.012, 0.0, abs( fbm( u * 5.0 + 9.0, 5.0, 5 ) - 0.5 ) ) * smoothstep( 0.55, 0.7, m );
    return vec3( h - crack * 0.8, 0.5 + ( 0.5 - h ) * 0.35 + ( m - 0.5 ) * 0.4, 0.42 + stone * 0.22 * c.z + ( m - 0.5 ) * 0.34 - crack * 0.25 ); }` },
  concrete: { size: 1024, strength: 1.5, glsl: `vec3 surf( vec2 u ) {
    float m = fbm( u * 4.0, 4.0, 6 ), f = fbm( u * 64.0, 64.0, 3 ); vec3 c = cell( u * 28.0, 28.0 ); float pit = smoothstep( 0.16, 0.05, c.x ) * step( 0.72, c.z );
    float streak = fbm( vec2( u.x * 24.0, u.y * 2.0 ), 24.0, 4 ); float seam = smoothstep( 0.004, 0.0, abs( fract( u.y * 2.0 ) - 0.5 ) - 0.002 );
    return vec3( m * 0.3 + f * 0.16 - pit * 0.6 - seam * 0.6, 0.5 + ( m - 0.5 ) * 0.5, 0.5 + ( m - 0.5 ) * 0.5 + ( streak - 0.5 ) * 0.4 - pit * 0.2 - seam * 0.2 ); }` },
  rock: { size: 1024, strength: 7.0, glsl: `vec3 surf( vec2 u ) {
    float w = fbm( u * 4.0, 4.0, 5 ); float l = u.y * 12.0 + w * 1.6; float band = fract( l ); float id = h21( vec2( mod( floor( l ), 12.0 ), 4.0 ) );
    vec3 c = cell( vec2( u.x * 9.0, u.y * 22.0 + w * 2.0 ) , 198.0 ); float crk = smoothstep( 0.1, 0.0, c.y );
    float h = smoothstep( 0.0, 0.25, band ) * ( 0.4 + id * 0.6 ) + fbm( u * 16.0, 16.0, 5 ) * 0.5 - crk * 0.35;
    return vec3( h, 0.5 + ( w - 0.5 ) * 0.4, 0.3 + id * 0.34 + ( w - 0.5 ) * 0.4 - crk * 0.18 ); }` },
  panel: { size: 1024, strength: 2.0, glsl: `vec3 surf( vec2 u ) { // tunnel wall tiles, 8 across
    vec2 t = u * vec2( 8.0, 16.0 ), g = fract( t ); float e = min( min( g.x, 1.0 - g.x ) * 1.0, min( g.y, 1.0 - g.y ) * 0.5 ); float bev = smoothstep( 0.0, 0.035, e );
    float id = h21( mod( floor( t ), vec2( 8.0, 16.0 ) ) ); float dirt = fbm( vec2( u.x * 16.0, u.y * 3.0 ), 16.0, 5 );
    return vec3( bev * 0.5 + id * 0.06, 0.36 + ( 1.0 - bev ) * 0.5 + ( dirt - 0.5 ) * 0.6, 0.5 + ( id - 0.5 ) * 0.1 - ( 1.0 - bev ) * 0.3 + ( dirt - 0.5 ) * 0.5 ); }` },
  corrugated: { size: 512, strength: 6.0, glsl: `vec3 surf( vec2 u ) { float r = abs( fract( u.x * 12.0 ) - 0.5 ) * 2.0; float h = smoothstep( 0.25, 0.65, r );
    float rust = fbm( u * 6.0, 6.0, 5 ); return vec3( h, 0.45 + rust * 0.4, 0.5 + ( rust - 0.5 ) * 0.5 + ( h - 0.5 ) * 0.1 ); }` },
  leather: { size: 1024, strength: 1.7, glsl: `vec3 surf( vec2 u ) { vec3 c = cell( u * 46.0 + fbm( u * 8.0, 8.0, 3 ) * 1.1, 46.0 ), d = cell( u * 92.0, 92.0 );
    float h = smoothstep( 0.0, 0.2, c.y ) * 0.75 + smoothstep( 0.0, 0.2, d.y ) * 0.22; float m = fbm( u * 5.0, 5.0, 4 );
    return vec3( h, 0.58 - h * 0.12 + ( m - 0.5 ) * 0.3, 0.42 + h * 0.12 + ( m - 0.5 ) * 0.16 ); }` },
  suede: { size: 512, strength: 0.8, glsl: `vec3 surf( vec2 u ) { float f = fbm( u * 128.0, 128.0, 2 ), m = fbm( u * vec2( 6.0, 9.0 ), 18.0, 5 ); return vec3( f, 0.5, 0.5 + ( f - 0.5 ) * 0.3 + ( m - 0.5 ) * 0.5 ); }` },
  carbon: { size: 512, strength: 1.4, glsl: `vec3 surf( vec2 u ) { vec2 t = u * 24.0; vec2 i = floor( t ), g = fract( t ); float k = mod( i.x + i.y, 4.0 ); float warp = step( k, 1.5 );
    vec2 q = warp > 0.5 ? vec2( g.x, fract( ( t.y + i.x ) * 0.5 ) ) : vec2( g.y, fract( ( t.x - i.y ) * 0.5 ) );
    float arch = sin( q.x * 3.14159 ) * 0.7 + 0.3; float fib = 0.5 + 0.5 * sin( q.x * 44.0 );
    return vec3( arch * 0.5 + fib * 0.05, 0.5 + ( warp - 0.5 ) * 0.22, 0.32 + warp * 0.34 + fib * 0.06 ); }` },
  brushed: { size: 1024, strength: 0.5, glsl: `vec3 surf( vec2 u ) { float a = fbm( vec2( u.x * 3.0, u.y * 256.0 ), 768.0, 3 ), b = vn( vec2( u.x * 8.0, u.y * 512.0 ), 4096.0 ); return vec3( a * 0.6 + b * 0.4, 0.5 + ( a - 0.5 ) * 0.7, 0.5 + ( b - 0.5 ) * 0.2 ); }` },
  rubber: { size: 512, strength: 0.9, glsl: `vec3 surf( vec2 u ) { float f = fbm( u * 48.0, 48.0, 4 ); return vec3( f, 0.5 + ( f - 0.5 ) * 0.4, 0.5 + ( f - 0.5 ) * 0.2 ); }` },
}

export class TextureLab {
  private scene = new THREE.Scene()
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  private cache = new Map<string, THREE.Texture>()
  private renderer: THREE.WebGLRenderer
  constructor(renderer: THREE.WebGLRenderer) { this.renderer = renderer; this.quad.frustumCulled = false; this.scene.add(this.quad) }

  private draw(size: number, frag: string, uniforms: Record<string, THREE.IUniform> = {}, type: THREE.TextureDataType = THREE.UnsignedByteType): THREE.Texture {
    const rt = new THREE.WebGLRenderTarget(size, size, { type, format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, colorSpace: THREE.NoColorSpace })
    rt.texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
    const m = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: frag, uniforms, depthTest: false, depthWrite: false })
    this.quad.material = m
    const old = this.renderer.getRenderTarget()
    this.renderer.setRenderTarget(rt); this.renderer.render(this.scene, this.cam); this.renderer.setRenderTarget(old)
    m.dispose()
    return rt.texture
  }

  /** Tileable packed detail texture. Linear data: normal.xy, roughness, albedo variation. */
  pack(name: keyof typeof RECIPES | string): THREE.Texture {
    const hit = this.cache.get(name); if (hit) return hit
    const r = RECIPES[name]; if (!r) throw new Error('Unknown texture recipe ' + name)
    const t = this.draw(r.size, `precision highp float; varying vec2 vUv; ${NOISE} ${r.glsl}
      void main() { float e = 1.0 / ${r.size.toFixed(1)}; vec3 c = surf( vUv ); float hx = surf( fract( vUv + vec2( e, 0.0 ) ) ).x, hy = surf( fract( vUv + vec2( 0.0, e ) ) ).x;
      vec3 n = normalize( vec3( ( c.x - hx ) * ${r.strength.toFixed(2)}, ( c.x - hy ) * ${r.strength.toFixed(2)}, 1.0 ) ); gl_FragColor = vec4( n.xy * 0.5 + 0.5, clamp( c.y, 0.0, 1.0 ), clamp( c.z, 0.0, 1.0 ) ); }`)
    this.cache.set(name, t); return t
  }

  /** General noise: r fbm, g ridged, b cells, a high frequency. */
  noise(): THREE.Texture {
    const hit = this.cache.get('noise'); if (hit) return hit
    const t = this.draw(512, `precision highp float; varying vec2 vUv; ${NOISE} void main() { float a = fbm( vUv * 8.0, 8.0, 6 ); float b = 1.0 - abs( fbm( vUv * 6.0 + 4.0, 6.0, 5 ) * 2.0 - 1.0 ); vec3 c = cell( vUv * 16.0, 16.0 ); gl_FragColor = vec4( a, b, c.x, fbm( vUv * 64.0, 64.0, 3 ) ); }`)
    this.cache.set('noise', t); return t
  }
  /** Two-octave wave normals for the sea. */
  waves(): THREE.Texture {
    const hit = this.cache.get('waves'); if (hit) return hit
    const t = this.draw(512, `precision highp float; varying vec2 vUv; ${NOISE} float H( vec2 u ) { return fbm( u * 10.0, 10.0, 6 ) + 0.35 * ( 1.0 - abs( fbm( u * 14.0 + 2.0, 14.0, 4 ) * 2.0 - 1.0 ) ); }
      void main() { float e = 1.0 / 512.0, c = H( vUv ); vec3 n = normalize( vec3( ( c - H( fract( vUv + vec2( e, 0.0 ) ) ) ) * 9.0, ( c - H( fract( vUv + vec2( 0.0, e ) ) ) ) * 9.0, 1.0 ) ); gl_FragColor = vec4( n * 0.5 + 0.5, c ); }`)
    this.cache.set('waves', t); return t
  }
  dispose(): void { for (const t of this.cache.values()) t.dispose(); this.cache.clear() }
}
export const GLSL_NOISE = NOISE
