// Doors.js
// @version 0.4.0
// Runs every door in the world: offers them to the player, turns them, keeps
// them solid, and reports how far away each creak and slam can be heard.

import { clamp } from '../core/math.js';
import { Door } from './Door.js';

const TO_DEGREES = 180 / Math.PI;

export class Doors {
  list = [];

  constructor(bus, config, body) {
    this.bus = bus;
    this.config = config.door;
    this.radius = body.radius;
    this.heights = { stand: body.standHeight, crouch: body.crouchHeight };
    bus.on('player:moved', (state) => (this.player = state));
    bus.on('world:ready', ({ doors, colliders }) => {
      this.colliders = colliders;
      for (const plan of doors) this.#hang(plan);
    });
  }

  #hang(plan) {
    const { hinge, width, height, thick, angle } = plan;
    const door = { plan, body: new Door(this.config), id: plan.id, untilCreak: 4, was: 0 };
    door.solid = this.colliders.addBox({ x: 0, z: 0, halfX: width / 2, halfZ: thick / 2, angle, base: hinge.y, top: height });
    this.list.push(door);
    this.#turn(door);
    this.bus.emit('use:offer', { thing: this.#thing(door) });
  }

  // Puts a door at an angle at once and in silence, to start a scene.
  set(id, angle) {
    const door = this.list.find((d) => d.id === id);
    door.body.set(angle);
    door.was = door.body.open;
    this.#turn(door);
    this.bus.emit('door:moved', { id, manner: 'ease', open: door.was, speed: 0, position: this.#handle(door) });
  }

  update(dt) {
    if (!this.player) return;
    for (const door of this.list) {
      this.#lean(door, dt);
      for (const event of door.body.update(dt, (angle) => this.#room(door, angle))) this.#report(door, event);
    }
  }

  #report(door, { type, ...event }) {
    const { id } = door;
    const { noise, creaks } = this.config;
    if (type === 'moved') this.#turn(door);
    const position = this.#handle(door);
    if (type === 'started') {
      this.bus.emit('door:started', { id, ...event, position });
      if (event.manner === 'throw') this.#noise(position, noise.throw);
      else if (event.open < 0.01) this.#noise(position, noise.latch);
      door.untilCreak = Math.min(door.untilCreak, creaks.every[0]);
    }
    if (type === 'moved') {
      this.bus.emit('door:moved', { id, ...event, position });
      door.untilCreak -= Math.abs(event.open - door.was) * this.config.widest;
      if (door.untilCreak <= 0) this.#creak(door, event, position);
    }
    if (type === 'stopped') {
      this.bus.emit('door:stopped', { id, ...event, position });
      if (event.reason === 'shut') this.#noise(position, Math.max(noise.latch, noise.slam * event.force));
      if (event.reason === 'open' || event.reason === 'blocked') this.#noise(position, noise.hitWall * event.force);
    }
    door.was = door.body.open;
  }

  #creak(door, { manner, speed }, position) {
    const { creaks, noise } = this.config;
    const between = ([least, most]) => least + (most - least) * Math.random();
    door.untilCreak = between(creaks.every);
    const heard = manner === 'throw' ? noise.throw * 0.6 : between(manner === 'shove' ? noise.shove : this.#slowly ? noise.slowly : noise.ease);
    this.bus.emit('door:creaked', { id: door.id, manner, speed, position, noise: heard });
    this.#noise(position, heard);
  }

  #noise(position, noise) {
    if (noise > 0.5) this.bus.emit('noise:made', { position, noise, source: 'door' });
  }

  // Crouching, you move a door as carefully as you move your feet.
  get #slowly() {
    return this.player.stance === 'crouch';
  }

  // ---- where the leaf is

  // Puts the picture and the solid box of the leaf where it has turned to.
  #turn(door) {
    const { plan, solid, body } = door;
    const { hinge, width, thick, leaf } = plan;
    const turned = body.angle / TO_DEGREES;
    leaf.rotation.y = turned;
    const angle = plan.angle + turned;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    this.colliders.moveBox(solid, hinge.x + (width / 2) * cos + (thick / 2) * sin, hinge.z - (width / 2) * sin + (thick / 2) * cos, angle);
  }

  #handle({ plan, body }) {
    const angle = plan.angle + body.angle / TO_DEGREES;
    const out = plan.width * 0.92;
    return { x: plan.hinge.x + out * Math.cos(angle), y: plan.hinge.y + 1, z: plan.hinge.z - out * Math.sin(angle) };
  }

  // World to leaf: x from the hinge along the leaf, z through it.
  static #local(plan, turned, { x, z }) {
    const angle = plan.angle + turned / TO_DEGREES;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const [dx, dz] = [x - plan.hinge.x, z - plan.hinge.z];
    return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
  }

  // ---- doors and people

  // Could the leaf turn to this angle, with the player where they are?
  #room({ plan, solid }, angle) {
    const { position, stance } = this.player;
    const at = Doors.#local(plan, angle, position);
    const nearX = clamp(at.x, 0, plan.width);
    const nearZ = clamp(at.z, 0, plan.thick);
    const [ox, oz] = [at.x - nearX, at.z - nearZ];
    const away = Math.hypot(ox, oz);
    const depth = this.radius - away;
    if (depth <= 0.001) return 'free';
    if (Math.abs(position.y - plan.hinge.y) > plan.height) return 'free';
    // Where the player would end up, pushed straight out of the way.
    const [nx, nz] = away > 1e-4 ? [ox / away, oz / away] : [0, Math.sign(at.z - plan.thick / 2) || 1];
    const turned = plan.angle + angle / TO_DEGREES;
    const [sin, cos] = [Math.sin(turned), Math.cos(turned)];
    const x = position.x + (nx * cos + nz * sin) * depth;
    const z = position.z + (-nx * sin + nz * cos) * depth;
    return this.colliders.fits(x, z, this.radius, this.heights[stance], 0.03, solid) ? 'shove' : 'blocked';
  }

  // Walking into a door that stands ajar pushes it out of the way.
  #lean({ plan, body }, dt) {
    if (body.angle <= 0 || (body.manner === 'throw' && body.moving)) return;
    const { position, velocity } = this.player;
    if (Math.hypot(velocity.x, velocity.z) < 0.15) return;
    const next = { x: position.x + velocity.x * dt, z: position.z + velocity.z * dt };
    const at = Doors.#local(plan, body.angle, next);
    const reach = Math.hypot(at.x, at.z);
    const gap = this.radius + plan.thick / 2 + 0.004;
    const off = at.z - plan.thick / 2;
    if (reach <= gap || at.x < 0 || at.x > plan.width || Math.abs(off) >= gap) return;
    const now = Doors.#local(plan, body.angle, position);
    if (Math.abs(now.z - plan.thick / 2) <= Math.abs(off)) return; // walking away from it
    const turn = (Math.asin(gap / reach) - Math.asin(Math.min(1, Math.abs(off) / reach))) * TO_DEGREES;
    // On the +z side of the leaf the way out of the way is to open further.
    body.shove(clamp(body.angle + Math.sign(off) * turn, 0, this.config.widest), dt);
  }

  // ---- what the player can do with it

  #thing(door) {
    const { plan, body, solid, id } = door;
    const { margin, doorway } = this.config;
    return {
      id: `door ${id}`,
      solid,
      aim: (eye, look, reach) => {
        const leaf = this.#meets(plan, body.angle, eye, look, margin);
        if (leaf <= reach) return { distance: leaf, plain: false };
        // Looking out through the doorway is enough to pull an open door shut.
        if (body.angle < doorway.from) return null;
        const hole = this.#meets(plan, 0, eye, look, 0);
        return hole <= doorway.reach ? { distance: hole, plain: true } : null;
      },
      near: (eye) => {
        const at = Doors.#local(plan, body.angle, eye);
        return Math.hypot(at.x - clamp(at.x, 0, plan.width), at.z - clamp(at.z, 0, plan.thick));
      },
      words: () => {
        const words = { name: plan.name };
        if (body.open < 0.97) words.use = { hold: 'ease it open', tap: 'throw it open' };
        if (body.open > 0) words.undo = { hold: 'ease it shut', tap: 'slam it' };
        return words;
      },
      tap: (key) => body.throw(key === 'use' ? 1 : -1),
      hold: (key, dt) => body.ease(key === 'use' ? 1 : -1, dt, this.#slowly),
      release: () => {},
    };
  }

  // Metres along the view to the leaf when it stands at this angle.
  #meets(plan, angle, eye, look, margin) {
    const from = Doors.#local(plan, angle, eye);
    const to = Doors.#local(plan, angle, { x: eye.x + look.x, z: eye.z + look.z });
    let near = 0;
    let far = Infinity;
    for (const [p, d, lo, hi] of [
      [from.x, to.x - from.x, -margin, plan.width + margin],
      [from.z, to.z - from.z, -margin, plan.thick + margin],
      [eye.y - plan.hinge.y, look.y, 0, plan.height],
    ]) {
      if (Math.abs(d) < 1e-9) {
        if (p < lo || p > hi) return Infinity;
        continue;
      }
      const [a, b] = [(lo - p) / d, (hi - p) / d];
      near = Math.max(near, Math.min(a, b));
      far = Math.min(far, Math.max(a, b));
    }
    return near <= far ? near : Infinity;
  }
}
