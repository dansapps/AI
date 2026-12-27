// escape.mjs
// @version 0.11.0
// Gets the truck running with real keys and drives out: battery, fuel, gate,
// key, gas, the long road and the end.
//
//   npm run build && node tests/escape.mjs [folder for pictures]

import { openTruck } from './truck.js';

const { page, check, finish, begin, play, press, now, has, picture, standAt, give, steps } = await openTruck(process.argv[2]);
const turn = (degrees) => page.evaluate((degrees) => (window.horror.player.yaw += (degrees * Math.PI) / 180), degrees);

// ------------------------------------------------------ with empty hands
let s = await steps.getIn();
check('the truck can be entered', s.focus === 'truck door' && /get in/.test(s.hint), `"${s.hint}"`);
s = await now();
check('and there you sit', s.seated && has(s, 'truck:door', 'shut') && /turn the key/.test(s.hint), `"${s.hint}"`);
await picture('cab');
await press('KeyE', 0.6);
s = await now();
check('without a battery it only clicks', has(s, 'truck:key', 'click') && !has(s, 'truck:key', 'crank') && has(s, 'use:say'));
await steps.getOut();
s = await now();
check('Q gets you out again', !s.seated && s.stance === 'stand');
await standAt('gate');
await press('KeyE');
s = await now();
check('the gate is locked and says where the key is', s.focus === 'gate' && /lookout/.test(s.hint), `"${s.hint}"`);
await standAt('tank');
await press('KeyE');
s = await now();
check('the tank is dry and says where there is fuel', s.focus === 'truck tank' && /camp/.test(s.hint), `"${s.hint}"`);
await steps.liftHood();
await press('KeyE');
s = await now();
check('the empty tray says where there is a battery', s.focus === 'truck battery' && /shed/.test(s.hint), `"${s.hint}"`);

// ------------------------------------------------------ with all three
await give();
await play(6); // until the last line spoken is gone
s = await now();
check('now the battery can be fitted', /fit the battery/.test(s.hint), `"${s.hint}"`);
await press('KeyE', 1.5);
await picture('hood');
s = await now();
const kept = s.items.truckBattery;
await press('KeyE', 2);
s = await now();
check('it goes in, also in two goes', kept === 1 && !s.items.truckBattery && has(s, 'truck:fitted', 'truckBattery') && has(s, 'noise:made', 'battery'));
await steps.getIn();
await press('KeyE', 0.5);
s = await now();
check('it does not start with the hood up', s.missing === 'hood' && !has(s, 'truck:key', 'crank'));
await steps.getOut();
await steps.dropHood();
s = await now();
check('the hood drops, and is heard', has(s, 'truck:hood', 'drop') && has(s, 'noise:made', 'hood'));
await steps.getIn();
await press('KeyE', 3);
s = await now();
check('without fuel it turns over and dies', has(s, 'truck:key', 'crank') && has(s, 'truck:key', 'die') && !s.running);
await steps.getOut();
await standAt('tank');
await page.keyboard.down('KeyE');
await play(4);
await picture('fuel');
await play(4.6);
await page.keyboard.up('KeyE');
s = await now();
check('the fuel goes in', !s.items.fuelCan && has(s, 'truck:fitted', 'fuelCan') && has(s, 'noise:made', 'pouring'));
await steps.getIn();
await press('KeyE', 3);
s = await now();
check('with the gate shut it goes nowhere', s.missing === 'gate' && !s.running && !s.stage);
await steps.getOut();
await steps.gate();
s = await now();
check('the gate is unlocked and pushed open', has(s, 'gate:unlocked') && has(s, 'gate:opened') && !s.items.gateKey && !s.missing);

// ------------------------------------------------------ away
const waited = await steps.start();
s = await now();
check('the engine catches after a few tries', s.running && waited > 4 && waited < 9, `${waited} s`);
check('the chase is on, and the real mimic sleeps', s.stage === 'chase' && s.chapter === 'escape' && s.mimic === 'dormant', `${s.stage}, ${s.chapter}, ${s.mimic}`);
await play(1);
await page.keyboard.down('KeyW');
await play(1.6);
await picture('chase-front');
await turn(165);
let nearest = 99;
for (let i = 0; i < 60; i++) {
  s = await now();
  if (s.stage !== 'chase') break;
  if (s.chasing) nearest = Math.min(nearest, s.gap);
  await play(0.2);
  if (i === 14) await picture('chase-back');
}
check('holding W gets you through the gate, just', s.stage === 'road' && nearest < 5, `it came within ${nearest.toFixed(1)} m`);
await play(1);
await picture('road-back');
await play(4);
s = await now();
check('behind you it calls once more', has(s, 'mimic:call'), s.log.filter(([t]) => t === 'mimic:call').map(([, line]) => line).join(', '));
await turn(-165);
await play(5);
await picture('road');
const lines = [];
const left = () => page.evaluate(() => { const { figure, rolled } = window.horror.escape.escape; return figure === null ? 99 : figure - rolled; });
for (let i = 0; i < 120 && s.stage === 'road'; i++) {
  await play(0.25);
  s = await now();
  lines.push(...s.log.filter(([t, v]) => t === 'story:caption' && v).map(([, v]) => v));
  if ((await left()) < 24) break;
}
await picture('figure');
await page.keyboard.up('KeyW');
check('Walt calls, always with the same words', lines.length === 3 && new Set(lines).size === 1, `${lines.length} times`);
await play(3);
await picture('voice');
await play(5);
await picture('words');
s = await now();
check('it ends in the dark, and somebody else is asked the way', s.stage === 'black' && s.black === 1 && has(s, 'mimic:call', 'turned-around') && !has(s, 'story:escaped'), `${s.stage}, black ${s.black}, ${s.log.filter(([t]) => t === 'mimic:call').map(([, v]) => v).join(' ')}`);

// ------------------------------------------------------ and again
await play(7);
await page.evaluate(() => window.horror.renderer.render(1 / 60, window.horror.game.time));
s = await now();
const words = await page.locator('#screen').innerText();
check('then the start screen is back', s.log.filter(([t]) => t === 'story:escaped').length === 1 && (await page.evaluate(() => window.horror.game.state)) === 'menu' && /You drove out at \d/.test(words), words.match(/You drove out[^\n]*/)?.[0]);
check('and everything is back in its place', s.stage === null && !s.seated && !s.running && s.home && s.missing === 'battery' && s.tail === 0 && s.black === 0, JSON.stringify({ home: s.home, black: s.black }));
await begin();
await play(0.3); // you sit on the couch
await press('KeyW');
await play(3); // up from the couch
for (const spot of ['hood', 'tank', 'door', 'gate']) {
  await standAt(spot);
  await press('KeyE', 1.2);
  s = await now();
  check(`in the evening the ${spot} only gets a line`, has(s, 'use:say') && !s.log.some(([t]) => /^(truck|gate):/.test(t)) && !s.seated && s.home, `"${s.hint}"`);
}
await page.evaluate(() => window.horror.story.begin('night', { standing: true }));
await page.keyboard.press('KeyF');
await play(0.5);
const lamp = await page.evaluate(() => {
  const { flashlight: { light, beam }, renderer } = window.horror;
  return { distance: light.distance, intensity: light.intensity, half: beam.halfAngle, error: renderer.webgl.getContext().getError() };
});
check('the flashlight has its own light back', lamp.distance === 45 && lamp.intensity > 100 && lamp.half === 25 && lamp.error === 0, JSON.stringify(lamp));

await finish();
