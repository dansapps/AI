// stranger.test.js
// @version 0.9.0
// Somebody in the trees in the evening: where she stands, and when she is gone.

import { describe, expect, it } from 'vitest';
import { turnBetween, yawTo } from '../src/ai/Mover.js';
import story from '../src/config/story.json';
import { EventBus } from '../src/core/EventBus.js';
import { createRandom, degrees } from '../src/core/math.js';
import { Stranger } from '../src/story/Stranger.js';
import { Colliders } from '../src/world/Colliders.js';
import { realForest } from './forest.js';

const config = story.evening.stranger;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// A flat forest with a yard in the middle.
function setUp(seed = 1, { wall = false, signs = [] } = {}) {
  const colliders = new Colliders(49);
  const random = createRandom(seed);
  for (let i = 0; i < 260; i++) {
    const [x, z] = [random.range(-45, 45), random.range(-45, 45)];
    if (Math.hypot(x, z) > 6) colliders.addPost(x, z, 0.3);
  }
  if (wall) colliders.addBox({ x: 0, z: -2, halfX: 30, halfZ: 0.2, top: 4 });
  const bus = new EventBus();
  const heard = [];
  const lids = [];
  let last = null;
  let gone = 0;
  const stranger = new Stranger(bus, config, { play: (name) => heard.push(name) }, seed);
  stranger.onGone = () => gone++;
  bus.on('mimic:moved', (state) => (last = state));
  bus.on('screen:effect', (effect) => lids.push(effect.lids));
  bus.emit('world:ready', { terrain: { heightAt: () => 0, groundAt: () => 0 }, colliders, cabin: { contains: (x, z) => Math.abs(x) < 3 && Math.abs(z - 9) < 3 }, signs });
  const player = { position: { x: 0, y: 0, z: 0 }, eye: { x: 0, y: 1.66, z: 0 }, yaw: 0, pitch: 0 };
  const run = (seconds, before = () => {}) => {
    for (let t = 0; t < seconds; t += 1 / 30) {
      before();
      Object.assign(player.eye, { x: player.position.x, z: player.position.z });
      bus.emit('player:moved', player);
      stranger.update(1 / 30);
    }
  };
  const face = (at) => (player.yaw = yawTo(player.position, at));
  return { bus, colliders, heard, lids, player, run, face, stranger, state: () => last, gone: () => gone };
}

describe('somebody in the trees', () => {
  it('stays away until she is expected', () => {
    const { run, stranger, state } = setUp();
    run(5);
    expect(stranger.at).toBe(null);
    expect(state()).toBe(null);
  });

  it('stands in plain sight, but only where the player is not looking', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const { colliders, player, run, stranger, state } = setUp(seed);
      stranger.expect();
      run(0.1);
      const { at } = stranger;
      expect(at, `forest ${seed}`).not.toBe(null);
      expect(flat(at, player.position)).toBeGreaterThanOrEqual(config.away[0]);
      expect(flat(at, player.position)).toBeLessThanOrEqual(config.away[1]);
      expect(Math.abs(turnBetween(player.yaw, yawTo(player.eye, at)))).toBeGreaterThan(degrees(config.view.across));
      expect(colliders.firstHit(player.eye, { x: at.x, y: 1.2, z: at.z })).toBe(1);
      expect(colliders.fits(at.x, at.z, 0.3, 1.8)).toBe(true);
      expect(state()).toMatchObject({ active: true, form: 'hiker', unfold: 0, watched: false });
    }
  });

  it('never moves while the player looks, and is gone once they look away', () => {
    const { heard, run, face, player, stranger, state, gone } = setUp(3);
    stranger.expect();
    run(0.1);
    const spot = { ...stranger.at };
    face(spot);
    run(2);
    expect(stranger.at).toMatchObject(spot);
    expect(stranger.seen).toBe(true);
    expect(state().watched).toBe(true);
    const { yaw } = stranger;
    run(1);
    expect(stranger.yaw).toBe(yaw);
    expect(gone()).toBe(0);
    player.yaw += Math.PI;
    run(1);
    expect(stranger.at).toBe(null);
    expect(state().active).toBe(false);
    expect(gone()).toBe(1);
    face(spot);
    run(30);
    expect(stranger.at).toBe(null);
    expect(gone()).toBe(1);
    expect(heard).toEqual([]);
  });

  it('cracks a twig until somebody turns round', () => {
    const { heard, run, stranger } = setUp(4);
    stranger.expect();
    run(config.twig.first + 0.5);
    expect(heard).toEqual(['twig']);
    run(config.twig.every[1] + 0.5);
    expect(heard.length).toBeGreaterThanOrEqual(2);
    expect(stranger.seen).toBe(false);
  });

  it('goes elsewhere when nobody could see her, without a word to the story', () => {
    const { colliders, run, player, stranger, gone } = setUp(5);
    stranger.expect();
    run(0.1);
    const spot = { ...stranger.at };
    colliders.addBox({ x: spot.x / 2, z: spot.z / 2, halfX: 4, halfZ: 4, top: 4 });
    player.yaw = yawTo(player.position, spot);
    run(config.tryAgain * 2);
    expect(gone()).toBe(0);
    expect(stranger.at && flat(stranger.at, spot) < 0.5).toBeFalsy();
  });

  it('takes a place where the player will look next', () => {
    let ahead = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { player, run, stranger } = setUp(seed);
      player.pitch = degrees(-50); // at work on the block, straight ahead is just out of the picture
      stranger.expect();
      run(6);
      if (Math.abs(turnBetween(player.yaw, yawTo(player.eye, stranger.at))) < degrees(35)) ahead++;
    }
    expect(ahead).toBeGreaterThan(16);
  });

  it('does not hide behind a signpost', () => {
    const signs = Array.from({ length: 10 }, (_, i) => ({ x: Math.sin(i * 0.628) * 5, z: Math.cos(i * 0.628) * 5 }));
    for (let seed = 1; seed <= 20; seed++) {
      const { player, run, stranger } = setUp(seed, { signs });
      stranger.expect();
      run(2);
      if (!stranger.at) continue;
      const way = yawTo(player.eye, stranger.at);
      for (const sign of signs) {
        const aside = Math.abs(turnBetween(way, yawTo(player.eye, sign)));
        if (aside < Math.PI / 2) expect(Math.sin(aside) * 5).toBeGreaterThan(config.signs - 0.01);
      }
    }
  });

  it('is gone in the blink of an eye when they come closer', () => {
    const { lids, run, face, player, stranger, gone } = setUp(6);
    stranger.expect();
    run(0.1);
    const spot = { ...stranger.at };
    const from = flat(spot, player.position);
    let walked = 0;
    let nearest = from;
    run(8, () => {
      face(spot);
      if (!stranger.at) return;
      nearest = flat(spot, player.position);
      walked += 1.6 / 30;
      Object.assign(player.position, { x: (spot.x * walked) / from, z: (spot.z * walked) / from });
    });
    expect(gone()).toBe(1);
    expect(nearest).toBeGreaterThan(config.blink.within - 1);
    expect(Math.max(...lids)).toBe(1);
    expect(lids.at(-1)).toBeCloseTo(0);
  });

  it('finds a place in the real forest from wherever the wood is worked', async () => {
    const world = await realForest();
    const { frame } = world.cabin;
    for (const [x, z, towards] of [[2.3, 6.9, [3.55, 7.7]], [4.2, 9.2, [4.75, 7.95]], [-0.5, 4.6, [-0.5, 1]]]) {
      const bus = new EventBus();
      let found = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const stranger = new Stranger(bus, config, null, seed);
        bus.emit('world:ready', world);
        const position = { ...frame.toWorld(x, z), y: 0 };
        position.y = world.terrain.heightAt(position.x, position.z);
        bus.emit('player:moved', { position, eye: { ...position, y: position.y + 1.66 }, yaw: yawTo(position, frame.toWorld(...towards)), pitch: -0.5 });
        stranger.expect();
        stranger.update(1 / 30);
        if (stranger.at) found++;
      }
      expect(found).toBeGreaterThan(17);
    }
  });

  it('is seen by most players who only do their work', async () => {
    const world = await realForest();
    const { cabin: { frame, openings }, terrain } = world;
    const at = (x, z) => frame.toWorld(x, z);
    const [block, door] = [at(3.55, 7.7), openings.find(({ kind }) => kind === 'door')];
    const yard = { block: { x: 3.55, foot: 0, z: 7.7 }, inYard: (x, y, z) => ({ ...at(x, z), y }) };
    let seen = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const random = createRandom(seed);
      const bus = new EventBus();
      const stranger = new Stranger(bus, config, null, seed);
      let gone = false;
      stranger.onGone = () => (gone = true);
      bus.emit('world:ready', { ...world, yard });
      const turn = random.range(0, Math.PI * 2);
      const here = { x: block.x + Math.sin(turn) * 1.4, z: block.z + Math.cos(turn) * 1.4 };
      // look: [where to, degrees down]
      const act = (seconds, look, down, speed = 0) => {
        for (let t = 0; t < seconds && !gone; t += 1 / 30) {
          const away = flat(here, look);
          if (speed && away > 0.5) Object.assign(here, { x: here.x + ((look.x - here.x) / away) * speed / 30, z: here.z + ((look.z - here.z) / away) * speed / 30 });
          const y = terrain.heightAt(here.x, here.z);
          bus.emit('player:moved', { position: { ...here, y }, eye: { ...here, y: y + 1.66 }, yaw: yawTo(here, look) + degrees(Math.sin(t * 2 + seed) * 6), pitch: degrees(-down) });
          stranger.update(1 / 30);
        }
      };
      stranger.expect();
      for (let i = 0; i < 4; i++) { // splitting: down at the block, a glance up in between
        act(4, block, 45);
        act(1.2, block, 8);
      }
      for (let trip = 0; trip < 3; trip++) { // carrying: along the ground, then up to the door and back
        for (let i = 0; i < 4; i++) act(1.5, { x: block.x + random.range(-2, 2), z: block.z + random.range(-2, 2) }, 40, 0.8);
        bus.emit('wood:carried', { carried: 4 });
        act(7, door, 5, 1.6);
        bus.emit('wood:carried', { carried: 0 });
        act(7, block, 5, 1.6);
      }
      if (gone) seen++;
    }
    expect(seen).toBeGreaterThanOrEqual(16);
  });

  it('is gone at once when the evening ends', () => {
    const { run, stranger, state, gone } = setUp(7);
    stranger.expect();
    run(0.1);
    stranger.stop();
    expect(state().active).toBe(false);
    run(10);
    expect(stranger.at).toBe(null);
    expect(gone()).toBe(0);
  });
});
