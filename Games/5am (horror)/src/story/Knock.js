// Knock.js
// @version 0.11.0
// The truck will not start, and somebody knocks on the window. He is lost and asks the
// way. Tell him, and he thanks you and goes. Send him off, or say nothing, and he shows
// what he is, puts his fist through the glass and eats you.
//
//   expect({ again })   he comes the next time the engine will not start; again: the
//                       player has met him here before, so he comes to the point
//   stop()              he is not there and does not come
//   onGone, onSlip      set by the story: he went his way; he is about to change
//
// He wears the body the mimic wears, by sending "mimic:moved" himself. So this only
// works while the mimic sleeps.

import { Conversation } from '../ai/Conversation.js';
import { handAt } from '../ai/gestures.js';
import { yawTo } from '../ai/Mover.js';
import { clamp, lerp, smoothstep } from '../core/math.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const FAILS = ['click', 'refuse', 'die'];

export class Knock {
  #stage = null; // "waits", "comes", "talks", "goes", "turns", "breaks" or "eats"
  #time = 0;
  #again = false;
  #walk = null; // { points, done } the way he takes, in the world
  #at = null;
  #yaw = 0;
  #stride = 0;
  #speed = 0;
  #busy = 0; // seconds until whoever speaks has finished
  #own = false; // he speaks, not the player
  #act = 'stand';
  #acted = 0;
  #offers = false;
  #eye = { x: 0, y: 0, z: 0 };
  #left = []; // what is still to come in this stage: [seconds, what to do]

  words = null;
  onGone = () => {};
  onSlip = () => {};

  // talks: from Talks.js. mouth: () => where the mouth of the body is, in the world.
  constructor(bus, config, { cab, talks, mouth }) {
    Object.assign(this, { bus, config, cab, talks, mouth });
    bus.on('world:ready', ({ terrain, truck }) => Object.assign(this, { terrain, truck }));
    bus.on('player:moved', ({ eye }) => (this.#eye = eye));
    bus.on('truck:key', ({ way }) => this.#stage === 'waits' && FAILS.includes(way) && this.#come());
    bus.on('talk:answered', ({ index }) => this.#stage === 'talks' && this.#answer(index));
    bus.on('mimic:sleep', () => this.#stage === 'eats' && this.stop());
  }

  get going() {
    return this.#stage !== null && this.#stage !== 'waits';
  }

  get stage() {
    return this.#stage;
  }

  expect({ again = false } = {}) {
    this.stop();
    this.#again = again;
    this.#stage = 'waits';
    this.cab.dead = true;
  }

  stop() {
    const was = this.going;
    this.#stage = null;
    this.#left = [];
    this.words = null;
    this.cab.dead = this.cab.held = false;
    if (!was) return;
    this.bus.emit('mimic:call', { line: null, strength: 0, position: null });
    this.#show({ active: false });
  }

  #go(stage, left = []) {
    this.#stage = stage;
    this.#time = 0;
    this.#left = [...left].sort((a, b) => a[0] - b[0]);
  }

  // A spot beside the truck, in the truck's own metres.
  #spot([x, z]) {
    const at = this.truck.toWorld([x, 0, z]);
    return { x: at.x, y: this.terrain.heightAt(at.x, at.z), z: at.z };
  }

  // ------------------------------------------------------ he comes
  #come() {
    const { config, cab } = this;
    cab.held = true;
    const [first, ...rest] = config.comes.map((p) => this.#spot(p));
    this.#at = first;
    this.#yaw = yawTo(first, rest[0]);
    this.#stride = 0;
    this.#act = 'stand';
    this.#go('comes', [[config.dismay, () => this.bus.emit('story:think', { name: 'no-no' })], [config.after, () => (this.#walk = { points: rest, pace: config.pace, done: () => this.#speak() })]]);
  }

  // The head turns round to whoever knocks. It can still look about a little.
  #turnHead(seconds, look) {
    const pane = this.#pane;
    const seat = this.cab.seat();
    const yaw = Math.atan2(seat.x - this.#at.x, seat.z - this.#at.z);
    const pitch = Math.atan2(pane.y + 0.02 - seat.y, Math.hypot(pane.x - seat.x, pane.z - seat.z));
    this.bus.emit('player:guide', { path: [{ ...seat, yaw, pitch, seconds }], stay: { yaw: (look[0] * Math.PI) / 180, pitch: (look[1] * Math.PI) / 180 } });
  }

  get #pane() {
    return this.truck.toWorld(this.config.pane);
  }

  // ------------------------------------------------------ and asks
  #speak() {
    const { bus, config, talks } = this;
    const talk = talks.talks.directions;
    this.words = new Conversation(talk, { from: this.#again ? 'still' : 'start', patience: config.patience });
    this.#offers = false;
    this.#busy = 0;
    this.#go('talks', [[config.turns.after, () => this.#turnHead(config.turns.seconds, config.turns.look)]]);
    bus.emit('talk:started', { kind: 'truck' });
  }

  #answer(index) {
    const { bus, talks, words } = this;
    const answer = words?.answer(index);
    if (!answer) return;
    const line = talks.lines[answer.say];
    this.#busy = line.seconds + 0.35;
    this.#own = false;
    bus.emit('talk:said', { by: 'player', line: answer.say, ...line, ...talks.speaker(answer.say) });
  }

  #talk(dt) {
    const { bus, talks, words } = this;
    this.#busy -= dt;
    const now = words.update(dt, { busy: this.#busy > 0 });
    if (now?.line) {
      const line = talks.lines[now.line];
      this.#busy = line.seconds;
      this.#own = true;
      bus.emit('mimic:call', { line: now.line, strength: 1.1, position: this.#mouthAt });
      bus.emit('talk:said', { by: 'mimic', line: now.line, ...line, ...talks.speaker(now.line) });
    }
    if (now?.act) {
      this.#act = now.act === 'talk' ? 'lean' : now.act;
      this.#acted = 0;
      bus.emit('talk:gesture', { act: now.act, position: now.act === 'knock' ? { ...this.#pane } : this.#mouthAt });
    } else if (this.#act === 'knock' && this.#acted > 1.7) this.#act = 'lean';
    const offers = words.waiting === 'answer';
    if (offers !== this.#offers) {
      this.#offers = offers;
      bus.emit('talk:offered', { answers: offers ? words.answers.map(({ say }) => talks.lines[say].text) : [] });
    }
    if (words.end) this.#over(words.end);
  }

  get #mouthAt() {
    return { x: this.#at.x, y: this.#at.y + 1.5, z: this.#at.z };
  }

  #over(end) {
    const { bus, words } = this;
    bus.emit('talk:ended', { thought: words.thought });
    this.words = null;
    if (end === 'slip') return this.#turn();
    // He has what he wanted, and walks off into the dark.
    const { config } = this;
    this.#act = 'stand';
    this.#go('goes', [[config.eases, () => this.#ease()]]);
    this.#walk = { points: config.goes.map((p) => this.#spot(p)), pace: config.pace * 0.9, done: () => this.#leave() };
  }

  // The player is free again, and still in the seat.
  #ease() {
    const { cab } = this;
    cab.held = cab.dead = false;
    const { yaw, pitch } = cab.config.seat.look;
    this.bus.emit('player:guide', { path: [{ ...cab.seat(), pitch: -0.02, seconds: 1.3 }], stay: { yaw: (yaw * Math.PI) / 180, pitch: (pitch * Math.PI) / 180 } });
  }

  #leave() {
    this.stop();
    this.onGone();
  }

  // ------------------------------------------------------ or shows what he is
  #turn() {
    const { bus, config: { change }, truck } = this;
    this.onSlip();
    this.#act = 'lean';
    this.#go('turns', [
      [0, () => bus.emit('talk:gesture', { act: 'tilt', position: this.#mouthAt })],
      [change.unfolds, () => bus.emit('mimic:form', { form: 'true', seconds: change.unfoldSeconds })],
      [change.screams, () => bus.emit('mimic:scream', { position: this.mouth() })],
      [change.breaks, () => {
        const position = truck.toWorld(this.config.pane);
        bus.emit('truck:window', { position, whole: false });
        bus.emit('player:jolt', { pitch: -7, roll: -11 });
        this.#eat();
      }],
    ]);
  }

  #eat() {
    const { bus, config: { change, pane }, truck } = this;
    this.#go('eats');
    // Out through the window, up to its face, and in.
    const out = truck.toWorld([pane[0] + 0.12, pane[1] + 0.06, pane[2]]);
    const jaws = this.mouth();
    const facing = (from, to, seconds) => ({ x: from.x, y: from.y, z: from.z, yaw: Math.atan2(from.x - to.x, from.z - to.z), pitch: Math.atan2(to.y - from.y, Math.hypot(to.x - from.x, to.z - from.z)), seconds });
    const at = (share) => ({ x: lerp(out.x, jaws.x, share), y: lerp(out.y, jaws.y, share), z: lerp(out.z, jaws.z, share) });
    const [see, pull, hold, swallow] = change.eats;
    const path = [facing(this.#eye, jaws, see), facing(out, jaws, pull), { ...facing(at(0.35), jaws, hold), roll: 0.12 }, { ...facing(at(0.92), jaws, swallow), roll: 0.28 }];
    bus.emit('mimic:caught', { position: { ...this.#at }, seconds: see + pull + hold + swallow, window: null, spot: null, path, eaten: true });
  }

  // ------------------------------------------------------ each frame
  update(dt, game) {
    if (!this.going || game.state !== 'playing') return;
    this.#time += dt;
    this.#acted += dt;
    while (this.#left.length && this.#time >= this.#left[0][0]) this.#left.shift()[1]();
    if (!this.going) return;
    if (this.#stage === 'talks') this.#talk(dt);
    if (!this.going) return;
    this.#move(dt);
    if (!this.going) return;
    const { change } = this.config;
    let [melt, unfold, form] = [0, 0, 'hiker'];
    if (this.#stage === 'turns' || this.#stage === 'eats') {
      const t = this.#stage === 'eats' ? 99 : this.#time;
      melt = smoothstep(0, change.melts, t);
      unfold = clamp((t - change.unfolds) / change.unfoldSeconds, 0, 1);
      form = unfold > 0 ? 'true' : 'hiker';
      const [x, z] = this.config.comes.at(-1);
      const back = smoothstep(change.unfolds - 0.3, change.unfolds + 1.2, t);
      this.#at = this.#spot([lerp(x, change.stands[0], back), lerp(z, change.stands[1], back)]);
      this.#act = this.#stage === 'eats' ? 'catch' : unfold >= 1 ? 'lean' : unfold > 0 ? 'unfold' : 'lean';
    }
    this.#show({ melt, meltPace: 9, lamp: 1, unfold, form, state: this.#stage === 'eats' ? 'catch' : this.#stage === 'turns' && unfold > 0 ? 'hunt' : 'talk' });
  }

  #move(dt) {
    this.#speed = 0;
    if (!this.#walk) {
      if (this.#stage === 'talks' || this.#stage === 'turns' || this.#stage === 'eats') this.#yaw = yawTo(this.#at, this.#pane);
      return;
    }
    const { points, pace, done } = this.#walk;
    const [to] = points;
    const far = flat(this.#at, to);
    const step = Math.min(far, pace * dt);
    const turn = Math.atan2(Math.sin(yawTo(this.#at, to) - this.#yaw), Math.cos(yawTo(this.#at, to) - this.#yaw));
    this.#yaw += clamp(turn, -dt * 3.4, dt * 3.4);
    if (far > 0.001) {
      const x = this.#at.x + ((to.x - this.#at.x) / far) * step;
      const z = this.#at.z + ((to.z - this.#at.z) / far) * step;
      this.#at = { x, y: this.terrain.heightAt(x, z), z };
    }
    this.#speed = pace;
    const before = Math.floor(this.#stride);
    this.#stride += step / 0.74;
    if (Math.floor(this.#stride) > before) this.bus.emit('mimic:footstep', { position: { ...this.#at }, form: 'hiker', foot: before % 2 ? 'left' : 'right', strength: 0.7, surface: this.terrain.surfaceAt(this.#at.x, this.#at.z) });
    if (far > 0.05) return;
    points.shift();
    if (points.length) return;
    this.#walk = null;
    done();
  }

  // As Mimic.js would announce it.
  #show(state) {
    const at = this.#at ?? { x: 0, y: 0, z: 0 };
    const looks = ['talks', 'turns', 'eats'].includes(this.#stage);
    this.bus.emit('mimic:moved', {
      active: true, position: at, yaw: this.#yaw, speed: this.#speed, stride: this.#stride, form: 'hiker', unfold: 0, melt: 0, still: false, state: 'talk', act: this.#speed ? 'move' : this.#act,
      lookAt: looks ? { ...this.#eye } : null, hand: looks && this.truck ? handAt(this.#act, { position: at, yaw: this.#yaw, to: this.#eye, pane: this.#pane, time: this.#acted }) : null,
      window: null, speaking: this.#busy > 0 && this.#own, strain: 0, watched: true, sees: looks, distance: flat(at, this.#eye), ...state,
    });
  }
}
