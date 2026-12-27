import { approach, clamp, lerp, Rng, sat, smooth } from '../core/math.ts'
import { DT, TUNING, type DriverStyle } from '../data/tuning.ts'
import { type Branch, ROUTE, TRACK } from '../track/TrackGraph.ts'
import { LINE_STEP, lineIndex, LINES, sampleLine } from '../track/RacingLine.ts'
import type { CarState } from '../sim/CarState.ts'
import { bearing, clearSight, type Decoy, type Equipment, roadGap, type Slick } from '../sim/Equipment.ts'
import { steerLimit } from '../sim/Vehicle.ts'

const V = TUNING.vehicle
export type Plan = 'line' | 'draft' | 'pass left' | 'pass right' | 'defend' | 'hold' | 'lure' | 'merge'

/** What the driver is allowed to know about another car. Nothing here exposes inputs or exact charge. */
interface Seen { gap: number; lat: number; latV: number; speed: number; visible: boolean; at: number; boosting: boolean; shielded: boolean }

export interface TacticalView {
  equipment: Equipment; cars: readonly CarState[]; time: number; tick: number; truce: boolean; aggressionTarget: number
  /** Grants the single shared reservation for attacks against the player. */
  reserveAttack(car: number): boolean; releaseAttack(car: number): void; holdsAttack(car: number): boolean
  /** Oil the player could reach shares the spacing and warning rules of every other attack on the player. */
  mayOil(car: number): boolean
}

export class Driver {
  readonly style: DriverStyle
  readonly rng: Rng
  readonly car: CarState
  pace: number
  /** Temporary margin used by the optional pacing assistance. */
  ease = 1
  /** Effort beyond the driver's own race pace, 0 to 1. It spends safety margin and charge, never extra grip or power. */
  push = 0
  /** Share of the clean reference reached at full effort. */
  limit: number
  /** Making a move on the player right now, or following with that in mind. */
  striking = false; hunting = false
  /** Charge kept back from overdrive while `push` is up. */
  floor = 0
  /** Seconds of road ahead that need no braking at the current speed. */
  clear = 0
  /** Nobody but the player limits the speed right now. */
  get open(): boolean { return this.limitV > this.car.v.fwdSpeed + 1.5 || this.blocker === 0 }
  private blocker = -1
  route: Branch = 'low'
  plan: Plan = 'line'
  wantsPlayer = false; intentTime = 0
  private seen: Seen[] = []
  private goalLat = 0; private useLine = true
  private planHold = 0; private limitV = 99; private braking = false
  /** Slicks this driver has noticed, and when. A missed one stays missed. */
  private oil = new Map<number, number>()
  private lure: { lat: number; until: number } | null = null
  private react = 0; private reactLock = -1
  private reaction: [number, number]
  private mistakeAt = -1; private wide = 0; private lift = 0; private cornerIdx = -1
  private boostUntil = 0; private boostWait = 0; private defendMoves = 0
  private integral = 0; private steerCmd = 0
  private scanMood: number
  private rejoin = 0; private lastEdge = -1; private off = 0; private offV = 0

  constructor(car: CarState, style: DriverStyle, pace: number, reaction: [number, number], seed: number) {
    this.car = car; this.style = style
    // Measured correction so that clean time equals reference time divided by the pace fraction (scripts/pace.ts).
    this.pace = pace - 0.17 * (1 - pace); this.limit = this.pace; this.reaction = reaction
    this.rng = new Rng(seed * 6151 + car.index * 15485863)
    this.scanMood = this.rng.next()
    this.goalLat = this.off = car.v.loc.lat
  }

  reset(): void { this.offV = 0; this.off = this.goalLat = this.car.v.loc.lat; this.integral = 0; this.lure = null; this.rejoin = 1.2 + this.rng.next() * 0.8; this.limitV = 99 }

  onLure(d: Decoy, now: number): void { this.lure = { lat: d.goal, until: now + 1.1 }; this.wantsPlayer = false }

  /** Called every tick. Decisions run at 10 Hz, tactics at 5 Hz, both staggered by car index. */
  update(w: TacticalView): void {
    const k = this.car.index
    if ((w.tick + k * 2) % 12 === 0) { this.perceive(w); this.decide(w) }
    if ((w.tick + k * 5) % 24 === 0) this.tactics(w)
    else { const c = this.car.cmd; c.pulse = c.decoy = c.shield = c.clearance = c.slick = false }
    this.drive()
  }

  private perceive(w: TacticalView): void {
    for (const o of w.cars) {
      if (o === this.car) continue
      const gap = roadGap(this.car, o)
      const s = this.seen[o.index] ??= { gap: NaN, lat: 0, latV: 0, speed: 0, visible: false, at: -9, boosting: false, shielded: false }
      // Close cars are heard or in the mirrors. Farther ones need sight.
      const vis = Math.abs(gap) < 16 || (Math.abs(gap) < 150 && clearSight(this.car, o, w.cars))
      if (vis) {
        const f = o.v.frame
        s.gap = gap; s.lat = o.v.loc.lat; s.speed = o.v.fwdSpeed; s.at = w.time
        s.latV = o.v.vel.x * f.r.x + o.v.vel.y * f.r.y + o.v.vel.z * f.r.z
        s.boosting = o.v.boosting; s.shielded = o.shield.state === 'active'; s.visible = true
      } else {
        if (s.visible) s.visible = false
        // Extrapolate the last sighting for two seconds, then forget it.
        s.gap = w.time - s.at < 2 ? s.gap + (s.speed - this.car.v.fwdSpeed) * 0.1 : NaN
      }
    }
  }

  /** Oil is seen late in spray and after a human delay. Careless drivers sometimes miss it. */
  private slicksAhead(w: TacticalView): { gap: number; lat: number }[] {
    const me = this.car, out: { gap: number; lat: number }[] = [], live = w.equipment.slicks
    if (this.oil.size) for (const id of [...this.oil.keys()]) if (!live.some(o => o.id === id)) this.oil.delete(id)
    for (const o of live as readonly Slick[]) {
      const e = me.v.loc.edge, gap = o.progress - me.progress
      if ((e === 1 && o.edge === 2) || (e === 2 && o.edge === 1) || gap < -4 || gap > 175) continue
      let at = this.oil.get(o.id)
      if (at === undefined) { at = o.owner !== me.index && this.rng.chance(0.14 + this.style.mistakes * 0.4) ? 1e9 : w.time + this.rng.range(this.reaction[0], this.reaction[1]); this.oil.set(o.id, at) }
      if (w.time >= at) out.push({ gap, lat: o.lat })
    }
    return out
  }

  private decide(w: TacticalView): void {
    const me = this.car, v = Math.max(8, me.v.fwdSpeed), L = LINES[this.route], st = this.style
    const idx = lineIndex(L, me.v.loc.edge, me.v.loc.s)
    const aheadIdx = idx + v * 0.9 / LINE_STEP
    const line = sampleLine(L, 'lat', aheadIdx), lo = sampleLine(L, 'lo', aheadIdx), hi = sampleLine(L, 'hi', aheadIdx)
    const kNow = sampleLine(L, 'kappa', aheadIdx)
    let kMax = Math.abs(kNow)
    for (let t = 1.3; t < 2.6; t += 0.4) kMax = Math.max(kMax, Math.abs(sampleLine(L, 'kappa', idx + v * t / LINE_STEP)) * (1.25 - t * 0.2))
    const corner = smooth(0.0012, 0.0042, kMax)
    let traffic = false
    this.planHold = Math.max(0, this.planHold - 0.1)
    this.rejoin = Math.max(0, this.rejoin - 0.1)
    this.corner(w, idx, v)

    let ahead: Seen | null = null, behind: Seen | null = null
    let clampLo = lo, clampHi = hi
    for (const s of this.seen) {
      if (!s || !Number.isFinite(s.gap)) continue
      if (s.gap > -30 && s.gap < 75) traffic = true
      if (s.gap > 0 && s.gap < 70 && (!ahead || s.gap < ahead.gap)) ahead = s
      if (s.gap < 0 && s.gap > -45 && (!behind || s.gap > behind.gap)) behind = s
      // Never close on a car that is alongside.
      if (Math.abs(s.gap) < 5.6) {
        const lat = s.lat + clamp(s.latV, -2, 2) * 0.35
        if (s.lat > me.v.loc.lat) clampHi = Math.min(clampHi, lat - 2.35); else clampLo = Math.max(clampLo, lat + 2.35)
      }
    }
    if (clampHi < clampLo) { const m = clamp((clampLo + clampHi) / 2, lo, hi); clampLo = clampHi = m }

    if (this.lure && w.time < this.lure.until) {
      this.plan = 'lure'; this.goalLat = clamp(this.lure.lat, clampLo, clampHi); this.useLine = false; this.limitV = this.follow(ahead, this.goalLat, v); return
    }
    this.lure = null
    const oil = this.slicksAhead(w); if (oil.length) traffic = true

    // A slingshot on the player: stay lined up in the tow until the run is there, then pull out to a side that is truly clear.
    const foe = ahead as Seen | null, duel = !!foe && me.index !== 0 && (this.hunting || this.striking) && foe === this.seen[0]
    const pull = foe ? 6.5 + 1.9 * clamp(v - foe.speed, 0.5, 7) : 0

    // Candidate lateral positions scored on progress, overlap, grip, tow, blocking and personality.
    const outside = kNow > 0 ? hi : lo
    let best = -1e9, bLat = line, bLine = true, bPlan: Plan = 'line', bFree = true
    const consider = (lat: number, plan: Plan, isLine: boolean): void => {
      const c = clamp(lat, clampLo, clampHi)
      if (!isLine && Math.abs(lat - c) > 1.2) return
      let free = true, risk = 0
      const rate = clamp(1.6 + v * 0.05, 2, 4.4)
      for (const s of this.seen) {
        if (!s || !Number.isFinite(s.gap) || s.gap < -26 || s.gap > 85) continue
        for (let t = 0.3; t <= 2.41; t += 0.35) {
          const d = s.gap + (s.speed - v - (plan.startsWith('pass') ? 2.5 : 0)) * t
          const mine = me.v.loc.lat + clamp(c - me.v.loc.lat, -rate * t, rate * t)
          const theirs = clamp(s.lat + clamp(s.latV, -2.5, 2.5) * Math.min(t, 0.9), L.lo[0] - 14, 20)
          const dl = Math.abs(mine - theirs)
          if (Math.abs(d) < 5.3 && dl < 2.25) { risk += (2.7 - t) * (s.gap < 0 && s.gap > -20 && !isLine ? 2.2 : 1.3) * (1 - dl / 3); if (t < 2) free = false }
        }
      }
      for (const o of oil) { const t = Math.max(0, o.gap) / v; if (t > 3.2) continue; const dl = Math.abs(me.v.loc.lat + clamp(c - me.v.loc.lat, -rate * t, rate * t) - o.lat); if (dl < 2.9) risk += 2.6 * (1 - dl / 3.6) }
      let score = -Math.abs(c - line) * lerp(0.16, 0.62, corner) * (this.striking ? 0.5 : 1) - Math.abs(c - this.goalLat) * (this.planHold > 0 ? 0.5 : 0.18) - risk * 1.9
      if (this.rejoin > 0) score -= Math.abs(c - me.v.loc.lat) * 0.4
      if (ahead && !isLine && plan !== 'defend') {
        const closing = v - ahead.speed
        if (duel) {
          const beside = c - ahead.lat - clamp(ahead.latV, -2, 2) * 0.4
          if (plan === 'draft') score += this.striking && ahead.gap < pull ? 0 : 1.7 * (1 - corner) * smooth(46, 30, ahead.gap)
          else if (this.striking && free && Math.abs(beside) > 2.2) score += 2.1 * smooth(pull + 5, pull, ahead.gap) + 0.12 * (beside > 0 ? hi - ahead.lat : ahead.lat - lo)
        } else if (plan === 'draft') score += (0.35 + st.draft) * smooth(40, 18, ahead.gap) * smooth(9, 15, ahead.gap + clamp(ahead.speed - v, -4, 2)) * (1 - corner)
        else if (ahead.gap < 34 && free) score += (1.15 + clamp(closing, -1, 6) * 0.25) * smooth(36, 13, ahead.gap) * (ahead.shielded ? 0.8 : 1)
        // Kite commits to the outside. Late brakers prefer the inside.
        if (corner > 0.3) score += Math.abs(c - outside) < 2.5 ? st.outside * 0.75 - 0.35 : Math.max(0, st.brakeLate) * 0.45
      }
      if (plan === 'defend') score += st.defend * 1.05 - (1 - corner) * 0.1
      if (score > best) { best = score; bLat = c; bLine = isLine && Math.abs(c - lat) < 0.05; bPlan = plan; bFree = free }
    }
    consider(line, 'line', true)
    if (traffic) for (const x of [-4.9, -2.5, 0, 2.5, 4.9]) {
      const c = clamp(x, lo + 0.7 * corner, hi - 0.7 * corner)
      consider(c, ahead ? (c < (ahead as Seen).lat ? 'pass left' : 'pass right') : 'hold', false)
    }
    if (ahead && (ahead as Seen).gap > 7) consider((ahead as Seen).lat + (duel ? clamp(foe!.latV, -3, 3) * 0.45 : 0), 'draft', false)
    if (duel && this.striking) { consider(foe!.lat - 2.75, 'pass left', false); consider(foe!.lat + 2.75, 'pass right', false) }
    const b = behind as Seen | null
    if (b && b.gap > -24 && b.gap < -7 && b.speed > v - 1.5 && this.defendMoves < 1) consider(lerp(line, b.lat, 0.8), 'defend', false)
    const chosen = bPlan as Plan
    if (chosen === 'defend' && this.plan !== 'defend') this.defendMoves++
    if (corner > 0.5 || !b) this.defendMoves = 0
    if (this.route === 'up' && me.v.loc.edge === 0 && me.progress > ROUTE.widenFrom - 160) { bLat = clamp(line, clampLo, clampHi); bLine = false; bPlan = 'merge' }
    if (this.planHold <= 0 || !bFree || bPlan === this.plan) {
      if (bPlan !== this.plan) this.planHold = 0.8
      this.plan = bPlan; this.goalLat = bLat; this.useLine = bLine
    } else this.goalLat = clamp(this.goalLat, clampLo, clampHi)
    this.limitV = this.follow(ahead, this.goalLat, v)
  }

  /** Speed cap behind a car that shares the chosen corridor. */
  private follow(a: Seen | null, lat: number, v: number): number {
    this.blocker = a ? this.seen.indexOf(a) : -1
    if (!a || a.gap > 45) return 99
    const overlap = Math.min(Math.abs(a.lat - lat), Math.abs(a.lat - this.car.v.loc.lat) + 0.6)
    if (overlap > 2.2) return 99
    // Committed to a pass: no lifting while the car is still moving across, only just before the bumpers would meet.
    if (this.striking && this.blocker === 0 && this.plan.startsWith('pass')) return Math.max(4, a.speed + (a.gap - 5.6) * 1.3)
    const want = 6 + v * 0.07
    return Math.max(4, a.speed + (a.gap - want) * 0.75)
  }

  /** Occasional believable errors, rolled once per corner. */
  private corner(w: TacticalView, idx: number, v: number): void {
    const L = LINES[this.route], look = Math.round(idx + v * 2 / LINE_STEP)
    const k = Math.abs(L.kappa[Math.min(L.n - 1, look)])
    if (k > 0.0035 && look > this.cornerIdx) {
      this.cornerIdx = look + 45
      if (this.rng.chance(this.style.mistakes * 0.16 * (1 - 0.6 * this.push))) { this.mistakeAt = w.time + 1; if (this.rng.chance(0.5)) this.wide = 1.3; else this.lift = 0.4 }
    }
    if (this.mistakeAt > 0 && w.time > this.mistakeAt + 1.8) { this.mistakeAt = -1; this.wide = 0; this.lift = 0 }
  }

  private tactics(w: TacticalView): void {
    const me = this.car, c = me.cmd, st = this.style, eq = w.equipment, now = w.time
    c.pulse = c.decoy = c.shield = c.clearance = c.slick = false
    const v = me.v.fwdSpeed, L = LINES[this.route], idx = lineIndex(L, me.v.loc.edge, me.v.loc.s)

    // --- Defense: react to an indicated lock after a human delay. ---
    const lock = eq.lockOn(me.index)
    if (lock) {
      if (this.reactLock !== lock.id) { this.reactLock = lock.id; this.react = now + this.rng.range(this.reaction[0], this.reaction[1]) }
      if (now >= this.react) {
        this.react = now + 0.7
        const r = this.rng.next()
        if (me.shield.state === 'ready' && me.energy >= 30 && r < 0.25 + st.defend * 0.65) c.shield = true
        else if (me.decoy.state === 'ready' && me.energy >= 20 && r < 0.75) c.decoy = true
        else if (me.pass && r < 0.5 - st.express * 0.4) c.clearance = true
      }
    } else if (st.defend > 0.7 && me.shield.state === 'ready' && me.energy > 62) {
      // An obvious marker from behind draws a pre-emptive shield, which then has to expire.
      for (const o of w.cars) if (o.target === me.index && o.targetValid && o.targetHold > 1.1 + this.reaction[1] && (this.seen[o.index]?.gap ?? NaN) > -45 && this.rng.chance(0.16)) { c.shield = true; break }
    }

    // --- Route and clearance ---
    if (!me.evidence && now > 8) {
      const useful = me.scanTarget >= 0 && me.scanValid
      c.scan = c.scan ? useful || me.scanGrace < 0.4 : useful && this.scanMood < 0.35 + st.express * 0.6 && this.rng.chance(0.3)
    } else c.scan = false
    if (me.v.loc.edge === 0 && me.pass && eq.clearanceAction(me) === 'express' && !me.reserved && this.scanMood * 0.5 < st.express * 0.62) c.clearance = true
    if (me.v.loc.edge <= 0) this.route = me.reserved ? 'up' : 'low'
    else if (me.v.loc.edge === 2) this.route = 'up'
    else if (me.v.loc.edge === 1) this.route = 'low'

    // --- Overdrive: spend on exits and straights, never into a braking zone. ---
    const brakeSoon = (t: number) => { const i = idx + v * t / LINE_STEP; return sampleLine(L, 'speed', i) * this.pace < v + 2 }
    const reserve = 18 + st.energyCare * 46
    const effort = this.effort(), room = (t: number) => sampleLine(L, 'ceil', idx + v * t / LINE_STEP) * effort - v
    this.clear = 0; for (let t = 0.5; t <= 7 && room(t) > 2; t += 0.5) this.clear = t
    if (this.push > 0.35) {
      // Chasing: overdrive goes on wherever the throttle is already flat and no corner is near, and stops short of the heat cut-out.
      const floor = this.floor
      if (c.boost) { if (me.heat > 0.93 || me.energy < floor + 1 || room(0.45) < 1) c.boost = false }
      else if (me.overdrive.state === 'ready' && me.heat < (this.striking ? 0.5 : 0.25) && me.energy > floor + 16 && v > 20 && Math.min(room(0.3), room(0.8), room(1.4)) > 3) c.boost = true
    } else if (c.boost) { if (now > this.boostUntil || brakeSoon(1.2) || me.energy < reserve * 0.5) { c.boost = false; this.boostWait = now + 2.5 + this.rng.range(0, 3) } }
    else if (now > this.boostWait && now > 4 && me.overdrive.state === 'ready' && me.energy > reserve + (this.plan.startsWith('pass') ? 4 : 24) && !brakeSoon(this.plan.startsWith('pass') ? 1.8 : 2.6) && v > 22) {
      const exit = Math.abs(sampleLine(L, 'kappa', idx)) > 0.0015 && Math.abs(sampleLine(L, 'kappa', idx + v / LINE_STEP)) < 0.003
      const passing = this.plan.startsWith('pass') || (me.target >= 0 && w.cars[me.target].pulsed > 0.4)
      if (this.rng.chance(passing ? 0.5 : exit ? 0.1 + st.outside * 0.35 : 0.07)) { c.boost = true; this.boostUntil = now + this.rng.range(0.9, 2.1) }
    }

    // --- Attack ---
    this.wantsPlayer = false; me.prefer = -1
    if (w.truce || me.pulsed > 0) { this.intentTime = 0; w.releaseAttack(me.index); return }
    // Oil: only for a car lined up behind on a straight piece of road, far enough back to have a chance.
    if (!this.hunting && me.slick.state === 'ready' && me.energy > TUNING.devices.slick.cost + reserve * 0.5 && v > 25 && Math.abs(sampleLine(L, 'kappa', idx)) < 0.0035 && Math.abs(sampleLine(L, 'kappa', Math.max(0, idx - 30 / LINE_STEP))) < 0.0035) {
      for (const o of w.cars) {
        const s = this.seen[o.index]; if (o === me || !s || !s.visible || o.finished || !(s.gap < -8)) continue
        const back = -s.gap / Math.max(15, s.speed)
        if (back < 0.35 || back > 2.2 || Math.abs(s.lat - me.v.loc.lat) > 1.7 || s.speed < v - 4) continue
        if (this.rng.chance(0.006 + st.defend * 0.016 + st.aggression * 0.016) && w.mayOil(me.index)) { c.slick = true; break }
      }
    }
    // Hunters save their charge for the move and only shoot from a comfortable battery.
    const ready = me.pulse.state === 'ready' && me.energy > (this.hunting && !this.striking ? 58 : 25) + reserve * (st.aggression > 0.8 ? 0.15 : 0.6)
    let pick = -1, score = 0
    for (const o of w.cars) {
      const s = this.seen[o.index]
      if (o === me || !s || !s.visible || o.finished || !(s.gap > 6 && s.gap < 58) || s.shielded || o.protectedT > 0.5) continue
      if (Math.abs(bearing(me, o.v.pos)) > 0.2) continue
      if (this.hunting && o.index !== 0) continue
      const q = st.aggression * (o.index === w.aggressionTarget ? 1.25 : 0.55) * smooth(62, 16, s.gap) * (s.boosting ? 1.3 : 1)
      if (q > score) { score = q; pick = o.index }
    }
    if (pick >= 0) me.prefer = pick
    if (pick === 0 && st.aggression > 0.3) { this.wantsPlayer = true; this.intentTime += 0.2 } else this.intentTime = 0
    if (pick < 0 || !ready) { if (!eq.locks.some(l => l.from === me.index && l.to === 0)) w.releaseAttack(me.index); return }
    if (me.target !== pick || !me.targetValid || me.targetHold < 0.5) return
    if (pick === 0) { if (this.intentTime >= 0.6 && (this.striking || this.rng.chance(0.25 + score * 0.6)) && w.reserveAttack(me.index)) c.pulse = true }
    else if (this.rng.chance(score * 0.17)) c.pulse = true
  }

  /** Pace fraction for the current push. The express deck is narrow and ends in a braking zone, so nobody goes past the reference there. */
  private effort(): number { return lerp(this.pace, Math.max(this.pace, this.car.v.loc.edge === 2 ? Math.min(this.limit, 1.005) : this.limit), this.push) }

  /** Path tracking and pedals. Uses exactly the same control surface as a human. */
  private drive(): void {
    const me = this.car.v, L = LINES[this.route], v = Math.max(0, me.fwdSpeed), c = me.controls
    const idx = lineIndex(L, me.loc.edge, me.loc.s)
    // Each edge measures lateral position from its own center, so carry the plan across a junction.
    if (this.lastEdge !== me.loc.edge) { if (this.lastEdge >= 0) { this.goalLat = this.off = me.loc.lat } this.lastEdge = me.loc.edge }
    const ld = clamp(6 + 0.45 * v, 8, 42), lIdx = idx + ld / LINE_STEP
    const line = sampleLine(L, 'lat', idx) + this.wide * Math.sign(sampleLine(L, 'kappa', idx + 6)) * smooth(0.002, 0.005, Math.abs(sampleLine(L, 'kappa', idx + 6)))
    const lineAhead = sampleLine(L, 'lat', lIdx), vm = Math.max(v, 6)
    const ka = idx + v * 0.1 / LINE_STEP, kc = TRACK.kappaAt(me.loc.edge, me.loc.s + v * 0.1)
    const kLane = kc / (1 + kc * me.loc.lat), kLine = sampleLine(L, 'kappa', ka)
    const lineV = (sampleLine(L, 'lat', idx + 1) - sampleLine(L, 'lat', idx - 1)) / (2 * LINE_STEP) * v
    const lo = sampleLine(L, 'lo', idx), hi = sampleLine(L, 'hi', idx)
    // Lateral plan in road coordinates: critically damped and acceleration limited. On the line it inherits
    // the line's own curvature, in a lane it inherits the road's.
    const goal = this.useLine ? line : clamp(this.goalLat, Math.max(lo, sampleLine(L, 'lo', lIdx)), Math.min(hi, sampleLine(L, 'hi', lIdx)))
    const goalV = this.useLine ? lineV : 0, maxV = clamp(1.2 + v * 0.06, 1.4, 4.4)
    const acc = clamp((goal - this.off) * 2.6 + (goalV - this.offV) * 3.2, -4.4, 4.4)
    const base = this.useLine ? kLine : kLane
    this.offV = clamp(this.offV + (acc + (this.useLine ? (kLane - kLine) * vm * vm : 0)) * DT, -maxV - Math.abs(goalV), maxV + Math.abs(goalV))
    this.off += this.offV * DT
    if (this.off < lo - 0.2 || this.off > hi + 0.2) { this.off = clamp(this.off, lo - 0.2, hi + 0.2); this.offV *= 0.9 }
    const latV = me.vel.x * me.frame.r.x + me.vel.y * me.frame.r.y + me.vel.z * me.frame.r.z
    const corr = clamp((me.loc.lat - this.off) * 4.2 + (latV - this.offV) * 3.9, -6.5, 6.5) / (vm * vm)
    const k = base - acc / (vm * vm) + corr
    const yawErr = k * v - me.yawRate
    const want = Math.atan(V.wheelbase * k) * (1 + 0.0009 * v * v) + yawErr * lerp(0.05, 0.022, smooth(15, 60, v))
    const steer = clamp(-want / steerLimit(v, me.roadMu), -1, 1)
    this.steerCmd = approach(this.steerCmd, steer, DT * 6.5)
    c.steer = this.steerCmd

    // Pace is applied here once, to the finished speed profile.
    const pace = this.effort() * this.ease
    const at = idx + v * (0.1 - this.style.brakeLate * 0.05) / LINE_STEP
    // Away from the line the corner is tighter, so blend toward the constant-lane profile.
    const off = Math.max(Math.abs(me.loc.lat - sampleLine(L, 'lat', idx)), this.useLine ? 0 : Math.abs(this.goalLat - lineAhead) * 0.8)
    const curv = Math.abs(sampleLine(L, 'kappa', idx + v * 0.4 / LINE_STEP))
    let vt = lerp(sampleLine(L, 'speed', at), Math.min(sampleLine(L, 'speed', at), sampleLine(L, 'laneSpeed', at)), smooth(0.5, 2.4, off)) * pace
    if (this.lift > 0) vt *= 0.94
    // Tow, overdrive and a committed pass are the only ways above the driver's own pace on a straight.
    const straight = smooth(0.004, 0.001, curv)
    vt += straight * ((this.car.cmd.boost ? 7 : 0) + me.draft * 5 + (this.plan.startsWith('pass') ? 1.5 : 0))
    // At full effort only corners, brakes and other cars set the speed, so what a tow or overdrive won is kept.
    if (this.push > 0) { const w = smooth(0.5, 2.4, off), top = sampleLine(L, 'ceil', at); vt = Math.min(vt + this.push * 9, lerp(top, Math.min(top, sampleLine(L, 'laneCeil', at)), w) * pace) }
    vt = Math.min(vt, this.limitV)
    const e = vt - v
    this.integral = clamp(this.integral + e * DT * 0.2, -0.25, 0.3)
    if (this.braking ? e > -0.3 : e < -1.6) this.braking = !this.braking
    if (this.braking) { c.brake = sat(-e * 0.28 + 0.12); c.throttle = 0; this.integral = 0 }
    else { c.brake = 0; c.throttle = sat(0.42 + e * 0.38 + this.integral) }
    c.handbrake = false; c.aero = false
  }

  /** Formation driving before the start signal. */
  cruiseFor(c: CarState): void {
    const k = c.v.controls
    this.goalLat = this.off = c.v.loc.lat; this.lastEdge = c.v.loc.edge
    k.steer = 0; k.brake = 0; k.throttle = sat(0.25 + (20 - c.v.fwdSpeed) * 0.5)
  }
}
