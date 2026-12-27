// PlayerController.js
// @version 0.11.0
// The first-person player: reads the controls, moves the body, places the
// camera, and announces every step, breath and change of stance.

import { clamp, damp, degrees, lerp, smoothstep } from '../core/math.js';
import { Breath } from './Breath.js';
import { HeadBob } from './HeadBob.js';
import { Locomotion } from './Locomotion.js';
import { Stamina } from './Stamina.js';

// A smooth curve through b and c, with a and d on either side.
const curve = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
const JOLT = { stiffness: 260, damping: 19, speed: 30 }; // a knock swings back within a third of a second
const shortWay = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

export class PlayerController {
  #guide = null; // while something else moves the body: into a hiding place, onto the couch

  #listens = false; // somebody talks to them
  #listened = 0; // seconds in which the view still opens up again
  #turns = 0; // seconds in which the head turns to whoever has begun to talk
  #speaker = null; // where they are
  #jolt = { pitch: 0, roll: 0, pitchSpeed: 0, rollSpeed: 0 };

  yaw = 0;
  pitch = 0;
  roll = 0; // only a guided move tilts the head
  settings = { mouseSpeed: 1, headBob: 1 };

  constructor(bus, input, camera, config) {
    this.bus = bus;
    this.input = input;
    this.camera = camera;
    this.config = config;
    this.body = new Locomotion(config);
    this.bob = new HeadBob(config.headBob, config.speed.walk, config.speed.sprint);
    this.stamina = new Stamina(config.stamina);
    this.breath = new Breath(config.breath);
    this.heart = 0;
    this.groundY = 0;
    this.foot = 'left';
    this.state = { position: { x: 0, y: 0, z: 0 }, eye: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, velocity: { x: 0, z: 0 }, speed: 0, gait: 'still', stance: 'stand', surface: 'leaves', noise: 0, stamina: 1, effort: 0, exhausted: false, stride: 0, chest: 0 };

    bus.on('world:ready', (world) => this.#enter(world));
    bus.on('settings:changed', (settings) => Object.assign(this.settings, settings));
    bus.on('player:guide', (plan) => this.#follow(plan));
    bus.on('player:carry', (seat) => this.#carry(seat));
    bus.on('player:jolt', ({ pitch = 0, roll = 0 }) => {
      this.#jolt.pitchSpeed += pitch * JOLT.speed;
      this.#jolt.rollSpeed += roll * JOLT.speed;
    });
    // Whoever is spoken to turns to them, and sees little else.
    bus.on('mimic:moved', ({ active, position }) => (this.#speaker = active ? position : null));
    bus.on('talk:started', () => {
      this.#listens = true;
      this.#turns = config.look.turnsTo;
    });
    for (const over of ['talk:ended', 'mimic:caught', 'story:chapter']) bus.on(over, () => {
      if (this.#listens) this.#listened = 2.5;
      this.#listens = false;
      this.#turns = 0;
    });
    bus.on('input:action', ({ action }) => {
      if (action === 'crouch' && !this.#guide) this.body.wantsCrouch = !this.body.wantsCrouch;
    });
  }

  #enter({ terrain, colliders, spawn, cabin }) {
    this.world = { terrain, colliders, cabin };
    Object.assign(this.body.position, { x: spawn.x, z: spawn.z });
    this.body.velocity.x = this.body.velocity.z = 0;
    this.yaw = degrees(spawn.yaw);
    this.groundY = terrain.heightAt(spawn.x, spawn.z);
    this.#place(0);
  }

  // Lets go of the body, rested and on its feet, to start over.
  reset() {
    const { body } = this;
    this.#guide = null;
    this.roll = 0;
    Object.assign(body, { wantsCrouch: false, stance: 'stand', crouched: 0, gait: 'still' });
    body.velocity.x = body.velocity.z = 0;
    this.rest();
  }

  rest() {
    if (this.stamina.exhausted) this.bus.emit('player:exhausted', { exhausted: false });
    this.stamina.rest();
  }

  // Stands somewhere at once. yaw in degrees.
  stand({ x, z, yaw }) {
    this.#guide = null;
    this.roll = 0;
    Object.assign(this.body.position, { x, z });
    this.yaw = degrees(yaw);
    this.pitch = 0;
    this.groundY = this.world.terrain.heightAt(x, z);
    this.#place(0);
  }

  update(dt, game) {
    if (!this.world) return;
    const playing = game.state === 'playing';
    const { input, body, config, stamina } = this;

    const look = input.takeLook();
    if (Math.abs(look.x) + Math.abs(look.y) > 14) this.#turns = 0;
    if (this.#guide) return this.#guided(dt, look, playing);
    if (playing) {
      const turn = config.look.radiansPerPixel * this.settings.mouseSpeed;
      this.yaw -= look.x * turn;
      this.pitch = clamp(this.pitch - look.y * turn, -degrees(config.look.maxPitch), degrees(config.look.maxPitch));
    }

    if (playing) this.#turnTo(dt);

    const sprint = playing && input.held('sprint') && !stamina.exhausted;
    const intent = {
      x: playing ? input.axis('left', 'right') : 0,
      z: playing ? input.axis('back', 'forward') : 0,
      sprint,
      yaw: this.yaw,
      limit: stamina.limit(sprint ? 'sprint' : 'walk'),
    };
    const stance = body.stance;
    const steps = body.step(dt, intent, this.world);
    if (body.stance !== stance) this.bus.emit('player:stance', { stance: body.stance });
    for (let i = 0; i < steps; i++) this.#footfall();
    this.#tire(dt);
    this.#place(dt);
  }

  // The head turns by itself for a moment, and lets go at once when the player wants to look elsewhere.
  #turnTo(dt) {
    if (this.#turns <= 0 || !this.#speaker) return;
    this.#turns -= dt;
    const { eye } = this.state;
    const [dx, dy, dz] = [eye.x - this.#speaker.x, this.#speaker.y + 1.3 - eye.y, eye.z - this.#speaker.z];
    const yaw = shortWay(Math.atan2(dx, dz) - this.yaw);
    if (Math.abs(yaw) > 1.3) return; // they come from behind: the player has to turn round
    const share = 1 - Math.exp(-4 * dt);
    this.yaw += yaw * share;
    this.pitch += (Math.atan2(dy, Math.hypot(dx, dz)) - this.pitch) * share;
  }

  // The eyes go through a list of poses, { x, y, z, yaw, pitch, roll, seconds }. A pose
  // without a height is one of standing there. With `stay` the player remains at
  // the last pose and can look round by that much; without it they walk on.
  #follow({ path, stay = null, stance = 'stand' }) {
    const { body, camera, config, world } = this;
    const poses = [{ x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw: this.yaw, pitch: this.pitch, roll: this.roll, seconds: 0 }];
    for (const pose of path) {
      const last = poses.at(-1);
      poses.push({ roll: 0, ...pose, y: pose.y ?? world.terrain.heightAt(pose.x, pose.z) + config.body.standEyes, yaw: last.yaw + shortWay(pose.yaw - last.yaw) });
    }
    this.#guide = { poses, stay, stance, time: 0, total: poses.reduce((sum, p) => sum + p.seconds, 0), arrived: false, rested: false };
    Object.assign(body, { wantsCrouch: false, stance, crouched: stance === 'crouch' ? 1 : 0, gait: 'still', brush: 0, climb: 0 });
    body.velocity.x = body.velocity.z = 0;
  }

  // The place the player sits in has moved, and turns their head along with it.
  #carry(seat) {
    const g = this.#guide;
    if (!g?.arrived) return;
    const end = g.poses.at(-1);
    this.yaw += shortWay(seat.yaw - end.yaw);
    this.pitch += seat.pitch - end.pitch;
    this.roll = seat.roll;
    Object.assign(end, { ...seat, yaw: end.yaw + shortWay(seat.yaw - end.yaw) });
  }

  #guided(dt, look, playing) {
    const { body, camera, config, input } = this;
    const g = this.#guide;
    const { poses, stay } = g;
    const end = poses.at(-1);
    let eye = end;
    const arrives = !g.arrived && g.time + dt >= g.total;
    if (!g.arrived && !arrives) {
      g.time += dt;
      const t = g.total * smoothstep(0, g.total, g.time);
      let i = 1;
      let start = 0;
      while (i < poses.length - 1 && t > start + poses[i].seconds) start += poses[i++].seconds;
      const [b, c] = [poses[i - 1], poses[i]];
      const [a, d] = [poses[i - 2] ?? b, poses[i + 1] ?? c];
      const k = clamp((t - start) / c.seconds, 0, 1);
      eye = Object.fromEntries(['x', 'y', 'z'].map((axis) => [axis, curve(a[axis], b[axis], c[axis], d[axis], k)]));
      this.yaw = lerp(b.yaw, c.yaw, smoothstep(0, 1, k));
      this.pitch = lerp(b.pitch, c.pitch, smoothstep(0, 1, k));
      this.roll = lerp(b.roll, c.roll, smoothstep(0, 1, k));
    } else if (arrives) {
      g.arrived = true;
      [this.yaw, this.pitch, this.roll] = [end.yaw, end.pitch, end.roll];
    } else if (playing) {
      const turn = config.look.radiansPerPixel * this.settings.mouseSpeed;
      this.yaw = clamp(this.yaw - look.x * turn, end.yaw - stay.yaw, end.yaw + stay.yaw);
      this.pitch = clamp(this.pitch - look.y * turn, end.pitch - stay.pitch, end.pitch + stay.pitch);
      // Trying to walk is a wish to get up, but only a fresh press counts.
      if (!input.axis('left', 'right') && !input.axis('back', 'forward')) g.rested = true;
      else if (g.rested) this.bus.emit('player:wish');
    }

    Object.assign(body.position, { x: eye.x, z: eye.z });
    this.groundY = this.world.terrain.heightAt(eye.x, eye.z);
    if (arrives && !stay) this.#guide = null;
    this.#tire(dt);
    const heave = (this.breath.chest - 0.5) * (0.12 + this.stamina.effort) * this.settings.headBob * config.breath.heave * 0.5;
    camera.position.set(eye.x, eye.y + heave, eye.z);
    const knock = this.#swingBack(dt);
    camera.rotation.set(this.pitch + degrees(knock.pitch), this.yaw, this.roll + degrees(knock.roll));
    this.#widen(dt);
    this.#announce();
    if (arrives) this.bus.emit('player:arrived');
  }

  // A knock to the head is a spring let go.
  #swingBack(dt) {
    const j = this.#jolt;
    const pieces = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / pieces;
    for (let i = 0; i < pieces; i++) {
      j.pitchSpeed -= (j.pitch * JOLT.stiffness + j.pitchSpeed * JOLT.damping) * h;
      j.rollSpeed -= (j.roll * JOLT.stiffness + j.rollSpeed * JOLT.damping) * h;
      j.pitch += j.pitchSpeed * h;
      j.roll += j.rollSpeed * h;
    }
    return j;
  }

  #tire(dt) {
    const { body, breath, stamina, config } = this;
    const { exhausted } = stamina;
    stamina.update(dt, body);
    if (stamina.exhausted !== exhausted) this.bus.emit('player:exhausted', { exhausted: stamina.exhausted });

    const { effort } = stamina;
    const part = breath.update(dt, effort);
    if (part) {
      this.bus.emit('player:breath', {
        part, effort, seconds: breath.secondsOf(part), position: { ...this.state.eye }, noise: config.breath.noise * effort ** 2,
      });
    }

    // Tunnel vision that beats with the heart, only once the player is really tired.
    const { from, vignette, blur, drain, pulse, heartbeats } = config.strain;
    this.heart += dt * heartbeats;
    const strain = smoothstep(from, 1, effort);
    const beat = strain * (1 - pulse + pulse * (0.5 + 0.5 * Math.sin(this.heart * Math.PI * 2)));
    this.bus.emit('screen:effect', { source: 'exertion', vignette: vignette * beat, blur: blur * beat, drain: drain * strain });
  }

  #footfall() {
    const { position, gait, speed, brush } = this.body;
    if (gait === 'still') return;
    this.foot = this.foot === 'left' ? 'right' : 'left';
    const strength = clamp(speed / this.config.speed[gait], 0.35, 1.1);
    this.bob.land(gait, strength);
    const surface = this.world.terrain.surfaceAt(position.x, position.z);
    const twig = surface === 'leaves' && Math.random() < this.config.steps.twigChance[gait];
    this.bus.emit('player:footstep', {
      position: { x: position.x, y: this.groundY, z: position.z },
      foot: this.foot,
      gait,
      surface,
      brush,
      twig,
      strength,
      noise: this.#noise() + (twig ? this.config.noise.twigBonus : 0),
    });
  }

  // How far away, in metres, a step can be heard. The monster will use this.
  #noise() {
    const { gait, brush } = this.body;
    return gait === 'still' ? 0 : this.config.noise[gait] + brush * this.config.noise.brushBonus[gait];
  }

  #place(dt) {
    const { body, breath, camera, config, stamina } = this;
    const { x, z } = body.position;
    // Legs soak up small bumps in the ground.
    this.groundY = dt ? damp(this.groundY, this.world.terrain.heightAt(x, z), 16, dt) : this.groundY;

    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const sideSpeed = body.velocity.x * cos - body.velocity.z * sin;
    const { effort } = stamina;
    const bob = this.bob.update(dt, {
      stride: body.stride, speed: body.speed, crouched: body.crouched, sideSpeed,
      unsteady: 1 + effort * config.breath.unsteady, amount: this.settings.headBob,
    });
    // Tired lungs lift the shoulders, and the view with them.
    const heave = (breath.chest - 0.5) * (0.12 + effort) * this.settings.headBob;

    camera.position.set(x + bob.side * cos, this.groundY + body.eyes + bob.up + heave * config.breath.heave, z - bob.side * sin);
    const knock = this.#swingBack(dt);
    camera.rotation.set(this.pitch + degrees(bob.pitch + heave * config.breath.heavePitch + knock.pitch), this.yaw + degrees(bob.yaw), degrees(bob.roll + knock.roll));
    this.#widen(dt);
    this.#announce();
  }

  // Running opens the view up a little. Listening to somebody closes it.
  #widen(dt) {
    const { body, camera, config } = this;
    const { fieldOfView, sprintFieldOfView } = config.look;
    const rush = clamp((body.speed - config.speed.walk) / (config.speed.sprint - config.speed.walk), 0, 1);
    const fov = fieldOfView + (sprintFieldOfView - fieldOfView) * rush - config.look.listening * (this.#listens ? 1 : 0);
    if (Math.abs(fov - camera.fov) <= 0.01) return;
    camera.fov = damp(camera.fov, fov, this.#listens || this.#listened > 0 ? 2.2 : 6, dt);
    this.#listened -= dt;
    camera.updateProjectionMatrix();
  }

  #announce() {
    const { body, breath, camera, stamina, state } = this;
    const { x, z } = body.position;
    const { effort } = stamina;
    Object.assign(state.position, { x, y: this.groundY, z });
    Object.assign(state.eye, { x: camera.position.x, y: camera.position.y, z: camera.position.z });
    Object.assign(state.velocity, body.velocity);
    Object.assign(state, {
      yaw: this.yaw, pitch: this.pitch, speed: body.speed, gait: body.gait, stance: body.stance,
      surface: this.world.terrain.surfaceAt(x, z), indoors: this.world.cabin?.contains(x, z) ?? false, brush: body.brush, noise: this.#noise(),
      stamina: stamina.level, effort, exhausted: stamina.exhausted, stride: body.stride, chest: breath.chest,
    });
    this.bus.emit('player:moved', state);
  }
}
