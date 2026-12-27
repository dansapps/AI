// Messy, human-like driving through the whole road, looking for exceptions, bad numbers and slow ticks.
//   node scripts/fuzz.ts [runs=48] [until=8400]
import { fork } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { availableParallelism } from 'node:os'
import { idleInput, Simulation } from '../src/sim/Simulation.ts'
import { DT, type DifficultyId } from '../src/data/tuning.ts'
import { LINES } from '../src/track/RacingLine.ts'
void LINES
function finite(o: unknown, path: string, depth: number, seen: Set<unknown>): string | null {
  if (typeof o === 'number') return Number.isNaN(o) ? path : null
  if (!o || typeof o !== 'object' || depth <= 0 || seen.has(o) || ArrayBuffer.isView(o)) return null
  seen.add(o); for (const [k, v] of Object.entries(o)) { const r = finite(v, path + '.' + k, depth - 1, seen); if (r) return r } return null
}
function run(seed: number, until: number) {
  const diff = (['touring', 'standard', 'expert'] as DifficultyId[])[seed % 3], style = seed % 6
  const sim = new Simulation({ seed, difficulty: diff, mode: 'race', pacing: true }), i = idleInput() as unknown as Record<string, number | boolean>
  let r = seed * 7919 + 1; const rnd = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648
  let steer = 0, tgt = 0, lat = 0, slow = 0, bad: string | null = null, err: string | null = null, max = 0, mode = 0, until2 = 0, tick = 0, ev = 0
  const keys = Object.keys(i).filter(k => typeof i[k] === 'boolean')
  while (sim.time < 260 && sim.player.progress < until && !sim.player.finished) {
    const p = sim.player, v = p.v
    if (sim.time > until2) { until2 = sim.time + 0.3 + rnd() * 2.5; mode = rnd() < [0.05, 0.15, 0.3, 0.5, 0.2, 0.1][style] ? 1 + Math.floor(rnd() * 5) : 0; lat = (rnd() - 0.5) * [2, 6, 12, 14, 8, 16][style]; for (const k of keys) i[k] = rnd() < 0.18 }
    const f = v.frame, e = v.loc.lat - lat, head = Math.atan2(v.fwd.x * f.r.x + v.fwd.z * f.r.z, v.fwd.x * f.t.x + v.fwd.z * f.t.z)
    tgt = -(e * 0.08 + head * 2.2) - f.kappa * 12
    if (mode === 1) tgt = 1; if (mode === 2) tgt = -1; if (mode === 5) tgt = rnd() * 2 - 1
    steer += Math.max(-0.05, Math.min(0.05, tgt - steer)); i.steer = Math.max(-1, Math.min(1, steer)); i.throttle = mode === 3 ? 0 : 1; i.brake = mode === 3 || (mode === 4 && rnd() < 0.5) ? 1 : 0
    if ('handbrake' in i) i.handbrake = mode === 4
    const t0 = performance.now()
    try { sim.step(i as never) } catch (x) { err = `${(x as Error).stack?.split('\n').slice(0, 4).join(' | ')} at p${p.progress.toFixed(0)} t${sim.time.toFixed(1)}`; break }
    const ms = performance.now() - t0; if (tick > 600) { max = Math.max(max, ms); if (ms > 8) slow++ } tick++
    if (tick % 4 === 0) { bad = finite(sim.cars, 'cars', 6, new Set()); if (bad) { bad += ` at p${p.progress.toFixed(0)} t${sim.time.toFixed(1)}`; break } }
    if (tick % 60 === 0) { const l: never[] = []; sim.drain(l); ev += l.length }
  }
  return { seed, style, diff, p: Math.round(sim.player.progress), t: +sim.time.toFixed(1), err, bad, slow, max: +max.toFixed(1), rec: sim.player.recoveries, walls: sim.player.barrierHits, ev }
}
if (process.send) process.on('message', (m: { s: number[]; u: number }) => { for (const s of m.s) process.send!(run(s, m.u)); process.disconnect?.() })
else {
  const n = Number(process.argv[2] ?? 48), u = Number(process.argv[3] ?? 8400), w = Math.min(n, Math.max(1, availableParallelism() >> 1)), all: ReturnType<typeof run>[] = []
  await Promise.all(Array.from({ length: w }, (_, k) => new Promise<void>(ok => { const c = fork(fileURLToPath(import.meta.url)); c.on('message', x => all.push(x as ReturnType<typeof run>)); c.on('exit', () => ok()); c.send({ s: Array.from({ length: n }, (_, j) => j + 1).filter(j => j % w === k), u }) })))
  all.sort((a, b) => a.seed - b.seed); console.log(`${all.length}/${n} runs reported, DT ${DT}`)
  for (const r of all.filter(r => r.err || r.bad)) console.log(JSON.stringify(r))
  console.log('errors', all.filter(r => r.err).length, 'bad numbers', all.filter(r => r.bad).length, 'reached end', all.filter(r => r.p > u - 5).length, 'slow ticks', all.reduce((a, r) => a + r.slow, 0), 'worst ms', Math.max(...all.map(r => r.max)), 'recoveries', all.reduce((a, r) => a + r.rec, 0), 'wall hits', all.reduce((a, r) => a + r.walls, 0))
}
