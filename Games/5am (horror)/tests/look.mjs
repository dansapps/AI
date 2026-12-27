// look.mjs
// @version 0.11.0
// Pictures of the mimic in the built game: any pose, any stage, by night or by lamp.
//
//   GPU=1 node tests/look.mjs out-folder 960x540 '{"name":"a","act":"stand","melt":0,"form":"hiker","unfold":0,"away":2,"up":1.6,"at":1.5,"turn":0,"light":"lamp","seconds":2}' ...
//
// turn: from where you look, in degrees round it. at: the height you look at.

import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

const [folder, size, ...shots] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
mkdirSync(folder, { recursive: true });
const args = process.env.GPU ? ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'];
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable', args });
const page = await browser.newPage({ viewport: { width, height } });
const problems = [];
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/KHR_parallel|GPU stall/.test(m.text()) && problems.push(m.text()));
page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
await page.goto(`file://${resolve(process.env.PAGE ?? 'dist/index.html')}`);
await page.waitForFunction(() => window.horror || !document.getElementById('note').hidden, null, { timeout: 60000 }).catch(() => problems.push('the game did not start'));
if (await page.evaluate(() => !!window.horror)) {
  await page.evaluate(() => {
    const { game, renderer, story } = window.horror;
    game.stop();
    renderer.adaptive = false;
    story.begin('night', { standing: true });
    document.getElementById('screen').hidden = true;
    game.state = 'playing';
    renderer.camera.fov = 45;
  });
  for (const text of shots) {
    const shot = { name: 'shot', act: 'stand', melt: 0, form: 'hiker', unfold: 0, speed: 0, away: 2, up: 1.6, at: 1.5, turn: 0, light: 'lamp', seconds: 2, x: 1.6, z: 28.4, fov: 45, look: true, ...JSON.parse(text) };
    const url = await page.evaluate((shot) => {
      const { bus, game, player, renderer, world, flashlight } = window.horror;
      const { camera } = renderer;
      const y = world.terrain.heightAt(shot.x, shot.z);
      const a = (shot.turn * Math.PI) / 180;
      const yaw = 0.4;
      const eye = { x: shot.x - Math.sin(yaw + a) * shot.away, y: y + shot.up, z: shot.z - Math.cos(yaw + a) * shot.away };
      player.body.position.x = shot.x + 30;
      const front = { x: shot.x - Math.sin(yaw) * 3, y: y + 1.65, z: shot.z - Math.cos(yaw) * 3 };
      let stride = 0;
      const state = { active: true, position: { x: shot.x, y, z: shot.z }, yaw, speed: shot.speed, stride, form: shot.form, unfold: shot.unfold, state: 'talk', act: shot.act, lookAt: shot.look ? front : null, hand: shot.hand ? { x: shot.x - Math.sin(yaw) * shot.hand[2] + Math.cos(yaw) * shot.hand[0], y: y + shot.hand[1], z: shot.z - Math.cos(yaw) * shot.hand[2] - Math.sin(yaw) * shot.hand[0] } : null, window: null, speaking: false, strain: 0, melt: shot.melt, meltPace: 99, watched: false, sees: true, distance: 5 };
      bus.emit('mimic:moved', { ...state, active: false });
      game.step(1 / 60);
      for (let i = 0; i < shot.seconds * 60; i++) {
        if (shot.change !== undefined) { // seconds into the change, at the end
          const t = i / 60 - (shot.seconds - shot.change);
          state.unfold = Math.min(1, Math.max(0, t / 3.4));
          state.form = t > 0 ? 'true' : 'hiker';
          state.act = t <= 0 ? 'talk' : t < 3.4 ? 'unfold' : 'call';
        }
        state.stride = stride += (shot.speed / 60) / (shot.form === 'true' ? 1.9 : 0.75);
        state.position = { x: shot.x - Math.sin(yaw) * ((i / 60) - shot.seconds) * shot.speed, y, z: shot.z - Math.cos(yaw) * ((i / 60) - shot.seconds) * shot.speed };
        state.position.y = world.terrain.heightAt(state.position.x, state.position.z);
        bus.emit('mimic:moved', { ...state });
        game.step(1 / 60);
      }
      camera.position.set(eye.x, eye.y, eye.z);
      camera.lookAt(shot.x, y + shot.at, shot.z);
      camera.fov = shot.fov;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      const lit = shot.light === 'lamp';
      const lamp = flashlight.light;
      lamp.position.copy(camera.position).x += 0.2;
      lamp.position.y -= 0.25;
      lamp.target.position.set(shot.x, y + shot.at, shot.z);
      lamp.target.updateMatrixWorld(true);
      lamp.updateMatrixWorld(true);
      lamp.castShadow = !!shot.shadow;
      lamp.intensity = lit ? shot.power ?? 26 : 0;
      flashlight.model.group.visible = false;
      window.horror.leftHand && (window.horror.leftHand.group.visible = false);
      const keep = renderer.scene.children.filter((o) => shot.bare && o.visible && !o.isLight && o.name !== 'mimic');
      keep.forEach((o) => (o.visible = false));
      renderer.render(8, game.time);
      renderer.render(1, game.time);
      const out = renderer.canvas.toDataURL('image/jpeg', 0.92);
      keep.forEach((o) => (o.visible = true));
      return out;
    }, shot);
    writeFileSync(`${folder}/${shot.name}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
  }
} else problems.push(await page.evaluate(() => document.getElementById('note').textContent));
console.log(problems.length ? [...new Set(problems)].join('\n').slice(0, 2500) : 'no problems');
await browser.close();
