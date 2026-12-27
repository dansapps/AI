// Mimic.js
// @version 0.11.0
// The monster. It listens to what the player does, runs one state at a time
// (src/ai/states) and announces where it is and what it is doing. It draws
// nothing and plays nothing: a body and a voice follow its events.
//
// It sleeps until "mimic:wake". Its stage in mimic.json, 0 to 3, comes from the story.
// In the first it is a lost man who means no harm. In the second his skin begins to
// run, in the third there is little left of him, and when he meets the player then he
// shows what he is. From there on it is the monster, for good, and hunts on sight.

import { createRandom, lerp } from '../core/math.js';
import { Disguise } from './Disguise.js';
import { Mover, yawTo } from './Mover.js';
import { PathFinder } from './PathFinder.js';
import { Senses } from './Senses.js';
import { StateMachine } from './StateMachine.js';
import { Talks } from './Talks.js';
import { Voices } from './Voices.js';
import { Catch } from './states/Catch.js';
import { Hunt } from './states/Hunt.js';
import { Investigate } from './states/Investigate.js';
import { Lure } from './states/Lure.js';
import { Patrol } from './states/Patrol.js';
import { Search } from './states/Search.js';
import { Stalk } from './states/Stalk.js';
import { Talk } from './states/Talk.js';
import { Visit } from './states/Visit.js';

const STATES = { dormant: {}, patrol: Patrol, investigate: Investigate, lure: Lure, stalk: Stalk, visit: Visit, talk: Talk, hunt: Hunt, search: Search, catch: Catch };
const JUST_NOW = 0.8; // whoever it saw this short a time ago, it still saw getting into a hiding spot

const middle = (points) => ({ x: points.reduce((s, p) => s + p.x, 0) / points.length, z: points.reduce((s, p) => s + p.z, 0) / points.length });
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Mimic {
  active = false;
  boldness = 0;
  position = { x: 0, y: 0, z: 0 };
  distance = Infinity;
  act = 'stand';
  lookAt = null;
  hand = null; // what it points at or knocks on while it talks
  plan = {};

  player = null; // the last "player:moved"
  beam = null;
  hidden = null; // the hiding spot the player is in
  sawHide = null; // the one it saw them get into
  window = null; // what it is doing at a window, see AtWindow.js
  known = null; // where it last saw or heard them
  knownFor = Infinity; // seconds since then
  room = null; // the building the player is in, one of `rooms`
  rooms = []; // the cabin and every place it can reach into, each with its `windows`
  fire = false;
  spots = [];
  cabin = null;
  goal = null; // what the player is looking for, if the story says
  spare = 0; // seconds in which it leaves the player alone unless they walk into it
  quiet = 0; // the same after a talk: it has nothing more to say, and coming close again is a mistake
  pressure = 0; // builds while it is near; when full it backs off for a while
  melt = 0; // how far he has come apart, 0 to 1
  turning = 0; // seconds until he changes unseen, once his time as a man is up

  // words: every line and talk, from gatherWords() in Talks.js.
  constructor(bus, config, words, seed = Math.floor(Math.random() * 1e9)) {
    this.bus = bus;
    this.config = config;
    this.random = createRandom(seed);
    this.voices = new Voices(config.lure, words.lines, this.random);
    this.talks = new Talks(words, this.random);
    this.disguise = new Disguise(config.disguise, (form, seconds) => bus.emit('mimic:form', { form, seconds }), config.talk);
    this.machine = new StateMachine(this, STATES, (state, from) => bus.emit('mimic:state', { state, from }));
    this.machine.name = 'dormant';
    this.state = { active: false, position: this.position, yaw: 0, speed: 0, stride: 0, form: 'hiker', unfold: 0, state: 'dormant', act: 'stand', lookAt: null, hand: null, window: null, speaking: false, strain: 0, melt: 0, still: false, watched: false, sees: false, distance: Infinity };

    bus.on('world:ready', (world) => this.#enter(world));
    bus.on('world:changed', ({ x, z, radius }) => this.finder?.refresh(x, z, radius));
    bus.on('player:moved', (state) => (this.player = state));
    bus.on('flashlight:beam', (beam) => (this.beam = beam));
    bus.on('player:footstep', ({ position, noise }) => this.#hear({ position, noise, source: 'step' }));
    bus.on('player:breath', ({ position, noise }) => this.#hear({ position, noise: noise * config.hearing.breathShare, source: 'breath' }));
    bus.on('noise:made', (noise) => this.#hear(noise));
    bus.on('hiding:moved', ({ id, way }) => way === 'in' && (this.sawIn = this.#justSaw ? id : null));
    bus.on('player:hidden', ({ hidden, spot }) => this.#hide(hidden, spot));
    bus.on('fire:changed', ({ burning }) => (this.fire = burning));
    bus.on('talk:answered', ({ index }) => this.machine.name === 'talk' && Talk.answer(this, index));
    bus.on('story:chapter', ({ fresh }) => fresh && this.talks.forget());
    bus.on('mimic:wake', (order) => this.#wake(order));
    bus.on('mimic:sleep', () => this.#sleep());
    bus.on('mimic:boldness', ({ boldness, goal }) => this.#embolden(boldness, goal));
  }

  get stage() {
    return this.config.stages[this.boldness];
  }

  get indoors() {
    return this.room !== null;
  }

  // Near enough, or recently enough, to find the player's trail and follow it.
  get scents() {
    return this.knownFor < 25 || this.distance < this.config.stalk.keeps;
  }

  // The holes it can look and reach through, of the building the player is in.
  get windows() {
    return (this.room ?? this.cabin)?.windows ?? [];
  }

  // Safe means it may not touch the player: in the cabin with the fire burning.
  get safe() {
    return this.fire && this.indoors && this.room === this.cabin;
  }

  // The monster has shown itself. There is no way back from that.
  get revealed() {
    return this.stage.trueForm && this.disguise.form === 'true';
  }

  get body() {
    return this.config.body[this.disguise.form];
  }

  #enter({ terrain, colliders, spawn, hidingSpots = [], cabin = null, places = [] }) {
    this.terrain = terrain;
    this.home = { x: spawn.x, z: spawn.z };
    this.spots = hidingSpots;
    // A door is too low for it: it needs a window, or a doorway that has lost its door, that it can stand in front of.
    this.rooms = [cabin, ...places].filter((building) => building?.contains && building.openings)
      .map((building) => ({ ...building, centre: middle(building.openings), windows: building.openings.filter(({ kind, beyond }) => kind !== 'door' && !beyond) }))
      .filter(({ windows }) => windows.length);
    this.cabin = this.rooms.find(({ id }) => cabin && id === cabin.id) ?? null;
    this.room = null;
    this.senses = new Senses(this.config, { terrain, colliders }, this.random);
    this.finder = new PathFinder(colliders, this.config.body, { blocked: (x, z) => this.roomAt(x, z) !== null });
    this.mover = new Mover(this.config, this.finder);
  }

  // Starts afresh, somewhere out of sight, with a first call from the trees.
  #wake({ boldness = this.boldness, goal = null, position = null, line = null } = {}) {
    this.boldness = Math.min(boldness, this.config.stages.length - 1);
    this.goal = goal;
    this.active = true;
    this.judged = false;
    this.spare = this.config.disguise.spare;
    this.pressure = this.quiet = 0;
    this.known = this.sawHide = this.lookAt = this.hand = this.window = null;
    this.knownFor = Infinity;
    this.voices.busy = 0;
    this.senses.reset();
    this.disguise.reset(this.stage.trueForm ? 'true' : 'hiker');
    this.melt = this.stage.melt;
    this.turning = 0;
    this.mover.body = this.disguise.form;
    this.mover.hold = false;
    const at = (position && this.finder.nearest(position.x, position.z, 'true')) ?? this.#firstSpot();
    this.mover.place(at.x, at.z, yawTo(at, this.player.position));
    this.#stand();
    this.distance = flat(this.position, this.player.position);
    this.machine.go('lure', { here: true, line });
  }

  // The building this spot is in, or null.
  roomAt(x, z) {
    return this.rooms.find((room) => room.contains(x, z)) ?? null;
  }

  // Close enough to be heard, but behind something, so nobody sees it appear.
  #firstSpot() {
    const { player, senses, terrain } = this;
    let at = null;
    for (let i = 0; i < 40; i++) { // most of the open forest is in plain view
      at = this.lureSpot(this.home) ?? at;
      if (at && flat(at, player.position) > this.config.lure.ring[0] * 0.8 && !senses.free(player.eye, { x: at.x, y: terrain.heightAt(at.x, at.z) + 1.4, z: at.z })) break;
    }
    return at ?? this.home;
  }

  #sleep() {
    this.hush();
    this.active = false;
    this.machine.go('dormant');
    this.#announce();
  }

  // shown: the player has seen him change, so there is nothing left to wait for.
  #embolden(boldness, goal = this.goal) {
    this.boldness = Math.min(boldness, this.config.stages.length - 1);
    this.goal = goal;
    if (!this.active || !this.stage.trueForm || this.disguise.form === 'true' || this.turning > 0) return;
    this.turning = this.config.disguise.turns;
  }

  get #justSaw() {
    const { awareness, sinceSeen } = this.senses;
    return this.active && awareness >= this.config.sight.keepsTrack && sinceSeen < JUST_NOW;
  }

  // Getting in takes a moment, so what counts is whether it saw them begin.
  #hide(hidden, spot) {
    this.hidden = hidden ? this.spots.find((s) => s.id === spot.id) ?? spot : null;
    this.sawHide = hidden && (this.sawIn === spot.id || this.#justSaw) ? this.hidden : null;
    this.sawIn = null;
  }

  #hear(noise) {
    if (!this.active || !(noise.noise > 0) || this.machine.name === 'catch') return;
    const sign = this.senses.hear(noise, { position: this.position, speed: this.mover.speed });
    if (sign) this.#learn(sign);
  }

  #learn(sign) {
    if (sign.strength > 0.15) this.#remember(sign.position);
    this.machine.notice(sign);
  }

  #remember({ x, z }) {
    this.known = { x, z };
    this.knownFor = 0;
  }

  // ------------------------------------------------ what the states may ask

  // Attack, talk, follow or lure? Every state that has not attacked yet asks this
  // each frame. Returns a state, or null to carry on.
  decide() {
    const { config, disguise, quiet, senses, spare, stage } = this;
    if (this.safe || this.hidden || disguise.changing) return null;
    const huge = disguise.form === 'true';
    const noticed = senses.tracks || (!huge && senses.watched);
    // His time is up: the next time they see each other, he changes in front of them.
    if (!huge && stage.trueForm) return noticed && this.distance < config.disguise.turnsWithin ? this.strike() : null;
    if (huge) {
      if (this.distance < (spare > 0 ? config.disguise.sparedWithin : stage.huntWithin) && noticed) return this.strike();
      if (senses.awareness < 0.5) this.judged = false;
      if (spare > 0 || senses.awareness < 1 || this.judged) return null;
      this.judged = true; // one choice for each time it notices them
      return this.random.chance(stage.huntChance) ? this.strike() : 'lure';
    }
    if (this.distance < stage.huntWithin && noticed && quiet <= 0) return this.greet();
    return null;
  }

  // He speaks to them, if there is anything he has not said yet. Nobody hears the same talk twice.
  greet() {
    const kind = this.indoors ? 'door' : 'meet';
    if (this.talks.choose(kind, this.boldness)) return ['talk', { kind }];
    return this.stage.reveals ? this.strike() : null;
  }

  // A man changes before your eyes. The giant never charges without a sound.
  strike() {
    return ['hunt', { rears: this.disguise.form === 'true' }];
  }

  canGrab() {
    return !this.hidden && !this.indoors && this.disguise.unfold === 1 && this.distance < this.config.hunt.catchWithin && this.senses.free(this.eye, this.player.eye);
  }

  // Roughly where the player is, for choosing where to roam and call from.
  guess() {
    const { player, random, config } = this;
    let at = this.known;
    if (this.knownFor > 12) {
      const off = config.patrol.guess * Math.sqrt(random.next());
      const turn = random.range(0, Math.PI * 2);
      at = { x: player.position.x + Math.cos(turn) * off, z: player.position.z + Math.sin(turn) * off };
    }
    return { position: at, eye: { x: at.x, y: this.terrain.heightAt(at.x, at.z) + 1.6, z: at.z } };
  }

  lureSpot(from = this.position) {
    const { mover, finder, senses, cabin } = this;
    return this.voices.spot({ player: this.guess(), from, body: mover.body, anchors: this.anchors(), cabin, finder, senses });
  }

  // A spot on the trail that the player is about to come to, or null.
  ahead() {
    const { mover, finder, senses, player, terrain } = this;
    return this.voices.ahead({ player, trail: terrain.loop, body: mover.body, finder, senses });
  }

  // How it gets at a hiding spot: from in front of it, or, for one in a building,
  // through the nearest window. Null when its arm is too short.
  approach({ position, front, stand }) {
    const room = this.roomAt(position.x, position.z);
    if (!room) return { stand: stand ?? front ?? position, opening: null };
    let best = null;
    let bestAway = this.config.window.reach;
    for (const opening of room.windows) {
      const stand = this.finder.nearest(opening.outX, opening.outZ, 'true');
      const away = stand ? flat(stand, opening) + flat(opening, front ?? position) : Infinity;
      if (away < bestAway) [best, bestAway] = [{ stand, opening }, away];
    }
    return best;
  }

  // Close enough to a window to bend down to it.
  isAt({ outX, outZ }) {
    return flat(this.position, { x: outX, z: outZ }) < this.config.window.near;
  }

  // Does its arm get from where it stands through this window to that point?
  reaches(opening, point) {
    return flat(this.position, opening) + flat(opening, point) < this.config.window.reach;
  }

  // It looks into the spot the player is in. A light, heavy breath or bad luck gives them away.
  finds(sure) {
    const { beam, config, player, random, stage } = this;
    return sure || beam?.on || player.effort > config.search.breathGivesAway || random.chance(stage.findChance);
  }

  // What its voice should draw the player away from.
  anchors() {
    return [this.cabin?.centre ?? this.home, this.goal].filter(Boolean);
  }

  // pitch: 1 is the recording as it is; lower is deeper and slower.
  say(line, strength, pitch = 1) {
    if (!line) return;
    Object.assign(this.voices, { busy: this.voices.lines[line].seconds / pitch, own: true });
    this.bus.emit('mimic:call', { line, strength, pitch, position: this.mouth });
  }

  scream() {
    this.bus.emit('mimic:scream', { position: this.mouth });
  }

  // Whatever it was saying stops mid-word.
  hush() {
    if (this.voices.busy > 0) this.bus.emit('mimic:call', { line: null, strength: 0, position: this.mouth });
    this.voices.busy = 0;
  }

  giveUp() {
    const { pressure } = this.config;
    this.pressure = 0;
    this.senses.awareness = 0;
    this.sawHide = null;
    this.spare = this.config.disguise.spare;
    return ['patrol', { away: true, seconds: this.random.range(...pressure.rest) }];
  }

  announceCatch() {
    this.bus.emit('mimic:caught', { position: { ...this.position }, seconds: this.config.hunt.catchSeconds, window: this.#hole(), spot: this.hidden });
  }

  // ------------------------------------------------------------- each frame

  update(dt, game) {
    // Behind the menu, once everything stands: measuring the forest takes a moment.
    this.finder?.survey();
    if (!this.active || !this.player || (game && game.state !== 'playing')) return;
    const { config, senses, disguise, mover, machine, player } = this;
    this.distance = flat(this.position, player.position);
    this.room = this.roomAt(player.position.x, player.position.z);

    const sign = senses.update(dt, this.#self(), player, this.beam, this.hidden);
    this.spare -= dt;
    this.quiet -= dt;
    this.knownFor += dt;
    if (senses.sees) this.#remember(player.position);
    disguise.update(dt, { lit: senses.lit, talks: machine.name === 'talk' });
    this.#comeApart(dt);
    this.voices.update(dt);
    this.#press(dt);

    this.act = 'stand';
    if (sign) this.#learn(sign);
    machine.update(dt);
    if (mover.moving || !['hunt', 'search', 'catch'].includes(machine.name)) this.window = null;

    if (!disguise.changing) mover.body = disguise.form;
    // A man walks as he likes. With little left of him he moves only while nobody looks. Changing, it stands still.
    // Far off, where nobody sees or hears it, it does not dawdle, or it would never be where they are.
    mover.least = this.distance > config.speed.farOff && !this.plan.away ? config.speed.far : 0;
    mover.hold = disguise.changing || (disguise.form === 'hiker' && this.stage.still && senses.watched) || machine.name === 'catch' && mover.speed > 0;
    if (disguise.changing) this.act = disguise.form === 'true' ? 'unfold' : 'fold';
    const steps = mover.update(dt, senses.colliders.brushAt(this.position.x, this.position.z, mover.body === 'true' ? 0.75 : 0.3));
    this.#stand();
    if (mover.speed > 0.05 && ['stand', 'listen', 'look', 'talk'].includes(this.act)) this.act = 'move';
    for (let i = 0; i < steps; i++) this.#footfall();
    this.#announce();
  }

  // He comes apart a little all the time, and never less.
  #comeApart(dt) {
    const { disguise, stage, config } = this;
    const next = config.stages[Math.min(this.boldness + 1, config.stages.length - 1)].melt;
    this.melt = Math.max(this.melt, Math.min(lerp(stage.melt, next, 0.6), Math.max(this.melt, stage.melt) + dt * config.disguise.meltPerSecond));
    if (!(this.turning > 0) || disguise.form === 'true' || ['talk', 'hunt'].includes(this.machine.name)) return;
    this.turning -= dt;
    if (this.turning <= 0 && !this.senses.watched) disguise.become('true');
    else this.turning = Math.max(this.turning, 0.01);
  }

  // Being near the player for long makes it back off, so fear can come and go.
  #press(dt) {
    const { near, fill, huntFill, drain, rest } = this.config.pressure;
    const { name } = this.machine;
    if (name === 'talk') return;
    const hunting = name === 'hunt' || name === 'search';
    this.pressure = Math.max(0, this.pressure + (hunting ? dt / huntFill : this.distance < near ? dt / fill : -dt / drain));
    if (this.pressure < 1 || hunting || name === 'catch') return;
    this.pressure = 0;
    this.machine.go('patrol', { away: true, seconds: this.random.range(...rest) * (this.stage.trueForm ? 0.5 : 1) });
  }

  #stand() {
    Object.assign(this.position, { x: this.mover.position.x, z: this.mover.position.z, y: this.terrain.heightAt(this.mover.position.x, this.mover.position.z) });
  }

  #reach(height, out) {
    const { position, mover } = this;
    return { x: position.x - Math.sin(mover.yaw) * out, y: position.y + height, z: position.z - Math.cos(mover.yaw) * out };
  }

  #mix(key) {
    const { hiker, true: huge } = this.config.body;
    return lerp(hiker[key], huge[key], this.disguise.unfold);
  }

  // The middle of the window it is at.
  #hole() {
    if (!this.window) return null;
    const { x, z, low, high } = this.window.opening;
    return { x, y: (low + high) / 2, z };
  }

  // Bent down to a window it looks through that. With its arm in, it sees nothing inside.
  get eye() {
    if (this.window && !this.window.reaching) return this.#hole();
    return this.#reach(this.#mix('eyes'), this.#mix('ahead'));
  }

  get mouth() {
    return this.#reach(this.#mix('mouth'), this.#mix('ahead'));
  }

  #self() {
    const { position, mover, machine } = this;
    const tall = this.#mix('height');
    const wide = this.#mix('radius') * 0.8;
    const cos = Math.cos(yawTo(position, this.player.position));
    const sin = Math.sin(yawTo(position, this.player.position));
    const point = (side, up) => ({ x: position.x + cos * side, y: position.y + tall * up, z: position.z - sin * side });
    // Luring, stalking and talking it knows where the player is, whichever way it stands.
    const back = ['lure', 'stalk', 'talk'].includes(machine.name);
    return {
      position, eye: this.eye, speed: mover.speed,
      yaw: back ? yawTo(position, this.player.position) : mover.yaw,
      points: [point(0, 0.95), point(-wide, 0.7), point(wide, 0.7), point(0, 0.35)],
    };
  }

  #footfall() {
    const { position, mover, disguise } = this;
    this.foot = this.foot === 'left' ? 'right' : 'left';
    const { x, y, z } = position;
    this.bus.emit('mimic:footstep', {
      position: { x, y, z }, form: disguise.form, foot: this.foot, surface: this.terrain.surfaceAt(x, z),
      strength: Math.min(1, 0.25 + mover.speed / (disguise.form === 'true' ? 6 : 4)),
    });
  }

  #announce() {
    const { mover, disguise, senses } = this;
    this.bus.emit('mimic:moved', Object.assign(this.state, {
      active: this.active, yaw: mover.yaw, speed: mover.speed, stride: mover.stride, form: disguise.form, unfold: disguise.unfold,
      state: this.machine.name, act: this.act, lookAt: this.lookAt, hand: this.hand, window: this.#hole(),
      speaking: this.voices.busy > 0 && this.voices.own, strain: Math.min(1, disguise.strain), melt: this.melt, still: this.stage.still, watched: senses.watched, sees: senses.sees, distance: this.distance,
    }));
  }
}
