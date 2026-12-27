// Cab.js
// @version 0.11.0
// Getting into the truck and out of it, and the key. It is no hiding place: the
// windows let everything look in.

import { damp, degrees } from '../core/math.js';
import { meetsBox } from './aim.js';
import { Ignition } from './Ignition.js';
import { onlyAtNight } from './onlyAtNight.js';

export class Cab {
  #way = null; // "in" or "out" while climbing
  #door = { target: 0, amount: 0 };
  #said = false;

  seated = false;
  running = false;
  dead = false; // whatever is done to it, it does not start; set by Knock.js
  held = false; // somebody stands at the door: no getting out, and hands off the key

  // repair, gate: what has to be done before it drives.
  constructor(bus, config, { repair, gate }) {
    Object.assign(this, { bus, config, repair, gate });
    this.ignition = new Ignition(config.start);
    bus.on('world:ready', ({ truck }) => {
      this.truck = truck;
      bus.emit('use:offer', { thing: onlyAtNight(bus, this.#doorThing(), config.say.evening.door) });
      bus.emit('use:offer', { thing: this.#keyThing() });
    });
    bus.on('player:arrived', () => this.#arrive());
    bus.on('mimic:caught', ({ eaten }) => this.#torn(eaten));
  }

  reset() {
    // Only then: in the cabin, the walls have the say.
    if (this.seated || this.#way) this.bus.emit('player:shelter', { amount: 0 });
    this.#way = null;
    this.seated = this.running = this.#said = this.dead = this.held = false;
    this.ignition.reset();
    this.#door = { target: 0, amount: 0 };
    this.truck?.openDoor(1, 0);
  }

  // Where the eyes are in the driver's seat now, for "player:guide" and "player:carry".
  seat(pitch = 0, roll = 0) {
    const { x, y, z } = this.truck.toWorld(this.config.seat.eye);
    return { x, y, z, yaw: this.truck.heading + Math.PI, pitch, roll };
  }

  get #handle() {
    return this.truck.toWorld([0.95, 1, 0.1]);
  }

  #swing(open) {
    this.#door.target = open ? 1 : 0;
    const position = this.#handle;
    this.bus.emit('truck:door', { way: open ? 'open' : 'shut', position });
    this.bus.emit('noise:made', { position, noise: this.config.door.noise, source: 'truck door' });
  }

  get #outside() {
    const { outside: [x, z] } = this.config.seat;
    const at = this.truck.toWorld([x, 0, z]);
    return { x: at.x, y: null, z: at.z };
  }

  getIn() {
    if (this.seated || this.#way) return;
    const { step, climb, look } = this.config.seat;
    this.#way = 'in';
    this.#swing(true);
    const seat = this.seat();
    this.bus.emit('player:guide', {
      path: [{ ...this.#outside, yaw: this.truck.heading + Math.PI / 2, pitch: -0.15, seconds: step }, { ...seat, pitch: -0.02, seconds: climb }],
      stay: { yaw: degrees(look.yaw), pitch: degrees(look.pitch) },
    });
  }

  getOut() {
    if (!this.seated || this.running || this.held) return;
    const { step, climb } = this.config.seat;
    this.#key(this.ignition.letGo());
    this.seated = false;
    this.#way = 'out';
    this.#swing(true);
    const yaw = this.truck.heading + Math.PI;
    this.bus.emit('player:shelter', { amount: 0 });
    this.bus.emit('player:guide', { path: [{ ...this.#outside, yaw: yaw + 0.5, pitch: 0, seconds: climb }, { ...this.#outside, yaw: yaw + 0.6, pitch: 0, seconds: step * 0.3 }], stay: null });
  }

  #arrive() {
    if (!this.#way) return;
    this.seated = this.#way === 'in';
    this.#way = null;
    this.#swing(false);
    if (this.seated) this.bus.emit('player:shelter', { amount: 0.5 });
  }

  // Something reached in and pulled the player out of it, by the door or through the window.
  #torn(eaten = false) {
    if (!this.seated && !this.#way) return;
    this.#key(this.ignition.letGo());
    this.seated = this.running = false;
    this.#way = null;
    if (!eaten) this.#swing(true);
    this.bus.emit('player:shelter', { amount: 0 });
  }

  #doorThing() {
    const self = this;
    return {
      id: 'truck door',
      get solid() {
        return self.truck.solid;
      },
      aim: (eye, look, reach) => {
        if (this.seated || this.#way || this.running) return null;
        const { x, y, z } = this.truck.toWorld([0.9, 1.12, 0.28]);
        const away = meetsBox(eye, look, { x, y, z, halfX: 0.1, halfY: 0.62, halfZ: 0.6, angle: this.truck.heading });
        return away === null || away > reach ? null : { distance: away, plain: false };
      },
      near: () => 0,
      words: () => ({ name: 'truck', use: { tap: 'get in' } }),
      tap: () => this.getIn(),
    };
  }

  // In the seat, both keys belong to the truck wherever you look.
  #keyThing() {
    const self = this;
    return {
      id: 'ignition',
      get solid() {
        return self.truck.solid;
      },
      aim: () => (this.seated && !this.running && !this.held ? { distance: 0.05, plain: true } : null),
      near: () => 0,
      words: () => ({ name: 'ignition', use: { hold: 'turn the key' }, undo: { tap: 'get out' } }),
      tap: (key) => key === 'undo' && this.getOut(),
      hold: (key, dt) => this.#turn(dt),
      release: () => {
        this.#said = false;
        this.#key(this.ignition.letGo());
      },
    };
  }

  // What keeps it from driving, in the order the player would notice.
  get missing() {
    if (!this.repair.has('truckBattery')) return 'battery';
    if (this.repair.hoodOpen) return 'hood';
    if (!this.repair.has('fuelCan')) return 'fuel';
    if (!this.gate.open) return 'gate';
    return this.dead ? 'fuel' : null; // it turns over, and that is all
  }

  #key(way) {
    if (!way || way === 'refuse') return;
    const position = this.truck.toWorld([0, 0.9, 1.5]);
    this.bus.emit('truck:key', { way, position });
    const noise = this.config.start.noise[way];
    if (noise) this.bus.emit('noise:made', { position, noise, source: 'engine' });
  }

  #turn(dt) {
    const { missing } = this;
    const way = this.ignition.turn(dt, missing);
    this.#key(way);
    const { say } = this.config;
    const line = { battery: say.noBattery, hood: say.hood, gate: say.gate, fuel: say.noFuel }[missing];
    if (line && !this.#said && !this.dead && (way === 'click' || way === 'refuse' || way === 'die')) {
      this.#said = true;
      this.bus.emit('use:say', { text: line });
    }
    if (way !== 'catch') return;
    this.running = true;
    this.bus.emit('truck:started');
  }

  update(dt) {
    if (!this.truck) return;
    const { target, amount } = this.#door;
    if (Math.abs(target - amount) > 0.001) {
      this.#door.amount = target ? damp(amount, 1, 6, dt) : Math.max(0, amount - dt / 0.28);
      this.truck.openDoor(1, this.#door.amount, this.config.door.open);
    }
    // Cranking drags the lights on the dash down.
    const power = this.repair.has('truckBattery') && this.seated ? 1 : 0;
    if (!this.running) this.truck.light({ head: 0, tail: 0, dash: power * (this.ignition.cranking ? 0.35 : 1) });
  }
}
