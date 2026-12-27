// Breathing.js
// @version 0.2.0
// The sound of the player's breath. There is no stamina bar: this is how you
// hear that you are running out, and that something else might hear you.

import { clamp, lerp, smoothstep } from '../core/math.js';

export class Breathing {
  constructor(bus, audio, config) {
    bus.on('player:breath', ({ part, effort, seconds }) => {
      if (effort < config.silentBelow) return;
      const hard = effort > config.hardFrom;
      const [low, high] = hard ? [config.hardFrom, 1] : [config.silentBelow, config.hardFrom];
      const t = smoothstep(low, high, effort);
      const range = hard ? config.hard : config.calm;
      audio.play(`breath-${part}-${hard ? 'hard' : 'calm'}`, {
        gain: lerp(range.gain[0], range.gain[1], t),
        muffle: lerp(range.muffle[0], range.muffle[1], t),
        pitch: clamp(config.usualSeconds[hard ? 'hard' : 'calm'] / seconds, 0.92, 1.1),
      });
    });
  }
}
