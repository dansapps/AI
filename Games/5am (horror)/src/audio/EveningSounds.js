// EveningSounds.js
// @version 0.7.0
// The axe, the logs, the fire, the clock and the couch.

import { clamp, lerp, smoothstep } from '../core/math.js';

export class EveningSounds {
  #fire = null;
  #shelter = 1;

  constructor(bus, audio) {
    bus.on('player:shelter', ({ amount }) => (this.#shelter = amount));

    bus.on('axe:taken', ({ taken, position }) => audio.play(taken ? 'wood-take' : 'axe-stuck', { position, gain: taken ? 0.8 : 0.5 }));
    bus.on('axe:raised', () => audio.play('axe-raise', { gain: 0.7 }));
    bus.on('axe:swung', () => audio.play('axe-swing', { gain: 0.8 }));
    bus.on('axe:hit', ({ split, position }) => audio.play(split ? 'axe-split' : 'axe-stuck', { position, nearest: 2, echo: split ? 0.55 : 0.2 }));
    bus.on('wood:set', ({ position }) => audio.play('wood-set', { position }));
    bus.on('wood:landed', ({ position }) => audio.play('wood-land', { position }));
    bus.on('wood:taken', ({ position }) => audio.play('wood-take', { position, gain: 0.9 }));
    bus.on('wood:stacked', ({ position, stacked }) => audio.play('wood-stack', { position, pitch: 1.06 - stacked * 0.012 }));

    bus.on('fire:fed', ({ position }) => audio.play('wood-lay', { position }));
    bus.on('fire:match', ({ way, position }) => {
      if (way === 'strike') audio.play('match-strike', { position, gain: 0.9 });
      if (way === 'catch') audio.play('fire-catch', { position });
    });
    bus.on('fire:heat', ({ heat, position }) => {
      if (heat < 0.02) {
        this.#fire?.stop(0.8);
        this.#fire = null;
        return;
      }
      this.#fire ??= audio.play('fire', { position, gain: 0.0001, muffle: 9000, nearest: 1.8 });
      if (!this.#fire) return; // no sound before the first click
      const at = audio.context.currentTime;
      const { level, filter } = this.#fire;
      // Embers only tick now and then; walls keep most of it in.
      const loud = lerp(0.05, 1, smoothstep(0.1, 0.9, heat)) * lerp(0.3, 1, this.#shelter);
      level.gain.setTargetAtTime(loud, at, 0.25);
      filter.frequency.setTargetAtTime(lerp(700, lerp(2600, 9000, clamp(heat, 0, 1)), this.#shelter), at, 0.25);
    });

    bus.on('clock:tick', ({ position }) => this.#shelter > 0.3 && audio.play('clock-tick', { position, gain: 0.5 * this.#shelter, nearest: 1 }));
    bus.on('couch:used', ({ way }) => audio.play(way === 'up' ? 'couch-out' : 'couch-in', { gain: 0.8 }));
  }
}
