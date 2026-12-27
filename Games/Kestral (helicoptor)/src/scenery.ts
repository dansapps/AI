import * as T from 'three'
import { lake } from './lake'
import { type Surface, limit } from './aircraft'
import type { State } from './physics'
import { fileUrl } from './files'
export interface Provider extends Surface {
  root: T.Group
  title: string
  credit: string
  origin: number[]
  extent: number
  update?: (s: State, quality: number) => string
  waterMap?: T.Texture
  rotation?: T.Quaternion
  reset?: () => void
  draw?: (camera: T.Camera, renderer: T.WebGLRenderer, q: number) => void
  dispose?: () => void
  // woods: how dense, and what share of them turns golden in autumn
  wood?: (x: number, z: number) => number
  leaf?: (x: number, z: number) => number
}
export function practice(root: T.Group): Provider {
  return { ...lake, root, title: 'Practice Lake', credit: '', origin: [0, -530, 0], extent: 4700 }
}
export function interpolate(grid: Float32Array, n: number, x: number, z: number) {
  x = limit(x, 0, n - 0.000001)
  z = limit(z, 0, n - 0.000001)
  const i = Math.floor(x),
    j = Math.floor(z),
    u = x - i,
    v = z - j,
    k = i + j * (n + 1)
  return u + v < 1
    ? grid[k] * (1 - u - v) + grid[k + 1] * u + grid[k + n + 1] * v
    : grid[k + n + 2] * (u + v - 1) + grid[k + 1] * (1 - v) + grid[k + n + 1] * (1 - u)
}
export async function reservoir(): Promise<Provider> {
  const base = 'wachusett/'
  const fetchFile = async (file: string) => {
    const r = await fetch(fileUrl(base + file), { signal: AbortSignal.timeout(12000) })
    if (!r.ok) throw Error('Wachusett tiles unavailable')
    return r
  }
  const [meta, data, map] = await Promise.all([
    fetchFile('manifest.json').then((r) => r.json()),
    fetchFile('height.bin').then((r) => r.arrayBuffer()),
    new T.TextureLoader().loadAsync(fileUrl(base + 'overview.jpg')),
  ])
  const dem = new Float32Array(data)
  if (dem.length !== 1025 ** 2) throw Error('Invalid terrain file')
  const height = (x: number, z: number) =>
    interpolate(dem, 1024, (x + 5000) * 0.1024, (z + 5000) * 0.1024)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const root = new T.Group(),
    tiles: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>[] = []
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const ctx = c.getContext('2d')!
  ctx.drawImage(map.image, 0, 0, 1024, 1024)
  const rgb = ctx.getImageData(0, 0, 1024, 1024).data
  function water(x: number, z: number) {
    const i = 4 * (Math.floor((x + 5000) * 0.1024) + 1024 * Math.floor((z + 5000) * 0.1024))
    return Math.abs(height(x, z) - 116.1) < 0.34 && rgb[i] < 53 && rgb[i + 1] < 60 && rgb[i + 2] > rgb[i]
  }
  const mask = new Uint8Array(1024 * 1024)
  for (let i = 0; i < mask.length; i++)
    mask[i] = water(((i % 1024) + 0.5) / 0.1024 - 5000, (Math.floor(i / 1024) + 0.5) / 0.1024 - 5000)
      ? 255
      : 0
  const waterMap = new T.DataTexture(mask, 1024, 1024, T.RedFormat)
  waterMap.needsUpdate = true
  waterMap.magFilter = waterMap.minFilter = T.LinearFilter
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 10; j++) {
      const geo = new T.PlaneGeometry(1000, 1000, 120, 120).rotateX(-Math.PI / 2)
      const x = i * 1000 - 4500,
        z = j * 1000 - 4500,
        p = geo.attributes.position
      for (let k = 0; k < p.count; k++) {
        const X = x + p.getX(k),
          Z = z + p.getZ(k)
        p.setY(k, height(X, Z) - (water(X, Z) ? 1.4 : 0))
      }
      geo.computeVertexNormals()
      const sub = map.clone()
      sub.offset.set(i / 10, 0.9 - j / 10)
      sub.repeat.set(0.1, 0.1)
      const m = new T.Mesh(geo, new T.MeshStandardMaterial({ map: sub, roughness: 1 }))
      m.receiveShadow = true
      m.position.set(x, 0, z)
      m.userData = { sub, url: base + i + '-' + j + '.jpg' }
      root.add(m)
      tiles.push(m)
    }
  // Beyond the survey the land repeats as in a mirror, so that no edge shows
  const wide = new T.PlaneGeometry(10000, 10000, 160, 160).rotateX(-Math.PI / 2),
    wp = wide.attributes.position
  for (let k = 0; k < wp.count; k++) wp.setY(k, height(wp.getX(k), wp.getZ(k)) - (water(wp.getX(k), wp.getZ(k)) ? 0.4 : 0))
  wide.computeVertexNormals()
  const far = new T.MeshStandardMaterial({ map, roughness: 1, side: T.DoubleSide })
  for (let i = -1; i < 2; i++)
    for (let j = -1; j < 2; j++) {
      if (!i && !j) continue
      const m = new T.Mesh(wide, far)
      m.position.set(i * 10000, 0, j * 10000)
      m.scale.set(i ? -1 : 1, 1, j ? -1 : 1)
      root.add(m)
    }
  const tone = (x: number, z: number) => {
    const i = 4 * (limit(Math.floor((x + 5000) * 0.1024), 0, 1023) + 1024 * limit(Math.floor((z + 5000) * 0.1024), 0, 1023))
    return [rgb[i], rgb[i + 1], rgb[i + 2]]
  }
  let error = ''
  return {
    height,
    water,
    waterMap,
    root,
    wood(x, z) {
      if (Math.max(Math.abs(x), Math.abs(z)) > 4990 || Math.abs(height(x, z) - 116.1) < 0.6) return 0
      const [r, g, b] = tone(x, z),
        l = r * 0.3 + g * 0.6 + b * 0.1
      return l < 34 ? 0 : 1 - limit((l - 92) / 20, 0, 1)
    },
    leaf(x, z) {
      const [r, g] = tone(x, z)
      return limit(0.5 + (r - g) * 0.075, 0.06, 0.9)
    },
    credit: meta.credit,
    title: 'Wachusett Reservoir',
    origin: [-1270, 1390, 32],
    extent: 4950,
    update(s, quality) {
      for (const m of tiles) {
        const d = Math.hypot(m.position.x - s.p.x, m.position.z - s.p.z)
        const u = m.userData
        if (d < 1050 + quality * 750 && !u.loading && m.material.map === u.sub) {
          u.loading = true
          new T.TextureLoader().load(
            fileUrl(u.url),
            (tex) => {
              tex.colorSpace = T.SRGBColorSpace
              tex.anisotropy = 8
              m.material.map = tex
              u.loading = false
            },
            undefined,
            () => {
              error = 'Aerial detail unavailable · overview active'
            },
          )
        } else if (d > 2150 + quality * 750 && m.material.map !== u.sub) {
          m.material.map?.dispose()
          m.material.map = u.sub
        }
      }
      return error
    },
  }
}
