// Shards.js
// @version 0.11.0
// The driver's window: whole until something puts its fist through it, then a hundred
// pieces that fly into the cab and over your knees. The next night it is whole again.

import * as THREE from 'three';
import { MOVING } from '../core/layers.js';

const COUNT = 130;
const LASTS = 2.4; // seconds until the last of them lies still
const FALL = 8.5; // metres per second, every second

export class Shards {
  #time = LASTS;
  #pieces = [];

  constructor(bus) {
    bus.on('world:ready', ({ truck }) => truck && this.#build(truck));
    bus.on('truck:window', ({ whole }) => this.#set(whole));
    bus.on('story:chapter', ({ chapter }) => chapter !== 'caught' && this.#set(true));
  }

  #build(truck) {
    this.truck = truck;
    this.pane = [];
    truck.doors.find(({ side }) => side === 1).object.traverse((part) => part.isMesh && part.material === truck.materials.glass && this.pane.push(part));
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.4, 0, 0.55, -0.25, 0, 0.05, 0.6, 0], 3));
    shape.computeVertexNormals();
    const material = truck.atmosphere.apply(new THREE.MeshStandardMaterial({ name: 'shards', color: '#9fb4b0', roughness: 0.08, metalness: 0, side: THREE.DoubleSide }));
    this.mesh = new THREE.InstancedMesh(shape, material, COUNT);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'shards';
    this.mesh.layers.set(MOVING);
    truck.group.add(this.mesh);
    this.#place();
  }

  #set(whole) {
    if (!this.truck) return;
    for (const part of this.pane) part.visible = whole;
    this.#pieces = whole ? [] : Array.from({ length: COUNT }, () => {
      const random = (a, b) => a + Math.random() * (b - a);
      const at = new THREE.Vector3(random(0.86, 0.94), random(1.2, 1.72), random(-0.24, 0.66));
      const middle = Math.max(0, 1 - Math.hypot(at.y - 1.46, at.z - 0.16) / 0.55);
      return {
        at, speed: new THREE.Vector3(-random(0.7, 2.2) - middle * 3.2, random(-0.3, 1.5), random(-1, 1) * 1.3), size: random(0.008, 0.045) * (1 - middle * 0.4),
        turn: new THREE.Euler(random(0, 6), random(0, 6), random(0, 6)), spin: new THREE.Vector3(random(-14, 14), random(-14, 14), random(-14, 14)), floor: random(0.62, 0.95),
      };
    });
    this.#time = whole ? LASTS : 0;
    this.#place();
  }

  #place() {
    const put = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const size = new THREE.Vector3();
    this.mesh.visible = this.#pieces.length > 0;
    this.#pieces.forEach((piece, i) => this.mesh.setMatrixAt(i, put.compose(piece.at, turn.setFromEuler(piece.turn), size.setScalar(piece.size))));
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  update(dt) {
    if (this.#time >= LASTS || !this.#pieces.length) return;
    this.#time += dt;
    for (const piece of this.#pieces) {
      if (piece.at.y <= piece.floor && piece.speed.y <= 0) continue;
      piece.speed.y -= FALL * dt;
      piece.at.addScaledVector(piece.speed, dt);
      piece.turn.set(piece.turn.x + piece.spin.x * dt, piece.turn.y + piece.spin.y * dt, piece.turn.z + piece.spin.z * dt);
      if (piece.at.x < -0.7) piece.speed.x = 0;
    }
    this.#place();
  }
}
