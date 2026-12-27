// Battery.js
// @version 0.8.0
// The flashlight's battery and bulb: draining, dimming, flickering and dying.
// Pure numbers with no drawing, so it can be tested on its own.

import { clamp, damp, lerp } from '../core/math.js';

export class Battery {
  #flicker = []; // the rest of a flicker: [{ seconds, light }]
  #dying = 0;
  #ghost = 0;

  level = 1; // 1 full, 0 empty
  on = false;
  light = 0; // how bright the bulb is right now, 0 to 1

  constructor(config, random = Math.random) {
    this.config = config;
    this.random = random;
  }

  get empty() {
    return this.level <= 0;
  }

  get secondsLeft() {
    return this.level * this.config.lifeSeconds;
  }

  // Brightness this charge can hold, before any flicker.
  get steady() {
    const { dimBelow, dimmest } = this.config;
    return this.level >= dimBelow ? 1 : lerp(dimmest, 1, (this.level / dimBelow) ** 0.75);
  }

  // Flips the switch. An empty battery only manages a short orange glow.
  toggle() {
    if (this.empty) {
      this.on = false;
      this.#ghost = 0.32;
      return false;
    }
    this.on = !this.on;
    this.#flicker = [];
    return this.on;
  }

  // A fist closes on the switch: it stutters on, with whatever is left in it.
  jolt() {
    this.on = true;
    this.level = Math.max(this.level, 0.02);
    this.#flicker = [];
    this.#startFlicker();
    this.#startFlicker();
  }

  // Fresh cells.
  renew(on) {
    this.level = 1;
    this.on = on;
    this.#flicker = [];
    this.#dying = this.#ghost = 0;
  }

  // Returns true at the moment the battery gives out.
  update(dt) {
    const c = this.config;
    let target = 0;
    let gaveOut = false;

    if (this.on) {
      this.level = Math.max(0, this.level - dt / c.lifeSeconds);
      target = this.steady;
      if (this.level < c.flickerBelow && !this.#flicker.length) {
        const [rare, often] = c.flickersPerMinute;
        const perSecond = lerp(often, rare, this.level / c.flickerBelow) / 60;
        if (this.random() < perSecond * dt) this.#startFlicker();
      }
      if (this.empty) {
        // The last of it: stuttering and fading for a moment, then dark.
        if (!this.#flicker.length) this.#startFlicker();
        this.#dying += dt;
        target *= clamp(1 - this.#dying / c.dyingSeconds, 0, 1);
        if (this.#dying >= c.dyingSeconds) {
          this.on = false;
          this.#dying = 0;
          this.#flicker = [];
          target = 0;
          gaveOut = true;
        }
      }
      if (this.#flicker.length) {
        target *= this.#flicker[0].light;
        this.#flicker[0].seconds -= dt;
        if (this.#flicker[0].seconds <= 0) this.#flicker.shift();
      }
    } else if (this.#ghost > 0) {
      this.#ghost -= dt;
      target = 0.1;
    }
    // A hot wire takes a moment to light up and to go dark.
    this.light = damp(this.light, target, target > this.light ? 38 : 26, dt);
    if (target === 0 && this.light < 0.002) this.light = 0;
    return gaveOut;
  }

  // A few quick drops in the light, uneven like a loose contact.
  #startFlicker() {
    const drops = 1 + Math.floor(this.random() * 3);
    for (let i = 0; i < drops; i++) {
      this.#flicker.push({ seconds: lerp(0.03, 0.13, this.random()), light: lerp(0.02, 0.45, this.random()) });
      this.#flicker.push({ seconds: lerp(0.04, 0.2, this.random()), light: lerp(0.7, 1, this.random()) });
    }
  }
}
