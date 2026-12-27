import * as THREE from 'three'
import { clamp, lerp, Rng, smooth } from '../core/math.ts'
import type { GameEvent } from '../core/events.ts'
import type { Simulation } from '../sim/Simulation.ts'
import { MAX_SLICKS } from '../sim/Equipment.ts'
import { TUNING } from '../data/tuning.ts'
import { TRACK } from '../track/TrackGraph.ts'
import { FOG_FN, fogUniforms, U } from './Shading.ts'
import { LAYER_FX, LAYER_MAIN, LAYER_SPRAY } from './World.ts'

interface CarPose { pos: THREE.Vector3; fwd: THREE.Vector3; right: THREE.Vector3; up: THREE.Vector3; vel: THREE.Vector3; sky: number }

const SPRAY = 1500, SPARKS = 320
/** Pooled spray, sparks, rain, arcs, decoys and shields. Nothing here feeds back into the simulation. */
export class Effects {
  readonly group = new THREE.Group()
  readonly rain: THREE.Mesh; private spray: THREE.Mesh; private sparks: THREE.Mesh
  private sp = { x: new Float32Array(SPRAY * 3), v: new Float32Array(SPRAY * 3), l: new Float32Array(SPRAY), d: new Float32Array(SPRAY), s: new Float32Array(SPRAY), n: 0 }
  private sk = { x: new Float32Array(SPARKS * 3), v: new Float32Array(SPARKS * 3), l: new Float32Array(SPARKS), n: 0 }
  private rng = new Rng(9); private emit = new Float32Array(24)
  private arcs: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial }[] = []; private decoys: THREE.Group[] = []; private shields: THREE.Mesh[] = []
  private slicks: { mesh: THREE.Mesh; id: number }[] = []; private tails: THREE.Sprite[] = []
  private reticle: THREE.Mesh; private scanBeam: THREE.Mesh
  readonly heat: THREE.ShaderMaterial; private lanes: THREE.Mesh | null = null
  density = 1

  constructor() {
    this.group.name = 'effects'
    // Rain: a wrapped volume of streaks around the camera, stretched along relative velocity.
    const rg = new THREE.InstancedBufferGeometry(), N = 5200, seed = new Float32Array(N * 4); for (let i = 0; i < N * 4; i++) seed[i] = this.rng.next()
    rg.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); rg.setIndex([0, 1, 2, 0, 2, 3]); rg.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); rg.instanceCount = N
    this.rain = new THREE.Mesh(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uVel: { value: new THREE.Vector3() }, uAmt: { value: 1 }, uOff: { value: new THREE.Vector3() }, uHeadPos: U.uHeadPos, uHeadDir: U.uHeadDir, uHeadPower: U.uHeadPower, uCamSky: U.uCamSky }, vertexShader: `attribute vec4 aSeed; uniform vec3 uVel, uOff, uHeadPos, uHeadDir; uniform float uAmt, uHeadPower; varying float vA; varying vec2 vQ; const vec3 B = vec3( 34.0, 15.0, 34.0 );
      void main() { vec3 p = mod( aSeed.xyz * B - uOff, B ) - B * 0.5; vec3 rel = vec3( 0.7, -9.5 - aSeed.w * 2.5, 0.3 ) - uVel; float sp = length( rel ); vec3 dir = rel / sp; float len = clamp( sp * 0.011, 0.1, 0.85 );
        vec3 w = cameraPosition + p; vec3 side = normalize( cross( dir, normalize( p + 1e-4 ) ) ); float d = length( p ); w += dir * ( position.y - 0.5 ) * len + side * position.x * ( 0.0028 + d * 0.0006 );
        vec3 h = w - uHeadPos; float z = dot( h, uHeadDir ); float beam = z > 1.0 ? exp( - dot( h - uHeadDir * z, h - uHeadDir * z ) / ( 0.6 + z * z * 0.06 ) ) * uHeadPower * 0.9 / ( 1.0 + z * 0.05 ) : 0.0;
        vA = step( aSeed.w, uAmt ) * smoothstep( 1.6, 4.0, d ) * ( 1.0 - smoothstep( 11.0, 17.0, d ) ) * ( 0.05 + beam * 0.2 ); vQ = vec2( position.x * 2.0, position.y ); gl_Position = projectionMatrix * viewMatrix * vec4( w, 1.0 ); }`, fragmentShader: 'varying float vA; varying vec2 vQ; void main() { float a = vA * ( 1.0 - vQ.x * vQ.x ) * sin( vQ.y * 3.14159 ); gl_FragColor = vec4( vec3( 0.62, 0.72, 0.84 ) * a, 1.0 ); }' }))
    this.rain.frustumCulled = false; this.rain.renderOrder = 40; this.rain.name = 'rain'

    const bill = (n: number, attrs: [string, Float32Array, number][]) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const [k, a, s] of attrs) { const b = new THREE.InstancedBufferAttribute(a, s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b) } g.instanceCount = n; return g }
    const ps = new Float32Array(SPRAY * 4), pl = new Float32Array(SPRAY * 4)
    this.spray = new THREE.Mesh(bill(0, [['aP', ps, 4], ['aL', pl, 4]]), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...fogUniforms(), uHeadPos: U.uHeadPos, uHeadDir: U.uHeadDir, uHeadPower: U.uHeadPower }, vertexShader: `attribute vec4 aP, aL; varying vec2 vU; varying vec4 vL; varying vec3 vW; void main() { vU = position.xy; vL = aL; vec4 v = viewMatrix * vec4( aP.xyz, 1.0 ); vW = aP.xyz; v.xy += position.xy * aP.w; gl_Position = projectionMatrix * v; }`, fragmentShader: `varying vec2 vU; varying vec4 vL; varying vec3 vW; uniform vec3 uHeadPos, uHeadDir; uniform float uHeadPower; ${FOG_FN}
      void main() { float r = dot( vU, vU ); if ( r > 1.0 ) discard; float n = 0.72 + 0.28 * sin( vU.x * 5.0 + vW.x * 3.0 ) * sin( vU.y * 4.0 + vW.z * 3.0 ); float a = ( 1.0 - r ) * ( 1.0 - r ) * vL.x * n; vec3 d = vW - uHeadPos; float z = dot( d, uHeadDir ); float beam = z > 0.5 ? exp( - dot( d - uHeadDir * z, d - uHeadDir * z ) / ( 1.2 + z * z * 0.08 ) ) / ( 1.0 + z * 0.07 ) * uHeadPower : 0.0;
        vec3 amb = mix( vec3( 0.2, 0.1, 0.03 ), vec3( 0.13, 0.165, 0.21 ), vL.z ); vec3 c = amb + vec3( 0.55, 0.6, 0.66 ) * beam * 0.17 + vec3( 1.0, 0.09, 0.04 ) * vL.y; gl_FragColor = vec4( nrFog( c, vW, vL.z ), a ); }` }))
    this.spray.frustumCulled = false; this.spray.renderOrder = 25; this.spray.name = 'spray'
    const ka = new Float32Array(SPARKS * 4), kb = new Float32Array(SPARKS * 4)
    this.sparks = new THREE.Mesh(bill(0, [['aP', ka, 4], ['aV', kb, 4]]), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec4 aP, aV; varying float vL; varying vec2 vU; void main() { vU = position.xy; vL = aP.w; vec3 dir = normalize( aV.xyz + 1e-4 ); vec3 side = normalize( cross( dir, normalize( aP.xyz - cameraPosition ) ) ); vec3 w = aP.xyz + dir * position.y * aV.w + side * position.x * 0.012; gl_Position = projectionMatrix * viewMatrix * vec4( w, 1.0 ); }', fragmentShader: 'varying float vL; varying vec2 vU; void main() { float a = ( 1.0 - vU.x * vU.x ) * ( 1.0 - vU.y * vU.y ); gl_FragColor = vec4( mix( vec3( 5.0, 0.9, 0.1 ), vec3( 9.0, 6.0, 2.6 ), vL ) * a * vL, 1.0 ); }' }))
    this.sparks.frustumCulled = false; this.sparks.renderOrder = 30; this.sparks.name = 'sparks'

    // Induction arc: jittered ribbon between two cars.
    for (let i = 0; i < 3; i++) { const g = new THREE.PlaneGeometry(1, 1, 46, 1), mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, k: { value: 0 }, uTime: U.uTime }, vertexShader: `uniform vec3 a, b; uniform float uTime; varying vec2 u; float h( float n ) { return fract( sin( n ) * 43758.5453 ); } float ns( float x ) { float i = floor( x ), f = fract( x ); return mix( h( i ), h( i + 1.0 ), f ) * 2.0 - 1.0; } void main() { u = uv; float t = uv.x, e = sin( t * 3.14159 ), q = floor( uTime * 40.0 ) * 7.3; vec3 d = b - a, up = vec3( 0.0, 1.0, 0.0 ), s = normalize( cross( d, up ) ); vec3 p = mix( a, b, t ) + up * ( e * 0.5 + ns( t * 17.0 + q ) * 0.32 * e ) + s * ns( t * 21.0 - q ) * 0.42 * e; vec3 w = normalize( cross( d, normalize( p - cameraPosition ) ) ); p += w * position.y * 0.16; gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 ); }`, fragmentShader: 'varying vec2 u; uniform float k; void main() { float y = abs( u.y - 0.5 ) * 2.0; float c = exp( - y * y * 34.0 ) * 9.0 + exp( - y * y * 4.0 ) * 0.9; gl_FragColor = vec4( vec3( 0.35, 0.75, 1.0 ) * c * k, 1.0 ); }' }); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.visible = false; m.renderOrder = 35; this.arcs.push({ mesh: m, mat }); this.group.add(m) }

    // Echo decoy: paired red lights inside a flickering outline.
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group(), red = new THREE.MeshBasicMaterial({ transparent: true }); red.color.setRGB(9, 0.4, 0.16)
      for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.03), red); m.position.set(s * 0.56, 0.12, 0); g.add(m); const h = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff4020, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, map: glowTexture() })); h.scale.setScalar(1.5); h.position.copy(m.position); g.add(h) }
      const sh = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.95, 4, 6, 4, 10), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, k: { value: 1 } }, vertexShader: 'varying vec3 p; varying vec3 n; varying vec3 v; void main() { p = position; vec3 q = position; float t = smoothstep( 0.0, 0.5, q.y ); q.x *= 1.0 - 0.3 * t; q.z *= 1.0 - 0.45 * t; n = normalMatrix * normal; vec4 m = modelViewMatrix * vec4( q, 1.0 ); v = -m.xyz; gl_Position = projectionMatrix * m; }', fragmentShader: 'varying vec3 p; varying vec3 n; varying vec3 v; uniform float uTime, k; void main() { float f = pow( 1.0 - abs( dot( normalize( n ), normalize( v ) ) ), 2.0 ); float s = step( 0.5, fract( p.y * 14.0 - uTime * 5.0 ) ); gl_FragColor = vec4( vec3( 1.0, 0.24, 0.1 ) * ( f * 0.7 + 0.12 ) * ( 0.35 + 0.65 * s ) * k, 1.0 ); }' })); sh.position.set(0, 0.02, -2); g.add(sh); g.visible = false; this.decoys.push(g); this.group.add(g)
    }
    // Shield sectors.
    for (let i = 0; i < 6; i++) { const g = new THREE.CylinderGeometry(2.9, 2.75, 1.3, 40, 4, true, -1.08, 2.16), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, uTime: U.uTime }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'varying vec2 u; uniform float k, uTime; float hex( vec2 p ) { p.x *= 1.1547; p.y += mod( floor( p.x ), 2.0 ) * 0.5; p = abs( mod( p, 1.0 ) - 0.5 ); return abs( max( p.x * 1.5 + p.y, p.y * 2.0 ) - 1.0 ); } void main() { float e = smoothstep( 0.0, 0.12, u.x ) * smoothstep( 1.0, 0.88, u.x ) * smoothstep( 0.0, 0.3, u.y ) * smoothstep( 1.0, 0.7, u.y ); float h = smoothstep( 0.12, 0.02, hex( u * vec2( 26.0, 8.0 ) ) ); float w = 0.5 + 0.5 * sin( u.x * 20.0 - uTime * 14.0 ); gl_FragColor = vec4( vec3( 0.25, 0.8, 1.0 ) * ( h * 0.75 + 0.07 + 0.1 * w ) * e * k * 0.7, 1.0 ); }' })); m.visible = false; m.frustumCulled = false; this.shields.push(m); this.group.add(m) }
    // Corner bracket around the soft target.
    this.reticle = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { c: { value: new THREE.Color(1, 1, 1) }, k: { value: 0 }, f: { value: 0 } }, vertexShader: 'varying vec2 u; void main() { u = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'varying vec2 u; uniform vec3 c; uniform float k, f; void main() { vec2 a = abs( u ); vec2 w = fwidth( u ) * 1.4; float edge = max( step( 1.0 - w.x - 0.012, a.x ), step( 1.0 - w.y - 0.012, a.y ) ); float corner = step( 0.66, a.x ) * step( 0.6, a.y ); float bar = step( a.x, 0.98 ) * step( 0.9 - w.y, - u.y ) * step( - u.y, 0.955 ) * step( u.x * 0.5 + 0.5, f ); float m = max( edge * corner, bar ); if ( m < 0.01 ) discard; gl_FragColor = vec4( c * k, m * k ); }' }))
    this.reticle.renderOrder = 80; this.reticle.visible = false; this.reticle.name = 'target bracket'; this.group.add(this.reticle)
    // Reader link: a faint amber thread to the car being recorded.
    this.scanBeam = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 20, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, k: { value: 0 }, uTime: U.uTime }, vertexShader: 'uniform vec3 a, b; varying vec2 u; void main() { u = uv; vec3 p = mix( a, b, uv.x ); p.y += sin( uv.x * 3.14159 ) * 0.25; vec3 w = normalize( cross( b - a, normalize( p - cameraPosition ) ) ); p += w * position.y * 0.035; gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 ); }', fragmentShader: 'varying vec2 u; uniform float k, uTime; void main() { float d = smoothstep( 0.35, 0.5, fract( u.x * 9.0 + uTime * 5.0 ) ) * smoothstep( 1.0, 0.85, fract( u.x * 9.0 + uTime * 5.0 ) ); gl_FragColor = vec4( vec3( 1.0, 0.55, 0.12 ) * d * k * 1.8, 1.0 ); }' }))
    this.scanBeam.frustumCulled = false; this.scanBeam.visible = false; this.group.add(this.scanBeam)
    // Thermal overlay: depth-tested, so it never shows a car through a wall. Drawn only inside the combiner.
    this.heat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, soft: { value: 0 }, quad: { value: [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()] }, res: { value: new THREE.Vector2(1, 1) }, uTime: U.uTime }, vertexShader: 'varying vec3 n; varying vec3 v; varying vec3 p; void main() { p = position; n = normalMatrix * normal; vec4 m = modelViewMatrix * vec4( position, 1.0 ); v = -m.xyz; gl_Position = projectionMatrix * m; }', fragmentShader: `varying vec3 n; varying vec3 v; varying vec3 p; uniform float k, soft; uniform vec2 quad[4]; uniform vec2 res; float cr( vec2 a, vec2 b, vec2 q ) { return ( b.x - a.x ) * ( q.y - a.y ) - ( b.y - a.y ) * ( q.x - a.x ); }
      void main() { vec2 s = gl_FragCoord.xy / res * 2.0 - 1.0; if ( cr( quad[0], quad[1], s ) < 0.0 || cr( quad[1], quad[3], s ) < 0.0 || cr( quad[3], quad[2], s ) < 0.0 || cr( quad[2], quad[0], s ) < 0.0 ) discard; float f = pow( 1.0 - abs( dot( normalize( n ), normalize( v ) ) ), 1.6 ); float core = exp( - dot( p.xz - vec2( 0.0, 1.2 ), p.xz - vec2( 0.0, 1.2 ) ) * 0.5 ); vec3 c = mix( vec3( 1.0, 0.3, 0.06 ), vec3( 1.0, 0.85, 0.35 ), core ); gl_FragColor = vec4( c * ( f * 1.7 + core * 0.55 + 0.1 ) * k * mix( 1.5, 0.5, soft ), 1.0 ); }` })
    // Oil: a sheet that follows the road surface, black with a thin rainbow film and an amber tracer rim.
    const om = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: { ...fogUniforms(), uHeadPos: U.uHeadPos, uHeadDir: U.uHeadDir, uHeadPower: U.uHeadPower, uTime: U.uTime }, vertexShader: 'attribute vec2 aK; varying vec2 u; varying vec3 vW; varying vec2 vK; void main() { u = uv * 2.0 - 1.0; vK = aK; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }', fragmentShader: `varying vec2 u; varying vec3 vW; varying vec2 vK; uniform vec3 uHeadPos, uHeadDir; uniform float uHeadPower, uTime; ${FOG_FN}
      float h1( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); } float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h1( i ), h1( i + vec2( 1, 0 ) ), f.x ), mix( h1( i + vec2( 0, 1 ) ), h1( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      void main() { vec2 q = vec2( u.x * 1.7, u.y * 4.0 ) + vK.y * 7.0; float r = length( u ) * mix( 1.35, 1.0, smoothstep( 0.0, 0.5, vK.x ) ) + ( vn( q * 1.6 ) - 0.5 ) * 0.3; float m = smoothstep( 1.0, 0.93, r ); if ( m < 0.01 ) discard;
        vec3 V = normalize( cameraPosition - vW ); float f = pow( 1.0 - clamp( V.y, 0.0, 1.0 ), 4.0 ); float thick = vn( q * 0.9 + vec2( 0.0, uTime * 0.05 ) ) * 2.2 + vn( q * 3.1 ) * 0.5 + r * 1.3 + V.y * 0.6; vec3 film = 0.5 + 0.5 * cos( 6.2832 * ( thick + vec3( 0.0, 0.33, 0.67 ) ) );
        vec3 d = vW - uHeadPos; float z = dot( d, uHeadDir ); float beam = z > 0.5 ? exp( - dot( d - uHeadDir * z, d - uHeadDir * z ) / ( 1.5 + z * z * 0.07 ) ) / ( 1.0 + z * 0.05 ) * uHeadPower : 0.0;
        vec3 sky = mix( vec3( 0.34, 0.16, 0.045 ), vec3( 0.13, 0.165, 0.22 ), uCamSky ); film = mix( vec3( 0.5 ), film, 0.6 ) * smoothstep( 0.25, 0.8, vn( q * 0.7 + 3.0 ) * 0.7 + r * 0.45 ); vec3 c = vec3( 0.0025 ) + film * sky * ( 0.05 + 0.5 * f ) + film * beam * 0.0055;
        float rim = smoothstep( 0.86, 0.92, r ) * smoothstep( 0.99, 0.95, r ); float pulse = 0.7 + 0.3 * sin( uTime * 9.0 ); c += vec3( 0.95, 0.36, 0.035 ) * rim * pulse;
        gl_FragColor = vec4( nrFog( c, vW, uCamSky ), m * vK.x * mix( 0.94, 1.0, rim ) ); }` })
    for (let i = 0; i < MAX_SLICKS; i++) { const g = new THREE.PlaneGeometry(1, 1, 6, 12); g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); const m = new THREE.Mesh(g, om); m.frustumCulled = false; m.visible = false; m.renderOrder = 3; m.name = 'oil slick'; this.group.add(m); this.slicks.push({ mesh: m, id: -1 }) }
    for (let i = 0; i < 12; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffa020, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, map: glowTexture() })); s.visible = false; this.tails.push(s); this.group.add(s) }
    this.group.add(this.spray, this.sparks, this.rain)
    this.group.traverse(o => o.layers.set(LAYER_FX))
    this.spray.layers.set(LAYER_SPRAY); for (const s of this.slicks) s.mesh.layers.set(LAYER_SPRAY); for (const o of [this.rain, this.reticle, this.scanBeam]) o.layers.set(LAYER_MAIN)
  }

  events(list: GameEvent[]): void {
    for (const e of list) if (e.type === 'BarrierHit' || e.type === 'Scrape' || (e.type === 'CarContact' && e.energy > 900)) { const n = clamp(Math.round(Math.sqrt(e.energy) * 0.11 * this.density), 2, 46); for (let i = 0; i < n; i++) this.spark(e.x, e.y - 0.1, e.z, e.type === 'BarrierHit' ? 1 : 0.6) }
  }
  private lastVel = new THREE.Vector3()
  private spark(x: number, y: number, z: number, k: number): void { const s = this.sk, i = s.n++ % SPARKS, r = this.rng; s.x.set([x, y, z], i * 3); s.v.set([this.lastVel.x * 0.55 + r.range(-6, 6) * k, r.range(0.5, 6) * k, this.lastVel.z * 0.55 + r.range(-6, 6) * k], i * 3); s.l[i] = r.range(0.25, 0.8) }

  update(dt: number, sim: Simulation, poses: CarPose[], cam: THREE.Camera, camVel: THREE.Vector3, rain: number, playerVisible: boolean): void {
    const sp = this.sp, sk = this.sk, r = this.rng
    this.lastVel.copy(poses[0].vel)
    if (dt > 0) {
      // Spray leaves each loaded rear tire in proportion to speed and standing water.
      poses.forEach((p, c) => {
        const car = sim.cars[c].v, wet = smooth(0.2, 0.9, p.sky) * rain, v = car.speed
        for (let w = 0; w < 2; w++) {
          const k = c * 2 + w; this.emit[k] += dt * wet * smooth(9, 60, v) * (c === 0 && !playerVisible ? 26 : 62) * this.density
          while (this.emit[k] >= 1) { this.emit[k]--; const i = sp.n++ % SPRAY, o = i * 3, sx = w ? 0.8 : -0.8, back = 1.55 + r.next() * 0.5
            sp.x[o] = p.pos.x + p.right.x * (sx + r.range(-0.12, 0.12)) - p.fwd.x * back; sp.x[o + 1] = p.pos.y + 0.12 + r.next() * 0.2; sp.x[o + 2] = p.pos.z + p.right.z * (sx + r.range(-0.12, 0.12)) - p.fwd.z * back
            const f = r.range(0.42, 0.78); sp.v[o] = p.vel.x * f + r.range(-1.2, 1.2) + p.right.x * sx * 1.2; sp.v[o + 1] = r.range(0.8, 3.1) * smooth(5, 45, v); sp.v[o + 2] = p.vel.z * f + r.range(-1.2, 1.2) + p.right.z * sx * 1.2
            sp.l[i] = sp.d[i] = r.range(0.5, 1.15); sp.s[i] = r.range(0.28, 0.5) }
        }
      })
      const drag = Math.exp(-dt * 2.3)
      for (let i = 0; i < SPRAY; i++) if (sp.l[i] > 0) { sp.l[i] -= dt; const o = i * 3; sp.v[o] *= drag; sp.v[o + 1] = sp.v[o + 1] * drag - dt * 1.1; sp.v[o + 2] *= drag; sp.x[o] += sp.v[o] * dt; sp.x[o + 1] += sp.v[o + 1] * dt; sp.x[o + 2] += sp.v[o + 2] * dt }
      for (let i = 0; i < SPARKS; i++) if (sk.l[i] > 0) { sk.l[i] -= dt; const o = i * 3; sk.v[o + 1] -= 9.8 * dt; sk.x[o] += sk.v[o] * dt; sk.x[o + 1] += sk.v[o + 1] * dt; sk.x[o + 2] += sk.v[o + 2] * dt }
    }
    let n = 0
    const g = this.spray.geometry as THREE.InstancedBufferGeometry, P = g.attributes.aP.array as Float32Array, L = g.attributes.aL.array as Float32Array
    const order: [number, number][] = []; const cx = cam.matrixWorld.elements[12], cz = cam.matrixWorld.elements[14]
    for (let i = 0; i < SPRAY; i++) if (sp.l[i] > 0) order.push([(sp.x[i * 3] - cx) ** 2 + (sp.x[i * 3 + 2] - cz) ** 2, i])
    order.sort((a, b) => b[0] - a[0])
    for (const [d2, i] of order) {
      const o = i * 3, t = 1 - sp.l[i] / sp.d[i]; if (d2 < 2.4) continue
      let red = 0; for (let c = 1; c < poses.length; c++) { const q = poses[c], dx = sp.x[o] - q.pos.x, dz = sp.x[o + 2] - q.pos.z, b = -(dx * q.fwd.x + dz * q.fwd.z) - 2.2; if (b > -0.3 && b < 7) { const s = dx * q.right.x + dz * q.right.z; red = Math.max(red, Math.exp(-s * s * 0.7 - b * 0.38) * (0.28 + sim.cars[c].v.brake * 1.5)) } }
      P[n * 4] = sp.x[o]; P[n * 4 + 1] = sp.x[o + 1]; P[n * 4 + 2] = sp.x[o + 2]; P[n * 4 + 3] = sp.s[i] * (1 + t * 3.6)
      L[n * 4] = 0.105 * smooth(0, 0.12, t) * (1 - t) * smooth(1.5, 5, Math.sqrt(d2)); L[n * 4 + 1] = red; L[n * 4 + 2] = poses[0].sky; n++
    }
    g.instanceCount = n; g.attributes.aP.needsUpdate = g.attributes.aL.needsUpdate = true
    const kg = this.sparks.geometry as THREE.InstancedBufferGeometry, A = kg.attributes.aP.array as Float32Array, B = kg.attributes.aV.array as Float32Array; n = 0
    for (let i = 0; i < SPARKS; i++) if (sk.l[i] > 0) { const o = i * 3; A.set([sk.x[o], sk.x[o + 1], sk.x[o + 2], clamp(sk.l[i] * 2, 0, 1)], n * 4); const vx = sk.v[o] - camVel.x, vy = sk.v[o + 1] - camVel.y, vz = sk.v[o + 2] - camVel.z; B.set([vx, vy, vz, clamp(Math.hypot(vx, vy, vz) * 0.008, 0.02, 0.3)], n * 4); n++ }
    kg.instanceCount = n; kg.attributes.aP.needsUpdate = kg.attributes.aV.needsUpdate = true

    const ru = (this.rain.material as THREE.ShaderMaterial).uniforms; (ru.uVel.value as THREE.Vector3).copy(camVel); (ru.uOff.value as THREE.Vector3).addScaledVector(camVel, dt).add(new THREE.Vector3(-0.7 * dt, 10.5 * dt, -0.3 * dt)); ru.uAmt.value = rain * this.density; this.rain.visible = rain > 0.02 && U.uCamSky.value > 0.4

    const eq = sim.equipment
    this.arcs.forEach((a, i) => { const q = eq.arcs[i]; a.mesh.visible = !!q; if (!q) return; const f = poses[q.from], t = poses[q.to]; a.mat.uniforms.a.value.copy(f.pos).addScaledVector(f.fwd, 1.9).addScaledVector(f.up, 0.62); a.mat.uniforms.b.value.copy(t.pos).addScaledVector(t.fwd, t.pos.distanceTo(f.pos) > 3 ? -2.2 : 0).addScaledVector(t.up, 0.66); a.mat.uniforms.k.value = clamp(q.t / 0.3, 0, 1) })
    this.decoys.forEach((d, i) => { const q = eq.decoys[i]; d.visible = !!q; if (!q) return; d.position.set(q.pos.x, q.pos.y, q.pos.z); const f = poses[q.owner]; d.rotation.y = Math.atan2(-f.fwd.x, -f.fwd.z); const k = smooth(0, 0.25, q.t) * smooth(2, 1.85, q.t) * (0.75 + 0.25 * Math.sin(sim.time * 60)); d.scale.setScalar(lerp(0.6, 1, k)); d.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material & { opacity: number; uniforms?: Record<string, THREE.IUniform> }; if (m?.uniforms?.k) m.uniforms.k.value = k; else if (m) m.opacity = k }) })
    this.slicks.forEach((d, i) => {
      const q = eq.slicks[i]; d.mesh.visible = !!q; if (!q) { d.id = -1; return }
      const g = d.mesh.geometry, P = g.attributes.position as THREE.BufferAttribute, K = g.attributes.aK as THREE.BufferAttribute, uv = g.attributes.uv, S = TUNING.devices.slick, o = { x: 0, y: 0, z: 0 }
      if (d.id !== q.id) { d.id = q.id; for (let k = 0; k < P.count; k++) { TRACK.point(q.edge, q.s + (uv.getY(k) - 0.5) * S.length * 1.06, q.lat + (uv.getX(k) - 0.5) * S.width * 1.06, 0.018, o); P.setXYZ(k, o.x, o.y, o.z) } P.needsUpdate = true }
      const k = smooth(0, 2, q.t) * smooth(0, 0.35, q.age + 0.12); if (K.getX(0) !== Math.fround(k) || K.getY(0) !== q.id % 97) { for (let j = 0; j < K.count; j++) K.setXY(j, k, q.id % 97); K.needsUpdate = true }
    })
    // A rival about to drop oil flashes its tail first.
    this.tails.forEach((s, i) => { const c = sim.cars[i >> 1], on = !!c && c.slick.state === 'acquiring' && (Math.floor(c.slick.t * 14) & 1) === 0; s.visible = on; if (!on) return; const p = poses[i >> 1]; s.position.copy(p.pos).addScaledVector(p.fwd, -2.42).addScaledVector(p.up, 0.42).addScaledVector(p.right, i & 1 ? 0.42 : -0.42); s.scale.setScalar(1.5 + s.position.distanceTo(poses[0].pos) * 0.02) })
    this.shields.forEach((s, i) => { const c = sim.cars[i]; const on = !!c && c.shield.state === 'active'; s.visible = on; if (!on) return; const p = poses[i]; s.position.copy(p.pos).addScaledVector(p.up, 0.62); const yaw = Math.atan2(-p.fwd.x, -p.fwd.z); s.rotation.set(0, yaw - c.shieldBearing + Math.PI, 0); (s.material as THREE.ShaderMaterial).uniforms.k.value = smooth(0, 0.2, c.shield.t) * (i === 0 ? 0.5 : 1) })
    const me = sim.player, tg = me.target >= 0 && sim.phase === 'racing' ? sim.cars[me.target] : null; this.reticle.visible = !!tg
    if (tg) {
      const p = poses[tg.index], dist = Math.max(4, p.pos.distanceTo(poses[0].pos)), s = Math.max(1, dist * 0.022); this.reticle.position.copy(p.pos).addScaledVector(p.up, 0.62); this.reticle.quaternion.setFromRotationMatrix(cam.matrixWorld); this.reticle.scale.set(2.5 * s, 1.6 * s, 1)
      const u = (this.reticle.material as THREE.ShaderMaterial).uniforms, ready = me.targetValid && me.targetHold > 0.35; (u.c.value as THREE.Color).setRGB(...(ready ? [0.75, 2.6, 3.2] : [0.9, 0.86, 0.72]) as [number, number, number]); u.k.value = ready ? 0.9 : 0.42; u.f.value = clamp(me.targetHold / 0.35, 0, 1)
    }
    const sc = me.scanner.state === 'acquiring' && me.scanTarget >= 0 && me.scanValid; this.scanBeam.visible = sc
    if (sc) { const u = (this.scanBeam.material as THREE.ShaderMaterial).uniforms, p = poses[0], q = poses[me.scanTarget]; u.a.value.copy(p.pos).addScaledVector(p.right, 0.44).addScaledVector(p.up, 1.12).addScaledVector(p.fwd, 1.1); u.b.value.copy(q.pos).addScaledVector(q.up, 1.3); u.k.value = 0.35 + 0.65 * (me.scanner.t / 1.5) }
    if (this.lanes) this.lanes.visible = this.heat.uniforms.k.value > 0.01
  }
  attachLanes(m: THREE.Mesh): void { this.lanes = m; m.layers.set(LAYER_MAIN); this.group.add(m) }
}

let glow: THREE.Texture | null = null
export function glowTexture(): THREE.Texture { if (glow) return glow; const n = 64, d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = Math.hypot(x - 31.5, y - 31.5) / 32, a = Math.max(0, 1 - r) ** 2.6 * 255, k = (y * n + x) * 4; d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = a } glow = new THREE.DataTexture(d, n, n); glow.needsUpdate = true; glow.magFilter = glow.minFilter = THREE.LinearFilter; return glow }
