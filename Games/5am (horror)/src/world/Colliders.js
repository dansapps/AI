// Colliders.js
// @version 0.9.0
// Solid things: what the player bumps into, and what blocks a line of sight.
// They are stored in a grid, so only nearby ones are checked. Branches have a
// grid of their own: there are thousands, and most questions are not about them.
//
//   post  { x, z, r, top }                                a trunk, rock or stump
//   box   { x, z, halfX, halfZ, angle, base, gap, top }   a wall, door or piece of furniture
//   log   { ax, az, bx, bz, r, gapA, gapB }               a fallen trunk, with the gap under each end
//   brush { x, z, r, top }                                branches you can push through, slowly

const CELL = 4;
const key = (i, j) => (i + 512) * 1024 + j + 512; // one number for each square, 2 km each way

export class Colliders {
  #solid = new Map();
  #branches = new Map();
  #seen = 0;

  constructor(boundsRadius = Infinity) {
    this.boundsRadius = boundsRadius;
    this.count = 0;
  }

  static #keys(minX, minZ, maxX, maxZ) {
    const keys = [];
    for (let i = Math.floor(minX / CELL); i <= Math.floor(maxX / CELL); i++) {
      for (let j = Math.floor(minZ / CELL); j <= Math.floor(maxZ / CELL); j++) keys.push(key(i, j));
    }
    return keys;
  }

  // Only the squares that the line from a to b passes through.
  static #along(a, b) {
    const keys = [];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const length = Math.hypot(dx, dz) || 1;
    for (let i = Math.floor(Math.min(a.x, b.x) / CELL); i <= Math.floor(Math.max(a.x, b.x) / CELL); i++) {
      for (let j = Math.floor(Math.min(a.z, b.z) / CELL); j <= Math.floor(Math.max(a.z, b.z) / CELL); j++) {
        const off = ((i + 0.5) * CELL - a.x) * dz - ((j + 0.5) * CELL - a.z) * dx;
        if (Math.abs(off) <= length * CELL * 0.71) keys.push(key(i, j));
      }
    }
    return keys;
  }

  #gridOf({ kind }) {
    return kind === 'brush' ? this.#branches : this.#solid;
  }

  #place(item, minX, minZ, maxX, maxZ) {
    const grid = this.#gridOf(item);
    item.keys = Colliders.#keys(minX, minZ, maxX, maxZ);
    for (const key of item.keys) {
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(item);
    }
    return item;
  }

  #lift(item) {
    for (const key of item.keys) {
      const cell = this.#gridOf(item).get(key);
      cell.splice(cell.indexOf(item), 1);
    }
  }

  // top: world height of its upper end, for lines of sight. Trees never end.
  addPost(x, z, r, top = Infinity) {
    this.count++;
    return this.#place({ kind: 'post', mark: 0, x, z, r, top }, x - r, z - r, x + r, z + r);
  }

  // top: world height of its highest boughs, see thicketBetween.
  addBrush(x, z, r, top = Infinity) {
    this.count++;
    return this.#place({ kind: 'brush', mark: 0, x, z, r, top }, x - r, z - r, x + r, z + r);
  }

  // gapA and gapB: how high the underside is above the ground at each end. A
  // leaning trunk can be low at one end and high enough to pass under at the other.
  addLog(ax, az, bx, bz, r, gapA = 0, gapB = gapA) {
    this.count++;
    return this.#place(
      { kind: 'log', mark: 0, ax, az, bx, bz, r, gapA, gapB },
      Math.min(ax, bx) - r, Math.min(az, bz) - r, Math.max(ax, bx) + r, Math.max(az, bz) + r,
    );
  }

  // angle: in radians, turning the same way as a three.js rotation.y.
  // base: world height of the floor it stands on. gap: the space under it.
  // top: how far it reaches above that floor.
  addBox({ x, z, halfX, halfZ, angle = 0, base = 0, gap = 0, top = Infinity }) {
    this.count++;
    const item = { kind: 'box', mark: 0, halfX, halfZ, base, gap, top };
    return this.#placeBox(item, x, z, angle);
  }

  #placeBox(item, x, z, angle) {
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    Object.assign(item, { x, z, angle, sin, cos });
    const w = Math.abs(item.halfX * cos) + Math.abs(item.halfZ * sin);
    const d = Math.abs(item.halfX * sin) + Math.abs(item.halfZ * cos);
    return this.#place(item, x - w, z - d, x + w, z + d);
  }

  // For things that swing or slide, such as a door.
  moveBox(item, x, z, angle) {
    this.#lift(item);
    this.#placeBox(item, x, z, angle);
  }

  remove(item) {
    this.#lift(item);
    this.count--;
  }

  #visit(grid, keys, visit) {
    const mark = ++this.#seen;
    for (const key of keys) {
      for (const item of grid.get(key) ?? []) {
        if (item.mark === mark) continue;
        item.mark = mark;
        visit(item);
      }
    }
  }

  #near(x, z, reach, visit, grid = this.#solid) {
    this.#visit(grid, Colliders.#keys(x - reach, z - reach, x + reach, z + reach), visit);
  }

  // How a round body at (x, z) touches the item: which way is out, and how far
  // it has to go. Null when they don't touch or the body fits underneath.
  static #contact(item, x, z, radius, height) {
    if (item.kind === 'box') {
      if (item.gap >= height) return null;
      const dx = x - item.x;
      const dz = z - item.z;
      const lx = dx * item.cos - dz * item.sin;
      const lz = dx * item.sin + dz * item.cos;
      const outX = Math.abs(lx) - item.halfX;
      const outZ = Math.abs(lz) - item.halfZ;
      if (outX >= radius || outZ >= radius) return null;
      let nx = 0;
      let nz = 0;
      let depth;
      if (outX > 0 && outZ > 0) { // off a corner
        const d = Math.hypot(outX, outZ);
        if (d >= radius) return null;
        [nx, nz, depth] = [(outX / d) * Math.sign(lx), (outZ / d) * Math.sign(lz), radius - d];
      } else if (outX > outZ) [nx, depth] = [Math.sign(lx) || 1, radius - outX];
      else [nz, depth] = [Math.sign(lz) || 1, radius - outZ];
      return { x: nx * item.cos + nz * item.sin, z: -nx * item.sin + nz * item.cos, depth };
    }
    let cx = item.x;
    let cz = item.z;
    if (item.kind === 'log') {
      const dx = item.bx - item.ax;
      const dz = item.bz - item.az;
      const t = Math.min(1, Math.max(0, ((x - item.ax) * dx + (z - item.az) * dz) / (dx * dx + dz * dz)));
      if (item.gapA + (item.gapB - item.gapA) * t >= height) return null;
      cx = item.ax + dx * t;
      cz = item.az + dz * t;
    }
    const dx = x - cx;
    const dz = z - cz;
    const d = Math.hypot(dx, dz);
    const depth = item.r + radius - d;
    if (depth <= 0) return null;
    return d < 1e-6 ? { x: 1, z: 0, depth } : { x: dx / d, z: dz / d, depth };
  }

  // Pushes a body of this radius and height out of anything solid. Returns where
  // it ends up and the direction it was pushed in, or null for no contact.
  resolve(x, z, radius, height) {
    let push = null;
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      this.#near(x, z, radius, (item) => {
        const c = Colliders.#contact(item, x, z, radius, height);
        if (!c || c.depth <= 1e-6) return;
        x += c.x * c.depth;
        z += c.z * c.depth;
        push = { x: (push?.x ?? 0) + c.x * c.depth, z: (push?.z ?? 0) + c.z * c.depth };
        moved = true;
      });
      if (!moved) break;
    }
    const r = Math.hypot(x, z);
    const limit = this.boundsRadius - radius;
    if (r > limit) {
      push = { x: (push?.x ?? 0) - (x / r) * (r - limit), z: (push?.z ?? 0) - (z / r) * (r - limit) };
      x *= limit / r;
      z *= limit / r;
    }
    if (push) {
      const length = Math.hypot(push.x, push.z) || 1;
      push = { x: push.x / length, z: push.z / length };
    }
    return { x, z, push };
  }

  // Is there room for a body this tall here? `ignore` is an item to look past.
  fits(x, z, radius, height, slack = 1e-4, ignore = null) {
    let free = true;
    this.#near(x, z, radius, (item) => {
      if (free && item !== ignore && Colliders.#contact(item, x, z, radius, height)?.depth > slack) free = false;
    });
    return free;
  }

  // How much room there is round a point for a body this tall, up to `most`. It
  // steps over fallen logs that are no higher than stepOver.
  roomAt(x, z, height, most, stepOver = 0) {
    let room = most;
    this.#near(x, z, most, (item) => {
      if (item.kind === 'log' && Math.max(item.gapA, item.gapB) + item.r * 2 <= stepOver) return;
      const c = Colliders.#contact(item, x, z, most, height);
      if (c) room = Math.min(room, most - c.depth);
    });
    return Math.max(0, room);
  }

  // 0 in the open, up to 1 deep inside branches.
  brushAt(x, z, radius) {
    let most = 0;
    this.#near(x, z, radius, (item) => {
      const inside = (item.r + radius - Math.hypot(x - item.x, z - item.z)) / (item.r + radius);
      most = Math.max(most, Math.min(1, inside * 1.8));
    }, this.#branches);
    return most;
  }

  // How many metres of branches the line from a to b runs through. Nobody sees
  // through much of it.
  thicketBetween(a, b) {
    const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
    const flat = dx * dx + dz * dz;
    if (flat < 1e-6) return 0;
    const length = Math.sqrt(flat);
    let through = 0;
    this.#visit(this.#branches, Colliders.#along(a, b), (item) => {
      const [px, pz] = [item.x - a.x, item.z - a.z];
      const t = (px * dx + pz * dz) / flat;
      const off = (px * dz - pz * dx) / length;
      if (Math.abs(off) >= item.r || a.y + dy * Math.min(1, Math.max(0, t)) > item.top) return;
      const half = Math.sqrt(item.r * item.r - off * off) / length;
      through += Math.max(0, Math.min(1, t + half) - Math.max(0, t - half)) * length;
    });
    return through;
  }

  // How far along the line from a to b (both { x, y, z }) the first solid thing
  // is: 0 at a, 1 when nothing is in the way. Fallen logs and brush are too low
  // and too thin to count. `ignore` is an item to look past.
  firstHit(a, b, ignore = null) {
    const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
    let first = 1;
    this.#visit(this.#solid, Colliders.#along(a, b), (item) => {
      if (item === ignore) return;
      let from = 0;
      let to = first;
      // Narrows [from, to] to the part of the line between two parallel planes.
      const slab = (p, d, lo, hi) => {
        if (Math.abs(d) < 1e-9) {
          if (p < lo || p > hi) to = -1;
          return;
        }
        const t1 = (lo - p) / d;
        const t2 = (hi - p) / d;
        from = Math.max(from, Math.min(t1, t2));
        to = Math.min(to, Math.max(t1, t2));
      };
      if (item.kind === 'box') {
        const [px, pz] = [a.x - item.x, a.z - item.z];
        slab(px * item.cos - pz * item.sin, dx * item.cos - dz * item.sin, -item.halfX, item.halfX);
        slab(px * item.sin + pz * item.cos, dx * item.sin + dz * item.cos, -item.halfZ, item.halfZ);
        slab(a.y, dy, item.base + item.gap, item.base + item.top);
      } else if (item.kind === 'post') {
        const [px, pz] = [a.x - item.x, a.z - item.z];
        const qa = dx * dx + dz * dz;
        const qb = px * dx + pz * dz;
        const under = qb * qb - qa * (px * px + pz * pz - item.r * item.r);
        if (under <= 0 || qa < 1e-9) return;
        const root = Math.sqrt(under);
        from = Math.max(from, (-qb - root) / qa);
        to = Math.min(to, (-qb + root) / qa);
        slab(a.y, dy, -Infinity, item.top);
      } else return;
      if (from <= to && from < first) first = from;
    });
    return first;
  }
}
