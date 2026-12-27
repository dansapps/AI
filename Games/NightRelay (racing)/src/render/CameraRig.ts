import * as THREE from 'three'
import { clamp, damp, lerp, sat, smooth } from '../core/math.ts'
import { LAYOUT } from './CockpitGeo.ts'
import type { Vehicle } from '../sim/Vehicle.ts'

export interface SeatOptions { hfov: number; height: number; forward: number; motion: boolean; lookSpeed: number }
/** Driver's eye. Small measured head motion, spring-return look, no automatic turning toward enemies. */
export class CameraRig {
  readonly offset = new THREE.Vector3(); readonly quat = new THREE.Quaternion(); fov = 50
  yaw = 0; pitch = 0; private lx = 0; private ly = 0; private lz = 0; private roll = 0; private nod = 0; private wide = 0; private jolt = 0; private joltT = 0; private rear = 0
  private hx = 0; private hy = 0
  readonly base = -0.112

  /** Look input in radians. While `free` is set the view stays where it is, otherwise it springs home. */
  update(dt: number, v: Vehicle, look: { x: number; y: number; held: boolean; rear: boolean }, o: SeatOptions, aspect: number): void {
    const k = damp(6.5, dt), m = o.motion ? 1 : 0
    if (dt > 0) {
      this.lx += (clamp(-v.gx * 0.0022, -0.026, 0.026) * m - this.lx) * k
      this.lz += (clamp(v.gz * 0.0024, -0.026, 0.026) * m - this.lz) * k
      this.ly += (clamp((9.81 - v.gy) * 0.0011, -0.016, 0.016) * m - this.ly) * damp(9, dt)
      this.roll += (clamp(v.gx * 0.0031, -0.0314, 0.0314) * m - this.roll) * k
      this.nod += (clamp(v.gz * 0.0021, -0.0227, 0.0227) * m - this.nod) * k
      this.wide += ((v.boosting ? 4 : 0) * m - this.wide) * damp(3.2, dt)
      if (v.contactForce > 2.2 && m) this.jolt = Math.max(this.jolt, clamp(v.contactForce * 0.0011, 0, 0.012))
      this.jolt *= Math.exp(-dt * 7); this.joltT += dt * 46
    }
    const s = look.held ? 1 - Math.exp(-dt * 22) : 1 - Math.exp(-dt * 8)
    this.hx += (look.x - this.hx) * s; this.hy += (look.y - this.hy) * s
    this.rear += ((look.rear ? 1 : 0) - this.rear) * (1 - Math.exp(-dt * 16))
    this.yaw = clamp(this.hx, -2.5, 2.5) - this.rear * 2.86; this.pitch = clamp(this.hy, -0.75, 0.7)
    const e = LAYOUT.eye, r = this.rear, shake = this.jolt * Math.sin(this.joltT)
    // Looking back leans toward the center of the cabin.
    this.offset.set(e[0] + this.lx + shake * 0.4 + r * 0.2, e[1] + o.height + this.ly + shake + r * 0.02, e[2] - o.forward - this.lz - r * 0.12)
    this.quat.setFromEuler(new THREE.Euler(lerp(this.base, -0.05, r) + this.pitch + this.nod + shake * 0.8, this.yaw, this.roll * (1 - 2 * r), 'YXZ'))
    // Horizontal field of view is authored at 16:9 and converted once. Ultrawide keeps the vertical framing.
    const h = (o.hfov + this.wide) * Math.PI / 180
    this.fov = 2 * Math.atan(Math.tan(h / 2) / Math.min(aspect, 16 / 9)) * 180 / Math.PI
    if (aspect > 16 / 9) this.fov = 2 * Math.atan(Math.tan(h / 2) / (16 / 9)) * 180 / Math.PI
  }
  snap(): void { this.lx = this.ly = this.lz = this.roll = this.nod = this.wide = this.jolt = this.hx = this.hy = this.rear = 0 }
}
void sat; void smooth
