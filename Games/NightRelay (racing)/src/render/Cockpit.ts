import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clamp, damp, lerp, sat, smooth } from '../core/math.ts'
import type { CarState } from '../sim/CarState.ts'
import type { Simulation } from '../sim/Simulation.ts'
import { TUNING } from '../data/tuning.ts'
import { ROUTE, TRACK } from '../track/TrackGraph.ts'
import { cockpitParts, glassPoint, LAYOUT, type MatKey, pivotMatrix } from './CockpitGeo.ts'
import { RainGlass } from './Glass.ts'
import { buildHand } from './HandGeo.ts'
import { newDynLight, patch } from './Shading.ts'
import { drawTexture, FONT, text } from './Text.ts'
import type { TextureLab } from './TextureLab.ts'

export const COLORS = { warm: '#fff1da', cyan: '#5fe3ff', amber: '#ffab2e', red: '#ff4030', dim: '#5d6a74', ivory: '#efe6d2', green: '#63f5b1' }
export type ControlId = 'start' | 'decoy' | 'pulse' | 'shield' | 'scanner' | 'overdrive' | 'clearance' | 'visor' | 'wiper' | 'aero' | 'slick'

export interface CockpitView {
  sim: Simulation; dt: number; mph: boolean; power: number; antenna: number; steer: number
  held: { scan: boolean; boost: boolean; pulse: number; decoy: number; shield: number; clearance: number; slick: number }
  highContrast: boolean; startPulse: boolean; place: number; count: number; preview: 'defense' | 'express' | 'none'; time: number
}

interface Leds { mesh: THREE.InstancedMesh; n: number; sig: string }

export class Cockpit {
  readonly scene = new THREE.Scene()
  readonly dyn = newDynLight()
  readonly glass: RainGlass
  readonly back = { value: null as THREE.Texture | null }
  readonly backdrop: THREE.Mesh
  readonly pickables: { id: ControlId; object: THREE.Object3D; label: string }[] = []
  readonly mirrorMats: THREE.ShaderMaterial[] = []
  readonly combiner: THREE.Mesh
  private pivots = new Map<string, THREE.Object3D>(); private wheel!: THREE.Object3D
  private hands: { root: THREE.Object3D; bones: Map<string, THREE.Bone>; rest: Map<string, THREE.Quaternion>; sleeve: THREE.Mesh; upper: THREE.Mesh; side: number; press: number; pull: number }[] = []
  private wipers: THREE.Object3D[] = []
  private cluster: { c: CanvasRenderingContext2D; t: THREE.CanvasTexture; sig: string; at: number }
  private map: { c: CanvasRenderingContext2D; t: THREE.CanvasTexture; at: number; sig: string }
  private sel: { c: CanvasRenderingContext2D; t: THREE.CanvasTexture; sig: string }
  private needle!: THREE.Object3D; private needleMat = new THREE.MeshBasicMaterial(); private leds: Record<string, Leds> = {}
  private startMat = new THREE.MeshBasicMaterial(); private antenna = new THREE.Group(); private antennaTip = new THREE.MeshBasicMaterial()
  private spring = { guard: 0, lever: 0, cap: 0, sel: 0, padL: 0, padR: 0, rocker: 0, visor: 0, start: 0 }
  private power = 0; private rpmShow = 0
  uploads = 0; private ambient = new THREE.MeshBasicMaterial()

  constructor(lab: TextureLab, ao: Record<string, Uint8Array> | null) {
    const d = this.dyn, S = (color: number, rough: number, metal: number, o: Partial<Parameters<typeof patch>[1]> = {}, key = '') => patch(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, side: THREE.DoubleSide }), { dyn: d, ao: true, headlights: false, key: 'cab' + key, ...o })
    const mats: Record<MatKey, THREE.Material> = {
      leather: S(0x2a2b2f, 0.5, 0, { pack: lab.pack('leather'), packMode: 'object', packScale: 7.5, packNormal: 0.6, packRough: 0.5, packAlbedo: 0.7 }, 'l'),
      seat: S(0x231f1d, 0.58, 0, { pack: lab.pack('leather'), packMode: 'object', packScale: 7.5, packNormal: 0.6, packRough: 0.5, packAlbedo: 0.7 }, 'l'),
      suede: S(0x202226, 0.93, 0, { pack: lab.pack('suede'), packMode: 'object', packScale: 4.5, packNormal: 0.4, packRough: 0.1, packAlbedo: 0.9 }, 'l'),
      carbon: S(0x1b1d20, 0.27, 0.35, { pack: lab.pack('carbon'), packMode: 'object', packScale: 9, packNormal: 0.22, packRough: 0.5, packAlbedo: 1.1 }, 'l'),
      alloy: S(0xaeb3b9, 0.33, 1, { pack: lab.pack('brushed'), packMode: 'object', packScale: 3.4, packNormal: 0.16, packRough: 0.32, packAlbedo: 0.3 }, 'l'),
      black: S(0x0e0f11, 0.48, 0, { pack: lab.pack('rubber'), packMode: 'object', packScale: 9, packNormal: 0.18, packRough: 0.25 }, 'l'),
      rubber: S(0x0b0b0c, 0.85, 0, { pack: lab.pack('rubber'), packMode: 'object', packScale: 8, packNormal: 0.4 }, 'l'),
      dark: S(0x050506, 0.95, 0, {}, 'p'), gloss: S(0x15171a, 0.14, 0.1, {}, 'p'), amber: S(0xc96f14, 0.4, 0.55, {}, 'p'),
    }
    for (const n of ['wheel', 'paddleL', 'paddleR', 'lever', 'guard', 'pulseCap', 'selector', 'startCap', 'rocker', 'mirror']) {
      const o = new THREE.Object3D(); o.name = n; const m = pivotMatrix(n); this.pivots.set(n, o)
      const onWheel = ['paddleL', 'paddleR', 'lever', 'guard', 'pulseCap'].includes(n)
      if (onWheel) m.premultiply(pivotMatrix('wheel').invert())
      m.decompose(o.position, o.quaternion, o.scale); o.userData.rest = o.quaternion.clone(); o.userData.pos = o.position.clone()
      ;(onWheel ? this.pivots.get('wheel')! : this.scene).add(o)
    }
    this.wheel = this.pivots.get('wheel')!
    // Merge fixed parts by material; pivoted parts stay separate nodes.
    const fixed = new Map<string, THREE.BufferGeometry[]>()
    cockpitParts().forEach((p, i) => {
      const n = p.geo.attributes.position.count, bake = ao?.[i + ':' + p.name], a = new Float32Array(n).fill(1)
      if (bake && bake.length === n) for (let k = 0; k < n; k++) a[k] = bake[k] / 255
      p.geo.setAttribute('aAO', new THREE.BufferAttribute(a, 1))
      const k = (p.pivot ?? '') + '|' + p.mat; (fixed.get(k) ?? fixed.set(k, []).get(k)!).push(p.geo)
    })
    for (const [k, l] of fixed) { const [pv, mk] = k.split('|'), me = new THREE.Mesh(mergeGeometries(l)!, mats[mk as MatKey]); me.name = mk; (pv ? this.pivots.get(pv)! : this.scene).add(me); if (pv === 'startCap') me.visible = false }

    this.backdrop = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: this.back }, vertexShader: 'varying vec2 u; void main() { u = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: 'varying vec2 u; uniform sampler2D t; void main() { gl_FragColor = vec4( texture2D( t, u ).rgb, 1.0 ); }' }))
    this.backdrop.renderOrder = -1000; this.backdrop.frustumCulled = false; this.scene.add(this.backdrop)
    this.glass = new RainGlass(this.back); this.scene.add(this.glass.mesh)

    // --- Displays ---
    const canvas = (w: number, h: number) => { const t = drawTexture(w, h, () => undefined, false); t.magFilter = THREE.LinearFilter; return { c: (t.image as HTMLCanvasElement).getContext('2d')!, t } }
    const screen = (t: THREE.Texture, w: number, h: number, gain: number) => { const m = new THREE.MeshBasicMaterial({ map: t }); m.color.setScalar(gain); return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m) }
    this.cluster = { ...canvas(1536, 576), sig: '', at: -1 }
    const cm = screen(this.cluster.t, LAYOUT.clusterSize[0], LAYOUT.clusterSize[1], 1.55); cm.position.set(...LAYOUT.cluster); cm.rotation.x = LAYOUT.clusterTilt; cm.name = 'cluster'; this.scene.add(cm)
    this.needle = new THREE.Object3D(); const ng = new THREE.Mesh(new THREE.BoxGeometry(0.0013, 0.0125, 0.0008).translate(0, 0.0365, 0), this.needleMat); this.needle.add(ng); this.needle.position.set(-0.107, -0.0035, 0.0025); cm.add(this.needle)
    this.map = { ...canvas(640, 464), at: -1, sig: '' }
    const mm = screen(this.map.t, LAYOUT.mapSize[0], LAYOUT.mapSize[1], 1.25); mm.rotation.set(LAYOUT.mapTilt, LAYOUT.mapYaw, 0, 'YXZ'); mm.position.set(...LAYOUT.map); mm.name = 'tactical display'; this.scene.add(mm)
    this.sel = { ...canvas(256, 256), sig: '' }
    const sm = new THREE.MeshBasicMaterial({ map: this.sel.t }); sm.color.setScalar(1.5); const sd = new THREE.Mesh(new THREE.CircleGeometry(0.0215, 40), sm); sd.rotation.x = -Math.PI / 2; sd.position.y = 0.0135; this.pivots.get('selector')!.add(sd); this.scene.attach(sd)
    const cover = (w: number, h: number, parent: THREE.Object3D, z = 0.004) => { const g = patch(new THREE.MeshStandardMaterial({ color: 0, roughness: 0.05, metalness: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), { dyn: d, headlights: false, key: 'cover', post: 'outgoingLight *= 0.22;' }); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), g); m.position.z = z; m.renderOrder = 5; parent.add(m) }
    cover(LAYOUT.clusterSize[0], LAYOUT.clusterSize[1], cm); cover(LAYOUT.mapSize[0], LAYOUT.mapSize[1], mm)
    // Mirrors show a rear-facing camera flipped once, here.
    const mirror = (w: number, h: number) => { const m = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, warn: { value: new THREE.Color(0, 0, 0) }, gain: { value: 1 } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: `varying vec2 u; uniform sampler2D t; uniform vec3 warn; uniform float gain; void main() { vec2 d = abs( u - 0.5 ) * vec2( ${w.toFixed(4)}, ${h.toFixed(4)} ); vec2 q = d - vec2( ${(w / 2 - h * 0.28).toFixed(4)}, ${(h / 2 - h * 0.28).toFixed(4)} ); float e = length( max( q, 0.0 ) ) - ${(h * 0.28).toFixed(4)}; if ( e > 0.0 ) discard; vec3 c = texture2D( t, vec2( 1.0 - u.x, u.y ) ).rgb * vec3( 0.86, 0.93, 1.0 ) * gain; c += warn * smoothstep( -0.006, 0.0, e ); gl_FragColor = vec4( c, 1.0 ); }` }); this.mirrorMats.push(m); return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m) }
    const mi = mirror(LAYOUT.mirrorSize[0], LAYOUT.mirrorSize[1]); this.pivots.get('mirror')!.add(mi)
    for (const [p, ry] of [[LAYOUT.sideL, 0.34], [LAYOUT.sideR, -0.7]] as const) { const s = mirror(LAYOUT.sideSize[0], LAYOUT.sideSize[1]); s.rotation.set(-0.06, ry, 0, 'YXZ'); s.position.set(p[0], p[1], p[2]); s.translateZ(0.0005); this.scene.add(s) }

    // --- LED groups: mirror bearing strip, pillar bars, shield ring, overdrive strip, pulse ring ---
    const led = (name: string, n: number, geo: THREE.BufferGeometry, parent: THREE.Object3D, place: (i: number) => THREE.Matrix4) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), n); for (let i = 0; i < n; i++) { m.setMatrixAt(i, place(i)); m.setColorAt(i, new THREE.Color(0.02, 0.02, 0.02)) } m.frustumCulled = false; m.name = 'led ' + name; parent.add(m); this.leds[name] = { mesh: m, n, sig: '' } }
    const T = (x: number, y: number, z: number, rz = 0) => new THREE.Matrix4().makeRotationZ(rz).setPosition(x, y, z)
    led('bearing', 25, new THREE.BoxGeometry(0.0068, 0.0032, 0.002), this.pivots.get('mirror')!, i => T((i - 12) * 0.0086, -LAYOUT.mirrorSize[1] / 2 - 0.0098, -0.0035))
    for (const [k, p, sx] of [['pillarL', LAYOUT.pillarL, -1], ['pillarR', LAYOUT.pillarR, 1]] as const) led(k, 16, new THREE.BoxGeometry(0.0085, 0.0088, 0.003), this.scene, i => { const t = 0.055 + i * 0.021, a = p[0], b = p[1]; const pos = new THREE.Vector3(lerp(a[0], b[0], t) - sx * 0.036, lerp(a[1], b[1], t) + Math.sin(t * Math.PI) * 0.035 + 0.004, lerp(a[2], b[2], t) + 0.012); const f = new THREE.Vector3(LAYOUT.eye[0], LAYOUT.eye[1], LAYOUT.eye[2]).sub(pos).normalize(), up = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), r = new THREE.Vector3().crossVectors(up, f).normalize(); up.crossVectors(f, r); return new THREE.Matrix4().makeBasis(r, up, f).setPosition(pos) })
    led('shield', 28, new THREE.BoxGeometry(0.0082, 0.0026, 0.002), this.wheel, i => { const a = i / 28 * Math.PI * 2; return T(Math.sin(a) * 0.0468, Math.cos(a) * 0.0468, 0.0228, -a) })
    led('drive', 30, new THREE.BoxGeometry(0.0088, 0.003, 0.0016), cm, i => T((i - 14.5) * 0.0104, LAYOUT.clusterSize[1] / 2 + 0.0035, 0.0045))
    led('pulse', 16, new THREE.BoxGeometry(0.0036, 0.0014, 0.001), this.wheel, i => { const a = i / 16 * Math.PI * 2; return T(LAYOUT.pod + Math.sin(a) * 0.0111, 0.01 + Math.cos(a) * 0.0111, 0.0166, -a) })
    led('decoy', 1, new THREE.CylinderGeometry(0.0026, 0.0026, 0.002, 16).rotateX(Math.PI / 2), this.wheel, () => T(-LAYOUT.pod, -0.0115, 0.0125))
    this.startMat.color.setRGB(0.1, 0.03, 0.01)
    const cap = new THREE.Group(), capBody = new THREE.Mesh(new THREE.CylinderGeometry(0.0158, 0.0162, 0.009, 40).rotateX(Math.PI / 2), mats.gloss), ring = new THREE.Mesh(new THREE.TorusGeometry(0.0128, 0.0011, 8, 48).translate(0, 0, 0.0048), this.startMat)
    capBody.geometry.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(capBody.geometry.attributes.position.count).fill(1), 1))
    const lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 0.018), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: drawTexture(128, 128, (g, w) => { text(g, 'START', w / 2, 52, 30, { weight: 700, color: COLORS.ivory }); g.strokeStyle = COLORS.ivory; g.lineWidth = 5; g.beginPath(); g.arc(w / 2, 90, 13, -0.9, Math.PI + 0.9); g.stroke(); g.beginPath(); g.moveTo(w / 2, 70); g.lineTo(w / 2, 90); g.stroke() }) })); lbl.position.z = 0.0052
    cap.add(capBody, ring, lbl); this.pivots.get('startCap')!.add(cap)
    this.labels(cm)
    // Low ambient line under the alloy blade and along the doors.
    const amb = new THREE.MeshBasicMaterial(); amb.color.setRGB(1.15, 0.5, 0.1); for (const [w, x, y, z, ry] of [[0.82, 0.31, 0.7985, -0.2835, 0], [0.17, -0.64, 0.7985, -0.268, 0], [0.95, -0.7255, 0.803, 0.18, Math.PI / 2], [0.95, 0.7255, 0.803, 0.18, Math.PI / 2]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.0022, 0.0022), amb); m.position.set(x, y, z); m.rotation.y = ry; m.name = 'ambient line'; this.scene.add(m) }
    this.ambient = amb

    // --- Gloves, sleeves and the two-bone arms ---
    const hand = buildHand(0.3), glove = patch(new THREE.MeshStandardMaterial({ color: 0x7a5636, roughness: 0.55 }), { dyn: d, ao: true, headlights: false, pack: lab.pack('leather'), packMode: 'object', packScale: 11, packNormal: 0.5, packRough: 0.4, packAlbedo: 0.8, key: 'glove', pre: `{ vec3 p = vOP * 100.0; float seam = 1.0 - smoothstep( 0.02, 0.05, abs( p.x - 5.15 - 0.12 * p.y * 0.2 ) ); float back = smoothstep( 0.2, 0.8, normalize( vON ).x ); float pad = smoothstep( -0.9, -0.4, p.z ) * ( 1.0 - smoothstep( 1.1, 1.5, p.z ) ) * smoothstep( 3.4, 3.9, p.x ) * smoothstep( -4.2, -3.8, p.y ) * back; diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.012, 0.013, 0.015 ), pad * 0.85 ); nrRough = mix( nrRough, 0.42, pad ); float cuff = smoothstep( -9.8, -10.4, p.y ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.03, 0.028, 0.026 ), ( 1.0 - smoothstep( 0.05, 0.1, abs( p.y + 9.7 + ( p.z - 8.0 ) * 0.25 ) ) ) * 0.8 ); diffuseColor.rgb *= 1.0 - seam * 0.5 * back; nrRough = mix( nrRough, 0.9, cuff * 0.5 ); }` })
    const cloth = patch(new THREE.MeshStandardMaterial({ color: 0x343a44, roughness: 0.86 }), { dyn: d, headlights: false, pack: lab.pack('suede'), packMode: 'object', packScale: 9, packNormal: 0.7, packAlbedo: 0.7, key: 'cloth' })
    for (const side of [-1, 1]) {
      const bones = new Map<string, THREE.Bone>(), list: THREE.Bone[] = [], rest = new Map<string, THREE.Quaternion>()
      for (const b of hand.bones) { const o = new THREE.Bone(); o.name = b.name; const par = hand.bones.find(q => q.name === b.parent); o.position.set((b.at[0] - (par?.at[0] ?? 0)) * 0.01, (b.at[1] - (par?.at[1] ?? 0)) * 0.01, (b.at[2] - (par?.at[2] ?? 0)) * 0.01); if (par) bones.get(par.name)!.add(o); bones.set(b.name, o); list.push(o); rest.set(b.name, o.quaternion.clone()) }
      const mesh = new THREE.SkinnedMesh(hand.geometry, glove); mesh.add(bones.get('hand')!); mesh.frustumCulled = false; mesh.name = side < 0 ? 'left glove' : 'right glove'
      const root = new THREE.Object3D(); root.name = side < 0 ? 'grip left' : 'grip right'; root.position.set(side * (LAYOUT.wheelR + 0.0005), -0.004, 0); root.scale.set(side * 0.93, 0.93, 0.93); root.rotation.z = side * -0.1; root.add(mesh); this.wheel.add(root); root.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(list), mesh.matrixWorld)
      const prof: THREE.Vector2[] = []; for (let i = 0; i <= 40; i++) { const t = i / 40; prof.push(new THREE.Vector2(lerp(0.031, 0.05, smooth(0, 0.8, t)) + Math.sin(t * 46) * 0.0011 + Math.sin(t * 19 + 1) * 0.0016, t)) }
      const sleeve = new THREE.Mesh(new THREE.LatheGeometry(prof, 30), cloth), upper = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.05, 1, 24).translate(0, 0.5, 0), cloth); sleeve.frustumCulled = upper.frustumCulled = false; this.scene.add(sleeve, upper)
      this.hands.push({ root, bones, rest, sleeve, upper, side, press: 0, pull: 0 })
    }

    // --- Wipers sit outside the glass ---
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group(), L = LAYOUT.wiperLen[i], mat = mats.rubber, bar = (w: number, h: number, d2: number, x: number, z: number) => { const q = new THREE.BoxGeometry(w, h, d2, 14, 1, 1).translate(x, 0, z); q.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count).fill(1), 1)); return new THREE.Mesh(q, mat) }
      const arm = bar(L * 0.62, 0.006, 0.009, L * 0.31, 0.012), blade = bar(L - 0.12, 0.007, 0.006, 0.12 + (L - 0.12) / 2, 0.004); g.add(arm, blade); g.name = 'wiper'; g.userData.arms = [arm, blade]; this.scene.add(g); this.wipers.push(g)
    }
    // --- Folding antenna behind the passenger side of the glass ---
    const am = mats.alloy, seg = (r: number, h: number) => { const q = new THREE.CylinderGeometry(r, r, h, 12).translate(0, h / 2, 0); q.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count).fill(1), 1)); return new THREE.Mesh(q, am) }
    this.antenna.position.set(0.44, 0.875, -0.93); const s0 = seg(0.006, 0.1), s1 = seg(0.0044, 0.1), s2 = seg(0.003, 0.1), tip = new THREE.Mesh(new THREE.SphereGeometry(0.005, 14, 10), this.antennaTip); s0.name = 's0'; s1.name = 's1'; s2.name = 's2'; tip.name = 'tip'
    const baseM = seg(0.016, 0.012); this.antenna.add(baseM, s0, s1, s2, tip)
    for (const q of [-1, 1]) { const v = seg(0.0014, 0.075); v.name = 'vane' + q; this.antenna.add(v) }
    this.scene.add(this.antenna)
    // --- Thermal combiner ---
    const cg = new THREE.PlaneGeometry(0.5, 0.24, 24, 1), cp = cg.attributes.position; for (let i = 0; i < cp.count; i++) cp.setZ(i, cp.getX(i) ** 2 * 0.5); cg.computeVertexNormals(); cg.translate(0, 0.12, 0)
    this.combiner = new THREE.Mesh(cg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'varying vec2 u; uniform float k; void main() { vec2 d = min( u, 1.0 - u ) * vec2( 0.5, 0.24 ); float e = min( d.x, d.y ); float edge = 1.0 - smoothstep( 0.0009, 0.002, e ); vec3 c = mix( vec3( 0.05, 0.035, 0.02 ), vec3( 0.95, 0.55, 0.2 ), edge ); gl_FragColor = vec4( c * k, ( 0.1 + edge * 0.75 ) * k ); }' }))
    this.combiner.name = 'thermal combiner'; this.combiner.renderOrder = 60; this.combiner.position.set(-0.3, 0.925, -0.46); this.scene.add(this.combiner)

    // Simple colliders for the garage. Driving never requires them.
    const pick = (id: ControlId, label: string, parent: THREE.Object3D | null, p: readonly number[], r: number) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(p[0], p[1], p[2]); m.name = 'pick ' + id; (parent ?? this.scene).add(m); this.pickables.push({ id, object: m, label }) }
    pick('start', 'Starter', null, LAYOUT.start, 0.03); pick('decoy', 'Echo decoy', this.wheel, [-LAYOUT.pod, 0.01, 0.018], 0.024); pick('pulse', 'Induction pulse', this.wheel, [LAYOUT.pod, 0.01, 0.018], 0.024); pick('shield', 'Directional shield', this.wheel, [0, 0, 0.03], 0.045)
    pick('scanner', 'Signal reader paddle', this.wheel, [0.12, 0.06, -0.03], 0.03); pick('overdrive', 'Overdrive paddle', this.wheel, [-0.12, 0.06, -0.03], 0.03); pick('clearance', 'Borrowed clearance', null, LAYOUT.selector, 0.036); pick('visor', 'Thermal visor rocker', null, [0, 1.23, 0.45], 0.045); pick('wiper', 'Wiper mode', null, [0.02, 0.65, -0.19], 0.02); pick('aero', 'Aero brake mode', null, [0.065, 0.65, -0.19], 0.02); pick('slick', 'Oil slick', null, [0.11, 0.65, -0.19], 0.02)
  }

  /** Ivory backlit legends on fixed panels. */
  private labels(cluster: THREE.Object3D): void {
    const tag = (s: string, x: number, y: number, z: number, h: number, rx: number, parent: THREE.Object3D, color: string = COLORS.ivory) => { const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: drawTexture(256, 64, (g, w, q) => text(g, s, w / 2, q / 2 + 2, 46, { weight: 600, color, spacing: 3, stretch: 'semi-condensed' })) }); m.color.setScalar(0.85); const me = new THREE.Mesh(new THREE.PlaneGeometry(h * 4, h), m); me.position.set(x, y, z); me.rotation.x = rx; parent.add(me) }
    const w = this.wheel
    tag('DECOY', -LAYOUT.pod, -0.0195, 0.0118, 0.0068, 0, w); tag('PULSE', LAYOUT.pod, -0.0155, 0.0118, 0.0068, 0, w)
    ;['WIPE', 'AERO', 'OIL', 'HAZE', 'MIX'].forEach((s, i) => tag(s, 0.02 + i * 0.045, 0.6335, -0.1985, 0.0075, -0.2, this.scene))
    void cluster
  }

  private setLeds(name: string, sig: string, f: (i: number, c: THREE.Color) => void): void {
    const l = this.leds[name]; if (l.sig === sig) return
    l.sig = sig; const c = new THREE.Color()
    for (let i = 0; i < l.n; i++) { c.setRGB(0.014, 0.015, 0.017); f(i, c); l.mesh.setColorAt(i, c) }
    l.mesh.instanceColor!.needsUpdate = true
  }

  update(v: CockpitView): void {
    const { sim, dt } = v, me = sim.player, veh = me.v, sp = this.spring, k = (a: number, b: number, rate: number) => a + (b - a) * damp(rate, dt || 1e-6)
    // Steering column: reduced visible range, eased so the arms never cross.
    this.wheel.quaternion.setFromEuler(new THREE.Euler(LAYOUT.wheelTilt, 0, 0)).multiply(new THREE.Quaternion().setFromAxisAngle(ZAX, -v.steer * 0.92))
    // Switch travel with return springs. The command itself has already fired.
    const lk = !!sim.threat
    sp.guard = k(sp.guard, lk || v.held.decoy > 0 ? 1 : 0, 16); sp.lever = k(sp.lever, v.held.decoy > 0 ? 1 : 0, 34); sp.cap = k(sp.cap, v.held.pulse > 0 ? 1 : 0, 40); sp.sel = k(sp.sel, v.held.clearance > 0 ? 1 : 0, 26)
    sp.padR = k(sp.padR, v.held.scan ? 1 : 0, 24); sp.padL = k(sp.padL, v.held.boost ? 1 : 0, 24); sp.rocker = k(sp.rocker, me.visor.state === 'active' ? 1 : -1, 20); sp.visor = k(sp.visor, me.visor.state === 'active' ? 1 : 0, 7); sp.start = k(sp.start, v.power > 0.02 && v.power < 0.4 ? 1 : 0, 26)
    this.turn('guard', new THREE.Euler(-sp.guard * 2.0, 0, 0)); this.turn('lever', new THREE.Euler(sp.lever * 0.85, 0, 0)); this.turn('paddleR', new THREE.Euler(0, -sp.padR * 0.13, 0)); this.turn('paddleL', new THREE.Euler(0, sp.padL * 0.13, 0)); this.turn('rocker', new THREE.Euler(sp.rocker * 0.12, 0, 0)); this.turn('selector', new THREE.Euler(0, sp.sel * 1.1, 0))
    this.push('pulseCap', 0, 0, -sp.cap * 0.0032); this.push('startCap', 0, 0, -sp.start * 0.003)
    const pulse = 0.5 + 0.5 * Math.sin(v.time * 3.2); this.startMat.color.setRGB(...(v.power > 0.5 ? [0.5, 0.42, 0.3] : [3.4 * (0.25 + 0.75 * pulse), 1.2 * (0.25 + 0.75 * pulse), 0.16]) as [number, number, number])
    this.combiner.visible = sp.visor > 0.01; this.combiner.rotation.x = lerp(1.5, -0.12, sp.visor); (this.combiner.material as THREE.ShaderMaterial).uniforms.k.value = smooth(0.1, 0.8, sp.visor)
    this.unfold(v.antenna, v.time, me)
    // Wipers follow the same angles that clear the water mask.
    for (let i = 0; i < 2; i++) {
      const a = this.glass.angle[i], [px, pw] = LAYOUT.wipers[i], L = LAYOUT.wiperLen[i], o = glassPoint(px, pw, -0.012), e = glassPoint(px + Math.cos(a) * L, pw + Math.sin(a) * L, -0.012), m = glassPoint(px + Math.cos(a) * L * 0.5, pw + Math.sin(a) * L * 0.5, -0.012)
      const x = e.clone().sub(o).normalize(), n = glassPoint(px, pw, -1).sub(glassPoint(px, pw)).normalize(), y = new THREE.Vector3().crossVectors(n, x).normalize(); n.crossVectors(x, y)
      const g = this.wipers[i]; g.position.copy(o); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, n)); const sag = m.sub(o).dot(n)
      for (const b of g.userData.arms as THREE.Mesh[]) { const p = b.geometry.attributes.position; const rest = b.userData.z ??= Float32Array.from({ length: p.count }, (_, q) => p.getZ(q)); for (let q = 0; q < p.count; q++) { const t = clamp(p.getX(q) / L, 0, 1); p.setZ(q, rest[q] + sag * 4 * t * (1 - t)) } p.needsUpdate = true }
    }
    this.arms(v)

    const al = smooth(0.15, 0.6, v.power); this.ambient.color.setRGB(1.15 * al, 0.5 * al, 0.1 * al)
    // Gauges
    const pw = v.power < 1 ? (v.power < 0.5 ? smooth(0.05, 0.42, v.power) : smooth(1, 0.55, v.power)) : 0
    this.power = v.power >= 1 ? k(this.power, sat(veh.throttle * 0.55 * smooth(900, 7000, veh.rpm) + veh.throttle * 0.3 + (veh.boosting ? 0.3 : 0)), 9) : pw
    this.rpmShow = k(this.rpmShow, veh.rpm, 18)
    this.needleMat.color.setRGB(2.6, 1.5, 0.45).multiplyScalar(smooth(0.03, 0.2, v.power))
    this.needle.rotation.z = lerp(2.15, -2.15, clamp(this.power, 0, 1.02))
    this.drawCluster(v); this.drawMap(v); this.drawSelector(v)
    this.lights(v)
  }

  private turn(n: string, e: THREE.Euler): void { const p = this.pivots.get(n)!; p.quaternion.copy(p.userData.rest as THREE.Quaternion).multiply(new THREE.Quaternion().setFromEuler(e)) }
  private push(n: string, x: number, y: number, z: number): void { const p = this.pivots.get(n)!; p.position.copy(p.userData.pos as THREE.Vector3).add(new THREE.Vector3(x, y, z).applyQuaternion(p.userData.rest as THREE.Quaternion)) }

  private unfold(a: number, time: number, me: CarState): void {
    const up = smooth(0, 0.55, a), ext = smooth(0.35, 0.9, a), fan = smooth(0.75, 1, a), g = this.antenna
    g.visible = a > 0.01; g.rotation.set(0, 0, 0)
    const lean = lerp(1.5, 0.06, up); const s0 = g.getObjectByName('s0')!, s1 = g.getObjectByName('s1')!, s2 = g.getObjectByName('s2')!, tip = g.getObjectByName('tip')!, dir = new THREE.Vector3(Math.sin(lean), Math.cos(lean), 0)
    for (const [o, d] of [[s0, 0], [s1, 0.095 * ext], [s2, 0.19 * ext]] as const) { o.position.copy(dir).multiplyScalar(d); o.rotation.z = -lean }
    tip.position.copy(dir).multiplyScalar(0.1 + 0.19 * ext)
    for (const q of [-1, 1]) { const v = g.getObjectByName('vane' + q)!; v.position.copy(dir).multiplyScalar(0.05 + 0.15 * ext); v.rotation.z = -lean + q * fan * 0.95; v.visible = ext > 0.2 }
    const on = me.scanner.state === 'acquiring' ? 0.5 + 0.5 * Math.sin(time * 26) : me.pass ? 1 : 0.35; this.antennaTip.color.setRGB(3.4 * on * fan, 1.6 * on * fan, 0.3 * on * fan)
  }

  /** Hands stay on their grip sockets; elbows are solved from the shoulders with a downward, outward pole. */
  private arms(v: CockpitView): void {
    this.wheel.updateWorldMatrix(true, true)
    const h = v.held, dt = v.dt || 1e-6
    for (const a of this.hands) {
      const left = a.side < 0
      a.press += ((left ? (h.decoy > 0 || h.clearance > 0 || h.slick > 0 ? 1 : 0) : h.pulse > 0 || h.shield > 0 ? 1 : 0) - a.press) * damp(26, dt)
      a.pull += ((left ? h.boost : h.scan) ? 1 - a.pull : -a.pull) * damp(18, dt)
      const idle = Math.sin(v.time * 1.7 + a.side) * 0.02
      // Thumb leaves the rim for its switch, then springs back.
      const T1 = a.bones.get('thumb1')!, T2 = a.bones.get('thumb2')!, I1 = a.bones.get('index1')!, I2 = a.bones.get('index2')!, I3 = a.bones.get('index3')!
      const hub = !left && h.shield > 0 ? 0.35 : 0
      T1.quaternion.setFromEuler(new THREE.Euler(-0.12 * a.press, -0.3 * a.press, (0.42 + hub) * a.press + idle)); T2.quaternion.setFromEuler(new THREE.Euler(0.05 * a.press, -0.12 * a.press, 0.34 * a.press))
      I1.quaternion.setFromEuler(new THREE.Euler(0.16 * a.pull, 0.22 * a.pull, 0.3 * a.pull + idle * 0.5)); I2.quaternion.setFromEuler(new THREE.Euler(0, 0.42 * a.pull, 0)); I3.quaternion.setFromEuler(new THREE.Euler(0, 0.3 * a.pull - 0.05, 0))
      a.root.position.x = a.side * (LAYOUT.wheelR + 0.0005 - a.press * 0.011)
      a.root.rotation.z = a.side * -0.1 + v.steer * 0.16 // Wrist takes part of the rim angle, limiting twist.
      a.root.updateWorldMatrix(false, true)
      const cuff = new THREE.Vector3(0.0705, -0.1, 0.0885).applyMatrix4(a.root.matrixWorld), sh = new THREE.Vector3(...(left ? LAYOUT.shoulderL : LAYOUT.shoulderR))
      const L1 = 0.31, L2 = 0.25, d = sh.clone().sub(cuff), D = clamp(d.length(), 0.12, L1 + L2 - 0.004); d.normalize()
      const x = (D * D + L2 * L2 - L1 * L1) / (2 * D), hgt = Math.sqrt(Math.max(0, L2 * L2 - x * x)), pole = new THREE.Vector3(a.side * 0.55, -1, 0.15); pole.addScaledVector(d, -pole.dot(d)).normalize()
      const elbow = cuff.clone().addScaledVector(d, x).addScaledVector(pole, hgt), dir = elbow.clone().sub(cuff), len = dir.length(); dir.normalize()
      a.sleeve.position.copy(cuff).addScaledVector(dir, -0.018); a.sleeve.quaternion.setFromUnitVectors(YAX, dir); a.sleeve.scale.set(1, len + 0.03, 1)
      const ud = sh.sub(elbow), ul = ud.length(); a.upper.position.copy(elbow); a.upper.quaternion.setFromUnitVectors(YAX, ud.normalize()); a.upper.scale.set(1, ul, 1)
    }
  }

  private lights(v: CockpitView): void {
    const { sim } = v, me = sim.player, t = sim.threat, on = v.power >= 0.6
    // Mirror strip: angle of the threat, filling as impact approaches.
    if (!on) for (const n of Object.keys(this.leds)) this.setLeds(n, 'off', () => undefined)
    else {
      const behind = (i: number) => (i - 12) / 12
      if (t) {
        const p = sat(1 - t.left / t.duration), s = Math.sin(t.bearing), at = clamp(s * 1.05, -1, 1), hot = t.left < 0.55, blink = hot ? (Math.floor(v.time * 12) & 1) : 1, w = lerp(0.1, 0.62, p)
        this.setLeds('bearing', `t${Math.round(at * 12)}|${Math.round(p * 24)}|${hot}|${blink}`, (i, c) => { if (Math.abs(behind(i) - at) < w) hot ? c.setRGB(6 * blink + 0.4, 0.16, 0.08) : c.setRGB(4.2, 1.5, 0.12) })
        const lit = Math.ceil(p * 16)
        for (const [n, sd] of [['pillarL', -1], ['pillarR', 1]] as const) { const mine = Math.abs(at) < 0.25 || Math.sign(at) === sd; this.setLeds(n, `t${mine}|${lit}|${hot}|${blink}`, (i, c) => { if (mine && i < lit) hot ? c.setRGB(6 * blink + 0.4, 0.14, 0.07) : c.setRGB(4.2, 1.5, 0.12) }) }
      } else {
        // Quiet presence: ivory dots for cars close behind.
        const dots = sim.cars.filter(c => c !== me && !c.finished).map(c => { const d = me.v.pos, q = c.v.pos, dx = q.x - d.x, dz = q.z - d.z, f = dx * me.v.fwd.x + dz * me.v.fwd.z, r = dx * me.v.right.x + dz * me.v.right.z; return f < 1 && f > -45 ? Math.round(clamp(r / Math.max(3, -f * 0.5 + 3), -1, 1) * 12) : 99 }).filter(x => x < 99).sort((a, b) => a - b)
        this.setLeds('bearing', 'd' + dots.join(), (i, c) => { if (dots.includes(i - 12)) c.setRGB(1.1, 0.98, 0.74) })
        const link = me.evidence ? 0 : me.scanLink, prog = me.scanner.t / TUNING.devices.scanner.holdTime, tgt = me.scanTarget >= 0 ? sim.cars[me.scanTarget] : null, side = tgt ? Math.sign((tgt.v.pos.x - me.v.pos.x) * me.v.right.x + (tgt.v.pos.z - me.v.pos.z) * me.v.right.z) || 1 : 1
        const aqc = me.scanner.state === 'acquiring', n = Math.round((aqc ? Math.max(prog, 0.06) : link * 0.8) * 16)
        for (const [k, sd] of [['pillarL', -1], ['pillarR', 1]] as const) this.setLeds(k, `s${sd === side}|${n}|${aqc}|${me.scanValid}`, (i, c) => { if (sd === side && i < n) aqc ? c.setRGB(4.2, 1.7, 0.16) : me.scanValid ? c.setRGB(0.5, 2.1, 2.7) : c.setRGB(0.5, 0.46, 0.36) })
      }
      const act = me.shield.state === 'active', cd = me.shield.state === 'cooldown' ? 1 - me.shield.t / me.shield.total : 1, a0 = me.shieldBearing
      this.setLeds('shield', act ? `a${Math.round(a0 * 8)}|${Math.round(me.shield.t * 14)}` : `c${Math.round(cd * 28)}|${me.energy >= 30}`, (i, c) => { const ang = i / 28 * Math.PI * 2; if (act) { let q = Math.abs(ang - a0) % (Math.PI * 2); if (q > Math.PI) q = Math.PI * 2 - q; if (q < 1.08) c.setRGB(1.4, 4.6, 5.6) } else if (i / 28 < cd) me.energy >= 30 && cd >= 1 ? c.setRGB(0.3, 1.25, 1.55) : c.setRGB(0.16, 0.2, 0.22) })
      const heat = Math.round(me.heat * 30), od = me.overdrive.state
      this.setLeds('drive', `${heat}|${od}|${Math.floor(v.time * (od === 'active' ? 24 : 1))}`, (i, c) => { const q = Math.abs(i - 14.5) * 2; if (od === 'active') { if (q < heat + 3) c.setRGB(6, 5.7, 5.1); } else if (od === 'cooldown') { if (q < heat) c.setRGB(2.4, 0.5, 0.1) } else if (q < heat) c.setRGB(1.2, 1.1, 0.95) })
      const pc = me.pulse.state === 'cooldown' ? 1 - me.pulse.t / Math.max(0.1, me.pulse.total) : 1, rdy = me.targetValid && me.targetHold > TUNING.devices.pulse.acquire && me.energy >= 25
      this.setLeds('pulse', `${Math.round(pc * 16)}|${rdy}`, (i, c) => { if (i / 16 < pc) pc < 1 ? c.setRGB(0.18, 0.22, 0.26) : rdy ? c.setRGB(1.2, 4.2, 5.4) : c.setRGB(0.24, 0.62, 0.76) })
      const dc = me.decoy.state === 'ready' && me.energy >= 20; this.setLeds('decoy', `${dc}|${!!t}`, (_i, c) => { dc ? t ? c.setRGB(5, 2, 0.2) : c.setRGB(0.5, 1.7, 2.1) : c.setRGB(0.3, 0.05, 0.03) })
    }
    const w = t ? sat(1 - t.left / t.duration) : 0, s = t ? Math.sin(t.bearing) : 0, sel = [1, s < 0.25 ? 1 : 0, s > -0.25 ? 1 : 0]
    this.mirrorMats.forEach((m, i) => { const q = t ? (0.7 + 2.6 * w) * sel[i] : 0; (m.uniforms.warn.value as THREE.Color).setRGB(q, q * (t && t.left < 0.55 ? 0.06 : 0.38), q * 0.03) })
  }

  private drawCluster(v: CockpitView): void {
    const { sim } = v, me = sim.player, veh = me.v, spd = Math.round(Math.abs(veh.fwdSpeed) * (v.mph ? 2.236936 : 3.6)), p = v.power, hc = v.highContrast
    const show = p < 1 ? Math.round(smooth(0.1, 0.5, p) * 188 * (1 - smooth(0.5, 0.95, p)) + spd * smooth(0.6, 1, p)) : spd
    const st = (d: { state: string; t: number; total: number }) => d.state === 'cooldown' ? Math.ceil((1 - d.t / d.total) * 12) : d.state, scan = me.evidence ? 12 : Math.round(me.scanner.t / 1.5 * 12), rp = Math.round(this.rpmShow / 82)
    const sig = [show, veh.reversing ? 'R' : veh.gear, rp, Math.round(me.energy), v.place, st(me.pulse), st(me.decoy), st(me.shield), st(me.slick), scan, me.scanner.state, me.pass, me.evidence, me.reserved, me.passUse, p < 1 ? Math.round(p * 40) : 1, v.mph, hc, me.pulsed > 0, veh.aero > 0.3, Math.round(me.targetRange / 2), me.target, me.targetValid].join()
    if (sig === this.cluster.sig || v.time - this.cluster.at < 1 / 45) return
    this.cluster.sig = sig; this.cluster.at = v.time
    const g = this.cluster.c, W = 1536, H = 576; g.fillStyle = hc ? '#000' : '#04070a'; g.fillRect(0, 0, W, H); if (p < 0.06) { this.cluster.t.needsUpdate = true; return }
    g.globalAlpha = smooth(0.05, 0.25, p); g.lineCap = 'butt'
    const arc = (x: number, y: number, r: number, a: number, b: number, w: number, c: string) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, a, b); g.stroke() }
    // Left: power dial. A physical needle sits above this scale.
    const px = 248, py = 306, R = 196
    for (let i = 0; i <= 40; i++) { const a = -Math.PI / 2 + lerp(-2.15, 2.15, i / 40), big = i % 8 === 0; g.strokeStyle = i > 32 ? COLORS.amber : big ? COLORS.warm : '#77736a'; g.lineWidth = big ? 6 : 3; g.beginPath(); g.moveTo(px + Math.cos(a) * R, py + Math.sin(a) * R); g.lineTo(px + Math.cos(a) * (R - (big ? 30 : 17)), py + Math.sin(a) * (R - (big ? 30 : 17))); g.stroke(); if (big) text(g, String(i * 2.5), px + Math.cos(a) * (R - 58), py + Math.sin(a) * (R - 58), 32, { weight: 500, color: '#c9c2b2' }) }
    text(g, 'POWER', px, py + 34, 26, { weight: 600, color: '#8d897f', spacing: 3 }); text(g, v.place > 0 && sim.opts.mode === 'race' ? `P${v.place}` : 'TT', px, py + 112, 92, { weight: 700, color: COLORS.warm }); if (sim.opts.mode === 'race') text(g, `OF ${v.count}`, px, py + 172, 26, { color: '#8d897f', spacing: 2 })
    // Center: speed first, readable in a glance.
    text(g, String(show), 768, 262, 300, { weight: 700, color: '#fff6e6', stretch: 'semi-condensed' }); text(g, v.mph ? 'mph' : 'km/h', 768, 420, 44, { weight: 500, color: '#b9b2a3' })
    if (me.target >= 0) { text(g, sim.cars[me.target].name.toUpperCase(), 548, 404, 40, { weight: 700, color: me.targetValid ? COLORS.cyan : '#8b959c', stretch: 'semi-condensed' }); text(g, `${Math.round(me.targetRange / 2) * 2} m`, 548, 446, 34, { weight: 500, color: me.targetValid ? '#d9f7ff' : '#8b959c' }) }
    const gear = veh.reversing ? 'R' : String(veh.gear); text(g, gear, 1032, 418, 82, { weight: 600, color: COLORS.warm })
    const x0 = 486, x1 = 1050, seg = 47; for (let i = 0; i < seg; i++) { const f = i / seg, lit = f < rp / 100; g.fillStyle = lit ? f > 0.9 ? COLORS.red : f > 0.8 ? COLORS.amber : '#f4e9d4' : '#22282d'; const h = 14 + 20 * f * f; g.fillRect(x0 + (x1 - x0) * f, 88 - h, (x1 - x0) / seg - 4, h) }
    // Right: capacitor and equipment.
    const cx = 1288, cy = 250, e = me.energy / 100; arc(cx, cy, 150, Math.PI * 0.75, Math.PI * 2.25, 26, '#12262c'); arc(cx, cy, 150, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * e), 26, me.energy < 20 ? COLORS.amber : COLORS.cyan)
    for (const q of [20, 25, 30]) { const a = Math.PI * (0.75 + 1.5 * q / 100); g.strokeStyle = '#04070a'; g.lineWidth = 5; g.beginPath(); g.moveTo(cx + Math.cos(a) * 134, cy + Math.sin(a) * 134); g.lineTo(cx + Math.cos(a) * 166, cy + Math.sin(a) * 166); g.stroke() }
    text(g, String(Math.round(me.energy)), cx, cy - 4, 104, { weight: 600, color: me.energy < 20 ? COLORS.amber : COLORS.cyan }); text(g, 'CHARGE', cx, cy + 64, 26, { color: '#6fa6b3', spacing: 2 })
    const dev: [string, string | number, boolean][] = [['PULSE', st(me.pulse), me.energy >= 25], ['DECOY', st(me.decoy), me.energy >= 20], ['SHIELD', st(me.shield), me.energy >= 30], ['OIL', st(me.slick), me.energy >= TUNING.devices.slick.cost]]
    dev.forEach(([n, s, ok], i) => { const x = 1080 + i * 108, y = 494, rd = s === 'ready' && ok; g.fillStyle = '#0d161b'; g.fillRect(x, y, 102, 58); if (typeof s === 'number') { g.fillStyle = '#1f4652'; g.fillRect(x, y, 102 * s / 12, 58) } if (s === 'active') { g.fillStyle = COLORS.cyan; g.fillRect(x, y, 102, 58) } if (rd) { g.fillStyle = COLORS.cyan; g.fillRect(x, y + 52, 102, 6) } text(g, n, x + 51, y + 28, 27, { weight: 700, color: s === 'active' ? '#04070a' : rd ? '#e9fbff' : '#59707a', stretch: 'semi-condensed' }) })
    // Evidence and pass are separate states.
    const box = (x: number, w: number, s: string, on: boolean, c: string) => { g.lineWidth = 4; g.strokeStyle = on ? c : '#2b3339'; g.strokeRect(x, 494, w, 56); if (on) { g.globalAlpha *= 0.22; g.fillStyle = c; g.fillRect(x, 494, w, 56); g.globalAlpha = smooth(0.05, 0.25, p) } text(g, s, x + w / 2, 523, 32, { weight: 700, color: on ? '#fff' : '#56626a', stretch: 'semi-condensed' }) }
    if (me.scanner.state === 'acquiring') { g.fillStyle = '#2a1d08'; g.fillRect(486, 494, 278, 56); g.fillStyle = COLORS.amber; g.fillRect(486, 494, 278 * scan / 12, 56); text(g, 'RECORDING', 625, 523, 32, { weight: 700, color: scan > 6 ? '#1a1204' : '#fff' }) } else box(486, 278, me.evidence ? 'RECORDED' : 'NO RECORD', me.evidence, COLORS.amber)
    box(776, 278, me.pass ? 'PASS READY' : me.reserved ? 'EXPRESS SET' : me.passUse ? 'PASS USED' : 'NO PASS', me.pass || me.reserved, COLORS.green)
    if (me.pulsed > 0) { g.fillStyle = 'rgba(255,64,48,.9)'; g.fillRect(560, 446, 416, 40); text(g, 'DRIVE DISRUPTED', 768, 467, 32, { weight: 700, color: '#fff' }) }
    g.globalAlpha = 1; this.cluster.t.needsUpdate = true; this.uploads++
  }

  /** Heading-up route map with rivals, branch state and the previewed junction. */
  private drawMap(v: CockpitView): void {
    if (v.time - this.map.at < 1 / 20) return
    const { sim } = v, me = sim.player, g = this.map.c, W = 640, H = 464, p = v.power
    const q = `${Math.round(me.v.pos.x * 2)}|${Math.round(me.v.pos.z * 2)}|${Math.round(me.v.fwd.x * 200)}|${Math.round(p * 20)}|${me.pass}|${me.reserved}`; if (q === this.map.sig && p >= 1) return
    this.map.sig = q; this.map.at = v.time
    g.fillStyle = '#050a0e'; g.fillRect(0, 0, W, H); if (p < 0.2) { this.map.t.needsUpdate = true; return }
    g.globalAlpha = smooth(0.2, 0.6, p)
    const near = me.progress > ROUTE.railFrom - 760 && me.progress < ROUTE.g1 + 60, sc = near ? 0.46 : 0.62, l = Math.hypot(me.v.fwd.x, me.v.fwd.z) || 1, fx = me.v.fwd.x / l, fz = me.v.fwd.z / l, ox = W * 0.46, oy = H * 0.8
    const X = (x: number, z: number): [number, number] => { const dx = x - me.v.pos.x, dz = z - me.v.pos.z, f = dx * fx + dz * fz, r = dx * -fz + dz * fx; return [ox + r * sc, oy - f * sc] }
    g.strokeStyle = '#0f1c24'; g.lineWidth = 2; for (let r = 120; r < 800; r += 120) { g.beginPath(); g.arc(ox, oy, r * sc, 0, 7); g.stroke() }
    const road = (id: number, w: number, c: string, dash: number[] = []) => { const e = TRACK.edges[id]; g.strokeStyle = c; g.lineWidth = w; g.setLineDash(dash); g.beginPath(); let pen = false; for (let i = 0; i < e.count; i += 9) { const dx = e.x[i] - me.v.pos.x, dz = e.z[i] - me.v.pos.z; if (dx * dx + dz * dz > 1.2e6) { pen = false; continue } const [a, b] = X(e.x[i], e.z[i]); if (pen) g.lineTo(a, b); else g.moveTo(a, b); pen = true } g.stroke(); g.setLineDash([]) }
    g.lineJoin = 'round'; for (const id of [0, 1, 3]) road(id, 17, '#26343e'); road(2, 12, me.reserved || me.pass ? '#0f5b41' : '#26343e'); for (const id of [0, 1, 3]) road(id, 8, '#8fa3b1'); road(2, 6, me.reserved ? '#5dffbd' : me.pass ? '#38c48d' : '#5b6972', me.reserved || me.pass ? [] : [10, 9])
    const taken: number[] = [oy]
    for (const c of sim.cars) { if (c === me || c.finished) continue; const [a, b] = X(c.v.pos.x, c.v.pos.z); if (a < 8 || a > W - 8 || b < 8 || b > H - 8) continue; const hot = sim.threat?.car === c.index; g.fillStyle = hot ? COLORS.red : c.index === me.target ? COLORS.cyan : '#f0e2c4'; g.beginPath(); if (hot) { g.moveTo(a, b - 13); g.lineTo(a + 12, b + 9); g.lineTo(a - 12, b + 9) } else g.arc(a, b, 7.5, 0, 7); g.fill(); if (!hot && taken.some(y => Math.abs(y - b) < 23)) continue; taken.push(b); text(g, c.name.toUpperCase(), a + 15, b, 21, { align: 'left', weight: 600, color: hot ? '#ffb3aa' : '#b7c4cd' }) }
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(ox, oy - 17); g.lineTo(ox + 11, oy + 11); g.lineTo(ox, oy + 5); g.lineTo(ox - 11, oy + 11); g.fill()
    const left = Math.max(0, ROUTE.finish - me.progress), toFork = ROUTE.railFrom - me.progress
    g.fillStyle = 'rgba(5,10,14,.86)'; g.fillRect(0, 0, W, 54); text(g, `${(left / 1000).toFixed(1)} km`, W - 18, 28, 34, { align: 'right', weight: 600, color: '#e8eef2' }); text(g, me.progress < 3730 ? toFork > 900 ? 'HARBOR SPLIT AHEAD' : toFork > 0 ? `SPLIT ${Math.round(toFork / 10) * 10} m` : 'SPLIT' : me.progress < 5350 ? me.v.loc.edge === 2 ? 'EXPRESS' : 'PORT ROAD' : me.progress < 7400 ? 'CABLE BRIDGE' : 'RELAY STATION', 18, 28, 30, { align: 'left', weight: 600, color: near ? COLORS.green : '#9fb2bf', stretch: 'semi-condensed' })
    g.globalAlpha = 1; this.map.t.needsUpdate = true; this.uploads++
  }

  private drawSelector(v: CockpitView): void {
    const me = v.sim.player, a = v.preview, sig = `${a}|${me.pass}|${me.reserved}|${v.power > 0.7}`; if (sig === this.sel.sig) return
    this.sel.sig = sig; const g = this.sel.c, on = v.power > 0.7; g.fillStyle = a === 'defense' ? '#5a0e06' : a === 'express' ? '#0a3d2b' : '#0a0c0e'; g.fillRect(0, 0, 256, 256); if (on) { const c = a === 'none' && !me.reserved ? me.pass ? COLORS.ivory : '#59605f' : '#fff'; const [t1, t2] = a === 'defense' ? ['BREAK', 'LOCK'] : a === 'express' ? ['TAKE', 'EXPRESS'] : me.reserved ? ['EXPRESS', 'SET'] : me.pass ? ['PASS', 'READY'] : ['NO', 'PASS']; text(g, t1, 128, 100, 58, { weight: 700, color: c, stretch: 'semi-condensed' }); text(g, t2, 128, 160, 52, { weight: 700, color: c, stretch: 'semi-condensed' }) }
    this.sel.t.needsUpdate = true; this.uploads++
  }

  /** Combiner corners in car space, for clipping the thermal overlay. */
  combinerCorners(o: THREE.Vector3[]): THREE.Vector3[] { this.combiner.updateWorldMatrix(true, false); [[-0.25, 0], [0.25, 0], [-0.25, 0.24], [0.25, 0.24]].forEach(([x, y], i) => o[i].set(x, y, x * x * 0.5).applyMatrix4(this.combiner.matrixWorld)); return o }
  setHidden(hidden: boolean): void { for (const h of this.hands) h.root.visible = h.sleeve.visible = h.upper.visible = !hidden }
}
const ZAX = new THREE.Vector3(0, 0, 1), YAX = new THREE.Vector3(0, 1, 0)
void FONT
