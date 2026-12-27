// MimicSounds.js
// @version 0.6.0
// The mimic's feet, and the sound of it unfolding. As a hiker it walks like you
// do. In its true form each foot comes down like a felled trunk.

import { clamp, lerp } from '../core/math.js';

// When each crack comes while it changes, in seconds: slow at first, then faster,
// and the other way round when it folds back up. Pure numbers, tested alone.
export function changeTimes(count, seconds, unfolding) {
  const times = Array.from({ length: count }, (_, i) => seconds * 0.92 * (i / count) ** 0.6);
  return unfolding ? times : times.map((t) => seconds * 0.92 - t).reverse();
}

export class MimicSounds {
  #at = null;

  constructor(bus, outdoors, config) {
    this.outdoors = outdoors;
    this.config = config;
    bus.on('mimic:moved', ({ active, position }) => (this.#at = active ? position : null));
    bus.on('mimic:footstep', (step) => this.#step(step));
    bus.on('mimic:form', (change) => this.#change(change));
  }

  #step({ position, form, strength = 1, surface = 'leaves' }) {
    const { gain, carry } = this.config[form];
    const name = form === 'true' ? 'mimic-step' : `step-${surface}`;
    this.outdoors.play(name, position, { gain: gain * lerp(0.35, 1, clamp(strength, 0, 1)), carry, echo: form === 'true' ? 1 : 0.4 });
  }

  #change({ form, seconds }) {
    if (!this.#at) return;
    const { carry, cracks, wet } = this.config.change;
    const unfolding = form === 'true';
    const loud = unfolding ? 1 : 0.6;
    const say = (name, delay, gain, pitch = 1) => this.outdoors.play(name, { ...this.#at }, { delay, gain: gain * loud, pitch, carry });
    say('mimic-strain', 0, 0.9);
    if (seconds > 3) say('mimic-strain', seconds * 0.45, 1, 0.85);
    const times = changeTimes(cracks, seconds, unfolding);
    times.forEach((t, i) => say('mimic-crack', t, lerp(0.45, 1, unfolding ? i / cracks : 1 - i / cracks), lerp(1.15, 0.75, i / cracks)));
    for (let i = 0; i < wet; i++) say('mimic-wet', (seconds * 0.85 * i) / wet + 0.1, 0.8);
  }
}
