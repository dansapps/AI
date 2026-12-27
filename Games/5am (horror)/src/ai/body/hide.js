// hide.js
// @version 0.11.0
// The mimic's skin. Colour, relief, wetness and shade are pictures made in Blender
// (art/mimic). The man has two sets of them, one as he comes to you and one as he
// ends up, and `uMelt` runs from the first to the second, 0 to 1: it moves the points
// of his head and hands to where they hang in the end, and the skin gives way in
// patches. `uBlink` shuts his eyes.
//
// The change is one body bursting out of the other. `uGrow` has one number per bone,
// from 0 (man) to 1 (true form). Each point of the monster knows where it sits under
// the man's coat, and moves from there to its own place. Coat and skin tear where the
// body under them has grown.

import * as THREE from 'three';

const GROW = (bones) => /* glsl */ `
uniform float uGrow[${bones}];
float grown() {
  return dot(skinWeight, vec4(uGrow[int(skinIndex.x)], uGrow[int(skinIndex.y)], uGrow[int(skinIndex.z)], uGrow[int(skinIndex.w)]));
}`;

// Not every part of him gives way at the same time.
const MELT = /* glsl */ `
attribute vec3 aMelt;
attribute vec3 aBlink;
attribute vec4 aMeltNormal;
attribute vec4 aMeltTangent;
uniform float uMelt;
uniform float uBlink;
varying vec3 vRest;
float melting() {
  float late = 0.5 + 0.5 * sin(position.x * 31.0 + position.y * 17.0 + position.z * 11.0);
  float t = clamp(uMelt * 1.3 - 0.3 * late, 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uSurface; // shade, roughness, bark
uniform sampler2D uBark;
uniform vec3 uBeamPosition;
uniform vec3 uBeamDirection;
uniform vec3 uBeamColor;
uniform float uBeamCos;
uniform float uEyeshine;
uniform float uGlint;
uniform float uDusk;
uniform vec3 uLampAt; // the little light on the strap of his rucksack
uniform vec3 uLampGlow;
varying vec3 vKind; // an eye; skin that melts; a string of it
varying float vGrow;
vec3 mimicSurface;`;

const MELTED = /* glsl */ `
uniform sampler2D uMeltPaint;
uniform sampler2D uMeltNormal;
uniform sampler2D uMeltSurface;
uniform float uMelt;
varying vec3 vRest;
float melted;`;

// Photo laid on from three sides, so nothing stretches and there are no seams.
const BARK = /* glsl */ `
uniform sampler2D uBarkNormal;
uniform float uEmber;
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

const MONSTER = {
  colour: /* glsl */ `
        mimicSurface = texture2D(uSurface, vMapUv).rgb;
        vec3 grainSide = sides(vGrainNormal);
        vec3 photo = barkColour(vGrain * 1.05, grainSide);
        float barkShare = mimicSurface.b;
        diffuseColor.rgb *= mix(vec3(1.0), photo / vec3(0.074, 0.066, 0.052), barkShare * 0.55);
        if (vGrow < 0.03) discard; // still the man here
        // Fresh out of him it is raw and wet, and dries as it swells.
        float raw = 1.0 - smoothstep(0.55, 1.0, vGrow);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.75, 0.22, 0.16) + vec3(0.020, 0.002, 0.001), raw * 0.85);
        mimicSurface.g = mix(mimicSurface.g, 0.14, raw * 0.8);`,
  relief: /* glsl */ `#include <normal_fragment_maps>
        {
          vec3 lean = barkSlope(vGrain * 3.1 + 0.21, grainSide) * mix(0.10, 0.50, barkShare) * (1.0 - vKind.x);
          vec3 sx = dFdx(-vViewPosition);
          vec3 sy = dFdy(-vViewPosition);
          float hx = -dot(lean, dFdx(vGrain));
          float hy = -dot(lean, dFdy(vGrain));
          vec3 r1 = cross(sy, normal);
          vec3 r2 = cross(normal, sx);
          float det = dot(sx, r1) * faceDirection;
          vec3 bumped = abs(det) * normal - sign(det) * (hx * r1 + hy * r2);
          float size = length(bumped);
          // Where two parts meet, or from far off, neighbouring pixels are strangers and the slope means nothing.
          if (size > 1e-12) normal = normalize(mix(normal, bumped / size, smoothstep(0.35, 0.7, dot(bumped / size, normal))));
        }`,
  // Something is awake in there. It can be seen from far off, and it is the first thing seen.
  eyes: 'totalEmissiveRadiance += vec3(1.0, 0.80, 0.46) * (uEmber * pow(max(dot(normal, normalize(vViewPosition)), 0.0), 3.0));',
};

const MAN = {
  colour: /* glsl */ `
        float weave = dot(texture2D(uBark, vMapUv * 5.0).rgb, vec3(4.2));
        melted = vKind.y * smoothstep(-0.16, 0.16, uMelt * 1.32 - 0.16 - clamp(weave * 0.8, 0.0, 1.0));
        if (vKind.z > 0.5) {
          if (uMelt < 0.12) discard; // nothing hangs from him yet
          melted = 1.0;
        }
        mimicSurface = mix(texture2D(uSurface, vMapUv).rgb, texture2D(uMeltSurface, vMapUv).rgb, melted);
        diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(uMeltPaint, vMapUv).rgb, melted);
        // What runs off him runs down his coat.
        if (vKind.y < 0.5 && uMelt > 0.0) {
          float runs = texture2D(uBark, vec2(vRest.x * 2.3 + vRest.z * 1.1, vRest.y * 0.16), 3.5).g * 7.0;
          float reach = smoothstep(1.52 - uMelt * 0.75, 1.50, vRest.y) + smoothstep(0.50, 0.62, abs(vRest.x)) * 0.7;
          float stain = smoothstep(0.52, 0.74, runs * 0.75 + reach * uMelt * 0.55 - 0.18) * min(1.0, uMelt * 1.6) * step(0.55, vRest.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.060, 0.016, 0.010), stain * 0.80);
          mimicSurface.g = mix(mimicSurface.g, 0.16, stain);
        }
        // Before dark the coat is as yellow as the one on the hook.
        diffuseColor.rgb *= 1.0 + uDusk * smoothstep(0.02, 0.08, diffuseColor.r - diffuseColor.b) * (1.0 - vKind.y);
        // Torn open from inside, with a raw edge.
        if (vGrow > 0.0) {
          float hold = weave * 0.75 + 0.25 * mimicSurface.r;
          float open = smoothstep(0.02, 0.42, vGrow) * 1.25;
          if (hold < open) discard;
          float edge = 1.0 - smoothstep(0.0, 0.14, hold - open);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.007, 0.004), edge * 0.9);
          mimicSurface.g = mix(mimicSurface.g, 0.15, edge);
        }`,
  relief: /* glsl */ `
        {
          vec3 mapN = mix(texture2D(normalMap, vNormalMapUv).xyz, texture2D(uMeltNormal, vNormalMapUv).xyz, melted) * 2.0 - 1.0;
          mapN.xy *= normalScale;
          normal = normalize(tbn * mapN);
        }`,
  // A man's eyes are moist and catch what light there is. Only later do they throw a lamp back.
  eyes: 'totalEmissiveRadiance += diffuseColor.rgb * (uGlint * mimicSurface.r);',
};

export function createHide({ atmosphere, bark, barkNormal, bones, giant, pictures, config }) {
  const uniforms = {
    uSurface: { value: pictures.surface },
    uBark: { value: bark },
    uBarkNormal: { value: barkNormal },
    uBeamPosition: { value: new THREE.Vector3() },
    uBeamDirection: { value: new THREE.Vector3(0, 0, -1) },
    uBeamColor: { value: new THREE.Color(0, 0, 0) },
    uBeamCos: { value: 0.9 },
    uEyeshine: { value: giant ? config.eyeshine : 0 },
    uEmber: { value: giant ? config.ember : 0 },
    uGlint: { value: 0 },
    uDusk: { value: 0 },
    uLampAt: { value: new THREE.Vector3() },
    uLampGlow: { value: new THREE.Color(0, 0, 0) },
    uMelt: { value: 0 },
    uBlink: { value: 0 },
    uGrow: { value: new Float32Array(bones).fill(giant ? 1 : 0) },
    ...(giant ? {} : { uMeltPaint: { value: pictures.melted.paint }, uMeltNormal: { value: pictures.melted.normal }, uMeltSurface: { value: pictures.melted.surface } }),
  };
  const material = new THREE.MeshStandardMaterial({ name: giant ? 'mimic-true' : 'mimic-hiker', map: pictures.paint, normalMap: pictures.normal, metalness: 0, roughness: 1 });
  const own = giant ? MONSTER : MAN;

  atmosphere.apply(material, {
    uniforms,
    vertex: [
      ['#include <common>', `#include <common>
        attribute vec4 aKind;
        varying vec3 vKind;
        varying float vGrow;
        ${giant ? 'attribute vec3 aFold;\nattribute vec3 aGrain;\nattribute vec3 aGrainNormal;\nvarying vec3 vGrain;\nvarying vec3 vGrainNormal;' : MELT}`],
      ['#include <skinning_pars_vertex>', `#include <skinning_pars_vertex>\n${GROW(bones)}`],
      ...(giant ? [] : [['#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float melts = melting();
        objectNormal = normalize(mix(objectNormal, aMeltNormal.xyz, melts));
        #ifdef USE_TANGENT
          objectTangent = normalize(mix(objectTangent, aMeltTangent.xyz, melts));
        #endif`]]),
      ['#include <begin_vertex>', `#include <begin_vertex>
        vKind = aKind.xyz;
        vGrow = grown();
        ${giant ? 'vGrain = aGrain;\nvGrainNormal = aGrainNormal;\ntransformed = mix(aFold, transformed, vGrow);'
        : 'vRest = position;\ntransformed += aMelt * melts + aBlink * (uBlink * (1.0 - melts));'}`],
    ],
    fragment: [
      ['#include <common>', `#include <common>\n${FRAGMENT}\n${giant ? BARK : MELTED}`],
      ['#include <color_fragment>', own.colour],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = mimicSurface.g;'],
      ['#include <normal_fragment_maps>', own.relief],
      // Hollows get little light from the sky, and less from a lamp too.
      ['#include <aomap_fragment>', /* glsl */ `
        reflectedLight.indirectDiffuse *= mimicSurface.r;
        reflectedLight.indirectSpecular *= mimicSurface.r;
        reflectedLight.directDiffuse *= mix(1.0, mimicSurface.r, 0.7);
        reflectedLight.directSpecular *= mimicSurface.r;
        ${giant ? /* glsl */ `{
          // His light has dropped to the ground, and shows from below what stands there now.
          vec3 way = (viewMatrix * vec4(uLampAt - vNightWorld, 0.0)).xyz;
          float near = length(way);
          float facing = max(0.0, dot(normal, way / near) * 0.75 + 0.25);
          reflectedLight.directDiffuse += diffuseColor.rgb * uLampGlow * mimicSurface.r * (facing * 9.0 / (near * near + 1.6));
        }` : /* glsl */ `{
          // His own light falls on him from the chest, and a little comes back from everything round him.
          vec3 way = (viewMatrix * vec4(uLampAt - vNightWorld, 0.0)).xyz;
          float near = length(way);
          float facing = max(0.0, dot(normal, way / near) * 0.8 + 0.2);
          float round_ = 0.5 + 0.5 * dot(normal, normalize(vViewPosition));
          reflectedLight.directDiffuse += diffuseColor.rgb * uLampGlow * mimicSurface.r * (facing * 0.055 / (near * near + 0.045) + round_ * 0.20 * smoothstep(1.3, 0.1, near));
        }`}`],
      // An animal's eyes throw a flashlight's beam back to where it came from.
      ['#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        if (vKind.x > 0.5) {
          vec3 ray = vNightWorld - uBeamPosition;
          float far = length(ray);
          float inBeam = smoothstep(uBeamCos, mix(uBeamCos, 1.0, 0.45), dot(ray / far, uBeamDirection));
          float back = pow(max(dot(ray / far, normalize(vNightWorld - cameraPosition)), 0.0), 24.0);
          float facing = pow(max(dot(normal, normalize(vViewPosition)), 0.0), 2.0);
          totalEmissiveRadiance += uBeamColor * vec3(0.92, 1.0, 0.70) * (uEyeshine * inBeam * back * facing * smoothstep(1.2, 6.0, far) / pow(max(far, 2.5), 1.1));
          ${own.eyes}
        }`],
    ],
  });

  // The same shapes for the picture the flashlight's shadows are made from.
  const depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uGrow: uniforms.uGrow, uMelt: uniforms.uMelt, uBlink: uniforms.uBlink });
    shader.vertexShader = shader.vertexShader
      .replace('#include <skinning_pars_vertex>', `#include <skinning_pars_vertex>\n${giant ? `attribute vec3 aFold;\n${GROW(bones)}` : MELT}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${giant ? 'transformed = mix(aFold, transformed, grown());' : 'transformed += aMelt * melting();'}`);
  };
  depth.customProgramCacheKey = () => `mimic-depth-${giant}`;
  return { material, depth, uniforms };
}
