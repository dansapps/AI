// LeftHand.js
// @version 0.12.0
// The player's other hand. It holds a note up to be read, shows what is in the
// pockets, or carries an armful of logs, so none of it needs a window on the screen.

import * as THREE from 'three';
import { createRandom, damp } from '../core/math.js';
import { Carpentry } from '../world/Carpentry.js';
import { TILES } from '../world/Cabin.js';
import { firewood } from '../world/Furniture.js';
import { Pieces } from '../world/Pieces.js';
import { batteries, brassKey, fuelCan, gateKey, truckBattery } from '../world/Props.js';
import { ball, join, limb, tube } from './handShapes.js';

const SCALE = 0.5; // drawn half size at half the distance, like the flashlight
const MOST = 4; // no more than this many of one thing fit on a hand

// Seen from the eye, in metres: where the open hand is and how it is turned.
const SHOWN = { at: [-0.066, -0.1, -0.3], turn: [0.74, -0.16, 0.05] };
// Logs in the crook of the arm: where each one lies, and how it is turned.
const ARMFUL = [
  { at: [-0.22, -0.335, -0.41], turn: [0.7, 0.16, 0.05] }, { at: [-0.17, -0.35, -0.61], turn: [-0.3, 0.02, 0.02] },
  { at: [-0.24, -0.245, -0.52], turn: [2.4, 0.26, 0.07] }, { at: [-0.15, -0.26, -0.7], turn: [0.5, -0.1, -0.03] },
  { at: [-0.21, -0.16, -0.61], turn: [-0.9, 0.12, 0.06] },
];
const CRADLE = { at: [0.03, -0.375, -0.56], turn: [0.25, -1.15, 0.1] };
// What is too big for the palm hangs beside it, at its real size.
const HEAVY = { truckBattery: { at: [-0.31, -0.46, -0.62], turn: [0.3, 0.5, 0.02] }, fuelCan: { at: [0.2, -0.63, -0.72], turn: [0.25, -0.45, -0.03] } };
const PAPER = { at: [0.004, 0.006, -0.243], turn: [-0.05, 0, 0.012] };

// Palm up, fingers along -z, thumb on the left. 0,0,0 is the middle of the palm.
function handShape() {
  const parts = [ball([0, -0.012, 0.004], [0.043, 0.016, 0.05]), ball([-0.028, -0.006, 0.026], [0.021, 0.018, 0.032], [0, 0.5, 0])];
  [[-0.03, 0.0086, 0.066], [-0.0105, 0.0092, 0.074], [0.0095, 0.009, 0.07], [0.0285, 0.0079, 0.056]].forEach(([x, radius, long], i) => {
    const out = x * 0.22;
    parts.push(tube([[x * 0.95, -0.01, -0.028], [x + out * 0.4, -0.0085, -0.048], [x + out * 0.8, -0.002, -0.048 - long * 0.42], [x + out, 0.0085, -0.048 - long * 0.74], [x + out * 0.8, 0.021, -0.046 - long * (0.94 - i * 0.01)]], radius, 18));
  });
  parts.push(tube([[-0.036, -0.004, 0.026], [-0.052, 0.006, 0.004], [-0.051, 0.0165, -0.022], [-0.038, 0.0215, -0.045]], 0.0102, 16)); // thumb
  parts.push(limb([0, -0.013, 0.04], [-0.016, -0.03, 0.115], 0.027, 0.03)); // wrist
  return join(parts);
}

// The same hand holding a sheet by its lower left corner, which is at 0,0,0. The
// sheet reaches up and to the right: thumb in front of it, fingers behind.
function gripShape() {
  const parts = [ball([-0.026, -0.05, -0.008], [0.034, 0.043, 0.024], [0, 0, 0.35]), ball([-0.012, -0.034, 0.007], [0.019, 0.03, 0.017], [0, 0, -0.25])];
  parts.push(tube([[-0.014, -0.038, 0.012], [-0.006, -0.012, 0.019], [0.006, 0.012, 0.016], [0.014, 0.033, 0.0125]], 0.0104, 18)); // thumb
  [[0.004, 0.0092, 0], [-0.015, 0.0095, 0.002], [-0.033, 0.009, 0.001], [-0.05, 0.0082, -0.003]].forEach(([y, radius, back]) => {
    parts.push(tube([[-0.036, y - 0.03, -0.02], [-0.043, y - 0.012, -0.029 - back], [-0.026, y + 0.004, -0.032 - back], [0.012, y + 0.016, -0.018]], radius, 18));
  });
  parts.push(limb([-0.03, -0.07, -0.008], [-0.062, -0.155, 0.02], 0.026, 0.03)); // wrist
  return join(parts);
}

// Light that is not worth a lamp of its own: what the eye makes of the dark this
// close, and the flashlight coming back off everything.
const NEAR_LIGHT = [['#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += diffuseColor.rgb * uNearLight * (0.45 + 0.55 * max(dot(normal, vec3(0.32, 0.55, 0.77)), 0.0));`]];

export class LeftHand {
  #mode = null; // "read", "show" or null
  #up = 0; // 0 out of sight, 1 held up
  #carried = 0;
  #load = 0; // 0 no logs in sight, 1 held in the arm
  #player = null;
  #beam = 0;

  constructor(bus, scene, camera, atmosphere) {
    this.camera = camera;
    this.light = { value: new THREE.Color(0) };
    const near = (name, options) => atmosphere.apply(new THREE.MeshStandardMaterial({ name: `held-${name}`, roughness: 0.95, ...options }), {
      uniforms: { uNearLight: this.light },
      fragment: [['varying vec3 vNightWorld;', 'varying vec3 vNightWorld;\nuniform vec3 uNearLight;'], ...NEAR_LIGHT],
    });
    const glove = near('glove', { color: '#5b4636' });
    const sleeve = near('sleeve', { color: '#3b4a42' });
    this.wool = { glove: near('work-glove', { color: '#3c2a1e' }), sleeve: near('work-sleeve', { color: '#212b26' }) }; // for AxeArms.js
    const hand = (shape, ...arm) => {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(shape, glove), new THREE.Mesh(limb(...arm), sleeve));
      return group;
    };
    // Wool, with the weave of the blanket on the couch, only finer.
    bus.on('world:ready', ({ cabin }) => {
      for (const [material, times, bumps] of [[glove, 0.7, 1.6], [sleeve, 2.2, 0.9], [this.wool.glove, 0.7, 1.6], [this.wool.sleeve, 3, 1.4]]) {
        material.normalMap = cabin.materials.plaid.normalMap.clone();
        material.normalMap.repeat.setScalar(times);
        material.normalScale.setScalar(bumps);
        material.needsUpdate = true;
      }
      this.logs = new Pieces(this.cradle, { materials: cabin.materials, tiles: TILES, most: ARMFUL.length, seed: 9, build: firewood });
      for (const part of this.logs.parts) Object.assign(part, { castShadow: false, receiveShadow: false });
    });
    this.open = hand(handShape(), [-0.012, -0.026, 0.1], [-0.07, -0.09, 0.32], 0.037, 0.055);
    this.grip = hand(gripShape(), [-0.056, -0.14, 0.014], [-0.12, -0.31, 0.09], 0.037, 0.052);

    // What lies on the palm. One model for each kind, copied as often as needed.
    const materials = { paint: near('paint', { vertexColors: true, roughness: 0.6 }), iron: near('iron', { vertexColors: true, metalness: 0.7, roughness: 0.5 }) };
    const model = (build) => {
      const kit = new Carpentry(createRandom(5), {});
      build(kit);
      return kit.build(materials);
    };
    this.palm = new THREE.Group();
    this.models = { batteries: Array.from({ length: MOST }, () => model(batteries)), brassKey: [model(brassKey)], gateKey: [model(gateKey)] };
    for (const object of Object.values(this.models).flat()) this.palm.add(object);
    this.open.add(this.palm);
    this.heavy = new THREE.Group();
    for (const [kind, build] of Object.entries({ truckBattery, fuelCan })) {
      const object = (this.models[kind] = [model(build)])[0];
      object.position.set(...HEAVY[kind].at);
      object.rotation.set(...HEAVY[kind].turn, 'YXZ');
      this.heavy.add(object);
    }

    this.paper = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 6, 8), near('paper', { map: new THREE.Texture(), side: THREE.DoubleSide, alphaTest: 0.5 }));
    bend(this.paper.geometry);
    this.cradle = new THREE.Group();
    const under = hand(handShape(), [-0.012, -0.026, 0.1], [-0.05, -0.05, 0.5], 0.037, 0.06);
    under.position.set(...CRADLE.at);
    under.rotation.set(...CRADLE.turn, 'YXZ');
    this.cradle.add(under);
    this.group = new THREE.Group();
    this.group.add(this.open, this.grip, this.paper, this.cradle, this.heavy);
    this.group.scale.setScalar(SCALE);
    this.group.traverse((part) => {
      part.frustumCulled = false; // always in front of the eye
      part.receiveShadow = false;
    });
    this.group.visible = false;
    scene.add(this.group);

    bus.on('player:moved', (state) => (this.#player = state));
    bus.on('flashlight:beam', ({ brightness }) => (this.#beam = brightness));
    bus.on('note:opened', ({ paper }) => {
      this.paper.material.map = paper.texture;
      this.paper.scale.set(paper.width, paper.height, 1);
      this.#mode = 'read';
    });
    bus.on('note:closed', () => (this.#mode = null));
    bus.on('wood:carried', ({ carried }) => this.#stackArm(carried));
    bus.on('inventory:shown', ({ shown, items }) => {
      if (this.#mode === 'read') return;
      this.#mode = shown ? 'show' : null;
      if (shown) this.#lay(items);
    });
  }

  #stackArm(count) {
    if (count) ARMFUL.forEach(({ at, turn }, i) => {
      if (i < count) this.logs.place(i, new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)));
      else this.logs.hide(i);
    });
    this.#carried = count;
  }

  // Lays the things out on the palm.
  #lay(items) {
    const { batteries: cells, brassKey: [key], gateKey: [gate] } = this.models;
    const count = Math.min(items.batteries ?? 0, MOST);
    cells.forEach((object, i) => {
      object.visible = i < count;
      object.position.set((i - (count - 1) / 2) * 0.043 * (count > 2 ? 0.6 : 1) + 0.004, 0.003, -0.034 + (i % 2) * 0.006);
      object.rotation.y = 0.14 * (i - (count - 1) / 2);
      object.scale.setScalar(count > 2 ? 0.36 : 0.6);
    });
    for (const kind of Object.keys(HEAVY)) this.models[kind][0].visible = Boolean(items[kind]);
    key.visible = Boolean(items.brassKey);
    key.position.set(0.004, 0.007, count ? 0.026 : -0.012);
    key.rotation.set(0.12, 1.15, 0);
    gate.visible = Boolean(items.gateKey);
    gate.position.set(-0.012, 0.009, count ? 0.036 : key.visible ? 0.022 : -0.01);
    gate.rotation.set(-Math.PI / 2 + 0.1, 0, 0.75);
  }

  update(dt) {
    const p = this.#player;
    if (!p) return;
    this.#up = damp(this.#up, this.#mode ? 1 : 0, this.#mode ? 9 : 12, dt);
    const loaded = this.#carried > 0 && !this.#mode;
    this.#load = damp(this.#load, loaded ? 1 : 0, loaded ? 8 : 12, dt);
    this.cradle.visible = this.#load > 0.01;
    this.group.visible = this.#up > 0.01 || this.cradle.visible;
    if (!this.group.visible) return;
    this.cradle.position.set(0, (this.#load - 1) * 0.42, 0);

    // It comes up from below and turns towards the eyes on the way.
    const low = 1 - this.#up;
    if (this.#mode) this.paper.visible = this.grip.visible = this.#mode === 'read';
    this.open.visible = !this.paper.visible && this.#up > 0.01;
    const { paper, grip, open } = this;
    this.heavy.visible = open.visible;
    this.heavy.position.set(0, -low * 0.45, 0);
    open.position.set(SHOWN.at[0] - low * 0.05, SHOWN.at[1] - low * 0.24, SHOWN.at[2] + low * 0.06);
    open.rotation.set(SHOWN.turn[0] - low * 0.7, SHOWN.turn[1], SHOWN.turn[2], 'YXZ');
    paper.position.set(PAPER.at[0] - low * 0.07, PAPER.at[1] - low * 0.38, PAPER.at[2]);
    paper.rotation.set(PAPER.turn[0] - low * 0.4, PAPER.turn[1], PAPER.turn[2] + low * 0.15);
    grip.position.set(-paper.scale.x / 2 + 0.006, -paper.scale.y / 2 + 0.018, 0.002).applyEuler(paper.rotation).add(paper.position);
    grip.rotation.copy(paper.rotation);

    // It sways with each step and breath.
    const step = p.stride * Math.PI;
    const moving = Math.min(1, p.speed / 1.9);
    const { camera, group } = this;
    group.position.set(Math.cos(step) * 0.005 * moving, -Math.abs(Math.sin(step)) * 0.006 * moving + (p.chest - 0.5) * (0.004 + 0.012 * p.effort), 0)
      .multiplyScalar(SCALE).applyQuaternion(camera.quaternion).add(camera.position);
    group.quaternion.copy(camera.quaternion);

    this.light.value.setRGB(1, 0.94, 0.86).multiplyScalar(this.paper.visible ? 0.12 + this.#beam * 0.42 : 0.05 + this.#beam * 0.3);
  }
}

// A sheet that has been folded and carried about is never flat.
function bend(sheet) {
  const p = sheet.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y] = [p.getX(i), p.getY(i)];
    p.setZ(i, 0.012 * Math.cos(x * 3.1) - 0.012 + 0.006 * Math.sin(y * 9 + 1) * (0.4 + Math.abs(y)));
  }
  sheet.computeVertexNormals();
}
