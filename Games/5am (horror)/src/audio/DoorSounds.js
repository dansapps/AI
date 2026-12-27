// DoorSounds.js
// @version 0.4.0
// Latch, hinge, wood and wall: turns the movement of a door into sound.

import { clamp } from '../core/math.js';

const TICK_EVERY = 0.025; // of a full swing, between two small catches of the hinge

export class DoorSounds {
  constructor(bus, audio) {
    const doors = new Map(); // where each door was, and how far it has to go to its next tick

    bus.on('door:started', ({ manner, open, opening, position }) => {
      const hard = manner === 'throw';
      if (opening && open < 0.01) audio.play('door-latch', { position, gain: hard ? 1 : 0.42, muffle: hard ? 9000 : 3800 });
      if (hard) audio.play('door-swing', { position, gain: 0.8 });
    });

    bus.on('door:moved', ({ id, manner, open, speed, position }) => {
      const door = doors.get(id) ?? doors.set(id, { was: 0, left: 0 }).get(id);
      door.left -= Math.abs(open - door.was);
      door.was = open;
      if (door.left > 0 || manner === 'throw') return;
      door.left = TICK_EVERY * (0.6 + Math.random() * 0.8);
      audio.play('door-tick', { position, gain: 0.3 + clamp(Math.abs(speed) / 60, 0, 1) * 0.5, pitch: 0.85 + Math.abs(speed) / 160 });
    });

    // The further it can be heard, the louder and brighter it is up close.
    bus.on('door:creaked', ({ manner, speed, position, noise }) => {
      const hurry = clamp(Math.abs(speed) / 200, 0, 1);
      audio.play('door-creak', {
        position, gain: manner === 'throw' ? 0.7 : 0.16 + noise * 0.11, pitch: 0.82 + hurry * 0.7, muffle: 1600 + noise * 1100,
      });
    });

    bus.on('door:stopped', ({ reason, force, position }) => {
      if (reason === 'shut' && force > 0.3) audio.play('door-slam', { position, gain: 0.45 + force * 0.55 });
      else if (reason === 'shut') audio.play('door-shut', { position, gain: 0.4 + force * 1.6 });
      else if (reason !== 'let go' && force > 0.03) audio.play('door-bump', { position, gain: 0.25 + force, muffle: 900 + force * 9000 });
    });
  }
}
