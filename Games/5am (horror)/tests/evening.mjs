// evening.mjs
// @version 0.11.0
// Plays the whole evening in a real browser, with real keys: the couch, the
// radio, splitting and carrying wood, the fire, sleep, and waking at 5 AM.
// Give a folder to also save pictures: node tests/evening.mjs /tmp/pictures

import { mkdirSync, writeFileSync } from 'node:fs';
import { openGame } from './browser.mjs';

const folder = process.argv[2];
const { page, check, finish, begin, play, stand, press } = await openGame({ from: 'evening', ...(folder && { width: 960, height: 540 }) });
if (folder) mkdirSync(folder, { recursive: true });

const picture = async (name) => {
  if (!folder) return;
  const data = await page.evaluate(() => {
    const { renderer, game } = window.horror;
    for (let i = 0; i < 6; i++) renderer.render(0.4, game.time);
    return document.getElementById('view').toDataURL('image/jpeg', 0.9);
  });
  writeFileSync(`${folder}/${name}.jpg`, Buffer.from(data.split(',')[1], 'base64'));
};
const read = (what) => page.evaluate((what) => new Function('h', `return ${what}`)(window.horror), what);
const words = () => read('h.interactor.focus?.thing.words().use?.tap ?? h.interactor.focus?.thing.words().use?.hold ?? null');
const log = (type) => read(`h.log.filter(([t]) => t === '${type}').map(([, d]) => d)`);

await page.evaluate(() => {
  const h = window.horror;
  h.log = [];
  for (const type of ['story:caption', 'story:chapter', 'use:say', 'story:thought', 'axe:hit', 'wood:landed', 'wood:taken', 'wood:stacked', 'fire:changed', 'fire:match', 'forest:tricks', 'forest:noise', 'mimic:call', 'couch:used', 'door:stopped']) {
    h.bus.on(type, (d) => h.log.push([type, JSON.parse(JSON.stringify(d)), h.story.hours]));
  }
});

// ---- on the couch
await picture('01-menu');
await begin();
check('the evening begins on the couch', await read('h.story.couch.taken && h.story.chapter === "evening"'));
await play(0.1); // the hearth is cold from the first frame on
check('it is still light, the lamps burn and the hearth is cold', await read('h.story.night < 0.01 && h.world.lamps.light === 1 && h.world.hearth.heat === 0'));
check('no tricks in the evening', await read('h.log.length === 0 || !h.log.some(([t, d]) => t === "forest:tricks" && d.allowed)'));
await play(5.5);
check('Walt calls on the radio', (await log('story:caption')).length === 1, (await log('story:caption'))[0]?.text);
await picture('02-couch');
await play(11.5);
await play(2);
check('he says two things, then the wood box comes to mind', (await log('story:caption')).length === 2 && (await log('story:thought'))[0]?.name === 'wood-box', JSON.stringify(await log('story:thought')));
check('and there is something to do', (await page.evaluate(() => document.querySelector('#goal p').textContent)).includes('Split logs'));
await press('KeyW', 0.3);
await play(1.4);
check('W gets you up', await read('!h.story.couch.taken && h.player.state.position.y > h.world.cabin.floor - 0.1 && h.player.state.eye.y - h.world.cabin.floor > 1.5'), await read('(h.player.state.eye.y - h.world.cabin.floor).toFixed(2)'));

// ---- nothing to burn, so no sleep yet
await stand(-1.45, 0.4, [-0.5, 0.45, -0.1]);
await press('KeyE');
check('no sleep in a cold cabin', (await log('use:say')).at(-1)?.text.startsWith('Not yet'), (await log('use:say')).at(-1)?.text);
await stand(-2.1, 1.6, [-3.12, 0.2, 1.52]);
await press('KeyE');
check('the wood box is empty and says where wood is', (await log('use:say')).at(-1)?.text.includes('outside'), (await log('use:say')).at(-1)?.text);

// ---- splitting wood
await stand(2.3, 6.9, [3.55, 0.2, 7.7]);
await picture('03-yard');
check('the block offers the axe', (await words()) === 'take the axe', await words());
await press('KeyE');
await play(1.7);
check('the axe is in hand and a round stands on the block', await read('h.chopping.busy && h.chopping.onBlock !== null'));
await page.keyboard.down('KeyE');
await play(0.15);
await page.keyboard.up('KeyE');
await play(1.2);
check('a weak blow does not split it', await read('h.chopping.onBlock !== null') && (await log('axe:hit')).at(-1)?.split === false);
for (let i = 0; i < 6; i++) {
  await page.keyboard.down('KeyE');
  await play(0.75);
  await page.keyboard.up('KeyE');
  await play(0.3);
  if (i === 0) await picture('04-split');
  await play(1.45);
}
await play(1.2);
check('six blows give twelve logs', (await log('wood:landed')).length === 12, (await log('wood:landed')).length);
check('the axe goes back when all of it is split', await read('!h.chopping.busy'));

// ---- somebody in the trees
const her = () => page.evaluate(() => {
  const { story, world: { cabin: { frame, floor } } } = window.horror;
  const { at, seen } = story.stranger;
  if (!at) return null;
  const { x, z } = frame.toLocal(at.x, at.z);
  return { x, y: at.y + 1.2 - floor, z, seen };
});
await stand(2.3, 6.9, [3.55, 0.3, 7.7]);
for (let i = 0; i < 40 && !(await her()); i++) await play(0.5);
let spot = await her();
check('meanwhile somebody has come, behind the player\'s back', spot !== null && !spot.seen && !(await read('h.mimic.active')), JSON.stringify(spot));
await page.evaluate(() => {
  const { player, story: { stranger: { at } } } = window.horror; // straight to her, for she may change her place until she is seen
  const { eye } = player.state;
  player.yaw = Math.atan2(eye.x - at.x, eye.z - at.z);
  player.pitch = Math.atan2(at.y + 1.2 - eye.y, Math.hypot(at.x - eye.x, at.z - eye.z));
});
spot = await her();
await play(1.2);
const now = await her();
check('she stands there and does not move', now?.x === spot.x && now?.z === spot.z && now?.seen);
const dots = await page.evaluate(() => {
  const { renderer, game } = window.horror;
  const { canvas } = renderer;
  const body = renderer.scene.getObjectByName('mimic');
  const pixels = () => {
    renderer.render(1e-3, game.time);
    const copy = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height }).getContext('2d');
    copy.drawImage(canvas, 0, 0);
    return copy.getImageData(0, 0, canvas.width, canvas.height).data;
  };
  renderer.render(1, game.time);
  const [a, b] = [true, false].map((visible) => Object.assign(body, { visible }) && pixels());
  body.visible = true;
  return a.filter((v, i) => i % 4 < 3 && Math.abs(v - b[i]) > 14).length;
});
check('and can be made out', dots > 20, `${dots} colour values of the picture are hers`);
await picture('04b-somebody');
await stand(2.3, 6.9, [4.6 - spot.x, 1.6, 13.8 - spot.z]);
check('look away, and she is gone', (await her()) === null);
await play(8);
check('the player thinks of Walt', (await log('story:thought')).at(-1)?.name === 'tell-walt', (await log('story:thought')).map(({ name }) => name).join());
await stand(2.3, 6.9, [spot.x, spot.y, spot.z]);
await play(6);
check('nobody comes back', (await her()) === null);
await stand(-0.15, -1.5, [-0.15, 0.86, -2.55]);
check('the radio can be used', (await words()) === 'call Walt', await words());
await press('KeyE');
await play(1);
check('the player tells him', (await log('story:caption')).at(-1)?.who === 'You', (await log('story:caption')).at(-1)?.text);
await play(7);
check('and he answers', (await log('story:caption')).at(-1)?.text.startsWith('Yellow raincoat'), (await log('story:caption')).at(-1)?.text);
await play(12);
check('which gives something to think about', (await log('story:thought')).at(-1)?.name === 'never-said', (await log('story:thought')).at(-1)?.text);
await press('KeyE');
check('there is nothing more to tell', (await log('use:say')).at(-1)?.text === 'He said to stay in.', (await log('use:say')).at(-1)?.text);

// ---- carrying it in, in three goes
const spots = await log('wood:landed');
const pick = async () => {
  for (let tries = 0; tries < 8 && (await read('h.firewood.carried')) < 5; tries++) {
    const taken = await read('h.log.filter(([t]) => t === "wood:taken").map(([, d]) => d.position.x + "," + d.position.z)');
    const next = spots.map(({ position: p }) => p).find((p) => !taken.includes(`${p.x},${p.z}`));
    if (!next) break;
    const at = await page.evaluate((p) => {
      const { frame, floor } = window.horror.world.cabin;
      const l = frame.toLocal(p.x, p.z);
      return [l.x, p.y - floor, l.z];
    }, next);
    const away = Math.atan2(at[0] - 3.55, at[2] - 7.7);
    await stand(at[0] + Math.sin(away) * 0.9, at[2] + Math.cos(away) * 0.9, at);
    await press('KeyE', 1.1);
  }
};
for (let trip = 0; trip < 3; trip++) {
  await pick();
  if (trip === 0) await picture('05-armful');
  await stand(-2.1, 1.6, [-3.12, 0.2, 1.52]);
  await press('KeyE', 1);
}
check('all twelve are in the box', await read('h.firewood.stacked') === 12, `${await read('h.firewood.stacked')} in the box, ${await read('h.firewood.carried')} in the arm`);
await picture('06-box');
await play(20);
check('it got darker with the work', await read('h.story.night') > 0.25, await read('h.story.night.toFixed(2)'));

// ---- the fire
await stand(-1.9, 0.1, [-3.0, 0.45, 0.1]);
for (let i = 0; i < 3; i++) await press('KeyE');
check('three logs, then a match', (await words()) === 'light a match', await words());
await press('KeyE', 0.5);
check('letting go too soon blows it out', !(await read('h.firewood.fire.burning')) && (await log('fire:match')).at(-1)?.way === 'out');
await press('KeyE', 1.7);
check('the fire burns', await read('h.firewood.fire.burning'));
await play(12);
check('and grows', await read('h.world.hearth.heat') > 0.9, await read('h.world.hearth.heat.toFixed(2)'));
await play(8);
await picture('07-fire');
check('Walt says good night', (await log('story:caption')).length === 5, (await log('story:caption')).at(-1)?.text);
await play(6);

// ---- the couch
await page.evaluate(() => window.horror.doors.set('cabin', 40));
await stand(-1.45, 0.4, [-0.5, 0.45, -0.1]);
await press('KeyE');
check('not with the door open', (await log('use:say')).at(-1)?.text.includes('door'), (await log('use:say')).at(-1)?.text);
await page.evaluate(() => window.horror.doors.set('cabin', 0));
await play(0.2);
const before = await read('h.firewood.stacked');
await press('KeyE');
await play(2.9);
check('lying down', await read('h.story.chapter') === 'asleep' && await read('(h.player.state.eye.y - h.world.cabin.floor) < 0.85'), await read('(h.player.state.eye.y - h.world.cabin.floor).toFixed(2)'));
await picture('08-lying');
await play(1.7);
await picture('09-drowsy');
await press('KeyW', 0.3);
check('no getting up while falling asleep', await read('h.story.couch.taken'));
await play(6.6);
check('asleep: everything is black', await read('h.renderer.lens.uniforms.uLids.value') >= 0 && await read('h.story.night') === 1);
await picture('10-black');
check('the fire is down to embers and the lamps are out', await read('Math.abs(h.world.hearth.heat - 0.13) < 0.01 && h.world.lamps.light === 0'));
check('the logs are still in the box', await read('h.firewood.stacked') === before, before);
check('nothing has broken a branch yet', (await log('forest:noise')).length === 0);
await play(5.2);
check('a branch breaks', (await log('forest:noise')).at(-1)?.sound === 'branch');
await play(3.4);
check('awake at five', await read('h.story.chapter') === 'night' && Math.abs((await read('h.story.hours')) - 5) < 0.02, await read('h.story.hours.toFixed(3)'));
check('the tricks may begin', (await log('forest:tricks')).at(-1)?.allowed === true);
await picture('11-awake');
await press('KeyW', 0.3);
await play(2.3);
check('W gets you up', await read('!h.story.couch.taken && h.player.state.eye.y - h.world.cabin.floor > 1.5'));
await picture('12-up');
await play(9);
const calls = await log('mimic:call');
check('somebody says hello, once', calls.map(({ line }) => line).join() === 'hello', calls.map((c) => c.line).join(', '));
check('and now there is only one thing to do', (await log('story:thought')).some(({ name }) => name === 'get-out') && (await page.evaluate(() => document.querySelector('#goal p').textContent)) === 'Get to your truck');

// ---- the night: a log on the embers
await stand(-1.9, 0.1, [-3.0, 0.45, 0.1]);
check('the embers take a log', (await words()) === 'put a log on', await words());
await press('KeyE');
await play(9);
check('it catches by itself', await read('h.firewood.fire.burning') && (await log('fire:changed')).at(-1)?.burning === true);
await play(95);
check('and burns out again', !(await read('h.firewood.fire.burning')) && (await log('fire:changed')).at(-1)?.burning === false);
await stand(-1.45, 0.4, [-0.5, 0.45, -0.1]);
await press('KeyE');
check('no more sleep', (await log('use:say')).at(-1)?.text.startsWith('No more'), (await log('use:say')).at(-1)?.text);

// ---- starting over
await page.evaluate(() => window.horror.input.release());
await page.waitForFunction(() => window.horror.game.state === 'paused');
await page.click('#skip');
await page.waitForFunction(() => window.horror.game.state === 'playing', null, { timeout: 5000 });
await play(0.3);
check('the second button starts over, asleep, with the wood of the evening', await read('h.story.chapter') === 'asleep' && await read('h.firewood.stacked') === before, await read('h.firewood.stacked'));
await play(5);
check('and wakes you at five again', await read('h.story.chapter') === 'night');
await finish();
