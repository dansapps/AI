// handShapes.js
// @version 0.5.0
// Simple rounded shapes that both hands and what they hold are made of.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const lathe = (points, segments = 28) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments).rotateX(-Math.PI / 2);

export const tube = (points, radius, segments = 16) => {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const parts = [new THREE.TubeGeometry(curve, segments, radius, 9)];
  for (const end of [points[0], points.at(-1)]) parts.push(new THREE.SphereGeometry(radius, 10, 8).translate(...end));
  return mergeGeometries(parts);
};

export const ball = (at, size, turn = [0, 0, 0]) => new THREE.SphereGeometry(1, 16, 12)
  .applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));

// A slightly tapered round piece from one point to another.
export const limb = (from, to, startRadius, endRadius) => {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const along = b.clone().sub(a);
  return new THREE.CylinderGeometry(endRadius, startRadius, along.length(), 18, 4)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.clone().normalize()))
    .translate(...a.add(b).multiplyScalar(0.5).toArray());
};

export const join = (parts) => mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
