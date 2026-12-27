// Heartbeat.js
// @version 0.8.0
// The sound of the player's own heart: two thuds, closer together when it races.

import { lerp } from '../core/math.js';

export class Heartbeat {
  constructor(bus, audio, { heart }) {
    bus.on('tension:beat', ({ level, strength }) => {
      const pitch = lerp(...heart.pitch, level);
      const muffle = lerp(...heart.muffle, level);
      audio.play('heart-lub', { gain: strength, pitch, muffle });
      audio.play('heart-dub', { gain: strength * 0.75, pitch, muffle, delay: lerp(0.3, 0.15, level) });
    });
  }
}
