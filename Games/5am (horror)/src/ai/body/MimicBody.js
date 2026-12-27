// MimicBody.js
// @version 0.11.0
// The mimic you see: a man in a yellow raincoat, the same man coming apart, what he
// turns into, and everything in between. It decides nothing. It listens to
// "mimic:moved" and shows a body doing that, and to "mimic:spoke" for his lips.
//
//   const body = new MimicBody(bus, scene, atmosphere, config);
//   await body.load();     before the game starts, so nothing freezes later
//   body.update(dt);       after whatever sends "mimic:moved"
//   body.eye, body.mouth   where it sees from and speaks from, in the world

import * as THREE from 'three';
import { loadBytes, loadTexture } from '../../core/assets.js';
import { moving } from '../../core/layers.js';
import { clamp, damp, degrees, lerp, smoothstep } from '../../core/math.js';
import { GroundShade } from './GroundShade.js';
import { createHide } from './hide.js';
import { readModel } from './model.js';
import { Motion } from './Motion.js';

const START = { active: false, position: new THREE.Vector3(), yaw: 0, speed: 0, stride: 0, form: 'hiker', unfold: 0, act: 'stand', lookAt: null, watched: false, melt: 0, still: false };
const SHAPES = 15; // of the mouth in a second, as tools/prepare_voices.py wrote them

export class MimicBody {
  #state = { ...START };
  #terrain = null;
  #openings = [];
  #shown = false;
  #melt = 0; // how far he has come apart, as it shows
  #blink = { next: 2, time: 9 };
  #says = null; // { mouth, time, pace } while he speaks

  // lines: what he can say, each with the shapes of its mouth
  constructor(bus, scene, atmosphere, config, lines = {}) {
    this.scene = scene;
    this.atmosphere = atmosphere;
    this.config = config;
    this.group = new THREE.Group();
    this.group.name = 'mimic';
    bus.on('mimic:moved', (state) => (this.#state = state));
    bus.on('world:ready', ({ terrain, cabin, places = [] }) => {
      this.#terrain = terrain;
      this.#openings = [cabin, ...places].flatMap((building) => building?.openings ?? []);
    });
    bus.on('flashlight:beam', (beam) => this.#lamp(beam));
    bus.on('mimic:spoke', ({ line, seconds }) => {
      const { mouth, seconds: usual } = lines[line] ?? {};
      this.#says = mouth ? { mouth, time: 0, pace: usual / seconds } : null;
    });
    bus.on('mimic:call', ({ line }) => line === null && (this.#says = null));
    bus.on('story:time', ({ night }) => this.hides && (this.hides.hiker.uniforms.uDusk.value = config.hiker.dusk * (1 - night)));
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
      ...['hiker', 'melt', 'true'].flatMap((form) => ['paint', 'normal', 'surface'].map((kind) => picture(form, kind))),
    ]);
    const pictures = { hiker: {}, melt: {}, true: {} };
    for (const [form, kind, texture] of painted) pictures[form][kind] = texture;
    pictures.hiker.melted = pictures.melt;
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
      mesh.customDepthMaterial = hide.depth;
      this.hides[form] = { ...hide, mesh };
      this.group.add(mesh);
    }
    this.lamp = this.#strapLight(rig);
    moving(this.group); // only the flashlight gives it a shadow; GroundShade stands in for the moon's
    this.shade = new GroundShade(this.scene, this.atmosphere, this.config.groundShade);
    this.scene.add(this.group);
    // The first picture, drawn before play starts, holds both bodies out of sight
    // under the ground. So neither has to be prepared at the moment it appears.
    this.#pose(0);
    this.group.position.set(0, -60, 0);
    for (const { mesh } of Object.values(this.hides)) mesh.visible = true;
    this.lamp.pool.visible = true;
    this.lamp.pool.position.set(0, -60, 0);
  }

  // The kind of light people clip to a strap: one can see him from afar, and who he is from near.
  #strapLight(rig) {
    const { at } = this.config.lamp;
    const chest = rig.index.chest;
    const glow = this.atmosphere.apply(new THREE.MeshStandardMaterial({ name: 'strap-light', color: '#1a1712', roughness: 0.5, emissive: '#ffd9a0' }));
    const shell = this.atmosphere.apply(new THREE.MeshStandardMaterial({ name: 'strap-light-shell', color: '#15171a', roughness: 0.6 }));
    const group = new THREE.Group();
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 14, 10).scale(1, 1, 0.55), glow);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.05, 0.016), shell);
    lens.position.z = -0.010;
    group.add(lens, body);
    group.position.set(...at).sub(rig.hikerRest[chest]);
    this.bones[chest].add(group);
    // The light it throws on the ground, once it lies there.
    const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
    const pen = canvas.getContext('2d');
    const round = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, light] of [[0, 1], [0.06, 0.55], [0.2, 0.2], [0.5, 0.05], [1, 0]]) round.addColorStop(at, `rgb(255 205 150 / ${light})`);
    pen.fillStyle = round;
    pen.fillRect(0, 0, 128, 128);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ name: 'strap-light-pool', map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    pool.visible = false;
    this.scene.add(pool);
    return { group, glow, pool, on: 0, time: 0, fell: null, lies: null };
  }

  // It burns steadily for a man and flickers as he comes apart. When he bursts out of his coat it
  // falls, lies there for a few seconds, lighting what has come out of him from below, and dies.
  #burn(dt, state) {
    const { lamp, config: { lamp: plan }, hides } = this;
    lamp.time += dt;
    const man = state.form === 'hiker';
    const going = smoothstep(0.12, 0.62, this.#melt);
    const flutter = 0.5 + 0.5 * Math.sin(lamp.time * 23) * Math.sin(lamp.time * 7.3);
    if (man) lamp.fell = null;
    else if (lamp.fell === null && state.unfold < 0.5) {
      lamp.fell = 0;
      const { x, z } = state.position;
      const [dx, dz] = state.lookAt ? [state.lookAt.x - x, state.lookAt.z - z] : [-Math.sin(state.yaw), -Math.cos(state.yaw)];
      const far = Math.hypot(dx, dz) || 1;
      lamp.lies = { x: x + (dx / far) * plan.falls + (dz / far) * 0.35, z: z + (dz / far) * plan.falls - (dx / far) * 0.35 };
      lamp.lies.y = (this.#terrain?.heightAt(lamp.lies.x, lamp.lies.z) ?? state.position.y) + 0.09;
    }
    const lying = lamp.fell !== null && (lamp.fell += dt) < plan.dies;
    const on = man ? 1 - going * flutter * 0.75 : lying ? (1 - 0.55 * flutter) * (1 - smoothstep(plan.dies * 0.6, plan.dies, lamp.fell)) : 0;
    lamp.on = damp(lamp.on, on, 14, dt);
    lamp.group.visible = man && state.unfold <= 0;
    lamp.glow.emissiveIntensity = lamp.on * plan.lens;
    const { uLampAt, uLampGlow } = hides.hiker.uniforms;
    if (man) {
      lamp.group.getWorldPosition(uLampAt.value);
      uLampAt.value.y += 0.02;
    } else if (lamp.lies) uLampAt.value.copy(lamp.lies);
    uLampGlow.value.set(plan.color).multiplyScalar(lamp.on * plan.strength);
    hides.true.uniforms.uLampAt.value.copy(uLampAt.value);
    hides.true.uniforms.uLampGlow.value.copy(uLampGlow.value);
    lamp.pool.visible = lying;
    if (lying) {
      lamp.pool.position.copy(uLampAt.value);
      lamp.pool.material.opacity = lamp.on * plan.pool;
    }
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
      this.lamp.pool.visible = false;
      this.#shown = false;
      return;
    }
    const { group, config } = this;
    const { melt = 0 } = state;
    // It creeps on by itself. Only when he comes back from somewhere else it has already happened.
    this.#melt = this.#shown ? this.#melt + clamp(melt - this.#melt, -dt * 2, dt * (state.meltPace ?? config.hiker.meltPace)) : melt;
    const { hiker, true: monster } = this.hides;
    hiker.uniforms.uMelt.value = this.#melt;
    hiker.uniforms.uBlink.value = this.#lids(dt);
    hiker.uniforms.uEyeshine.value = config.eyeshine * this.#melt;
    hiker.uniforms.uGlint.value = damp(hiker.uniforms.uGlint.value, state.lookAt ? config.glint : config.glint * 0.3, 1.6, dt);
    monster.uniforms.uEmber.value = config.ember * (0.86 + 0.14 * Math.sin((this.#blink.clock = (this.#blink.clock ?? 0) + dt) * 3.1));
    // Close to the end he is as still as a coat on a hook while you look. Not a finger moves.
    const here = group.position.distanceToSquared(state.position) < 1e-6 && Math.abs(group.rotation.y - state.yaw) < 1e-3;
    const frozen = this.#shown && here && state.still && state.watched && state.form === 'hiker' && state.unfold <= 0 && state.state !== 'talk';
    if (!frozen) this.#pose(dt);
    this.#burn(dt, state);
    this.#shown = true;
  }

  // He blinks like anybody, now and then twice. The further he has come apart, the less he remembers to.
  #lids(dt) {
    const blink = this.#blink;
    blink.time += dt;
    if ((blink.next -= dt * (1 - smoothstep(0.25, 0.7, this.#melt))) <= 0) {
      blink.time = 0;
      blink.next = Math.random() < 0.18 ? 0.32 : 1.8 + Math.random() * 3.6;
    }
    return smoothstep(0, 0.07, blink.time) * (1 - smoothstep(0.10, 0.24, blink.time));
  }

  // How far his mouth is open at this moment of the recording.
  #mouth(dt) {
    const says = this.#says;
    if (!says) return 0;
    const at = says.time * says.pace * SHAPES;
    says.time += dt;
    const shape = (i) => Number(says.mouth[i] ?? 0) / 9;
    if (at >= says.mouth.length) this.#says = null;
    return lerp(shape(Math.floor(at)), shape(Math.floor(at) + 1), at % 1);
  }

  #pose(dt) {
    const { motion, group, bones, hides } = this;
    const { rig } = motion;
    const state = this.#state;
    if (!this.#shown) motion.settle();
    motion.openings = this.#openings;
    motion.update(dt, { ...state, melt: this.#melt, voice: this.#mouth(dt) });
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
