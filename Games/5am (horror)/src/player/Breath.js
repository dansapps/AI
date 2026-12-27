// Breath.js
// @version 0.2.0
// The rhythm of breathing: how fast, and when each breath in or out starts.
// Sound, the camera, the fog of the breath and later the monster all follow it.

import { lerp, smoothstep } from '../core/math.js';

const IN = 0.42; // the part of a cycle spent breathing in

export class Breath {
  #cycle = 0.95;

  rate = 0; // breaths a minute
  chest = 0; // 0 empty, 1 full

  constructor(config) {
    this.config = config;
    this.rate = config.calmRate;
  }

  // Returns "in" or "out" when that part of a breath starts, otherwise null.
  update(dt, effort) {
    const { calmRate, hardRate } = this.config;
    this.rate = lerp(calmRate, hardRate, effort ** 0.85);
    const before = this.#cycle;
    this.#cycle += (dt * this.rate) / 60;

    let started = null;
    if (before < IN && this.#cycle >= IN) started = 'out';
    if (this.#cycle >= 1) {
      this.#cycle %= 1;
      started = 'in';
    }
    // The chest fills evenly, empties quickly, then rests before the next breath.
    const c = this.#cycle;
    this.chest = c < IN ? smoothstep(0, IN, c) : 1 - smoothstep(IN, IN + 0.42, c);
    return started;
  }

  // How long the part that just started will last, in seconds.
  secondsOf(part) {
    return ((part === 'in' ? IN : 1 - IN) * 60) / this.rate;
  }
}
