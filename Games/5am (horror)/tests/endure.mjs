// endure.mjs
// @version 0.10.0
// Longer play than play.mjs: walks the whole trail, goes from the couch to the
// gate and back, then plays ten minutes of random input, looking for places to
// get stuck, broken numbers and memory leaks.
//
//   npm run build && node tests/endure.mjs

import { openGame } from './browser.mjs';

const { page, check, finish } = await openGame({ width: 320, height: 200 });
await page.evaluate(() => window.horror.game.setState('playing'));

// The whole trail, steered along its middle, crouching for the leaning trunk.
const lap = await page.evaluate(() => {
  const { game, input, player, world } = window.horror;
  const { loop } = world.terrain;
  const real = input.held;
  input.held = (action) => action === 'forward';
  const { x: trunkX, z: trunkZ } = world.config.duckUnder;
  Object.assign(player.body.position, loop[0]);
  let next = 4;
  let seconds = 0;
  let highest = 0;
  while (next < loop.length && seconds < 300) {
    const { x, z } = player.body.position;
    const goal = loop[next];
    if (Math.hypot(goal.x - x, goal.z - z) < 1.2) next++;
    player.yaw = Math.atan2(-(goal.x - x), -(goal.z - z));
    player.body.wantsCrouch = Math.hypot(trunkX - x, trunkZ - z) < 3;
    game.step(1 / 60);
    seconds += 1 / 60;
    highest = Math.max(highest, Math.abs(player.state.position.y));
  }
  input.held = real;
  player.body.wantsCrouch = false;
  return { done: next >= loop.length, seconds, highest };
});
check('the whole trail can be walked', lap.done && lap.highest < 8, `${lap.seconds.toFixed(0)} s`);

// From the couch to the gate and back in, shutting the door behind you.
const trip = await page.evaluate(() => {
  const { game, input, player, world, doors, bus } = window.horror;
  const { frame } = world.cabin;
  const real = input.held;
  const down = new Set();
  input.held = (action) => down.has(action);
  const body = player.body.position;
  let seconds = 0;
  const step = () => {
    game.step(1 / 60);
    seconds += 1 / 60;
  };
  const wait = (s) => { for (let i = 0; i < s * 60; i++) step(); };
  const walk = (points) => {
    down.add('forward');
    for (const goal of points) {
      for (let i = 0; Math.hypot(goal.x - body.x, goal.z - body.z) > 0.35; i++) {
        if (i > 60 * 40) return false;
        player.yaw = Math.atan2(-(goal.x - body.x), -(goal.z - body.z));
        step();
      }
    }
    down.delete('forward');
    wait(0.5);
    return true;
  };
  const face = (x, z) => {
    const goal = frame.toWorld(x, z);
    player.yaw = Math.atan2(-(goal.x - body.x), -(goal.z - body.z));
    player.pitch = -0.25;
    step();
  };
  const tap = (action) => {
    down.add(action);
    bus.emit('input:action', { action });
    step();
    down.delete(action);
    wait(1.5);
  };
  const inside = [[-1.35, 1.45], [0.6, 1.6], [2.0, 2.1]].map(([x, z]) => frame.toWorld(x, z));
  const out = [[1.4, 2.0], [1.4, 4.0], [1.4, 6.4]].map(([x, z]) => frame.toWorld(x, z));
  const toGate = (p) => Math.hypot(p.x - world.gate.frame.x, p.z - world.gate.frame.z);
  const { lane } = world.terrain;
  // The truck stands in the middle of the road, so the way leads past its door.
  const { truck } = world;
  const [middle, beside] = [0, 2.1].map((x) => truck.toWorld([x, 0, 0]));
  const past = (p) => (Math.hypot(p.x - middle.x, p.z - middle.z) < 4.5 ? { x: p.x + beside.x - middle.x, z: p.z + beside.z - middle.z } : p);
  const road = lane.slice(0, lane.findIndex((p) => toGate(p) < 2.5) + 1).filter((_, i, all) => i % 6 === 0 || i === all.length - 1).map(past);
  Object.assign(body, inside[0]);
  const said = [];
  if (!walk(inside.slice(1))) said.push('stuck on the way to the door');
  face(1.4, 2.8);
  tap('use');
  if (doors.list[0].body.open < 0.8) said.push('the door did not open');
  if (!walk([...out, ...road])) said.push(`stuck outside at ${body.x.toFixed(1)}, ${body.z.toFixed(1)}`);
  const gate = toGate(body);
  if (gate > 4) said.push(`ended ${gate.toFixed(1)} m from the gate`);
  if (!walk([...road.toReversed(), ...out.toReversed(), inside[1]])) said.push(`stuck on the way back at ${body.x.toFixed(1)}, ${body.z.toFixed(1)}`);
  walk([frame.toWorld(1.4, 1.5)]);
  face(1.4, 2.8);
  tap('undo');
  if (doors.list[0].body.angle > 0) said.push('the door did not shut');
  if (!player.state.indoors) said.push('not back indoors');
  input.held = real;
  return { said, seconds };
});
check('from the couch to the gate and back, shutting the door behind you', !trip.said.length, trip.said.join(', ') || `${trip.seconds.toFixed(0)} s`);

// Ten minutes of random keys, turns and clicks, looking for anything that breaks.
const wild = await page.evaluate(() => {
  const { game, input, player, flashlight, inventory, renderer, bus } = window.horror;
  let hidden = 0;
  bus.on('player:hidden', (e) => (hidden += e.hidden ? 1 : 0));
  let seed = 99;
  const random = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const real = input.held;
  const down = new Set();
  input.held = (action) => down.has(action);
  let bad = null;
  let travelled = 0;
  let last = { ...player.body.position };
  for (let i = 0; i < 36000 && !bad; i++) {
    if (i % 40 === 0) {
      for (const action of ['forward', 'back', 'left', 'right', 'sprint']) if (random() < 0.4) down.has(action) ? down.delete(action) : down.add(action);
      if (random() < 0.12) bus.emit('input:action', { action: 'crouch' });
      if (random() < 0.12) bus.emit('input:action', { action: 'flashlight' });
      for (const action of ['use', 'undo']) {
        if (down.has(action)) down.delete(action);
        else if (random() < 0.3) {
          down.add(action);
          bus.emit('input:action', { action });
        }
      }
      if (random() < 0.02) flashlight.setBattery(random());
      if (random() < 0.05) bus.emit('input:action', { action: 'reload' });
      if (random() < 0.05) down.has('inventory') ? down.delete('inventory') : down.add('inventory');
      if (random() < 0.01) inventory.reset({ batteries: Math.floor(random() * 4), brassKey: Math.floor(random() * 2) });
      // Back to the cabin now and then, where most things to use are.
      if (random() < 0.03) Object.assign(player.body.position, window.horror.world.cabin.frame.toWorld(random() * 5 - 2.5, random() * 3 - 1));
    }
    player.yaw += (random() - 0.5) * 0.3;
    player.pitch = (random() - 0.5) * 2;
    game.step(random() < 0.05 ? 0.05 : 1 / 60);
    const s = player.state;
    const numbers = [s.position.x, s.position.y, s.position.z, s.eye.y, s.speed, s.stamina, s.effort, s.noise, flashlight.light.intensity, flashlight.beam.direction.x];
    if (!numbers.every(Number.isFinite)) bad = `not a number after ${i} steps: ${numbers}`;
    else if (Math.hypot(s.position.x, s.position.z) > 49.01) bad = 'left the map';
    else if (s.speed > 5.2) bad = `too fast, ${s.speed}`;
    else if (s.eye.y - s.position.y < (s.indoors ? 0.1 : 0.6) || s.eye.y - s.position.y > 1.9) bad = `eyes at ${s.eye.y - s.position.y} m`;
    travelled += Math.hypot(s.position.x - last.x, s.position.z - last.z);
    last = { x: s.position.x, z: s.position.z };
    if (i % 12000 === 11999) renderer.render(0.02, game.time);
  }
  input.held = real;
  // Shapes reach the graphics card the first time they are seen, so compare with
  // how many exist, not with how many were there at the start.
  const shapes = new Set();
  renderer.scene.traverse((o) => o.geometry && shapes.add(o.geometry));
  const { geometries, textures } = renderer.webgl.info.memory;
  return { bad, travelled, hidden, geometries, textures, extra: geometries - shapes.size };
});
check('ten minutes of random play break nothing', !wild.bad && wild.travelled > 100 && wild.extra <= 3 && wild.textures < 60, wild.bad ?? `${Math.round(wild.travelled)} m walked, ${wild.hidden} times hidden, ${wild.geometries} shapes and ${wild.textures} pictures in memory`);

await finish();
