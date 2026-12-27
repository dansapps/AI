// Hiding.js
// @version 0.9.0
// Getting into the wardrobe, under a bed or a desk or into the hollow log, and out
// again. Whoever hunts the player hears of it through "player:hidden", with the
// spot, and can only guess or remember seeing it.

import { clamp, degrees, smoothstep } from '../core/math.js';
import { distance, meetsBox } from './aim.js';

export class Hiding {
  #inside = null; // the spot the player is in or getting into
  #arrived = false;
  #doors = null; // { spot, time, seconds, torn } while the leaves of a wardrobe move

  constructor(bus, config) {
    this.bus = bus;
    this.config = config;
    bus.on('world:ready', ({ hidingSpots }) => {
      for (const spot of hidingSpots) this.bus.emit('use:offer', { thing: this.#thing(spot) });
    });
    bus.on('player:moved', ({ eye }) => (this.eye = eye));
    bus.on('player:arrived', () => this.#settle());
    bus.on('player:wish', () => this.#inside && this.#arrived && this.leave());
    bus.on('mimic:caught', () => this.#tornOut());
  }

  get spot() {
    return this.#arrived ? this.#inside : null;
  }

  // Forgets the player, to start over. Moving them is up to whoever does that.
  reset() {
    if (this.#doors) this.#turn(this.#doors.spot, 0);
    this.#doors = null;
    if (this.#inside && this.#arrived) this.bus.emit('player:hidden', { hidden: false, spot: this.#public(this.#inside) });
    this.#inside = null;
    this.#arrived = false;
  }

  // Something has the player and pulls them out. The doors stay open until reset().
  #tornOut() {
    const spot = this.#inside;
    if (!spot) return;
    if (this.#arrived) this.bus.emit('player:hidden', { hidden: false, spot: this.#public(spot) });
    this.#inside = null;
    this.#arrived = false;
    if (spot.leaves.length) this.#doors = { spot, time: 0, seconds: this.config.torn.seconds, torn: true };
  }

  #turn(spot, open) {
    for (const { object, side, turn } of spot.leaves) object.rotation.y = turn - side * open * degrees(this.config.leaves);
  }

  update(dt) {
    if (!this.#doors) return;
    const { spot, seconds, torn } = this.#doors;
    this.#doors.time += dt;
    const t = this.#doors.time / seconds;
    if (torn) return this.#turn(spot, smoothstep(0, 1, t) * this.config.torn.open);
    this.#turn(spot, smoothstep(0, 0.3, t) * (1 - smoothstep(0.72, 1, t)));
    if (t < 1) return;
    this.#doors = null;
    this.#noise(spot, 'shut');
  }

  #enter(spot) {
    const { noise } = this.config;
    const { front, inside, turn = this.config.turn } = spot;
    const step = this.config.step * clamp(Math.hypot(this.eye.x - front.x, this.eye.z - front.z), 0.6, 1.6);
    const towards = Math.atan2(-(inside.x - front.x), -(inside.z - front.z));
    this.#inside = spot;
    this.#arrived = false;
    this.#swing(spot, step + turn);
    this.bus.emit('player:guide', {
      stance: spot.stance,
      path: [
        { ...front, yaw: towards, pitch: spot.stance === 'crouch' ? -0.5 : -0.1, seconds: step },
        { ...inside, yaw: degrees(inside.yaw), pitch: 0, seconds: turn },
      ],
      stay: { yaw: degrees(spot.look.yaw), pitch: degrees(spot.look.pitch) },
    });
    this.#noise(spot, 'in', noise.enter);
  }

  leave() {
    const spot = this.#inside;
    if (!spot || !this.#arrived) return;
    const { step, noise } = this.config;
    const { turn = this.config.turn } = spot;
    this.#arrived = false;
    this.bus.emit('player:hidden', { hidden: false, spot: this.#public(spot) });
    this.#swing(spot, step + turn);
    const yaw = degrees(spot.inside.yaw);
    this.bus.emit('player:guide', {
      stance: 'stand',
      path: [
        { ...spot.front, yaw, pitch: 0, seconds: turn },
        { ...spot.front, y: null, yaw, pitch: 0, seconds: spot.front.y === null ? 0.05 : step },
      ],
      stay: null,
    });
    this.#inside = null;
    this.#noise(spot, 'out', noise.leave);
  }

  #settle() {
    if (!this.#inside || this.#arrived) return;
    this.#arrived = true;
    this.bus.emit('player:hidden', { hidden: true, spot: this.#public(this.#inside) });
  }

  #swing(spot, seconds) {
    if (spot.leaves.length) this.#doors = { spot, time: 0, seconds };
  }

  // way: "in", "out" or, for a wardrobe, "shut" when its doors close behind you.
  #noise(spot, way, noise = 0) {
    this.bus.emit('hiding:moved', { id: spot.id, kind: spot.kind, way, position: spot.position });
    if (noise) this.bus.emit('noise:made', { position: spot.position, noise, source: spot.kind });
  }

  #public({ id, kind, position, front }) {
    return { id, kind, position, front: { x: front.x, z: front.z } };
  }

  #thing(spot) {
    return {
      id: `hide ${spot.id}`,
      solid: spot.solid,
      aim: (eye, look) => {
        if (this.#inside) return this.#inside === spot && this.#arrived ? { distance: 0, plain: true } : null;
        const away = meetsBox(eye, look, spot.target);
        return away === null ? null : { distance: away, plain: false };
      },
      near: (eye) => (this.#inside === spot ? 0 : Math.max(0, distance(eye, spot.target) - 1)),
      words: () => (this.#inside === spot ? { name: 'hiding', use: { tap: 'get out' }, undo: { tap: 'get out' } } : { name: spot.name, use: { tap: spot.words } }),
      tap: () => (this.#inside === spot ? this.leave() : this.#enter(spot)),
    };
  }
}
