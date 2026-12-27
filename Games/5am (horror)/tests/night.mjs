// night.mjs
// @version 0.12.0
// Plays the night with the mimic in a real browser: it calls after you wake, the
// fire keeps it out, it hunts, it catches you while your hands are full, and
// every time the night starts over cleanly. Each thing found makes it bolder. Then
// ten random minutes with a mimic that hunts openly, and the way back to the
// start screen after getting away.
//
//   npx vite build && node tests/night.mjs [folder for pictures]

import { mkdirSync, writeFileSync } from 'node:fs';
import { openGame } from './browser.mjs';

const folder = process.argv[2];
if (folder) mkdirSync(folder, { recursive: true });
const { page, check, finish, play, press, stand } = await openGame({ width: 960, height: 540, from: 'evening' });
const read = (what) => page.evaluate((what) => new Function('horror', `return ${what}`)(window.horror), what);
const picture = async (name) => {
  if (!folder) return;
  await page.evaluate(() => {
    const { renderer, game } = window.horror;
    for (let i = 0; i < 6; i++) renderer.render(0.4, game.time);
  });
  writeFileSync(`${folder}/${name}.jpg`, await page.screenshot({ type: 'jpeg', quality: 88 }));
};
// Steps the game until something is so, for some seconds at most.
const until = (what, seconds) => page.evaluate(({ what, seconds }) => {
  const { game } = window.horror;
  const so = new Function('horror', `return ${what}`);
  let passed = 0;
  while (passed < seconds && !so(window.horror)) {
    game.step(1 / 60);
    passed += 1 / 60;
  }
  return passed;
}, { what, seconds });

await page.evaluate(() => {
  const { bus, game } = window.horror;
  window.log = [];
  for (const name of ['mimic:call', 'mimic:wake', 'mimic:sleep', 'mimic:caught', 'mimic:boldness', 'story:chapter']) bus.on(name, (data) => window.log.push({ name, at: game.time, ...data }));
});
const heard = (name) => page.evaluate((name) => window.log.filter((e) => e.name === name), name);
const forget = () => page.evaluate(() => (window.log.length = 0));

// ------------------------------------------------------ waking
await page.click('#skip');
await page.waitForFunction(() => window.horror.game.state === 'playing', null, { timeout: 5000 });
check('"Skip to 5 AM" begins asleep on the couch', (await read('horror.story.chapter')) === 'asleep');
await until('horror.story.chapter === "night"', 10);
await play(60);
check('nobody is about before the truck, only a voice', !(await read('horror.mimic.active')) && (await heard('mimic:call')).map(({ line }) => line).join() === 'hello');
await page.evaluate(() => window.horror.story.begin('night', { met: true })); // as after a capture: the man at the truck is behind them
await until('horror.story.chapter === "night"', 10);
await until('horror.mimic.active', 50);
check('some time after that he is about, on the trail to the shed', (await read('horror.mimic.active')) && Math.hypot(...(await read('[horror.mimic.position.x - 11.4, horror.mimic.position.z - 17]'))) < 6 && (await read('horror.mimic.disguise.form')) === 'hiker');

// ------------------------------------------------------ the fire
await press('KeyW');
await play(2.6);
await stand(-1.85, 0.1, [-3, 0.45, 0.1]);
await press('KeyE');
await until('horror.firewood.fire.burning', 12);
check('a log on the embers brings the fire back', (await read('horror.firewood.fire.burning')) && (await read('horror.firewood.stacked')) === 5);
await stand(0, 1.3, [0, 1, -2]);
await page.evaluate(() => {
  const { bus, mimic } = window.horror;
  bus.emit('mimic:boldness', { boldness: 3 });
  mimic.spare = 0;
});
check('while it burns nobody is caught in the cabin', (await until('horror.story.chapter === "caught"', 50)) > 49.9);

// ------------------------------------------------------ being caught
// Puts the mimic close by in its true form, where it can see the player.
const attack = () => page.evaluate(() => {
  const { game, mimic, player } = window.horror;
  if (!mimic.active) window.horror.bus.emit('mimic:wake', { boldness: 3 });
  const from = player.state.position;
  for (const away of [3, 3.6, 4.4, 5.5, 7, 9]) {
    for (let turn = 0; turn < 6.28; turn += 0.1) {
      const at = { x: from.x + Math.sin(turn) * away, z: from.z + Math.cos(turn) * away };
      const eye = { x: at.x, y: player.world.terrain.heightAt(at.x, at.z) + 3, z: at.z };
      if (!mimic.finder.canStand(at.x, at.z, 'true') || !mimic.senses.free(player.state.eye, eye)) continue;
      mimic.disguise.reset('true');
      mimic.mover.body = 'true';
      mimic.mover.place(at.x, at.z, turn);
      mimic.machine.go('hunt');
      game.step(1 / 60);
      return true;
    }
  }
  return false;
});
const state = () => read(`({ chapter: horror.story.chapter, stacked: horror.firewood.stacked, whole: horror.chopping.whole, carried: horror.firewood.carried,
  busy: horror.chopping.busy, awake: horror.mimic.active, fear: horror.tension.level, light: horror.flashlight.battery.on, spot: horror.hiding.spot, door: horror.doors.list[0].leaf?.rotation?.y ?? 0,
  black: horror.renderer.lens.uniforms.uBlack.value })`);

// name: what the player is doing. prepare: gets them there.
const capture = async (name, prepare, look = () => {}) => {
  await prepare();
  await forget();
  check(`${name}: there is room for it`, await attack());
  const took = await until('horror.story.chapter === "caught"', 25);
  const { carried, busy, chapter } = await state();
  check(`${name}: it catches you`, chapter === 'caught', `after ${took.toFixed(1)} s`);
  check(`${name}: your hands let go`, carried === 0 && !busy);
  await play(0.9);
  await picture(`caught ${name}`);
  await look();
  await play(1.2);
  await page.evaluate(() => window.horror.renderer.render(1 / 60, window.horror.game.time));
  const dark = await state();
  check(`${name}: then everything is black and it is gone`, dark.black === 1 && !dark.awake && dark.fear === 0 && !dark.light);
  await play(1.5);
  check(`${name}: and nobody speaks in your voice`, (await heard('mimic:call')).every(({ line }) => !line?.startsWith('you')));
  await until('horror.story.chapter === "night"', 12);
  const again = await state();
  check(`${name}: you wake at 5 AM, with everything back in its place`, again.chapter === 'night' && again.stacked === 6 && again.whole === 2 && !again.spot && again.door === 0 && again.fear === 0, JSON.stringify(again));
  await press('KeyW');
  await play(2.6);
  const from = await read('({ ...horror.player.state.position })');
  await press('KeyD', 0.7);
  const to = await read('({ ...horror.player.state.position })');
  check(`${name}: and you can walk again`, Math.hypot(to.x - from.x, to.z - from.z) > 0.4);
};

await capture('in the yard', async () => {
  await stand(1.4, 9.5, [1.4, 1.2, 16]);
});
await capture('with the axe raised', async () => {
  await stand(2.3, 6.9, [3.55, 0.2, 7.7]);
  await press('KeyE');
  await until('horror.chopping.busy', 2);
  await play(2.4);
  await page.keyboard.down('KeyE');
  await play(0.5);
}, () => page.keyboard.up('KeyE'));

await capture('with an arm full of logs', async () => {
  await stand(-1.85, 1.5, [-3, 0.3, 1.6]);
  await page.evaluate(() => {
    const { bus, firewood } = window.horror;
    firewood.carried = 3;
    bus.emit('wood:carried', { carried: 3 });
  });
  await stand(1.4, 9.5, [1.4, 1.2, 16]);
});

await capture('with the flashlight in pieces', async () => {
  await stand(1.4, 9.5, [1.4, 1.2, 16]);
  await page.evaluate(() => {
    window.horror.inventory.reset({ batteries: 1 });
    window.horror.flashlight.setBattery(0);
  });
  await play(0.2);
  await press('KeyR');
});

// In the wardrobe, seen getting in. Its arm comes through the window.
await stand(2.0, 1.2, [3.2, 1.2, 1.25]);
await until('horror.mimic.active', 50);
await press('KeyE');
await play(2);
check('E gets you into the wardrobe', (await read('horror.hiding.spot?.id')) === 'wardrobe');
await page.evaluate(() => {
  const { bus, mimic, world } = window.horror;
  bus.emit('mimic:boldness', { boldness: 3 });
  const { outX, outZ } = world.cabin.openings[1];
  const at = mimic.finder.nearest(outX, outZ, 'true');
  mimic.disguise.reset('true');
  mimic.mover.body = 'true';
  mimic.mover.place(at.x, at.z, 0);
  mimic.sawHide = mimic.hidden;
  do mimic.machine.go('search'); while (!mimic.plan.points.some(({ sure }) => sure)); // one time in ten it would look elsewhere
});
await until('horror.story.chapter === "caught"', 40);
check('it reaches in and pulls you out of the wardrobe', (await state()).chapter === 'caught' && !(await state()).spot);
await play(1);
await picture('caught in the wardrobe');
await until('horror.story.chapter === "night"', 14);
check('and the wardrobe is shut again', (await read('horror.world.cabin.hidingSpots[0].leaves.every(({ object, turn }) => object.rotation.y === turn)')) && (await state()).stacked === 6);

// The pause menu can start the night over in the middle of a capture.
await press('KeyW');
await play(2.6);
await stand(1.4, 9.5, [1.4, 1.2, 16]);
await attack();
await until('horror.story.chapter === "caught"', 25);
await play(0.6);
await page.evaluate(() => window.horror.input.release());
await page.waitForFunction(() => window.horror.game.state === 'paused', null, { timeout: 5000 });
await page.waitForTimeout(1300); // the browser wants a second before it takes the mouse again
await page.click('#skip');
await page.waitForFunction(() => window.horror.game.state === 'playing', null, { timeout: 5000 });
await until('horror.story.chapter === "night"', 10);
await play(3);
await page.evaluate(() => window.horror.renderer.render(1 / 60, window.horror.game.time));
const fresh = await state();
check('starting over from the menu works even then', fresh.chapter === 'night' && fresh.black === 0 && fresh.fear === 0);

// ------------------------------------------------------ finding a way out
await page.evaluate(() => window.horror.story.begin('night', { met: true }));
await until('horror.mimic.active', 60);
const dares = [];
for (const kind of ['fuelCan', 'truckBattery', 'truckBattery', 'gateKey']) {
  await page.evaluate((kind) => window.horror.bus.emit('item:taken', { kind, position: window.horror.player.state.position }), kind);
  dares.push(await read('horror.mimic.boldness'));
}
check('each thing you find makes it bolder, but only once', dares.join() === '1,2,2,3', dares.join());
await until('horror.mimic.disguise.form === "true"', 75);
check('with all of them in hand his time as a man is up', (await read('horror.mimic.disguise.form')) === 'true');
await page.evaluate(() => window.horror.story.begin('night', { met: true }));
await until('horror.mimic.active', 60);
check('a new night begins with nothing found', (await read('horror.mimic.boldness')) === 0 && !(await read('horror.inventory.count("fuelCan")')));

// ------------------------------------------------------ the test key
await page.keyboard.press('KeyT');
await until('horror.mimic.active', 60);
const steps = [];
for (let i = 0; i < 4; i++) {
  await page.keyboard.press('KeyH');
  await play(0.1);
  steps.push(await read('horror.mimic.boldness'));
}
check('M makes it bolder, step by step, and then wary again', steps.join() === '1,2,3,0', steps.join());
await page.keyboard.press('KeyT');

// ------------------------------------------------------ ten random minutes
const wild = await page.evaluate(() => {
  const { bus, game, input, mimic, player, story } = window.horror;
  let seed = 5;
  const random = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const keys = ['KeyW', 'KeyW', 'KeyW', 'KeyA', 'KeyD', 'KeyS', 'ShiftLeft', 'KeyE', 'KeyQ', 'KeyC', 'KeyF', 'KeyR'];
  const down = new Set();
  const send = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  const before = story.captures;
  let stuck = 0;
  let longest = 0;
  let worst = '';
  let turn = 0;
  for (let i = 0; i < 60 * 600; i++) {
    if (i % 20 === 0) {
      const code = keys[Math.floor(random() * keys.length)];
      if (down.has(code)) {
        down.delete(code);
        send('keyup', code);
      } else {
        down.add(code);
        send('keydown', code);
      }
      turn = (random() - 0.5) * 0.12;
    }
    player.yaw += turn;
    if (story.chapter === 'night' && !mimic.active) bus.emit('mimic:wake', { boldness: 3 });
    game.step(1 / 60);
    const { x, y, z } = player.state.eye;
    if (![x, y, z, player.state.yaw, mimic.position.x, mimic.position.z].every(Number.isFinite)) return { broken: `at ${(i / 60).toFixed(0)} s` };
    // Neither being caught nor falling asleep may ever go on for good.
    stuck = story.chapter === 'night' ? 0 : stuck + 1 / 60;
    if (stuck > longest) [longest, worst] = [stuck, story.chapter];
  }
  for (const code of down) send('keyup', code);
  input.clear();
  return { captures: story.captures - before, longest, worst };
});
check('ten random minutes with it hunting, and nothing breaks', !wild.broken && wild.longest < 12, wild.broken ?? `caught ${wild.captures} times, at most ${wild.longest.toFixed(1)} s without control`);

// ------------------------------------------------------ getting away
await page.evaluate(() => window.horror.bus.emit('story:escaped', {}));
const words = await page.locator('#note').textContent();
check('after getting away the start screen is back', (await read('horror.game.state')) === 'menu' && (await page.locator('#screen').isVisible()) && /^You drove out at \d:\d\d AM\. It caught you \d+ times/.test(words), words);
check('with everything as it was in the evening', (await read('horror.story.chapter')) === 'evening' && !(await read('horror.mimic.active')) && (await read('horror.firewood.stacked')) === 0);
await page.waitForTimeout(1300);
await page.click('#play');
await page.waitForFunction(() => window.horror.game.state === 'playing', null, { timeout: 5000 });
await play(2);
check('and you can play again from there', (await read('horror.story.chapter')) === 'evening' && (await read('horror.story.captures')) === 0);

await finish();
