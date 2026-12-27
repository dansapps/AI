// Locomotion.js
// @version 0.2.0
// How the body moves: speeds, weight, slopes, crouching and bumping into things.
// Pure numbers with no drawing, so it can be tested on its own.

import { clamp, damp, smoothstep } from '../core/math.js';

const LONGEST_MOVE = 0.12; // split fast moves so nothing is stepped through

export class Locomotion {
  position = { x: 0, z: 0 };
  velocity = { x: 0, z: 0 };
  stance = 'stand';
  gait = 'still';
  crouched = 0; // 0 standing, 1 crouched, in between while moving
  stride = 0; // counts steps; a foot lands on every whole number
  brush = 0;
  climb = 0; // how steeply uphill the player is going, 0 on the flat
  wantsCrouch = false;

  constructor(config) {
    this.config = config;
  }

  get speed() {
    return Math.hypot(this.velocity.x, this.velocity.z);
  }

  get height() {
    const { standHeight, crouchHeight } = this.config.body;
    return this.stance === 'crouch' ? crouchHeight : standHeight;
  }

  get eyes() {
    const { standEyes, crouchEyes } = this.config.body;
    return standEyes + (crouchEyes - standEyes) * smoothstep(0, 1, this.crouched);
  }

  // intent: { x, z, yaw, sprint, limit }  x and z from -1 to 1, z is forward
  // ground: { terrain, colliders }
  // Returns the number of steps taken during dt.
  step(dt, intent, { terrain, colliders }) {
    const { body, speed, inertia, steps } = this.config;

    // Sprinting only works forwards, and stands you up first if there is room.
    const moving = intent.x !== 0 || intent.z !== 0;
    const wantsSprint = intent.sprint && intent.z > 0;
    if (wantsSprint) this.wantsCrouch = false;
    if (this.wantsCrouch) this.stance = 'crouch';
    else if (this.stance === 'crouch' && colliders.fits(this.position.x, this.position.z, body.radius, body.standHeight)) this.stance = 'stand';
    this.crouched = clamp(this.crouched + (this.stance === 'crouch' ? dt : -dt) / body.stanceTime, 0, 1);

    const sprinting = wantsSprint && this.stance === 'stand' && this.crouched < 0.5;
    const gait = !moving ? 'still' : this.stance === 'crouch' ? 'crouch' : sprinting ? 'sprint' : 'walk';

    // Where the player wants to go, in world directions.
    const length = Math.hypot(intent.x, intent.z) || 1;
    const right = intent.x / length;
    const ahead = intent.z / length;
    const sin = Math.sin(intent.yaw);
    const cos = Math.cos(intent.yaw);
    const goal = { x: right * cos - ahead * sin, z: -right * sin - ahead * cos };

    let top = 0;
    this.climb = 0;
    if (gait !== 'still') {
      top = speed[gait];
      top *= ahead < -0.1 ? speed.backward : 1 - (1 - speed.sideways) * Math.abs(right);
      const slope = terrain.slopeAt(this.position.x, this.position.z);
      const climb = slope.x * goal.x + slope.z * goal.z;
      this.climb = Math.max(0, climb);
      top *= clamp(1 - Math.max(0, climb) * speed.uphillPenalty + Math.max(0, -climb) * 0.12, 0.35, 1.08);
      top *= 1 - this.brush * (1 - speed.brushPenalty);
      top *= intent.limit ?? 1;
    }

    // Weight: speed builds up and dies away instead of switching on and off.
    const now = this.speed;
    const response = gait === 'still'
      ? (now > speed.walk * 1.25 ? inertia.sprintStopResponse : inertia.stopResponse)
      : gait === 'sprint' && now < top ? inertia.sprintResponse
        : gait === 'crouch' ? inertia.crouchResponse : inertia.walkResponse;
    this.velocity.x = damp(this.velocity.x, goal.x * top, response, dt);
    this.velocity.z = damp(this.velocity.z, goal.z * top, response, dt);
    if (gait === 'still' && this.speed < 0.02) this.velocity.x = this.velocity.z = 0;

    // Move, sliding along whatever is in the way.
    const before = { ...this.position };
    const pieces = Math.max(1, Math.ceil((this.speed * dt) / LONGEST_MOVE));
    for (let i = 0; i < pieces; i++) {
      const hit = colliders.resolve(
        this.position.x + (this.velocity.x * dt) / pieces,
        this.position.z + (this.velocity.z * dt) / pieces,
        body.radius, this.height,
      );
      this.position.x = hit.x;
      this.position.z = hit.z;
      if (hit.push) {
        const into = Math.min(0, this.velocity.x * hit.push.x + this.velocity.z * hit.push.z);
        this.velocity.x -= hit.push.x * into;
        this.velocity.z -= hit.push.z * into;
      }
    }
    this.brush = damp(this.brush, colliders.brushAt(this.position.x, this.position.z, body.radius), 10, dt);

    // Steps come from ground really covered, so walking into a tree is silent.
    const covered = Math.hypot(this.position.x - before.x, this.position.z - before.z);
    this.gait = covered / dt > 0.12 ? (gait === 'still' ? (now > speed.walk * 1.25 ? 'sprint' : 'walk') : gait) : 'still';
    const pace = clamp((this.speed - speed.walk) / (speed.sprint - speed.walk), 0, 1);
    const stepLength = this.stance === 'crouch' ? steps.crouchLength : steps.walkLength + (steps.sprintLength - steps.walkLength) * pace;
    const was = this.stride;
    this.stride += covered / stepLength;
    return Math.floor(this.stride) - Math.floor(was);
  }
}
