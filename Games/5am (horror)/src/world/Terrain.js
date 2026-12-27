// Terrain.js
// @version 0.9.0
// The shape of the ground, where the trail runs, and the floors built on it.
// Heights are read off the same triangles that are drawn, so feet never float
// or sink.

import * as THREE from 'three';
import { clamp, createNoise, smoothstep } from '../core/math.js';

// A smooth line through the points, as short straight pieces.
export function trace(points, closed, step = 0.6) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), closed, 'centripetal');
  const count = Math.ceil(curve.getLength() / step);
  return curve.getSpacedPoints(count).slice(0, count).map(({ x, z }) => ({ x, z }));
}

export class Terrain {
  #floors = [];

  beyond = null; // another piece of land far away: { from, groundAt, trailAt }, see NightRoad.js

  // pads: level ground for buildings, each { frame, x0, x1, z0, z1, blend } in
  // the building's own directions. The first pad sits at height zero, so
  // heights in the config read as "above the cabin's yard".
  constructor({ seed, ground, trail, road, clearings }, pads = []) {
    this.size = ground.size;
    this.cells = Math.round(ground.size / ground.cell);
    this.step = this.size / this.cells;
    this.row = this.cells + 1;
    this.loop = trace(trail.points, true);
    this.spurs = Object.values(trail.spurs ?? {}).map((points) => trace(points, false)); // side paths to places off the trail
    this.lane = trace(road.points, false);

    const noise = createNoise(seed);
    const count = this.row * this.row;
    this.heights = new Float32Array(count);
    this.trodden = new Float32Array(count); // 1 on the trail, 0 on the forest floor
    const hillsAt = (x, z) => noise.fbm(x * 0.021 + 3.1, z * 0.021 - 7.7, 3) * ground.hills * 2;
    // A pad settles at the average height of the land around it.
    const levels = pads.map(({ frame }) => {
      let sum = hillsAt(frame.x, frame.z);
      for (let i = 0; i < 16; i++) {
        const reach = i % 2 ? 7 : 13;
        sum += hillsAt(frame.x + Math.sin(i * 0.3927) * reach, frame.z + Math.cos(i * 0.3927) * reach);
      }
      return sum / 17;
    });
    const zero = levels[0] ?? 0;
    // The road is graded: it follows the hills only as an average over some 14 m.
    const hilly = this.lane.map(({ x, z }) => hillsAt(x, z));
    const grade = hilly.map((_, i) => {
      const near = hilly.slice(Math.max(0, i - 12), i + 13);
      return near.reduce((a, b) => a + b, 0) / near.length;
    });

    for (let j = 0, i = 0; j < this.row; j++) {
      for (let k = 0; k < this.row; k++, i++) {
        const x = k * this.step - this.size / 2;
        const z = j * this.step - this.size / 2;
        let away = this.distanceToTrail(x, z);
        for (const c of clearings) away = Math.min(away, Math.max(0, Math.hypot(x - c.x, z - c.z) - c.trodden));
        const uneven = noise(x * 0.9, z * 0.9) * 0.32;
        const { distance: lane, index: beside } = Terrain.#nearest(this.lane, x, z);
        // Two wheel tracks with a strip of weeds left between them.
        const track = Math.abs(lane - road.width * 0.27);
        const trod = Math.max(
          1 - smoothstep(trail.width * 0.42, trail.width * 1.05, away + uneven),
          1 - smoothstep(0.34, 0.8, track + uneven * 0.5),
        );
        const near = 1 - smoothstep(trail.width * 0.4, trail.width * 3.2, Math.min(away, Math.max(0, lane - road.width / 2)));
        this.trodden[i] = trod;

        const r = Math.hypot(x, z);
        const bumps = noise.fbm(x * 0.17, z * 0.17, 3) * ground.bumps * 2 * (1 - near * 0.75);
        const cutting = smoothstep(road.width, road.width + 9, lane); // the road goes through the bank, not over it
        const bank = smoothstep(ground.edgeStart, this.size * 0.56, r) * ground.edgeRise * cutting;
        const graded = 1 - smoothstep(road.width * 0.55, road.width * 2.2, lane);
        const hills = hillsAt(x, z);
        let height = hills + (grade[beside] - hills) * graded + bumps + bank - trod * 0.07;
        pads.forEach(({ frame, x0, x1, z0, z1, blend }, p) => {
          const at = frame.toLocal(x, z);
          const outside = Math.hypot(Math.max(x0 - at.x, 0, at.x - x1), Math.max(z0 - at.z, 0, at.z - z1));
          if (outside < blend) height = levels[p] + (height - levels[p]) * smoothstep(0, blend, outside);
        });
        this.heights[i] = height - zero;
      }
    }
  }

  // A floor above the ground: a cabin, a porch, steps. Level at y, or sloping
  // from y at z0 to y2 at z1. Floors added later lie on top of earlier ones.
  addFloor({ frame, x0, x1, z0, z1, y, y2 = y, surface }) {
    this.#floors.unshift({ frame, x0, x1, z0, z1, y, y2, surface });
  }

  #floorAt(x, z) {
    for (const floor of this.#floors) {
      const at = floor.frame.toLocal(x, z);
      if (at.x >= floor.x0 && at.x <= floor.x1 && at.z >= floor.z0 && at.z <= floor.z1) return { floor, at };
    }
    return null;
  }

  static #nearest(line, x, z) {
    let best = Infinity;
    let index = 0;
    for (let i = 0; i < line.length; i++) {
      const d = (line[i].x - x) ** 2 + (line[i].z - z) ** 2;
      if (d < best) [best, index] = [d, i];
    }
    return { distance: Math.sqrt(best), index };
  }

  // The trail or any side path, whichever is closer.
  distanceToTrail(x, z) {
    let away = Terrain.#nearest(this.loop, x, z).distance;
    for (const spur of this.spurs) away = Math.min(away, Terrain.#nearest(spur, x, z).distance);
    return away;
  }

  distanceToRoad(x, z) {
    return Terrain.#nearest(this.lane, x, z).distance;
  }

  #sample(field, x, z) {
    const u = clamp((x + this.size / 2) / this.step, 0, this.cells - 1e-4);
    const v = clamp((z + this.size / 2) / this.step, 0, this.cells - 1e-4);
    const i = Math.floor(u);
    const j = Math.floor(v);
    const fx = u - i;
    const fz = v - j;
    const at = j * this.row + i;
    const b = field[at + 1];
    const c = field[at + this.row];
    if (fx + fz <= 1) {
      const a = field[at];
      return a + (b - a) * fx + (c - a) * fz;
    }
    const d = field[at + this.row + 1];
    return d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }

  // The bare ground, ignoring floors.
  groundAt(x, z) {
    if (this.beyond && z > this.beyond.from) return this.beyond.groundAt(x, z);
    return this.#sample(this.heights, x, z);
  }

  // What feet stand on.
  heightAt(x, z) {
    const on = this.#floorAt(x, z);
    if (!on) return this.groundAt(x, z);
    const { floor, at } = on;
    return floor.y + ((floor.y2 - floor.y) * (at.z - floor.z0)) / (floor.z1 - floor.z0);
  }

  // How steeply the ground rises towards +x and +z.
  slopeAt(x, z, reach = 0.45) {
    const on = this.#floorAt(x, z);
    if (on) {
      const { y, y2, z0, z1, frame } = on.floor;
      const rise = (y2 - y) / (z1 - z0);
      return { x: rise * Math.sin(frame.angle), z: rise * Math.cos(frame.angle) };
    }
    return {
      x: (this.groundAt(x + reach, z) - this.groundAt(x - reach, z)) / (2 * reach),
      z: (this.groundAt(x, z + reach) - this.groundAt(x, z - reach)) / (2 * reach),
    };
  }

  // 1 in the middle of the trail, 0 on untouched forest floor.
  trailAt(x, z) {
    if (this.beyond && z > this.beyond.from) return this.beyond.trailAt(x, z);
    return this.#sample(this.trodden, x, z);
  }

  surfaceAt(x, z) {
    return this.#floorAt(x, z)?.floor.surface ?? (this.trailAt(x, z) > 0.5 ? 'dirt' : 'leaves');
  }

  geometry() {
    const count = this.row * this.row;
    const position = new Float32Array(count * 3);
    const normal = new Float32Array(count * 3);
    const uv = new Float32Array(count * 2);
    const n = new THREE.Vector3();
    for (let j = 0, i = 0; j < this.row; j++) {
      for (let k = 0; k < this.row; k++, i++) {
        const x = k * this.step - this.size / 2;
        const z = j * this.step - this.size / 2;
        position.set([x, this.heights[i], z], i * 3);
        const s = this.slopeAt(x, z, this.step);
        n.set(-s.x, 1, -s.z).normalize().toArray(normal, i * 3);
        uv.set([x, -z], i * 2);
      }
    }
    const index = new Uint32Array(this.cells * this.cells * 6);
    for (let j = 0, i = 0; j < this.cells; j++) {
      for (let k = 0; k < this.cells; k++, i += 6) {
        const a = j * this.row + k;
        index.set([a, a + this.row, a + 1, a + 1, a + this.row, a + this.row + 1], i);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.setAttribute('aTrail', new THREE.BufferAttribute(this.trodden, 1));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    return geometry;
  }
}
