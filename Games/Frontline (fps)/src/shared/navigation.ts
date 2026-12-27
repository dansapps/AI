import type { MapDef, V3 } from './types';
import { clamp, rampHeight, v } from './math';

// 2.5D navigation grid. Each 2 m cell stores the height of its walkable floor (ground, ramp, or a box top),
// so bots can climb ramps onto platforms and drop off ledges. Pits and cells crowded by walls are blocked.
const STEP = .15, RAMP_STEP = 1.1, BODY = 2;
export class Navigation {
  readonly cell = 2;
  readonly width: number;
  readonly depth: number;
  private floor: Float32Array;
  private ramp: Uint8Array;
  private blocked: Uint8Array;
  constructor(private map: MapDef) {
    this.width = Math.floor(map.width / this.cell); this.depth = Math.floor(map.depth / this.cell);
    const n = this.width * this.depth;
    this.floor = new Float32Array(n); this.ramp = new Uint8Array(n); this.blocked = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const p = this.position(i);
      if (map.holes?.some(h => Math.abs(p.x - h.x) < h.w / 2 + .6 && Math.abs(p.z - h.z) < h.d / 2 + .6)) { this.blocked[i] = 1; continue; }
      let floor = 0;
      for (const r of map.ramps) if (Math.abs(p.x - r.x) < r.w / 2 && Math.abs(p.z - r.z) < r.d / 2) { floor = Math.max(floor, rampHeight(r, p)); this.ramp[i] = 1; }
      for (const b of map.boxes) if (Math.abs(p.x - b.x) < b.w / 2 && Math.abs(p.z - b.z) < b.d / 2 && b.y - b.h / 2 < floor + .3) floor = Math.max(floor, b.y + b.h / 2);
      this.floor[i] = floor;
      // A box that rises above this floor and overlaps the body's height leaves no room to stand nearby.
      if (map.boxes.some(b => b.y + b.h / 2 > floor + .5 && b.y - b.h / 2 < floor + BODY && Math.abs(p.x - b.x) < b.w / 2 + .55 && Math.abs(p.z - b.z) < b.d / 2 + .55)) this.blocked[i] = 1;
    }
  }
  private index(p: V3) { return clamp(Math.floor((p.z + this.map.depth / 2) / this.cell), 0, this.depth - 1) * this.width + clamp(Math.floor((p.x + this.map.width / 2) / this.cell), 0, this.width - 1); }
  private position(i: number) { return v(i % this.width * this.cell - this.map.width / 2 + this.cell / 2, 0, Math.floor(i / this.width) * this.cell - this.map.depth / 2 + this.cell / 2); }
  floorAt(p: V3) { return this.floor[this.index(p)]; }
  walkable(p: V3) { return !this.blocked[this.index(p)]; }
  private passable(from: number, to: number) {
    if (this.blocked[to]) return false;
    const rise = this.floor[to] - this.floor[from];
    return rise <= STEP || (this.ramp[from] || this.ramp[to]) && rise <= RAMP_STEP;
  }
  private near(i: number, y: number) {
    if (!this.blocked[i] && Math.abs(this.floor[i] - y) < 1.5) return i;
    let best = i, score = Infinity;
    for (let r = 1; r < 6; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const x = i % this.width + dx, z = Math.floor(i / this.width) + dz, n = z * this.width + x;
      if (x < 0 || x >= this.width || z < 0 || z >= this.depth || this.blocked[n]) continue;
      const cost = Math.hypot(dx, dz) + Math.abs(this.floor[n] - y) * 2; if (cost < score) { score = cost; best = n; }
    }
    return best;
  }
  // `random` shuffles neighbour order so equal-cost routes are chosen evenly; a fixed order would send
  // every bot down the same flank and favour whichever team that flank's cover happens to suit.
  path(from: V3, to: V3, random?: () => number): V3[] {
    const start = this.near(this.index(from), from.y), end = this.near(this.index(to), to.y);
    if (start === end) return [this.waypoint(end)];
    const ex = end % this.width, ez = Math.floor(end / this.width);
    const h = (i: number) => { const dx = Math.abs(i % this.width - ex), dz = Math.abs(Math.floor(i / this.width) - ez); return Math.max(dx, dz) + .414 * Math.min(dx, dz); };
    const g = new Map<number, number>([[start, 0]]), came = new Map<number, number>(), closed = new Set<number>();
    const heap: [number, number][] = [[h(start), start]];
    const push = (f: number, i: number) => { heap.push([f, i]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = c * 2 + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    if (random) for (let i = dirs.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [dirs[i], dirs[j]] = [dirs[j], dirs[i]]; }
    let loops = 0;
    while (heap.length && loops++ < 6000) {
      const [, curr] = pop(); if (closed.has(curr)) continue; closed.add(curr);
      if (curr === end) { const out = [this.waypoint(end)]; let c = curr; while (came.has(c)) { c = came.get(c)!; out.push(this.waypoint(c)); } return out.reverse().slice(1); }
      const cx = curr % this.width, cz = Math.floor(curr / this.width);
      for (const [dx, dz] of dirs) {
        const x = cx + dx, z = cz + dz, n = z * this.width + x;
        if (x < 0 || x >= this.width || z < 0 || z >= this.depth || closed.has(n) || !this.passable(curr, n)) continue;
        // Diagonal moves must not cut a blocked corner.
        if (dx && dz && (!this.passable(curr, cz * this.width + x) || !this.passable(curr, z * this.width + cx))) continue;
        const ng = g.get(curr)! + (dx && dz ? 1.414 : 1); if (ng >= (g.get(n) ?? Infinity)) continue;
        came.set(n, curr); g.set(n, ng); push(ng + h(n), n);
      }
    }
    return [];
  }
  private waypoint(i: number) { const p = this.position(i); p.y = this.floor[i]; return p; }
}
