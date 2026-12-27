// Lookout.js
// @version 0.9.0
// The fire lookout: a small cab with windows all round, on legs, with a deck in
// front of it and one straight stair down to the trail. The door is gone.
//
// All measurements are its own: 0,0,0 is the middle of the cab's floor, z runs
// out through the doorway, over the deck and down the stair, x along the cab.
//
// The ground knows one height for each spot, so nobody may get under the cab, the
// deck or the stair: poles and braces close them off, down to the ground. The
// mimic is too big for the cab. It climbs to the deck and reaches in from there,
// so the deck and the stair are as wide as its true form needs, and the stair
// lies in the middle of a row of PathFinder's squares.

import * as THREE from 'three';
import { createFrame, createRandom } from '../core/math.js';
import { Carpentry } from './Carpentry.js';
import { TILES } from './Cabin.js';
import { buildLookoutMap } from './LookoutMap.js';
import { loadLettering } from './Paper.js';

const HALF = 1.5; // inside faces of the walls
const WALL = 0.09;
const OUT = HALF + WALL;
const SILL = 0.95;
const HEAD = 2.02;
const CEILING = 2.3;
const EAVES = 1.78;
const APEX = 3.1;
const SIDE = 1.72; // where the platform ends to either side
const DECK = 3.62; // and where it ends in front
const DOOR = 0.5; // half the width of the doorway
const STAIR = 0.95; // half the room between the handrails
const TREADS = 20; // the note counts them
const RUN = 5.6; // how far the stair reaches out from the deck

const FOOT = DECK + RUN;
const GREY = [0.37, 0.42, 0.45]; // boards that nobody painted for years
const DARK = [0.25, 0.27, 0.28];
const INDOORS = [0.66, 0.56, 0.45];
const IRON = [0.05, 0.048, 0.047];
const BRASS = [0.36, 0.25, 0.09];
const QUARTER = Math.PI / 2;

export function lookoutPad(plan) {
  return {
    frame: createFrame(plan), x0: -3, x1: 3, z0: -2.6, z1: FOOT + 1.6, blend: 5,
    overlook: 12, // the trees near it are low, or bare to above your eyes, see Forest.js
    bare: [{ x0: -2.9, x1: 2.9, z0: -2.7, z1: DECK + 0.6 }, { x0: -2.2, x1: 2.2, z0: DECK, z1: FOOT + 1.4 }],
  };
}

const pipe = (points, radius, sides = 8, segments = 20) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), segments, radius, sides);

// ------------------------------------------------------------------ the tower

// Rows of boards that lie next to each other along x or z.
function planks(kit, [x0, x1], [z0, z1], y, { wide = 0.15, thick = 0.035, tint = GREY, alongX = true } = {}) {
  const [a, b] = alongX ? [z0, z1] : [x0, x1];
  const rows = Math.round((b - a) / wide);
  const w = (b - a) / rows;
  for (let i = 0; i < rows; i++) {
    const at = a + (i + 0.5) * w;
    const lift = kit.random.range(-0.002, 0.002);
    if (alongX) kit.board('boards', [x1 - x0, thick, w - 0.006], [(x0 + x1) / 2, y - thick / 2 + lift, at], { tint, spread: 0.18, grain: 'x' });
    else kit.board('boards', [w - 0.006, thick, z1 - z0], [at, y - thick / 2 + lift, (z0 + z1) / 2], { tint, spread: 0.18, grain: 'z' });
  }
}

function tower(kit, down) {
  const { random } = kit;
  const pole = (from, to, r, more) => kit.log(from, to, r, { tint: GREY, endTint: 0.5, bend: 0.02, sides: 10, ...more });
  const corners = [[-1.58, -1.58], [1.58, -1.58], [1.58, 1.5], [-1.58, 1.5], [-1.58, DECK - 0.14], [1.58, DECK - 0.14]];
  for (const [x, z] of corners) {
    pole([x, down - 0.2, z], [x, -0.2, z], 0.13);
    kit.stones([0.5, 0.36, 0.5], [x, down + 0.05, z], { rough: 0.05, tint: 0.8 });
  }
  // Low poles that keep people out from underneath, and crossed ones higher up.
  const side = (a, b, crosses) => {
    for (const h of [0.42, 0.98]) pole([a[0], down + h, a[1]], [b[0], down + h + random.range(-0.05, 0.05), b[1]], 0.055, { sides: 8 });
    if (!crosses) return;
    const off = 0.09;
    const [nx, nz] = a[0] === b[0] ? [Math.sign(a[0]) * off, 0] : [0, Math.sign(a[1]) * off];
    pole([a[0] + nx, down + 1.1, a[1] + nz], [b[0] + nx, -0.32, b[1] + nz], 0.05, { sides: 8 });
    pole([b[0] - nx, down + 1.1, b[1] - nz], [a[0] - nx, -0.32, a[1] - nz], 0.05, { sides: 8 });
  };
  side(corners[0], corners[1], true);
  side(corners[1], corners[2], true);
  side(corners[3], corners[0], true);
  side(corners[2], corners[5], true);
  side(corners[4], corners[3], true);
  // Beams, and the boards of cab and deck on top of them.
  for (const x of [-1.58, 0, 1.58]) pole([x, -0.14, -1.72], [x, -0.14, DECK], 0.1);
  for (let z = -1.6; z < DECK; z += 0.58) kit.board('boards', [SIDE * 2, 0.1, 0.05], [0, -0.085, z], { tint: DARK });
  planks(kit, [-SIDE, SIDE], [OUT, DECK], 0, { wide: 0.16 });
  planks(kit, [-HALF - 0.02, HALF + 0.02], [-HALF - 0.02, OUT], 0, { wide: 0.13, tint: [0.5, 0.43, 0.36] });
}

function railing(kit) {
  const rail = (from, to, r = 0.034) => kit.log(from, to, r, { tint: GREY, sides: 8, bend: 0.015, endTint: 0.5 });
  const post = (x, z, y = 0) => kit.log([x, y - 0.25, z], [x, y + 0.98, z], 0.042, { tint: GREY, sides: 8, bend: 0.01, endTint: 0.5 });
  for (const s of [-1, 1]) {
    const x = s * (SIDE - 0.02);
    for (const z of [OUT + 0.1, (OUT + DECK) / 2, DECK - 0.05]) post(x, z);
    post(s * (STAIR + 0.05), DECK - 0.05);
    for (const h of [0.5, 0.95]) {
      rail([x, h, OUT], [x, h, DECK]);
      rail([s * (STAIR + 0.05), h, DECK - 0.05], [x, h, DECK - 0.05]);
    }
  }
}

function stair(kit, down) {
  const { random } = kit;
  const rise = -down / TREADS;
  const run = RUN / TREADS;
  const slope = Math.hypot(RUN, down);
  const angle = Math.atan2(-down, RUN);
  for (const x of [-STAIR + 0.02, STAIR - 0.02]) kit.board('boards', [0.07, 0.24, slope - 0.1], [x, down / 2 - 0.16, DECK + RUN / 2], { turn: [angle, 0, 0], tint: DARK, edge: 0.008 });
  for (let i = 0; i < TREADS; i++) {
    const y = -rise * (i + 0.5);
    for (const d of [-0.07, 0.07]) kit.board('boards', [STAIR * 2 + 0.04, 0.045, 0.132], [0, y - 0.0225, DECK + run * (i + 0.5) + d], { tint: GREY, spread: 0.2, edge: 0.007, turn: [0, 0, random.range(-0.004, 0.004)] });
  }
  const at = (t) => [down * t, DECK + RUN * t]; // height and z of the line of the treads
  for (const s of [-1, 1]) {
    const x = s * (STAIR + 0.05);
    const posts = [0.2, 0.4, 0.6, 0.8, 0.985];
    for (const t of posts) {
      const [y, z] = at(t);
      kit.log([x, down - 0.15, z], [x, y + 0.98, z], 0.05, { tint: GREY, sides: 8, bend: 0.012, endTint: 0.5 });
    }
    for (const h of [0.5, 0.94]) kit.log([x, h, DECK - 0.05], [x, down + h, FOOT - 0.05], 0.036, { tint: GREY, sides: 8, bend: 0.02, endTint: 0.5 });
    // Closed off below as well, as far down as anybody could creep under it.
    for (const [h, until] of [[0.42, 0.88], [0.98, 0.72]]) kit.log([x, down + h, DECK - 0.1], [x, down + h, at(until)[1]], 0.045, { tint: DARK, sides: 8, bend: 0.02, endTint: 0.5 });
    kit.log([x, down + 1.1, at(0.0)[1]], [x, at(0.4)[0] - 0.3, at(0.4)[1]], 0.04, { tint: DARK, sides: 8, endTint: 0.5 });
  }
}

// ------------------------------------------------------------------ the cab

// The four sides as { turn, holes }: where each window is along the wall, and how many panes it has.
const FRONT = [[-1.38, -DOOR - 0.12, 1], [DOOR + 0.12, 1.38, 1]];
const ROUND = [[-1.38, 1.38, 3]];
const SIDES = [
  { name: 'front', turn: 0, windows: FRONT },
  { name: 'right', turn: QUARTER, windows: ROUND },
  { name: 'back', turn: Math.PI, windows: ROUND },
  { name: 'left', turn: -QUARTER, windows: ROUND },
];
const BROKEN = ['front:0:0', 'right:0:2'];

function walls(kit) {
  const { random } = kit;
  const mid = HALF + WALL / 2;
  const both = (n) => (n.z > 0.3 ? GREY : INDOORS); // weathered outdoors only
  const put = (size, at, more) => kit.board('boards', size, at, { tint: DARK, ...more });
  for (const x of [-mid, mid]) for (const z of [-mid, mid]) kit.board('boards', [0.13, CEILING, 0.13], [x, CEILING / 2, z], { tint: GREY, edge: 0.01 });
  for (const { name, turn, windows } of SIDES) {
    kit.within({ turn }, () => {
      const parts = name === 'front' ? [[-HALF, -DOOR - 0.06], [DOOR + 0.06, HALF]] : [[-HALF, HALF]];
      for (const [a, b] of parts) {
        const rows = 6;
        for (let i = 0; i < rows; i++) {
          const h = (SILL - 0.02) / rows;
          kit.board('boards', [b - a, h - 0.003, WALL - 0.02], [(a + b) / 2, h * (i + 0.5), mid + random.range(-0.004, 0.004)], { tint: turn ? INDOORS : both, spread: 0.16, grain: 'x' });
        }
        put([b - a, 0.045, WALL + 0.09], [(a + b) / 2, SILL, mid], { tint: [0.44, 0.38, 0.32] });
      }
      put([HALF * 2, CEILING - HEAD, WALL - 0.01], [0, (CEILING + HEAD) / 2, mid], { tint: turn ? INDOORS : both, grain: 'x' });
      windows.forEach(([a, b, panes], w) => {
        const wide = (b - a) / panes;
        for (let i = 0; i <= panes; i++) put([0.05, HEAD - SILL, 0.06], [a + wide * i, (HEAD + SILL) / 2, mid]);
        put([b - a, 0.045, 0.06], [(a + b) / 2, HEAD - 0.02, mid]);
        for (let i = 0; i < panes; i++) {
          const x = a + wide * (i + 0.5);
          put([wide, 0.022, 0.03], [x, SILL + (HEAD - SILL) * 0.52, mid]);
          if (!BROKEN.includes(`${name}:${w}:${i}`)) kit.board('glass', [wide - 0.05, HEAD - SILL - 0.04, 0.004], [x, (HEAD + SILL) / 2, mid], { tint: 0.12, edge: 0, spread: 0 }); // clean enough to look out of with a light in your hand
        }
      });
    });
  }
  // The doorway. The hinges still hold splinters of what hung on them.
  for (const s of [-1, 1]) put([0.07, HEAD, WALL + 0.05], [s * (DOOR + 0.035), HEAD / 2, mid], { tint: [0.4, 0.35, 0.3], turn: [0, 0, s < 0 ? 0.012 : 0] });
  for (const y of [0.35, 1.62]) {
    kit.board('iron', [0.12, 0.05, 0.006], [-DOOR + 0.03, y, OUT + 0.055], { tint: IRON, turn: [0, -0.95, 0.35], edge: 0.002 });
    for (let i = 0; i < 4; i++) kit.board('boards', [0.012, random.range(0.08, 0.2), 0.014], [-DOOR - 0.005 + i * 0.011, y + random.range(-0.05, 0.05), OUT + 0.03], { tint: [0.8, 0.62, 0.42], turn: [random.range(-0.3, 0.3), 0, random.range(-0.5, 0.1)], edge: 0 });
  }
}

function roof(kit) {
  planks(kit, [-OUT, OUT], [-OUT, OUT], CEILING + 0.03, { wide: 0.2, thick: 0.03, tint: [0.5, 0.42, 0.34], alongX: false });
  const rows = 9;
  const drop = APEX - CEILING;
  const slope = Math.hypot(EAVES, drop);
  const angle = Math.atan2(drop, EAVES);
  for (let k = 0; k < 4; k++) {
    kit.within({ turn: k * QUARTER }, () => {
      for (let r = 0; r < rows; r++) {
        const t = (r + 0.5) / rows;
        const pieces = Math.max(1, Math.round(t * 5));
        const wide = (EAVES * 2 * (r + 0.72)) / rows / pieces;
        for (let i = 0; i < pieces; i++) {
          const grey = kit.random.range(0.36, 0.6);
          kit.board('roof', [wide - 0.004, 0.02, slope / rows + 0.05], [(i - (pieces - 1) / 2) * wide, APEX - drop * t + 0.03, EAVES * t], { turn: [angle - 0.03, 0, 0], tint: [grey, grey * 0.97, grey * 0.92], edge: 0, grain: 'x' });
        }
      }
      kit.board('boards', [EAVES * 2, 0.12, 0.025], [0, CEILING - 0.03, EAVES], { tint: GREY });
      kit.log([0, APEX + 0.03, 0], [EAVES + 0.02, CEILING + 0.05, EAVES + 0.02], 0.035, { tint: DARK, sides: 6, endTint: 0.5 });
    });
  }
  planks(kit, [-EAVES, EAVES], [-EAVES, EAVES], CEILING - 0.0, { wide: 0.25, thick: 0.015, tint: DARK }); // what you see from below
  // Lightning rod, with its wire down one leg.
  kit.log([0, APEX, 0], [0, APEX + 0.85, 0], 0.011, { material: 'iron', ends: null, tint: IRON, sides: 6, bend: 0, uneven: 0 });
  kit.shape('iron', pipe([[0, APEX + 0.05, 0], [-0.9, 2.76, -0.9], [-1.82, 2.27, -1.82], [-1.75, 1.2, -1.75], [-1.75, -1.5, -1.75]], 0.006, 5, 40), [0, 0, 0], { tint: IRON });
}

// ------------------------------------------------------------------ what is in it

const DESK = { x0: -0.66, x1: 0.66, z0: -HALF, z1: -0.88, top: 0.76 };
const BUNK = { x0: 0.84, x1: HALF, z0: -HALF, z1: 0.42 };
const FINDER = { x: -0.96, z: 0.4, r: 0.29, y: 1.0 };
const STOVE = { x: -1.14, z: -1.14 };

function desk(kit) {
  const { x0, x1, z0, z1, top } = DESK;
  const mid = (z0 + z1) / 2;
  for (let i = 0; i < 4; i++) kit.board('boards', [x1 - x0, 0.036, 0.152], [0, top - 0.018, z0 + 0.078 + i * 0.155], { tint: INDOORS, edge: 0.006 });
  // Closed at both sides and behind, open in front: room for one person.
  for (const x of [x0 + 0.03, x1 - 0.03]) for (let i = 0; i < 3; i++) kit.board('boards', [0.026, 0.235, z1 - z0 - 0.04], [x, 0.122 + i * 0.24, mid], { tint: [0.5, 0.42, 0.33] });
  kit.board('boards', [x1 - x0 - 0.06, 0.09, 0.022], [0, top - 0.08, z1 - 0.03], { tint: [0.5, 0.42, 0.33] });
  // A lamp that ran dry, a mug, pencils and the radio's empty bracket.
  kit.within({ at: [-0.47, top, z0 + 0.17] }, () => {
    kit.turned('iron', [[0, 0], [0.06, 0], [0.062, 0.035], [0.03, 0.05], [0.028, 0.07], [0, 0.072]], [0, 0, 0], { tint: [0.1, 0.09, 0.08] });
    kit.turned('glass', [[0.026, 0.07], [0.042, 0.1], [0.04, 0.15], [0.024, 0.21]], [0, 0, 0], { spread: 0 });
  });
  kit.turned('enamel', [[0, 0.004], [0.034, 0.004], [0.038, 0.01], [0.04, 0.085], [0.038, 0.086], [0.036, 0.012], [0, 0.01]], [0.5, top, z0 + 0.4], { tint: [0.1, 0.16, 0.22] });
  for (const [x, z, a] of [[0.33, 0.47, 0.4], [0.38, 0.44, 1.2]]) kit.log([x, top + 0.004, z0 + z], [x + Math.cos(a) * 0.13, top + 0.004, z0 + z - Math.sin(a) * 0.05], 0.0035, { material: 'paint', ends: null, tint: [0.35, 0.03, 0.02], sides: 6, bend: 0, uneven: 0 });
  kit.within({ at: [0.42, top, z0 + 0.12] }, () => {
    kit.board('iron', [0.26, 0.012, 0.14], [0, 0.006, 0], { tint: IRON });
    kit.shape('paint', pipe([[-0.1, 0.01, 0], [-0.06, 0.05, 0.05], [0.01, 0.02, 0.09], [0.04, 0.05, 0.06], [0.02, 0.09, 0.03]], 0.003, 5), [0, 0, 0], { tint: [0.02, 0.02, 0.02] }); // torn leads
  });
}

function bunk(kit) {
  const { x0, x1, z0, z1 } = BUNK;
  const x = (x0 + x1) / 2;
  const z = (z0 + z1) / 2;
  for (const e of [x0 + 0.03, x1 - 0.04]) kit.board('boards', [0.045, 0.16, z1 - z0], [e, 0.34, z], { tint: INDOORS });
  for (const e of [z0 + 0.04, z1 - 0.03]) {
    kit.board('boards', [x1 - x0, 0.16, 0.04], [x, 0.34, e], { tint: INDOORS });
    for (const p of [x0 + 0.04, x1 - 0.05]) kit.board('boards', [0.06, 0.42, 0.06], [p, 0.21, e], { tint: INDOORS });
  }
  // The arm got this far: the mattress is dragged half off, and split.
  kit.cushion('canvas', [x1 - x0 - 0.02, 0.14, z1 - z0 - 0.35], [x - 0.02, 0.47, z - 0.14], { tint: [0.34, 0.32, 0.26], turn: [0.02, 0.05, 0.03], round: 7, dents: 0.05 });
  kit.sheet('plaid', [0.8, 1.2], [16, 20], (u, v) => {
    const over = Math.max(0, 0.32 - u) / 0.32;
    return [x0 + 0.62 * u - 0.03 - over * 0.06, 0.565 - over ** 1.4 * 0.44 + Math.sin(u * 9 + v * 13) * 0.016 + Math.sin(v * 21) * 0.009, z1 - 0.12 - v * 0.95 + Math.sin(u * 5) * 0.05];
  }, [0, 0, 0], { tint: 0.62 });
}

function finder(kit) {
  const { x, z, r, y } = FINDER;
  kit.within({ at: [x, 0, z] }, () => {
    for (const s of [-1, 1]) {
      kit.board('boards', [0.4, 0.05, 0.05], [0, 0.06, s * 0.16], { tint: DARK });
      kit.board('boards', [0.05, y - 0.1, 0.05], [s * 0.15, y / 2 - 0.02, 0.16], { tint: INDOORS });
      kit.board('boards', [0.05, y - 0.1, 0.05], [s * 0.15, y / 2 - 0.02, -0.16], { tint: INDOORS });
    }
    kit.board('boards', [0.44, 0.04, 0.44], [0, y - 0.05, 0], { tint: INDOORS });
    kit.turned('iron', [[0, -0.03], [r, -0.03], [r + 0.012, -0.02], [r + 0.012, 0.012], [r - 0.012, 0.012], [r - 0.014, 0.002], [0, 0.002]], [0, y, 0], { tint: [0.1, 0.095, 0.085], sides: 40 });
    // The ring with its two sights. It still points at the top of the stair.
    kit.shape('iron', new THREE.TorusGeometry(r - 0.02, 0.006, 6, 48).rotateX(QUARTER), [0, y + 0.018, 0], { tint: BRASS });
    kit.within({ turn: 0.42 }, () => {
      kit.board('iron', [0.012, 0.13, 0.03], [0, y + 0.08, -r + 0.02], { tint: BRASS, edge: 0.001 });
      for (const e of [-0.02, 0.02]) kit.board('iron', [0.006, 0.15, 0.006], [e, y + 0.09, r - 0.02], { tint: BRASS, edge: 0.001 });
      kit.board('iron', [0.046, 0.006, 0.006], [0, y + 0.165, r - 0.02], { tint: BRASS, edge: 0.001 });
      kit.board('iron', [0.0015, 0.14, 0.0015], [0, y + 0.09, r - 0.02], { tint: [0.4, 0.4, 0.4], edge: 0 });
    });
  });
}

function stove(kit) {
  kit.within({ at: [STOVE.x, 0, STOVE.z] }, () => {
    const rust = (n, p) => (Math.sin(p.x * 31 + p.y * 17) + Math.sin(p.z * 23 - p.y * 29) > 0.9 ? [0.13, 0.06, 0.03] : [0.035, 0.033, 0.032]);
    kit.turned('iron', [[0, 0.12], [0.15, 0.12], [0.18, 0.16], [0.205, 0.32], [0.18, 0.5], [0.15, 0.56], [0.19, 0.58], [0.19, 0.6], [0.06, 0.61], [0, 0.61]], [0, 0, 0], { tint: rust, sides: 24 });
    for (let i = 0; i < 3; i++) kit.log([Math.cos(i * 2.1) * 0.13, 0.15, Math.sin(i * 2.1) * 0.13], [Math.cos(i * 2.1) * 0.18, 0, Math.sin(i * 2.1) * 0.18], 0.014, { material: 'iron', ends: null, tint: IRON, sides: 6 });
    kit.board('iron', [0.15, 0.13, 0.012], [0.12, 0.32, 0.155], { tint: IRON, turn: [0, 0.75, 0], edge: 0.004 });
    kit.log([-0.02, 0.6, -0.02], [-0.02, 3.35, -0.02], 0.055, { material: 'iron', ends: null, tint: rust, sides: 14, bend: 0.004, uneven: 0.01 });
    kit.turned('iron', [[0.0, 0.1], [0.12, 0.0], [0.0, 0.02]], [-0.02, 3.42, -0.02], { tint: rust, sides: 14 });
    kit.board('boards', [0.56, 0.012, 0.56], [0, 0.007, 0], { tint: 0.12 });
  });
}

function traces(kit) {
  const { random } = kit;
  // The stool that lookouts stand on in a thunderstorm: glass feet. It was thrown.
  kit.within({ at: [-1.13, 0.17, 1.12], turn: [1.35, 0.5, 0.15] }, () => {
    kit.board('boards', [0.32, 0.03, 0.32], [0, 0.14, 0], { tint: INDOORS });
    for (const x of [-0.12, 0.12]) for (const z of [-0.12, 0.12]) {
      kit.board('boards', [0.035, 0.12, 0.035], [x, 0.07, z], { tint: INDOORS });
      kit.turned('enamel', [[0, 0], [0.024, 0], [0.03, 0.02], [0.022, 0.035], [0, 0.036]], [x, -0.02, z], { tint: [0.06, 0.2, 0.19], sides: 10 });
    }
  });
  // Four grooves drawn over the floor, from the doorway to just short of the desk.
  for (let i = 0; i < 4; i++) {
    let [x, z] = [-0.24 + i * 0.13, OUT + 0.55 - Math.abs(i - 1.5) * 0.1];
    const end = -0.62 + Math.abs(i - 1.3) * 0.13;
    while (z > end) {
      const long = Math.min(0.26, z - end + 0.02);
      const bend = Math.sin(z * 2.2 + i * 0.3) * 0.035;
      kit.board('paint', [0.02 - Math.abs(z - 0.4) * 0.004, 0.0035, long + 0.012], [x + bend / 2, 0.0022, z - long / 2], { tint: [0.022, 0.018, 0.015], turn: Math.atan2(-bend, long), edge: 0, spread: 0.02 });
      x += bend;
      z -= long;
    }
  }
  for (let i = 0; i < 14; i++) kit.board('boards', [random.range(0.02, 0.07), 0.006, 0.008], [random.range(-0.45, 0.5), 0.005, random.range(0.5, 3.1)], { tint: [0.85, 0.66, 0.45], turn: random.range(0, 6), edge: 0 });
  for (let i = 0; i < 9; i++) kit.board('glass', [random.range(0.03, 0.09), 0.003, random.range(0.02, 0.06)], [random.range(-1.3, -0.7), 0.004, random.range(1.0, 1.4)], { turn: random.range(0, 6), edge: 0 });
}

// The door lies where it landed, beside the foot of the stair.
function fallenDoor(kit, down) {
  kit.within({ at: [1.95, down + 0.1, 7.5], turn: [0.05, 0.5, -0.09] }, () => {
    for (let i = 0; i < 5; i++) if (i !== 3) kit.board('boards', [0.18, 0.04, i === 2 ? 1.3 : 1.9], [(i - 2) * 0.185, 0, i === 2 ? -0.28 : 0], { tint: GREY, spread: 0.15 });
    for (const z of [-0.65, 0.62]) kit.board('boards', [0.92, 0.03, 0.12], [0, 0.035, z], { tint: DARK });
    for (const z of [-0.65, 0.62]) kit.board('iron', [0.5, 0.006, 0.05], [-0.28, 0.054, z], { tint: IRON, turn: [0, 0.1, 0.06], edge: 0.002 });
  });
}

// ------------------------------------------------------------------ what is solid

function solids({ frame, floor, ground }) {
  const boxes = [];
  // Heights above `base`. Railings and braces have none: they stop a body, not a look.
  const solid = (x0, x1, z0, z1, { base = floor, gap = 0, top = 0, id = null } = {}) => {
    boxes.push({ id, ...frame.toWorld((x0 + x1) / 2, (z0 + z1) / 2), halfX: (x1 - x0) / 2, halfZ: (z1 - z0) / 2, angle: frame.angle, base, gap, top });
  };
  const t = 0.1;
  solid(-SIDE - 0.02, SIDE + 0.02, -SIDE - 0.02, -SIDE + t); // behind the cab
  for (const s of [-1, 1]) {
    const span = (a, b) => (s < 0 ? [-b, -a] : [a, b]);
    solid(...span(SIDE - t, SIDE + 0.02), -SIDE, DECK);
    solid(...span(STAIR, SIDE), DECK - t, DECK);
    solid(...span(STAIR, STAIR + t), DECK - t, FOOT);
    solid(...span(HALF, OUT), -OUT, OUT, { top: SILL });
    solid(...span(DOOR, HALF), HALF, OUT, { top: SILL });
    solid(...span(DOOR, DOOR + 0.07), HALF, OUT, { top: HEAD });
    for (const z of [-1, 1]) solid(...span(HALF - 0.02, OUT + 0.02), ...(z < 0 ? [-OUT - 0.02, -HALF + 0.02] : [HALF - 0.02, OUT + 0.02]), { top: CEILING });
  }
  solid(-OUT, OUT, -OUT, -HALF, { top: SILL });
  // The floor, for whoever looks up from below, and the roof, for whoever looks down from the deck.
  solid(-SIDE, SIDE, -SIDE, DECK, { base: ground, gap: floor - ground - 0.2, top: floor - ground });
  solid(-OUT, OUT, -OUT, OUT, { gap: HEAD, top: APEX - 0.3 });

  const { x0, x1, z0, z1, top } = DESK;
  solid(x0, x1, z0, z1, { top, id: 'desk' });
  solid(BUNK.x0, BUNK.x1, BUNK.z0, BUNK.z1, { top: 0.52 });
  solid(FINDER.x - 0.27, FINDER.x + 0.27, FINDER.z - 0.27, FINDER.z + 0.27, { top: FINDER.y });
  solid(STOVE.x - 0.2, STOVE.x + 0.2, STOVE.z - 0.2, STOVE.z + 0.2, { top: 0.6 });
  return boxes;
}

// ------------------------------------------------------------------ the whole thing

export async function buildLookout(world, plan) {
  const { scene, terrain, colliders, config, cabin: { materials } } = world;
  const frame = createFrame(plan);
  const random = createRandom(config.seed + 71);
  const ground = terrain.groundAt(plan.x, plan.z);
  const floor = ground + plan.floor;
  const down = -plan.floor;

  const kit = new Carpentry(random, TILES);
  tower(kit, down);
  railing(kit);
  stair(kit, down);
  walls(kit);
  roof(kit);
  desk(kit);
  bunk(kit);
  finder(kit);
  stove(kit);
  traces(kit);
  fallenDoor(kit, down);
  const group = kit.build(materials);
  group.name = 'lookout';
  group.position.set(plan.x, floor, plan.z);
  group.rotation.y = frame.angle;
  // The map lies the way the land does.
  await loadLettering();
  const map = buildLookoutMap(world, FINDER.r - 0.03);
  map.position.set(FINDER.x, FINDER.y + 0.004, FINDER.z);
  map.rotation.y = -frame.angle;
  group.add(map);
  scene.add(group);

  const solid = {};
  for (const { id, ...box } of solids({ frame, floor, ground })) {
    const item = colliders.addBox(box);
    if (id) solid[id] = item;
  }
  const part = (x0, x1, z0, z1, y, y2) => terrain.addFloor({ frame, x0, x1, z0, z1, y: floor + y, y2: floor + y2, surface: 'boards' });
  part(-STAIR - 0.1, STAIR + 0.1, DECK, FOOT, 0, down);
  part(-SIDE - 0.02, SIDE + 0.02, -SIDE - 0.02, DECK, 0, 0);

  // The doorway is the only hole the mimic can stand in front of.
  const high = { low: SILL, high: HEAD, beyond: true };
  const small = 1.38 - DOOR - 0.12;
  const holes = [
    { kind: 'doorway', x: 0, z: HALF, inward: [0, 0, -1], width: DOOR * 2, low: 0, high: HEAD },
    { kind: 'window', x: HALF, z: 0, inward: [-1, 0, 0], width: 2.76, ...high },
    { kind: 'window', x: 0, z: -HALF, inward: [0, 0, 1], width: 2.76, ...high },
    { kind: 'window', x: -HALF, z: 0, inward: [1, 0, 0], width: 2.76, ...high },
    ...[-1, 1].map((s) => ({ kind: 'window', x: s * (DOOR + 0.12 + small / 2), z: HALF, inward: [0, 0, -1], width: small, ...high })),
  ];
  const openings = holes.map(({ kind, x, z, inward, width, low, high: top, beyond = false }) => {
    const out = frame.toWorld(x - inward[0] * 1.1, z - inward[2] * 1.1);
    return { kind, ...frame.toWorld(x, z), outX: out.x, outZ: out.z, width, low: floor + low, high: floor + top, beyond };
  });
  // The shaders take four: the two small windows count with the doorway between them.
  const light = holes.slice(0, 4).map(({ kind, x, z, inward, width, low, high: top }) => ({
    kind, at: [x, (low + top) / 2, z], inward, width, low, high: top, area: width * (top - low) + (kind === 'doorway' ? small * 2 * (HEAD - SILL) : 0),
  }));

  const spot = (x, z, y) => ({ ...frame.toWorld(x, z), y: floor + y });
  const middle = (DESK.z0 + DESK.z1) / 2;
  return {
    id: 'lookout', frame, floor, height: CEILING, group, solid, openings,
    indoors: { frame, floor, half: [OUT, CEILING, OUT], openings: light },
    near: plan.near, // the stair is long, and the cab in sight from its foot
    shelter: plan.shelter, // windows all round and no door: you hear the forest from every side
    contains: (x, z) => {
      const at = frame.toLocal(x, z);
      return Math.abs(at.x) < HALF && at.z > -HALF && at.z < OUT;
    },
    hidingSpots: [{
      id: 'lookout-desk', kind: 'desk', name: 'desk', words: 'crawl under it', stance: 'crouch',
      position: spot(0, middle, DESK.top / 2),
      target: { ...spot(0, middle, 0.3), halfX: 0.66, halfY: 0.3, halfZ: 0.34, angle: frame.angle },
      front: spot(0, -0.3, 0.78),
      inside: { ...spot(0, -1.16, 0.46), yaw: 180 + frame.turn }, look: { yaw: 48, pitch: 14 },
      solid: solid.desk, leaves: [],
    }],
  };
}
