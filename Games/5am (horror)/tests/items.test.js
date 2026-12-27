// items.test.js
// @version 0.12.0
// Taking things, the locked drawer, notes, spare batteries and hiding places,
// without a browser.

import { describe, expect, it } from 'vitest';
import interactionConfig from '../src/config/interaction.json';
import itemsConfig from '../src/config/items.json';
import storyConfig from '../src/config/story.json';
import { EventBus } from '../src/core/EventBus.js';
import { degrees } from '../src/core/math.js';
import { meetsBall, meetsBox } from '../src/interaction/aim.js';
import { Drawers } from '../src/interaction/Drawers.js';
import { Hiding } from '../src/interaction/Hiding.js';
import { Interactor } from '../src/interaction/Interactor.js';
import { Inventory } from '../src/interaction/Inventory.js';
import { Items } from '../src/interaction/Items.js';
import { Notes } from '../src/interaction/Notes.js';
import { Battery } from '../src/player/Battery.js';
import { PlayerController } from '../src/player/PlayerController.js';
import flashlightConfig from '../src/config/flashlight.json';
import { config, openWorld, run } from './helpers.js';

const piece = (x = 0, y = 0, z = 0) => ({ visible: true, rotation: { x: 0, y: 0, z: 0 }, position: { x, y, z, clone: () => ({ x, y, z }) } });

// A desk with a locked drawer ahead (-z), a coat on the left, batteries on the
// right, and a wardrobe behind the player.
function room() {
  const bus = new EventBus();
  const held = new Set();
  const steer = { x: 0, z: 0 };
  const input = { held: (key) => held.has(key), axis: (a) => (a === 'left' ? steer.x : steer.z), takeLook: () => ({ x: 0, y: 0 }) };
  const camera = { fov: 75, position: { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } }, rotation: { set() {} }, updateProjectionMatrix() {} };
  const interactor = new Interactor(bus, input, interactionConfig.use);
  const drawers = new Drawers(bus);
  const items = new Items(bus, itemsConfig);
  const inventory = new Inventory(bus, input, itemsConfig);
  const notes = new Notes(bus);
  const hiding = new Hiding(bus, interactionConfig.hiding);
  const player = new PlayerController(bus, input, camera, config);
  const said = [];
  const events = [];
  bus.on('use:say', ({ text }) => said.push(text));
  for (const type of ['item:taken', 'drawer:locked', 'drawer:unlocked', 'note:opened', 'note:closed', 'player:hidden', 'player:guide', 'flashlight:swap', 'noise:made', 'hiding:moved']) bus.on(type, (e) => events.push([type, e]));

  const { terrain, colliders } = openWorld();
  const paper = { width: 0.17, height: 0.22 };
  const map = { width: 0.26, height: 0.3, drawn: [], update(state) { this.drawn.push({ ...state, position: { ...state.position }, found: [...state.found] }); } };
  const drawer = { ...itemsConfig.drawers[0], object: piece(0, 0.6, -1.2), at: { x: 0, y: 0.6, z: -1.2 }, turn: 0, half: [0.25, 0.06, 0.02], front: 0.2, solid: null };
  const leaves = [{ object: piece(), side: 1, turn: 0 }];
  bus.emit('world:ready', {
    terrain, colliders, spawn: { x: 0, z: 0, yaw: 0 }, cabin: null, doors: [],
    hidingSpots: [{
      id: 'wardrobe', kind: 'wardrobe', name: 'wardrobe', words: 'hide inside', stance: 'stand', solid: null, leaves, position: { x: 0, y: 1, z: 1.5 },
      target: { x: 0, y: 1, z: 1.5, halfX: 0.5, halfY: 1, halfZ: 0.3, angle: 0 }, front: { x: 0, y: null, z: 0.7 }, inside: { x: 0, y: 1.5, z: 1.5, yaw: 0 }, look: { yaw: 50, pitch: 20 },
    }],
    props: {
      loose: [
        { id: 'cells', kind: 'batteries', object: piece(), at: { x: 1.2, y: 1, z: 0 }, inside: null },
        { id: 'drawer-cells', kind: 'batteries', object: piece(), at: { x: 0.1, y: 0.62, z: -0.85 }, inside: 'desk' },
      ],
      pockets: [{ ...itemsConfig.pockets[0], at: { x: -1.2, y: 1.2, z: 0 } }],
      drawers: [drawer],
      notes: [{ id: 'walt', name: 'letter', object: piece(), paper, wall: false, turn: 0, at: { x: 0, y: 0.8, z: -1.4 }, inside: null },
        { id: 'map', name: 'map', keep: true, object: piece(), paper: map, wall: true, turn: Math.PI / 2, at: { x: -1.3, y: 1.5, z: -0.9 }, inside: null }],
    },
  });
  const f = { bus, held, steer, player, camera, interactor, drawers, items, inventory, notes, hiding, said, events, leaves, drawer, map };
  f.go = (seconds) => run(seconds, 60, (dt) => {
    for (const system of [interactor, drawers, inventory, notes, hiding, player]) system.update(dt, { state: 'playing' });
  });
  f.lookAt = (x, y, z) => {
    const eye = camera.position;
    player.yaw = Math.atan2(-(x - eye.x), -(z - eye.z));
    player.pitch = Math.atan2(y - eye.y, Math.hypot(x - eye.x, z - eye.z));
    f.go(0.05);
    return interactor.focus?.thing.id ?? null;
  };
  f.press = (key) => {
    bus.emit('input:action', { action: key });
    f.go(0.05);
  };
  f.of = (type) => events.filter(([t]) => t === type).map(([, e]) => e);
  f.go(0.05);
  return f;
}

describe('Looking at things', () => {
  const eye = { x: 0, y: 1.6, z: 0 };
  const ahead = { x: 0, y: 0, z: -1 };

  it('forgives a near miss at small things, not a wide one', () => {
    expect(meetsBall(eye, ahead, { x: 0.05, y: 1.6, z: -1 }, 0.06)).toBeCloseTo(1);
    expect(meetsBall(eye, ahead, { x: 0.3, y: 1.6, z: -1 }, 0.06)).toBeNull();
    expect(meetsBall(eye, ahead, { x: 0, y: 1.6, z: 1 }, 0.06)).toBeNull(); // behind
  });

  it('meets a turned box where its face is', () => {
    const box = { x: 0, y: 1.6, z: -2, halfX: 0.5, halfY: 0.2, halfZ: 0.1 };
    expect(meetsBox(eye, ahead, box)).toBeCloseTo(1.9);
    expect(meetsBox(eye, ahead, { ...box, angle: Math.PI / 2 })).toBeCloseTo(1.5);
    expect(meetsBox(eye, ahead, { ...box, x: 0.7 })).toBeNull();
    expect(meetsBox(eye, { x: 0, y: 1, z: 0 }, box)).toBeNull();
  });
});

describe('Things to take', () => {
  it('goes into the pocket once and is gone from the room', () => {
    const f = room();
    expect(f.lookAt(1.2, 1, 0)).toBe('cells');
    f.press('use');
    expect(f.inventory.count('batteries')).toBe(1);
    expect(f.lookAt(1.2, 1, 0)).toBeNull();
    f.press('use');
    expect(f.inventory.count('batteries')).toBe(1);
  });

  it('a pocket gives what it holds once, then says so', () => {
    const f = room();
    expect(f.lookAt(-1.2, 1.2, 0)).toBe('raincoat');
    f.press('use');
    expect(f.inventory.count('brassKey')).toBe(1);
    f.press('use');
    expect(f.inventory.count('brassKey')).toBe(1);
    expect(f.said.at(-1)).toBe(itemsConfig.pockets[0].empty);
  });

  it('starts over with everything back in its place', () => {
    const f = room();
    for (const [x, y] of [[1.2, 1], [-1.2, 1.2]]) {
      f.lookAt(x, y, 0);
      f.press('use');
    }
    f.items.reset();
    f.inventory.reset();
    f.drawers.reset();
    expect(f.inventory.count('batteries') + f.inventory.count('brassKey')).toBe(0);
    expect(f.lookAt(1.2, 1, 0)).toBe('cells');
    f.lookAt(-1.2, 1.2, 0);
    f.press('use');
    expect(f.inventory.count('brassKey')).toBe(1);
  });
});

describe('The locked drawer', () => {
  it('stays shut without the key, and rattling it can be heard', () => {
    const f = room();
    expect(f.lookAt(0, 0.62, -1)).toBe('drawer desk');
    f.press('use');
    f.go(1);
    expect(f.drawers.list[0].along).toBe(0);
    expect(f.said).toEqual([itemsConfig.drawers[0].locked]);
    expect(f.of('noise:made').at(-1).noise).toBe(itemsConfig.drawers[0].noise);
    expect(f.lookAt(0.1, 0.62, -0.85)).toBeNull(); // what is inside can't be reached
  });

  it('opens with the key, gives what is inside, and shuts again', () => {
    const f = room();
    f.lookAt(-1.2, 1.2, 0);
    f.press('use');
    f.lookAt(0, 0.62, -1);
    expect(f.interactor.focus.thing.words().use.tap).toBe('unlock it');
    f.press('use');
    f.go(1);
    expect(f.of('drawer:unlocked')).toHaveLength(1);
    expect(f.drawer.object.position.z).toBeCloseTo(-1.2 + itemsConfig.drawers[0].slide);
    expect(f.lookAt(0.1, 0.62, -0.85)).toBe('drawer-cells');
    f.press('use');
    expect(f.inventory.count('batteries')).toBe(1);
    expect(f.lookAt(0, 0.65, -0.7)).toBe('drawer desk');
    f.press('undo');
    f.go(1);
    expect(f.drawers.list[0].along).toBe(0);
    f.lookAt(0, 0.62, -1);
    f.press('use'); // it stays unlocked
    f.go(1);
    expect(f.drawers.list[0].along).toBe(1);
    expect(f.of('drawer:unlocked')).toHaveLength(1);
  });
});

describe('The map', () => {
  const key = (f) => {
    f.bus.emit('input:action', { action: 'map' });
    f.go(0.1);
  };
  const take = (f) => {
    expect(f.lookAt(-1.3, 1.5, -0.9)).toBe('note map');
    f.press('use');
  };

  it('is taken from the wall, stays with the player, and M folds and opens it anywhere', () => {
    const f = room();
    key(f);
    expect(f.said.at(-1)).toMatch(/still on the wall/);
    expect(f.notes.reading).toBeNull();
    take(f);
    expect([f.notes.reading, f.notes.map]).toEqual(['map', true]);
    expect(f.said.at(-1)).toMatch(/^M /);
    f.player.yaw = Math.PI; // walks off with it in the hand
    f.steer.z = 1;
    f.go(0.5);
    f.steer.z = 0;
    f.go(0.5);
    expect(f.notes.reading).toBe('map');
    key(f);
    expect(f.notes.reading).toBeNull();
    expect(f.of('note:closed')).toHaveLength(1);
    expect(f.lookAt(-1.3, 1.5, -0.9)).toBeNull(); // the wall is empty
    key(f);
    expect(f.notes.reading).toBe('map');
    f.press('use'); // E folds it too, wherever they look
    expect(f.notes.reading).toBeNull();
  });

  it('shows where they are while they walk, without being drawn in every frame', () => {
    const f = room();
    take(f);
    const before = f.map.drawn.length;
    f.go(3);
    expect(f.map.drawn).toHaveLength(before); // standing still
    f.player.yaw = Math.PI;
    f.steer.z = 1;
    f.go(2);
    f.steer.z = 0;
    f.go(0.5);
    const more = f.map.drawn.length - before;
    expect(more).toBeGreaterThan(1);
    expect(more).toBeLessThan(10);
    const { position } = f.map.drawn.at(-1);
    expect(Math.hypot(position.x - f.player.state.position.x, position.z - f.player.state.position.z)).toBeLessThan(0.7);
  });

  it('crosses out what has been found, until the night starts over', () => {
    const f = room();
    take(f);
    f.bus.emit('item:taken', { kind: 'fuelCan', position: { x: 0, y: 0, z: 0 } });
    expect(f.map.drawn.at(-1).found).toEqual(['fuelCan']);
    f.bus.emit('story:chapter', { chapter: 'caught' });
    expect(f.notes.reading).toBeNull();
    key(f); // not while it has them
    expect(f.notes.reading).toBeNull();
    f.bus.emit('story:chapter', { chapter: 'night', fresh: false });
    key(f);
    expect(f.notes.reading).toBe('map'); // still with them
    expect(f.map.drawn.at(-1).found).toEqual([]);
  });

  it('needs a free hand, takes the place of another paper, and hangs there again in a new game', () => {
    const f = room();
    take(f);
    f.bus.emit('hands:busy', { busy: true });
    expect(f.notes.reading).toBeNull();
    key(f);
    expect(f.notes.reading).toBeNull();
    f.bus.emit('hands:busy', { busy: false });
    f.lookAt(0, 0.8, -1.4);
    f.press('use');
    expect(f.notes.reading).toBe('walt');
    key(f);
    expect(f.notes.reading).toBe('map');
    f.notes.putBack();
    f.bus.emit('story:chapter', { chapter: 'evening', fresh: true });
    expect(f.notes.map).toBe(false);
    f.go(0.2);
    expect(f.lookAt(-1.3, 1.5, -0.9)).toBe('note map');
  });

  it('has every thing the truck needs marked at the place where it really lies', () => {
    const { marks } = itemsConfig.notes.find(({ keep }) => keep);
    for (const { kind, place } of itemsConfig.loose.filter((thing) => thing.place)) expect(marks.find((mark) => mark.kind === kind)?.at, kind).toBe(place);
  });
});

describe('Notes', () => {
  it('either key puts a note back, wherever you look', () => {
    for (const key of ['use', 'undo']) {
      const f = room();
      expect(f.lookAt(0, 0.8, -1.4)).toBe('note walt');
      f.press('use');
      expect(f.notes.reading).toBe('walt');
      expect(f.of('note:opened')[0].paper.width).toBeGreaterThan(0);
      f.lookAt(1, 1.6, 1);
      f.press(key);
      expect(f.notes.reading).toBeNull();
      expect(f.of('note:closed')).toHaveLength(1);
    }
  });

  it('walking off puts it back too', () => {
    const f = room();
    f.lookAt(0, 0.8, -1.4);
    f.press('use');
    f.player.yaw = Math.PI / 2; // away from the desk
    f.steer.z = 1;
    f.go(2);
    expect(f.notes.reading).toBeNull();
  });
});

describe('Spare batteries', () => {
  it('needs spares, and weak ones to replace', () => {
    const f = room();
    f.bus.emit('flashlight:beam', { battery: 0.4 });
    f.press('reload');
    expect(f.said.at(-1)).toMatch(/No spare/);
    f.inventory.reset({ batteries: 2 });
    f.bus.emit('flashlight:beam', { battery: 0.99 });
    f.press('reload');
    expect(f.of('flashlight:swap')).toHaveLength(0);
    f.bus.emit('flashlight:beam', { battery: 0.4 });
    f.press('reload');
    f.press('reload'); // both hands are busy
    expect(f.of('flashlight:swap')).toHaveLength(1);
    expect(f.inventory.count('batteries')).toBe(1);
  });

  it('fresh ones burn at full strength, even after the old ones died', () => {
    const battery = new Battery(flashlightConfig.battery);
    battery.level = 0.0001;
    battery.on = true;
    run(8, 60, (dt) => battery.update(dt));
    expect(battery.on).toBe(false);
    battery.renew(true);
    run(1, 60, (dt) => battery.update(dt));
    expect(battery.light).toBeGreaterThan(0.95);
  });

  it('shows what you carry only while the key is held', () => {
    const f = room();
    const shown = [];
    f.bus.on('inventory:shown', (e) => shown.push(e.shown));
    f.held.add('inventory');
    f.go(0.3);
    f.held.delete('inventory');
    f.go(0.3);
    expect(shown).toEqual([true, false]);
    expect(f.said).toEqual(['Empty pockets.']);
  });
});

describe('Hiding', () => {
  const inside = () => {
    const f = room();
    expect(f.lookAt(0, 1.4, 1.5)).toBe('hide wardrobe');
    f.press('use');
    return f;
  };

  it('carries you in smoothly, and only then counts as hidden', () => {
    const f = inside();
    const before = { ...f.camera.position };
    let last = before;
    let longest = 0;
    run(2, 60, () => {
      f.go(1 / 60);
      const now = { ...f.camera.position };
      longest = Math.max(longest, Math.hypot(now.x - last.x, now.y - last.y, now.z - last.z));
      last = now;
    });
    expect(longest * 60).toBeLessThan(6); // metres a second
    expect(last.z).toBeCloseTo(1.5, 1);
    expect(f.of('player:hidden')).toHaveLength(1);
    expect(f.of('player:hidden')[0]).toMatchObject({ hidden: true, spot: { id: 'wardrobe', kind: 'wardrobe', front: { x: 0, z: 0.7 } } });
    expect(f.hiding.spot.id).toBe('wardrobe');
    expect(f.leaves[0].object.rotation.y).toBeCloseTo(0);
  });

  it('is heard, but not from far', () => {
    const f = inside();
    f.go(2);
    const loudest = Math.max(...f.of('noise:made').map((n) => n.noise));
    expect(loudest).toBeGreaterThan(0);
    expect(loudest).toBeLessThan(config.noise.walk);
  });

  it('lets you look round a little, and no further', () => {
    const f = inside();
    f.go(2);
    f.player.input.takeLook = () => ({ x: -400, y: 300 });
    f.go(1);
    expect(f.player.yaw).toBeCloseTo(degrees(50));
    expect(f.player.pitch).toBeCloseTo(-degrees(20));
  });

  it('a fresh step or either key gets you out in front of it, standing', () => {
    for (const out of ['step', 'use', 'undo']) {
      const f = inside();
      f.steer.z = 1; // still held from walking up to it
      f.go(2);
      expect(f.hiding.spot).not.toBeNull();
      f.steer.z = 0;
      f.go(0.1);
      if (out === 'step') f.steer.z = 1;
      else f.press(out);
      f.go(0.1);
      f.steer.z = 0;
      f.go(2);
      expect(f.hiding.spot).toBeNull();
      expect(f.of('player:hidden').at(-1).hidden).toBe(false);
      expect(f.camera.position.z).toBeCloseTo(0.7, 1);
      expect(f.camera.position.y).toBeCloseTo(config.body.standEyes, 1);
      f.player.yaw = 0;
      f.steer.z = 1; // and the legs are yours again
      f.go(1);
      expect(f.camera.position.z).toBeLessThan(0.2);
    }
  });

  it('being caught tears the doors open, and nothing can be used until it starts over', () => {
    const f = inside();
    f.go(2);
    f.bus.emit('mimic:caught', { position: { x: 0, y: 0, z: -3 }, seconds: 1, window: null, spot: null });
    expect(f.hiding.spot).toBeNull();
    expect(f.of('player:hidden').at(-1).hidden).toBe(false);
    f.go(0.5);
    expect(Math.abs(f.leaves[0].object.rotation.y)).toBeGreaterThan(degrees(interactionConfig.hiding.leaves));
    expect(f.interactor.focus).toBeNull();
    f.hiding.reset();
    f.bus.emit('mimic:wake', { boldness: 0 });
    f.bus.emit('player:guide', { path: [{ x: 0, y: null, z: 0, yaw: 0, pitch: 0, seconds: 0 }] });
    f.go(0.1);
    expect(f.leaves[0].object.rotation.y).toBeCloseTo(0);
    expect(f.lookAt(0, 1.4, 1.5)).toBe('hide wardrobe');
  });

  it('getting in puts a note back first', () => {
    const f = room();
    f.lookAt(0, 0.8, -1.4);
    f.press('use');
    f.bus.emit('player:guide', { path: [{ x: 0, y: 1, z: 0, yaw: 0, pitch: 0, seconds: 0.2 }], stay: { yaw: 1, pitch: 1 }, stance: 'stand' });
    expect(f.notes.reading).toBeNull();
  });
});

describe('what it takes to get away', () => {
  it('stays where it is until the night', () => {
    const bus = new EventBus();
    const things = new Map();
    const [said, taken] = [[], []];
    bus.on('use:offer', ({ thing }) => things.set(thing.id, thing));
    bus.on('use:say', ({ text }) => said.push(text));
    bus.on('item:taken', ({ kind }) => taken.push(kind));
    new Items(bus, itemsConfig);
    bus.emit('world:ready', { props: { loose: [{ id: 'gate-key', kind: 'gateKey', object: piece(), at: { x: 0, y: 1, z: 0 }, inside: null }], pockets: [] } });
    bus.emit('story:chapter', { chapter: 'evening' });
    things.get('gate-key').tap();
    expect(taken).toEqual([]);
    expect(said).toEqual([itemsConfig.kinds.gateKey.evening]);
    bus.emit('story:chapter', { chapter: 'night' });
    things.get('gate-key').tap();
    expect(taken).toEqual(['gateKey']);
  });

  it('has a line for the evening in every case', () => {
    for (const kind of storyConfig.needs.kinds) expect(itemsConfig.kinds[kind].evening, kind).toBeTruthy();
  });
});
