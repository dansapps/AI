import { describe, expect, it } from 'vitest'
import { DT, TUNING } from '../src/data/tuning.ts'
import { Vehicle } from '../src/sim/Vehicle.ts'

/** Endless straight: the last straight of the route, rewound before it ends. */
function drive(v0: number, f: (c: Vehicle, t: number) => boolean, max = 60): { c: Vehicle; t: number; dist: number } {
  const c = new Vehicle(0); c.place(3, 2770, 0, v0); let t = 0, dist = 0
  while (t < max && f(c, t)) { c.step(); t += DT; dist += c.fwdSpeed * DT; if (c.loc.s > 3500) { const d = 650, q = c.frame.t; for (const p of [c.pos, c.prevPos]) { p.x -= q.x * d; p.y -= q.y * d; p.z -= q.z * d } c.loc.s -= d } }
  return { c, t, dist }
}
describe('vehicle calibration on a measured straight', () => {
  it('reaches 100 km/h in about four seconds', () => { const r = drive(0, c => { c.controls.throttle = 1; return c.fwdSpeed < 27.78 }); expect(r.t).toBeGreaterThan(3.6); expect(r.t).toBeLessThan(4.5) })
  it('tops out near 255 km/h, and near 285 with overdrive', () => {
    const a = drive(66, (c, t) => { c.controls.throttle = 1; return t < 45 }), b = drive(74, (c, t) => { c.controls.throttle = 1; c.boosting = true; return t < 45 })
    expect(a.c.fwdSpeed * 3.6).toBeGreaterThan(250); expect(a.c.fwdSpeed * 3.6).toBeLessThan(260); expect(b.c.fwdSpeed * 3.6).toBeGreaterThan(279); expect(b.c.fwdSpeed * 3.6).toBeLessThan(290)
  })
  it('gains speed progressively from overdrive, never as a jump', () => { let last = 60, worst = 0; drive(60, (c, t) => { c.controls.throttle = 1; c.boosting = true; worst = Math.max(worst, c.fwdSpeed - last); last = c.fwdSpeed; return t < 2.5 }); expect(worst / DT).toBeLessThan(9) })
  it('stops from 200 km/h in a believable distance without yawing', () => { const r = drive(55.56, c => { c.controls.brake = 1; return c.fwdSpeed > 0.5 }); expect(r.dist).toBeGreaterThan(110); expect(r.dist).toBeLessThan(175); expect(Math.abs(r.c.slipBeta)).toBeLessThan(0.02) })
  it('raises the aero brake only at speed and ramps it over a quarter second', () => {
    const r = drive(60, (c, t) => { c.controls.brake = 1; return t < 0.12 }); expect(r.c.aero).toBeGreaterThan(0.2); expect(r.c.aero).toBeLessThan(0.75)
    expect(drive(60, (c, t) => { c.controls.brake = 1; return t < 0.6 }).c.aero).toBe(1); expect(drive(25, (c, t) => { c.controls.brake = 1; return t < 0.6 }).c.aero).toBe(0)
  })
  it('stays controllable at full steering lock at any speed', () => { for (const v of [12, 30, 50, 68]) { let beta = 0; const r = drive(v, (c, t) => { c.controls.throttle = 0.5; c.controls.steer = 1; beta = Math.max(beta, Math.abs(c.slipBeta)); return t < 0.9 }); expect(beta).toBeLessThan(0.35); expect(r.c.up.y).toBeGreaterThan(0.95) } })
  it('returns rear grip after a handbrake tap', () => { let peak = 0; const r = drive(28, (c, t) => { c.controls.throttle = 0.3; c.controls.steer = t < 0.6 ? 0.8 : 0; c.controls.handbrake = t > 0.1 && t < 0.42; peak = Math.max(peak, Math.abs(c.slipBeta)); return t < 2.4 }); expect(peak).toBeGreaterThan(0.12); expect(Math.abs(r.c.slipBeta)).toBeLessThan(0.05) })
  it('shifts through seven gears with hysteresis', () => { let shifts = 0; const r = drive(0, (c, t) => { c.onShift ??= () => { shifts++ }; c.controls.throttle = 1; return t < 40 }); expect(r.c.gear).toBeGreaterThanOrEqual(6); expect(shifts).toBeLessThan(9) })
  it('has less grip in the wet than in the tunnel', () => { expect(TUNING.vehicle.dryGrip).toBeGreaterThan(TUNING.vehicle.wetGrip) })
})
