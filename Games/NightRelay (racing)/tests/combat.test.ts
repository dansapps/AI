import { describe, expect, it } from 'vitest'
import { TUNING } from '../src/data/tuning.ts'
import { clearSight } from '../src/sim/Equipment.ts'
import { make, mute, of, pace, put, run, scatter } from './helpers.ts'

const chase = (gap = 22, p = 90, lat = 0) => { const s = make(); mute(s); scatter(s, 1000); s.time = 30; put(s, 0, p, lat, 40); put(s, 1, p - gap, lat, 40); run(s, 0.6, () => ({ throttle: 0.4 }), () => pace(s, 1, 0)); return s }
const fire = (s: ReturnType<typeof make>) => s.equipment.commit(s.cars[1], s.cars[0], 0)
describe('attacks and defenses', () => {
  it.each(['touring', 'standard', 'expert'] as const)('gives the full %s warning before any hit', d => { const s = make({ difficulty: d }); mute(s); scatter(s, 1000); s.time = 30; put(s, 0, 90, 0, 40); put(s, 1, 70, 0, 40); run(s, 0.5, () => ({ throttle: 0.4 }), () => pace(s, 1, 0)); expect(fire(s)).toBe(true); const e = run(s, 3, () => ({ throttle: 0.4 }), () => pace(s, 1, 0)), a = of(e, 'LockCommitted')[0], b = of(e, 'PulseHit')[0]; expect((b.tick - a.tick) / 120).toBeGreaterThanOrEqual(TUNING.difficulty[d].warning - 0.02) })
  it('cuts drive torque by a quarter for 1.4 seconds and leaves steering alone', () => { const s = chase(); fire(s); run(s, 1.7, () => ({ throttle: 0.4 }), () => pace(s, 1, 0)); const p = s.player; expect(p.v.torqueScale).toBeCloseTo(0.75); run(s, 1.45, () => ({ throttle: 0.4 })); expect(p.v.torqueScale).toBe(1) })
  it('blocks with the shield, and refunds only a well-timed one once', () => {
    for (const [at, perfect] of [[0.4, false], [1.42, true]] as const) { const s = chase(); fire(s); const e = run(s, 2.4, t => ({ throttle: 0.4, shield: Math.abs(t - at) < 0.004 }), () => pace(s, 1, 0)); expect(of(e, 'PulseHit')).toHaveLength(0); const d = of(e, 'AttackDeflected'); expect(d).toHaveLength(1); expect(d[0].perfect).toBe(perfect) }
  })
  it('breaks a first lock with a decoy', () => { const s = chase(); fire(s); const e = run(s, 2.4, t => ({ throttle: 0.4, decoy: Math.abs(t - 0.7) < 0.004 }), () => pace(s, 1, 0)); expect(of(e, 'LockEnded')[0].how).toBe('decoy'); expect(of(e, 'PulseHit')).toHaveLength(0) })
  it('makes repeated decoys less convincing to the same driver', () => { let fooled = 0; for (let k = 0; k < 40; k++) { const s = make({ seed: 100 + k }); mute(s); scatter(s, 1000); s.time = 30; put(s, 0, 90, 0, 40); put(s, 1, 70, 0, 40); s.cars[1].decoysSeen[0] = 2; run(s, 0.3, () => ({ throttle: 0.4 }), () => pace(s, 1, 0)); fire(s); const e = run(s, 1, t => ({ throttle: 0.4, decoy: Math.abs(t - 0.3) < 0.004 }), () => pace(s, 1, 0)); if (of(e, 'DecoyReleased')[0].fooled) fooled++ } expect(fooled).toBeGreaterThan(2); expect(fooled).toBeLessThan(24) })
  it('breaks a lock with the pass even when the battery is empty, and keeps the evidence', () => { const s = chase(), p = s.player; p.evidence = p.pass = true; p.energy = 0; fire(s); p.energy = 0; const e = run(s, 2.2, t => ({ throttle: 0.4, clearance: Math.abs(t - 0.5) < 0.004 }), () => pace(s, 1, 0)); expect(of(e, 'PassSpent')[0].use).toBe('defense'); expect(of(e, 'PulseHit')).toHaveLength(0); expect(p.evidence).toBe(true); expect(p.pass).toBe(false) })
  it('lets the driver escape by leaving the firing cone', () => { const s = chase(12); fire(s); const e = run(s, 2.2, () => ({ throttle: 0.4 }), () => { pace(s, 1, 0); const c = s.cars[1].v; if (s.tick % 2) c.ang.y += 0.02 }); expect(['angle', 'range', 'sight']).toContain(of(e, 'LockEnded')[0].how) })
  it('cannot hit a protected car', () => { const s = chase(); s.player.protectedT = 9; fire(s); const e = run(s, 2.2, () => ({ throttle: 0.4 }), () => pace(s, 1, 0)); expect(of(e, 'PulseHit')).toHaveLength(0) })
  it('has no line of sight through a tunnel wall, across branches or past another car', () => {
    const s = make(); mute(s); scatter(s, 1000); put(s, 0, 3060, 0, 0); put(s, 1, 2930, 0, 0); expect(clearSight(s.cars[1], s.cars[0], s.cars)).toBe(false)
    put(s, 0, 3910, 0, 0, 'low'); put(s, 1, 3905, 0, 0, 'up'); expect(clearSight(s.cars[1], s.cars[0], s.cars)).toBe(false)
    put(s, 0, 7100, 0, 0); put(s, 1, 7060, 0, 0); expect(clearSight(s.cars[1], s.cars[0], s.cars)).toBe(true); put(s, 2, 7080, 0, 0); expect(clearSight(s.cars[1], s.cars[0], s.cars)).toBe(false)
  })
  it('gives one specific reason and charges nothing when a command fails', () => {
    const s = make(); mute(s); scatter(s); put(s, 0, 1000, 0, 30); s.time = 30; const p = s.player, e0 = p.energy
    const why = (i: object) => { const e = run(s, 1 / 120, () => i); return of(e, 'DeviceRejected').map(x => x.reason) }
    expect(why({ pulse: true })).toEqual(['NO TARGET']); expect(why({ clearance: true })).toEqual(['NO PASS']); p.evidence = true; expect(why({ clearance: true })).toEqual(['PASS USED']); p.pass = true; expect(why({ clearance: true })).toEqual(['NO LOCK']); expect(p.pass).toBe(true); expect(p.energy).toBe(e0)
    p.energy = 5; expect(why({ shield: true })).toEqual(['LOW POWER']); p.energy = 100; run(s, 1 / 120, () => ({ decoy: true })); expect(why({ decoy: true })).toEqual(['CHARGING'])
  })
  it('keeps charge between zero and capacity and respects the defense reserve', () => { const s = make({ reserveAssist: true }); mute(s); scatter(s); put(s, 0, 5500, 0, 40); s.time = 30; let min = 1e9; run(s, 14, () => ({ throttle: 0.6, boost: true }), () => { min = Math.min(min, s.player.energy) }); expect(min).toBeGreaterThanOrEqual(19.5); expect(s.player.energy).toBeLessThanOrEqual(100) })
  it('stops overdrive after 2.5 seconds and rests it for 3', () => { const s = make(); mute(s); scatter(s); put(s, 0, 5500, 0, 40); s.time = 30; const e = run(s, 7, () => ({ throttle: 0.6, boost: true })), on = of(e, 'OverdriveOn'), off = of(e, 'OverdriveOff'); expect((off[0].tick - on[0].tick) / 120).toBeCloseTo(2.5, 1); expect((on[1].tick - off[0].tick) / 120).toBeGreaterThan(2.9) })
})
describe('signal reader', () => {
  const beside = () => { const s = make(); mute(s); scatter(s); put(s, 0, 60, -2, 40); put(s, 1, 66, 2.4, 40); return s }
  it('records after 1.5 seconds, with an empty battery', () => { const s = beside(); s.player.energy = 0; const e = run(s, 1.8, () => ({ throttle: 0.35, scan: true }), () => pace(s, 1, 0)), a = of(e, 'ScanStarted')[0], b = of(e, 'ScanCompleted')[0]; expect((b.tick - a.tick) / 120).toBeCloseTo(1.5, 1); expect(s.player.evidence && s.player.pass).toBe(true) })
  it('tolerates a short interruption and decays after a long one', () => {
    const s = beside(); run(s, 1, () => ({ throttle: 0.35, scan: true }), () => pace(s, 1, 0)); const at = s.player.scanner.t; run(s, 0.3, () => ({ throttle: 0.35, scan: true }), () => { put(s, 1, s.player.progress + 80, 2.4, 40) }); expect(s.player.scanner.t).toBeCloseTo(at, 1)
    run(s, 0.6, () => ({ throttle: 0.35, scan: true }), () => { put(s, 1, s.player.progress + 80, 2.4, 40) }); expect(s.player.scanner.t).toBeLessThan(at - 0.1); expect(s.player.evidence).toBe(false)
  })
  it('refuses a car that is passing too fast', () => { const s = beside(); const e = run(s, 1.2, () => ({ throttle: 0.35, scan: true }), () => { put(s, 1, s.player.progress + 6, 2.4, s.player.v.speed + 16) }); expect(of(e, 'ScanCompleted')).toHaveLength(0) })
})
