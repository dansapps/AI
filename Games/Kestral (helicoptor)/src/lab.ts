// A bench for looking at the landscape by itself. Not part of the game.
import { createStage } from './engine/stage'
import { hours } from './engine/sky'
import { ravenFjord } from './land'
const q = new URLSearchParams(location.search),
  t0 = performance.now()
const s = createStage(document.getElementById('sim') as HTMLCanvasElement)
s.cfg.quality = +(q.get('q') ?? 1)
s.resize()
const t1 = performance.now()
const land = await ravenFjord(s)
s.scene.add(land.root)
const t2 = performance.now()
s.hour(hours[q.get('h') ?? 'golden'])
land.enter(s)
const gl = s.renderer.getContext() as WebGL2RenderingContext,
  ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
const lab = {
  s, land, hours, info: { boot: Math.round(t1 - t0), land: Math.round(t2 - t1), trees: land.forest.count, gpu: 0 as number, calls: 0, tris: 0, err: 0 },
  async view(x: number, y: number, z: number, yaw: number, pitch: number, fov = 60, frames = 50, h?: string) {
    const place = () => (s.camera.position.set(x, y < 0 ? Math.max(0, land.map.height(x, z)) - y : y, z))
    place()
    s.camera.rotation.set((pitch * Math.PI) / 180, (-yaw * Math.PI) / 180, 0, 'YXZ')
    s.camera.fov = fov
    s.camera.updateProjectionMatrix()
    s.begin(0, 10)
    s.hour(hours[h ?? 'golden'])
    land.enter(s)
    const times: number[] = []
    for (let i = 0; i < frames; i++) {
      const query = ext && i > frames - 12 ? gl.createQuery() : null
      if (query) gl.beginQuery(ext!.TIME_ELAPSED_EXT, query)
      s.begin(1 / 60, 10 + i / 60)
      land.frame(s)
      s.render(1 / 60)
      if (query) {
        gl.endQuery(ext!.TIME_ELAPSED_EXT)
        for (let k = 0; k < 20 && !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE); k++) await new Promise((r) => setTimeout(r, 2))
        times.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6)
      }
      if (i % 6 === 0) await new Promise((r) => requestAnimationFrame(r))
    }
    times.sort((a, b) => a - b)
    lab.info.gpu = +(times[times.length >> 1] ?? 0).toFixed(2)
    lab.info.calls = s.renderer.info.render.calls
    lab.info.tris = s.renderer.info.render.triangles
    lab.info.err = gl.getError()
    return lab.info
  },
}
Object.assign(window, { lab })
