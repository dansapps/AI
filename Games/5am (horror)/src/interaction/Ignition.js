// Ignition.js
// @version 0.9.0
// What turning the key does. Pure numbers and words, tested alone. A tired
// engine dies a few times before it catches. How often it has died is kept, so
// letting go of the key costs only the turn you were at.

export class Ignition {
  #time = 0; // seconds into this turn
  #rest = 0;
  #stopped = false; // nothing more happens until the key is let go

  died = 0; // how many turns are behind it
  cranking = false;

  constructor(config) {
    this.config = config;
  }

  reset() {
    this.died = this.#time = this.#rest = 0;
    this.#stopped = this.cranking = false;
  }

  // The key is held for another dt. missing: "battery", "hood", "gate", "fuel" or
  // null. Returns what happens now: "click", "refuse", "crank", "die", "catch" or null.
  turn(dt, missing) {
    if (this.#stopped) return null;
    if (this.#rest > 0) {
      this.#rest -= dt;
      return null;
    }
    if (!this.cranking) {
      if (missing && missing !== 'fuel') {
        this.#stopped = true;
        return missing === 'battery' ? 'click' : 'refuse';
      }
      this.cranking = true;
      this.#time = 0;
      return 'crank';
    }
    this.#time += dt;
    const { tries, dry, rest } = this.config;
    if (missing === 'fuel') {
      if (this.#time < dry) return null;
      this.cranking = false;
      this.#stopped = true;
      return 'die';
    }
    if (this.#time < tries[Math.min(this.died, tries.length - 1)]) return null;
    this.cranking = false;
    if (this.died >= tries.length - 1) {
      this.#stopped = true;
      return 'catch';
    }
    this.died++;
    this.#rest = rest;
    return 'die';
  }

  // The key is let go. Returns "stop" if the engine was turning over.
  letGo() {
    const was = this.cranking;
    this.cranking = this.#stopped = false;
    this.#rest = this.#time = 0;
    return was ? 'stop' : null;
  }
}
