// places-west.test.js
// @version 0.9.0
// The fire lookout and the hollow log, without drawing: that people and both
// bodies of the mimic get where they should and nowhere else, and what happens
// to whoever hides there.
import { describe, expect, it } from 'vitest';
import itemsConfig from '../src/config/items.json';
import config from '../src/config/mimic.json';
import playerConfig from '../src/config/player.json';
import { realForest } from './forest.js';
import { createHunt } from './hunt.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const { radius, standHeight, crouchHeight } = playerConfig.body;

const visit = async () => {
  const ready = await realForest();
  const place = (id) => ready.places.find((p) => p.id === id);
  return { ...ready, lookout: place('lookout'), log: place('log') };
};

// Everywhere a body this tall gets to on foot from `start`, at most `far` metres
// from the middle of a place, in the place's own directions.
function wander({ colliders, terrain }, { frame }, start, height, far) {
  const step = 0.1;
  const spots = new Map();
  const add = (i, j, before) => {
    const key = `${i},${j}`;
    const [x, z] = [start[0] + i * step, start[1] + j * step];
    if (spots.has(key) || Math.hypot(x, z) > far) return null;
    const at = frame.toWorld(x, z);
    if (Math.hypot(at.x, at.z) > colliders.boundsRadius - radius || !colliders.fits(at.x, at.z, radius, height)) return null;
    const spot = { i, j, x, z, up: terrain.heightAt(at.x, at.z), climbed: 0 };
    spot.climbed = before ? Math.abs(spot.up - before.up) : 0;
    spots.set(key, spot);
    return spot;
  };
  const open = [add(0, 0, null)];
  while (open.length) {
    const spot = open.pop();
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = add(spot.i + di, spot.j + dj, spot);
      if (next) open.push(next);
      // Between two spots it had already been to there is a step as well.
      else {
        const there = spots.get(`${spot.i + di},${spot.j + dj}`);
        if (there) there.climbed = Math.max(there.climbed, Math.abs(there.up - spot.up));
      }
    }
  }
  return [...spots.values()];
}

describe('the fire lookout', () => {
  it('has one way up, and nobody gets under it or steps off its side', async () => {
    const world = await visit();
    const { lookout } = world;
    for (const height of [standHeight, crouchHeight]) {
      const spots = wander(world, lookout, [0, 10.6], height, 12.5);
      expect(Math.max(...spots.map(({ climbed }) => climbed))).toBeLessThan(0.16);
      const inside = spots.filter(({ x, z }) => Math.abs(x) < 1.5 && Math.abs(z) < 1.5);
      expect(inside.length).toBeGreaterThan(150);
      for (const { up } of inside) expect(up).toBeCloseTo(lookout.floor, 5);
      // And round the back of it people stand on the ground.
      const behind = spots.filter(({ x, z }) => z < -2.2 && Math.abs(x) < 1.5);
      expect(behind.length).toBeGreaterThan(20);
      for (const { up } of behind) expect(up).toBeLessThan(lookout.floor - 3);
    }
  }, 20000);

  it('lets both bodies of the mimic up the stair to the doorway, and down again', async () => {
    const { mimic } = await createHunt();
    const { lookout, terrain } = await visit();
    const { finder } = mimic;
    const doorway = lookout.openings.find(({ kind }) => kind === 'doorway');
    const trail = terrain.loop.reduce((a, b) => (flat(a, lookout.frame) < flat(b, lookout.frame) ? a : b));
    for (const body of ['hiker', 'true']) {
      const stand = finder.nearest(doorway.outX, doorway.outZ, body);
      expect(flat(stand, { x: doorway.outX, z: doorway.outZ })).toBeLessThan(config.window.near);
      expect(terrain.heightAt(stand.x, stand.z)).toBeCloseTo(lookout.floor, 5);
      for (const [from, to] of [[trail, stand], [stand, trail]]) {
        const path = finder.find(from, to, body);
        expect(path).not.toBeNull();
        expect(flat(path.at(-1), to)).toBeLessThan(0.1);
      }
      // It has room everywhere on the deck, the stair and before them.
      for (let z = 2.6; z < 10.5; z += 0.25) {
        const at = lookout.frame.toWorld(0, z);
        expect(finder.canStand(at.x, at.z, body), `${body} at ${z}`).toBe(true);
      }
    }
  });

  it('takes the player up on foot, and down again', async () => {
    const { bus, player, run, hold, lookAt, world } = await createHunt({ at: { x: -32.6, z: -9.2, yaw: 90 } });
    bus.emit('mimic:sleep');
    const { frame, floor } = world.places.find(({ id }) => id === 'lookout');
    const until = (x, z) => {
      const to = frame.toWorld(x, z);
      lookAt(to);
      hold('forward');
      run(25, () => lookAt(to), () => flat(player.body.position, to) < 0.25);
      hold();
      run(0.8);
      return flat(player.body.position, to);
    };
    expect(until(0, 0.2)).toBeLessThan(0.7);
    expect(player.state.indoors).toBe(false); // as far as the cabin and its fire are concerned
    expect(player.groundY).toBeCloseTo(floor, 2);
    expect(until(0, 10.6)).toBeLessThan(0.7);
    expect(player.groundY).toBeLessThan(floor - 3.8);
  });

  it('holds the gate key and a page from the logbook, in reach', async () => {
    const { props, lookout, terrain } = await visit();
    const { gateKey } = itemsConfig.kinds;
    expect(gateKey).toBeDefined();
    const key = itemsConfig.loose.find(({ kind }) => kind === 'gateKey');
    const note = itemsConfig.notes.find(({ place }) => place === 'lookout');
    for (const { place, at: [x, y, z] } of [key, note]) {
      expect(place).toBe('lookout');
      expect(y).toBeGreaterThan(0.5);
      expect(y).toBeLessThan(1.7);
      const { frame } = lookout;
      const there = frame.toWorld(x, z);
      expect(terrain.heightAt(there.x, there.z)).toBeCloseTo(lookout.floor, 5);
    }
    expect(props).toBeDefined();
  });
});

describe('hiding at either place', () => {
  // It stands close by and hunts the player, who gets into the hiding place.
  // saw: it watches them do it. Else it only guesses.
  const hide = async (id, { seed, saw }) => {
    const hunt = await createHunt({ seed, boldness: 1 });
    const { bus, mimic, player, things, run, log, world } = hunt;
    const spot = world.hidingSpots.find((s) => s.id === id);
    const { stand } = mimic.approach(spot);
    const place = world.places.find(({ hidingSpots }) => hidingSpots?.includes(spot));
    const from = place.frame.toWorld(0, id === 'log' ? 9.5 : 10.8);
    const at = mimic.finder.nearest(from.x, from.z, 'true');
    mimic.disguise.reset('true');
    mimic.mover.body = 'true';
    mimic.mover.place(at.x, at.z, 0);
    mimic.spare = 0;
    mimic.machine.go('hunt');
    Object.assign(player.body.position, { x: spot.front.x, z: spot.front.z });
    run(0.1);
    let grip = null;
    let hidden = 0;
    bus.on('mimic:caught', (e) => (grip = e));
    things.get(`hide ${id}`).tap();
    // Seen for as long as it takes to crawl in, or not at all.
    run(3, () => {
      if (mimic.hidden) hidden++;
      Object.assign(mimic.senses, saw && !mimic.hidden ? { awareness: 1, sinceSeen: 0 } : saw ? {} : { awareness: 0, sinceSeen: 9 });
      if (!saw) mimic.known = { ...from };
    }, () => hidden > 2);
    expect(mimic.hidden).toBe(spot);
    expect(!!mimic.sawHide).toBe(saw);
    const eye = { ...player.state.eye };
    run(60);
    return { hunt, spot, stand, eye, grip, caught: log.caught !== null };
  };

  for (const id of ['lookout-desk', 'log']) {
    it(`${id}: the mimic gets to the front of it, and the player can look out`, async () => {
      const { mimic } = await createHunt();
      const { hidingSpots, places, colliders } = await visit();
      const spot = hidingSpots.find((s) => s.id === id);
      const { stand, opening } = mimic.approach(spot);
      expect(mimic.finder.canStand(stand.x, stand.z, 'true')).toBe(true);
      expect(opening?.kind ?? null).toBe(id === 'log' ? null : 'doorway');
      // From in there you see whatever stands in front of it, at least up to its knees.
      const place = places.find(({ hidingSpots: own }) => own?.includes(spot));
      expect(colliders.firstHit(spot.inside, { x: stand.x, y: place.floor + 0.7, z: stand.z }, spot.solid)).toBe(1);
    });

    it(`${id}: whoever it saw hide is dragged out, and others are often missed`, async () => {
      let [saw, missed] = [0, 0];
      for (let seed = 1; seed <= 8; seed++) {
        const seen = await hide(id, { seed, saw: true });
        if (seen.caught) {
          saw++;
          expect(seen.grip.spot.id).toBe(id);
          expect(!!seen.grip.window).toBe(id !== 'log');
          expect(flat(seen.grip.position, seen.stand)).toBeLessThan(1);
        }
        if (!(await hide(id, { seed, saw: false })).caught) missed++;
      }
      expect(saw).toBeGreaterThanOrEqual(6);
      expect(missed).toBeGreaterThanOrEqual(4);
    }, 20000);
  }
});
