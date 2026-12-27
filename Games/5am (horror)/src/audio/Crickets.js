// Crickets.js
// @version 0.6.0
// Every cricket sits somewhere and chirps for itself. It stops when you walk up
// to it, and when the mimic is near. So the silence has a place: where nothing
// chirps, something is standing.

import { clamp, createRandom, lerp } from '../core/math.js';

export class Crickets {
  #player = { x: 0, z: 0, gait: 'still' };
  #mimic = null;
  #hush = 0;
  #time = 0;
  #near = [];
  #lookAgain = 0;

  list = [];

  constructor(bus, outdoors, config, sound) {
    this.outdoors = outdoors;
    this.config = config;
    this.sound = sound;
    this.random = createRandom(311);
    bus.on('world:ready', (world) => this.#settle(world));
    bus.on('player:moved', ({ position, gait }) => Object.assign(this.#player, { x: position.x, z: position.z, gait }));
    bus.on('mimic:moved', ({ active, position }) => (this.#mimic = active ? { x: position.x, z: position.z } : null));
    bus.on('forest:hush', ({ amount }) => (this.#hush = amount));
  }

  #settle({ terrain, colliders, cabin }) {
    const { count, spacing, mimicScares } = this.config;
    const reach = Math.min(colliders.boundsRadius, 60);
    for (let tries = 0; this.list.length < count && tries < count * 40; tries++) {
      const a = this.random.range(0, Math.PI * 2);
      const r = reach * Math.sqrt(this.random.next());
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      if (cabin?.contains(x, z) || this.list.some((c) => Math.hypot(c.position.x - x, c.position.z - z) < spacing)) continue;
      this.list.push({
        position: { x, y: terrain.heightAt(x, z) + 0.1, z },
        take: this.list.length,
        beat: this.random.range(...this.config.rest),
        nerve: this.random.range(0.12, 0.6), // how much hush it takes to stop it
        fear: this.random.range(...mimicScares), // how near the mimic may come
        singing: this.random.chance(0.7),
        until: this.random.range(...this.config.song),
        next: this.random.range(0, 2),
      });
    }
  }

  // Silent insects around you, from 0 to 1. For the test panel.
  get silent() {
    return this.#near.length ? this.#near.filter((c) => !c.singing).length / this.#near.length : 0;
  }

  #scared(cricket) {
    const { x, z } = cricket.position;
    if (this.#hush > cricket.nerve) return true;
    if (this.#mimic && Math.hypot(x - this.#mimic.x, z - this.#mimic.z) < cricket.fear) return true;
    if (this.#player.gait === 'still') return false;
    const reach = { crouch: 0.5 * this.config.stepsScare, walk: this.config.stepsScare, sprint: this.config.runScare }[this.#player.gait];
    return Math.hypot(x - this.#player.x, z - this.#player.z) < reach;
  }

  update(dt) {
    this.#time += dt;
    if (this.#time > this.#lookAgain) {
      this.#lookAgain = this.#time + 0.5;
      const away = (c) => Math.hypot(c.position.x - this.#player.x, c.position.z - this.#player.z);
      this.#near = this.list.map((c) => ({ c, d: away(c) })).filter(({ d }) => d < this.config.within)
        .sort((a, b) => a.d - b.d).slice(0, this.config.atOnce).map(({ c }) => c);
    }
    for (const cricket of this.#near) {
      if (this.#scared(cricket)) {
        cricket.singing = false;
        cricket.until = this.#time + this.random.range(...this.config.silentFor);
      } else if (this.#time > cricket.until) {
        cricket.singing = !cricket.singing;
        cricket.until = this.#time + this.random.range(...(cricket.singing ? this.config.song : this.config.pause));
      }
      if (!cricket.singing || this.#time < cricket.next) continue;
      cricket.next = this.#time + cricket.beat * this.random.range(0.94, 1.06);
      const near = clamp(this.outdoors.distanceTo(cricket.position) / 3, 0, 1);
      this.outdoors.play('cricket', cricket.position, { bus: 'ambience', take: cricket.take, gain: this.sound.gain * lerp(0.6, 1, near), carry: this.sound.carry, echo: 0.3 });
    }
  }
}
