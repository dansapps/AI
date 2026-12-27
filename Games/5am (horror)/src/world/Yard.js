// Yard.js
// @version 0.7.0
// Where the wood is split: the chopping block with the axe in it, a pile of
// rounds waiting, and the split halves lying about. It only builds them and
// moves them where it is told; Chopping.js does the work.

import * as THREE from 'three';
import { moving } from '../core/layers.js';
import { createRandom, degrees } from '../core/math.js';
import { TILES } from './Cabin.js';
import { Carpentry } from './Carpentry.js';
import { firewood, FIREWOOD } from './Furniture.js';
import { Pieces } from './Pieces.js';

const UP = new THREE.Vector3(0, 1, 0);
// The rounds in the pile, from the one taken last to the first: across and up, in round widths.
const PILED = [[-1, 0], [1, 0], [0, 0], [-0.5, 1], [0.5, 1], [0, 2]];

export const HANDLE = 0.74; // metres from the end of the axe's handle to its head

// The handle runs up from 0,0,0; the edge points along +z.
function axe(kit) {
  const wood = [0.66, 0.47, 0.29];
  const line = new THREE.CatmullRomCurve3([[0, 0, 0.018], [0, 0.05, 0.004], [0, 0.22, -0.006], [0, 0.5, 0.004], [0, HANDLE + 0.035, 0]].map((p) => new THREE.Vector3(...p)));
  const handle = new THREE.TubeGeometry(line, 30, 1, 10);
  const p = handle.attributes.position;
  for (let i = 0; i <= 30; i++) {
    const c = line.getPointAt(i / 30);
    const thick = 0.0135 + 0.004 * Math.exp(-((i / 2.2) ** 2));
    for (let k = 0; k <= 10; k++) {
      const q = i * 11 + k;
      p.setXYZ(q, c.x + (p.getX(q) - c.x) * thick * 0.82, c.y + (p.getY(q) - c.y) * thick, c.z + (p.getZ(q) - c.z) * thick * 1.25);
    }
  }
  kit.shape('boards', handle, [0, 0, 0], { tint: wood });
  kit.board('boards', [0.02, 0.004, 0.03], [0, HANDLE + 0.036, 0], { tint: [0.4, 0.28, 0.17], edge: 0.001 });

  // The head, seen from the side: a thick poll behind the eye, then a wedge down to the edge.
  const outline = [[-0.052, 0.03, 0.017], [-0.02, 0.032, 0.019], [0.022, 0.032, 0.0175], [0.075, 0.041, 0.0095], [0.118, 0.055, 0.004], [0.132, 0.058, 0.0004]]; // z, half height, half thickness
  const shape = { position: [], index: [] };
  for (const s of [1, -1]) {
    outline.forEach(([z, high, thick]) => shape.position.push(s * thick, high * 0.86, z, s * thick, -high, z));
    const first = s > 0 ? 0 : outline.length * 2;
    for (let i = 0; i < outline.length - 1; i++) {
      const [a, b, c, d] = [0, 1, 2, 3].map((k) => first + i * 2 + k);
      shape.index.push(...(s > 0 ? [a, c, b, c, d, b] : [a, b, c, c, b, d]));
    }
  }
  const n = outline.length * 2;
  for (let i = 0; i < outline.length - 1; i++) { // top and bottom
    const [a, b] = [i * 2, i * 2 + 2];
    shape.index.push(a, a + n, b, b, a + n, b + n, a + 1, b + 1, a + n + 1, b + 1, b + n + 1, a + n + 1);
  }
  shape.index.push(0, 1, n, 1, n + 1, n); // the poll's back
  const head = new THREE.BufferGeometry();
  head.setAttribute('position', new THREE.Float32BufferAttribute(shape.position, 3));
  head.setIndex(shape.index);
  const flat = head.toNonIndexed();
  flat.computeVertexNormals();
  flat.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(flat.attributes.position.count * 2), 2));
  kit.shape('iron', flat, [0, HANDLE, 0], { tint: (normal, at) => (at.z > 0.108 ? [0.42, 0.42, 0.43] : [0.085, 0.08, 0.078]), spread: 0 });
}

export function buildYard({ cabin, terrain, colliders, config }) {
  const { frame, floor, group, materials } = cabin;
  const { block, pile, round } = config.yard;
  const random = createRandom(config.seed + 71);
  const ground = (x, z) => {
    const at = frame.toWorld(x, z);
    return terrain.groundAt(at.x, at.z) - floor;
  };
  const inYard = (x, y, z) => ({ ...frame.toWorld(x, z), y: floor + y }); // from the cabin's metres to the world's

  const kit = new Carpentry(random, TILES);
  const foot = ground(block.x, block.z);
  const top = foot + block.height;
  kit.log([block.x, foot - 0.08, block.z], [block.x, top, block.z], block.radius, { material: 'bark', tint: 0.8, endTint: 0.9, sides: 22, uneven: 0.05, bend: 0 });
  for (let i = 0; i < 40; i++) { // chips all round
    const [away, a] = [block.radius + 0.05 + random.next() ** 1.7 * 1.2, random.range(0, 6.28)];
    const [x, z] = [block.x + Math.sin(a) * away, block.z + Math.cos(a) * away];
    kit.board('boards', [random.range(0.03, 0.085), 0.006, random.range(0.014, 0.036)], [x, ground(x, z) + 0.006, z], { turn: [random.range(-0.2, 0.2), random.range(0, 6.28), random.range(-0.25, 0.25)], tint: [0.95, 0.8, 0.6], edge: 0.001, spread: 0.2 });
  }
  const { radius, length } = round;
  const along = degrees(pile.turn);
  const [ax, az] = [Math.cos(along), -Math.sin(along)]; // the way the rounds lie
  const under = ground(pile.x, pile.z);
  for (const s of [-1, 1]) { // two stakes keep them from rolling
    const [x, z] = [pile.x - az * s * radius * 3.25, pile.z + ax * s * radius * 3.25];
    kit.log([x, under - 0.1, z], [x + az * s * -0.02, under + 0.42, z], 0.024, { material: 'bark', tint: 0.6, sides: 8 });
  }
  const still = kit.build(materials);
  still.name = 'yard';
  group.add(still);

  const rounds = new Pieces(group, { materials, tiles: TILES, most: PILED.length, seed: config.seed + 72, build: (k) => k.log([-length / 2, 0, 0], [length / 2, 0, 0], radius, { material: 'bark', tint: 0.92, endTint: 1.05, sides: 16, uneven: 0.03, bend: 0 }) });
  const halves = new Pieces(group, { materials, tiles: TILES, most: PILED.length * 2, seed: config.seed + 73, build: firewood });
  const lying = new THREE.Quaternion().setFromAxisAngle(UP, along);
  const inPile = PILED.map(([across, up], i) => ({
    position: new THREE.Vector3(pile.x - az * across * radius * 2.02 + ax * ((i % 3) - 1) * 0.018, under + radius + up * radius * 1.76, pile.z + ax * across * radius * 2.02 + az * ((i % 3) - 1) * 0.018),
    turn: lying.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), i * 1.9)),
  }));

  const axeKit = new Carpentry(random, TILES);
  axe(axeKit);
  const tool = axeKit.build(materials);
  tool.name = 'axe';
  moving(tool);
  group.add(tool);

  const at = frame.toWorld(block.x, block.z);
  colliders.addPost(at.x, at.z, block.radius, floor + top);
  const heap = frame.toWorld(pile.x, pile.z);
  const solidPile = colliders.addBox({ ...heap, halfX: length / 2, halfZ: radius * 3.1, angle: frame.angle + along, base: floor + under, top: floor + under + radius * 3.6 });

  return { frame, floor, group, ground, inYard, block: { ...block, foot, top }, pile: { ...pile, solid: solidPile, reach: radius * 3.1 }, round, rounds, inPile, halves, half: FIREWOOD, axe: tool };
}
