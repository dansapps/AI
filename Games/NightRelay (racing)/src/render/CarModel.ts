import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { TUNING } from '../data/tuning.ts'
import { type DynLight, patch } from './Shading.ts'
import { drawTexture, text } from './Text.ts'
import type { TextureLab } from './TextureLab.ts'

/** Written by art/export.py next to each model. Colors are linear. */
export interface CarInfo { id: string; paint: number[]; metal: number; rough: number; accent: number[]; rim: string; rimColor: number[]; front: number; rear: number; top: number; blades: number[][] }
interface CarAsset { info: CarInfo; ao: THREE.Texture; parts: Map<string, THREE.Mesh> }
export const CAR_IDS: Record<string, string> = { player: 'vesper', vale: 'vale', rook: 'rook', kite: 'kite', moss: 'moss', lux: 'lux' }
const PLATES: Record<string, string> = { vesper: 'VSP R9', vale: 'PEARL 4', rook: 'RK 7734', kite: 'KITE 22', moss: 'MOS 118', lux: 'LUX 01' }
const cars = new Map<string, CarAsset>(), wheelParts = new Map<string, THREE.Mesh>()

/** Loads the Blender models once. Nodes are named group|material. */
export async function loadCars(base: URL, done: (k: number) => void): Promise<void> {
  const gltf = new GLTFLoader(), at = (f: string) => new URL(f, base).href; let n = 0
  const get = async (f: string): Promise<Response> => { const r = await fetch(at(f)); if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return r }
  // Decoded from bytes: an image element loaded from disk would be refused by WebGL.
  const map = async (f: string): Promise<THREE.Texture> => { const t = new THREE.Texture(await createImageBitmap(await (await get(f)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t }
  const meshes = (root: THREE.Object3D, into: Map<string, THREE.Mesh>) => { root.traverse(o => { if (o instanceof THREE.Mesh) into.set(String(o.userData.name ?? o.name).replace(/_/g, ' '), o) }); return into }
  await Promise.all([
    gltf.loadAsync(at('wheels.glb')).then(g => { meshes(g.scene, wheelParts); done(++n / 7) }),
    ...Object.values(CAR_IDS).map(async id => {
      const [g, ao, info] = await Promise.all([gltf.loadAsync(at(`${id}.glb`)), map(`${id}-ao.png`), get(`${id}.json`).then(r => r.json() as Promise<CarInfo>)])
      cars.set(id, { info, ao, parts: meshes(g.scene, new Map()) }); done(++n / 7)
    }),
  ])
}
export const carInfo = (key: string): CarInfo => cars.get(CAR_IDS[key])!.info

const V = TUNING.vehicle, WZ = V.wheelbase / 2, WY = V.wheelRadius

export interface CarParts {
  root: THREE.Group; body: THREE.Group
  wheels: { steer: THREE.Group; spin: THREE.Group; blur: THREE.MeshBasicMaterial }[]
  headMat: THREE.MeshBasicMaterial; tailMat: THREE.MeshBasicMaterial; brakeMat: THREE.MeshBasicMaterial
  blades: THREE.Object3D[]; ghost: { value: number }; heat: THREE.Mesh[]; materials: THREE.Material[]
  /** Lamp centers on the right-hand side, in car space. */
  lamps: { head: THREE.Vector3; tail: THREE.Vector3 }
  /** Hides the cabin when the camera sits inside, and swaps to the light model in the distance. */
  show(inside: boolean, far: boolean): void
}

const PARS = 'uniform sampler2D uCarAO; uniform float uGhost;'
/** Baked occlusion and the short transparent look after a recovery. */
const GHOST = 'if ( uGhost > 0.0 ) { vec2 gq = floor( gl_FragCoord.xy ); if ( fract( gq.x * 0.754877 + gq.y * 0.569840 ) < uGhost * 0.62 ) discard; }'
const AO = `{ float o = texture2D( uCarAO, vUv ).r; nrOcc *= 0.06 + 0.94 * o; diffuseColor.rgb *= mix( 0.35, 1.0, smoothstep( 0.0, 0.5, o ) ); } ${GHOST}`
const rgb = (c: number[]): THREE.Color => new THREE.Color().setRGB(c[0], c[1], c[2])

let blurTex: THREE.Texture | null = null
function blurTexture(): THREE.Texture {
  if (blurTex) return blurTex
  const n = 128, d = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = Math.hypot(x - 63.5, y - 63.5) / 64, k = (y * n + x) * 4; d[k] = d[k + 1] = d[k + 2] = r < 0.2 ? 90 : 78 + (r > 0.9 ? 60 : 0) - r * 30; d[k + 3] = r > 0.98 ? 0 : 140 }
  blurTex = new THREE.DataTexture(d, n, n); blurTex.needsUpdate = true; blurTex.magFilter = blurTex.minFilter = THREE.LinearFilter; return blurTex
}
/** Mean position of the right-hand half of a mesh. */
function center(m: THREE.Mesh | undefined, fall: THREE.Vector3): THREE.Vector3 {
  if (!m) return fall
  const p = m.geometry.attributes.position, c = new THREE.Vector3(); let n = 0
  for (let i = 0; i < p.count; i++) if (p.getX(i) > 0.2) { c.x += p.getX(i); c.y += p.getY(i); c.z += p.getZ(i); n++ }
  return n ? c.multiplyScalar(1 / n) : fall
}

export function buildCar(key: string, dyn: DynLight, lab: TextureLab): CarParts {
  const { info: s, ao, parts } = cars.get(CAR_IDS[key])!, root = new THREE.Group(), body = new THREE.Group(), near = new THREE.Group(), cabin = new THREE.Group(), far = new THREE.Group()
  root.name = 'car ' + s.id; body.name = 'chassis'; near.name = 'near body'; cabin.name = 'cabin'; far.name = 'far body'; root.add(body); body.add(near, cabin, far); far.visible = false
  const ghost = { value: 0 }, materials: THREE.Material[] = [], uniforms = { uCarAO: { value: ao }, uGhost: ghost }, base = { dyn, noBlur: true, pars: PARS, uniforms }
  const uvs = <T extends THREE.Material>(m: T): T => { (m.defines ??= {}).USE_UV = ''; materials.push(m); return m }
  const paint = uvs(patch(new THREE.MeshPhysicalMaterial({ color: rgb(s.paint), metalness: s.metal, roughness: s.rough, clearcoat: 1, clearcoatRoughness: 0.03 }), { ...base, key: 'car paint', pre: AO + ' nrOcc *= 1.45;' }))
  // One mesh carries every matte and dark part: color in RGB, roughness in A.
  const detail = uvs(patch(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.08 }), { ...base, key: 'car detail', pre: `nrRough = clamp( vColor.a, 0.05, 1.0 ); ${AO}` }))
  const alloy = uvs(patch(new THREE.MeshStandardMaterial({ color: 0xc4c8cd, metalness: 0.96, roughness: 0.24 }), { ...base, key: 'car alloy', pre: AO }))
  // Glass keeps its full reflection and lets the cabin through where the angle allows. Colors are premultiplied.
  const clear = (m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial => { m.transparent = true; m.depthWrite = false; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; return m }
  const FACE = 'float fc = pow( 1.0 - clamp( abs( dot( normal, normalize( vViewPosition ) ) ), 0.0, 1.0 ), 4.0 );'
  const glass = uvs(patch(clear(new THREE.MeshStandardMaterial({ color: 0x07090b, metalness: 0, roughness: 0.03 })), { ...base, noBlur: false, key: 'car glass', pre: GHOST, post: `${FACE} diffuseColor.a = mix( 0.8, 0.98, fc );` }))
  const lens = uvs(patch(clear(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.04 })), { ...base, noBlur: false, key: 'car lens', pre: `float tint = vColor.a; diffuseColor.rgb = vColor.rgb * tint * 0.12; ${GHOST}`, post: `${FACE} diffuseColor.a = mix( tint, 0.9, fc );` }))
  const lamp = (r: number, g: number, b: number) => { const m = new THREE.MeshBasicMaterial(); m.color.setRGB(r, g, b); m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a = 0.0;') }; m.customProgramCacheKey = () => 'lampcore'; materials.push(m); return m }
  const headMat = lamp(9, 9.6, 10.5), tailMat = lamp(3.2, 0.09, 0.035), brakeMat = lamp(0.3, 0.012, 0.006)
  const label = drawTexture(512, 112, (g, w, h) => { g.fillStyle = '#d9d6c8'; g.fillRect(0, 0, w, h); g.fillStyle = '#23456b'; g.fillRect(0, 0, 46, h); g.strokeStyle = '#1b1d20'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6); text(g, PLATES[s.id], w / 2 + 22, h / 2 + 4, 86, { weight: 700, color: '#14171a', spacing: 4, stretch: 'semi-condensed' }) }); label.flipY = false; label.needsUpdate = true
  const plate = patch(new THREE.MeshStandardMaterial({ map: label, roughness: 0.55, emissive: 0xffffff, emissiveMap: label, emissiveIntensity: 0.1 }), { ...base, key: 'car plate', pre: GHOST }); materials.push(plate)
  const use: Record<string, THREE.Material> = { paint, detail, alloy, glass, lens, head: headMat, tail: tailMat, brake: brakeMat, plate, fin: lamp(3.2, 1.35, 0.14) }
  const heat: THREE.Mesh[] = [], blades: THREE.Object3D[] = []
  for (const [name, src] of parts) {
    const [group, k] = name.split('|'); if (group === 'blade') { const b = new THREE.Mesh(src.geometry, detail); b.name = 'aero blade'; b.position.copy(src.position); b.castShadow = true; body.add(b); blades.push(b); continue }
    const me = new THREE.Mesh(src.geometry, use[k]); me.name = name
    me.castShadow = k === 'paint' || (k === 'detail' && group !== 'cabin'); if (k === 'glass') me.renderOrder = 2; if (k === 'lens') me.renderOrder = 1
    // Lamps and plate stay on in the distance: they are what identifies a car at night.
    const always = group === 'body' && ['head', 'tail', 'brake', 'plate'].includes(k); (always ? body : group === 'cabin' ? cabin : group === 'far' ? far : near).add(me)
    if (k === 'paint' && key !== 'player') { const h = new THREE.Mesh(src.geometry); h.name = 'thermal'; me.parent!.add(h); heat.push(h) }
  }

  const P = (k: string) => wheelParts.get(`wheel ${s.rim}|${k}`)!.geometry, F = (k: string) => wheelParts.get(`wheelfar ${s.rim}|${k}`)!.geometry
  const std = (color: THREE.Color | number, rough: number, metal: number, k: string, o: Partial<Parameters<typeof patch>[1]> = {}) => { const m = patch(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }), { ...base, key: 'car ' + k, pre: GHOST, ...o }); materials.push(m); return m }
  const rubber = std(0x0d0d0e, 0.86, 0, 'rubber', { pack: lab.pack('rubber'), packMode: 'object', packScale: 4, packNormal: 0.5, packRough: 0.3 }), rim = std(rgb(s.rimColor), 0.3, 0.88, 'rim'), iron = std(0x70747a, 0.32, 1, 'rim'), cal = std(rgb(s.accent), 0.36, 0.2, 'rim')
  const holes = patch(new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.8 }), { ...base, key: 'car rim', pre: GHOST }); materials.push(holes)
  const nears: THREE.Object3D[] = [], fars: THREE.Object3D[] = []
  const wheels = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => {
    const steer = new THREE.Group(), spin = new THREE.Group(), flip = new THREE.Group(), full = new THREE.Group(), lite = new THREE.Group(), fixed = new THREE.Group(); steer.name = `wheel ${sx < 0 ? 'left' : 'right'} ${sz < 0 ? 'front' : 'rear'}`
    steer.position.set(sx * V.track / 2, WY, sz * WZ); flip.rotation.y = sx < 0 ? Math.PI : 0; steer.add(flip); flip.add(spin, fixed); spin.add(full, lite); lite.visible = false; nears.push(full, fixed); fars.push(lite)
    const add = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D, shadow = false) => { const me = new THREE.Mesh(g, m); me.castShadow = shadow; to.add(me); return me }
    add(P('rubber'), rubber, full, true); add(P('rim'), rim, full); add(P('hubcap'), cal, full); add(P('iron'), iron, full); add(P('detail'), holes, full); add(F('rubber'), rubber, lite); add(F('rim'), rim, lite)
    const c = add(P('caliper'), cal, fixed); if (sx < 0) c.scale.z = -1
    const blur = new THREE.MeshBasicMaterial({ map: blurTexture(), transparent: true, opacity: 0, depthWrite: false }); blur.color.setScalar(0.09)
    const disc = add(new THREE.CircleGeometry(0.236, 32), blur, flip); disc.rotation.y = Math.PI / 2; disc.position.x = 0.106; root.add(steer); return { steer, spin, blur }
  })
  let state = ''
  return {
    root, body, wheels, headMat, tailMat, brakeMat, blades, ghost, heat, materials, lamps: { head: center(parts.get('body|head'), new THREE.Vector3(0.6, 0.55, s.front)), tail: center(parts.get('body|tail'), new THREE.Vector3(0.55, 0.76, s.rear)) },
    show(inside, isFar) { const k = `${inside}${isFar}`; if (k === state) return; state = k; near.visible = !isFar; cabin.visible = !isFar && !inside; far.visible = isFar; for (const o of nears) o.visible = !isFar; for (const o of fars) o.visible = isFar },
  }
}
