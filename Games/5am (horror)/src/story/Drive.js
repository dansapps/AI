// Drive.js
// @version 0.9.0
// The way out and who gets there first: the truck along its road, and the mimic
// behind it. Pure numbers, tested alone.

import { clamp, smoothstep } from '../core/math.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// A smooth line through [x, z] points that knows how far along each spot is.
export class Way {
  constructor(points, step = 0.4) {
    const line = [];
    for (let i = 0; i < points.length - 1; i++) {
      const [a, b, c, d] = [points[i - 1] ?? points[i], points[i], points[i + 1], points[i + 2] ?? points[i + 1]];
      const parts = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
      for (let k = 0; k < parts; k++) {
        const t = k / parts;
        const at = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
        line.push({ x: at(0), z: at(1), s: 0 });
      }
    }
    line.push({ x: points.at(-1)[0], z: points.at(-1)[1], s: 0 });
    for (let i = 1; i < line.length; i++) line[i].s = line[i - 1].s + flat(line[i], line[i - 1]);
    this.line = line;
    this.length = line.at(-1).s;
  }

  // The spot after s metres. heading 0 looks along +z.
  at(s) {
    const { line } = this;
    const want = clamp(s, 0, this.length);
    let i = line.findIndex((p) => p.s > want);
    if (i < 1) i = i < 0 ? line.length - 1 : 1;
    const spot = (k) => line[clamp(k, 0, line.length - 1)];
    const [a, b] = [spot(i - 1), spot(i)];
    const t = (want - a.s) / (b.s - a.s || 1);
    // Look from a bit behind to a bit ahead, so it turns smoothly.
    const [back, ahead] = [spot(i - 4), spot(i + 3)];
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, heading: Math.atan2(ahead.x - back.x, ahead.z - back.z) };
  }

  // How far along it a spot lies.
  nearest(spot) {
    return this.line.reduce((best, p) => (flat(p, spot) < flat(best, spot) ? p : best)).s;
  }
}

// How the truck gathers speed. first: in the gear it pulls away in, it hangs back a little.
export class Drive {
  travelled = 0;
  speed = 0;

  constructor(config) {
    this.config = config;
  }

  step(dt, gas) {
    const { gas: pull, top, roll } = this.config;
    if (gas) this.speed += pull * (1 - this.speed / top) * dt;
    else this.speed = Math.max(0, this.speed - roll * (0.4 + this.speed * 0.3) * dt);
    this.travelled += this.speed * dt;
    return this.speed;
  }

  // For the engine's sound: it climbs through each gear and drops into the next.
  get revs() {
    const { top } = this.config;
    const share = this.speed / top;
    const gear = share < 0.36 ? [0, 0.36] : share < 0.7 ? [0.3, 0.7] : [0.62, 1.1];
    return clamp((share - gear[0]) / (gear[1] - gear[0]), 0, 1);
  }
}

// The mimic runs the same way behind it. gap: metres to the tailgate.
export class Chase {
  #time = 0;
  #lunge = null; // { from, time } once it throws itself at the truck

  speed = 0;
  end = null; // "caught" or "struck"

  constructor(config) {
    this.config = config;
    this.gap = config.behind;
  }

  // Returns how many metres it ran. last: the truck is almost away, now or never.
  step(dt, truckSpeed, last) {
    const { waits, top, gain, reach, seconds, hurry, near, closing } = this.config;
    if (this.end) return 0;
    this.#time += dt;
    if (last && !this.#lunge) this.#lunge = { from: this.gap, time: 0 };
    const before = this.gap;
    if (this.#lunge) {
      this.#lunge.time += dt;
      this.gap = this.#lunge.from * (1 - smoothstep(0, 1, this.#lunge.time / seconds));
      if (this.#lunge.time >= seconds) this.end = 'struck';
    } else {
      // Far behind, it runs harder. Close up, it has to reach as well as run.
      const pace = this.gap > near ? top + (this.gap - near) * hurry : Math.min(top, truckSpeed + closing);
      if (this.#time > waits) this.speed += (pace - this.speed) * Math.min(1, gain * dt);
      this.gap += (truckSpeed - this.speed) * dt;
      if (this.gap <= reach) this.end = 'caught';
    }
    const ran = Math.max(0, truckSpeed * dt - (this.gap - before));
    if (this.#lunge && dt) this.speed = ran / dt;
    return ran;
  }
}
