import { describe, expect, it } from 'vitest'
import { TUNING } from '../src/data/tuning.ts'
import { sanitizeBindings, DEFAULT_BINDINGS } from '../src/input/Bindings.ts'
import { Recorder } from '../src/input/Input.ts'
import { idleInput } from '../src/sim/Simulation.ts'
import { make, mute, of, put, run, scatter } from './helpers.ts'

const S = TUNING.devices.slick
/** Player on a straight at speed, rival 1 parked out of the way. */
const scene = (p = 1000, v = 45) => { const s = make(); mute(s); scatter(s); s.time = 30; put(s, 0, p, 0, v); return s }
const drop = (s: ReturnType<typeof make>) => run(s, 1 / 120, () => ({ slick: true, throttle: 0.4 }))
describe('oil slick', () => {
  it('drops behind the car, costs charge and then recharges', () => {
    const s = scene(), e0 = s.player.energy, e = drop(s); expect(of(e, 'SlickDropped')).toHaveLength(1); expect(s.player.energy).toBeCloseTo(e0 - S.cost, 0)
    const o = s.equipment.slicks[0]; expect(o.progress).toBeLessThan(s.player.progress - 3); expect(of(drop(s), 'DeviceRejected')[0].reason).toBe('CHARGING'); run(s, S.cooldown, () => ({ throttle: 0.4 })); expect(s.player.slick.state).toBe('ready')
  })
  it('names one reason and charges nothing when it cannot be used', () => {
    const s = scene(); s.time = 3; const why = () => of(drop(s), 'DeviceRejected').map(x => x.reason), e0 = s.player.energy; expect(why()).toEqual(['TOO EARLY']); s.time = 30; s.player.energy = 10; expect(why()).toEqual(['LOW POWER']); put(s, 0, 1000, 0, 0); s.player.energy = 100; expect(why()).toEqual(['TOO SLOW']); expect(e0).toBe(100)
  })
  it('takes grip and drive from a car that follows through it, then lets go', () => {
    const s = scene(); drop(s); put(s, 0, 1200, 0, 0); put(s, 1, 960, 0, 45); s.player.v.controls.brake = 1; let low = 9, oil = 0
    const e = run(s, 3, () => ({ brake: 1 }), () => { const v = s.cars[1].v; low = Math.min(low, v.roadMu); oil = Math.max(oil, v.oil) }), hit = of(e, 'SlickHit'); expect(hit).toHaveLength(1); expect(hit[0]).toMatchObject({ car: 0, target: 1 })
    expect(oil).toBeGreaterThan(0.8); expect(low).toBeLessThan(TUNING.vehicle.dryGrip * 0.75); expect(s.cars[1].v.oil).toBe(0); expect(s.player.slicksLanded).toBe(1)
  })
  it('hurts less when only one side clips it, and not at all when steered around', () => {
    const peak = (lat: number) => { const s = scene(); drop(s); put(s, 0, 1200, 0, 0); put(s, 1, 960, lat, 45); let m = 0; run(s, 2, () => ({ brake: 1 }), () => { m = Math.max(m, s.cars[1].v.oil) }); return m }
    const full = peak(0), edge = peak(1.9), clear = peak(3.4); expect(edge).toBeGreaterThan(0.1); expect(edge).toBeLessThan(full * 0.7); expect(clear).toBe(0)
  })
  it('leaves the car able to steer and keeps it on the road without help', () => {
    for (const lat of [0, 1.9]) { const s = scene(); s.equipment.slicks.push({ id: 900, owner: 1, edge: 0, s: s.player.v.loc.s + 40, lat, progress: 1040, t: 9, age: 5 }); let beta = 0; const hold = () => { const v = s.player.v, f = v.frame, head = Math.atan2(v.fwd.x * f.r.x + v.fwd.z * f.r.z, v.fwd.x * f.t.x + v.fwd.z * f.t.z); return Math.max(-1, Math.min(1, -(v.loc.lat * 0.06 + head * 2) - f.kappa * 12)) }; run(s, 3.5, () => ({ throttle: 0.6, steer: hold() }), () => { beta = Math.max(beta, Math.abs(s.player.v.slipBeta)) }); expect(s.player.slicksHit).toBe(1); expect(beta).toBeLessThan(0.2); expect(s.player.barrierHits).toBe(0); expect(s.player.v.speed).toBeGreaterThan(38); expect(s.player.v.oil).toBe(0) }
  })
  it('cannot chain: a car just oiled is safe from the next slick, and recovery is immune', () => {
    const s = scene(); for (let i = 0; i < 4; i++) s.equipment.slicks.push({ id: 900 + i, owner: 1, edge: 0, s: s.player.v.loc.s + 30 + i * 25, lat: 0, progress: 1030 + i * 25, t: 9, age: 5 }); const e = run(s, 3, () => ({ throttle: 0.4 })); expect(of(e, 'SlickHit')).toHaveLength(1)
    const g = scene(); g.equipment.slicks.push({ id: 900, owner: 1, edge: 0, s: g.player.v.loc.s + 30, lat: 0, progress: 1030, t: 9, age: 5 }); g.player.v.ghost = 2.2; expect(of(run(g, 1.5, () => ({ throttle: 0.4 })), 'SlickHit')).toHaveLength(0)
  })
  it('costs a car several meters per second and a couple of lengths', () => { const end = (oil: boolean) => { const s = scene(2600); if (oil) s.equipment.slicks.push({ id: 900, owner: 1, edge: 0, s: s.player.v.loc.s + 30, lat: 0, progress: 2630, t: 9, age: 5 }); let low = 99; run(s, 4, () => ({ throttle: 0.6 }), () => { low = Math.min(low, s.player.v.speed) }); return [s.player.progress, low] }; const [a] = end(false), [b, low] = end(true); expect(a - b).toBeGreaterThan(6); expect(a - b).toBeLessThan(25); expect(low).toBeGreaterThan(36) })
  it('spaces oil in front of the player like any other attack', () => { let n = 0; for (const seed of [3, 4, 5]) { const s = make({ seed, substitute: true, substitutePace: 0.9 }), at: number[] = []; for (let i = 0; i < 120 * 150 && !s.player.finished; i++) { s.step(idleInput()); for (const e of s.log.queue) if ((e.type === 'SlickArmed' && s.cars[e.car].progress - s.player.progress > 0 && s.cars[e.car].progress - s.player.progress < 400 && (s.cars[e.car].route === s.player.route || !s.player.route)) || (e.type === 'LockCommitted' && e.target === 0)) at.push(s.time); s.drain([]) } for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeGreaterThan(TUNING.difficulty.standard.attackGap - 0.05); n += at.length } expect(n).toBeGreaterThan(3) })
  it('washes away in the rain and lasts longer in the tunnel', () => { const life = (p: number) => { const s = scene(p); drop(s); return s.equipment.slicks[0].t }; expect(life(1000)).toBeCloseTo(S.lifeWet, 1); expect(life(2700)).toBeCloseTo(S.lifeDry, 1); const s = scene(); drop(s); run(s, S.lifeWet + 0.1); expect(s.equipment.slicks).toHaveLength(0) })
  it('gives the player a warning before a rival drops oil', () => { const s = scene(); put(s, 1, 1050, 0, 45); s.cars[1].cmd.slick = true; const a = run(s, 1 / 120); s.cars[1].cmd.slick = false; expect(of(a, 'SlickArmed')).toHaveLength(1); const b = run(s, S.arm + 0.1), d = of(b, 'SlickDropped')[0]; expect((d.tick - of(a, 'SlickArmed')[0].tick) / 120).toBeGreaterThan(S.arm - 0.02) })
  it('survives recording and gives older saves a free control', () => {
    expect(Recorder.quantize({ ...idleInput(), slick: true }).slick).toBe(true)
    const old = structuredClone(DEFAULT_BINDINGS) as Partial<typeof DEFAULT_BINDINGS>; delete old.slick; old.wiper = { keys: ['KeyT'], pad: [14] }; const b = sanitizeBindings(old); expect(b.slick.keys).toEqual(['KeyB']); expect(b.slick.pad).toEqual([14]); expect(b.wiper.pad).toEqual([])
  })
})
