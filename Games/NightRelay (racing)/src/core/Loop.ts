import { DT, TUNING } from '../data/tuning.ts'

/** Fixed-step accumulator. Physics rate never changes; only the number of steps per frame does. */
export class Loop {
  private acc = 0
  dropped = 0; steps = 0
  /** Runs due ticks and returns the interpolation factor between the last two states. */
  advance(elapsed: number, step: () => void): number {
    this.acc += Math.max(0, elapsed); this.steps = 0
    while (this.acc >= DT - 1e-9 && this.steps < TUNING.physics.maxSubsteps) { this.acc -= DT; this.steps++; step() }
    if (this.acc >= DT) { this.dropped += this.acc - DT * 0.5; this.acc = DT * 0.5 }
    return Math.min(1, Math.max(0, this.acc / DT))
  }
  reset(): void { this.acc = 0 }
}
