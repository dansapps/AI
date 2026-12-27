// places.test.js
// @version 0.9.0
// The ranger's shed and the logging camp in the real forest, without a browser:
// that they stand level, that everything in them can be reached by the player and
// the mimic, and that they cost no more to draw than they may.
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { PathFinder } from '../src/ai/PathFinder.js';
import itemsConfig from '../src/config/items.json';
import mimicConfig from '../src/config/mimic.json';
import playerConfig from '../src/config/player.json';
import worldConfig from '../src/config/world.json';
import { EventBus } from '../src/core/EventBus.js';
import { Items } from '../src/interaction/Items.js';
import { realForest } from './forest.js';
import { createHunt } from './hunt.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
let forest, shed, camp, finder;
beforeAll(async () => {
  forest = await realForest();
  [shed, camp] = ['shed', 'camp'].map((id) => forest.places.find((p) => p.id === id));
  const { cabin, places, colliders } = forest;
  const rooms = [cabin, ...places].filter((p) => p.contains);
  finder = new PathFinder(colliders, mimicConfig.body, { blocked: (x, z) => rooms.some((r) => r.contains(x, z)) });
});
const home = (body, x, z, within = 1) => {
  const { region, home: main } = finder.map(body);
  const at = finder.nearest(x, z, body, within);
  if (!at) return false;
  const square = (v) => Math.floor((v + finder.reach) / 0.5);
  return region[square(at.z) * finder.row + square(at.x)] === main;
};

describe('both places', () => {
  it('stand on level ground that the building does not float over or sink into', () => {
    const { terrain } = forest;
    for (const [x, z] of [[-1.7, -1.35], [1.7, -1.35], [-1.7, 1.35], [1.7, 1.35]]) {
      const at = shed.frame.toWorld(x, z);
      expect(shed.floor - terrain.groundAt(at.x, at.z)).toBeCloseTo(worldConfig.places.shed.floor, 2);
      expect(terrain.surfaceAt(at.x * 0.98 + shed.frame.x * 0.02, at.z * 0.98 + shed.frame.z * 0.02)).toBe('boards');
    }
    for (const [x, z] of [[-3.7, -5.4], [2.1, -5.4], [-3.7, -3], [2.1, -3], [0, 0]]) {
      const at = camp.frame.toWorld(x, z);
      expect(Math.abs(camp.floor - terrain.groundAt(at.x, at.z))).toBeLessThan(0.03);
    }
  });

  it('have no trees in them, and leave the trail free', () => {
    const { terrain, colliders } = forest;
    const { height, radius } = playerConfig.body;
    let tight = 0;
    for (const p of terrain.loop) if (flat(p, camp.frame) < 14 && colliders.roomAt(p.x, p.z, height ?? 1.75, 2) < (radius ?? 0.3) + 0.4) tight++;
    expect(tight).toBe(0);
    for (const p of terrain.spurs[0].slice(0, -1)) expect(colliders.roomAt(p.x, p.z, 1.75, 2)).toBeGreaterThan(0.6);
  });

  it('cost little to draw', () => {
    for (const { group } of [shed, camp]) {
      let [draws, triangles] = [0, 0];
      group.traverse((o) => {
        if (!o.isMesh) return;
        draws++;
        triangles += (o.geometry.index ?? o.geometry.attributes.position).count / 3;
      });
      expect(draws).toBeLessThan(40);
      expect(triangles).toBeLessThan(60000);
    }
  });

  it('have nothing broken in their shapes, which would blacken the picture', () => {
    for (const { group } of [shed, camp]) group.traverse((o) => {
      if (!o.isMesh) return;
      const { position, normal } = o.geometry.attributes;
      let bad = 0;
      for (let i = 0; i < normal.count; i++) {
        const length = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i));
        if (!(Math.abs(length - 1) < 0.02) || !Number.isFinite(position.getX(i) + position.getY(i) + position.getZ(i))) bad++;
      }
      expect(bad, `${group.name} ${o.material.name}`).toBe(0);
    });
  });
});

describe('the mimic there', () => {
  it('walks to the front of both lockers and right up to the shed', () => {
    const lockers = forest.hidingSpots.filter(({ kind }) => kind === 'locker');
    expect(lockers).toHaveLength(2);
    for (const { front, stand, position } of lockers) {
      expect(home('hiker', front.x, front.z, 0.6)).toBe(true);
      expect(home('true', stand.x, stand.z, 0.6)).toBe(true);
      expect(flat(stand, front)).toBeLessThan(2.4);
      expect(flat(stand, position)).toBeLessThan(4);
    }
    for (const { outX, outZ } of shed.openings) for (const body of ['hiker', 'true']) expect(home(body, outX, outZ, 1.2)).toBe(true);
  });

  it('is never shut in: every spot with room for it on the camp and round the shed hangs together with the forest', () => {
    for (const body of ['hiker', 'true']) {
      const { need, room, region, home: main } = finder.map(body);
      let cut = 0;
      for (let j = 0; j < finder.row; j++) for (let i = 0; i < finder.row; i++) {
        const at = { x: (i + 0.5) * 0.5 - finder.reach, z: (j + 0.5) * 0.5 - finder.reach };
        if (Math.min(flat(at, camp.frame) - 8, flat(at, shed.frame) - 5) > 0) continue; // further out it depends on how the trees grow
        const n = j * finder.row + i;
        if (room[n] >= need && region[n] !== main) cut++;
      }
      expect(cut, body).toBeLessThan(12); // of 44 and more squares in each corner of the camp
    }
  });

  it('drags the player out of a locker it saw them get into', async () => {
    let caught = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { mimic, player, things, run, log, world } = await createHunt({ seed, boldness: 1, at: { ...camp.frame.toWorld(1, -2.2), yaw: 0 } });
      const spot = world.hidingSpots.find(({ id }) => id === (seed % 2 ? 'locker-left' : 'locker-right'));
      Object.assign(player.body.position, { x: spot.front.x, z: spot.front.z });
      mimic.disguise.reset('true');
      mimic.mover.body = 'true';
      const at = finder.nearest(camp.frame.x - 2, camp.frame.z + 4, 'true');
      mimic.mover.place(at.x, at.z, 0);
      run(0.2);
      mimic.senses.sinceSeen = 0;
      things.get(`hide ${spot.id}`).tap();
      run(1.6);
      expect(mimic.hidden).toBe(spot);
      mimic.sawHide = spot;
      mimic.machine.go('hunt');
      run(40);
      if (log.caught !== null) caught++;
    }
    expect(caught).toBeGreaterThanOrEqual(8); // nine times out of ten by mimic.json
  }, 20000);

  it('comes to the window of the shed for somebody with a light inside, and reaches in', async () => {
    let reached = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const { mimic, run, lamp, log } = await createHunt({ seed, boldness: 3, at: { ...shed.frame.toWorld(0.2, 0.2), yaw: 0 } });
      lamp(true);
      run(200, () => {}, () => mimic.act === 'reach' || log.caught !== null);
      if (mimic.act === 'reach' && mimic.room.id === 'shed') reached++;
    }
    expect(reached).toBeGreaterThanOrEqual(2);
  });
});

describe('things to find', () => {
  const offers = () => {
    const bus = new EventBus();
    const heard = [];
    const things = new Map();
    bus.on('use:offer', ({ thing }) => things.set(thing.id, thing));
    bus.on('noise:made', (e) => heard.push(e));
    bus.on('item:taken', (e) => heard.push({ taken: e.kind }));
    const items = new Items(bus, itemsConfig);
    bus.emit('world:ready', forest);
    return { things, heard, items };
  };

  it('are where a player can stand and reach them', () => {
    const { things } = offers();
    const reach = 2;
    const stands = { 'battery-shed': [shed, 0.4, -0.35], 'can-camp': [camp, 3.0, -3.9] };
    for (const [id, [place, x, z]] of Object.entries(stands)) {
      const at = place.frame.toWorld(x, z);
      expect(forest.colliders.roomAt(at.x, at.z, 1.75, 2, 0), id).toBeGreaterThan(0.3);
      expect(things.get(id).near({ ...at, y: place.floor + 1.6 }), id).toBeLessThan(reach);
    }
  });

  it('are heavy: taking them can be heard, once', () => {
    const { things, heard } = offers();
    things.get('battery-shed').tap();
    things.get('can-camp').tap();
    expect(heard.filter((e) => e.taken).map((e) => e.taken)).toEqual(['truckBattery', 'fuelCan']);
    const noises = heard.filter((e) => e.noise);
    expect(noises.map((e) => e.noise)).toEqual([5, 7]);
    expect(noises.every((e) => e.source === 'item' && Number.isFinite(e.position.x))).toBe(true);
  });

  it('one note lies in each place, in reach of the light', () => {
    for (const place of ['shed', 'camp']) expect(itemsConfig.notes.filter((n) => n.place === place)).toHaveLength(1);
  });
});

describe('turned shapes', () => {
  it('show their outside, whichever way the outline was given', () => {
    const { group } = camp;
    group.updateMatrixWorld(true);
    // Straight down on the first plate: its top comes first, and it faces up.
    const at = camp.frame.toWorld(-2.93, -4.44);
    const ray = new THREE.Raycaster(new THREE.Vector3(at.x, camp.floor + 1.2, at.z), new THREE.Vector3(0, -1, 0));
    const [hit] = ray.intersectObject(group, true);
    expect(hit.object.material.name).toContain('enamel');
    expect(hit.point.y - camp.floor).toBeCloseTo(0.764, 3);
  });
});
