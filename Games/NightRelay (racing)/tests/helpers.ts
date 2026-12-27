import type { GameEvent } from '../src/core/events.ts'
import { DT } from '../src/data/tuning.ts'
import { idleInput, type PlayerInput, Simulation, type SimOptions } from '../src/sim/Simulation.ts'
import { type Branch, newLoc, TRACK } from '../src/track/TrackGraph.ts'

/** A race that starts immediately, with rivals parked out of the way unless a test places them. */
export function make(o: Partial<SimOptions> = {}): Simulation { const s = new Simulation({ seed: 1, difficulty: 'standard', mode: 'race', formation: 0, ...o }); s.step(idleInput()); s.drain([]); return s }
export function put(s: Simulation, i: number, p: number, lat: number, speed: number, branch: Branch = 'low'): void {
  const l = TRACK.fromProgress(p, branch, newLoc()), c = s.cars[i]; c.v.place(l.edge, l.s, lat, speed); c.progress = c.bestProgress = p; c.safeEdge = l.edge; c.safeS = l.s; if (branch === 'up') c.reserved = true
}
/** Freeze AI decisions so a scene can be built by hand. */
export function mute(s: Simulation): void { for (const c of s.cars) Object.assign(c.v.controls, { throttle: 0, brake: 0, steer: 0 }); for (let i = 1; i < s.cars.length; i++) s.drivers[i] = { update() { /* scripted */ }, cruiseFor() { /* scripted */ }, onLure() { /* scripted */ }, reset() { /* scripted */ }, wantsPlayer: false, intentTime: 0, ease: 1, car: s.cars[i], plan: 'hold' } as unknown as Simulation['drivers'][number] }
export function scatter(s: Simulation, from = 6000): void { for (let i = 1; i < s.cars.length; i++) put(s, i, from + i * 60, 0, 0) }
export function run(s: Simulation, seconds: number, input: (t: number) => Partial<PlayerInput> = () => ({}), each?: () => void): GameEvent[] {
  const ev: GameEvent[] = [], n = Math.round(seconds / DT)
  for (let i = 0; i < n; i++) { s.step({ ...idleInput(), ...input(i * DT) }); each?.() }
  s.drain(ev); return ev
}
export const of = <K extends GameEvent['type']>(e: GameEvent[], t: K): Extract<GameEvent, { type: K }>[] => e.filter(x => x.type === t) as Extract<GameEvent, { type: K }>[]
/** Hold a car level with another by copying its speed. */
export function pace(s: Simulation, i: number, j: number): void { const a = s.cars[i].v, b = s.cars[j].v, v = b.fwdSpeed; a.vel.x = a.fwd.x * v; a.vel.y = a.fwd.y * v; a.vel.z = a.fwd.z * v }
