// Camp.js
// @version 0.9.0
// The abandoned logging camp: a clearing the trail runs through, with an open
// shelter, stacks of logs nobody came back for, and the crew's crawler tractor.
// Two of the lockers in the shelter are big enough to stand in.
//
// Measured in its own metres: x along the trail, z towards the cabin, y up from
// the ground, 0,0,0 on the trail in the middle of the clearing.

import * as THREE from 'three';
import { createFrame, createRandom, degrees } from '../core/math.js';
import { corrugated, makeSolid, placeSpots, plankWall } from './Building.js';
import { TILES } from './Cabin.js';
import { Carpentry } from './Carpentry.js';
import { crawler, CRAWLER_SOLID } from './Crawler.js';
import { mug } from './Furniture.js';
import { rusty } from './Rust.js';

const TURN = Math.PI / 2;
const GREY = [0.42, 0.42, 0.4];
const OLD = [0.46, 0.42, 0.36];
const STEEL = [0.17, 0.17, 0.165];
const GREEN = [0.05, 0.068, 0.057]; // what is left of the lockers' paint

// The shelter: closed at the back and the sides, open towards the trail.
const SHELTER = { x0: -3.7, x1: 2.15, back: -5.4, front: -3.05, high: 2.75, low: 2.2 };
const TABLE = { x: -2.15, z: -4.2, long: 2.1, wide: 0.78, top: 0.76 };
const LOCKER = { wide: 0.62, deep: 0.56, high: 1.92, z: SHELTER.back + 0.1 + 0.28 };
const LOCKERS = [
  { id: 'broken', x: 0.02 },
  { id: 'locker-left', x: 0.68 },
  { id: 'locker-right', x: 1.34 },
];
const CRAWLER = { at: [6.05, 0, -4.1], turn: 208 };
const DECKS = [
  { x: -3.4, z: 4.7, turn: 3, rows: [6, 5, 4, 3], long: 4.7, radius: 0.215 },
  { x: 4.6, z: 3.5, turn: -9, rows: [4, 3, 1], long: 4.2, radius: 0.2 },
];
const DRUMS = [[3.42, -5.55, 0.95], [4.05, -5.75, 0.8]];
const RING = { x: -5.75, z: -2.5 };
export const CAN_STAND = { x: 3.3, z: -4.72, top: 0.3 }; // the crate the fuel can stands on

export const campPad = (config) => ({
  frame: createFrame(config), x0: -7, x1: 8, z0: -6.3, z1: 6, blend: 4.5,
  bare: [ // nothing grows here; everywhere else the forest is coming back
    { x0: SHELTER.x0 - 0.3, x1: SHELTER.x1 + 0.3, z0: SHELTER.back - 0.4, z1: SHELTER.front + 0.6 },
    { x0: 2.6, x1: 8.4, z0: -6.4, z1: -2 },
    ...DECKS.map(({ x, z, long, rows, radius }) => ({ x0: x - long / 2 - 0.3, x1: x + long / 2 + 0.3, z0: z - rows[0] * radius - 0.3, z1: z + rows[0] * radius + 0.3 })),
    { x0: RING.x - 1, x1: RING.x + 1, z0: RING.z - 1, z1: RING.z + 1 },
  ],
});

// ------------------------------------------------------------------ the shelter

function shelter(kit) {
  const { x0, x1, back, front, high, low } = SHELTER;
  const deep = front - back;
  const roofAt = (z) => low + ((z - back) / deep) * (high - low);
  const post = (x, z) => kit.log([x, -0.25, z], [x + kit.random.range(-0.03, 0.03), roofAt(z) - 0.1, z], 0.075, { tint: OLD, bend: 0.03 });
  for (const x of [x0 + 0.06, (x0 + x1) / 2 - 0.2, x1 - 0.06]) for (const z of [back + 0.06, front - 0.1]) post(x, z);
  for (const z of [back + 0.06, front - 0.1]) kit.log([x0 - 0.2, roofAt(z) - 0.05, z], [x1 + 0.2, roofAt(z) - 0.05, z], 0.065, { tint: OLD, bend: 0.02 });
  const walls = { outside: GREY, inside: [0.4, 0.36, 0.31], missing: 0.05 };
  kit.within({ at: [0, 0, back + 0.02], turn: Math.PI }, () => plankWall(kit, { from: -x1, to: -x0, low: 0.02, high: low - 0.1, ...walls }));
  // Along a turned wall x runs the other way on the right side than on the left.
  kit.within({ at: [x1 - 0.02, 0, 0], turn: TURN }, () => plankWall(kit, { from: -front + 0.35, to: -back, low: 0.02, high: (u) => roofAt(-u) - 0.12, ...walls }));
  kit.within({ at: [x0 + 0.02, 0, 0], turn: -TURN }, () => plankWall(kit, { from: back, to: front - 0.35, low: 0.02, high: (u) => roofAt(u) - 0.12, ...walls }));
  // Tin on rafters. One sheet has slipped.
  const angle = -Math.atan2(high - low, deep);
  const long = deep / Math.cos(angle) + 0.75;
  for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 5) kit.board('boards', [0.05, 0.1, long - 0.15], [x, roofAt((front + back) / 2) + 0.05, (front + back) / 2 + 0.05], { turn: [angle, 0, 0], tint: OLD });
  const sheets = 5;
  const wide = (x1 - x0 + 0.5) / sheets;
  for (let i = 0; i < sheets; i++) {
    const slipped = i === 3;
    kit.within({ at: [x0 - 0.25 + (i + 0.5) * wide, roofAt((front + back) / 2) + 0.12 + (i % 2) * 0.012, (front + back) / 2 + 0.05 - (slipped ? 0.22 : 0)], turn: [angle, slipped ? 0.05 : 0, 0] }, () => corrugated(kit, wide + 0.07, long));
  }
}

function lockerBody(kit, { x, id }) {
  const { wide: w, deep: d, high: h, z } = LOCKER;
  const steel = (size, at, more) => kit.board('rusty', size, at, { tint: GREEN, edge: 0.003, spread: 0.05, ...more });
  kit.within({ at: [x, 0, z] }, () => {
    for (const s of [-1, 1]) steel([0.012, h, d], [s * (w / 2 - 0.006), h / 2, 0]);
    steel([w, h, 0.01], [0, h / 2, -d / 2 + 0.005]);
    steel([w, 0.014, d], [0, h - 0.007, 0]);
    steel([w, 0.09, 0.012], [0, 0.045, d / 2 - 0.02]);
    steel([w, 0.012, d - 0.02], [0, 0.085, 0]);
    steel([w, 0.035, 0.014], [0, h - 0.03, d / 2 - 0.008]);
    kit.board('rusty', [0.012, 0.02, d - 0.1], [0, h - 0.12, 0], { tint: STEEL }); // rail for hangers
    if (id !== 'broken') return;
    // This one is full of what the crew left: shelves, helmets, a boot.
    for (const y of [0.5, 0.95, 1.4]) steel([w - 0.03, 0.01, d - 0.04], [0, y, -0.01]);
    for (const [hx, y, tint] of [[-0.12, 1.41, [0.34, 0.2, 0.02]], [0.14, 1.41, [0.3, 0.29, 0.26]], [-0.1, 0.96, [0.34, 0.2, 0.02]], [0.13, 0.96, [0.2, 0.03, 0.02]]]) helmet(kit, [hx, y, 0.02], tint);
    kit.cushion('canvas', [0.4, 0.2, 0.34], [0, 0.6, 0], { tint: [0.1, 0.09, 0.07], round: 4, dents: 0.12 });
    kit.cushion('canvas', [0.36, 0.26, 0.3], [0.03, 0.22, 0], { tint: [0.06, 0.07, 0.08], round: 4, dents: 0.14 });
  });
}

function helmet(kit, at, tint) {
  kit.turned('paint', [[0.142, 0.0], [0.146, 0.006], [0.124, 0.016], [0.118, 0.06], [0.09, 0.105], [0.045, 0.128], [0, 0.133]], at, { tint, sides: 22 });
}

// A locker's door hangs from 0,0,0 and reaches along +x, facing +z. It has slits
// at the height of your eyes, leaning so that you see out and down through them.
function lockerDoor(kit) {
  const [w, h] = [LOCKER.wide - 0.02, LOCKER.high - 0.15];
  const steel = (size, at, more) => kit.board('rusty', size, at, { tint: GREEN, edge: 0.002, spread: 0.03, ...more });
  const slits = [[0.1, 0.34], [1.05, 1.63]]; // from and to, the lower ones for the air
  const edge = 0.055;
  for (const x of [edge / 2, w - edge / 2]) steel([edge, h, 0.016], [x, h / 2, 0]);
  let y = 0;
  for (const [from, to] of [...slits, [h, h]]) {
    if (from > y) steel([w - edge * 2, from - y, 0.012], [w / 2, (y + from) / 2, 0]);
    y = to;
  }
  for (const [from, to] of slits) {
    const count = Math.round((to - from) / 0.052);
    for (let i = 0; i < count; i++) steel([w - edge * 2, 0.04, 0.003], [w / 2, from + ((i + 0.5) * (to - from)) / count, 0], { turn: [-0.8, 0, 0], edge: 0 });
  }
  steel([0.03, 0.13, 0.02], [w - 0.05, 0.92, 0.016], { tint: STEEL });
  steel([0.012, 0.1, 0.03], [w - 0.05, 0.92, 0.036], { tint: STEEL });
  steel([0.1, 0.045, 0.002], [w / 2, 0.98, 0.0075], { tint: [0.3, 0.29, 0.25] }); // a name on a strip, washed out
  for (const at of [0.2, h - 0.2]) kit.log([0, at - 0.04, 0.004], [0, at + 0.04, 0.004], 0.008, { material: 'iron', ends: 'iron', tint: STEEL, sides: 8, uneven: 0, bend: 0 });
}

const doorAt = ({ x }) => [x - LOCKER.wide / 2 + 0.01, 0.1, LOCKER.z + LOCKER.deep / 2 + 0.004];

function table(kit) {
  const { random } = kit;
  const { x, z, long, wide, top } = TABLE;
  kit.within({ at: [x, 0, z] }, () => {
    for (let i = 0; i < 4; i++) kit.board('boards', [long, 0.04, wide / 4 - 0.008], [random.range(-0.02, 0.02), top - 0.02, -wide / 2 + ((i + 0.5) * wide) / 4], { tint: OLD, edge: 0.006, spread: 0.16 });
    for (const e of [-0.72, 0.72]) {
      for (const s of [-1, 1]) kit.board('boards', [0.05, 0.9, 0.1], [e, top / 2 - 0.02, s * 0.2], { turn: [s * -0.5, 0, 0], tint: OLD });
      kit.board('boards', [0.05, 0.1, 0.62], [e, top - 0.09, 0], { tint: OLD });
    }
    for (const s of [-1, 1]) {
      kit.board('boards', [long - 0.1, 0.045, 0.24], [0, 0.44, s * 0.68], { tint: OLD, edge: 0.006 });
      for (const e of [-0.75, 0.75]) kit.log([e, -0.05, s * 0.68], [e, 0.42, s * 0.68], 0.085, { material: 'bark', tint: 0.7, sides: 12 });
    }
    // Supper for seven, and one more place that somebody laid.
    const tin = [0.3, 0.3, 0.28];
    for (let i = 0; i < 8; i++) {
      const [px, pz] = [-0.78 + (i % 4) * 0.52, i < 4 ? -0.24 : 0.24];
      const skew = i === 7 ? 0 : 1; // the eighth is laid perfectly straight
      const at = [px + skew * random.range(-0.05, 0.05), top, pz + skew * random.range(-0.03, 0.03)];
      kit.turned('enamel', [[0, 0.004], [0.075, 0.004], [0.108, 0.018], [0.112, 0.018], [0.08, 0], [0, 0]], at, { tint: skew ? tin : [0.5, 0.5, 0.47], sides: 24 });
      if (i !== 5) mug(kit, [at[0] + 0.15, top, pz + (i < 4 ? 0.06 : -0.06)], skew ? [0.26, 0.26, 0.24] : [0.46, 0.46, 0.43]);
    }
    mug(kit, [0.93, 0.045, 0.1], tin); // and one on the ground
  });
}

// ------------------------------------------------------------------ outside

// A stack of logs between stakes. Returns how high it is.
function deck(kit, { x, z, turn, rows, long, radius }) {
  const { random } = kit;
  const step = radius * 1.74;
  kit.within({ at: [x, 0, z], turn: degrees(turn) }, () => {
    for (const e of [-long * 0.32, long * 0.32]) kit.log([e, 0.02, -rows[0] * radius - 0.1], [e, 0.02, rows[0] * radius + 0.1], 0.09, { material: 'bark', tint: 0.6, sides: 10 }); // they lie on two bearers
    rows.forEach((count, row) => {
      for (let i = 0; i < count; i++) {
        const across = (i - (count - 1) / 2) * radius * 2.02;
        const [r, slip] = [radius * random.range(0.9, 1.0), random.range(-0.22, 0.22)];
        const y = 0.1 + radius + row * step;
        kit.log([-long / 2 + slip, y, across], [long / 2 + slip, y + random.range(-0.02, 0.02), across + random.range(-0.02, 0.02)], r, { material: 'bark', tint: random.range(0.6, 0.85), endTint: random.range(0.42, 0.62), sides: 14, uneven: 0.05, bend: 0.02, thin: random.range(0.84, 1) });
      }
    });
    for (const e of [-long * 0.36, long * 0.36]) for (const s of [-1, 1]) kit.log([e, -0.2, s * (rows[0] * radius + 0.07)], [e, 1.15, s * (rows[0] * radius + 0.13)], 0.05, { material: 'bark', tint: 0.6, sides: 9 });
  });
  return 0.1 + radius * 2 + (rows.length - 1) * step;
}

function drum(kit, at, { turn = 0, tint }) {
  const rib = (y) => [[0.288, y - 0.02], [0.3, y], [0.288, y + 0.02]];
  kit.turned('rusty', [[0, 0.012], [0.275, 0.012], [0.288, 0], ...rib(0.29), ...rib(0.59), [0.288, 0.88], [0.275, 0.868], [0, 0.868]], at, { turn, tint, sides: 26 });
}

function byTheDrums(kit) {
  for (const [i, [x, z, shade]] of DRUMS.entries()) drum(kit, [x, 0, z], { tint: i ? [0.03 * shade, 0.055 * shade, 0.085 * shade] : [0.2 * shade, 0.035, 0.02], turn: i });
  const { x, z, top } = CAN_STAND;
  kit.within({ at: [x, 0, z], turn: 0.3 }, () => {
    for (const s of [-1, 1]) for (const y of [0.075, 0.2]) {
      kit.board('boards', [0.56, 0.11, 0.018], [0, y, s * 0.19], { tint: OLD, edge: 0.003 });
      kit.board('boards', [0.018, 0.11, 0.36], [s * 0.27, y, 0], { tint: OLD, edge: 0.003 });
    }
    for (let i = 0; i < 4; i++) kit.board('boards', [0.56, 0.018, 0.094], [0, top - 0.009, -0.15 + i * 0.1], { tint: OLD, edge: 0.003 });
  });
}

function fireRing(kit) {
  const { random } = kit;
  kit.within({ at: [RING.x, 0, RING.z] }, () => {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const s = random.range(0.2, 0.28);
      kit.stones([s, s * 0.8, s * 0.9], [Math.sin(a) * 0.52, 0.05, Math.cos(a) * 0.52], { tint: 0.6, turn: random.range(0, 3), rough: 0.05, step: 0.1 });
    }
    for (let i = 0; i < 5; i++) {
      const a = random.range(0, 6.28);
      kit.log([Math.sin(a) * 0.36, 0.05, Math.cos(a) * 0.36], [-Math.sin(a) * 0.1, 0.12 + i * 0.03, -Math.cos(a) * 0.1], 0.04, { material: 'bark', tint: 0.12, endTint: 0.08, sides: 8 });
    }
  });
}

// Whatever the crew did not carry: a saw in its cut, wedges, a chain.
function sawnTrunk(kit) {
  kit.within({ at: [-6.3, 0, 2.9], turn: 0.5 }, () => {
    kit.log([-1.5, 0.3, 0], [1.5, 0.27, 0], 0.27, { material: 'bark', tint: 0.75, endTint: 0.5, sides: 18, uneven: 0.05 });
    kit.within({ at: [0.35, 0.52, 0], turn: [0, TURN, 0] }, () => {
      // A long two-man saw, stuck where they stopped.
      const blade = new THREE.Shape([[-0.75, -0.02], [0.75, -0.02], [0.72, 0.07], [0.3, 0.115], [-0.3, 0.115], [-0.72, 0.07]].map(([a, b]) => new THREE.Vector2(a, b)));
      kit.shape('rusty', new THREE.ExtrudeGeometry(blade, { depth: 0.003, bevelEnabled: false }), [0, 0, 0], { tint: STEEL });
      for (const e of [-0.72, 0.72]) kit.log([e, 0.02, 0.002], [e, 0.3, 0.002], 0.017, { material: 'boards', ends: null, tint: OLD, sides: 9, uneven: 0.02 });
    });
  });
}

function solids() {
  const { x0, x1, back, front, high, low } = SHELTER;
  const { x, z, long, wide, top } = TABLE;
  const around = (cx, cz, hx, hz, more) => ({ x0: cx - hx, x1: cx + hx, z0: cz - hz, z1: cz + hz, ...more });
  return [
    { x0, x1, z0: back - 0.03, z1: back + 0.08, top: low },
    { x0: x0 - 0.02, x1: x0 + 0.1, z0: back, z1: front - 0.35, top: low },
    { x0: x1 - 0.1, x1: x1 + 0.02, z0: back, z1: front - 0.35, top: low },
    { x0: x0 - 0.2, x1: x1 + 0.2, z0: back - 0.2, z1: front + 0.25, top: high + 0.15, gap: low - 0.1 }, // roof
    ...[x0 + 0.06, (x0 + x1) / 2 - 0.2, x1 - 0.06].map((px) => around(px, front - 0.1, 0.075, 0.075, { top: high })),
    around(x, z, long / 2, wide / 2, { top }),
    ...[-1, 1].map((s) => around(x, z + s * 0.68, long / 2 - 0.05, 0.12, { top: 0.46 })),
    ...LOCKERS.map((l) => around(l.x, LOCKER.z, LOCKER.wide / 2, LOCKER.deep / 2, { top: LOCKER.high, id: l.id })),
    { x0: -0.5, x1: -0.26, z0: LOCKER.z + LOCKER.deep / 2, z1: LOCKER.z + LOCKER.deep / 2 + 0.58, top: 1.9 }, // the broken door
    around(CAN_STAND.x, CAN_STAND.z, 0.29, 0.22, { top: CAN_STAND.top }),
  ];
}

// stand: where the mimic's true form looks in from, since it is too tall for the roof.
const HIDING = LOCKERS.filter(({ id }) => id !== 'broken').map(({ id, x }) => ({
  id, kind: 'locker', name: 'locker', words: 'hide inside', stance: 'stand',
  target: { x, y: LOCKER.high / 2, z: LOCKER.z, halfX: LOCKER.wide / 2, halfY: LOCKER.high / 2, halfZ: LOCKER.deep / 2 + 0.01 },
  front: { x, z: LOCKER.z + 0.82 }, stand: { x, z: -1.9 }, inside: { x, y: 1.47, z: LOCKER.z - 0.04, yaw: 180 }, look: { yaw: 55, pitch: 26 },
}));

export async function buildCamp({ scene, terrain, colliders, atmosphere, cabin, config }, plan) {
  const frame = createFrame(plan);
  const random = createRandom(config.seed + 131);
  const floor = terrain.groundAt(plan.x, plan.z);
  const materials = { ...cabin.materials, rusty: rusty(cabin.materials, atmosphere) };

  const kit = new Carpentry(random, TILES);
  shelter(kit);
  for (const locker of LOCKERS) lockerBody(kit, locker);
  table(kit);
  const tops = DECKS.map((plan) => deck(kit, plan));
  byTheDrums(kit);
  fireRing(kit);
  sawnTrunk(kit);
  const sunk = { at: [CRAWLER.at[0], -0.09, CRAWLER.at[2]], turn: [0, degrees(CRAWLER.turn), 0.025] };
  kit.within(sunk, () => crawler(kit));
  const group = kit.build(materials);
  group.name = 'camp';
  group.position.set(plan.x, floor, plan.z);
  group.rotation.y = frame.angle;
  scene.add(group);

  // The broken locker's door hangs by one hinge; the other two move.
  const leaves = {};
  for (const locker of LOCKERS) {
    const leafKit = new Carpentry(random, TILES);
    lockerDoor(leafKit);
    const object = leafKit.build(materials);
    object.position.set(...doorAt(locker));
    group.add(object);
    if (locker.id === 'broken') object.rotation.set(0.03, -1.9, 0.09);
    else leaves[locker.id] = [{ object, side: 1, turn: 0 }];
  }

  const place = { frame, floor };
  const solid = makeSolid(colliders, place, solids());
  // What stands at an angle has a frame of its own.
  const turned = ({ x, z, turn }, boxes) => makeSolid(colliders, { frame: createFrame({ ...frame.toWorld(x, z), turn: plan.turn + turn }), floor }, boxes);
  DECKS.forEach((d, i) => turned(d, [{ x0: -d.long / 2 - 0.1, x1: d.long / 2 + 0.1, z0: -d.rows[0] * d.radius - 0.1, z1: d.rows[0] * d.radius + 0.1, top: tops[i] }]));
  turned({ x: CRAWLER.at[0], z: CRAWLER.at[2], turn: CRAWLER.turn }, CRAWLER_SOLID.map(([x0, x1, z0, z1, top]) => ({ x0, x1, z0, z1, top })));
  turned({ x: -6.3, z: 2.9, turn: 28.6 }, [{ x0: -1.5, x1: 1.5, z0: -0.27, z1: 0.27, top: 0.85 }]);
  for (const [x, z] of DRUMS) {
    const at = frame.toWorld(x, z);
    colliders.addPost(at.x, at.z, 0.3, floor + 0.88);
  }
  const ring = frame.toWorld(RING.x, RING.z);
  colliders.addPost(ring.x, ring.z, 0.6, floor + 0.3);

  return { id: 'camp', frame, floor, group, materials, hidingSpots: placeSpots(place, HIDING, solid, leaves) };
}
