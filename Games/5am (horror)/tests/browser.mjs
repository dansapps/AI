// browser.mjs
// @version 0.11.0
// Opens the built game in a real browser for play.mjs and endure.mjs, with the
// draw loop stopped so time can be stepped by hand. That way it also runs on a
// machine without a graphics card.

import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

const HARMLESS = /KHR_parallel_shader_compile|GPU stall due to ReadPixels/; // only on machines without a graphics card

// from: the part of the story to start in. "standing" is 5 AM, awake and on your feet.
export async function openGame({ width = 640, height = 400, harmless = /$^/, from = 'standing' } = {}) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
    args: [...(process.env.GPU ? ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']), '--autoplay-policy=user-gesture-required'],
  });
  const page = await browser.newPage({ viewport: { width, height } });
  const problems = [];
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !HARMLESS.test(m.text()) && !harmless.test(m.text()) && problems.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));

  let failed = 0;
  const check = (name, ok, detail = '') => {
    if (!ok) failed++;
    console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${detail === '' ? '' : `  (${detail})`}`);
  };

  await page.goto(`file://${resolve(process.env.PAGE ?? 'dist/index.html')}`);
  await page.waitForFunction(() => window.horror || !document.getElementById('note').hidden, null, { timeout: 60000 });
  await page.evaluate((from) => {
    window.horror.game.stop();
    window.horror.renderer.adaptive = false;
    if (from === 'standing') window.horror.story.begin('night', { standing: true });
  }, from);

  // Runs the game for some seconds.
  const play = (seconds) => page.evaluate((seconds) => {
    for (let i = 0; i < seconds * 60; i++) window.horror.game.step(1 / 60);
  }, seconds);
  // Stands the player in the cabin or another place, in its own metres, looking at
  // a spot in it. Heights are measured from the floor.
  const stand = async (x, z, look, place = 'cabin') => {
    await page.evaluate(({ x, z, look, place }) => {
      const { game, player, world } = window.horror;
      const { frame, floor } = world.places.find(({ id }) => id === place) ?? world.cabin;
      Object.assign(player.body.position, frame.toWorld(x, z));
      player.body.velocity.x = player.body.velocity.z = 0;
      for (let i = 0; i < 20; i++) game.step(1 / 60); // legs settle on the floor
      const { eye } = player.state;
      const at = frame.toWorld(look[0], look[2]);
      player.yaw = Math.atan2(-(at.x - eye.x), -(at.z - eye.z));
      player.pitch = Math.atan2(floor + look[1] - eye.y, Math.hypot(at.x - eye.x, at.z - eye.z));
      for (let i = 0; i < 20; i++) game.step(1 / 60);
    }, { x, z, look, place });
  };
  // Presses a real key or mouse button for some seconds of game time.
  const press = async (key, seconds = 0.05) => {
    const [down, up] = key.startsWith('Mouse')
      ? ['down', 'up'].map((way) => () => page.mouse[way]({ button: key === 'Mouse0' ? 'left' : 'right' }))
      : [() => page.keyboard.down(key), () => page.keyboard.up(key)];
    await down();
    await play(seconds);
    await up();
    await play(0.05);
  };
  const begin = async () => {
    await page.click('#play');
    await page.waitForFunction(() => window.horror.game.state === 'playing', null, { timeout: 5000 });
  };

  const finish = async () => {
    check('no errors or warnings in the console', problems.length === 0, problems.slice(0, 3).join(' | ').slice(0, 600));
    await browser.close();
    console.log(failed ? `${failed} checks failed` : 'all checks passed');
    process.exit(failed ? 1 : 0);
  };
  return { page, check, finish, begin, play, stand, press };
}
