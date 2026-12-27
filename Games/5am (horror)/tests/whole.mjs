// whole.mjs
// @version 0.9.0
// The whole way out in one go, on foot and with real keys: out of the cabin, to
// the shed, the camp and the lookout, back to the truck, through the gate and
// down the road. The mimic is kept asleep. So this shows that every way is open,
// that a player is never stuck, and how long the night takes at least.
//
//   npm run build && node tests/whole.mjs

import { openTruck } from './truck.js';

const { page, check, finish, play, press, now, steps } = await openTruck();

// A way finder for the player, who fits through less than the mimic, and also
// goes indoors. It walks with the W key held and turns towards the next point.
await page.evaluate(() => {
  const { bus, mimic, world, player, game } = window.horror;
  bus.on('mimic:wake', () => bus.emit('mimic:sleep', {}));
  bus.emit('mimic:sleep', {});
  window.clock = 0;
  window.walked = 0;
  window.walk = (points, seconds) => {
    const rest = [...points];
    let from = null;
    let still = 0;
    for (let i = 0; i < seconds * 60 && rest.length; i++) {
      const { x, z } = player.state.position;
      if (i % 90 === 0) {
        still = from && Math.hypot(x - from.x, z - from.z) < 0.4 ? still + 1 : 0;
        if (from) window.walked += Math.hypot(x - from.x, z - from.z);
        from = { x, z };
        if (still === 2) break; // three seconds on one spot
      }
      const [to] = rest;
      if (Math.hypot(to.x - x, to.z - z) < 0.4) rest.shift();
      player.yaw = Math.atan2(x - to.x, z - to.z);
      player.pitch = 0;
      game.step(1 / 60);
      window.clock += 1 / 60;
    }
    const { x, z } = player.state.position;
    return { left: rest.length, x, z };
  };
  window.wayTo = (to) => {
    const finder = new mimic.finder.constructor(world.colliders, { player: { radius: 0.3, height: 1.75, stepOver: 0.3 } });
    const from = { ...player.state.position };
    return finder.find(from, to, 'player');
  };
});

const words = ({ left, x, z }) => (left ? `stuck at ${x.toFixed(1)}, ${z.toFixed(1)} with ${left} points left` : `at ${x.toFixed(1)}, ${z.toFixed(1)}`);
const walk = async (points, seconds = 40) => {
  await page.keyboard.down('KeyW');
  const end = await page.evaluate(({ points, seconds }) => window.walk(points, seconds), { points, seconds });
  await page.keyboard.up('KeyW');
  await play(0.4);
  return end;
};
const ofPlace = (id, points) => page.evaluate(({ id, points }) => {
  const { world } = window.horror;
  const { frame } = id === 'cabin' ? world.cabin : id === 'truck' ? { frame: { toWorld: (x, z) => world.truck.toWorld([x, 0, z]) } } : world.places.find((p) => p.id === id);
  return points.map(([x, z]) => { const p = frame.toWorld(x, z); return { x: p.x, z: p.z }; });
}, { id, points });
const walkTo = async (id, at, seconds = 90) => {
  const [to] = await ofPlace(id, [at]);
  const way = await page.evaluate((to) => window.wayTo(to), to);
  return way ? walk(way, seconds) : { left: 1, ...(await page.evaluate(() => window.horror.player.state.position)) };
};
// Looks at something lying about, and takes it.
const take = async (kind) => {
  await page.evaluate((kind) => {
    const { player, world } = window.horror;
    const { at } = world.props.loose.find((thing) => thing.kind === kind);
    const { eye } = player.state;
    player.yaw = Math.atan2(eye.x - at.x, eye.z - at.z);
    player.pitch = Math.atan2(at.y - eye.y, Math.hypot(at.x - eye.x, at.z - eye.z));
  }, kind);
  await play(0.4);
  const { hint } = await now();
  await press('KeyE');
  await play(0.4);
  return { hint, got: (await now()).items[kind] === 1 };
};
const lookAt = async (id, [x, y, z]) => {
  const [at] = await ofPlace(id, [[x, z]]);
  await page.evaluate(({ id, at, y }) => {
    const { player, world } = window.horror;
    const { floor } = id === 'cabin' ? world.cabin : world.places.find((p) => p.id === id);
    const { eye } = player.state;
    player.yaw = Math.atan2(eye.x - at.x, eye.z - at.z);
    player.pitch = Math.atan2(floor + y - eye.y, Math.hypot(at.x - eye.x, at.z - eye.z));
  }, { id, at, y });
  await play(0.3);
};

// ------------------------------------------------------ out of the cabin
const door = await page.evaluate(() => {
  const { world: { cabin: { frame, openings } } } = window.horror;
  const { x, z } = openings.find(({ kind }) => kind === 'door');
  return frame.toLocal(x, z);
});
let end = await walk(await ofPlace('cabin', [[-0.4, 1.95], [door.x, door.z - 0.8]]), 12);
await lookAt('cabin', [door.x, 1.1, door.z]);
let s = await now();
check('you walk from the couch to the door', !end.left && /door/.test(s.focus ?? ''), `${words(end)}, "${s.hint}"`);
await press('KeyE');
await play(1.6);
end = await walk(await ofPlace('cabin', [[door.x, door.z + 0.6], [door.x, door.z + 3.2]]), 8);
check('and out into the yard', !end.left, words(end));

// ------------------------------------------------------ the battery
await page.keyboard.press('KeyF');
end = await walkTo('shed', [-0.86, 2.1]);
check('on foot to the shed', !end.left, words(end));
await lookAt('shed', [-0.6, 1, 1.4]);
await press('KeyE');
await play(1.5);
end = await walk(await ofPlace('shed', [[-0.86, 1.2], [-0.5, 0.1], [0.4, -0.25]]), 8);
let took = await take('truckBattery');
check('the battery is yours', !end.left && took.got, `${words(end)}, "${took.hint}"`);
end = await walk(await ofPlace('shed', [[-0.5, 0.1], [-0.86, 1.2], [-0.86, 2.6]]), 10);
check('out of the shed again', !end.left, words(end));

// ------------------------------------------------------ the fuel
end = await walkTo('camp', [3.15, -3.7]);
took = await take('fuelCan');
check('on foot to the camp, and the fuel is yours', !end.left && took.got, `${words(end)}, "${took.hint}"`);

// ------------------------------------------------------ the key
end = await walkTo('lookout', [0, 12.2], 120);
check('on foot to the lookout', !end.left, words(end));
end = await walk(await ofPlace('lookout', [[0, 1.3], [0.35, -0.4]]), 20);
took = await take('gateKey');
check('up the stair, and the key is yours', !end.left && took.got, `${words(end)}, "${took.hint}"`);
end = await walk(await ofPlace('lookout', [[0, 0.6], [0, 1.3], [0, 12.2]]), 20);
check('down again', !end.left, words(end));

// ------------------------------------------------------ the truck
end = await walkTo('truck', [0.4, 3.9], 120);
check('on foot back to the truck', !end.left, words(end));
await steps.battery();
await steps.fuel();
await steps.gate();
s = await now();
check('battery in, fuel in, gate open', s.missing === null && s.log.some(([t]) => t === 'gate:opened'), `missing: ${s.missing}`);
const waited = await steps.start();
check('the engine runs', (await now()).running, `${waited.toFixed(1)} s`);
await page.keyboard.down('KeyW');
let escaped = false;
for (let i = 0; i < 60 && !escaped; i++) {
  await play(2);
  escaped = (await now()).log.some(([t]) => t === 'story:escaped');
}
await page.keyboard.up('KeyW');
const told = await page.locator('#screen').innerText();
check('you drive out, and the start screen says so', escaped && /You drove out at \d/.test(told), told.match(/You drove out[^\n]*/)?.[0]);
const { clock, walked } = await page.evaluate(() => ({ clock: window.clock, walked: window.walked }));
check('the way is long enough for a night, and not too long', walked > 200 && walked < 700, `${walked.toFixed(0)} m on foot, ${(clock / 60).toFixed(1)} minutes of walking`);
await finish();
