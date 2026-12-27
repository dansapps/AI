// evening.test.js
// @version 0.11.0
// The fire, the eyelids, the evening light and the story's settings, without a browser.

import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import audio from '../src/config/audio.json';
import wood from '../src/config/firewood.json';
import mimic from '../src/config/mimic.json';
import story from '../src/config/story.json';
import voices from '../src/config/voices.json';
import world from '../src/config/world.json';
import { EventBus } from '../src/core/EventBus.js';
import { Fire } from '../src/interaction/Fire.js';
import { Objectives } from '../src/story/Objectives.js';
import { Radio } from '../src/story/Radio.js';
import { lidsAt, Sleep } from '../src/story/Sleep.js';
import { Atmosphere } from '../src/world/Atmosphere.js';
import { Daylight } from '../src/world/Daylight.js';
import * as THREE from 'three';

const EMBERS = world.fire.embers;
const playing = { state: 'playing' };
const makeFire = (state) => {
  const fire = new Fire(wood.fire, EMBERS, 5);
  fire.set(state);
  return fire;
};
const run = (thing, seconds, ...more) => {
  let changes = 0;
  for (let i = 0; i < seconds * 30; i++) if (thing.update(1 / 30, ...more)) changes++;
  return changes;
};

describe('the fire', () => {
  it('needs three logs and a match when the hearth is cold', () => {
    const fire = makeFire();
    for (let i = 0; i < wood.fire.needed; i++) {
      expect(fire.ready).toBe(false);
      expect(fire.lay()).toBe(true);
    }
    expect(fire.ready).toBe(true);
    run(fire, 60);
    expect(fire.burning).toBe(false); // wood alone does nothing
    fire.light();
    run(fire, 10);
    expect(fire.heat).toBeGreaterThan(0.9);
  });

  it('takes no more logs than fit', () => {
    const fire = makeFire();
    for (let i = 0; i < 5; i++) expect(fire.lay()).toBe(true);
    expect(fire.lay()).toBe(false);
    expect(fire.logs).toHaveLength(5);
  });

  it('lets a log catch on embers after a while', () => {
    const fire = makeFire({ heat: EMBERS });
    fire.lay();
    run(fire, wood.fire.catches - 0.5);
    expect(fire.burning).toBe(false);
    expect(run(fire, 1)).toBe(1); // it says so once
    expect(fire.burning).toBe(true);
  });

  it('burns each log for as long as the settings say, then leaves embers', () => {
    for (const count of [1, 2, 5]) {
      const fire = makeFire({ logs: Array(count).fill(1), heat: 1, burning: true });
      let seconds = 0;
      while (fire.burning && seconds < 2000) {
        fire.update(1 / 30);
        seconds += 1 / 30;
      }
      // The ones that wait their turn already char a little.
      expect(seconds).toBeGreaterThan(wood.fire.burn * (count * 0.5 + 0.4));
      expect(seconds).toBeLessThanOrEqual(wood.fire.burn * count + 0.1);
      run(fire, 30);
      expect(fire.heat).toBeCloseTo(EMBERS, 3);
    }
  });

  it('shrinks as its last log goes', () => {
    const fire = makeFire({ logs: [0.2], heat: 1, burning: true });
    run(fire, 14);
    expect(fire.burning).toBe(true);
    expect(fire.heat).toBeLessThan(0.5);
    expect(fire.heat).toBeGreaterThan(EMBERS);
  });
});

describe('falling asleep', () => {
  const { drowse, wake, black, tick, branch, awake } = story.sleep;

  it('shuts the eyes before the screen goes black and opens them after the branch', () => {
    expect(lidsAt(drowse, 0)).toBe(0);
    expect(lidsAt(drowse, black)).toBe(1);
    expect(lidsAt(wake, branch)).toBe(1);
    expect(lidsAt(wake, wake.at(-1)[0])).toBe(0);
    for (const keys of [drowse, wake]) for (let i = 1; i < keys.length; i++) expect(keys[i][0]).toBeGreaterThan(keys[i - 1][0]);
    expect([drowse.at(-1)[0], black, tick, branch, wake[0][0]]).toEqual([drowse.at(-1)[0], black, tick, branch, wake[0][0]].sort((a, b) => a - b));
  });

  it('goes through every step once, in order, and leaves the eyes open', () => {
    const steps = [];
    let lids = null;
    const bus = new EventBus();
    bus.on('screen:effect', (e) => (lids = e.lids));
    const sleep = new Sleep(bus, story.sleep, Object.fromEntries(['black', 'silence', 'branch', 'awake'].map((name) => [name, () => steps.push(name)])));
    sleep.start();
    run(sleep, awake + 5, playing);
    expect(steps).toEqual(['black', 'silence', 'branch', 'awake']);
    expect(sleep.going).toBe(false);
    expect(lids).toBe(0);
  });

  it('can start in the dark, right before the branch', () => {
    const steps = [];
    const sleep = new Sleep(new EventBus(), story.sleep, Object.fromEntries(['black', 'silence', 'branch', 'awake'].map((name) => [name, () => steps.push(name)])));
    sleep.start('black');
    run(sleep, 6, playing);
    expect(steps).toEqual(['black', 'silence', 'branch', 'awake']);
  });
});

describe('the radio', () => {
  const setUp = () => {
    const bus = new EventBus();
    const heard = [];
    const words = [];
    let cut = 0;
    const play = (name, how) => {
      heard.push(name);
      return { how, stop: () => cut++ };
    };
    const radio = new Radio(bus, { play }, story.captions);
    radio.position = { x: 0, y: 0, z: 0 };
    bus.on('story:caption', ({ who }) => words.push(who));
    return { bus, heard, radio, words, cut: () => cut };
  };

  it('says its lines one after another, between two clicks', () => {
    const { heard, radio } = setUp();
    let after = 0;
    radio.say(['walt-radio-1', 'walt-radio-2'], { after: 2, then: () => after++ });
    run(radio, 1.9, playing);
    expect(heard).toEqual([]);
    run(radio, 3, playing);
    expect(heard).toEqual(['radio-on', 'walt-radio-1']);
    expect(radio.talking).toBe(true);
    run(radio, 20, playing);
    expect(heard).toEqual(['radio-on', 'walt-radio-1', 'walt-radio-2', 'radio-off']);
    expect(radio.talking).toBe(false);
    expect(after).toBe(1);
  });

  it('holds a talk before a line that has yet to begin, and after one that is going on', () => {
    const { heard, radio, words } = setUp();
    const { lines } = story.evening.radio.stranger;
    radio.say(['walt-radio-3'], { after: 7 });
    run(radio, 1, playing);
    radio.say(lines);
    run(radio, 3, playing);
    expect(heard).toEqual(['radio-on', 'you-radio-1']);
    run(radio, 40, playing);
    expect(heard).toEqual(['radio-on', 'you-radio-1', 'walt-radio-4', 'radio-off', 'radio-on', 'walt-radio-3', 'radio-off']);
    expect(words).toEqual(['You', 'Walt', 'Walt']);
    heard.length = 0;
    radio.say(['walt-radio-1']);
    run(radio, 2, playing);
    radio.say(['walt-radio-3']);
    run(radio, 30, playing);
    expect(heard).toEqual(['radio-on', 'walt-radio-1', 'radio-off', 'radio-on', 'walt-radio-3', 'radio-off']);
  });

  it('falls silent in the middle of a word when it is told to', () => {
    const { heard, radio, cut } = setUp();
    radio.say(['walt-radio-4']);
    run(radio, 2, playing);
    radio.hush();
    expect(cut()).toBe(1);
    run(radio, 30, playing);
    expect(heard).toEqual(['radio-on', 'walt-radio-4']);
    expect(radio.talking).toBe(false);
  });

  it('waits while the game is paused', () => {
    const { heard, radio } = setUp();
    radio.say(['walt-radio-3'], { after: 1 });
    run(radio, 30, { state: 'paused' });
    expect(heard).toEqual([]);
  });
});

describe('the evening light', () => {
  const light = new THREE.DirectionalLight();
  const skyLight = new THREE.HemisphereLight();
  const atmosphere = new Atmosphere(world);
  const day = new Daylight(world, atmosphere, { light, skyLight });

  it('only ever gets darker outside, without a jump', () => {
    let before = null;
    for (let i = 0; i <= 200; i++) {
      const night = i / 200;
      day.set(night);
      const now = { sky: skyLight.intensity, sun: light.intensity };
      if (before) {
        expect(now.sky).toBeLessThanOrEqual(before.sky + 1e-6);
        expect(Math.abs(now.sky - before.sky)).toBeLessThan(0.05);
        expect(Math.abs(now.sun - before.sun)).toBeLessThan(0.2);
      }
      before = now;
    }
    expect(light.intensity).toBeCloseTo(world.night.moon.strength, 5);
  });

  it('swaps sun and moon only while neither shines', () => {
    day.set(0);
    const steps = 2000;
    let swaps = 0;
    for (let i = 1; i <= steps; i++) {
      const dark = light.intensity;
      if (!day.set(i / steps)) continue;
      swaps++;
      expect(Math.max(dark, light.intensity)).toBeLessThan(0.02);
    }
    expect(swaps).toBe(1);
  });
});

describe('what it takes to get away', () => {
  const setUp = () => {
    const bus = new EventBus();
    const counts = [];
    const objectives = new Objectives(bus, { kinds: ['a', 'b', 'c'], last: { x: 1, z: 2 } }, (count) => counts.push(count));
    const thing = (kind, x, z) => ({ id: kind, kind, at: { x, y: 0, z } });
    bus.emit('world:ready', { props: { loose: [thing('a', 10, 0), thing('b', 30, 0), thing('c', -40, 0), thing('other', 1, 0)] } });
    return { bus, counts, objectives, go: (x, z) => bus.emit('player:moved', { position: { x, y: 0, z } }), take: (kind) => bus.emit('item:taken', { kind }) };
  };

  it('counts each thing once, in any order', () => {
    const { counts, objectives, take } = setUp();
    for (const kind of ['c', 'other', 'c', 'a']) take(kind);
    expect(counts).toEqual([1, 2]);
    expect(objectives.complete).toBe(false);
    take('b');
    expect(objectives.complete).toBe(true);
    objectives.reset();
    expect(objectives.count).toBe(0);
  });

  it('leads to the nearest thing still missing, and then to the last place', () => {
    const { objectives, go, take } = setUp();
    expect(objectives.goal).toEqual({ x: 10, z: 0 });
    go(-20, 0);
    expect(objectives.goal).toEqual({ x: -40, z: 0 });
    take('c');
    expect(objectives.goal).toEqual({ x: 10, z: 0 });
    take('a');
    take('b');
    expect(objectives.goal).toEqual({ x: 1, z: 2 });
  });

  it('has no goal in a world without them', () => {
    const { bus, objectives } = setUp();
    bus.emit('world:ready', { props: { loose: [] } });
    expect(objectives.goal).toBe(null);
  });
});

describe('the settings of the story', () => {
  it('has a recording and a sound for every line and call', () => {
    for (const line of Object.keys(story.captions)) {
      expect(audio.sounds[line], line).toBeDefined();
      expect(existsSync(`public/audio/${audio.sounds[line].files[0]}.mp3`), line).toBe(true);
    }
    for (const { lines } of Object.values(story.evening.radio)) for (const line of lines) expect(story.captions[line], line).toBeDefined();
    expect(voices.lines[story.night.wake.hello.line]).toBeDefined();
    for (const [, sound] of story.caught.eating) expect(audio.sounds[sound], sound).toBeDefined();
  });

  it('takes the man further apart with each thing found, and more slowly by itself', () => {
    const { restless, wake, stirs } = story.night;
    expect(story.needs.kinds).toHaveLength(mimic.stages.length - 1);
    expect(restless).toHaveLength(mimic.stages.length - 1);
    expect([...restless]).toEqual([...restless].sort((a, b) => a - b));
    // A branch, a hello, and only then the wish to get out. Nobody is about until long after.
    expect(wake.branch).toBeLessThan(wake.hello.after);
    expect(wake.hello.after + voices.lines[wake.hello.line].seconds).toBeLessThan(wake.out);
    expect(stirs.first.after).toBeGreaterThan(20);
  });

  it('leaves logs for the night when every round is split', () => {
    const logs = story.evening.rounds * 2;
    expect(logs - wood.fire.needed).toBeGreaterThanOrEqual(6);
    expect(logs).toBeLessThanOrEqual(wood.box.most);
  });
});
