// ShiftingTrees.js
// @version 0.8.0
// A few trees that are not always where you left them. They only ever move while
// neither the old nor the new place could be on screen, so you never see it
// happen; you only notice that the trail looks narrower than before.
//
//   spruces      step out to the edge of the trail, ahead of you or behind
//   dead trees   come nearer every time you look away, and are gone again later

import * as THREE from 'three';
import { createRandom, degrees } from '../core/math.js';
import * as plants from '../world/Plants.js';

const turnTo = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// Could any part of something this wide, standing at `spot`, be on screen?
// `half` is half the width of the picture as an angle.
export function onScreen({ eye, yaw, pitch }, spot, width, half) {
  const dx = spot.x - eye.x;
  const dz = spot.z - eye.z;
  const d = Math.hypot(dx, dz);
  if (d <= width) return true;
  if (Math.abs(pitch) > degrees(50)) return true; // looking far up or down shows more to the sides
  return turnTo(Math.atan2(-dx, -dz), yaw) < half + Math.asin(width / d);
}

export class ShiftingTrees {
  #player = null;
  #time = 0;
  #next;
  #allowed = true;
  #caller = null; // the dead tree that is coming closer
  #calling = false; // is it a dead tree's turn?
  #dummy = new THREE.Object3D();

  trees = [];
  moves = 0;

  // onMoved: called after a tree moved, to redraw what only changes then.
  constructor(bus, camera, config, onMoved = () => {}) {
    this.bus = bus;
    this.camera = camera;
    this.config = config;
    this.onMoved = onMoved;
    this.random = createRandom(config.seed);
    this.#next = this.random.range(...config.every);
    bus.on('player:moved', (player) => (this.#player = player));
    bus.on('forest:tricks', ({ allowed }) => (this.#allowed = allowed));
  }

  // Plants the trees. Call it once the forest stands.
  plant({ scene, terrain, colliders, cabin, pads = [], materials, config: world }) {
    Object.assign(this, { terrain, colliders, cabin, pathWidth: world.trail.width, pads: pads.slice(1) }); // the first is the cabin's
    const shapes = [
      ...Array.from({ length: 3 }, () => ({ kind: 'spruce', shape: plants.spruce(this.random) })),
      ...Array.from({ length: 2 }, () => ({ kind: 'dead', shape: plants.snag(this.random) })),
    ];
    const counts = { spruce: this.config.spruces, dead: this.config.deadTrees };
    for (const { kind, shape } of shapes) {
      const alike = shapes.filter((s) => s.kind === kind);
      const count = Math.ceil(counts[kind] / alike.length);
      const parts = [[shape.wood, materials.oldBark], ...(shape.needles ? [[shape.needles, materials.needles]] : [])];
      const meshes = parts.map(([geometry, material]) => {
        const mesh = new THREE.InstancedMesh(geometry, material, count);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.name = `shifting-${kind}`;
        scene.add(mesh);
        return mesh;
      });
      for (let i = 0; i < count; i++) {
        const tree = {
          kind, meshes, index: i, radius: shape.radius, brush: shape.brush ?? 0,
          width: kind === 'spruce' ? shape.brush * 1.5 : 1.9, // to the tips of its branches
          tint: this.random.range(0.6, 0.95), seen: 0, unseen: 0, known: false, solid: [],
        };
        const home = this.#findHome(tree);
        if (!home) {
          for (const mesh of meshes) mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
          continue;
        }
        tree.home = home;
        this.trees.push(tree);
        this.#stand(tree, home);
      }
      for (const mesh of meshes) mesh.computeBoundingSphere();
    }
  }

  #findHome(tree) {
    for (let tries = 0; tries < 200; tries++) {
      const p = this.random.pick(this.terrain.loop);
      const a = this.random.range(0, Math.PI * 2);
      const r = tree.kind === 'dead' ? this.random.range(6, 13) : this.random.range(2.6, 6);
      const spot = { x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r };
      if (this.#room(tree, spot)) return spot;
    }
    return null;
  }

  // Is there room for it, off the trail and away from the buildings?
  #room(tree, { x, z }) {
    const { trailRoom } = this.config;
    if (Math.hypot(x, z) > this.colliders.boundsRadius - 2) return false;
    if (this.terrain.distanceToTrail(x, z) < this.pathWidth * 0.5 + trailRoom + tree.radius) return false;
    if ((this.terrain.distanceToRoad?.(x, z) ?? Infinity) < 2.4) return false;
    if (this.cabin && Math.hypot(x - this.cabin.frame.x, z - this.cabin.frame.z) < 6.6 + tree.width * 0.5) return false;
    for (const { frame, x0, x1, z0, z1 } of this.pads) {
      const at = frame.toLocal(x, z);
      if (Math.hypot(Math.max(x0 - at.x, 0, at.x - x1), Math.max(z0 - at.z, 0, at.z - z1)) < tree.width * 0.5) return false;
    }
    return this.colliders.fits(x, z, tree.radius + 0.4, 2);
  }

  #stand(tree, { x, z }) {
    for (const item of tree.solid) this.colliders.remove(item);
    tree.solid = [this.colliders.addPost(x, z, tree.radius)];
    if (tree.brush) tree.solid.push(this.colliders.addBrush(x, z, tree.brush));
    tree.spot = { x, y: this.terrain.heightAt(x, z), z };
    const d = this.#dummy;
    d.position.set(x, tree.spot.y - 0.03, z);
    d.rotation.set(0, this.random.range(0, 6.28), 0);
    d.updateMatrix();
    const colour = new THREE.Color().setScalar(tree.tint);
    for (const mesh of tree.meshes) {
      mesh.setMatrixAt(tree.index, d.matrix);
      mesh.setColorAt(tree.index, colour);
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }

  #halfView() {
    const { fov, aspect } = this.camera;
    return Math.atan(Math.tan(degrees(fov / 2)) * aspect) + degrees(this.config.margin);
  }

  #hidden(tree, spot, half) {
    return !onScreen(this.#player, spot, tree.width, half);
  }

  #distance(spot) {
    return Math.hypot(spot.x - this.#player.position.x, spot.z - this.#player.position.z);
  }

  #move(tree, spot, closer = false) {
    const from = { ...tree.spot };
    this.#stand(tree, spot);
    tree.seen = tree.unseen = 0;
    tree.known = false;
    this.moves++;
    this.onMoved();
    for (const { x, z } of [from, spot]) this.bus.emit('world:changed', { x, z, radius: tree.radius + 0.5 });
    this.bus.emit('forest:shifted', { position: { ...tree.spot }, from, closer });
  }

  // A place at the edge of the trail, some steps ahead of the player or behind.
  #besideTrail(tree) {
    const { loop } = this.terrain;
    const { along, beside } = this.config;
    const { x, z } = this.#player.position;
    let nearest = 0;
    loop.forEach((p, i) => {
      if (Math.hypot(p.x - x, p.z - z) < Math.hypot(loop[nearest].x - x, loop[nearest].z - z)) nearest = i;
    });
    const step = Math.hypot(loop[1].x - loop[0].x, loop[1].z - loop[0].z);
    const i = nearest + Math.round((this.random.range(...along) / step) * this.random.sign());
    const p = loop[(i + loop.length) % loop.length];
    const q = loop[(i + 1 + loop.length) % loop.length];
    const length = Math.hypot(q.x - p.x, q.z - p.z);
    const off = (this.pathWidth * 0.5 + tree.radius + this.random.range(...beside)) * this.random.sign();
    return { x: p.x - ((q.z - p.z) / length) * off, z: p.z + ((q.x - p.x) / length) * off };
  }

  #shiftSpruce(half) {
    const { room, unseenFor } = this.config;
    // One the player has looked at if possible: only then can they miss it.
    const free = this.trees.filter((t) => t.kind === 'spruce' && t.unseen > unseenFor && this.#distance(t.spot) < 40);
    if (!free.length) return false;
    const known = free.filter((t) => t.known);
    const tree = this.random.pick(known.length ? known : free);
    for (let tries = 0; tries < 12; tries++) {
      const spot = this.#besideTrail(tree);
      if (this.#distance(spot) < room || !this.#hidden(tree, spot, half) || !this.#room(tree, spot)) continue;
      this.#move(tree, spot);
      return true;
    }
    return false;
  }

  #bringCloser(half) {
    const { unseenFor, room } = this.config;
    const { from, step, nearest } = this.config.closer;
    if (!this.#caller) {
      const dead = this.trees.filter((t) => t.kind === 'dead' && t.known && this.#distance(t.spot) < from);
      if (!dead.length) return false;
      this.#caller = this.random.pick(dead);
    }
    const tree = this.#caller;
    if (!tree.known || tree.unseen < unseenFor) return false;
    const d = this.#distance(tree.spot);
    if (d < nearest + 1.2 || d > from * 1.6) { // it was close enough: next time it is gone
      this.#caller = null;
      if (this.#hidden(tree, tree.home, half) && this.#distance(tree.home) > room && this.#room(tree, tree.home)) this.#move(tree, tree.home);
      return true;
    }
    const { x, z } = this.#player.position;
    for (let tries = 0; tries < 10; tries++) {
      const next = Math.max(nearest, d * step * this.random.range(0.92, 1.08));
      const angle = Math.atan2(tree.spot.x - x, tree.spot.z - z) + this.random.range(-0.25, 0.25);
      const spot = { x: x + Math.sin(angle) * next, z: z + Math.cos(angle) * next };
      if (next < room || !this.#hidden(tree, spot, half) || !this.#room(tree, spot)) continue;
      this.#move(tree, spot, true);
      return true;
    }
    return false;
  }

  // For the test panel: move something as soon as the player looks away.
  testNext() {
    this.#next = 0;
    this.#calling = !this.#calling;
  }

  update(dt) {
    if (!this.#player || !this.trees.length) return;
    this.#time += dt;
    const half = this.#halfView();
    const { seenWithin, seenFor, every, closer } = this.config;
    for (const tree of this.trees) {
      if (onScreen(this.#player, tree.spot, tree.width, half)) {
        tree.unseen = 0;
        // Really looked at: near, and not at the very edge of the picture.
        const clear = onScreen(this.#player, tree.spot, 0.01, half * 0.6) && this.#distance(tree.spot) < seenWithin;
        tree.seen = clear ? tree.seen + dt : tree.seen;
        if (tree.seen > seenFor) tree.known = true;
      } else tree.unseen += dt;
    }
    if (!this.#allowed || this.#time < this.#next) return;
    const moved = this.#calling ? this.#bringCloser(half) : this.#shiftSpruce(half);
    if (moved) {
      this.#next = this.#time + this.random.range(...(this.#caller ? closer.every : every));
      this.#calling = Boolean(this.#caller) || this.random.chance(closer.chance);
    } else if (this.#calling && this.#time > this.#next + closer.patience) {
      this.#caller = null; // no dead tree to use here
      this.#calling = false;
    }
  }
}
