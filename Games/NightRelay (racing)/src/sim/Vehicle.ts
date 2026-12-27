import { addScaled, approach, basisQ, clamp, copy3, cross3, dot3, lerp, normQ, q4, type Q4, rotate, sat, set3, smooth, type V3, v3 } from '../core/math.ts'
import { DT, TUNING } from '../data/tuning.ts'
import { torqueCurve } from './Torque.ts'
import { type Frame, type Loc, newFrame, newLoc, TRACK } from '../track/TrackGraph.ts'

const OIL = TUNING.devices.slick, V = TUNING.vehicle, G = TUNING.physics.gravity, RHO = TUNING.physics.airDensity
export const KMH = 3.6, MPH = 2.236936

export interface Controls { throttle: number; brake: number; steer: number; handbrake: boolean; boost: boolean; aero: boolean }
export const newControls = (): Controls => ({ throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false, aero: false })

export interface Assists { traction: boolean; abs: boolean; stability: number; counterSteer: number; corner: boolean; autoAero: boolean }
export const defaultAssists = (): Assists => ({ traction: true, abs: true, stability: 1, counterSteer: 1, corner: false, autoAero: true })

export interface Wheel { x: number; z: number; comp: number; prev: number; load: number; spin: number; angle: number; slip: number; skid: number; grounded: boolean; hub: number; /** Oil on this tire, 1 fresh to 0 clean. */ oil: number }

/** Peak at the calibrated slip angle, then a gentle fall so breakaway stays readable. */
export function tireCurve(slip: number, peak: number): number {
  return Math.sin(1.45 * Math.atan(1.886 * slip / peak))
}
/** Steering lock available at a speed: kinematic angle for the grip limit plus peak slip. */
export function steerLimit(speed: number, mu: number): number {
  const v2 = Math.max(16, speed * speed)
  return Math.min(V.maxSteer, Math.atan(V.wheelbase * mu * G * 1.08 / v2) + V.peakSlipFront * lerp(1, 0.46, smooth(14, 58, speed)))
}

export class Vehicle {
  readonly index: number
  pos = v3(); quat: Q4 = q4(); vel = v3(); ang = v3()
  prevPos = v3(); prevQuat: Q4 = q4()
  right = v3(1, 0, 0); up = v3(0, 1, 0); fwd = v3(0, 0, -1)
  loc: Loc = newLoc(); frame: Frame = newFrame()
  wheels: Wheel[]
  controls = newControls()
  assists = defaultAssists()
  /** Smoothed values used by both physics and presentation. */
  steer = 0; steerAngle = 0; throttle = 0; brake = 0
  gear = 1; rpm: number = V.idle; shift = 0; shiftGap = 0; reversing = false; reverseHold = 0
  speed = 0; fwdSpeed = 0; latSpeed = 0; slipBeta = 0; yawRate = 0
  aero = 0; draft = 0; draftTarget = 0
  boosting = false; torqueScale = 1
  /** Body-frame specific force for the camera, instruments and audio. */
  gx = 0; gy = 0; gz = 0
  wind = 0
  grounded = 4; airTime = 0; skid = 0; roadMu: number = V.wetGrip
  contactForce = 0; scrape = 0; driveForce = 0
  ghost = 0
  /** Mean oil over the four tires, for sound and instruments. */
  oil = 0; private oilT = 0; private oilSide = 1

  constructor(index: number) {
    this.index = index
    const hw = V.track / 2, hb = V.wheelbase / 2
    this.wheels = [[-hw, -hb], [hw, -hb], [-hw, hb], [hw, hb]].map(([x, z]) => ({ x, z, comp: 0.06, prev: 0.06, load: 3800, spin: 0, angle: 0, slip: 0, skid: 0, grounded: true, hub: 0, oil: 0 }))
  }

  /** Place the car on the road, aligned with it. */
  place(edge: Loc['edge'], s: number, lat: number, speed: number): void {
    this.loc.edge = edge; this.loc.s = s
    const f = this.frame
    TRACK.point(edge, s, lat, V.comHeight, this.pos, f)
    basisQ(this.quat, f.r, f.u, v3(-f.t.x, -f.t.y, -f.t.z))
    set3(this.vel, f.t.x * speed, f.t.y * speed, f.t.z * speed); set3(this.ang, 0, f.kappa * speed, 0)
    copy3(this.prevPos, this.pos); Object.assign(this.prevQuat, this.quat)
    this.loc.lat = lat; this.loc.h = V.comHeight
    this.refreshAxes(); this.steer = 0; this.steerAngle = 0; this.shift = 0; this.aero = 0; this.draft = 0
    this.speed = this.fwdSpeed = speed; this.latSpeed = 0; this.reversing = false; this.airTime = 0
    this.gear = 1
    while (this.gear < 7 && this.rpmFor(speed, this.gear) > 6200) this.gear++
    this.rpm = Math.max(V.idle, this.rpmFor(speed, this.gear))
    for (const w of this.wheels) { w.comp = w.prev = this.mass0() / V.springK; w.hub = V.suspRest - w.comp; w.spin = speed / V.wheelRadius; w.oil = 0 }
  }
  private mass0(): number { return V.mass * G / 4 }
  rpmFor(speed: number, gear: number): number { return Math.abs(speed) / V.wheelRadius * V.gears[gear - 1] * V.finalDrive * 60 / (2 * Math.PI) }

  refreshAxes(): void {
    rotate(this.right, this.quat, X); rotate(this.up, this.quat, Y); rotate(this.fwd, this.quat, NZ)
  }

  /** One 120 Hz step: forces, then semi-implicit integration. Collision impulses are resolved by the world. */
  step(): void {
    const c = this.controls
    copy3(this.prevPos, this.pos); this.prevQuat.x = this.quat.x; this.prevQuat.y = this.quat.y; this.prevQuat.z = this.quat.z; this.prevQuat.w = this.quat.w
    this.refreshAxes()
    const { right, up, fwd } = this
    this.fwdSpeed = dot3(this.vel, fwd); this.latSpeed = dot3(this.vel, right)
    const v = this.speed = Math.sqrt(dot3(this.vel, this.vel)), av = Math.abs(this.fwdSpeed)
    this.slipBeta = v > 3 ? Math.atan2(this.latSpeed, av) : 0
    this.yawRate = dot3(this.ang, up)
    set3(FT, 0, 0, 0); set3(TT, 0, 0, 0)

    // Pedals. Reverse engages after a short deliberate hold at standstill.
    let th = sat(c.throttle), br = sat(c.brake)
    if (!this.reversing && br > 0.5 && th < 0.1 && this.fwdSpeed < 0.6) { this.reverseHold += DT; if (this.reverseHold > 0.3) this.reversing = true }
    else if (!this.reversing) this.reverseHold = 0
    if (this.reversing && (th > 0.1 || this.fwdSpeed > 1.5)) { this.reversing = false; this.reverseHold = 0 }
    if (this.reversing) { th = br; br = 0 }
    this.throttle = approach(this.throttle, th, DT * 9); this.brake = approach(this.brake, br, DT * 11)

    // Steering: speed-dependent lock plus optional countersteer help toward the direction of travel.
    const lock = steerLimit(av, this.roadMu)
    this.steer = c.steer
    let delta = -this.steer * lock
    if (this.assists.counterSteer > 0 && av > 8 && !this.reversing) {
      const help = smooth(0.1, 0.36, Math.abs(this.slipBeta)) * 0.7 * this.assists.counterSteer
      delta = clamp(delta - this.slipBeta * help, -V.maxSteer, V.maxSteer)
    }
    this.steerAngle = approach(this.steerAngle, delta, DT * lerp(7.5, 4.2, smooth(10, 60, av)))

    this.gearbox(av)

    // Aerodynamics
    const wantAero = av > V.aeroBrakeMinSpeed && this.throttle < 0.2 && ((this.assists.autoAero && this.brake > 0.55) || c.aero)
    this.aero = approach(this.aero, wantAero ? 1 : 0, DT / V.aeroBrakeRamp)
    this.draft += (this.draftTarget - this.draft) * DT * 3
    const q = 0.5 * RHO * v
    const drag = q * (V.dragArea * (1 - V.draftMax * this.draft) + V.aeroBrakeArea * this.aero)
    FT.x -= this.vel.x * drag; FT.y -= this.vel.y * drag; FT.z -= this.vel.z * drag
    const down = 0.5 * RHO * av * av * V.downforceArea
    addScaled(FT, up, -down)
    FT.y -= V.mass * G
    if (this.wind) addScaled(FT, this.frame.r, this.wind)

    // Suspension contacts
    let contacts = 0
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i]
      set3(TMP, w.x, HARD_Y, w.z); rotate(ARM[i], this.quat, TMP)
      set3(TMP, this.pos.x + ARM[i].x, this.pos.y + ARM[i].y, this.pos.z + ARM[i].z)
      const sg = clamp(this.loc.s - w.z, 0, TRACK.edges[this.loc.edge].length)
      const f = TRACK.sample(this.loc.edge, sg, WF[i])
      const h = (TMP.x - f.pos.x) * f.u.x + (TMP.y - f.pos.y) * f.u.y + (TMP.z - f.pos.z) * f.u.z
      const cosu = Math.max(0.25, dot3(f.u, up))
      const travel = V.suspRest + V.wheelRadius - h / cosu
      w.prev = w.comp; w.comp = clamp(travel, 0, V.suspTravel + 0.03)
      w.grounded = travel > 0
      w.hub = V.suspRest - w.comp
      if (w.grounded) contacts++
    }
    for (let ax = 0; ax < 2; ax++) {
      const a = this.wheels[ax * 2], b = this.wheels[ax * 2 + 1], roll = (a.comp - b.comp) * V.antiRoll
      for (let k = 0; k < 2; k++) {
        const w = k ? b : a
        if (!w.grounded) { w.load = 0; continue }
        const rate = clamp((w.comp - w.prev) / DT, -6, 6)
        const bump = Math.max(0, w.comp - V.suspTravel * 0.82) * V.springK * 5
        w.load = Math.max(0, V.springK * w.comp + V.damperC * (rate > 0 ? 0.8 : 1.1) * rate + bump + (k ? -roll : roll))
      }
    }
    this.grounded = contacts
    this.airTime = contacts ? 0 : this.airTime + DT

    // Longitudinal demand
    let drive = 0
    if (this.reversing) drive = -Math.min(5200, 60000 / Math.max(3, av)) * this.throttle * (this.fwdSpeed < -9 ? 0 : 1)
    else {
      const ratio = V.gears[this.gear - 1] * V.finalDrive
      const eng = V.torquePeak * torqueCurve(this.rpm) * ratio / V.wheelRadius * V.driveEff
      const cut = this.shift > 0 ? 0.3 : 1
      const hybrid = Math.min(V.hybridForce, V.hybridPower / Math.max(4, av))
      drive = (eng * cut + hybrid) * this.throttle * this.torqueScale
      if (this.boosting) drive += Math.min(V.overdriveForce, V.overdrivePower / Math.max(8, av)) * Math.max(0.35, this.throttle) * this.torqueScale
      drive -= (1 - this.throttle) * smooth(1, 6, this.fwdSpeed) * (260 + 0.055 * this.rpm) * V.gears[this.gear - 1] * 0.62
    }
    // Oily tires grip less and spin, each one on its own. Steering and brakes keep working.
    let oil = 0; for (const w of this.wheels) { oil += w.oil * 0.25; w.oil = Math.max(0, w.oil - DT / OIL.coat) }
    if (oil > 0) {
      if (this.oilT === 0) { const l = this.wheels[0].oil + this.wheels[2].oil, r = this.wheels[1].oil + this.wheels[3].oil; this.oilSide = l === r ? (this.index & 1 ? 1 : -1) : l > r ? 1 : -1 }
      this.oilT += DT
    } else this.oilT = 0
    this.oil = oil; if (drive > 0) drive *= 1 - OIL.drive * oil
    // Sliding through the film costs speed, and the tail slithers a few degrees. Never enough to spin the car.
    if (oil > 0 && contacts >= 2 && v > 6) { const d = V.mass * OIL.drag * oil * smooth(6, 20, v) / v; FT.x -= this.vel.x * d; FT.y -= this.vel.y * d; FT.z -= this.vel.z * d; addScaled(TT, up, Math.sin(this.oilT * 7.4) * this.oilSide * OIL.slither * oil * smooth(8, 25, v) * V.inertiaYaw) }
    this.driveForce = drive
    const brakeF = this.brake * V.brakeForce
    const roll = V.rollingCoef * V.mass * G * Math.sign(this.fwdSpeed) * smooth(0.1, 1, av)
    const hand = c.handbrake && av > 0.3

    // Tires
    let skid = 0, muAvg = 0
    const dyn = smooth(3, 10, v)
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i], front = i < 2, f = WF[i]
      w.angle = front ? this.steerAngle * (Math.abs(this.steerAngle) > 0.1 ? ((this.steerAngle > 0) === (i === 0) ? 1.06 : 0.94) : 1) : 0
      w.skid = 0
      if (!w.grounded || w.load <= 0) { w.spin += (this.fwdSpeed - w.spin) * 0.01; continue }
      // Wheel axes on the road plane: heading rotated by steer angle (+ left).
      const cs = Math.cos(w.angle), sn = Math.sin(w.angle)
      set3(WD, fwd.x * cs - right.x * sn, fwd.y * cs - right.y * sn, fwd.z * cs - right.z * sn)
      const dn = dot3(WD, f.u); addScaled(WD, f.u, -dn); const wl = Math.sqrt(dot3(WD, WD)) || 1; WD.x /= wl; WD.y /= wl; WD.z /= wl
      cross3(WR, WD, f.u)
      // Contact patch velocity
      const a = ARM[i]
      set3(CP, a.x - up.x * (w.hub + V.wheelRadius), a.y - up.y * (w.hub + V.wheelRadius), a.z - up.z * (w.hub + V.wheelRadius))
      cross3(CV, this.ang, CP); addScaled(CV, this.vel, 1)
      const vx = dot3(CV, WD), vy = dot3(CV, WR)
      const road = f.mu * (1 - OIL.grip * w.oil), mu = road * (1 - V.loadSensitivity * (w.load / 3800 - 1)) * (front ? 1 : V.rearGripBias)
      muAvg += road * 0.25
      const cap = Math.max(1, mu * w.load)
      let fx = drive * (front ? V.frontDriveSplit : 1 - V.frontDriveSplit) * 0.5
      const share = (front ? V.brakeFrontSplit : 1 - V.brakeFrontSplit) * 0.5
      const stop = brakeF * share * lerp(1, w.load / 3800, 0.6)
      if (av > 0.4) fx -= Math.sign(vx) * stop + roll * 0.25
      else if (this.brake > 0.05 || (this.throttle < 0.03 && !this.reversing)) fx = clamp(-vx * V.mass * 0.25 / DT * 0.2, -cap * 0.8, cap * 0.8)
      const limit = this.assists.traction || this.assists.abs ? 0.94 : 1
      fx = clamp(fx, -cap * limit, cap * limit)
      let latGrip = 1
      if (hand && !front) { fx = clamp(fx - Math.sign(vx) * 2600, -cap, cap); latGrip = 0.5 }
      // Ellipse leaves some steering under full braking so control is never removed.
      const ell = Math.sqrt(Math.max(0.16, 1 - (fx / cap) * (fx / cap) * 0.86))
      const slip = Math.atan2(vy, Math.max(3, Math.abs(vx)))
      const fyDyn = -cap * tireCurve(slip, front ? V.peakSlipFront : V.peakSlipRear)
      const fyKin = clamp(-vy * V.mass * 0.25 / DT * 0.22, -cap, cap)
      const fy = lerp(fyKin, fyDyn, dyn) * ell * latGrip
      w.slip = slip
      const over = Math.max(0, Math.abs(slip) / (front ? V.peakSlipFront : V.peakSlipRear) - 0.8) + (Math.abs(fx) >= cap * limit * 0.995 && v > 4 ? 0.35 : 0)
      w.skid = sat(over) * smooth(3, 9, v); skid = Math.max(skid, w.skid)
      const wheelV = hand && !front ? vx * 0.25 : vx * (1 + 0.04 * fx / cap)
      w.spin += (wheelV / V.wheelRadius - w.spin) * 0.3

      set3(FF, f.u.x * w.load + WD.x * fx + WR.x * fy, f.u.y * w.load + WD.y * fx + WR.y * fy, f.u.z * w.load + WD.z * fx + WR.z * fy)
      addScaled(FT, FF, 1)
      // Lateral force acts near an authored roll center, longitudinal force near an anti-pitch height.
      set3(R1, CP.x, CP.y, CP.z); cross3(T1, R1, set3(FN, f.u.x * w.load, f.u.y * w.load, f.u.z * w.load)); addScaled(TT, T1, 1)
      set3(R1, CP.x + up.x * 0.06, CP.y + up.y * 0.06, CP.z + up.z * 0.06); cross3(T1, R1, set3(FN, WR.x * fy, WR.y * fy, WR.z * fy)); addScaled(TT, T1, 1)
      set3(R1, CP.x + up.x * 0.03, CP.y + up.y * 0.03, CP.z + up.z * 0.03); cross3(T1, R1, set3(FN, WD.x * fx, WD.y * fx, WD.z * fx)); addScaled(TT, T1, 1)
    }
    this.skid = skid
    if (contacts) this.roadMu += (muAvg * 4 / contacts - this.roadMu) * 0.1

    // Yaw stability: steer the yaw rate toward the driver's request, softened while the handbrake is used.
    if (contacts >= 2 && this.assists.stability > 0 && v > 5) {
      const aMax = this.roadMu * G * 1.02
      const want = clamp(this.fwdSpeed * Math.tan(this.steerAngle) / (V.wheelbase * (1 + 0.0018 * v * v)), -aMax / v, aMax / v)
      const slide = smooth(0.1, 0.3, Math.abs(this.slipBeta))
      const gain = (1.6 + 4.6 * slide) * this.assists.stability * (hand ? 0.15 : 1)
      addScaled(TT, up, (want - this.yawRate) * gain * V.inertiaYaw)
      if (!hand && slide > 0) addScaled(TT, up, -this.slipBeta * slide * 5.5 * V.inertiaYaw * this.assists.stability)
    }
    if (contacts === 0) { // Air stabilization: keep the car level with the road ahead.
      cross3(T1, up, this.frame.u); addScaled(TT, T1, 9000); addScaled(TT, this.ang, -1800)
    }

    // Specific force in body axes, excluding gravity.
    const im = 1 / V.mass
    const ax = FT.x * im, ay = FT.y * im + G, az = FT.z * im
    this.gx += ((ax * right.x + ay * right.y + az * right.z) - this.gx) * 0.2
    this.gy += ((ax * up.x + ay * up.y + az * up.z) - this.gy) * 0.2
    this.gz += ((ax * fwd.x + ay * fwd.y + az * fwd.z) - this.gz) * 0.2

    // Integrate
    addScaled(this.vel, FT, im * DT)
    const tp = dot3(TT, right) / V.inertiaPitch, ty = dot3(TT, up) / V.inertiaYaw, tr = dot3(TT, fwd) / V.inertiaRoll
    addScaled(this.ang, right, tp * DT); addScaled(this.ang, up, ty * DT); addScaled(this.ang, fwd, tr * DT)
    const damp = 1 - 0.6 * DT
    this.ang.x *= damp; this.ang.z *= damp
    this.advance(DT)
    TRACK.locate(this.loc, this.pos, this.frame)
    // Hard floor. The suspension normally keeps the sill well above it.
    const floor = 0.2
    if (this.loc.h < floor) { addScaled(this.pos, this.frame.u, floor - this.loc.h); const vn = dot3(this.vel, this.frame.u); if (vn < 0) addScaled(this.vel, this.frame.u, -vn); this.loc.h = floor }
    this.ghost = Math.max(0, this.ghost - DT)
    this.contactForce *= 0.9; this.scrape = Math.max(0, this.scrape - DT * 5)
  }

  private advance(dt: number): void {
    addScaled(this.pos, this.vel, dt)
    const q = this.quat, a = this.ang, h = dt * 0.5
    const x = q.x + h * (a.x * q.w + a.y * q.z - a.z * q.y), y = q.y + h * (a.y * q.w + a.z * q.x - a.x * q.z)
    const z = q.z + h * (a.z * q.w + a.x * q.y - a.y * q.x), w = q.w - h * (a.x * q.x + a.y * q.y + a.z * q.z)
    q.x = x; q.y = y; q.z = z; q.w = w; normQ(q)
  }

  private gearbox(av: number): void {
    this.shiftGap = Math.max(0, this.shiftGap - DT)
    if (this.shift > 0) this.shift = Math.max(0, this.shift - DT)
    const target = this.reversing ? V.idle + av * 420 : Math.max(V.idle + this.throttle * 900 * (1 - smooth(2, 9, av)), this.rpmFor(av, this.gear))
    this.rpm += (Math.min(target, V.redline + 150) - this.rpm) * (this.shift > 0 ? 0.12 : 0.3)
    if (this.reversing || this.shift > 0 || this.shiftGap > 0 || this.grounded < 2) return
    const g = this.gear, up = V.shiftUpRpm - (1 - this.throttle) * 1900
    if (g < 7 && this.rpmFor(av, g) > up) this.change(g + 1)
    else if (g > 1) {
      // Hysteresis: the lower gear must land well below its own upshift point.
      const lower = this.rpmFor(av, g - 1)
      if (lower < lerp(5200, 7000, Math.max(this.throttle, this.brake * 0.9))) this.change(g - 1)
    }
  }
  onShift: ((gear: number, up: boolean) => void) | null = null
  private change(g: number): void { const u = g > this.gear; this.gear = g; this.shift = V.shiftTime; this.shiftGap = V.shiftMinGap; this.onShift?.(g, u) }

  /** Apply an impulse at a world point with scaled angular response. */
  impulse(p: V3, n: V3, j: number, spin: number): void {
    addScaled(this.vel, n, j / V.mass)
    set3(R1, p.x - this.pos.x, p.y - this.pos.y, p.z - this.pos.z); cross3(T1, R1, n)
    const yaw = dot3(T1, this.up) * j / V.inertiaYaw * spin
    addScaled(this.ang, this.up, yaw)
    addScaled(this.ang, this.fwd, dot3(T1, this.fwd) * j / V.inertiaRoll * spin * 0.2)
  }
  pointVel(p: V3, o: V3): V3 { set3(R1, p.x - this.pos.x, p.y - this.pos.y, p.z - this.pos.z); cross3(o, this.ang, R1); return addScaled(o, this.vel, 1) }

  /** Everything that affects future motion, for determinism checks. */
  digest(): number { return this.pos.x * 1.7 + this.pos.y * 3.1 + this.pos.z * 0.9 + this.vel.x + this.vel.z * 2 + this.ang.y * 5 }
}

const HARD_Y = V.suspRest + V.wheelRadius - V.mass * G / 4 / V.springK - V.comHeight
export const SUSP_HARD_Y = HARD_Y
const X = v3(1, 0, 0), Y = v3(0, 1, 0), NZ = v3(0, 0, -1)
const FT = v3(), TT = v3(), TMP = v3(), WD = v3(), WR = v3(), CP = v3(), CV = v3(), FF = v3(), R1 = v3(), T1 = v3(), FN = v3()
const ARM = [v3(), v3(), v3(), v3()], WF = [newFrame(), newFrame(), newFrame(), newFrame()]
