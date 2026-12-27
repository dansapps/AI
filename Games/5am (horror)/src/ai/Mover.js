// Mover.js
// @version 0.10.0
// Carries the mimic along a path with weight: it speeds up, brakes, slows for
// corners and turns its body. It only ever walks where PathFinder found room, so
// it needs no collisions of its own. When a tree has moved into its way, it looks
// for another.
// Pure numbers with no drawing, so it can be tested on its own.

import { clamp, damp, degrees, lerp } from '../core/math.js';

const LOOK_AHEAD = 0.9;

export const yawTo = (from, to) => Math.atan2(from.x - to.x, from.z - to.z);
export const turnBetween = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export class Mover {
  position = { x: 0, z: 0 };
  yaw = 0;
  speed = 0;
  stride = 0;
  body = 'hiker';
  hold = false; // frozen on the spot, mid-step
  least = 0; // it goes no slower than this, whatever it is up to

  #path = [];
  #top = 0;
  #facing = null;
  #checked = 0; // the last change of the forest its path was checked against

  constructor(config, finder) {
    this.config = config;
    this.finder = finder;
  }

  place(x, z, yaw = this.yaw) {
    Object.assign(this.position, { x, z });
    this.yaw = yaw;
    this.stop();
    this.speed = 0;
  }

  // Heads for a point. Returns false if there is no way there.
  goTo(point, speed) {
    const path = this.finder.find(this.position, point, this.body);
    if (!path) return false;
    this.#path = path;
    this.#top = speed;
    this.#facing = null;
    return true;
  }

  set pace(speed) {
    this.#top = speed;
  }

  stop() {
    this.#path = [];
  }

  // Turns to a heading once it stands still.
  face(yaw) {
    this.#facing = yaw;
  }

  get moving() {
    return this.#path.length > 0;
  }

  get path() {
    return this.#path;
  }

  get goal() {
    return this.#path.at(-1) ?? null;
  }

  // After something solid moved: a new way when the old one is blocked, and a
  // step aside when it is standing right where a tree is now.
  #check() {
    const { finder, body, position } = this;
    this.#checked = finder.changes;
    const blocked = this.#path.length
      ? this.#path.some((point, i) => !finder.clear(i ? this.#path[i - 1] : position, point, body))
      : !finder.canStand(position.x, position.z, body);
    if (!blocked) return;
    const facing = this.#facing;
    if (!this.goTo(this.goal ?? position, this.#path.length ? this.#top : this.config.speed.patrol)) this.stop();
    this.#facing = facing;
  }

  // Returns the number of steps taken during dt. brush: 0 to 1, branches it pushes through.
  update(dt, brush = 0) {
    if (this.hold) {
      this.speed = 0;
      return 0;
    }
    if (this.#checked !== this.finder.changes) this.#check();
    const { move, body } = this.config;
    const { position } = this;
    let top = 0;
    let heading = this.#facing;
    if (this.#path.length) {
      heading = yawTo(position, this.#path[0]);
      const [next, after] = this.#path;
      let corner = 1;
      if (after) {
        // Slow down before a sharp corner, not only in it.
        const bend = Math.abs(turnBetween(heading, yawTo(next, after))) / Math.PI;
        const close = clamp(1 - Math.hypot(next.x - position.x, next.z - position.z) / (LOOK_AHEAD + this.speed * 0.4), 0, 1);
        corner = 1 - bend * close * (1 - move.cornerSlow);
      }
      const off = Math.abs(turnBetween(this.yaw, heading)) / Math.PI;
      // Something this big has to shoulder its way through narrow gaps, but no brush holds it up in one.
      let pace = lerp(1, move.brushSlow, brush);
      if (this.body === 'true') pace *= lerp(move.squeeze.slow, 1, clamp(this.finder.spare(position.x, position.z, 'true') / move.squeeze.room, 0, 1));
      top = Math.max(this.#top, this.least) * corner * lerp(1, 0.3, off) * Math.max(pace, move.slowest);
    }
    this.speed = damp(this.speed, top, top > this.speed ? move.gain[this.body] : move.brake, dt);
    if (!top && this.speed < 0.05) this.speed = 0;

    let left = this.speed * dt;
    const covered = left;
    let walked = 0;
    while (left > 0 && this.#path.length) {
      const next = this.#path[0];
      const away = Math.hypot(next.x - position.x, next.z - position.z);
      if (away <= left) {
        Object.assign(position, { x: next.x, z: next.z });
        this.#path.shift();
        left -= away;
        walked += away;
      } else {
        position.x += ((next.x - position.x) / away) * left;
        position.z += ((next.z - position.z) / away) * left;
        walked += left;
        left = 0;
      }
    }
    if (covered && !this.#path.length) this.speed = Math.min(this.speed, walked / dt);

    if (heading !== null) {
      const most = degrees(move.turn[this.body]) * dt;
      const turn = turnBetween(this.yaw, heading);
      this.yaw += clamp(turn * Math.min(1, dt * 9), -most, most);
    }

    const [short, long] = body[this.body].step;
    const length = this.body === 'true' ? lerp(short, long, clamp((this.speed - 2.2) / 3.8, 0, 1)) : lerp(short, long, clamp((this.speed - 1.2) / 2, 0, 1));
    const was = this.stride;
    this.stride += walked / length;
    return Math.floor(this.stride) - Math.floor(was);
  }
}
