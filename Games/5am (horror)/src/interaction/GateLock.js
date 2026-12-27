// GateLock.js
// @version 0.9.0
// The gate on the road: its padlock, and the heavy arm. Hold the key and walk
// with it to push it open. It has weight, so it gets going slowly and swings on
// for a bit by itself.

import { clamp, degrees } from '../core/math.js';
import { distance, meetsBox } from './aim.js';
import { onlyAtNight } from './onlyAtNight.js';

export class GateLock {
  #unlocked = false;
  #lock = 0; // seconds the key has been turning
  #open = 0; // degrees
  #speed = 0;
  #pushed = false;
  #noise = 0;
  #items = {};
  #told = 0; // seconds until it may speak again to somebody walking out
  #driven = false;

  constructor(bus, config, bounds) {
    this.bus = bus;
    this.config = config.gate;
    this.lines = config.say;
    this.bounds = bounds;
    bus.on('inventory:changed', ({ items }) => (this.#items = items));
    bus.on('player:moved', ({ position }) => (this.at = position));
    bus.on('truck:started', () => (this.#driven = true));
    bus.on('world:ready', ({ gate, colliders }) => {
      Object.assign(this, { gate, colliders });
      this.closed = { x: gate.bar.x, z: gate.bar.z, angle: gate.bar.angle };
      bus.emit('use:offer', { thing: onlyAtNight(bus, this.#thing(), this.lines.evening.gate) });
    });
  }

  get open() {
    return this.#open >= this.config.open;
  }

  reset() {
    if (!this.gate) return;
    const moved = this.#open > 0;
    this.#unlocked = this.#pushed = this.#driven = false;
    this.#lock = this.#open = this.#speed = this.#told = 0;
    this.gate.chain.visible = true;
    this.#place();
    if (moved) this.#changed();
  }

  // The arm turns about its own post, away from the cabin.
  #place() {
    const { gate, colliders, closed } = this;
    const turn = degrees(this.#open);
    gate.arm.rotation.y = -turn;
    const { frame, half } = gate;
    const middle = frame.toWorld(-half + Math.cos(turn) * half, Math.sin(turn) * half);
    if (this.#open) colliders.moveBox(gate.bar, middle.x, middle.z, frame.angle - turn);
    else colliders.moveBox(gate.bar, closed.x, closed.z, closed.angle);
  }

  // Tells whoever finds their way through the forest.
  #changed() {
    this.bus.emit('world:changed', { x: this.closed.x, z: this.closed.z, radius: 5 });
  }

  get #middle() {
    const { gate } = this;
    return { x: gate.bar.x, y: gate.floor + 0.85, z: gate.bar.z };
  }

  // The nearest spot of the arm.
  #nearest(eye) {
    const { x, z, angle, halfX } = this.gate.bar;
    const along = clamp((eye.x - x) * Math.cos(angle) - (eye.z - z) * Math.sin(angle), -halfX, halfX);
    return { x: x + Math.cos(angle) * along, y: this.gate.floor + 1.0, z: z - Math.sin(angle) * along };
  }

  #heard(noise, source) {
    this.bus.emit('noise:made', { position: this.#middle, noise, source });
  }

  #thing() {
    const { config } = this;
    const self = this;
    return {
      id: 'gate',
      get solid() {
        return self.gate.bar;
      },
      aim: (eye, look, reach) => {
        if (this.open) return null;
        const { x, z, angle, halfX } = this.gate.bar;
        const away = meetsBox(eye, look, { x, y: this.gate.floor + 0.8, z, halfX, halfY: 0.45, halfZ: 0.12, angle });
        return away === null || away > reach ? null : { distance: away, plain: false };
      },
      near: (eye) => distance(eye, this.#nearest(eye)),
      words: () => {
        if (this.#unlocked) return { name: 'gate', use: { hold: 'push it open' } };
        return this.#items.gateKey ? { name: 'padlock', use: { hold: 'unlock it' } } : { name: 'padlocked gate', use: { tap: 'try it' } };
      },
      tap: () => {
        this.bus.emit('gate:moved', { open: 0, speed: 0, position: this.#middle });
        this.#heard(config.noise.unlock * 0.5, 'gate');
        this.bus.emit('use:say', { text: this.lines.locked });
      },
      hold: (key, dt) => (this.#unlocked ? (this.#pushed = true) : this.#turnKey(dt)),
      release: () => (this.#lock = 0),
    };
  }

  #turnKey(dt) {
    this.#lock += dt;
    if (this.#lock < this.config.unlock) return;
    this.#unlocked = true;
    this.gate.chain.visible = false;
    this.bus.emit('item:used', { kind: 'gateKey' });
    this.bus.emit('gate:unlocked', { position: this.#middle });
    this.#heard(this.config.noise.unlock, 'padlock');
    this.bus.emit('use:say', { text: this.lines.unlocked });
  }

  update(dt) {
    if (!this.gate) return;
    this.#stayIn(dt);
    const { open, speed, push, drag, falls, noise } = this.config;
    if (this.open || (!this.#pushed && !this.#speed)) return;
    // The post leans, so for the last part it falls open by itself.
    const driven = this.#pushed || this.#open > falls;
    this.#speed += ((driven ? speed : 0) - this.#speed) * Math.min(1, (driven ? push : drag) * dt);
    this.#pushed = false;
    if (this.#speed < 0.6) this.#speed = 0;
    this.#open = Math.min(open, this.#open + this.#speed * dt);
    this.#place();
    this.bus.emit('gate:moved', { open: this.#open / open, speed: this.#speed, position: this.#middle });
    if (this.#speed && (this.#noise -= dt) <= 0) {
      this.#noise = noise.every;
      this.#heard(noise.swing * clamp(this.#speed / speed, 0.4, 1), 'gate');
    }
    if (!this.open) return;
    this.#speed = 0;
    this.#heard(noise.stop, 'gate');
    this.bus.emit('gate:opened', { position: this.#middle });
    this.#changed();
  }

  // The way out is only for the truck.
  #stayIn(dt) {
    this.#told -= dt;
    const { at, closed } = this;
    if (!this.open || this.#driven || !at || this.#told > 0 || Math.hypot(at.x, at.z) < this.bounds.radius - 0.6 || Math.hypot(at.x - closed.x, at.z - closed.z) > 9) return;
    this.#told = 15;
    this.bus.emit('use:say', { text: this.lines.onFoot });
  }
}
