// Door.js
// @version 0.4.0
// How a hinged door turns: eased along by a hand, thrown so that it swings on
// its own, or shoved by somebody walking into it. Pure numbers, so it can be
// tested alone. Angles are in degrees, 0 is shut.

import { clamp, damp } from '../core/math.js';

const STILL = 1.5; // degrees a second; slower than this it has stopped

export class Door {
  angle = 0;
  speed = 0; // degrees a second, above 0 when it opens
  manner = 'ease'; // or "throw" or "shove"
  moving = false;
  #way = 0; // the direction it was last announced to move in
  #guided = null; // for this frame only: the speed a hand or a body gives it
  #push = 0; // which way it is being thrown, for the moment the push lasts
  #settling = false; // hit the end of its swing, and is only bouncing back a little

  constructor(config) {
    this.config = config;
  }

  get open() {
    return this.angle / this.config.widest;
  }

  // Puts it at an angle at once, standing still.
  set(angle) {
    this.angle = angle;
    this.speed = this.#push = 0;
    this.moving = this.#settling = false;
    this.#guided = null;
  }

  // Call every frame while a hand guides it. way: 1 to open, -1 to shut.
  ease(way, dt, slowly = false) {
    const { speed, slowly: slow, grip } = this.config.ease;
    this.#guide('ease', damp(this.speed, way * (slowly ? slow : speed), grip, dt));
  }

  // Call every frame while somebody walks into it: makes way up to that angle.
  shove(angle, dt) {
    const most = this.config.shove.speed;
    this.#guide('shove', clamp((angle - this.angle) / dt, -most, most));
  }

  #guide(manner, speed) {
    this.#begin(manner);
    this.#push = 0;
    this.#guided = speed;
  }

  // Once: one hard push. After that it swings on its own.
  throw(way) {
    this.#begin('throw');
    this.#push = way;
  }

  #begin(manner) {
    if (manner !== this.manner) this.moving = false; // so that it is announced again
    this.manner = manner;
    this.#settling = false;
  }

  // room(angle) says whether the leaf can turn to an angle: "free", "shove" when
  // it has to push somebody aside, or "blocked". Returns what happened, in
  // order: { type: "started" | "moved" | "stopped", ... }.
  update(dt, room = () => 'free') {
    const { swing, widest } = this.config;
    const guided = this.#guided !== null;
    this.speed = guided ? this.#guided : this.#coast(dt);
    this.#guided = null;

    const happened = [];
    if (Math.abs(this.speed) < STILL && !guided && !this.#push) {
      this.speed = 0;
      if (this.moving) happened.push(this.#stop('let go'));
      return happened;
    }

    const way = Math.sign(this.speed);
    const turn = () => clamp(this.angle + this.speed * dt, 0, widest);
    let next = turn();
    if (next !== this.angle) {
      let space = room(next);
      if (space === 'shove' && Math.abs(this.speed) > swing.shoving) { // moving a person takes strength
        this.speed = way * swing.shoving;
        this.#push = 0;
        next = turn();
        space = room(next);
      }
      if (space === 'blocked') {
        if (this.moving) happened.push(this.#stop('blocked'));
        this.speed = this.#push = 0;
        return happened;
      }
      if ((!this.moving || way !== this.#way) && !this.#settling) {
        this.moving = true;
        this.#way = way;
        happened.push({ type: 'started', manner: this.manner, opening: way > 0, open: this.open });
      }
      this.angle = next;
      happened.push({ type: 'moved', manner: this.manner, open: this.open, speed: this.speed });
    }

    const ended = way > 0 ? next >= widest : next <= 0;
    if (ended) {
      if (this.moving) happened.push(this.#stop(way > 0 ? 'open' : 'shut'));
      this.#push = 0;
      this.#settling = true;
      this.speed = way > 0 && this.manner === 'throw' ? -this.speed * swing.bounce : 0; // a latch holds, a wall does not
    }
    return happened;
  }

  // The speed it keeps when nobody guides it.
  #coast(dt) {
    const { ease, swing } = this.config;
    if (this.manner !== 'throw') return damp(this.speed, 0, ease.stop, dt);
    if (!this.#push) return damp(this.speed, 0, this.#settling ? swing.settle : swing.drag, dt);
    const speed = this.speed + this.#push * swing.push * dt;
    if (speed * this.#push < swing.speed) return speed;
    const way = this.#push;
    this.#push = 0;
    return way * swing.speed;
  }

  #stop(reason) {
    this.moving = false;
    return { type: 'stopped', reason, force: clamp(Math.abs(this.speed) / this.config.swing.speed, 0, 1), manner: this.manner, open: this.open };
  }
}
