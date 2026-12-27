// mimic.mjs
// @version 0.11.0
// Plays the mimic's test page in a real browser: every key on it, a talk with it
// from the first word to the change, a whole hunt with the sounds it makes, the
// capture and the new start, and the talk through the window.
//
//   npm run build:mimic && PAGE=dist-mimic/index.html node tests/mimic.mjs [folder for pictures]

import { mkdirSync, writeFileSync } from 'node:fs';
import { openGame } from './browser.mjs';

const folder = process.argv[2];
if (folder) mkdirSync(folder, { recursive: true });
const { page, check, finish, stand, press } = await openGame({ width: 960, height: 540 });

// Runs the game without drawing. until: a condition on the mimic that ends it early.
const play = (seconds, until = 'false') => page.evaluate(({ seconds, until }) => {
  const { game, mimic, player, tension } = window.horror;
  const done = new Function('m', 'p', `return ${until}`);
  let passed = 0;
  while (passed < seconds && !done(mimic, player)) {
    game.step(1 / 60);
    passed += 1 / 60;
  }
  const { x, z } = mimic.position;
  return { passed, state: mimic.machine.name, act: mimic.act, form: mimic.disguise.form, unfold: mimic.disguise.unfold, distance: mimic.distance, x, z, fear: tension.level, caption: document.querySelector('p[role=status]:not(#note)').textContent, cover: +document.getElementById('cover').style.opacity };
}, { seconds, until });
const picture = async (name) => {
  if (!folder) return;
  await page.evaluate(() => {
    const { renderer, game } = window.horror;
    renderer.render(4, game.time);
    renderer.render(1 / 60, game.time);
  });
  writeFileSync(`${folder}/${name}.jpg`, await page.screenshot({ type: 'jpeg', quality: 88 }));
};
// Puts the mimic so far in front of the player, in the open, and looks at it.
const meet = (away) => page.evaluate((away) => {
  const { mimic, player, game } = window.horror;
  const from = player.body.position;
  let best = null;
  for (let turn = 0; turn < 6.28; turn += 0.1) {
    const at = { x: from.x + Math.sin(turn) * away, z: from.z + Math.cos(turn) * away };
    const eye = { x: at.x, y: player.world.terrain.heightAt(at.x, at.z) + 1.2, z: at.z };
    if (mimic.finder.canStand(at.x, at.z, 'true') && mimic.senses.free(player.state.eye, eye)) best = { ...at, turn };
  }
  if (!best) return false;
  mimic.mover.place(best.x, best.z, best.turn);
  player.yaw = best.turn + Math.PI;
  player.pitch = 0;
  game.step(1 / 60);
  return true;
}, away);

const bar = () => page.evaluate(() => {
  const root = document.getElementById('talk');
  const said = [...root.querySelectorAll('p span')];
  return { shown: root.classList.contains('shown'), name: root.querySelector('h2').textContent, text: said.map((word) => word.textContent).join(' '), said: said.filter((word) => word.classList.contains('said')).length, answers: root.querySelector('ol').classList.contains('shown') ? [...root.querySelectorAll('li')].map((answer) => answer.textContent) : [] };
});
const plan = () => page.evaluate(() => {
  const { mimic } = window.horror;
  return { id: mimic.plan.id ?? null, part: mimic.plan.words?.part ?? null, strain: mimic.disguise.strain, form: mimic.disguise.form, told: [...mimic.talks.told], said: [...mimic.talks.said], state: mimic.machine.name };
});

// Keeps the names of all sounds that are played, until heard() takes them.
await page.evaluate(() => {
  const { audio } = window.horror;
  const play = audio.play.bind(audio);
  window.sounds = [];
  audio.play = (name, options) => {
    const playing = play(name, options);
    if (playing) window.sounds.push(name);
    return playing;
  };
});
const heard = () => page.evaluate(() => window.sounds.splice(0));

await page.click('#play');
await page.waitForFunction(() => window.horror.game.state === 'playing' && window.horror.audio.context?.state === 'running', null, { timeout: 8000 });
await page.keyboard.press('KeyL'); // no forest tricks, so every sound below is the mimic's
const woken = await play(1);
check('the mimic wakes at a distance, out of sight', woken.state === 'lure' && woken.distance > 10 && !(await page.evaluate(() => window.horror.mimic.senses.watched)), `${woken.distance.toFixed(0)} m`);
check('L stops the forest\'s own tricks', woken.caption.startsWith('No more tricks'), woken.caption);
const called = await play(40, 'm.voices.busy > 0');
const voices = (await heard()).filter((name) => name.startsWith('voice-'));
check('it calls from the trees within 40 s', voices.length === 1, `after ${(1 + called.passed).toFixed(0)} s: ${voices}`);
check('nothing on the screen gives the voice away', !called.caption.includes('“'), called.caption);
await play(3);
await page.keyboard.press('KeyT');
const written = await play(60, 'm.voices.busy > 0');
check('the test panel writes down what it says', written.caption.includes('“'), written.caption);
await play(0.6);
await picture('1-start-with-map');

// ------------------------------------------------------ the talk
await page.keyboard.press('KeyP');
const placed = await play(0.1);
check('P puts it in front of you', placed.state === 'lure' && placed.distance > 5 && placed.distance < 12, `${placed.distance.toFixed(1)} m, ${placed.caption}`);
const look = () => page.evaluate(() => {
  const { mimic, player } = window.horror;
  const { eye } = player.state;
  player.yaw = Math.atan2(eye.x - mimic.position.x, eye.z - mimic.position.z);
  player.pitch = 0;
});
await look();
const before = await play(0.1);
const stared = await play(3);
check('he is a man, whole and friendly', stared.form === 'hiker' && (await page.evaluate(() => window.horror.mimic.melt)) < 0.15, `${stared.distance.toFixed(1)} m`);
await picture('2-hiker-in-moonlight');
await heard();
await page.keyboard.down('KeyW');
const met = await play(8, 'm.machine.name === "talk"');
await play(0.6);
await page.keyboard.up('KeyW');
check('go near him, and he talks', met.state === 'talk' && met.form === 'hiker', `at ${met.distance.toFixed(1)} m`);
await play(1);
const first = await bar();
check('the bar shows who speaks, and the words as they are said', first.shown && first.name === 'Stranger' && 'Oh, hey! It\'s you, from the truck.'.startsWith(first.text) && first.said >= 1, JSON.stringify(first));
await look();
await play(30, 'm.plan.words?.waiting === "answer"');
await play(0.3);
await picture('3-he-talks');
const asked = await bar();
check('there are four things to say', asked.answers.length === 4 && asked.answers.every((text, i) => text.startsWith(`${i + 1}`)), `${asked.text} ${asked.answers.join(' / ')}`);
await heard();
await page.keyboard.press('Digit2');
await play(0.2);
const answered = await bar();
check('2 says the second, in your voice', answered.name === 'You' && 'Have you seen anyone else out here?'.startsWith(answered.text) && (await heard()).includes('voice-seen-anyone'), answered.text);
await play(8, 'm.plan.words?.waiting === "answer"');
check('nobody repeats what you say', !(await heard()).includes('voice-seen-anyone') && (await bar()).answers.length === 3);

await page.keyboard.press('KeyF');
await play(0.5);
await picture('4-in-the-beam');
await heard();
const warned = await play(40, 'm.machine.name !== "talk"');
const asks = await heard();
check('a light on his face: he remarks on it, and in the end he goes', asks.includes('voice-easy-light') && asks.includes('voice-i-should-go') && warned.form === 'hiker', asks.filter((name) => name.startsWith('voice')).join(', '));
await page.keyboard.press('KeyF');

// Close to the end. The next talk is the last one.
await page.keyboard.press('KeyN');
await play(0.2);
await page.keyboard.press('KeyN');
await play(0.2);
await meet(8);
await page.evaluate(() => window.horror.mimic.machine.go('talk', { kind: 'meet' }));
await play(30, 'm.plan.words?.waiting === "answer"');
await look();
await play(0.3);
await picture('4b-little-is-left');
await heard();
await page.keyboard.press('Digit3');
const broke = await play(20, 'm.disguise.form === "true"');
const last = await heard();
check('he says one more thing, and changes', broke.form === 'true' && last.includes('voice-let-you-go'), last.filter((name) => name.startsWith('voice')).join(', '));
await play(1.6);
check('the bar goes when he changes', !(await bar()).shown);
const change = [...last, ...await heard()];
check('it cracks as it unfolds', change.includes('mimic-crack') && change.includes('mimic-strain'), [...new Set(change)].filter((name) => name.startsWith('mimic')).join(', '));
await picture('5-unfolding');
const chase = await play(20, 'm.disguise.unfold === 1 && m.distance < 5');
const charge = await heard();
check('it screams before it charges', charge.includes('mimic-scream'));
await picture('6-hunting');
check('the heart races when it hunts', chase.fear > 0.6, `fear ${chase.fear.toFixed(2)}`);
const got = await play(20, 'm.machine.name === "catch"');
check('it catches a player who stands still', got.state === 'catch', `${got.passed.toFixed(1)} s`);
check('its heavy steps can be heard', [...change, ...charge, ...await heard()].filter((name) => name === 'mimic-step').length > 2);
await play(0.9);
await picture('7-caught');
const face = await page.evaluate(() => {
  const { mimic, renderer: { camera } } = window.horror;
  const up = camera.position.y - mimic.position.y;
  const [dx, dz] = [mimic.position.x - camera.position.x, mimic.position.z - camera.position.z];
  const off = Math.atan2(-dx, -dz) - camera.rotation.y;
  return { up, off: Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) };
});
check('it lifts you up to its face', face.up > 2 && face.off < 0.1, `${face.up.toFixed(1)} m up`);
const black = await play(1.2);
check('the picture goes black', black.cover === 1);
await play(1.2);
const again = await play(6, 'm.machine.name === "lure"');
check('then it starts again', again.state === 'lure' && again.distance > 10, `${again.distance.toFixed(0)} m`);

await meet(24); // the stone lands 16 m off, on the way to it
await page.evaluate(() => (window.horror.mimic.knownFor = 99));
await page.keyboard.press('KeyG');
check('it hears a stone', (await page.evaluate(() => window.horror.mimic.knownFor)) < 1);
for (let i = 0; i < 1; i++) { // two of the four stages are behind us
  await page.keyboard.press('KeyN');
  await play(0.2);
}
const bold = await play(1);
check('N makes it bolder, and stage 4 is its true form from the start', bold.form === 'true' && bold.unfold === 1, bold.caption);
await page.keyboard.press('KeyP');
check('then it does not talk any more', (await play(0)).caption.includes('does not talk'));

// Indoors: safe while the fire burns, not when it is out.
await page.keyboard.press('KeyK');
await page.keyboard.press('KeyJ');
const safe = await play(90, 'm.machine.name === "hunt" || m.machine.name === "catch"');
check('with the fire burning nobody is caught indoors', safe.passed > 89 && safe.state !== 'catch', safe.state);
await page.keyboard.press('KeyK');
const looked = await play(200, 'm.window');
await play(1.8);
await picture('8-looking-in');
const reached = await play(60, 'm.act === "reach"');
check('with the fire out it looks into the cabin and then reaches in', !!looked && reached.act === 'reach', `after ${(looked.passed + reached.passed).toFixed(0)} s`);
await play(0.9);
await picture('9-reaching-in');

// In the wardrobe, when it saw you get in.
for (let i = 0; i < 2; i++) await page.keyboard.press('KeyN');
await play(0.2);
await stand(2.0, 1.2, [3.2, 1.2, 1.25]);
await press('KeyE');
await play(2);
check('E gets you into the wardrobe', await page.evaluate(() => window.horror.mimic.hidden?.id === 'wardrobe'));
await page.evaluate(() => {
  const { mimic, world } = window.horror;
  const { outX, outZ } = world.cabin.openings[1];
  const at = mimic.finder.nearest(outX, outZ, 'true');
  mimic.disguise.reset('true');
  mimic.mover.body = 'true';
  mimic.mover.place(at.x, at.z, 0);
  mimic.sawHide = mimic.hidden;
  mimic.config.hunt.sawHide = 1; // it does not go anywhere else first
  mimic.machine.go('search');
});
await play(20, 'm.window && m.act === "listen"');
await heard();
await play(2);
check('it breathes at the window beside you', (await heard()).includes('mimic-wet'));
await play(8, 'm.act === "reach"');
await play(1.6);
await picture('10-from-the-wardrobe');
const feels = await heard();
check('its arm comes in and feels about', feels.includes('board-creak') && feels.includes('crawl'), [...new Set(feels)].join(', '));
const found = await play(12, 'm.machine.name === "catch"');
await play(1.1);
await picture('11-pulled-out');
const pulled = await page.evaluate(() => {
  const { hiding, mimic, renderer: { camera }, world } = window.horror;
  const { openings, contains } = world.cabin;
  return { spot: hiding.spot, inside: contains(camera.position.x, camera.position.z), away: Math.hypot(camera.position.x - openings[2].x, camera.position.z - openings[2].z), hidden: mimic.hidden };
});
check('it pulls you out of the wardrobe to the window', found.state === 'catch' && !pulled.spot && !pulled.hidden && pulled.inside && pulled.away < 1.5, `${pulled.away.toFixed(1)} m from the window`);
await play(6, 'm.machine.name === "lure"');
const start = await page.evaluate(() => ({ ...window.horror.player.state.position }));
await press('KeyW', 1);
const end = await page.evaluate(() => ({ ...window.horror.player.state.position }));
check('then you are free again, outside', Math.hypot(end.x - start.x, end.z - start.z) > 0.8);

// ------------------------------------------------------ through the window
for (let i = 0; i < 3; i++) await page.keyboard.press('KeyN');
await play(1);
await page.keyboard.press('KeyK');
await page.keyboard.press('KeyJ');
await play(0.5);
await page.keyboard.press('KeyP');
await page.evaluate(() => { // looks away from the window it comes to
  const { mimic, player } = window.horror;
  const { opening } = mimic.plan;
  player.yaw = Math.atan2(opening.x - player.state.eye.x, opening.z - player.state.eye.z);
});
await heard();
const visit = await play(60, 'm.machine.name === "talk"');
check('indoors it comes to a window', visit.state === 'talk', `after ${visit.passed.toFixed(0)} s`);
await play(1.2);
const knock = await heard();
check('it knocks', knock.length > 0, knock.join(', '));
await look();
await play(1.4);
await look();
await picture('12-at-the-window');
await play(20, 'm.plan.words?.waiting === "answer"');
await page.keyboard.press('Digit1');
await play(3.5);
await picture('13-behind-the-glass');
const inside = await play(40, 'm.machine.name !== "talk"');
check('with the fire burning it talks and goes', inside.form === 'hiker' && inside.state !== 'hunt', inside.state);

await page.keyboard.press('KeyJ');
await play(1);
await page.keyboard.press('KeyH');
const hidden = await play(5);
check('H hides you', await page.evaluate(() => !!window.horror.mimic.hidden), hidden.caption);

await finish();
