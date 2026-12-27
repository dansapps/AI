// Story.js
// @version 0.12.0
// Leads through the game: the evening at the cabin, sleep, and the night from
// 5 AM. It sets the scene for each part, watches what the player gets done, and
// moves the hour along. The night begins with a branch, a hello and the way to the
// truck, where a lost man knocks on the window (Knock.js). Only some time after that
// the mimic is about, and this tells it how far along it is. Guide.js tells the player
// where to go. When they are caught, the night starts over. `begin` starts a part from
// scratch, whatever happened before, so starting over is always clean.

import { clamp, lerp, smoothstep } from '../core/math.js';
import { Couch } from './Couch.js';
import { Guide } from './Guide.js';
import { Knock } from './Knock.js';
import { Objectives } from './Objectives.js';
import { Radio } from './Radio.js';
import { Sleep } from './Sleep.js';
import { Stranger } from './Stranger.js';

export class Story {
  #done = { split: 0, stacked: 0, lit: false };
  #idle = 0; // seconds spent in the evening
  #told = -1; // the night amount last announced
  #plans = []; // what happens by itself: { left: seconds, act }
  #five = null; // the wood there was at 5 AM: { stacked, rounds }
  #fade = null; // { time, from, to } while the picture goes black
  #door = 0;
  #restless = 0; // how far the mimic has come by waiting alone
  #out = false; // they know they have to get out of here
  #met = false; // the man at the truck has been told the way; that is over and done with
  #looked = false; // under the hood, at the empty tray
  #gate = false; // it stands open
  #news = ''; // what there is to tell Walt: "" nothing, "seen" somebody in the trees, "told" he knows

  chapter = null; // "evening", "asleep", "night", "caught" or "escape"
  night = 1; // 0 sunset, 1 the dead of night
  hours = 5;
  captures = 0;
  leads = true; // false on a test page that starts over by itself

  constructor(bus, config, parts) {
    this.bus = bus;
    this.config = config;
    this.parts = parts;
    this.objectives = new Objectives(bus, config.needs, () => this.#foundOne());
    this.radio = new Radio(bus, parts.audio, config.captions);
    this.couch = new Couch(bus, config.couch, config.sleep);
    this.sleep = new Sleep(bus, config.sleep, {
      black: () => this.#nightFalls(),
      silence: () => this.#goSilent(),
      branch: () => this.#breakBranch(),
      awake: () => this.#wake(),
    });
    this.couch.mayLie = () => this.#whyNotSleep();
    this.couch.onLie = () => this.#lie();
    this.stranger = new Stranger(bus, config.evening.stranger, parts.forest?.outdoors);
    this.stranger.onGone = () => this.#sawSomebody();
    this.radio.answer = () => this.#callWalt();
    this.knock = new Knock(bus, config.knock, { cab: parts.escape?.cab ?? {}, talks: parts.talks, mouth: parts.mouth });
    this.knock.onGone = () => this.#metHim();
    this.guide = new Guide(bus, config.guide, () => this.facts);

    bus.on('story:begin', ({ chapter }) => this.begin(chapter));
    bus.on('door:moved', ({ id, open }) => id === 'cabin' && (this.#door = open));
    bus.on('axe:hit', ({ split }) => split && this.#split());
    bus.on('wood:stacked', ({ stacked }) => (this.#done.stacked = Math.max(this.#done.stacked, stacked)));
    bus.on('fire:changed', ({ burning }) => burning && this.#lit());
    bus.on('mimic:caught', ({ seconds, eaten }) => this.leads && this.#caught(seconds, eaten));
    bus.on('truck:started', () => this.#flee());
    bus.on('truck:hood', ({ way }) => way === 'lift' && this.chapter === 'night' && this.#lookUnder());
    bus.on('story:thought', ({ name }) => name === 'get-out' && (this.#out = true));
    bus.on('note:opened', ({ id }) => id === 'map' && this.chapter === 'night' && this.#think('map-marked', 1.2));
    bus.on('gate:opened', () => (this.#gate = true));
    bus.on('mimic:revealed', () => this.#revealed());
    bus.on('mimic:moved', (state) => this.#seesHim(state));
    bus.on('mimic:chirp', ({ near }) => near < 45 && this.#think('woodpecker', 1.2));
    bus.on('mimic:state', ({ state, from }) => from === 'search' && state === 'patrol' && this.#think('lost-it', 3));
  }

  // What Guide.js goes by.
  get facts() {
    const { split, stacked, lit } = this.#done;
    const { found, used } = this.objectives;
    return { chapter: this.chapter, split, stacked, lit, out: this.#out, met: this.#met, looked: this.#looked, found, used, gate: this.#gate, map: this.parts.notes.map, busy: this.knock.going };
  }

  // standing: skip waking up and stand in the room, for tests and quick restarts. again:
  // the night starts over after a capture, and what has been said stays said. met: the man
  // at the truck is over and done with, for tests.
  begin(chapter, { standing = false, again = false, met = standing } = {}) {
    const { world, doors, player, flashlight, items, inventory, drawers, notes, hiding, chopping, firewood, forest } = this.parts;
    const evening = chapter === 'evening';
    this.#plans = [];
    this.#fade = null;
    this.bus.emit('screen:effect', { source: 'caught', black: 0 });
    this.bus.emit('mimic:sleep', {});
    if (!again) {
      this.captures = 0;
      this.#met = met;
    }
    this.#looked = this.#gate = false;
    this.#out = this.#met;
    this.knock.stop();
    if (evening) {
      this.#five = null;
      this.#news = '';
    }
    this.#restless = 0;
    this.objectives.reset();
    this.radio.hush();
    this.stranger.stop();
    this.sleep.stop();
    this.couch.reset();
    this.parts.escape?.reset();
    hiding.reset();
    notes.putBack();
    items.reset();
    inventory.reset();
    drawers.reset();
    for (const { id } of doors.list) doors.set(id, 0);
    player.reset();
    flashlight.reset();
    flashlight.stowed = evening;
    this.#idle = 0;
    this.#done = { split: 0, stacked: 0, lit: false };
    this.chapter = chapter;

    const { config } = this;
    const { stacked, rounds } = this.#five ?? config.night;
    chopping.reset({ rounds: evening ? config.evening.rounds : rounds });
    firewood.reset(evening ? { stacked: 0 } : { stacked, fire: { heat: world.config.fire.embers } });
    world.lamps.level = evening ? 1 : 0;
    world.clock.running = true;
    this.bus.emit('forest:tricks', { allowed: standing && !evening });
    forest.hush.release();
    this.#setTime(evening ? 0 : 1, evening ? config.evening.hours[0] : config.night.hours);
    this.bus.emit('story:chapter', { chapter, fresh: !again });

    if (standing) return player.stand(world.spawn);
    if (evening) {
      this.couch.start('sit');
      this.#talk('start');
      return;
    }
    this.chapter = 'asleep';
    this.couch.start('lie');
    this.couch.asleep = true;
    this.sleep.start('black');
  }

  // The truck runs. From here Escape.js tells the story, up to "story:escaped".
  #flee() {
    this.chapter = 'escape';
    this.#plans = [];
    this.radio.hush();
    this.bus.emit('forest:tricks', { allowed: false });
    this.bus.emit('story:chapter', { chapter: 'escape' });
  }

  // ------------------------------------------------------ the evening
  #talk(name) {
    const { after, lines } = this.config.evening.radio[name];
    this.radio.say(lines, { after });
  }

  #lit() {
    if (this.chapter !== 'evening' || this.#done.lit) return;
    this.#done.lit = true;
    this.#talk('lit');
  }

  #split() {
    this.#done.split++;
    if (this.chapter === 'evening' && this.#done.split === this.config.evening.stranger.after) this.stranger.expect();
  }

  // Somebody stood between the trees, and is gone.
  #sawSomebody() {
    this.#news = 'seen';
    this.#think('somebody', this.config.evening.stranger.goneAfterwards);
    this.#think('tell-walt', this.config.evening.stranger.goneAfterwards + 1);
  }

  // Returns what comes of calling him, or nothing if they begin to talk.
  #callWalt() {
    if (this.chapter !== 'evening') return 'Nothing. Not even static.';
    if (this.#news !== 'seen') return this.#news ? 'He said to stay in.' : 'Nothing to tell him yet.';
    const { lines } = this.config.evening.radio.stranger;
    this.#news = 'told';
    this.radio.say(lines, { then: () => this.chapter === 'evening' && this.#think('never-said') });
    return '';
  }

  #whyNotSleep() {
    if (this.chapter !== 'evening') return 'No more sleep tonight.';
    if (!this.parts.firewood.fire.burning) return 'Not yet. It is freezing in here.';
    if (this.#door > 0) return 'Not with the door open.';
    if (this.parts.firewood.carried) return 'The logs go in the box first.';
    return '';
  }

  #lie() {
    this.radio.hush();
    this.stranger.stop();
    this.couch.asleep = true;
    this.chapter = 'asleep';
    this.parts.flashlight.putOut();
    this.sleep.start();
  }

  // ------------------------------------------------------ while you sleep
  #nightFalls() {
    const { world, firewood, chopping, player } = this.parts;
    // Started over, logs left lying in the yard are whole rounds again.
    this.#five ??= { stacked: firewood.stacked, rounds: chopping.whole + Math.ceil(firewood.lying / 2) };
    firewood.reset({ stacked: firewood.stacked, fire: { heat: world.config.fire.embers }, lying: true });
    world.lamps.level = 0;
    player.rest();
    this.#setTime(1, this.config.night.hours);
  }

  #goSilent() {
    this.parts.world.clock.running = false;
    this.parts.forest.hush.hold(this.config.sleep.branch - this.config.sleep.tick + 5, { now: true });
  }

  #breakBranch() {
    const { x, z, height } = this.config.sleep.place;
    const position = { x, y: this.parts.world.terrain.heightAt(x, z) + height, z };
    this.parts.forest.outdoors.play('branch', position, { carry: 6 });
    this.bus.emit('forest:noise', { sound: 'branch', position });
  }

  #wake() {
    this.chapter = 'night';
    this.couch.asleep = false;
    this.bus.emit('hands:busy', { busy: false }); // reaching for the flashlight works at once
    this.parts.world.clock.running = true;
    this.bus.emit('forest:tricks', { allowed: true });
    this.bus.emit('story:chapter', { chapter: 'night' });

    const { night: { wake }, caught } = this.config;
    if (this.captures) this.#think(caught.thoughts[Math.min(this.captures, caught.thoughts.length) - 1], wake.dream);
    if (this.#met) return this.#stirs(this.config.night.stirs.again);
    // Another branch, nearer. Somebody says hello. And then only one thought is left.
    const late = this.captures ? wake.late : 0;
    this.#soon(late + wake.branch, () => this.#breakBranch());
    this.#soon(late + wake.hello.after, () => this.#sayHello());
    this.#think('get-out', late + wake.out);
    this.knock.expect({ again: this.captures > 0 });
  }

  // Nobody is there yet. It is only a voice.
  #sayHello() {
    const { from: { x, z }, line, strength } = this.config.night.wake.hello;
    this.bus.emit('mimic:call', { line, strength, position: { x, y: this.parts.world.terrain.heightAt(x, z) + 1.6, z } });
  }

  #think(name, after = 0) {
    this.#soon(after, () => this.bus.emit('story:think', { name }));
  }

  // ------------------------------------------------------ the man at the truck, and after
  #metHim() {
    if (this.chapter !== 'night') return;
    this.#met = true;
    this.#think('odd-hour', 0.6);
    this.#stirs(this.config.night.stirs.first);
  }

  // From here on he is about. At first he is only somebody else on the trail.
  #stirs({ after, at }) {
    const { restless } = this.config.night;
    this.#soon(after, () => this.bus.emit('mimic:wake', { ...this.#dare, position: at }));
    restless.forEach((seconds, i) => this.#soon(after + seconds, () => {
      this.#restless = Math.max(this.#restless, i + 1);
      this.bus.emit('mimic:boldness', this.#dare);
    }));
  }

  // He has changed before their eyes, and will not change back.
  #revealed() {
    if (this.chapter !== 'night') return;
    this.#restless = 3;
    this.bus.emit('mimic:boldness', this.#dare);
    this.bus.emit('story:think', { name: 'run', now: true });
  }

  // What crosses the player's mind when they catch sight of him.
  #seesHim({ active, watched, distance, form, melt = 0, state }) {
    if (this.chapter !== 'night' || !active || !watched || form !== 'hiker' || this.knock.going || state === 'talk' || distance > 24) return;
    if (melt > 0.6) this.bus.emit('story:think', { name: 'not-a-person' });
    else if (melt < 0.15 && this.#met) this.bus.emit('story:think', { name: 'that-guy' });
  }

  #lookUnder() {
    if (this.#looked || this.objectives.used.has('truckBattery')) return;
    this.#looked = true;
    this.#think('stolen', 0.9);
    this.#think('drained', 1);
  }

  // ------------------------------------------------------ finding a way out
  // The more the player has found, the less is left of the man. Staying in only helps for a while.
  get #dare() {
    return { boldness: Math.max(this.objectives.count, this.#restless), goal: this.objectives.goal };
  }

  #foundOne() {
    if (this.chapter !== 'night') return;
    this.bus.emit('mimic:boldness', this.#dare);
  }

  // ------------------------------------------------------ when it gets you
  #caught(seconds, eaten) {
    const { fade, eating, again } = this.config.caught;
    this.captures++;
    this.chapter = 'caught';
    this.radio.hush();
    this.bus.emit('forest:tricks', { allowed: false });
    this.bus.emit('story:chapter', { chapter: 'caught' });
    this.#fade = { time: 0, from: seconds * fade, to: seconds };
    this.#plans = [];
    this.#soon(seconds, () => {
      this.bus.emit('mimic:sleep', {});
      this.parts.flashlight.putOut();
      this.parts.world.clock.running = false;
      this.parts.forest.hush.hold(again, { now: true });
    });
    // The picture is gone. The sounds are not, for a moment.
    for (const [after, sound, gain, pitch] of eating) this.#soon(seconds * fade + after, () => this.parts.audio.play(sound, { gain, pitch, echo: 0.1 }));
    this.#soon(seconds + again + (eaten ? 1 : 0), () => this.begin('night', { again: true }));
  }

  // ------------------------------------------------------ time
  #soon(seconds, act) {
    this.#plans.push({ left: seconds, act });
  }

  // One at a time, because any of them may start a new part with new plans.
  #carryOut(dt) {
    for (const plan of this.#plans) plan.left -= dt;
    for (let due; (due = this.#plans.find(({ left }) => left <= 0));) {
      this.#plans.splice(this.#plans.indexOf(due), 1);
      due.act();
    }
  }

  #setTime(night, hours) {
    this.night = night;
    this.hours = hours;
    this.#told = -1;
    this.#tell();
  }

  #tell() {
    this.bus.emit('story:time', { night: this.night, hours: this.hours });
    this.#told = this.night;
  }

  update(dt, game) {
    this.radio.update(dt, game);
    this.sleep.update(dt, game);
    if (game.state !== 'playing') return;
    this.hours += dt / 3600;
    if (this.#fade) {
      this.#fade.time += dt;
      this.bus.emit('screen:effect', { source: 'caught', black: smoothstep(this.#fade.from, this.#fade.to, this.#fade.time) });
    }
    this.#carryOut(dt);
    if (this.chapter === 'evening') {
      this.#darken(dt);
      this.stranger.update(dt);
    }
    if (Math.abs(this.night - this.#told) > 4e-4 || Math.floor(this.hours * 60) !== Math.floor((this.hours - dt / 3600) * 60)) this.#tell();
  }

  // Dark comes with the work: every round split and every log stacked.
  #darken(dt) {
    const { dusk, rounds, hours } = this.config.evening;
    const { split, stacked, lit } = this.#done;
    this.#idle += dt;
    const target = clamp(dusk.split * (split / rounds) + dusk.stacked * Math.min(1, stacked / dusk.logs) + (lit ? dusk.lit : 0) + (dusk.idle * this.#idle) / 60, 0, 0.72);
    const before = this.night;
    this.night = Math.max(before, Math.min(target, before + dusk.pace * dt));
    this.hours = Math.max(this.hours, lerp(hours[0], hours[1], this.night / 0.72));
  }
}
