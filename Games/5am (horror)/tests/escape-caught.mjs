// escape-caught.mjs
// @version 0.9.0
// The mimic gets the player at the truck, at the gate, in the cab and on the way
// out. Every time their hands let go and the night starts over with everything
// in its place. Then every sound of the truck and the gate, measured.
//
//   npm run build && node tests/escape-caught.mjs [folder for pictures]

import { openTruck } from './truck.js';

const { page, check, finish, play, now, has, picture, standAt, give, steps } = await openTruck(process.argv[2]);

// Puts the mimic near the player in its true form, hunting, where it sees them.
const attack = () => page.evaluate(() => {
  const { bus, game, mimic, player } = window.horror;
  bus.emit('mimic:wake', { boldness: 3 });
  mimic.spare = 0;
  const from = player.state.position;
  for (const away of [5.5, 7, 9]) {
    for (let turn = 0; turn < 6.28; turn += 0.1) {
      const at = { x: from.x + Math.sin(turn) * away, z: from.z + Math.cos(turn) * away };
      const eye = { x: at.x, y: player.world.terrain.heightAt(at.x, at.z) + 3, z: at.z };
      if (!mimic.finder.canStand(at.x, at.z, 'true') || !mimic.senses.free(player.state.eye, eye)) continue;
      mimic.disguise.reset('true');
      mimic.mover.body = 'true';
      mimic.mover.place(at.x, at.z, turn);
      mimic.machine.go('hunt');
      game.step(1 / 60);
      return away;
    }
  }
  return 0;
});
const until = (what, seconds) => page.evaluate(({ what, seconds }) => {
  const so = new Function('horror', `return ${what}`);
  let passed = 0;
  while (passed < seconds && !so(window.horror)) {
    window.horror.game.step(1 / 60);
    passed += 1 / 60;
  }
  return passed;
}, { what, seconds });

// prepare: gets the player there and leaves a key held down.
const capture = async (name, prepare, attacked = true) => {
  await page.evaluate(() => window.horror.story.begin('night', { standing: true }));
  await give();
  await prepare();
  await now();
  const from = attacked ? await attack() : 0;
  const took = await until('horror.story.chapter === "caught"', 15);
  let s = await now();
  check(`${name}: it catches you`, s.chapter === 'caught' && has(s, 'mimic:caught'), attacked ? `from ${from} m, after ${took.toFixed(1)} s` : `after ${took.toFixed(1)} s`);
  await play(0.1);
  s = await now();
  check(`${name}: your hands let go`, !s.can && !s.seated && !s.running && s.tail === 0);
  await play(0.7);
  await picture(`caught ${name}`);
  await page.keyboard.up('KeyE');
  await page.keyboard.up('KeyW');
  await until('horror.story.chapter === "night"', 14);
  s = await now();
  check(`${name}: you wake at 5 AM, with everything back in its place`, s.chapter === 'night' && s.home && s.stage === null && s.missing === 'battery' && !s.items.fuelCan, JSON.stringify({ chapter: s.chapter, home: s.home, missing: s.missing }));
};
const hold = async (key, seconds) => {
  await page.keyboard.down(key);
  await play(seconds);
};

await capture('pouring', async () => {
  await standAt('tank');
  await hold('KeyE', 2);
});
await capture('under the hood', async () => {
  await steps.liftHood();
  await hold('KeyE', 1);
});
await capture('at the gate', async () => {
  await standAt('gate');
  await hold('KeyE', 1.4);
  await page.keyboard.up('KeyE');
  await play(0.1);
  await hold('KeyE', 0.3);
  await hold('KeyW', 0.8);
});
await capture('climbing in', async () => {
  await standAt('door');
  await hold('KeyE', 0.6);
});
await capture('in the cab', async () => {
  await steps.getIn();
  await hold('KeyE', 0.5);
});
await capture('without gas', async () => {
  await steps.battery();
  await steps.fuel();
  await steps.gate();
  await steps.start();
}, false);

// ------------------------------------------------------ how it sounds
const sounds = await page.evaluate(async () => {
  const { audio, bus, player, game, story } = window.horror;
  story.begin('night', { standing: true });
  const { context } = audio;
  await context.resume();
  const meter = new AnalyserNode(context, { fftSize: 2048 });
  audio.buses.effects.connect(meter);
  const samples = new Float32Array(2048);
  const { eye } = player.state;
  const position = { x: eye.x, y: eye.y - 0.4, z: eye.z - 1 };
  const engine = (revs, gas, speed) => () => bus.emit('truck:engine', { running: true, revs, gas, speed, position });
  const key = (way) => () => bus.emit('truck:key', { way, position });
  const all = {
    'hood up': [() => bus.emit('truck:hood', { way: 'lift', position })],
    'hood down': [() => bus.emit('truck:hood', { way: 'drop', position })],
    'fitting': [() => bus.emit('truck:work', { kind: 'truckBattery', going: true, amount: 0, position }), () => bus.emit('truck:work', { kind: 'truckBattery', going: false, amount: 1, position })],
    'fitted': [() => bus.emit('truck:fitted', { kind: 'truckBattery', position })],
    'pouring': [() => bus.emit('truck:work', { kind: 'fuelCan', going: true, amount: 0, position }), () => bus.emit('truck:work', { kind: 'fuelCan', going: false, amount: 1, position })],
    'can': [() => bus.emit('truck:fitted', { kind: 'fuelCan', position })],
    'door open': [() => bus.emit('truck:door', { way: 'open', position })],
    'door shut': [() => bus.emit('truck:door', { way: 'shut', position })],
    'gate locked': [() => bus.emit('gate:moved', { open: 0, speed: 0, position })],
    'padlock': [() => bus.emit('gate:unlocked', { position })],
    'gate': [() => bus.emit('gate:moved', { open: 0.5, speed: 26, position })],
    'gate open': [() => bus.emit('gate:opened', { position })],
    'click': [key('click')],
    'starter': [key('crank')],
    'dying': [key('die')],
    'catching': [key('catch')],
    'idling': [engine(0, false, 0), null, 1600],
    'pulling': [engine(0.7, true, 5)],
    'rolling': [engine(0.3, false, 9)],
    'stall': [() => (engine(0, false, 0)(), bus.emit('truck:engine', { running: false }), key('stall')())],
    'hit': [() => bus.emit('truck:hit', { position })],
    'radio': [() => bus.emit('truck:radio', { line: 'walt-radio-1' }), () => bus.emit('truck:radio', { line: null })],
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const level = async (ms) => {
    let peak = 0;
    let sum = 0;
    let count = 0;
    const end = performance.now() + ms;
    while (performance.now() < end) {
      meter.getFloatTimeDomainData(samples);
      for (const v of samples) {
        peak = Math.max(peak, Math.abs(v));
        sum += v * v;
      }
      count += samples.length;
      await wait(15);
    }
    return [peak, Math.sqrt(sum / count)];
  };
  const levels = {};
  await wait(4000); // the last capture dies away
  for (const [name, [start, stop, before = 0]] of Object.entries(all)) {
    start();
    await wait(before);
    levels[name] = await level(850);
    stop?.();
    if (stop) await wait(300);
  }
  bus.emit('story:chapter', { chapter: 'night' });
  await wait(2200);
  return { levels, after: (await level(300))[0], steps: game.time };
});
const list = Object.entries(sounds.levels);
check('every sound of the truck and the gate can be heard and none is too loud', list.every(([, [peak]]) => peak > 0.03 && peak < 1), list.map(([name, [peak, rms]]) => `${name} ${peak.toFixed(2)}/${rms.toFixed(2)}`).join(', '));
check('and none of them goes on when the night starts over', sounds.after < 0.02, sounds.after.toFixed(3));

await finish();
