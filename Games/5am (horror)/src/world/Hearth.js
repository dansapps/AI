// Hearth.js
// @version 0.7.0
// What is in the fireplace: ash, old charred logs, whatever has been laid on
// them, flames, and the light they throw into the room. `heat` runs from 0,
// cold, over embers to 1, a full fire. When it burns is up to Fire.js.

import * as THREE from 'three';
import { onlyStillThings } from '../core/layers.js';
import { clamp, createRandom, smoothstep } from '../core/math.js';
import { Carpentry } from './Carpentry.js';
import { HEARTH, TILES } from './Cabin.js';
import { Flames } from './Flames.js';
import { firewood } from './Furniture.js';
import { Pieces } from './Pieces.js';

// Glowing cracks that breathe slowly. Hotter low down and near the middle.
const GLOW = [['#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  {
    vec3 q = (uRoom * vec4(vNightWorld, 1.0)).xyz - uHeatAt;
    vec2 at = q.xz + q.y * vec2(0.63, -0.41);
    float slow = uNightTime * 0.006;
    float coarse = texture2D(uMistMap, at * 0.9 + slow).r;
    float fine = texture2D(uMistMap, at * 3.7 - slow * 2.0).r;
    float ash = coarse * 0.55 + fine * 0.45;
    float middle = exp(-dot(q * vec3(4.2, 9.0, 3.1), q * vec3(4.2, 9.0, 3.1)));
    float hot = smoothstep(0.62 - 0.2 * uHeat, 0.86, ash + middle * 0.42) * middle;
    hot *= 0.72 + 0.28 * sin(uNightTime * 1.3 + coarse * 23.0);
    totalEmissiveRadiance += mix(vec3(0.5, 0.018, 0.0), vec3(1.0, 0.24, 0.025), hot) * hot * uHeat * 7.0;
  }`]];

// Where logs lie on the fire dogs, from the middle of the hearth: towards the
// room, up, a turn, and a lean.
const LAID = [[-0.11, 0.075, 0.06, 0], [0.1, 0.075, -0.09, 0], [0.0, 0.165, 0.34, 0.03], [-0.07, 0.25, -0.3, 0.05], [0.06, 0.325, 0.16, -0.06]];
const FRESH = new THREE.Color(1, 1, 1);
const CHARRED = new THREE.Color(0.055, 0.045, 0.04);

export class Hearth {
  #time = 0;

  constructor(cabin, atmosphere, config, seed) {
    this.config = config;
    this.heat = config.embers;
    const { x, z, front } = HEARTH;
    const middle = new THREE.Vector3((x + front) / 2 - 0.02, 0.13, z);
    const height = atmosphere.uniforms.uRoomHalf.value.y;
    this.uniforms = { uHeat: { value: this.heat }, uHeatAt: { value: middle.clone().setY(middle.y - height + 0.02) } };

    const material = atmosphere.apply(new THREE.MeshStandardMaterial({ name: 'embers', vertexColors: true, roughness: 1 }), {
      uniforms: this.uniforms,
      fragment: [['varying vec3 vNightWorld;', 'varying vec3 vNightWorld;\nuniform float uHeat;\nuniform vec3 uHeatAt;'], ...GLOW],
    });
    const kit = new Carpentry(createRandom(seed + 23), { embers: 1 });
    kit.within({ at: middle.toArray() }, () => {
      kit.stones([0.44, 0.09, 0.72], [0, 0.0, 0], { material: 'embers', tint: [0.1, 0.095, 0.09], rough: 0.035, step: 0.035 });
      const char = { material: 'embers', ends: 'embers', tint: 0.018, endTint: 0.03, uneven: 0.09, sides: 10 };
      kit.log([-0.1, 0.09, -0.29], [-0.05, 0.085, 0.27], 0.052, char);
      kit.log([0.08, 0.08, -0.24], [0.05, 0.095, 0.3], 0.043, char);
      kit.log([-0.09, 0.17, 0.2], [0.1, 0.135, -0.17], 0.036, char);
    });
    // Iron dogs that hold the logs.
    for (const s of [-1, 1]) {
      kit.board('iron', [0.44, 0.022, 0.022], [middle.x, 0.19, z + s * 0.2], { tint: 0.03 });
      kit.log([front - 0.05, 0.1, z + s * 0.2], [front - 0.05, 0.36, z + s * 0.2], 0.013, { material: 'iron', ends: null, tint: 0.03, sides: 8, uneven: 0, bend: 0 });
      kit.turned('iron', [[0, 0.03], [0.018, 0.024], [0.024, 0], [0.018, -0.02], [0, -0.024]], [front - 0.05, 0.38, z + s * 0.2], { tint: 0.03, sides: 12 });
    }
    cabin.group.add(kit.build({ embers: material, iron: cabin.materials.iron }));

    this.middle = middle;
    this.logs = new Pieces(cabin.group, { materials: cabin.materials, tiles: TILES, most: LAID.length, seed: seed + 5, build: firewood });
    this.flames = new Flames(cabin.group, atmosphere.uniforms.uMistMap.value, { middle: [middle.x, 0.23, middle.z], wide: 0.26, deep: 0.17, high: 0.62 }, seed);
    this.position = { ...cabin.frame.toWorld(front, z), y: cabin.floor + 0.35 }; // for sounds
    this.target = { ...cabin.frame.toWorld(front - 0.1, z), y: cabin.floor + 0.42, halfX: 0.16, halfY: 0.42, halfZ: 0.5, angle: cabin.frame.angle }; // for whoever uses it

    const light = new THREE.PointLight(config.color, 0, config.reach, 0.8); // a wide source, so the light fades slowly
    light.position.set(front - 0.2, 0.36, z);
    light.castShadow = true;
    light.shadow.mapSize.set(512, 512);
    light.shadow.camera.near = 0.06;
    light.shadow.bias = -0.002;
    light.shadow.normalBias = 0.02;
    light.shadow.radius = 5;
    light.shadow.autoUpdate = false; // nothing in the room moves on its own
    light.shadow.needsUpdate = true;
    onlyStillThings(light);
    this.light = light;
    cabin.group.add(light);
    this.color = new THREE.Color(config.color);
    this.glow = new THREE.Color(0); // what the room throws back
  }

  most = LAID.length; // logs that fit on the fire
  match = 0; // a burning match held to the wood, 0 to 1

  // left: for each log on the fire, how much of it is still to burn, 1 to 0.
  show(left) {
    const turn = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const color = new THREE.Color();
    LAID.forEach(([ahead, up, yaw, lean], i) => {
      if (i >= left.length) return this.logs.hide(i);
      const burnt = 1 - left[i];
      turn.setFromEuler(euler.set(lean, Math.PI / 2 + yaw, 0));
      this.logs.place(i, this.middle.clone().add(new THREE.Vector3(ahead, up + 0.055 - burnt * 0.03, 0)), turn, 1 - 0.28 * burnt);
      this.logs.tint(i, color.lerpColors(FRESH, CHARRED, smoothstep(0, 0.35, burnt)));
    });
  }

  // Call when something that throws a shadow in the firelight was put elsewhere.
  redrawShadow() {
    this.light.shadow.needsUpdate = true;
  }

  update(dt) {
    this.#time += dt;
    const t = this.#time;
    const { strength, flicker, bounce, blaze } = this.config;
    // Embers swell and sink slowly; a real fire also jumps about.
    const slow = 0.5 * Math.sin(t * 0.9) + 0.3 * Math.sin(t * 2.3 + 1) + 0.2 * Math.sin(t * 5.1 + 2);
    const quick = 0.5 * Math.sin(t * 11.3) + 0.3 * Math.sin(t * 17.9 + 1) + 0.2 * Math.sin(t * 29.7);
    const lively = clamp((this.heat - 0.3) * 2, 0, 1);
    const level = this.heat * (1 + flicker * (slow * (1 - lively * 0.5) + quick * lively));
    this.uniforms.uHeat.value = Math.min(1, this.heat * 1.4);
    this.flames.power = smoothstep(this.config.embers + 0.04, 1, this.heat);
    this.flames.update(dt);
    // A match is a tiny flame, but right next to the stones.
    const lit = level + this.match * 0.05 * (1 + 0.3 * quick);
    this.light.intensity = strength * lit;
    this.glow.copy(this.color).multiplyScalar(bounce * lit * (1 + blaze * lively));
  }
}
