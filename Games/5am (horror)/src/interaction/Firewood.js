// Firewood.js
// @version 0.8.0
// Carrying logs: from the ground by the chopping block, into the box by the
// hearth, and onto the fire. The logs in the box are what is left for the night.

import * as THREE from 'three';
import { clamp, createRandom } from '../core/math.js';
import { Fire } from './Fire.js';
import { distance, meetsBall, meetsBox } from './aim.js';

// Places in the log box, in its own metres from the middle of its floor: three
// logs side by side in each layer.
const spots = (count) => {
  const random = createRandom(8);
  return Array.from({ length: count }, (_, i) => {
    const layer = Math.floor(i / 3);
    return {
      along: ((i % 3) - 1) * 0.215 + (layer % 2 ? 0.035 : -0.02),
      up: 0.095 + layer * 0.098,
      yaw: random.range(-0.13, 0.13),
      roll: random.pick([0, 0, 0.75, -0.8, Math.PI]) + random.range(-0.2, 0.2),
    };
  });
};

export class Firewood {
  #lying = new Map(); // logs on the ground: id to position in the world
  #time = 0;
  #match = 0; // seconds a match has burnt
  #full = false; // already said that the arm is full

  carried = 0;
  stacked = 0;

  constructor(bus, config) {
    this.bus = bus;
    this.config = config;
    this.spots = spots(config.box.most);
    bus.on('world:ready', ({ hearth, yard, logBox }) => this.#enter({ hearth, yard, logBox }));
    bus.on('player:moved', ({ eye, yaw, pitch }) => {
      this.eye = eye;
      this.look = { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
    });
    bus.on('wood:landed', ({ id, position }) => this.#lying.set(id, position));
    bus.on('mimic:caught', () => this.#drop());
  }

  // How many logs lie on the ground.
  get lying() {
    return this.#lying.size;
  }

  #enter({ hearth, yard, logBox }) {
    Object.assign(this, { hearth, yard, logBox });
    this.fire = new Fire(this.config.fire, hearth.config.embers, hearth.most);
    this.fire.set({ heat: hearth.heat });
    this.bus.emit('use:offer', { thing: this.#ground() });
    this.bus.emit('use:offer', { thing: this.#box() });
    this.bus.emit('use:offer', { thing: this.#fireplace() });
    this.#showBox();
  }

  // Starts over: logs in the box, and the state of the fire (see Fire.set).
  // lying: leave what is on the ground outside where it is.
  reset({ stacked = 0, fire, lying = false } = {}) {
    if (!lying) this.#lying.clear();
    this.carried = 0;
    this.stacked = stacked;
    this.fire.set(fire);
    this.hearth.show(this.fire.logs);
    this.#showBox();
    this.bus.emit('wood:carried', { carried: 0 });
    this.bus.emit('fire:changed', { burning: this.fire.burning });
  }

  update(dt) {
    if (!this.fire) return;
    const { fire, hearth } = this;
    const count = fire.logs.length;
    const changed = fire.update(dt);
    hearth.heat = fire.heat;
    if (count || fire.logs.length) hearth.show(fire.logs);
    if (changed) this.bus.emit('fire:changed', { burning: fire.burning });
    this.bus.emit('fire:heat', { heat: fire.heat, burning: fire.burning, position: hearth.position });
  }

  #showBox() {
    const { logs, at, turn } = this.logBox;
    const tilt = new THREE.Quaternion();
    this.spots.forEach((spot, i) => {
      if (i >= this.stacked) return logs.hide(i);
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
      tilt.setFromEuler(new THREE.Euler(spot.roll, turn + Math.PI / 2 + spot.yaw, 0, 'YXZ'));
      logs.place(i, new THREE.Vector3(at[0] + spot.along * cos, at[1] + spot.up, at[2] - spot.along * sin), tilt);
    });
    this.hearth.redrawShadow();
  }

  // Something to do again and again while the key is down.
  #again(every, dt, act) {
    this.#time -= dt;
    if (this.#time > 0) return;
    this.#time = every;
    act();
  }

  // Something has the player: whatever the arm held is gone.
  #drop() {
    if (this.carried) this.#carry(-this.carried);
  }

  #carry(count, position) {
    this.carried += count;
    if (count > 0) this.bus.emit('wood:taken', { position, carried: this.carried });
    this.bus.emit('wood:carried', { carried: this.carried });
  }

  // ------------------------------------------------------ logs on the ground
  #nearest() {
    let best = null;
    for (const [id, position] of this.#lying) {
      const away = distance(this.eye, position);
      if (away > this.config.carry.reach) continue;
      const seen = meetsBall(this.eye, this.look, position, 0.24) !== null;
      const score = away + (seen ? 0 : 5);
      if (!best || score < best.score) best = { id, position, score };
    }
    return best;
  }

  #ground() {
    const { carry } = this.config;
    return {
      id: 'split wood',
      solid: null,
      aim: (eye, look) => {
        let best = null;
        for (const position of this.#lying.values()) {
          const away = meetsBall(eye, look, position, 0.17);
          if (away !== null && away <= carry.reach && (best === null || away < best)) best = away;
        }
        return best === null ? null : { distance: best, plain: false };
      },
      near: (eye) => Math.min(Infinity, ...[...this.#lying.values()].map((p) => distance(eye, p))),
      words: () => ({ name: 'split wood', use: { hold: 'gather the logs' } }),
      hold: (key, dt) => this.#again(carry.every, dt, () => {
        if (this.carried >= carry.most) {
          if (!this.#full) this.bus.emit('use:say', { text: 'That is all one arm can hold.' });
          this.#full = true;
          return;
        }
        const log = this.#nearest();
        if (!log) return;
        this.#lying.delete(log.id);
        this.yard.halves.hide(log.id);
        this.#carry(1, log.position);
      }),
      release: () => {
        this.#time = 0;
        this.#full = false;
      },
    };
  }

  // ------------------------------------------------------ the box
  #box() {
    const { logBox, config } = this;
    return {
      id: 'log box',
      solid: logBox.solid,
      aim: (eye, look, reach) => {
        const away = meetsBox(eye, look, logBox.target);
        return away === null || away > reach ? null : { distance: away, plain: false };
      },
      near: (eye) => Math.max(0, distance(eye, logBox.target) - 0.6),
      words: () => {
        const words = { name: 'log box' };
        if (this.carried) words.use = { hold: 'stack the logs' };
        else if (this.stacked) words.use = { tap: 'take a log' };
        else words.use = { tap: 'look' };
        if (this.carried && this.stacked && this.carried < config.carry.most) words.undo = { tap: 'take a log' };
        return words;
      },
      tap: () => {
        if (!this.stacked) return this.bus.emit('use:say', { text: this.#lying.size ? 'Empty. The logs are still outside by the block.' : 'Empty. There are rounds to split by the block outside.' });
        if (this.carried >= config.carry.most) return;
        this.stacked--;
        this.#showBox();
        this.#carry(1, logBox.position);
      },
      hold: (key, dt) => this.#again(config.box.every, dt, () => {
        if (!this.carried) return;
        if (this.stacked >= config.box.most) return this.bus.emit('use:say', { text: 'The box is full.' });
        this.#carry(-1);
        this.stacked++;
        this.#showBox();
        this.bus.emit('wood:stacked', { position: logBox.position, stacked: this.stacked, carried: this.carried });
      }),
      release: () => (this.#time = 0),
    };
  }

  // ------------------------------------------------------ the fire
  #lay() {
    const { fire, hearth } = this;
    if (fire.full || !(this.carried || this.stacked)) return;
    if (this.carried) this.#carry(-1);
    else {
      this.stacked--;
      this.#showBox();
    }
    fire.lay();
    hearth.show(fire.logs);
    hearth.redrawShadow();
    this.bus.emit('fire:fed', { position: hearth.position, logs: fire.logs.length, burning: fire.burning });
    if (fire.burning) this.bus.emit('fire:changed', { burning: true });
  }

  #fireplace() {
    const { fire, hearth, config } = this;
    const { needed, match } = config.fire;
    return {
      id: 'hearth',
      solid: null,
      aim: (eye, look, reach) => {
        const away = meetsBox(eye, look, hearth.target);
        return away === null || away > reach + 0.35 ? null : { distance: away, plain: false };
      },
      near: (eye) => Math.max(0, distance(eye, hearth.target) - 0.9),
      words: () => {
        const wood = this.carried + this.stacked > 0 && !fire.full;
        if (fire.ready) return { name: 'cold hearth', use: { hold: 'light a match' }, ...(wood && { undo: { tap: 'lay another log' } }) };
        const name = fire.burning ? 'fire' : fire.cold ? 'cold hearth' : 'embers';
        return { name, use: { tap: wood ? (fire.cold ? 'lay a log' : 'put a log on') : 'look' } };
      },
      tap: () => {
        if (this.carried + this.stacked > 0 && !fire.full) return this.#lay();
        const left = needed - fire.logs.length;
        const text = fire.full ? 'It can\u2019t take any more.'
          : fire.burning ? 'It burns well. No more logs in the box.'
          : fire.cold ? `Cold. It needs ${left === 1 ? 'one more log' : `${['no', 'one', 'two', 'three', 'four', 'five'][left]} logs`}.`
          : 'Only embers. A log would catch.';
        this.bus.emit('use:say', { text });
      },
      hold: (key, dt) => {
        if (!fire.ready) return;
        if (this.#match === 0) this.bus.emit('fire:match', { position: hearth.position, way: 'strike' });
        this.#match += dt;
        hearth.match = clamp(this.#match / 0.35, 0, 1);
        if (this.#match < match) return;
        this.#match = 0;
        hearth.match = 0;
        fire.light();
        this.bus.emit('fire:match', { position: hearth.position, way: 'catch' });
        this.bus.emit('fire:changed', { burning: true });
      },
      release: () => {
        if (this.#match > 0) this.bus.emit('fire:match', { position: hearth.position, way: 'out' });
        this.#match = 0;
        hearth.match = 0;
      },
    };
  }
}
