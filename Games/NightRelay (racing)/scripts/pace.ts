// Checks that a rival's clean time equals the reference time divided by the pace fraction.
import { idleInput, Simulation } from '../src/sim/Simulation.ts'
const lap = (pace: number, up: boolean) => { const s = new Simulation({ seed: 5, difficulty: 'standard', mode: 'trial', substitute: true, substitutePace: pace }), c = s.cars[0]; if (!up) c.pass = false; const d = s.drivers[0]!; const i = idleInput(); while (s.phase !== 'over' && s.time < 400) { c.energy = 0; s.step(i) } void d; return c.finishTime }
const ref = { low: lap(1, false), up: lap(1, true) }; console.log('clean reference without overdrive', ref.low.toFixed(2), ref.up.toFixed(2))
for (const p of [0.87, 0.9, 0.93, 0.97]) { const t = lap(p, false); console.log('pace', p, 'time', t.toFixed(2), 'effective', (ref.low / t).toFixed(3)) }
