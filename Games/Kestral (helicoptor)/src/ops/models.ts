import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { dress } from '../engine/air'
import { readFile } from '../files'
const files = ['shrike', 'boar', 'flak', 'sam', 'truck', 'boat', 'vulture', 'wasp', 'goliath', 'base'] as const
export type ModelName = (typeof files)[number]
export type Models = Record<ModelName, T.Object3D>
export const burnt = { value: 0 }
// Charred copies of the painted materials, for wrecks
const wrecks = new Map<T.Material, T.Material>()
export function charred(m: T.Material) {
  let w = wrecks.get(m)
  if (!w) {
    const s = (m as T.MeshStandardMaterial).clone()
    s.color.setRGB(0.13, 0.12, 0.115)
    s.roughness = 1
    s.metalness = 0.4
    s.emissive.setRGB(0, 0, 0)
    s.transparent = false
    s.opacity = 1
    wrecks.set(m, (w = s))
  }
  return w
}
function prepare(name: string, m: T.MeshStandardMaterial) {
  m.side = T.FrontSide
  if (m.name === 'glass') {
    m.transparent = true
    m.opacity = name === 'shrike' ? 0.42 : 0.9
    m.color.setRGB(0.012, 0.018, 0.02)
    m.roughness = 0.04
    m.metalness = 0
    m.envMapIntensity = 2.2
    m.depthWrite = false
  } else if (m.name.startsWith('lamp') || m.name === 'lens') {
    m.emissive.multiplyScalar(m.name === 'lens' && name !== 'shrike' ? 2.5 : 1.5)
  } else {
    for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = 8
    m.aoMapIntensity = 0.9
    if (m.normalMap) m.normalScale.set(1, 1)
    // rain leaves a shine
    dress(m, 'painted', {}, [], [
      ['#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,roughnessFactor*.38,uWet*.8);'],
    ], (s) => {
      s.fragmentShader = 'uniform float uWet;\n' + s.fragmentShader
    })
  }
}
export async function loadModels(progress: (t: number) => void) {
  const loader = new GLTFLoader(),
    out = {} as Models
  let n = 0
  await Promise.all(
    files.map(async (k) => {
      const g = await loader.parseAsync(await readFile('ops/' + k + '.glb'), '')
      const seen = new Set<T.Material>()
      g.scene.traverse((o) => {
        const m = o as T.Mesh
        if (!m.isMesh) return
        const mat = m.material as T.MeshStandardMaterial
        if (!seen.has(mat)) {
          seen.add(mat)
          prepare(k, mat)
        }
        m.castShadow = mat.name !== 'glass'
        m.receiveShadow = true
      })
      out[k] = g.scene
      progress(++n / files.length)
    }),
  )
  return out
}
// A blurred disc for rotors: faint, with a hint of the blades
const discs = new Map<string, T.Texture>()
export function rotorDisc(radius: number, blades: number, tip: string) {
  const key = blades + tip
  let map = discs.get(key)
  if (!map) {
    const c = document.createElement('canvas')
    c.width = c.height = 512
    const x = c.getContext('2d')!
    x.translate(256, 256)
    for (let k = 0; k < blades; k++) {
      const a = (k / blades) * Math.PI * 2
      for (let i = 0; i < 26; i++) {
        x.fillStyle = `rgba(20,22,24,${0.18 * (1 - i / 26)})`
        x.beginPath()
        x.moveTo(0, 0)
        x.arc(0, 0, 252, a - i * 0.026, a + 0.09)
        x.fill()
      }
    }
    x.globalCompositeOperation = 'source-atop'
    x.strokeStyle = tip
    x.lineWidth = 14
    x.globalAlpha = 0.72
    x.beginPath()
    x.arc(0, 0, 236, 0, 7)
    x.stroke()
    map = new T.CanvasTexture(c)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 8
    discs.set(key, map)
  }
  const m = new T.Mesh(
    new T.CircleGeometry(radius, 64),
    new T.MeshStandardMaterial({ map, transparent: true, depthWrite: false, side: T.DoubleSide, roughness: 0.5 }),
  )
  m.renderOrder = 7
  return m
}
export type Craft = {
  root: T.Object3D
  node: (n: string) => T.Object3D | undefined
  spin: (phase: number, rpm: number) => void
}
export function craft(src: T.Object3D, rotors: [string, number, number, string][]): Craft {
  const root = src.clone(true),
    map = new Map<string, T.Object3D>()
  root.traverse((o) => map.set(o.name, o))
  const spinning = rotors.map(([name, radius, n, tip]) => {
    const hub = map.get(name),
      blades = map.get(name.replace('rotor', 'blades').replace(/^tail$/, 'tailblades')),
      side = name === 'tail' || name === 'tailblades'
    const disc = rotorDisc(radius, n, tip)
    if (side) disc.rotation.y = Math.PI / 2
    else disc.rotation.x = -Math.PI / 2
    const g = new T.Group()
    g.add(disc)
    if (blades) {
      g.position.copy(blades.position)
      blades.parent!.add(g)
    }
    if (blades) {
      const b = blades as T.Mesh
      b.castShadow = false
    }
    return { hub, blades, g, disc, side, dir: name === 'rotor2' ? -1 : 1 }
  })
  return {
    root,
    node: (n) => map.get(n),
    spin(phase, rpm) {
      const fast = Math.min(1, Math.max(0, (rpm - 90) / 160))
      for (const r of spinning) {
        const a = phase * r.dir * (r.side ? 1 : 1)
        if (r.side) {
          if (r.hub) r.hub.rotation.x = a
          if (r.blades) r.blades.rotation.x = a
          r.disc.rotation.set(0, Math.PI / 2, 0)
          r.disc.rotateZ(a * 0.31)
        } else {
          if (r.hub) r.hub.rotation.y = a
          if (r.blades) r.blades.rotation.y = a
          r.disc.rotation.set(-Math.PI / 2, 0, a * 0.37)
        }
        r.g.visible = fast > 0.02
        ;(r.disc.material as T.MeshStandardMaterial).opacity = fast
        if (r.blades) r.blades.visible = fast < 0.98
      }
    },
  }
}
