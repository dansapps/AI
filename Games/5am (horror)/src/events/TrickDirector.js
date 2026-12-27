// TrickDirector.js
// @version 0.9.0
// Decides when the forest does something, and what. It waits a random time,
// never plays the same trick twice running and gives each one a rest, so there
// is no pattern to learn. It keeps quiet while the mimic hunts or talks: by then
// the player should only hear what is really there.
//
// A trick is { name, ready(player), begin(player) -> seconds it lasts,
// update(dt, player), stop() }; all but name and begin may be left out.

import { createRandom } from '../core/math.js';

export class TrickDirector {
  #player = null;
  #wait;
  #running = null;
  #last = null;
  #rested = new Map(); // when each trick may come again
  #time = 0;
  #boldness = 0;
  #hunted = false;
  #allowed = true;
  #tested = -1;

  last = 'none yet';

  constructor(bus, config, tricks, seed = Math.floor(Math.random() * 1e9)) {
    this.bus = bus;
    this.config = config;
    this.tricks = tricks;
    this.random = createRandom(seed);
    this.#wait = this.random.range(...config.firstAfter);
    for (const { name } of tricks) if (!config.tricks[name]) throw new Error(`Trick "${name}" is missing in forest.json.`);
    bus.on('player:moved', (player) => (this.#player = player));
    bus.on('mimic:wake', ({ boldness }) => (this.#boldness = boldness));
    bus.on('mimic:boldness', ({ boldness }) => (this.#boldness = boldness));
    bus.on('mimic:sleep', () => (this.#boldness = 0));
    bus.on('mimic:moved', ({ active, state }) => (this.#hunted = active && ['talk', 'hunt', 'search', 'catch'].includes(state)));
    bus.on('forest:tricks', ({ allowed }) => {
      this.#allowed = allowed;
      if (!allowed) this.#end();
    });
  }

  #begin(trick) {
    this.#end();
    this.#last = trick.name;
    this.last = trick.name;
    this.#rested.set(trick.name, this.#time + this.config.tricks[trick.name].rest);
    this.#running = { trick, left: trick.begin(this.#player) ?? 0 };
    this.bus.emit('forest:trick', { name: trick.name });
  }

  #end() {
    this.#running?.trick.stop?.();
    this.#running = null;
  }

  #pick() {
    const open = this.tricks.filter((t) => t.name !== this.#last && (this.#rested.get(t.name) ?? 0) <= this.#time && (t.ready?.(this.#player) ?? true));
    let ticket = this.random.next() * open.reduce((sum, t) => sum + this.config.tricks[t.name].weight, 0);
    return open.find((t) => (ticket -= this.config.tricks[t.name].weight) <= 0) ?? null;
  }

  // For the test panel: the next trick of the list, now.
  testNext() {
    if (!this.#player) return;
    this.#tested = (this.#tested + 1) % this.tricks.length;
    this.#begin(this.tricks[this.#tested]);
  }

  update(dt) {
    this.#time += dt;
    if (!this.#player) return;
    if (this.#running) {
      this.#running.trick.update?.(dt, this.#player);
      this.#running.left -= dt;
      if (this.#running.left <= 0) this.#end();
      return;
    }
    if (!this.#allowed || this.#hunted) return;
    this.#wait -= dt;
    if (this.#wait > 0) return;
    const trick = this.#pick();
    this.#wait = trick ? this.random.range(...this.config.wait) * this.config.perBoldness ** this.#boldness : 5;
    if (trick) this.#begin(trick);
  }
}
