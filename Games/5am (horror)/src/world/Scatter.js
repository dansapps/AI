// Scatter.js
// @version 0.9.0
// Draws thousands of copies of a few shapes cheaply. Copies are grouped into
// square chunks. Close chunks are drawn in full. Further off, trees are drawn as
// their simpler `far` shape and small plants are left out. What the fog has
// swallowed, or no window looks out on, only casts its shadow.

import * as THREE from 'three';
import { MOVING, SHADOW_ONLY } from '../core/layers.js';

const UP = new THREE.Vector3(0, 1, 0);
const RING = 7; // metres. Nearer chunks are drawn first, so what they hide costs little

// What a chunk is doing: these add up.
const CLOSE = 1;
const SHOWN = 2;

export class Scatter {
  #chunks = new Map();
  #through = false;

  constructor(scene, { chunk }) {
    this.scene = scene;
    this.chunk = chunk;
    this.distance = Infinity; // how far the forest is drawn, see World.setNight
    this.fine = Infinity; // how far it is drawn in full
  }

  // parts:  [{ geometry, material, cast, receive, far }] drawn together as one thing.
  //         far: a simpler geometry for a distance, or false to leave it out there
  // places: [{ x, y, z, turn, scale, normal, tint, stretch, matrix }]
  add(parts, places) {
    const groups = new Map();
    for (const place of places) {
      const key = `${Math.floor(place.x / this.chunk)},${Math.floor(place.z / this.chunk)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(place);
    }
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const turn = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const n = new THREE.Vector3();
    const colour = new THREE.Color();
    for (const [key, list] of groups) {
      const [cx, cz] = key.split(',').map((v) => (Number(v) + 0.5) * this.chunk);
      if (!this.#chunks.has(key)) this.#chunks.set(key, { x: cx, z: cz, radius: this.chunk * 0.71 + 2.5, near: true, close: true, ring: 0, state: CLOSE + SHOWN, things: [] }); // boughs reach past the edge
      for (const { geometry, material, cast = true, receive = true, far } of parts) {
        const mesh = new THREE.InstancedMesh(geometry, material, list.length);
        list.forEach((place, i) => {
          if (place.matrix) m.copy(place.matrix);
          else {
            q.setFromUnitVectors(UP, n.copy(place.normal ?? UP).normalize());
            q.multiply(turn.setFromAxisAngle(UP, place.turn ?? 0));
            const k = place.scale ?? 1;
            m.compose(p.set(place.x, place.y, place.z), q, s.set(k, k * (place.stretch ?? 1), k));
          }
          mesh.setMatrixAt(i, m);
          const t = place.tint ?? 1;
          mesh.setColorAt(i, Array.isArray(t) ? colour.setRGB(...t) : colour.setRGB(t, t, t));
        });
        const thing = { mesh, small: far === false };
        if (far) {
          thing.far = new THREE.InstancedMesh(far, material, list.length);
          Object.assign(thing.far, { instanceMatrix: mesh.instanceMatrix, instanceColor: mesh.instanceColor });
          mesh.layers.set(MOVING); // the simple one casts the moon's shadows for both
          thing.far.layers.set(SHADOW_ONLY);
        }
        for (const each of [mesh, thing.far]) {
          if (!each) continue;
          each.castShadow = cast;
          each.receiveShadow = receive;
          each.matrixAutoUpdate = false;
          each.computeBoundingSphere();
          this.scene.add(each);
        }
        this.#chunks.get(key).things.push(thing);
      }
    }
  }

  // Call it after the player walked a little, or `distance` or `fine` changed.
  showAround(x, z) {
    const edge = this.chunk * 0.71;
    for (const c of this.#chunks.values()) {
      const away = Math.hypot(c.x - x, c.z - z);
      c.near = away < this.distance + edge;
      c.close = away < this.fine + edge;
      const ring = Math.min(8, Math.floor(away / RING));
      if (ring === c.ring) continue;
      c.ring = ring;
      for (const { mesh, far } of c.things) for (const each of [mesh, far]) if (each) each.renderOrder = ring;
    }
    this.#show(() => true);
  }

  // For an eye inside a building: hides the chunks that no opening gives a view
  // of. openings: [{ x, z, width }]. Without an eye, everything shows again.
  showThrough(eye, openings) {
    if (!eye && !this.#through) return;
    this.#through = Boolean(eye);
    if (!eye) return void this.#show(() => true);
    const views = openings.map(({ x, z, width }) => {
      const away = Math.hypot(x - eye.x, z - eye.z);
      return { angle: Math.atan2(x - eye.x, z - eye.z), half: Math.atan2(width / 2 + 0.15, Math.max(0.05, away - 0.2)) };
    });
    this.#show((c) => {
      const away = Math.hypot(c.x - eye.x, c.z - eye.z);
      if (away < c.radius) return true;
      const angle = Math.atan2(c.x - eye.x, c.z - eye.z);
      const half = Math.asin(c.radius / away);
      return views.some((view) => {
        const between = Math.abs(((angle - view.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        return between < half + view.half;
      });
    });
  }

  #show(seen) {
    for (const c of this.#chunks.values()) {
      const shown = c.near && seen(c);
      const state = (c.close ? CLOSE : 0) + (shown ? SHOWN : 0);
      if (state === c.state) continue;
      c.state = state;
      for (const { mesh, far, small } of c.things) {
        if (far) {
          mesh.visible = c.close && shown;
          far.layers.set(shown && !c.close ? 0 : SHADOW_ONLY);
        } else {
          mesh.visible = c.close || !small;
          mesh.layers.set(shown ? 0 : SHADOW_ONLY);
        }
      }
    }
  }
}
