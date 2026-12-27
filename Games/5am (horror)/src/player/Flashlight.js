// Flashlight.js
// @version 0.9.0
// The flashlight in the player's hand: the switch, the narrow beam, where it
// points and how it shakes. There is no battery meter; the light itself tells
// you, by turning weak and orange, then flickering.

import * as THREE from 'three';
import { clamp, damp, degrees, lerp, smoothstep } from '../core/math.js';
import { Battery } from './Battery.js';
import { createFlashlightModel } from './FlashlightModel.js';

const MODEL_SCALE = 0.5; // drawn half size at half the distance, so it never pokes into a tree
const LIGHT_AT = new THREE.Vector3(0.2, -0.2, -0.2); // seen from the eye; inside the player's own radius
const GRABBED = { at: new THREE.Vector3(0.24, -0.2, 0.5), meets: 0.62 }; // the arm is pulled back, so the light takes in the whole face

// The pattern a cheap reflector throws: a bright middle, a faint ring, dim light round it.
function beamPattern({ core, spill }) {
  const size = 256;
  const data = new Uint16Array(size * size * 4);
  const half = THREE.DataUtils.toHalfFloat;
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i += 4) {
      const u = (x + 0.5) / size * 2 - 1;
      const v = (y + 0.5) / size * 2 - 1;
      const r = Math.hypot(u, v);
      const angle = Math.atan2(v, u);
      const uneven = 1 + 0.05 * Math.sin(angle * 3 + 1) + 0.04 * Math.sin(angle * 7 + r * 9);
      const middle = Math.exp(-((r / core) ** 2.3));
      const ring = 0.09 * Math.exp(-(((r - core * 1.42) / (core * 0.16)) ** 2));
      const around = spill * (1 - smoothstep(0.5, 1, r));
      const edge = 1 - smoothstep(0.93, 1, r);
      const light = (middle + ring) * uneven * edge + around;
      const warm = clamp(1 - middle * 1.4, 0, 1);
      data[i] = half(light);
      data[i + 1] = half(light * lerp(1, 0.92, warm));
      data[i + 2] = half(light * lerp(1, 0.78, warm));
      data[i + 3] = half(1);
    }
  }
  const map = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.HalfFloatType);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export class Flashlight {
  #yaw = 0;
  #pitch = 0;
  #yawSpeed = 0;
  #pitchSpeed = 0;
  #time = 0;
  #held = 0; // 0 lowered, 1 held up
  #player = null;
  #fear = 0; // 0 to 1, shakes the hand
  #swap = null; // { left, on } while new batteries go in
  #reading = false; // the beam is turned to the paper in the other hand
  #aside = 0; // how far it is turned to that paper, 0 to 1
  #hidden = false; // held low in a hiding place, where there is no room for it
  #busy = false; // tucked away while both hands are needed
  #lent = null; // the lamp its light belongs to meanwhile
  #grabbed = false;
  #at = LIGHT_AT.clone();
  #meets = Infinity; // metres ahead at which the beam crosses the middle of the view

  stowed = false; // still in a pocket; the switch brings it out
  #forward = new THREE.Vector3();
  #turn = new THREE.Quaternion();
  #euler = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor(bus, scene, camera, config) {
    this.bus = bus;
    this.camera = camera;
    this.config = config;
    this.battery = new Battery(config.battery);
    this.color = new THREE.Color(config.beam.color);
    this.weakColor = new THREE.Color(config.beam.weakColor);

    const { halfAngle, falloff, reach } = config.beam;
    const light = new THREE.SpotLight(config.beam.color, 0, reach, degrees(halfAngle), 0.12, falloff);
    light.map = beamPattern(config.beam);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.camera.near = 0.25;
    light.shadow.bias = -0.001;
    light.shadow.normalBias = 0.035;
    light.shadow.radius = 1.6;
    // The light always exists, even when off. Adding one later would make every
    // material rebuild, and the game would freeze for a moment at the first click.
    light.shadow.autoUpdate = false;
    light.shadow.needsUpdate = true;
    this.light = light;

    this.model = createFlashlightModel();
    this.model.group.scale.setScalar(MODEL_SCALE);
    scene.add(light, light.target, this.model.group);

    this.beam = { on: false, brightness: 0, battery: 1, position: light.position, direction: this.#forward, halfAngle, reach, color: new THREE.Color() };
    bus.on('player:moved', (state) => (this.#player = state));
    bus.on('tension:level', ({ level }) => (this.#fear = level));
    bus.on('input:action', ({ action }) => action === 'flashlight' && this.#switch());
    bus.on('flashlight:swap', ({ seconds }) => {
      this.#swap = { left: seconds, on: this.battery.on || this.battery.empty };
      this.battery.on = false;
    });
    bus.on('note:opened', () => (this.#reading = true));
    bus.on('note:closed', () => (this.#reading = false));
    bus.on('player:hidden', ({ hidden }) => (this.#hidden = hidden));
    bus.on('hands:busy', ({ busy }) => (this.#busy = busy));
    bus.on('flashlight:lend', ({ lamp }) => this.#lend(lamp));
    bus.on('mimic:caught', () => this.#clutch());
  }

  // The hand clenches in the grab, and the light shows what has you.
  #clutch() {
    this.#swap = null;
    this.#grabbed = true;
    this.battery.jolt();
    this.bus.emit('flashlight:switched', { on: true, reason: 'switch' });
  }

  // There is one spotlight in the game, because each costs time on every leaf.
  // While something else shines, such as the headlights of the truck, it has it.
  #lend(lamp) {
    const { light, config } = this;
    if (Boolean(lamp) !== Boolean(this.#lent)) {
      const shape = lamp?.shape ?? config.beam;
      light.angle = degrees(shape.halfAngle);
      light.decay = shape.falloff;
      light.distance = shape.reach;
      this.pattern ??= light.map;
      light.map = lamp ? lamp.shape.map : this.pattern;
      this.beam.halfAngle = shape.halfAngle;
      this.beam.reach = shape.reach;
      if (lamp) this.battery.on = false;
    }
    this.#lent = lamp;
  }

  #shineFor({ position, direction, level, shape }) {
    const { light, beam } = this;
    light.position.copy(position);
    light.target.position.copy(position).addScaledVector(direction, 5);
    light.color.set(shape.color);
    light.intensity = shape.strength * level;
    light.shadow.autoUpdate = level > 0;
    this.#forward.copy(direction);
    beam.on = level > 0;
    beam.brightness = 0; // nothing of it falls on the hands
    beam.color.copy(light.color).multiplyScalar(light.intensity);
  }

  // Off, with the batteries it has.
  putOut() {
    if (this.battery.on) this.#switch();
  }

  // Off, whole and with fresh batteries, to start over.
  reset() {
    this.#lend(null);
    this.#swap = null;
    this.#grabbed = false;
    this.battery.renew(false);
  }

  #switch() {
    const { battery } = this;
    if (this.#swap || this.#busy || this.#lent) return; // it lies in pieces, or no hand is free
    this.stowed = false;
    const on = battery.toggle();
    this.bus.emit('flashlight:switched', { on, reason: battery.empty ? 'empty' : 'switch' });
  }

  update(dt) {
    const p = this.#player;
    if (!p) return;
    const { battery, config, light, model } = this;
    if (battery.update(dt)) this.bus.emit('flashlight:switched', { on: false, reason: 'died' });
    if (this.#swap && (this.#swap.left -= dt) <= 0) {
      battery.renew(this.#swap.on);
      this.#swap = null;
      this.bus.emit('flashlight:switched', { on: battery.on, reason: 'switch' });
    }
    this.#aside = damp(this.#aside, this.#reading && battery.on ? 1 : 0, 7, dt);
    this.#time += dt;
    this.#aim(dt, p);
    this.#hold(dt, p);

    // Weak light is orange light.
    const { strength } = config.beam;
    light.color.lerpColors(this.weakColor, this.color, smoothstep(0.1, 0.85, battery.light));
    light.intensity = battery.light * strength * (1 - 0.8 * this.#aside);
    light.shadow.autoUpdate = battery.light > 0;
    model.rim.material.color.copy(light.color).multiplyScalar(battery.light * 0.06);

    const { beam } = this;
    beam.on = battery.on;
    beam.brightness = battery.light;
    beam.battery = battery.level;
    beam.color.copy(light.color).multiplyScalar(light.intensity);
    if (this.#lent) this.#shineFor(this.#lent);
    this.bus.emit('flashlight:beam', beam);
  }

  // The beam follows the eyes on a loose spring, so it trails behind a quick
  // turn and swings past a little.
  #aim(dt, p) {
    const c = this.config.aim;
    if (this.#time <= dt) [this.#yaw, this.#pitch] = [p.yaw, p.pitch];
    const pieces = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / pieces;
    const most = degrees(c.maxLag);
    for (let i = 0; i < pieces; i++) {
      this.#yawSpeed += ((p.yaw - this.#yaw) * c.stiffness - this.#yawSpeed * c.damping) * h;
      this.#pitchSpeed += ((p.pitch - this.#pitch) * c.stiffness - this.#pitchSpeed * c.damping) * h;
      this.#yaw += this.#yawSpeed * h;
      this.#pitch += this.#pitchSpeed * h;
    }
    this.#yaw = clamp(this.#yaw, p.yaw - most, p.yaw + most);
    this.#pitch = clamp(this.#pitch, p.pitch - most, p.pitch + most);

    // Arm swing with each stride, and a tremble when out of breath or afraid.
    const running = smoothstep(2.2, 4.2, p.speed);
    const moving = clamp(p.speed / 1.9, 0, 1);
    const swing = lerp(c.walkSwing * moving, c.sprintSwing, running);
    const t = this.#time;
    const shake = lerp(c.tremble[0], c.tremble[1], p.effort ** 1.5) + c.fear * this.#fear ** 2;
    const step = p.stride * Math.PI;
    const yaw = Math.cos(step) * swing + (Math.sin(t * 46) * 0.5 + Math.sin(t * 61.3 + 1) * 0.3 + Math.sin(t * 79.1) * 0.2) * shake;
    const pitch = Math.cos(step * 2 - 0.6) * swing * 0.45 - running * c.sprintLower
      + (Math.sin(t * 51.7 + 2) * 0.5 + Math.sin(t * 67.9) * 0.3 + Math.sin(t * 83.3 + 4) * 0.2) * shake
      + (p.chest - 0.5) * p.effort * c.breath * 2;

    // Held low and to the right, so it leans in to meet the middle of the view.
    const soon = 1 - Math.exp(-9 * dt);
    this.#at.lerp(this.#grabbed ? GRABBED.at : LIGHT_AT, this.#grabbed ? soon : 1);
    this.#meets = this.#grabbed ? damp(Math.min(this.#meets, 3), GRABBED.meets, 9, dt) : c.convergeAt;
    const ahead = this.#meets + (this.#grabbed ? this.#at.z : 0);
    this.#euler.set(
      this.#pitch + degrees(pitch) - Math.atan(this.#at.y / ahead),
      this.#yaw + degrees(yaw) + Math.atan(this.#at.x / ahead),
      0,
    );
    this.#turn.setFromEuler(this.#euler);
    this.#forward.set(0, 0, -1).applyQuaternion(this.#turn);

    const { camera, light } = this;
    light.position.copy(this.#at).applyQuaternion(camera.quaternion).add(camera.position);
    light.target.position.copy(light.position).addScaledVector(this.#forward, 5);
  }

  #hold(dt, p) {
    const { camera, config, model } = this;
    const { side, down, ahead, loweredBy } = config.hand;
    this.#held = damp(this.#held, this.#swap || this.#hidden || this.#busy || this.#grabbed || this.stowed ? -1.6 : this.battery.on ? 1 : 0, 9, dt); // -1.6 is out of sight
    const lag = { x: this.#yaw - p.yaw, y: this.#pitch - p.pitch };
    const step = p.stride * Math.PI;
    const moving = clamp(p.speed / 1.9, 0, 1.8);
    model.group.position.set(
      side + Math.cos(step) * 0.007 * moving - lag.x * 0.22,
      -down - (1 - this.#held) * loweredBy - Math.abs(Math.sin(step)) * 0.008 * moving + lag.y * 0.16 + (p.chest - 0.5) * 0.012 * p.effort,
      -ahead + (1 - this.#held) * 0.03,
    ).multiplyScalar(MODEL_SCALE).applyQuaternion(camera.quaternion).add(camera.position);
    // Lowered, the flashlight hangs a little towards the ground.
    model.group.quaternion.copy(this.#turn);
    model.group.rotateX(-(1 - this.#held) * 0.35);
  }

  // For the test panel.
  setBattery(level) {
    this.battery.level = clamp(level, 0, 1);
  }
}
