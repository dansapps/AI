import * as T from 'three'
import { G, install } from './air'
import { createSky, hours, type Hour } from './sky'
import { createPost, type Look } from './post'
import { createWater } from './water'
import { surfaces } from './surface'
import { createForest } from './forest'
// Everything that every landscape shares: renderer, light, water, post-processing.
export const levels = ['Low', 'High', 'Ultra']
export function createStage(canvas: HTMLCanvasElement) {
  install()
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', depth: false, stencil: false })
  renderer.info.autoReset = false
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.toneMapping = T.NoToneMapping
  renderer.outputColorSpace = T.LinearSRGBColorSpace
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(62, 1, 0.1, 40000),
    sky = createSky(renderer, scene),
    post = createPost(renderer),
    water = createWater(renderer, scene, sky.dome),
    tex = surfaces(renderer),
    forest = createForest(renderer)
  const look: Look = { hit: 0, low: 0, speed: 0, slow: 0, scope: 0 }
  const cfg = { quality: 1, blur: true, keep: 20, mirror: true }
  let W = 0,
    H = 0
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, cfg.quality === 2 ? 2 : 1.25) * [0.72, 1, 1][cfg.quality]
    W = Math.max(16, Math.round(innerWidth * dpr))
    H = Math.max(16, Math.round(innerHeight * dpr))
    renderer.setPixelRatio(1)
    renderer.setSize(W, H, false)
    post.size(W, H, [2, 4, 4][cfg.quality])
    const k = [0.42, 0.7, 0.85][cfg.quality]
    water.size(Math.round(W * k), Math.round(H * k))
    camera.aspect = innerWidth / innerHeight
    const s = [1024, 2048, 3072][cfg.quality]
    if (sky.sun.shadow.mapSize.x !== s) {
      sky.sun.shadow.mapSize.set(s, s)
      sky.sun.shadow.map?.dispose()
      ;(sky.sun.shadow as unknown as { map: null }).map = null
    }
    sky.sun.shadow.camera.far = [260, 420, 560][cfg.quality]
  }
  let mood: Hour | undefined
  function hour(h: Hour) {
    mood = h
    sky.set(h)
    post.cut()
  }
  // things that must not show in the water, such as the inside of the cockpit
  const hidden: T.Object3D[] = []
  function begin(dt: number, now: number) {
    G.uTime.value = now
    G.uEye.value.copy(camera.position)
    camera.updateMatrixWorld()
    sky.update(dt, cfg.quality)
    water.update(dt)
  }
  function render(dt: number, fx?: (t: T.WebGLRenderTarget) => void, target?: T.WebGLRenderTarget | null) {
    renderer.info.reset()
    const near = camera.position.y - water.u.uLevel.value
    water.u.uMirrorOn.value = 0
    if (cfg.mirror && water.plane.visible && near < 2500) water.reflect(camera, hidden)
    renderer.setRenderTarget(post.scene)
    renderer.setClearColor(0, 1)
    renderer.clear()
    renderer.render(scene, camera)
    post.finish(
      camera,
      {
        ao: cfg.quality > 0, rays: mood!.storm ? 0.1 : mood!.night ? 0.25 : 1, blur: cfg.blur ? 0.42 : 0, keep: cfg.keep,
        exposure: mood!.exposure, grade: mood!.grade, night: mood!.night, dt, look, target,
      },
      fx,
    )
  }
  return { renderer, scene, camera, sky, post, water, tex, forest, look, cfg, resize, hour, begin, render, hidden, size: () => [W, H] as const, get mood() { return mood ?? hours.golden },
    get lit() { return !!mood } }
}
export type Stage = ReturnType<typeof createStage>
