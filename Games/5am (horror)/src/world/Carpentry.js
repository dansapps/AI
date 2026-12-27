// Carpentry.js
// @version 0.9.0
// Builds things out of boards, logs, stones and cushions. Every piece gets its
// own cut of the surface picture at its real size, and a slightly different
// shade. All pieces of one material end up in one shape, so a whole cabin is
// drawn in a handful of calls.

import * as THREE from 'three';
import { createNoise } from '../core/math.js';

const AXES = ['x', 'y', 'z'];

// A loose set of triangles: flat lists of numbers.
const blank = () => ({ position: [], normal: [], uv: [], index: [] });

// Adds a triangle, turned so its front faces the way its corners point.
function face(shape, a, b, c) {
  const { position: p, normal: n } = shape;
  const at = (i, k) => p[i * 3 + k];
  const u = [0, 1, 2].map((k) => at(b, k) - at(a, k));
  const v = [0, 1, 2].map((k) => at(c, k) - at(a, k));
  const across = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const out = [0, 1, 2].reduce((sum, k) => sum + across[k] * (n[a * 3 + k] + n[b * 3 + k] + n[c * 3 + k]), 0);
  shape.index.push(...(out < 0 ? [a, c, b] : [a, b, c]));
}

// An outline is seen from outside when it runs from the bottom up. Turns those
// round that were given from the top down: closed ones, and plain bands.
function outsideOut(points) {
  const [first, last] = [points[0], points.at(-1)];
  const closed = first[0] === 0 && last[0] === 0;
  if (!closed && !(points.length === 2 && first[0] === last[0])) return points;
  let area = 0;
  for (let i = 1; i < points.length; i++) area += (points[i - 1][0] + points[i][0]) * (points[i][1] - points[i - 1][1]);
  return area < 0 ? [...points].reverse() : points;
}

// A box with its edges planed off, so they catch the light like real timber.
// grain: 0, 1 or 2, the direction the fibres run in.
function timber([w, h, d], edge, grain, tile, shift) {
  const shape = blank();
  const half = [w / 2, h / 2, d / 2];
  const bevel = Math.min(edge, w / 3, h / 3, d / 3);
  const corner = {}; // the vertex on face `axis` at the corner with these three signs
  for (let axis = 0; axis < 3; axis++) {
    const [a, b] = [0, 1, 2].filter((k) => k !== axis);
    for (const s of [-1, 1]) {
      for (const sa of [-1, 1]) {
        for (const sb of [-1, 1]) {
          const p = [0, 0, 0];
          const n = [0, 0, 0];
          p[axis] = s * half[axis];
          p[a] = sa * (half[a] - bevel);
          p[b] = sb * (half[b] - bevel);
          n[axis] = s;
          const sign = [0, 0, 0];
          [sign[axis], sign[a], sign[b]] = [s, sa, sb];
          corner[`${axis}:${sign}`] = shape.position.length / 3;
          shape.position.push(...p);
          shape.normal.push(...n);
          const [along, across] = axis === grain ? [a, b] : [grain, a === grain ? b : a];
          shape.uv.push(p[along] / tile + shift[0], p[across] / tile + shift[1] + axis * 0.31);
        }
      }
    }
  }
  const at = (axis, x, y, z) => corner[`${axis}:${x},${y},${z}`];
  const signs = (axis, s, a, sa, b, sb) => {
    const v = [0, 0, 0];
    [v[axis], v[a], v[b]] = [s, sa, sb];
    return v;
  };
  for (let axis = 0; axis < 3; axis++) {
    const [a, b] = [0, 1, 2].filter((k) => k !== axis);
    for (const s of [-1, 1]) {
      const q = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sa, sb]) => at(axis, ...signs(axis, s, a, sa, b, sb)));
      face(shape, q[0], q[1], q[2]);
      face(shape, q[1], q[3], q[2]);
      // The planed edge between this face and the next one round.
      if (bevel > 0) {
        for (const t of [-1, 1]) {
          const near = [-1, 1].map((e) => at(axis, ...signs(axis, s, a, t, b, e)));
          const far = [-1, 1].map((e) => at(a, ...signs(axis, s, a, t, b, e)));
          if (axis < a) {
            face(shape, near[0], near[1], far[0]);
            face(shape, near[1], far[1], far[0]);
          }
          const near2 = [-1, 1].map((e) => at(axis, ...signs(axis, s, b, t, a, e)));
          const far2 = [-1, 1].map((e) => at(b, ...signs(axis, s, b, t, a, e)));
          if (axis < b) {
            face(shape, near2[0], near2[1], far2[0]);
            face(shape, near2[1], far2[1], far2[0]);
          }
        }
      }
    }
  }
  if (bevel > 0) for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) face(shape, at(0, x, y, z), at(1, x, y, z), at(2, x, y, z));
  return shape;
}

// A box cut into a grid, then bent into shape by `form(x, y, z)`, where each
// goes from -1 to 1. Used for stones, cushions and mattresses.
function moulded([w, h, d], step, tile, shift, form) {
  const size = [w, h, d];
  const shape = blank();
  for (let axis = 0; axis < 3; axis++) {
    const [a, b] = [0, 1, 2].filter((k) => k !== axis);
    const na = Math.max(1, Math.round(size[a] / step));
    const nb = Math.max(1, Math.round(size[b] / step));
    for (const s of [-1, 1]) {
      const first = shape.position.length / 3;
      for (let j = 0; j <= nb; j++) {
        for (let i = 0; i <= na; i++) {
          const at = [0, 0, 0];
          at[axis] = s;
          at[a] = (i / na) * 2 - 1;
          at[b] = (j / nb) * 2 - 1;
          const p = form(...at);
          shape.position.push((p[0] * w) / 2, (p[1] * h) / 2, (p[2] * d) / 2);
          const n = [0, 0, 0];
          n[axis] = s;
          shape.normal.push(...n);
          shape.uv.push((at[a] * size[a]) / 2 / tile + shift[0], (at[b] * size[b]) / 2 / tile + shift[1] + axis * 0.31);
        }
      }
      for (let j = 0; j < nb; j++) {
        for (let i = 0; i < na; i++) {
          const q = first + j * (na + 1) + i;
          face(shape, q, q + 1, q + na + 1);
          face(shape, q + 1, q + na + 2, q + na + 1);
        }
      }
    }
  }
  return smooth(shape);
}

// Soft shading: corners that sit in the same place share one direction.
function smooth(shape) {
  const { position: p, index, normal } = shape;
  const sums = new Map();
  const key = (i) => `${Math.round(p[i * 3] * 5e3)},${Math.round(p[i * 3 + 1] * 5e3)},${Math.round(p[i * 3 + 2] * 5e3)}`;
  const [a, b, c, u, v] = Array.from({ length: 5 }, () => new THREE.Vector3());
  for (let t = 0; t < index.length; t += 3) {
    const [i, j, k] = [index[t], index[t + 1], index[t + 2]];
    a.fromArray(p, i * 3);
    b.fromArray(p, j * 3);
    c.fromArray(p, k * 3);
    u.subVectors(b, a).cross(v.subVectors(c, a));
    for (const q of [i, j, k]) {
      const at = key(q);
      if (!sums.has(at)) sums.set(at, new THREE.Vector3());
      sums.get(at).add(u);
    }
  }
  for (let i = 0; i < p.length / 3; i++) {
    const n = sums.get(key(i));
    if (n && n.lengthSq() > 0) a.copy(n).normalize().toArray(normal, i * 3);
  }
  return shape;
}

// A round length of wood along x. Gives back its two cut ends separately.
// upright: the picture shows a standing trunk, so its grain runs up and down.
function round(length, radius, random, { sides = 12, tile = 1.5, bend = 0.012, uneven = 0.035, thin = 1, upright = false }) {
  const bark = blank();
  const ends = blank();
  const rings = Math.max(2, Math.round(length / 0.5));
  const shift = [random.next(), random.next()];
  const phase = random.range(0, 6.28);
  const size = (t, a) => radius * (1 + (thin - 1) * t) * (1 + uneven * (Math.sin(t * length * 1.7 + phase) * 0.6 + Math.sin(a * 2 + phase * 3 + t) * 0.5 + Math.sin(a * 3 + phase * 5 - t * 2) * 0.35));
  const centre = (t) => [(t - 0.5) * length, Math.sin(t * length * 0.9 + phase) * bend * 0.4, Math.cos(t * length * 0.7 + phase * 2) * bend];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const c = centre(t);
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const r = size(t, k === sides ? 0 : a);
      bark.position.push(c[0], c[1] + Math.cos(a) * r, c[2] + Math.sin(a) * r);
      bark.normal.push(0, Math.cos(a), Math.sin(a));
      const [along, across] = [(t * length) / tile + shift[0], k / sides + shift[1]];
      bark.uv.push(...(upright ? [across, along] : [along, across]));
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let k = 0; k < sides; k++) {
      const q = i * (sides + 1) + k;
      face(bark, q, q + 1, q + sides + 1);
      face(bark, q + 1, q + sides + 2, q + sides + 1);
    }
  }
  const spin = random.range(0, 6.28);
  for (const t of [0, 1]) {
    const c = centre(t);
    const first = ends.position.length / 3;
    const out = t ? 1 : -1;
    ends.position.push(...c);
    ends.normal.push(out, 0, 0);
    ends.uv.push(0.5, 0.5);
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const r = size(t, k === sides ? 0 : a);
      ends.position.push(c[0], c[1] + Math.cos(a) * r, c[2] + Math.sin(a) * r);
      ends.normal.push(out, 0, 0);
      ends.uv.push(0.5 + Math.cos(a + spin) * 0.48, 0.5 + Math.sin(a + spin) * 0.48);
      if (k) face(ends, first, first + k, first + k + 1);
    }
  }
  return { bark, ends };
}

export class Carpentry {
  #piles = new Map();
  #place = new THREE.Matrix4();
  #noise;

  // tiles: how many metres one copy of each material's picture covers.
  constructor(random, tiles) {
    this.random = random;
    this.tiles = tiles;
    this.#noise = createNoise(random.int(1e6));
  }

  // Everything built inside `build` is placed relative to this spot. Turns are
  // in radians, and a single number turns about the upright axis.
  within({ at = [0, 0, 0], turn = 0, scale = 1 }, build) {
    const before = this.#place;
    this.#place = before.clone().multiply(Carpentry.#matrix(at, turn, scale));
    build(this);
    this.#place = before;
    return this;
  }

  // A direction at the current place, as tint functions get to see it.
  direction([x, y, z], out = new THREE.Vector3()) {
    return out.set(x, y, z).transformDirection(this.#place);
  }

  static #matrix(at, turn, scale = 1) {
    const euler = Array.isArray(turn) ? new THREE.Euler(...turn, 'YXZ') : new THREE.Euler(0, turn, 0);
    return new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(euler), new THREE.Vector3().setScalar(scale));
  }

  // tint: a brightness, an [r, g, b], or a function of the direction a corner
  // faces and where it is, for wood that has weathered on one side only.
  #put(material, shape, matrix, tint = 1, spread = 0.08) {
    if (!this.#piles.has(material)) this.#piles.set(material, { position: [], normal: [], uv: [], color: [], index: [] });
    const pile = this.#piles.get(material);
    const m = this.#place.clone().multiply(matrix);
    const turn = new THREE.Matrix3().getNormalMatrix(m);
    const first = pile.position.length / 3;
    const vary = 1 + (this.random.next() * 2 - 1) * spread;
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (let i = 0; i < shape.position.length; i += 3) {
      p.fromArray(shape.position, i).applyMatrix4(m);
      n.fromArray(shape.normal, i).applyMatrix3(turn).normalize();
      pile.position.push(p.x, p.y, p.z);
      pile.normal.push(n.x, n.y, n.z);
      const t = typeof tint === 'function' ? tint(n, p) : tint;
      const [r, g, b] = Array.isArray(t) ? t : [t, t, t];
      pile.color.push(r * vary, g * vary, b * vary);
    }
    for (const v of shape.uv) pile.uv.push(v);
    for (const i of shape.index) pile.index.push(first + i);
  }

  #shift() {
    return [this.random.next(), this.random.next()];
  }

  // A piece of sawn timber. The grain runs along its longest side.
  board(material, size, at, { turn = 0, tint, spread, edge = 0.004, grain } = {}) {
    const along = grain ? AXES.indexOf(grain) : size.indexOf(Math.max(...size));
    this.#put(material, timber(size, edge, along, this.tiles[material] ?? 1, this.#shift()), Carpentry.#matrix(at, turn), tint, spread);
    return this;
  }

  // A round length of wood from one point to another, with cut ends.
  log(from, to, radius, { material = 'logs', ends = 'ends', tint, endTint, spread, ...shape } = {}) {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const along = b.clone().sub(a);
    const parts = round(along.length(), radius, this.random, { tile: this.tiles[material], upright: material === 'bark', ...shape });
    const matrix = new THREE.Matrix4().compose(
      a.add(b).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), along.normalize()),
      new THREE.Vector3(1, 1, 1),
    );
    this.#put(material, parts.bark, matrix, tint, spread);
    if (ends) this.#put(ends, parts.ends, matrix, endTint ?? 1, spread);
    return this;
  }

  // Rough stonework: a block whose faces bulge and dip.
  stones(size, at, { material = 'stone', turn = 0, tint, spread, rough = 0.03, step = 0.13 } = {}) {
    const [sx, sy] = [this.random.range(0, 90), this.random.range(0, 90)];
    const noise = this.#noise;
    const shape = moulded(size, step, this.tiles[material] ?? 1, this.#shift(), (x, y, z) => {
      const [px, py, pz] = [x * size[0] * 2.6, y * size[1] * 2.6, z * size[2] * 2.6];
      const lump = (k) => noise(px + pz * 0.7 + sx + k * 13, py - pz * 0.6 + sy + k * 7) * rough * 2;
      return [x + lump(0) / size[0], y + lump(1) / size[1], z + lump(2) / size[2]];
    });
    this.#put(material, shape, Carpentry.#matrix(at, turn), tint, spread);
    return this;
  }

  // Something stuffed: rounded corners, a full middle and a few dents.
  // round: 2 is a ball, 10 is nearly a box. full: how much the middle bulges.
  cushion(material, size, at, { turn = 0, tint, spread, round: corner = 5, full = 0.12, dents = 0.03, step = 0.07 } = {}) {
    const [sx, sy] = [this.random.range(0, 90), this.random.range(0, 90)];
    const noise = this.#noise;
    const shape = moulded(size, step, this.tiles[material] ?? 1, this.#shift(), (x, y, z) => {
      const most = Math.max(Math.abs(x), Math.abs(y), Math.abs(z));
      const pull = most / (Math.abs(x) ** corner + Math.abs(y) ** corner + Math.abs(z) ** corner) ** (1 / corner);
      const dent = noise(x * size[0] * 3 + sx, z * size[2] * 3 + sy + y) * dents;
      const swell = 1 - full + full * 2 * (1 - x * x) * (1 - z * z);
      return [x * pull, y * pull * swell + dent / size[1], z * pull];
    });
    this.#put(material, shape, Carpentry.#matrix(at, turn), tint, spread);
    return this;
  }

  // Something turned on a lathe: bowls, lamps, mugs. points: [radius, height].
  turned(material, points, at, { turn = 0, tint, spread, sides = 20 } = {}) {
    const lathe = new THREE.LatheGeometry(outsideOut(points).map(([r, y]) => new THREE.Vector2(r, y)), sides);
    return this.shape(material, lathe, at, { turn, tint, spread });
  }

  // Cloth or paper: a sheet whose surface is given by point(u, v), each 0 to 1.
  sheet(material, size, [across, down], point, at, { turn = 0, tint, spread, tile = this.tiles[material] ?? 1 } = {}) {
    const shape = blank();
    const shift = this.#shift();
    for (const side of [1, -1]) {
      const first = shape.position.length / 3;
      for (let j = 0; j <= down; j++) {
        for (let i = 0; i <= across; i++) {
          const [u, v] = [i / across, j / down];
          const e = 1e-3;
          const p = new THREE.Vector3(...point(u, v));
          const du = new THREE.Vector3(...point(u + e, v)).sub(p);
          const dv = new THREE.Vector3(...point(u, v + e)).sub(p);
          const n = dv.cross(du).normalize().multiplyScalar(side);
          shape.position.push(p.x + n.x * 0.002, p.y + n.y * 0.002, p.z + n.z * 0.002);
          shape.normal.push(n.x, n.y, n.z);
          shape.uv.push((u * size[0]) / tile + shift[0], (v * size[1]) / tile + shift[1]);
        }
      }
      for (let j = 0; j < down; j++) {
        for (let i = 0; i < across; i++) {
          const q = first + j * (across + 1) + i;
          face(shape, q, q + 1, q + across + 1);
          face(shape, q + 1, q + across + 2, q + across + 1);
        }
      }
    }
    this.#put(material, shape, Carpentry.#matrix(at, turn), tint, spread);
    return this;
  }

  // Any ready-made three.js shape.
  shape(material, geometry, at = [0, 0, 0], { turn = 0, tint, spread } = {}) {
    const list = (name) => Array.from(geometry.attributes[name].array);
    const index = geometry.index ? Array.from(geometry.index.array) : Array.from({ length: geometry.attributes.position.count }, (_, i) => i);
    this.#put(material, { position: list('position'), normal: list('normal'), uv: list('uv'), index }, Carpentry.#matrix(at, turn), tint, spread);
    geometry.dispose();
    return this;
  }

  // One mesh for each material used. materials: name to three.js material.
  build(materials) {
    const group = new THREE.Group();
    for (const [name, pile] of this.#piles) {
      const material = materials[name];
      if (!material) throw new Error(`No material called "${name}"`);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pile.position, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(pile.normal, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(pile.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(pile.color, 3));
      g.setIndex(pile.index);
      const mesh = new THREE.Mesh(g, material);
      mesh.name = name;
      mesh.castShadow = !material.transparent; // moonlight comes in through the glass
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}
