// FogBeam.js
// @version 0.9.0
// Fog lit up by one spotlight. For every point on the screen it walks along the
// line of sight and adds up the light the fog sends back, so trees cut dark
// shafts into the beam. Drawn at half size and skipped while the light is off.

import * as THREE from 'three';

const FRAGMENT = /* glsl */ `
uniform highp sampler2D tDepth;
uniform highp sampler2DShadow tShadow;
uniform sampler2D tPattern;
uniform sampler2D uMistMap;
uniform mat4 uInverseProjection;
uniform mat4 uCameraWorld;
uniform mat4 uLightMatrix;
uniform vec3 uEye;
uniform vec3 uLightPosition;
uniform vec3 uLightDirection;
uniform vec3 uLightColor;
uniform float uConeCos;
uniform float uFalloff;
uniform float uReach;
uniform float uFogDensity;
uniform vec3 uMist; // density, height, level
uniform float uNightTime;
varying vec2 vUv;

const int STEPS = 18;

void main() {
  float z = texture2D(tDepth, vUv).r;
  vec4 view = uInverseProjection * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
  vec3 ray = (uCameraWorld * vec4(view.xyz / view.w, 1.0)).xyz - uEye;
  float reach = min(length(ray), uReach * 0.75);
  ray = normalize(ray);

  // A different start for each pixel turns visible slices into fine grain.
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(uNightTime * 7.0) * 61.0, vec2(0.06711056, 0.00583715))));
  vec3 sum = vec3(0.0);
  float before = 0.0;
  float clear = 1.0;
  for (int i = 0; i < STEPS; i++) {
    float share = (float(i) + 0.35 + jitter * 0.65) / float(STEPS);
    float t = reach * share * share; // closer together near the eye, where the light is strong
    float width = t - before;
    before = t;
    vec3 at = uEye + ray * t;
    vec3 fromLight = at - uLightPosition;
    float d = length(fromLight);

    float drift = texture2D(uMistMap, at.xz * 0.11 + vec2(at.y * 0.17 - uNightTime * 0.012, uNightTime * 0.018)).r;
    float mist = uMist.x * exp(-max(at.y - uMist.z, 0.0) / uMist.y) * 1.2;
    float fog = (uFogDensity * 0.55 + mist) * (0.35 + 1.3 * drift);
    clear *= exp(-fog * width * 0.6);

    if (dot(fromLight, uLightDirection) < d * uConeCos) continue;
    vec4 spot = uLightMatrix * vec4(at, 1.0);
    vec3 where = spot.xyz / spot.w;
    if (where.z > 1.0) continue;
    float lit = texture(tShadow, vec3(where.xy, where.z - 0.001));
    if (lit <= 0.0) continue;
    vec3 pattern = texture2D(tPattern, where.xy).rgb;
    // The first bit in front of the lens is left dark: it would hide the hand.
    float start = smoothstep(0.25, 1.0, d);
    sum += pattern * (lit * start * fog * clear * width / pow(max(d, 0.6), uFalloff));
  }
  gl_FragColor = vec4(sum * uLightColor, 1.0);
}`;

export class FogBeam {
  constructor(light, beam, atmosphere, { fogGlow }) {
    this.light = light;
    this.beam = beam;
    this.glow = fogGlow / (4 * Math.PI);
    this.target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
    const { uFogDensity, uMist, uMistMap, uNightTime } = atmosphere.uniforms;
    this.material = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: FRAGMENT,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uFogDensity, uMist, uMistMap, uNightTime,
        tDepth: { value: null },
        tShadow: { value: null },
        tPattern: { value: light.map },
        uInverseProjection: { value: new THREE.Matrix4() },
        uCameraWorld: { value: new THREE.Matrix4() },
        uLightMatrix: { value: light.shadow.matrix },
        uEye: { value: new THREE.Vector3() },
        uLightPosition: { value: light.position },
        uLightDirection: { value: beam.direction },
        uLightColor: { value: new THREE.Color() },
        uConeCos: { value: Math.cos(light.angle) },
        uFalloff: { value: light.decay },
        uReach: { value: light.distance },
      },
    });
  }

  // The renderer calls this after the scene and before the lens. Returns the
  // picture to add on top, or null when there is nothing to add.
  draw({ webgl, screen, scene, camera }) {
    const { light, beam, target } = this;
    if (light.intensity <= 0 || !light.shadow.map) return null;
    const width = Math.max(1, Math.round(scene.width / 2));
    const height = Math.max(1, Math.round(scene.height / 2));
    if (target.width !== width || target.height !== height) target.setSize(width, height);
    const u = this.material.uniforms;
    // The light may be lent to something else, see Flashlight.js.
    u.tPattern.value = light.map;
    u.uConeCos.value = Math.cos(light.angle);
    u.uFalloff.value = light.decay;
    u.uReach.value = light.distance;
    u.tDepth.value = scene.depthTexture;
    u.tShadow.value = light.shadow.map.depthTexture;
    u.uInverseProjection.value.copy(camera.projectionMatrixInverse);
    u.uCameraWorld.value.copy(camera.matrixWorld);
    u.uEye.value.copy(camera.position);
    u.uLightColor.value.copy(beam.color).multiplyScalar(this.glow);
    screen.draw(webgl, this.material, target);
    return target.texture;
  }
}
