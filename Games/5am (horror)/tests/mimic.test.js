// mimic.test.js
// @version 0.11.0
// The mimic's parts one by one, and then whole hunts in the real forest.
import { beforeAll, describe, expect, it } from 'vitest';
import { Disguise } from '../src/ai/Disguise.js';
import { Mover, turnBetween } from '../src/ai/Mover.js';
import { PathFinder } from '../src/ai/PathFinder.js';
import { Senses } from '../src/ai/Senses.js';
import { StateMachine } from '../src/ai/StateMachine.js';
import { Voices } from '../src/ai/Voices.js';
import config from '../src/config/mimic.json';
import voices from '../src/config/voices.json';
import { createRandom } from '../src/core/math.js';
import { Colliders } from '../src/world/Colliders.js';
import { realForest } from './forest.js';
import { createHunt, stroller, survivor, YARD } from './hunt.js';

const flat = { heightAt: () => 0, groundAt: () => 0, surfaceAt: () => 'leaves' };
const away = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

describe('state machine', () => {
  it('switches, tells both states and follows a chain without hanging', () => {
    const log = [];
    const machine = new StateMachine(null, {
      a: { update: () => ['b', { gift: 1 }], exit: () => log.push('a ends') },
      b: { enter: (_, { gift }) => log.push(`b gets ${gift}`), update: () => 'c' },
      c: { update: () => 'b' },
    });
    machine.go('a');
    machine.update(0.1);
    expect(log.slice(0, 2)).toEqual(['a ends', 'b gets 1']);
    expect(() => machine.go('nowhere')).toThrow();
  });
});

describe('finding a way', () => {
  it('goes round a wall, and the true form keeps out of gaps the hiker fits through', () => {
    const colliders = new Colliders(20);
    for (let z = -12; z <= 12; z += 0.5) if (Math.abs(z) > 0.6) colliders.addPost(0, z, 0.3);
    const finder = new PathFinder(colliders, config.body);
    const length = (body) => {
      const path = [{ x: -5, z: 0 }, ...finder.find({ x: -5, z: 0 }, { x: 5, z: 0 }, body)];
      return path.slice(1).reduce((sum, p, i) => sum + away(p, path[i]), 0);
    };
    expect(length('hiker')).toBeLessThan(11);
    expect(length('true')).toBeGreaterThan(20);
  });

  it('steps over a low log only in its true form', () => {
    const colliders = new Colliders(20);
    colliders.addLog(0, -8, 0, 8, 0.3);
    const finder = new PathFinder(colliders, config.body);
    expect(finder.clear({ x: -4, z: 0 }, { x: 4, z: 0 }, 'true')).toBe(true);
    expect(finder.clear({ x: -4, z: 0 }, { x: 4, z: 0 }, 'hiker')).toBe(false);
  });

  it('notices when something solid is added, and counts whatever stood there before its first question', () => {
    const colliders = new Colliders(20);
    const finder = new PathFinder(colliders, config.body);
    colliders.addPost(-3, 3, 1); // planted late, while the forest was still being made
    expect(finder.canStand(-3, 3, 'hiker')).toBe(false);
    colliders.addPost(3, 3, 1);
    expect(finder.canStand(3, 3, 'hiker')).toBe(true);
    finder.refresh(3, 3, 1);
    expect(finder.canStand(3, 3, 'hiker')).toBe(false);
  });

  it('reaches nearly all of the real forest in both forms, but never the cabin', async () => {
    const { colliders, cabin } = await realForest();
    const finder = new PathFinder(colliders, config.body, { blocked: cabin.contains });
    for (const [body, least] of [['hiker', 5500], ['true', 4000]]) { // of 7540 square metres; trees fill the rest
      const { size, room, need } = finder.map(body);
      expect(size).toBeGreaterThan(least);
      const wideEnough = room.filter((r) => r >= need).length / 4;
      expect(size / wideEnough).toBeGreaterThan(0.98); // no pockets it cannot get out of
      expect(finder.canStand(cabin.frame.x, cabin.frame.z, body)).toBe(false);
      for (const { outX, outZ } of cabin.openings) expect(finder.nearest(outX, outZ, body, 2)).not.toBeNull();
    }
  });
});

describe('moving', () => {
  const walk = (fps) => {
    const mover = new Mover(config, new PathFinder(new Colliders(30), config.body));
    mover.place(-10, 0, 0);
    mover.goTo({ x: 10, z: 0 }, 2);
    let steps = 0;
    let seconds = 0;
    while (mover.moving && seconds < 60) {
      steps += mover.update(1 / fps);
      seconds += 1 / fps;
    }
    return { steps, seconds, at: mover.position };
  };
  it('goes round a tree that has moved into its way, and steps out of one that landed on it', () => {
    const colliders = new Colliders(30);
    const finder = new PathFinder(colliders, config.body);
    const mover = new Mover(config, finder);
    const plant = (x, z) => {
      colliders.addPost(x, z, 0.4);
      finder.refresh(x, z, 0.9);
    };
    const inside = () => colliders.fits(mover.position.x, mover.position.z, 0.05, 1) === false;
    mover.place(-10, 0.2, 0);
    mover.goTo({ x: 10, z: 0.2 }, 2);
    for (let i = 0; i < 60; i++) mover.update(1 / 30);
    plant(0, 0);
    for (let i = 0; i < 600 && mover.moving; i++) {
      mover.update(1 / 30);
      expect(inside()).toBe(false);
    }
    expect(away(mover.position, { x: 10, z: 0.2 })).toBeLessThan(0.01);
    mover.face(1);
    plant(10, 0);
    expect(inside()).toBe(true);
    for (let i = 0; i < 90; i++) mover.update(1 / 30);
    expect(finder.canStand(mover.position.x, mover.position.z, 'hiker')).toBe(true);
    expect(Math.abs(turnBetween(mover.yaw, 1))).toBeLessThan(0.05); // and turns back to where it was looking
  });

  it('takes as long and as many steps at 30 and 144 frames a second', () => {
    const [slow, fast] = [walk(30), walk(144)];
    expect(away(slow.at, { x: 10, z: 0 })).toBeLessThan(0.01);
    expect(Math.abs(slow.seconds - fast.seconds)).toBeLessThan(0.4);
    expect(Math.abs(slow.steps - fast.steps)).toBeLessThanOrEqual(1);
  });
});

describe('senses', () => {
  const player = (more = {}) => ({ position: { x: 0, y: 0, z: 0 }, eye: { x: 0, y: 1.66, z: 0 }, yaw: 0, pitch: 0, stance: 'stand', speed: 0, brush: 0, ...more });
  const at = (x, z, yaw) => ({ position: { x, y: 0, z }, eye: { x, y: 1.6, z }, yaw, speed: 0, points: [{ x, y: 1.7, z }, { x, y: 0.6, z }] });
  const beam = (more = {}) => ({ on: true, brightness: 1, position: { x: 0, y: 1.5, z: 0 }, direction: { x: 0, y: 0, z: -1 }, halfAngle: 25, reach: 45, ...more });
  const make = (colliders = new Colliders(60)) => new Senses(config, { terrain: flat, colliders }, createRandom(1));
  const watch = (senses, me, p, light = null, hidden = null, seconds = 6) => {
    for (let t = 0; t < seconds && senses.awareness < 1; t += 1 / 30) senses.update(1 / 30, me, p, light, hidden);
    return senses.awareness;
  };
  const facing = Math.PI; // from -z, looking back at the player

  it('hears a noise as far as it carries, and guesses worse the fainter it is', () => {
    const senses = make();
    const me = { position: { x: 0, z: 0 }, speed: 0 };
    expect(senses.hear({ position: { x: 0, z: -30 }, noise: 20 }, me)).toBeNull();
    const off = (distance) => {
      let sum = 0;
      for (let i = 0; i < 200; i++) sum += away(senses.hear({ position: { x: 0, z: -distance }, noise: 20 }, me).position, { x: 0, z: -distance });
      return sum / 200;
    };
    expect(off(3)).toBeLessThan(0.3);
    expect(off(20)).toBeGreaterThan(off(8));
  });

  it('sees less of someone who crouches, keeps still or stands in branches', () => {
    const me = at(0, -8, facing);
    expect(watch(make(), me, player({ speed: 1.9 }))).toBe(1);
    expect(watch(make(), me, player())).toBe(0);
    expect(watch(make(), me, player({ stance: 'crouch', speed: 0.8 }))).toBe(0);
    expect(watch(make(), me, player({ speed: 1.9, brush: 1 }))).toBe(0);
  });

  it('sees a lamp from far away, more so when it points its way', () => {
    expect(watch(make(), at(0, -22, facing), player())).toBe(0);
    expect(watch(make(), at(0, -22, facing), player(), beam())).toBe(1);
    expect(watch(make(), at(0, 34, 0), player(), beam())).toBe(0); // behind the player
  });

  it('cannot see through a tree, a hiding spot or the back of its head', () => {
    const colliders = new Colliders(60);
    colliders.addPost(0, -4, 0.6);
    expect(watch(make(colliders), at(0, -7, facing), player({ speed: 1.9 }))).toBe(0);
    expect(watch(make(), at(0, -7, facing), player({ speed: 1.9 }), null, { id: 'bed' })).toBe(0);
    expect(watch(make(), at(0, -7, 0), player({ speed: 1.9 }))).toBe(0);
  });

  it('knows when the player looks at it', () => {
    const looks = (me, p, light = null) => {
      const senses = make();
      senses.update(1 / 30, me, p, light, null);
      return senses.watched;
    };
    expect(looks(at(0, -12, 0), player())).toBe(true);
    expect(looks(at(0, 12, 0), player())).toBe(false); // behind them
    expect(looks(at(0, -36, 0), player())).toBe(false); // lost in the dark
    expect(looks(at(0, -36, 0), player(), beam())).toBe(true);
    expect(looks(at(0, -12, 0), player({ pitch: 1.3 }))).toBe(false); // at the stars
  });

  it('notices the patch of light a beam makes', () => {
    const colliders = new Colliders(60);
    colliders.addPost(0, -20, 0.5);
    const light = make(colliders).update(1 / 30, at(12, -14, 0), player(), beam(), null);
    expect(light.kind).toBe('light');
    expect(away(light.position, { x: 0, z: 0 })).toBeLessThan(6);
  });
});

describe('disguise and voices', () => {
  it('is strained by a light in its face only while it talks, and recovers', () => {
    const disguise = new Disguise(config.disguise, () => {}, config.talk);
    const breaks = (seen) => {
      disguise.reset('hiker');
      for (let t = 0; t < 60; t += 0.05) if (disguise.update(0.05, seen)) return t;
      return null;
    };
    expect(breaks({ lit: 0.8, talks: true })).toBeGreaterThan(15);
    expect(breaks({ lit: 0.8 })).toBeNull();
    expect(breaks({ talks: true })).toBeNull();
    disguise.strain = 0.5;
    for (let t = 0; t < 40; t += 0.05) disguise.update(0.05, {});
    expect(disguise.strain).toBe(0);
  });

  it('has something to call at every stage, only what fits, and no line before the others had their turn', () => {
    for (const stage of [0, 1, 2, 3]) {
      const v = new Voices(config.lure, voices.lines, createRandom(5));
      const lines = Array.from({ length: 40 }, () => v.pick('lure', stage));
      const all = new Set(lines);
      expect(all.size, stage).toBeGreaterThan(1);
      expect([...all].every((line) => line.endsWith('-wrong')) === (stage === 3), stage).toBe(true);
      expect(new Set(lines.slice(0, all.size)).size, stage).toBe(all.size);
      expect(lines.every((line, i) => line !== lines[i - 1]), stage).toBe(true);
      expect(v.pick('leaving', stage), stage).toBeTruthy();
    }
  });
});

describe('whole hunts in the real forest', () => {
  beforeAll(() => realForest());
  const many = async (count, options, seconds, act) => {
    const hunts = [];
    for (let i = 1; i <= count; i++) {
      const hunt = await createHunt({ seed: i * 131, ...options });
      hunt.run(seconds, act(hunt, i));
      hunts.push(hunt);
    }
    return hunts;
  };

  it('wakes out of sight and calls within a few seconds, away from the cabin', async () => {
    for (let seed = 1; seed <= 25; seed++) {
      const { log, mimic, run, world, player } = await createHunt({ seed });
      expect(mimic.distance).toBeGreaterThan(config.lure.ring[0] * 0.8);
      expect(away(mimic.position, world.cabin.frame)).toBeGreaterThan(config.lure.fromCabin - 3);
      const { x, y, z } = mimic.position;
      expect(mimic.senses.free(player.state.eye, { x, y: y + 1.4, z })).toBe(false);
      run(6);
      expect(log.calls.length).toBeGreaterThan(0);
      expect(player.state.indoors).toBe(false);
    }
  });

  it('says the line it was given before any of its own, even to somebody who runs off or stands close', async () => {
    for (let seed = 1; seed <= 16; seed++) {
      const hunt = await createHunt({ seed });
      const { bus, log, mimic, player, run } = hunt;
      bus.emit('mimic:sleep', {});
      const { x, z } = player.state.position;
      const close = mimic.finder.nearest(x + 6 * Math.sin(seed), z + 6 * Math.cos(seed), 'true');
      bus.emit('mimic:wake', { boldness: 0, line: 'where-are-you', ...(seed % 2 ? { position: close } : {}) });
      log.calls.length = 0;
      run(9, seed % 2 ? () => {} : stroller(hunt, { sprint: true }), () => log.calls.length > 0 || mimic.machine.name === 'talk');
      if (mimic.machine.name !== 'talk') expect(log.calls).toEqual(['where-are-you']);
    }
  });

  it('never moves while the player looks once little is left of him, and never walks through anything', async () => {
    const hunts = await many(4, { boldness: 2 }, 200, (h) => {
      const act = stroller(h);
      return () => {
        act();
        const { mover, position } = h.mimic;
        const { height, stepOver } = config.body[mover.body];
        expect(h.world.colliders.roomAt(position.x, position.z, height, 1, stepOver)).toBeGreaterThan(0.1);
        expect(h.world.cabin.contains(position.x, position.z)).toBe(false);
        expect(Number.isFinite(position.x + position.z + mover.yaw)).toBe(true);
      };
    });
    for (const { log } of hunts) expect(log.movedWhileWatched).toBeLessThan(1e-9);
  });

  it('does not walk through trees, however often they move', async () => {
    const often = { every: [0.5, 1], unseenFor: 0.1, seenFor: 0.05 };
    let moves = 0;
    let longest = 0;
    for (let seed = 1; seed <= 3; seed++) {
      const hunt = await createHunt({ seed, boldness: 1, trees: often });
      const { mimic, player, world, game } = hunt;
      const act = survivor(hunt, seed);
      let inside = 0;
      hunt.run(200, () => {
        act();
        if (mimic.machine.name !== 'hunt') player.yaw += Math.sin(game.time * 0.5) * 1.8; // looks about, so that trees can move
        const { height, stepOver } = config.body[mimic.mover.body];
        inside = world.colliders.roomAt(mimic.position.x, mimic.position.z, height, 1, stepOver) > 0 ? 0 : inside + 1;
        longest = Math.max(longest, inside);
      });
      moves += hunt.shifting.moves;
    }
    expect(moves).toBeGreaterThan(20);
    expect(longest).toBeLessThan(30); // a second, to step out of a tree that lands right on it
  }, 20000);

  it('rises and screams before it charges as the giant it is', async () => {
    const hunt = await createHunt({ seed: 5, boldness: 3 });
    const { bus, mimic, run, log } = hunt;
    const at = mimic.finder.nearest(YARD.x + 9, YARD.z + 4, 'true');
    mimic.mover.place(at.x, at.z, 0);
    run(0.1);
    let screams = 0;
    bus.on('mimic:scream', () => screams++);
    log.calls.length = 0;
    mimic.machine.go(...mimic.strike());
    const from = { ...mimic.position };
    run(config.hunt.rears.seconds - 0.1);
    expect(screams).toBe(1);
    expect(log.calls).toEqual([]); // no words
    expect(mimic.act).toBe('call');
    expect(away(from, mimic.position)).toBeLessThan(0.01);
    run(4);
    expect(log.caught !== null || away(from, mimic.position) > 2).toBe(true);
  });

  it('means no harm as long as he is a man, whatever the player does', async () => {
    for (const boldness of [0, 1]) {
      const hunts = await many(6, { boldness }, 240, (h) => stroller(h, { sprint: true }));
      for (const { log, mimic } of hunts) {
        expect(log.caught).toBe(null);
        expect(log.hunts).toBe(0);
        expect(mimic.disguise.form).toBe('hiker');
      }
      expect(hunts.some(({ log }) => log.spent.stalk > 0)).toBe(boldness > 0);
    }
  });

  it('comes apart by itself, a little all the time and never less, and further with each stage', async () => {
    const hunt = await createHunt({ seed: 3 });
    const { bus, mimic, run } = hunt;
    let last = 0;
    const creep = (seconds) => run(seconds, () => {
      expect(mimic.melt).toBeGreaterThanOrEqual(last);
      last = mimic.melt;
    });
    expect(mimic.melt).toBe(0);
    creep(60);
    expect(mimic.melt).toBeGreaterThan(0.03);
    expect(mimic.melt).toBeLessThan(config.stages[1].melt);
    bus.emit('mimic:boldness', { boldness: 1 });
    creep(5);
    expect(mimic.melt).toBeGreaterThanOrEqual(config.stages[1].melt);
    bus.emit('mimic:boldness', { boldness: 2 });
    creep(200);
    expect(mimic.melt).toBeGreaterThanOrEqual(config.stages[2].melt);
    expect(mimic.melt).toBeLessThan(1);
  });

  it('changes before the player\'s eyes, or where nobody sees it, once its time as a man is up, and never back', async () => {
    const seen = await createHunt({ seed: 6, boldness: 2 });
    const at = seen.mimic.finder.nearest(YARD.x + 7, YARD.z + 4, 'true');
    seen.mimic.mover.place(at.x, at.z, 0);
    let shown = 0;
    seen.bus.on('mimic:revealed', () => shown++);
    seen.bus.emit('mimic:boldness', { boldness: 3 });
    seen.run(3, () => seen.lookAt(seen.mimic.position), () => shown > 0);
    expect(shown).toBe(1);
    expect(seen.mimic.disguise.form).toBe('true');

    const alone = await createHunt({ seed: 6, boldness: 2 });
    const far = alone.mimic.finder.nearest(-30, 0, 'true');
    alone.mimic.mover.place(far.x, far.z, 0);
    alone.bus.emit('mimic:boldness', { boldness: 3 });
    alone.run(config.disguise.turns - 3, () => {}, () => false);
    if (alone.mimic.disguise.form === 'hiker') alone.run(12, () => {}, () => false);
    expect(alone.mimic.disguise.form).toBe('true');
    alone.mimic.machine.go(...alone.mimic.giveUp());
    alone.run(20);
    expect(alone.mimic.disguise.form).toBe('true');
  });

  it('walks off at once when it gives up, so that they hear its steps go', async () => {
    for (let seed = 1; seed <= 4; seed++) {
      const { mimic, player, run } = await createHunt({ seed, boldness: 3 });
      const at = mimic.finder.nearest(YARD.x + 5, YARD.z + 3, 'true');
      mimic.mover.place(at.x, at.z, 0);
      player.stamina.effort = 0;
      run(0.1);
      mimic.machine.go(...mimic.giveUp());
      run(1);
      expect(mimic.mover.moving).toBe(true);
    }
  });

  it('comes to look when a stone lands nearby', async () => {
    const hunt = await createHunt({ seed: 4 });
    const { bus, mimic, run } = hunt;
    mimic.machine.go('patrol');
    const stone = mimic.finder.nearest(mimic.position.x + 8, mimic.position.z, 'hiker');
    bus.emit('noise:made', { position: { ...stone, y: 0 }, noise: 22, source: 'stone' });
    expect(mimic.machine.name).toBe('investigate');
    let nearest = Infinity;
    run(15, () => (nearest = Math.min(nearest, away(mimic.position, stone))));
    expect(nearest).toBeLessThan(4);
  });

  it('hunts on sight once it is the monster', async () => {
    const caught = [];
    for (const boldness of [0, 3]) {
      const hunts = await many(8, { boldness }, 240, (h) => stroller(h));
      caught.push(hunts.filter(({ log }) => log.caught !== null).length);
      if (boldness === 0) expect(hunts.some(({ log }) => log.spent.stalk > 0)).toBe(false);
    }
    expect(caught[0]).toBe(0);
    expect(caught[1]).toBeGreaterThan(4);
  });

  it('can be escaped by running off and hiding, but not always', async () => {
    // About half get away, but 20 nights are few.
    const hunts = await many(20, { boldness: 3 }, 480, (h, i) => survivor(h, i));
    const total = hunts.reduce((sum, { log }) => sum + log.hunts, 0);
    const escaped = hunts.reduce((sum, { log }) => sum + log.escapes, 0) / total;
    expect(total).toBeGreaterThan(6);
    expect(escaped).toBeGreaterThan(0.15);
    expect(escaped).toBeLessThan(0.9);
  }, 20000);

  // A hunt that begins right next to a hiding spot.
  const hide = async ({ seed, saw, breath = 0 }) => {
    const spot = { id: 'log', kind: 'log', position: { x: YARD.x, y: 0, z: YARD.z }, front: { x: YARD.x + 0.8, z: YARD.z } };
    const hunt = await createHunt({ seed, boldness: 1, spots: [spot] });
    const { bus, mimic, player, run, log } = hunt;
    const from = mimic.finder.nearest(YARD.x + 9, YARD.z + 4, 'true');
    mimic.mover.place(from.x, from.z, 0);
    mimic.spare = 0;
    mimic.machine.go('hunt');
    if (saw) run(0.7, () => {
      mimic.senses.awareness = 1;
      mimic.senses.sinceSeen = 0;
    });
    else mimic.senses.sinceSeen = 9;
    bus.emit('player:hidden', { hidden: true, spot });
    run(40, () => (player.stamina.effort = breath));
    return log;
  };
  it('drags the player out of a spot it saw them enter, and may miss one it did not', async () => {
    let [saw, missed] = [0, 0];
    for (let seed = 1; seed <= 8; seed++) {
      if ((await hide({ seed, saw: true })).caught !== null) saw++;
      if ((await hide({ seed, saw: false })).caught === null) missed++;
    }
    expect(saw).toBeGreaterThanOrEqual(6);
    expect(missed).toBeGreaterThanOrEqual(4);
  });

  it('gets at each hiding place in the cabin through a window', async () => {
    const { mimic, world } = await createHunt({ at: 'cabin' });
    const spots = world.hidingSpots.filter(({ position }) => world.cabin.contains(position.x, position.z));
    expect(spots).toHaveLength(2);
    for (const spot of spots) {
      const { opening, stand } = mimic.approach(spot);
      expect(opening.kind).toBe('window');
      expect(mimic.finder.canStand(stand.x, stand.z, 'true')).toBe(true);
    }
    expect(mimic.approach({ position: world.cabin.frame.toWorld(-3, -1.5) })).toBeNull(); // the corner by the hearth is out of its reach
  });

  // It is bent down to the first window when the player, across the room, gets
  // into the wardrobe or under the bed. Or it is still far off in the trees.
  const hideInCabin = async ({ seed, saw, boldness = 1, light = false }) => {
    const hunt = await createHunt({ seed, boldness, at: 'cabin' });
    const { mimic, player, world, things, run, lamp, log } = hunt;
    const spot = world.hidingSpots[seed % 2];
    const { frame, openings } = world.cabin;
    const from = saw ? { x: openings[0].outX, z: openings[0].outZ } : { x: 10, z: 36 };
    const at = mimic.finder.nearest(from.x, from.z, 'true');
    mimic.disguise.reset('true');
    mimic.mover.body = 'true';
    mimic.mover.place(at.x, at.z, 0);
    mimic.machine.go('hunt');
    lamp(saw);
    if (saw) {
      Object.assign(player.body.position, frame.toWorld(-2.35, 1.2));
      run(4, () => {}, () => mimic.window && mimic.senses.tracks);
      expect(mimic.window.opening).toBe(openings[0]);
    }
    Object.assign(player.body.position, { x: spot.front.x, z: spot.front.z });
    run(0.2);
    things.get(`hide ${spot.id}`).tap();
    lamp(light);
    run(2);
    expect(mimic.hidden).toBe(spot);
    expect(!!mimic.sawHide).toBe(saw);
    run(60);
    return log.caught !== null;
  };
  it('looks into the wardrobe or under the bed if it saw you go there, and seldom if it did not', async () => {
    let [saw, missed] = [0, 0];
    for (let seed = 1; seed <= 12; seed++) {
      if (await hideInCabin({ seed, saw: true })) saw++;
      if (!(await hideInCabin({ seed, saw: false }))) missed++;
    }
    expect(saw).toBeGreaterThanOrEqual(9);
    expect(missed).toBeGreaterThanOrEqual(9);
  });

  it('leaves the player alone indoors while the fire burns, and reaches in when it is out', async () => {
    const warm = await createHunt({ seed: 3, boldness: 3, at: 'cabin', fire: true });
    warm.run(240);
    expect(warm.log.caught).toBeNull();
    expect(warm.log.hunts).toBe(0);

    let reached = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const cold = await createHunt({ seed, boldness: 3, at: 'cabin' });
      cold.lamp(true);
      cold.run(240, () => {}, () => cold.mimic.act === 'reach' || cold.log.caught !== null);
      if (cold.mimic.act === 'reach') reached++;
    }
    expect(reached).toBeGreaterThanOrEqual(3);
  });

  it('starts afresh when woken again, and can be put away', async () => {
    const hunt = await createHunt({ seed: 2, boldness: 3 });
    const { bus, mimic, run, log } = hunt;
    run(400, stroller(hunt));
    expect(log.caught).not.toBeNull();
    bus.emit('mimic:wake', { boldness: 0 });
    expect([mimic.machine.name, mimic.disguise.form, mimic.disguise.unfold]).toEqual(['lure', 'hiker', 0]);
    bus.emit('mimic:sleep');
    let sent = null;
    bus.on('mimic:moved', (state) => (sent = state));
    run(5, () => {}, () => false);
    expect(mimic.active).toBe(false);
    expect(sent).toBeNull();
  });
});
