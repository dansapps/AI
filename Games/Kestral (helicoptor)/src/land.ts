import * as T from 'three'
import { createGround, heightMap, shader, shapeMap, soilMaterial } from './engine/ground'
import { HALF, N, fjord, roads, type Fjord } from './fjord'
import type { Stage } from './engine/stage'
import type { Provider } from './scenery'
import { land as ground, noise } from './lake'
import { limit } from './aircraft'
export type Land = Provider & {
  map: Fjord
  roads: typeof roads
  frame: (s: Stage) => void
  enter: (s: Stage) => void
  hour: () => void
  forest: ReturnType<Stage['forest']['plant']>
}
// Raven Fjord, ready to be looked at
export async function ravenFjord(s: Stage, progress: (t: number) => void = () => {}): Promise<Land> {
  const map = await fjord()
  progress(0.35)
  await new Promise((r) => setTimeout(r))
  const field = { h: map.h, n: N, half: HALF },
    root = new T.Group(),
    height = heightMap(field),
    form = shapeMap(s.renderer, height, field),
    shade = shader(s.renderer, height, HALF)
  // paint: dirt roads, gravel yards, forest floor
  const P = 1024,
    paint = new Uint8Array(P * P * 4)
  const yards = Object.values(map.sites).filter((v) => v.name !== 'west' && v.name !== 'fork')
  for (let j = 0, k = 0; j < P; j++)
    for (let i = 0; i < P; i++, k += 4) {
      const x = -HALF + ((i + 0.5) * 2 * HALF) / P,
        z = -HALF + ((j + 0.5) * 2 * HALF) / P
      let g = 0
      for (const y of yards) {
        const d = Math.hypot(x - y.x, z - y.z)
        if (d < y.r) g = Math.max(g, Math.min(1, (y.r * 0.82 - d) / 22))
      }
      paint[k] = Math.max(0, Math.min(1, (15 - map.road(x, z)) / 9)) * 255
      paint[k + 1] = Math.max(0, g) * 255
      paint[k + 2] = map.wood(x, z) * 255
      paint[k + 3] = 255
    }
  progress(0.55)
  await new Promise((r) => setTimeout(r))
  const tint = new T.DataTexture(paint, P, P)
  tint.magFilter = T.LinearFilter
  tint.minFilter = T.LinearMipmapLinearFilter
  tint.generateMipmaps = true
  tint.needsUpdate = true
  const mat = soilMaterial(s.tex, { form, paint: tint, range: [420, 610], half: HALF, height, n: N })
  const ground = createGround(field, mat)
  root.add(ground.mesh)
  const forest = s.forest.plant(root, HALF, 8.9, map.wood, map.height, 0.34)
  progress(0.9)
  return {
    map, root, forest, roads,
    title: 'Raven Fjord', credit: '', origin: [-300, 4300, 0], extent: 5900,
    height: (x, z) => Math.max(0, map.height(x, z)),
    water: map.water,
    enter(st) {
      const u = st.water.u
      u.uDepth.value = height
      u.uDepthBox.value.set(-HALF, -HALF, 1 / (2 * HALF), 0)
      u.uLevel.value = 0
      u.uMode.value = 0
      st.water.plane.visible = true
      shade()
    },
    hour: shade,
    frame(st) {
      ground.update(st.camera, [1000, 1250, 1500][st.cfg.quality])
      forest.update(st.cfg.quality)
    },
  }
}

// The practice lake: the same formula as ever, so that the skids touch what the eye sees
export async function practiceLake(s: Stage, root: T.Group) {
  const n = 2049,
    half = 7680,
    cz = -1800,
    cell = 7.5,
    h = new Float32Array(n * n)
  const fine = (i: number, j: number) => {
    const x = i * cell - half,
      z = j * cell - half + cz
    return Math.abs(x) <= 2400 && z >= -4800 && z <= 1200
  }
  for (let j = 0; j < n; j++) {
    if (j % 200 === 0) await new Promise((r) => setTimeout(r))
    for (let i = 0; i < n; i++) if ((!(i & 1) && !(j & 1)) || fine(i, j)) h[j * n + i] = ground(i * cell - half, j * cell - half + cz)
  }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      if ((!(i & 1) && !(j & 1)) || fine(i, j)) continue
      const a = j * n + i
      // halfway along an edge of the coarse grid, or along its diagonal
      h[a] = i & 1 ? (j & 1 ? (h[a - n + 1] + h[a + n - 1]) / 2 : (h[a - 1] + h[a + 1]) / 2) : (h[a - n] + h[a + n]) / 2
    }
  const field = { h, n, half, cx: 0, cz },
    height = heightMap(field),
    form = shapeMap(s.renderer, height, field),
    shade = shader(s.renderer, height, half, 0, cz)
  const at = (x: number, z: number) => h[limit(Math.round((z - cz + half) / cell), 0, n - 1) * n + limit(Math.round((x + half) / cell), 0, n - 1)]
  const wood = (x: number, z: number) => {
    const y = at(x, z)
    if (
      (Math.abs(x) < 68 && z > -210 && z < 210) || (Math.abs(x) < 300 && z > 20 && z < 175) ||
      Math.hypot(x - 305, z + 1120) < 62 || (Math.abs(x - 305) < 40 && Math.abs(z + 1120) < 145) ||
      y < 2.9 || y === 12 || y > 520
    )
      return 0
    const field = Math.sin(0.007 * x + 0.003 * z) + noise(x / 400, z / 360) * 2 > 1.23 && y < 80
    return field || noise(x / 270, z / 240) < -0.31 ? 0 : 1 - limit((y - 380) / 140, 0, 1)
  }
  const P = 1024,
    paint = new Uint8Array(P * P * 4)
  for (let j = 0, k = 0; j < P; j++)
    for (let i = 0; i < P; i++, k += 4) paint[k + 2] = wood(((i + 0.5) / P - 0.5) * 2 * half, ((j + 0.5) / P - 0.5) * 2 * half + cz) * 255
  const tint = new T.DataTexture(paint, P, P)
  tint.magFilter = T.LinearFilter
  tint.minFilter = T.LinearMipmapLinearFilter
  tint.generateMipmaps = true
  tint.needsUpdate = true
  const g = createGround(field, soilMaterial(s.tex, { form, paint: tint, range: [340, 470], half, height, n, cx: 0, cz }))
  root.add(g.mesh)
  const forest = s.forest.plant(root, 4608, 11.5, wood, at, 0.5, 0, cz)
  return {
    shade,
    enter() {
      const u = s.water.u
      u.uDepth.value = height
      u.uDepthBox.value.set(-half, cz - half, 1 / (2 * half), 0)
      u.uLevel.value = 0
      u.uMode.value = 0
      s.water.plane.visible = true
      shade()
    },
    frame() {
      g.update(s.camera, [1000, 1250, 1500][s.cfg.quality])
      forest.update(s.cfg.quality)
    },
  }
}
