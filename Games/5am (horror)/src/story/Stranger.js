// Stranger.js
// @version 0.9.0
// The evening's only warning. While the player is at the wood, somebody in a
// yellow raincoat stands between the trees. Nobody sees her come: she takes her
// place where the player is not looking, but where they will look next. She
// never moves while they look, and she is gone once they look away, or blink.
//
//   expect()   she may come from now on
//   stop()     she is gone and does not come again
//
// She wears the body the mimic wears at night, by sending "mimic:moved" herself.
// So this only works while the mimic sleeps.

import { turnBetween, yawTo } from '../ai/Mover.js';
import { clamp, createRandom, degrees, smoothstep } from '../core/math.js';

const POINTS = [1.62, 1.2, 0.8]; // head, chest and hips, in metres above the ground
const SIDES = [-0.32, 0, 0.32]; // her width, and a bit to spare
const ROOM = { radius: 0.45, height: 1.85 };

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Stranger {
  #world = null;
  #player = null;
  #door = null; // where the player goes with an armful of logs
  #block = null; // and where they go without
  #carries = false;
  #waits = null; // seconds until she looks for a better place, or null while nobody expects her
  #hidden = 0; // seconds since the player could last see her
  #looked = 0; // seconds the player has looked straight at her
  #twig = 0; // seconds until something cracks under her
  #blink = null; // seconds into a blink

  at = null; // where she stands, { x, y, z }, or null
  yaw = 0;
  seen = false; // the player has had a good look
  onGone = () => {}; // set by the story: she was seen, and is not there any more

  constructor(bus, config, outdoors, seed = Math.floor(Math.random() * 1e9)) {
    this.bus = bus;
    this.config = config;
    this.outdoors = outdoors;
    this.random = createRandom(seed);
    bus.on('world:ready', (world) => this.#enter(world));
    bus.on('player:moved', (state) => (this.#player = state));
    bus.on('wood:carried', ({ carried }) => (this.#carries = carried > 0));
  }

  #enter(world) {
    this.#world = world;
    const { cabin, yard } = world;
    this.#door = cabin?.openings?.find(({ kind }) => kind === 'door') ?? null;
    this.#block = yard ? yard.inYard(yard.block.x, yard.block.foot, yard.block.z) : null;
  }

  expect() {
    if (this.#waits !== null) return;
    this.#waits = 0;
    this.#twig = this.config.twig.first;
  }

  stop() {
    this.#waits = null;
    this.seen = false;
    this.#leave();
    if (this.#blink !== null) this.#lids(0);
    this.#blink = null;
  }

  update(dt) {
    if (this.#blink !== null) this.#shut(dt);
    if (!this.#player || this.#waits === null) return;
    if (this.at) this.#stand(dt);
    if (this.seen || this.#waits === null || (this.#waits -= dt) > 0) return;
    // Nobody has noticed her yet, so nobody notices her change her place.
    this.#waits = this.config.tryAgain;
    if (this.at && this.#hidden === 0) return;
    const best = this.#findPlace();
    const now = this.at && this.#open(this.at) ? this.#score(this.at) : Infinity;
    if (best && best.score < now - this.config.settles) this.#appear(best.at);
    else if (now === Infinity) this.#leave();
  }

  // ------------------------------------------------------ where she stands
  // The way the player will look next: to where they are going, or straight
  // ahead once they are there and raise their eyes.
  #ahead() {
    const { eye, yaw } = this.#player;
    const goal = this.#carries ? this.#door : this.#block;
    return goal && flat(goal, eye) > this.config.there ? yawTo(eye, goal) : yaw;
  }

  // The lower, the better: close to a trunk, and close to that way.
  #score(at) {
    const { config } = this;
    return this.#world.colliders.roomAt(at.x, at.z, ROOM.height, config.trunk) + Math.abs(turnBetween(this.#ahead(), yawTo(this.#player.eye, at))) * config.astray;
  }

  // The best of many places in plain sight of the player, but outside the picture.
  #findPlace() {
    const { config, random } = this;
    const { terrain, colliders } = this.#world;
    const { position } = this.#player;
    let best = null;
    for (let i = 0; i < config.tries; i++) {
      const turn = random.range(0, Math.PI * 2);
      const away = random.range(...config.away);
      const at = { x: position.x + Math.sin(turn) * away, z: position.z + Math.cos(turn) * away };
      if (Math.hypot(at.x, at.z) > colliders.boundsRadius || this.#indoors(at) || !colliders.fits(at.x, at.z, ROOM.radius, ROOM.height)) continue;
      at.y = terrain.heightAt(at.x, at.z);
      if (this.#inView(at, config.view.margin) || !this.#open(at)) continue;
      const score = this.#score(at);
      if (!best || score < best.score) best = { at, score };
    }
    return best;
  }

  #indoors({ x, z }) {
    const { cabin, places = [] } = this.#world;
    return [cabin, ...places].some((building) => building?.contains?.(x, z));
  }

  // How far to the side of the player's gaze, in radians.
  #aside(at) {
    return Math.abs(turnBetween(this.#player.yaw, yawTo(this.#player.eye, at)));
  }

  // Would any of her be inside the picture? margin: degrees more on every side.
  #inView(at, margin = 0) {
    const { across, up } = this.config.view;
    const { eye, pitch } = this.#player;
    const [feet, hood] = [0, ROOM.height].map((high) => Math.atan2(at.y + high - eye.y, flat(at, eye)) - pitch);
    return this.#aside(at) < degrees(across + margin) && feet < degrees(up + margin) && hood > -degrees(up + margin);
  }

  // The lines from the player's eyes to all parts of her, and beside her: true
  // for those with no trunk and no wall in the way.
  #lines(at) {
    const { eye } = this.#player;
    const away = flat(at, eye) || 1;
    const [ax, az] = [(at.z - eye.z) / away, (eye.x - at.x) / away];
    return SIDES.flatMap((side) => POINTS.map((up) => () => this.#world.colliders.firstHit(
      { x: eye.x + ax * side, y: eye.y, z: eye.z + az * side }, { x: at.x + ax * side, y: at.y + up, z: at.z + az * side },
    ) >= 1));
  }

  // Could the player see any part of her?
  #glimpsed(at) {
    return this.#lines(at).some((free) => free());
  }

  // The boards on a signpost hide her, though they stop nobody.
  #behindSign(at) {
    const { eye } = this.#player;
    const [dx, dz] = [at.x - eye.x, at.z - eye.z];
    return (this.#world.signs ?? []).some((sign) => {
      const t = clamp(((sign.x - eye.x) * dx + (sign.z - eye.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      return Math.hypot(eye.x + dx * t - sign.x, eye.z + dz * t - sign.z) < this.config.signs;
    });
  }

  // Can they see all of her, with no branches, signs or hills in the way either?
  #open(at) {
    if (this.#behindSign(at) || !this.#lines(at).every((free) => free())) return false;
    const { terrain, colliders } = this.#world;
    const { eye } = this.#player;
    if (POINTS.some((up) => colliders.thicketBetween(eye, { x: at.x, y: at.y + up, z: at.z }) > this.config.branches)) return false;
    const steps = Math.ceil(flat(at, eye));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (terrain.groundAt(eye.x + (at.x - eye.x) * t, eye.z + (at.z - eye.z) * t) > eye.y + (at.y + POINTS[2] - eye.y) * t) return false;
    }
    return true;
  }

  // ------------------------------------------------------ while she is there
  #appear(at) {
    this.at = at;
    this.yaw = yawTo(at, this.#player.position);
    this.#hidden = 1; // she only ever comes unseen
    this.#looked = 0;
  }

  #stand(dt) {
    const { at, config } = this;
    const shown = this.#inView(at, config.view.margin / 2) && this.#glimpsed(at);
    this.#hidden = shown ? 0 : this.#hidden + dt;
    if (shown && this.#aside(at) < degrees(config.look.within) && this.#open(at)) this.#looked += dt;
    if (this.#looked >= config.look.seconds) this.seen = true;
    if (!shown) this.yaw = yawTo(at, this.#player.position); // whenever they look, she faces them
    this.#announce(shown);

    const away = flat(at, this.#player.position);
    if (this.seen) {
      if (!shown && this.#hidden > config.goneAfter) this.#vanish();
      else if (shown && this.#blink === null && (away < config.blink.within || this.#looked > config.blink.after)) this.#blink = 0;
      return;
    }
    this.#twig -= dt;
    if (this.#twig > 0) return;
    this.#twig = this.random.range(...config.twig.every);
    this.outdoors?.play('twig', { x: at.x, y: at.y + 0.1, z: at.z }, config.twig.sound);
  }

  // The eyes shut for a moment, and she is not there when they open.
  #shut(dt) {
    const { shut, open } = this.config.blink;
    this.#blink += dt;
    if (this.#blink >= (shut[1] + open[0]) / 2 && this.at) this.#vanish();
    this.#lids(smoothstep(...shut, this.#blink) * (1 - smoothstep(...open, this.#blink)));
    if (this.#blink >= open[1]) this.#blink = null;
  }

  #lids(lids) {
    this.bus.emit('screen:effect', { source: 'blink', lids });
  }

  #vanish() {
    this.#waits = null;
    this.#leave();
    this.onGone();
  }

  #leave() {
    if (!this.at) return;
    this.#announce(false, false);
    this.at = null;
  }

  #announce(watched, active = true) {
    const { eye, position } = this.#player;
    this.bus.emit('mimic:moved', {
      active, position: this.at, yaw: this.yaw, speed: 0, stride: 0, form: 'hiker', unfold: 0, state: 'stalk', act: 'stand',
      lookAt: eye, window: null, watched, sees: false, distance: flat(this.at, position),
    });
  }
}
