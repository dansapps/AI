// Tension.js
// @version 0.9.0
// Fear without a meter. As the mimic closes in, the heart beats harder and
// faster, the edges of the view close in and swim, colour drains away and the
// hand with the flashlight shakes. It listens to where the mimic is and
// announces a level; it never decides anything for the mimic.

import { clamp, lerp, smoothstep } from '../core/math.js';

export class Tension {
  level = 0; // 0 calm, 1 terrified
  #pulse = 0; // 1 at a heartbeat, falling to 0
  #untilBeat = 0;
  #mimic = null;

  constructor(bus, config) {
    this.bus = bus;
    this.config = config;
    this.ease = 1; // less movement on screen for players who turned head movement down
    bus.on('mimic:moved', (state) => (this.#mimic = state));
    for (const fresh of ['mimic:wake', 'mimic:sleep']) bus.on(fresh, () => (this.level = 0));
    bus.on('settings:changed', ({ headBob }) => (this.ease = Math.min(1, headBob)));
  }

  // How frightened the player should be of what is happening right now.
  get target() {
    const m = this.#mimic;
    if (!m?.active) return 0;
    const { near, hunted, seen, strain } = this.config;
    const close = ({ from, to, most }) => smoothstep(from, to, m.distance) * most;
    let fear = lerp(close(near.hiker), close(near.true), m.unfold);
    if (m.watched && m.distance < near.true.from) fear += seen; // they can see it
    if (m.state === 'talk') fear += m.strain * strain; // the talk goes wrong
    if (m.state === 'hunt' && m.distance < hunted.within) fear = Math.max(fear, hunted.floor);
    if (m.state === 'catch') fear = 1;
    return clamp(fear, 0, 1);
  }

  get rate() {
    return lerp(...this.config.heart.rate, this.level);
  }

  update(dt) {
    const { rise, fall, heart, screen } = this.config;
    const { target } = this;
    this.level = target > this.level ? Math.min(target, this.level + rise * dt) : Math.max(target, this.level - fall * dt);
    const { level } = this;

    this.#untilBeat -= dt;
    this.#pulse = Math.max(0, this.#pulse - dt / screen.beatSeconds);
    if (level > heart.from && this.#untilBeat <= 0) {
      this.#untilBeat = 60 / this.rate;
      this.#pulse = 1;
      this.bus.emit('tension:beat', { level, strength: lerp(...heart.gain, level) });
    }

    const beat = 1 - screen.pulse + screen.pulse * this.#pulse;
    const fear = level ** 1.4; // hardly there at first, then quickly too much
    this.bus.emit('screen:effect', {
      source: 'fear', vignette: screen.vignette * fear * beat, blur: screen.blur * fear * beat, drain: screen.drain * fear, sway: screen.sway * fear * this.ease,
    });
    this.bus.emit('tension:level', { level });
  }
}
