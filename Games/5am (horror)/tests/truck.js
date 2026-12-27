// truck.js
// @version 0.9.0
// What escape.mjs and escape-caught.mjs share: standing at the truck and the
// gate, and doing with real keys what has to be done there.

import { mkdirSync, writeFileSync } from 'node:fs';
import { openGame } from './browser.mjs';

// Spots to stand at and to look at, in the metres of the truck or the gate.
export const SPOTS = {
  hood: ['truck', [0.4, 3.5], [0.2, 1.16, 2.2]],
  openHood: ['truck', [0.4, 3.35], [0.1, 1.75, 1.7]],
  tray: ['truck', [-0.45, 3.35], [-0.52, 0.85, 1.92]],
  tank: ['truck', [1.9, -0.8], [0.97, 0.98, -0.8]],
  door: ['truck', [1.95, -0.1], [0.9, 1.1, 0.2]],
  gate: ['gate', [0.6, -1.3], [0.6, 0.85, 0]],
};

export async function openTruck(folder) {
  const game = await openGame(folder ? { width: 960, height: 540 } : {});
  const { page, begin, play, press } = game;
  if (folder) mkdirSync(folder, { recursive: true });
  await begin();
  await page.evaluate(() => {
    const { bus } = window.horror;
    const log = (window.horror.log = []);
    for (const type of ['truck:hood', 'truck:work', 'truck:fitted', 'truck:door', 'truck:key', 'truck:radio', 'truck:started', 'truck:hit', 'gate:unlocked', 'gate:opened', 'item:used', 'use:say', 'noise:made', 'mimic:caught', 'mimic:call', 'story:caption', 'story:chapter', 'story:escaped']) {
      bus.on(type, (e) => log.push([type, e?.text ?? e?.way ?? e?.kind ?? e?.line ?? e?.source ?? e?.chapter ?? null]));
    }
  });

  // How things stand, and what was announced since the last time.
  const now = () => page.evaluate(() => {
    const { interactor, inventory, escape, player, world, log, story, mimic, renderer, game } = window.horror;
    if (escape.escape.stage === 'black') renderer.render(0.05, game.time); // how black the picture is shows only once it is drawn
    const hint = document.getElementById('hint');
    const { truck, gate } = world;
    const { x, z } = truck.group.position;
    return {
      focus: interactor.focus?.thing.id ?? null, hint: hint.classList.contains('shown') ? hint.innerText.replace(/\s+/g, ' ').trim() : '',
      items: { ...inventory.items }, chapter: story.chapter, stage: escape.escape.stage, seated: escape.cab.seated, running: escape.cab.running, missing: escape.cab.missing,
      gap: escape.escape.chase?.gap, chasing: escape.escape.drive?.travelled < escape.escape.gateAt + escape.escape.config.chase.lunge, eye: { ...player.state.eye }, stance: player.state.stance, mimic: mimic.machine.name,
      home: Math.hypot(x - truck.plan.x, z - truck.plan.z) < 0.01 && !truck.hoodOpen && truck.doors[0].open === 0 && truck.cap.visible && !truck.can.visible && !truck.battery.visible && gate.arm.rotation.y === 0 && gate.chain.visible && Boolean(truck.solid),
      can: truck.can.visible, tail: world.atmosphere.uniforms.uTail.value.w, black: Math.max(0, ...[renderer.lens.uniforms.uBlack.value]), log: log.splice(0),
    };
  });
  const has = (s, type, value) => s.log.some(([t, v]) => t === type && (value === undefined || v === value));

  const picture = async (name) => {
    if (!folder) return;
    await page.evaluate(() => {
      const { renderer, game } = window.horror;
      for (let i = 0; i < 4; i++) renderer.render(0.5, game.time);
    });
    writeFileSync(`${folder}/${name}.jpg`, await page.screenshot({ type: 'jpeg', quality: 90 }));
  };

  const standAt = (spot) => page.evaluate(([what, [x, z], look]) => {
    const { game, player, world } = window.horror;
    const place = (sx, sy, sz) => (what === 'truck' ? world.truck.toWorld([sx, sy, sz]) : { ...world.gate.frame.toWorld(sx, sz), y: world.gate.floor + sy });
    const at = place(x, 0, z);
    Object.assign(player.body.position, { x: at.x, z: at.z });
    player.body.velocity.x = player.body.velocity.z = 0;
    for (let i = 0; i < 20; i++) game.step(1 / 60);
    const { eye } = player.state;
    const to = place(...look);
    player.yaw = Math.atan2(-(to.x - eye.x), -(to.z - eye.z));
    player.pitch = Math.atan2(to.y - eye.y, Math.hypot(to.x - eye.x, to.z - eye.z));
    for (let i = 0; i < 20; i++) game.step(1 / 60);
  }, SPOTS[spot]);
  const give = (items = { truckBattery: 1, fuelCan: 1, gateKey: 1 }) => page.evaluate((items) => window.horror.inventory.reset(items), items);

  const steps = {
    async liftHood() {
      await standAt('hood');
      await press('KeyE');
      await play(1.2);
      await standAt('tray');
    },
    async dropHood() {
      await standAt('openHood');
      await press('KeyE');
      await play(1);
    },
    async battery() {
      await steps.liftHood();
      await press('KeyE', 3.6);
      await play(0.3);
      await steps.dropHood();
    },
    async fuel() {
      await standAt('tank');
      await press('KeyE', 8.4);
      await play(0.3);
    },
    // Unlocks it, then walks along with it.
    async gate() {
      await standAt('gate');
      await press('KeyE', 1.1);
      await page.keyboard.down('KeyE');
      await page.keyboard.down('KeyW');
      await play(4.5);
      await page.keyboard.up('KeyW');
      await page.keyboard.up('KeyE');
      await play(1);
    },
    async getIn() {
      await standAt('door');
      const before = await now();
      await press('KeyE');
      await play(2.2);
      return before;
    },
    async getOut() {
      await press('KeyQ');
      await play(2);
    },
    // Holds the key until the engine runs, and returns how long that took.
    async start() {
      await steps.getIn();
      await page.keyboard.down('KeyE');
      let waited = 0;
      while (waited < 12 && !(await now()).running) {
        await play(0.25);
        waited += 0.25;
      }
      await page.keyboard.up('KeyE');
      return waited;
    },
  };
  return { ...game, now, has, picture, standAt, give, steps };
}
