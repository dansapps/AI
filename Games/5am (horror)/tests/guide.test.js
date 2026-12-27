// guide.test.js
// @version 0.12.0
// Does the player always know what to do and where to go? The steps, the way they are
// told in the real forest, the thoughts, and the man at the window of the truck.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { yawTo } from '../src/ai/Mover.js';
import { gatherWords, Talks } from '../src/ai/Talks.js';
import items from '../src/config/items.json';
import story from '../src/config/story.json';
import talk from '../src/config/talk.json';
import thoughts from '../src/config/thoughts.json';
import voices from '../src/config/voices.json';
import { EventBus } from '../src/core/EventBus.js';
import { createRandom } from '../src/core/math.js';
import { Guide } from '../src/story/Guide.js';
import { Knock } from '../src/story/Knock.js';
import { Thoughts } from '../src/story/Thoughts.js';
import { realForest } from './forest.js';

const PLAYING = { state: 'playing' };
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
let world;
beforeAll(async () => (world = await realForest()));

const setUp = (facts = {}) => {
  const bus = new EventBus();
  const now = { chapter: 'night', split: 0, stacked: 0, lit: false, out: true, met: true, looked: true, found: new Set(), used: new Set(), gate: false, map: false, busy: false, ...facts };
  const guide = new Guide(bus, story.guide, () => now);
  const loose = items.loose.filter(({ place }) => place).map(({ kind, place, at: [x, , z] }) => ({ kind, at: world.places.find(({ id }) => id === place).frame.toWorld(x, z) }));
  bus.emit('world:ready', { ...world, props: { loose } });
  const log = { goal: '', thoughts: [] };
  bus.on('story:objective', ({ text }) => (log.goal = text));
  bus.on('story:think', ({ name }) => log.thoughts.push(name));
  const at = (position, yaw = 0) => bus.emit('player:moved', { position, yaw });
  const run = (seconds) => {
    for (let t = 0; t < seconds; t += 0.1) guide.update(0.1, PLAYING);
  };
  return { bus, guide, now, log, at, run, goals: Object.fromEntries(loose.map(({ kind, at: spot }) => [kind, spot])) };
};

describe('what to do next', () => {
  it('has a step, an objective and thoughts that exist for every moment of the game', () => {
    for (const [name, { text, thoughts: list = [], hints = [], sees }] of Object.entries(story.guide.steps)) {
      expect(text, name).toBeTruthy();
      for (const thought of [...list.map((t) => t.name ?? t), ...hints, ...(sees ? [sees] : [])]) expect(thoughts.lines[thought], `${name}: ${thought}`).toBeDefined();
    }
    for (const name of ['way-behind', 'check-map', 'map-door', 'map-marked']) expect(thoughts.lines[name]).toBeDefined();
  });

  it('leads through the evening', () => {
    const { now, log, at, run } = setUp({ chapter: 'evening' });
    at({ x: -4, z: 20 });
    run(0.2);
    expect(log.goal).toBe('Split logs at the chopping block (0 of 4)');
    now.split = 3;
    run(0.2);
    expect(log.goal).toContain('3 of 4');
    now.split = 4;
    now.stacked = 1;
    run(0.2);
    expect(log.goal).toContain('stack it by the hearth (1 of 4)');
    now.stacked = 6;
    run(0.2);
    expect(log.goal).toContain('light it');
    now.lit = true;
    run(0.2);
    expect(log.goal).toBe('Lie down on the couch');
  });

  it('gives no objective before the player knows they have to get out, and then the truck', () => {
    const { now, log, at, run } = setUp({ out: false, met: false, looked: false });
    at({ x: -4, z: 20 });
    run(3);
    expect(log).toEqual({ goal: '', thoughts: [] });
    now.out = true;
    run(0.2);
    expect(log.goal).toBe('Get to your truck');
    now.busy = true;
    run(0.2);
    expect(log.goal).toBe('');
  });

  it('then goes hood, shed, camp, lookout, truck, gate, and off, whatever is found first', () => {
    const { now, guide, at, run } = setUp({ looked: false });
    at({ x: 0, z: 31 });
    const steps = [];
    const next = (change) => {
      change?.();
      run(0.2);
      steps.push(guide.step);
    };
    next();
    next(() => (now.looked = true));
    next(() => now.found.add('truckBattery'));
    next(() => now.found.add('fuelCan'));
    next(() => now.found.add('gateKey'));
    next(() => now.used.add('truckBattery'));
    next(() => now.used.add('fuelCan'));
    next(() => (now.gate = true));
    next(() => (now.chapter = 'escape'));
    expect(steps).toEqual(['hood', 'truckBattery', 'fuelCan', 'gateKey', 'fit', 'pour', 'gate', 'drive', null]);

    const other = setUp({ looked: false });
    other.at({ x: 0, z: 31 });
    other.now.found.add('gateKey');
    other.run(0.2);
    expect(other.guide.step).toBe('truckBattery'); // no need to look under the hood any more
  });
});

describe('which way to go', () => {
  // Follows nothing but what the guide says is next.
  const walk = (from, kind, found) => {
    const { guide, now, at, run, goals } = setUp();
    for (const one of found) now.found.add(one);
    const goal = goals[kind] ?? { x: world.truck.plan.x, z: world.truck.plan.z };
    let position = { ...from };
    let gone = 0;
    let worst = 0;
    at(position);
    run(0.1);
    let left = guide.way(goal).left;
    while (flat(position, goal) > 7 && gone < 260) {
      const { next } = guide.way(goal);
      const far = flat(position, next) || 1;
      const step = Math.min(0.5, far);
      position = { x: position.x + ((next.x - position.x) / far) * step, z: position.z + ((next.z - position.z) / far) * step };
      gone += step;
      at(position);
      const now = guide.way(goal).left;
      worst = Math.max(worst, now - left);
      left = Math.min(left, now);
      if (step < 0.01) break;
    }
    return { gone, position, worst, reached: flat(position, goal) <= 7 };
  };

  it('leads from the truck to all three things and back, round the trail and never in circles', () => {
    const truck = { x: world.truck.plan.x + 2, z: world.truck.plan.z };
    const shed = walk(truck, 'truckBattery', []);
    expect(shed.reached).toBe(true);
    expect(shed.gone).toBeLessThan(45);
    const camp = walk(shed.position, 'fuelCan', ['truckBattery']);
    expect(camp.reached).toBe(true);
    expect(camp.gone).toBeLessThan(90);
    const lookout = walk(camp.position, 'gateKey', ['truckBattery', 'fuelCan']);
    expect(lookout.reached).toBe(true);
    expect(lookout.gone).toBeLessThan(110);
    const back = walk(lookout.position, 'truck', ['truckBattery', 'fuelCan', 'gateKey']);
    expect(back.reached).toBe(true);
    expect(back.gone).toBeLessThan(110);
    for (const { worst } of [shed, camp, lookout, back]) expect(worst).toBeLessThan(story.guide.astray); // never "the wrong way" while on it
  });

  it('never keeps telling them where it is: one reminder in each step, and then silence', () => {
    for (const map of [false, true]) {
      for (const yaw of [0, 1.6, 3.1, 4.7]) {
        const { log, at, run } = setUp({ map });
        at({ x: 12, z: 21 }, yaw);
        run(600);
        expect(log.thoughts.filter((name) => name !== 'see-shed')).toEqual(['spare', 'next-battery']); // the shed is in sight from there
      }
    }
    expect(Object.keys(thoughts.lines).filter((name) => /^way-/.test(name))).toEqual(['way-behind']);
  });

  // Walks backwards round the trail, away from the shed.
  const astray = (facts, metres = 34) => {
    const one = setUp(facts);
    const { loop } = world.terrain;
    const start = loop.reduce((best, p, i) => (flat(p, { x: 12, z: 21 }) < flat(loop[best], { x: 12, z: 21 }) ? i : best), 0);
    one.at(loop[start]);
    one.run(story.guide.firstHint);
    const before = one.log.thoughts.length;
    for (let i = start; i !== start - metres; i--) {
      const here = loop[(i + loop.length) % loop.length];
      one.at(here, yawTo(here, loop[(i - 1 + loop.length) % loop.length]));
      one.run(0.6);
    }
    return { ...one, said: () => one.log.thoughts.slice(before) };
  };

  it('notices once when they walk the wrong way, and not again however long they do', () => {
    const { run, said } = astray({ map: false });
    expect(said()).toContain('way-behind');
    run(400);
    expect(said().filter((name) => name === 'way-behind')).toHaveLength(1);
  });

  it('thinks of the map first, for somebody who has it', () => {
    const { bus, run, said } = astray({ map: true });
    run(200);
    expect(said()).toContain('check-map');
    expect(said()).not.toContain('way-behind');
    bus.emit('story:chapter', { chapter: 'night', fresh: false });
    expect(said().filter((name) => name === 'check-map')).toHaveLength(1);
  });

  it('mentions the map by the door only to somebody who has left it there', () => {
    for (const [taken, says] of [[Infinity, true], [0, false], [1.5, false]]) { // seconds until they take it
      const { now, log, at, run } = setUp({ met: false, looked: false });
      at({ x: -4, z: 20 });
      now.map = taken === 0;
      run(1.6);
      now.map = taken < 2;
      run(4);
      expect(log.thoughts.includes('map-door'), `taken after ${taken} s`).toBe(says);
    }
  });

  it('keeps quiet while they are hunted', () => {
    const { bus, log, at, run } = setUp();
    at({ x: 12, z: 21 });
    run(0.2);
    log.thoughts.length = 0;
    bus.emit('mimic:moved', { active: true, state: 'hunt' });
    run(90);
    expect(log.thoughts).toEqual([]);
  });
});

describe('thoughts', () => {
  beforeEach(() => vi.stubGlobal('document', { getElementById: () => ({ classList: { add() {}, remove() {} } }) }));
  const mind = () => {
    const bus = new EventBus();
    const heard = [];
    const mind = new Thoughts(bus, { define() {}, play: () => ({ stop() {} }) }, thoughts);
    bus.on('story:thought', ({ name }) => heard.push(name));
    return { bus, heard, run: (seconds) => { for (let t = 0; t < seconds; t += 0.1) mind.update(0.1, PLAYING); } };
  };

  it('come one at a time, the most urgent first, and never twice', () => {
    const { bus, heard, run } = mind();
    bus.emit('story:think', { name: 'spare', after: 2 });
    bus.emit('story:think', { name: 'stolen' });
    bus.emit('story:think', { name: 'drained', after: 0.5 });
    run(1);
    expect(heard).toEqual(['stolen']);
    run(12);
    expect(heard).toEqual(['stolen', 'drained', 'spare']);
    bus.emit('story:think', { name: 'stolen' });
    run(5);
    expect(heard).toHaveLength(3);
    bus.emit('story:chapter', { chapter: 'night', fresh: false });
    bus.emit('story:think', { name: 'stolen' });
    run(5);
    expect(heard).toHaveLength(3); // not after a capture either
    bus.emit('story:chapter', { chapter: 'evening', fresh: true });
    bus.emit('story:think', { name: 'stolen' });
    run(5);
    expect(heard).toHaveLength(4);
  });

  it('wait while somebody talks, unless there is no time', () => {
    const { bus, heard, run } = mind();
    bus.emit('talk:started', { kind: 'story' });
    bus.emit('story:think', { name: 'odd-hour' });
    run(20);
    expect(heard).toEqual([]);
    bus.emit('talk:ended', { thought: null });
    run(3);
    expect(heard).toEqual(['odd-hour']);
    bus.emit('talk:started', { kind: 'reveal' });
    bus.emit('story:think', { name: 'run', now: true });
    run(0.2);
    expect(heard).toEqual(['odd-hour', 'run']);
  });
});

describe('the man at the truck', () => {
  const truck = () => ({ ...world.truck, terrain: undefined });
  const scene = ({ again = false } = {}) => {
    const bus = new EventBus();
    const words = gatherWords(voices, talk);
    const cab = { dead: false, held: false, seat: () => ({ ...world.truck.toWorld([0.38, 1.46, 0.02]), yaw: 0, pitch: 0, roll: 0 }), config: { seat: { look: { yaw: 165, pitch: 38 } } } };
    const talks = new Talks(words, createRandom(1));
    const log = { said: [], offered: [], states: [], caught: null, window: false, gone: 0 };
    const knock = new Knock(bus, story.knock, { cab, talks, mouth: () => world.truck.toWorld([2.2, 2.4, 0.3]) });
    knock.onGone = () => log.gone++;
    bus.on('talk:said', ({ by, line }) => log.said.push(by === 'player' ? `>${line}` : line));
    bus.on('talk:offered', ({ answers }) => (log.offered = answers));
    bus.on('mimic:moved', (state) => log.states.push({ ...state, position: { ...state.position } }));
    bus.on('mimic:caught', (grip) => {
      log.caught = grip;
      log.at = log.states.length;
    });
    bus.on('truck:window', ({ whole }) => (log.window = !whole));
    bus.emit('world:ready', { terrain: world.terrain, truck: { ...truck(), toWorld: world.truck.toWorld, plan: world.truck.plan } });
    bus.emit('player:moved', { eye: cab.seat() });
    // answers: the texts to pick, one after the other.
    const play = (seconds, answers = []) => {
      let wait = 0;
      for (let t = 0; t < seconds; t += 1 / 30) {
        knock.update(1 / 30, PLAYING);
        if (!log.offered.length || !answers.length || (wait += 1 / 30) < 0.8) continue;
        wait = 0;
        const index = log.offered.indexOf(words.lines[answers[0]].text);
        expect(index, `${answers[0]} in ${log.offered}`).toBeGreaterThanOrEqual(0);
        answers.shift();
        bus.emit('talk:answered', { index });
      }
    };
    knock.expect({ again });
    return { bus, cab, knock, log, play };
  };

  it('comes only when the engine will not start, walks up to the window, and the door stays shut', () => {
    const { bus, cab, knock, log, play } = scene();
    expect(cab.dead).toBe(true);
    play(20);
    expect(log.states).toEqual([]);
    bus.emit('truck:key', { way: 'crank' });
    play(1);
    expect(knock.going).toBe(false);
    bus.emit('truck:key', { way: 'click' });
    play(9);
    expect(cab.held).toBe(true);
    const [first, last] = [log.states[0].position, log.states.at(-1).position];
    expect(flat(first, last)).toBeGreaterThan(5);
    expect(flat(last, world.truck.toWorld(story.knock.pane))).toBeLessThan(0.6);
    for (let i = 1; i < log.states.length; i++) expect(flat(log.states[i].position, log.states[i - 1].position)).toBeLessThan(0.08);
    expect(log.states.every(({ form, melt }) => form === 'hiker' && melt === 0)).toBe(true);
  });

  it('is told the way, says thank you, and goes', () => {
    const { bus, cab, log, play } = scene();
    bus.emit('truck:key', { way: 'click' });
    play(110, ['who-are-you', 'are-you-lost', 'give-directions']);
    expect(log.said).toEqual(['hey-sorry', 'turned-around', '>who-are-you', 'name-eli', 'so-which-way', '>are-you-lost', 'lost-yes', '>give-directions', 'got-it', 'thank-you', 'hope-it-starts']);
    expect([log.gone, log.caught, log.window]).toEqual([1, null, false]);
    expect([cab.held, cab.dead]).toEqual([false, false]);
    expect(log.states.at(-1).active).toBe(false);
    expect(log.states.every(({ form, melt }) => form === 'hiker' && melt === 0)).toBe(true);
  });

  it('is sent off, or gets no answer, and comes apart, breaks the window and has the player', () => {
    for (const [answers, last] of [[['scram'], 'not-kind'], [[], 'wont-help']]) {
      const { bus, log, play } = scene();
      bus.emit('truck:key', { way: 'click' });
      play(75, [...answers]);
      expect(log.said.at(-1)).toBe(last);
      expect(log.window).toBe(true);
      expect(log.caught).toMatchObject({ eaten: true, window: null });
      expect(log.caught.path.length).toBeGreaterThan(2);
      const before = log.states.slice(0, log.at);
      const unfolds = before.findIndex(({ unfold }) => unfold > 0);
      expect(before[unfolds].melt).toBeGreaterThan(0.8); // first his skin, then the rest
      expect(before.at(-1)).toMatchObject({ form: 'true', unfold: 1 });
      expect(log.gone).toBe(0);
      bus.emit('mimic:sleep', {});
      expect(log.states.at(-1).active).toBe(false);
    }
  });

  it('comes to the point when the player has been through it before', () => {
    const { bus, log, play } = scene({ again: true });
    bus.emit('truck:key', { way: 'click' });
    play(60, ['give-directions']);
    expect(log.said[0]).toBe('please-way');
    expect(log.gone).toBe(1);
  });
});
