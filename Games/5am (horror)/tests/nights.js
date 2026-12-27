// nights.js
// @version 0.11.0
// Whole nights with made-up players, from the moment the man at the truck has gone until
// the truck's engine runs: they follow the trail to all three things, search for them, answer
// the mimic or don't, run and hide when it hunts them, and do the work at the
// truck. It shows how often somebody gets out, and what a night is made of.

import items from '../src/config/items.json';
import story from '../src/config/story.json';
import truck from '../src/config/truck.json';
import { turnBetween, yawTo } from '../src/ai/Mover.js';
import { createRandom, degrees } from '../src/core/math.js';
import { createHunt } from './hunt.js';

const FRAME = 1 / 30;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// talks: what they do when it speaks to them. "answer": stop, look, answer, and put
// the light out when it asks. "leave": turn round and walk on. "rude": keep the light on its face and
// come closer. sprints: how often they run although nothing is after them. halts:
// seconds between two looks round. sneaks: when they hear the giant near and it is not
// after them, they put out the light and get low until its steps have gone; the others
// go on with what they are doing.
export const MANNERS = {
  curious: { talks: 'answer', sprints: 0, halts: [6, 14], sneaks: true },
  shy: { talks: 'leave', sprints: 0.1, halts: [4, 9], sneaks: true },
  rash: { talks: 'rude', sprints: 0.6, halts: [12, 25], sneaks: false },
};

// Where each thing is, and the way there from the trail, in the metres of its place.
const FINDS = {
  shed: { kind: 'truckBattery', way: [[-0.86, 2.1], [-0.86, 1.2], [-0.5, 0.1], [0.4, -0.25]] },
  camp: { kind: 'fuelCan', way: [[3.15, -3.7]] },
  lookout: { kind: 'gateKey', way: [[0, 12.2], [0, 1.3], [0.35, -0.4]] },
};

// What has to be done at the truck: where, for how long, and how far each part of it is heard.
const { hood, battery, fuel, gate, door, start } = truck;
const every = (seconds, from, to, noise) => Array.from({ length: Math.floor((to - from) / seconds) + 1 }, (_, i) => [from + i * seconds, noise]);
const JOBS = [
  { at: ['truck', -0.45, 3.35], seconds: 7, noises: [[0.2, hood.noise.lift], ...every(battery.every, 1.6, 1.6 + battery.seconds, battery.noise), [6, hood.noise.drop]] },
  { at: ['truck', 1.9, -0.8], seconds: fuel.seconds + 0.8, noises: every(fuel.every, 0.4, fuel.seconds, fuel.noise) },
  { at: ['gate', 0.6, -1.3], seconds: 7, noises: [[0.9, gate.noise.unlock], ...every(gate.noise.every, 1.5, 5.5, gate.noise.swing), [6.2, gate.noise.stop]] },
  { at: ['truck', 1.95, -0.1], seconds: 2.2 + start.tries.reduce((sum, s) => sum + s + start.rest, 0), noises: [[0.2, door.noise], ...start.tries.map((_, i) => [2.4 + i * 2.4, start.noise.crank])] },
];

// Runs from it through the gaps between the trees until it is out of sight, then
// gets low behind something and stays there. With a hiding place close by they use that.
// quietly: it is near but not after them, so they do not run.
// Returns { act, over }: act moves the player, over gets them back on their feet.
function createFlight(hunt, random) {
  const { bus, hiding, mimic, player, things, world } = hunt;
  const { colliders, terrain } = world;
  let to = null; // where they run
  let nook = null; // where they get low
  let den = null; // the hiding place they make for
  let repick = 0;
  let unseen = 0;
  let entering = false; // on the way into the hiding place
  bus.on('player:hidden', () => (entering = false));

  const around = (count, near, far, rate, more = []) => {
    const { position } = player.body;
    const choice = [...more];
    for (let i = 0; i < count; i++) {
      const turn = random.range(0, Math.PI * 2);
      const away = random.range(near, far);
      choice.push({ x: position.x + Math.sin(turn) * away, z: position.z + Math.cos(turn) * away });
    }
    let best = null;
    for (const at of choice) {
      if (Math.hypot(at.x, at.z) > colliders.boundsRadius - 3) continue;
      const score = rate(at, flat(at, position));
      if (score !== null && (!best || score > best.score)) best = { ...at, score };
    }
    return best;
  };
  const cover = (at, away) => {
    if (!mimic.finder.canStand(at.x, at.z, 'hiker')) return null;
    const low = { x: at.x, y: terrain.heightAt(at.x, at.z) + 0.8, z: at.z };
    const hides = colliders.thicketBetween(mimic.eye, low) + (colliders.firstHit(mimic.eye, low) < 1 ? 3 : 0);
    return Math.min(hides, 5) + (flat(at, mimic.position) - mimic.distance) * 0.25 - away * 0.15;
  };
  // Away from it and not past it, where nothing is in the way, and on in the same direction.
  const gap = (at) => {
    const { position } = player.body;
    const steps = [1 / 3, 2 / 3, 1].map((t) => ({ x: position.x + (at.x - position.x) * t, z: position.z + (at.z - position.z) * t }));
    const brush = steps.reduce((sum, { x, z }) => sum + colliders.brushAt(x, z, 0.3), 0) / 3;
    const past = Math.min(...steps.map((p) => flat(p, mimic.position))) < Math.min(3, mimic.distance) ? 2 : 0;
    const same = to ? Math.cos(turnBetween(yawTo(position, to), yawTo(position, at))) * 0.4 : 0;
    return (flat(at, mimic.position) - mimic.distance) * 0.15 - brush - past + same + (mimic.finder.clear(position, at, 'hiker') ? 1 : 0) + random.next() * 0.3;
  };

  const over = () => {
    if (entering) return false;
    to = nook = den = null;
    if (hiding.spot) hiding.leave();
    return hiding.spot === null;
  };
  const act = ({ quietly = false } = {}) => {
    const { position } = player.body;
    const { senses: { tracks }, distance } = mimic;
    const enough = mimic.indoors ? 2.5 : 5; // it has to get its arm in first
    hunt.lamp(false);
    if (hiding.spot || entering) return hunt.hold();
    unseen = tracks ? 0 : unseen + FRAME;
    den ??= distance > enough && world.hidingSpots.find(({ front }) => flat(front, position) < 7);
    if (den && !(tracks && distance < enough)) {
      hunt.crouch(false);
      hunt.lookAt(den.front);
      if (flat(den.front, position) > 0.5) return hunt.hold('forward', quietly ? '' : 'sprint');
      hunt.hold();
      things.get(`hide ${den.id}`).tap();
      den = null;
      entering = true;
      return undefined;
    }
    if (!nook && (quietly || (unseen > (player.stamina.level < 0.22 ? 0.4 : 0.7) && distance > 9))) nook = around(40, 3, 9, cover);
    if (nook && !(tracks && distance < 12)) {
      hunt.crouch(distance < 14 || flat(nook, position) < 0.5);
      hunt.lookAt(nook);
      return hunt.hold(...(flat(nook, position) > 0.5 ? ['forward'] : []));
    }
    nook = null;
    if ((repick -= FRAME) < 0 || !to) {
      repick = 0.5;
      const { loop } = terrain;
      to = around(14, 9, 9, gap, loop.filter((p) => Math.abs(flat(p, position) - 9) < 1.5)) ?? to;
    }
    hunt.crouch(quietly);
    if (to) hunt.lookAt(to);
    return hunt.hold('forward', quietly ? '' : 'sprint');
  };
  return { act, over };
}

export async function createNight({ seed = 1, manner = 'curious', trees = false } = {}) {
  const hunt = await createHunt({ seed, trees });
  const { bus, doors, flashlight, game, log, mimic, player, world } = hunt;
  const random = createRandom(seed * 17 + 5);
  const { talks, sprints, halts, sneaks } = MANNERS[manner];
  const night = { hunt, found: 0, out: false, stuck: null, talks: [], chases: [], caughtAt: null, finds: [] };
  doors.set('shed', 95);

  bus.on('talk:started', ({ kind }) => night.talks.push(kind));
  // Every hunt: at which stage, how close it was at first, where the player was, and how it ended.
  bus.on('mimic:state', ({ state, from }) => {
    const { position } = player.body;
    if (state === 'hunt' && from !== 'search') {
      const inside = Object.keys(FINDS).find((id) => flat(place(id).frame.toWorld(0, 0), position) < 5);
      const where = inside ?? (flat(position, world.truck.toWorld([0, 0, 0])) < 5 ? 'truck' : 'trail');
      night.chases.push({ stage: mimic.boldness, near: mimic.distance, where, began: game.time, after: from, stamina: player.stamina.level });
    }
    if (from === 'search' && state !== 'hunt') Object.assign(night.chases.at(-1) ?? {}, { ended: game.time, lost: true });
  });
  bus.on('mimic:caught', () => {
    night.caughtAt ??= mimic.boldness;
    Object.assign(night.chases.at(-1) ?? {}, { ended: game.time, lost: false });
  });

  // As in Story.js: further apart with everything found, and with time. Once he has changed, for good.
  let restless = 0;
  bus.on('mimic:revealed', () => {
    restless = 3;
    embolden();
    night.revealed = game.time;
  });
  const embolden = () => bus.emit('mimic:boldness', { boldness: Math.max(night.found, restless), goal: goals[0] && spot(goals[0]) });

  const { loop } = world.terrain;
  const place = (id) => world.places.find((p) => p.id === id);
  const inPlace = (id, [x, z]) => place(id).frame.toWorld(x, z);
  const spot = (id) => inPlace(id, FINDS[id].way.at(-1));
  const atWork = ([what, x, z]) => (what === 'truck' ? world.truck.toWorld([x, 0, z]) : world.gate.frame.toWorld(x, z));
  const goals = ['shed', 'camp', 'lookout']; // the way they are told
  const jobs = JOBS.map((job) => ({ ...job, done: 0, heard: 0 }));

  // The way somebody takes who knows only the trail and its signs.
  const nearest = (to) => loop.reduce((best, p, i) => (flat(p, to) < flat(loop[best], to) ? i : best), 0);
  const across = (from, to) => (flat(from, to) < 1.5 ? [] : mimic.finder.find(from, to, 'hiker') ?? [to]);
  const wayOut = () => { // of the shed or down from the lookout, if that is where they are
    const { groundY, body: { position } } = player;
    const id = Object.keys(FINDS).find((id) => FINDS[id].way.length > 1 && (place(id).contains?.(position.x, position.z) || (id === 'lookout' && groundY - world.terrain.groundAt(position.x, position.z) > 0.6)));
    return id ? FINDS[id].way.slice(0, -1).reverse().map((at) => inPlace(id, at)) : [];
  };
  const wayTo = (to, last = []) => {
    const out = wayOut();
    const from = out.at(-1) ?? player.body.position;
    const [a, b] = [nearest(from), nearest(to)];
    const ahead = (b - a + loop.length) % loop.length;
    const step = ahead < loop.length / 2 ? 1 : -1;
    const trail = [];
    for (let i = a; i !== b; i = (i + step + loop.length) % loop.length) trail.push(loop[i]);
    // Straight there when that is much shorter than the trail, as across the yard.
    if (flat(from, to) < 12) return [...out, ...across(from, to), ...last];
    return [...out, ...across(from, loop[a]), ...trail, ...across(loop[b], to), ...last];
  };

  let way = null; // points still to walk through
  let task = null; // what happens at the end of it
  let halt = random.range(...halts);
  let glance = null; // { yaw, left }
  let runs = false;
  let lost = { at: null, for: 0, times: 0 };
  let answer = null; // { after, index }
  let calm = 0;
  const flight = createFlight(hunt, random);
  let fled = false;

  const plan = () => {
    const { position } = player.body;
    runs = random.chance(sprints);
    if (goals.length) {
      const [id] = goals;
      const inside = FINDS[id].way.map((at) => inPlace(id, at));
      way = [...wayTo(inside[0]), ...inside];
      task = { kind: 'search', id, left: random.range(8, 22), out: inside.slice(0, -1).reverse() };
      return;
    }
    const job = jobs.find(({ done, seconds }) => done < seconds);
    if (!job) return;
    const at = atWork(job.at);
    way = flat(position, at) < 9 ? across(position, at).concat(at) : wayTo(at, [at]);
    task = { kind: 'work', job };
  };

  const work = () => {
    hunt.hold();
    if (task.kind === 'out') {
      way = task = null;
      return;
    }
    if (task.kind === 'search') {
      if ((task.left -= FRAME) > 0) return;
      goals.shift();
      night.found++;
      night.finds.push(game.time);
      bus.emit('noise:made', { position: { ...player.state.position }, noise: 5, source: items.kinds[FINDS[task.id].kind]?.name ?? task.id });
      embolden();
      way = task.out;
      task = { kind: 'out' };
      return;
    }
    const { job } = task;
    job.done += FRAME;
    while (job.heard < job.noises.length && job.noises[job.heard][0] <= job.done) {
      bus.emit('noise:made', { position: { ...player.state.position }, noise: job.noises[job.heard++][1], source: 'truck' });
    }
    if (job.done < job.seconds) return;
    way = task = null;
    night.out = jobs.every(({ done, seconds }) => done >= seconds);
  };

  // They stop now and then and look to the side, as everybody does in the dark.
  const lookRound = () => {
    if (glance) {
      player.yaw = glance.yaw;
      hunt.hold();
      if ((glance.left -= FRAME) < 0) glance = null;
      return true;
    }
    if ((halt -= FRAME) > 0) return false;
    halt = random.range(...halts);
    glance = { yaw: player.yaw + random.sign() * degrees(random.range(35, 150)), left: random.range(0.6, 1.8) };
    return true;
  };

  const walk = () => {
    if (!way) plan();
    const { position } = player.body;
    while (way.length && flat(way[0], position) < (way.length > 3 ? 1 : 0.4)) way.shift();
    if (!way.length) return work();
    if (task.kind !== 'work' && lookRound()) return undefined;
    const under = world.world.config.duckUnder;
    const low = flat(position, under) < 2.6;
    hunt.lookAt(way[0]);
    hunt.crouch(low);
    hunt.hold('forward', ...(runs && !low && player.stamina.level > 0.3 ? ['sprint'] : []));
    // Held up by something: look for another way.
    if ((lost.for += FRAME) > 2) {
      const moved = lost.at ? flat(lost.at, position) : 9;
      lost = { at: { ...position }, for: 0, times: moved < 0.4 ? lost.times + 1 : 0 };
      if (lost.times === 2) way = [...(mimic.finder.find(position, way[Math.min(3, way.length - 1)], 'hiker') ?? []), ...way.slice(4)];
      if (lost.times > 12) night.stuck = { ...position, for: task };
    }
    return undefined;
  };

  // It speaks to them.
  const listen = () => {
    const { plan: { offers }, distance } = mimic;
    if (talks === 'leave') return walk();
    hunt.crouch(false);
    hunt.lookAt(mimic.position);
    hunt.lamp(talks === 'rude' || mimic.disguise.strain < 0.4);
    hunt.hold(...(talks === 'rude' && distance > 1.8 && !offers ? ['forward'] : []));
    if (!offers) answer = null;
    else {
      answer ??= { after: random.range(1.2, 4), index: random.chance(0.15) ? null : Math.floor(random.next() * mimic.plan.words.answers.length) };
      if ((answer.after -= FRAME) < 0 && answer.index !== null) { // and he has nothing to fear from what they say
        bus.emit('talk:answered', { index: answer.index });
        answer = null;
      }
    }
    return undefined;
  };

  const act = () => {
    if (restless < story.night.restless.length && game.time > story.night.restless[restless]) {
      restless++;
      embolden();
    }
    const { machine: { name }, disguise, distance } = mimic;
    const danger = name === 'hunt' || (name === 'search' && distance < 25) || disguise.changing;
    const near = disguise.unfold === 1 && distance < (fled ? 18 : 14); // its steps are heavy enough to tell
    calm = danger ? 0 : calm + FRAME;
    if (danger || (fled && calm < 6) || (near && calm < 40 && (fled || sneaks))) {
      way = glance = null; // wherever they end up, they find their way back to the trail
      fled = true;
      return flight.act({ quietly: !danger });
    }
    if (fled) {
      hunt.hold();
      fled = !flight.over();
      return undefined;
    }
    if (flashlight.battery.level <= 0) flashlight.setBattery(1); // there are spares in the cabin
    if (name === 'talk') return listen();
    hunt.lamp(true);
    return walk();
  };

  // Plays for so many minutes, or until they are out, caught or stuck for good.
  night.play = (minutes = 20) => {
    hunt.run(minutes * 60, act, () => log.caught !== null || night.out || night.stuck);
    night.seconds = game.time;
    return night;
  };
  return night;
}
