// AxeArms.js
// @version 0.7.0
// Both of the player's arms while they swing the axe: a glove round the handle
// for each hand, a sleeve from there to the elbow and one on to the shoulder.

import * as THREE from 'three';
import { moving } from '../core/layers.js';
import { gloveGeometry } from './FlashlightModel.js';
import { ball, join, limb } from './handShapes.js';

const WRIST = new THREE.Vector3(0.046, -0.028, 0.105); // in the glove, see gloveGeometry()
const SHOULDER = { aside: 0.2, below: 0.3 }; // metres from the eyes
const [UPPER, LOWER] = [0.31, 0.3]; // metres from shoulder to elbow, and from elbow to wrist
const REACH = UPPER + LOWER + 0.06;

// The elbow, for a wrist this far from its shoulder. It points towards `out`.
function elbow(shoulder, wrist, out) {
  const line = wrist.clone().sub(shoulder);
  const far = Math.min(line.length(), UPPER + LOWER - 1e-3);
  line.normalize();
  const along = (UPPER ** 2 - LOWER ** 2 + far ** 2) / (2 * far);
  const aside = out.clone().addScaledVector(line, -out.dot(line)).normalize();
  return shoulder.clone().addScaledVector(line, along).addScaledVector(aside, Math.sqrt(Math.max(0, UPPER ** 2 - along ** 2)));
}

// The left glove is the right one in a mirror, with its faces turned back out.
function mirrored(shape) {
  const other = shape.clone().applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1));
  for (const { array, itemSize } of Object.values(other.attributes)) {
    for (let i = 0; i < array.length; i += itemSize * 3) {
      for (let k = 0; k < itemSize; k++) [array[i + itemSize + k], array[i + itemSize * 2 + k]] = [array[i + itemSize * 2 + k], array[i + itemSize + k]];
    }
  }
  return other;
}

export class AxeArms {
  constructor(parent, wool) {
    const glove = gloveGeometry();
    const lower = join([limb([0, 0, -0.02], [0, 0, LOWER], 0.037, 0.05), ball([0, 0, LOWER], [0.05, 0.05, 0.05])]);
    const upper = limb([0, 0, 0], [0, 0, UPPER], 0.05, 0.07);
    this.group = new THREE.Group();
    this.hands = [mirrored(glove), glove].map((shape) => {
      const parts = [new THREE.Mesh(shape, wool.glove), new THREE.Mesh(lower, wool.sleeve), new THREE.Mesh(upper, wool.sleeve)];
      this.group.add(...parts);
      return parts;
    });
    this.group.visible = false;
    this.group.traverse((part) => (part.frustumCulled = false));
    moving(this.group);
    parent.add(this.group);
  }

  // pose: see #held in Chopping.js, or null to put the arms away.
  show(pose, stance) {
    this.group.visible = Boolean(pose);
    if (!pose) return;
    const { at, to, hands } = pose;
    this.hands.forEach((parts, i) => {
      const [hand, lower, upper] = parts;
      const side = i ? 1 : -1;
      const shoulder = stance.foot.clone().addScaledVector(stance.right, SHOULDER.aside * side).setY(stance.eyes - SHOULDER.below);
      hand.position.copy(at).addScaledVector(to, hands[i]);
      const near = hand.position.distanceTo(shoulder) < REACH;
      for (const part of parts) part.visible = near;
      if (!near) return;
      const z = to.clone().negate();
      const back = shoulder.clone().sub(hand.position);
      const x = back.addScaledVector(z, -back.dot(z)).normalize().multiplyScalar(side);
      hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z));
      const wrist = WRIST.clone().setX(WRIST.x * side).applyQuaternion(hand.quaternion).add(hand.position);
      // Elbows hang when the hands are low, and point outwards when they are high.
      const out = stance.right.clone().multiplyScalar(side).setY(Math.min(0.1, (wrist.y - shoulder.y) * 1.2 - 0.5));
      const bend = elbow(shoulder, wrist, out);
      for (const [part, from, towards] of [[lower, wrist, bend], [upper, bend, shoulder]]) {
        part.position.copy(from);
        part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), towards.clone().sub(from).normalize());
      }
    });
  }
}
