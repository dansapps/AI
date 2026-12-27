// aim.js
// @version 0.5.0
// Where the player's view meets a thing. Small things get a little help: you
// only have to look at them roughly, not exactly.

const HELP = 0.035; // how much bigger a thing counts for each metre it is away

// Metres to the point nearest to a ball around `at`, or null when the view passes it by.
export function meetsBall(eye, look, at, radius) {
  const [x, y, z] = [at.x - eye.x, at.y - eye.y, at.z - eye.z];
  const along = x * look.x + y * look.y + z * look.z;
  if (along <= 0) return null;
  const off = Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along));
  return off <= radius + along * HELP ? along : null;
}

// box: { x, y, z, halfX, halfY, halfZ, angle } around its middle, turned about
// the upright axis. Metres to where the view goes in, or null.
export function meetsBox(eye, look, { x, y, z, halfX, halfY, halfZ, angle = 0 }) {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const turned = (dx, dz) => [dx * cos - dz * sin, dx * sin + dz * cos];
  const [px, pz] = turned(eye.x - x, eye.z - z);
  const [dx, dz] = turned(look.x, look.z);
  let near = 0;
  let far = Infinity;
  for (const [p, d, half] of [[px, dx, halfX], [eye.y - y, look.y, halfY], [pz, dz, halfZ]]) {
    if (Math.abs(d) < 1e-9) {
      if (Math.abs(p) > half) return null;
      continue;
    }
    const [a, b] = [(-half - p) / d, (half - p) / d];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far ? near : null;
}

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
