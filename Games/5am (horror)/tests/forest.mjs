// forest.mjs
// @version 0.11.0
// Plays the test page of the forest's tricks and voices in a real browser: every
// trick and voice through its test key, with the sound that comes out measured.
//
//   npx vite build --config vite.tricks.config.js && node tests/forest.mjs
//
// Sound plays in real time, so this takes a while. "voices" or "tricks" runs one
// half, and both can run side by side. A folder name after that saves everything
// that was heard as raw 32-bit samples.

import { mkdirSync, writeFileSync } from 'node:fs';
import { openGame } from './browser.mjs';

process.env.PAGE ??= 'dist-tricks/index.html';
const [part = 'all', folder] = process.argv.slice(2);
const { page, check, finish } = await openGame({ harmless: /ScriptProcessorNode is deprecated/ }); // a page opened from a file cannot use its replacement
await page.waitForFunction(() => window.horror.testPage, null, { timeout: 60000 });
await page.click('#play');
await page.waitForFunction(() => window.horror.audio.context?.state === 'running', null, { timeout: 8000 });

// Runs the game in real time without drawing, because sound cannot be hurried,
// and keeps everything that comes out of the speakers.
const rate = await page.evaluate(() => {
  const { audio, game } = window.horror;
  const tap = audio.context.createScriptProcessor(4096, 2, 1);
  const heard = [];
  tap.onaudioprocess = ({ inputBuffer }) => {
    const [l, r] = [inputBuffer.getChannelData(0), inputBuffer.getChannelData(1)];
    heard.push(Float32Array.from(l, (v, i) => (v + r[i]) / 2));
  };
  audio.master.connect(tap).connect(audio.context.destination);
  let last = performance.now();
  setInterval(() => {
    const now = performance.now();
    for (let left = Math.min(0.5, (now - last) / 1000); left > 0; left -= 1 / 60) game.step(Math.min(left, 1 / 60));
    last = now;
  }, 16);
  window.take = () => heard.splice(0);
  return audio.context.sampleRate;
});
const listen = async (seconds, name) => {
  await page.evaluate(() => window.take());
  await page.waitForTimeout(seconds * 1000);
  const text = await page.evaluate(() => {
    const parts = window.take();
    const all = new Float32Array(parts.length * 4096);
    parts.forEach((p, i) => all.set(p, i * 4096));
    let binary = '';
    const bytes = new Uint8Array(all.buffer);
    for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(binary);
  });
  const bytes = Buffer.from(text, 'base64');
  if (folder) {
    mkdirSync(folder, { recursive: true });
    writeFileSync(`${folder}/${name}-${rate}.f32`, bytes);
  }
  const samples = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
  let peak = 0;
  let sum = 0;
  for (const v of samples) {
    peak = Math.max(peak, Math.abs(v));
    sum += v * v;
  }
  const decibels = (v) => 20 * Math.log10(v + 1e-9);
  return { loud: decibels(Math.sqrt(sum / samples.length)), peak: decibels(peak) };
};
const tell = ({ loud, peak }) => `${loud.toFixed(0)} dB, peak ${peak.toFixed(0)} dB`;
const read = (what) => page.evaluate((what) => new Function('horror', `return ${what}`)(window.horror), what);

// Only the forest: the embers and the clock in the cabin would be in every measurement.
await page.evaluate(() => {
  window.horror.story.chapter = 'only the forest'; // nobody thinks aloud
  window.horror.bus.emit('story:chapter', { chapter: 'only the forest', fresh: true });
  window.horror.firewood.reset();
  window.horror.world.clock.running = false;
});

const forest = await listen(8, 'forest');
check('the forest can be heard, quietly', forest.loud > -55 && forest.loud < -30, tell(forest));

await page.evaluate(() => window.horror.world.forest.hush.hold(9));
await page.waitForTimeout(4500);
const quiet = await listen(3, 'silence');
check('silence falls', quiet.loud < forest.loud - 8, tell(quiet));
await page.waitForTimeout(6500);

if (part !== 'tricks') {
  // Voices, each from the same silence so only the voice is measured.
  await page.evaluate(() => window.horror.bus.emit('forest:tricks', { allowed: false }));
  await page.evaluate(() => {
    window.quiet = setInterval(() => window.horror.world.forest.hush.hold(5), 500);
  });
  await page.waitForTimeout(3000);
  const count = await read('horror.world.forest.test.list.length');
  for (let i = 0; i < count; i++) {
    await page.keyboard.press('KeyV');
    const name = await read('horror.world.forest.test.last');
    const seconds = await read(`horror.world.forest.voice.config.lines[${JSON.stringify(name)}]?.seconds ?? 4`);
    const heard = await listen(seconds + 0.8, `voice-${name.replaceAll(' ', '-')}`);
    check(`V: ${name}`, heard.peak > quiet.peak + 6 && heard.peak < 0, tell(heard));
  }
  await page.evaluate(() => clearInterval(window.quiet));
  if (part === 'all') await page.waitForTimeout(6000);
}

if (part !== 'voices') {
  const names = await read('horror.world.forest.director.tricks.length');
  const seen = [];
  for (let i = 0; i < names; i++) {
    await page.evaluate(() => (window.lowest = 1));
    if (i === 0) await page.evaluate(() => window.horror.bus.on('lamps:power', ({ level }) => (window.lowest = Math.min(window.lowest, level))));
    await page.keyboard.press('KeyN');
    const name = await read('horror.world.forest.director.last');
    seen.push(name);
    if (name === 'followed') await page.keyboard.down('KeyW');
    const heard = await listen(name === 'howl' || name === 'owl' ? 5 : 3.5, `trick-${name}`);
    if (name === 'followed') await page.keyboard.up('KeyW');
    if (name === 'lamps') check('N: lamps flicker', (await read('window.lowest')) < 0.6, `down to ${await read('window.lowest')}`);
    else check(`N: ${name}`, heard.peak < 0, tell(heard));
  }
  check('N goes through every trick', new Set(seen).size === names, seen.join(', '));

  // Trees: turn round and round on the trail and see that some move, all out of view.
  const trees = await page.evaluate(() => {
    const { game, player, world, bus } = window.horror;
    const { forest } = world;
    bus.emit('forest:tricks', { allowed: true });
    const p = world.terrain.loop[40];
    Object.assign(player.body.position, { x: p.x, z: p.z });
    let moved = 0;
    const stop = bus.on('forest:shifted', () => moved++);
    for (let i = 0; i < 60 * 240; i++) {
      player.yaw += 0.012;
      game.step(1 / 60);
    }
    stop();
    return { moved, trees: forest.trees.trees.length };
  });
  check('trees move while you look round', trees.moved > 3, `${trees.moved} moves in 4 minutes, ${trees.trees} trees can move`);
}
await finish();
