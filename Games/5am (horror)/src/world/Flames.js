// Flames.js
// @version 0.7.0
// Fire in the hearth: a few tongues of flame that turn to face you and are torn
// by drifting noise, and sparks that go up the chimney. `power` runs from 0, no
// flames at all, to 1.

import * as THREE from 'three';
import { createRandom } from '../core/math.js';

const VERTEX = /* glsl */ `
attribute vec4 aTongue; // how wide, how high, which one, how soon it dies down
uniform float uPower;
varying vec2 vAt;
varying float vWhich;
varying float vStrength;
void main() {
  vAt = position.xy;
  vWhich = aTongue.z;
  vStrength = smoothstep(aTongue.w, min(1.0, aTongue.w + 0.35), uPower);
  vec4 foot = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float high = aTongue.y * (0.35 + 0.65 * vStrength);
  foot.xyz += vec3(1.0, 0.0, 0.0) * position.x * aTongue.x * (0.6 + 0.4 * vStrength) + up * position.y * high;
  gl_Position = projectionMatrix * foot;
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uNoise;
uniform float uTime;
varying vec2 vAt;
varying float vWhich;
varying float vStrength;
void main() {
  if (vStrength <= 0.0) discard;
  float t = uTime * (0.9 + 0.13 * vWhich);
  float seed = vWhich * 0.37;
  vec2 p = vAt;
  float slow = texture2D(uNoise, vec2(p.x * 0.10 + seed, p.y * 0.22 - t * 0.42)).r - 0.5;
  float quick = texture2D(uNoise, vec2(p.x * 0.27 - seed, p.y * 0.55 - t * 0.95)).r - 0.5;
  float fine = texture2D(uNoise, vec2(p.x * 0.7 + seed * 2.0, p.y * 1.3 - t * 1.7)).r - 0.5;
  // It sways more the higher it gets, and tears off at the tip.
  float x = p.x + (slow * 2.3 + quick * 1.1) * p.y * (0.35 + p.y);
  float y = p.y + quick * 0.42 + fine * 0.2;
  float width = 0.62 * (1.0 - y * y) * (0.55 + 0.45 * smoothstep(0.0, 0.25, p.y));
  float body = smoothstep(width, width * 0.15, abs(x) + fine * 0.22);
  body *= smoothstep(0.0, 0.12, p.y) * smoothstep(1.0, 0.72, p.y) * smoothstep(1.0, 0.9, abs(p.x));
  body *= 0.75 + 0.5 * smoothstep(-0.25, 0.25, quick);
  float hot = body * (1.15 - p.y);
  vec3 colour = mix(vec3(0.95, 0.10, 0.006), vec3(1.0, 0.36, 0.05), smoothstep(0.08, 0.5, hot));
  colour = mix(colour, vec3(1.0, 0.68, 0.26), smoothstep(0.45, 1.0, hot));
  gl_FragColor = vec4(colour * body * vStrength * 1.45, 1.0);
}`;

const SPARK_VERTEX = /* glsl */ `
attribute vec4 aSpark; // where it starts, and when
uniform float uTime;
uniform float uPower;
uniform float uPixels;
varying float vHeat;
void main() {
  float life = fract(uTime * (0.35 + 0.2 * fract(aSpark.w * 7.3)) + aSpark.w);
  float turn = floor(uTime * (0.35 + 0.2 * fract(aSpark.w * 7.3)) + aSpark.w);
  float luck = fract(sin(turn * 12.99 + aSpark.w * 78.2) * 43758.5);
  vec3 at = aSpark.xyz + vec3(sin(uTime * 3.0 + aSpark.w * 40.0) * 0.03 * life, life * life * 0.75 + life * 0.15, cos(uTime * 2.3 + aSpark.w * 31.0) * 0.05 * life);
  vHeat = step(luck, uPower * 0.75) * (1.0 - life) * uPower;
  vec4 seen = modelViewMatrix * vec4(at, 1.0);
  gl_Position = projectionMatrix * seen;
  gl_PointSize = max(1.0, uPixels * 0.0045 / -seen.z);
}`;

const SPARK_FRAGMENT = /* glsl */ `
varying float vHeat;
void main() {
  if (vHeat <= 0.0) discard;
  gl_FragColor = vec4(vec3(1.0, 0.36, 0.07) * vHeat * 2.6, 1.0);
}`;

export class Flames {
  // middle: the hearth's, in its parent's metres. deep and wide: how far the wood reaches.
  constructor(parent, noise, { middle, wide, deep, high }, seed) {
    const random = createRandom(seed);
    this.uniforms = { uPower: { value: 0 }, uTime: { value: 0 }, uNoise: { value: noise }, uPixels: { value: 800 } };
    const shared = { uniforms: this.uniforms, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
    const sheet = new THREE.PlaneGeometry(2, 1, 1, 1).translate(0, 0.5, 0);
    // From the middle of the fire outwards: [along the logs, towards the room, height, width, when it dies down]
    const tongues = [
      [0.0, 0.05, 1.0, 0.27, 0.0], [-0.42, 0.25, 0.82, 0.22, 0.12], [0.4, 0.2, 0.86, 0.22, 0.2], [0.18, 0.75, 0.62, 0.2, 0.05],
      [-0.2, 0.7, 0.68, 0.2, 0.28], [-0.72, 0.1, 0.56, 0.17, 0.42], [0.74, 0.3, 0.55, 0.17, 0.36], [0.05, -0.6, 0.95, 0.26, 0.5],
    ];
    const flames = new THREE.InstancedMesh(sheet, new THREE.ShaderMaterial({ name: 'flames', vertexShader: VERTEX, fragmentShader: FRAGMENT, ...shared }), tongues.length);
    const each = new Float32Array(tongues.length * 4);
    const matrix = new THREE.Matrix4();
    tongues.forEach(([along, ahead, tall, broad, dies], i) => {
      flames.setMatrixAt(i, matrix.makeTranslation(middle[0] + ahead * deep, middle[1] - 0.03 + 0.04 * Math.abs(along), middle[2] + along * wide));
      each.set([broad, high * tall, i + 1, dies], i * 4);
    });
    sheet.setAttribute('aTongue', new THREE.InstancedBufferAttribute(each, 4));
    flames.frustumCulled = false;
    flames.renderOrder = 2;

    const count = 26;
    const starts = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) starts.set([middle[0] + random.range(-0.6, 0.6) * deep, middle[1] + 0.05, middle[2] + random.range(-0.8, 0.8) * wide, random.next()], i * 4);
    const points = new THREE.BufferGeometry();
    points.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    points.setAttribute('aSpark', new THREE.BufferAttribute(starts, 4));
    const sparks = new THREE.Points(points, new THREE.ShaderMaterial({ name: 'sparks', vertexShader: SPARK_VERTEX, fragmentShader: SPARK_FRAGMENT, ...shared }));
    sparks.frustumCulled = false;
    this.group = new THREE.Group();
    this.group.add(flames, sparks);
    parent.add(this.group);
  }

  set power(amount) {
    this.uniforms.uPower.value = amount;
    this.group.visible = amount > 0.004;
  }

  update(dt) {
    this.uniforms.uTime.value += dt;
  }
}
