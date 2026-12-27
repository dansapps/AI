// Cabin.js
// @version 0.9.0
// The cabin: log walls, roof, porch, chimney, windows and the door leaf, plus
// everything solid about it. Furniture.js fills the room.
//
// All measurements here are the cabin's own: x runs along its length, z towards
// the porch, y up from the floor, with 0,0,0 in the middle of the floor.
// world.json says where in the forest it stands and which way it faces.

import * as THREE from 'three';
import { loadTexture } from '../core/assets.js';
import { moving } from '../core/layers.js';
import { createFrame, createRandom, lerp } from '../core/math.js';
import { Carpentry } from './Carpentry.js';
import { DRAWER, drawer, furnish, WARDROBE_DOORS, wardrobeDoor } from './Furniture.js';
import { cutWoodTexture } from './Plants.js';
import { MOSS } from './Moss.js';

const HALF_X = 3.5; // inside faces of the walls
const HALF_Z = 2.8;
const CEILING = 2.42;
const LOG = 0.1325; // radius of a wall log
const COURSE = 0.235; // height gained by each row of logs
const WALL_X = HALF_X + LOG; // middle of the wall
const WALL_Z = HALF_Z + LOG;
const CORNER = 0.24; // how far the logs stick out past a corner
const RIDGE = 4.14;
const SLOPE = 0.51; // roof height lost for each metre away from the ridge
const EAVES = 3.38; // where the main roof ends, front and back
const GABLE = 4.05; // and at the sides

export const PORCH = { x0: 0.05, x1: 3.75, z0: HALF_Z + LOG * 2, z1: 4.95, y: -0.02 };
export const STEPS = { x0: 0.85, x1: 2.05, z0: PORCH.z1, z1: 5.7 };

// Holes in the walls: where they are along the wall, and from what height to what height.
const DOOR = { wall: 'front', from: 0.85, to: 1.95, low: -0.16, high: 2.1675, frame: 0.05 };
const WINDOWS = [
  { wall: 'front', from: -2.95, to: -1.75, low: 0.9925, high: 1.9325 },
  { wall: 'back', from: -0.45, to: 0.75, low: 0.9925, high: 1.9325 },
  { wall: 'right', from: -0.95, to: 0.15, low: 0.875, high: 1.815 },
];

// Logs are honey-brown indoors and grey where the weather gets at them.
const INSIDE = [0.92, 0.8, 0.66];
const OUTSIDE = [0.5, 0.52, 0.53];
const weathered = (axis, side) => (n, p) => {
  const t = Math.min(1, Math.max(0, n[axis] * side * 1.4 + 0.5));
  const damp = p.y < 0.1 ? 0.72 : 1; // splashed by rain near the ground
  return INSIDE.map((v, i) => lerp(v, OUTSIDE[i] * damp, t));
};

export function cabinPad(config) {
  const frame = createFrame(config);
  return { frame, x0: -4.7, x1: 4.5, z0: -3.6, z1: 6.6, blend: 6 };
}

export async function cabinMaterials(atmosphere, random) {
  const names = ['wood', 'logs', 'stone', 'cloth', 'bark-old'];
  const [colours, normals, rug] = await Promise.all([
    Promise.all(names.map((n) => loadTexture(n))),
    Promise.all(names.map((n) => loadTexture(`${n}-normal`, { srgb: false }))),
    loadTexture('rug', { repeat: false }),
  ]);
  const [wood, logs, stone, cloth, bark] = colours;
  const [woodN, logsN, stoneN, clothN, barkN] = normals;
  const make = (name, { bumps = 1, ...options }, extra) => atmosphere.apply(new THREE.MeshStandardMaterial({
    name: `cabin-${name}`, vertexColors: true, roughness: 0.9, metalness: 0, normalScale: new THREE.Vector2(bumps, bumps),
    shadowSide: THREE.DoubleSide, // the outside of a wall must keep the moon out, not its inside
    ...options,
  }), extra);
  return {
    logs: make('logs', { map: logs, normalMap: logsN, bumps: 1.3, roughness: 0.82 }),
    boards: make('boards', { map: wood, normalMap: woodN, roughness: 0.74 }),
    roof: make('roof', { map: wood, normalMap: woodN, roughness: 0.92 }, { fragment: MOSS }),
    bark: make('bark', { map: bark, normalMap: barkN, bumps: 1.4 }),
    ends: make('ends', { map: cutWoodTexture(random), roughness: 0.86 }),
    stone: make('stone', { map: stone, normalMap: stoneN, bumps: 1.4, roughness: 0.93 }),
    plaid: make('plaid', { map: cloth, normalMap: clothN, roughness: 1 }),
    canvas: make('canvas', { normalMap: clothN, bumps: 0.8, roughness: 1 }),
    rug: make('rug', { map: rug, normalMap: clothN, roughness: 1 }),
    iron: make('iron', { metalness: 0.7, roughness: 0.52 }),
    enamel: make('enamel', { roughness: 0.28 }),
    paint: make('paint', { roughness: 0.6 }),
    glass: make('glass', { transparent: true, opacity: 0.16, roughness: 0.08, depthWrite: false, color: '#8fa0a8' }),
  };
}

// How many metres one copy of each picture covers.
export const TILES = { logs: 1.5, boards: 1, roof: 1, bark: 1.9, stone: 1.4, plaid: 0.6, canvas: 0.35, rug: 1, glass: 1 };

// ------------------------------------------------------------------ walls

// Cuts [from, to] into the pieces left between the holes.
export function between(from, to, holes) {
  let pieces = [[from, to]];
  for (const h of holes) {
    pieces = pieces.flatMap(([a, b]) => (h.to <= a || h.from >= b ? [[a, b]] : [[a, h.from], [h.to, b]].filter(([c, d]) => d - c > 0.04)));
  }
  return pieces;
}

function walls(kit) {
  const { random } = kit;
  const holes = [DOOR, ...WINDOWS];
  const sides = [
    { name: 'front', axis: 'z', at: WALL_Z, side: 1, reach: WALL_X, lift: 0 },
    { name: 'back', axis: 'z', at: -WALL_Z, side: -1, reach: WALL_X, lift: 0 },
    { name: 'right', axis: 'x', at: WALL_X, side: 1, reach: WALL_Z, lift: COURSE / 2 },
    { name: 'left', axis: 'x', at: -WALL_X, side: -1, reach: WALL_Z, lift: COURSE / 2 },
  ];
  for (const { name, axis, at, side, reach, lift } of sides) {
    const here = holes.filter((h) => h.wall === name);
    const tint = weathered(axis, side);
    const point = (along, y) => (axis === 'z' ? [along, y, at] : [at, y, along]);
    const upright = (y) => (axis === 'x' && y > CEILING ? (RIDGE - y) / SLOPE - 0.02 : Infinity); // the gable narrows
    for (let k = 0; ; k++) {
      const y = -0.3 + lift + k * COURSE;
      const wide = Math.min(reach + CORNER + random.range(-0.05, 0.05), upright(y + LOG * 0.5));
      if (y > (axis === 'x' ? RIDGE - 0.15 : CEILING + 0.1) || wide < 0.12) break;
      const cuts = here.filter((h) => y + 0.09 > h.low && y - 0.09 < h.high);
      for (const [a, b] of between(-wide, wide, cuts)) {
        kit.log(point(a, y), point(b, y), LOG * random.range(0.985, 1.02), { tint, endTint: 0.62, bend: 0.008, uneven: 0.022, thin: random.range(0.97, 1.02) });
      }
      // Mortar in the joint above this log.
      const joint = y + COURSE / 2;
      const gaps = here.filter((h) => joint + 0.02 > h.low && joint - 0.02 < h.high);
      if (joint < CEILING + 0.05) {
        for (const [a, b] of between(-reach, reach, gaps)) {
          kit.board('stone', axis === 'z' ? [b - a, 0.07, 0.15] : [0.15, 0.07, b - a], point((a + b) / 2, joint), { tint: [0.95, 0.9, 0.82], edge: 0 });
        }
      }
    }
  }
}

// ------------------------------------------------------------------ holes

// Builds in the plane of a wall: u runs along it, w points outdoors.
function inWall(kit, wall, build) {
  const place = {
    front: { at: [0, 0, WALL_Z], turn: 0 },
    back: { at: [0, 0, -WALL_Z], turn: Math.PI },
    right: { at: [WALL_X, 0, 0], turn: Math.PI / 2 },
    left: { at: [-WALL_X, 0, 0], turn: -Math.PI / 2 },
  }[wall];
  // On the back and right walls u runs the other way; mirror it so plans read the same.
  const flip = wall === 'back' || wall === 'right' ? -1 : 1;
  kit.within(place, () => build((u) => u * flip));
}

const FRAME = [0.62, 0.52, 0.42];

function windows(kit) {
  for (const { wall, from, to, low, high } of WINDOWS) {
    inWall(kit, wall, (u) => {
      const deep = LOG * 2 + 0.05;
      const mid = u((from + to) / 2);
      const wide = to - from;
      const t = 0.045;
      const part = (size, at, options) => kit.board('boards', size, at, { tint: FRAME, ...options });
      // Lining of the hole.
      part([wide, t, deep], [mid, high - t / 2, 0]);
      for (const e of [from + t / 2, to - t / 2]) part([t, high - low, deep], [u(e), (low + high) / 2, 0]);
      part([wide + 0.16, 0.04, 0.17], [mid, low + 0.02, -LOG - 0.055], { tint: [0.7, 0.58, 0.46] }); // sill indoors
      part([wide + 0.12, 0.05, 0.16], [mid, low + 0.012, LOG + 0.03], { tint: OUTSIDE, turn: [0.12, 0, 0] });
      // Trim boards, inside and out.
      for (const w of [-LOG - 0.012, LOG + 0.012]) {
        const tint = w > 0 ? OUTSIDE : FRAME;
        for (const e of [from - 0.035, to + 0.035]) part([0.09, high - low + 0.02, 0.024], [u(e), (low + high) / 2, w], { tint });
        part([wide + 0.2, 0.1, 0.026], [mid, high + 0.045, w], { tint });
      }
      // The sash: a frame, two uprights and a crossbar, with glass behind them.
      const w = 0.03;
      const y0 = low + 0.04;
      const y1 = high - t;
      const a = from + t;
      const b = to - t;
      part([b - a, 0.045, 0.034], [mid, y0 + 0.022, w]);
      part([b - a, 0.045, 0.034], [mid, y1 - 0.022, w]);
      for (const e of [a + 0.022, b - 0.022]) part([0.045, y1 - y0, 0.034], [u(e), (y0 + y1) / 2, w]);
      for (const f of [1 / 3, 2 / 3]) part([0.024, y1 - y0, 0.026], [u(a + (b - a) * f), (y0 + y1) / 2, w]);
      part([b - a, 0.024, 0.026], [mid, (y0 + y1) / 2, w]);
      kit.board('glass', [b - a, y1 - y0, 0.004], [mid, (y0 + y1) / 2, w + 0.004], { edge: 0, spread: 0 });
    });
  }
}

function doorway(kit) {
  const { from, to, high, frame } = DOOR;
  inWall(kit, 'front', () => {
    const deep = LOG * 2 + 0.05;
    const mid = (from + to) / 2;
    const top = 2.045;
    kit.board('boards', [to - from, 0.17, deep], [mid, -0.075, 0], { tint: [0.42, 0.36, 0.3] }); // threshold
    for (const e of [from + frame / 2, to - frame / 2]) kit.board('boards', [frame, top + 0.02, deep], [e, top / 2, 0], { tint: FRAME });
    kit.board('boards', [to - from, 0.05, deep], [mid, top + 0.025, 0], { tint: FRAME });
    kit.board('boards', [to - from, high - top - 0.05, deep - 0.05], [mid, (high + top + 0.05) / 2, 0], { tint: [0.5, 0.44, 0.38] });
    // Stops the leaf closes against, so no light gets round it.
    for (const e of [from + frame + 0.012, to - frame - 0.012]) kit.board('boards', [0.024, top, 0.03], [e, top / 2, -LOG + 0.068], { tint: FRAME });
    kit.board('boards', [to - from - frame * 2, 0.024, 0.03], [mid, top - 0.012, -LOG + 0.068], { tint: FRAME });
    for (const w of [-LOG - 0.012, LOG + 0.012]) {
      const tint = w > 0 ? OUTSIDE : FRAME;
      for (const e of [from - 0.04, to + 0.04]) kit.board('boards', [0.1, 2.14, 0.026], [e, 1.06, w], { tint });
      kit.board('boards', [to - from + 0.24, 0.11, 0.028], [mid, 2.155, w], { tint });
    }
  });
}

// The door itself: upright planks held by two crossbars and a brace. Its own
// origin is the hinge, and it reaches along +x with the porch side at +z.
export const LEAF = { width: 0.99, height: 2.01, thick: 0.05, hinge: [DOOR.from + DOOR.frame + 0.005, 0, HALF_Z] };

function doorLeaf(kit) {
  const { width, height, thick } = LEAF;
  const planks = 6;
  const face = (n) => (n.z > 0.3 ? [0.44, 0.4, 0.36] : [0.66, 0.53, 0.4]);
  kit.within({ at: [0, 0.014, 0] }, () => {
    for (let i = 0; i < planks; i++) {
      const w = width / planks;
      kit.board('boards', [w - 0.002, height, thick * 0.62], [w * (i + 0.5), height / 2, thick * 0.69], { tint: face, edge: 0.005, spread: 0.12 });
    }
    // Crossbars and brace, on the side you see from the room.
    for (const y of [0.24, 1.72]) kit.board('boards', [width - 0.1, 0.13, 0.026], [width / 2, y, 0.008], { tint: [0.6, 0.48, 0.36], edge: 0.006 });
    const rise = 1.72 - 0.24 - 0.13;
    const run = width - 0.22;
    kit.board('boards', [Math.hypot(run, rise) - 0.06, 0.12, 0.024], [width / 2, 0.98, 0.009], { turn: [0, 0, Math.atan2(rise, run)], tint: [0.6, 0.48, 0.36], edge: 0.006 });
    // Iron straps with nail heads, on the outside where the leaf hangs.
    const iron = [0.05, 0.048, 0.047];
    for (const y of [0.24, 1.72]) {
      kit.board('iron', [0.6, 0.05, 0.006], [0.3, y, thick + 0.003], { tint: iron, edge: 0.002 });
      for (const x of [0.06, 0.2, 0.36, 0.52]) kit.turned('iron', [[0, 0.006], [0.007, 0.004], [0.009, 0]], [x, y, thick + 0.006], { turn: [Math.PI / 2, 0, 0], tint: iron, sides: 8 });
      kit.log([0.004, y - 0.05, -0.004], [0.004, y + 0.05, -0.004], 0.009, { material: 'iron', ends: null, tint: iron, sides: 8, uneven: 0, bend: 0 }); // hinge pin
    }
    // A bow handle and a latch on each side.
    const grip = width - 0.085;
    for (const [z, out] of [[0, -1], [thick, 1]]) {
      const curve = new THREE.CatmullRomCurve3([[0, 0.085, 0], [0, 0.07, 0.042], [0, 0, 0.056], [0, -0.07, 0.042], [0, -0.085, 0]].map(([x, y, d]) => new THREE.Vector3(x, y, d * out)));
      kit.shape('iron', new THREE.TubeGeometry(curve, 18, 0.0075, 8), [grip, 1.0, z], { tint: iron });
      for (const y of [0.093, -0.093]) kit.board('iron', [0.034, 0.05, 0.005], [grip, 1.0 + y, z + out * 0.002], { tint: iron, edge: 0.0015 });
      kit.board('iron', [0.028, 0.012, 0.04], [grip, 1.14, z + out * 0.02], { tint: iron, turn: [out * 0.25, 0, 0], edge: 0.003 });
    }
    kit.board('iron', [0.16, 0.022, 0.008], [width - 0.075, 1.13, -0.008], { tint: iron, edge: 0.002 });
  });
}

// ------------------------------------------------------------------ floor, ceiling, roof

// Boards laid side by side along `length`, with joints in different places.
export function planking(kit, material, { x0, x1, z0, z1, y, wide, thick, alongX = true, piece = [1.3, 2.6], tint, gap = 0.003, edge = 0.003, lift = 0 }) {
  const { random } = kit;
  const [a0, a1, b0, b1] = alongX ? [x0, x1, z0, z1] : [z0, z1, x0, x1];
  const rows = Math.round((b1 - b0) / wide);
  const w = (b1 - b0) / rows;
  for (let i = 0; i < rows; i++) {
    let a = a0;
    while (a < a1 - 0.01) {
      let length = piece ? random.range(...piece) : a1 - a0;
      if (a1 - a - length < 0.5) length = a1 - a;
      const size = [length - gap * 0.7, thick, w - gap];
      const at = [a + length / 2, y - thick / 2 + random.range(-lift, lift), b0 + (i + 0.5) * w];
      kit.board(material, alongX ? size : [size[2], size[1], size[0]], alongX ? at : [at[2], at[1], at[0]], { tint, edge, spread: 0.16, grain: alongX ? 'x' : 'z' });
      a += length;
    }
  }
}

function floorAndCeiling(kit) {
  planking(kit, 'boards', { x0: -HALF_X - 0.1, x1: HALF_X + 0.1, z0: -HALF_Z - 0.1, z1: HALF_Z + 0.1, y: 0, wide: 0.165, thick: 0.03, tint: [0.6, 0.5, 0.41], lift: 0.0012 });
  kit.board('boards', [HALF_X * 2 + 0.2, 0.02, HALF_Z * 2 + 0.2], [0, -0.045, 0], { tint: 0.08, edge: 0 }); // the dark under the gaps
  planking(kit, 'boards', { x0: -HALF_X - 0.1, x1: HALF_X + 0.1, z0: -HALF_Z - 0.1, z1: HALF_Z + 0.1, y: CEILING + 0.03, wide: 0.2, thick: 0.03, tint: [0.5, 0.41, 0.33] });
  kit.board('boards', [HALF_X * 2 + 0.2, 0.02, HALF_Z * 2 + 0.2], [0, CEILING + 0.045, 0], { tint: 0.05, edge: 0 }); // and over the ceiling
  for (const x of [-2.35, -0.8, 0.75, 2.3]) kit.log([x, CEILING - 0.075, -WALL_Z], [x, CEILING - 0.075, WALL_Z], 0.092, { tint: [0.66, 0.55, 0.44], endTint: 0.5, bend: 0.012 });
}

// Rows of split shingles on a slope that starts at (y0, z0) and runs down along z.
function shingles(kit, { x0, x1, y0, z0, run, drop, side }) {
  const { random } = kit;
  const slope = Math.hypot(run, drop);
  const angle = Math.atan2(drop, run);
  const show = 0.25; // how much of each row can be seen
  const rows = Math.ceil(slope / show);
  for (let r = 0; r < rows; r++) {
    const along = Math.min(slope + 0.03, (r + 1) * show) - 0.19;
    for (let x = x0 + random.range(-0.1, 0); x < x1;) {
      const w = random.range(0.11, 0.23);
      const slip = random.range(-0.012, 0.016) + (random.chance(0.03) ? 0.05 : 0);
      const s = along + slip;
      const grey = random.range(0.34, 0.66);
      if (!random.chance(0.012)) {
        kit.board('roof', [w - 0.006, 0.017, 0.4], [x + w / 2, y0 - Math.sin(angle) * s + 0.03, side * (z0 + Math.cos(angle) * s)], {
          turn: [side * (angle - 0.035), random.range(-0.012, 0.012), random.range(-0.012, 0.012)], tint: [grey, grey * 0.96, grey * 0.9], edge: 0, spread: 0.06, grain: 'z',
        });
      }
      x += w;
    }
  }
}

function roof(kit) {
  const { random } = kit;
  const angle = Math.atan(SLOPE);
  for (const side of [-1, 1]) {
    const slope = EAVES / Math.cos(angle);
    // Boards you see from below at the eaves, then rafters, then shingles.
    kit.board('boards', [GABLE * 2, 0.022, slope], [0, RIDGE - (EAVES * SLOPE) / 2, side * (EAVES / 2)], { turn: [side * angle, 0, 0], tint: [0.34, 0.31, 0.28], edge: 0, grain: 'z' });
    for (let x = -GABLE + 0.05; x <= GABLE; x += 0.8) {
      kit.board('boards', [0.06, 0.12, slope - 0.05], [x, RIDGE - 0.085 - (EAVES * SLOPE) / 2, side * (EAVES / 2)], { turn: [side * angle, 0, 0], tint: [0.4, 0.37, 0.34] });
    }
    shingles(kit, { x0: -GABLE - 0.04, x1: GABLE + 0.04, y0: RIDGE, z0: 0, run: EAVES, drop: EAVES * SLOPE, side });
    kit.board('boards', [GABLE * 2 + 0.05, 0.13, 0.024], [0, RIDGE - EAVES * SLOPE - 0.03, side * (EAVES + 0.005)], { tint: OUTSIDE });
    // The sloping boards along the gable ends.
    for (const e of [-1, 1]) kit.board('boards', [0.026, 0.16, slope + 0.02], [e * (GABLE + 0.012), RIDGE - 0.03 - (EAVES * SLOPE) / 2, side * (EAVES / 2)], { turn: [side * angle, 0, 0], tint: OUTSIDE });
  }
  for (let x = -GABLE; x < GABLE; x += 0.42) {
    for (const side of [-1, 1]) {
      kit.board('roof', [0.44, 0.016, 0.19], [x + 0.21, RIDGE + 0.055 + random.range(0, 0.008), side * 0.075], { turn: [side * (angle + 0.05), 0, 0], tint: random.range(0.35, 0.55), edge: 0 });
    }
  }
}

// ------------------------------------------------------------------ porch

const RAIL = [0.56, 0.54, 0.5];

function porch(kit) {
  const { random } = kit;
  const { x0, x1, z0, z1, y } = PORCH;
  const deck = [0.46, 0.44, 0.41];
  planking(kit, 'boards', { x0, x1, z0, z1, y, wide: 0.145, thick: 0.032, alongX: false, piece: null, tint: deck, gap: 0.008, lift: 0.002 });
  for (const z of [z0 + 0.1, z1 - 0.06]) kit.board('boards', [x1 - x0, 0.16, 0.06], [(x0 + x1) / 2, y - 0.115, z], { tint: deck });
  for (const x of [x0 + 0.03, x1 - 0.03]) kit.board('boards', [0.06, 0.16, z1 - z0], [x, y - 0.115, (z0 + z1) / 2], { tint: deck });

  const front = z1 - 0.1;
  const beam = 2.06;
  const posts = [x0 + 0.1, 2.15, x1 - 0.1];
  for (const x of posts) {
    kit.log([x, y, front], [x + random.range(-0.02, 0.02), beam, front], 0.066, { tint: RAIL, bend: 0.02 });
    kit.stones([0.26, 0.36, 0.26], [x, y - 0.3, front], { rough: 0.03 });
  }
  kit.log([x0 - 0.12, beam + 0.07, front], [x1 + 0.12, beam + 0.07, front], 0.075, { tint: RAIL, bend: 0.015 });

  // A lower roof that starts under the main eaves.
  const top = 2.5;
  const run = z1 + 0.28 - z0;
  const drop = 0.37;
  const angle = Math.atan2(drop, run);
  const slope = Math.hypot(run, drop);
  kit.board('boards', [x1 - x0 + 0.4, 0.022, slope], [(x0 + x1) / 2, top - drop / 2, z0 + run / 2], { turn: [angle, 0, 0], tint: [0.3, 0.27, 0.24], edge: 0, grain: 'z' });
  for (let x = x0; x <= x1 + 0.05; x += 0.62) kit.log([x, top - 0.06, z0 - 0.02], [x, top - 0.06 - drop + 0.02, z0 + run - 0.05], 0.042, { tint: RAIL, sides: 8 });
  shingles(kit, { x0: x0 - 0.22, x1: x1 + 0.22, y0: top + 0.012, z0, run, drop, side: 1 });

  // Railings on both ends and to the right of the steps.
  const rail = (a, b) => {
    for (const [h, r] of [[0.86, 0.036], [0.45, 0.026]]) kit.log([a[0], y + h, a[1]], [b[0], y + h, b[1]], r, { tint: RAIL, sides: 9, bend: 0.02 });
  };
  rail([x0 + 0.1, z0], [x0 + 0.1, front]);
  rail([x1 - 0.1, z0], [x1 - 0.1, front]);
  rail([posts[1], front], [posts[2], front]);

  // Two steps down to the yard.
  const { x0: s0, x1: s1, z0: near } = STEPS;
  for (const [i, h] of [[0, -0.15], [1, -0.285]]) {
    const z = near + 0.17 + i * 0.3;
    for (const d of [-0.075, 0.075]) kit.board('boards', [s1 - s0, 0.045, 0.145], [(s0 + s1) / 2, h - 0.022, z + d], { tint: deck, edge: 0.006 });
  }
  for (const x of [s0 + 0.06, s1 - 0.06]) kit.board('boards', [0.05, 0.24, 0.72], [x, -0.25, near + 0.33], { turn: [0.42, 0, 0], tint: deck });
}

// ------------------------------------------------------------------ stonework

export const HEARTH = { x: -HALF_X, z: 0.1, opening: { half: 0.45, low: 0.1, high: 0.84 }, front: -2.95 };

function chimney(kit) {
  const { z, opening, front } = HEARTH;
  const { half, low, high } = opening;
  const back = -HALF_X;
  const soot = (n, p) => {
    const inside = p.x < front - 0.03 && Math.abs(p.z - z) < half + 0.05 && p.y < high + 0.06;
    const licked = Math.max(0, 1 - Math.abs(p.z - z) / 0.5) * Math.max(0, 1 - Math.abs(p.y - high - 0.12) / 0.3);
    return inside ? [0.09, 0.08, 0.075] : 1 - licked * 0.55;
  };
  const block = (x0, x1, y0, y1, z0, z1, options) => kit.stones([x1 - x0, y1 - y0, z1 - z0], [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], { tint: soot, spread: 0.04, ...options });
  block(back, -2.5, -0.06, low, z - 1.0, z + 1.0, { rough: 0.016, tint: [0.82, 0.8, 0.78] }); // hearthstone
  block(back, front, low, 1.34, z - 0.86, z - half);
  block(back, front, low, 1.34, z + half, z + 0.86);
  block(back, front - 0.005, high, 1.34, z - half - 0.04, z + half + 0.04, { rough: 0.022 });
  block(back - 0.06, back + 0.06, low, high + 0.05, z - half - 0.04, z + half + 0.04, { rough: 0.02 });
  block(back, front, high + 0.02, high + 0.3, z - half, z + half, { rough: 0.02 });
  block(back, -3.08, 1.3, CEILING + 0.05, z - 0.6, z + 0.6);
  kit.board('boards', [0.3, 0.12, 1.98], [front - 0.03, 1.405, z], { tint: [0.44, 0.34, 0.26], edge: 0.018 }); // mantel
  // The stack outside.
  block(-WALL_X - 0.72, -WALL_X + 0.06, -0.55, 1.5, z - 0.85, z + 0.85, { tint: [0.8, 0.82, 0.8], step: 0.18 });
  block(-WALL_X - 0.62, -WALL_X + 0.06, 1.4, 5.0, z - 0.52, z + 0.52, { tint: [0.74, 0.76, 0.75], step: 0.18 });
  block(-WALL_X - 0.68, -WALL_X + 0.12, 4.95, 5.08, z - 0.58, z + 0.58, { tint: [0.6, 0.6, 0.6], rough: 0.02 });
}

function footings(kit) {
  for (const x of [-WALL_X, -1.2, 1.2, WALL_X]) for (const z of [-WALL_Z, WALL_Z]) kit.stones([0.5, 0.42, 0.44], [x, -0.5, z], { tint: 0.75, rough: 0.05 });
  for (const x of [-WALL_X, WALL_X]) kit.stones([0.44, 0.42, 0.5], [x, -0.5, -0.4], { tint: 0.75, rough: 0.05 });
}

// ------------------------------------------------------------------ what is solid

function solids({ frame, floor }, furniture) {
  const boxes = [];
  // x0..x1 by z0..z1, from `gap` above the floor up to `top`.
  const solid = (x0, x1, z0, z1, top = CEILING, gap = 0, id = null) => boxes.push({ x0, x1, z0, z1, top, gap, id });
  const thick = LOG * 2;
  const wall = (name, a, b, top, gap) => {
    if (name === 'front') solid(a, b, HALF_Z, HALF_Z + thick, top, gap);
    if (name === 'back') solid(a, b, -HALF_Z - thick, -HALF_Z, top, gap);
    if (name === 'right') solid(HALF_X, HALF_X + thick, a, b, top, gap);
    if (name === 'left') solid(-HALF_X - thick, -HALF_X, a, b, top, gap);
  };
  for (const name of ['front', 'back', 'left', 'right']) {
    const reach = name === 'front' || name === 'back' ? HALF_X + thick : HALF_Z + thick;
    const holes = [DOOR, ...WINDOWS].filter((h) => h.wall === name);
    for (const [a, b] of between(-reach, reach, holes)) wall(name, a, b);
    for (const h of holes) {
      wall(name, h.from, h.to, CEILING, h.high);
      if (h !== DOOR) wall(name, h.from, h.to, h.low);
    }
  }
  // The roof, so nothing tall outside can look in over the walls.
  solid(-HALF_X - thick, HALF_X + thick, -HALF_Z - thick, HALF_Z + thick, 5, CEILING);
  const { from, to, frame: jamb } = DOOR;
  wall('front', from, from + jamb);
  wall('front', to - jamb, to);
  solid(-HALF_X, HEARTH.front, HEARTH.z - 0.86, HEARTH.z + 0.86);
  solid(-WALL_X - 0.72, -WALL_X, HEARTH.z - 0.85, HEARTH.z + 0.85, 5);

  const { x0, x1, z0, z1 } = PORCH;
  const rail = 0.92;
  solid(x0 + 0.04, x0 + 0.14, z0, z1, rail);
  solid(x1 - 0.16, x1 - 0.04, z0, z1, rail);
  solid(2.1, x1, z1 - 0.16, z1 - 0.04, rail);
  solid(x0, STEPS.x0 - 0.05, z1 - 0.16, z1, rail);
  for (const f of furniture) solid(f.x0, f.x1, f.z0, f.z1, f.top, f.gap, f.id);

  return boxes.map(({ x0: a, x1: b, z0: c, z1: d, top, gap, id }) => {
    const at = frame.toWorld((a + b) / 2, (c + d) / 2);
    return { ...at, id, halfX: (b - a) / 2, halfZ: (d - c) / 2, angle: frame.angle, base: floor, top, gap };
  });
}

// ------------------------------------------------------------------ places to hide

// In the cabin's own metres, heights from its floor. target: the part to look
// at. front: where you stand before getting in. inside: where your eyes end up,
// and how far you can turn there, in degrees.
const HIDING = [
  {
    id: 'wardrobe', kind: 'wardrobe', name: 'wardrobe', words: 'hide inside', stance: 'stand',
    target: { x: 3.18, y: 0.98, z: 1.25, halfX: 0.32, halfY: 0.97, halfZ: 0.59 },
    front: { x: 2.36, z: 1.25 }, inside: { x: 3.25, y: 1.47, z: 1.25, yaw: 90 }, look: { yaw: 58, pitch: 28 },
  },
  {
    id: 'bed', kind: 'bed', name: 'bed', words: 'crawl under it', stance: 'crouch',
    target: { x: 2.42, y: 0.33, z: -2.2, halfX: 1.0, halfY: 0.33, halfZ: 0.46 },
    front: { x: 2.45, z: -1.36, y: 0.62 }, inside: { x: 2.55, y: 0.14, z: -2.0, yaw: 154 }, look: { yaw: 50, pitch: 12 },
  },
];

function hidingSpots({ frame, floor }, solid, leaves) {
  const place = ({ x, z, ...rest }) => ({ ...frame.toWorld(x, z), ...rest });
  return HIDING.map(({ target, front, inside, ...spot }) => ({
    ...spot,
    position: { ...frame.toWorld(target.x, target.z), y: floor + target.y },
    target: { ...place(target), y: floor + target.y, angle: frame.angle },
    front: { ...place(front), y: front.y === undefined ? null : floor + front.y },
    inside: { ...place(inside), y: floor + inside.y, yaw: inside.yaw + frame.turn },
    solid: solid[spot.id],
    leaves: spot.id === 'wardrobe' ? leaves : [],
  }));
}

// ------------------------------------------------------------------ the whole thing

export async function buildCabin({ scene, terrain, colliders, atmosphere, config }) {
  const { cabin, seed } = config;
  const frame = createFrame(cabin);
  const random = createRandom(seed + 17);
  const materials = await cabinMaterials(atmosphere, random);
  const floor = terrain.groundAt(cabin.x, cabin.z) + cabin.floor;

  const kit = new Carpentry(random, TILES);
  footings(kit);
  walls(kit);
  windows(kit);
  doorway(kit);
  floorAndCeiling(kit);
  roof(kit);
  porch(kit);
  chimney(kit);
  const furniture = furnish(kit);
  const group = kit.build(materials);
  group.name = 'cabin';
  group.position.set(cabin.x, floor, cabin.z);
  group.rotation.y = frame.angle;

  const leafKit = new Carpentry(random, TILES);
  doorLeaf(leafKit);
  const leaf = leafKit.build(materials);
  leaf.position.set(...LEAF.hinge);
  moving(leaf);
  group.add(leaf);
  scene.add(group);

  // The wardrobe's doors and the desk drawer move, so they are pieces of their own.
  const piece = (build, at, turn = 0) => {
    const kit = new Carpentry(random, TILES);
    build(kit);
    const object = kit.build(materials);
    object.position.set(...at);
    object.rotation.y = turn;
    group.add(object);
    return object;
  };
  const leaves = WARDROBE_DOORS.map(({ side, at, turn }) => ({ object: piece((k) => wardrobeDoor(k, side), at, turn), side, turn }));
  const drawerObject = piece(drawer, DRAWER.at);

  const solid = {}; // the boxes of furniture that somebody else needs to know
  for (const { id, ...box } of solids({ frame, floor }, furniture)) {
    const item = colliders.addBox(box);
    if (id) solid[id] = item;
  }
  const floorPart = (x0, x1, z0, z1, y, y2, surface) => terrain.addFloor({ frame, x0, x1, z0, z1, y: floor + y, y2: floor + y2, surface });
  floorPart(STEPS.x0, STEPS.x1, STEPS.z0, STEPS.z1, PORCH.y, -cabin.floor, 'boards');
  floorPart(PORCH.x0, PORCH.x1, PORCH.z0, PORCH.z1, PORCH.y, PORCH.y, 'boards');
  floorPart(-HALF_X, HALF_X, -HALF_Z, PORCH.z0, 0, 0, 'boards');
  floorPart(-2.5, -0.95, -0.95, 1.15, 0.012, 0.012, 'rug');

  // Moonlit air reaches the room through these.
  const holes = [...WINDOWS, DOOR].map(({ wall, from, to, low, high }) => {
    const along = (from + to) / 2;
    const bottom = Math.max(0, low);
    const [at, inward] = {
      front: [[along, HALF_Z], [0, -1]],
      back: [[along, -HALF_Z], [0, 1]],
      right: [[HALF_X, along], [-1, 0]],
      left: [[-HALF_X, along], [1, 0]],
    }[wall];
    return {
      kind: wall === DOOR.wall && from === DOOR.from ? 'door' : 'window', width: to - from, low: bottom, high,
      at: [at[0], (bottom + high) / 2, at[1]], inward: [inward[0], 0, inward[1]], area: (to - from) * (high - bottom),
    };
  });
  const indoors = { frame, floor, half: [WALL_X, CEILING + 0.03, WALL_Z], openings: holes };

  // ---- what other systems may use, in world positions
  const contains = (x, z) => { // is this spot indoors?
    const at = frame.toLocal(x, z);
    return Math.abs(at.x) < HALF_X && Math.abs(at.z) < HALF_Z;
  };
  // The ways in: the middle of each hole in the walls, and a spot just outside it.
  const openings = holes.map(({ kind, at, inward, width, low, high }) => {
    const out = frame.toWorld(at[0] - inward[0] * 1.1, at[2] - inward[2] * 1.1);
    return { kind, ...frame.toWorld(at[0], at[2]), outX: out.x, outZ: out.z, width, low: floor + low, high: floor + high };
  });
  const [hx, hy, hz] = LEAF.hinge;
  const doors = [{
    id: 'cabin', name: 'door', leaf, hinge: { ...frame.toWorld(hx, hz), y: floor + hy }, angle: frame.angle,
    width: LEAF.width, height: LEAF.height, thick: LEAF.thick, 
    opening: WINDOWS.length, // which of the ways in it closes
    wall: HALF_Z, // the cabin's own z where indoors ends
  }];
  const drawers = [{ id: 'desk', group: drawerObject, at: DRAWER.at, turn: 0, half: DRAWER.half, front: DRAWER.front, solid: solid.desk }];
  return { id: 'cabin', frame, floor, height: CEILING, solid, group, materials, indoors, contains, openings, doors, drawers, hidingSpots: hidingSpots({ frame, floor }, solid, leaves) };
}
