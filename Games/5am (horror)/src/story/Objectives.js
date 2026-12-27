// Objectives.js
// @version 0.11.0
// What the player needs to get away: a few things that lie in different places.
// They can be found in any order. Each one makes the mimic bolder, and the next
// place is what it tries to pull the player away from.

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Objectives {
  #things = []; // { kind, at } of every one of them in the world
  found = new Set(); // kinds the player has had in their hands
  used = new Set(); // and those that are where they belong
  #at = { x: 0, z: 0 };

  // config: { kinds, last }. onFound is called with how many there are now.
  constructor(bus, config, onFound = () => {}) {
    this.config = config;
    this.onFound = onFound;
    bus.on('world:ready', ({ props }) => (this.#things = props.loose.filter(({ kind }) => config.kinds.includes(kind))));
    bus.on('player:moved', ({ position }) => (this.#at = position));
    bus.on('item:taken', ({ kind }) => this.#take(kind));
    bus.on('item:used', ({ kind }) => config.kinds.includes(kind) && this.used.add(kind));
  }

  get count() {
    return this.found.size;
  }

  get complete() {
    return this.found.size === this.config.kinds.length;
  }

  // Where the player should go next: to the nearest thing still missing, and
  // with everything in hand to the last place. Null if there is nothing to find.
  get goal() {
    if (this.complete) return this.config.last;
    const missing = this.#things.filter(({ kind }) => !this.found.has(kind)).map(({ at }) => ({ x: at.x, z: at.z }));
    return missing.sort((a, b) => flat(a, this.#at) - flat(b, this.#at))[0] ?? null;
  }

  reset() {
    this.found.clear();
    this.used.clear();
  }

  #take(kind) {
    if (!this.config.kinds.includes(kind) || this.found.has(kind)) return;
    this.found.add(kind);
    this.onFound(this.found.size);
  }
}
