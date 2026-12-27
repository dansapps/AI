import * as T from 'three'
import { helicopter } from './model'
import { airfield } from './field'
import { G } from './engine/air'
import { hours, type Hour } from './engine/sky'
import type { Stage } from './engine/stage'
import { group, mesh, texture, V } from './shapes'
import { type State } from './physics'
import type { Provider } from './scenery'
import { practiceLake, type Land } from './land'
import { limit } from './aircraft'
export const times = ['morning', 'noon', 'golden', 'dusk', 'storm', 'night']
// The civil helicopter and its landscapes, on the shared stage
export function createView(stage: Stage) {
  const { scene, camera } = stage,
    local = group(scene),
    heli = helicopter(scene)
  local.visible = heli.body.visible = false
  const field = airfield(local)
  let lake: Awaited<ReturnType<typeof practiceLake>> | undefined
  const woods = new Map<Provider, ReturnType<Stage['forest']['plant']>>()
  // Contact darkening stays legible even on Low
  const { ctx, map } = texture(512, 512)
  ctx.translate(256, 256)
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 245)
  grad.addColorStop(0, '#030e1aab')
  grad.addColorStop(0.48, '#030e1a75')
  grad.addColorStop(1, '#030e1a00')
  ctx.fillStyle = grad
  ctx.fillRect(-256, -256, 512, 512)
  const shade = mesh(
    scene,
    new T.PlaneGeometry(4.8, 6.9).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  )
  shade.castShadow = false
  shade.visible = false
  const pos = new V(),
    behind = new V(),
    target = new V(),
    look = new T.Quaternion(),
    euler = new T.Euler(),
    chase = new V(),
    targetQ = new T.Quaternion()
  const config = { yaw: 0, pitch: 0, distance: 12, fov: 63, mode: 0, reduce: false, reset: true }
  let now: Provider | undefined,
    seen: Provider | undefined
  // Gets a landscape ready the first time it is flown over
  async function prepare(g: Provider, isLake: boolean) {
    if (isLake) lake ??= await practiceLake(stage, local)
    else if (g.wood && !woods.has(g)) woods.set(g, stage.forest.plant(g.root, 4992, 13, g.wood, g.height, g.leaf, 0, 0, 0.92))
  }
  function light(i: number, g: Provider, isLake: boolean) {
    const h = hours[times[i]] ?? hours.golden,
      // the sun of the golden hour stands where the first flight looks
      from = h === hours.golden ? (isLake ? 342 : g.waterMap ? 14 : h.from) : h.from
    const mood: Hour = { ...h, from }
    // the survey is flat and ends after ten kilometres: thicker air
    if (g.waterMap) Object.assign(mood, { haze: h.haze * 3.2, mist: h.mist * 0.25 })
    G.uShadeBox.value.w = 0
    stage.hour(mood)
    const u = stage.water.u
    if (isLake) lake?.enter()
    else if ('enter' in g) (g as Land).enter(stage)
    else {
      u.uMode.value = 1
      u.uLevel.value = 116.15
      u.uMask.value = g.waterMap ?? null
      u.uDepthBox.value.set(-5000, -5000, 1 / 10000, 0)
      stage.water.plane.visible = !!g.waterMap
    }
  }
  function show(g: Provider | undefined) {
    if (seen) seen.root.visible = false
    seen = g
    if (g) g.root.visible = true
    heli.body.visible = !!g
    if (!g) shade.visible = false
  }
  function render(s: State, g: Provider, prev: T.Vector3, prevQ: T.Quaternion, a: number, t: number) {
    now = g
    const { mode, yaw, pitch, distance } = config
    const body = heli.body
    pos.lerpVectors(prev, s.p, a)
    body.position.copy(pos)
    body.quaternion.slerpQuaternions(prevQ, s.q, a)
    const wash = limit(1 - s.agl / 14, 0, 1) * limit(s.thrust / 12000, 0, 1)
    shade.visible = s.agl < 8 && !g.water(pos.x, pos.z)
    if (shade.visible) {
      const h = g.height(pos.x, pos.z)
      shade.position.set(pos.x, h + 0.039, pos.z)
      shade.quaternion.setFromUnitVectors(
        new V(0, 1, 0),
        new V(g.height(pos.x - 0.5, pos.z) - g.height(pos.x + 0.5, pos.z), 1, g.height(pos.x, pos.z - 0.5) - g.height(pos.x, pos.z + 0.5)).normalize(),
      )
      shade.rotateY(s.e.y)
      shade.material.opacity = limit((7 - s.agl) / 5.8, 0, 1)
    }
    if (local.visible) field(s, wash)
    heli.update(s, mode)
    camera.near = mode === 0 ? 0.13 : 0.44
    camera.far = 40000
    camera.fov = config.fov
    if (mode < 2) {
      camera.position.set(0.294, 0.341, -0.452).applyQuaternion(body.quaternion).add(pos)
      look.setFromEuler(euler.set(pitch - (mode === 0 ? 0.21 : 0.055), yaw, 0, 'YXZ'))
      if (config.reset || config.reduce) camera.quaternion.copy(body.quaternion).multiply(look)
      else camera.quaternion.slerp(targetQ.copy(body.quaternion).multiply(look), 1 - Math.exp(-26 * t))
    } else {
      camera.fov = mode === 2 ? 54 : 46
      const angle = yaw + (mode === 3 ? 1.12 : 0) + s.e.y,
        h = 0.218 - pitch
      behind.set(Math.sin(angle) * Math.cos(h), Math.sin(h), Math.cos(angle) * Math.cos(h)).multiplyScalar(distance)
      if (config.reset || config.reduce) chase.copy(behind)
      else chase.lerp(behind, 1 - Math.exp(-5 * t))
      camera.position.copy(pos).add(chase)
      camera.position.y = Math.max(camera.position.y, g.height(camera.position.x, camera.position.z) + 0.32)
      target.set(0, mode === 3 ? 0 : -0.24, mode === 3 ? 1 : -2.4).applyQuaternion(body.quaternion).add(pos)
      camera.lookAt(target)
    }
    if (config.reset) stage.post.cut()
    config.reset = false
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    G.uWash.value.set(pos.x, pos.y, pos.z, wash)
    stage.cfg.keep = mode < 2 ? 3 : distance + 9
    stage.post.heat[0].w = 0
    if (local.visible) lake?.frame()
    else if ('frame' in g) (g as Land).frame(stage)
    else woods.get(g)?.update(stage.cfg.quality)
  }
  return { render, camera, renderer: stage.renderer, scene, config, local, prepare, light, show, get now() { return now } }
}
