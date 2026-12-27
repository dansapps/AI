// TruckRepair.js
// @version 0.9.0
// What the truck needs before it runs: the battery under the hood, and the fuel
// in its tank. Both take a while, both can be heard, and what is done stays done
// when you have to run. The hood has to come down again before you can drive.

import * as THREE from 'three';
import { clamp, degrees } from '../core/math.js';
import { distance, meetsBall, meetsBox } from './aim.js';
import { onlyAtNight } from './onlyAtNight.js';

export class TruckRepair {
  #items = {};
  #hood = { open: false, amount: 0, speed: 0 };
  #work = { truckBattery: 0, fuelCan: 0 }; // how much of each is done, 0 to 1
  #doing = null; // the kind being worked on
  #noise = 0; // seconds until it is heard again

  constructor(bus, config) {
    this.bus = bus;
    this.config = config;
    bus.on('inventory:changed', ({ items }) => (this.#items = items));
    bus.on('world:ready', ({ truck }) => {
      this.truck = truck;
      const { hood, tank } = config.say.evening;
      for (const thing of [onlyAtNight(bus, this.#hoodThing(), hood), this.#trayThing(), onlyAtNight(bus, this.#tankThing(), tank)]) bus.emit('use:offer', { thing });
    });
  }

  // Is it in the truck?
  has(kind) {
    return this.#work[kind] >= 1;
  }

  get hoodOpen() {
    return this.#hood.open || this.#hood.amount > 0.05;
  }

  // As it was found: empty tray, dry tank, hood down.
  reset() {
    this.#stop();
    this.#work = { truckBattery: 0, fuelCan: 0 };
    Object.assign(this.#hood, { open: false, amount: 0, speed: 0 });
    this.truck?.openHood(0);
  }

  #say(text) {
    this.bus.emit('use:say', { text });
  }

  #heard(noise, position, source) {
    this.bus.emit('noise:made', { position, noise, source });
  }

  // A thing on the truck, at a spot in the truck's own metres.
  #thing(id, at, aim, rest) {
    const spot = () => this.truck.toWorld(at);
    const self = this;
    return {
      id,
      get solid() {
        return self.truck.solid;
      },
      aim: (eye, look, reach) => {
        const away = aim(eye, look, spot());
        return away === null || away > reach ? null : { distance: away, plain: false };
      },
      near: (eye) => Math.max(0, distance(eye, spot()) - 0.5),
      ...rest,
    };
  }

  // ------------------------------------------------------ the hood
  #hoodThing() {
    const { hood } = this.config;
    return this.#thing('truck hood', [0, 1.16, 1.75], (eye, look, at) => {
      // Shut, it is a wide flat lid. Open, you look at the edge that stands up.
      const { heading } = this.truck;
      if (!this.#hood.open) return meetsBox(eye, look, { ...flat(at), halfX: 0.8, halfY: 0.09, halfZ: 0.72, angle: heading });
      const up = this.truck.toWorld([0, 1.75, 1.55]);
      return meetsBox(eye, look, { ...flat(up), halfX: 0.8, halfY: 0.55, halfZ: 0.4, angle: heading });
    }, {
      words: () => (this.#hood.open ? { name: 'hood', undo: { tap: 'drop the hood' }, use: { tap: 'drop the hood' } } : { name: 'hood', use: { tap: 'lift the hood' } }),
      tap: () => {
        const h = this.#hood;
        if (Math.abs(h.amount - (h.open ? 1 : 0)) > 0.1) return;
        h.open = !h.open;
        const position = this.truck.toWorld([0, 1.2, 1.6]);
        if (h.open) {
          this.bus.emit('truck:hood', { way: 'lift', position });
          this.#heard(hood.noise.lift, position, 'hood');
        } else h.speed = 0;
      },
    });
  }

  #swing(dt) {
    const h = this.#hood;
    const { hood } = this.config;
    if (h.open) {
      if (h.amount >= 1) return;
      h.amount = Math.min(1, h.amount + dt / hood.seconds);
    } else {
      if (h.amount <= 0) return;
      h.speed += (2 / hood.drop ** 2) * dt; // it falls
      h.amount = Math.max(0, h.amount - h.speed * dt);
      if (h.amount === 0) {
        const position = this.truck.toWorld([0, 1.2, 2.2]);
        this.bus.emit('truck:hood', { way: 'drop', position });
        this.#heard(hood.noise.drop, position, 'hood');
      }
    }
    const t = h.open ? 1 - (1 - h.amount) ** 2 : h.amount;
    this.truck.openHood(t, hood.open);
  }

  // ------------------------------------------------------ battery and fuel
  #trayThing() {
    const { battery, say } = this.config;
    return this.#thing('truck battery', battery.at, (eye, look, at) => (this.#hood.open && this.#hood.amount > 0.6 ? meetsBall(eye, look, at, 0.2) : null), {
      words: () => {
        if (this.has('truckBattery')) return { name: 'battery', use: { tap: 'look' } };
        return this.#items.truckBattery ? { name: 'battery tray', use: { hold: 'fit the battery' } } : { name: 'empty tray', use: { tap: 'look' } };
      },
      tap: () => this.#say(this.has('truckBattery') ? say.fitted : say.tray),
      hold: (key, dt) => this.#do('truckBattery', dt),
      release: () => this.#stop(),
    });
  }

  #tankThing() {
    const { fuel, say } = this.config;
    return this.#thing('truck tank', fuel.at, (eye, look, at) => meetsBall(eye, look, at, 0.17), {
      words: () => {
        if (this.has('fuelCan') || !this.#items.fuelCan) return { name: 'fuel tank', use: { tap: 'look' } };
        return { name: 'open fuel tank', use: { hold: 'pour in the fuel' } };
      },
      tap: () => this.#say(this.has('fuelCan') ? say.fuelled : say.tank),
      hold: (key, dt) => this.#do('fuelCan', dt),
      release: () => this.#stop(),
    });
  }

  #plan(kind) {
    return kind === 'truckBattery' ? this.config.battery : this.config.fuel;
  }

  #do(kind, dt) {
    if (this.has(kind)) return;
    const plan = this.#plan(kind);
    const position = this.truck.toWorld(plan.at);
    if (this.#doing !== kind) {
      this.#doing = kind;
      this.#noise = plan.every * 0.4;
      this.#show(kind);
      this.bus.emit('truck:work', { kind, going: true, amount: this.#work[kind], position });
    }
    if ((this.#noise -= dt) <= 0) {
      this.#noise = plan.every;
      this.#heard(plan.noise, position, kind === 'fuelCan' ? 'pouring' : 'battery');
    }
    this.#work[kind] = Math.min(1, this.#work[kind] + dt / plan.seconds);
    this.#show(kind);
    if (this.#work[kind] < 1) return;
    this.#stop();
    this.bus.emit('item:used', { kind });
    this.bus.emit('truck:fitted', { kind, position });
    this.#say(kind === 'fuelCan' ? this.config.say.fuelled : this.config.say.fitted);
  }

  #stop() {
    const kind = this.#doing;
    if (!kind) return;
    this.#doing = null;
    this.#show(kind);
    this.bus.emit('truck:work', { kind, going: false, amount: this.#work[kind], position: this.truck.toWorld(this.#plan(kind).at) });
  }

  // The battery sinks into its tray, and the can tips over further as it empties.
  #show(kind) {
    const { truck } = this;
    const amount = this.#work[kind];
    if (kind === 'truckBattery') {
      truck.battery.visible = this.#doing === kind || amount >= 1;
      const [x, , z] = this.config.battery.at;
      truck.battery.position.set(x, 0.782 + 0.16 * (1 - clamp(amount * 1.8, 0, 1)) ** 2, z);
      truck.battery.rotation.set(0, 0.16 * (1 - clamp(amount * 1.4, 0, 1)), 0);
      return;
    }
    truck.can.visible = this.#doing === kind;
    truck.cap.visible = this.#doing !== kind;
    const [x, y, z] = this.config.fuel.at;
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, -degrees(62 + 50 * amount), 'YXZ'));
    const spout = new THREE.Vector3(0.155, 0.437, 0).applyQuaternion(turn);
    truck.can.quaternion.copy(turn);
    truck.can.position.set(x + 0.015, y + 0.03, z).sub(spout);
  }

  update(dt) {
    if (this.truck) this.#swing(dt);
  }
}

const flat = ({ x, y, z }) => ({ x, y, z });
