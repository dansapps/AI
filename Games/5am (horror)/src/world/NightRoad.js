// NightRoad.js
// @version 0.9.0
// The road away from Harrow Creek: a long piece of land of its own, far beyond
// the fog, that nobody can walk to. The truck gets there during the ending. It is
// planted with the same trees as the forest, and costs nothing until then.

import * as THREE from 'three';
import { createNoise, createRandom, smoothstep } from '../core/math.js';
import { roadCanopy } from './Canopy.js';

const CELL = 1.25;

// The shape of the road and the land beside it: pure numbers, tested alone.
export class RoadLine {
  constructor({ z, length, bend, wave }, seed = 1) {
    Object.assign(this, { from: z - 60, start: z, end: z + length, bend, wave });
    this.noise = createNoise(seed);
  }

  // The middle of the road.
  x(z) {
    const t = z - this.start;
    return this.bend * (Math.sin(t / this.wave) + 0.45 * Math.sin(t / (this.wave * 0.43) + 1.3) - 0.45 * Math.sin(1.3));
  }

  // Where the truck is after so many metres, and which way it looks. The road is
  // straight enough to count them along z.
  at(metres) {
    const z = this.start + metres;
    return { x: this.x(z), z, heading: Math.atan2(this.x(z + 0.5) - this.x(z - 0.5), 1) };
  }

  groundAt(x, z) {
    const off = Math.abs(x - this.x(z));
    const away = smoothstep(2.5, 6, off);
    const hills = 0.55 * Math.sin(z / 41) + 0.3 * Math.sin(z / 17 + 1);
    const bank = smoothstep(4, 19, off) * (2.1 + 1.6 * this.noise(x * 0.05, z * 0.05));
    return hills + bank - smoothstep(2.2, 3.2, off) * (1 - smoothstep(3.4, 5, off)) * 0.22 + away * this.noise.fbm(x * 0.2, z * 0.2, 3) * 0.6 - this.trailAt(x, z) * 0.06;
  }

  // 1 in the two wheel tracks.
  trailAt(x, z) {
    const off = Math.abs(x - this.x(z));
    return 1 - smoothstep(0.38, 0.95, Math.abs(off - 0.8) + this.noise(x * 0.9, z * 0.9) * 0.16);
  }
}

export class NightRoad extends RoadLine {
  constructor({ scene, terrain, config }, { scatter, shapes, materials }, plan) {
    super(plan, config.seed + 101);
    terrain.beyond = this;
    this.canopy = roadCanopy(this, plan, config.canopy);
    this.ground = new THREE.Mesh(this.#land(plan), materials.ground);
    this.ground.receiveShadow = true;
    this.ground.name = 'night-road';
    scene.add(this.ground);
    this.#plant(scatter, shapes, plan, createRandom(config.seed + 102));
  }

  // A strip that follows the road.
  #land({ length, half }) {
    const across = Math.round((half * 2) / CELL);
    const along = Math.round((length + 80) / CELL);
    const count = (across + 1) * (along + 1);
    const [position, normal, uv, trail] = [3, 3, 2, 1].map((size) => new Float32Array(count * size));
    const n = new THREE.Vector3();
    for (let j = 0, i = 0; j <= along; j++) {
      const z = this.start - 40 + j * CELL;
      const middle = this.x(z);
      for (let k = 0; k <= across; k++, i++) {
        // Closer together in the middle, where the wheel tracks are.
        const t = (k / across) * 2 - 1;
        const x = middle + Math.sign(t) * Math.abs(t) ** 1.7 * half;
        position.set([x, this.groundAt(x, z), z], i * 3);
        n.set(this.groundAt(x - 0.5, z) - this.groundAt(x + 0.5, z), 1, this.groundAt(x, z - 0.5) - this.groundAt(x, z + 0.5)).normalize().toArray(normal, i * 3);
        uv.set([x, -(z - this.start)], i * 2);
        trail[i] = this.trailAt(x, z);
      }
    }
    const index = [];
    for (let j = 0; j < along; j++) {
      for (let k = 0; k < across; k++) {
        const a = j * (across + 1) + k;
        const b = a + across + 1;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aTrail', new THREE.BufferAttribute(trail, 1));
    g.setIndex(index);
    return g;
  }

  #plant(scatter, shapes, { length, half, clear, ...counts }, random) {
    const taken = [];
    const sow = (count, from, to, room, extra) => {
      const spots = [];
      for (let tries = 0; spots.length < count && tries < count * 30; tries++) {
        const z = this.start - 38 + random.next() * (length + 76);
        const off = from + (to - from) * random.next() ** 1.25; // thickest beside the road
        const x = this.x(z) + off * random.sign();
        if (room && taken.some((t) => Math.abs(t.z - z) < room && Math.hypot(t.x - x, t.z - z) < room)) continue;
        if (room) taken.push({ x, z });
        spots.push({ x, z, y: this.groundAt(x, z) - 0.05, turn: random.range(0, 6.28), ...extra() });
      }
      return spots;
    };
    const share = (kinds, spots) => kinds.forEach((parts, i) => scatter.add(parts, spots.filter((_, k) => k % kinds.length === i)));
    // Two kinds of each tree are enough at this speed.
    share(shapes.pines.slice(0, 2), sow(counts.pines, clear, half - 2, 1.9, () => ({ scale: random.range(0.85, 1.2), tint: random.range(0.62, 1.05) })));
    share(shapes.halfGrown.slice(0, 2), sow(counts.halfGrown, clear + 0.6, half - 4, 1.5, () => ({ scale: random.range(0.85, 1.15), tint: random.range(0.55, 0.9) })));
    share(shapes.spruces.slice(0, 2), sow(counts.spruces, clear + 0.5, half - 3, 1.7, () => ({ scale: random.range(0.8, 1.3), tint: random.range(0.45, 0.8) })));
    share(shapes.saplings.slice(0, 2), sow(counts.saplings, clear - 0.4, 14, 0, () => ({ scale: random.range(0.7, 1.25), tint: random.range(0.3, 0.62) })));
    share(shapes.ferns.slice(0, 1), sow(counts.ferns, 2.9, 11, 0, () => ({ scale: random.range(0.6, 1.2), tint: random.range(0.7, 1.1) })));
    share(shapes.grass.slice(0, 1), sow(counts.grass, 2.2, 6, 0, () => ({ scale: random.range(0.7, 1.4), tint: random.range(0.55, 1) })));
  }
}
