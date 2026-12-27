// Drawers.js
// @version 0.5.0
// Drawers that slide open and shut, and stay locked until the player carries the
// right key.

import { smoothstep } from '../core/math.js';
import { meetsBox } from './aim.js';

export class Drawers {
  list = [];
  #items = {};

  constructor(bus) {
    this.bus = bus;
    bus.on('inventory:changed', ({ items }) => (this.#items = items));
    bus.on('world:ready', ({ props }) => {
      for (const plan of props.drawers) this.#fit(plan);
    });
  }

  // Shut and locked again, to start over.
  reset() {
    for (const drawer of this.list) {
      Object.assign(drawer, { locked: Boolean(drawer.plan.key), goal: 0, along: 0 });
      this.#slide(drawer);
    }
  }

  #fit(plan) {
    const drawer = { plan, id: plan.id, locked: Boolean(plan.key), goal: 0, along: 0, home: plan.object.position.clone() };
    this.list.push(drawer);
    this.bus.emit('use:offer', { thing: this.#thing(drawer) });
  }

  update(dt) {
    for (const drawer of this.list) {
      if (drawer.along === drawer.goal) continue;
      const step = dt / drawer.plan.seconds;
      drawer.along = drawer.goal > drawer.along ? Math.min(drawer.goal, drawer.along + step) : Math.max(drawer.goal, drawer.along - step);
      this.#slide(drawer);
    }
  }

  #slide({ plan, along, home, id }) {
    plan.object.position.z = home.z + this.#out({ plan, along });
    this.bus.emit('drawer:moved', { id, open: along, position: plan.at });
  }

  #out({ plan, along }) {
    return plan.slide * smoothstep(0, 1, along);
  }

  // The front board, as it stands now.
  #front(drawer) {
    const { plan } = drawer;
    const out = plan.front + this.#out(drawer);
    return {
      x: plan.at.x + Math.sin(plan.turn) * out, y: plan.at.y + plan.half[1] * 0.7, z: plan.at.z + Math.cos(plan.turn) * out,
      halfX: plan.half[0], halfY: plan.half[1] + 0.02, halfZ: plan.half[2] + 0.02, angle: plan.turn,
    };
  }

  #thing(drawer) {
    const { plan, id } = drawer;
    return {
      id: `drawer ${id}`,
      solid: plan.solid,
      aim: (eye, look) => {
        const away = meetsBox(eye, look, this.#front(drawer));
        return away === null ? null : { distance: away, plain: false };
      },
      near: (eye) => {
        const at = this.#front(drawer);
        return Math.max(0, Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z) - plan.half[0]);
      },
      words: () => (drawer.goal ? { name: plan.name, undo: { tap: 'push it shut' } } : { name: plan.name, use: { tap: drawer.locked && this.#items[plan.key] ? 'unlock it' : 'pull it open' } }),
      tap: (key) => this.#pull(drawer, key === 'use'),
    };
  }

  #pull(drawer, open) {
    const { plan, id } = drawer;
    if (open && drawer.locked) {
      if (!this.#items[plan.key]) {
        this.bus.emit('drawer:locked', { id, position: plan.at });
        this.bus.emit('noise:made', { position: plan.at, noise: plan.noise, source: 'drawer' });
        return void this.bus.emit('use:say', { text: plan.locked });
      }
      drawer.locked = false;
      this.bus.emit('drawer:unlocked', { id, position: plan.at });
    }
    drawer.goal = open ? 1 : 0;
    this.bus.emit('drawer:started', { id, opening: open, position: plan.at });
    this.bus.emit('noise:made', { position: plan.at, noise: plan.noise * 0.6, source: 'drawer' });
  }
}
