import * as THREE from 'three'
import { clamp, lerp, Rng, smooth } from '../core/math.ts'
import { GLASS, glassPoint, LAYOUT } from './CockpitGeo.ts'
import { Fullscreen, fsMaterial } from './Pipeline.ts'
import { GLSL_NOISE } from './TextureLab.ts'

export type WiperMode = 'auto' | 'slow' | 'fast' | 'off'
export const WIPER_MODES: WiperMode[] = ['auto', 'slow', 'fast', 'off']
const HALF = 0.72, H = GLASS.height
interface Drop { x: number; y: number; vx: number; vy: number; r: number; on: boolean }
export const WIPER_ARC: [number, number] = [0.07, 1.78]

/** Water on the windshield, simulated in glass coordinates (meters across, meters up the glass). */
export class RainGlass {
  readonly mesh: THREE.Mesh
  readonly angle = [WIPER_ARC[0], WIPER_ARC[0]]
  private prev = [WIPER_ARC[0], WIPER_ARC[0]]
  private mask: THREE.WebGLRenderTarget[]; private drops: THREE.WebGLRenderTarget
  private step: THREE.ShaderMaterial; private fs = new Fullscreen()
  private dropScene = new THREE.Scene(); private trailScene = new THREE.Scene(); private dropMesh: THREE.InstancedMesh; private trailMesh: THREE.InstancedMesh
  private cam = new THREE.OrthographicCamera(-HALF, HALF, H, 0, -1, 1)
  private list: Drop[] = []; private rng = new Rng(31)
  private phase = 0; private idle = 0; private acc = 0
  mode: WiperMode = 'auto'; reduced = false
  amount = 0
  readonly uniforms: Record<string, THREE.IUniform>

  constructor(back: { value: THREE.Texture | null }) {
    const rt = (w: number, h: number, type: THREE.TextureDataType) => new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
    this.mask = [rt(768, 566, THREE.HalfFloatType), rt(768, 566, THREE.HalfFloatType)]; this.drops = rt(1024, 754, THREE.HalfFloatType)
    this.step = fsMaterial(`uniform sampler2D tex; uniform float add, rate; uniform vec4 pv; uniform vec4 a0, a1; uniform vec2 len;
      float swept( vec2 p, vec2 c, float r1, float from, float to ) { vec2 d = p - c; float r = length( d ); if ( r > r1 || r < 0.1 ) return 0.0; float a = atan( d.y, d.x ); float lo = min( from, to ) - 0.016, hi = max( from, to ) + 0.016; return step( lo, a ) * step( a, hi ) * smoothstep( r1, r1 - 0.012, r ) * smoothstep( 0.1, 0.112, r ); }
      float edge( vec2 p, vec2 c, float r1, float at ) { vec2 d = p - c; float r = length( d ); float a = atan( d.y, d.x ) - at; float x = abs( a ) * r; return smoothstep( 0.02, 0.0, abs( x - 0.012 ) ) * step( 0.1, r ) * step( r, r1 ); }
      void main() { vec2 p = vec2( ( vUv.x * 2.0 - 1.0 ) * ${HALF.toFixed(3)}, vUv.y * ${H.toFixed(3)} ); vec4 c = texture2D( tex, vUv ); 
        c.r = clamp( c.r + add, 0.0, 1.0 ); c.g = max( 0.0, c.g - rate );
        float s = max( swept( p, pv.xy, len.x, a0.x, a0.y ), swept( p, pv.zw, len.y, a1.x, a1.y ) );
        c.r *= 1.0 - s; c.g = mix( c.g, 0.0, s );
        c.g = max( c.g, ( edge( p, pv.xy, len.x, a0.y ) * step( 0.0001, abs( a0.y - a0.x ) ) + edge( p, pv.zw, len.y, a1.y ) * step( 0.0001, abs( a1.y - a1.x ) ) ) * 0.9 );
        gl_FragColor = c; }`, { tex: { value: null }, add: { value: 0 }, rate: { value: 0 }, pv: { value: new THREE.Vector4(...LAYOUT.wipers[0], ...LAYOUT.wipers[1]) }, a0: { value: new THREE.Vector4() }, a1: { value: new THREE.Vector4() }, len: { value: new THREE.Vector2(...LAYOUT.wiperLen) } })
    const plane = new THREE.PlaneGeometry(1, 1), N = 170
    const dm = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1.0 ); }', fragmentShader: 'varying vec2 vUv; void main() { float r = length( vUv ); float m = smoothstep( 1.0, 0.86, r ); gl_FragColor = vec4( vUv * m, m * sqrt( max( 0.0, 1.0 - r * r ) ), m ); }' })
    this.dropMesh = new THREE.InstancedMesh(plane, dm, N); this.dropMesh.frustumCulled = false; this.dropScene.add(this.dropMesh)
    const tm = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: dm.vertexShader, fragmentShader: 'varying vec2 vUv; void main() { gl_FragColor = vec4( 0.0, 0.0, 0.0, smoothstep( 1.0, 0.4, length( vUv ) ) * 0.9 ); }' })
    this.trailMesh = new THREE.InstancedMesh(plane, tm, N); this.trailMesh.frustumCulled = false; this.trailScene.add(this.trailMesh)
    for (let i = 0; i < N; i++) this.list.push({ x: 0, y: 0, vx: 0, vy: 0, r: 0, on: false })

    const g = new THREE.BufferGeometry(), pos: number[] = [], uv: number[] = [], idx: number[] = [], nx = 36, ny = 22
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const w = H * j / ny, half = lerp(GLASS.half0, GLASS.half1, j / ny) + 0.02, x = lerp(-half, half, i / nx), p = glassPoint(x, w); pos.push(p.x, p.y, p.z); uv.push(x, w); if (i && j) { const k = j * (nx + 1) + i; idx.push(k - nx - 2, k - nx - 1, k, k - nx - 2, k, k - 1) } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx)
    this.uniforms = { uBack: back, uMask: { value: null }, uDrops: { value: this.drops.texture }, uAmt: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) }, uKeep: { value: 1 }, uGlare: { value: new THREE.Color(0.02, 0.03, 0.04) } }
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.uniforms,
      vertexShader: 'varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `precision highp float; varying vec2 vUv; varying vec3 vP; uniform sampler2D uBack, uMask, uDrops; uniform float uAmt, uKeep; uniform vec2 uRes; uniform vec3 uGlare; ${GLSL_NOISE}
        /** Bead normals and coverage from a jittered cell grid. Beads grow as water returns. */
        vec3 beads( vec2 p, float cells, float grow ) { vec2 q = p * cells, id = floor( q ), f = fract( q ); vec2 h = h22( id ); float live = smoothstep( h.y * 0.92, h.y * 0.92 + 0.22, grow );
          vec2 c = f - 0.5 - ( h - 0.5 ) * 0.52; float hq = h21( id + 9.0 ); float r = 0.17 + 0.25 * hq * hq; r *= live; float a = atan( c.y, c.x ); float wob = 1.0 + 0.16 * sin( a * 2.0 + h.x * 40.0 ) + 0.09 * sin( a * 5.0 + h.y * 9.0 ); float d = length( c ) / max( r * wob, 1e-3 ); float m = smoothstep( 1.0, 0.8, d ) * step( 0.01, live ); return vec3( c / max( r, 1e-3 ) * m, m ); }
        void main() {
          vec2 suv = gl_FragCoord.xy / uRes; vec2 m = vec2( vUv.x / ${(HALF * 2).toFixed(3)} + 0.5, vUv.y / ${H.toFixed(3)} );
          vec4 k = texture2D( uMask, m ), d = texture2D( uDrops, m );
          float grow = k.r * uAmt;
          vec3 b = beads( vUv, 128.0, grow ) + beads( vUv + 3.1, 215.0, grow * 1.25 ) * 0.8 + beads( vUv * vec2( 1.0, 0.9 ) + 7.7, 70.0, grow * 0.6 - 0.1 );
          b.z = min( b.z, 1.0 ); vec2 n = b.xy; float cov = b.z;
          if ( d.a > 0.01 ) { n = mix( n, d.xy / max( d.a, 0.2 ), d.a ); cov = max( cov, d.a ); }
          // Thin film left along the blade edge, and a faint overall haze.
          float film = k.g * 0.5;
          vec2 off = - n * vec2( 0.042, 0.075 ) * uKeep; off += vec2( vn( vUv * 90.0, 4096.0 ) - 0.5, vn( vUv * 90.0 + 5.0, 4096.0 ) - 0.5 ) * film * 0.012;
          vec3 c = texture2D( uBack, clamp( suv + off, 0.002, 0.998 ) ).rgb;
          float rim = smoothstep( 0.35, 1.0, length( n ) );
          c *= mix( 1.0, 0.7, rim * cov ); c += uGlare * cov * 0.9; c += texture2D( uBack, clamp( vec2( suv.x + n.x * 0.12, 0.72 + n.y * 0.1 ), 0.0, 1.0 ) ).rgb * smoothstep( 0.3, 0.9, n.y ) * cov * 0.22;
          float alpha = max( cov * mix( 0.72, 0.96, uKeep ), film ); vec3 haze = uGlare * ( 0.35 + 0.65 * grow );
          gl_FragColor = vec4( c + haze, max( alpha, 0.05 * grow ) );
        }`,
    })
    this.mesh = new THREE.Mesh(g, m); this.mesh.name = 'windshield'; this.mesh.renderOrder = 50; this.mesh.frustumCulled = false
  }

  /** `rain` is 0…1 at the car, `speed` in m/s. Time only advances with the simulation. */
  update(r: THREE.WebGLRenderer, dt: number, rain: number, speed: number, res: THREE.Vector2, timer?: { begin(n: string): void; end(): void }): void {
    const eff = this.reduced ? rain * 0.4 : rain
    this.uniforms.uRes.value.copy(res); this.uniforms.uKeep.value = this.reduced ? 0.45 : 1
    this.amount += (eff - this.amount) * (1 - Math.exp(-dt * 0.35)); this.uniforms.uAmt.value = 0.35 + this.amount * 0.65
    if (dt <= 0) return
    // Wiper drive. Automatic mode picks an interval from the rain at the glass.
    this.prev[0] = this.angle[0]; this.prev[1] = this.angle[1]
    const period = this.mode === 'fast' ? 1.05 : 1.45, pause = this.mode === 'off' ? 1e9 : this.mode === 'fast' ? 0 : this.mode === 'slow' ? 2.4 : rain < 0.05 ? 1e9 : lerp(4.2, 0.35, smooth(0.1, 0.95, rain))
    if (this.phase > 0) { this.phase += dt / period; if (this.phase >= 1) { this.phase = 0; this.idle = 0 } } else { this.idle += dt; if (this.idle > pause) this.phase = 1e-4 }
    const s = 0.5 - 0.5 * Math.cos(this.phase * Math.PI * 2)
    this.angle[0] = lerp(WIPER_ARC[0], WIPER_ARC[1], s); this.angle[1] = lerp(WIPER_ARC[0], WIPER_ARC[1] - 0.16, s)

    // Drops: spawn, merge, run with airflow and gravity, die under a blade.
    this.acc += dt * eff * 46
    const air = smooth(9, 48, speed), M = new THREE.Matrix4(), T = new THREE.Matrix4()
    for (let i = 0; i < this.list.length; i++) {
      const d = this.list[i]
      if (!d.on && this.acc >= 1) { this.acc--; d.on = true; d.x = this.rng.range(-0.68, 0.68); d.y = this.rng.range(0.02, 1.0); d.r = 0.0024 + 0.0052 * this.rng.next() ** 2; d.vx = d.vy = 0 }
      if (!d.on) { M.makeScale(0, 0, 0); this.dropMesh.setMatrixAt(i, M); this.trailMesh.setMatrixAt(i, M); continue }
      d.r += dt * eff * 0.0009
      const big = smooth(0.0036, 0.0078, d.r), drag = 1 + 9 * (1 - big)
      const ay = lerp(-0.5, 1.7 + air * 1.6, air) * big, ax = d.x * air * 0.75 * big
      d.vx += (ax - d.vx * drag) * dt * 3; d.vy += (ay - d.vy * drag) * dt * 3
      const ox = d.x, oy = d.y; d.x += (d.vx + (this.rng.next() - 0.5) * 0.06 * big) * dt; d.y += d.vy * dt
      const mv = Math.hypot(d.x - ox, d.y - oy); d.r = Math.max(0.002, d.r - mv * 0.004)
      if (d.y > H || d.y < -0.02 || Math.abs(d.x) > 0.71 || this.wiped(d.x, d.y)) { d.on = false; continue }
      if ((i & 7) === (Math.floor(this.idle * 60) & 7)) for (let j = i + 1; j < this.list.length; j++) { const e = this.list[j]; if (e.on && Math.hypot(e.x - d.x, e.y - d.y) < (e.r + d.r) * 0.9) { d.r = Math.min(0.0115, Math.cbrt(d.r ** 3 + e.r ** 3)); e.on = false } }
      const st = 1 + clamp(Math.hypot(d.vx, d.vy) * 2.2, 0, 2.2), a = Math.atan2(d.vy, d.vx || 1e-5) - Math.PI / 2
      M.makeTranslation(d.x, d.y, 0).multiply(T.makeRotationZ(mv > 1e-6 ? a : 0)).multiply(T.makeScale(d.r * 2, d.r * 2 * st, 1)); this.dropMesh.setMatrixAt(i, M)
      const l = mv + d.r * 2; M.makeTranslation((d.x + ox) / 2, (d.y + oy) / 2, 0).multiply(T.makeRotationZ(mv > 1e-6 ? a : 0)).multiply(T.makeScale(mv > 1e-5 ? d.r * 2.1 : 0, l * 1.3, 1)); this.trailMesh.setMatrixAt(i, M)
    }
    this.dropMesh.instanceMatrix.needsUpdate = this.trailMesh.instanceMatrix.needsUpdate = true
    timer?.begin('rain glass')
    const u = this.step.uniforms; u.tex.value = this.mask[0].texture; u.add.value = rain > 0.04 ? dt * eff * 0.75 : -dt * smooth(8, 50, speed) * 0.035; u.rate.value = dt * 1.5
    u.a0.value.set(this.prev[0], this.angle[0], 0, 0); u.a1.value.set(this.prev[1], this.angle[1], 0, 0)
    this.fs.draw(r, this.step, this.mask[1])
    const ac = r.autoClear; r.autoClear = false; r.render(this.trailScene, this.cam); r.autoClear = ac
    this.mask.reverse(); this.uniforms.uMask.value = this.mask[0].texture
    const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); r.setClearColor(0, 0); r.setRenderTarget(this.drops); r.clear(); r.render(this.dropScene, this.cam); r.setClearColor(cc, ca)
    timer?.end()
  }
  private wiped(x: number, y: number): boolean {
    for (let i = 0; i < 2; i++) { const dx = x - LAYOUT.wipers[i][0], dy = y - LAYOUT.wipers[i][1], r = Math.hypot(dx, dy); if (r < 0.1 || r > LAYOUT.wiperLen[i]) continue; const a = Math.atan2(dy, dx), lo = Math.min(this.prev[i], this.angle[i]) - 0.02, hi = Math.max(this.prev[i], this.angle[i]) + 0.02; if (a >= lo && a <= hi && this.prev[i] !== this.angle[i]) return true }
    return false
  }
  dispose(): void { for (const t of [...this.mask, this.drops]) t.dispose(); this.step.dispose() }
}
