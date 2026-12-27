import { approach, clamp, dot3, type Rng, sat, v3 } from '../core/math.ts'
import type { DeviceId, EventLog, LockEnd, ReasonCode } from '../core/events.ts'
import { DT, TUNING, type DifficultyId } from '../data/tuning.ts'
import { type EdgeId, newFrame, newLoc, ROUTE, TRACK } from '../track/TrackGraph.ts'
import type { CarState } from './CarState.ts'

const D = TUNING.devices, E = TUNING.energy, C = TUNING.combat
const RAD = Math.PI / 180
export const MAX_SLICKS = 8

export interface Lock { id: number; from: number; to: number; t: number; duration: number; bad: number; why: 'sight' | 'range' | 'angle'; done: boolean }
export interface Decoy { id: number; owner: number; t: number; edge: EdgeId; s: number; lat: number; goal: number; speed: number; pos: { x: number; y: number; z: number } }
/** Oil on the road. `t` counts down; rain washes it away sooner than a dry tunnel floor. */
export interface Slick { id: number; owner: number; edge: EdgeId; s: number; lat: number; progress: number; t: number; age: number }
export interface Pulse { from: number; to: number; t: number }

/** Signed road distance from a to b in meters, or NaN when they are on different branches. */
export function roadGap(a: CarState, b: CarState): number {
  const ea = a.v.loc.edge, eb = b.v.loc.edge
  if ((ea === 1 && eb === 2) || (ea === 2 && eb === 1)) return NaN
  if (ea === eb) return b.v.loc.s - a.v.loc.s
  const scale = ea === 2 || eb === 2 ? TRACK.edges[2].length / (ROUTE.g2 - ROUTE.g1) : 1
  return (b.progress - a.progress) * scale
}

const f = newFrame(), wl = newLoc()
/** Clear line between two cars: same branch, no crest, no wall and no third car squarely in between. */
export function clearSight(a: CarState, b: CarState, cars: readonly CarState[]): boolean {
  const gap = roadGap(a, b)
  if (!(Math.abs(gap) < 160)) return false
  const A = a.v.pos, B = b.v.pos
  if (Math.abs(gap) > 14) {
    const n = Math.min(10, Math.ceil(Math.abs(gap) / 12))
    wl.edge = a.v.loc.edge; wl.s = a.v.loc.s
    const branch = a.v.loc.edge === 2 || b.v.loc.edge === 2 ? 'up' : 'low'
    for (let i = 1; i < n; i++) {
      TRACK.walk(wl, gap / n, branch)
      TRACK.sample(wl.edge, wl.s, f)
      const e = TRACK.edges[wl.edge], t = i / n
      const x = A.x + (B.x - A.x) * t - f.pos.x, y = A.y + (B.y - A.y) * t + 0.45 - f.pos.y, z = A.z + (B.z - A.z) * t - f.pos.z
      const h = x * f.u.x + y * f.u.y + z * f.u.z, lat = x * f.r.x + y * f.r.y + z * f.r.z
      if (h < 0.12) return false
      const solid = e.walled[Math.min(e.count - 1, Math.round(wl.s / e.ds))] ? 0.2 : 26
      if (lat < f.left - solid || lat > f.right + solid) return false
    }
  }
  const dx = B.x - A.x, dz = B.z - A.z, L2 = dx * dx + dz * dz
  for (const c of cars) {
    if (c === a || c === b) continue
    const px = c.v.pos.x - A.x, pz = c.v.pos.z - A.z, t = (px * dx + pz * dz) / (L2 || 1)
    if (t < 0.08 || t > 0.92 || Math.abs(c.v.pos.y - A.y) > 4) continue
    if (Math.abs(px * dz - pz * dx) / Math.sqrt(L2 || 1) < 0.55) return false
  }
  return true
}

/** Angle from the car's nose to a point, + to the right. */
export function bearing(a: CarState, p: { x: number; y: number; z: number }): number {
  const d = v3(p.x - a.v.pos.x, p.y - a.v.pos.y, p.z - a.v.pos.z)
  return Math.atan2(dot3(d, a.v.right), dot3(d, a.v.fwd))
}

export class Equipment {
  locks: Lock[] = []
  decoys: Decoy[] = []
  slicks: Slick[] = []
  /** Successful hits for presentation: a short arc between two cars. */
  arcs: Pulse[] = []
  difficulty: DifficultyId
  protectPlayer: number
  onLure: ((car: number, decoy: Decoy) => void) | null = null
  /** Least time behind a rival at which oil may be aimed at the player. The flashing tail adds to it. */
  readonly oilNotice: number
  private nextLock = 1
  private cars: CarState[]
  private log: EventLog

  constructor(cars: CarState[], log: EventLog, difficulty: DifficultyId) {
    this.cars = cars; this.log = log; this.difficulty = difficulty
    this.protectPlayer = TUNING.difficulty[difficulty].protected
    this.oilNotice = TUNING.difficulty[difficulty].warning * 0.35
  }

  lockOn(car: number): Lock | null {
    let best: Lock | null = null
    for (const l of this.locks) if (l.to === car && !l.done && (!best || l.duration - l.t < best.duration - best.t)) best = l
    return best
  }

  reject(c: CarState, device: DeviceId, reason: ReasonCode): void { this.log.emit('DeviceRejected', { car: c.index, device, reason }) }

  private spend(c: CarState, amount: number): void { c.energy = clamp(c.energy - amount, 0, E.capacity); c.regenWait = E.regenDelay }
  private refund(c: CarState, amount: number): void { c.energy = clamp(c.energy + amount, 0, E.capacity) }

  /** Context preview shown on the selector before the driver commits. */
  clearanceAction(c: CarState): 'defense' | 'express' | 'none' {
    if (!c.pass) return 'none'
    if (this.lockOn(c.index)) return 'defense'
    if (!c.reserved && c.v.loc.edge === 0 && c.progress > ROUTE.railFrom - D.clearance.approach && c.progress < ROUTE.railFrom - 25) return 'express'
    return 'none'
  }

  // ---- Defenses are resolved for every car before any attack in the same tick. ----
  defend(c: CarState, live: boolean): void {
    const k = c.cmd
    if (k.shield) {
      if (!live) this.reject(c, 'shield', 'RACE OVER')
      else if (c.shield.state === 'active') this.reject(c, 'shield', 'BUSY')
      else if (c.shield.state === 'cooldown') this.reject(c, 'shield', 'CHARGING')
      else if (c.energy < D.shield.cost) this.reject(c, 'shield', 'LOW POWER')
      else {
        const l = this.lockOn(c.index)
        c.shieldBearing = l ? bearing(c, this.cars[l.from].v.pos) : this.likelyThreat(c)
        c.shieldAge = 0; c.shieldUsed = false
        this.spend(c, D.shield.cost); set(c.shield, 'active', D.shield.duration)
        this.log.emit('ShieldRaised', { car: c.index, bearing: c.shieldBearing })
      }
    }
    if (k.decoy) {
      if (!live) this.reject(c, 'decoy', 'RACE OVER')
      else if (c.decoy.state !== 'ready') this.reject(c, 'decoy', 'CHARGING')
      else if (c.energy < D.decoy.cost) this.reject(c, 'decoy', 'LOW POWER')
      else this.releaseDecoy(c)
    }
    if (k.clearance) {
      const act = this.clearanceAction(c)
      if (!c.pass) this.reject(c, 'clearance', c.evidence ? 'PASS USED' : 'NO PASS')
      else if (act === 'none') this.reject(c, 'clearance', c.reserved ? 'RESERVED' : 'NO LOCK')
      else if (act === 'defense') {
        for (const l of this.locks) if (l.to === c.index && !l.done) this.endLock(l, 'clearance')
        c.pass = false; c.passUse = 'defense'; c.defenses++
        this.log.emit('PassSpent', { car: c.index, use: 'defense' })
      } else {
        c.pass = false; c.reserved = true; c.passUse = 'express'
        this.log.emit('PassSpent', { car: c.index, use: 'express' })
      }
    }
  }

  private likelyThreat(c: CarState): number {
    let best = 1e9, ang = Math.PI
    for (const o of this.cars) if (o !== c) { const g = roadGap(c, o); if (g < 2 && g > -60 && -g < best) { best = -g; ang = bearing(c, o.v.pos) } }
    return ang
  }

  private releaseDecoy(c: CarState): void {
    this.spend(c, D.decoy.cost); set(c.decoy, 'cooldown', D.decoy.cooldown)
    const fr = c.v.frame, lat = c.v.loc.lat
    // Peel toward the open lane with the most clear road behind the car.
    let goal = lat, bestScore = -1e9
    for (const g of [lat - 3.9, lat + 3.9]) {
      const inside = Math.min(g - fr.left, fr.right - g) - 1.1
      if (inside < 0) continue
      let score = Math.min(inside, 3)
      for (const o of this.cars) if (o !== c) { const d = roadGap(c, o); if (d < 4 && d > -46 && Math.abs(o.v.loc.lat - g) < 2.4) score -= 6 }
      if (score > bestScore) { bestScore = score; goal = g }
    }
    if (bestScore < -4) goal = lat
    const d: Decoy = { id: this.nextLock++, owner: c.index, t: D.decoy.lifetime, edge: c.v.loc.edge, s: Math.max(0, c.v.loc.s - 3.2), lat, goal, speed: Math.max(4, c.v.fwdSpeed * 0.86), pos: { x: 0, y: 0, z: 0 } }
    TRACK.point(d.edge, d.s, d.lat, 0.6, d.pos)
    this.decoys.push(d)
    let fooled = 0
    for (const l of this.locks) {
      if (l.to !== c.index || l.done) continue
      const a = this.cars[l.from], seen = a.decoysSeen[c.index] ?? 0
      const conv = D.decoy.conviction[Math.min(seen, D.decoy.conviction.length - 1)]
      a.decoysSeen[c.index] = seen + 1
      if (seen === 0 || (a.rng as Rng).chance(conv)) {
        this.endLock(l, 'decoy'); fooled++; c.defenses++
        if (bestScore > -4) this.onLure?.(a.index, d)
      }
    }
    this.log.emit('DecoyReleased', { car: c.index, fooled })
  }

  // ---- Attacks and utility devices ----
  attack(c: CarState, live: boolean, truce: boolean): void {
    if (c.cmd.pulse) {
      const t = c.target
      if (!live) this.reject(c, 'pulse', 'RACE OVER')
      else if (c.pulse.state !== 'ready') this.reject(c, 'pulse', 'CHARGING')
      else if (c.energy < D.pulse.cost + (c.reserveAssist ? E.defenseReserve : 0)) this.reject(c, 'pulse', 'LOW POWER')
      else if (t < 0) this.reject(c, 'pulse', 'NO TARGET')
      else if (!c.targetValid || c.targetHold < D.pulse.acquire) this.reject(c, 'pulse', c.targetValid ? 'NOT STEADY' : 'NO LOCK')
      else if (truce) this.reject(c, 'pulse', 'NOT STEADY')
      else this.commit(c, this.cars[t], c.index === 0 ? D.pulse.travel : 0)
    }
    this.oil(c, live, truce)
    this.scan(c, live)
    this.overdrive(c, live)
    if (c.cmd.visor) {
      if (c.visor.state === 'active') { set(c.visor, 'ready', 0); this.log.emit('VisorToggled', { car: c.index, on: false }) }
      else if (c.energy < 6) this.reject(c, 'visor', 'LOW POWER')
      else { set(c.visor, 'active', 1); this.log.emit('VisorToggled', { car: c.index, on: true }) }
    }
  }

  /** The player's tank opens at once. Rivals show a flashing tail for a moment first, so there is time to move. */
  private oil(c: CarState, live: boolean, truce: boolean): void {
    const S = D.slick, d = c.slick
    if (d.state === 'acquiring') {
      d.t -= DT
      if (!live) set(d, 'ready', 0)
      else if (d.t <= 0) this.dropSlick(c)
      return
    }
    if (!c.cmd.slick) return
    if (!live) this.reject(c, 'slick', 'RACE OVER')
    else if (truce) this.reject(c, 'slick', 'TOO EARLY')
    else if (d.state !== 'ready') this.reject(c, 'slick', 'CHARGING')
    else if (c.energy < S.cost + (c.reserveAssist ? E.defenseReserve : 0)) this.reject(c, 'slick', 'LOW POWER')
    else if (c.v.fwdSpeed < 8) this.reject(c, 'slick', 'TOO SLOW')
    else {
      this.spend(c, S.cost)
      if (c.index === 0) this.dropSlick(c)
      else { set(d, 'acquiring', S.arm); this.log.emit('SlickArmed', { car: c.index }) }
    }
  }
  /** Garage demonstration behind a parked car. */
  show(c: CarState): void { if (c.slick.state !== 'ready') this.reject(c, 'slick', 'CHARGING'); else if (c.energy < D.slick.cost) this.reject(c, 'slick', 'LOW POWER'); else { this.spend(c, D.slick.cost); this.dropSlick(c) } }
  private dropSlick(c: CarState): void {
    const S = D.slick, l = c.v.loc, f = c.v.frame, half = S.width / 2
    set(c.slick, 'cooldown', S.cooldown)
    const lat = clamp(l.lat, f.left + half * 0.7, Math.max(f.left + half * 0.7, f.right - half * 0.7)), s = clamp(l.s - 4.6, S.length / 2, TRACK.edges[l.edge].length - S.length / 2)
    this.slicks.push({ id: this.nextLock++, owner: c.index, edge: l.edge, s, lat, progress: TRACK.progress(l.edge, s), t: f.cover > 0.5 ? S.lifeDry : S.lifeWet, age: 0 })
    if (this.slicks.length > MAX_SLICKS) this.slicks.shift()
    this.log.emit('SlickDropped', { car: c.index, slick: this.nextLock - 1 })
  }
  /** Each tire is tested on its own, so clipping the edge costs less than driving through the middle. */
  private oilTires(): void {
    const S = D.slick
    for (const o of this.slicks) { o.t -= DT; o.age += DT }
    if (this.slicks.length && this.slicks.some(o => o.t <= 0)) this.slicks = this.slicks.filter(o => o.t > 0)
    for (const c of this.cars) {
      c.slickSafe = Math.max(0, c.slickSafe - DT)
      if (c.v.ghost > 0) continue
      const l = c.v.loc
      for (const o of this.slicks) {
        if (o.edge !== l.edge || Math.abs(o.s - l.s) > S.length / 2 + 2 || (o.owner === c.index && o.age < 2.5)) continue
        if (c.slickSafe > 0 && c.slickOn !== o.id) continue
        for (const w of c.v.wheels) {
          const a = (l.s - w.z - o.s) / (S.length / 2), b = (l.lat + w.x - o.lat) / (S.width / 2)
          if (!w.grounded || a * a + b * b > 1) continue
          if (c.slickOn !== o.id) { c.slickOn = o.id; c.slickSafe = S.safe; c.slicksHit++; this.cars[o.owner].slicksLanded++; this.log.emit('SlickHit', { car: o.owner, target: c.index, slick: o.id }); o.t -= S.wear }
          w.oil = Math.max(w.oil, Math.min(1, o.t / 2))
        }
      }
    }
  }

  /** Warning time for a hostile lock is fixed by difficulty. Rivals use a shorter fight between themselves. */
  commit(c: CarState, target: CarState, duration: number): boolean {
    if (c.pulse.state !== 'ready' || c.energy < D.pulse.cost || target.finished) return false
    const warn = TUNING.difficulty[this.difficulty].warning
    const d = duration > 0 ? duration : target.index === 0 ? warn : Math.max(0.9, warn * 0.7)
    this.spend(c, D.pulse.cost); set(c.pulse, 'cooldown', D.pulse.cooldown + d)
    const lock: Lock = { id: this.nextLock++, from: c.index, to: target.index, t: 0, duration: d, bad: 0, why: 'sight', done: false }
    this.locks.push(lock)
    this.log.emit('LockCommitted', { car: c.index, target: target.index, lock: lock.id, duration: d })
    return true
  }

  endLock(l: Lock, how: LockEnd): void {
    if (l.done) return
    l.done = true
    this.log.emit('LockEnded', { car: l.from, target: l.to, lock: l.id, how })
  }

  private scan(c: CarState, live: boolean): void {
    const S = D.scanner, d = c.scanner
    const pressed = c.cmd.scan && !c.scanHeld; c.scanHeld = c.cmd.scan
    if (c.evidence) { if (pressed && c.index === 0) this.reject(c, 'scanner', 'RECORDED'); d.t = 0; d.state = 'unavailable'; return }
    let link = 0, best = -1
    if (live && !c.finished) {
      let score = -1e9
      for (const o of this.cars) {
        if (o === c || o.finished) continue
        const gap = roadGap(c, o)
        if (!(gap > -4.5 && gap < S.range + 4)) continue
        const dist = Math.hypot(o.v.pos.x - c.v.pos.x, o.v.pos.z - c.v.pos.z)
        const rel = Math.hypot(o.v.vel.x - c.v.vel.x, o.v.vel.z - c.v.vel.z)
        const q = Math.min(1 - dist / (S.range * 1.15), 1 - rel / (S.maxRelSpeed * 1.25))
        const ok = dist < S.range && rel < S.maxRelSpeed && clearSight(c, o, this.cars)
        const sc = q + (o.index === c.scanTarget ? 0.35 : 0) + (ok ? 1 : 0)
        if (sc > score) { score = sc; best = o.index; link = ok ? sat(0.35 + q) : 0 }
      }
    }
    c.scanLink = best >= 0 ? approach(c.scanLink, Math.max(link, 0.08), DT * 3) : approach(c.scanLink, 0, DT * 2)
    c.scanValid = link > 0
    if (!c.cmd.scan) { d.state = 'ready'; c.scanAnnounced = false; if (d.t > 0) d.t = Math.max(0, d.t - DT * S.decay); c.scanGrace = 0; if (d.t === 0) c.scanTarget = best; return }
    d.state = 'acquiring'
    if (pressed && best < 0) this.reject(c, 'scanner', live ? 'NO TARGET' : 'RACE OVER')
    if (c.scanValid && !c.scanAnnounced) { c.scanAnnounced = true; this.log.emit('ScanStarted', { car: c.index, target: best }) }
    d.total = S.holdTime
    if (c.scanValid && (best === c.scanTarget || d.t === 0)) {
      c.scanTarget = best; c.scanGrace = 0; d.t += DT
      if (d.t >= S.holdTime) {
        c.evidence = true; c.pass = true; d.state = 'unavailable'; d.t = 0
        this.log.emit('ScanCompleted', { car: c.index, target: best })
      }
    } else {
      if (c.scanGrace === 0 && d.t > 0.1) this.log.emit('ScanInterrupted', { car: c.index, target: c.scanTarget })
      c.scanGrace += DT
      if (c.scanGrace > S.grace) { d.t = Math.max(0, d.t - DT * S.decay); if (d.t === 0 && best >= 0) c.scanTarget = best }
    }
  }

  private overdrive(c: CarState, live: boolean): void {
    const O = D.overdrive, d = c.overdrive, floor = c.reserveAssist ? E.defenseReserve : 0
    const can = live && c.pulsed <= 0 && c.energy > floor + 0.5 && d.state !== 'cooldown' && !c.v.reversing
    if (d.state === 'cooldown') { c.heat = Math.max(0, c.heat - DT / O.rest); d.t = c.heat * O.rest; if (c.heat <= 0) set(d, 'ready', 0) }
    if (c.cmd.boost && can) {
      if (d.state !== 'active') { d.state = 'active'; this.log.emit('OverdriveOn', { car: c.index }) }
      c.heat += DT / O.maxContinuous
      this.spend(c, O.drain * DT)
      if (c.heat >= 1) { c.heat = 1; d.state = 'cooldown'; d.total = O.rest; d.t = O.rest; this.log.emit('OverdriveOff', { car: c.index }) }
    } else if (d.state === 'active') { d.state = 'ready'; this.log.emit('OverdriveOff', { car: c.index }) }
    else if (d.state === 'ready') c.heat = Math.max(0, c.heat - DT / O.rest)
    c.v.boosting = d.state === 'active'
  }

  /** Soft target selection with hysteresis. Runs at 20 Hz per car, staggered. */
  aim(c: CarState, tick: number): void {
    const P = D.pulse
    if ((tick + c.index) % 6 === 0) {
      let best = -1, bestScore = -1e9, curScore = -1e9
      for (const o of this.cars) {
        if (o === c || o.finished || o.v.ghost > 0) continue
        const gap = roadGap(c, o)
        if (!(gap > 3 && gap < 95)) continue
        const ang = Math.abs(bearing(c, o.v.pos))
        if (ang > 0.75) continue
        if (!clearSight(c, o, this.cars)) continue
        const score = 1.4 - ang * 3.2 - gap / 80 + (o.index === c.prefer ? 0.7 : 0)
        if (o.index === c.target) curScore = score
        if (score > bestScore) { bestScore = score; best = o.index }
      }
      if (c.cmd.cycle) best = this.nextTarget(c, best)
      if (curScore > -1e8) { c.targetLost = 0; if (best !== c.target && (bestScore > curScore + 0.35 || c.cmd.cycle)) { c.target = best; c.targetHold = 0 } }
      else {
        c.targetLost += 6 * DT
        if (c.target < 0 || c.targetLost > 0.5) { c.target = best; c.targetHold = 0; c.targetLost = 0 }
      }
    }
    if (c.target < 0) { c.targetValid = false; c.targetHold = 0; return }
    const o = this.cars[c.target], gap = Math.hypot(o.v.pos.x - c.v.pos.x, o.v.pos.z - c.v.pos.z)
    c.targetRange = gap; c.targetAngle = bearing(c, o.v.pos)
    c.targetValid = c.targetLost === 0 && gap <= P.range && Math.abs(c.targetAngle) <= P.halfAngleDeg * RAD && !Number.isNaN(roadGap(c, o))
    c.targetHold = c.targetValid ? c.targetHold + DT : Math.max(0, c.targetHold - DT * 2)
  }
  private nextTarget(c: CarState, fallback: number): number {
    for (let k = 1; k <= this.cars.length; k++) {
      const o = this.cars[(Math.max(0, c.target) + k) % this.cars.length]
      if (o === c || o.finished) continue
      const g = roadGap(c, o)
      if (g > 3 && g < 95 && Math.abs(bearing(c, o.v.pos)) < 0.75 && clearSight(c, o, this.cars)) return o.index
    }
    return fallback
  }

  /** Advance locks, then per-car timers. Called after defenses and attacks have been registered. */
  update(): void {
    const P = D.pulse, cosA = P.halfAngleDeg * RAD * 1.3
    for (const l of this.locks) {
      if (l.done) continue
      const a = this.cars[l.from], b = this.cars[l.to]
      l.t += DT
      if (a.finished || b.finished || a.pulsed > 0) { this.endLock(l, 'cancelled'); continue }
      const dist = Math.hypot(b.v.pos.x - a.v.pos.x, b.v.pos.z - a.v.pos.z)
      const ang = Math.abs(bearing(a, b.v.pos)), out = dist > P.range * 1.12 ? 'range' : ang > cosA ? 'angle' : !clearSight(a, b, this.cars) ? 'sight' : ''
      if (out) { l.bad += DT; l.why = out } else l.bad = Math.max(0, l.bad - DT * 0.5)
      if (l.bad > C.sightGrace) { this.endLock(l, l.why); if (l.to === 0) b.defenses++; continue }
      if (l.t < l.duration) continue
      const rel = Math.abs(angleDiff(bearing(b, a.v.pos), b.shieldBearing))
      if (b.shield.state === 'active' && !b.shieldUsed && rel <= D.shield.halfSectorDeg * RAD) {
        const perfect = b.shieldAge <= D.shield.perfectWindow
        b.shieldUsed = true; set(b.shield, 'cooldown', D.shield.cooldown); b.defenses++
        if (perfect) this.refund(b, D.shield.refund)
        this.endLock(l, 'shield')
        this.log.emit('AttackDeflected', { car: b.index, target: a.index, perfect })
      } else if (b.protectedT > 0 || out) this.endLock(l, out || 'cancelled')
      else {
        b.pulsed = P.duration; b.protectedT = b.index === 0 ? this.protectPlayer : 4; b.attacksTaken++; a.attacksLanded++
        if (b.overdrive.state === 'active') { b.overdrive.state = 'ready'; b.v.boosting = false; this.log.emit('OverdriveOff', { car: b.index }) }
        this.arcs.push({ from: a.index, to: b.index, t: 0.45 })
        this.endLock(l, 'hit')
        this.log.emit('PulseHit', { car: a.index, target: b.index })
      }
    }
    if (this.locks.some(l => l.done)) this.locks = this.locks.filter(l => !l.done)

    for (const c of this.cars) {
      tickDown(c.pulse); tickDown(c.decoy); tickDown(c.slick)
      if (c.shield.state === 'active') { c.shieldAge += DT; c.shield.t -= DT; if (c.shield.t <= 0) set(c.shield, 'cooldown', D.shield.cooldown) } else tickDown(c.shield)
      if (c.visor.state === 'active') { this.spend(c, D.visor.drain * DT); if (c.energy <= (c.reserveAssist ? E.defenseReserve : 0)) { set(c.visor, 'ready', 0); this.log.emit('VisorToggled', { car: c.index, on: false }) } }
      c.pulsed = Math.max(0, c.pulsed - DT); c.protectedT = Math.max(0, c.protectedT - DT)
      c.v.torqueScale = c.pulsed > 0 ? 1 - P.torqueCut : 1
      c.regenWait = Math.max(0, c.regenWait - DT)
      if (c.regenWait === 0) c.energy = Math.min(E.capacity, c.energy + E.regen * DT)
    }
    this.oilTires()
    for (const d of this.decoys) {
      d.t -= DT; d.speed *= 1 - 0.25 * DT
      const m = { edge: d.edge, s: d.s }
      TRACK.walk(m, d.speed * DT, this.cars[d.owner].v.loc.edge === 2 ? 'up' : 'low')
      d.edge = m.edge; d.s = m.s; d.lat += clamp(d.goal - d.lat, -4.2 * DT, 4.2 * DT)
      TRACK.point(d.edge, d.s, d.lat, 0.6, d.pos)
    }
    if (this.decoys.length && this.decoys.some(d => d.t <= 0)) this.decoys = this.decoys.filter(d => d.t > 0)
    for (const a of this.arcs) a.t -= DT
    if (this.arcs.length && this.arcs[0].t <= 0) this.arcs.shift()
  }

  bonus(c: CarState): void { this.refund(c, E.cleanPassBonus) }
}

export const angleDiff = (a: number, b: number): number => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d }
function set(d: { state: string; t: number; total: number }, s: CarState['pulse']['state'], t: number): void { d.state = s; d.t = t; d.total = t }
function tickDown(d: CarState['pulse']): void { if (d.state === 'cooldown') { d.t -= DT; if (d.t <= 0) set(d, 'ready', 0) } }
