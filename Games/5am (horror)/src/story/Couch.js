// Couch.js
// @version 0.8.0
// Sitting on the couch, lying down, and getting up again. Asking to walk gets
// the player up, unless they are asleep.

import { degrees } from '../core/math.js';
import { distance, meetsBox } from '../interaction/aim.js';

export class Couch {
  #pose = null; // "sit" or "lie" while on it
  #rested = false;

  asleep = false;

  constructor(bus, config, sleep) {
    this.bus = bus;
    this.config = config;
    this.seconds = sleep;
    this.mayLie = () => ''; // a reason not to, in words; set by the story
    this.onLie = () => {};
    this.onUp = () => {};
    bus.on('world:ready', ({ cabin: { frame, floor } }) => {
      Object.assign(this, { frame, floor });
      const target = { ...frame.toWorld(-0.44, -0.15), y: floor + 0.45, halfX: 0.5, halfY: 0.45, halfZ: 1, angle: frame.angle };
      bus.emit('use:offer', { thing: this.#thing(target) });
    });
    bus.on('player:arrived', () => (this.#rested = Boolean(this.#pose)));
    bus.on('player:wish', () => this.#rested && !this.asleep && this.getUp());
    bus.on('mimic:caught', () => this.#pose && this.reset());
  }

  get taken() {
    return this.#pose !== null;
  }

  #at(name, seconds) {
    const { at: [x, y, z], yaw, pitch, roll = 0 } = this.config[name];
    return { ...this.frame.toWorld(x, z), y: y === null ? null : this.floor + y, yaw: degrees(yaw) + this.frame.angle, pitch: degrees(pitch), roll: degrees(roll), seconds };
  }

  // Puts the player there at once, to start a scene.
  start(pose) {
    this.#guide(pose, [this.#at(pose, 0)]);
  }

  #guide(pose, path) {
    const { look } = this.config[pose];
    this.#pose = pose;
    this.#rested = false;
    this.bus.emit('hands:busy', { busy: true });
    this.bus.emit('player:guide', { path, stay: { yaw: degrees(look.yaw), pitch: degrees(look.pitch) } });
  }

  lieDown() {
    const [sit, lie] = this.seconds.down;
    this.#guide('lie', [this.#at('sit', sit), this.#at('lie', lie)]);
    this.bus.emit('couch:used', { way: 'lie' });
    this.onLie();
  }

  getUp() {
    if (!this.#pose) return;
    const [sit, stand] = this.seconds.up;
    const path = this.#pose === 'lie' ? [this.#at('sit', sit), this.#at('stand', stand)] : [this.#at('stand', stand)];
    this.#pose = null;
    this.bus.emit('hands:busy', { busy: false });
    this.bus.emit('player:guide', { path, stay: null });
    this.bus.emit('couch:used', { way: 'up' });
    this.onUp();
  }

  // Forgets the player, to start over.
  reset() {
    this.#pose = null;
    this.asleep = false;
    this.bus.emit('hands:busy', { busy: false });
  }

  #thing(target) {
    return {
      id: 'couch',
      solid: null,
      aim: (eye, look, reach) => {
        if (this.#pose) return null;
        const away = meetsBox(eye, look, target);
        return away === null || away > reach ? null : { distance: away, plain: false };
      },
      near: (eye) => Math.max(0, distance(eye, target) - 0.8),
      words: () => ({ name: 'couch', use: { tap: 'lie down' } }),
      tap: () => {
        const reason = this.mayLie();
        if (reason) this.bus.emit('use:say', { text: reason });
        else this.lieDown();
      },
    };
  }
}
