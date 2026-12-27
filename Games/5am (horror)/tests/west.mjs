// west.mjs
// @version 0.9.0
// Goes to the fire lookout and the hollow log with real keys: up the stair, the
// gate key, the page from the logbook, under the desk, down again, and into the
// log. Then the mimic comes to both. Pictures of it go to the folder in SHOTS.
//
//   npm run build && node tests/west.mjs

import { mkdirSync, writeFileSync } from 'node:fs';
import { openGame } from './browser.mjs';

const { SHOTS } = process.env;
const { page, check, finish, begin, play, stand, press } = await openGame(SHOTS ? { width: 960, height: 540 } : {});
await begin();
await page.evaluate(() => {
  const { bus } = window.horror;
  const log = (window.horror.log = []);
  for (const type of ['item:taken', 'note:opened', 'player:hidden', 'mimic:caught', 'mimic:state']) bus.on(type, (e) => log.push([type, e.id ?? e.kind ?? e.state ?? e.hidden ?? e.spot?.id]));
});
const now = (place) => page.evaluate((place) => {
  const { interactor, inventory, notes, hiding, player, world, log, renderer } = window.horror;
  const { frame, floor } = world.places.find(({ id }) => id === place);
  const hint = document.getElementById('hint');
  const { eye } = player.state;
  return {
    ...frame.toLocal(eye.x, eye.z), up: player.groundY - floor, eye: eye.y - floor, stance: player.state.stance,
    focus: interactor.focus?.thing.id ?? null, hint: hint.classList.contains('shown') ? hint.innerText.replace(/\s+/g, ' ').trim() : '',
    items: { ...inventory.items }, reading: notes.reading, hidden: hiding.spot?.id ?? null, log: log.splice(0), errors: renderer.webgl.getContext().getError(),
  };
}, place);
const picture = async (name) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  const url = await page.evaluate(() => {
    const { renderer, game } = window.horror;
    renderer.render(8, game.time);
    return renderer.canvas.toDataURL('image/jpeg', 0.92);
  });
  writeFileSync(`${SHOTS}/${name}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
};

// Up the stair on foot, from the trail to the doorway.
await stand(0, 12.2, [0, 1.6, 0], 'lookout');
await page.keyboard.press('KeyF');
await play(0.5);
await picture('from-the-trail');
let s = await now('lookout');
check('you start on the ground', s.up < -3.8, `${s.up.toFixed(2)} m`);
await press('KeyW', 10);
s = await now('lookout');
check('W takes you up the stair and in through the doorway', Math.abs(s.up) < 0.02 && s.z < 1.4, `at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}, ${s.up.toFixed(2)} m from the floor`);

// The key on its nail, and the logbook.
const things = await page.evaluate(() => {
  const { world } = window.horror;
  const { frame, floor } = world.places.find(({ id }) => id === 'lookout');
  const local = ({ at }) => { const p = frame.toLocal(at.x, at.z); return [p.x, at.y - floor, p.z]; };
  return { key: local(world.props.loose.find(({ kind }) => kind === 'gateKey')), note: local(world.props.notes.find(({ id }) => id === 'lookout')) };
});
await stand(0.35, -0.5, things.key, 'lookout');
await play(0.4);
await picture('the-key');
s = await now('lookout');
const offered = s.hint;
await press('KeyE');
await play(0.5);
s = await now('lookout');
check('E takes the gate key', s.items.gateKey === 1 && s.log.some(([t, kind]) => t === 'item:taken' && kind === 'gateKey'), `"${offered}", then "${s.hint}"`);
await play(1.5);
await page.keyboard.down('Tab');
await play(0.7);
await picture('the-key-in-hand');
await page.keyboard.up('Tab');
await play(0.5);
await stand(-0.05, -0.5, things.note, 'lookout');
await play(0.4);
s = await now('lookout');
check('the page can be read', s.focus === 'note lookout' && s.hint === 'E read it', `${s.focus}, "${s.hint}"`);
await press('KeyE');
await play(0.8);
await picture('the-page');
s = await now('lookout');
check('E holds it up', s.reading === 'lookout');
await press('KeyQ');
await play(0.8);

// In and out of both hiding places, by key and by walking.
for (const [place, id, from, look] of [['lookout', 'lookout-desk', [0, -0.25], [0, 0.35, -1.0]], ['log', 'log', [0, 3.5], [0, 0.5, 1.9]]]) {
  for (const out of ['KeyW', 'KeyE']) {
    await play(2);
    await stand(...from, look, place);
    await play(0.4);
    const before = await now(place);
    if (out === 'KeyW') await picture(`${id}-before`);
    await press('KeyE');
    await play(3.2);
    s = await now(place);
    check(`${id}: E hides you`, before.focus === `hide ${id}` && s.hidden === id && s.stance === 'crouch', `"${before.hint}", eyes ${s.eye.toFixed(2)} m above the floor`);
    if (out === 'KeyW') await picture(`${id}-inside`);
    await press(out, 0.1);
    await play(3.2);
    s = await now(place);
    check(`${id}: ${out === 'KeyW' ? 'walking' : 'E'} gets you out again`, s.hidden === null && s.stance === 'stand' && Math.abs(s.eye - s.up - 1.66) < 0.07 && s.log.filter(([t]) => t === 'player:hidden').length === 1, `at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}, eyes ${(s.eye - s.up).toFixed(2)} m up`);
  }
}

// Down the stair again.
await stand(0, 1.9, [0, 1.6, 12], 'lookout');
await press('KeyW', 6.4);
s = await now('lookout');
check('and down the stair again', s.up < -3.8 && s.z > 9.4, `at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}, ${s.up.toFixed(2)} m from the floor`);

// The mimic saw the player get in, and comes for them. One time in ten it would
// not think of it, which is no use here.
await page.evaluate(() => (window.horror.mimic.config.hunt.sawHide = 1));
for (const [place, id, from, look, start] of [['lookout', 'lookout-desk', [0, -0.25], [0, 0.35, -1.0], 10.4], ['log', 'log', [0, 3.5], [0, 0.5, 1.9], 10]]) {
  await stand(...from, look, place);
  await play(0.4);
  await page.evaluate(({ place, start }) => {
    const { bus, mimic, world, player } = window.horror;
    bus.emit('mimic:wake', { boldness: 1 });
    const { frame } = world.places.find(({ id }) => id === place);
    const to = frame.toWorld(0, start);
    const at = mimic.finder.nearest(to.x, to.z, 'true');
    mimic.disguise.reset('true');
    mimic.mover.body = 'true';
    mimic.mover.place(at.x, at.z, 0);
    mimic.spare = 0;
    mimic.known = { ...player.state.position };
    mimic.knownFor = 0;
    mimic.machine.go('hunt');
  }, { place, start });
  await press('KeyE');
  let caught = null;
  let seen = 0;
  for (let t = 0; t < 40 && !caught; t++) {
    await page.evaluate(() => {
      const { mimic, game } = window.horror;
      for (let i = 0; i < 30; i++) {
        if (!mimic.hidden && mimic.machine.name !== 'catch') Object.assign(mimic.senses, { awareness: 1, sinceSeen: 0 });
        game.step(1 / 60);
      }
    });
    s = await now(place);
    caught = s.log.find(([t]) => t === 'mimic:caught') ?? null;
    if (SHOTS && s.hidden && !caught) {
      const act = await page.evaluate(() => { const { act, distance, mover } = window.horror.mimic; return distance < 5.5 && !mover.moving && act; });
      if (act && seen++ < 6) await picture(`${id}-mimic-${seen}-${act}`);
    }
  }
  check(`${id}: the mimic drags out whoever it saw getting in`, caught !== null);
  await play(1.2);
  await picture(`${id}-caught`);
  const face = await page.evaluate(() => {
    const { mimic, player } = window.horror;
    const { eye } = player.state;
    return { away: Math.hypot(eye.x - mimic.position.x, eye.z - mimic.position.z), up: eye.y - mimic.position.y };
  });
  check(`${id}: and holds them in front of its face`, face.away < 3.6 && face.up > 0.8, `${face.away.toFixed(1)} m from it, ${face.up.toFixed(1)} m up`);
  await page.evaluate(() => {
    const { bus, hiding, world, story } = window.horror;
    bus.emit('mimic:sleep');
    hiding.reset();
    story.begin('night', { standing: true });
  });
  await play(0.5);
}

// What the two places cost to draw, all of it in view at once.
for (const { id, group } of await page.evaluate(() => window.horror.world.places.map(({ id, group }) => {
  let [draws, triangles] = [0, 0];
  group.traverse((o) => {
    if (!o.isMesh) return;
    draws++;
    triangles += (o.geometry.index ?? o.geometry.attributes.position).count / 3;
  });
  return { id, group: { draws, triangles } };
}))) check(`${id} is cheap enough to draw`, group.draws < 40 && group.triangles < 60000, `${group.draws} shapes, ${Math.round(group.triangles)} triangles`);
check('the picture still draws without errors', (await now('log')).errors === 0);
await finish();
