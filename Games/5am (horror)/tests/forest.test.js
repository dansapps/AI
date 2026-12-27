// forest.test.js
// @version 0.11.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MimicVoice } from '../src/audio/MimicVoice.js';
import { changeTimes } from '../src/audio/MimicSounds.js';
import { Crickets } from '../src/audio/Crickets.js';
import { acrossForest, Outdoors } from '../src/audio/Outdoors.js';
import audio from '../src/config/audio.json';
import config from '../src/config/forest.json';
import voices from '../src/config/voices.json';
import worldConfig from '../src/config/world.json';
import { EventBus } from '../src/core/EventBus.js';
import { Hush } from '../src/events/Hush.js';
import { onScreen, ShiftingTrees } from '../src/events/ShiftingTrees.js';
import { TrickDirector } from '../src/events/TrickDirector.js';
import { followed, lamps, spotAround } from '../src/events/tricks.js';
import { Wind } from '../src/events/Wind.js';
import { Colliders } from '../src/world/Colliders.js';
import { Terrain } from '../src/world/Terrain.js';
import { flatGround, run } from './helpers.js';

const here = (more = {}) => ({ position: { x: 0, y: 0, z: 0 }, eye: { x: 0, y: 1.6, z: 0 }, yaw: 0, pitch: 0, gait: 'still', indoors: false, ...more });
const fakeAudio = () => ({ played: [], define() {}, play(name, options) { this.played.push({ name, ...options }); return { stop() { this.stopped = true; } }; } });

describe('sound across the forest', () => {
  it('gets duller and more echoing with distance, and duller again indoors', () => {
    const [near, far] = [3, 40].map((d) => acrossForest(d, 6, 0, audio.outdoors));
    expect(far.muffle).toBeLessThan(near.muffle / 2);
    expect(far.echo).toBeGreaterThan(near.echo);
    const inside = acrossForest(3, 6, 1, audio.outdoors);
    expect(inside.muffle).toBeLessThan(near.muffle / 4);
    expect(inside.gain).toBeLessThan(near.gain);
  });
});

// How much of an .mp3 is sound. Some places that files are copied through add
// a tag with notes in front.
const soundBytes = (path) => {
  const file = readFileSync(path);
  const tag = file.toString('latin1', 0, 3) === 'ID3' ? 10 + ((file[6] << 21) | (file[7] << 14) | (file[8] << 7) | file[9]) : 0;
  return file.length - tag;
};

describe('the voices', () => {
  const setUp = () => {
    const bus = new EventBus();
    const sound = fakeAudio();
    const voice = new MimicVoice(bus, sound, new Outdoors(bus, sound, audio.outdoors), voices);
    const spoken = [];
    bus.on('mimic:spoke', (e) => spoken.push(e));
    return { bus, sound, voice, spoken };
  };
  const position = { x: 20, y: 1.6, z: 0 };

  it('say when a call can be heard, and for how long', () => {
    const { bus, spoken } = setUp();
    bus.emit('mimic:call', { line: 'over-here', position, strength: 0.5 });
    expect(spoken).toEqual([{ line: 'over-here', position, seconds: voices.lines['over-here'].seconds, noise: 30 }]);
  });

  it('finish one line before the next, unless they are cut off', () => {
    const { bus, voice, sound } = setUp();
    bus.emit('mimic:call', { line: 'hello', position, strength: 1 });
    bus.emit('mimic:call', { line: 'wait-up', position, strength: 1 });
    expect(sound.played).toHaveLength(1);
    bus.emit('mimic:call', { line: null });
    bus.emit('mimic:call', { line: 'wait-up', position, strength: 1 });
    expect(sound.played).toHaveLength(2);
    voice.update(2);
    expect(voice.line).toBe(null);
  });

  it('never change the way a line is said, unless they are told to', () => {
    const { bus, sound, voice } = setUp();
    for (let i = 0; i < 3; i++) {
      bus.emit('mimic:call', { line: 'hello', position, strength: 1 });
      voice.update(5);
    }
    expect(new Set(sound.played.map((p) => JSON.stringify(p))).size).toBe(1);
    expect(sound.played[0].pitch).toBe(1);
    bus.emit('mimic:call', { line: 'hello', position, strength: 1, pitch: 0.8 }); // deeper, and so longer
    expect(sound.played.at(-1).pitch).toBe(0.8);
    voice.update(voices.lines.hello.seconds * 1.1);
    expect(voice.line).toBe('hello');
    voice.update(voices.lines.hello.seconds * 0.2);
    expect(voice.line).toBe(null);
  });

  it('refuse a line that does not exist', () => {
    const { bus } = setUp();
    expect(() => bus.emit('mimic:call', { line: 'helo', position })).toThrow(/voices.json/);
  });

  it('list the true length of every recording', () => {
    for (const [line, { seconds }] of Object.entries(voices.lines)) {
      const length = (soundBytes(`public/audio/voices/${line}.mp3`) * 8) / 80000; // recorded at 80 kbit/s
      expect(Math.abs(length - seconds), line).toBeLessThan(0.12);
    }
  });
});

describe('the change of form', () => {
  it('cracks faster and faster as it unfolds', () => {
    const times = changeTimes(9, 4, true);
    const gaps = times.slice(1).map((t, i) => t - times[i]);
    expect(gaps.at(-1)).toBeLessThan(gaps[0]);
    expect(times.at(-1)).toBeLessThan(4);
    expect(changeTimes(9, 4, false)[0]).toBeGreaterThanOrEqual(0);
  });
});

describe('silence', () => {
  it('falls while the mimic is near and lifts when it is gone', () => {
    const bus = new EventBus();
    const hush = new Hush(bus, config.hush);
    bus.emit('mimic:moved', { active: true, distance: 8 });
    run(4, 60, (dt) => hush.update(dt));
    expect(hush.amount).toBe(1);
    bus.emit('mimic:moved', { active: false, distance: 8 });
    run(8, 60, (dt) => hush.update(dt));
    expect(hush.amount).toBe(0);
  });

  it('stops the wind, and the trees with it', () => {
    const bus = new EventBus();
    const sway = { value: 1 };
    const wind = new Wind(bus, config.wind, sway);
    bus.emit('forest:hush', { amount: 1 });
    run(1, 60, (dt) => wind.update(dt));
    expect(sway.value).toBeLessThan(0.1);
  });

  it('stops the crickets around the mimic while others go on', () => {
    const bus = new EventBus();
    const played = [];
    const outdoors = { distanceTo: () => 5, play: (name, position) => played.push(position) };
    const crickets = new Crickets(bus, outdoors, { ...config.crickets, atOnce: 99, within: 99 }, audio.ambience.crickets);
    bus.emit('world:ready', { terrain: flatGround(), colliders: new Colliders(49) });
    expect(crickets.list.length).toBe(config.crickets.count);
    const step = (dt) => {
      bus.emit('player:moved', here());
      bus.emit('mimic:moved', { active: true, position: { x: 25, y: 0, z: 0 } });
      crickets.update(dt);
    };
    run(20, 30, step);
    expect(played.length).toBeGreaterThan(50);
    const near = config.crickets.mimicScares[0];
    expect(played.every((p) => Math.hypot(p.x - 25, p.z) > near)).toBe(true);
  });
});

describe('the director', () => {
  const tricks = Object.keys(config.director.tricks).map((name) => ({ name, begin: () => 2 }));
  const play = (seconds, { seed = 3, before = () => {} } = {}) => {
    const bus = new EventBus();
    const director = new TrickDirector(bus, config.director, tricks, seed);
    const seen = [];
    let time = 0;
    bus.on('forest:trick', ({ name }) => seen.push({ name, time }));
    bus.emit('player:moved', here());
    before(bus);
    run(seconds, 10, (dt) => {
      time += dt;
      director.update(dt);
    });
    return seen;
  };

  it('never repeats a trick at once and leaves uneven gaps', () => {
    const seen = play(3600);
    expect(seen.length).toBeGreaterThan(50);
    expect(seen.slice(1).every((t, i) => t.name !== seen[i].name)).toBe(true);
    const gaps = seen.slice(1).map((t, i) => t.time - seen[i].time);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(30);
    expect(new Set(seen.map((t) => t.name)).size).toBe(tricks.length);
  });

  it('keeps out of the way during a hunt and when the story says so', () => {
    expect(play(600, { before: (bus) => bus.emit('mimic:moved', { active: true, state: 'hunt' }) })).toHaveLength(0);
    expect(play(600, { before: (bus) => bus.emit('forest:tricks', { allowed: false }) })).toHaveLength(0);
  });
});

describe('steps that follow you', () => {
  const walk = (turnAfter = Infinity) => {
    const bus = new EventBus();
    const heard = [];
    const outdoors = { play: (name, position, { delay }) => heard.push({ ...position, delay }) };
    const trick = followed({ bus, outdoors, terrain: flatGround(), config });
    let z = 0;
    const player = () => here({ position: { x: 0, y: 0, z }, gait: 'walk', yaw: 0 });
    const stride = () => {
      z -= 0.75;
      bus.emit('player:moved', player());
      bus.emit('player:footstep', { position: { x: 0, y: 0, z }, foot: z % 1.5 ? 'left' : 'right', gait: 'walk' });
    };
    for (let i = 0; i < 8; i++) stride();
    expect(trick.ready(player())).toBe(true);
    trick.begin(player());
    for (let i = 0; i < 4; i++) {
      stride();
      trick.update(0.5, i >= turnAfter ? { ...player(), yaw: Math.PI } : player());
    }
    const during = heard.length;
    run(3, 30, (dt) => trick.update(dt, { ...player(), gait: 'still' }));
    return { heard, during, z };
  };

  it('match your steps from behind and take two more when you stop', () => {
    const { heard, during, z } = walk();
    expect(during).toBe(4);
    expect(heard).toHaveLength(4 + config.followed.after);
    expect(heard.every((p) => p.z > z + 5)).toBe(true); // you walk towards -z
  });

  it('are gone once you turn round', () => {
    expect(walk(1).heard).toHaveLength(2);
  });
});

describe('the lamps', () => {
  it('always end at their normal light', () => {
    for (const steps of config.lamps.patterns) expect(steps.at(-1)[0]).toBe(1);
    const bus = new EventBus();
    const trick = lamps({ bus, config, centre: { x: 0, z: 0 } });
    expect(trick.ready(here())).toBe(false); // nobody listens
    const levels = [];
    bus.on('lamps:power', ({ level }) => levels.push(level));
    expect(trick.ready(here())).toBe(true);
    const length = trick.begin();
    run(length, 60, (dt) => trick.update(dt));
    expect(levels.length).toBeGreaterThan(4);
    expect(levels.at(-1)).toBe(1);
  });
});

describe('trees that move', () => {
  const half = (50 * Math.PI) / 180;

  it('know what could be on screen', () => {
    const ahead = spotAround(here(), 10, 0);
    const behind = spotAround(here(), 10, 180);
    const edge = spotAround(here(), 10, 55);
    expect(onScreen(here(), ahead, 1, half)).toBe(true);
    expect(onScreen(here(), behind, 1, half)).toBe(false);
    expect(onScreen(here(), edge, 0.1, half)).toBe(false);
    expect(onScreen(here(), edge, 2, half)).toBe(true); // its branches reach in
    expect(onScreen(here({ yaw: Math.PI * 7 }), behind, 1, half)).toBe(true); // turned round many times
  });

  it('never move in view, block the trail or land on the player', () => {
    const bus = new EventBus();
    const terrain = new Terrain(worldConfig);
    const colliders = new Colliders(worldConfig.bounds.radius);
    const trees = new ShiftingTrees(bus, { fov: 70, aspect: 1.78 }, { ...config.shifting, every: [1, 2], closer: { ...config.shifting.closer, every: [1, 2] } });
    trees.plant({ scene: { add() {} }, terrain, colliders, cabin: null, materials: {}, config: worldConfig });
    expect(trees.trees.length).toBeGreaterThan(18);
    let player;
    let closest = Infinity;
    const moved = [];
    const halfScreen = Math.atan(Math.tan((35 * Math.PI) / 180) * 1.78);
    bus.on('forest:shifted', ({ position, from, closer }) => {
      moved.push(closer);
      const tree = trees.trees.find((t) => t.spot.x === position.x && t.spot.z === position.z);
      for (const spot of [position, from]) expect(onScreen(player, spot, tree.width, halfScreen)).toBe(false);
      closest = Math.min(closest, Math.hypot(position.x - player.position.x, position.z - player.position.z));
      expect(terrain.distanceToTrail(position.x, position.z)).toBeGreaterThan(worldConfig.trail.width * 0.5 + 0.3);
    });
    const { loop } = terrain;
    run(400, 20, (dt, time) => {
      const at = (time * 1.6) / 0.6;
      const p = loop[Math.floor(at) % loop.length];
      const q = loop[(Math.floor(at) + 3) % loop.length];
      const yaw = Math.atan2(p.x - q.x, p.z - q.z) + Math.sin(time * 0.5) * 1.8; // looks about while walking
      player = here({ position: { ...p, y: 0 }, eye: { ...p, y: 1.6 }, yaw, gait: 'walk' });
      bus.emit('player:moved', player);
      trees.update(dt);
    });
    expect(moved.length).toBeGreaterThan(20);
    expect(moved).toContain(true);
    expect(closest).toBeGreaterThanOrEqual(config.shifting.room);
    const post = colliders.count;
    expect(post).toBe(trees.trees.reduce((sum, t) => sum + t.solid.length, 0)); // nothing left behind
  });
});
