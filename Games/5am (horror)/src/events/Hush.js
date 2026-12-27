// Hush.js
// @version 0.7.0
// How silent the forest is. It goes quiet around the mimic, and sometimes for
// no reason you can see, so silence never proves that it is there.

import { smoothstep } from '../core/math.js';

export class Hush {
  #mimic = 0;
  #held = 0; // seconds of silence still to come

  amount = 0;

  constructor(bus, config) {
    this.bus = bus;
    this.config = config;
    const [from, to] = config.mimic;
    bus.on('mimic:moved', ({ active, distance }) => (this.#mimic = active ? 1 - smoothstep(to, from, distance) : 0));
  }

  // now: not one insect after another, but all at once.
  hold(seconds, { now = false } = {}) {
    this.#held = Math.max(this.#held, seconds);
    if (now) this.#say(1);
  }

  release() {
    this.#held = 0;
    this.#say(this.#mimic);
  }

  #say(amount) {
    this.amount = amount;
    this.bus.emit('forest:hush', { amount });
  }

  update(dt) {
    this.#held = Math.max(0, this.#held - dt);
    const target = Math.max(this.#mimic, this.#held > 0 ? 1 : 0);
    const { fallTime, riseTime } = this.config;
    const before = this.amount;
    // Straight, not eased, so insects stop one after another instead of all at once.
    if (target > this.amount) this.amount = Math.min(target, this.amount + dt / fallTime);
    else this.amount = Math.max(target, this.amount - dt / riseTime);
    if (this.amount !== before) this.bus.emit('forest:hush', { amount: this.amount });
  }
}
