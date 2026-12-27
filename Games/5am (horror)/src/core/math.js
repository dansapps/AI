// math.js
// @version 0.4.0
// Small number helpers shared by every system.

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const degrees = (d) => (d * Math.PI) / 180;

export function smoothstep(from, to, v) {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}

// Eases `from` towards `to`. The result is the same at 30 or 144 frames a second.
export const damp = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt);

// Repeatable random numbers, so the forest grows the same way every time.
export function createRandom(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (lo, hi) => lo + (hi - lo) * next(),
    int: (n) => Math.floor(next() * n),
    pick: (list) => list[Math.floor(next() * list.length)],
    sign: () => (next() < 0.5 ? -1 : 1),
    chance: (p) => next() < p,
  };
}

// Smooth 2D noise from -1 to 1.
export function createNoise(seed) {
  const random = createRandom(seed);
  const grads = new Float32Array(512);
  for (let i = 0; i < 256; i++) {
    const a = random.next() * Math.PI * 2;
    grads[i * 2] = Math.cos(a);
    grads[i * 2 + 1] = Math.sin(a);
  }
  const order = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = random.int(i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const corner = (ix, iy, fx, fy) => {
    const g = order[(order[ix & 255] + iy) & 255] * 2;
    return grads[g] * fx + grads[g + 1] * fy;
  };
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const noise = (x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const u = fade(fx);
    const v = fade(fy);
    return 1.42 * lerp(
      lerp(corner(ix, iy, fx, fy), corner(ix + 1, iy, fx - 1, fy), u),
      lerp(corner(ix, iy + 1, fx, fy - 1), corner(ix + 1, iy + 1, fx - 1, fy - 1), u),
      v,
    );
  };
  noise.fbm = (x, y, octaves = 4) => {
    let sum = 0;
    let amp = 0.5;
    for (let o = 0; o < octaves; o++) {
      sum += amp * noise(x, y);
      x = x * 2.03 + 17.1;
      y = y * 2.03 - 9.7;
      amp *= 0.5;
    }
    return sum;
  };
  return noise;
}

// A place with a direction. Turns its own x and z into world x and z, and back,
// so a building can be planned square and then set down at any angle.
export function createFrame({ x, z, turn = 0 }) {
  const angle = degrees(turn);
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  return {
    x, z, turn, angle,
    toWorld: (lx, lz) => ({ x: x + lx * cos + lz * sin, z: z - lx * sin + lz * cos }),
    toLocal: (wx, wz) => ({ x: (wx - x) * cos - (wz - z) * sin, z: (wx - x) * sin + (wz - z) * cos }),
  };
}
