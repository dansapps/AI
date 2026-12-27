// Atmosphere.js
// @version 0.9.0
// Night fog, low drifting mist, wind, and the dark inside the cabin. Every
// material goes through apply(), so the whole scene shares one night.

import * as THREE from 'three';
import { createNoise } from '../core/math.js';
import { skyDirection } from './Daylight.js';

const CANOPY_FUNCTIONS = /* glsl */ `
// The share of the sky that is open above a spot. The tops of the trees have it all.
float openSky(vec3 at) {
  return mix(texture2D(uCanopy, (at.xz - uCanopyAt) / uCanopyAcross + 0.5).r, 1.0, smoothstep(5.0, 15.0, at.y));
}

// How bright the fog is on the way to a spot: it only shines where light gets in.
float fogLight(vec3 world) {
  vec3 ray = world - cameraPosition;
  ray *= min(1.0, 24.0 / max(length(ray), 0.01));
  return 0.5 * (openSky(cameraPosition + ray * 0.4) + openSky(cameraPosition + ray * 0.9));
}`;

const FOG_FUNCTIONS = /* glsl */ `
uniform vec3 uFogColor;
uniform vec3 uFogMoon;
uniform vec3 uMoonDirection;
uniform float uFogDensity;
uniform vec3 uMist; // density, height, level
uniform sampler2D uMistMap;
uniform float uNightTime;

uniform sampler2D uCanopy; // see Canopy.js
uniform vec2 uCanopyAt; // its middle
uniform vec2 uCanopyAcross;

vec3 nightFogColor(vec3 direction) {
  float towards = max(dot(direction, uMoonDirection), 0.0);
  return uFogColor + uFogMoon * (0.30 * pow(towards, 2.5) + 0.70 * pow(towards, 14.0));
}

${CANOPY_FUNCTIONS}

float nightFogAmount(vec3 world) {
  vec3 ray = world - cameraPosition;
  float d = length(ray);
  float haze = uFogDensity * d;
  // Mist thins out with height, so it pools in the hollows.
  float h0 = (cameraPosition.y - uMist.z) / uMist.y;
  float h1 = (world.y - uMist.z) / uMist.y;
  float rise = h1 - h0;
  float depth = abs(rise) < 0.02 ? exp(-h0) : (exp(-h0) - exp(-h1)) / rise;
  float drift = texture2D(uMistMap, world.xz * 0.031 + uNightTime * vec2(0.0065, 0.0024)).r
              * texture2D(uMistMap, world.zx * 0.073 - uNightTime * vec2(0.0041, 0.0083)).r * 3.4;
  float mist = uMist.x * d * min(depth, 3.0) * drift;
  return 1.0 - exp(-(haze * haze + mist));
}`;

// Light from the open sky stops at the walls of the building the player is in or
// near; World.js says which that is. Indoors only a little comes
// in through each window and the open door, plus whatever the room itself throws
// back: firelight, or the flashlight on a wall. The lanterns are worked out here
// too, because they only matter close by, and a lamp of three.js costs time on
// every leaf in the forest.
const OPENINGS = 4;
const LAMPS = 2;
const ROOM_FUNCTIONS = /* glsl */ `
uniform mat4 uRoom; // from the world to the room, whose middle is 0,0,0
uniform vec3 uRoomHalf;
uniform vec4 uOpenings[${OPENINGS}]; // where each opening is, and how much light it lets in
uniform vec3 uInward[${OPENINGS}];
uniform float uRoomDark;
uniform vec3 uRoomGlow;
uniform vec4 uLamps[${LAMPS}]; // where each lantern in the room is, and how strong
uniform vec4 uPorchLamp; // the one outside
uniform vec3 uLampColor;
uniform vec4 uTail; // the tail lights of the truck: where, and how strong
uniform vec3 uTailTo; // the way they shine
uniform vec3 uTailColor;
varying float vOpen;
varying float vFogLight;

vec3 lanternLight(vec4 lamp, vec3 p, vec3 n) {
  vec3 to = lamp.xyz - p;
  float d2 = dot(to, to);
  float facing = max(dot(n, to) / sqrt(d2 + 0.0001), 0.0);
  return uLampColor * (lamp.w * (0.22 + 0.78 * facing) / (d2 + 0.06));
}

// The share of sky light that reaches a surface, and the room's own glow. Outdoors
// the trees decide, indoors the windows and the door.
float skyShare(vec3 world, vec3 normal, out vec3 glow) {
  glow = vec3(0.0);
  vec3 p = (uRoom * vec4(world, 1.0)).xyz;
  vec3 past = abs(p) - uRoomHalf;
  vec3 n = mat3(uRoom) * normal;
  if (max(past.x, max(past.y, past.z)) > 0.0) {
    vec3 away = uPorchLamp.xyz - p;
    float far = dot(away, away);
    if (uPorchLamp.w > 0.0 && far < 100.0) glow = lanternLight(uPorchLamp, p, n) * smoothstep(100.0, 30.0, far);
    if (uTail.w > 0.0) {
      vec3 back = uTail.xyz - world;
      float d2 = dot(back, back);
      vec3 dir = back / sqrt(d2 + 0.0001);
      glow += uTailColor * (uTail.w * (0.2 + 0.8 * max(dot(normal, dir), 0.0)) * smoothstep(-0.1, 0.6, -dot(dir, uTailTo)) / (d2 * 0.25 + 0.5));
    }
    return vOpen;
  }
  float sky = uRoomDark;
  for (int i = 0; i < ${OPENINGS}; i++) {
    vec3 to = uOpenings[i].xyz - p;
    float d2 = dot(to, to) + 0.05;
    vec3 dir = to / sqrt(d2);
    float leaves = max(-dot(dir, uInward[i]), 0.0);
    sky += uOpenings[i].w * leaves * (0.25 + 0.75 * max(dot(n, dir), 0.0)) / (3.14 * d2 + 1.0);
  }
  // Corners and the edges of the floor get less of the light going round.
  vec3 near = clamp(-past / 0.55, 0.0, 1.0);
  float open = 0.45 + 0.55 * min(near.x + near.y * near.z, 1.0) * min(near.z + near.x * near.y, 1.0);
  glow = uRoomGlow;
  for (int i = 0; i < ${LAMPS}; i++) glow += lanternLight(uLamps[i], p, n);
  glow *= open;
  return sky;
}`;

// The shadow of the door leaf, worked out per pixel instead of drawn. The shadow
// maps of the moon and the fire are far too slow to redraw while the door
// swings, so the leaf is not in them (see MOVING in Renderer.js).
const LEAF_FUNCTIONS = /* glsl */ `
uniform mat4 uLeaf; // from the world to the door leaf, whose middle is 0,0,0
uniform vec2 uLeafHalf;

// How much of a light gets past the leaf. "to" runs from the surface all the way
// to the light, in the camera's directions. The edge of the shadow softens by
// "spread" for each metre behind the leaf.
float pastLeaf(vec3 world, vec3 to, float spread) {
  vec3 p = (uLeaf * vec4(world, 1.0)).xyz;
  if (dot(p, p) > 260.0) return 1.0;
  vec3 d = mat3(uLeaf) * (vec4(to, 0.0) * viewMatrix).xyz;
  float t = -p.z / d.z;
  if (!(t > 0.0 && t < 1.0)) return 1.0;
  vec2 inside = uLeafHalf - abs(p.xy + d.xy * t);
  float soft = 0.004 + spread * t * length(d);
  return 1.0 - smoothstep(-soft, soft, min(inside.x, inside.y));
}`;

const LIGHTS = [
  ['getPointLightInfo( pointLight, geometryPosition, directLight );', 'directLight.color *= pastLeaf(vNightWorld, pointLight.position - geometryPosition, 0.07);'],
  ['getDirectionalLightInfo( directionalLight, directLight );', 'directLight.color *= pastLeaf(vNightWorld, directLight.direction * 60.0, 0.006);'],
].reduce((chunk, [find, add]) => {
  if (!chunk.includes(find)) throw new Error(`three.js changed its light loop: no "${find}"`);
  return chunk.replace(find, `${find}\n${add}`);
}, THREE.ShaderChunk.lights_fragment_begin);

export class Atmosphere {
  constructor({ seed, night }) {
    this.indoors = night.indoors;
    this.moonDirection = skyDirection(night.moon); // or where the sun went down, see Daylight.js
    this.moonColor = new THREE.Color(night.moon.color);
    this.uniforms = {
      uFogColor: { value: new THREE.Color(night.fog.color) },
      uFogMoon: { value: new THREE.Color(night.fog.moonGlow) },
      uMoonDirection: { value: this.moonDirection },
      uFogDensity: { value: night.fog.density },
      uMist: { value: new THREE.Vector3(night.mist.density, night.mist.height, night.mist.level) },
      uMistMap: { value: Atmosphere.#mistMap(seed) },
      uNightTime: { value: 0 },
      uWind: { value: 1 },
      uCanopy: { value: Atmosphere.#picture(new Uint8Array([255]), 1) }, // no trees until setCanopy()
      uCanopyAt: { value: new THREE.Vector2() },
      uCanopyAcross: { value: new THREE.Vector2(1, 1) },
      uRoom: { value: new THREE.Matrix4() },
      uRoomHalf: { value: new THREE.Vector3(-1, -1, -1) }, // no room until setRoom()
      uOpenings: { value: Array.from({ length: OPENINGS }, () => new THREE.Vector4()) },
      uInward: { value: Array.from({ length: OPENINGS }, () => new THREE.Vector3(0, 0, 1)) },
      uRoomDark: { value: night.indoors.dark },
      uRoomGlow: { value: new THREE.Color(0, 0, 0) },
      uLamps: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) },
      uPorchLamp: { value: new THREE.Vector4() },
      uLampColor: { value: new THREE.Color(0, 0, 0) },
      uTail: { value: new THREE.Vector4() },
      uTailTo: { value: new THREE.Vector3(0, 0, -1) },
      uTailColor: { value: new THREE.Color(1, 0.1, 0.05) },
      uSkyHigh: { value: new THREE.Color(0.0035, 0.0055, 0.0095) }, // straight up
      uCloudLight: { value: this.moonColor.clone().multiplyScalar(0.012) },
      uStars: { value: 1 },
      uMoonShow: { value: 1 },
      uLeaf: { value: new THREE.Matrix4().makeTranslation(0, -1e4, 0) }, // out of the way until setLeaf()
      uLeafHalf: { value: new THREE.Vector2() },
    };
  }

  static fogFunctions = FOG_FUNCTIONS;

  // Where the trees keep the sky out, from measureCanopy() or roadCanopy(). There
  // can be several, and the one for the place the player is in counts.
  setCanopy(canopy) {
    const { data, size, across, deep = across, at = { x: 0, z: 0 } } = canopy;
    canopy.picture ??= Atmosphere.#picture(data, size);
    this.uniforms.uCanopy.value = canopy.picture;
    this.uniforms.uCanopyAt.value.set(at.x, at.z);
    this.uniforms.uCanopyAcross.value.set(across, deep);
  }

  static #picture(data, size) {
    const map = new THREE.DataTexture(data, size, size, THREE.RedFormat);
    map.minFilter = map.magFilter = THREE.LinearFilter;
    map.unpackAlignment = 1;
    map.needsUpdate = true;
    return map;
  }

  // Marks out the one room the sky does not reach. half: half its length, its
  // whole height, and half its depth. openings: up to four [{ at, inward, area }].
  setRoom(room) {
    const { frame, floor, half, openings } = room;
    if (openings.length > OPENINGS) throw new Error(`A room can have ${OPENINGS} openings, not ${openings.length}`);
    const [x, height, z] = half;
    const u = this.uniforms;
    u.uRoom.value.makeRotationY(frame.angle).setPosition(frame.x, floor + height / 2, frame.z).invert();
    u.uRoomHalf.value.set(x, height / 2 + 0.02, z);
    this.room = room;
    u.uLeaf.value.makeTranslation(0, -1e4, 0);
    for (const spot of u.uOpenings.value) spot.set(0, 0, 0, 0);
    openings.forEach(({ at, inward, area }, i) => {
      u.uOpenings.value[i].set(at[0], at[1] - height / 2, at[2], area * this.indoors.windows);
      u.uInward.value[i].fromArray(inward);
    });
  }

  // A spot in the cabin's own metres, as the shader counts them: from the middle.
  inRoom([x, y, z]) {
    return [x, y - this.uniforms.uRoomHalf.value.y + 0.02, z];
  }

  // Where the door leaf is now, and how much of the doorway it leaves open.
  setLeaf({ leaf, width, height, thick, opening }, open) {
    leaf.updateWorldMatrix(true, false);
    const { uLeaf, uLeafHalf, uOpenings } = this.uniforms;
    uLeaf.value.makeTranslation(width / 2, height / 2, thick / 2).premultiply(leaf.matrixWorld).invert();
    uLeafHalf.value.set(width / 2, height / 2);
    uOpenings.value[opening].w = this.room.openings[opening].area * this.indoors.windows * open;
  }

  // Soft seamless blotches, scrolled in two layers to make the mist drift.
  static #mistMap(seed) {
    const size = 128;
    const noise = createNoise(seed + 9);
    const data = new Uint8Array(size * size);
    const loop = (x, y) => {
      const u = x / size;
      const v = y / size;
      const at = (i, j) => noise.fbm((u + i) * 5, (v + j) * 5, 4);
      return (at(0, 0) * (1 - u) + at(-1, 0) * u) * (1 - v) + (at(0, -1) * (1 - u) + at(-1, -1) * u) * v;
    };
    for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) data[i] = 255 * Math.min(1, Math.max(0, 0.5 + loop(x, y) * 1.1));
    const map = new THREE.DataTexture(data, size, size, THREE.RedFormat);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.generateMipmaps = true;
    map.needsUpdate = true;
    return map;
  }

  // options.sway      bends vertices by their aSway value
  // options.soft      leaves: light both faces alike and let some light through
  // options.fragment  extra shader edits, as [find, replace] pairs
  apply(material, { sway = false, soft = false, uniforms = {}, vertex = [], fragment = [] } = {}) {
    material.fog = false; // replaced by the fog below
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms, uniforms);
      const edit = (source, pairs) => pairs.reduce((text, [find, replace]) => {
        if (!text.includes(find)) throw new Error(`Shader edit found no "${find}"`);
        return text.replace(find, replace);
      }, source);

      const bend = `
        {
          #ifdef USE_INSTANCING
            vec2 where = instanceMatrix[3].xz;
          #else
            vec2 where = position.xz;
          #endif
          float gust = 0.55 + 0.45 * sin(uNightTime * 0.37 + where.x * 0.05 + where.y * 0.03);
          float a = sin(uNightTime * 1.15 + where.x * 0.7 + position.y * 0.35) + 0.45 * sin(uNightTime * 2.7 + where.y * 1.9 + position.x * 2.0);
          float b = cos(uNightTime * 0.93 + where.y * 0.8 + position.y * 0.30) + 0.45 * cos(uNightTime * 2.3 + where.x * 1.7 + position.z * 2.0);
          transformed.xz += vec2(a, b) * aSway * gust * uWind;
        }`;
      shader.vertexShader = edit(shader.vertexShader, [
        ['#include <common>', `#include <common>
          varying vec3 vNightWorld;
          uniform float uNightTime;
          uniform float uWind;
          varying float vOpen;
          varying float vFogLight;
          uniform sampler2D uCanopy;
          uniform vec2 uCanopyAt;
          uniform vec2 uCanopyAcross;
          ${CANOPY_FUNCTIONS}
          ${sway ? 'attribute float aSway;' : ''}`],
        ['#include <begin_vertex>', `#include <begin_vertex>\n${sway ? bend : ''}`],
        ['#include <fog_vertex>', `vNightWorld = cameraPosition + (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;
          vOpen = openSky(vNightWorld);
          vFogLight = fogLight(vNightWorld);`],
        ...vertex,
      ]);
      shader.fragmentShader = edit(shader.fragmentShader, [
        ['#include <common>', `#include <common>\nvarying vec3 vNightWorld;\n${FOG_FUNCTIONS}\n${ROOM_FUNCTIONS}\n${LEAF_FUNCTIONS}`],
        ['#include <lights_fragment_begin>', `${LIGHTS}
          {
            vec3 glow;
            float share = skyShare(vNightWorld, transformNormalByInverseViewMatrix(normal, viewMatrix), glow);
            irradiance = irradiance * share + glow;
            #if defined( RE_IndirectSpecular )
              radiance = radiance * share + glow * RECIPROCAL_PI;
            #endif
          }`],
        ['#include <fog_fragment>', `gl_FragColor.rgb = mix(gl_FragColor.rgb, nightFogColor(normalize(vNightWorld - cameraPosition)) * vFogLight, nightFogAmount(vNightWorld));`],
        ...(soft ? [['#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;\nfloat faceDirection = 1.0;']] : []),
        ...fragment,
      ]);
    };
    material.customProgramCacheKey = () => `night-${sway}-${soft}-${fragment.length}-${vertex.length}-${material.name}`;
    return material;
  }

  update(dt) {
    this.uniforms.uNightTime.value += dt;
  }
}
