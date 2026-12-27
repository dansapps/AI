import * as THREE from 'three'
import { clamp, smooth, v3 } from '../core/math.ts'
import { type EdgeId, newFrame, ROUTE, TRACK } from '../track/TrackGraph.ts'
import type { Simulation } from '../sim/Simulation.ts'
import { type Lamp, LAMP_LIST, nearestLamps } from './Lamps.ts'
import { buildBarriers, buildRoad, buildTunnel, type Chunk, ClearanceRail, roadMaterial } from './Road.ts'
import { groundAt, makeHalos, makeMaterials, Scenery, type SceneryMats } from './Scenery.ts'
import { type DynLight, installChunks, LAMPS, TUNNEL_BOX, U } from './Shading.ts'
import { makeSea, makeSky } from './Sky.ts'
import type { TextureLab } from './TextureLab.ts'

/** Reflection pass skips the road itself. */
export const LAYER_ROAD = 1, LAYER_FX = 2, LAYER_SPRAY = 3, LAYER_MAIN = 4

const f = newFrame()

export class World {
  readonly scene = new THREE.Scene()
  readonly mats: SceneryMats
  readonly chunks: Chunk[] = []
  readonly rail: ClearanceRail
  readonly scenery: Scenery
  readonly sun: THREE.DirectionalLight
  readonly sky: THREE.Mesh; readonly sea: THREE.Mesh; readonly halos: THREE.Mesh
  envSky!: THREE.Texture
  private lampBuf: Lamp[] = []

  constructor(renderer: THREE.WebGLRenderer, lab: TextureLab) {
    installChunks()
    this.scene.fog = new THREE.FogExp2(0x000000, 0.001) // Enables the authored fog chunks.
    this.mats = makeMaterials(lab)
    this.sky = makeSky(); this.sea = makeSea(lab.waves()); this.scene.add(this.sky, this.sea)
    const road = buildRoad(roadMaterial(lab)); road.forEach(c => c.object.layers.set(LAYER_ROAD))
    this.chunks.push(...road, ...buildBarriers(this.mats, groundAt), ...buildTunnel(this.mats))
    this.scenery = new Scenery(this.mats); this.chunks.push(...this.scenery.chunks); this.scene.add(this.scenery.always)
    for (const c of this.chunks) { this.scene.add(c.object); c.object.updateMatrixWorld(true); c.object.traverse(o => { o.matrixAutoUpdate = false }) }
    this.rail = new ClearanceRail(this.mats.steel); this.scene.add(this.rail.group)
    const tunnelHalos = LAMP_LIST.filter(l => l.kind === 'tunnel').map(l => ({ x: l.x, y: l.y - 0.1, z: l.z, r: 1.1, g: 0.5, b: 0.1, size: 1.7 }))
    this.halos = makeHalos([...this.scenery.halos, ...tunnelHalos]); this.halos.layers.set(LAYER_FX); this.scene.add(this.halos)
    // One low key light from the horizon break, with a tight shadow window that follows the car.
    this.sun = new THREE.DirectionalLight(new THREE.Color(1, 0.6, 0.34), 1.5)
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.05
    const c = this.sun.shadow.camera; c.left = c.bottom = -48; c.right = c.top = 48; c.near = 1; c.far = 260
    this.scene.add(this.sun, this.sun.target)
    this.captureProbes(renderer)
  }

  /** Three prefiltered probes: open road, tunnel fixtures and bridge. */
  private captureProbes(renderer: THREE.WebGLRenderer): void {
    const pm = new THREE.PMREMGenerator(renderer)
    const open = (extra: THREE.Object3D[]): THREE.Texture => {
      const s = new THREE.Scene(), sky = makeSky(); s.add(sky)
      const g = new THREE.Mesh(new THREE.CircleGeometry(60, 40), new THREE.MeshBasicMaterial()); (g.material as THREE.MeshBasicMaterial).color.setRGB(0.035, 0.04, 0.047); g.rotation.x = -Math.PI / 2; g.position.y = -1.4; s.add(g, ...extra)
      return pm.fromScene(s, 0.01, 0.1, 2000).texture
    }
    const panel = (x: number, y: number, z: number, w: number, d: number, r: number, gr: number, b: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), new THREE.MeshBasicMaterial()); (m.material as THREE.MeshBasicMaterial).color.setRGB(r, gr, b); m.position.set(x, y, z); return m }
    this.envSky = open([]); this.scene.environment = this.envSky
    const cold: THREE.Object3D[] = []; for (let i = -4; i <= 4; i++) cold.push(panel(i & 1 ? 6.4 : -6.4, 8, i * 16, 0.8, 0.35, 34, 41, 48))
    U.uEnvBridge.value = open(cold) as THREE.CubeTexture
    const s = new THREE.Scene(), H = TUNNEL_BOX.height, W = TUNNEL_BOX.half, y0 = -TUNNEL_BOX.probe
    const box = new THREE.Mesh(new THREE.BoxGeometry(W * 2, H, 480), [0.13, 0.13, 0.05, 0.05, 0.02, 0.02].map((k, i) => { const m = new THREE.MeshBasicMaterial({ side: THREE.BackSide }); m.color.setRGB(k * (i === 3 ? 0.6 : 1), k * 0.44, k * 0.12); return m })); box.position.y = y0 + H / 2; s.add(box)
    for (let i = -9; i <= 9; i++) for (const x of [-3.1, 3.1]) s.add(panel(x, y0 + 5.62, i * TUNNEL_BOX.spacing, 0.5, 4.2, 26, 11.5, 2))
    U.uEnvTunnel.value = pm.fromScene(s, 0.005, 0.1, 400).texture as THREE.CubeTexture
    pm.dispose()
  }

  /** Visibility by race distance. Tunnels and the split hide what cannot be seen from the car. */
  cull(p: number, edge: EdgeId, ahead: number, behind: number): void {
    let lo = p - behind, hi = p + ahead
    const inside = p > ROUTE.tunnelIn + 40 && p < ROUTE.tunnelOut - 30
    if (inside) { if (p < 3180) hi = Math.min(hi, p + 420); if (p > 2420) lo = Math.max(lo, 2160) }
    const at = (a: number, b: number) => b >= lo && a <= hi
    for (const c of this.chunks) {
      let v = at(c.p0, c.p1)
      if (v && inside && (c.p1 < ROUTE.tunnelIn - 8 || c.p0 > ROUTE.tunnelOut + 8)) v = p > 3180 ? c.p0 > ROUTE.tunnelOut : p < 2420 && c.p1 < ROUTE.tunnelIn
      if (v && inside && /hill|terrain|halls|city|ridge/.test(c.object.name) && p > 2300 && p < 3300) v = false
      c.object.visible = v
    }
    const deep = p > 2300 && p < 3300
    this.sea.visible = this.sky.visible = this.scenery.always.visible = !deep
    this.rail.group.visible = p > 3000 && p < 4000
    void edge
  }

  update(sim: Simulation, camPos: THREE.Vector3, p: number, dt: number, time: number): void {
    const pl = sim.player
    this.rail.update(dt, pl.reserved, time)
    this.scenery.update((q, t) => sim.gust(q, t), sim.time)
    this.sea.position.x = Math.round(camPos.x / 200) * 200; this.sea.position.z = Math.round(camPos.z / 200) * 200
    this.sun.target.position.copy(camPos); this.sun.position.set(camPos.x + U.uWarmDir.value.x * 120, camPos.y + 34, camPos.z + U.uWarmDir.value.z * 120)
    this.sun.visible = true
    void p
  }

  /** Probe weights, tunnel frame and the strongest nearby lamps for one moving object. */
  light(d: DynLight, x: number, y: number, z: number, edge: EdgeId, s: number, p: number): void {
    TRACK.sample(edge, s, f)
    d.uSkyVis.value = 1 - f.cover
    d.uBridge.value = edge === 3 ? smooth(ROUTE.bridgeIn - 60, ROUTE.bridgeIn + 60, p) * (1 - smooth(ROUTE.bridgeOut - 40, ROUTE.bridgeOut + 60, p)) + smooth(8100, 8200, p) : 0
    d.uTunT.value.set(f.t.x, f.t.y, f.t.z); d.uTunR.value.set(f.r.x, f.r.y, f.r.z)
    const lat = (x - f.pos.x) * f.r.x + (z - f.pos.z) * f.r.z, h = (x - f.pos.x) * f.u.x + (y - f.pos.y) * f.u.y + (z - f.pos.z) * f.u.z
    const sp = TUNNEL_BOX.spacing, ph = p - 2160
    d.uTunP.value.set(clamp(lat, -6.6, 6.6), clamp(h, 0.2, 5), ph - Math.round(ph / sp) * sp)
    const n = nearestLamps(x, y, z, p, edge, LAMPS, this.lampBuf)
    for (let i = 0; i < LAMPS; i++) {
      const l = i < n ? this.lampBuf[i] : null, pos = d.uLampPos.value[i], col = d.uLampCol.value[i]
      if (!l) { col.setRGB(0, 0, 0); continue }
      pos.set(l.x, l.y, l.z, 1)
      const w = l.i / ((l.x - x) ** 2 + (l.y - y) ** 2 + (l.z - z) ** 2 + 2), last = n === LAMPS && this.lampBuf[LAMPS - 1] ? this.lampBuf[LAMPS - 1] : null
      // Fade the weakest slot so swaps are never visible.
      const wl = last ? last.i / ((last.x - x) ** 2 + (last.y - y) ** 2 + (last.z - z) ** 2 + 2) : 0
      const k = l.i * smooth(wl, wl * 1.6 + 0.05, w)
      col.setRGB(l.r * k, l.g * k, l.b * k)
    }
  }
}
void v3
