// Seeded AI-only races with a neutral driver in the player's slot. Seeds run in parallel worker processes.
//   node scripts/batch.ts [races=20] [difficulty=standard] [out.json]
import { fork } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import type { GameEvent } from '../src/core/events.ts'
import { TUNING, type DifficultyId } from '../src/data/tuning.ts'
import { idleInput, Simulation } from '../src/sim/Simulation.ts'

function run(seed: number, difficulty: DifficultyId) {
  const sim = new Simulation({ seed, difficulty, mode: 'race', substitute: true, substitutePace: 0.95, pacing: true })
  const input = idleInput(), ev: GameEvent[] = [], bad: string[] = []
  let maxLat = 0, off = 0
  while (sim.phase !== 'over' && sim.time < 400) {
    sim.step(input)
    for (const c of sim.cars) {
      const over = Math.max(c.v.loc.lat - c.v.frame.right, c.v.frame.left - c.v.loc.lat); if (over > 0) off++; maxLat = Math.max(maxLat, over)
      if (!Number.isFinite(c.v.pos.x + c.energy) || c.energy < 0 || c.energy > TUNING.energy.capacity) bad.push(`state t${sim.time.toFixed(1)} ${c.name}`)
    }
    if (sim.equipment.locks.filter(l => l.to === 0).length > 1) bad.push(`two locks on player t${sim.time.toFixed(1)}`)
  }
  sim.drain(ev)
  const count: Record<string, number> = {}, gaps: number[] = [], warn: number[] = []
  let last = -1e9, slickOnPlayer = 0, oilWalls = 0; const oiled = new Map<number, number>()
  const commit = new Map<number, number>()
  for (const e of ev) {
    count[e.type] = (count[e.type] ?? 0) + 1
    if (e.type === 'LockCommitted' && e.target === 0) { if (last > -1e8) gaps.push((e.tick - last) / 120); last = e.tick; commit.set(e.lock, e.tick) }
    if (e.type === 'SlickHit') { oiled.set(e.target, e.tick); if (e.target === 0) slickOnPlayer++ }
    if (e.type === 'BarrierHit' && e.tick - (oiled.get(e.car) ?? -1e9) < 360) oilWalls++
    if (e.type === 'LockEnded' && e.how === 'hit' && commit.has(e.lock)) warn.push((e.tick - commit.get(e.lock)!) / 120)
  }
  const cars = sim.cars.map(c => ({ name: c.name, place: c.place, time: c.finishTime, finished: c.finished, route: c.route, walls: c.barrierHits, scrapes: c.scrapes, contacts: c.contacts, passes: c.overtakes, taken: c.attacksTaken, landed: c.attacksLanded, defenses: c.defenses, recoveries: c.recoveries, evidence: c.evidence, splits: c.splits }))
  const t = cars.filter(c => c.finished).map(c => c.time).sort((a, b) => a - b)
  return { seed, cars, count, slickOnPlayer, oilWalls, attackGaps: gaps, warnings: warn, spread: t[t.length - 1] - t[0], bad, offTicks: off, maxOver: maxLat }
}

if (process.send) process.on('message', (m: { seeds: number[]; d: DifficultyId }) => { process.send!(m.seeds.map(s => run(s, m.d))); process.disconnect?.() })
else {
  const n = Number(process.argv[2] ?? 20), d = (process.argv[3] ?? 'standard') as DifficultyId, out = process.argv[4]
  const w = Math.min(n, Math.max(1, availableParallelism() >> 2)), t0 = performance.now()
  const parts = await Promise.all(Array.from({ length: w }, (_, k) => new Promise<ReturnType<typeof run>[]>((ok, no) => {
    const p = fork(fileURLToPath(import.meta.url)); p.on('message', m => ok(m as ReturnType<typeof run>[])); p.on('error', no); p.on('exit', c => { if (c) no(new Error('worker exit ' + c)) })
    p.send!({ seeds: Array.from({ length: n }, (_, i) => i + 1).filter(i => i % w === k), d })
  })))
  const all = parts.flat().sort((a, b) => a.seed - b.seed), cars = all.flatMap(r => r.cars)
  const mean = (a: number[]) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN
  const names = [...new Set(cars.map(c => c.name))]
  console.log(`${n} races (${d}) in ${((performance.now() - t0) / 1000).toFixed(1)} s, ${w} workers`)
  console.log('finish rate', cars.filter(c => c.finished).length + '/' + cars.length, '| recoveries', cars.reduce((a, c) => a + c.recoveries, 0), '| field spread mean', mean(all.map(r => r.spread)).toFixed(1), 's')
  for (const k of names) { const c = cars.filter(x => x.name === k); console.log(k.padEnd(11), 'avg place', mean(c.map(x => x.place)).toFixed(1), 'time', mean(c.map(x => x.time)).toFixed(1), 'express', c.filter(x => x.route === 'up').length, 'passes', mean(c.map(x => x.passes)).toFixed(1), 'walls', mean(c.map(x => x.walls)).toFixed(2), 'scrapes', mean(c.map(x => x.scrapes)).toFixed(1), 'contacts', mean(c.map(x => x.contacts)).toFixed(1), 'hit', mean(c.map(x => x.taken)).toFixed(1), 'landed', mean(c.map(x => x.landed)).toFixed(1), 'def', mean(c.map(x => x.defenses)).toFixed(1), 'wins', c.filter(x => x.place === 1).length) }
  const s3 = (r: string) => mean(cars.filter(c => c.route === r && c.splits.length > 2).map(c => c.splits[2] - c.splits[1]))
  console.log('harbor sector: express', s3('up').toFixed(2), 's, port road', s3('low').toFixed(2), 's')
  const g = all.flatMap(r => r.attackGaps), wn = all.flatMap(r => r.warnings)
  console.log('attacks on player per race', mean(all.map(r => r.attackGaps.length + 1)).toFixed(1), 'min spacing', Math.min(...g).toFixed(2), 's | shortest warning before a hit', Math.min(...wn).toFixed(3), 's')
  const n0 = (k: string) => mean(all.map(r => r.count[k] ?? 0)); console.log('oil per race: dropped', n0('SlickDropped').toFixed(1), 'hit', n0('SlickHit').toFixed(1), '| on the player', mean(all.map(r => r.slickOnPlayer)).toFixed(1), '| walls within 3 s of oil', mean(all.map(r => r.oilWalls)).toFixed(2))
  console.log('invariant failures', all.flatMap(r => r.bad).length, all.flatMap(r => r.bad).slice(0, 4), '| ticks with a center outside the road', all.reduce((a, r) => a + r.offTicks, 0), 'max', Math.max(...all.map(r => r.maxOver)).toFixed(2))
  if (out) writeFileSync(out, JSON.stringify(all, null, 1))
}
