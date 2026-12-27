// Accessibility proxy: a simulated novice on a keyboard. On/off keys only, late reactions, early braking, no gadgets.
// This does not replace human play testing.   node scripts/beginner.ts [runs=6] [skill=0.88]
import { idleInput, Simulation } from '../src/sim/Simulation.ts'
import { keySteer, shapeSteer } from '../src/input/Input.ts'
import { LINES, lineIndex, sampleLine } from '../src/track/RacingLine.ts'
import { DT, type DifficultyId } from '../src/data/tuning.ts'
const runs = Number(process.argv[2] ?? 6), skill = Number(process.argv[3] ?? 0.88), L = LINES.low
for (const d of ['touring', 'standard', 'expert'] as DifficultyId[]) {
  const rows: string[] = []; let podium = 0, walls = 0, time = 0
  for (let seed = 1; seed <= runs; seed++) {
    const sim = new Simulation({ seed, difficulty: d, mode: 'race', pacing: process.env.PACING !== '0' }), p = sim.player, late: { dir: number; gas: boolean; brake: boolean }[] = []; let st = 0
    while (!p.finished && sim.time < 400) {
      const v = Math.max(5, p.v.fwdSpeed), i = lineIndex(L, p.v.loc.edge, p.v.loc.s), look = 0.75, ahead = i + v * look / 4, f = p.v.frame
      // Aims at a point ahead in the lane, like a person watching the road, 220 ms late.
      const want = sampleLine(L, 'lat', ahead) * 0.75, head = p.v.fwd.x * f.r.x + p.v.fwd.y * f.r.y + p.v.fwd.z * f.r.z, slip = (p.v.vel.x * f.r.x + p.v.vel.z * f.r.z) / v
      const need = -sampleLine(L, 'kappa', i + v * 0.35 / 4) * v * v / 9.6 + (want - p.v.loc.lat) * 0.11 - (head + slip) * 3.4
      const vt = Math.min(sampleLine(L, 'speed', i + v * 0.35 / 4), sampleLine(L, 'laneSpeed', i + v * 0.35 / 4)) * skill
      late.push({ dir: need > shapeSteer(st) + 0.1 ? 1 : need < shapeSteer(st) - 0.1 ? -1 : 0, gas: v < vt, brake: v > vt + 2.5 }); const k = late.length > 26 ? late.shift()! : { dir: 0, gas: true, brake: false }
      st = keySteer(st, k.dir, DT, 1); sim.step({ ...idleInput(), steer: shapeSteer(st), throttle: k.gas ? 1 : 0, brake: k.brake ? 1 : 0 }); sim.log.queue.length = 0
    }
    rows.push(`P${p.place}`); podium += p.place <= 3 ? 1 : 0; walls += p.barrierHits; time += p.finishTime
  }
  console.log(d.padEnd(9), rows.join(' '), '| podiums', podium + '/' + runs, '| mean time', (time / runs).toFixed(1), '| barrier hits per run', (walls / runs).toFixed(1))
}
