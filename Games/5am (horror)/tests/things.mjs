// things.mjs
// @version 0.12.0
// Uses everything in the cabin with real keys: the letter, the coat, the locked
// drawer, spare batteries, and both hiding places.
//
//   npm run build && node tests/things.mjs

import { openGame } from './browser.mjs';

const { page, check, finish, begin, play, stand, press } = await openGame();
await begin();
await page.evaluate(() => {
  const { bus } = window.horror;
  const log = (window.horror.log = []);
  for (const type of ['item:taken', 'drawer:locked', 'drawer:unlocked', 'note:opened', 'note:closed', 'player:hidden', 'hiding:moved', 'flashlight:swap', 'use:say']) bus.on(type, (e) => log.push([type, e.text ?? e.id ?? e.kind ?? e.hidden]));
});
const now = () => page.evaluate(() => {
  const { interactor, inventory, notes, hiding, drawers, flashlight, player, world, log, renderer, scene } = window.horror;
  const hint = document.getElementById('hint');
  const { eye } = player.state;
  const at = world.cabin.frame.toLocal(eye.x, eye.z);
  return {
    focus: interactor.focus?.thing.id ?? null, items: { ...inventory.items }, reading: notes.reading, hidden: hiding.spot?.id ?? null, drawer: drawers.list[0].along,
    hint: hint.classList.contains('shown') ? hint.innerText.replace(/\s+/g, ' ').trim() : '', battery: flashlight.battery.level, on: flashlight.battery.on,
    x: at.x, z: at.z, eye: eye.y - world.cabin.floor, stance: player.state.stance, log: log.splice(0), errors: renderer.webgl.getContext().getError(), scene: Boolean(scene),
  };
});
// How much of the picture is as light as paper.
const pale = () => page.evaluate(() => {
  const { renderer, game } = window.horror;
  for (let i = 0; i < 3; i++) renderer.render(2, game.time);
  const small = new OffscreenCanvas(96, 60).getContext('2d', { willReadFrequently: true });
  small.drawImage(renderer.canvas, 0, 0, 96, 60);
  const { data } = small.getImageData(0, 0, 96, 60);
  let count = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] > 60 && data[i + 1] > 60 && data[i + 2] > 45) count++;
  return count / (data.length / 4);
});

// The letter on the desk.
await stand(0.3, -1.55, [0.27, 0.746, -2.4]);
await play(0.4);
let s = await now();
check('the letter can be read', s.focus === 'note walt' && s.hint === 'E read it', `${s.focus}, "${s.hint}"`);
const without = await pale();
await press('KeyE');
await play(0.8);
s = await now();
const withPaper = await pale();
check('E holds it up large enough to read, even in the dark', s.reading === 'walt' && withPaper > without + 0.12, `paper fills ${Math.round((withPaper - without) * 100)}% of the picture`);
await press('KeyQ');
await play(0.8);
s = await now();
check('Q puts it back', s.reading === null && (await pale()) < without + 0.03);

// Walt's map, on the wall by the door: taken along, and opened with M out in the forest.
await press('KeyM');
s = await now();
check('without the map M says where it is', s.reading === null && /by the cabin door/.test(s.hint), `"${s.hint}"`);
await play(4);
await stand(0.36, 1.7, [0.36, 1.5, 2.765]);
await play(0.4);
s = await now();
check('the map hangs beside the door', s.focus === 'note map' && s.hint === 'E take the map', `${s.focus}, "${s.hint}"`);
await press('KeyE');
await play(0.8);
s = await now();
check('E takes it and opens it, and says which key it is on', s.reading === 'map' && /^M folds the map/.test(s.hint), `"${s.hint}"`);
await press('KeyM');
await play(0.8);
check('M folds it', (await now()).reading === null);
const inForest = await page.evaluate(() => {
  const { player, world } = window.horror;
  const p = world.terrain.loop[Math.floor(world.terrain.loop.length * 0.4)];
  Object.assign(player.body.position, { x: p.x, z: p.z });
  return p;
});
await page.keyboard.press('KeyF');
await play(0.5);
const dark = await pale();
await press('KeyM');
await play(0.8);
s = await now();
const mapped = await pale();
check('and opens it again out on the trail, where it can be read by the flashlight', s.reading === 'map' && mapped > dark + 0.12, `it fills ${Math.round((mapped - dark) * 100)}% of the picture`);
// The arrow is where the player stands: look for its blue on the sheet itself.
const arrow = () => page.evaluate(() => {
  const { image } = window.horror.world.props.notes.find(({ keep }) => keep).paper.texture;
  const copy = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true });
  copy.drawImage(image, 0, 0);
  const { data, width } = copy.getImageData(0, 0, image.width, image.height);
  let [x, y, n] = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] > 40 || data[i + 2] < 100 || data[i + 2] - data[i] < 80) continue;
    x += (i / 4) % width;
    y += Math.floor(i / 4 / width);
    n++;
  }
  return { x: x / n, y: y / n, n };
});
const first = await arrow();
await page.keyboard.down('KeyW');
await play(3);
await page.keyboard.up('KeyW');
await play(0.5);
const second = await arrow();
const walked = await page.evaluate((from) => ({ x: window.horror.player.state.position.x - from.x, z: window.horror.player.state.position.z - from.z }), inForest);
const off = Math.hypot((second.x - first.x) / 10.2 - walked.x, (second.y - first.y) / 10.2 - walked.z);
check('an arrow on it follows the player', first.n > 300 && off < 1.2 && Math.hypot(walked.x, walked.z) > 1, `walked ${Math.hypot(walked.x, walked.z).toFixed(1)} m, the arrow is ${off.toFixed(1)} m off`);
await press('KeyM');
await page.keyboard.press('KeyF');
await play(0.6);

// The locked drawer, the coat with the key, and back.
await stand(0.42, -1.5, [0.41, 0.66, -2.2]);
await press('KeyE');
s = await now();
check('the drawer is locked, and the game says so', s.focus === 'drawer desk' && s.drawer === 0 && s.log.some(([t]) => t === 'drawer:locked') && /Locked/.test(s.hint), `"${s.hint}"`);
await stand(-0.9, 1.75, [-0.95, 1.12, 2.62]);
await press('KeyE');
s = await now();
check('the raincoat has a key in its pocket', s.items.brassKey === 1, `${s.focus}, "${s.hint}"`);
await stand(0.42, -1.5, [0.41, 0.66, -2.2]);
await play(3);
s = await now();
const offered = s.hint;
await press('KeyE');
await play(1);
s = await now();
check('the key opens the drawer', s.drawer === 1 && /unlock it/.test(offered), `"${offered}"`);
const inside = await page.evaluate(() => {
  const { world } = window.horror;
  const local = ({ at }) => { const p = world.cabin.frame.toLocal(at.x, at.z); return [p.x, at.y - world.cabin.floor, p.z]; };
  return { cells: local(world.props.loose.find((t) => t.inside)), page: local(world.props.notes.find((n) => n.inside)) };
});
await stand(0.42, -1.35, inside.cells);
await press('Mouse0');
s = await now();
check('a click takes the batteries out of it', s.items.batteries === 1, JSON.stringify(s.items));
await stand(0.42, -1.35, inside.page);
await press('KeyE');
await play(0.5);
s = await now();
check('there is a torn page in it too', s.reading === 'diary', `${s.focus}`);
await press('KeyE');
await play(0.5);

// What you carry, and fresh batteries.
await stand(0.5, 0.5, [0.5, 1.2, -2.5]);
await page.evaluate(() => window.horror.flashlight.setBattery(0.2));
await page.keyboard.press('KeyF');
await play(0.5);
await page.keyboard.down('Tab');
await play(0.6);
s = await page.evaluate(() => ({ focused: document.activeElement === document.body, state: window.horror.game.state }));
check('Tab shows your hand and does not leave the game', s.focused && s.state === 'playing');
await page.keyboard.up('Tab');
await page.keyboard.press('KeyR');
await play(1);
s = await now();
check('R takes the light away while the batteries are changed', !s.on && s.items.batteries === 0 && s.log.some(([t]) => t === 'flashlight:swap'));
await play(2.5);
s = await now();
check('and then it is back at full strength', s.on && s.battery > 0.97, `${Math.round(s.battery * 100)}%`);
await page.keyboard.press('KeyR');
await play(0.2);
s = await now();
check('without spares it says so', /No spare/.test(s.hint), `"${s.hint}"`);
await page.keyboard.press('KeyF');

// Both hiding places, in and out, by key and by walking.
for (const [id, from, look, stance] of [['wardrobe', [2.0, 1.25], [2.9, 1.2, 1.25], 'stand'], ['bed', [2.4, -0.7], [2.42, 0.45, -1.8], 'crouch']]) {
  for (const out of ['KeyW', 'KeyE']) {
    await play(3);
    await stand(...from, look);
    await play(0.4);
    const before = await now();
    await press('KeyE');
    await play(2);
    s = await now();
    check(`the ${id} hides you`, before.focus === `hide ${id}` && s.hidden === id && s.stance === stance, `"${before.hint}", eyes ${s.eye.toFixed(2)} m above the floor`);
    await press(out, 0.1);
    await play(2);
    s = await now();
    check(`${out === 'KeyW' ? 'walking' : 'E'} gets you out again`, s.hidden === null && s.stance === 'stand' && Math.abs(s.eye - 1.66) < 0.06 && s.log.filter(([t]) => t === 'player:hidden').length === 1, `at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}, eyes ${s.eye.toFixed(2)} m up`);
  }
}
await page.keyboard.down('KeyS');
const free = await now();
await play(1);
await page.keyboard.up('KeyS');
s = await now();
check('and your legs are yours again', Math.hypot(s.x - free.x, s.z - free.z) > 0.4, `${Math.hypot(s.x - free.x, s.z - free.z).toFixed(1)} m`);

// Every new sound plays, and none of them is silent or too loud.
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
    batteries: () => bus.emit('item:taken', { kind: 'batteries', position }),
    pocket: () => bus.emit('pocket:searched', { id: 'x', found: true, position }),
    paper: () => bus.emit('note:opened', { id: 'x', paper: window.horror.world.props.notes[0].paper }),
    locked: () => bus.emit('drawer:locked', { id: 'x', position }),
    unlock: () => bus.emit('drawer:unlocked', { id: 'x', position }),
    pull: () => bus.emit('drawer:started', { id: 'x', opening: true, position }),
    push: () => bus.emit('drawer:started', { id: 'x', opening: false, position }),
    wardrobe: () => bus.emit('hiding:moved', { id: 'x', kind: 'wardrobe', way: 'in', position }),
    bed: () => bus.emit('hiding:moved', { id: 'x', kind: 'bed', way: 'in', position }),
  };
  const levels = {};
  for (const [name, make] of Object.entries(all)) {
    await new Promise((r) => setTimeout(r, 450));
    make();
    let peak = 0;
    const until = performance.now() + 750;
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
check('every one of them makes a fitting sound', list.every(([, peak]) => peak > 0.03 && peak < 0.75), list.map(([name, peak]) => `${name} ${peak.toFixed(2)}`).join(', '));
check('the picture still draws without errors', (await now()).errors === 0);

await finish();
