// hunt.js
// @version 0.9.0
// Plays the mimic against made-up players in the real forest, without drawing.
// The player, stamina, flashlight and mimic are the ones from the game.

import * as THREE from 'three';
import { Mimic } from '../src/ai/Mimic.js';
import { gatherWords } from '../src/ai/Talks.js';
import flashlightConfig from '../src/config/flashlight.json';
import forestConfig from '../src/config/forest.json';
import interactionConfig from '../src/config/interaction.json';
import mimicConfig from '../src/config/mimic.json';
import playerConfig from '../src/config/player.json';
import talk from '../src/config/talk.json';
import voices from '../src/config/voices.json';
import { EventBus } from '../src/core/EventBus.js';
import { createRandom } from '../src/core/math.js';
import { ShiftingTrees } from '../src/events/ShiftingTrees.js';
import { Doors } from '../src/interaction/Doors.js';
import { Hiding } from '../src/interaction/Hiding.js';
import { Caught } from '../src/player/Caught.js';
import { Flashlight } from '../src/player/Flashlight.js';
import { PlayerController } from '../src/player/PlayerController.js';
import { realForest } from './forest.js';

const FRAME = 1 / 30;
export const YARD = { x: 4, z: 27.5, yaw: 0 }; // where the trail starts

// spots: hiding places to use instead of the real ones. trees: also plant the
// ones that move while nobody looks, in a forest of its own.
export async function createHunt({ seed = 1, boldness = 0, at = YARD, spots = null, fire = false, trees = false } = {}) {
  const world = await realForest({ own: trees });
  const bus = new EventBus();
  const keys = new Set();
  const input = { held: (key) => keys.has(key), axis: (a, b) => (keys.has(b) ? 1 : 0) - (keys.has(a) ? 1 : 0), takeLook: () => ({ x: 0, y: 0 }) };
  const camera = new THREE.PerspectiveCamera();
  const things = new Map(); // what the player could use, by name
  bus.on('use:offer', ({ thing }) => things.set(thing.id, thing));
  const doors = new Doors(bus, interactionConfig, playerConfig.body);
  const hiding = new Hiding(bus, interactionConfig.hiding);
  const player = new PlayerController(bus, input, camera, playerConfig);
  const flashlight = new Flashlight(bus, new THREE.Scene(), camera, flashlightConfig);
  const mimic = new Mimic(bus, mimicConfig, gatherWords(voices, talk), seed);
  new Caught(bus, mimicConfig.caught);
  const log = { states: [], calls: [], steps: 0, spent: {}, caught: null, movedWhileWatched: 0, hunts: 0, nearest: Infinity, escapes: 0 };
  bus.on('mimic:state', ({ state, from }) => {
    log.states.push(`${from} > ${state}`);
    if (state === 'hunt' && from !== 'search') log.hunts++;
    if (from === 'search' && state === 'patrol') log.escapes++;
  });
  bus.on('mimic:call', (call) => call.line && log.calls.push(call.line));
  bus.on('mimic:footstep', () => log.steps++);

  const shifting = trees ? new ShiftingTrees(bus, camera, { ...forestConfig.shifting, seed, ...trees }) : null;
  shifting?.plant({ ...world.world, materials: world.world.forestMaterials });

  const game = { state: 'playing', time: 0 };
  bus.on('mimic:caught', () => (log.caught ??= game.time));
  for (const leaf of world.leaves ?? []) world.colliders.remove(leaf); // the door of the last hunt
  bus.emit('world:ready', { ...world, spawn: at === 'cabin' ? world.spawn : at, hidingSpots: spots ?? world.hidingSpots });
  world.leaves = doors.list.map(({ solid }) => solid);
  bus.emit('fire:changed', { burning: fire });

  const step = () => {
    game.time += FRAME;
    doors.update(FRAME);
    hiding.update(FRAME);
    player.update(FRAME, game);
    flashlight.update(FRAME);
    shifting?.update(FRAME);
    const before = { ...mimic.position };
    const watched = mimic.senses.watched && mimic.disguise.unfold === 0;
    mimic.update(FRAME, game);
    log.spent[mimic.machine.name] = (log.spent[mimic.machine.name] ?? 0) + FRAME;
    log.nearest = Math.min(log.nearest, mimic.distance);
    if (watched && mimic.senses.watched) log.movedWhileWatched += Math.hypot(mimic.position.x - before.x, mimic.position.z - before.z);
  };
  // Runs for some seconds, or until `until` says so. act(time) moves the player.
  const run = (seconds, act = () => {}, until = () => log.caught !== null) => {
    const end = game.time + seconds;
    while (game.time < end && !until()) {
      act(game.time);
      step();
    }
  };
  const hold = (...names) => {
    keys.clear();
    names.forEach((name) => keys.add(name));
  };
  const lamp = (on) => flashlight.battery.on !== on && bus.emit('input:action', { action: 'flashlight' });
  const crouch = (on) => (player.body.wantsCrouch = on);
  const lookAt = (point) => (player.yaw = Math.atan2(player.body.position.x - point.x, player.body.position.z - point.z));
  run(0.1);
  bus.emit('mimic:wake', { boldness });
  return { bus, camera, player, flashlight, mimic, shifting, doors, hiding, things, log, game, world, run, hold, lamp, crouch, lookAt };
}

// ------------------------------------------------------------ made-up players

// Walks the trail with the light on and never reacts.
export function stroller(hunt, { light = true, sprint = false } = {}) {
  const { loop } = hunt.world.terrain;
  let next = loop.reduce((best, p, i) => (Math.hypot(p.x - YARD.x, p.z - YARD.z) < Math.hypot(loop[best].x - YARD.x, loop[best].z - YARD.z) ? i : best), 0);
  hunt.lamp(light);
  return () => {
    const { position } = hunt.player.body;
    while (Math.hypot(loop[next].x - position.x, loop[next].z - position.z) < 1.5) next = (next + 1) % loop.length;
    hunt.lookAt(loop[next]);
    const stuckLog = Math.hypot(position.x - 17.6, position.z + 4.28) < 2.6;
    hunt.crouch(stuckLog);
    hunt.hold('forward', ...(sprint && !stuckLog ? ['sprint'] : []));
  };
}

// Walks the trail, and when hunted runs with the light off, then hides behind
// trees, crouched and still, until it has gone.
export function survivor(hunt, seed = 1) {
  const random = createRandom(seed);
  const walk = stroller(hunt);
  const { player, mimic, world } = hunt;
  let calm = 0;
  let to = null;
  let repick = 0;
  const side = random.sign() * 1.2;
  return () => {
    const { name } = mimic.machine;
    const danger = name === 'hunt' || (name === 'search' && mimic.distance < 25) || (name !== 'hunt' && mimic.disguise.unfold > 0 && mimic.distance < 18);
    calm = danger ? 0 : calm + FRAME;
    if (calm > 6) {
      hunt.lamp(true);
      walk();
      return;
    }
    hunt.lamp(false);
    const { position } = player.body;
    if (name === 'hunt' && (mimic.senses.tracks || mimic.distance < 7 || (mimic.distance < 18 && player.stamina.level > 0.4))) {
      // Run away from it, weaving round trees and thickets.
      if ((repick -= FRAME) < 0 || !to) {
        repick = 1.2;
        const away = Math.atan2(position.x - mimic.position.x, position.z - mimic.position.z);
        let best = -Infinity;
        for (let i = 0; i < 12; i++) {
          const turn = away + random.range(-1.1, 1.1);
          const p = { x: position.x + Math.sin(turn) * 9, z: position.z + Math.cos(turn) * 9 };
          if (Math.hypot(p.x, p.z) > 46) continue;
          const brush = [3, 6, 9].reduce((sum, d) => sum + world.colliders.brushAt(position.x + Math.sin(turn) * d, position.z + Math.cos(turn) * d, 0.3), 0) / 3;
          const score = -brush + (mimic.finder.clear(position, p, 'hiker') ? 1 : 0) + (mimic.finder.canStand(p.x, p.z, 'true') ? 0 : 0.6) + random.next() * 0.5;
          if (score > best) [best, to] = [score, p];
        }
      }
      if (to) hunt.lookAt(to);
      hunt.crouch(false);
      hunt.hold('forward', 'sprint');
    } else {
      // Out of sight: walk off sideways, out of its way. Close by, get low.
      const near = mimic.distance < 9;
      hunt.crouch(near);
      if (mimic.distance < 24 && !(near && mimic.distance < 5)) {
        const away = Math.atan2(position.x - mimic.position.x, position.z - mimic.position.z) + side;
        hunt.lookAt({ x: position.x + Math.sin(away) * 5, z: position.z + Math.cos(away) * 5 });
        hunt.hold('forward');
      } else hunt.hold();
    }
  };
}
