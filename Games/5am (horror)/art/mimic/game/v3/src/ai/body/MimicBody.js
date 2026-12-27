// MimicBody.js
// @version 0.7.0
// The mimic you see: the lost hiker in a yellow raincoat, the giant it unfolds
// into, and everything in between. It decides nothing. It listens to
// "mimic:moved" and shows a body doing that.
//
//   const body = new MimicBody(bus, scene, atmosphere, config);
//   await body.load();     before the game starts, so nothing freezes later
//   body.update(dt);       after whatever sends "mimic:moved"
//   body.eye, body.mouth   where it sees from and speaks from, in the world

import * as THREE from 'three';
import { loadBytes, loadTexture } from '../../core/assets.js';
import { moving } from '../../core/layers.js';
import { degrees } from '../../core/math.js';
import { GroundShade } from './GroundShade.js';
import { createHide } from './hide.js';
import { readModel } from './model.js';
import { Motion } from './Motion.js';

const START = { active: false, position: new THREE.Vector3(), yaw: 0, speed: 0, stride: 0, form: 'hiker', unfold: 0, act: 'stand', lookAt: null, watched: false };

export class MimicBody {
  #state = { ...START };
  #terrain = null;
  #openings = [];
  #shown = false;

  constructor(bus, scene, atmosphere, config) {
    this.scene = scene;
    this.atmosphere = atmosphere;
    this.config = config;
    this.group = new THREE.Group();
    this.group.name = 'mimic';
    bus.on('mimic:moved', (state) => (this.#state = state));
    bus.on('world:ready', ({ terrain, cabin }) => {
      this.#terrain = terrain;
      this.#openings = cabin?.openings ?? [];
    });
    bus.on('flashlight:beam', (beam) => this.#lamp(beam));
  }

  get eye() {
    return this.motion.eye;
  }

  get mouth() {
    return this.motion.mouth;
  }

  async load() {
    const picture = async (form, kind) => [form, kind, await loadTexture(`mimic-${form}-${kind}`, { srgb: kind === 'paint', repeat: false })];
    const [model, bark, barkNormal, ...painted] = await Promise.all([
      loadBytes('models/mimic.bin').then(readModel), loadTexture('bark-old'), loadTexture('bark-old-normal', { srgb: false }),
      ...['hiker', 'true'].flatMap((form) => ['paint', 'normal', 'surface'].map((kind) => picture(form, kind))),
    ]);
    const pictures = { hiker: {}, true: {} };
    for (const [form, kind, texture] of painted) pictures[form][kind] = texture;
    this.motion = new Motion(model, this.config, (x, z) => this.#terrain?.heightAt(x, z) ?? this.#state.position.y);

    // One set of bones moves both bodies.
    const { rig } = this.motion;
    this.bones = rig.names.map((name) => Object.assign(new THREE.Bone(), { name }));
    this.bones.forEach((bone, i) => (rig.parent[i] < 0 ? this.group : this.bones[rig.parent[i]]).add(bone));
    const toRest = (rest) => rest.map((v) => new THREE.Matrix4().makeTranslation(-v.x, -v.y, -v.z));
    this.hides = {};
    for (const [form, rest] of [['hiker', rig.hikerRest], ['true', rig.trueRest]]) {
      const hide = createHide({ atmosphere: this.atmosphere, bark, barkNormal, bones: rig.names.length, giant: form === 'true', pictures: pictures[form], config: this.config });
      const mesh = new THREE.SkinnedMesh(model[form], hide.material);
      mesh.name = `mimic-${form}`;
      mesh.bind(new THREE.Skeleton(this.bones, toRest(rest)), new THREE.Matrix4());
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      if (hide.depth) mesh.customDepthMaterial = hide.depth;
      this.hides[form] = { ...hide, mesh };
      this.group.add(mesh);
    }
    moving(this.group); // only the flashlight gives it a shadow; GroundShade stands in for the moon's
    this.shade = new GroundShade(this.scene, this.atmosphere, this.config.groundShade);
    this.scene.add(this.group);
    // The first picture, drawn before play starts, holds both bodies out of sight
    // under the ground. So neither has to be prepared at the moment it appears.
    this.#pose(0);
    this.group.position.set(0, -60, 0);
    for (const { mesh } of Object.values(this.hides)) mesh.visible = true;
  }

  #lamp({ position, direction, color, halfAngle }) {
    if (!this.hides) return;
    for (const { uniforms: u } of Object.values(this.hides)) {
      u.uBeamPosition.value.copy(position);
      u.uBeamDirection.value.copy(direction);
      u.uBeamColor.value.copy(color);
      u.uBeamCos.value = Math.cos(degrees(halfAngle));
    }
  }

  update(dt) {
    const state = this.#state;
    if (!this.motion) return;
    this.group.visible = this.shade.group.visible = state.active;
    if (!state.active) {
      this.#shown = false;
      return;
    }
    // Watched, the hiker is as still as a coat on a hook. Not a finger moves,
    // unless it is moved.
    const { group } = this;
    const here = group.position.distanceToSquared(state.position) < 1e-6 && Math.abs(group.rotation.y - state.yaw) < 1e-3;
    const frozen = this.#shown && here && state.watched && state.form === 'hiker' && state.unfold <= 0;
    if (!frozen) this.#pose(dt);
    this.#shown = true;
  }

  #pose(dt) {
    const { motion, group, bones, hides } = this;
    const { rig } = motion;
    const state = this.#state;
    if (!this.#shown) motion.settle();
    motion.openings = this.#openings;
    motion.update(dt, state);
    group.position.copy(state.position);
    group.rotation.y = motion.yaw;
    bones.forEach((bone, i) => {
      bone.position.copy(rig.parent[i] < 0 ? rig.at[i] : rig.offset[i]);
      bone.quaternion.copy(rig.turn[i]);
    });
    if (this.#terrain) this.shade.update(this.#terrain, state.position, motion.limbs.slice(0, 2), motion.unfold);
    // While it changes both are there: the giant swells inside the coat until it tears.
    for (const { uniforms } of Object.values(hides)) uniforms.uGrow.value.set(rig.grow);
    hides.hiker.mesh.visible = motion.unfold < 1;
    hides.true.mesh.visible = motion.unfold > 0;
  }
}
