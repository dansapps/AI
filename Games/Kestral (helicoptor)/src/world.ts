import type { Provider } from './scenery'
import { interpolate } from './scenery'
import { basis, geodetic, ecef, rebase } from './geo'
import { rad } from './aircraft'
import * as T from 'three'
import { TilesRenderer } from '3d-tiles-renderer'
import { CesiumIonAuthPlugin } from '3d-tiles-renderer/plugins'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
const base = new URL(import.meta.env.BASE_URL, document.baseURI).href
Object.assign(globalThis, { CESIUM_BASE_URL: base + 'cesium/' })
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
function timeout<T>(promise: Promise<T>, ms = 18000) {
  return Promise.race([
    promise,
    wait(ms).then(() => {
      throw Error('Terrain service timed out. Retry or choose local flight.')
    }),
  ])
}
export async function world(lat: number, lon: number, heading: number, agl: number): Promise<Provider> {
  const token = import.meta.env.VITE_CESIUM_ION_TOKEN,
    asset = Number(import.meta.env.VITE_ION_IMAGERY_ID)
  if (!token || !asset)
    throw Error(
      'World needs a Cesium ion token and aerial asset ID. Both local landscapes are available.',
    )
  const C = await import('@cesium/engine')
  C.Ion.defaultAccessToken = token
  const [terrain, imagery] = await timeout(
    Promise.all([
      C.createWorldTerrainAsync({ requestWaterMask: true }),
      C.IonImageryProvider.fromAssetId(asset),
    ]),
  ).catch(() => {
    throw Error('Unable to reach world terrain or imagery. Check network and asset permissions.')
  })
  const scheme = imagery.tilingScheme,
    level = Math.min(imagery.maximumLevel ?? 14, scheme instanceof C.GeographicTilingScheme ? 13 : 14)
  const root = new T.Group(),
    point = new T.Vector3(),
    coord = new C.Cartographic()
  let frame = basis(lon * rad, lat * rad),
    transform = frame.clone().invert(),
    disposed = false,
    failure = '',
    lastRequest = 0
  const n = 64,
    cols = scheme.getNumberOfXTilesAtLevel(level),
    rows = scheme.getNumberOfYTilesAtLevel(level)
  type Patch = {
    x: number
    y: number
    grid: Float32Array
    mesh: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>
    anchor: T.Matrix4
    credits: string[]
  }
  const patches = new Map<string, Patch>(),
    pending = new Map<string, Promise<void>>()
  const id = (x: number, y: number) => (((x % cols) + cols) % cols) + '/' + y
  function tileAt(x: number, z: number) {
    const p = geodetic(point.set(x, 0, z).applyMatrix4(frame))
    coord.longitude = p.lon
    coord.latitude = p.lat
    coord.height = 0
    const tile = scheme.positionToTileXY(coord, level)
    return { x: tile.x, y: tile.y, lon: p.lon, lat: p.lat }
  }
  function align(obj: T.Object3D, anchor?: T.Matrix4) {
    obj.matrixAutoUpdate = false
    obj.matrix.copy(transform)
    if (anchor) obj.matrix.multiply(anchor)
    obj.matrixWorldNeedsUpdate = true
  }
  const release = (p: Patch) => {
    root.remove(p.mesh)
    p.mesh.geometry.dispose()
    p.mesh.material.map?.dispose()
    p.mesh.material.dispose()
  }
  const credits = new Set<string>(
    [
      '<a href="https://cesium.com/" target="_blank"><img alt="Cesium ion" src="' +
        base +
        'cesium/Assets/Images/ion-credit.png"></a>',
      terrain.credit?.html,
      imagery.credit?.html,
      '© OpenStreetMap contributors',
    ].filter(Boolean),
  )
  async function load(x: number, y: number) {
    x = ((x % cols) + cols) % cols
    const key = id(x, y)
    if (patches.has(key) || disposed || y < 0 || y >= rows) return
    if (pending.has(key)) return pending.get(key)
    async function build() {
      const rectangle = scheme.tileXYToRectangle(x, y, level),
        positions = []
      const anchor = basis(
          (rectangle.west + rectangle.east) / 2,
          (rectangle.north + rectangle.south) / 2,
        ),
        inverse = anchor.clone().invert()
      const native = scheme.tileXYToNativeRectangle(x, y, level),
        mercator = scheme instanceof C.WebMercatorTilingScheme
      for (let j = 0; j <= n; j++)
        for (let i = 0; i <= n; i++) {
          const lat = mercator
            ? Math.atan(Math.sinh((native.north + ((native.south - native.north) * j) / n) / 6378137))
            : rectangle.north - (rectangle.height * j) / n
          positions.push(new C.Cartographic(rectangle.west + (rectangle.width * i) / n, lat))
        }
      async function photo() {
        for (let retry = 0; retry < 40; retry++) {
          const task = imagery.requestImage(x, y, level)
          if (task) return task
          await wait(125)
        }
        throw Error('Imagery throttled')
      }
      const [data, image] = await timeout(
        Promise.all([C.sampleTerrainMostDetailed(terrain, positions, true), photo()]),
        25000,
      )
      if (disposed) return
      if (!image || data.some((a) => !Number.isFinite(a.height)))
        throw Error('Missing terrain or imagery')
      const grid = Float32Array.from(data, (a) => a.height)
      const geo = new T.PlaneGeometry(1, 1, n, n),
        pos = geo.attributes.position
      data.forEach((a, i) => {
        const v = ecef(a.longitude, a.latitude, a.height).applyMatrix4(inverse)
        pos.setXYZ(i, v.x, v.y, v.z)
      })
      geo.computeVertexNormals()
      const texture = new T.Texture(image as HTMLImageElement)
      texture.colorSpace = T.SRGBColorSpace
      texture.anisotropy = 4
      texture.needsUpdate = true
      const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ map: texture, roughness: 1 }))
      mesh.receiveShadow = true
      align(mesh, anchor)
      const tileCredits = (imagery.getTileCredits(x, y, level) ?? []).map((c) => c.html)
      root.add(mesh)
      patches.set(key, { x, y, grid, mesh, anchor, credits: tileCredits })
    }
    const job = build().finally(() => pending.delete(key))
    pending.set(key, job)
    return job
  }
  function height(x: number, z: number) {
    const loc = tileAt(x, z),
      p = patches.get(id(loc.x, loc.y))
    if (!p) return NaN
    const r = scheme.tileXYToRectangle(p.x, p.y, level)
    const f = (a: number) => (scheme instanceof C.WebMercatorTilingScheme ? Math.asinh(Math.tan(a)) : a)
    const h = interpolate(
      p.grid,
      n,
      ((loc.lon - r.west) * n) / r.width,
      ((f(r.north) - f(loc.lat)) * n) / (f(r.north) - f(r.south)),
    )
    return ecef(loc.lon, loc.lat, h, point).applyMatrix4(transform).y
  }
  // Fetch and verify the corridor before changing the selected provider.
  let minHeight = 0
  try {
    const route = Array.from({ length: 10 }, (_, i) => [
      Math.sin(heading * rad) * i * 100,
      -Math.cos(heading * rad) * i * 100,
    ])
    await Promise.all(
      route.map(([x, z]) => {
        const t = tileAt(x, z)
        return load(t.x, t.y)
      }),
    )
    const center = tileAt(0, 0)
    // Build neighbors in batches to limit simultaneous terrain requests.
    for (let j = -1; j <= 1; j++)
      await Promise.all([-1, 0, 1].map((i) => load(center.x + i, center.y + j)))
    minHeight = Math.max(agl, Math.max(...route.map(([x, z]) => height(x, z))) - height(0, 0) + 335)
  } catch {
    disposed = true
    patches.forEach(release)
    throw Error('World terrain or imagery unavailable. Check asset permissions or retry.')
  }
  const buildings = new TilesRenderer(),
    draco = new DRACOLoader().setDecoderPath(base + 'draco/')
  buildings.manager.addHandler(
    /\.gltf$|\.glb$/i,
    new GLTFLoader(buildings.manager).setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder),
  )
  buildings.registerPlugin(
    new CesiumIonAuthPlugin({ apiToken: token, assetId: '96188', autoRefreshToken: true }),
  )
  buildings.addEventListener(
    'load-error',
    () => (failure = 'Buildings unavailable · terrain remains active'),
  )
  root.add(buildings.group)
  align(buildings.group)
  const initial = frame.clone()
  const keep = new Set(patches.keys())
  patches.forEach((p) => p.credits.forEach((credit) => credits.add(credit)))
  const waterMasks = new Map<string, Uint8Array>()
  let fetchingMask = false
  function checkMask(x: number, z: number, fetch = false) {
    const l = tileAt(x, z),
      scheme = terrain.tilingScheme,
      tile = scheme.positionToTileXY(coord, 10)
    const key = tile.x + '/' + tile.y
    const bytes = waterMasks.get(key)
    if (!bytes) {
      if (fetch && !fetchingMask) {
        const work = terrain.requestTileGeometry(tile.x, tile.y, 10)
        if (work) {
          fetchingMask = true
          timeout(work)
            .then((data) => {
              if (data.waterMask instanceof Uint8Array) {
                if (waterMasks.size >= 10) waterMasks.delete(waterMasks.keys().next().value!)
                waterMasks.set(key, data.waterMask)
              } else waterMasks.set(key, new Uint8Array())
            })
            .catch(() => (failure = 'Water mask unavailable'))
            .finally(() => (fetchingMask = false))
        }
      }
      return false
    }
    if (bytes.length === 0) return false
    const r = scheme.tileXYToRectangle(tile.x, tile.y, 10),
      n = Math.sqrt(bytes.length)
    return (
      bytes[
        Math.floor(((r.north - l.lat) / r.height) * n) * n + Math.floor(((l.lon - r.west) / r.width) * n)
      ] > 127
    )
  }
  const provider: Provider = {
    root,
    origin: [0, 0, heading, minHeight],
    title: 'World',
    extent: Infinity,
    credit: [...credits].join(' '),
    height,
    water(x, z) {
      return checkMask(x, z)
    },
    reset() {
      frame.copy(initial)
      transform.copy(frame).invert()
      align(buildings.group)
      patches.forEach((p) => align(p.mesh, p.anchor))
    },
    update(s, quality) {
      if (Math.hypot(s.p.x, s.p.z) > 3000) {
        const loc = tileAt(s.p.x, s.p.z),
          next = basis(loc.lon, loc.lat)
        provider.rotation = rebase(s, frame, next)
        frame = next
        transform.copy(frame).invert()
        align(buildings.group)
        patches.forEach((p) => align(p.mesh, p.anchor))
      }
      const { x, y } = tileAt(s.p.x + s.v.x * 5, s.p.z + s.v.z * 5)
      if (s.tick % 120 < 4) checkMask(s.p.x, s.p.z, true)
      const radius = quality + 1
      if (performance.now() > lastRequest + 200 && pending.size < 3) {
        lastRequest = performance.now()
        outer: for (let k = 0; k <= radius; k++)
          for (let i = -k; i <= k; i++)
            for (let j = -k; j <= k; j++) {
              const key = id(x + i, y + j)
              if (!patches.has(key) && !pending.has(key)) {
                load(x + i, y + j)
                  .then(() => {
                    if (failure.startsWith('Terrain')) failure = ''
                  })
                  .catch(() => {
                    failure = 'Terrain request failed · retrying'
                    lastRequest = performance.now() + 3000
                  })
                break outer
              }
            }
        for (const [key, p] of patches) {
          const dx = Math.abs(x - p.x)
          if (
            !keep.has(key) &&
            (Math.min(dx, cols - dx) > radius + 1 || Math.abs(y - p.y) > radius + 1)
          ) {
            release(p)
            patches.delete(key)
          }
        }
        const all = new Set(credits)
        patches.forEach((p) => p.credits.forEach((c) => all.add(c)))
        buildings.getAttributions().forEach((c) => {
          if (c.type === 'html' || c.type === 'string') all.add(c.value)
        })
        provider.credit = Array.from(all).join(' ')
      }
      for (const i of [-15, 15])
        for (const j of [-15, 15])
          if (!Number.isFinite(height(s.p.x + i, s.p.z + j))) return 'Stop · retry terrain'
      return failure
    },
    draw(camera, renderer, q) {
      buildings.setCamera(camera)
      buildings.setResolutionFromRenderer(camera, renderer)
      buildings.errorTarget = [22, 12, 7][q]
      buildings.lruCache.maxBytesSize = [96, 192, 320][q] * 1024 ** 2
      buildings.update()
    },
    dispose() {
      disposed = true
      patches.forEach(release)
      buildings.dispose()
      draco.dispose()
    },
  }
  return provider
}
