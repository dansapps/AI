// hide.js
// @version 0.7.0
// The mimic's skin. Colour, relief, wetness and shade are pictures made in Blender
// (art/mimic). Up close the giant's bark also gets the photo the trees use, laid
// along every limb, so in the dark it looks like one more trunk.
//
// The change is one body bursting out of the other. `uGrow` has one number per bone,
// from 0 (hiker) to 1 (true form). Each point of the giant knows where it sits under
// the hiker's coat, and moves from there to its own place. The coat tears where the
// body under it has grown.

import * as THREE from 'three';

const GROW = (bones) => /* glsl */ `
uniform float uGrow[${bones}];
float grown() {
  return dot(skinWeight, vec4(uGrow[int(skinIndex.x)], uGrow[int(skinIndex.y)], uGrow[int(skinIndex.z)], uGrow[int(skinIndex.w)]));
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uSurface; // shade, roughness, bark
uniform sampler2D uBark;
uniform vec3 uBeamPosition;
uniform vec3 uBeamDirection;
uniform vec3 uBeamColor;
uniform float uBeamCos;
uniform float uEyeshine;
varying float vEye;
varying float vGrow;
vec3 mimicSurface;`;

// Photo laid on from three sides, so nothing stretches and there are no seams.
const BARK = /* glsl */ `
uniform sampler2D uBarkNormal;
varying vec3 vGrain;
varying vec3 vGrainNormal;
vec3 sides(vec3 n) {
  vec3 w = pow(abs(n) + 0.01, vec3(4.0)) * vec3(1.0, 0.8, 1.0);
  return w / (w.x + w.y + w.z);
}
vec3 barkColour(vec3 at, vec3 w) {
  return texture2D(uBark, at.zy).rgb * w.x + texture2D(uBark, at.xz).rgb * w.y + texture2D(uBark, at.xy + 0.37).rgb * w.z;
}
// Which way the surface leans, in the same space as "at".
vec3 barkSlope(vec3 at, vec3 w) {
  vec2 x = texture2D(uBarkNormal, at.zy).xy * 2.0 - 1.0;
  vec2 y = texture2D(uBarkNormal, at.xz).xy * 2.0 - 1.0;
  vec2 z = texture2D(uBarkNormal, at.xy + 0.37).xy * 2.0 - 1.0;
  return vec3(0.0, x.y, x.x) * w.x + vec3(y.x, 0.0, y.y) * w.y + vec3(z.x, z.y, 0.0) * w.z;
}`;

export function createHide({ atmosphere, bark, barkNormal, bones, giant, pictures, config }) {
  const uniforms = {
    uSurface: { value: pictures.surface },
    uBark: { value: bark },
    uBarkNormal: { value: barkNormal },
    uBeamPosition: { value: new THREE.Vector3() },
    uBeamDirection: { value: new THREE.Vector3(0, 0, -1) },
    uBeamColor: { value: new THREE.Color(0, 0, 0) },
    uBeamCos: { value: 0.9 },
    uEyeshine: { value: config.eyeshine },
    uGrow: { value: new Float32Array(bones).fill(giant ? 1 : 0) },
  };
  const material = new THREE.MeshStandardMaterial({ name: giant ? 'mimic-true' : 'mimic-hiker', map: pictures.paint, normalMap: pictures.normal, metalness: 0, roughness: 1 });

  atmosphere.apply(material, {
    uniforms,
    vertex: [
      ['#include <common>', `#include <common>
        attribute vec4 aEye;
        varying float vEye;
        varying float vGrow;
        ${giant ? 'attribute vec3 aFold;\nattribute vec3 aGrain;\nattribute vec3 aGrainNormal;\nvarying vec3 vGrain;\nvarying vec3 vGrainNormal;' : ''}`],
      ['#include <skinning_pars_vertex>', `#include <skinning_pars_vertex>\n${GROW(bones)}`],
      ['#include <begin_vertex>', `#include <begin_vertex>
        vEye = aEye.x;
        vGrow = grown();
        ${giant ? 'vGrain = aGrain;\nvGrainNormal = aGrainNormal;\ntransformed = mix(aFold, transformed, vGrow);' : ''}`],
    ],
    fragment: [
      ['#include <common>', `#include <common>\n${FRAGMENT}\n${giant ? BARK : ''}`],
      ['#include <color_fragment>', /* glsl */ `
        mimicSurface = texture2D(uSurface, vMapUv).rgb;
        ${giant ? /* glsl */ `
        vec3 grainSide = sides(vGrainNormal);
        vec3 coarseAt = vGrain * 1.05;
        vec3 photo = barkColour(coarseAt, grainSide);
        float barkShare = mimicSurface.b;
        diffuseColor.rgb *= mix(vec3(1.0), photo / vec3(0.074, 0.066, 0.052), barkShare * 0.55);
        mimicSurface.g = clamp(mimicSurface.g + (0.05 - dot(photo, vec3(0.33))) * 1.2 * barkShare, 0.08, 1.0);
        if (vGrow < 0.03) discard; // still the hiker here
        // Fresh out of the coat it is raw and wet, and hardens as it swells.
        float raw = 1.0 - smoothstep(0.55, 1.0, vGrow);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.75, 0.22, 0.16) + vec3(0.020, 0.002, 0.001), raw * 0.85);
        mimicSurface.g = mix(mimicSurface.g, 0.14, raw * 0.8);` : /* glsl */ `
        // Torn open from inside, with a raw edge.
        if (vGrow > 0.0) {
          float weave = dot(texture2D(uBark, vMapUv * 5.0).rgb, vec3(4.2)) * 0.75 + 0.25 * mimicSurface.r;
          float open = smoothstep(0.02, 0.42, vGrow) * 1.25;
          if (weave < open) discard;
          float edge = 1.0 - smoothstep(0.0, 0.14, weave - open);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.007, 0.004), edge * 0.9);
          mimicSurface.g = mix(mimicSurface.g, 0.15, edge);
        }`}`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = mimicSurface.g;'],
      ...(giant ? [['#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          vec3 lean = barkSlope(vGrain * 3.1 + 0.21, grainSide) * mix(0.12, 0.50, barkShare) * (1.0 - vEye);
          vec3 sx = dFdx(-vViewPosition);
          vec3 sy = dFdy(-vViewPosition);
          float hx = -dot(lean, dFdx(vGrain));
          float hy = -dot(lean, dFdy(vGrain));
          vec3 r1 = cross(sy, normal);
          vec3 r2 = cross(normal, sx);
          float det = dot(sx, r1) * faceDirection;
          vec3 bumped = abs(det) * normal - sign(det) * (hx * r1 + hy * r2);
          float size = length(bumped);
          if (size > 1e-12) normal = bumped / size;
        }`]] : []),
      // Hollows get little light from the sky, and less from a lamp too.
      ['#include <aomap_fragment>', /* glsl */ `
        reflectedLight.indirectDiffuse *= mimicSurface.r;
        reflectedLight.indirectSpecular *= mimicSurface.r;
        reflectedLight.directDiffuse *= mix(1.0, mimicSurface.r, 0.7);
        reflectedLight.directSpecular *= mimicSurface.r;`],
      // Eyes throw a flashlight's beam back to where it came from, like a deer's.
      ['#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        if (vEye > 0.5) {
          vec3 ray = vNightWorld - uBeamPosition;
          float far = length(ray);
          float inBeam = smoothstep(uBeamCos, mix(uBeamCos, 1.0, 0.45), dot(ray / far, uBeamDirection));
          float back = pow(max(dot(ray / far, normalize(vNightWorld - cameraPosition)), 0.0), 24.0);
          float facing = pow(max(dot(normal, normalize(vViewPosition)), 0.0), 2.0);
          totalEmissiveRadiance += uBeamColor * vec3(0.92, 1.0, 0.70) * (uEyeshine * inBeam * back * facing / pow(max(far, 2.5), 1.1));
        }`],
    ],
  });

  // The same growth for the picture the flashlight's shadows are made from.
  let depth = null;
  if (giant) {
    depth = new THREE.MeshDepthMaterial();
    depth.onBeforeCompile = (shader) => {
      shader.uniforms.uGrow = uniforms.uGrow;
      shader.vertexShader = shader.vertexShader
        .replace('#include <skinning_pars_vertex>', `#include <skinning_pars_vertex>\nattribute vec3 aFold;\n${GROW(bones)}`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = mix(aFold, transformed, grown());');
    };
    depth.customProgramCacheKey = () => 'mimic-depth';
  }
  return { material, depth, uniforms };
}
