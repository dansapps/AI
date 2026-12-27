// Outdoors.js
// @version 0.6.0
// Sounds among trees. Distance dulls them and leaves more echo than sound, and
// the walls of the cabin dull them again. Everything heard from the forest is
// played through here, so an owl, a footstep and the mimic all sit in one place.

import { clamp, lerp, smoothstep } from '../core/math.js';

// What distance and walls do to a sound: pure numbers, tested alone.
export function acrossForest(distance, carry, shelter, config) {
  const { muffle, fade, dullest, echo, far, indoors } = config;
  const direct = carry / Math.max(carry, distance);
  return {
    gain: lerp(1, indoors.gain, shelter),
    muffle: Math.max(dullest, muffle * Math.exp(-distance / fade)) * lerp(1, indoors.muffle / muffle, shelter ** 0.5),
    // The echo comes from all around, so it fades more slowly than the sound itself.
    echo: echo * lerp(0.12, 1, smoothstep(3, far, distance)) * Math.sqrt(direct) * lerp(1, 0.25, shelter),
  };
}

export class Outdoors {
  #ears = { x: 0, y: 0, z: 0 };
  #told = false;

  shelter = 0;

  constructor(bus, audio, config) {
    this.audio = audio;
    this.config = config;
    bus.on('player:moved', ({ eye, indoors }) => {
      Object.assign(this.#ears, { x: eye.x, y: eye.y, z: eye.z });
      if (!this.#told) this.shelter = indoors ? 1 : 0;
    });
    bus.on('player:shelter', ({ amount }) => {
      this.#told = true;
      this.shelter = clamp(amount, 0, 1);
    });
  }

  distanceTo({ x, y, z }) {
    return Math.hypot(x - this.#ears.x, y - this.#ears.y, z - this.#ears.z);
  }

  // carry: the distance in metres at which it is as loud as the recording.
  play(name, position, { gain = 1, carry = 1.5, echo = 1, ...options } = {}) {
    const heard = acrossForest(this.distanceTo(position), carry, this.shelter, this.config);
    return this.audio.play(name, { ...options, position, nearest: carry, gain: gain * heard.gain, muffle: heard.muffle, echo: heard.echo * echo });
  }
}
