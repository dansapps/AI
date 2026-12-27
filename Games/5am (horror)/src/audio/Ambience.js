// Ambience.js
// @version 0.6.0
// The bed of sound under the forest: wind, gusts, and the insects too far away
// to tell apart. It follows "forest:wind" and falls silent with "forest:hush".

import { lerp, smoothstep } from '../core/math.js';

const EASE = 0.18; // seconds the sound needs to follow a change

export class Ambience {
  #wind = null;
  #insects = null;
  #gust = null;
  #strength = 0;
  #hush = 0;

  constructor(bus, audio, outdoors, config) {
    this.audio = audio;
    this.outdoors = outdoors;
    this.config = config;
    bus.on('forest:hush', ({ amount }) => (this.#hush = amount));
    bus.on('forest:wind', ({ strength, gust }) => {
      this.#strength = strength;
      if (gust) this.#blow();
    });
  }

  #blow() {
    const { shelter } = this.outdoors;
    this.#gust = this.audio.play('gust', { bus: 'ambience', gain: this.#windLevel(shelter), muffle: this.#windMuffle(shelter), pan: Math.random() * 1.4 - 0.7 });
  }

  #windLevel(shelter) {
    return lerp(1, this.config.wind.air, this.#hush) * lerp(1, this.config.indoors.wind, shelter);
  }

  #windMuffle(shelter) {
    return this.config.wind.muffle * (this.config.indoors.windMuffle / this.config.wind.muffle) ** shelter;
  }

  update() {
    // Sound is only allowed after the first click, so keep trying until it starts.
    this.#wind ??= this.audio.play('wind', { bus: 'ambience', gain: 0.0001, muffle: 16000 });
    this.#insects ??= this.audio.play('insects', { bus: 'ambience', gain: 0.0001, muffle: 12000 });
    if (!this.#wind || !this.#insects) return;
    const { shelter } = this.outdoors;
    const { wind, insects, indoors } = this.config;
    const at = this.audio.context.currentTime;
    const level = this.#windLevel(shelter);
    const follow = (param, value) => param.setTargetAtTime(value, at, EASE);
    follow(this.#wind.level.gain, lerp(wind.gain[0], wind.gain[1], Math.min(1.3, this.#strength)) * level);
    follow(this.#wind.filter.frequency, this.#windMuffle(shelter));
    // The far insects stop a little before the wind does.
    follow(this.#insects.level.gain, insects.gain * (1 - smoothstep(0.05, 0.7, this.#hush)) * lerp(1, indoors.insects, shelter));
    follow(this.#insects.filter.frequency, 12000 * (indoors.insectsMuffle / 12000) ** shelter);
    if (this.#gust && this.#hush > 0.4) {
      this.#gust.stop(1.2);
      this.#gust = null;
    }
  }
}
