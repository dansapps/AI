// shoot.mjs
// @version 0.11.0
// Takes still pictures of the built game from chosen spots, with the loop
// stopped, so a slow machine without a graphics card can still show the look.
//
//   node tests/shoot.mjs out-folder 960x540 "name x z yaw pitch [setup js]" ...
//
// Start a name with "cabin-", or the id of another place and a dash, to give x, z
// and yaw in its own directions.
// It is 5 AM unless the setup says otherwise, for example
//   horror.story.begin('evening', { standing: true });

import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

const [folder, size, ...shots] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
mkdirSync(folder, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  args: (process.env.GPU ? ['--use-angle=vulkan','--enable-features=Vulkan','--ignore-gpu-blocklist','--enable-gpu'] : ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']),
});
const page = await browser.newPage({ viewport: { width, height } });
const problems = [];
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(`${m.type()}: ${m.text()}`));
page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
const began = Date.now();
await page.goto(`file://${resolve(process.env.PAGE ?? 'dist/index.html')}`);
try {
  await page.waitForFunction(() => window.horror || !document.getElementById('note').hidden, null, { timeout: 90000 });
} catch {
  problems.push('timed out waiting for the game');
}
console.log(`ready after ${((Date.now() - began) / 1000).toFixed(1)} s`);
const ready = await page.evaluate(() => {
  if (!window.horror) return document.getElementById('note').textContent;
  const { game, renderer, story } = window.horror;
  game.stop();
  renderer.adaptive = false;
  story.begin('night', { standing: true });
  return true;
});
if (ready !== true) problems.push(`did not start: ${ready}`);
else {
  for (const shot of shots) {
    const [name, x, z, yaw, pitch, ...setup] = shot.split(' ');
    const result = await page.evaluate(({ x, z, yaw, pitch, setup, name }) => {
      const { game, player, renderer, world } = window.horror;
      const home = [world.cabin, ...world.places].find(({ id }) => name.startsWith(`${id}-`));
      if (home) {
        ({ x, z } = home.frame.toWorld(x, z));
        yaw += home.frame.turn;
      }
      document.getElementById('screen').hidden = true;
      game.state = 'playing';
      player.body.position.x = x;
      player.body.position.z = z;
      player.body.velocity.x = player.body.velocity.z = 0;
      player.yaw = (yaw * Math.PI) / 180;
      player.pitch = (pitch * Math.PI) / 180;
      player.groundY = player.world.terrain.heightAt(x, z);
      if (setup) new Function('horror', setup)(window.horror);
      game.step(1 / 60);
      const t = performance.now();
      renderer.render(8, game.time); // a long step, so eyes and effects have settled
      const url = renderer.canvas.toDataURL('image/jpeg', 0.92);
      const { calls, triangles } = renderer.webgl.info.render;
      return { url, calls, triangles, seen: renderer.seen(), ms: performance.now() - t };
    }, { x: +x, z: +z, yaw: +yaw, pitch: +pitch, setup: setup.join(' '), name });
    writeFileSync(`${folder}/${name}.jpg`, Buffer.from(result.url.split(',')[1], 'base64'));
    console.log(`${name}: ${result.calls} draws, ${result.triangles} triangles, light seen ${result.seen.toFixed(4)}, ${Math.round(result.ms)} ms`);
  }
}
console.log(problems.length ? `PROBLEMS\n${[...new Set(problems)].join('\n').slice(0, 4000)}` : 'no console errors or warnings');
await browser.close();
