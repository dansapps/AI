// Rig.js
// @version 0.10.0
// The mimic's skeleton. Both forms use the same bones; only the distances between
// them differ. At rest no bone is turned, so a pose is just a set of turns.
//
// Everything here is worked out in the creature's own space: feet at the origin,
// facing -z, right hand on +x. No drawing, so it can be tested alone.

import * as THREE from 'three';
import { clamp } from '../../core/math.js';

const X = new THREE.Vector3();
const Y = new THREE.Vector3();
const Z = new THREE.Vector3();
const M = new THREE.Matrix4();

// The turn that brings one direction, with a second to fix the roll, onto another.
function frame(out, along, side) {
  Y.copy(along).normalize();
  Z.copy(side).addScaledVector(Y, -side.dot(Y));
  if (Z.lengthSq() < 1e-8) Z.set(Y.y, Y.z, Y.x).addScaledVector(Y, -(Y.y * Y.x + Y.z * Y.y + Y.x * Y.z));
  Z.normalize();
  X.crossVectors(Y, Z);
  return out.setFromRotationMatrix(M.makeBasis(X, Y, Z));
}

export class Rig {
  #a = new THREE.Vector3();
  #b = new THREE.Vector3();
  #c = new THREE.Vector3();
  #mid = new THREE.Vector3();
  #q = new THREE.Quaternion();
  #r = new THREE.Quaternion();

  constructor({ bones }) {
    this.names = bones.map((b) => b.name);
    this.index = Object.fromEntries(this.names.map((name, i) => [name, i]));
    this.parent = bones.map((b) => b.parent);
    const offset = (form) => bones.map((b) => new THREE.Vector3(...b[form]).sub(b.parent < 0 ? new THREE.Vector3() : new THREE.Vector3(...bones[b.parent][form])));
    this.offsets = { hiker: offset('hiker'), true: offset('true') };
    this.trueRest = bones.map((b) => new THREE.Vector3(...b.true));
    this.hikerRest = bones.map((b) => new THREE.Vector3(...b.hiker));

    this.offset = this.offsets.hiker.map((v) => v.clone()); // from the parent joint, now
    this.turn = bones.map(() => new THREE.Quaternion()); // relative to the parent
    this.at = bones.map(() => new THREE.Vector3()); // joint, creature space
    this.facing = bones.map(() => new THREE.Quaternion()); // creature space
    this.grow = new Float32Array(bones.length); // 0 hiker, 1 true form, a little over while it swells
    this.reach = new Float32Array(bones.length); // the same, for how far each joint is from the one before
  }

  setGrowth() {
    this.offset.forEach((v, i) => v.lerpVectors(this.offsets.hiker[i], this.offsets.true[i], this.reach[i]));
  }

  // Works out one bone from its parent. Call from the hips outwards.
  place(i) {
    const p = this.parent[i];
    if (p < 0) {
      this.facing[i].copy(this.turn[i]);
      return;
    }
    this.at[i].copy(this.offset[i]).applyQuaternion(this.facing[p]).add(this.at[p]);
    this.facing[i].multiplyQuaternions(this.facing[p], this.turn[i]);
  }

  // Sets the turn of a bone so it faces this way in creature space.
  face(i, facing) {
    const p = this.parent[i];
    this.turn[i].copy(this.#q.copy(this.facing[p]).invert()).multiply(facing).normalize();
    this.place(i);
  }

  // Bends a limb of two bones so its end lands on `target`, with the joint in
  // between pushed towards `pole`. `restPole` is where that joint points at rest.
  // `share` blends with whatever pose the limb is already in.
  bend(upper, lower, end, target, pole, restPole, share = 1) {
    if (share <= 0) return;
    const root = this.at[upper];
    const a = this.offset[lower].length();
    const b = this.offset[end].length();
    const way = this.#a.subVectors(target, root);
    const far = clamp(way.length(), Math.abs(a - b) + 0.01, (a + b) * 0.998);
    way.normalize();
    const along = clamp((a * a + far * far - b * b) / (2 * a * far), -1, 1);
    const side = this.#b.copy(pole).addScaledVector(way, -pole.dot(way));
    if (side.lengthSq() < 1e-6) side.copy(restPole).addScaledVector(way, -restPole.dot(way));
    side.normalize();
    const middle = this.#mid.copy(root).addScaledVector(way, along * a).addScaledVector(side, Math.sqrt(1 - along * along) * a);
    const tip = this.#c.copy(root).addScaledVector(way, far);

    const turnTo = (i, rest, from, to) => {
      const now = frame(this.#q, to.clone().sub(from), side).clone();
      const then = frame(this.#r, rest, restPole).invert();
      const wanted = now.multiply(then);
      if (share < 1) wanted.copy(this.facing[i].clone().slerp(wanted, share));
      this.face(i, wanted);
    };
    turnTo(upper, this.offset[lower], root, middle);
    this.place(lower);
    turnTo(lower, this.offset[end], this.at[lower], share < 1 ? this.at[lower].clone().add(tip).sub(middle) : tip);
    this.place(end);
  }

  // Points a bone at `target`. `rest` is the way it points at rest, and `side`
  // and `restSide` fix its roll.
  aim(i, target, rest, side, restSide, share = 1) {
    const now = frame(this.#q, this.#a.subVectors(target, this.at[i]), side).clone();
    const wanted = now.multiply(frame(this.#r, rest, restSide).invert());
    this.face(i, share < 1 ? this.facing[i].clone().slerp(wanted, share) : wanted);
  }

  // Highest and lowest joints, for checks.
  span() {
    const ys = this.at.map((v) => v.y);
    return [Math.min(...ys), Math.max(...ys)];
  }
}
