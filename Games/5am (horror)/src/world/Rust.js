// Rust.js
// @version 0.9.0
// Painted steel that has stood outdoors for years. `rusty(cabinMaterials, atmosphere)`
// gives a material like the cabin's "paint", with rust eating through it in
// patches: most on what faces the sky and wherever the noise says so.

import * as THREE from 'three';

const RUST = [
  ['#include <map_fragment>', `#include <map_fragment>
  float rust;
  {
    vec3 w = vNightWorld;
    vec3 up = (vec4(normalize(vNormal), 0.0) * viewMatrix).xyz;
    // Laid on from above or from the side, whichever it faces, so it never smears.
    vec2 at = abs(up.y) > 0.6 ? w.xz : vec2(w.x + w.z, w.y);
    float large = texture2D(uMistMap, at * 0.17 + 0.3).r;
    float small = texture2D(uMistMap, at.yx * 0.71).r;
    float fine = texture2D(uMistMap, at * 3.1).r;
    rust = smoothstep(0.5, 0.68, large * 0.42 + small * 0.36 + fine * 0.24 + up.y * 0.05);
    vec3 brown = mix(vec3(0.052, 0.021, 0.01), vec3(0.15, 0.06, 0.021), fine * 0.6 + small * 0.4);
    diffuseColor.rgb = mix(diffuseColor.rgb * (0.7 + 0.5 * fine), brown, rust * 0.94);
  }`],
  ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.96, rust);'],
  ['#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * (1.0 - rust);'],
];

export function rusty({ stone }, atmosphere) {
  return atmosphere.apply(new THREE.MeshStandardMaterial({
    name: 'rusty', vertexColors: true, roughness: 0.62, metalness: 0.25, shadowSide: THREE.DoubleSide,
    normalMap: stone.normalMap, normalScale: new THREE.Vector2(0.22, 0.22), // pitted
  }), { fragment: RUST });
}
