// Chopping.js
// @version 0.8.0
// Splitting wood at the block in the yard: take the axe, hold to raise it, let
// go to strike. Rounds come off the pile by themselves. Worked out in the
// cabin's own metres, like the yard it happens in.

import * as THREE from 'three';
import { MOVING } from '../core/layers.js';
import { clamp, createRandom, degrees, lerp, smoothstep } from '../core/math.js';
import { AxeArms } from '../player/AxeArms.js';
import { HANDLE } from '../world/Yard.js';
import { distance, meetsBox } from './aim.js';

const UP = new THREE.Vector3(0, 1, 0);
// How the axe is held, seen from where you stand: the end of the handle to the
// right, up and ahead; how steeply the handle points up; how far it leans to the
// right; and where on the handle each hand is.
const READY = { at: [0.17, 0.84, 0.34], tilt: 58, lean: -0.3, hands: [0.07, 0.42] };
const RAISED = { at: [0.03, 1.98, 0.02], tilt: 150, lean: -0.02, hands: [0.07, 0.3] };
const STRUCK = { tilt: -6, lean: 0, hands: [0.07, 0.17] };

export class Chopping {
  #phase = 'away'; // away, coming, taking, ready, raising, striking, struck, lowering, leaving
  #time = 0;
  #lift = 0;
  #from = null; // the pose a move started from
  #setting = null; // { i, time } the round on its way to the block
  #falling = []; // halves in the air
  #split = false;

  #handle = degrees(-80); // which way the handle points from the block, about the upright axis

  left = 0; // rounds in the pile
  onBlock = null; // the round that stands on the block

  // wool: what the gloves and sleeves are made of, see LeftHand.js.
  constructor(bus, config, wool) {
    this.bus = bus;
    this.config = config.axe;
    this.wool = wool;
    bus.on('world:ready', ({ yard }) => this.#enter(yard));
    bus.on('player:moved', ({ position, eye }) => {
      this.player = position;
      this.eye = eye;
    });
    bus.on('wood:carried', ({ carried }) => (this.carried = carried));
    bus.on('player:arrived', () => this.#phase === 'coming' && this.#start('taking'));
    bus.on('player:wish', () => this.#phase !== 'away' && this.leave());
    bus.on('mimic:caught', () => this.busy && this.#drop());
  }

  get busy() {
    return this.#phase !== 'away';
  }

  // Rounds that are not split yet.
  get whole() {
    return this.left + (this.onBlock !== null || this.#setting ? 1 : 0);
  }

  #enter(yard) {
    this.yard = yard;
    this.arms = new AxeArms(yard.group, this.wool);
    const { x, z, foot, top, radius } = yard.block;
    this.target = { ...yard.inYard(x, foot + 0.42, z), halfX: radius + 0.06, halfY: 0.42, halfZ: radius + 0.06, angle: yard.frame.angle };
    this.bus.emit('use:offer', { thing: this.#thing() });
    this.reset();
  }

  // rounds: how many still wait in the pile.
  reset({ rounds = this.yard.inPile.length } = {}) {
    const { yard } = this;
    this.#phase = 'away';
    this.#setting = this.onBlock = null;
    this.#falling = [];
    this.left = rounds;
    yard.inPile.forEach(({ position, turn }, i) => (i < rounds ? yard.rounds.place(i, position, turn) : yard.rounds.hide(i)));
    for (let i = 0; i < yard.halves.most; i++) yard.halves.hide(i);
    this.random = createRandom(12);
    this.arms.show(null);
    this.#place(this.#resting());
  }

  // ------------------------------------------------------ where the axe is
  // at: the end of its handle. to: where the head is from there. edge: where it cuts.
  #place({ at, to, edge }) {
    const { axe } = this.yard;
    const y = to.clone().normalize();
    const z = edge.clone().addScaledVector(y, -edge.dot(y)).normalize();
    axe.position.copy(at);
    axe.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z));
  }

  // In the block, or leaning on it while a round stands there.
  #resting() {
    const { x, z, foot, top, radius } = this.yard.block;
    if (this.onBlock !== null) {
      const head = new THREE.Vector3(x - radius - 0.17, foot + 0.07, z + 0.05);
      const at = new THREE.Vector3(x - radius + 0.03, foot + 0.07 + HANDLE * 0.96, z + 0.02);
      return { at, to: head.sub(at), edge: new THREE.Vector3(0, 0, 1) };
    }
    const to = new THREE.Vector3(-Math.sin(this.#handle), -0.72, -Math.cos(this.#handle)).normalize();
    return { at: new THREE.Vector3(x + 0.02, top + 0.035, z - 0.02).addScaledVector(to, -HANDLE), to, edge: new THREE.Vector3(0, -1, 0) };
  }

  // A pose of the axe in hand, from how it is held to where it is in the yard.
  #held({ at: [right, up, ahead], tilt, lean, hands }) {
    const { stance } = this;
    const a = degrees(tilt);
    const spot = (r, u, f) => new THREE.Vector3().addScaledVector(stance.right, r).addScaledVector(UP, u).addScaledVector(stance.ahead, f);
    return { at: spot(right, up, ahead).add(stance.foot), to: spot(lean, Math.sin(a), Math.cos(a)).normalize(), edge: spot(0, -Math.cos(a), Math.sin(a)), hands };
  }

  // Where it ends up: with the head on whatever is on the block.
  #landing() {
    const { stance, yard } = this;
    const high = yard.block.top + (this.onBlock !== null && !this.#split ? yard.round.length - 0.05 : 0.03) - stance.foot.y;
    const a = degrees(STRUCK.tilt);
    return { ...STRUCK, at: [0.02, high - Math.sin(a) * HANDLE, this.config.stand - Math.cos(a) * HANDLE] };
  }

  static #between(a, b, t) {
    const mix = (p, q) => p + (q - p) * t;
    return { at: a.at.map((v, i) => mix(v, b.at[i])), tilt: mix(a.tilt, b.tilt), lean: mix(a.lean, b.lean), hands: a.hands.map((v, i) => mix(v, b.hands[i])) };
  }

  // ------------------------------------------------------ what the player does
  take() {
    const { yard, config } = this;
    const { block, pile, frame, floor } = yard;
    const me = frame.toLocal(this.player.x, this.player.z);
    // Stand on the side you came from, but never in the pile of rounds.
    const heap = Math.atan2(pile.x - block.x, pile.z - block.z);
    let side = Math.atan2(me.x - block.x, me.z - block.z);
    const off = Math.atan2(Math.sin(side - heap), Math.cos(side - heap));
    const clear = degrees(78);
    if (Math.abs(off) < clear) side = heap + (off < 0 ? -clear : clear);
    // Close enough to the handle? Then go right up to it.
    if (Math.abs(Math.atan2(Math.sin(side - this.#handle), Math.cos(side - this.#handle))) < degrees(65)) side = this.#handle;
    this.side = side;
    const ahead = new THREE.Vector3(-Math.sin(side), 0, -Math.cos(side));
    const [x, z] = [block.x - ahead.x * config.stand, block.z - ahead.z * config.stand];
    this.stance = { ahead, right: new THREE.Vector3(-ahead.z, 0, ahead.x), foot: new THREE.Vector3(x, yard.ground(x, z), z), eyes: this.eye.y - floor };
    const yaw = Math.atan2(-ahead.x, -ahead.z) + frame.angle;
    const pitch = degrees(config.pitch);
    const { yaw: wide, pitch: high } = config.look;
    this.bus.emit('player:guide', {
      path: [{ ...frame.toWorld(x, z), y: null, yaw, pitch, seconds: config.step }],
      stay: { yaw: degrees(wide), pitch: degrees(high) },
    });
    this.#start('coming');
    this.bus.emit('hands:busy', { busy: true });
  }

  leave() {
    if (this.#phase === 'leaving' || this.#phase === 'coming') return;
    this.#from = this.pose;
    this.#handle = this.side;
    this.#start('leaving');
    this.bus.emit('player:guide', { path: [{ x: this.eye.x, z: this.eye.z, y: null, yaw: this.#facing(), pitch: degrees(this.config.pitch) * 0.7, seconds: 0.25 }], stay: null });
  }

  // Something has the player: the axe is back at the block at once.
  #drop() {
    this.#phase = 'away';
    this.#lift = 0;
    this.arms.show(null);
    this.#place(this.#resting());
    this.bus.emit('hands:busy', { busy: false });
  }

  #facing() {
    const { ahead } = this.stance;
    return Math.atan2(-ahead.x, -ahead.z) + this.yard.frame.angle;
  }

  #start(phase) {
    this.#phase = phase;
    this.#time = 0;
    if (phase === 'taking') this.bus.emit('axe:taken', { taken: true, position: this.target });
  }

  update(dt) {
    if (!this.yard) return;
    if (this.#setting) this.#moveRound(dt);
    if (this.#falling.length) this.#fall(dt);
    if (this.#phase === 'away' || this.#phase === 'coming') return;
    this.#time += dt;
    const { config } = this;
    const t = this.#time;
    if (this.#phase === 'taking') {
      const k = smoothstep(0, 1, t / config.back);
      this.#show(this.#blend(this.#resting(), this.#held(READY), k));
      if (t < config.back) return;
      if (this.onBlock === null) this.#fetch();
      this.#start('ready');
    } else if (this.#phase === 'ready' || this.#phase === 'raising') {
      if (this.#phase === 'ready') this.#lift = Math.max(0, this.#lift - dt / 0.3);
      this.#show(this.#held(Chopping.#between(READY, RAISED, smoothstep(0, 1, this.#lift))));
    } else if (this.#phase === 'striking') {
      // It falls faster and faster.
      const k = clamp(t / config.strike, 0, 1) ** 1.7;
      const start = Chopping.#between(READY, RAISED, smoothstep(0, 1, this.#lift));
      this.#show(this.#held(Chopping.#between(start, this.#landing(), k)));
      if (t >= config.strike) this.#hit();
    } else if (this.#phase === 'struck') {
      this.#show(this.#held(this.#landing()));
      if (t >= config.rest) this.#start('lowering');
    } else if (this.#phase === 'lowering') {
      this.#show(this.#held(Chopping.#between(this.#landing(), READY, smoothstep(0, 1, t / config.back))));
      if (t < config.back) return;
      this.#lift = 0;
      this.#start('ready');
      if (this.onBlock === null && !this.#setting) this.#fetch();
    } else if (this.#phase === 'leaving') {
      const k = smoothstep(0, 1, t / config.back);
      this.#show(this.#blend(this.#from, this.#resting(), k), 1 - smoothstep(0.75, 1, k));
      if (t < config.back) return;
      this.#phase = 'away';
      this.#lift = 0;
      this.arms.show(null);
      this.#place(this.#resting());
      this.bus.emit('axe:taken', { taken: false, position: this.target });
      this.bus.emit('hands:busy', { busy: false });
    }
  }

  #blend(a, b, t) {
    return { at: a.at.clone().lerp(b.at, t), to: a.to.clone().lerp(b.to, t).normalize(), edge: a.edge.clone().lerp(b.edge, t), hands: (a.hands ?? b.hands).map((v, i) => lerp(v, (b.hands ?? a.hands)[i], t)) };
  }

  #show(pose, grip = 1) {
    this.pose = pose;
    this.#place(pose);
    this.arms.show(grip > 0 ? pose : null, this.stance);
  }

  // ------------------------------------------------------ the wood
  #fetch() {
    if (!this.left) return this.leave();
    this.left--;
    this.#setting = { i: this.left, time: 0 };
  }

  #onBlock() {
    const { x, z, top } = this.yard.block;
    return { position: new THREE.Vector3(x, top + this.yard.round.length / 2, z), turn: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2) };
  }

  #moveRound(dt) {
    const s = this.#setting;
    const { rounds, inPile } = this.yard;
    s.time += dt;
    const k = clamp(s.time / this.config.set, 0, 1);
    const [a, b] = [inPile[s.i], this.#onBlock()];
    const at = a.position.clone().lerp(b.position, smoothstep(0, 1, k));
    at.y += Math.sin(k * Math.PI) * 0.22;
    rounds.place(s.i, at, a.turn.clone().slerp(b.turn, smoothstep(0.1, 0.9, k)));
    if (k < 1) return;
    this.onBlock = s.i;
    this.#setting = null;
    this.bus.emit('wood:set', { position: this.#world(b.position) });
  }

  #world({ x, y, z }) {
    return this.yard.inYard(x, y, z);
  }

  #hit() {
    const { yard, config, bus } = this;
    const splits = this.onBlock !== null && this.#lift >= config.enough;
    const noise = splits ? config.noise.split : config.noise.stuck;
    const position = this.#world(new THREE.Vector3(yard.block.x, yard.block.top, yard.block.z));
    if (splits) this.#splitRound();
    this.#split = splits;
    this.#start('struck');
    bus.emit('player:jolt', { pitch: splits ? -0.9 : -1.4, roll: 0.35 });
    bus.emit('axe:hit', { position, split: splits, noise });
    bus.emit('noise:made', { position, noise, source: 'axe' });
  }

  #splitRound() {
    const { yard, random, stance } = this;
    const { block, pile, halves, rounds, round, half } = yard;
    const i = this.onBlock;
    rounds.hide(i);
    this.onBlock = null;
    for (const side of [-1, 1]) {
      const id = i * 2 + (side > 0 ? 1 : 0);
      const out = stance.right.clone().multiplyScalar(side);
      const from = new THREE.Vector3(block.x, block.top + round.length / 2, block.z).addScaledVector(out, half.radius * 0.55);
      const upright = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(UP, out, UP.clone().cross(out)));
      const to = new THREE.Vector3();
      for (let tries = 0; tries < 30; tries++) {
        const aside = 0.52 + random.next() * 0.5;
        to.copy(from).addScaledVector(out, aside).addScaledVector(stance.ahead, random.range(-0.3, 0.55));
        if (Math.hypot(to.x - pile.x, to.z - pile.z) > 0.62) break;
      }
      to.y = yard.ground(to.x, to.z) + half.radius * 0.52;
      const flat = random.chance(0.6);
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(flat ? 0 : side * random.range(1.9, 2.4), random.range(0, 6.28), random.range(-0.06, 0.06), 'YXZ'));
      this.#falling.push({ id, from, to, upright, turn, time: 0 });
      halves.place(id, from, upright);
    }
    for (const part of halves.parts) part.layers.set(MOVING);
  }

  #fall(dt) {
    const { halves } = this.yard;
    const air = this.config.fall * 0.7;
    const settle = this.config.fall - air;
    for (const f of this.#falling) {
      f.time += dt;
      const k = clamp(f.time / air, 0, 1);
      const at = f.from.clone().lerp(f.to, 1 - (1 - k) ** 1.5);
      const drop = f.to.y - f.from.y;
      const seconds = k * air;
      at.y = f.from.y + (drop / air + 4.9 * air) * seconds - 4.9 * seconds * seconds;
      const rest = clamp((f.time - air) / settle, 0, 1);
      if (k === 1) at.y = f.to.y + Math.sin(rest * Math.PI) * 0.035 * (1 - rest);
      halves.place(f.id, at, f.upright.clone().slerp(f.turn, smoothstep(0, 1, k * 0.86 + rest * 0.14)));
      if (k === 1 && !f.landed) {
        f.landed = true;
        this.bus.emit('wood:landed', { id: f.id, position: this.#world(f.to) });
      }
    }
    this.#falling = this.#falling.filter((f) => f.time < this.config.fall);
    // Once they lie still they are in the shadows that are not redrawn each frame.
    if (!this.#falling.length) for (const part of halves.parts) part.layers.set(0);
  }

  // ------------------------------------------------------ using it
  #thing() {
    return {
      id: 'chopping block',
      solid: null,
      aim: (eye, look, reach) => {
        if (this.#phase === 'leaving' || this.#phase === 'coming') return null;
        if (this.busy) return { distance: 0, plain: true };
        const away = meetsBox(eye, look, this.target);
        return away === null || away > reach ? null : { distance: away, plain: false };
      },
      near: (eye) => (this.busy ? 0 : Math.max(0, distance(eye, this.target) - 0.5)),
      words: () => {
        if (this.busy) return { name: 'axe', use: { hold: 'raise the axe, let go to strike' }, undo: { tap: 'put it down' } };
        return { name: 'chopping block', use: { tap: this.left || this.onBlock !== null ? 'take the axe' : 'look' } };
      },
      tap: () => {
        if (this.busy) return this.leave();
        if (!this.left && this.onBlock === null) return this.bus.emit('use:say', { text: 'All of it is split.' });
        if (this.carried) return this.bus.emit('use:say', { text: 'Not with an arm full of logs.' });
        this.take();
      },
      hold: (key, dt) => {
        if (key !== 'use' || (this.#phase !== 'ready' && this.#phase !== 'raising') || this.onBlock === null) return;
        if (this.#phase === 'ready') this.bus.emit('axe:raised', { position: this.target });
        this.#phase = 'raising';
        this.#lift = Math.min(1, this.#lift + dt / this.config.raise);
      },
      release: () => {
        if (this.#phase !== 'raising') return;
        this.#start('striking');
        this.bus.emit('axe:swung', { position: this.target });
      },
    };
  }
}
