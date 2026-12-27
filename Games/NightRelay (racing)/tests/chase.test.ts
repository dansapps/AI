import { describe, expect, it } from 'vitest'
import { Chase } from '../src/ai/Chase.ts'
import type { Driver } from '../src/ai/Driver.ts'
import { DT, TUNING, type DifficultyId } from '../src/data/tuning.ts'
import type { CarState } from '../src/sim/CarState.ts'
import { idleInput, Simulation } from '../src/sim/Simulation.ts'

/** A race with a stand-in of known speed in the player's seat. */
function start(seed: number, o: { on?: boolean; d?: DifficultyId; base?: number; limit?: number; push?: number } = {}): Simulation {
  const s = new Simulation({ seed, difficulty: o.d ?? 'standard', mode: 'race', substitute: true, substitutePace: o.base ?? 0.97, pacing: o.on ?? true }), me = s.drivers[0]!
  me.limit = o.limit ?? 1.02; me.push = o.push ?? 0.9; return s
}
function drive(s: Simulation, each: () => void): void { const i = idleInput(); while (!s.player.finished && s.time < 300) { s.step(i); each(); s.log.queue.length = 0 } }
const nearest = (s: Simulation): number => Math.min(...s.cars.slice(1).filter(c => !c.finished).map(c => Chase.gap(s.player, c)))

describe('rivals after they have been passed', () => {
  it('stay with a fast leader who used to drive away', () => {
    const run = (on: boolean) => { let sum = 0, close = 0, n = 0; for (const seed of [7, 8, 10, 14]) { // Races in which the stand-in leads for a long time.
      const s = start(seed, { on }); drive(s, () => { if (s.time > 8 && s.player.place === 1) { const g = nearest(s); sum += g; n++; if (g < 1.2) close++ } }) } return { gap: sum / n, close: close / n, led: n * DT / 4 } }
    const off = run(false), on = run(true); expect(on.led).toBeGreaterThan(60); expect(off.gap).toBeGreaterThan(2); expect(on.gap).toBeLessThan(1); expect(on.gap).toBeLessThan(off.gap * 0.55); expect(on.close).toBeGreaterThan(0.6)
  })
  it('get no grip, power, speed or charge from the chase: it may only set effort', () => {
    const s = start(2); while (s.time < 70) { s.step(idleInput()); s.log.queue.length = 0 }
    const locked = <T extends object>(o: T): T => new Proxy(o, { get: (t, k) => { const v = Reflect.get(t, k); return v && typeof v === 'object' ? locked(v as object) : typeof v === 'function' ? (v as () => unknown).bind(t) : v }, set: (_t, k) => { throw new Error('the chase wrote to ' + String(k)) } })
    const wrote = new Set<string>(), hands = (d: Driver): Driver => new Proxy(d, { get: (t, k) => k === 'car' ? locked(t.car) : Reflect.get(t, k) as unknown, set: (t, k, v) => { wrote.add(String(k)); return Reflect.set(t, k, v) } })
    const chase = new Chase('standard', s.drivers.slice(1)), player = locked(s.player) as CarState; for (let i = 0; i < 60; i++) chase.update(0.1, player, s.drivers.slice(1).map(d => hands(d!)))
    expect([...wrote].sort()).toEqual(['floor', 'hunting', 'push', 'striking'])
  })
  it('pay for every second of overdrive and never outrun the engine', () => {
    const s = start(4), last = s.cars.map(() => 0); let boosted = 0
    drive(s, () => s.cars.forEach((c, i) => {
      if (!i) return
      if (c.v.boosting) { boosted++; expect(c.energy).toBeGreaterThan(0) }
      expect(c.v.torqueScale).toBeLessThanOrEqual(1); expect(c.v.draft).toBeLessThanOrEqual(1); expect(c.v.speed).toBeLessThan(84)
      const a = (c.v.fwdSpeed - last[i]) / DT; if (c.v.fwdSpeed > 45 && last[i] > 45 && c.v.contactForce < 1 && c.v.ghost === 0 && Math.abs(a) < 40) expect(a).toBeLessThan(7.5); last[i] = c.v.fwdSpeed
    }))
    expect(boosted).toBeGreaterThan(120)
  })
  it('take turns: one move at a time, with a breather in between', () => {
    const t = TUNING.difficulty.standard.chase, s = start(8), ends: number[] = [], starts: number[] = []; let was = -1
    drive(s, () => { const now = s.chase!.striker; expect(s.drivers.filter(d => d?.striking).length).toBeLessThanOrEqual(1); if (now !== was) { if (was >= 0) ends.push(s.time); if (now >= 0) starts.push(s.time); was = now } })
    expect(starts.length).toBeGreaterThan(0); starts.forEach((at, i) => { if (i) expect(at - ends[i - 1]).toBeGreaterThan(t.rest - 0.2); if (ends[i]) expect(ends[i] - at).toBeLessThan(t.strike / 0.35 + 0.3) })
  })
  it('leave someone who is still climbing through the field alone', () => {
    const s = start(3, { base: 0.86, limit: 0.86, push: 0 }); let low = 0
    drive(s, () => { if (s.player.place >= 4 && s.time > 12) { low++; if (s.tick % 120 === 0) for (const d of s.drivers.slice(1)) if (d!.car.progress < s.player.progress - 40) expect(d!.push).toBeLessThan(0.05) } }); expect(low).toBeGreaterThan(1000)
  })
  it('do not ram the leader from behind', () => {
    let rear = 0, races = 0; for (const seed of [1, 5, 9, 13]) { const s = start(seed); races++; drive(s, () => { for (const e of s.log.queue) if (e.type === 'CarContact' && (e.car === 0 || e.target === 0)) { const o = s.cars[e.car === 0 ? e.target : e.car]; if (o.progress < s.player.progress && Math.abs(o.v.loc.lat - s.player.v.loc.lat) < 1.5) rear++ } }) }
    expect(rear / races).toBeLessThanOrEqual(0.5)
  })
  it('are never chased up in time trials, practice or with the setting off', () => {
    for (const mode of ['trial', 'practice'] as const) expect(new Simulation({ seed: 1, difficulty: 'standard', mode, pacing: true }).chase).toBeNull()
    expect(new Simulation({ seed: 1, difficulty: 'expert', mode: 'race', pacing: false }).chase).toBeNull()
  })
})
