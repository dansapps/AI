// BreathFog.js
// @version 0.3.0
// Your breath, visible in the cold air: a small cloud each time you breathe
// out, larger when you are tired.

import * as THREE from 'three';
import { clamp, degrees, lerp } from '../core/math.js';

const PUFFS = 20;

const VERTEX = /* glsl */ `
attribute vec4 aPuff;
attribute vec3 aLook;
uniform vec3 uColour;
uniform vec3 uLampPosition;
uniform vec3 uLampDirection;
uniform vec3 uLampColour;
uniform vec2 uLampCone; // cosines of the outer edge and the bright middle
varying vec2 vAt;
varying vec2 vLook;
varying vec3 vLight;
void main() {
  vAt = position.xy;
  vec4 view = viewMatrix * vec4(aPuff.xyz, 1.0);
  // Thins out right in front of the eye instead of filling the screen.
  vLook = vec2(aLook.x * smoothstep(0.10, 0.42, -view.z), aLook.y);
  // Moonlight, and the flashlight when the cloud drifts into its beam.
  vec3 fromLamp = aPuff.xyz - uLampPosition;
  float d = length(fromLamp);
  vLight = uColour + uLampColour * smoothstep(uLampCone.x, uLampCone.y, dot(fromLamp / d, uLampDirection)) / (0.4 + d * d);
  float c = cos(aLook.z);
  float s = sin(aLook.z);
  view.xy += mat2(c, s, -s, c) * position.xy * aPuff.w;
  gl_Position = projectionMatrix * view;
}`;

const FRAGMENT = /* glsl */ `
varying vec2 vAt;
varying vec2 vLook;
varying vec3 vLight;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  float r = length(vAt);
  if (r > 1.0) discard;
  // Folded noise, so it tears into wisps instead of looking like a ball.
  vec2 p = vAt * 1.3 + vLook.y * 23.0;
  vec2 fold = vec2(noise(p + 3.1), noise(p + 9.7)) - 0.5;
  float wisps = noise(p * 1.5 + fold * 2.6) * 0.6 + noise(p * 3.4 + fold * 3.4) * 0.4;
  float middle = 1.0 - r * r;
  float body = middle * middle * smoothstep(0.30, 0.78, wisps + middle * 0.12);
  gl_FragColor = vec4(vLight, body * vLook.x);
}`;

export class BreathFog {
  #puffs = Array.from({ length: PUFFS }, () => ({ age: Infinity, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, alpha: 0, seed: 0, spin: 0 }));
  #next = 0;
  #breath = null;
  #mouth = null;
  #last = null;
  #speed = { x: 0, z: 0 };

  constructor(bus, scene, config) {
    this.config = config;
    const quad = new THREE.PlaneGeometry(2, 2);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.attributes.position);
    this.puffData = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.lookData = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aPuff', this.puffData);
    geometry.setAttribute('aLook', this.lookData);
    geometry.instanceCount = PUFFS;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uColour: { value: new THREE.Color(config.color) },
        uLampPosition: { value: new THREE.Vector3() },
        uLampDirection: { value: new THREE.Vector3(0, 0, -1) },
        uLampColour: { value: new THREE.Color(0) },
        uLampCone: { value: new THREE.Vector2(0.9, 1) },
      },
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    scene.add(this.mesh);

    bus.on('player:moved', (state) => (this.#mouth = state));
    bus.on('flashlight:beam', ({ position, direction, color, halfAngle }) => {
      const u = this.material.uniforms;
      u.uLampPosition.value.copy(position);
      u.uLampDirection.value.copy(direction);
      u.uLampColour.value.copy(color).multiplyScalar(config.lampShare);
      u.uLampCone.value.set(Math.cos(degrees(halfAngle * 0.75)), Math.cos(degrees(halfAngle * 0.15)));
    });
    bus.on('player:breath', ({ part, effort, seconds }) => {
      // A breath out comes as several small clouds over its first half.
      if (part === 'out') this.#breath = { effort, left: Math.round(lerp(3, 6, effort)), gap: (seconds * 0.5) / 6, wait: 0 };
    });
  }

  #puff(effort) {
    const { eye, yaw, pitch } = this.#mouth;
    const p = this.#puffs[this.#next];
    this.#next = (this.#next + 1) % PUFFS;
    const aim = pitch - 0.3; // out of the mouth and a little down
    const ahead = { x: -Math.sin(yaw) * Math.cos(aim), y: Math.sin(aim), z: -Math.cos(yaw) * Math.cos(aim) };
    const push = lerp(0.9, 1.9, effort) * lerp(0.8, 1.2, Math.random());
    const loose = () => (Math.random() - 0.5) * 0.36;
    Object.assign(p, {
      age: 0,
      life: lerp(1.1, 1.9, Math.random()) * lerp(0.8, 1.15, effort),
      x: eye.x + ahead.x * 0.14, y: eye.y - 0.1 + ahead.y * 0.05, z: eye.z + ahead.z * 0.14,
      vx: ahead.x * push + this.#speed.x * 0.9 + loose(), vy: ahead.y * push + loose() * 0.5, vz: ahead.z * push + this.#speed.z * 0.9 + loose(),
      size: lerp(0.17, 0.36, effort) * lerp(0.75, 1.25, Math.random()),
      alpha: lerp(this.config.alpha[0], this.config.alpha[1], effort) * lerp(0.7, 1, Math.random()),
      seed: Math.random(),
      spin: Math.random() * 6.28,
    });
  }

  update(dt) {
    if (!this.#mouth || !dt) return;
    const { eye } = this.#mouth;
    if (this.#last) this.#speed = { x: clamp((eye.x - this.#last.x) / dt, -6, 6), z: clamp((eye.z - this.#last.z) / dt, -6, 6) };
    this.#last = { x: eye.x, z: eye.z };

    const breath = this.#breath;
    if (breath && breath.left > 0 && (breath.wait -= dt) <= 0) {
      breath.left--;
      breath.wait = breath.gap;
      this.#puff(breath.effort);
    }

    const drag = Math.exp(-2.6 * dt);
    this.#puffs.forEach((p, i) => {
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        this.puffData.setW(i, 0);
        this.lookData.setX(i, 0);
        return;
      }
      p.vx *= drag;
      p.vz *= drag;
      p.vy = p.vy * drag + 0.12 * dt; // warm air rises
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.spin += dt * 0.25;
      this.puffData.setXYZW(i, p.x, p.y, p.z, p.size * (0.22 + 0.78 * Math.sqrt(t)));
      this.lookData.setXYZ(i, p.alpha * Math.min(1, t / 0.12) * (1 - t) ** 1.6, p.seed + t * 0.03, p.spin);
    });
    this.puffData.needsUpdate = this.lookData.needsUpdate = true;
  }
}
