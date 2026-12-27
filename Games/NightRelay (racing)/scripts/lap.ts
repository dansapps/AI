// Clean reference laps for both branches, without traffic.  node scripts/lap.ts [pace] [trace]
import { idleInput, Simulation } from '../src/sim/Simulation.ts'
import { LINES, lineIndex, sampleLine } from '../src/track/RacingLine.ts'
const pace = Number(process.argv[2] ?? 1), trace = process.argv[3] === 'trace'
for (const branch of ['low', 'up'] as const) {
  const sim = new Simulation({ seed: 5, difficulty: 'standard', mode: 'trial', substitute: true, substitutePace: pace })
  const c = sim.cars[0]; if (branch === 'low') c.pass = false
  const input = idleInput(); let worst = 0, at = 0
  while (sim.phase !== 'over' && sim.time < 400) {
    sim.step(input)
    const L = LINES[branch], i = lineIndex(L, c.v.loc.edge, c.v.loc.s), err = Math.abs(c.v.loc.lat - sampleLine(L, 'lat', i))
    if (err > worst && Math.abs(sampleLine(L, 'kappa', i)) > 0.003) { worst = err; at = c.progress }
    if (trace && c.progress > 3500 && c.progress < 5600 && sim.tick % 120 === 0) console.log(branch, c.progress.toFixed(0), 'v', (c.v.speed * 3.6).toFixed(0), 'target', (sampleLine(L, 'speed', i) * 3.6).toFixed(0), 'lat', c.v.loc.lat.toFixed(1), 'line', sampleLine(L, 'lat', i).toFixed(1), 'lo', sampleLine(L, 'lo', i).toFixed(1), 'hi', sampleLine(L, 'hi', i).toFixed(1), sim.drivers[0]!.plan, 'g', (c.v.gx / 9.81).toFixed(2), 'boost', c.v.boosting)
  }
  console.log(branch.padEnd(4), 'time', c.finishTime.toFixed(2), 'sectors', c.splits.map((s, i) => (s - (c.splits[i - 1] ?? 0)).toFixed(2)).join(' '), 'walls', c.barrierHits, c.scrapes, 'worst corner line error', worst.toFixed(2), 'm at', at.toFixed(0))
}
