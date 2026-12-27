// HollowLog.js
// @version 0.9.0
// A great trunk that came down long ago and rotted hollow. Its broken end faces
// the trail. You crawl in feet last, and look out at whatever comes along.
//
// In its own metres: 0,0,0 is on the ground in the middle of the trunk, and z runs
// along it towards the open end. The other end is shut by its own root plate.

import * as THREE from 'three';
import { createFrame, createNoise, createRandom, lerp, smoothstep } from '../core/math.js';
import { Carpentry } from './Carpentry.js';
import { TILES } from './Cabin.js';

const HALF = 2.3; // half its length
const AXIS = 0.54; // height of its middle above the ground
const OUTER = 0.66;
const INNER = 0.5;
const AROUND = 56; // pieces round the trunk
const ALONG = 30; // and along it
const WHOLE = HALF - 0.42; // up to here it is whole, and from here to its mouth broken

export function logPad(plan) {
  return {
    frame: createFrame(plan), x0: -1.3, x1: 1.3, z0: -3, z1: HALF + 2.2, blend: 3.5,
    bare: [{ x0: -0.85, x1: 0.85, z0: -HALF - 0.8, z1: HALF + 1 }, { x0: -1.2, x1: 1.2, z0: HALF, z1: HALF + 2.8 }],
  };
}

// The trunk as a tube with a wall: bark outside, rot inside, and a ragged open end.
function trunk(noise, random) {
  const lists = { bark: { position: [], normal: [], uv: [], index: [] }, rot: { position: [], normal: [], uv: [], index: [] } };
  // Splinters: every other corner of the edge stands out.
  const teeth = Array.from({ length: AROUND }, (_, i) => (i % 2 ? random.range(0.03, 0.14) + (random.chance(0.2) ? 0.16 : 0) : 0));
  const ragged = (k) => {
    const i = ((k % AROUND) + AROUND) % AROUND;
    const a = (i / AROUND) * Math.PI * 2;
    return HALF - 0.26 + Math.cos(a) * 0.15 + noise(Math.sin(a) * 1.7 + 5, Math.cos(a) * 1.7) * 0.16 + teeth[i]; // the upper lip reaches out furthest
  };
  const point = (inside, i, k) => {
    const a = (k / AROUND) * Math.PI * 2; // from the top
    const z = i === ALONG ? ragged(k) : lerp(-HALF, WHOLE, i / (ALONG - 1));
    const [x0, y0] = [Math.sin(a), Math.cos(a)];
    let r = inside ? INNER : OUTER;
    r += noise(x0 * 1.6 + z * 0.5, y0 * 1.6 + z * 0.7) * (inside ? 0.05 : 0.06) + noise(z * 2.3 + x0 * 4, y0 * 4 + 9) * (inside ? 0.028 : 0.03);
    if (!inside) r *= 1 + 0.12 * smoothstep(-1.2, -HALF, z); // wider towards the roots
    if (inside && i === ALONG) r += 0.05; // a thin, broken edge
    if (inside && y0 < -0.55) r = Math.min(r, INNER * lerp(1, 0.9, (-y0 - 0.55) / 0.45)); // litter on the bottom
    return [x0 * r, AXIS + y0 * r, z];
  };
  const add = (list, corners, uvs, out) => {
    const first = list.position.length / 3;
    corners.forEach((p, q) => {
      list.position.push(...p);
      list.normal.push(...out[q]);
      list.uv.push(...uvs[q]);
    });
    // Wound so that its front faces along its normals.
    const [a, b, c] = corners.map((p) => new THREE.Vector3(...p));
    const n = b.sub(a).cross(c.sub(a));
    const right = n.x * out[0][0] + n.y * out[0][1] + n.z * out[0][2] > 0;
    list.index.push(...(right ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((q) => first + q));
  };
  for (const inside of [false, true]) {
    const list = inside ? lists.rot : lists.bark;
    // Slopes of the surface, from its neighbours.
    const normal = (i, k) => {
      const v = (p, q) => new THREE.Vector3(...point(inside, p, q));
      const [near, far] = i < ALONG - 1 ? [Math.max(0, i - 1), i + 1] : [ALONG - 3, ALONG - 1]; // the ragged end goes on as the trunk does
      const along = v(far, k).sub(v(near, k));
      const round = v(Math.min(i, ALONG - 1), k + 1).sub(v(Math.min(i, ALONG - 1), k - 1));
      const n = round.cross(along).normalize();
      const a = (k / AROUND) * Math.PI * 2;
      const outwards = n.x * Math.sin(a) + n.y * Math.cos(a) > 0;
      return n.multiplyScalar(outwards === inside ? -1 : 1).toArray();
    };
    for (let i = 0; i < ALONG; i++) {
      for (let k = 0; k < AROUND; k++) {
        const at = [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]];
        const corners = at.map(([p, q]) => point(inside, p, q));
        add(list, corners, at.map(([, q], c) => [(q / AROUND) * 2, corners[c][2] / 1.9]), at.map(([p, q]) => normal(p, q)));
      }
    }
  }
  // The thickness of the wall at the ragged end, with its fibres running across.
  for (let k = 0; k < AROUND; k++) {
    const [u, v] = [k, k + 1].map((q) => (q / AROUND) * 2);
    add(lists.rot, [point(false, ALONG, k), point(false, ALONG, k + 1), point(true, ALONG, k + 1), point(true, ALONG, k)], [[u, 0], [v, 0], [v, 0.09], [u, 0.09]], Array(4).fill([0, 0, 1]));
  }
  return Object.fromEntries(Object.entries(lists).map(([name, { position, normal, uv, index }]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    return [name, g];
  }));
}

// A root: a crooked tube that gets thinner and hangs down towards its end.
function root(kit, from, way, length, radius, tint) {
  const { random } = kit;
  const d = new THREE.Vector3(...way).normalize();
  const points = [0, 0.18, 0.36, 0.55, 0.76, 1].map((t) => {
    const crooked = length * 0.09 * (t > 0);
    return new THREE.Vector3(...from).addScaledVector(d, length * t).add(new THREE.Vector3(random.range(-1, 1), random.range(-1, 1), random.range(-1, 1)).multiplyScalar(crooked)).add(new THREE.Vector3(0, -length * 0.35 * t * t, 0));
  });
  const curve = new THREE.CatmullRomCurve3(points);
  const [rings, sides] = [12, radius > 0.02 ? 7 : 4];
  const tube = new THREE.TubeGeometry(curve, rings, 1, sides);
  const { position } = tube.attributes;
  const [p, c] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < position.count; i++) {
    const t = Math.floor(i / (sides + 1)) / rings;
    curve.getPointAt(t, c);
    p.fromBufferAttribute(position, i).sub(c).multiplyScalar(radius * lerp(1, 0.2, t ** 0.7)).add(c);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  kit.shape('bark', tube, [0, 0, 0], { tint });
}

// A flat clod of earth with a ragged outline, lumpy in front and behind.
function clod(noise, radius, thick) {
  const ball = new THREE.SphereGeometry(1, 48, 30).rotateX(Math.PI / 2); // its poles in front and behind
  const { position, uv } = ball.attributes;
  const other = radius * 31;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const out = Math.hypot(x, y) || 1;
    const edge = 1 + noise((x / out) * 1.8 + other, (y / out) * 1.8) * 0.3 + noise((x / out) * 6 + z, (y / out) * 6 + other) * 0.12;
    const lumps = noise(x * 2.4 + other, y * 2.4 + z) * 0.5 + noise(x * 6 + z, y * 6 + other) * 0.28 + noise(x * 14 + other, y * 14 + z) * 0.12;
    position.setXYZ(i, x * radius * edge, y * radius * edge, (z + lumps * Math.sign(z) * Math.min(1, Math.abs(z) * 3)) * thick);
    uv.setXY(i, (x * radius) / 0.9 + z * 0.2, (y * radius) / 0.9 + other);
  }
  ball.computeVertexNormals();
  return ball;
}

// Earth that came up with the roots, and the roots themselves.
function rootPlate(kit, noise) {
  const { random } = kit;
  const soil = (n) => [0.115, 0.085, 0.06].map((v) => v * lerp(0.6, 1.1, n.y * 0.5 + 0.5));
  kit.shape('stone', clod(noise, 0.95, 0.3), [0, 0.68, -HALF - 0.12], { tint: soil });
  kit.shape('stone', clod(noise, 0.62, 0.26), [0.14, 0.82, -HALF - 0.36], { tint: soil });
  const brown = () => [0.24, 0.185, 0.14].map((v) => v * random.range(0.6, 1.15));
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + random.range(-0.14, 0.14);
    const [x, y] = [Math.sin(a), Math.cos(a)];
    const start = random.range(0.3, 0.85);
    const long = random.range(0.4, 1.15) * (y < -0.4 ? 0.4 : 1);
    const from = [x * start, 0.7 + y * start, -HALF - random.range(0.1, 0.4)];
    const way = [x + random.range(-0.5, 0.5), y + random.range(-0.3, 0.4), random.range(-1, 0.25)];
    root(kit, from, way, long, random.range(0.014, 0.046), brown());
    for (let j = 0; j < 3; j++) root(kit, from.map((v, k) => v + way[k] * long * random.range(0.1, 0.4)), [x + random.range(-1, 1), y - random.range(0.2, 1.4), random.range(-1, 0.3)], random.range(0.15, 0.5), random.range(0.004, 0.011), brown());
  }
}

// What grew on it, and the stumps of its branches.
function outside(kit) {
  const { random } = kit;
  const on = (z, a, r) => [Math.sin(a) * r, AXIS + Math.cos(a) * r, z];
  for (const [z, a, long, r] of [[-1.25, 0.5, 0.42, 0.055], [-0.3, -0.75, 0.3, 0.04], [0.95, 0.3, 0.2, 0.045]]) {
    kit.log(on(z, a, 0.58), on(z + 0.16, a + 0.05, 0.62 + long), r, { material: 'bark', tint: [0.42, 0.37, 0.31], endTint: [0.5, 0.4, 0.3], sides: 9, thin: 0.6, bend: 0.06, uneven: 0.14 });
  }
  // Shelves of fungus, one above the other.
  for (const [z, a, count] of [[1.25, 1.25, 4], [0.2, -1.4, 5], [-0.9, 1.5, 3]]) {
    for (let i = 0; i < count; i++) {
      const wide = random.range(0.055, 0.12);
      const pale = random.range(0.7, 1.1);
      const shelf = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(wide, wide * 0.42, wide * 1.15);
      kit.shape('stone', shelf, on(z + random.range(-0.16, 0.16), a + (i - count / 2) * 0.2, 0.69), { tint: (n) => [0.62, 0.5, 0.34].map((v) => v * pale * (n.y < 0.45 ? 1.35 : 0.8)), turn: [0, random.range(0, 6), 0] });
    }
  }
}

export function buildHollowLog(world, plan) {
  const { scene, terrain, colliders, config, cabin: { materials } } = world;
  const frame = createFrame(plan);
  const random = createRandom(config.seed + 83);
  const floor = terrain.groundAt(plan.x, plan.z);

  const kit = new Carpentry(random, { ...TILES, rot: 1.9 });
  const noise = createNoise(config.seed + 84);
  const { bark, rot } = trunk(noise, random);
  // Moss on top, and bare bark where it lies on the ground.
  kit.shape('moss', bark, [0, 0, 0], { tint: (n) => [0.43, 0.4, 0.39].map((v) => v * lerp(0.42, 1, smoothstep(-0.7, 0.5, n.y))), spread: 0 });
  // Darker the deeper in, because hardly any light gets there.
  kit.shape('bark', rot, [0, 0, 0], { tint: (n, p) => [0.74, 0.5, 0.33].map((v) => v * lerp(0.02, 1, smoothstep(0.1, HALF + 0.1, p.z) ** 1.3)), spread: 0 });
  rootPlate(kit, noise);
  outside(kit);
  // Leaves and crumbs of rot that blew in.
  for (let i = 0; i < 70; i++) {
    const z = random.range(-1.4, HALF + 0.5);
    kit.board('paint', [random.range(0.02, 0.06), 0.004, random.range(0.015, 0.04)], [random.range(-0.24, 0.24), z > HALF - 0.2 ? 0.012 : AXIS - INNER * 0.88 + random.range(0, 0.02), z], { tint: [0.13, 0.085, 0.045], turn: [random.range(-0.4, 0.4), random.range(0, 6), random.range(-0.4, 0.4)], edge: 0, spread: 0.5 });
  }
  const group = kit.build({ ...materials, moss: world.forestMaterials.mossyLog });
  group.name = 'hollow log';
  group.position.set(plan.x, floor, plan.z);
  group.rotation.y = frame.angle;
  scene.add(group);

  const box = (x, z, halfX, halfZ, top) => colliders.addBox({ ...frame.toWorld(x, z), halfX, halfZ, angle: frame.angle, base: floor, top });
  const solid = box(0, -0.05, OUTER, HALF - 0.05, AXIS + OUTER - 0.06);
  box(0, -HALF - 0.2, 0.95, 0.36, 1.6);

  const spot = (x, z, y) => ({ ...frame.toWorld(x, z), y: floor + y });
  const mouth = { ...frame.toWorld(0, HALF), outX: frame.toWorld(0, HALF + 1.1).x, outZ: frame.toWorld(0, HALF + 1.1).z };
  return {
    id: 'log', frame, floor, group, solid,
    // From just above the ground, or a square of it in front of the lower lip is dark too.
    indoors: { frame, floor: floor + 0.06, half: [INNER, 0.9, HALF], openings: [{ kind: 'mouth', at: [0, AXIS, HALF], inward: [0, 0, -1], width: 1, low: 0, high: 1, area: 0.8 }] },
    shelter: plan.shelter,
    contains: (x, z) => {
      const at = frame.toLocal(x, z);
      return Math.abs(at.x) < INNER && Math.abs(at.z) < HALF;
    },
    // Too low for its arm to feel about in: it looks in from the front instead.
    openings: [{ kind: 'mouth', ...mouth, width: 1.4, low: floor, high: floor + 1, beyond: true }],
    hidingSpots: [{
      id: 'log', kind: 'log', name: 'hollow log', words: 'crawl inside', stance: 'crouch', turn: plan.crawl,
      position: spot(0, 1.2, AXIS),
      target: { ...spot(0, HALF - 0.4, AXIS), halfX: 0.6, halfY: 0.55, halfZ: 0.42, angle: frame.angle },
      front: spot(0, HALF + 0.75, 0.6),
      stand: frame.toWorld(0, HALF + 2),
      inside: { ...spot(0, HALF - 1.35, 0.46), yaw: 180 + frame.turn }, look: { yaw: 42, pitch: 15 },
      solid, leaves: [],
    }],
  };
}
