import * as THREE from 'three'
import { clamp, damp, lerp, nlerpQ, q4, sat, smooth } from '../core/math.ts'
import type { GameEvent } from '../core/events.ts'
import { TUNING } from '../data/tuning.ts'
import { newFrame, ROUTE, TRACK } from '../track/TrackGraph.ts'
import { LINES, LINE_STEP } from '../track/RacingLine.ts'
import type { Simulation } from '../sim/Simulation.ts'
import { SUSP_HARD_Y } from '../sim/Vehicle.ts'
import { CameraRig, type SeatOptions } from './CameraRig.ts'
import { buildCar, type CarParts, loadCars } from './CarModel.ts'
import { Cockpit, type CockpitView } from './Cockpit.ts'
import { Effects, glowTexture } from './Effects.ts'
import { Pipeline, type Quality } from './Pipeline.ts'
import { type DynLight, installChunks, newDynLight, U } from './Shading.ts'
import { loadFonts } from './Text.ts'
import { TextureLab } from './TextureLab.ts'
import { LAYER_FX, LAYER_MAIN, LAYER_ROAD, LAYER_SPRAY, World } from './World.ts'

const V = TUNING.vehicle
export type CameraMode = 'cockpit' | 'orbit' | 'free'
interface Pose { pos: THREE.Vector3; fwd: THREE.Vector3; right: THREE.Vector3; up: THREE.Vector3; vel: THREE.Vector3; sky: number; quat: THREE.Quaternion; m: THREE.Matrix4 }
export interface FrameInput {
  sim: Simulation; alpha: number; dt: number; simDt: number; events: GameEvent[]
  seat: SeatOptions; look: { x: number; y: number; held: boolean; rear: boolean }
  cockpit: Omit<CockpitView, 'sim' | 'dt' | 'preview' | 'time'>; flash: number; softThermal: boolean
}

export class View {
  readonly renderer: THREE.WebGLRenderer
  readonly pipe: Pipeline
  readonly rig = new CameraRig()
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.12, 6000)
  readonly free = { pos: new THREE.Vector3(), yaw: 0, pitch: 0 }
  readonly orbit = { yaw: 2.6, pitch: 0.12, dist: 6.4, fov: 34, target: new THREE.Vector3(0, 0.62, 0) }
  mode: CameraMode = 'cockpit'
  world!: World; cockpit!: Cockpit; fx!: Effects; lab!: TextureLab
  cars: { parts: CarParts; dyn: DynLight; key: string; glow: THREE.Sprite[]; far: boolean }[] = []
  poses: Pose[] = []
  private inner = new THREE.PerspectiveCamera(50, 16 / 9, 0.02, 12)
  private mirrorCam = new THREE.PerspectiveCamera(20, 3.5, 0.1, 900); private reflCam = new THREE.PerspectiveCamera()
  private mirrorDue = [0, 0.02, 0.045]
  private heatMeshes: THREE.Mesh[] = []
  private roster = ''; time = 0; private exposure = 1
  mirrorRenders = [0, 0, 0]
  cssW = 1; cssH = 1; pixelRatio = 1

  constructor(canvas: HTMLCanvasElement, q: Quality) {
    installChunks()
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false })
    this.renderer.autoClear = true; this.renderer.toneMapping = THREE.NoToneMapping; this.renderer.info.autoReset = false
    this.renderer.shadowMap.enabled = q.shadows; this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.pipe = new Pipeline(this.renderer, q)
  }

  async init(report: (s: string, k: number) => void): Promise<void> {
    const breathe = () => new Promise<void>(r => setTimeout(r, 0))
    report('Loading type', 0.05); await loadFonts()
    report('Mixing surfaces', 0.12); await breathe(); this.lab = new TextureLab(this.renderer); for (const n of ['asphalt', 'concrete', 'rock', 'panel', 'corrugated', 'leather', 'suede', 'carbon', 'brushed', 'rubber']) this.lab.pack(n)
    report('Building Glasswater', 0.25); await breathe(); this.world = new World(this.renderer, this.lab)
    report('Trimming the cabin', 0.6); await breathe(); this.cockpit = new Cockpit(this.lab, await loadOcclusion()); this.cockpit.scene.environment = this.world.envSky; this.cockpit.scene.environmentIntensity = 3.4
    this.fx = new Effects(); this.fx.density = this.pipe.quality.particles; this.world.scene.add(this.fx.group); this.fx.attachLanes(this.laneGuide())
    report('Rolling out the field', 0.7); await breathe(); await loadCars(new URL(import.meta.env.BASE_URL + 'assets/cars/', document.baseURI), k => report('Rolling out the field', 0.7 + 0.14 * k)); this.roster = ''
  }

  /** Thin luminous edges of the safe route for the thermal visor. */
  private laneGuide(): THREE.Mesh {
    const pos: number[] = [], idx: number[] = [], f = newFrame(), P = { x: 0, y: 0, z: 0 }
    for (const e of TRACK.edges) for (const side of [-1, 1]) { let prev = -1; for (let s = 0; s <= e.length; s += 6) { TRACK.sample(e.id, s, f); const l = side < 0 ? f.left + 0.95 : f.right - 0.95; const k = pos.length / 3; for (const w of [-0.07, 0.07]) { TRACK.point(e.id, s, l + w, 0.05, P); pos.push(P.x, P.y, P.z) } if (prev >= 0) idx.push(prev, prev + 1, k + 1, prev, k + 1, k); prev = k } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx)
    const m = new THREE.Mesh(g, this.heatMaterial()); m.frustumCulled = false; m.name = 'route edges'; return m
  }
  private heatMaterial(): THREE.Material { return this.fx.heat }

  /** Build car models for the current roster. Geometry and materials are kept across restarts. */
  setSim(sim: Simulation): void {
    const keys = sim.cars.map((c, i) => i === 0 ? 'player' : c.name.toLowerCase()), sig = keys.join()
    if (sig !== this.roster) {
      this.roster = sig
      for (const c of this.cars) c.parts.root.visible = false
      this.cars = keys.map(k => { const old = this.pool.get(k); if (old) return old; const dyn = newDynLight(), parts = buildCar(k, dyn, this.lab); this.world.scene.add(parts.root); const c = { parts, dyn, key: k, glow: this.glows(parts), far: false }; this.pool.set(k, c); for (const g of c.glow) parts.body.add(g); for (const m of parts.heat) { m.material = this.heatMaterial(); m.layers.set(LAYER_MAIN); this.heatMeshes.push(m) } return c })
      for (const c of this.cars) c.parts.root.visible = true
    }
    this.poses = sim.cars.map(() => ({ pos: new THREE.Vector3(), fwd: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3(), vel: new THREE.Vector3(), sky: 1, quat: new THREE.Quaternion(), m: new THREE.Matrix4() }))
    this.pipe.cutMotion(); this.rig.snap()
  }
  private pool = new Map<string, View['cars'][number]>()

  private glows({ lamps: { head: h, tail: t } }: CarParts): THREE.Sprite[] {
    const out: THREE.Sprite[] = []
    for (const [z, x, y, c, w] of [[h.z - 0.08, h.x, h.y, 0xe6efff, 1.5], [h.z - 0.08, -h.x, h.y, 0xe6efff, 1.5], [t.z + 0.08, t.x, t.y, 0xff2412, 0.95], [t.z + 0.08, -t.x, t.y, 0xff2412, 0.95]] as const) { const m = new THREE.SpriteMaterial({ map: glowTexture(), color: c, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }), q = new THREE.Sprite(m); pullForward(m); q.position.set(x, y, z); q.scale.setScalar(w); q.layers.set(LAYER_FX); out.push(q) }
    return out
  }

  resize(w: number, h: number, pr: number, scale: number): void { this.cssW = w; this.cssH = h; this.pixelRatio = pr; this.pipe.resize(w, h, pr, scale) }

  private pose(sim: Simulation, a: number): void {
    const q = q4()
    sim.cars.forEach((c, i) => {
      const p = this.poses[i], v = c.v
      p.pos.set(lerp(v.prevPos.x, v.pos.x, a), lerp(v.prevPos.y, v.pos.y, a), lerp(v.prevPos.z, v.pos.z, a)); nlerpQ(q, v.prevQuat, v.quat, a); p.quat.set(q.x, q.y, q.z, q.w)
      p.right.set(1, 0, 0).applyQuaternion(p.quat); p.up.set(0, 1, 0).applyQuaternion(p.quat); p.fwd.set(0, 0, -1).applyQuaternion(p.quat); p.pos.addScaledVector(p.up, -V.comHeight); p.vel.set(v.vel.x, v.vel.y, v.vel.z)
      p.m.compose(p.pos, p.quat, ONE)
    })
  }

  private updateCars(sim: Simulation, dt: number, simDt: number, inside: boolean): void {
    this.cars.forEach((c, i) => {
      const s = sim.cars[i], v = s.v, p = this.poses[i], P = c.parts
      P.root.matrixAutoUpdate = true; P.root.position.copy(p.pos); P.root.quaternion.copy(p.quat)
      this.world.light(c.dyn, p.pos.x, p.pos.y + 0.8, p.pos.z, v.loc.edge, v.loc.s, s.progress); p.sky = c.dyn.uSkyVis.value
      P.wheels.forEach((w, k) => {
        const q = v.wheels[k]; w.steer.position.y = V.comHeight + SUSP_HARD_Y - q.hub; w.steer.rotation.y = q.angle
        w.spin.rotation.x -= (k % 2 ? 1 : -1) * q.spin * simDt * (k % 2 ? 1 : 1)
        const f = smooth(70, 150, Math.abs(q.spin)); w.blur.opacity = f * 0.92
      })
      const br = v.brake > 0.04 || v.controls.handbrake ? 1 : 0; (P.brakeMat.color as THREE.Color).setRGB(lerp(0.3, 24, br), lerp(0.012, 0.75, br), lerp(0.006, 0.28, br))
      const g = P.ghost; g.value = v.ghost > 0 ? 0.75 * smooth(0, 0.4, v.ghost) : 0
      P.blades.forEach(b => { b.rotation.x = v.aero * 1.05; b.position.y = b.userData.y ??= b.position.y; b.position.y = (b.userData.y as number) + v.aero * 0.05 })
      const dist = i ? p.pos.distanceTo(this.poses[0].pos) : 0
      c.glow.forEach((q, k) => { const front = k < 2, m = q.material; q.visible = i > 0 || !inside; const dx = this.camera.position.x - p.pos.x, dz = this.camera.position.z - p.pos.z, face = (dx * p.fwd.x + dz * p.fwd.z) / (Math.hypot(dx, dz) || 1) * (front ? 1 : -1), see = smooth(0.05, 0.75, face), sc = 1 + dist * 0.012, eye = smooth(3, 18, Math.hypot(dx, dz)); q.scale.setScalar((front ? lerp(0.75, 1.3, eye) : 0.55 + br * 0.55) * sc); m.opacity = see * (front ? lerp(0.13, 0.42, eye) : 0.13 + br * 0.36) * (v.ghost > 0 ? 0.4 : 1) })
      const eye = this.camera.position.distanceTo(p.pos); c.far = i > 0 && eye > this.pipe.quality.nearCars * (c.far ? 0.9 : 1); P.show(i === 0 && inside, c.far)
      U.uCarPos.value[i].set(p.pos.x, p.pos.y, p.pos.z, v.ghost > 0 ? 0.35 : 1); const l = Math.hypot(p.fwd.x, p.fwd.z) || 1; U.uCarDir.value[i].set(p.fwd.x / l, 0.18 + br * 1.25, p.fwd.z / l, 1)
    })
    for (let i = this.cars.length; i < 6; i++) U.uCarPos.value[i].set(0, -999, 0, 0)
    void dt
  }

  frame(o: FrameInput): void {
    const { sim, dt, simDt } = o, r = this.renderer, T = this.pipe.timer, inside = this.mode === 'cockpit'
    r.info.reset(); this.time += simDt; U.uTime.value = this.time
    this.pose(sim, o.alpha); this.updateCars(sim, dt, simDt, inside)
    const me = sim.player, p0 = this.poses[0], aspect = this.pipe.w / this.pipe.h
    // Camera
    this.rig.update(dt, me.v, o.look, o.seat, aspect)
    const cam = this.camera
    if (inside) { cam.fov = this.rig.fov; cam.position.copy(this.rig.offset).applyMatrix4(p0.m); cam.quaternion.copy(p0.quat).multiply(this.rig.quat); cam.near = 0.12 }
    else if (this.mode === 'orbit') { const q = this.orbit, t = q.target.clone().applyMatrix4(p0.m), base = Math.atan2(-p0.fwd.x, -p0.fwd.z) + q.yaw; cam.fov = q.fov; cam.position.set(t.x + Math.sin(base) * Math.cos(q.pitch) * q.dist, t.y + Math.sin(q.pitch) * q.dist, t.z + Math.cos(base) * Math.cos(q.pitch) * q.dist); cam.lookAt(t) }
    else { cam.fov = 60; cam.position.copy(this.free.pos); cam.quaternion.setFromEuler(new THREE.Euler(this.free.pitch, this.free.yaw, 0, 'YXZ')) }
    cam.aspect = aspect; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); cam.layers.enableAll()
    const camSky = this.mode === 'free' ? 1 : p0.sky; U.uCamSky.value += (camSky - U.uCamSky.value) * (dt > 0 ? damp(6, dt) : 1)
    this.exposure += (lerp(1.02, 1.12, U.uCamSky.value) - this.exposure) * (dt > 0 ? damp(1.6, dt) : 1); this.pipe.exposure = this.exposure
    U.uHeadPos.value.set(0, 0.6, -2.2).applyMatrix4(p0.m); U.uHeadDir.value.copy(p0.fwd).addScaledVector(p0.up, -0.028).normalize(); U.uHeadRight.value.copy(p0.right); U.uHeadUp.value.crossVectors(U.uHeadRight.value, U.uHeadDir.value).normalize(); U.uHeadPower.value = o.cockpit.power > 0.4 ? 7.5 * smooth(0.4, 0.8, o.cockpit.power) : 0
    const rain = this.rainAt(me.progress); U.uRain.value = rain
    this.world.update(sim, cam.position, me.progress, simDt, this.time)
    this.fx.events(o.events); this.fx.update(simDt, sim, this.poses, cam, inside || this.mode === 'orbit' ? p0.vel : ZERO, rain, !inside)

    // Cabin animation, water and thermal clip happen before any pass samples them.
    if (inside) this.updateCockpit(o, rain)

    // --- Wet reflection of the scene about the local road plane ---
    const all = 1e5, near = this.mode === 'free' ? all : 900, back = this.mode === 'free' ? all : inside ? 120 : 420
    if (this.pipe.quality.reflection > 0) { T.begin('reflection'); this.reflection(sim, cam, near, back); T.end() }
    if (inside && this.pipe.quality.mirrors) this.mirrors(sim, dt)
    // --- World ---
    this.world.cull(me.progress, me.v.loc.edge, near, back)
    if (this.mode === 'free') for (const c of this.world.chunks) c.object.visible = true
    T.begin('world'); U.uReflOn.value = this.pipe.quality.reflection > 0 ? 1 : 0
    r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = this.pipe.quality.shadows && p0.sky > 0.02
    r.setRenderTarget(this.pipe.world); r.render(this.world.scene, cam); T.end()
    // --- Backdrop, cabin and glass at native resolution ---
    T.begin('cockpit'); this.pipe.setMotion(cam, inside ? 0.55 : 0)
    this.pipe.fs.draw(r, this.pipe.backdrop, this.pipe.back)
    this.cockpit.back.value = this.pipe.back.texture
    if (inside) { r.setRenderTarget(this.pipe.comp); r.render(this.cockpit.scene, this.inner) } else { this.pipe.backdrop.uniforms.blur.value = 0; this.pipe.fs.draw(r, this.pipe.backdrop, this.pipe.comp) }
    T.end()
    this.pipe.finish(o.flash)
    T.poll()
  }

  rainAt(p: number): number { const z = TUNING.weather.zones; let v = 0; for (const q of z) v += q.rain * smooth(q.from - 10, q.from + 10, p) * (1 - smooth(q.to - 10, q.to + 10, p)); return sat(v * U.uCamSky.value) }

  private updateCockpit(o: FrameInput, rain: number): void {
    const { sim, simDt } = o, me = sim.player, p = this.poses[0], c = this.cockpit, d = c.dyn, r = this.renderer
    this.world.light(d, p.pos.x + p.right.x * -0.3 + p.up.x, p.pos.y + 1, p.pos.z + p.right.z * -0.3, me.v.loc.edge, me.v.loc.s, me.progress)
    // The cabin is drawn in car space for precision, so its lights move into that frame.
    const inv = p.quat.clone().invert(), im = p.m.clone().invert(), v = new THREE.Vector3()
    d.uEnvRot.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(p.quat)); d.uTunT.value.applyQuaternion(inv); d.uTunR.value.applyQuaternion(inv)
    for (const l of d.uLampPos.value) { v.set(l.x, l.y, l.z).applyMatrix4(im); l.set(v.x, v.y, v.z, 1) }
    this.inner.fov = this.camera.fov; this.inner.aspect = this.camera.aspect; this.inner.position.copy(this.rig.offset); this.inner.quaternion.copy(this.rig.quat); this.inner.updateProjectionMatrix(); this.inner.updateMatrixWorld(true)
    c.glass.update(r, simDt, rain, me.v.speed, new THREE.Vector2(this.pipe.w, this.pipe.h), this.pipe.timer)
    ;(c.glass.uniforms.uGlare.value as THREE.Color).setRGB(lerp(0.02, 0.028, d.uSkyVis.value), lerp(0.01, 0.036, d.uSkyVis.value), lerp(0.003, 0.046, d.uSkyVis.value))
    c.update({ ...o.cockpit, sim, dt: simDt, preview: sim.equipment.clearanceAction(me), time: this.time })
    this.pipe.mirrors.forEach((m, i) => { c.mirrorMats[i].uniforms.t.value = m.texture; c.mirrorMats[i].uniforms.gain.value = i === 0 || this.pipe.quality.mirrors === 3 ? o.cockpit.power > 0.4 ? 1 : 0.6 : 0.05 })
    const h = this.fx.heat.uniforms, on = c.combiner.visible; h.k.value = on ? (c.combiner.material as THREE.ShaderMaterial).uniforms.k.value : 0; h.soft.value = o.softThermal ? 1 : 0; h.res.value.set(this.pipe.w * this.pipe.scale, this.pipe.h * this.pipe.scale)
    for (const m of this.heatMeshes) m.visible = on
    if (on) c.combinerCorners(this.corners).forEach((q, i) => { q.project(this.inner); (h.quad.value as THREE.Vector2[])[i].set(q.x, q.y) })
  }
  private corners = [0, 1, 2, 3].map(() => new THREE.Vector3())

  private reflection(sim: Simulation, cam: THREE.PerspectiveCamera, ahead: number, behind: number): void {
    const me = sim.player, l = { edge: me.v.loc.edge, s: me.v.loc.s }
    TRACK.walk(l, 14, me.v.loc.edge === 2 || me.reserved ? 'up' : 'low'); TRACK.sample(l.edge, l.s, F)
    const n = new THREE.Vector3(F.u.x, F.u.y, F.u.z), pt = new THREE.Vector3(F.pos.x, F.pos.y, F.pos.z), d = -n.dot(pt); U.uReflPlane.value.set(n.x, n.y, n.z, d)
    const c = this.reflCam, h = n.dot(cam.position) + d; if (h < 0.02) { U.uReflOn.value = 0; return }
    c.copy(cam, false); c.layers.disableAll(); c.layers.enable(0); c.layers.enable(LAYER_FX)
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion)
    c.position.copy(cam.position).addScaledVector(n, -2 * h); const tgt = c.position.clone().add(fwd.reflect(n)); c.up.copy(up.reflect(n)); c.lookAt(tgt); c.updateMatrixWorld(true)
    // Mirror cameras are flipped horizontally; the projective lookup undoes it through the same matrix.
    U.uReflMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse)
    // Oblique near plane keeps geometry below the road out of the reflection.
    const pl = new THREE.Plane(n.clone(), d + 0.03).applyMatrix4(c.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), pm = c.projectionMatrix, q = new THREE.Vector4((Math.sign(cp.x) + pm.elements[8]) / pm.elements[0], (Math.sign(cp.y) + pm.elements[9]) / pm.elements[5], -1, (1 + pm.elements[10]) / pm.elements[14]); cp.multiplyScalar(2 / cp.dot(q)); pm.elements[2] = cp.x; pm.elements[6] = cp.y; pm.elements[10] = cp.z + 1; pm.elements[14] = cp.w
    c.projectionMatrixInverse.copy(pm).invert()
    this.world.cull(me.progress, me.v.loc.edge, Math.min(ahead, 420), Math.min(behind, 60)); U.uReflOn.value = 0
    this.renderer.shadowMap.autoUpdate = false; this.renderer.shadowMap.needsUpdate = false
    this.renderer.setRenderTarget(this.pipe.refl); this.renderer.render(this.world.scene, c)
  }

  /** Rear views: center at 30 Hz or better, sides staggered at 15-20 Hz, faster during a close pass. */
  private mirrors(sim: Simulation, dt: number): void {
    const me = sim.player, close = sim.cars.some(c => c !== me && Math.abs(c.progress - me.progress) < 14 && c.v.loc.edge === me.v.loc.edge)
    for (let i = 0; i < 3; i++) this.mirrorDue[i] -= dt
    // The most overdue view renders, so a busy center mirror cannot starve the sides.
    const all = this.pipe.quality.mirrors === 3, rate = [close ? 1 / 60 : 1 / 30, close ? 1 / 30 : 1 / 18, close ? 1 / 30 : 1 / 18]
    let which = -1, worst = 0
    for (let i = 0; i < (all ? 3 : 1); i++) { const over = (0.001 - this.mirrorDue[i]) / rate[i]; if (over > worst) { worst = over; which = i } }
    if (which < 0) return
    this.mirrorDue[which] = Math.max(-rate[which], this.mirrorDue[which]) + rate[which]
    this.mirrorRenders[which]++
    const c = this.mirrorCam, p = this.poses[0], L = which === 0 ? { x: 0, y: 1.085, z: 0.85, yaw: Math.PI, pitch: -0.028, h: 47 } : { x: which === 1 ? -0.98 : 0.98, y: 0.96, z: -0.2, yaw: Math.PI + (which === 1 ? -0.13 : 0.13), pitch: -0.03, h: 40 }
    const rt = this.pipe.mirrors[which]; c.aspect = rt.width / rt.height; c.fov = 2 * Math.atan(Math.tan(L.h * Math.PI / 360) / c.aspect) * 180 / Math.PI
    c.position.set(L.x, L.y, L.z).applyMatrix4(p.m); c.quaternion.copy(p.quat).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(L.pitch, L.yaw, 0, 'YXZ'))); c.updateProjectionMatrix(); c.updateMatrixWorld(true)
    c.layers.disableAll(); for (const k of [0, LAYER_ROAD, LAYER_FX, LAYER_SPRAY]) c.layers.enable(k)
    this.pipe.timer.begin('mirrors'); U.uReflOn.value = 0
    this.world.cull(me.progress, me.v.loc.edge, 12, 380); this.renderer.shadowMap.autoUpdate = false; this.renderer.shadowMap.needsUpdate = false
    this.renderer.setRenderTarget(rt); this.renderer.render(this.world.scene, c); this.pipe.timer.end()
  }

  /** Compile every program and touch every sector once, so the race never stalls on first sight. */
  async prewarm(o: FrameInput): Promise<void> {
    const vis = this.world.chunks.map(c => c.object.visible); for (const c of this.world.chunks) c.object.visible = true
    this.cockpit.combiner.visible = true; for (const m of this.heatMeshes) m.visible = true
    await this.renderer.compileAsync(this.world.scene, this.camera); await this.renderer.compileAsync(this.cockpit.scene, this.inner)
    const pos = this.camera.clone(); this.renderer.setRenderTarget(this.pipe.mirrors[0]); const fc = this.world.chunks.flatMap(c => { const l: THREE.Object3D[] = []; c.object.traverse(q => { if (q.frustumCulled) { q.frustumCulled = false; l.push(q) } }); return l }); this.renderer.render(this.world.scene, pos); fc.forEach(q => { q.frustumCulled = true })
    this.world.chunks.forEach((c, i) => { c.object.visible = vis[i] }); this.frame(o); this.pipe.cutMotion()
  }
  get exposureNow(): number { return this.exposure }
}
/** Tests a glow as if it stood closer, so the bodywork around its own lamp cannot cut into it. */
function pullForward(m: THREE.SpriteMaterial): void { m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;', 'gl_Position = projectionMatrix * mvPosition; { vec4 q = projectionMatrix * vec4( mvPosition.xy, min( mvPosition.z + 0.75, - 0.2 ), 1.0 ); gl_Position.z = q.z / q.w * gl_Position.w; }') }; m.customProgramCacheKey = () => 'glow forward' }
const ONE = new THREE.Vector3(1, 1, 1), ZERO = new THREE.Vector3(), F = newFrame()
void LINES; void LINE_STEP; void ROUTE; void clamp

async function loadOcclusion(): Promise<Record<string, Uint8Array> | null> {
  try {
    const base = new URL(import.meta.env.BASE_URL + 'assets/', document.baseURI), idx = await fetch(new URL('cockpit-ao.json', base)), bin = await fetch(new URL('cockpit-ao.bin', base)); if (!idx.ok || !bin.ok) return null
    const list = await idx.json() as [string, number][], data = new Uint8Array(await bin.arrayBuffer()), out: Record<string, Uint8Array> = {}; let at = 0
    for (const [k, n] of list) { out[k] = data.subarray(at, at + n); at += n } return out
  } catch { return null }
}
