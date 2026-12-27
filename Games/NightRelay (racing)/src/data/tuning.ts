import raw from './tuning.json' with { type: 'json' }

export type Tuning = typeof raw
export type DifficultyId = keyof Tuning['difficulty']
export type DriverStyle = Tuning['drivers'][number]

/** Range checks for designer-editable values. Throws one readable list rather than failing mid-race. */
export function validateTuning(t: Tuning): string[] {
  const bad: string[] = []
  const need = (path: string, v: unknown, lo: number, hi: number) => {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) bad.push(`${path}=${String(v)} (expected ${lo}…${hi})`)
  }
  need('physics.hz', t.physics.hz, 60, 480)
  need('physics.maxSubsteps', t.physics.maxSubsteps, 1, 16)
  const v = t.vehicle
  need('vehicle.mass', v.mass, 800, 2600); need('vehicle.wheelbase', v.wheelbase, 2, 3.4); need('vehicle.track', v.track, 1.3, 2)
  need('vehicle.dryGrip', v.dryGrip, 0.5, 2); need('vehicle.wetGrip', v.wetGrip, 0.4, v.dryGrip)
  need('vehicle.springK', v.springK, 2e4, 2e5); need('vehicle.damperC', v.damperC, 1000, 2e4)
  need('vehicle.gears.length', v.gears.length, 7, 7)
  v.gears.forEach((g, i) => { if (i && g >= v.gears[i - 1]) bad.push(`vehicle.gears[${i}] must be lower than the gear before it`) })
  need('energy.capacity', t.energy.capacity, 10, 1000); need('energy.regen', t.energy.regen, 0, 100)
  for (const k of ['pulse', 'decoy', 'shield', 'slick'] as const) {
    need(`devices.${k}.cost`, t.devices[k].cost, 0, t.energy.capacity); need(`devices.${k}.cooldown`, t.devices[k].cooldown, 0.1, 60)
  }
  need('devices.scanner.holdTime', t.devices.scanner.holdTime, 0.1, 10); need('devices.scanner.range', t.devices.scanner.range, 5, 200)
  const o = t.devices.slick; need('devices.slick.grip', o.grip, 0, 0.65); need('devices.slick.drive', o.drive, 0, 0.8); need('devices.slick.drag', o.drag, 0, 8); need('devices.slick.slither', o.slither, 0, 6); need('devices.slick.coat', o.coat, 0.1, 4); need('devices.slick.width', o.width, 1, 6); need('devices.slick.length', o.length, 1, 30)
  need('devices.pulse.halfAngleDeg', t.devices.pulse.halfAngleDeg, 1, 60)
  t.devices.decoy.conviction.forEach((c, i) => need(`devices.decoy.conviction[${i}]`, c, 0, 1))
  for (const [k, d] of Object.entries(t.difficulty)) {
    need(`difficulty.${k}.warning`, d.warning, 0.5, 6); need(`difficulty.${k}.attackGap`, d.attackGap, 0, 60)
    need(`difficulty.${k}.pace0`, d.pace[0], 0.5, 1); need(`difficulty.${k}.pace1`, d.pace[1], d.pace[0], 1)
    need(`difficulty.${k}.chase.limit0`, d.chase.limit[0], 0.7, 1.06); need(`difficulty.${k}.chase.limit1`, d.chase.limit[1], d.chase.limit[0], 1.06); need(`difficulty.${k}.chase.gap`, d.chase.gap, 0.2, 5); need(`difficulty.${k}.chase.resist`, d.chase.resist, 0, 1); need(`difficulty.${k}.chase.charge`, d.chase.charge, 0, t.energy.capacity); need(`difficulty.${k}.chase.spread`, d.chase.spread, 0, 3); need(`difficulty.${k}.chase.strike`, d.chase.strike, 0, 60); need(`difficulty.${k}.chase.sprint`, d.chase.sprint, 0, 3000); need(`difficulty.${k}.chase.effort`, d.chase.effort, 0, 1); need(`difficulty.${k}.chase.settle`, d.chase.settle, 0.02, 5); need(`difficulty.${k}.chase.rest`, d.chase.rest, 0, 120)
    need(`difficulty.${k}.reaction0`, d.reaction[0], 0.05, 2); need(`difficulty.${k}.reaction1`, d.reaction[1], d.reaction[0], 2)
  }
  if (t.drivers.length !== 5) bad.push('drivers must list exactly five rivals')
  t.drivers.forEach(d => { need(`drivers.${d.id}.pace`, d.pace, 0, 1); need(`drivers.${d.id}.aggression`, d.aggression, 0, 1) })
  t.weather.zones.forEach((z, i) => { need(`weather.zones[${i}].rain`, z.rain, 0, 1); if (z.to <= z.from) bad.push(`weather.zones[${i}] is empty`) })
  return bad
}

const problems = validateTuning(raw)
if (problems.length) throw new Error('Invalid tuning.json:\n' + problems.join('\n'))
export const TUNING: Tuning = raw
export const DT = 1 / raw.physics.hz
