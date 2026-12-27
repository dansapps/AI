// Crawler.js
// @version 0.9.0
// The logging crew's crawler tractor: tracks, a blade in front and a winch behind,
// left where it stopped years ago. Its nose points along +x, the ground is at
// y = 0, and 0,0,0 is between the tracks.

import * as THREE from 'three';
import { corrugated } from './Building.js';
import { pipe } from './Furniture.js';

const TURN = Math.PI / 2;
const YELLOW = [0.33, 0.2, 0.022];
const DARK = [0.035, 0.033, 0.03];
const STEEL = [0.17, 0.16, 0.15];

// Its footprints: [x0, x1, z0, z1, top].
export const CRAWLER_SOLID = [[-1.65, 1.5, -0.95, 0.95, 1.3], [-1.1, 0.15, -0.75, 0.75, 2.25], [1.5, 2.05, -1.15, 1.15, 0.85]];

const bar = (kit, from, to, radius, tint = STEEL) => kit.log(from, to, radius, { material: 'rusty', ends: 'rusty', tint, endTint: tint, sides: 10, uneven: 0, bend: 0 });
const box = (kit, size, at, tint = YELLOW, more = {}) => kit.board('rusty', size, at, { tint, edge: 0.014, spread: 0.06, ...more });

function track(kit, z) {
  const [half, r, wide] = [0.92, 0.33, 0.36];
  const [straight, round] = [half * 2, Math.PI * r];
  const around = (straight + round) * 2;
  const count = 34;
  for (let i = 0; i < count; i++) {
    let d = (i / count) * around;
    let at;
    if (d < straight) at = [-half + d, r * 2, 0]; // along the top, sagging a little
    else if ((d -= straight) < round) at = [half + Math.sin(d / r) * r, r + Math.cos(d / r) * r, -d / r];
    else if ((d -= round) < straight) at = [half - d, 0, Math.PI];
    else at = [-half - Math.sin((d - straight) / r) * r, r - Math.cos((d - straight) / r) * r, Math.PI - (d - straight) / r];
    const sag = at[1] > r * 1.99 ? 0.035 * Math.cos((at[0] / half) * TURN) : 0;
    kit.within({ at: [at[0], at[1] + 0.03 - sag, z], turn: [0, 0, at[2]] }, () => {
      box(kit, [around / count - 0.012, 0.028, wide], [0, 0, 0], STEEL, { edge: 0.004 });
      box(kit, [0.022, 0.05, wide], [0, 0.03, 0], STEEL, { edge: 0.004 });
    });
  }
  for (const x of [-half, half]) {
    kit.within({ at: [x, r + 0.03, z], turn: [TURN, 0, 0] }, () => kit.turned('rusty', [[0, 0.09], [0.07, 0.09], [0.075, 0.05], [0.2, 0.05], [0.22, 0.075], [r - 0.03, 0.075], [r - 0.03, -0.075], [0.22, -0.075], [0.2, -0.05], [0.075, -0.05], [0.07, -0.09], [0, -0.09]], [0, 0, 0], { tint: DARK, sides: 22 }));
  }
  for (const x of [-0.5, -0.17, 0.17, 0.5]) kit.within({ at: [x, 0.17, z], turn: [TURN, 0, 0] }, () => kit.turned('rusty', [[0, 0.1], [0.11, 0.1], [0.12, 0.09], [0.12, -0.09], [0.11, -0.1], [0, -0.1]], [0, 0, 0], { tint: DARK, sides: 14 }));
  box(kit, [1.75, 0.16, 0.12], [0, r + 0.02, z], YELLOW);
}

export function crawler(kit) {
  for (const z of [-0.72, 0.72]) track(kit, z);
  // The hull between the tracks, and fenders over them.
  box(kit, [2.5, 0.42, 1.02], [-0.1, 0.62, 0], DARK);
  for (const z of [-0.74, 0.74]) box(kit, [1.35, 0.035, 0.4], [-0.62, 0.86, z], YELLOW, { edge: 0.01 });
  // Engine: open on the sides, its cowl propped half shut.
  box(kit, [1.12, 0.34, 0.4], [0.68, 0.98, 0], DARK);
  for (let i = 0; i < 4; i++) for (const z of [-0.21, 0.21]) box(kit, [0.17, 0.13, 0.06], [0.28 + i * 0.25, 1.06, z], STEEL, { edge: 0.02 });
  kit.within({ at: [0.66, 1.34, 0], turn: [0.035, 0, 0] }, () => {
    box(kit, [1.26, 0.035, 0.62], [0, 0, 0], YELLOW);
    for (const z of [-0.31, 0.31]) box(kit, [1.26, 0.13, 0.02], [0, -0.06, z], YELLOW, { edge: 0.006 });
  });
  // Radiator with its bars, a cap, and two lamps, one without its glass.
  box(kit, [0.13, 0.74, 0.66], [1.33, 1.0, 0], YELLOW, { edge: 0.03 });
  box(kit, [0.02, 0.56, 0.5], [1.395, 1.0, 0], [0.008, 0.008, 0.008], { edge: 0 });
  for (let i = 0; i < 9; i++) box(kit, [0.02, 0.56, 0.014], [1.405, 1.0, -0.22 + i * 0.055], STEEL, { edge: 0.003 });
  kit.turned('rusty', [[0.04, 0], [0.04, 0.035], [0, 0.045]], [1.32, 1.37, 0], { tint: STEEL });
  for (const z of [-0.42, 0.42]) {
    bar(kit, [1.33, 1.24, z * 0.75], [1.36, 1.3, z], 0.014);
    kit.within({ at: [1.36, 1.33, z], turn: [0, 0, -TURN] }, () => {
      kit.turned('rusty', [[0, -0.09], [0.04, -0.085], [0.075, -0.03], [0.085, 0.02], [0.08, 0.02], [0.06, -0.03], [0, -0.05]], [0, 0, 0], { tint: DARK, sides: 18 });
      if (z > 0) kit.turned('glass', [[0.08, 0.016], [0.05, 0.028], [0, 0.032]], [0, 0, 0], { spread: 0, sides: 18 });
    });
  }
  // Exhaust, its flap rusted open.
  bar(kit, [0.86, 1.3, 0.14], [0.86, 1.98, 0.14], 0.034, DARK);
  bar(kit, [0.86, 1.46, 0.14], [0.86, 1.8, 0.14], 0.06, DARK);
  box(kit, [0.08, 0.004, 0.08], [0.825, 2.02, 0.14], DARK, { turn: [0, 0, 1.0], edge: 0 });
  // Dashboard, levers, pedals.
  box(kit, [0.07, 0.36, 0.6], [0.02, 1.2, 0], DARK);
  for (const [z, lean] of [[-0.2, 0.1], [-0.07, -0.05], [0.07, 0.16], [0.24, 0.02]]) {
    bar(kit, [-0.12, 0.85, z], [-0.17 - lean, 1.32, z], 0.009);
    kit.turned('paint', [[0, 0.022], [0.016, 0.014], [0.019, 0], [0.012, -0.016], [0, -0.02]], [-0.17 - lean, 1.335, z], { tint: 0.012, sides: 10 });
  }
  // The seat: springs have come through the canvas.
  box(kit, [0.4, 0.2, 0.44], [-0.66, 0.96, 0], DARK);
  kit.cushion('canvas', [0.46, 0.12, 0.5], [-0.64, 1.1, 0], { tint: [0.06, 0.05, 0.04], round: 6, dents: 0.05 });
  kit.cushion('canvas', [0.12, 0.42, 0.5], [-0.9, 1.34, 0], { tint: [0.06, 0.05, 0.04], round: 6, dents: 0.05, turn: [0, 0, 0.14] });
  box(kit, [0.36, 0.44, 0.94], [-1.14, 1.08, 0], YELLOW, { edge: 0.04 }); // fuel tank, dry
  kit.turned('rusty', [[0.045, 0], [0.045, 0.03], [0, 0.036]], [-1.14, 1.3, 0.28], { tint: STEEL });
  // Four posts and a tin roof over the driver.
  for (const x of [-1.02, 0.06]) for (const z of [-0.62, 0.62]) bar(kit, [x, 0.86, z], [x, 2.16, z * 0.96], 0.026, YELLOW);
  for (const z of [-0.6, 0.6]) bar(kit, [-1.1, 2.17, z], [0.14, 2.17, z], 0.022, YELLOW);
  for (const x of [-1.02, 0.06]) bar(kit, [x, 2.17, -0.66], [x, 2.17, 0.66], 0.022, YELLOW);
  kit.within({ at: [-0.48, 2.215, 0], turn: [0.02, TURN, 0] }, () => corrugated(kit, 1.45, 1.42, { tint: YELLOW }));
  // The winch behind, with its cable still on the drum and its hook in the leaves.
  for (const z of [-0.24, 0.24]) box(kit, [0.42, 0.44, 0.04], [-1.52, 0.74, z], YELLOW);
  bar(kit, [-1.54, 0.76, -0.24], [-1.54, 0.76, 0.24], 0.12, DARK);
  for (let i = 0; i < 13; i++) kit.shape('rusty', new THREE.TorusGeometry(0.128, 0.0125, 5, 18), [-1.54, 0.76, -0.17 + i * 0.028], { tint: STEEL });
  kit.shape('rusty', pipe([[-1.67, 0.76, 0.05], [-1.9, 0.34, 0.08], [-2.15, 0.05, 0.14], [-2.5, 0.03, 0.02], [-2.75, 0.03, 0.2], [-2.62, 0.03, 0.42]], 0.0115, 6, 40), [0, 0, 0], { tint: STEEL });
  kit.shape('rusty', new THREE.TorusGeometry(0.06, 0.017, 7, 16, 4.6).rotateX(TURN), [-2.58, 0.035, 0.5], { tint: STEEL });
  // The blade: a hollow plate on two arms, resting on the ground.
  for (const z of [-1.0, 1.0]) bar(kit, [-0.35, 0.34, z], [1.72, 0.3, z], 0.052, YELLOW);
  kit.sheet('rusty', [2.3, 0.86], [10, 8], (u, v) => {
    const a = (v - 0.5) * 1.5;
    return [1.92 - Math.cos(a) * 0.2 + (v < 0.5 ? 0.02 : 0), 0.4 - Math.sin(a) * 0.55, (u - 0.5) * 2.3];
  }, [0, 0, 0], { tint: YELLOW });
  for (const z of [-0.8, 0, 0.8]) box(kit, [0.06, 0.6, 0.07], [1.69, 0.42, z], YELLOW);
  box(kit, [0.03, 0.12, 2.3], [1.81, 0.06, 0], STEEL, { edge: 0.006, turn: [0, 0, 0.3] });
}
