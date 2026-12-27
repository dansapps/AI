// Canopy.js
// @version 0.9.0
// How much of the open sky reaches the ground: all of it in a clearing and on
// the road, a part along the trail and round a building, next to none between
// the trees. Seen from
// above, as a picture of the whole map. Atmosphere.js dims skylight and fog by
// it, so the trail is the one thing you can make out in the dark.

import { lerp, smoothstep } from '../core/math.js';

// Returns { data, size, across }: size x size numbers from 0 to 255, over a
// square `across` metres wide with the middle of the map in its middle.
export function measureCanopy(terrain, { canopy, clearings, road, ground }, pads = []) {
  const { trail, deep, from, to, size, edge } = canopy;
  const data = new Uint8Array(size * size);
  const across = ground.size;
  for (let j = 0, i = 0; j < size; j++) {
    for (let k = 0; k < size; k++, i++) {
      const x = ((k + 0.5) / size - 0.5) * across;
      const z = ((j + 0.5) / size - 0.5) * across;
      let away = terrain.distanceToRoad(x, z) - road.clear;
      for (const c of clearings) away = Math.min(away, Math.hypot(x - c.x, z - c.z) - c.radius);
      let beside = Infinity;
      for (const { frame, x0, x1, z0, z1 } of pads) {
        const at = frame.toLocal(x, z);
        beside = Math.min(beside, Math.hypot(Math.max(x0 - at.x, 0, at.x - x1), Math.max(z0 - at.z, 0, at.z - z1)));
      }
      const open = lerp(1, deep, smoothstep(-1, edge, away));
      const strip = lerp(trail, deep, smoothstep(from, to, Math.min(beside + from, terrain.distanceToTrail(x, z))));
      data[i] = 255 * Math.max(open, strip);
    }
  }
  return { data, size, across };
}

// The same for the long road out: a strip of sky along the middle of the road.
// road: a RoadLine. half: metres of forest on either side of it.
export function roadCanopy(road, { half }, { trail, deep, size, edge }) {
  const data = new Uint8Array(size * size);
  const across = (half + 10) * 2; // it bends
  const long = road.end - road.from;
  const at = { x: 0, z: road.from + long / 2 };
  for (let j = 0, i = 0; j < size; j++) {
    const z = at.z + ((j + 0.5) / size - 0.5) * long;
    for (let k = 0; k < size; k++, i++) {
      const x = ((k + 0.5) / size - 0.5) * across;
      data[i] = 255 * lerp(trail, deep, smoothstep(2.5, 2.5 + edge, Math.abs(x - road.x(z))));
    }
  }
  return { data, size, across, deep: long, at };
}
