// Fire.js
// @version 0.7.0
// How the fire burns: which logs lie on it, how hot it is, and when it dies. The
// mimic stays outside while it burns, so every log is time. No pictures or
// sounds here; Hearth.js and FireSounds.js follow the events.

import { clamp, lerp } from '../core/math.js';

export class Fire {
  #catching = 0; // seconds a log has lain on the embers

  logs = []; // how much of each is left, 1 to 0, the oldest first
  heat = 0;
  burning = false;

  // embers: how hot what remains is when the last log is gone.
  constructor(config, embers, most) {
    this.config = config;
    this.embers = embers;
    this.most = most;
  }

  get full() {
    return this.logs.length >= this.most;
  }

  // Cold ash takes a match; embers and flames do not.
  get cold() {
    return this.heat < this.embers * 0.5;
  }

  get ready() {
    return !this.burning && this.cold && this.logs.length >= this.config.needed;
  }

  lay() {
    if (this.full) return false;
    this.logs.push(1);
    return true;
  }

  light() {
    if (!this.logs.length) return false;
    this.burning = true;
    return true;
  }

  // Starts over with a cold hearth, with embers, or with whatever is given.
  set({ logs = [], heat = 0, burning = false } = {}) {
    Object.assign(this, { logs: [...logs], heat, burning });
    this.#catching = 0;
  }

  // Returns true when it caught or went out by itself.
  update(dt) {
    const { config, embers } = this;
    const before = this.burning;
    if (this.burning) {
      // One log burns at a time; the others only char.
      let burnt = dt / config.burn;
      while (this.logs.length && burnt > 0) {
        const share = Math.min(this.logs[0], burnt);
        this.logs[0] -= share;
        burnt -= share;
        if (this.logs[0] > 1e-6) break;
        this.logs.shift();
      }
      for (let i = 1; i < this.logs.length; i++) this.logs[i] = Math.max(0.5, this.logs[i] - (dt / config.burn) * 0.4);
      if (!this.logs.length) this.burning = false;
    } else if (this.logs.length && !this.cold) {
      this.#catching += dt;
      if (this.#catching >= config.catches) this.burning = true;
    } else this.#catching = 0;
    if (this.burning) this.#catching = 0;

    const wood = this.logs.reduce((sum, left) => sum + left, 0);
    const target = this.burning ? lerp(config.low, 1, clamp((wood - 0.25) / 2.25, 0, 1)) : this.cold ? 0 : embers;
    const step = (target > this.heat ? config.grow : config.sink) * dt;
    this.heat += clamp(target - this.heat, -step, step);
    return this.burning !== before;
  }
}
