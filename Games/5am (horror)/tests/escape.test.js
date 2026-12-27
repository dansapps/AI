// escape.test.js
// @version 0.9.0
// The truck, the gate and the chase without a browser: the key, the repair, what
// keeps the engine from starting, who gets there first, and starting over.

import { describe, expect, it } from 'vitest';
import interactionConfig from '../src/config/interaction.json';
import itemsConfig from '../src/config/items.json';
import truckConfig from '../src/config/truck.json';
import worldConfig from '../src/config/world.json';
import { EventBus } from '../src/core/EventBus.js';
import { createFrame, degrees } from '../src/core/math.js';
import { Cab } from '../src/interaction/Cab.js';
import { GateLock } from '../src/interaction/GateLock.js';
import { Ignition } from '../src/interaction/Ignition.js';
import { Interactor } from '../src/interaction/Interactor.js';
import { Inventory } from '../src/interaction/Inventory.js';
import { TruckRepair } from '../src/interaction/TruckRepair.js';
import { PlayerController } from '../src/player/PlayerController.js';
import { Chase, Drive, Way } from '../src/story/Drive.js';
import { RoadLine } from '../src/world/NightRoad.js';
import { config as playerConfig, openWorld, run } from './helpers.js';

describe('the key', () => {
  const turn = (ignition, seconds, missing = null) => {
    const heard = [];
    run(seconds, 60, (dt) => heard.push(ignition.turn(dt, missing)));
    return heard.filter(Boolean);
  };

  it('only clicks without a battery, once for each turn', () => {
    const ignition = new Ignition(truckConfig.start);
    expect(turn(ignition, 5, 'battery')).toEqual(['click']);
    ignition.letGo();
    expect(turn(ignition, 5, 'battery')).toEqual(['click']);
  });

  it('refuses while something is still to do, and dies on an empty tank', () => {
    const ignition = new Ignition(truckConfig.start);
    expect(turn(ignition, 3, 'gate')).toEqual(['refuse']);
    ignition.letGo();
    expect(turn(ignition, 9, 'fuel')).toEqual(['crank', 'die']);
  });

  it('dies twice before the engine catches', () => {
    const ignition = new Ignition(truckConfig.start);
    expect(turn(ignition, 12)).toEqual(['crank', 'die', 'crank', 'die', 'crank', 'catch']);
  });

  it('letting go costs only the turn you were at', () => {
    const ignition = new Ignition(truckConfig.start);
    turn(ignition, truckConfig.start.tries[0] + 0.2);
    expect(ignition.died).toBe(1);
    turn(ignition, 1);
    expect(ignition.letGo()).toBe('stop');
    expect(turn(ignition, 12)).toEqual(['crank', 'die', 'crank', 'catch']);
    ignition.reset();
    expect(ignition.died).toBe(0);
  });
});

describe('the way out', () => {
  const { chase, drive } = truckConfig;
  const gate = 12.5; // metres from the parked truck to the gate

  // Plays the chase. gas(t) says whether the player holds W.
  const flee = (gas) => {
    const [truck, mimic] = [new Drive(drive), new Chase(chase)];
    let nearest = Infinity;
    let time = 0;
    while (!mimic.end && time < 60) {
      truck.step(1 / 60, gas(time));
      const last = truck.travelled > gate + chase.lunge;
      if (!last) nearest = Math.min(nearest, mimic.gap);
      mimic.step(1 / 60, truck.speed, last);
      time += 1 / 60;
    }
    return { end: mimic.end, nearest, time, travelled: truck.travelled };
  };

  it('can be made by whoever steps on it within two seconds, but only just', () => {
    for (const late of [0, 0.5, 1, 1.5, 2]) {
      const { end, nearest, travelled } = flee((t) => t >= late);
      expect(end, `${late} s late`).toBe('struck');
      expect(nearest).toBeLessThan(6);
      expect(travelled).toBeGreaterThan(gate + chase.lunge);
    }
  });

  it('is lost by standing still, and by lifting the foot too long', () => {
    expect(flee(() => false).end).toBe('caught');
    expect(flee((t) => t > 3).end).toBe('caught');
    expect(flee((t) => t > 1 && !(t > 3 && t < 4.5)).end).toBe('caught');
  });

  it('gets through its gears, and never backwards', () => {
    const truck = new Drive(drive);
    const revs = [];
    run(12, 60, (dt) => {
      expect(truck.step(dt, true)).toBeLessThan(drive.top);
      revs.push(truck.revs);
    });
    expect(revs.filter((r, i) => i && r < revs[i - 1] - 0.3)).toHaveLength(2); // two shifts
    run(30, 60, (dt) => truck.step(dt, false));
    expect(truck.speed).toBe(0);
  });

  it('leads from the parked truck between the posts of the gate', () => {
    const { truck, road } = worldConfig;
    const way = new Way([[truck.x, truck.z], ...road.points.filter(([, z]) => z > truck.z + 2)]);
    const at = way.at(way.nearest(road.gate));
    expect(Math.hypot(at.x - road.gate.x, at.z - road.gate.z)).toBeLessThan(0.7);
    let last = way.at(0);
    for (let s = 0.2; s < way.length; s += 0.2) {
      const next = way.at(s);
      expect(Math.hypot(next.x - last.x, next.z - last.z)).toBeCloseTo(0.2, 1);
      expect(Math.abs(next.heading - last.heading)).toBeLessThan(0.1);
      last = next;
    }
  });

  it('goes on far beyond the forest on a road without sharp bends', () => {
    const road = new RoadLine(truckConfig.road, 3);
    const { ending: { radio, figure }, road: { speed, length } } = truckConfig;
    expect(radio.at.at(-1) * speed + figure).toBeLessThan(length); // it ends before the road does
    for (let s = 0; s < length; s += 1) {
      const [a, b] = [road.at(s), road.at(s + 1)];
      expect(Math.abs(b.heading - a.heading)).toBeLessThan(0.02);
      expect(Math.abs(road.groundAt(b.x, b.z) - road.groundAt(a.x, a.z))).toBeLessThan(0.12);
    }
  });
});

// A truck that only remembers what was done to it, standing at 0,0 with its nose
// to +z, and a gate 10 m ahead of it.
function yard() {
  const bus = new EventBus();
  const held = new Set();
  const input = { held: (key) => held.has(key), axis: () => 0, takeLook: () => ({ x: 0, y: 0 }) };
  const camera = { fov: 75, position: { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } }, rotation: { set() {} }, updateProjectionMatrix() {} };
  const interactor = new Interactor(bus, input, interactionConfig.use);
  const inventory = new Inventory(bus, input, itemsConfig);
  const repair = new TruckRepair(bus, truckConfig);
  const gate = new GateLock(bus, truckConfig, worldConfig.bounds);
  const cab = new Cab(bus, truckConfig, { repair, gate });
  const player = new PlayerController(bus, input, camera, playerConfig);
  const events = [];
  for (const type of ['use:say', 'noise:made', 'truck:work', 'truck:fitted', 'truck:key', 'truck:started', 'gate:opened', 'gate:unlocked', 'item:used', 'player:shelter', 'world:changed']) bus.on(type, (e) => events.push([type, e]));

  const { terrain, colliders } = openWorld();
  const spot = () => ({ visible: false, position: { set() { return this; }, sub() { return this; } }, rotation: { set() {}, y: 0 }, quaternion: { copy() {} } });
  const truck = {
    heading: 0, plan: { x: 0, z: 0 }, solid: colliders.addBox({ x: 0, z: 0, halfX: 0.96, halfZ: 2.52, angle: 0, base: 0, top: 1.4 }),
    battery: spot(), can: spot(), cap: spot(), hoodOpen: 0, door: 0,
    toWorld: ([x, y, z]) => ({ x, y, z }),
    openHood(amount) { this.hoodOpen = amount; },
    openDoor(side, amount) { this.door = amount; },
    light() {},
  };
  const frame = createFrame({ x: 0, z: 10, turn: 0 });
  const arm = { rotation: { y: 0 } };
  const chain = { visible: true };
  const bar = colliders.addBox({ x: 0, z: 10, halfX: 2, halfZ: 0.06, angle: 0, base: 0.3, top: 1.2 });
  bus.emit('world:ready', { terrain, colliders, spawn: { x: 6, z: 0, yaw: 0 }, cabin: null, doors: [], hidingSpots: [], truck, gate: { arm, chain, bar, frame, floor: 0, half: 2 } });

  const f = { bus, held, player, camera, interactor, inventory, repair, gate, cab, truck, arm, chain, bar, events };
  f.go = (seconds) => run(seconds, 60, (dt) => {
    for (const system of [interactor, inventory, repair, gate, cab, player]) system.update(dt, { state: 'playing' });
  });
  f.stand = (x, z, look) => {
    player.stand({ x, z, yaw: 0 });
    f.go(0.1);
    const { eye } = player.state;
    player.yaw = Math.atan2(-(look[0] - eye.x), -(look[2] - eye.z));
    player.pitch = Math.atan2(look[1] - eye.y, Math.hypot(look[0] - eye.x, look[2] - eye.z));
    f.go(0.1);
    return interactor.focus?.thing.id ?? null;
  };
  f.press = (action, seconds = 0.05) => {
    held.add(action);
    bus.emit('input:action', { action });
    f.go(seconds);
    held.delete(action);
    f.go(0.1);
  };
  f.said = () => events.filter(([type]) => type === 'use:say').map(([, { text }]) => text);
  f.keys = () => events.filter(([type]) => type === 'truck:key').map(([, { way }]) => way);
  f.count = (type, test = () => true) => events.filter(([t, e]) => t === type && test(e)).length;
  f.hood = () => f.stand(0.4, 3.5, [0.2, 1.16, 2.2]);
  f.tray = () => f.stand(-0.45, 3.35, truckConfig.battery.at);
  f.tank = () => f.stand(1.9, -0.8, truckConfig.fuel.at);
  f.door = () => f.stand(1.95, -0.1, [0.9, 1.1, 0.2]);
  f.atGate = () => f.stand(0.5, 8.8, [0.5, 0.85, 10]);
  f.sit = () => {
    f.door();
    f.press('use');
    f.go(2);
  };
  f.fitBattery = () => {
    f.hood();
    f.press('use');
    f.go(1.2);
    f.tray();
    f.press('use', truckConfig.battery.seconds + 0.2);
    f.stand(0.4, 3.35, [0.1, 1.75, 1.7]);
    f.press('use');
    f.go(1);
  };
  f.pour = () => {
    f.tank();
    f.press('use', truckConfig.fuel.seconds + 0.2);
  };
  f.openGate = () => {
    f.atGate();
    f.press('use', 1);
    for (let i = 0; i < 12 && !gate.open; i++) {
      const { x, z, angle } = bar;
      f.stand(x - Math.sin(angle) * 1.2, z - Math.cos(angle) * 1.2, [x, 0.85, z]);
      f.press('use', 0.6);
    }
  };
  bus.emit('story:chapter', { chapter: 'night' });
  return f;
}
const ALL = { truckBattery: 1, fuelCan: 1, gateKey: 1 };

describe('getting it ready', () => {
  it('says what is missing and where to look for it', () => {
    const f = yard();
    expect(f.hood()).toBe('truck hood');
    f.press('use');
    f.go(1.2);
    expect(f.tray()).toBe('truck battery');
    f.press('use');
    expect(f.tank()).toBe('truck tank');
    f.press('use');
    expect(f.atGate()).toBe('gate');
    f.press('use');
    expect(f.said()).toEqual([truckConfig.say.tray, truckConfig.say.tank, truckConfig.say.locked]);
    expect(f.gate.open).toBe(false);
  });

  it('keeps what is done when the key is let go, and is heard meanwhile', () => {
    const f = yard();
    f.inventory.reset(ALL);
    f.tank();
    f.press('use', truckConfig.fuel.seconds / 2);
    expect(f.repair.has('fuelCan')).toBe(false);
    expect(f.truck.can.visible).toBe(false);
    f.press('use', truckConfig.fuel.seconds / 2 + 0.2);
    expect(f.repair.has('fuelCan')).toBe(true);
    expect(f.inventory.items.fuelCan ?? 0).toBe(0);
    expect(f.count('noise:made', ({ source }) => source === 'pouring')).toBeGreaterThan(5);
  });

  it.each([
    ['battery, fuel, gate', ['fitBattery', 'pour', 'openGate']],
    ['gate, fuel, battery', ['openGate', 'pour', 'fitBattery']],
    ['fuel, gate, battery', ['pour', 'openGate', 'fitBattery']],
  ])('can be done in any order: %s', (_, order) => {
    const f = yard();
    f.inventory.reset(ALL);
    for (const step of order) f[step]();
    expect(f.cab.missing).toBe(null);
    expect(f.chain.visible).toBe(false);
    expect(f.arm.rotation.y).toBeCloseTo(-degrees(truckConfig.gate.open), 5);
    expect(f.count('gate:opened')).toBe(1);
    expect(f.count('world:changed')).toBe(1);
    f.sit();
    expect(f.cab.seated).toBe(true);
    f.press('use', 9);
    expect(f.keys()).toEqual(['crank', 'die', 'crank', 'die', 'crank', 'catch']);
    expect(f.count('truck:started')).toBe(1);
  });

  it('does not start until everything is done, and says why', () => {
    const f = yard();
    f.inventory.reset(ALL);
    f.sit();
    f.press('use', 1);
    f.press('undo');
    f.go(2);
    expect(f.cab.seated).toBe(false);
    f.fitBattery();
    f.sit();
    f.press('use', 3);
    f.press('undo');
    f.go(2);
    f.pour();
    f.sit();
    f.press('use', 3);
    const { noBattery, noFuel, gate } = truckConfig.say;
    expect(f.said().filter((line) => [noBattery, noFuel, gate].includes(line))).toEqual([noBattery, noFuel, gate]);
    expect(f.count('truck:started')).toBe(0);
  });

  it('gives only a line in the evening', () => {
    const f = yard();
    f.inventory.reset(ALL);
    f.bus.emit('story:chapter', { chapter: 'evening' });
    for (const spot of ['hood', 'tank', 'door', 'atGate']) {
      f[spot]();
      f.press('use', 1.5);
    }
    const { hood, tank, door, gate } = truckConfig.say.evening;
    expect(f.said()).toEqual([hood, tank, door, gate]);
    f.go(2);
    expect([f.truck.hoodOpen, f.cab.seated, f.chain.visible, f.inventory.items.fuelCan]).toEqual([0, false, true, 1]);
  });
});

describe('when it gets you', () => {
  it('lets go of the can, the key and the seat', () => {
    const f = yard();
    f.inventory.reset(ALL);
    f.tank();
    f.held.add('use');
    f.bus.emit('input:action', { action: 'use' });
    f.go(1);
    expect(f.truck.can.visible).toBe(true);
    f.bus.emit('mimic:caught', { position: { x: 4, y: 0, z: 0 }, seconds: 2, window: null, spot: null });
    f.go(0.1);
    expect(f.truck.can.visible).toBe(false);
    f.held.clear();
    f.bus.emit('mimic:sleep', {});
    f.sit();
    expect(f.cab.seated).toBe(true);
    f.bus.emit('mimic:caught', { position: { x: 4, y: 0, z: 0 }, seconds: 2, window: null, spot: null });
    f.go(0.5);
    expect(f.cab.seated).toBe(false);
    expect(f.truck.door).toBeGreaterThan(0.5);
    expect(f.events.filter(([type]) => type === 'player:shelter').at(-1)[1].amount).toBe(0);
  });

  it('starts over with an empty tray, a dry tank and a locked gate', () => {
    const f = yard();
    f.inventory.reset(ALL);
    for (const step of ['fitBattery', 'pour', 'openGate', 'sit']) f[step]();
    for (const part of [f.cab, f.repair, f.gate]) part.reset();
    f.inventory.reset();
    expect([f.cab.missing, f.cab.seated, f.gate.open, f.chain.visible, f.truck.door]).toEqual(['battery', false, false, true, 0]);
    expect(f.arm.rotation.y).toBeCloseTo(0, 6);
    expect([f.bar.x, f.bar.z, f.bar.angle]).toEqual([0, 10, 0]);
    f.atGate();
    f.press('use');
    expect(f.said().at(-1)).toBe(truckConfig.say.locked);
  });
});
