// Escape.js
// @version 0.11.0
// The way out: the engine catches, the mimic comes out of the trees behind the
// truck, and the player has to keep the gas down until it is through the gate.
// Then the long road, the radio, and the end. It tells the same events as the
// mimic itself while it runs behind the truck, so its body, its steps and the
// player's fear need to know nothing about this.
//
// It ends with "story:escaped" on a black screen, which stays black until reset().
// If the mimic gets the truck, "mimic:caught" is sent as always. reset() puts
// everything back.

import * as THREE from 'three';
import { clamp, degrees, lerp, smoothstep } from '../core/math.js';
import { Chase, Drive, Way } from './Drive.js';

// Where it comes from: down the trail, past the yard, onto the road.
const BEHIND = [[10.5, 10.5], [11.6, 19], [5.4, 26], [0.2, 29.2]];

export class Escape {
  #stage = null; // "chase", "road", "black", "caught" or "over"
  #time = 0; // seconds in this stage
  #left = []; // what is still to come in this stage: [seconds, what to do]
  #seen = null; // the real mimic, when it was last heard of
  #stride = 0;
  #forward = new THREE.Vector3();
  #tilt = { x: 0, z: 0 };

  constructor(bus, input, config, { cab, captions }) {
    Object.assign(this, { bus, input, config, cab, captions });
    this.shape = { ...config.headlights, map: headlightPattern(config.headlights.pattern) };
    this.lamp = { position: new THREE.Vector3(), direction: this.#forward, level: 0, shape: this.shape };
    bus.on('world:ready', (world) => this.#enter(world));
    bus.on('mimic:moved', (state) => (this.#stage ? null : (this.#seen = state.active ? { ...state, position: { ...state.position } } : null)));
    bus.on('player:moved', ({ eye }) => (this.eye = eye));
    bus.on('truck:started', () => this.#start());
    // The story takes the mimic away once the picture is black.
    bus.on('mimic:sleep', () => this.#stage === 'caught' && this.#go('over'));
  }

  get going() {
    return this.#stage !== null;
  }

  get stage() {
    return this.#stage;
  }

  #enter({ truck, gate, terrain, nightRoad }) {
    Object.assign(this, { truck, terrain, road: nightRoad });
    const { points } = truck.road;
    const { x, z } = truck.plan;
    const ahead = points.filter(([, pz]) => pz > z + 2);
    this.way = new Way([...BEHIND, [x, z], ...ahead]);
    this.from = this.way.nearest(truck.plan);
    this.gateAt = this.way.nearest(gate.frame) - this.from;
    this.uniforms = truck.atmosphere.uniforms;
    this.uniforms.uTailColor.value.set(this.config.tail.color);
  }

  // Before it began, whatever happened since.
  reset() {
    this.#hush();
    if (this.#stage) {
      this.bus.emit('truck:engine', { running: false, revs: 0, gas: false, speed: 0, position: this.truck.group.position });
      this.bus.emit('mimic:sleep');
      this.#show({ active: false });
      this.bus.emit('hands:busy', { busy: false });
      this.bus.emit('flashlight:lend', { lamp: null });
    }
    this.#stage = null;
    this.#left = [];
    this.#dark(0);
    if (!this.truck) return;
    this.uniforms.uTail.value.w = 0;
    this.truck.reset();
  }

  #go(stage, left = []) {
    this.#stage = stage;
    this.#time = 0;
    this.#left = [...left].sort((a, b) => a[0] - b[0]);
  }

  #dark(black) {
    this.bus.emit('screen:effect', { source: 'escape', black });
  }

  #hush() {
    this.bus.emit('truck:radio', { line: null });
  }

  // ------------------------------------------------------ away
  #start() {
    const { config, bus, truck } = this;
    this.drive = new Drive(config.drive);
    this.chase = new Chase(config.chase);
    this.#stride = 0;
    this.dim = 1;
    // The one that was hunting sleeps. This takes its place, from wherever it was.
    const from = this.#seen;
    bus.emit('mimic:sleep');
    this.came = from?.active && Math.hypot(from.position.x - truck.plan.x, from.position.z - truck.plan.z) < 32 ? from : null;
    truck.solidify(false);
    truck.riding = true;
    bus.emit('hands:busy', { busy: true });
    bus.emit('flashlight:lend', { lamp: this.lamp });
    this.#go('chase', [[0.9, () => bus.emit('use:say', { text: config.say.gas })], [5, () => this.drive.speed < 0.5 && bus.emit('use:say', { text: config.say.gas })]]);
  }

  update(dt, game) {
    if (!this.#stage || this.#stage === 'over' || game.state !== 'playing') return;
    this.#time += dt;
    while (this.#left.length && this.#time >= this.#left[0][0]) this.#left.shift()[1]();
    if (this.#stage === 'chase') this.#flee(dt);
    else if (this.#stage === 'road') this.#roll(dt);
    else if (this.#stage === 'caught') this.#hold();
  }

  #flee(dt) {
    const { config, drive, chase, way, from } = this;
    const gas = this.input.axis('back', 'forward') > 0;
    drive.step(dt, gas);
    const spot = way.at(from + drive.travelled);
    // It stands a little askew, and straightens up as it gets going.
    const settle = smoothstep(0, 4, drive.travelled);
    const heading = lerp(degrees(this.truck.plan.turn), spot.heading, settle);
    this.#carry({ ...spot, heading, travelled: drive.travelled, speed: drive.speed, steer: clamp((way.at(from + drive.travelled + 3).heading - spot.heading) * 0.9, -0.5, 0.5) * settle }, gas);

    const ran = chase.step(dt, drive.speed, drive.travelled > this.gateAt + config.chase.lunge);
    this.#run(dt, way.at(from + drive.travelled - 2.5 - chase.gap - 0.9), ran);
    if (chase.end === 'caught') this.#caught();
    if (chase.end === 'struck') this.#struck();
  }

  // The mimic, as Mimic.js would announce it.
  #run(dt, at, ran) {
    const { came } = this;
    const t = came ? smoothstep(0, 1.6, this.#time) : 1;
    const x = came ? lerp(came.position.x, at.x, t) : at.x;
    const z = came ? lerp(came.position.z, at.z, t) : at.z;
    const before = Math.floor(this.#stride);
    this.#stride += ran / 2.2;
    const position = { x, y: this.terrain.heightAt(x, z), z };
    const unfold = came ? Math.max(came.unfold, clamp(this.#time / 1.3, 0, 1)) : 1;
    if (Math.floor(this.#stride) > before) {
      this.bus.emit('mimic:footstep', { position, form: 'true', foot: Math.floor(this.#stride) % 2 ? 'left' : 'right', strength: 1, surface: 'dirt' });
    }
    this.#show({ position, unfold, yaw: at.heading + Math.PI, speed: ran / dt, stride: this.#stride, act: this.chase.gap < 3 ? 'reach' : 'move', state: 'hunt', form: 'true' });
  }

  #show(state) {
    const position = state.position ?? { x: 0, y: 0, z: 0 };
    const distance = this.eye && state.position ? Math.hypot(position.x - this.eye.x, position.z - this.eye.z) : Infinity;
    this.bus.emit('mimic:moved', {
      active: true, yaw: 0, speed: 0, stride: 0, form: 'true', unfold: 1, state: 'patrol', act: 'stand', lookAt: this.eye ? { ...this.eye } : null, window: null, watched: false, sees: true, ...state, position, distance,
    });
    this.mimicAt = state.active === false ? null : position;
  }

  // Puts the truck there, and everything that belongs to it: the player, the
  // lights, the sound.
  #carry({ x, z, heading, travelled, speed, steer = 0 }, gas) {
    const { config, truck, uniforms } = this;
    const rough = config.drive.bounce * clamp(speed / 5, 0, 1.3);
    const shiver = this.#stage === 'chase' && speed < 1 ? 0.0012 * Math.sin(this.#time * 71) : 0;
    const bump = (k, p) => Math.sin(travelled * 1.13 * k + p) * 0.55 + Math.sin(travelled * 2.31 * k + p * 2) * 0.3 + Math.sin(travelled * 4.7 * k + p) * 0.15;
    const lift = bump(1, 0) * rough + shiver;
    this.#tilt.x = bump(0.8, 1.7) * rough * 0.45 + (gas ? 0.006 : -0.004);
    this.#tilt.z = bump(0.7, 4.1) * rough * 0.6;
    truck.place({ x, z, heading, lift, pitch: this.#tilt.x, roll: this.#tilt.z, steer, travelled });
    // The head takes up some of what the seat does.
    this.bus.emit('player:carry', this.cab.seat(this.#tilt.x * 0.4, this.#tilt.z * 0.5));

    const tired = Math.max(0, 1 - this.#time * 1.2) * (this.#stage === 'chase' ? 1 : 0);
    const level = (1 - tired * 0.5 * (0.5 + 0.5 * Math.sin(this.#time * 40))) * (this.dim ?? 1);
    const down = degrees(config.headlights.down);
    const nose = truck.group.rotation;
    this.lamp.level = level;
    this.lamp.position.copy(truck.toWorld(config.headlights.at));
    this.#forward.set(Math.sin(heading) * Math.cos(nose.x + down), -Math.sin(nose.x + down), Math.cos(heading) * Math.cos(nose.x + down));
    const tail = truck.toWorld(config.tail.at);
    uniforms.uTail.value.set(tail.x, tail.y, tail.z, config.tail.strength * level * (gas ? 1 : 1.7));
    uniforms.uTailTo.value.set(-Math.sin(heading), 0, -Math.cos(heading));
    truck.light({ head: level, tail: gas ? 1 : 1.7, dash: 1 });
    this.bus.emit('truck:engine', { running: true, revs: this.#stage === 'road' ? 0.62 : this.drive.revs, gas, speed, position: truck.toWorld([0, 0.8, 1.4]) });
  }

  // ------------------------------------------------------ it was too slow
  #caught() {
    const { config, bus, truck } = this;
    const position = { ...this.mimicAt };
    bus.emit('truck:hit', { position });
    // The engine dies, and every light of the truck with it.
    bus.emit('truck:engine', { running: false, revs: 0, gas: false, speed: 0, position: truck.group.position });
    bus.emit('truck:key', { way: 'stall', position: truck.group.position });
    bus.emit('flashlight:lend', { lamp: null });
    this.uniforms.uTail.value.w = 0;
    truck.light({ head: 0, tail: 0, dash: 0 });
    this.#go('caught');
    this.held = { position, yaw: Math.atan2(position.x - this.eye.x, position.z - this.eye.z) };
    bus.emit('mimic:caught', { position, seconds: config.chase.caught, window: null, spot: null });
  }

  #hold() {
    this.#show({ ...this.held, state: 'catch', act: 'catch' });
  }

  // ------------------------------------------------------ and it was not
  #struck() {
    const { bus, config: { ending } } = this;
    bus.emit('truck:hit', { position: this.truck.toWorld([0, 1, -2.4]) });
    bus.emit('player:jolt', { pitch: -9, roll: 7 });
    const { blink, calls, radio, relief, figure } = ending;
    this.offset = this.drive.travelled;
    this.rolled = 0;
    this.speed = this.drive.speed;
    this.#stride = 0;
    this.last = 0;
    this.#go('road', [
      ...calls.map(([line, at]) => [at, () => this.mimicAt && bus.emit('mimic:call', { line, position: { ...this.mimicAt, y: this.mimicAt.y + 3 }, strength: 1 })]),
      [relief.at, () => bus.emit('use:say', { text: relief.text })],
      ...radio.at.map((at) => [at, () => this.#speak(radio.line)]),
      [radio.at.at(-1), () => (this.figure = this.rolled + figure)],
    ]);
    this.figure = null;
    this.blink = blink;
    this.#dark(1); // the blow, and for a moment everything is dark
  }

  // Always the same recording, and that is the point.
  #speak(line) {
    const { seconds, text } = this.captions[line];
    this.bus.emit('truck:radio', { line });
    this.bus.emit('story:caption', { who: 'Walt', text, seconds: seconds + 0.6 });
  }

  #roll(dt) {
    const { config: { ending, road: plan }, road } = this;
    this.speed += (plan.speed - this.speed) * Math.min(1, 0.45 * dt);
    this.rolled += this.speed * dt;
    this.#dark(1 - smoothstep(this.blink * 0.4, this.blink, this.#time));
    this.dim = this.#time < 1.1 && Math.sin(this.#time * 47) > 0.2 ? 0.25 : 1; // the lights have not forgotten it either
    const spot = road.at(this.rolled);
    this.#carry({ ...spot, travelled: this.offset + this.rolled, speed: this.speed, steer: clamp((road.at(this.rolled + 6).heading - spot.heading) * 0.7, -0.3, 0.3) }, true);
    this.#fallBack(dt);
    if (this.figure !== null) this.#wait();
    if (this.figure !== null && this.figure - this.rolled < ending.black) this.#black();
  }

  // It runs on for a few seconds, slows, stands, and is gone in the fog.
  #fallBack(dt) {
    const { falls, stands } = this.config.ending;
    if (this.figure !== null) return;
    if (this.last === null) return;
    const pace = 7.5 * (1 - smoothstep(falls * 0.35, falls, this.#time));
    this.last += pace * dt;
    const away = this.rolled - this.last;
    if (away > stands) {
      this.last = null;
      return this.#show({ active: false });
    }
    const at = this.road.at(this.last - 4.2);
    this.came = null;
    this.#stride += (pace * dt) / 2.2;
    const position = { x: at.x, y: this.terrain.heightAt(at.x, at.z), z: at.z };
    this.#show({ position, yaw: at.heading + Math.PI, speed: pace, stride: this.#stride, act: pace > 0.3 ? 'move' : 'stand', state: pace > 0.3 ? 'hunt' : 'patrol' });
  }

  // Somebody by the road, with their back to the light.
  #wait() {
    const { x, z, heading } = this.road.at(this.figure);
    const at = { x: x - Math.cos(heading) * 1.9, z: z + Math.sin(heading) * 1.9 };
    this.#show({ position: { ...at, y: this.terrain.heightAt(at.x, at.z) }, yaw: heading + Math.PI, form: 'hiker', unfold: 0, state: 'lure', lookAt: null, watched: true, sees: false, melt: 0 });
  }

  // ------------------------------------------------------ the end
  #black() {
    const { bus, config: { ending } } = this;
    this.#hush();
    this.#dark(1);
    bus.emit('story:caption', { who: '', text: '', seconds: 0.01 });
    bus.emit('truck:engine', { running: false, revs: 0, gas: false, speed: 0, position: this.truck.group.position });
    this.#show({ active: false });
    const { voice, words, over } = ending;
    this.#go('black', [
      [voice.after, () => bus.emit('mimic:call', { line: voice.line, position: null, strength: 1 })],
      [words.after, () => bus.emit('story:caption', { who: '', text: words.text, seconds: words.seconds })],
      [over, () => {
        this.#stage = 'over';
        bus.emit('story:escaped');
      }],
    ]);
  }
}

// Two lamps side by side seen as one: two bright spots on the road, and a wide,
// weaker light for the trees beside it. See "pattern" in truck.json.
function headlightPattern({ spots, wide, spill }) {
  const size = 256;
  const data = new Uint16Array(size * size * 4);
  const half = THREE.DataUtils.toHalfFloat;
  const blot = (u, v, across, high) => Math.exp(-((u / across) ** 2) - (v / high) ** 2);
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i += 4) {
      const u = ((x + 0.5) / size) * 2 - 1;
      const v = ((y + 0.5) / size) * 2 - 1;
      const light = spots.light * (blot(u - spots.apart, v, ...spots.size) + blot(u + spots.apart, v, ...spots.size))
        + wide.light * blot(u, v, ...wide.size) + spill.light * blot(u, v, ...spill.size);
      const edge = 1 - smoothstep(0.82, 1, Math.hypot(u, v));
      [light, light * 0.97, light * 0.9, 1].forEach((value, k) => (data[i + k] = half(k < 3 ? value * edge : 1)));
    }
  }
  const map = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.HalfFloatType);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}
