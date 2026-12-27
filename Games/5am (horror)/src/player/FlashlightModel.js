// FlashlightModel.js
// @version 0.7.0
// What you see of yourself: a gloved right hand holding a metal flashlight.
// Built from simple shapes. The origin is the middle of the grip and the
// flashlight points along -z. The same glove holds the axe, see AxeArms.js.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { degrees } from '../core/math.js';
import { ball, join, lathe, limb, tube } from './handShapes.js';

const BARREL = 0.0165;

export function gloveGeometry() {
  const parts = [];
  // Four fingers from the knuckles on the right, under the barrel, up the left side.
  [[0.034, 0.0090], [0.0130, 0.0095], [-0.0085, 0.0093], [-0.029, 0.0083]].forEach(([ahead, radius], i) => {
    const reach = BARREL + radius;
    const at = (angle, away) => [Math.cos(degrees(angle)) * (reach + away), Math.sin(degrees(angle)) * (reach + away), -ahead - Math.sin(degrees(angle)) * 0.002 * i];
    parts.push(tube([at(12, 0.013), at(-28, 0.012), at(-62, 0.005), at(-100, 0), at(-145, 0), at(-186, 0), at(-204 + i * 5, 0.0005)], radius, 20));
  });
  parts.push(ball([BARREL + 0.017, 0.005, 0], [0.0165, 0.0285, 0.045], [0, 0.06, -0.12])); // back of the hand
  parts.push(ball([BARREL + 0.012, 0.012, 0.034], [0.018, 0.024, 0.03])); // base of the thumb
  parts.push(tube([[BARREL + 0.010, 0.021, 0.034], [BARREL - 0.002, 0.0265, 0.008], [0.004, 0.0272, -0.018], [-0.001, 0.0262, -0.042]], 0.0098));
  parts.push(limb([BARREL + 0.012, 0.003, 0.026], [0.046, -0.028, 0.105], 0.0255, 0.029)); // wrist
  return join(parts);
}

export function createFlashlightModel() {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ name: 'flashlight-metal', color: '#23272b', metalness: 0.82, roughness: 0.38 });
  const glove = new THREE.MeshStandardMaterial({ name: 'glove', color: '#241d19', roughness: 0.95 });
  const sleeve = new THREE.MeshStandardMaterial({ name: 'sleeve', color: '#1f2a25', roughness: 1 });

  const rings = [];
  for (let y = -0.078; y < 0.055; y += 0.0052) rings.push([BARREL, y], [BARREL, y + 0.0036], [BARREL - 0.0009, y + 0.0041], [BARREL - 0.0009, y + 0.0048]);
  group.add(new THREE.Mesh(lathe([
    [0, -0.098], [0.0138, -0.098], [0.0168, -0.095], [0.0168, -0.083], [0.0155, -0.0805], ...rings,
    [0.0172, 0.058], [0.0172, 0.068], [0.0205, 0.078], [0.0262, 0.090], [0.0285, 0.094], [0.0285, 0.099], [0.0268, 0.1005],
    [0.0268, 0.106], [0.0285, 0.1075], [0.0285, 0.124], [0.0272, 0.127], [0.0245, 0.127], [0.0235, 0.120], [0, 0.118],
  ]), metal));
  group.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.0042, 0.006, 4, 10).rotateX(Math.PI / 2).translate(-0.002, BARREL + 0.001, -0.049), metal)); // switch
  group.add(new THREE.Mesh(gloveGeometry(), glove));
  const cuff = mergeGeometries([limb([0.0405, -0.0225, 0.09], [0.115, -0.105, 0.30], 0.036, 0.055), new THREE.TorusGeometry(0.0355, 0.0042, 8, 24)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0.0745, -0.0825, 0.21).normalize())).translate(0.0405, -0.0225, 0.09)]);
  group.add(new THREE.Mesh(cuff, sleeve));

  // A thin edge of glass that shows from behind whether the light is on.
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0282, 0.0015, 8, 48).translate(0, 0, -0.1262), new THREE.MeshBasicMaterial({ name: 'flashlight-rim', color: 0 }));
  group.add(rim);

  group.traverse((part) => {
    part.frustumCulled = false; // always in front of the eye
    if (part.isMesh && part !== rim) part.receiveShadow = true;
  });
  return { group, rim, materials: [metal, glove, sleeve] };
}
