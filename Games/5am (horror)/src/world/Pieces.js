// Pieces.js
// @version 0.7.0
// Many copies of one small thing that gets moved about, such as firewood. All
// copies are drawn together, so a full log box costs no more than a single log.

import * as THREE from 'three';
import { createRandom } from '../core/math.js';
import { Carpentry } from './Carpentry.js';

const WHITE = new THREE.Color(1, 1, 1);

export class Pieces {
  #matrix = new THREE.Matrix4();
  #scale = new THREE.Vector3();
  #shown = new Set();

  // build(kit) makes one of them, lying around 0,0,0.
  constructor(parent, { materials, tiles, most, seed = 1, build }) {
    const kit = new Carpentry(createRandom(seed), tiles);
    build(kit);
    this.most = most;
    this.parts = kit.build(materials).children.map((part) => {
      const copies = new THREE.InstancedMesh(part.geometry, part.material, most);
      Object.assign(copies, { name: part.name, castShadow: true, receiveShadow: true, frustumCulled: false, visible: false });
      for (let i = 0; i < most; i++) copies.setColorAt(i, WHITE);
      parent.add(copies);
      return copies;
    });
    for (let i = 0; i < most; i++) this.hide(i);
  }

  place(i, position, turn, scale = 1) {
    this.#set(i, this.#matrix.compose(position, turn, this.#scale.setScalar(scale)));
    this.#shown.add(i);
    for (const part of this.parts) part.visible = true;
  }

  hide(i) {
    this.#set(i, this.#matrix.makeScale(0, 0, 0));
    this.#shown.delete(i);
    if (!this.#shown.size) for (const part of this.parts) part.visible = false;
  }

  // Multiplies the colours of one copy, to char a log in the fire.
  tint(i, color) {
    for (const part of this.parts) {
      part.setColorAt(i, color);
      part.instanceColor.needsUpdate = true;
    }
  }

  #set(i, matrix) {
    for (const part of this.parts) {
      part.setMatrixAt(i, matrix);
      part.instanceMatrix.needsUpdate = true;
    }
  }
}
