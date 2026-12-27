// Building.js
// @version 0.9.0
// What the small buildings in the forest have in common: plank walls with holes
// in them, corrugated roofs, and turning what is planned in a building's own
// metres into what the rest of the game asks for. The cabin, which is built of
// logs, does all this by itself in Cabin.js.

import * as THREE from 'three';
import { between } from './Cabin.js';

const GREY = [0.4, 0.4, 0.39];
const BROWN = [0.5, 0.4, 0.3];

// Upright planks, grey outdoors and brown inside. The wall stands in the plane
// z = 0 of the current place, outdoors at +z, and runs along x.
// holes: [{ from, to, low, high }]. high can be a function of x, for gables.
export function plankWall(kit, { from, to, low = 0, high, holes = [], wide = 0.17, thick = 0.024, outside = GREY, inside = BROWN, missing = 0 }) {
  const { random } = kit;
  const out = new THREE.Vector3();
  // Evenly spread, but sawn along the sides of every hole, so no gap is left beside it.
  const cuts = holes.flatMap((h) => [h.from, h.to]).filter((x) => x > from && x < to);
  const count = Math.round((to - from) / wide);
  const even = Array.from({ length: count + 1 }, (_, i) => from + (i * (to - from)) / count);
  const edges = [...even.filter((x, i) => i === 0 || i === count || !cuts.some((cut) => Math.abs(cut - x) < 0.04)), ...cuts].sort((a, b) => a - b);
  const top = typeof high === 'function' ? high : () => high;
  // The kit hands over directions in the building's metres, so find out which way is outdoors there.
  kit.direction([0, 0, 1], out);
  const tint = (n, p) => (n.dot(out) > 0.3 ? outside.map((v) => v * (p.y < 0.25 ? 0.7 : 1)) : inside);
  for (let i = 0; i < edges.length - 1; i++) {
    if (missing && random.chance(missing)) continue;
    const w = edges[i + 1] - edges[i];
    const x = edges[i] + w / 2;
    const here = holes.filter((h) => h.from < x + w / 2 - 0.01 && h.to > x - w / 2 + 0.01).map((h) => ({ from: h.low, to: h.high }));
    const end = Math.min(top(x - w / 2), top(x + w / 2));
    for (const [a, b] of between(low - random.range(0, 0.03), end, here)) {
      kit.board('boards', [w - 0.003, b - a, thick], [x, (a + b) / 2, thick / 2 + random.range(-0.002, 0.002)], { tint, edge: 0.003, spread: 0.16, grain: 'y' });
    }
  }
}

// A sheet of corrugated iron, `wide` along x and `long` along z, lying in the
// plane y = 0 of the current place with its middle at 0,0,0.
export function corrugated(kit, wide, long, { tint = [0.15, 0.155, 0.155], material = 'rusty', wave = 0.085, deep = 0.011 } = {}) {
  const waves = Math.round(wide / wave);
  const bent = kit.random.range(0, 6);
  kit.sheet(material, [wide, long], [waves * 4, 3], (u, v) => [
    (u - 0.5) * wide,
    Math.cos(u * waves * Math.PI * 2) * deep + Math.sin(v * 3 + u * 5 + bent) * 0.006,
    (v - 0.5) * long,
  ], [0, 0, 0], { tint, spread: 0.1 });
}

// Makes the footprints solid. solids: [{ x0, x1, z0, z1, top, gap, id }] with
// heights from the floor. Returns those with an id, by id.
export function makeSolid(colliders, { frame, floor }, solids) {
  const known = {};
  for (const { x0, x1, z0, z1, top, gap = 0, id } of solids) {
    const at = frame.toWorld((x0 + x1) / 2, (z0 + z1) / 2);
    const box = colliders.addBox({ ...at, halfX: (x1 - x0) / 2, halfZ: (z1 - z0) / 2, angle: frame.angle, base: floor, top, gap });
    if (id) known[id] = box;
  }
  return known;
}

// Places to hide, planned like HIDING in Cabin.js, in world positions.
// solid and leaves: what belongs to each spot, by its id.
export function placeSpots({ frame, floor }, spots, solid, leaves) {
  const place = ({ x, z, ...rest }) => ({ ...frame.toWorld(x, z), ...rest });
  return spots.map(({ target, front, inside, stand, ...spot }) => ({
    ...spot,
    ...(stand && { stand: place(stand) }),
    position: { ...frame.toWorld(target.x, target.z), y: floor + target.y },
    target: { ...place(target), y: floor + target.y, angle: frame.angle },
    front: { ...place(front), y: front.y === undefined ? null : floor + front.y },
    inside: { ...place(inside), y: floor + inside.y, yaw: inside.yaw + frame.turn },
    solid: solid[spot.id],
    leaves: leaves[spot.id] ?? [],
  }));
}

// A dark room, see places.js. half: half its length and depth inside.
// holes: [{ kind, wall, from, to, low, high }], where along the wall and how high.
export function makeRoom({ frame, floor }, { half: [halfX, halfZ], height, wall, holes }) {
  const openings = holes.map(({ kind, wall: side, from, to, low, high }) => {
    const along = (from + to) / 2;
    const bottom = Math.max(0, low);
    const [at, inward] = {
      front: [[along, halfZ], [0, -1]], back: [[along, -halfZ], [0, 1]],
      right: [[halfX, along], [-1, 0]], left: [[-halfX, along], [1, 0]],
    }[side];
    return { kind, width: to - from, low: bottom, high, at: [at[0], (bottom + high) / 2, at[1]], inward: [inward[0], 0, inward[1]], area: (to - from) * (high - bottom) };
  });
  return {
    indoors: { frame, floor, half: [halfX + wall, height, halfZ + wall], openings },
    contains: (x, z) => {
      const at = frame.toLocal(x, z);
      return Math.abs(at.x) < halfX && Math.abs(at.z) < halfZ;
    },
    openings: openings.map(({ kind, at, inward, width, low, high }) => {
      const out = frame.toWorld(at[0] - inward[0] * 1.1, at[2] - inward[2] * 1.1);
      return { kind, ...frame.toWorld(at[0], at[2]), outX: out.x, outZ: out.z, width, low: floor + low, high: floor + high };
    }),
  };
}
