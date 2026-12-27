// Moss.js
// @version 0.4.0
// Shader edit for weathered things outdoors, used with Atmosphere.apply().

// Darkens and greens whatever faces the sky, so wood and stone look weathered.
export const MOSS = [['#include <map_fragment>', `#include <map_fragment>
  {
    float upness = dot(normalize(vNormal), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    float blotch = texture2D(uMistMap, vNightWorld.xz * 0.31 + vNightWorld.y * 0.17).r;
    float moss = smoothstep(0.35, 0.95, upness * 0.75 + blotch * 0.85 - 0.12);
    float grain = dot(diffuseColor.rgb, vec3(0.333));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.066, 0.022) * (0.45 + grain * 6.0), moss * 0.85);
  }`]];
