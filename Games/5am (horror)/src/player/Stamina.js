// Stamina.js
// @version 0.12.0
// How much running is left in the player, and what running out does. Pure
// numbers with no drawing or sound, so it can be tested on its own.

import { clamp, damp, lerp } from '../core/math.js';

export class Stamina {
  #sinceSprint = Infinity;

  level = 1; // 1 rested, 0 nothing left
  exhausted = false; // from empty until partly recovered; no sprinting meanwhile
  effort = 0; // 0 calm, 1 gasping. Lags behind the level, as a real body does

  constructor(config) {
    this.config = config;
  }

  rest() {
    this.#sinceSprint = Infinity;
    this.level = 1;
    this.exhausted = false;
    this.effort = 0;
  }

  // The share of normal speed that is left for a gait, 0 to 1.
  limit(gait) {
    const c = this.config;
    if (this.exhausted) return lerp(c.exhaustedSpeed, 1, clamp(this.level / c.exhaustedUntil, 0, 1));
    if (gait === 'sprint') return lerp(c.tiredSprint, 1, clamp(this.level / c.tiredFrom, 0, 1));
    return 1;
  }

  // gait: what the body really did this frame. climb: how steeply uphill, 0 on the flat.
  update(dt, { gait, climb = 0 }) {
    const c = this.config;
    if (gait === 'sprint') {
      this.#sinceSprint = 0;
      this.level -= (dt / c.sprintSeconds) * (1 + climb * c.uphillCost);
    } else {
      this.#sinceSprint += dt;
      const share = gait === 'walk' ? c.walkRecovery : gait === 'crouch' ? c.crouchRecovery : 1;
      if (this.#sinceSprint > c.recoverDelay) this.level += (dt / c.recoverSeconds) * share;
    }
    this.level = clamp(this.level, 0, 1);
    if (this.level === 0) this.exhausted = true;
    else if (this.level >= c.exhaustedUntil) this.exhausted = false;

    const strain = Math.max((1 - this.level) ** c.lateEffort, gait === 'sprint' ? c.sprintEffort : 0, this.exhausted ? 0.85 : 0);
    this.effort = damp(this.effort, strain, strain > this.effort ? c.effortRise : c.effortFall, dt);
  }
}
