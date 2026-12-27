// scene.mjs
// @version 0.11.0
// The first minutes of the night, played with real keys on a real page: the branch, the
// hello, the way out to the truck, the engine that will not start, the man at the window,
// and both ways it can end. With a folder it also takes pictures.
//
//   npx vite build && node tests/scene.mjs [folder for pictures]

import { mkdirSync, writeFileSync } from 'node:fs';
import { openGame } from './browser.mjs';

const folder = process.argv[2];
if (folder) mkdirSync(folder, { recursive: true });
const { page, check, finish, begin, play, press } = await openGame({ width: 1280, height: 720, from: 'menu' });
const read = (what) => page.evaluate((what) => new Function('horror', `return ${what}`)(window.horror), what);
const picture = async (name) => {
  if (!folder) return;
  await page.evaluate(() => {
    const { renderer, game } = window.horror;
    renderer.render(4, game.time);
    renderer.render(1 / 60, game.time);
  });
  await page.waitForTimeout(450);
  writeFileSync(`${folder}/${name}.jpg`, await page.screenshot({ type: 'jpeg', quality: 88 }));
};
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
const bar = () => page.evaluate(() => {
  const root = document.getElementById('talk');
  return {
    shown: root.classList.contains('shown'), name: root.querySelector('h2').textContent, text: [...root.querySelectorAll('p span.said')].map((word) => word.textContent).join(' '),
    answers: root.querySelector('ol').classList.contains('shown') ? [...root.querySelectorAll('li')].map((answer) => answer.textContent) : [],
  };
});
const goal = () => page.evaluate(() => (document.getElementById('goal').classList.contains('shown') ? document.querySelector('#goal p').textContent : ''));
await page.evaluate(() => {
  const log = (window.log = []);
  const { bus, game } = window.horror;
  const note = (type, what) => bus.on(type, (e) => { const x = what(e); if (x) log.push([+game.time.toFixed(1), x]); });
  note('story:thought', ({ name }) => `think ${name}`);
  note('mimic:spoke', ({ line }) => `call ${line}`);
  note('forest:noise', ({ sound }) => `noise ${sound}`);
  note('talk:said', ({ by, line }) => `${by} says ${line}`);
  note('truck:key', ({ way }) => `key ${way}`);
  note('truck:window', ({ whole }) => (whole ? '' : 'window breaks'));
  note('mimic:caught', () => 'caught');
  note('mimic:wake', () => 'mimic about');
  note('mimic:scream', () => 'scream');
  note('story:objective', ({ text }) => `objective ${text}`);
});
const log = () => page.evaluate(() => window.log.map(([t, x]) => `${t} ${x}`));
const said = async (what) => (await log()).some((line) => line.includes(what));

// ------------------------------------------------------ five in the morning
await page.click('#skip');
await page.waitForFunction(() => window.horror.game.state === 'playing');
await until('horror.story.chapter === "night"', 20);
await play(1);
await play(14);
const wake = await log();
const order = ['noise branch', 'call hello', 'think get-out', 'think truck-front'].map((what) => wake.findIndex((line) => line.endsWith(what)));
check('a branch, a hello, "I gotta get out of here", and then the truck', order.every((at, i) => at >= 0 && (!i || at > order[i - 1])), wake.join(', '));
check('the objective is the truck', (await goal()) === 'Get to your truck', await goal());
check('nobody is about yet', !(await read('horror.mimic.active')));
await picture('1-awake');

// ------------------------------------------------------ the truck
const toTruck = async () => {
  await page.evaluate(() => {
    const { player, world, game } = window.horror;
    if (window.horror.player.couch) return;
    const { truck } = window.horror.escape.cab;
    const at = truck.toWorld([1.9, 0, -0.1]);
    player.stand({ x: at.x, z: at.z, yaw: 0 });
    const door = truck.toWorld([0.9, 1.12, 0.28]);
    for (let i = 0; i < 30; i++) game.step(1 / 60);
    const { eye } = player.state;
    player.yaw = Math.atan2(eye.x - door.x, eye.z - door.z);
    player.pitch = Math.atan2(door.y - eye.y, Math.hypot(door.x - eye.x, door.z - eye.z));
    for (let i = 0; i < 10; i++) game.step(1 / 60);
  });
  await press('KeyE');
  await until('horror.escape.cab.seated', 6);
};
await press('KeyW', 0.3); // up from the couch
await play(3);
await toTruck();
check('the player sits in the truck', await read('horror.escape.cab.seated'));
await play(0.5);
await press('KeyE', 0.6);
check('the engine does not start', await said('key click'));
await picture('2-dead');
await until('horror.story.knock.stage === "talks"', 14);
check('somebody comes to the window', (await read('horror.story.knock.stage')) === 'talks', (await log()).slice(-4).join(', '));
await play(1.1);
await picture('3-knock');
await until('document.querySelector("#talk ol").classList.contains("shown")', 20);
let now = await bar();
check('he asks the way, and there are four things to say', now.answers.length === 4 && now.answers[3].includes('Scram'), JSON.stringify(now));
await play(0.6);
await picture('4-asks');
await press('KeyQ');
check('there is no getting out while he stands there', await read('horror.escape.cab.seated'));
await press('Digit2');
await until('horror.story.knock.words?.waiting === "answer"', 20);
now = await bar();
check('asked who he is, he is Eli, and it is not offered again', now.name === 'Eli' && now.answers.length === 3 && !now.answers.some((a) => a.includes('Who are you')), JSON.stringify(now));
await press('Digit2');
await until('horror.story.knock.words?.waiting === "answer"', 20);
now = await bar();
check('two are left', now.answers.length === 2, JSON.stringify(now));
const lines = (await log()).filter((line) => line.includes('says'));
check('nobody has said anything twice', new Set(lines.map((l) => l.split('says ')[1])).size === lines.length, lines.join(', '));

// ------------------------------------------------------ and what becomes of it
const good = process.env.END !== 'scram';
await press(good ? 'Digit1' : 'Digit2');
if (good) {
  await play(4.4);
  await picture('5-thanks');
  await until('horror.story.knock.stage === "goes"', 20);
  await play(4.5);
  await picture('6-goes');
  await until('horror.story.facts.met', 25);
  check('he has gone, and the player is alive in the seat', (await read('horror.story.facts.met')) && (await read('horror.escape.cab.seated')));
  await play(12);
  check('now the hood', (await goal()) === 'Look under the hood', `${await goal()}; ${(await log()).slice(-6).join(', ')}`);
  await press('KeyQ');
  await play(3);
  check('the player can get out', !(await read('horror.escape.cab.seated')));
  await page.evaluate(() => {
    const { bus } = window.horror;
    bus.emit('truck:hood', { way: 'lift', position: { x: 0, y: 1, z: 30 } });
  });
  await play(14);
  check('the battery is gone, and the shed is next', (await goal()).includes('shed') && (await said('think stolen')) && (await said('think spare')), `${await goal()}; ${(await log()).slice(-6).join(', ')}`);
  await until('horror.mimic.active', 40);
  check('only now is he about', await read('horror.mimic.active && horror.mimic.disguise.form === "hiker" && horror.mimic.melt === 0'));
} else {
  await play(5.5);
  await picture('5-hurt');
  await until('horror.story.knock.stage === "turns"', 20);
  await play(1.9);
  await picture('6-melts');
  await play(1.9);
  await picture('7-turns');
  await play(2.6);
  await picture('8-screams');
  await until('horror.story.knock.stage === "eats"', 10);
  await play(0.25);
  await picture('9-window');
  await play(0.8);
  await picture('10-out');
  await play(0.7);
  await picture('11-jaws');
  check('the window broke and it has the player', (await said('window breaks')) && (await said('caught')), (await log()).slice(-6).join(', '));
  await until('horror.story.chapter === "asleep"', 12);
  await until('horror.story.chapter === "night"', 12);
  await play(1.5);
  await picture('12-again');
  check('5 AM again, awake, and nothing of it left', (await read('horror.story.captures === 1 && !horror.story.knock.going && !horror.escape.cab.seated')) && (await page.evaluate(() => !document.getElementById('talk').classList.contains('shown'))));
}
if (folder) writeFileSync(`${folder}/log.txt`, (await log()).join('\n'));
await finish();
