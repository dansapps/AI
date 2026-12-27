// Headless race runner.  node scripts/race.ts [seed] [difficulty] [mode]
import { DT } from '../src/data/tuning.ts'
import { type GameEvent } from '../src/core/events.ts'
import { idleInput, Simulation, type Mode } from '../src/sim/Simulation.ts'
import type { DifficultyId } from '../src/data/tuning.ts'
const seed = Number(process.argv[2] ?? 1), difficulty = (process.argv[3] ?? 'standard') as DifficultyId, mode = (process.argv[4] ?? 'race') as Mode
const sim = new Simulation({ seed, difficulty, mode, substitute: true, substitutePace: Number(process.argv[5] ?? 0.96), pacing: true })
const ev: GameEvent[] = [], count: Record<string, number> = {}, input = idleInput()
const t0 = performance.now()
while (sim.phase !== 'over' && sim.time < 420) {
  sim.step(input)
  if (process.argv[6] === 'trace' && sim.tick % 360 === 0) console.log(sim.time.toFixed(0).padStart(4), sim.cars.map((c, i) => `${c.name.slice(0, 4)} ${c.progress.toFixed(0)} ${(c.v.speed * 3.6).toFixed(0)} l${c.v.loc.lat.toFixed(1)} e${c.energy.toFixed(0)} ${sim.drivers[i]?.plan}`).join(' | '))
}
sim.drain(ev)
for (const e of ev) { count[e.type] = (count[e.type] ?? 0) + 1 }
console.log(`seed ${seed} ${difficulty} ${mode}: ${sim.tick} ticks in ${(performance.now() - t0).toFixed(0)} ms, sim ${(sim.tick * DT).toFixed(1)} s`)
for (const i of sim.order) { const c = sim.cars[i]; console.log(`${c.place} ${c.name.padEnd(11)} ${c.finishTime.toFixed(3)} top ${(c.topSpeed * 3.6).toFixed(0)} route ${c.route} walls ${c.barrierHits}/${c.scrapes} contacts ${c.contacts} passes ${c.overtakes} hit ${c.attacksTaken} landed ${c.attacksLanded} def ${c.defenses} rec ${c.recoveries} ev ${c.evidence} splits ${c.splits.map(s => s.toFixed(1)).join(' ')}`) }
console.log(JSON.stringify(count))
