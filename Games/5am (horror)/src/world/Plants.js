// Plants.js
// @version 0.9.0
// Builds the shapes in the forest: trunks, branches, ferns, rocks and logs.
// Each function returns plain geometry; Forest.js decides where they stand. `far`
// is the same tree made of far fewer triangles, for a distance and for moon shadows.

import * as THREE from 'three';
import { createNoise, lerp } from '../core/math.js';

const UP = new THREE.Vector3(0, 1, 0);
const BARK_TILE = 1.9; // metres of trunk covered by one copy of the bark picture

// Collects vertices for one shape. aSway says how far the wind moves each one.
class Shape {
  position = [];
  normal = [];
  uv = [];
  sway = [];
  index = [];

  vertex(p, n, u, v, sway = 0) {
    this.position.push(p.x, p.y, p.z);
    this.normal.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.sway.push(sway);
    return this.sway.length - 1;
  }

  // Two triangles between neighbouring pairs of vertices.
  quad(a, b, c, d) {
    this.index.push(a, b, c, b, d, c);
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.sway, 1));
    g.setIndex(this.index);
    return g;
  }
}

// ------------------------------------------------------------------ wood

// A slightly crooked upright trunk. Returns a function giving its centre at a height.
function growTrunk(shape, random, { height, base, top, sides = 10, rings = 11, flare = 0.55, crook = 0.25, repeats = 1, from = -0.5, sway = 0 }) {
  const p1 = random.range(0, 6.28);
  const p2 = random.range(0, 6.28);
  const lean = { x: random.range(-1, 1) * crook, z: random.range(-1, 1) * crook };
  const centre = (y) => {
    const t = Math.max(0, y / height);
    return {
      x: lean.x * t ** 1.4 + Math.sin(t * 5.1 + p1) * crook * 0.18 - Math.sin(p1) * crook * 0.18,
      z: lean.z * t ** 1.4 + Math.cos(t * 4.3 + p2) * crook * 0.18 - Math.cos(p2) * crook * 0.18,
    };
  };
  const radiusAt = (y) => lerp(base, top, Math.min(1, Math.max(0, y / height)) ** 0.85) + flare * base * Math.exp(-Math.max(0, y) / 0.26);
  const swayAt = (y) => sway * Math.max(0, y / height) ** 2;
  const draw = (into, sides, rings) => {
    let previous = null;
    for (let i = 0; i <= rings; i++) {
      const y = i === 0 ? from : height * ((i - 1) / (rings - 1)) ** 1.35;
      const c = centre(y);
      const r = radiusAt(y);
      const ring = [];
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        const root = Math.exp(-Math.max(0, y) / 0.35) * 0.16;
        const lump = 1 + (0.05 + root) * Math.sin(a * 3 + p1) + 0.035 * Math.sin(a * 5 + p2 + y * 0.8);
        const p = { x: c.x + Math.cos(a) * r * lump, y, z: c.z + Math.sin(a) * r * lump };
        ring.push(into.vertex(p, { x: Math.cos(a), y: 0.05, z: Math.sin(a) }, (k / sides) * repeats, y / BARK_TILE, swayAt(y)));
      }
      if (previous) for (let k = 0; k < sides; k++) into.quad(previous[k], ring[k], previous[k + 1], ring[k + 1]);
      previous = ring;
    }
  };
  draw(shape, sides, rings);
  return { centre, radiusAt, swayAt, drawAgain: draw };
}

// A tapering limb from `start` along `direction`, sagging or lifting as it goes.
function growLimb(shape, start, direction, { length, base, tip = 0.004, sides = 4, segments = 3, sag = 0, sway = [0, 0], twist = 0 }) {
  const d = direction.clone().normalize();
  const side = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : UP).normalize();
  const over = new THREE.Vector3().crossVectors(side, d);
  let previous = null;
  const at = (t) => start.clone().addScaledVector(d, length * t).addScaledVector(UP, -sag * length * t * t).addScaledVector(side, Math.sin(t * 4 + twist) * length * 0.035);
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const c = at(t);
    const r = lerp(base, tip, t);
    const ring = [];
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(over, Math.sin(a));
      ring.push(shape.vertex(c.clone().addScaledVector(n, r), n, (k / sides) * 0.25, (t * length) / BARK_TILE, lerp(sway[0], sway[1], t)));
    }
    if (previous) for (let k = 0; k < sides; k++) shape.quad(previous[k], ring[k], previous[k + 1], ring[k + 1]);
    previous = ring;
  }
  return at;
}

// Flat cut end, with rings of growth on it.
function capEnd(shape, centre, normal, radius, sides = 12) {
  const side = new THREE.Vector3().crossVectors(normal, Math.abs(normal.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP).normalize();
  const over = new THREE.Vector3().crossVectors(normal, side);
  const middle = shape.vertex(centre, normal, 0.5, 0.5);
  let last = null;
  for (let k = 0; k <= sides; k++) {
    const a = (k / sides) * Math.PI * 2;
    const p = centre.clone().addScaledVector(side, Math.cos(a) * radius).addScaledVector(over, Math.sin(a) * radius);
    const v = shape.vertex(p, normal, 0.5 + Math.cos(a) * 0.49, 0.5 + Math.sin(a) * 0.49);
    if (last !== null) shape.index.push(middle, last, v);
    last = v;
  }
}

// ------------------------------------------------------------------ needles

// One spray of needles on a bent card, stem at `start`, tip at `length`.
function growSpray(shape, start, direction, { length, width, sag, roll, heart, sway, segments = length > 1.1 ? 3 : 2 }) {
  const d = direction.clone().normalize();
  const flat = new THREE.Vector3().crossVectors(UP, d).normalize();
  const across = flat.clone().applyAxisAngle(d, roll);
  let previous = null;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const c = start.clone().addScaledVector(d, length * t);
    c.y -= sag * length * t * t;
    // Light the needles as one soft mass: normals point out from the trunk and up.
    const n = c.clone().sub(heart).setY(0).normalize().multiplyScalar(0.75).addScaledVector(UP, 0.55).normalize();
    const pair = [-0.5, 0.5].map((s) => shape.vertex(c.clone().addScaledVector(across, s * width), n, 0.5 + s, 0.02 + t * 0.97, lerp(sway[0], sway[1], t)));
    if (previous) shape.quad(previous[0], previous[1], pair[0], pair[1]);
    previous = pair;
  }
}

function sprayBranch(shape, far, random, start, direction, heart, { length, sag, sway }) {
  const roll = random.range(-0.35, 0.35);
  const base = { length, sag, heart, sway };
  growSpray(shape, start, direction, { ...base, width: length * 0.86, roll });
  growSpray(shape, start, direction, { ...base, width: length * 0.62, roll: roll + Math.PI / 2 + random.range(-0.3, 0.3) });
  if (far) growSpray(far, start, direction, { ...base, width: length * 1.05, roll: roll * 1.6, segments: 1 });
}

// ------------------------------------------------------------------ trees

// Tall pine: bare trunk with dead stubs at eye level, crown high above.
export function pine(random) {
  const wood = new Shape();
  const needles = new Shape();
  const far = { wood: new Shape(), needles: new Shape() };
  const height = random.range(15, 21);
  const base = random.range(0.19, 0.31);
  const crown = height * random.range(0.34, 0.44);
  const sway = 0.09;
  const trunk = growTrunk(wood, random, { height, base, top: 0.035, sides: 11, rings: 12, crook: random.range(0.25, 0.75), repeats: base > 0.25 ? 2 : 1, sway });
  trunk.drawAgain(far.wood, 5, 6);

  const stubs = random.int(6) + 8;
  for (let i = 0; i < stubs; i++) {
    const y = random.range(1.5, crown);
    const a = random.range(0, 6.28);
    const c = trunk.centre(y);
    const out = new THREE.Vector3(Math.cos(a), random.range(-0.35, 0.3), Math.sin(a));
    const start = new THREE.Vector3(c.x, y, c.z).addScaledVector(out, trunk.radiusAt(y) * 0.7);
    const length = random.range(0.25, 1.0) * (0.6 + y / crown);
    const at = growLimb(wood, start, out, { length, base: random.range(0.010, 0.024), sag: random.range(-0.1, 0.35), twist: random.range(0, 6) });
    if (length > 0.8) {
      const fork = new THREE.Vector3(Math.cos(a + 0.7), random.range(-0.4, 0.2), Math.sin(a + 0.7));
      growLimb(wood, at(0.55), fork, { length: length * 0.4, base: 0.008, sides: 3, segments: 2 });
    }
  }
  for (let y = crown; y < height - 0.3; ) {
    const t = (y - crown) / (height - crown);
    const count = t < 0.75 ? 5 : 4;
    const turn = random.range(0, 6.28);
    for (let k = 0; k < count; k++) {
      const a = turn + (k / count) * Math.PI * 2 + random.range(-0.35, 0.35);
      const yy = y + random.range(-0.2, 0.2);
      const c = trunk.centre(yy);
      const heart = new THREE.Vector3(c.x, yy, c.z);
      const length = lerp(2.7, 0.7, t ** 0.9) * random.range(0.75, 1.15);
      const out = new THREE.Vector3(Math.cos(a), lerp(-0.12, 0.75, t) + random.range(-0.1, 0.15), Math.sin(a));
      const s0 = trunk.swayAt(yy);
      if (t < 0.35) growLimb(wood, heart, out, { length: length * 0.7, base: 0.032, sides: 3, segments: 2, sag: 0.12, sway: [s0, s0 + 0.03] });
      sprayBranch(needles, far.needles, random, heart.clone().addScaledVector(out, length * 0.08), out, heart, { length, sag: 0.16, sway: [s0, s0 + 0.075] });
    }
    y += lerp(0.72, 0.42, t);
  }
  return { wood: wood.build(), needles: needles.build(), far: { wood: far.wood.build(), needles: far.needles.build() }, radius: base, height, crown };
}

// Young spruce: branches right down to the ground. Blocks the view and rustles.
export function spruce(random, { tall = [2.6, 5.2], wide = [0.27, 0.34], from = 0.14 } = {}) {
  const wood = new Shape();
  const needles = new Shape();
  const far = { wood: new Shape(), needles: new Shape() };
  const height = random.range(...tall);
  const reach = height * random.range(...wide);
  const sway = 0.05;
  const trunk = growTrunk(wood, random, { height, base: 0.03 + height * 0.011, top: 0.008, sides: 6, rings: 6, flare: 0.3, crook: 0.12, sway });
  trunk.drawAgain(far.wood, 3, 4);
  // What the shade has killed: bare twigs below the first green boughs.
  for (let y = 0.5; y < from; y += random.range(0.1, 0.24)) {
    const a = random.range(0, 6.28);
    const c = trunk.centre(y);
    growLimb(wood, new THREE.Vector3(c.x, y, c.z), new THREE.Vector3(Math.cos(a), random.range(-0.3, 0.15), Math.sin(a)), { length: random.range(0.4, 1.1), base: 0.009, tip: 0.002, sides: 3, segments: 2, sag: random.range(0, 0.3), twist: random.range(0, 6) });
  }
  for (let y = from; y < height - 0.05; ) {
    const t = y / height;
    const count = t < 0.7 ? 6 : 4;
    const turn = random.range(0, 6.28);
    for (let k = 0; k < count; k++) {
      const a = turn + (k / count) * Math.PI * 2 + random.range(-0.3, 0.3);
      const yy = y + random.range(-0.05, 0.05);
      const c = trunk.centre(yy);
      const heart = new THREE.Vector3(c.x, yy, c.z);
      const full = (reach * (1 - t) ** 0.85 + 0.16) * random.range(0.78, 1.14);
      const out = new THREE.Vector3(Math.cos(a), lerp(-0.16, 0.9, t ** 1.5) + random.range(-0.08, 0.1), Math.sin(a));
      const s0 = trunk.swayAt(yy);
      const pieces = full > 0.75 && t < 0.6 ? 2 : 1;
      for (let i = 0; i < pieces; i++) {
        const spread = pieces === 1 ? 0 : (i ? 0.3 : -0.3) + random.range(-0.1, 0.1);
        const d = out.clone().applyAxisAngle(UP, spread);
        const begin = pieces === 1 ? 0.02 : i * 0.28 * full;
        sprayBranch(needles, i ? null : far.needles, random, heart.clone().addScaledVector(out, begin), d, heart, { length: full * (pieces === 1 ? 1 : 0.74), sag: 0.10, sway: [s0, s0 + 0.035] });
      }
    }
    y += lerp(0.27, 0.17, t);
  }
  return { wood: wood.build(), needles: needles.build(), far: { wood: far.wood.build(), needles: far.needles.build() }, radius: 0.05 + height * 0.012, brush: reach * 0.72, height };
}

// Seedling of a spruce, chest-high to a little over your head. It grows in
// thickets, so it is made of far fewer cards than a spruce that stands alone.
export function sapling(random) {
  const wood = new Shape();
  const needles = new Shape();
  const far = { wood: new Shape(), needles: new Shape() };
  const height = random.range(1.5, 2.6);
  const reach = height * random.range(0.3, 0.38);
  const sway = 0.05;
  const trunk = growTrunk(wood, random, { height, base: 0.022, top: 0.006, sides: 4, rings: 4, flare: 0.2, crook: 0.14, sway });
  trunk.drawAgain(far.wood, 3, 2);
  for (let y = 0.12; y < height - 0.05; ) {
    const t = y / height;
    const count = t < 0.65 ? 5 : 3;
    const turn = random.range(0, 6.28);
    for (let k = 0; k < count; k++) {
      const a = turn + (k / count) * Math.PI * 2 + random.range(-0.35, 0.35);
      const c = trunk.centre(y);
      const heart = new THREE.Vector3(c.x, y, c.z);
      const length = (reach * (1 - t) ** 0.8 + 0.18) * random.range(0.8, 1.15);
      const out = new THREE.Vector3(Math.cos(a), lerp(-0.1, 0.9, t ** 1.5) + random.range(-0.1, 0.12), Math.sin(a));
      const s0 = trunk.swayAt(y);
      const spray = { length, width: length * 0.95, sag: 0.12, roll: random.range(-0.6, 0.6), heart, sway: [s0, s0 + 0.04] };
      growSpray(needles, heart, out, spray);
      growSpray(far.needles, heart, out, { ...spray, segments: 1 });
    }
    y += lerp(0.26, 0.2, t);
  }
  return { wood: wood.build(), needles: needles.build(), far: { wood: far.wood.build(), needles: far.needles.build() }, brush: reach * 0.78, height };
}

// Dead standing tree with a snapped top and bare arms.
export function snag(random) {
  const wood = new Shape();
  const far = { wood: new Shape() };
  const height = random.range(5, 11);
  const base = random.range(0.15, 0.27);
  const trunk = growTrunk(wood, random, { height, base, top: base * 0.42, sides: 9, rings: 9, crook: random.range(0.5, 1.1), sway: 0.02 });
  trunk.drawAgain(far.wood, 5, 5);
  // The break: a few splinters standing up from the last ring.
  const c = trunk.centre(height);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.28 + random.range(-0.3, 0.3);
    const start = new THREE.Vector3(c.x + Math.cos(a) * base * 0.22, height - 0.1, c.z + Math.sin(a) * base * 0.22);
    growLimb(wood, start, new THREE.Vector3(Math.cos(a) * 0.15, 1, Math.sin(a) * 0.15), { length: random.range(0.2, 0.8), base: base * 0.2, sides: 4, segments: 2 });
  }
  const arms = 9 + random.int(6);
  for (let i = 0; i < arms; i++) {
    const y = random.range(1.6, height * 0.97);
    const a = random.range(0, 6.28);
    const cc = trunk.centre(y);
    const out = new THREE.Vector3(Math.cos(a), random.range(-0.1, 0.65), Math.sin(a));
    const length = random.range(0.5, 2.1);
    const start = new THREE.Vector3(cc.x, y, cc.z);
    const limb = { length, base: random.range(0.016, 0.042), sides: 5, segments: 4, sag: random.range(-0.15, 0.3), twist: random.range(0, 6) };
    const at = growLimb(wood, start, out, limb);
    growLimb(far.wood, start, out, { ...limb, sides: 3, segments: 2 });
    for (let k = 0; k < 2; k++) {
      const b = a + random.sign() * random.range(0.5, 1.1);
      growLimb(wood, at(random.range(0.4, 0.8)), new THREE.Vector3(Math.cos(b), random.range(-0.2, 0.6), Math.sin(b)), { length: length * random.range(0.25, 0.5), base: 0.010, sides: 3, segments: 2 });
    }
  }
  return { wood: wood.build(), far: { wood: far.wood.build() }, radius: base, height };
}

// ------------------------------------------------------------------ forest floor

export function fern(random) {
  const shape = new Shape();
  const fronds = 8 + random.int(4);
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + random.range(-0.3, 0.3);
    const length = random.range(0.55, 0.95);
    const width = length * 0.46;
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const side = new THREE.Vector3(-out.z, 0, out.x);
    const steep = random.range(1.05, 1.32);
    const p = out.clone().multiplyScalar(0.03);
    const tilt = random.range(-0.25, 0.25);
    let previous = null;
    const segments = 5;
    for (let k = 0; k <= segments; k++) {
      const t = k / segments;
      const angle = lerp(steep, steep - 1.75, t);
      const n = out.clone().multiplyScalar(-Math.sin(angle) * 0.5).addScaledVector(UP, 0.9).normalize();
      const across = side.clone().addScaledVector(UP, tilt * t);
      const pair = [-0.5, 0.5].map((s) => shape.vertex(p.clone().addScaledVector(across, s * width), n, 0.5 + s, t * 0.985 + 0.005, t * t * 0.028));
      if (previous) shape.quad(previous[0], previous[1], pair[0], pair[1]);
      previous = pair;
      p.addScaledVector(out, (Math.cos(angle) * length) / segments).addScaledVector(UP, (Math.sin(angle) * length) / segments);
    }
  }
  return shape.build();
}

export function grassTuft(random) {
  const shape = new Shape();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI + random.range(-0.2, 0.2);
    const across = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const w = random.range(0.5, 0.75);
    const h = random.range(0.32, 0.5);
    const lean = new THREE.Vector3(random.range(-0.1, 0.1), 0, random.range(-0.1, 0.1));
    const v = [0, 1].map((t) => [-0.5, 0.5].map((s) =>
      shape.vertex(across.clone().multiplyScalar(s * w).addScaledVector(lean, t).setY(t * h - 0.02), UP, 0.5 + s, t, t * 0.03)));
    shape.quad(v[0][0], v[0][1], v[1][0], v[1][1]);
  }
  return shape.build();
}

export function rock(random) {
  const g = new THREE.IcosahedronGeometry(1, 4);
  const noise = createNoise(random.int(1e6));
  const squash = { x: random.range(0.8, 1.2), y: random.range(0.5, 0.8), z: random.range(0.75, 1.1) };
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const uv = [];
  const move = (q) => {
    const big = noise(q.x * 1.1 + q.y * 0.7, q.z * 1.1 - q.y * 0.5) * 0.32;
    const chip = Math.abs(noise(q.x * 2.7 + 5, q.z * 2.7 + q.y * 2.1)) * 0.16;
    const fine = noise(q.x * 7 + q.y * 5, q.z * 7 - q.y * 4) * 0.035;
    return q.multiplyScalar(1 + big - chip + fine).multiply(squash);
  };
  for (let i = 0; i < p.count; i++) {
    move(v.fromBufferAttribute(p, i));
    p.setXYZ(i, v.x, v.y, v.z);
    uv.push(v.x * 0.5 + v.y * 0.35, v.z * 0.5 - v.y * 0.35);
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  // Smooth normals, worked out from the bumpy surface rather than the ball.
  const sums = new Map();
  const key = (i) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    c.fromBufferAttribute(p, i + 2).sub(a);
    const n = b.cross(c);
    for (let k = 0; k < 3; k++) {
      const id = key(i + k);
      if (!sums.has(id)) sums.set(id, new THREE.Vector3());
      sums.get(id).add(n);
    }
  }
  const normals = [];
  for (let i = 0; i < p.count; i++) normals.push(...sums.get(key(i)).clone().normalize().toArray());
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return g;
}

// A trunk lying along x, centred on the origin, with cut or broken ends.
export function fallenLog(random, { length, radius, limbs = 3 }) {
  const wood = new Shape();
  const ends = new Shape();
  const sides = 12;
  const rings = Math.max(4, Math.round(length / 0.9));
  const phase = random.range(0, 6.28);
  const thin = random.range(0.72, 0.9);
  const mid = (t) => new THREE.Vector3((t - 0.5) * length, Math.sin(t * 3.1 + phase) * 0.05 * radius, Math.sin(t * 2.2 + phase) * radius * 0.35);
  const size = (t) => radius * lerp(1, thin, t);
  let previous = null;
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const c = mid(t);
    const ring = [];
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const n = new THREE.Vector3(0, Math.cos(a), Math.sin(a));
      const r = size(t) * (1 + 0.05 * Math.sin(a * 3 + phase + t * 2) + 0.03 * Math.sin(a * 5 + t * 7));
      ring.push(wood.vertex(c.clone().addScaledVector(n, r), n, k / sides, (t * length) / BARK_TILE));
    }
    if (previous) for (let k = 0; k < sides; k++) wood.quad(previous[k], previous[k + 1], ring[k], ring[k + 1]);
    previous = ring;
  }
  capEnd(ends, mid(0), new THREE.Vector3(-1, 0, 0), size(0) * 0.98);
  capEnd(ends, mid(1), new THREE.Vector3(1, 0, 0), size(1) * 0.98);
  for (let i = 0; i < limbs; i++) {
    const t = random.range(0.25, 0.95);
    const a = random.range(-1.3, 1.3);
    const out = new THREE.Vector3(random.range(0.2, 0.9), Math.cos(a), Math.sin(a));
    const at = growLimb(wood, mid(t), out, { length: radius + random.range(0.3, 1.1), base: random.range(0.018, 0.04), sides: 5, segments: 3, sag: random.range(-0.1, 0.2), twist: random.range(0, 6) });
    growLimb(wood, at(0.65), new THREE.Vector3(out.x + 0.5, out.y, out.z + random.range(-0.6, 0.6)), { length: 0.35, base: 0.01, sides: 3, segments: 2 });
  }
  return { wood: wood.build(), ends: ends.build() };
}

export function stump(random) {
  const wood = new Shape();
  const ends = new Shape();
  const height = random.range(0.32, 0.55);
  const base = random.range(0.2, 0.32);
  const trunk = growTrunk(wood, random, { height, base, top: base * 0.96, sides: 14, rings: 5, flare: 0.42, crook: 0.02, repeats: 1 });
  const c = trunk.centre(height);
  capEnd(ends, new THREE.Vector3(c.x, height, c.z), UP.clone(), base * 1.0, 16);
  return { wood: wood.build(), ends: ends.build(), radius: base * 1.12 };
}

export function stick(random) {
  const shape = new Shape();
  const length = random.range(0.4, 1.5);
  const at = growLimb(shape, new THREE.Vector3(-length / 2, 0.012, 0), new THREE.Vector3(1, random.range(-0.01, 0.03), 0), { length, base: random.range(0.008, 0.02), tip: 0.004, sides: 4, segments: 4, twist: random.range(0, 6) });
  for (let i = 0; i < 2; i++) {
    growLimb(shape, at(random.range(0.35, 0.75)), new THREE.Vector3(0.8, random.range(0, 0.35), random.sign() * random.range(0.4, 0.9)), { length: length * random.range(0.2, 0.42), base: 0.006, tip: 0.002, sides: 3, segments: 2 });
  }
  return shape.build();
}

// Growth rings for cut wood, drawn once at start-up.
export function cutWoodTexture(random) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  g.fillStyle = '#6b5338';
  g.fillRect(0, 0, 256, 256);
  for (let r = 126; r > 2; r -= random.range(2.2, 5.5)) {
    g.beginPath();
    for (let k = 0; k <= 60; k++) {
      const a = (k / 60) * Math.PI * 2;
      const w = r * (1 + 0.03 * Math.sin(a * 3 + 1) + 0.02 * Math.sin(a * 5 + r * 0.05));
      g.lineTo(128 + Math.cos(a) * w, 128 + Math.sin(a) * w);
    }
    g.fillStyle = `rgb(${[106, 80, 52].map((v) => v * random.range(0.72, 1.18)).join(',')})`;
    g.fill();
    g.strokeStyle = 'rgba(40,26,14,.55)';
    g.lineWidth = 0.9;
    g.stroke();
  }
  g.strokeStyle = 'rgba(18,11,6,.8)';
  for (let i = 0; i < 9; i++) {
    const a = random.range(0, 6.28);
    const from = random.range(4, 50);
    g.lineWidth = random.range(0.8, 2.4);
    g.beginPath();
    g.moveTo(128 + Math.cos(a) * from, 128 + Math.sin(a) * from);
    g.lineTo(128 + Math.cos(a + 0.05) * random.range(70, 124), 128 + Math.sin(a + 0.05) * random.range(70, 124));
    g.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
