// GroundShade.js
// @version 0.8.0
// The dark patch where the body and each foot block the sky. The moon's shadows
// are too costly to redraw for something that moves, and without this the mimic
// would seem to float.

import * as THREE from 'three';
import { lerp } from '../../core/math.js';

const UP = new THREE.Vector3(0, 1, 0);

function softDisc() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const r = Math.hypot(((i % size) + 0.5) / size - 0.5, (Math.floor(i / size) + 0.5) / size - 0.5) * 2;
    data.set([255, 255 * Math.max(0, 1 - r) ** 1.4, 255, 255], i * 4); // an alpha map is read from green
  }
  const map = new THREE.DataTexture(data, size, size);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export class GroundShade {
  #normal = new THREE.Vector3();

  constructor(scene, atmosphere, strength) {
    this.strength = strength;
    const alphaMap = softDisc();
    const shape = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.group = new THREE.Group();
    this.patches = [0, 1, 2].map(() => {
      const material = new THREE.MeshStandardMaterial({ name: 'mimic-shade', color: 0, roughness: 1, alphaMap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      atmosphere.apply(material, { fragment: [['#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = vec3(0.0);']] });
      const patch = new THREE.Mesh(shape, material);
      patch.renderOrder = 1;
      this.group.add(patch);
      return patch;
    });
    scene.add(this.group);
  }

  // feet: [{ now, lift }], giant: 0 hiker to 1 true form
  update(terrain, position, feet, giant) {
    const lay = (patch, x, z, size, strength) => {
      const slope = terrain.slopeAt(x, z);
      patch.position.set(x, terrain.heightAt(x, z) + 0.015, z);
      patch.quaternion.setFromUnitVectors(UP, this.#normal.set(-slope.x, 1, -slope.z).normalize());
      patch.scale.setScalar(size);
      patch.material.opacity = strength;
    };
    lay(this.patches[0], position.x, position.z, lerp(0.6, 2.3, giant), lerp(this.strength.hiker, this.strength.true, giant));
    feet.forEach(({ now, lift }, i) => lay(this.patches[i + 1], now.x, now.z, lerp(0.24, 0.72, giant), this.strength.foot / (1 + lift * 9)));
  }
}
