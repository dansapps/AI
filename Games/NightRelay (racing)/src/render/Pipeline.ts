import * as THREE from 'three'
import { clamp } from '../core/math.ts'
import { U } from './Shading.ts'

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }'

/** Fullscreen helper. One triangle, one camera, no allocations per draw. */
export class Fullscreen {
  private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private mesh: THREE.Mesh
  constructor() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))
    this.mesh = new THREE.Mesh(g); this.mesh.frustumCulled = false; this.scene.add(this.mesh)
  }
  draw(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void { this.mesh.material = m; r.setRenderTarget(target); r.render(this.scene, this.cam) }
}
export const fsMaterial = (frag: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'precision highp float; varying vec2 vUv;' + frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false })

/** Per-pass GPU time through timer queries. Values are measured, never estimated. */
export class GpuTimer {
  readonly ms: Record<string, number> = {}
  readonly history: number[] = []
  readonly supported: boolean
  private gl: WebGL2RenderingContext; private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null
  private pending: { name: string; q: WebGLQuery; frame: number }[] = []; private pool: WebGLQuery[] = []; private open = false; private frame = 0
  private sums = new Map<number, { t: number; left: number; done: boolean }>()
  enabled = false
  constructor(gl: WebGL2RenderingContext) { this.gl = gl; this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.supported = !!this.ext }
  begin(name: string): void {
    if (!this.enabled || !this.ext || this.open || this.pending.length > 90) return
    const q = this.pool.pop() ?? this.gl.createQuery(); if (!q) return
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q); this.open = true; this.pending.push({ name, q, frame: this.frame })
    const s = this.sums.get(this.frame) ?? { t: 0, left: 0, done: false }; s.left++; this.sums.set(this.frame, s)
  }
  end(): void { if (this.open && this.ext) { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.open = false } }
  poll(): void {
    if (!this.enabled || !this.ext) return
    const cur = this.sums.get(this.frame); if (cur) cur.done = true
    this.frame++
    const bad = this.gl.getParameter(this.ext.GPU_DISJOINT_EXT)
    while (this.pending.length) {
      const p = this.pending[0]
      if (!this.gl.getQueryParameter(p.q, this.gl.QUERY_RESULT_AVAILABLE)) break
      const t = this.gl.getQueryParameter(p.q, this.gl.QUERY_RESULT) / 1e6
      this.pending.shift(); this.pool.push(p.q)
      const s = this.sums.get(p.frame)
      if (!bad) { this.ms[p.name] = (this.ms[p.name] ?? t) * 0.92 + t * 0.08; if (s) s.t += t }
      if (s && --s.left <= 0 && s.done) { if (!bad) { this.history.push(s.t); if (this.history.length > 90000) this.history.length = 0 } this.sums.delete(p.frame) }
    }
  }
}

export interface Quality { name: string; msaa: number; reflection: number; mirrors: 0 | 1 | 3; mirrorSize: number; bloom: boolean; motionBlur: boolean; shadows: boolean; particles: number; maxPixelRatio: number; /** Distance in meters at which rivals switch to their light model. */ nearCars: number }
export const QUALITY: Record<'high' | 'balanced' | 'low', Quality> = {
  high: { name: 'High', msaa: 4, reflection: 0.5, mirrors: 3, mirrorSize: 1, bloom: true, motionBlur: true, shadows: true, particles: 1, maxPixelRatio: 2, nearCars: 46 },
  balanced: { name: 'Balanced', msaa: 4, reflection: 0.38, mirrors: 3, mirrorSize: 0.7, bloom: true, motionBlur: true, shadows: true, particles: 0.65, maxPixelRatio: 1.25, nearCars: 32 },
  low: { name: 'Low', msaa: 2, reflection: 0.25, mirrors: 1, mirrorSize: 0.5, bloom: false, motionBlur: false, shadows: false, particles: 0.35, maxPixelRatio: 1, nearCars: 18 },
}

export class Pipeline {
  readonly fs = new Fullscreen()
  readonly timer: GpuTimer
  world!: THREE.WebGLRenderTarget; comp!: THREE.WebGLRenderTarget; refl!: THREE.WebGLRenderTarget; back!: THREE.WebGLRenderTarget
  mirrors!: THREE.WebGLRenderTarget[]
  private bloomRT: THREE.WebGLRenderTarget[] = []
  private down: THREE.ShaderMaterial; private up: THREE.ShaderMaterial; private final: THREE.ShaderMaterial
  readonly backdrop: THREE.ShaderMaterial
  w = 1; h = 1; scale = 1
  exposure = 1
  quality: Quality
  private r: THREE.WebGLRenderer
  private prevVP = new THREE.Matrix4(); private hasPrev = false

  constructor(r: THREE.WebGLRenderer, q: Quality) {
    this.r = r; this.quality = q; this.timer = new GpuTimer(r.getContext() as WebGL2RenderingContext)
    this.down = fsMaterial(`uniform sampler2D tex; uniform vec2 px; uniform float first; vec3 s( vec2 o ) { vec3 c = min( texture2D( tex, vUv + o * px ).rgb, vec3( 60.0 ) ); if ( first > 0.5 ) { float l = max( c.r, max( c.g, c.b ) ); c *= smoothstep( 0.8, 2.6, l ); c /= 1.0 + l * 0.05; } return c; }
      void main() { vec3 c = s( vec2( 0.0 ) ) * 0.25 + ( s( vec2( -1, -1 ) ) + s( vec2( 1, -1 ) ) + s( vec2( -1, 1 ) ) + s( vec2( 1, 1 ) ) ) * 0.125 + ( s( vec2( -2, 0 ) ) + s( vec2( 2, 0 ) ) + s( vec2( 0, -2 ) ) + s( vec2( 0, 2 ) ) ) * 0.0625; gl_FragColor = vec4( c, 1.0 ); }`, { tex: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } })
    this.up = fsMaterial(`uniform sampler2D tex, base; uniform vec2 px; uniform float k; void main() { vec3 c = vec3( 0.0 ); for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) c += texture2D( tex, vUv + vec2( x, y ) * px ).rgb * ( x == 0 ? 2.0 : 1.0 ) * ( y == 0 ? 2.0 : 1.0 ); gl_FragColor = vec4( texture2D( base, vUv ).rgb + c / 16.0 * k, 1.0 ); }`, { tex: { value: null }, base: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 0.9 } })
    // World image behind the cabin: camera motion blur from depth, only where the pixel allows it.
    this.backdrop = fsMaterial(`uniform sampler2D tex; uniform highp sampler2D depth; uniform mat4 toPrev; uniform float blur, sc; uniform vec2 px;
      vec4 T( vec2 u ) { return texture2D( tex, clamp( u, px, 1.0 - px ) * sc ); }
      void main() { vec4 c = T( vUv ); 
        if ( blur > 0.0 && c.a > 0.5 ) { float z = texture2D( depth, vUv * sc ).r; vec4 p = toPrev * vec4( vec3( vUv, z ) * 2.0 - 1.0, 1.0 ); vec2 v = ( vUv - ( p.xy / p.w * 0.5 + 0.5 ) ) * blur; float l = length( v / px ); v *= min( 1.0, 26.0 / max( l, 1e-3 ) );
          if ( l > 1.2 ) { float n = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5; vec3 s = c.rgb; float w = 1.0; for ( int i = 0; i < 8; i ++ ) { vec2 u = vUv - v * ( ( float( i ) + 0.5 + n ) / 8.0 ); vec4 t = T( u ); float k = step( 0.5, t.a ); s += min( t.rgb, vec3( 12.0 ) ) * k; w += k; } c.rgb = s / w; } }
        gl_FragColor = vec4( c.rgb, 1.0 ); }`, { tex: { value: null }, depth: { value: null }, toPrev: { value: new THREE.Matrix4() }, blur: { value: 0 }, sc: { value: 1 }, px: { value: new THREE.Vector2() } })
    // The only place where exposure, tone mapping and output encoding happen.
    this.final = fsMaterial(`uniform sampler2D tex, bloom; uniform float exposure, bloomK, contrast, flash; uniform vec2 aspect;
      vec3 fit( vec3 v ) { vec3 a = v * ( v + 0.0245786 ) - 0.000090537, b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081; return a / b; }
      vec3 aces( vec3 c ) { const mat3 A = mat3( 0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777 ), B = mat3( 1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602 ); return clamp( B * fit( A * c ), 0.0, 1.0 ); }
      void main() { vec3 c = texture2D( tex, vUv ).rgb + texture2D( bloom, vUv ).rgb * bloomK; vec2 q = ( vUv - 0.5 ) * aspect; c *= exposure * ( 1.0 - 0.16 * smoothstep( 0.35, 1.1, dot( q, q ) * 1.6 ) );
        c = aces( c * 1.45 ); c = mix( c, c * c * ( 3.0 - 2.0 * c ), contrast ); c += flash; c = max( c, 0.0 );
        c = mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );
        c += ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5 ) / 255.0; gl_FragColor = vec4( c, 1.0 ); }`, { tex: { value: null }, bloom: { value: null }, exposure: { value: 1 }, bloomK: { value: 0.12 }, contrast: { value: 0.12 }, flash: { value: 0 }, aspect: { value: new THREE.Vector2(1, 1) } })
  }

  resize(cssW: number, cssH: number, pixelRatio: number, scale: number): void {
    const pr = Math.min(pixelRatio, this.quality.maxPixelRatio), w = Math.max(2, Math.round(cssW * pr)), h = Math.max(2, Math.round(cssH * pr))
    this.r.setPixelRatio(1); this.r.setSize(w, h, false)
    this.w = w; this.h = h; this.scale = scale
    const q = this.quality, HF = THREE.HalfFloatType
    this.disposeTargets()
    const ww = w, wh = h
    this.back = new THREE.WebGLRenderTarget(w, h, { type: HF, depthBuffer: false })
    this.world = new THREE.WebGLRenderTarget(ww, wh, { type: HF, samples: q.msaa, depthTexture: new THREE.DepthTexture(ww, wh, THREE.UnsignedIntType) })
    this.comp = new THREE.WebGLRenderTarget(w, h, { type: HF, samples: Math.max(2, q.msaa) })
    const rw = Math.max(64, Math.round(w * q.reflection)), rh = Math.max(64, Math.round(h * q.reflection))
    this.refl = new THREE.WebGLRenderTarget(rw, rh, { type: HF, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
    U.uRefl.value = this.refl.texture
    const ms = q.mirrorSize, mk = (a: number, b: number) => new THREE.WebGLRenderTarget(Math.round(a * ms), Math.round(b * ms), { type: HF, samples: 4 })
    this.mirrors = [mk(1024, 288), mk(560, 340), mk(560, 340)]
    let bw = w, bh = h
    for (let i = 0; i < 6; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); this.bloomRT.push(new THREE.WebGLRenderTarget(bw, bh, { type: HF, depthBuffer: false }), new THREE.WebGLRenderTarget(bw, bh, { type: HF, depthBuffer: false })) }
    this.setScale(scale); this.hasPrev = false
  }

  /** Prepare motion vectors for this frame's backdrop. */
  setMotion(cam: THREE.PerspectiveCamera, strength: number): void {
    const vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), b = this.backdrop.uniforms
    b.toPrev.value.multiplyMatrices(this.prevVP, vp.clone().invert()); b.blur.value = this.hasPrev && this.quality.motionBlur ? strength : 0
    b.tex.value = this.world.texture; b.depth.value = this.world.depthTexture; b.px.value.set(1 / (this.w * this.scale), 1 / (this.h * this.scale)); b.sc.value = this.scale
    this.prevVP.copy(vp); this.hasPrev = true
  }
  /** Render scale only changes the viewport inside a fixed target, so it can move every frame without reallocating. */
  setScale(s: number): void { this.scale = s; this.world.viewport.set(0, 0, Math.round(this.w * s), Math.round(this.h * s)); this.world.scissor.copy(this.world.viewport); this.world.scissorTest = s < 1 }
  cutMotion(): void { this.hasPrev = false }

  finish(flash: number): void {
    const r = this.r, F = this.final.uniforms
    this.timer.begin('post')
    if (this.quality.bloom) {
      let src: THREE.Texture = this.comp.texture, sw = this.w, sh = this.h
      const n = this.bloomRT.length / 2
      for (let i = 0; i < n; i++) { const t = this.bloomRT[i * 2]; this.down.uniforms.tex.value = src; this.down.uniforms.px.value.set(1 / sw, 1 / sh); this.down.uniforms.first.value = i === 0 ? 1 : 0; this.fs.draw(r, this.down, t); src = t.texture; sw = t.width; sh = t.height }
      for (let i = n - 2; i >= 0; i--) { const t = this.bloomRT[i * 2 + 1]; this.up.uniforms.tex.value = src; this.up.uniforms.base.value = this.bloomRT[i * 2].texture; this.up.uniforms.px.value.set(1 / sw, 1 / sh); this.fs.draw(r, this.up, t); src = t.texture; sw = t.width; sh = t.height }
      F.bloom.value = src
    }
    F.bloomK.value = this.quality.bloom ? 0.085 : 0; F.tex.value = this.comp.texture; F.exposure.value = this.exposure; F.flash.value = flash
    F.aspect.value.set(clamp(this.w / this.h, 1, 2.4) * 0.6, 1)
    this.fs.draw(r, this.final, null)
    this.timer.end()
  }

  private disposeTargets(): void {
    for (const t of [this.world, this.back, this.comp, this.refl, ...(this.mirrors ?? []), ...this.bloomRT]) if (t) { t.depthTexture?.dispose(); t.dispose() }
    this.bloomRT = []
  }
  dispose(): void { this.disposeTargets(); for (const m of [this.down, this.up, this.final, this.backdrop]) m.dispose() }
}
