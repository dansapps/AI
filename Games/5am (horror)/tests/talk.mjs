// talk.mjs
// @version 0.11.0
// Talks with the mimic in the real game, in a real browser: with free hands, with
// the axe raised, with an arm full of logs, with a note in the hand and through
// the pause menu; into the cabin, through the window, and to the bad end, after
// which the night starts over with a clean screen.
//
//   npx vite build && node tests/talk.mjs [folder for pictures]

import { mkdirSync, writeFileSync } from 'node:fs';
import { openGame } from './browser.mjs';

const folder = process.argv[2];
if (folder) mkdirSync(folder, { recursive: true });
const { page, check, finish, begin, play, press, stand } = await openGame({ width: 1280, height: 720 });
const read = (what) => page.evaluate((what) => new Function('horror', `return ${what}`)(window.horror), what);
const picture = async (name) => {
  if (!folder) return;
  await page.evaluate(() => {
    const { renderer, game } = window.horror;
    renderer.render(4, game.time);
    renderer.render(1 / 60, game.time);
  });
  await page.waitForTimeout(600); // the bar fades in on the browser's own clock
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
const waiting = 'horror.mimic.plan.words?.waiting === "answer"';
const bar = () => page.evaluate(() => {
  const root = document.getElementById('talk');
  const shown = root.classList.contains('shown');
  return {
    shown, name: root.querySelector('h2').textContent, text: [...root.querySelectorAll('p span.said')].map((word) => word.textContent).join(' '),
    answers: root.querySelector('ol').classList.contains('shown') ? [...root.querySelectorAll('li')].map((answer) => answer.textContent) : [],
  };
});
// The Hiker stands so far in front of the player, its back to them, and begins to talk.
const meet = (id, away = 4.5, boldness = 1) => page.evaluate(({ id, away, boldness }) => {
  const { bus, game, mimic, player } = window.horror;
  if (!mimic.active) bus.emit('mimic:wake', { boldness });
  const { eye, position } = player.state;
  for (let i = 0; i < 63; i++) {
    const turn = player.yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.1;
    const at = { x: position.x - Math.sin(turn) * away, z: position.z - Math.cos(turn) * away };
    if (!mimic.finder.canStand(at.x, at.z, 'true') || !mimic.senses.free(eye, { x: at.x, y: player.world.terrain.heightAt(at.x, at.z) + 1.2, z: at.z })) continue;
    mimic.mover.place(at.x, at.z, turn);
    player.yaw = turn;
    player.pitch = 0;
    game.step(1 / 60);
    mimic.machine.go('talk', { id });
    return true;
  }
  return false;
}, { id, away, boldness });
const YARD = [1.4, 9.5, [1.4, 1.2, 16]];
const quiet = async () => {
  await page.evaluate(() => window.horror.bus.emit('mimic:sleep', {}));
  await play(0.2);
};

await begin();
check('there is no bar while nobody talks', !(await bar()).shown);

// ------------------------------------------------------ whatever the hands are doing
const talkWith = async (name, prepare) => {
  await prepare();
  const there = await meet('cabin');
  await until(waiting, 20);
  const asks = await bar();
  await picture(name);
  await page.keyboard.press('Digit1');
  await play(0.4);
  const says = await bar();
  check(`${name}: it talks, and 1 answers`, there && asks.answers.length === 3 && says.name === 'You' && says.answers.length === 0 && says.text !== '', `${asks.text} / ${says.text}`);
  await quiet();
  check(`${name}: when it sleeps the bar is gone`, !(await bar()).shown);
};
await talkWith('with free hands', () => stand(...YARD));
await talkWith('with the axe raised', async () => {
  await stand(2.3, 6.9, [3.55, 0.2, 7.7]);
  await press('KeyE');
  await until('horror.chopping.busy', 2);
  await play(2.4);
  await page.keyboard.down('KeyE');
  await play(0.5);
});
await page.keyboard.up('KeyE');
await play(1.5);
await press('KeyS', 0.4); // walking off puts the axe down
await until('!horror.chopping.busy', 6);
check('the axe is back in its place', !(await read('horror.chopping.busy')));
await talkWith('with an arm full of logs', async () => {
  await stand(...YARD);
  await page.evaluate(() => {
    const { bus, firewood } = window.horror;
    firewood.carried = 3;
    bus.emit('wood:carried', { carried: 3 });
  });
});
check('the logs are still in the arms', (await read('horror.firewood.carried')) === 3);
await page.evaluate(() => {
  const { bus, firewood } = window.horror;
  firewood.carried = 0;
  bus.emit('wood:carried', { carried: 0 });
});
await talkWith('with a note in the hand', async () => {
  await stand(...YARD);
  await page.evaluate(() => window.horror.bus.emit('note:opened', { id: 'x', paper: window.horror.world.props.notes[0].paper }));
  await play(1);
});
await page.evaluate(() => window.horror.bus.emit('note:closed', { id: 'x' }));

// ------------------------------------------------------ in the pause menu
await stand(...YARD);
await meet('cabin');
await until(waiting, 20);
const asked = await bar();
await page.evaluate(() => window.horror.input.release());
await page.waitForFunction(() => window.horror.game.state === 'paused', null, { timeout: 5000 });
await page.keyboard.press('Digit1');
await play(20); // longer than he waits for an answer
const paused = await bar();
check('in the pause menu it waits, and no key answers', paused.text === asked.text && paused.answers.length === 3 && (await read('horror.mimic.plan.words.part')) === 'ask');
await page.waitForTimeout(1300); // the browser wants a second before it takes the mouse again
await page.click('#play');
await page.waitForFunction(() => window.horror.game.state === 'playing', null, { timeout: 5000 });
await page.keyboard.press('Digit2');
await play(0.4);
check('afterwards it goes on where it was', (await bar()).name === 'You');
await quiet();

// ------------------------------------------------------ friendly, and what the player makes of it
await stand(...YARD);
await page.evaluate(() => {
  window.thought = [];
  window.horror.bus.on('story:thought', ({ name }) => window.thought.push(name));
  window.horror.mimic.talks.forget();
});
await meet('friend', 4.5, 0);
await until(waiting, 25);
await play(1);
await picture('friendly');
check('there are four things to say to him', (await bar()).answers.length === 4, JSON.stringify(await bar()));
for (const left of [3, 2]) {
  await page.keyboard.press('Digit1');
  await until(`!(${waiting})`, 2);
  await until(waiting, 25);
  check(`asked something, ${left} are left`, (await bar()).answers.length === left, JSON.stringify(await bar()));
}
await page.keyboard.press('Digit2');
await until('horror.mimic.machine.name !== "talk"', 20);
check('he goes his way', (await read('horror.mimic.machine.name')) === 'patrol' && (await read('horror.mimic.disguise.form')) === 'hiker', await read('horror.mimic.machine.name'));
await play(7);
check('then the bar goes, and the player thinks him strange but friendly', !(await bar()).shown && (await page.evaluate(() => window.thought)).includes('nice-guy'), (await page.evaluate(() => window.thought)).join());
await quiet();

// ------------------------------------------------------ his skin
await stand(...YARD);
await meet('warm', 3, 1);
await play(12); // it creeps on
await until(waiting, 25);
await picture('his skin');
check('his skin has begun to run', (await read('horror.mimic.melt')) >= 0.2 && (await read('horror.mimicBody.hides.hiker.uniforms.uMelt.value')) >= 0.15, `${await read('horror.mimic.melt')}`);
await page.keyboard.press('Digit2');
await until(`!(${waiting})`, 2);
await until(waiting, 25);
await quiet();

// ------------------------------------------------------ into the cabin, and through the window
await stand(-1.85, 0.1, [-3, 0.45, 0.1]);
await press('KeyE');
await until('horror.firewood.fire.burning', 12);
await stand(-1.9, 0.9, [0, 1, -2]); // by the fire, away from the window
await page.evaluate(() => {
  const { bus, mimic } = window.horror;
  bus.emit('mimic:wake', { boldness: 0 });
  mimic.machine.go('visit');
});
await until('horror.mimic.machine.name === "talk"', 60);
await stand(-1.9, 0.9, [-2.35, 1.7, 2.8]);
await until(waiting, 20);
await picture('through the window');
const outside = await bar();
check('he comes to the window and asks', outside.text.includes('Anyone home?') && outside.answers.length === 3, outside.text);
await page.keyboard.press('Digit2');
await until('horror.mimic.machine.name !== "talk"', 20);
check('asked in, he would rather not', (await read('horror.mimic.machine.name')) === 'patrol' && (await bar()).text.includes('rather'), (await bar()).text);
await quiet();

// ------------------------------------------------------ and what he is
await stand(...YARD);
await meet(undefined, 5, 2);
check('close to the end there is one more talk', (await read('horror.mimic.plan.id')) === 'unveiled');
await play(3);
await play(1.5);
await picture('little is left of him');
await until(waiting, 25);
await page.keyboard.press('Digit1');
await until('horror.mimic.machine.name === "hunt"', 20);
check('then he changes, before their eyes', (await read('horror.mimic.disguise.form')) === 'true' && (await read('horror.mimic.boldness')) === 3 && (await bar()).text.endsWith('Hungry.'), (await bar()).text);
for (const [name, seconds] of [['changing 1', 0.7], ['changing 2', 0.7], ['changing 3', 0.8], ['changing 4', 1.0], ['screams', 1.0]]) {
  await play(seconds);
  await picture(name);
}
check('the player knows what to do', (await page.evaluate(() => window.thought)).includes('run'));
await until('horror.story.chapter === "caught"', 20);
await play(0.9);
await picture('caught');
check('when it has the player the bar is gone', (await read('horror.story.chapter')) === 'caught' && !(await bar()).shown);
await until('horror.story.chapter === "night"', 14);
await play(1);
check('and stays gone when the night starts over', !(await bar()).shown && (await bar()).answers.length === 0);
await until('horror.mimic.active', 60);
check('he is a man again, and has said all that already', (await read('horror.mimic.disguise.form')) === 'hiker' && (await read('horror.mimic.talks.choose("meet", 0)')) !== 'friend');

await finish();
