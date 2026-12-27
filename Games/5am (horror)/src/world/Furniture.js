// Furniture.js
// @version 0.9.0
// Everything that stands, hangs or lies in the cabin, in the cabin's own
// measurements (see Cabin.js). Returns the footprints of the solid pieces.

import * as THREE from 'three';

const TURN = Math.PI / 2;
const DARK_WOOD = [0.36, 0.27, 0.2];
const WOOD = [0.62, 0.5, 0.38];
const IRON = [0.05, 0.048, 0.047];
const BONE = [0.5, 0.43, 0.33];

export const pipe = (points, radius, sides = 8, segments = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), segments, radius, sides);

function couch(kit) {
  const fabric = [0.085, 0.095, 0.06];
  const leg = (x, z) => kit.board('boards', [0.06, 0.13, 0.06], [x, 0.065, z], { tint: DARK_WOOD });
  for (const x of [-0.9, 0.9]) for (const z of [-0.36, 0.36]) leg(x, z);
  kit.board('boards', [1.96, 0.15, 0.8], [0, 0.2, 0], { tint: DARK_WOOD, edge: 0.012 });
  for (const x of [-0.9, 0.9]) kit.cushion('canvas', [0.22, 0.42, 0.9], [x, 0.44, 0.0], { tint: fabric, round: 6 });
  kit.cushion('canvas', [1.98, 0.56, 0.2], [0, 0.6, -0.37], { tint: fabric, turn: [-0.13, 0, 0], round: 7 });
  for (const [x, sag] of [[-0.392, 0.02], [0.392, -0.01]]) {
    kit.cushion('canvas', [0.78, 0.19, 0.72], [x, 0.37 - sag * 0.4, 0.06], { tint: fabric, full: 0.15, dents: 0.05 });
    kit.cushion('canvas', [0.76, 0.44, 0.18], [x, 0.63, -0.23], { tint: fabric, turn: [-0.24, 0, sag], full: 0.16, dents: 0.04 });
  }
  kit.cushion('canvas', [0.5, 0.15, 0.38], [0.66, 0.54, 0.05], { tint: [0.42, 0.39, 0.33], turn: [0.1, 0.35, 0.12], round: 3.4, dents: 0.05 }); // pillow
  // A blanket thrown over the back and one arm.
  const path = [[0.2, 0.475], [-0.02, 0.5], [-0.13, 0.66], [-0.22, 0.88], [-0.36, 0.905], [-0.48, 0.86], [-0.5, 0.6], [-0.515, 0.3]];
  const line = new THREE.CatmullRomCurve3(path.map(([z, y]) => new THREE.Vector3(0, y, z)));
  kit.sheet('plaid', [0.92, 1.5], [22, 34], (u, v) => {
    const p = line.getPoint(Math.min(1, Math.max(0, v)));
    const fold = Math.sin(u * 17 + v * 5) * 0.011 + Math.sin(u * 7 - v * 9) * 0.008;
    return [-0.62 + (u - 0.5) * 0.92 + Math.sin(v * 6) * 0.025 + v * 0.06, p.y + fold + 0.012, p.z + fold * 0.6];
  }, [0, 0, 0], { tint: 0.8 });
}

function rug(kit) {
  const sheet = new THREE.PlaneGeometry(1.55, 2.1, 14, 18).rotateX(-TURN);
  const p = sheet.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    const edge = Math.max(Math.abs(x) / 0.775, Math.abs(z) / 1.05);
    p.setY(i, 0.009 + Math.max(0, Math.sin(x * 3.1 + z * 2.3)) * 0.004 + Math.max(0, edge - 0.93) * 0.05 * Math.max(0, Math.sin(z * 4 + x)));
  }
  sheet.computeVertexNormals();
  kit.shape('rug', sheet, [0, 0, 0], { tint: 0.75, spread: 0 });
}

export function mug(kit, at, tint) {
  kit.turned('enamel', [[0, 0.004], [0.034, 0.004], [0.038, 0.01], [0.04, 0.085], [0.0415, 0.088], [0.038, 0.086], [0.036, 0.012], [0, 0.01]], at, { tint });
  kit.shape('enamel', pipe([[0.036, 0.07, 0], [0.064, 0.066, 0], [0.066, 0.036, 0], [0.036, 0.024, 0]], 0.005), at, { tint, turn: kit.random.range(0, 6) });
}

function book(kit, size, at, tint, turn) {
  kit.board('paint', size, at, { tint, turn, edge: 0.003, spread: 0.02 });
  kit.within({ at, turn }, () => kit.board('paint', [size[0] - 0.008, size[1] - 0.008, size[2]], [0.005, 0, 0], { tint: [0.45, 0.4, 0.3], edge: 0.001 }));
}

function sideTable(kit) {
  kit.log([0, 0, 0], [0, 0.45, 0], 0.2, { material: 'bark', tint: 0.75, sides: 16, uneven: 0.05, endTint: 0.95 });
  mug(kit, [0.06, 0.45, -0.05], [0.5, 0.48, 0.42]);
  book(kit, [0.13, 0.024, 0.19], [-0.07, 0.463, 0.05], [0.12, 0.05, 0.03], 0.5);
}

export function lantern(kit) {
  const shell = [0.13, 0.03, 0.02];
  kit.turned('paint', [[0, 0], [0.072, 0], [0.076, 0.008], [0.074, 0.05], [0.058, 0.062], [0.036, 0.07], [0.034, 0.082], [0, 0.084]], [0, 0, 0], { tint: shell });
  kit.turned('glass', [[0.032, 0.08], [0.048, 0.1], [0.055, 0.135], [0.047, 0.175], [0.034, 0.2]], [0, 0, 0], { spread: 0 });
  kit.turned('paint', [[0.036, 0.198], [0.044, 0.2], [0.044, 0.212], [0.03, 0.226], [0.03, 0.24], [0.02, 0.25], [0, 0.252]], [0, 0, 0], { tint: shell });
  for (const s of [-1, 1]) kit.shape('iron', pipe([[s * 0.07, 0.045, 0], [s * 0.078, 0.1, 0], [s * 0.075, 0.18, 0], [s * 0.045, 0.215, 0]], 0.0035, 6), [0, 0, 0], { tint: IRON });
  kit.turned('iron', [[0, 0.084], [0.012, 0.084], [0.01, 0.1], [0, 0.102]], [0, 0, 0], { tint: IRON, sides: 10 });
  kit.shape('iron', pipe([[-0.076, 0.15, 0], [-0.07, 0.26, 0], [0, 0.315, 0], [0.07, 0.26, 0], [0.076, 0.15, 0]], 0.0022, 6), [0, 0, 0], { tint: IRON });
}

// The ranger's two-way radio. Its set stands on the desk, facing +z.
function radio(kit) {
  const shell = [0.075, 0.085, 0.06];
  const black = [0.018, 0.018, 0.018];
  kit.board('paint', [0.36, 0.19, 0.23], [0, 0.103, 0], { tint: shell, edge: 0.009, spread: 0.02 });
  for (const x of [-0.14, 0.14]) for (const z of [-0.08, 0.08]) kit.board('paint', [0.03, 0.012, 0.03], [x, 0.005, z], { tint: black });
  kit.board('paint', [0.15, 0.13, 0.006], [-0.09, 0.105, 0.115], { tint: black, edge: 0.002 }); // speaker
  for (let i = 0; i < 9; i++) kit.board('iron', [0.142, 0.005, 0.006], [-0.09, 0.052 + i * 0.0132, 0.1185], { tint: [0.12, 0.12, 0.11], edge: 0.001 });
  kit.board('enamel', [0.1, 0.048, 0.004], [0.095, 0.15, 0.1155], { tint: [0.42, 0.37, 0.25], edge: 0.001 }); // dial
  kit.board('paint', [0.0025, 0.04, 0.002], [0.078, 0.15, 0.1185], { tint: [0.3, 0.02, 0.01], edge: 0 });
  for (let i = 0; i < 9; i++) kit.board('paint', [0.0014, i % 2 ? 0.008 : 0.014, 0.001], [0.055 + i * 0.01, 0.164, 0.118], { tint: black, edge: 0 });
  const knob = [[0, 0.02], [0.013, 0.02], [0.0155, 0.017], [0.0165, 0.001], [0, 0]];
  for (const [x, y, s] of [[0.062, 0.075, 1.25], [0.12, 0.09, 0.8], [0.12, 0.048, 0.8]]) kit.within({ at: [x, y, 0.115], turn: [TURN, 0, 0], scale: s }, () => kit.turned('paint', knob, [0, 0, 0], { tint: black, sides: 14 }));
  kit.shape('iron', pipe([[-0.1, 0.198, 0], [-0.096, 0.232, 0], [0.096, 0.232, 0], [0.1, 0.198, 0]], 0.0055), [0, 0, 0], { tint: IRON });
  // Hand microphone on its curly lead.
  const curl = Array.from({ length: 120 }, (_, i) => {
    const t = i / 119;
    const a = t * Math.PI * 2 * 14;
    return [0.17 + t * 0.12 + Math.cos(a) * 0.008, 0.03 + Math.sin(a) * 0.008 + Math.sin(t * Math.PI) * -0.012 + 0.0, 0.1 + t * 0.09];
  });
  kit.shape('paint', pipe(curl, 0.0022, 5, 420), [0, 0, 0], { tint: black });
  kit.cushion('paint', [0.06, 0.034, 0.088], [0.3, 0.02, 0.215], { tint: black, round: 5, turn: 0.5, dents: 0, step: 0.02 });
  // Aerial wire up to the window frame.
  kit.shape('paint', pipe([[0.15, 0.17, -0.115], [0.2, 0.3, -0.16], [0.24, 0.62, -0.165], [0.24, 1.2, -0.17]], 0.002, 5), [0, 0, 0], { tint: black });
}

function desk(kit) {
  const { random } = kit;
  const top = 0.74;
  for (let i = 0; i < 4; i++) kit.board('boards', [1.32, 0.034, 0.149], [0, top - 0.017, -0.225 + i * 0.15], { tint: WOOD, edge: 0.006 });
  for (const x of [-0.6, 0.6]) for (const z of [-0.25, 0.25]) kit.board('boards', [0.06, top - 0.034, 0.06], [x, (top - 0.034) / 2, z], { tint: WOOD, edge: 0.006 });
  for (const [w, x] of [[0.64, -0.28], [0.12, 0.54]]) kit.board('boards', [w, 0.12, 0.022], [x, top - 0.095, 0.262], { tint: WOOD });
  for (const [h, y] of [[0.018, top - 0.043], [0.016, top - 0.147]]) kit.board('boards', [0.44, h, 0.022], [0.26, y, 0.262], { tint: WOOD, edge: 0.002 });
  for (const x of [-0.6, 0.6]) kit.board('boards', [0.022, 0.12, 0.5], [x, top - 0.095, 0], { tint: WOOD });
  kit.within({ at: [-0.3, top, -0.12], turn: 0.22 }, () => radio(kit));
  kit.sheet('paint', [0.21, 0.29], [5, 6], (u, v) => [(u - 0.5) * 0.21, 0.001 + Math.sin(u * 3 + v * 2) * 0.001, (v - 0.5) * 0.29], [0.15, top + 0.001, 0.02], { turn: -0.3, tint: [0.55, 0.51, 0.41], spread: 0.05 }); // under the letter
  kit.log([0.3, top + 0.004, 0.12], [0.42, top + 0.004, 0.2], 0.0035, { material: 'paint', ends: null, tint: [0.45, 0.25, 0.03], sides: 6, bend: 0, uneven: 0 }); // pencil
}

// The desk's drawer, a thing of its own because it slides. 0,0,0 is the middle
// of its floor, and it comes out towards +z.
export const DRAWER = { at: [0.41, 0.612, -2.4], half: [0.23, 0.05, 0.02], front: 0.205 };

export function drawer(kit) {
  const wood = [0.56, 0.44, 0.33];
  kit.board('boards', [0.46, 0.09, 0.02], [0, 0.036, DRAWER.front], { tint: wood, edge: 0.004 });
  kit.board('boards', [0.42, 0.008, 0.39], [0, -0.002, 0], { tint: DARK_WOOD, edge: 0.001 });
  for (const x of [-0.206, 0.206]) kit.board('boards', [0.01, 0.066, 0.39], [x, 0.03, 0], { tint: wood, edge: 0.001 });
  kit.board('boards', [0.42, 0.066, 0.01], [0, 0.03, -0.19], { tint: wood, edge: 0.001 });
  kit.within({ at: [0, 0.036, DRAWER.front + 0.009], turn: [TURN, 0, 0] }, () => kit.turned('iron', [[0, 0.024], [0.012, 0.02], [0.013, 0.014], [0.006, 0.006], [0.006, 0]], [0, 0, 0], { tint: IRON, sides: 12 }));
  kit.board('iron', [0.022, 0.03, 0.002], [0.085, 0.036, DRAWER.front + 0.0105], { tint: [0.28, 0.2, 0.08], edge: 0.0005 }); // lock plate
  kit.board('paint', [0.0035, 0.01, 0.002], [0.085, 0.035, DRAWER.front + 0.0115], { tint: 0.004, edge: 0 });
}

function chair(kit) {
  const seat = 0.45;
  for (let i = 0; i < 3; i++) kit.board('boards', [0.42, 0.026, 0.137], [0, seat, -0.139 + i * 0.139], { tint: WOOD, edge: 0.006 });
  for (const x of [-0.18, 0.18]) {
    kit.log([x * 1.12, 0, 0.2], [x, seat - 0.01, 0.17], 0.018, { material: 'boards', ends: null, tint: WOOD, sides: 8 });
    kit.log([x * 1.1, 0, -0.21], [x, 0.92, -0.25], 0.019, { material: 'boards', ends: null, tint: WOOD, sides: 8 });
    kit.log([x * 1.06, 0.2, 0.185], [x * 1.06, 0.2, -0.2], 0.011, { material: 'boards', ends: null, tint: WOOD, sides: 6 });
  }
  kit.log([-0.2, 0.26, 0.186], [0.2, 0.26, 0.186], 0.011, { material: 'boards', ends: null, tint: WOOD, sides: 6 });
  for (const y of [0.6, 0.73, 0.86]) kit.board('boards', [0.37, 0.065, 0.014], [0, y, -0.225 - (y - 0.45) * 0.055], { tint: WOOD, turn: [-0.05, 0, 0] });
}

function kitchen(kit) {
  const { random } = kit;
  const wide = 2.3;
  const high = 0.88;
  const paint = [0.11, 0.13, 0.115];
  for (let i = 0; i < 4; i++) kit.board('boards', [wide, 0.04, 0.156], [0, high - 0.02, -0.235 + i * 0.157], { tint: [0.55, 0.43, 0.32], edge: 0.007 });
  kit.board('paint', [wide - 0.04, high - 0.13, 0.55], [0, (high - 0.13) / 2 + 0.09, -0.015], { tint: paint, edge: 0.003 });
  kit.board('paint', [wide - 0.1, 0.09, 0.48], [0, 0.045, -0.03], { tint: 0.02, edge: 0 });
  for (let i = 0; i < 4; i++) {
    const x = -0.84 + i * 0.56;
    kit.board('paint', [0.52, 0.64, 0.02], [x, 0.45, 0.27], { tint: paint, edge: 0.004, spread: 0.12 });
    for (const [w, h, dx, dy] of [[0.52, 0.06, 0, 0.29], [0.52, 0.06, 0, -0.29], [0.06, 0.52, 0.23, 0], [0.06, 0.52, -0.23, 0]]) kit.board('paint', [w, h, 0.012], [x + dx, 0.45 + dy, 0.284], { tint: paint, edge: 0.003, spread: 0.1 });
    kit.within({ at: [x + (i % 2 ? -0.2 : 0.2), 0.52, 0.29], turn: [TURN, 0, 0] }, () => kit.turned('iron', [[0, 0.022], [0.012, 0.018], [0.012, 0.012], [0.005, 0.005], [0.005, 0]], [0, 0, 0], { tint: IRON, sides: 10 }));
  }
  // An enamel basin with a hand pump.
  kit.within({ at: [-0.35, high, 0.02] }, () => {
    const white = [0.52, 0.52, 0.49];
    for (const [w, d, x, z] of [[0.56, 0.035, 0, 0.2], [0.56, 0.035, 0, -0.2], [0.035, 0.42, 0.265, 0], [0.035, 0.42, -0.265, 0]]) kit.board('enamel', [w, 0.028, d], [x, 0.012, z], { tint: white, edge: 0.01, spread: 0.02 });
    kit.board('enamel', [0.5, 0.004, 0.37], [0, 0.003, 0], { tint: [0.09, 0.09, 0.085], edge: 0 });
    kit.turned('iron', [[0.04, 0], [0.042, 0.01], [0.026, 0.02], [0.024, 0.2], [0.034, 0.21], [0.034, 0.24], [0, 0.25]], [0.12, 0, -0.24], { tint: IRON });
    kit.shape('iron', pipe([[0.12, 0.17, -0.24], [0.12, 0.185, -0.13], [0.12, 0.17, -0.06], [0.12, 0.13, -0.045]], 0.011, 10), [0, 0, 0], { tint: IRON });
    kit.shape('iron', pipe([[0.12, 0.24, -0.24], [0.16, 0.3, -0.22], [0.27, 0.34, -0.17], [0.34, 0.24, -0.14]], 0.007, 8), [0, 0, 0], { tint: IRON });
  });
  // Kettle.
  kit.within({ at: [0.55, high, -0.02], turn: 0.5 }, () => {
    const blue = [0.035, 0.06, 0.095];
    kit.turned('enamel', [[0, 0.002], [0.088, 0.002], [0.098, 0.014], [0.1, 0.05], [0.085, 0.1], [0.052, 0.13], [0.05, 0.138], [0.02, 0.15], [0.012, 0.152], [0.012, 0.168], [0, 0.172]], [0, 0, 0], { tint: blue, sides: 28 });
    kit.shape('enamel', pipe([[0.085, 0.055, 0], [0.125, 0.08, 0], [0.15, 0.125, 0]], 0.013, 10), [0, 0, 0], { tint: blue });
    kit.shape('iron', pipe([[-0.07, 0.115, 0], [-0.075, 0.2, 0], [0, 0.235, 0], [0.075, 0.2, 0], [0.07, 0.115, 0]], 0.0045, 8), [0, 0, 0], { tint: IRON });
  });
  // Shelf over the counter, with tins, jars and cups.
  const shelf = 0.68 + high;
  kit.board('boards', [1.95, 0.028, 0.2], [-0.1, shelf, -0.21], { tint: WOOD, edge: 0.005 });
  for (const x of [-0.95, 0.75]) kit.board('boards', [0.03, 0.17, 0.15], [x, shelf - 0.1, -0.23], { tint: WOOD });
  const labels = [[0.22, 0.05, 0.03], [0.05, 0.09, 0.05], [0.3, 0.22, 0.08], [0.09, 0.09, 0.12], [0.3, 0.29, 0.25]];
  for (let x = -0.98; x < 0.78;) {
    const kind = random.next();
    const at = [x, shelf + 0.014, -0.22 + random.range(-0.02, 0.03)];
    if (kind < 0.55) {
      const [r, h] = [random.range(0.032, 0.046), random.range(0.08, 0.125)];
      kit.turned('iron', [[0, h], [r - 0.004, h], [r, h - 0.002], [r, 0.002], [0, 0]], at, { tint: [0.24, 0.23, 0.22] });
      kit.turned('paint', [[r + 0.0006, h - 0.012], [r + 0.0006, 0.012]], at, { tint: random.pick(labels) });
      x += r * 2 + random.range(0.012, 0.03);
    } else if (kind < 0.8) {
      const h = random.range(0.11, 0.15);
      kit.turned('glass', [[0, 0.003], [0.036, 0.004], [0.038, 0.014], [0.038, h - 0.03], [0.03, h - 0.012], [0.03, h]], at, { spread: 0 });
      kit.turned('paint', [[0, 0.007], [0.034, 0.007], [0.034, h * random.range(0.3, 0.6)], [0, h * 0.6]], at, { tint: random.pick([[0.35, 0.28, 0.16], [0.16, 0.08, 0.03], [0.42, 0.4, 0.34]]) });
      kit.turned('iron', [[0.031, h - 0.004], [0.031, h + 0.012], [0, h + 0.014]], at, { tint: [0.2, 0.19, 0.17] });
      x += 0.09 + random.range(0, 0.03);
    } else {
      mug(kit, [at[0] + 0.01, at[1], at[2]], random.pick([[0.45, 0.44, 0.4], [0.04, 0.07, 0.1]]));
      x += 0.115;
    }
  }
  // A frying pan on a nail.
  kit.within({ at: [0.98, high + 0.52, -0.27], turn: [TURN, 0, 0] }, () => kit.turned('iron', [[0, 0], [0.105, 0], [0.125, 0.036], [0.128, 0.036], [0.11, -0.004], [0, -0.004]], [0, 0, 0], { tint: [0.03, 0.03, 0.03] }));
  kit.board('iron', [0.024, 0.2, 0.008], [0.98, high + 0.73, -0.275], { tint: [0.03, 0.03, 0.03], edge: 0.003 });
}

function bed(kit) {
  // Along x with the head at +x. Low enough to hide under, high enough to get there.
  const [long, wide] = [2.02, 0.96];
  for (const x of [-long / 2, long / 2]) {
    const high = x > 0 ? 0.98 : 0.66;
    for (const z of [-wide / 2, wide / 2]) kit.log([x, 0, z], [x, high, z], 0.042, { tint: [0.78, 0.66, 0.52], sides: 10 });
    for (const y of x > 0 ? [0.5, 0.68, 0.86] : [0.42, 0.56]) kit.log([x, y, -wide / 2], [x, y, wide / 2], 0.03, { tint: [0.78, 0.66, 0.52], ends: null, sides: 8 });
  }
  for (const z of [-wide / 2 + 0.01, wide / 2 - 0.01]) kit.board('boards', [long, 0.12, 0.032], [0, 0.4, z], { tint: [0.6, 0.48, 0.36], edge: 0.006 });
  for (let x = -0.9; x <= 0.9; x += 0.2) kit.board('boards', [0.09, 0.018, wide - 0.06], [x, 0.385, 0], { tint: WOOD });
  kit.cushion('canvas', [1.95, 0.19, 0.9], [0, 0.49, 0], { tint: [0.4, 0.37, 0.31], round: 9, full: 0.05, dents: 0.02 });
  kit.cushion('canvas', [0.42, 0.13, 0.68], [0.72, 0.625, 0.02], { tint: [0.46, 0.44, 0.38], round: 3.4, turn: [0, 0.08, 0.1], dents: 0.06 });
  // The blanket: pushed back, and hanging over the side.
  kit.sheet('plaid', [1.42, 1.5], [30, 30], (u, v) => {
    const x = -0.97 + u * 1.38 + Math.sin(v * 5) * 0.02;
    const across = (v - 0.46) * 1.42;
    const ruck = Math.max(0, u - 0.82) * 0.55 * (0.7 + 0.3 * Math.sin(v * 13)) + (Math.sin(x * 9 + across * 4) + Math.sin(x * 4 - across * 11)) * 0.006;
    const edge = wide / 2 + 0.012;
    if (across <= -edge + 0.02) return [x, 0.6 + ruck * 0.4, -edge + 0.02];
    if (across < edge - 0.05) return [x, 0.6 + ruck, across];
    const t = Math.min(1, (across - edge + 0.05) / 0.09);
    const hang = Math.max(0, across - edge - 0.04);
    return [x, 0.6 + ruck * (1 - t) - t * t * 0.06 - hang * 1.0, edge - 0.05 + Math.sin((t * Math.PI) / 2) * 0.075 + Math.sin(x * 13 + hang * 5) * 0.022 * Math.min(1, hang * 9)];
  }, [0, 0, 0], { tint: 0.75 });
}

// One slatted door, hinged at x = 0 and reaching along +x (or -x for side -1),
// facing +z. The slats lean so that you see out and down through them from inside.
const WARDROBE = { x: 3.18, z: 1.25, wide: 1.16, deep: 0.6 };
export const WARDROBE_DOORS = [-1, 1].map((side) => ({ side, at: [WARDROBE.x - (WARDROBE.deep / 2 - 0.018), 0.115, WARDROBE.z - side * (WARDROBE.wide / 2 - 0.028)], turn: -TURN }));

export function wardrobeDoor(kit, side) {
  const [width, height] = [0.545, 1.74];
  const wood = [0.5, 0.39, 0.29];
  const m = side * (width / 2);
  for (const x of [0.03, width - 0.03]) kit.board('boards', [0.06, height, 0.024], [side * x, height / 2, 0], { tint: wood, edge: 0.004 });
  for (const [y, h] of [[0.05, 0.1], [height / 2, 0.07], [height - 0.04, 0.08]]) kit.board('boards', [width - 0.12, h, 0.022], [m, y, 0], { tint: wood, edge: 0.003 });
  for (const [from, to] of [[0.1, height / 2 - 0.035], [height / 2 + 0.035, height - 0.08]]) {
    const count = Math.round((to - from) / 0.052);
    for (let i = 0; i < count; i++) kit.board('boards', [width - 0.115, 0.043, 0.006], [m, from + ((i + 0.5) * (to - from)) / count, 0], { turn: [-0.8, 0, 0], tint: wood, edge: 0.002 });
  }
  kit.within({ at: [side * (width - 0.03), height * 0.5, 0.012], turn: [TURN, 0, 0] }, () => kit.turned('iron', [[0, 0.026], [0.012, 0.022], [0.012, 0.014], [0.005, 0.006], [0.005, 0]], [0, 0, 0], { tint: IRON, sides: 12 }));
}

function wardrobe(kit) {
  // Faces +z here; stood against the wall by its caller.
  const [w, h, d] = [WARDROBE.wide, 1.94, WARDROBE.deep];
  const wood = [0.46, 0.36, 0.27];
  for (const x of [-w / 2 + 0.012, w / 2 - 0.012]) kit.board('boards', [0.024, h - 0.06, d - 0.03], [x, (h - 0.06) / 2, -0.015], { tint: wood, grain: 'y' });
  kit.board('boards', [w, 0.02, d - 0.04], [0, 0.1, -0.02], { tint: wood });
  kit.board('boards', [w + 0.06, 0.035, d + 0.02], [0, h - 0.045, 0], { tint: wood, edge: 0.01 });
  for (let i = 0; i < 6; i++) kit.board('boards', [w / 6 - 0.002, h - 0.1, 0.012], [-w / 2 + (i + 0.5) * (w / 6), h / 2, -d / 2 + 0.008], { tint: [0.3, 0.23, 0.17] });
  kit.board('boards', [w - 0.05, 0.09, 0.02], [0, 0.045, d / 2 - 0.06], { tint: wood });
  kit.log([-w / 2, 1.68, -0.02], [w / 2, 1.68, -0.02], 0.014, { material: 'boards', ends: null, tint: WOOD, sides: 8 });
}

// An old raincoat on a peg by the door. Hangs from 0,0,0 with the wall behind it at -z.
function raincoat(kit) {
  const yellow = [0.36, 0.235, 0.03];
  const seam = [0.27, 0.17, 0.02];
  const { sin, cos, min, max, PI } = Math;
  const wide = (v) => 0.05 + 0.17 * min(1, v / 0.2) ** 0.8 + v * 0.055;
  // Rubbery cloth falls in deep folds that open out towards the hem.
  const drape = (a, v) => (0.030 * sin(a * 6 + 1.1 * sin(v * 3)) + 0.018 * sin(a * 11 + v * 5 + 2) + 0.012 * sin(a * 3 - v * 7)) * max(0, v - 0.08) ** 0.8;
  kit.sheet('paint', [1.2, 1.12], [72, 30], (u, v) => {
    const a = u * PI * 2;
    const fold = drape(a, v);
    const thick = 0.03 + 0.04 * min(1, v * 3);
    return [sin(a) * (wide(v) + fold), -v * 1.12 + 0.018 * sin(a * 6) * v * v, 0.085 + cos(a) * (thick + fold * 1.25)];
  }, [0, 0.02, 0], { tint: yellow });
  kit.sheet('paint', [0.08, 1.05], [3, 26], (u, v) => {
    const w = 0.16 + v * 0.84;
    return [0.02 + (u - 0.5) * 0.055 + sin(w * 4) * 0.008, -w * 1.1, 0.093 + 0.03 + 0.04 * min(1, w * 3) + drape(0, w) * 1.25 + 0.005];
  }, [0, 0.02, 0], { tint: seam }); // the flap over the buttons
  for (const s of [-1, 1]) {
    // Empty sleeves, creased at the elbow.
    const arm = new THREE.CatmullRomCurve3([[0.17, -0.13, 0.085], [0.235, -0.22, 0.1], [0.272, -0.45, 0.112], [0.262, -0.62, 0.125], [0.27, -0.8, 0.115]].map(([x, y, z]) => new THREE.Vector3(x * s, y, z)));
    kit.sheet('paint', [0.4, 0.75], [18, 26], (u, v) => {
      const c = arm.getPoint(min(1, max(0, v)));
      const a = u * PI * 2;
      const crease = 0.007 * sin(v * 34 + a * 2) * max(0, 1 - Math.abs(v - 0.55) * 3.2) + 0.006 * sin(a * 3 + v * 4 + s);
      const r = 0.05 + 0.01 * v + crease;
      return [c.x + sin(a) * r * 1.05, c.y - 0.012 * cos(a), c.z + cos(a) * r * 0.72];
    }, [0, 0, 0], { tint: yellow });
    kit.board('paint', [0.13, 0.06, 0.006], [s * 0.125, -0.72, 0.176], { tint: seam, turn: [0.05, s * 0.45, s * 0.04], edge: 0.002 }); // pocket flaps
  }
  // The hood tips forward and hangs like a slack pouch.
  kit.sheet('paint', [0.4, 0.3], [26, 16], (u, v) => {
    const across = u * 2 - 1;
    const w = 0.035 + 0.105 * min(1, v / 0.4) ** 0.7 - 0.012 * v;
    const crease = 0.008 * sin(across * 7 + v * 3) * v;
    return [across * w, 0.035 - v * 0.235 - 0.045 * (1 - across * across) * v, 0.115 + (0.062 * sin(v * 2.3)) * (1 - across * across * 0.85) + crease - 0.03 * across * across * v];
  }, [0, 0, 0.012], { tint: yellow });
}

function hooks(kit) {
  // On the wall between the window and the door, facing into the room (+z here).
  kit.board('boards', [1.15, 0.11, 0.024], [0, 0, 0.012], { tint: [0.5, 0.39, 0.29], edge: 0.006 });
  for (let i = 0; i < 5; i++) kit.log([-0.46 + i * 0.23, 0, 0.02], [-0.46 + i * 0.23, 0.022, 0.1], 0.0095, { material: 'boards', ends: null, tint: WOOD, sides: 8, uneven: 0 });
  kit.within({ at: [0.23, 0.012, 0.0] }, () => raincoat(kit));
}

function boots(kit) {
  const rubber = [0.02, 0.024, 0.018];
  for (const [x, turn] of [[-0.075, 0.12], [0.08, -0.2]]) {
    kit.within({ at: [x, 0, 0], turn }, () => {
      kit.cushion('paint', [0.1, 0.1, 0.28], [0, 0.052, 0.045], { tint: rubber, round: 4, dents: 0.01, step: 0.03 });
      kit.board('paint', [0.104, 0.02, 0.285], [0, 0.01, 0.045], { tint: 0.012, edge: 0.008 });
      kit.log([0, 0.06, -0.035], [0, 0.31, -0.045], 0.052, { material: 'paint', ends: null, tint: rubber, uneven: 0.05 });
      kit.turned('paint', [[0.056, 0.0], [0.058, 0.012], [0.046, 0.012], [0.044, -0.03]], [0, 0.305, -0.045], { tint: rubber });
    });
  }
}

// Part of a log: bark on the round side, pale wood on the two split faces.
// spread: how much of the round is left, in radians. Half a log has one flat face.
export function splitLog(kit, { length = 0.42, radius = 0.095, spread = kit.random.range(1.3, 1.9) } = {}) {
  const { random } = kit;
  const across = 7;
  const at = (k) => (k / across - 0.5) * spread;
  const bark = { position: [], normal: [], uv: [], index: [] };
  const shift = random.next();
  for (const x of [-length / 2, length / 2]) {
    for (let k = 0; k <= across; k++) {
      const r = radius * (1 + Math.sin(k * 1.9 + shift * 9) * 0.03);
      bark.position.push(x, Math.cos(at(k)) * r, Math.sin(at(k)) * r);
      bark.normal.push(0, Math.cos(at(k)), Math.sin(at(k)));
      bark.uv.push((k / across) * 0.32 + shift, x / 1.9 + shift);
    }
  }
  for (let k = 0; k < across; k++) bark.index.push(k, k + 1, k + across + 1, k + 1, k + across + 2, k + across + 1);
  const g = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(bark[name], size));
  g.setIndex(bark.index);
  // Lying down, the bark faces up and the split edge down; shift it to its middle.
  kit.shape('bark', g, [0, -radius * 0.55, 0], { tint: 0.85 });
  const pale = [1.0, 0.86, 0.66];
  for (const s of [-1, 1]) {
    const a = (s * spread) / 2;
    const mid = [0, Math.cos(a) * radius * 0.5 - radius * 0.55, Math.sin(a) * radius * 0.5];
    kit.within({ at: mid, turn: [a, 0, 0] }, () => kit.board('boards', [length, radius, 0.002], [0, 0, 0], { tint: pale, edge: 0, spread: 0.14 }));
  }
  for (const s of [-1, 1]) {
    const cap = new THREE.CircleGeometry(radius, across, Math.PI / 2 - spread / 2, spread).rotateY((s * Math.PI) / 2).translate((s * length) / 2, -radius * 0.55, 0);
    kit.shape('ends', cap, [0, 0, 0], { tint: 1.1 });
  }
}

// What the player splits, carries and burns: half of a round from the yard. It
// lies along x with its flat face down.
export const FIREWOOD = { length: 0.4, radius: 0.102 };
export const firewood = (kit) => splitLog(kit, { ...FIREWOOD, spread: Math.PI });

export const LOG_BOX = { at: [-3.12, 0, 1.52], turn: TURN + 0.06 };

function logBox(kit) {
  const [w, h, d] = [0.72, 0.34, 0.46];
  for (const z of [-d / 2, d / 2]) for (const y of [0.09, 0.25]) kit.board('boards', [w, 0.14, 0.02], [0, y, z], { tint: DARK_WOOD, edge: 0.005 });
  for (const x of [-w / 2 + 0.01, w / 2 - 0.01]) for (const y of [0.09, 0.25]) kit.board('boards', [0.02, 0.14, d - 0.02], [x, y, 0], { tint: DARK_WOOD, edge: 0.005 });
  for (const x of [-w / 2 + 0.035, w / 2 - 0.035]) for (const z of [-d / 2 + 0.035, d / 2 - 0.035]) kit.board('boards', [0.045, h, 0.045], [x, h / 2, z], { tint: DARK_WOOD });
  kit.board('boards', [w - 0.03, 0.016, d - 0.03], [0, 0.03, 0], { tint: DARK_WOOD, edge: 0 });
}

function mantelpiece(kit) {
  // A row of small things on the mantel, facing +z.
  kit.within({ at: [-0.05, 0, 0] }, () => { // the clock; its hands are in Clock.js
    kit.board('boards', [0.25, 0.022, 0.12], [0, 0.011, 0], { tint: DARK_WOOD, edge: 0.004 });
    kit.board('boards', [0.2, 0.2, 0.09], [0, 0.12, 0], { tint: DARK_WOOD, edge: 0.006, grain: 'y' });
    kit.log([-0.1, 0.215, 0], [0.1, 0.215, 0], 0.045, { material: 'boards', ends: null, tint: DARK_WOOD, uneven: 0, bend: 0 });
    kit.within({ at: [0, 0.13, 0.046], turn: [TURN, 0, 0] }, () => {
      kit.turned('iron', [[0.083, 0], [0.085, 0.006], [0.078, 0.008], [0.076, 0.003]], [0, 0, 0], { tint: [0.28, 0.2, 0.08], sides: 32 });
      kit.turned('enamel', [[0.077, 0.003], [0, 0.003]], [0, 0, 0], { tint: [0.55, 0.51, 0.42], sides: 32 });
    });
    const black = 0.012;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      kit.board('paint', [i % 3 ? 0.003 : 0.005, i % 3 ? 0.009 : 0.015, 0.001], [Math.sin(a) * 0.064, 0.13 + Math.cos(a) * 0.064, 0.0498], { turn: [0, 0, -a], tint: black, edge: 0 });
    }
  });
  // Two photographs in frames, a candle and a tin of matches.
  for (const [x, w, h, turn] of [[-0.62, 0.17, 0.13, 0.25], [0.42, 0.12, 0.16, -0.3]]) {
    kit.within({ at: [x, h / 2 + 0.008, -0.02], turn: [-0.16, turn, 0] }, () => {
      kit.board('boards', [w, h, 0.012], [0, 0, 0], { tint: DARK_WOOD, edge: 0.004 });
      kit.board('enamel', [w - 0.03, h - 0.03, 0.002], [0, 0, 0.007], { tint: [0.2, 0.17, 0.13], edge: 0 });
      kit.board('paint', [w - 0.06, h * 0.42, 0.001], [0, -h * 0.1, 0.0085], { tint: [0.045, 0.038, 0.03], edge: 0 });
    });
  }
  kit.turned('iron', [[0, 0.004], [0.05, 0.004], [0.056, 0.012], [0.053, 0.012], [0.016, 0.006], [0.014, 0.03], [0, 0.03]], [0.7, 0, 0], { tint: [0.12, 0.1, 0.05] });
  kit.turned('enamel', [[0, 0.085], [0.006, 0.084], [0.0105, 0.078], [0.011, 0.02]], [0.7, 0, 0], { tint: [0.62, 0.55, 0.4], sides: 12 });
  kit.board('paint', [0.055, 0.016, 0.036], [-0.34, 0.008, 0.02], { turn: 0.5, tint: [0.26, 0.05, 0.02], edge: 0.002 });
}

function antlers(kit) {
  kit.board('boards', [0.2, 0.26, 0.022], [0, 0, 0.011], { tint: DARK_WOOD, edge: 0.008 });
  kit.cushion('paint', [0.09, 0.1, 0.07], [0, 0.03, 0.045], { tint: BONE, round: 3, step: 0.02, dents: 0.01 });
  for (const s of [-1, 1]) {
    const main = [[s * 0.03, 0.07, 0.05], [s * 0.12, 0.13, 0.1], [s * 0.25, 0.22, 0.15], [s * 0.33, 0.36, 0.16], [s * 0.3, 0.52, 0.12]];
    const beam = new THREE.CatmullRomCurve3(main.map((p) => new THREE.Vector3(...p)));
    const taper = (curve, r0, r1, segments) => {
      const g = new THREE.TubeGeometry(curve, segments, 1, 8);
      const p = g.attributes.position;
      for (let i = 0; i <= segments; i++) {
        const c = curve.getPointAt(i / segments);
        const r = r0 + (r1 - r0) * (i / segments);
        for (let k = 0; k <= 8; k++) {
          const q = i * 9 + k;
          p.setXYZ(q, c.x + (p.getX(q) - c.x) * r, c.y + (p.getY(q) - c.y) * r, c.z + (p.getZ(q) - c.z) * r);
        }
      }
      return g;
    };
    kit.shape('paint', taper(beam, 0.016, 0.005, 22), [0, 0, 0], { tint: BONE });
    for (const [t, up, out, ahead] of [[0.12, 0.1, 0.0, 0.09], [0.36, 0.17, 0.02, 0.1], [0.58, 0.16, 0.08, 0.07], [0.78, 0.1, 0.09, 0.04]]) {
      const from = beam.getPointAt(t);
      const tine = new THREE.QuadraticBezierCurve3(from, from.clone().add(new THREE.Vector3(s * out * 0.6, up * 0.4, ahead * 0.8)), from.clone().add(new THREE.Vector3(s * out, up, ahead)));
      kit.shape('paint', taper(tine, 0.0095, 0.0025, 8), [0, 0, 0], { tint: BONE });
    }
  }
}

function curtains(kit, { width, drop, open = 0.36, tint }) {
  // Hung in front of a window centred on 0,0; the glass is towards -z.
  kit.log([-width / 2 - 0.12, 0, 0], [width / 2 + 0.12, 0, 0], 0.009, { material: 'iron', ends: null, tint: IRON, uneven: 0, bend: 0, sides: 8 });
  for (const s of [-1, 1]) {
    const wide = open * kit.random.range(0.85, 1.1);
    kit.sheet('canvas', [0.7, drop], [40, 12], (u, v) => {
      const flare = 1 + 0.12 * v;
      return [s * (width / 2 + 0.07 - u * wide * flare), 0.012 - v * drop, Math.sin(u * 34 + v * 1.4) * 0.021 * (0.75 + 0.4 * v) + Math.sin(u * 13) * 0.008];
    }, [0, 0, 0], { tint });
  }
}

export function furnish(kit) {
  kit.within({ at: [-0.44, 0, -0.15], turn: -TURN }, couch);
  kit.within({ at: [-1.72, 0, 0.1], turn: 0.03 }, rug);
  kit.within({ at: [-0.5, 0, 1.13] }, sideTable);
  kit.within({ at: [0.15, 0, -2.47] }, desk);
  kit.within({ at: [-0.12, 0, -1.9], turn: Math.PI + 0.3 }, chair);
  kit.within({ at: [-2.3, 0, -2.49] }, kitchen);
  kit.within({ at: [2.42, 0, -2.29] }, bed);
  kit.within({ at: [WARDROBE.x, 0, WARDROBE.z], turn: -TURN }, wardrobe);
  kit.within({ at: [-0.72, 1.72, 2.79], turn: Math.PI }, hooks);
  kit.within({ at: [0.42, 0, 2.55], turn: Math.PI + 0.3 }, boots);
  kit.within(LOG_BOX, logBox);
  kit.within({ at: [-2.98, 1.465, 0.1], turn: TURN }, mantelpiece);
  kit.within({ at: [-3.07, 1.95, 0.1], turn: TURN }, antlers);
  kit.within({ at: [-2.35, 2.03, 2.735], turn: Math.PI }, () => curtains(kit, { width: 1.2, drop: 1.1, open: 0.2, tint: [0.16, 0.05, 0.035] }));
  kit.within({ at: [0.15, 2.03, -2.735] }, () => curtains(kit, { width: 1.2, drop: 1.06, open: 0.27, tint: [0.16, 0.05, 0.035] }));
  // Poker leaning on the hearth.
  kit.log([-2.6, 0.1, 1.02], [-2.93, 0.86, 1.0], 0.006, { material: 'iron', ends: null, tint: IRON, sides: 6, uneven: 0, bend: 0 });

  // Green wood drying under the porch roof, still to be split.
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 9 - (row % 2); i++) {
      const [r, x] = [kit.random.range(0.062, 0.076), 2.31 + i * 0.153 + (row % 2) * 0.076];
      const [y, z, tip] = [0.073 + row * 0.133, 3.31 + kit.random.range(-0.025, 0.025), kit.random.range(-0.02, 0.02)];
      kit.log([x, y, z - 0.21], [x + tip, y, z + 0.21], r, { material: 'bark', tint: kit.random.range(0.65, 0.95), endTint: kit.random.range(0.8, 1.1), sides: 10, uneven: 0.04 });
    }
  }

  return [
    { x0: -0.95, x1: 0.08, z0: -1.14, z1: 0.84, top: 0.88 }, // couch
    { x0: -0.7, x1: -0.3, z0: 0.93, z1: 1.33, top: 0.46 }, // side table
    { id: 'desk', x0: -0.52, x1: 0.82, z0: HALF_BACK, z1: -2.18, top: 0.74 },
    { x0: -0.34, x1: 0.1, z0: -2.14, z1: -1.68, top: 0.9 }, // chair
    { x0: -3.5, x1: -1.13, z0: HALF_BACK, z1: -2.18, top: 0.9 }, // kitchen
    { id: 'bed', x0: 1.36, x1: 3.5, z0: HALF_BACK, z1: -1.78, top: 0.68, gap: 0.33 }, // with room under it
    { id: 'wardrobe', x0: 2.87, x1: 3.5, z0: 0.66, z1: 1.84, top: 1.95 },
    { id: 'logBox', x0: -3.4, x1: -2.86, z0: 1.14, z1: 1.9, top: 0.36 },
    { x0: 2.2, x1: 3.68, z0: 3.06, z1: 3.55, top: 0.8 }, // firewood on the porch
  ];
}

const HALF_BACK = -2.8;
