import { clamp, dot3, Rng, sat, smooth } from '../core/math.ts'
import { EventLog, type GameEvent } from '../core/events.ts'
import { DT, TUNING, type DifficultyId } from '../data/tuning.ts'
import { GATES, ROUTE, SECTORS, TRACK } from '../track/TrackGraph.ts'
import { Chase } from '../ai/Chase.ts'
import { Driver, type TacticalView } from '../ai/Driver.ts'
import { CarState } from './CarState.ts'
import { barrierContacts, carContact } from './Contacts.ts'
import { Equipment, roadGap } from './Equipment.ts'
import type { Assists } from './Vehicle.ts'

export type Mode = 'race' | 'trial' | 'practice'
export type Phase = 'formation' | 'racing' | 'over'

export interface PlayerInput {
  throttle: number; brake: number; steer: number; handbrake: boolean
  scan: boolean; boost: boolean; aero: boolean; recover: boolean
  /** Edges: true for exactly one tick per press. */
  pulse: boolean; decoy: boolean; shield: boolean; clearance: boolean; visor: boolean; cycle: boolean; slick: boolean
}
export const idleInput = (): PlayerInput => ({ throttle: 0, brake: 0, steer: 0, handbrake: false, scan: false, boost: false, aero: false, recover: false, pulse: false, decoy: false, shield: false, clearance: false, visor: false, cycle: false, slick: false })

export interface SimOptions {
  seed: number; difficulty: DifficultyId; mode: Mode
  assists?: Partial<Assists>; reserveAssist?: boolean; pacing?: boolean
  /** Replaces the human with a neutral driver for automated runs. */
  substitute?: boolean; substitutePace?: number
  formation?: number
}

export interface Threat { car: number; bearing: number; range: number; lock: number; left: number; duration: number }

const GRID: Record<string, [ds: number, lat: number]> = { moss: [45, -4.4], kite: [34, 0.2], lux: [23, -4.4], vale: [6, 4.4], player: [0, 0], rook: [-17, -3.6] }
const NEUTRAL = { id: 'sub', name: 'Substitute', pace: 0.6, brakeLate: 0, aggression: 0.5, defend: 0.5, draft: 0.5, outside: 0.4, express: 0.7, energyCare: 0.4, mistakes: 0.2, note: '' }
export const FORMATION_SPEED = 20

/**
 * Fixed-step world. The tick order is: commands, defenses, attacks, locks and status, forces,
 * contacts, race rules, threat monitor. Rendering never writes here.
 */
export class Simulation {
  readonly opts: SimOptions
  readonly cars: CarState[] = []
  readonly drivers: (Driver | null)[] = []
  readonly log = new EventLog()
  readonly equipment: Equipment
  readonly rng: Rng
  tick = 0; time = 0; phase: Phase = 'formation'; formationLeft: number
  order: number[] = []
  /** Threat information for the player's car. */
  threat: Threat | null = null; pursuit = false
  private pursuitFor = 0; private clearFor = 0
  private reservation = -1; private lastPlayerAttack = -99
  /** Rivals the player has passed push harder. Off in time trials, practice and when pacing help is switched off. */
  readonly chase: Chase | null
  private easeUntil = 0; private prevPlace: number[] = []
  gustPhase: number
  finishProgress: number
  overTimer = 0

  constructor(opts: SimOptions) {
    this.opts = opts
    this.rng = new Rng(opts.seed)
    this.formationLeft = opts.formation ?? 2.4
    this.gustPhase = this.rng.range(0, 40)
    this.finishProgress = opts.mode === 'practice' ? 3500 : ROUTE.finish
    const roster = opts.mode === 'trial' ? [] : opts.mode === 'practice' ? TUNING.drivers.filter(d => d.id === 'vale' || d.id === 'rook') : TUNING.drivers
    const base = opts.mode === 'practice' ? 700 : -112
    const add = (name: string, key: string, driver: ((c: CarState) => Driver) | null) => {
      const c = new CarState(this.cars.length, name, opts.seed)
      const [ds, lat] = GRID[key]
      const l = TRACK.fromProgress(base + ds, 'low', { edge: 0, s: 0, lat: 0, h: 0 })
      c.v.place(l.edge, l.s, lat, opts.mode === 'practice' ? 45 : 0.5)
      c.safeEdge = l.edge; c.safeS = l.s; c.progress = c.bestProgress = TRACK.progress(l.edge, l.s)
      c.gate = GATES.findIndex(g => g > c.progress)
      c.v.onShift = (gear, up) => this.log.emit('ShiftStarted', { car: c.index, gear, up })
      this.cars.push(c); this.drivers.push(driver ? driver(c) : null)
    }
    const diff = TUNING.difficulty[opts.difficulty]
    const mk = (style: typeof NEUTRAL, pace: number) => (c: CarState) => new Driver(c, style, pace, diff.reaction as [number, number], opts.seed)
    add('You', 'player', opts.substitute ? mk(NEUTRAL, opts.substitutePace ?? 0.96) : null)
    Object.assign(this.cars[0].v.assists, opts.assists ?? {}); this.cars[0].reserveAssist = opts.reserveAssist ?? false
    for (const d of roster) add(d.name, d.id, mk(d, diff.pace[0] + (diff.pace[1] - diff.pace[0]) * d.pace))
    this.equipment = new Equipment(this.cars, this.log, opts.difficulty)
    this.chase = opts.pacing && opts.mode === 'race' ? new Chase(opts.difficulty, this.drivers.slice(1)) : null
    this.equipment.onLure = (car, d) => this.drivers[car]?.onLure(d, this.time)
    if (opts.mode === 'trial') { this.cars[0].evidence = true; this.cars[0].pass = true }
    this.rank(); this.prevPlace = this.cars.map(c => c.place)
  }

  get player(): CarState { return this.cars[0] }
  get truce(): boolean { return this.phase !== 'racing' || this.time < (this.opts.mode === 'practice' ? 8 : TUNING.combat.openingTruce) }

  /** Lateral wind force at a place on the bridge. A windsock shows the same function a moment earlier. */
  gust(p: number, t: number): number {
    const zone = smooth(ROUTE.bridgeIn + 80, ROUTE.bridgeIn + 220, p) * (1 - smooth(ROUTE.bridgeOut - 160, ROUTE.bridgeOut - 30, p))
    if (zone <= 0) return 0
    const x = (t + this.gustPhase) / 8.5 + Math.floor(p / 520) * 0.37, i = Math.floor(x), u = x - i
    const h = Math.sin(i * 127.1 + 3.7) * 43758.5453, r = h - Math.floor(h)
    return zone * (r > 0.5 ? 1 : -1) * (0.55 + 0.45 * Math.abs(r - 0.5) * 2) * smooth(0.1, 0.2, u) * (1 - smooth(0.32, 0.46, u))
  }

  step(input: PlayerInput): void {
    this.tick++; this.log.tick = this.tick
    const live = this.phase === 'racing'
    if (this.phase === 'formation') {
      this.formationLeft -= DT
      if (this.formationLeft <= 0) { this.phase = 'racing'; this.time = 0; this.log.emit('RaceStarted', {}) }
    } else this.time += DT

    this.command(input, live)
    for (const c of this.cars) this.equipment.defend(c, live && !c.finished)
    for (const c of this.cars) { this.equipment.aim(c, this.tick); this.equipment.attack(c, live && !c.finished, this.truce) }
    this.equipment.update()
    this.syncReservation()

    this.drafts()
    for (const c of this.cars) {
      c.v.wind = this.gust(c.progress, this.time) * 2500
      c.v.step()
      c.topSpeed = Math.max(c.topSpeed, c.v.speed)
      if (c.v.grounded && c.v.airTime === 0) this.joints(c)
    }
    for (let i = 0; i < this.cars.length; i++) for (let j = i + 1; j < this.cars.length; j++) carContact(this.cars[i], this.cars[j], this.log)
    for (const c of this.cars) barrierContacts(c, this.log)
    for (const c of this.cars) this.race(c)
    this.rank()
    this.monitor()
    if (this.phase === 'over') this.overTimer += DT
  }

  /** Garage diagnostics: equipment runs against parked contacts while the cars stand still. */
  stepParked(input: PlayerInput, attack: boolean): void {
    this.tick++; this.log.tick = this.tick; this.time += DT; this.phase = 'racing'
    const c = this.player, m = c.cmd
    m.scan = input.scan; m.boost = input.boost; m.pulse = input.pulse; m.decoy = input.decoy; m.shield = input.shield; m.clearance = input.clearance; m.visor = input.visor; m.cycle = input.cycle; m.slick = false; if (input.slick) this.equipment.show(c)
    for (const o of this.cars) this.equipment.defend(o, true)
    for (const o of this.cars) { this.equipment.aim(o, this.tick); this.equipment.attack(o, true, false) }
    if (attack) { const a = this.cars.find(o => o.index > 0 && o.progress < c.progress); if (a) { a.pulse.state = 'ready'; a.energy = 100; this.equipment.commit(a, c, 0) } }
    this.equipment.update(); this.monitor(); c.v.aero += ((input.aero ? 1 : 0) - c.v.aero) * DT * 6
    c.v.steer += (input.steer - c.v.steer) * DT * 8; c.v.throttle = input.throttle
  }

  private command(input: PlayerInput, live: boolean): void {
    const view: TacticalView = {
      equipment: this.equipment, cars: this.cars, time: this.time, tick: this.tick, truce: this.truce, aggressionTarget: 0,
      reserveAttack: i => this.reserve(i), releaseAttack: i => { if (this.reservation === i) this.reservation = -1 }, holdsAttack: i => this.reservation === i, mayOil: i => this.mayOil(i),
    }
    for (const c of this.cars) {
      const d = this.drivers[c.index]
      if (this.phase === 'formation') { d?.cruiseFor(c); this.formationDriver.cruiseFor(c); continue }
      if (c.finished) { this.coolDown(c); continue }
      if (d) { d.update(view); continue }
      const k = c.v.controls, m = c.cmd
      k.throttle = input.throttle; k.brake = input.brake; k.steer = clamp(input.steer, -1, 1); k.handbrake = input.handbrake; k.aero = input.aero
      m.scan = input.scan; m.boost = input.boost; m.pulse = input.pulse; m.decoy = input.decoy; m.shield = input.shield
      m.clearance = input.clearance; m.visor = input.visor; m.slick = input.slick; m.cycle = m.cycle && this.tick % 6 !== 1 ? true : input.cycle
      if (c.v.assists.corner) this.cornerAssist(c)
      c.recoverHold = input.recover && live ? c.recoverHold + DT : 0
      if (c.recoverHold >= 1) { c.recoverHold = 0; this.recover(c, false) }
    }
  }
  private formationDriver = { cruiseFor: (c: CarState) => { c.v.controls.steer = 0; c.v.controls.throttle = sat(0.25 + ((this.opts.mode === 'practice' ? 45 : FORMATION_SPEED) - c.v.fwdSpeed) * 0.5); c.v.controls.brake = 0 } }

  /** After the line the car is driven gently to a stop on the run-out. */
  private coolDown(c: CarState): void {
    const k = c.v.controls, m = c.cmd
    m.scan = m.boost = m.pulse = m.decoy = m.shield = m.clearance = m.visor = m.slick = false
    const lane = ((c.place - 1) % 3 - 1) * 4.6
    const stopAt = ROUTE.finish + 300 - c.place * 16, left = stopAt - c.progress
    const want = this.opts.mode === 'practice' ? 45 : Math.sqrt(Math.max(0, 2 * 5.5 * left))
    const lat = c.v.loc.lat - (this.opts.mode === 'practice' ? 0 : lane), head = dot3(c.v.fwd, c.v.frame.r)
    k.steer = clamp(-lat * 0.025 - head * 2.2, -0.5, 0.5) * smooth(0, 8, c.v.fwdSpeed)
    const e = want - c.v.fwdSpeed
    k.throttle = e > 0 && left > 5 ? sat(e * 0.1) * 0.5 : 0; k.brake = left < 3 ? 1 : sat(-e * 0.2); k.handbrake = false; k.aero = false
    c.v.reversing = false; c.v.boosting = false
  }

  /** Optional help: brake only when the measured stopping distance to the next corner requires it. */
  private cornerAssist(c: CarState): void {
    const v = c.v.fwdSpeed
    if (v < 18) return
    const e = TRACK.edges[c.v.loc.edge]
    let need = 0
    for (let d = 10; d < 130; d += 10) {
      const s = c.v.loc.s + d; if (s > e.length) break
      const k = Math.abs(TRACK.kappaAt(c.v.loc.edge, s)), vmax = Math.sqrt(0.97 * c.v.roadMu * 9.81 / Math.max(k * 0.86, 0.0012))
      const a = (v * v - vmax * vmax) / (2 * d)
      need = Math.max(need, a)
    }
    if (need > 6) { c.v.controls.throttle = 0; c.v.controls.brake = Math.max(c.v.controls.brake, sat((need - 5) / 5)) }
    else if (need > 3) c.v.controls.throttle *= 1 - (need - 3) / 3
  }

  /** One attack at a time against the player, granted to a driver with a clear firing solution. */
  private reserve(i: number): boolean {
    const p = this.player, d = TUNING.difficulty[this.opts.difficulty]
    if (this.reservation === i) return true
    if (this.reservation >= 0 || p.protectedT > 0 || p.finished || p.v.ghost > 0) return false
    if (this.time - this.lastPlayerAttack < d.attackGap) return false
    if (!this.cars[i].targetValid || this.cars[i].target !== 0) return false
    this.reservation = i
    return true
  }
  /** Oil the player will reach within seconds counts as an attack, so it shares the same breathing room. */
  private mayOil(i: number): boolean {
    const p = this.player, d = TUNING.difficulty[this.opts.difficulty], c = this.cars[i], gap = c.progress - p.progress
    if (i === 0 || p.finished || gap < 0 || gap > 420 || (p.route !== '' && c.route !== '' && p.route !== c.route)) return true
    if (gap / Math.max(15, p.v.fwdSpeed) < this.equipment.oilNotice || this.reservation >= 0 || p.slickSafe > 0 || p.v.ghost > 0 || this.time - this.lastPlayerAttack < d.attackGap || this.equipment.lockOn(0)) return false
    this.lastPlayerAttack = this.time; return true
  }
  private syncReservation(): void {
    for (const e of this.log.queue) {
      if (e.tick !== this.tick) continue
      if (e.type === 'LockCommitted' && e.target === 0) this.lastPlayerAttack = this.time
      if (e.type === 'LockEnded' && e.target === 0) { if (this.reservation === e.car) this.reservation = -1; this.lastPlayerAttack = this.time }
    }
    if (this.reservation >= 0) {
      const c = this.cars[this.reservation], g = roadGap(c, this.player)
      const locked = this.equipment.locks.some(l => l.from === c.index && l.to === 0)
      if (!locked && (!c.targetValid || !(Math.abs(g) < 70) || c.pulse.state === 'cooldown' || this.player.finished)) this.reservation = -1
    }
  }

  private drafts(): void {
    for (const a of this.cars) {
      let d = 0
      if (a.v.speed > 25) for (const b of this.cars) {
        if (a === b) continue
        const g = roadGap(a, b)
        if (!(g > 4 && g < TUNING.vehicle.draftRange)) continue
        const off = Math.abs(a.v.loc.lat - b.v.loc.lat)
        d = Math.max(d, smooth(TUNING.vehicle.draftRange, 9, g) * (1 - smooth(0.7, 2.1, off)))
      }
      a.v.draftTarget = d
    }
  }

  private joints(c: CarState): void {
    const p = c.progress, bridge = p > ROUTE.bridgeIn && p < ROUTE.bridgeOut, elevated = (p > 860 && p < 2140) || c.v.loc.edge === 2
    if (!bridge && !elevated) return
    const i = Math.floor(p / (bridge ? 48 : 36))
    if (i !== c.jointIndex) { c.jointIndex = i; c.v.vel.y += 0.05; if (c.index === 0) this.log.emit('JointCrossed', { car: 0 }) }
  }

  private race(c: CarState): void {
    const v = c.v, loc = v.loc, e = TRACK.edges[loc.edge]
    const before = c.progress
    c.progress = TRACK.progress(loc.edge, loc.s)
    if (loc.edge === 1 && c.route !== 'low') { c.route = 'low'; this.log.emit('BranchEntered', { car: c.index, branch: 'low' }) }
    if (loc.edge === 2 && c.route !== 'up') { c.route = 'up'; this.log.emit('BranchEntered', { car: c.index, branch: 'up' }) }
    if (this.phase === 'formation') return
    // Ordered gates, with the crossing time interpolated inside the tick.
    if (!c.finished && c.gate < GATES.length && before < GATES[c.gate] && c.progress >= GATES[c.gate] && c.progress - before < 5) {
      const g = GATES[c.gate], frac = (g - before) / Math.max(1e-6, c.progress - before)
      const at = this.time - DT + frac * DT
      this.log.emit('GatePassed', { car: c.index, gate: c.gate, time: at })
      const sec = (SECTORS as readonly number[]).indexOf(g)
      if (sec > 0) { c.splits.push(at); this.log.emit('SectorDone', { car: c.index, sector: sec - 1, time: at - (c.splits[c.splits.length - 2] ?? 0) }) }
      c.gate++
      if (g >= this.finishProgress) this.finish(c, at)
    }
    if (!c.finished && this.opts.mode === 'practice' && c.progress >= this.finishProgress) this.finish(c, this.time)
    // Ordered progress cannot run ahead of the next unvalidated gate.
    const cap = c.gate < GATES.length ? GATES[c.gate] : 1e9
    c.bestProgress = Math.max(c.bestProgress, Math.min(c.progress, cap))

    const aligned = dot3(v.fwd, v.frame.t)
    if (v.grounded === 4 && aligned > 0.9 && loc.lat > v.frame.left + 1.4 && loc.lat < v.frame.right - 1.4 && v.speed > 6 && c.progress <= cap) { c.safeEdge = loc.edge; c.safeS = loc.s }
    c.flipped = v.up.x * v.frame.u.x + v.up.y * v.frame.u.y + v.up.z * v.frame.u.z < 0.4 ? c.flipped + DT : 0
    const trying = this.drivers[c.index] ? true : v.controls.throttle > 0.4
    c.stuck = !c.finished && v.speed < 1.8 && trying && v.controls.brake < 0.5 ? c.stuck + DT : Math.max(0, c.stuck - DT * 2)
    if (c.flipped > 1 || c.stuck > 3.5 || !Number.isFinite(v.pos.x) || loc.s >= e.length && loc.edge === 3) this.recover(c, true)
  }

  private finish(c: CarState, at: number): void {
    c.finished = true; c.finishTime = at
    // Ties inside a tick are decided by the interpolated line-crossing time.
    const done = this.cars.filter(o => o.finished).sort((a, b) => a.finishTime - b.finishTime)
    done.forEach((o, i) => { o.place = i + 1 })
    this.log.emit('CarFinished', { car: c.index, place: c.place, time: at })
    if (c.index === 0) this.log.emit('RaceFinished', { car: 0, place: c.place, time: at })
    if (this.opts.substitute ? this.cars.every(o => o.finished) : c.index === 0) this.phase = 'over'
  }

  /** Rejoin at the last safe point: aligned, clear of traffic, rolling and briefly transparent. Never gains progress. */
  recover(c: CarState, auto: boolean): void {
    const lanes = [0, -3.4, 3.4], half = (e: number) => e === 2 ? 0.8 : 1
    let s = Math.max(0, c.safeS - 6), lat = 0
    for (let tries = 0; tries < 12; tries++) {
      const free = lanes.map(l => l * half(c.safeEdge)).find(l => this.cars.every(o => o === c || o.v.loc.edge !== c.safeEdge || Math.abs(o.v.loc.s - s) > 9 || Math.abs(o.v.loc.lat - l) > 2.6))
      if (free !== undefined) { lat = free; break }
      s = Math.max(0, s - 9)
    }
    c.v.place(c.safeEdge, s, lat, 17); c.v.ghost = 2.2
    c.progress = TRACK.progress(c.safeEdge, s); c.stuck = 0; c.flipped = 0; c.recoveries++
    this.drivers[c.index]?.reset()
    this.log.emit('Recovered', { car: c.index, auto })
  }

  private rank(): void {
    const list = this.cars.slice().sort((a, b) => (a.finished && b.finished ? a.finishTime - b.finishTime : a.finished ? -1 : b.finished ? 1 : b.progress - a.progress || a.index - b.index))
    this.order = list.map(c => c.index)
    if (this.phase === 'formation') { list.forEach((c, i) => { c.place = i + 1 }); this.prevPlace = this.cars.map(c => c.place); return }
    list.forEach((c, i) => { if (!c.finished) c.place = i + 1 })
    for (const c of this.cars) {
      for (const o of this.cars) {
        if (o === c || c.finished || o.finished) continue
        const was = this.prevPlace[c.index] > this.prevPlace[o.index], is = c.place < o.place
        if (!(was && is)) continue
        c.overtakes++
        this.log.emit('Overtake', { car: c.index, target: o.index })
        const near = Math.abs(c.v.loc.lat - o.v.loc.lat) < 3.6 && c.v.speed - o.v.speed > 1.2
        const clean = (c.contactWith[o.index] ?? -9999) < this.tick - 240
        if (near && clean && this.time - (c.passBonus[o.index] ?? -99) > TUNING.energy.cleanPassCooldown) {
          c.passBonus[o.index] = this.time; this.equipment.bonus(c); this.log.emit('CleanPass', { car: c.index, target: o.index })
        }
      }
    }
    this.prevPlace = this.cars.map(c => c.place)
  }

  /** Pursuit state for the score, and the current threat for lights, sound and the HUD. */
  private monitor(): void {
    const p = this.player, C = TUNING.combat, l = this.equipment.lockOn(0)
    if (l && l.from !== 0) {
      const a = this.cars[l.from], d = { x: a.v.pos.x - p.v.pos.x, y: a.v.pos.y - p.v.pos.y, z: a.v.pos.z - p.v.pos.z }
      this.threat = { car: l.from, bearing: Math.atan2(dot3(d, p.v.right), dot3(d, p.v.fwd)), range: Math.hypot(d.x, d.z), lock: l.id, left: Math.max(0, l.duration - l.t), duration: l.duration }
    } else this.threat = null
    let intent = 0, near = false
    for (const d of this.drivers) {
      if (!d || d.car === p) continue
      const dist = Math.hypot(d.car.v.pos.x - p.v.pos.x, d.car.v.pos.z - p.v.pos.z)
      if (d.wantsPlayer && dist < C.pursuitRange) intent = Math.max(intent, d.intentTime)
      if (d.wantsPlayer && dist < C.pursuitExit) near = true
    }
    const racing = this.phase === 'racing' && !p.finished
    this.pursuitFor = intent > 0 ? this.pursuitFor + DT : 0
    this.clearFor = near ? 0 : this.clearFor + DT
    if (!racing) this.pursuit = false
    else if (!this.pursuit && intent >= C.pursuitIntent && this.pursuitFor >= C.pursuitIntent) this.pursuit = true
    else if (this.pursuit && this.clearFor >= C.pursuitHold) this.pursuit = false

    if (this.chase && racing && this.tick % 12 === 0) this.chase.update(0.1, p, this.drivers)
    // Optional pacing: a runaway leader takes at most 2% more margin until the next sector.
    if (this.opts.pacing && this.opts.mode === 'race' && this.opts.difficulty === 'standard' && this.tick % 60 === 0 && racing) {
      const lead = this.drivers[this.order[0]], gap = lead ? lead.car.progress - p.progress : 0
      if (lead && gap > 190 && this.easeUntil === 0) { lead.ease = 0.98; this.easeUntil = SECTORS.find(s => s > lead.car.progress + 50) ?? ROUTE.finish; this.log.emit('PaceAssist', { car: lead.car.index, on: true }) }
      else if (this.easeUntil > 0) for (const d of this.drivers) if (d && d.ease < 1 && d.car.progress > this.easeUntil) { d.ease = 1; this.easeUntil = 0; this.log.emit('PaceAssist', { car: d.car.index, on: false }) }
    }
  }

  drain(into: GameEvent[]): void { this.log.drain(into) }

  /** Compact state fingerprint used by the determinism tests. */
  digest(): string { return this.cars.map(c => `${c.v.digest().toFixed(6)}|${c.energy.toFixed(4)}|${c.gate}|${c.finishTime.toFixed(5)}`).join(';') }
}
