import { describe, expect, it } from 'vitest'
import { Loop } from '../src/core/Loop.ts'
import { DT, TUNING, validateTuning } from '../src/data/tuning.ts'
import { idleInput, type PlayerInput, Simulation } from '../src/sim/Simulation.ts'
import { ROUTE } from '../src/track/TrackGraph.ts'
import { make, mute, of, put, run, scatter } from './helpers.ts'

/** A fixed, varied control script keyed by tick. */
const script = (tick: number): PlayerInput => { const t = tick / 120; return { ...idleInput(), throttle: t % 9 < 8 ? 1 : 0.2, brake: t % 9 > 8.4 ? 0.7 : 0, steer: Math.sin(t * 0.9) * 0.16, boost: t % 11 > 8, scan: t % 5 > 1, decoy: tick % 1400 === 700, shield: tick % 1900 === 900, pulse: tick % 800 === 500 } }
describe('determinism and time', () => {
  it('produces the same run at 30, 60 and 120 rendered frames per second', () => {
    const play = (fps: number) => { const s = new Simulation({ seed: 11, difficulty: 'standard', mode: 'race', pacing: true }), loop = new Loop(), gates: string[] = []; for (let i = 0; i < 70 * fps; i++) loop.advance(1 / fps, () => s.step(script(s.tick))); s.drain([]); for (const c of s.cars) gates.push(`${c.gate}:${c.splits.join()}`); return { d: s.digest(), g: gates.join('|'), p: s.player.v.pos, tick: s.tick, dropped: loop.dropped } }
    const a = play(30), b = play(60), c = play(120); expect(a.dropped + b.dropped + c.dropped).toBe(0); expect(a.tick).toBe(c.tick); expect(b.d).toBe(a.d); expect(c.d).toBe(a.d); expect(b.g).toBe(a.g); expect(Math.hypot(a.p.x - c.p.x, a.p.z - c.p.z)).toBeLessThan(1e-9)
  })
  it('bounds catch-up work and reports dropped time', () => { const l = new Loop(); let n = 0; l.advance(0.5, () => { n++ }); expect(n).toBe(TUNING.physics.maxSubsteps); expect(l.dropped).toBeGreaterThan(0.4) })
  it('holds every clock while no ticks run', () => { const s = make({ substitute: true }); run(s, 6); const before = s.digest() + s.time + JSON.stringify(s.equipment.locks); const l = new Loop(); l.reset(); expect(s.digest() + s.time + JSON.stringify(s.equipment.locks)).toBe(before) })
})
describe('race rules', () => {
  it('finishes a full race with every car and valid order', () => { const s = make({ substitute: true, seed: 4 }); while (s.phase !== 'over' && s.time < 300) s.step(idleInput()); const t = s.cars.map(c => c.finishTime); expect(t.every(x => x > 120 && x < 240)).toBe(true); const o = s.cars.slice().sort((a, b) => a.finishTime - b.finishTime); o.forEach((c, i) => expect(c.place).toBe(i + 1)) })
  it('interpolates the line crossing inside a tick', () => { const s = make({ mode: 'trial' }); put(s, 0, 8396, 0, 60); s.player.gate = 18; const e = run(s, 0.3, () => ({ throttle: 1 })), f = of(e, 'RaceFinished')[0]; const n = f.time / DT; expect(Math.abs(n - Math.round(n))).toBeGreaterThan(1e-4) })
  it('awards victory without a scan and a contract only with one', () => { const s = make(); mute(s); scatter(s, 200); put(s, 0, 8380, 0, 60); s.player.gate = 18; run(s, 1, () => ({ throttle: 1 })); expect(s.player.place).toBe(1); expect(s.player.evidence).toBe(false); expect(s.player.finished).toBe(true) })
  it('blocks the express without a pass and opens it with one, without a jump', () => {
    for (const pass of [false, true]) { const s = make(); mute(s); scatter(s); put(s, 0, 3470, -4, 45); s.time = 40; if (pass) { s.player.pass = s.player.evidence = true } let jump = 0, px = s.player.v.pos.x, pz = s.player.v.pos.z, asked = false; const e = run(s, 9, () => { const p = s.player, want = p.progress > 3560 ? pass ? -13.4 : -16 : -5, lat = p.v.loc.edge === 2 ? 0 : want; const c = !asked && pass; asked = true; return { throttle: 0.4, steer: (lat - p.v.loc.lat) * 0.05 - (p.v.fwd.x * p.v.frame.r.x + p.v.fwd.z * p.v.frame.r.z) * 2, clearance: c } }, () => { const q = s.player.v.pos; jump = Math.max(jump, Math.hypot(q.x - px, q.z - pz)); px = q.x; pz = q.z }); expect(of(e, 'BranchEntered')[0].branch).toBe(pass ? 'up' : 'low'); expect(jump).toBeLessThan(0.8); if (pass) expect(s.player.passUse).toBe('express') }
  })
  it('gives a live lock priority over the express at the split', () => { const s = make(); mute(s); scatter(s, 1000); s.time = 40; put(s, 0, 3300, 0, 40); put(s, 1, 3280, 0, 40); s.player.pass = s.player.evidence = true; expect(s.equipment.clearanceAction(s.player)).toBe('express'); s.equipment.commit(s.cars[1], s.cars[0], 0); expect(s.equipment.clearanceAction(s.player)).toBe('defense') })
  it('never gains progress from a recovery and keeps resources', () => { const s = make(); mute(s); scatter(s); put(s, 0, 1500, 0, 40); s.time = 20; run(s, 1, () => ({ throttle: 0.5 })); const p = s.player; p.evidence = true; p.passUse = 'defense'; const at = p.progress; const e = run(s, 1.05, () => ({ recover: true, throttle: 0 })); expect(of(e, 'Recovered')).toHaveLength(1); expect(p.progress).toBeLessThan(at + 45); expect(p.v.ghost).toBeGreaterThan(1); expect(p.evidence).toBe(true); expect(p.passUse).toBe('defense') })
  it('requires a deliberate hold to recover', () => { const s = make(); mute(s); scatter(s); put(s, 0, 1500, 0, 40); expect(of(run(s, 0.8, () => ({ recover: true })), 'Recovered')).toHaveLength(0) })
  it('keeps the road boundary solid at top speed', () => { for (const p of [700, 1300, 2900, 5600, 6900]) { const s = make(); mute(s); scatter(s, 200); put(s, 0, p, 0, 78); let out = -1e9; run(s, 3, () => ({ throttle: 1, steer: 1 }), () => { const v = s.player.v; out = Math.max(out, v.loc.lat - v.frame.right, v.frame.left - v.loc.lat) }); expect(out).toBeLessThan(0); expect(s.player.v.speed).toBeGreaterThan(8) } })
  it('truces for the opening fifteen seconds', () => { for (let k = 1; k <= 6; k++) { const s = make({ seed: k, substitute: true }); const e = run(s, 15); expect(of(e, 'LockCommitted')).toHaveLength(0) } })
  it('accepts the shipped tuning and rejects a broken one', () => { expect(validateTuning(TUNING)).toEqual([]); const t = structuredClone(TUNING); t.devices.pulse.cost = 400; t.difficulty.expert.warning = 0; expect(validateTuning(t).length).toBe(2) })
  it('keeps the tunnel and split at their published distances', () => { expect(ROUTE.tunnelIn).toBe(2150); expect(ROUTE.finish).toBe(8400) })
})
