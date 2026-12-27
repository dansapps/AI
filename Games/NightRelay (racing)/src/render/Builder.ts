import * as THREE from 'three'
import type { V3 } from '../core/math.ts'
import { lampIrradiance } from './Lamps.ts'

/** Collects vertices with baked lamp light and sky visibility, then emits one indexed geometry. */
export class Builder {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; bake: number[] = []; idx: number[] = []; ext: number[] = []
  /** Progress used to look up nearby lamps, and default sky visibility. */
  p = 0; sky = 1; occ = 1; edge = 0; lit = true
  useExt = false
  get count(): number { return this.pos.length / 3 }

  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number, e?: [number, number, number, number]): number {
    const i = this.count
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.uv.push(u, w)
    if (this.lit) { lampIrradiance(x, y, z, nx, ny, nz, this.p, this.edge, tmp); this.bake.push(tmp[0] * this.occ, tmp[1] * this.occ, tmp[2] * this.occ, this.sky) } else this.bake.push(0, 0, 0, this.sky)
    if (this.useExt) this.ext.push(...(e ?? [0, 0, 0, 0]))
    return i
  }
  tri(a: number, b: number, c: number): void { this.idx.push(a, b, c) }
  quad(a: number, b: number, c: number, d: number): void { this.idx.push(a, b, c, a, c, d) }

  /** Flat quad from four points (counter-clockwise from outside). */
  face(a: V3, b: V3, c: V3, d: V3, u = 1, w = 1): void {
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = d.x - a.x, vy = d.y - a.y, vz = d.z - a.z
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l
    this.quad(this.v(a.x, a.y, a.z, nx, ny, nz, 0, 0), this.v(b.x, b.y, b.z, nx, ny, nz, u, 0), this.v(c.x, c.y, c.z, nx, ny, nz, u, w), this.v(d.x, d.y, d.z, nx, ny, nz, 0, w))
  }

  /** Oriented box. Axes are unit vectors, half extents in meters. */
  box(c: V3, X: V3, Y: V3, Z: V3, hx: number, hy: number, hz: number, tile = 1): void {
    const P = (sx: number, sy: number, sz: number): V3 => ({ x: c.x + X.x * hx * sx + Y.x * hy * sy + Z.x * hz * sz, y: c.y + X.y * hx * sx + Y.y * hy * sy + Z.y * hz * sz, z: c.z + X.z * hx * sx + Y.z * hy * sy + Z.z * hz * sz })
    const f = (a: V3, b: V3, d: V3, e: V3, u: number, w: number) => this.face(a, b, d, e, u * tile, w * tile)
    f(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), hz * 2, hy * 2); f(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), hz * 2, hy * 2)
    f(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), hx * 2, hz * 2); f(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), hx * 2, hz * 2)
    f(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), hx * 2, hy * 2); f(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), hx * 2, hy * 2)
  }
  /** Square beam between two points. */
  beam(a: V3, b: V3, w: number, h = w): void {
    const d = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z), l = d.length(); d.normalize()
    const up = Math.abs(d.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
    const r = new THREE.Vector3().crossVectors(d, up).normalize(), u = new THREE.Vector3().crossVectors(r, d)
    this.box({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }, r, u, d.clone().negate(), w / 2, h / 2, l / 2)
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('aBake', new THREE.Float32BufferAttribute(this.bake, 4))
    if (this.useExt) g.setAttribute('aRoad', new THREE.Float32BufferAttribute(this.ext, 4))
    g.setIndex(this.idx); g.computeBoundingSphere()
    return g
  }
}
const tmp = [0, 0, 0]
