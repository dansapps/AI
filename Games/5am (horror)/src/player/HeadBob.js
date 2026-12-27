// HeadBob.js
// @version 0.2.0
// Turns steps into camera movement: the rise and fall of each stride, a shift
// onto the standing leg, and a small jolt when a foot lands.

import { clamp, damp, lerp } from '../core/math.js';

const PARTS = ['rise', 'sway', 'roll', 'nod'];

export class HeadBob {
  #now = { rise: 0, sway: 0, roll: 0, nod: 0 };
  #drop = 0;
  #dropSpeed = 0;
  #lean = 0;
  #time = 0;

  constructor(config, walkSpeed, sprintSpeed) {
    this.config = config;
    this.walkSpeed = walkSpeed;
    this.sprintSpeed = sprintSpeed;
  }

  land(gait, strength = 1) {
    const jolt = this.config[gait === 'still' ? 'walk' : gait]?.jolt ?? 0;
    this.#dropSpeed -= jolt * strength;
  }

  // Returns offsets in metres (side, up) and degrees (roll, pitch, yaw).
  update(dt, { stride, speed, crouched, sideSpeed, unsteady = 1, amount = 1 }) {
    this.#time += dt;
    const pace = clamp((speed - this.walkSpeed) / (this.sprintSpeed - this.walkSpeed), 0, 1);
    const moving = clamp(speed / (crouched > 0.5 ? this.walkSpeed * 0.4 : this.walkSpeed * 0.85), 0, 1);
    for (const part of PARTS) {
      const standing = lerp(this.config.walk[part], this.config.sprint[part], pace);
      const goal = lerp(standing, this.config.crouch[part], crouched) * moving;
      this.#now[part] = damp(this.#now[part], goal, 7, dt);
    }

    // A foot lands on every whole stride. The head is lowest just after that,
    // drops quickly and climbs back slowly, which is what makes it feel heavy.
    const turn = stride * Math.PI * 2 - 0.7;
    const wave = -Math.cos(turn + 0.42 * Math.sin(turn));
    const side = Math.cos(stride * Math.PI);

    // The jolt is a damped spring, so it settles in a fraction of a second.
    this.#dropSpeed += (-this.#drop * 260 - this.#dropSpeed * 21) * dt;
    this.#drop += this.#dropSpeed * dt;

    this.#lean = damp(this.#lean, -sideSpeed * this.config.leanIntoTurns * 0.45, 5, dt);
    const drift = this.config.idleDrift * (1 - moving * 0.6) * unsteady;
    const t = this.#time;
    return {
      side: side * this.#now.sway * amount,
      up: (wave * this.#now.rise * 0.5 + this.#drop) * amount,
      roll: (-side * this.#now.roll + this.#lean) * amount,
      pitch: (wave * this.#now.nod * 0.5 + this.#drop * 14 + Math.sin(t * 0.9) * drift + Math.sin(t * 1.7 + 1) * drift * 0.4) * amount,
      yaw: (Math.sin(t * 0.53 + 2) * drift + side * this.#now.nod * 0.35) * amount,
    };
  }
}
