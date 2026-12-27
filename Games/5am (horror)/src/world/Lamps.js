// Lamps.js
// @version 0.8.0
// Three oil lanterns: on the beam, on the desk and on the porch. Their light is
// worked out in Atmosphere.js; this makes them glow and flicker, and turns them
// down when "lamps:power" says so.

import * as THREE from 'three';
import { createRandom } from '../core/math.js';
import { Carpentry } from './Carpentry.js';
import { lantern } from './Furniture.js';

const WICK = 0.13; // metres from the foot of a lantern up to its flame
const BLACK = 0.012; // a lamp this low is out

export class Lamps {
  #time = 0;

  level = 1; // set by the story: 1 lit, 0 out
  power = 1; // set by the tricks of the forest

  constructor(bus, cabin, atmosphere, { color, flicker, list }, seed) {
    this.atmosphere = atmosphere;
    this.room = atmosphere.room;
    this.flicker = flicker;
    this.color = new THREE.Color(color);
    const kit = new Carpentry(createRandom(seed + 31), {});
    for (const { at, turn = 0, hook } of list) {
      kit.within({ at, turn }, () => {
        lantern(kit);
        if (hook) kit.log([0, 0.31, 0], [0, hook, 0], 0.004, { material: 'iron', ends: null, tint: [0.05, 0.048, 0.047], sides: 6 });
      });
    }
    cabin.group.add(kit.build(cabin.materials));

    // A small flame, and the glass around it catching its light.
    const flame = new THREE.MeshBasicMaterial({ name: 'lamp-flame', color: 0 });
    const halo = new THREE.MeshBasicMaterial({ name: 'lamp-glass', color: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const drop = new THREE.LatheGeometry([[0, 0], [0.0075, 0.007], [0.0085, 0.015], [0.005, 0.029], [0, 0.043]].map(([r, y]) => new THREE.Vector2(r, y)), 10);
    const globe = new THREE.LatheGeometry([[0.033, 0.081], [0.0485, 0.1], [0.0555, 0.135], [0.0475, 0.175], [0.0345, 0.199]].map(([r, y]) => new THREE.Vector2(r, y)), 20);
    for (const { at } of list) {
      for (const [shape, material, lift] of [[drop, flame, 0.1], [globe, halo, 0]]) {
        const mesh = new THREE.Mesh(shape, material);
        mesh.position.set(at[0], at[1] + lift, at[2]);
        cabin.group.add(mesh);
      }
    }
    this.flame = flame;
    this.halo = halo;

    const { uLamps, uPorchLamp } = atmosphere.uniforms;
    const inside = list.filter((lamp) => !lamp.outside);
    this.lights = list.map((lamp) => {
      const spot = lamp.outside ? uPorchLamp.value : uLamps.value[inside.indexOf(lamp)];
      const [x, y, z] = atmosphere.inRoom([lamp.at[0] + (lamp.shift?.[0] ?? 0), lamp.at[1] + WICK, lamp.at[2] + (lamp.shift?.[1] ?? 0)]);
      spot.set(x, y, z, 0);
      return { spot, strength: lamp.strength, phase: at(lamp) };
    });
    bus.on('lamps:power', ({ level }) => (this.power = level));
  }

  // How brightly they burn at the moment, 0 when they are out.
  get light() {
    const now = this.level * this.power;
    return now < BLACK ? 0 : now;
  }

  update(dt) {
    this.#time += dt;
    const { light, color, flicker } = this;
    // Near another building its room is the one the shaders know, and these are far off.
    const here = this.atmosphere.room === this.room;
    this.atmosphere.uniforms.uLampColor.value.copy(color).multiplyScalar(here ? light : 0);
    for (const { spot, strength, phase } of this.lights) {
      const t = this.#time + phase;
      spot.w = light && strength * (1 + flicker * (0.5 * Math.sin(t * 7.1) + 0.3 * Math.sin(t * 13.7 + 1) + 0.2 * Math.sin(t * 2.3)));
    }
    const glow = Math.min(1, light) ** 1.5;
    this.flame.color.setRGB(3.2, 1.9, 0.75).multiplyScalar(glow);
    this.halo.color.setRGB(0.3, 0.15, 0.05).multiplyScalar(glow);
  }
}

const at = ({ at: [x, y, z] }) => x * 3.1 + y * 5.7 + z * 9.3;
