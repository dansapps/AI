// PathFinder.js
// @version 0.8.0
// Finds ways between the trees. The forest is measured once into squares that
// hold how much room there is, for each of the mimic's two sizes, because the
// true form has to go round gaps the hiker slips through. When a tree moves,
// refresh() measures only that patch again.
// Pure numbers with no drawing, so it can be tested on its own.

const CELL = 0.5;
const MARGIN = 0.12; // room to spare beside the body
const MOST_ROOM = 2; // no need to know about more room than this
const MOST_SQUARES = 26000; // give up a hopeless search after this many
const AROUND = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

export class PathFinder {
  #maps = null;

  changes = 0; // counts up when something solid moved, so that a path can be checked again

  // bodies: { name: { radius, height, stepOver } }   blocked(x, z): places it may never go
  constructor(colliders, bodies, { blocked = () => false } = {}) {
    this.colliders = colliders;
    this.bodies = bodies;
    this.blocked = blocked;
    this.reach = colliders.boundsRadius;
    this.row = Math.ceil((this.reach * 2) / CELL);
    const count = this.row * this.row;
    this.cost = new Float32Array(count);
    this.from = new Int32Array(count);
    this.mark = new Int32Array(count);
    this.search = 0;
    this.heap = [];
  }

  // Measures the whole forest, once. The first question does it too, but it takes
  // a few frames' worth of time. Call it when everything stands in its place.
  survey() {
    if (this.#maps) return;
    this.#maps = {};
    for (const [name, body] of Object.entries(this.bodies)) {
      const map = { body, need: body.radius + MARGIN, room: new Float32Array(this.row * this.row), region: new Int32Array(this.row * this.row), stale: true };
      for (let j = 0; j < this.row; j++) for (let i = 0; i < this.row; i++) this.#measure(map, i, j);
      this.#maps[name] = map;
    }
  }

  // What it knows for one body: { need, room, region, home, size }, one number per square.
  map(bodyName) {
    this.survey();
    const map = this.#maps[bodyName];
    if (map.stale) this.#findRegions(map);
    return map;
  }

  #at(v) {
    return (v + 0.5) * CELL - this.reach;
  }

  #square(v) {
    return Math.floor((v + this.reach) / CELL);
  }

  #index(x, z) {
    const i = this.#square(x);
    const j = this.#square(z);
    return i < 0 || j < 0 || i >= this.row || j >= this.row ? -1 : j * this.row + i;
  }

  #measure(map, i, j) {
    const x = this.#at(i);
    const z = this.#at(j);
    const inside = this.reach - Math.hypot(x, z);
    map.room[j * this.row + i] = inside < map.body.radius || this.blocked(x, z)
      ? 0
      : Math.min(inside, this.colliders.roomAt(x, z, map.body.height, MOST_ROOM, map.body.stepOver));
  }

  // Numbers the areas that are cut off from each other; the largest is where it lives.
  #findRegions(map) {
    const { room, region, need } = map;
    const { row } = this;
    region.fill(0);
    let next = 0;
    let largest = 0;
    const stack = [];
    for (let s = 0; s < room.length; s++) {
      if (region[s] || room[s] < need) continue;
      region[s] = ++next;
      stack.push(s);
      let size = 0;
      while (stack.length) {
        const c = stack.pop();
        size++;
        for (const n of [c - 1, c + 1, c - row, c + row]) {
          if (room[n] >= need && !region[n]) {
            region[n] = next;
            stack.push(n);
          }
        }
      }
      if (size > largest) [largest, map.home] = [size, next];
    }
    map.size = largest * CELL * CELL;
    map.stale = false;
  }

  // Something solid moved: measure that patch again. Which areas are cut off is
  // worked out at the next question, so several changes at once cost no more.
  refresh(x, z, radius) {
    if (!this.#maps) return;
    this.changes++;
    const reach = radius + MOST_ROOM;
    for (const map of Object.values(this.#maps)) {
      map.stale = true;
      for (let j = Math.max(0, this.#square(z - reach)); j <= Math.min(this.row - 1, this.#square(z + reach)); j++) {
        for (let i = Math.max(0, this.#square(x - reach)); i <= Math.min(this.row - 1, this.#square(x + reach)); i++) this.#measure(map, i, j);
      }
    }
  }

  // The closest place to (x, z) that this body can stand and walk away from.
  nearest(x, z, bodyName, within = 8) {
    const map = this.map(bodyName);
    const ci = this.#square(x);
    const cj = this.#square(z);
    let best = null;
    let bestAway = Infinity;
    for (let ring = 0; ring <= within / CELL; ring++) {
      if (best && (ring - 1) * CELL > bestAway) break;
      for (let j = cj - ring; j <= cj + ring; j++) {
        const edge = j === cj - ring || j === cj + ring;
        for (let i = ci - ring; i <= ci + ring; i += edge ? 1 : Math.max(1, ring * 2)) {
          if (i < 0 || j < 0 || i >= this.row || j >= this.row) continue;
          if (map.region[j * this.row + i] !== map.home) continue;
          const at = { x: this.#at(i), z: this.#at(j) };
          const away = Math.hypot(at.x - x, at.z - z);
          if (away < bestAway) [best, bestAway] = [at, away];
        }
      }
    }
    return best;
  }

  canStand(x, z, bodyName) {
    const map = this.map(bodyName);
    const at = this.#index(x, z);
    return at >= 0 && map.region[at] === map.home;
  }

  // Room to spare beside this body here, in metres.
  spare(x, z, bodyName) {
    const map = this.map(bodyName);
    const at = this.#index(x, z);
    return at < 0 ? 0 : Math.max(0, map.room[at] - map.need);
  }

  // Is there room to walk straight from a to b?
  clear(a, b, bodyName) {
    const map = this.map(bodyName);
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const pieces = Math.ceil(length / (CELL * 0.5)) || 1;
    for (let i = 0; i <= pieces; i++) {
      const at = this.#index(a.x + ((b.x - a.x) * i) / pieces, a.z + ((b.z - a.z) * i) / pieces);
      if (at < 0 || map.room[at] < map.need) return false;
    }
    return true;
  }

  // Returns a list of points to walk through, ending at the closest reachable
  // place to `to`, or null if there is none nearby.
  find(from, to, bodyName) {
    const start = this.nearest(from.x, from.z, bodyName);
    const goal = this.nearest(to.x, to.z, bodyName);
    if (!start || !goal) return null;
    const exact = this.canStand(to.x, to.z, bodyName) ? { x: to.x, z: to.z } : goal;
    if (this.clear(from, exact, bodyName)) return [exact];

    const cells = this.#walk(this.#index(start.x, start.z), this.#index(goal.x, goal.z), this.map(bodyName));
    if (!cells) return null;
    const points = cells.map((c) => ({ x: this.#at(c % this.row), z: this.#at(Math.floor(c / this.row)) }));
    points.push(exact);

    // Pull the string tight: skip every point it can walk straight past.
    const path = [];
    let here = from;
    if (!this.canStand(from.x, from.z, bodyName)) path.push((here = points[0])); // squeezed in: first get out
    for (let i = 0; i < points.length;) {
      let far = i;
      for (let step = 1; i + step < points.length; step *= 2) if (this.clear(here, points[i + step], bodyName)) far = i + step;
      while (far + 1 < points.length && this.clear(here, points[far + 1], bodyName)) far++;
      path.push((here = points[far]));
      i = far + 1;
    }
    return path;
  }

  #walk(start, goal, map) {
    const { row, cost, from, mark, heap } = this;
    const open = ++this.search * 2;
    const closed = open + 1;
    const gi = goal % row;
    const gj = Math.floor(goal / row);
    const guess = (c) => {
      const di = Math.abs((c % row) - gi);
      const dj = Math.abs(Math.floor(c / row) - gj);
      return Math.max(di, dj) + (Math.SQRT2 - 1) * Math.min(di, dj);
    };
    heap.length = 0;
    cost[start] = 0;
    from[start] = -1;
    mark[start] = open;
    this.#push(start, guess(start));
    for (let looked = 0; heap.length && looked < MOST_SQUARES;) {
      const c = this.#pop();
      if (mark[c] === closed) continue;
      mark[c] = closed;
      looked++;
      if (c === goal) {
        const cells = [];
        for (let at = goal; at !== -1; at = from[at]) cells.push(at);
        return cells.reverse();
      }
      const i = c % row;
      for (const [di, dj, length] of AROUND) {
        if (i + di < 0 || i + di >= row) continue;
        const n = c + di + dj * row;
        if (!(map.room[n] >= map.need) || mark[n] === closed) continue;
        // Tight gaps cost more, so it takes the natural way when there is one.
        const total = cost[c] + length * (map.room[n] < map.need + 0.45 ? 1.5 : 1);
        if (mark[n] === open && total >= cost[n]) continue;
        cost[n] = total;
        from[n] = c;
        mark[n] = open;
        this.#push(n, total + guess(n));
      }
    }
    return null;
  }

  // A small binary heap: the most promising square is always first.
  #push(cell, score) {
    const { heap } = this;
    let i = heap.length;
    heap.push({ cell, score });
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (heap[up].score <= heap[i].score) break;
      [heap[up], heap[i]] = [heap[i], heap[up]];
      i = up;
    }
  }

  #pop() {
    const { heap } = this;
    const { cell } = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        const l = i * 2 + 1;
        let small = i;
        if (l < heap.length && heap[l].score < heap[small].score) small = l;
        if (l + 1 < heap.length && heap[l + 1].score < heap[small].score) small = l + 1;
        if (small === i) break;
        [heap[small], heap[i]] = [heap[i], heap[small]];
        i = small;
      }
    }
    return cell;
  }
}
