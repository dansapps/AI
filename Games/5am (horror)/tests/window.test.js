// window.test.js
// @version 0.11.0
// The mimic at the windows of the cabin, what being caught looks like, and the
// sounds that go with both.
import { describe, expect, it } from 'vitest';
import audioConfig from '../src/config/audio.json';
import config from '../src/config/mimic.json';
import { EventBus } from '../src/core/EventBus.js';
import { ReachSounds } from '../src/audio/ReachSounds.js';
import { createHunt } from './hunt.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// It has seen the player in the dark cabin and stands at a window. at: where the
// player is, in the cabin's own metres.
async function siege({ seed = 1, window = 0, at, boldness = 1 }) {
  const hunt = await createHunt({ seed, boldness, at: 'cabin' });
  const { mimic, player, world, run } = hunt;
  const opening = mimic.windows[window];
  const stand = mimic.finder.nearest(opening.outX, opening.outZ, 'true');
  mimic.disguise.reset('true');
  mimic.mover.body = 'true';
  mimic.mover.place(stand.x, stand.z, 0);
  hunt.put = (x, z) => Object.assign(player.body.position, world.cabin.frame.toWorld(x, z));
  hunt.put(...at);
  run(0.1);
  mimic.known = { ...player.state.position };
  mimic.knownFor = 0;
  mimic.machine.go('hunt');
  hunt.opening = opening;
  return hunt;
}

// How well the camera looks at a point: 1 is dead centre.
const aim = ({ position, rotation: { x, y } }, to) => {
  const look = [-Math.sin(y) * Math.cos(x), Math.sin(x), -Math.cos(y) * Math.cos(x)];
  const way = [to.x - position.x, to.y - position.y, to.z - position.z];
  return look.reduce((sum, v, i) => sum + v * way[i], 0) / Math.hypot(...way);
};

describe('at a window of the cabin', () => {
  it('shows its face first, long enough to be seen, and then takes whoever stays where it saw them', async () => {
    for (let seed = 1; seed <= 6; seed++) {
      const { mimic, run, log, opening } = await siege({ seed, window: seed % 3, at: [[-2.3, 1], [0.4, -0.9], [1.5, -0.3]][seed % 3] });
      let looked = 0;
      let reached = 0;
      run(20, () => {
        if (mimic.window && !mimic.window.reaching) looked += 1 / 30;
        if (mimic.window?.reaching) reached += 1 / 30;
      });
      expect(log.caught).not.toBeNull();
      expect(mimic.window.opening).toBe(opening);
      expect(looked).toBeGreaterThan(2); // bending down alone takes 1.4 s
      expect(reached).toBeGreaterThan(config.window.arm - 0.1);
    }
  }, 20000);

  it('sees nothing in the room while its arm is in, and misses whoever sneaks aside, not whoever walks', async () => {
    // Whether it hits is luck each time, so this needs enough nights to tell sneaking from walking.
    const NIGHTS = 30;
    const missed = { sneaking: 0, walking: 0 };
    for (const way of ['sneaking', 'walking']) {
      for (let seed = 1; seed <= NIGHTS; seed++) {
        const { mimic, player, world, run, log, crouch, hold, lookAt } = await siege({ seed, at: [-2.2, 1.2] });
        crouch(way === 'sneaking');
        run(8, () => {}, () => mimic.window?.reaching);
        const to = world.cabin.frame.toWorld(-0.2, 1.9);
        let done = false;
        run(8, () => {
          if (!mimic.window?.reaching) return (done = true);
          if (mimic.window.time > 0.1) expect(mimic.senses.exposure).toBe(0);
          lookAt(to);
          hold(...(flat(player.body.position, to) > 0.3 ? ['forward'] : []));
        }, () => done || log.caught !== null);
        if (log.caught === null) missed[way]++;
      }
    }
    expect(missed.sneaking).toBeGreaterThanOrEqual(NIGHTS * 0.55);
    expect(missed.walking).toBeLessThanOrEqual(NIGHTS * 0.3);
  }, 30000);

  it('puts its hand where it hears a step', async () => {
    const { bus, mimic, world, run } = await siege({ seed: 2, at: [-2.6, -1.6] });
    run(40, () => {}, () => mimic.window?.reaching && mimic.window.opening === mimic.windows[0]);
    expect(mimic.window.reaching).toBe(true);
    const at = world.cabin.frame.toWorld(-1.8, 1.4);
    bus.emit('noise:made', { position: { ...at, y: 0.5 }, noise: 9, source: 'bottle' });
    let nearest = Infinity;
    run(2, () => mimic.window?.hand && (nearest = Math.min(nearest, flat(mimic.window.hand, at))));
    expect(nearest).toBeLessThan(0.5);
  });

  it('gets at nobody by the hearth or in the middle of the room, and never comes in', async () => {
    for (const at of [[-2.6, -1.5], [0.3, 0.3]]) {
      for (let seed = 1; seed <= 4; seed++) {
        const { mimic, world, run, log } = await siege({ seed, window: seed % 3, at, boldness: 3 });
        run(60, () => expect(world.cabin.contains(mimic.position.x, mimic.position.z)).toBe(false));
        expect(log.caught).toBeNull();
      }
    }
  });

  it('does not look in over the walls', async () => {
    const { mimic, player, world, run } = await siege({ at: [0.3, 0.3] });
    run(0.2);
    const { eye } = player.state;
    for (const [x, z] of [[-1, 4.2], [2.2, -4.2], [-5.4, -1.5], [5, 1.8]]) {
      const from = world.cabin.frame.toWorld(x, z);
      expect(mimic.senses.free({ ...from, y: world.terrain.heightAt(from.x, from.z) + config.body.true.eyes }, eye), `from ${x}, ${z}`).toBe(false);
    }
    for (const { x, z, low, high } of mimic.windows) expect(mimic.senses.free({ x, y: (low + high) / 2, z }, eye)).toBe(true);
  });
});

describe('being caught', () => {
  it('turns the view to its face and lifts it up there, and the next guide lets go', async () => {
    const { bus, camera, mimic, player, run, log, hold } = await createHunt({ seed: 3, boldness: 3 });
    // Close by and sure of itself, so that it does not matter how the forest grows.
    const near = mimic.finder.nearest(player.state.position.x + 9, player.state.position.z + 4, 'true');
    mimic.mover.place(near.x, near.z, 0);
    mimic.known = { ...player.state.position };
    mimic.knownFor = 0;
    mimic.machine.go('hunt');
    run(60);
    expect(log.caught).not.toBeNull();
    const before = camera.position.y;
    run(config.hunt.catchSeconds + 0.2, () => {}, () => false);
    const { face } = config.caught;
    const away = flat(camera.position, mimic.position);
    const its = {
      x: mimic.position.x + ((camera.position.x - mimic.position.x) / away) * face.ahead,
      y: mimic.position.y + face.height,
      z: mimic.position.z + ((camera.position.z - mimic.position.z) / away) * face.ahead,
    };
    expect(aim(camera, its)).toBeGreaterThan(0.98);
    expect(camera.position.y).toBeGreaterThan(before + 0.5);
    expect(away - face.ahead).toBeLessThan(0.9);
    // It has them until somebody says otherwise.
    const held = { ...camera.position };
    hold('forward');
    run(1, () => {}, () => false);
    expect(flat(camera.position, held)).toBeLessThan(0.05);
    bus.emit('mimic:sleep');
    bus.emit('player:guide', { path: [{ x: 4, z: 27.5, yaw: 0, pitch: 0, seconds: 0 }] });
    run(1, () => {}, () => false);
    expect(player.state.speed).toBeGreaterThan(1);
  });

  it('pulls the player out of hiding and in front of the window it reached in through', async () => {
    // With the player hidden in the cabin. Now and then it does not find them.
    const besiege = async (id, seed) => {
      const hunt = await siege({ seed, window: 0, at: [-2.35, 1.2] });
      const { bus, mimic, player, things, world, run } = hunt;
      const spot = world.hidingSpots.find((s) => s.id === id);
      run(4, () => {}, () => mimic.window && mimic.senses.tracks);
      Object.assign(player.body.position, { x: spot.front.x, z: spot.front.z });
      run(0.2);
      things.get(`hide ${id}`).tap();
      bus.on('mimic:caught', (e) => (hunt.grip = e));
      run(60);
      return hunt;
    };
    for (const id of ['wardrobe', 'bed']) {
      let hunt;
      for (let seed = 1; !hunt?.log.caught && seed <= 5; seed++) hunt = await besiege(id, seed);
      const { camera, mimic, world, run, log, grip } = hunt;
      expect(log.caught, id).not.toBeNull();
      expect(grip.spot.id).toBe(id);
      expect(mimic.hidden).toBeNull();
      run(config.hunt.catchSeconds + 0.2, () => {}, () => false);
      expect(world.cabin.contains(camera.position.x, camera.position.z)).toBe(true);
      expect(flat(camera.position, grip.window)).toBeCloseTo(config.caught.before[1], 1);
      expect(aim(camera, grip.window)).toBeGreaterThan(0.98);
    }
  });
});

describe('the sounds of it', () => {
  const { sounds, mimicReach } = audioConfig;
  const setUp = () => {
    const bus = new EventBus();
    const played = [];
    const reach = new ReachSounds(bus, { play: (name, options) => played.push({ name, ...options }) }, mimicReach);
    const at = { x: 1, y: 2, z: 3 };
    const go = (seconds, state) => {
      played.length = 0;
      for (let t = 0; t < seconds; t += 1 / 60) {
        bus.emit('mimic:moved', { active: true, act: 'listen', window: at, lookAt: { x: 0, y: 1, z: 0 }, ...state });
        reach.update(1 / 60);
      }
      return played.map(({ name }) => name);
    };
    return { bus, played, go };
  };

  it('uses only sounds that exist', () => {
    const { breath, hand, lean, wood, grab } = mimicReach;
    for (const [name] of [breath, hand, ...lean, ...wood, ...grab]) expect(sounds[name], name).toBeDefined();
  });

  it('breathes at the window, leans in with a creak, feels about, and is quiet elsewhere', () => {
    const { go } = setUp();
    const breaths = go(10);
    expect(new Set(breaths)).toEqual(new Set(['mimic-wet']));
    expect(breaths.length).toBeGreaterThan(3);
    const arm = go(5, { act: 'reach' });
    expect(arm.slice(0, 2)).toEqual(['board-creak', 'mimic-strain']);
    expect(arm.filter((name) => name === 'crawl').length).toBeGreaterThan(3);
    expect(go(5, { window: null })).toEqual([]);
    expect(go(5, { active: false })).toEqual([]);
  });

  it('tears the wardrobe open, but not the bed', () => {
    const { bus, played } = setUp();
    const caught = (kind) => {
      played.length = 0;
      bus.emit('mimic:caught', { position: { x: 0, y: 0, z: 0 }, seconds: 2, window: null, spot: { kind, position: { x: 1, y: 1, z: 1 } } });
      return played.map(({ name }) => name);
    };
    expect(caught('wardrobe')).toContain('wardrobe-open');
    expect(caught('bed')).not.toContain('wardrobe-open');
    expect(caught('bed')).toContain('breath-in-hard');
  });
});
