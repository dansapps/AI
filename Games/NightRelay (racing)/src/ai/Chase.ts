import { approach, lerp, sat, smooth } from '../core/math.ts'
import { TUNING, type DifficultyId } from '../data/tuning.ts'
import type { CarState } from '../sim/CarState.ts'
import { ROUTE } from '../track/TrackGraph.ts'
import type { Driver } from './Driver.ts'

/** Meters behind the player in which the slipstream is worth having. */
const TOW = 21

/**
 * Keeps the fight alive around a player who has got ahead. Rivals react as they are being passed, sit in the tow
 * and save charge, then take turns to slingshot past. They only spend margin and charge they already have:
 * same car, same grip, same power.
 */
export class Chase {
  /** The rival making its move, or -1. */
  striker = -1
  /** Moves tried and moves that took the place, for the development overlay and for measurements. */
  tried = 0; made = 0
  private left = 0; private rest = 0
  private readonly t: (typeof TUNING)['difficulty'][DifficultyId]['chase']

  constructor(difficulty: DifficultyId, drivers: readonly (Driver | null)[]) {
    const t = this.t = TUNING.difficulty[difficulty].chase; this.rest = t.rest
    for (const d of drivers) if (d) d.limit = lerp(t.limit[0], t.limit[1], d.style.pace)
  }

  /** Seconds of road between a rival and the player. Positive while the player is ahead. */
  static gap(p: CarState, c: CarState): number { return (p.progress - c.progress) / Math.max(20, c.v.fwdSpeed) }

  update(dt: number, p: CarState, drivers: readonly (Driver | null)[]): void {
    const t = this.t, behind = drivers.filter((d): d is Driver => !!d && d.car !== p && !d.car.finished && d.car.progress < p.progress).sort((a, b) => b.car.progress - a.car.progress)
    // The whole field hunts a leader. Someone still climbing through it keeps the places already won.
    const press = p.finished ? 0 : [1, 0.5, 0.1][p.place - 1] ?? 0, sprint = p.progress > ROUTE.finish - t.sprint
    if (press >= 0.5) this.strikes(dt, p, behind); else this.striker = -1
    for (const d of drivers) {
      if (!d || d.car === p) continue
      const rank = behind.indexOf(d), g = Chase.gap(p, d.car); let want = 0
      d.striking = d.car.index === this.striker; d.hunting = rank >= 0 && press > 0.4
      if (rank < 0) {
        // Side by side: only enough effort to be up to speed when the place is lost, and no overdrive.
        // A rival who has just got the nose ahead finishes the job first.
        const done = d.push > 0.6 && -g < 0.22; want = done ? 1 : t.resist * (1 - smooth(0.12, 0.4, -g)); d.floor = done ? 0 : 100
      } else {
        // Judged a moment ahead, so a rival answers the speed of the car going by and not just the distance already lost.
        const v = Math.max(20, d.car.v.fwdSpeed), over = g + (p.v.fwdSpeed - v) / v * 2.5 - t.gap - rank * t.spread, all = d.striking || (sprint && g < 1)
        want = all ? 1 : sat(over * 3 + 0.45)
        // In the tow: ride it and fill the battery. Out of it: spend charge to get back in.
        const back = p.progress - d.car.progress; d.floor = all ? 0 : back < TOW ? 100 : back < 65 ? TUNING.devices.pulse.cost : 0
      }
      want = Math.min(want, t.effort) * press; d.push = approach(d.push, want, dt * (want > d.push ? 1.5 : rank < 0 ? t.settle : 0.2))
    }
  }

  private strikes(dt: number, p: CarState, behind: Driver[]): void {
    const t = this.t
    if (this.striker >= 0) {
      const d = behind.find(q => q.car.index === this.striker), gaining = !!d && d.car.v.fwdSpeed > p.v.fwdSpeed + 0.6
      this.left -= dt * (gaining ? 0.35 : 1) // Nobody lifts while a move is working.
      if (!d && !p.finished) this.made++
      // Over when it worked, when time ran out, or when the player's defense landed.
      if (!d || this.left <= 0 || d.car.pulsed > 0 || d.car.v.oil > 0.3 || Chase.gap(p, d.car) > t.gap + 1) { this.striker = -1; this.rest = t.rest }
      return
    }
    this.rest -= dt; if (this.rest > 0 || p.finished) return
    // A slingshot needs a full battery, a clear lane, matched speed and road to use them on. After a long wait any stretch will do.
    const d = behind.slice(0, 2).find(q => p.progress - q.car.progress < TOW + 4 && q.car.energy > t.charge && q.open && q.car.v.fwdSpeed > p.v.fwdSpeed - 0.8 && (q.clear >= 3.5 || this.rest < -7) && q.car.pulsed <= 0 && q.car.v.oil === 0)
    if (d) { this.striker = d.car.index; this.left = t.strike; this.tried++ }
  }
}
