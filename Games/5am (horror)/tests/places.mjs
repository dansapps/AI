// places.mjs
// @version 0.9.0
// Goes to the ranger's shed and the logging camp with real keys: walks the path
// to the shed, opens it, reads and takes what is there, and hides in both lockers.
//
//   npm run build && node tests/places.mjs [folder for pictures]

import { mkdirSync, writeFileSync } from 'node:fs';
import { openGame } from './browser.mjs';

const { page, check, finish, begin, play, stand, press } = await openGame({ width: 960, height: 600 });
const folder = process.argv[2];
if (folder) mkdirSync(folder, { recursive: true });
await begin();
await page.evaluate(() => {
  const log = (window.horror.log = []);
  for (const type of ['item:taken', 'note:opened', 'player:hidden', 'noise:made', 'door:started']) window.horror.bus.on(type, (e) => log.push([type, e.kind ?? e.id ?? e.source ?? e.hidden, e.noise]));
});
const now = (id) => page.evaluate((id) => {
  const { interactor, inventory, notes, hiding, player, world, log, renderer, atmosphere } = window.horror;
  const hint = document.getElementById('hint');
  const { eye, position, stance } = player.state;
  const place = world.places.find((p) => p.id === id);
  return {
    focus: interactor.focus?.thing.id ?? null, items: { ...inventory.items }, reading: notes.reading, hidden: hiding.spot?.id ?? null, stance,
    indoors: place.contains?.(position.x, position.z) ?? false, shelter: world.shelter,
    hint: hint.classList.contains('shown') ? hint.innerText.replace(/\s+/g, ' ').trim() : '',
    at: place.frame.toLocal(eye.x, eye.z), eye: eye.y - place.floor, above: position.y - place.floor, building: world.building.id ?? 'cabin', log: log.splice(0), errors: renderer.webgl.getContext().getError(),
  };
}, id);
const picture = async (name) => {
  const { url, seen } = await page.evaluate(() => {
    const { renderer, game } = window.horror;
    renderer.render(8, game.time);
    return { url: renderer.canvas.toDataURL('image/jpeg', 0.92), seen: renderer.seen() };
  });
  if (folder) writeFileSync(`${folder}/${name}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
  return seen;
};
// Holds W and turns towards each of these points in turn, like a player following a path.
const walkTo = async (points, seconds) => {
  await page.keyboard.down('KeyW');
  const left = await page.evaluate(({ points, seconds }) => {
    const { game, player } = window.horror;
    const rest = [...points];
    for (let i = 0; i < seconds * 60 && rest.length; i++) {
      const { x, z } = player.state.position;
      const [tx, tz] = rest[0];
      if (Math.hypot(tx - x, tz - z) < 0.45) rest.shift();
      player.yaw = Math.atan2(x - tx, z - tz);
      game.step(1 / 60);
    }
    return rest.length;
  }, { points, seconds });
  await page.keyboard.up('KeyW');
  await play(0.6);
  return left;
};
const world = (id, points) => page.evaluate(({ id, points }) => {
  const { frame } = window.horror.world.places.find((p) => p.id === id);
  return points.map(([x, z]) => { const p = frame.toWorld(x, z); return [p.x, p.z]; });
}, { id, points });

// ------------------------------------------------------------------ the shed

await page.evaluate(() => { const { player } = window.horror; Object.assign(player.body.position, { x: 10.6, z: 12.4 }); });
await play(0.3);
const spur = await page.evaluate(() => window.horror.world.config.trail.spurs.shed);
let left = await walkTo([...spur, ...await world('shed', [[-0.86, 2.1]])], 20);
let s = await now('shed');
check('the path leads from the trail to the door of the shed', left === 0, `${left} points left, at ${s.at.x.toFixed(1)}, ${s.at.z.toFixed(1)}`);
await stand(-0.86, 2.25, [-0.6, 1, 1.4], 'shed');
await picture('shed-door');
s = await now('shed');
check('its door can be used', /door/.test(s.focus ?? '') && /E/.test(s.hint), `${s.focus}, "${s.hint}"`);
check('standing before it, you are not indoors yet', !s.indoors && s.building === 'shed', s.building);
await press('KeyE');
await play(1.5);
left = await walkTo(await world('shed', [[-0.86, 1.2], [-0.7, 0.1]]), 6);
s = await now('shed');
check('and you can walk in', left === 0 && s.indoors && s.above > -0.05 && s.building === 'shed', `at ${s.at.x.toFixed(1)}, ${s.at.z.toFixed(1)}, ${s.above.toFixed(2)} m above its floor`);

const open = s.shelter;
await stand(0.1, 0, [-0.7, 1, 1.4], 'shed'); // clear of the leaf, which opens inwards
await press('KeyQ');
await play(1.5);
s = await now('shed');
check('shutting the door keeps the forest’s sounds out', open < 0.9 && s.shelter === 1, `${open.toFixed(2)} open, ${s.shelter.toFixed(2)} shut`);

await page.keyboard.press('KeyF');
await stand(0.1, -0.3, [0.12, 0.862, -1.06], 'shed');
await play(0.4);
s = await now('shed');
check('Walt’s log lies on the bench', s.focus === 'note walt-log' && /read/.test(s.hint), `${s.focus}, "${s.hint}"`);
await press('KeyE');
await play(1);
await picture('shed-log');
s = await now('shed');
check('and can be read', s.reading === 'walt-log');
await press('KeyQ');
await play(0.8);

await stand(0.5, -0.3, [0.56, 0.95, -1.04], 'shed');
await play(0.4);
s = await now('shed');
await picture('shed-battery');
check('the truck battery stands beside it', s.focus === 'battery-shed' && /battery/.test(s.hint), `${s.focus}, "${s.hint}"`);
s.log.length = 0;
await press('KeyE');
s = await now('shed');
check('E takes it, and that can be heard', s.items.truckBattery === 1 && s.log.some(([type, , noise]) => type === 'noise:made' && noise === 5), s.hint);
await stand(-0.75, 0.5, [-0.6, 1, 1.4], 'shed');
await press('KeyE');
await play(1.5);
left = await walkTo(await world('shed', [[-0.75, 0.1], [-0.86, 1.2], [-0.86, 2.6]]), 8);
s = await now('shed');
check('and you get out again', left === 0 && !s.indoors);

// ------------------------------------------------------------------ the camp

await stand(-3.6, -0.6, [0.5, 1.2, -5], 'camp');
await picture('camp-shelter');
await stand(-1.42, -3.62, [-1.42, 0.77, -4.18], 'camp');
await play(0.4);
s = await now('camp');
check('a page lies on the table at the camp', s.focus === 'note crew', `${s.focus}, "${s.hint}"`);
await press('KeyE');
await play(1);
await picture('camp-note');
s = await now('camp');
check('and can be read', s.reading === 'crew');
await press('KeyE');
await play(0.8);

await stand(3.15, -3.7, [3.3, 0.52, -4.72], 'camp');
await play(0.4);
s = await now('camp');
await picture('camp-can');
check('the fuel can stands by the drums', s.focus === 'can-camp' && /fuel can/.test(s.hint), `${s.focus}, "${s.hint}"`);
await press('Mouse0');
s = await now('camp');
check('a click takes it', s.items.fuelCan === 1 && s.log.some(([type, , noise]) => type === 'noise:made' && noise === 7), s.hint);
await stand(2.4, -1.4, [2.4, 1.3, -6], 'camp');
await page.keyboard.down('Tab');
await play(0.9);
await picture('carried');
await page.keyboard.up('Tab');
await play(0.5);
await page.keyboard.press('KeyF');

for (const [id, x] of [['locker-left', 0.68], ['locker-right', 1.34]]) {
  for (const out of ['KeyW', 'KeyE']) {
    await play(2);
    await stand(x, -3.9, [x, 1.3, -5], 'camp');
    await play(0.4);
    const before = await now('camp');
    await press('KeyE');
    await play(2.2);
    s = await now('camp');
    check(`${id} hides you`, before.focus === `hide ${id}` && s.hidden === id && s.stance === 'stand', `"${before.hint}", eyes ${s.eye.toFixed(2)} m up`);
    if (out === 'KeyW') {
      const seen = await picture(id);
      check('you can see out through the slits', seen > 0.0005, seen.toFixed(4));
    }
    await press(out, 0.1);
    await play(2);
    s = await now('camp');
    check(`${out === 'KeyW' ? 'walking' : 'E'} gets you out again`, s.hidden === null && s.at.z > -4.6 && Math.abs(s.eye - 1.66) < 0.08, `at ${s.at.x.toFixed(1)}, ${s.at.z.toFixed(1)}`);
  }
}

// ------------------------------------------------------------------ the sounds

const sounds = await page.evaluate(async () => {
  const { audio, bus, player } = window.horror;
  const { context } = audio;
  await context.resume();
  const meter = new AnalyserNode(context, { fftSize: 2048 });
  audio.buses.effects.connect(meter);
  const samples = new Float32Array(2048);
  const { eye } = player.state;
  const position = { x: eye.x, y: eye.y - 0.6, z: eye.z - 0.8 };
  const all = {
    battery: () => bus.emit('item:taken', { kind: 'truckBattery', position }),
    can: () => bus.emit('item:taken', { kind: 'fuelCan', position }),
    'locker in': () => bus.emit('hiding:moved', { id: 'x', kind: 'locker', way: 'in', position }),
    'locker shut': () => bus.emit('hiding:moved', { id: 'x', kind: 'locker', way: 'shut', position }),
  };
  const levels = {};
  for (const [name, make] of Object.entries(all)) {
    await new Promise((r) => setTimeout(r, 900));
    make();
    let peak = 0;
    const until = performance.now() + 900;
    while (performance.now() < until) {
      meter.getFloatTimeDomainData(samples);
      for (const v of samples) peak = Math.max(peak, Math.abs(v));
      await new Promise((r) => setTimeout(r, 10));
    }
    levels[name] = peak;
  }
  return levels;
});
const list = Object.entries(sounds);
check('battery, can and lockers make a fitting sound', list.every(([, peak]) => peak > 0.03 && peak < 0.75), list.map(([name, peak]) => `${name} ${peak.toFixed(2)}`).join(', '));
check('the picture still draws without errors', (await now('camp')).errors === 0);

await finish();
