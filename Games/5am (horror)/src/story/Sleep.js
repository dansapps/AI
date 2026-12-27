// Sleep.js
// @version 0.7.0
// Eyelids that get heavy, a black screen with a ticking clock, silence, and the
// branch that wakes you. Times are in story.json; what changes in the world
// while you are asleep is up to Story.js.

import { lerp, smoothstep } from '../core/math.js';

// How far the eyes are shut at a time, from a list of [seconds, amount].
export function lidsAt(keys, time) {
  if (time <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [[from, a], [to, b]] = [keys[i - 1], keys[i]];
    if (time <= to) return lerp(a, b, smoothstep(from, to, time));
  }
  return keys.at(-1)[1];
}

export class Sleep {
  #time = null; // seconds since lying down, or null while wide awake
  #left = []; // what is still to happen: [seconds, name]

  constructor(bus, config, on) {
    this.bus = bus;
    this.config = config;
    this.on = on; // { black, silence, branch, awake }
  }

  get going() {
    return this.#time !== null;
  }

  // from "drowse": the whole way. from "black": already asleep.
  start(from = 'drowse') {
    const { black, tick, branch, awake } = this.config;
    this.#left = [[black, 'black'], [tick, 'silence'], [branch, 'branch'], [awake, 'awake']];
    this.#time = from === 'black' ? tick - 0.6 : 0;
    this.#show();
  }

  stop() {
    this.#time = null;
    this.#left = [];
    this.#lids(0);
  }

  #lids(amount) {
    this.bus.emit('screen:effect', { source: 'eyelids', lids: amount, blur: amount * 0.6 });
  }

  #show() {
    const { drowse, wake } = this.config;
    this.#lids(this.#time < wake[0][0] ? lidsAt(drowse, this.#time) : lidsAt(wake, this.#time));
  }

  update(dt, game) {
    if (this.#time === null || (game.state !== 'playing' && this.#time > 0.2)) return;
    this.#time += dt;
    while (this.#left.length && this.#time >= this.#left[0][0]) this.on[this.#left.shift()[1]]();
    this.#show();
    if (!this.#left.length && this.#time > this.config.wake.at(-1)[0]) this.stop();
  }
}
