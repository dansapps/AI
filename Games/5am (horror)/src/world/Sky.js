// Sky.js
// @version 0.9.0
// The sky: a moon behind thin cloud, faint stars, and a horizon that melts into
// the fog. In the evening the clouds still catch the sun, and there is no moon.

import * as THREE from 'three';
import { Atmosphere } from './Atmosphere.js';

export function createSky(atmosphere) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { ...atmosphere.uniforms, uMoonColor: { value: atmosphere.moonColor } },
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      ${Atmosphere.fogFunctions}
      uniform vec3 uMoonColor;
      uniform vec3 uSkyHigh;
      uniform vec3 uCloudLight;
      uniform float uStars;
      uniform float uMoonShow;
      varying vec3 vDirection;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      void main() {
        vec3 d = normalize(vDirection);
        vec2 flat2 = d.xz / max(d.y + 0.18, 0.05);
        float cloud = texture2D(uMistMap, flat2 * 0.09 + uNightTime * 0.0006).r
                    * 0.65 + texture2D(uMistMap, flat2 * 0.23 - uNightTime * 0.0009).r * 0.35;
        cloud = smoothstep(0.38, 0.72, cloud);

        vec3 colour = mix(nightFogColor(d) * mix(fogLight(cameraPosition + d * 100.0), 1.0, smoothstep(0.1, 0.5, d.y)), uSkyHigh, smoothstep(0.02, 0.55, d.y));

        vec3 cell = floor(d * 190.0);
        float star = step(0.9972, hash(cell)) * smoothstep(0.55, 0.1, length(fract(d * 190.0) - 0.5));
        colour += uStars * star * (1.0 - cloud) * vec3(0.30, 0.34, 0.42) * smoothstep(0.1, 0.4, d.y);

        float towards = dot(d, uMoonDirection);
        float disc = smoothstep(0.99973, 0.99980, towards);
        float halo = pow(max(towards, 0.0), 900.0) * 0.55 + pow(max(towards, 0.0), 60.0) * 0.10;
        float veil = mix(1.0, 0.28, cloud);
        colour += uMoonShow * uMoonColor * (disc * 1.9 * veil + halo * mix(0.7, 1.0, cloud));
        colour += uCloudLight * cloud * (0.4 + pow(max(towards, 0.0), 4.0));
        gl_FragColor = vec4(colour, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), material);
  sky.frustumCulled = false;
  sky.renderOrder = 10; // last, only where nothing else is
  return sky;
}
