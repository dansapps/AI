// MonsterSounds.js
// @version 0.11.0
// Once he is the monster he is never quite silent. Something in its throat drums and
// clicks, like a woodpecker, and always from where it is: whoever listens knows how near
// it is and on which side. It gets faster when it hunts. And it screams before it charges.

import { lerp } from '../core/math.js';

export class MonsterSounds {
  #state = null;
  #wait = 0;

  // config: "monster" in audio.json
  constructor(bus, outdoors, config, random = Math.random) {
    Object.assign(this, { bus, outdoors, config, random });
    this.#wait = config.first;
    bus.on('mimic:moved', (state) => (this.#state = state.active ? state : null));
    bus.on('mimic:revealed', () => (this.#wait = config.first));
    bus.on('mimic:scream', ({ position }) => {
      const { carry, gain } = config.scream;
      outdoors.play('mimic-scream', { ...position }, { carry, gain });
      this.#wait = Math.max(this.#wait, 3.5);
    });
  }

  update(dt) {
    const m = this.#state;
    const { every, carry, near } = this.config;
    if (!m || m.form !== 'true' || m.unfold < 1 || m.state === 'catch') return;
    if ((this.#wait -= dt) > 0) return;
    this.#wait = lerp(...(every[m.state] ?? every.usual), this.random());
    const position = { x: m.position.x, y: m.position.y + 2.9, z: m.position.z };
    // Close by one hears the clicks between the strokes.
    const sound = this.random() < (m.distance < near ? 0.55 : 0.2) ? 'mimic-chirp' : 'mimic-drum';
    this.outdoors.play(sound, position, { carry });
    this.bus.emit('mimic:chirp', { position, near: m.distance });
  }
}
