import * as T from 'three'
export type Parent = T.Object3D
export const V = T.Vector3
export function paint(color: number, metalness = 0.1, roughness = 0.62) {
  return new T.MeshStandardMaterial({ color, metalness, roughness })
}
export function plain(color: number) {
  return new T.MeshBasicMaterial({ color })
}
export function mesh<M extends T.Material>(g: Parent, geo: T.BufferGeometry, m: M, x = 0, y = 0, z = 0) {
  const obj = new T.Mesh(geo, m)
  obj.position.set(x, y, z)
  g.add(obj)
  obj.castShadow = true
  obj.receiveShadow = true
  return obj
}
export function group(g: Parent, x = 0, y = 0, z = 0) {
  const a = new T.Group()
  a.position.set(x, y, z)
  g.add(a)
  return a
}
const cube = new T.BoxGeometry(),
  sphere = new T.SphereGeometry(1, 24, 16),
  cylinder = new T.CylinderGeometry(1, 1, 1, 12)
export function box(
  g: Parent,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const a = mesh(g, cube, m, x, y, z)
  a.scale.set(w, h, d)
  return a
}
export function ball(
  g: Parent,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h = w,
  d = w,
) {
  const a = mesh(g, sphere, m, x, y, z)
  a.scale.set(w, h, d)
  return a
}
export function rod(g: Parent, m: T.Material, a: number[], b: number[], r: number) {
  const u = new V(...a),
    v = new V(...b),
    c = mesh(g, cylinder, m)
  c.position.lerpVectors(u, v, 0.5)
  c.scale.set(r, u.distanceTo(v), r)
  c.quaternion.setFromUnitVectors(new V(0, 1, 0), v.sub(u).normalize())
  return c
}
export function texture(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return { ctx, map }
}
