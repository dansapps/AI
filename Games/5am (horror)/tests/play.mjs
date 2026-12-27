// play.mjs
// @version 0.12.0
// Plays the built game in a real browser with real key presses and mouse moves,
// and fails if anything does not respond or the console shows an error.
//
//   npm run build && node tests/play.mjs

import { openGame } from './browser.mjs';

const { page, check, finish } = await openGame();

// Runs the game for some seconds and returns what the player did.
const play = (seconds) => page.evaluate((seconds) => {
  const { game, player, bus } = window.horror;
  const from = { ...player.state.position };
  let steps = 0;
  const stop = bus.on('player:footstep', () => steps++);
  for (let i = 0; i < seconds * 60; i++) game.step(1 / 60);
  stop();
  const s = player.state;
  return { speed: s.speed, gait: s.gait, stance: s.stance, eye: s.eye.y - s.position.y, noise: s.noise, steps, yaw: s.yaw, pitch: s.pitch, moved: Math.hypot(s.position.x - from.x, s.position.z - from.z) };
}, seconds);
const put = (x, z, yaw) => page.evaluate(({ x, z, yaw }) => {
  const { game, player } = window.horror;
  Object.assign(player.body.position, { x, z });
  player.body.velocity.x = player.body.velocity.z = 0;
  player.yaw = (yaw * Math.PI) / 180;
  game.step(1 / 60);
}, { x, z, yaw });

check('starts on the menu', await page.evaluate(() => window.horror.game.state === 'menu' && !document.getElementById('screen').hidden));
await page.click('#play');
await page.waitForFunction(() => window.horror.game.state === 'playing', null, { timeout: 5000 }).catch(() => {});
check('a click starts the game and hides the menu', await page.evaluate(() => window.horror.game.state === 'playing' && document.getElementById('screen').hidden));
check('captures the mouse', await page.evaluate(() => window.horror.input.mode === 'locked'), await page.evaluate(() => window.horror.input.mode));

const rest = await play(1);
check('stands still until a key is pressed', rest.moved < 0.001 && rest.gait === 'still');

await page.mouse.move(320, 200);
const before = await play(0.1);
await page.mouse.move(420, 160, { steps: 4 });
const looked = await play(0.1);
const turned = [before.yaw - looked.yaw, looked.pitch - before.pitch].map((r) => (r * 180) / Math.PI);
check('moving the mouse 100 right and 40 up turns the view 12 and 5 degrees', Math.abs(turned[0] - 12) < 0.5 && Math.abs(turned[1] - 4.8) < 0.5, turned.map((d) => d.toFixed(1)).join(' and '));

await put(1.9, 29, 178); // on the road, past the truck to the gate
await page.keyboard.down('KeyW');
const walked = await play(2);
check('W walks', walked.gait === 'walk' && walked.speed > 1.2 && walked.steps >= 3, `${walked.speed.toFixed(2)} m/s, ${walked.steps} steps, heard from ${walked.noise.toFixed(0)} m`);
await page.keyboard.down('ShiftLeft');
const ran = await play(2);
check('Shift sprints', ran.gait === 'sprint' && ran.speed > 3, `${ran.speed.toFixed(2)} m/s, ${ran.steps} steps, heard from ${ran.noise.toFixed(0)} m`);
await page.keyboard.up('ShiftLeft');
await page.keyboard.up('KeyW');
const slid = await play(1.5);
check('letting go stops after a short slide', slid.speed === 0 && slid.moved > 0.4 && slid.moved < 2.5, `${slid.moved.toFixed(2)} m`);

await page.keyboard.press('KeyC');
await page.keyboard.down('KeyW');
const crept = await play(1.5);
check('C crouches', crept.stance === 'crouch' && crept.speed < 1 && crept.eye < 1.1, `${crept.speed.toFixed(2)} m/s, eyes at ${crept.eye.toFixed(2)} m`);

await put(14.9, -3.0, -66);
const under = await play(6);
check('crouching gets under the leaning trunk', under.moved > 4 && under.moved < 6, `${under.moved.toFixed(1)} m`);
await page.keyboard.press('KeyC');
await play(1);
await put(14.9, -3.0, -66);
const blocked = await play(1.6);
check('standing does not', blocked.moved < 3, `${blocked.moved.toFixed(1)} m`);
await page.keyboard.up('KeyW');

// The cabin door, with the real keys. Positions are in the cabin's own metres.
const putIndoors = async (x, z, yaw) => {
  const at = await page.evaluate(({ x, z }) => ({ ...window.horror.world.cabin.frame.toWorld(x, z), turn: window.horror.world.cabin.frame.turn }), { x, z });
  await put(at.x, at.z, yaw + at.turn);
};
await page.evaluate(() => {
  const { bus } = window.horror;
  window.horror.heard = [];
  window.horror.shelter = [];
  bus.on('noise:made', (n) => window.horror.heard.push(n.noise));
  bus.on('player:shelter', ({ amount }) => window.horror.shelter.push(amount));
});
const door = () => page.evaluate(() => {
  const { doors, interactor, heard, shelter, player, renderer, world } = window.horror;
  const loudest = Math.max(0, ...heard);
  heard.length = 0;
  const { open, angle } = doors.list[0].body;
  const hint = document.getElementById('hint');
  return {
    open, angle, loudest, shelter: shelter.at(-1), focus: interactor.focus?.thing.id, dot: !document.getElementById('dot').hidden,
    hint: hint.classList.contains('shown') ? hint.innerText.replace(/\s+/g, ' ').trim() : '', indoors: player.state.indoors, surface: player.state.surface,
    sky: world.atmosphere.uniforms.uOpenings.value[3].w, errors: renderer.webgl.getContext().getError(),
  };
});
const press = async (key, seconds) => {
  const [down, up] = key.startsWith('Mouse') ? ['down', 'up'].map((way) => () => page.mouse[way]({ button: key === 'Mouse0' ? 'left' : 'right' })) : [() => page.keyboard.down(key), () => page.keyboard.up(key)];
  await down();
  await play(seconds);
  await up();
};
const at = (d) => `${d.angle.toFixed(0)} degrees, heard from ${d.loudest.toFixed(1)} m`;
await putIndoors(2.05, 2.25, 135);
await page.evaluate(() => { window.horror.player.pitch = -0.25; });
await play(0.6);
const shut = await door();
check('looking at the door says what the keys do', shut.focus === 'door cabin' && shut.dot && shut.hint === 'E hold to ease it open, tap to throw it open' && shut.shelter === 1, shut.hint);
await press('KeyE', 0.85);
await play(1);
const eased = await door();
check('holding E eases it open quietly and it stays there', eased.angle > 10 && eased.angle < 30 && eased.loudest > 0 && eased.loudest <= 4, at(eased));
check('the open door lets the night in', eased.sky > 0.2 && eased.shelter < 0.9 && eased.shelter > 0.5, `shelter ${eased.shelter.toFixed(2)}`);
await press('KeyQ', 0.05);
await play(1);
const slammed = await door();
check('tapping Q slams it, loudly', slammed.angle === 0 && slammed.loudest > 15 && slammed.shelter === 1, at(slammed));
await putIndoors(2.15, 2.15, 130);
await press('Mouse0', 0.05);
await play(1.5);
const thrown = await door();
check('a click throws it wide open', thrown.open > 0.85 && thrown.loudest >= 15, at(thrown));
await putIndoors(1.4, 1.5, 180);
await press('KeyW', 2.6);
const outside = await door();
check('you can walk out through it', !outside.indoors && outside.shelter === 0, `on ${outside.surface}`);
await putIndoors(1.4, 4.1, 0);
await page.mouse.down({ button: 'right' });
await play(5);
await page.mouse.up({ button: 'right' });
const pulled = await door();
check('holding the right button from outside eases it shut', pulled.angle === 0 && pulled.loudest < 6, at(pulled));
await page.keyboard.down('KeyW');
const stopped = await play(1);
await page.keyboard.up('KeyW');
check('and then it keeps you out', stopped.moved < 1.1 && !(await door()).indoors, `${stopped.moved.toFixed(2)} m`);

const wave = await page.evaluate(async () => {
  const { audio, bus, player } = window.horror;
  const { context } = audio;
  await context.resume();
  const meter = new AnalyserNode(context, { fftSize: 2048 });
  audio.buses.effects.connect(meter); // without wind and insects
  const speakers = new AnalyserNode(context, { fftSize: 2048 });
  audio.out.connect(speakers);
  let loudest = 0; // what really reaches the speakers
  const levels = {};
  const samples = new Float32Array(2048);
  const { eye } = player.state;
  const position = { x: eye.x, y: eye.y - 0.5, z: eye.z - 0.8 };
  const step = (gait) => () => bus.emit('player:footstep', { position: player.state.position, foot: 'left', gait, surface: 'leaves', brush: 0, twig: false, strength: 1, noise: 5 });
  const sounds = {
    crouch: step('crouch'),
    walk: step('walk'),
    sprint: step('sprint'),
    creak: () => bus.emit('door:creaked', { id: 'test', manner: 'ease', speed: 30, position, noise: 3 }),
    shut: () => bus.emit('door:stopped', { id: 'test', open: 0, reason: 'shut', manner: 'ease', force: 0.07, position }),
    slam: () => bus.emit('door:stopped', { id: 'test', open: 0, reason: 'shut', manner: 'throw', force: 1, position }),
  };
  for (const [name, make] of Object.entries(sounds)) {
    await new Promise((r) => setTimeout(r, 700));
    make();
    let peak = 0;
    const until = performance.now() + 450;
    while (performance.now() < until) {
      meter.getFloatTimeDomainData(samples);
      for (const v of samples) peak = Math.max(peak, Math.abs(v));
      speakers.getFloatTimeDomainData(samples);
      for (const v of samples) loudest = Math.max(loudest, Math.abs(v));
      await new Promise((r) => setTimeout(r, 10));
    }
    levels[name] = peak;
  }
  return { state: context.state, levels, loudest };
});
const { crouch, walk, sprint, creak, shut: click, slam } = wave.levels;
check('footsteps make sound, louder the faster you go', wave.state === 'running' && crouch > 0.01 && walk > crouch * 1.4 && sprint > walk * 1.2 && sprint < 1, `peaks: crouch ${crouch.toFixed(2)}, walk ${walk.toFixed(2)}, sprint ${sprint.toFixed(2)}`);
check('the door creaks softly and slams hard', creak > 0.02 && creak < 0.35 && click > 0.02 && click < 0.45 && slam > 0.45, `peaks: creak ${creak.toFixed(2)}, shut ${click.toFixed(2)}, slam ${slam.toFixed(2)}`);
check('nothing reaches the speakers louder than they can play', wave.loudest > 0.3 && wave.loudest <= 0.985, `loudest ${wave.loudest.toFixed(2)}`);

// Stamina: run in the open until nothing is left, keep holding Shift, then rest.
await page.evaluate(() => {
  const { game, player, bus } = window.horror;
  const breaths = [];
  const said = [];
  bus.on('player:breath', (b) => breaths.push(b));
  bus.on('player:exhausted', (e) => said.push(e.exhausted));
  const run = (seconds) => {
    for (let i = 0; i < seconds * 60; i++) {
      // A treadmill: the real controls and body, but never far from the start.
      Object.assign(player.body.position, { x: -0.3, z: 29 });
      game.step(1 / 60);
    }
    return { ...player.state, rate: player.breath.rate };
  };
  window.horror.treadmill = run;
  window.horror.breaths = breaths;
  window.horror.said = said;
});
const report = (seconds) => page.evaluate((seconds) => {
  const { breaths, said, treadmill, renderer, game } = window.horror;
  breaths.length = 0;
  const s = treadmill(seconds);
  for (let i = 0; i < 3; i++) renderer.render(0.5, game.time);
  const u = renderer.lens.uniforms;
  return {
    speed: s.speed, gait: s.gait, stamina: s.stamina, effort: s.effort, exhausted: s.exhausted, rate: s.rate, said: [...said],
    breaths: breaths.length, noise: Math.max(0, ...breaths.map((b) => b.noise)), vignette: u.uVignette.value, blur: u.uBlur.value,
  };
}, seconds);
const show = (r) => `stamina ${Math.round(r.stamina * 100)}%, ${r.speed.toFixed(2)} m/s, ${Math.round(r.rate)} breaths a minute heard from ${r.noise.toFixed(1)} m, vignette ${r.vignette.toFixed(2)}`;
await page.keyboard.up('KeyW');
await report(30);
await page.keyboard.down('KeyW');
await page.keyboard.down('ShiftLeft');
const early = await report(12);
check('twelve seconds of sprinting leaves plenty, and nothing is felt yet', !early.exhausted && early.stamina > 0.5 && early.speed > 3 && early.vignette < 0.02 && early.rate < 25, show(early));
const spent = await report(19.5);
check('running out makes you slow even with Shift held', spent.exhausted && spent.gait === 'walk' && spent.speed < 1.75, show(spent));
check('exhaustion speeds up the breath, carries further and closes in the view', spent.rate > 38 && spent.noise > 4 && spent.vignette > 0.15 && spent.blur > 0.15);
await page.keyboard.up('ShiftLeft');
await page.keyboard.up('KeyW');
const restored = await report(25);
check('resting brings everything back', restored.stamina === 1 && !restored.exhausted && restored.rate < 18 && restored.vignette < 0.02 && restored.said.join() === 'true,false', show(restored));

const breathing = await page.evaluate(async () => {
  const { audio, bus, player } = window.horror;
  const { context } = audio;
  await new Promise((r) => setTimeout(r, 1500));
  const meter = new AnalyserNode(context, { fftSize: 2048 });
  audio.buses.effects.connect(meter); // without wind and insects
  const samples = new Float32Array(2048);
  const levels = [];
  for (const effort of [0.05, 0.3, 1]) {
    let sum = 0;
    // Every breath differs a little, so average a few.
    for (const part of ['in', 'out', 'in', 'out']) {
      let loudest = 0;
      bus.emit('player:breath', { part, effort, seconds: 0.8, position: player.state.eye, noise: 0 });
      const until = performance.now() + 750;
      while (performance.now() < until) {
        meter.getFloatTimeDomainData(samples);
        loudest = Math.max(loudest, Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length));
        await new Promise((r) => setTimeout(r, 15));
      }
      sum += loudest / 4;
    }
    levels.push(sum);
  }
  return levels;
});
check('breathing is silent when rested and louder with effort', breathing[0] < 0.002 && breathing[1] > 0.004 && breathing[2] > breathing[1] * 1.8, `levels ${breathing.map((v) => v.toFixed(3)).join(', ')}`);

// Flashlight: compare the middle of the picture with the light off and on.
const look = () => page.evaluate(() => {
  const { renderer, game, flashlight } = window.horror;
  renderer.render(8, game.time);
  renderer.render(8, game.time);
  const { canvas } = renderer;
  const small = new OffscreenCanvas(64, 40).getContext('2d', { willReadFrequently: true });
  renderer.render(0.01, game.time);
  small.drawImage(canvas, 0, 0, 64, 40);
  const mean = (x, y, w, h) => {
    const { data } = small.getImageData(x, y, w, h);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    return sum / (data.length / 4);
  };
  return { middle: mean(26, 18, 12, 10), corner: mean(0, 0, 14, 12), on: flashlight.battery.on, battery: flashlight.battery.level };
});
await put(-13, -23, 70); // on the trail, under thick trees where little moonlight gets in
await page.evaluate(() => { window.horror.player.pitch = -0.1; });
await play(0.5);
const dark = await look();
await page.keyboard.press('KeyF');
await play(1);
const bright = await look();
check('F lights the middle of the view and not the corners', !dark.on && bright.on && bright.middle > dark.middle * 2.5 && bright.corner < dark.corner * 1.6, `middle ${dark.middle.toFixed(0)} to ${bright.middle.toFixed(0)}, corner ${dark.corner.toFixed(0)} to ${bright.corner.toFixed(0)}, out of 255`);
await play(30);
const later = await look();
check('the battery drains while it is on', Math.abs(bright.battery - later.battery - 0.1) < 0.01, `${Math.round(bright.battery * 100)}% to ${Math.round(later.battery * 100)}% in 30 s`);
await page.keyboard.press('KeyF');
await play(1);
const again = await look();
check('F turns it off again', !again.on && again.middle < bright.middle / 2);

await page.keyboard.press('KeyB');
check('B does nothing while the test panel is closed', (await look()).battery === again.battery);
await page.keyboard.press('KeyT');
await page.waitForTimeout(300);
await play(0.1);
await page.keyboard.press('KeyB');
check('B steps through battery levels while the panel is open', (await look()).battery === 0.34);
for (let i = 0; i < 2; i++) await page.keyboard.press('KeyB');
await page.keyboard.press('KeyF');
const died = await page.evaluate(() => {
  const { game, bus, flashlight } = window.horror;
  const said = [];
  bus.on('flashlight:switched', (s) => said.push(s.reason));
  for (let i = 0; i < 60 * 8; i++) game.step(1 / 60);
  return { said, on: flashlight.battery.on, light: flashlight.battery.light };
});
check('an empty battery dies by itself', died.said.join() === 'died' && !died.on && died.light === 0, died.said.join());
await page.keyboard.press('KeyT');

await page.keyboard.press('KeyT');
await page.waitForTimeout(300);
await play(0.1);
check('T opens the test panel', await page.evaluate(() => !document.getElementById('panel').hidden && document.querySelectorAll('#panel tr').length >= 6));
await page.keyboard.press('KeyT');

await page.keyboard.down('KeyW');
await page.evaluate(() => document.exitPointerLock());
await page.waitForFunction(() => window.horror.game.state === 'paused', null, { timeout: 3000 }).catch(() => {});
const paused = await play(1);
check('letting go of the mouse pauses, and nothing moves meanwhile', await page.evaluate(() => window.horror.game.state === 'paused' && !document.getElementById('screen').hidden) && paused.moved === 0);
await page.keyboard.up('KeyW');

await page.evaluate(() => {
  const slider = document.getElementById('brightness');
  slider.value = 150;
  slider.dispatchEvent(new Event('input', { bubbles: true }));
});
check('sliders apply at once and are remembered', await page.evaluate(() => window.horror.renderer.brightness === 1.5 && JSON.parse(localStorage.getItem('horror-game-settings')).brightness === 1.5));

await page.waitForTimeout(1300);
await page.click('#play');
await page.waitForFunction(() => window.horror.game.state === 'playing', null, { timeout: 5000 }).catch(() => {});
check('a click continues the game', await page.evaluate(() => window.horror.game.state === 'playing'));

await finish();
