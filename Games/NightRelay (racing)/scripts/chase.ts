// Does the field stay with a player who gets ahead? Seeded races with stand-in players of known speed, chase on and off.
//   node scripts/chase.ts [races=16] [difficulty=standard] [out.json]
import { fork } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { Chase } from '../src/ai/Chase.ts'
import { DT, TUNING, type DifficultyId } from '../src/data/tuning.ts'
import { idleInput, Simulation } from '../src/sim/Simulation.ts'

/** Base pace, pace limit, effort and error rate of the stand-in. `human` is quick on the straights and untidy in corners. */
const PLAYERS: Record<string, [base: number, limit: number, push: number, mistakes?: number]> = { casual: [0.92, 0.95, 0.12], steady: [0.93, 0.98, 0.28], human: [0.97, 1.02, 0.9, 1.6], owner: [0.94, 0.985, 0.55], quick: [0.97, 1.01, 0.9], ace: [1, 1.04, 1] }
export interface Row { who: string; on: boolean; seed: number; place: number; margin: number; at76: number; led: number; near: number; close: number; far: number; meanGap: number; lost: number; bumper: number; side: number; tried: number; made: number; shots: number; taken: number; oil: number; walls: number; contacts: number; pushMean: number; recoveries: number; pack: number }

/** Try other values without editing the file:  CHASE='{"charge":80}' node scripts/chase.ts */
if (process.env.CHASE) for (const d of Object.values(TUNING.difficulty)) Object.assign(d.chase, JSON.parse(process.env.CHASE))

function race(who: string, seed: number, d: DifficultyId, on: boolean): Row {
  const [base, limit, push, mistakes] = PLAYERS[who], sim = new Simulation({ seed, difficulty: d, mode: 'race', substitute: true, substitutePace: base, pacing: on }), p = sim.player, me = sim.drivers[0]!
  me.limit = limit; me.push = push; if (mistakes) Object.assign(me, { style: { ...me.style, mistakes } }); if (seed % 2) (me as unknown as { scanMood: number }).scanMood = 9 // Every other race on the port road.
  const r: Row = { who, on, seed, place: 6, margin: 0, at76: 0, led: 0, near: 0, close: 0, far: 0, meanGap: 0, lost: 0, bumper: 0, side: 0, tried: 0, made: 0, shots: 0, taken: 0, oil: 0, walls: 0, contacts: 0, pushMean: 0, recoveries: 0, pack: 0 }
  let was = false, armed = true, n = 0, pushN = 0; const input = idleInput()
  while (sim.phase !== 'over' && sim.time < 400) {
    sim.step(input)
    for (const e of sim.log.queue) { if (e.type === 'LockCommitted' && e.target === 0) r.shots++; if (e.type === 'PulseHit' && e.target === 0) r.taken++; if (e.type === 'SlickHit' && e.target === 0) r.oil++ } sim.log.queue.length = 0
    if (!r.at76 && p.progress > 7600) r.at76 = sim.time
    if (p.finished || sim.time < 8) continue
    const lead = p.place === 1; if (was && !lead) r.lost++; was = lead
    if (!lead) continue
    const g = Math.min(...sim.cars.slice(1).filter(c => !c.finished).map(c => Chase.gap(p, c))); n++; r.led += DT; r.meanGap += g; if (g < 1) r.near += DT; if (g < 1.6) r.close += DT; if (g > 3) r.far += DT
    r.pack += DT * sim.cars.slice(1).filter(c => !c.finished && Chase.gap(p, c) < 2.5).length
    const m = Math.min(...sim.cars.slice(1).filter(c => !c.finished).map(c => p.progress - c.progress)); if (m < 25) r.bumper += DT
    if (armed && m < 6) { r.side++; armed = false } else if (m > 10) armed = true
    for (const q of sim.drivers.slice(1)) { r.pushMean += q!.push; pushN++ }
  }
  r.meanGap = n ? r.meanGap / n : NaN; r.pushMean = pushN ? r.pushMean / pushN : 0; r.tried = sim.chase?.tried ?? 0; r.made = sim.chase?.made ?? 0; r.place = p.place; const o = sim.cars.slice(1).map(c => c.finishTime).sort((a, b) => a - b); r.margin = o[0] - p.finishTime
  r.walls = sim.cars.slice(1).reduce((a, c) => a + c.barrierHits, 0) / 5; r.recoveries = sim.cars.reduce((a, c) => a + c.recoveries, 0); r.contacts = p.contacts; return r
}

if (process.send) process.on('message', (m: { jobs: [string, number, boolean][]; d: DifficultyId }) => { process.send!(m.jobs.map(([w, s, on]) => race(w, s, m.d, on))); process.disconnect?.() })
else {
  const n = Number(process.argv[2] ?? 16), d = (process.argv[3] ?? 'standard') as DifficultyId, who = (process.env.WHO ?? Object.keys(PLAYERS).join()).split(','), jobs: [string, number, boolean][] = who.flatMap(w => [false, true].filter(on => on || !process.env.ONLY_ON).flatMap(on => Array.from({ length: n }, (_, i) => [w, i + 1, on] as [string, number, boolean])))
  const w = Math.min(jobs.length, Math.max(1, availableParallelism() >> 1)), rows = (await Promise.all(Array.from({ length: w }, (_, k) => new Promise<Row[]>((ok, no) => { const c = fork(fileURLToPath(import.meta.url)); c.on('message', m => ok(m as Row[])); c.on('exit', x => { if (x) no(new Error('worker exit ' + x)) }); c.send({ jobs: jobs.filter((_, i) => i % w === k), d }) })))).flat()
  const mean = (l: Row[], f: (r: Row) => number) => { const v = l.map(f).filter(Number.isFinite); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN }, sum = (l: Row[], f: (r: Row) => number) => l.reduce((a, r) => a + f(r), 0)
  console.log(`${d}, ${n} races each. Gaps are to the nearest rival while the player leads.`)
  console.log('player  chase | 7.6 km  | led s | gap s | <1 s  >3 s bumper pack | alongside lead lost moves made | locks hits oil | wins podiums | margin when won | walls/car contacts recov push')
  for (const q of who) for (const on of [false, true]) {
    const l = rows.filter(r => r.who === q && r.on === on), led = sum(l, r => r.led), won = l.filter(r => r.place === 1); if (!l.length) continue
    const pc = (f: (r: Row) => number) => (led ? sum(l, f) / led * 100 : 0).toFixed(0).padStart(3) + '%'
    console.log(`${q.padEnd(7)} ${on ? 'on ' : 'off'}   | ${mean(l, r => r.at76).toFixed(1)}   | ${mean(l, r => r.led).toFixed(0).padStart(4)}  | ${mean(l, r => r.meanGap).toFixed(2)}  | ${pc(r => r.near)}  ${pc(r => r.far)}  ${pc(r => r.bumper)}  ${(led ? sum(l, r => r.pack) / led : 0).toFixed(1)}  | ${mean(l, r => r.side).toFixed(1).padStart(5)}      ${mean(l, r => r.lost).toFixed(1).padStart(4)}    ${mean(l, r => r.tried).toFixed(1)}   ${mean(l, r => r.made).toFixed(1)}  | ${mean(l, r => r.shots).toFixed(1)}  ${mean(l, r => r.taken).toFixed(1)}  ${mean(l, r => r.oil).toFixed(1)} | ${String(won.length).padStart(2)}/${l.length}  ${String(l.filter(r => r.place <= 3).length).padStart(2)}/${l.length} | ${won.length ? mean(won, r => r.margin).toFixed(2) + ' s' : '  -   '}          | ${mean(l, r => r.walls).toFixed(2)}  ${mean(l, r => r.contacts).toFixed(1)}  ${sum(l, r => r.recoveries)}  ${mean(l, r => r.pushMean).toFixed(2)}`)
  }
  if (process.argv[4]) writeFileSync(process.argv[4], JSON.stringify(rows, null, 1))
}
