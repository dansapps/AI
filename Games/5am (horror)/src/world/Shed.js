// Shed.js
// @version 0.9.0
// The ranger's shed: planks, a tin roof, one door, one window that lets the moon
// in, and a workbench with the truck battery on it. Everything in it is Walt's.
//
// Measured in its own metres like the cabin: x along its length, z towards the
// door, y up from the floor, 0,0,0 in the middle of the floor.

import * as THREE from 'three';
import { moving } from '../core/layers.js';
import { createFrame, createRandom } from '../core/math.js';
import { corrugated, makeRoom, makeSolid, plankWall } from './Building.js';
import { between, planking, TILES } from './Cabin.js';
import { Carpentry } from './Carpentry.js';
import { lantern, mug, pipe } from './Furniture.js';
import { rusty } from './Rust.js';

const TURN = Math.PI / 2;
const HALF_X = 1.7; // inside faces of the walls
const HALF_Z = 1.35;
const WALL = 0.1;
const CEILING = 2.16;
const RIDGE = 2.98;
const EAVES = 1.78; // how far from the ridge the roof reaches
const SLOPE = 0.47;
const GABLE = HALF_X + WALL + 0.24;

const DOOR = { kind: 'door', wall: 'front', from: -1.32, to: -0.4, low: 0, high: 1.96 };
const WINDOW = { kind: 'window', wall: 'right', from: -0.78, to: 0.12, low: 1.02, high: 1.72 };
const RAMP = { x0: DOOR.from - 0.02, x1: DOOR.to + 0.02, z0: HALF_Z + WALL, z1: 2.3 };
const LEAF = { width: 0.87, height: 1.93, thick: 0.045, hinge: [DOOR.from + 0.025, 0, HALF_Z + 0.05] };
const BENCH = { x0: -0.5, x1: HALF_X, z0: -HALF_Z, z1: -0.76, top: 0.86 };

const STUD = [0.55, 0.45, 0.34];
const GREY = [0.42, 0.42, 0.4];
const DARK_WOOD = [0.36, 0.27, 0.2];
const WOOD = [0.6, 0.48, 0.36];
const IRON = [0.05, 0.048, 0.047];
const STEEL = [0.24, 0.24, 0.24];
const BLACK = [0.018, 0.018, 0.018];

export const shedPad = (config) => ({ frame: createFrame(config), x0: -2.2, x1: 2.2, z0: -1.9, z1: 2.6, blend: 3.5 });

// ------------------------------------------------------------------ the building

function walls(kit) {
  const [x, z] = [HALF_X + WALL, HALF_Z + WALL];
  const roofAt = (away) => RIDGE - Math.abs(away) * SLOPE - 0.03;
  // Each wall is planned as a wall of the front, then turned. Along the turned
  // ones x runs against the shed's own directions, so their holes are mirrored.
  const sides = [
    { wall: 'front', at: [0, 0, HALF_Z], turn: 0, reach: x, flip: 1 },
    { wall: 'back', at: [0, 0, -HALF_Z], turn: Math.PI, reach: x, flip: -1 },
    { wall: 'right', at: [HALF_X, 0, 0], turn: TURN, reach: z, flip: -1 },
    { wall: 'left', at: [-HALF_X, 0, 0], turn: -TURN, reach: z, flip: 1 },
  ];
  for (const { wall, at, turn, reach, flip } of sides) {
    const holes = [DOOR, WINDOW].filter((h) => h.wall === wall).map((h) => ({ ...h, from: Math.min(h.from * flip, h.to * flip), to: Math.max(h.from * flip, h.to * flip) }));
    const gable = wall === 'left' || wall === 'right';
    kit.within({ at, turn }, () => {
      kit.within({ at: [0, 0, WALL - 0.024] }, () => plankWall(kit, { from: -reach, to: reach, low: -0.14, high: gable ? (u) => roofAt(u) : CEILING + 0.12, holes }));
      const stud = (size, u, y) => kit.board('boards', size, [u, y, WALL / 2 - 0.012], { tint: STUD });
      for (let i = 0; i <= 4; i++) {
        const u = -reach + 0.13 + (i * (reach * 2 - 0.26)) / 4;
        if (!holes.some((h) => u > h.from - 0.06 && u < h.to + 0.06)) stud([0.045, CEILING, 0.074], u, CEILING / 2);
      }
      for (const h of holes) {
        for (const e of [h.from - 0.022, h.to + 0.022]) stud([0.045, CEILING, 0.078], e, CEILING / 2);
        stud([h.to - h.from, 0.05, 0.078], (h.from + h.to) / 2, h.high + 0.025);
        if (h.low) stud([h.to - h.from, 0.045, 0.11], (h.from + h.to) / 2, h.low - 0.022);
        // Trim outside.
        for (const e of [h.from - 0.045, h.to + 0.045]) kit.board('boards', [0.09, h.high - h.low + 0.06, 0.022], [e, (h.high + h.low) / 2, WALL + 0.012], { tint: GREY });
        kit.board('boards', [h.to - h.from + 0.24, 0.1, 0.024], [(h.from + h.to) / 2, h.high + 0.06, WALL + 0.013], { tint: GREY });
        if (h.low) kit.board('boards', [h.to - h.from + 0.22, 0.04, 0.1], [(h.from + h.to) / 2, h.low - 0.02, WALL + 0.04], { tint: GREY, turn: [0.12, 0, 0] });
      }
      // A strip along the floor keeps the draught out.
      for (const [a, b] of between(-reach + WALL, reach - WALL, holes.filter((h) => !h.low))) kit.board('boards', [b - a, 0.09, 0.02], [(a + b) / 2, 0.045, -0.012], { tint: STUD, edge: 0.003 });
    });
  }
  // The window: one crossbar each way, and a pane that is cracked and dirty.
  const [mid, y] = [(WINDOW.from + WINDOW.to) / 2, (WINDOW.low + WINDOW.high) / 2];
  const [wide, high] = [WINDOW.to - WINDOW.from, WINDOW.high - WINDOW.low];
  const pane = HALF_X + WALL * 0.7;
  kit.board('boards', [0.026, high, 0.026], [pane, y, mid], { tint: STUD });
  kit.board('boards', [0.026, 0.026, wide], [pane, y, mid], { tint: STUD });
  kit.board('glass', [0.004, high, wide], [pane + 0.004, y, mid], { edge: 0, spread: 0 });
}

function floorAndRoof(kit) {
  const { random } = kit;
  planking(kit, 'boards', { x0: -HALF_X - 0.02, x1: HALF_X + 0.02, z0: -HALF_Z - 0.02, z1: HALF_Z + WALL, y: 0, wide: 0.2, thick: 0.03, tint: [0.42, 0.36, 0.3], lift: 0.0015 });
  kit.board('boards', [HALF_X * 2 + 0.1, 0.02, HALF_Z * 2 + 0.1], [0, -0.045, 0], { tint: 0.06, edge: 0 });
  planking(kit, 'boards', { x0: -HALF_X - 0.02, x1: HALF_X + 0.02, z0: -HALF_Z - 0.02, z1: HALF_Z + 0.02, y: CEILING + 0.03, wide: 0.22, thick: 0.024, tint: [0.42, 0.34, 0.27] });
  for (const x of [-1.25, -0.42, 0.42, 1.25]) kit.board('boards', [0.05, 0.12, HALF_Z * 2 + 0.1], [x, CEILING - 0.055, 0], { tint: STUD });
  for (const x of [-HALF_X, HALF_X]) for (const z of [-HALF_Z, HALF_Z]) kit.stones([0.32, 0.4, 0.32], [x, -0.24, z], { tint: 0.7, rough: 0.05 });
  // The roof: two slopes of old tin, and boards under it at the edges.
  const angle = Math.atan(SLOPE);
  const long = EAVES / Math.cos(angle);
  for (const side of [-1, 1]) {
    kit.within({ at: [0, RIDGE - (EAVES * SLOPE) / 2, side * (EAVES / 2)], turn: [side * angle, 0, 0] }, () => {
      for (const s of [-1, 1]) kit.within({ at: [s * GABLE * 0.495, 0.014 + s * 0.004, 0], turn: random.range(-0.004, 0.004) }, () => corrugated(kit, GABLE * 1.02, long));
      for (const e of [-1, 1]) kit.board('boards', [0.03, 0.12, long], [e * (GABLE - 0.02), -0.06, 0], { tint: GREY });
      kit.board('boards', [GABLE * 2 - 0.08, 0.018, long - 0.04], [0, -0.016, 0], { tint: [0.24, 0.22, 0.2], edge: 0 });
      kit.board('boards', [GABLE * 2, 0.1, 0.024], [0, -0.05, side * (long / 2 - 0.02)], { tint: GREY });
    });
  }
  for (const side of [-1, 1]) kit.board('rusty', [GABLE * 2 + 0.02, 0.006, 0.17], [0, RIDGE + 0.015, side * 0.075], { turn: [side * angle, 0, 0], tint: [0.15, 0.155, 0.155], edge: 0 });
}

function ramp(kit, drop) {
  const long = RAMP.z1 - RAMP.z0;
  const angle = Math.atan2(drop, long);
  kit.within({ at: [(RAMP.x0 + RAMP.x1) / 2, -drop / 2 - 0.018, (RAMP.z0 + RAMP.z1) / 2], turn: [angle, 0, 0] }, () => {
    for (let i = 0; i < 6; i++) kit.board('boards', [RAMP.x1 - RAMP.x0, 0.034, long / 6 - 0.008], [0, 0, -long / 2 + ((i + 0.5) * long) / 6], { tint: GREY, edge: 0.005, spread: 0.16 });
  });
}

// Like the cabin's door it hangs from 0,0,0 and reaches along +x, outdoors at +z.
function doorLeaf(kit) {
  const { width, height, thick } = LEAF;
  const face = (n) => (n.z > 0.3 ? [0.4, 0.41, 0.4] : [0.5, 0.41, 0.31]);
  for (let i = 0; i < 5; i++) kit.board('boards', [width / 5 - 0.003, height, 0.026], [(width * (i + 0.5)) / 5, height / 2 + 0.012, thick - 0.013], { tint: face, edge: 0.004, spread: 0.14 });
  for (const y of [0.28, 1.68]) kit.board('boards', [width - 0.08, 0.12, 0.022], [width / 2, y, 0.008], { tint: [0.5, 0.41, 0.31], edge: 0.005 });
  const [run, rise] = [width - 0.2, 1.68 - 0.28 - 0.12];
  kit.board('boards', [Math.hypot(run, rise) - 0.05, 0.11, 0.02], [width / 2, 0.98, 0.009], { turn: [0, 0, Math.atan2(rise, run)], tint: [0.5, 0.41, 0.31], edge: 0.005 });
  for (const y of [0.28, 1.68]) kit.board('rusty', [0.46, 0.045, 0.006], [0.23, y, thick + 0.002], { tint: IRON, edge: 0.002 });
  for (const [z, out] of [[0, -1], [thick, 1]]) {
    kit.shape('iron', pipe([[0, 0.075, 0], [0, 0.06, out * 0.04], [0, -0.06, out * 0.04], [0, -0.075, 0]], 0.007), [width - 0.08, 0.98, z], { tint: IRON });
  }
  // The hasp hangs open. Whoever was here last did not lock up.
  kit.board('rusty', [0.13, 0.034, 0.004], [width - 0.05, 1.2, thick + 0.012], { tint: STEEL, turn: [0, -0.5, 0], edge: 0.001 });
}

// ------------------------------------------------------------------ what is in it

function bench(kit) {
  const { random } = kit;
  const { x0, x1, z0, z1, top } = BENCH;
  const [wide, mid] = [x1 - x0, (x0 + x1) / 2];
  for (let i = 0; i < 3; i++) kit.board('boards', [wide, 0.045, (z1 - z0) / 3 - 0.003], [mid, top - 0.022, z0 + ((i + 0.5) * (z1 - z0)) / 3], { tint: [0.5, 0.41, 0.32], edge: 0.006, spread: 0.12 });
  for (const x of [x0 + 0.06, mid, x1 - 0.06]) for (const z of [z0 + 0.06, z1 - 0.06]) kit.board('boards', [0.08, top - 0.045, 0.08], [x, (top - 0.045) / 2, z], { tint: WOOD, edge: 0.006 });
  kit.board('boards', [wide - 0.1, 0.1, 0.03], [mid, top - 0.1, z1 - 0.03], { tint: WOOD });
  kit.board('boards', [wide - 0.08, 0.024, z1 - z0 - 0.1], [mid, 0.24, (z0 + z1) / 2], { tint: DARK_WOOD }); // shelf below
  // Paint tins, a toolbox and a coil of hose on the shelf below.
  const colours = [[0.05, 0.085, 0.045], [0.3, 0.17, 0.02], [0.17, 0.03, 0.02], [0.3, 0.3, 0.28]];
  for (let i = 0; i < 4; i++) {
    const at = [x0 + 0.2 + i * 0.2, 0.252 + (i === 3 ? 0.17 : 0), -1.12 + random.range(-0.05, 0.05)];
    if (i === 3) at[0] = x0 + 0.29;
    kit.turned('rusty', [[0, 0.165], [0.07, 0.165], [0.074, 0.17], [0.078, 0.166], [0.078, 0.004], [0, 0]], at, { tint: STEEL, sides: 18 });
    kit.turned('paint', [[0.0786, 0.14], [0.0786, 0.03]], at, { tint: colours[i], sides: 18 });
  }
  kit.within({ at: [0.72, 0.252, -1.06], turn: 0.08 }, () => {
    const red = [0.2, 0.026, 0.016];
    kit.board('rusty', [0.46, 0.17, 0.2], [0, 0.085, 0], { tint: red, edge: 0.006 });
    kit.board('rusty', [0.47, 0.05, 0.21], [0, 0.19, 0], { tint: red, edge: 0.014 });
    kit.shape('iron', pipe([[-0.08, 0.21, 0], [-0.07, 0.25, 0], [0.07, 0.25, 0], [0.08, 0.21, 0]], 0.007), [0, 0, 0], { tint: IRON });
    for (const x of [-0.15, 0.15]) kit.board('iron', [0.035, 0.05, 0.008], [x, 0.165, 0.105], { tint: STEEL, edge: 0.002 });
  });
  for (let i = 0; i < 4; i++) kit.shape('paint', new THREE.TorusGeometry(0.15 - i * 0.004, 0.011, 6, 26).rotateX(TURN), [1.35, 0.265 + i * 0.021, -1.05], { tint: BLACK });
}

function vise(kit) {
  // At the end of the bench by the door, jaws open.
  const blue = [0.03, 0.05, 0.075];
  kit.within({ at: [-0.32, BENCH.top, -0.86] }, () => {
    kit.turned('rusty', [[0.075, 0], [0.075, 0.018], [0.045, 0.035], [0.045, 0.06], [0, 0.06]], [0, 0, 0], { tint: blue });
    kit.board('rusty', [0.075, 0.07, 0.17], [0, 0.09, -0.02], { tint: blue, edge: 0.012 });
    for (const z of [-0.03, 0.075]) kit.board('rusty', [0.14, 0.085, 0.04], [0, 0.15, z], { tint: blue, edge: 0.008 });
    for (const z of [-0.008, 0.053]) kit.board('iron', [0.13, 0.028, 0.006], [0, 0.178, z], { tint: STEEL, edge: 0.001 });
    kit.log([0, 0.095, 0.06], [0, 0.095, 0.19], 0.013, { material: 'iron', ends: 'iron', tint: STEEL, sides: 10, uneven: 0, bend: 0 });
    kit.log([-0.09, 0.07, 0.18], [0.09, 0.12, 0.18], 0.006, { material: 'iron', ends: 'iron', tint: STEEL, sides: 8, uneven: 0, bend: 0 });
  });
}

// A flat piece with this outline, [x, y] in metres, standing against the wall.
function cutout(kit, material, points, thick, at, options) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  kit.shape(material, new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }), at, options);
}

function tools(kit) {
  // Over the bench, on a board with a nail for each. One nail is empty.
  const back = -HALF_Z + 0.004;
  kit.board('boards', [1.5, 0.62, 0.016], [0.52, 1.5, back + 0.004], { tint: [0.38, 0.31, 0.25], edge: 0.003 });
  const nail = (x, y) => kit.log([x, y, back], [x, y + 0.006, back + 0.05], 0.0028, { material: 'iron', ends: null, tint: STEEL, sides: 6, uneven: 0, bend: 0 });
  const face = back + 0.016;
  // Handsaw.
  cutout(kit, 'rusty', [[0, 0], [0.42, 0.05], [0.42, 0.075], [0, 0.125]], 0.0016, [-0.14, 1.63, face], { tint: STEEL });
  cutout(kit, 'boards', [[0, -0.02], [-0.05, -0.035], [-0.105, -0.01], [-0.115, 0.05], [-0.095, 0.12], [-0.02, 0.135], [0.02, 0.12], [0.015, 0]], 0.02, [-0.13, 1.63, face - 0.004], { tint: WOOD });
  nail(-0.17, 1.735);
  // Hammer, hanging by its head.
  kit.log([0.44, 1.42, face + 0.014], [0.44, 1.71, face + 0.014], 0.0135, { material: 'boards', ends: null, tint: WOOD, sides: 10, uneven: 0.02, bend: 0 });
  kit.board('rusty', [0.115, 0.03, 0.028], [0.45, 1.72, face + 0.014], { tint: STEEL, edge: 0.005 });
  nail(0.42, 1.703);
  nail(0.46, 1.703);
  // Spanners, from large to small.
  for (let i = 0; i < 5; i++) {
    const [x, long] = [0.62 + i * 0.075, 0.27 - i * 0.032];
    kit.board('rusty', [0.018 - i * 0.0015, long, 0.006], [x, 1.7 - long / 2, face + 0.005], { tint: STEEL, edge: 0.002 });
    kit.turned('rusty', [[0.009, -0.004], [0.02 - i * 0.002, -0.004], [0.02 - i * 0.002, 0.004], [0.009, 0.004]], [x, 1.7, face + 0.005], { turn: [TURN, 0, 0], tint: STEEL, sides: 12 });
    kit.shape('rusty', new THREE.TorusGeometry(0.016 - i * 0.0015, 0.006, 6, 12, 4.4).rotateZ(TURN + 0.95 + Math.PI), [x, 1.7 - long - 0.012, face + 0.006], { tint: STEEL });
    nail(x, 1.703);
  }
  nail(1.05, 1.7); // the empty one
  // A coil of rope.
  for (let i = 0; i < 5; i++) kit.shape('canvas', new THREE.TorusGeometry(0.105 + Math.sin(i * 2) * 0.007, 0.0085, 6, 28).scale(0.85, 1.15, 1), [1.19 + i * 0.004, 1.585, face + 0.01 + i * 0.013], { tint: [0.36, 0.29, 0.18] });
  nail(1.19, 1.7);
}

function onTheBench(kit) {
  const y = BENCH.top;
  // A thermos and a cup, still where he put them.
  const green = [0.035, 0.055, 0.035];
  kit.turned('paint', [[0, 0], [0.042, 0], [0.044, 0.006], [0.044, 0.2], [0.034, 0.225]], [1.13, y, -1.16], { tint: green });
  kit.turned('iron', [[0.034, 0.222], [0.036, 0.226], [0.036, 0.275], [0.03, 0.283], [0, 0.284]], [1.13, y, -1.16], { tint: STEEL });
  mug(kit, [1.0, y, -1.01], [0.42, 0.41, 0.37]);
  // His hand radio in its charger. The little lamp is out.
  kit.within({ at: [1.42, y, -1.12], turn: -0.35 }, () => {
    kit.board('paint', [0.1, 0.045, 0.12], [0, 0.022, 0], { tint: BLACK, edge: 0.008 });
    kit.board('paint', [0.06, 0.16, 0.036], [0, 0.12, -0.01], { tint: [0.03, 0.03, 0.03], edge: 0.006, turn: [-0.12, 0, 0] });
    for (let i = 0; i < 4; i++) kit.board('paint', [0.036, 0.004, 0.002], [0, 0.1 + i * 0.01, 0.0105 - i * 0.0012], { tint: 0.004, edge: 0, turn: [-0.12, 0, 0] });
    kit.log([-0.018, 0.19, -0.02], [-0.02, 0.34, -0.038], 0.0045, { material: 'paint', ends: 'paint', tint: BLACK, sides: 8, uneven: 0, bend: 0 });
    kit.turned('paint', [[0.008, 0], [0.007, 0.014], [0, 0.014]], [0.014, 0.196, -0.02], { tint: BLACK, sides: 10 });
  });
  // Pencil, a rag, and a few bolts in a lid.
  kit.log([0.2, y + 0.004, -0.92], [0.33, y + 0.004, -0.87], 0.0035, { material: 'paint', ends: null, tint: [0.45, 0.25, 0.03], sides: 6, bend: 0, uneven: 0 });
  kit.sheet('canvas', [0.24, 0.2], [14, 10], (u, v) => [(u - 0.5) * 0.24, 0.006 + 0.014 * Math.max(0, Math.sin(u * 9 + v * 4) + Math.sin(v * 11 - u * 3)), (v - 0.5) * 0.2], [0.86, y, -0.87], { tint: [0.055, 0.06, 0.066], turn: 0.4 });
  kit.turned('iron', [[0.049, 0], [0.048, 0.014], [0.047, 0.014], [0.045, 0.002], [0, 0.002]], [-0.05, y, -1.2], { tint: STEEL });
  for (let i = 0; i < 6; i++) kit.turned('rusty', [[0, 0.007], [0.007, 0.007], [0.007, 0], [0, 0]], [-0.05 + Math.sin(i * 2.4) * 0.026, y + 0.003, -1.2 + Math.cos(i * 2.4) * 0.026], { tint: STEEL, sides: 6 });
}

function theFrontCorner(kit) {
  // Pegs to the right of the door, facing into the room: his coat and his hat.
  const wall = HALF_Z - 0.002;
  kit.within({ at: [0.62, 1.68, wall], turn: Math.PI }, () => {
    kit.board('boards', [1.1, 0.1, 0.022], [0, 0, 0.012], { tint: [0.45, 0.36, 0.28], edge: 0.005 });
    for (const x of [-0.42, -0.14, 0.14, 0.42]) kit.log([x, 0, 0.02], [x, 0.022, 0.1], 0.009, { material: 'boards', ends: null, tint: WOOD, sides: 8, uneven: 0 });
    // The hat: a flat brim and a pinched crown, hung by its crown.
    kit.within({ at: [0.42, 0.015, 0.09], turn: [1.2, 0.1, 0] }, () => {
      const felt = [0.21, 0.155, 0.085];
      kit.turned('canvas', [[0.09, 0.004], [0.19, 0.0], [0.195, 0.004], [0.19, 0.009], [0.095, 0.012], [0.09, 0.05], [0.082, 0.1], [0.05, 0.125], [0, 0.118]], [0, 0, 0], { tint: felt, sides: 28 });
      kit.turned('canvas', [[0.0945, 0.012], [0.0925, 0.036]], [0, 0, 0], { tint: [0.05, 0.03, 0.018], sides: 28 });
    });
    // The coat, a heavy green one.
    kit.sheet('canvas', [1.1, 0.95], [56, 22], (u, v) => {
      const a = u * Math.PI * 2;
      const wide = 0.06 + 0.17 * Math.min(1, v / 0.18) ** 0.8 + v * 0.03;
      const fold = (0.02 * Math.sin(a * 6 + v * 2) + 0.01 * Math.sin(a * 11 - v * 5)) * v;
      return [-0.14 + Math.sin(a) * (wide + fold), -v * 0.95 + 0.012 * Math.sin(a * 5) * v, 0.09 + Math.cos(a) * (0.035 + 0.04 * Math.min(1, v * 3) + fold)];
    }, [0, 0.02, 0], { tint: [0.055, 0.065, 0.04] });
    for (const s of [-1, 1]) {
      const arm = new THREE.CatmullRomCurve3([[0.16, -0.12, 0.09], [0.23, -0.25, 0.1], [0.255, -0.48, 0.115], [0.25, -0.7, 0.12]].map(([x, y, z]) => new THREE.Vector3(-0.14 + x * s, y, z)));
      kit.sheet('canvas', [0.4, 0.62], [14, 16], (u, v) => {
        const c = arm.getPoint(v);
        const a = u * Math.PI * 2;
        const r = 0.052 + 0.006 * Math.sin(v * 30 + a * 2) * Math.max(0, 1 - Math.abs(v - 0.5) * 3);
        return [c.x + Math.sin(a) * r, c.y - 0.01 * Math.cos(a), c.z + Math.cos(a) * r * 0.75];
      }, [0, 0, 0], { tint: [0.055, 0.065, 0.04] });
    }
  });
  // A shovel and a rake lean in the corner by the window.
  const handle = (from, to) => kit.log(from, to, 0.0145, { material: 'boards', ends: null, tint: WOOD, sides: 9, uneven: 0.02, bend: 0.006 });
  handle([1.45, 0.24, 1.12], [1.62, 1.5, 1.28]);
  cutout(kit, 'rusty', [[-0.1, 0.02], [-0.085, -0.2], [0, -0.28], [0.085, -0.2], [0.1, 0.02]], 0.004, [1.44, 0.285, 1.105], { tint: STEEL, turn: [0.12, 0.5, -0.13] });
  handle([1.18, 0.05, 1.2], [1.3, 1.62, 1.3]);
  kit.board('rusty', [0.36, 0.022, 0.012], [1.18, 0.06, 1.2], { tint: STEEL, turn: [0, 0.12, 0] });
  for (let i = 0; i < 11; i++) kit.board('rusty', [0.007, 0.007, 0.08], [1.01 + i * 0.034, 0.055, 1.18], { tint: STEEL, edge: 0 });
  // A stack of old signs from the road.
  for (const [i, tint] of [[0, [0.2, 0.13, 0.02]], [1, [0.04, 0.07, 0.045]], [2, [0.3, 0.29, 0.26]]]) {
    kit.board('rusty', [0.52 - i * 0.05, 0.42 + i * 0.05, 0.006], [0.45 + i * 0.05, 0.215 + i * 0.024, HALF_Z - 0.05 - i * 0.035], { tint, turn: [0.12 + i * 0.03, 0, 0.02 * i], edge: 0.002 });
  }
}

function theLeftWall(kit) {
  // A shelf that ends where the open door comes, with a dead lantern on it.
  const x = -HALF_X + 0.1;
  kit.board('boards', [0.2, 0.024, 1.3], [x, 1.62, -0.58], { tint: WOOD, edge: 0.004 });
  // The door never reaches this end of the wall: a crate, and a sack of sand.
  kit.within({ at: [-1.42, 0, -1.05], turn: 0.06 }, () => {
    for (const z of [-0.2, 0.2]) for (const y of [0.07, 0.2, 0.33]) kit.board('boards', [0.46, 0.11, 0.016], [0, y, z], { tint: [0.5, 0.42, 0.33], edge: 0.003 });
    for (const s of [-0.222, 0.222]) for (const y of [0.07, 0.2, 0.33]) kit.board('boards', [0.016, 0.11, 0.39], [s, y, 0], { tint: [0.5, 0.42, 0.33], edge: 0.003 });
    kit.board('boards', [0.43, 0.012, 0.38], [0, 0.03, 0], { tint: DARK_WOOD, edge: 0 });
    for (let i = 0; i < 3; i++) kit.log([-0.17, 0.32 + i * 0.012, -0.1 + i * 0.09], [0.2, 0.36, -0.12 + i * 0.1], 0.028, { material: 'paint', ends: 'paint', tint: [0.26, 0.05, 0.02], sides: 10, uneven: 0, bend: 0 }); // road flares, long expired
  });
  kit.within({ at: [x, 1.632, -0.7], turn: 0.7 }, () => lantern(kit));
}

function solids() {
  const thick = WALL;
  const [x, z] = [HALF_X + thick, HALF_Z + thick];
  const list = [
    { x0: -x, x1: DOOR.from, z0: HALF_Z, z1: z, top: CEILING }, { x0: DOOR.to, x1: x, z0: HALF_Z, z1: z, top: CEILING },
    { x0: DOOR.from, x1: DOOR.to, z0: HALF_Z, z1: z, top: CEILING, gap: DOOR.high },
    { x0: -x, x1: x, z0: -z, z1: -HALF_Z, top: CEILING },
    { x0: -x, x1: -HALF_X, z0: -z, z1: z, top: CEILING },
    { x0: HALF_X, x1: x, z0: -z, z1: WINDOW.from, top: CEILING }, { x0: HALF_X, x1: x, z0: WINDOW.to, z1: z, top: CEILING },
    { x0: HALF_X, x1: x, z0: WINDOW.from, z1: WINDOW.to, top: WINDOW.low }, { x0: HALF_X, x1: x, z0: WINDOW.from, z1: WINDOW.to, top: CEILING, gap: WINDOW.high },
    { x0: -x, x1: x, z0: -z, z1: z, top: RIDGE, gap: CEILING }, // the roof
    { x0: BENCH.x0, x1: BENCH.x1, z0: BENCH.z0, z1: BENCH.z1, top: BENCH.top },
    { x0: -HALF_X, x1: -1.18, z0: -HALF_Z, z1: -0.83, top: 0.4 }, // crate
    { x0: 1.05, x1: HALF_X, z0: 1.0, z1: HALF_Z, top: 1.5 }, // shovel and rake
    { x0: 0.15, x1: 0.85, z0: 1.2, z1: HALF_Z, top: 0.45 }, // signs
  ];
  return list;
}

export async function buildShed({ scene, terrain, colliders, atmosphere, cabin, config }, plan) {
  const frame = createFrame(plan);
  const random = createRandom(config.seed + 101);
  const floor = terrain.groundAt(plan.x, plan.z) + plan.floor;
  const materials = { ...cabin.materials, rusty: rusty(cabin.materials, atmosphere) };

  const kit = new Carpentry(random, TILES);
  walls(kit);
  floorAndRoof(kit);
  ramp(kit, plan.floor);
  bench(kit);
  vise(kit);
  tools(kit);
  onTheBench(kit);
  theFrontCorner(kit);
  theLeftWall(kit);
  const group = kit.build(materials);
  group.name = 'shed';
  group.position.set(plan.x, floor, plan.z);
  group.rotation.y = frame.angle;

  const leafKit = new Carpentry(random, TILES);
  doorLeaf(leafKit);
  const leaf = leafKit.build(materials);
  leaf.position.set(...LEAF.hinge);
  moving(leaf);
  group.add(leaf);
  scene.add(group);

  makeSolid(colliders, { frame, floor }, solids());
  terrain.addFloor({ frame, ...RAMP, y: floor, y2: floor - plan.floor, surface: 'boards' });
  terrain.addFloor({ frame, x0: -HALF_X, x1: HALF_X, z0: -HALF_Z, z1: RAMP.z0, y: floor, surface: 'boards' });

  const room = makeRoom({ frame, floor }, { half: [HALF_X, HALF_Z], height: CEILING + 0.03, wall: WALL - 0.012, holes: [WINDOW, DOOR] });
  const [hx, hy, hz] = LEAF.hinge;
  const doors = [{
    id: 'shed', name: 'shed door', leaf, hinge: { ...frame.toWorld(hx, hz), y: floor + hy }, angle: frame.angle,
    width: LEAF.width, height: LEAF.height, thick: LEAF.thick,
    opening: 1, // which of the ways in it closes
    wall: HALF_Z,
  }];
  return { id: 'shed', frame, floor, group, materials, ...room, doors };
}
