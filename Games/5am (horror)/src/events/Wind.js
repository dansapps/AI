// Wind.js
// @version 0.6.0
// How hard it blows: slow swells with a gust now and then. The trees bend and
// the wind sounds by the same number, and both stop when the forest falls silent.

import { createRandom } from '../core/math.js';

export class Wind {
  #time = 0;
  #gust = null;
  #next;
  #hush = 0;

  strength = 0;

  // sway: the shader number that bends every plant, { value }.
  constructor(bus, config, sway) {
    this.bus = bus;
    this.config = config;
    this.sway = sway;
    this.random = createRandom(97);
    this.#next = this.random.range(4, 12);
    bus.on('forest:hush', ({ amount }) => (this.#hush = amount));
  }

  update(dt) {
    const { calm, swell, swellTime, gustEvery, gustLength, gust, hushed } = this.config;
    this.#time += dt;
    let started = 0;
    if (!this.#gust && this.#time > this.#next && this.#hush < 0.2) {
      started = this.random.range(...gustLength);
      this.#gust = { from: this.#time, length: started, size: gust * this.random.range(0.5, 1) };
    }
    let push = 0;
    if (this.#gust) {
      const t = (this.#time - this.#gust.from) / this.#gust.length;
      if (t >= 1) {
        this.#gust = null;
        this.#next = this.#time + this.random.range(...gustEvery);
      } else push = this.#gust.size * Math.sin(Math.PI * t ** 0.75) ** 2;
    }
    const t = (this.#time / swellTime) * Math.PI * 2;
    const slow = 0.5 + 0.3 * Math.sin(t) + 0.2 * Math.sin(t * 2.37 + 1);
    this.strength = (calm + swell * slow + push) * (1 - this.#hush * (1 - hushed));
    this.sway.value = this.strength;
    this.bus.emit('forest:wind', { strength: this.strength, gust: started });
  }
}
