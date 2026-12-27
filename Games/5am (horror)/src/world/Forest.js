// Forest.js
// @version 0.9.0
// Plants the forest: decides where every tree, fern, rock and log goes, draws
// them, and registers the solid ones with the colliders.

import * as THREE from 'three';
import { loadTexture } from '../core/assets.js';
import { createNoise, createRandom, degrees, smoothstep } from '../core/math.js';
import { MOSS } from './Moss.js';
import * as plants from './Plants.js';
import { Scatter } from './Scatter.js';

const GROUND_TILE = 2.4; // metres covered by one copy of the ground picture

async function makeMaterials(atmosphere, random) {
  const names = ['ground-litter', 'ground-trail', 'bark-pine', 'bark-old'];
  const cutouts = ['spruce-sprig', 'fern-frond', 'grass-dead'];
  const [colours, normals, clear] = await Promise.all([
    Promise.all(names.map((n) => loadTexture(n))),
    Promise.all(names.map((n) => loadTexture(`${n}-normal`, { srgb: false }))),
    Promise.all(cutouts.map((n) => loadTexture(n, { repeat: false, anisotropy: 4 }))),
  ]);
  const [litter, trail, barkPine, barkOld] = colours;
  const [litterN, trailN, barkPineN, barkOldN] = normals;
  const [sprig, frond, grass] = clear;
  for (const t of [litter, litterN]) t.repeat.setScalar(1 / GROUND_TILE);

  const solid = (options) => new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0, ...options });
  const cutout = ({ color, ...options }) => {
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: 0.4, alphaToCoverage: true, ...options });
    m.color.setRGB(...color); // above 1 is fine: it lifts a dark picture
    return m;
  };
  const bark = (map, normalMap, name, extra) => atmosphere.apply(solid({ name, map, normalMap, normalScale: new THREE.Vector2(1.5, 1.5) }), extra);

  const ground = atmosphere.apply(solid({ name: 'ground', map: litter, normalMap: litterN, normalScale: new THREE.Vector2(1.25, 1.25) }), {
    uniforms: { uTrailMap: { value: trail }, uTrailNormal: { value: trailN } },
    vertex: [
      ['varying vec3 vNightWorld;', 'varying vec3 vNightWorld;\nattribute float aTrail;\nvarying float vTrail;'],
      ['#include <uv_vertex>', '#include <uv_vertex>\nvTrail = aTrail;'],
    ],
    fragment: [
      ['varying vec3 vNightWorld;', 'varying vec3 vNightWorld;\nvarying float vTrail;\nuniform sampler2D uTrailMap;\nuniform sampler2D uTrailNormal;'],
      ['#include <map_fragment>', `
        // Two sizes of the same litter, blended in patches, so the tile never shows.
        vec2 fine = vMapUv;
        vec2 wide = vMapUv * 0.43 + vec2(0.37, 0.11);
        vec2 worn = vMapUv * 1.17;
        float patchy = smoothstep(0.42, 0.60, texture2D(uMistMap, vNightWorld.xz * 0.043).r);
        float ragged = texture2D(uMistMap, vNightWorld.xz * 0.61).r - 0.5;
        float trod = smoothstep(0.28, 0.72, vTrail + ragged * 0.8 * (1.0 - abs(vTrail * 2.0 - 1.0)));
        vec3 floorColour = mix(texture2D(map, fine).rgb, texture2D(map, wide).rgb, patchy);
        floorColour = mix(floorColour, texture2D(uTrailMap, worn).rgb, trod);
        floorColour *= 0.62 + 0.72 * texture2D(uMistMap, vNightWorld.zx * 0.019).r;
        diffuseColor.rgb *= floorColour;`],
      ['#include <normal_fragment_maps>', `
        vec3 mapN = mix(texture2D(normalMap, fine).xyz, texture2D(normalMap, wide).xyz, patchy);
        mapN = mix(mapN, texture2D(uTrailNormal, worn).xyz, trod) * 2.0 - 1.0;
        mapN.xy *= normalScale;
        normal = normalize(tbn * mapN);`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.74, trod);'],
    ],
  });

  const cutWood = plants.cutWoodTexture(random);
  return {
    ground,
    pineBark: bark(barkPine, barkPineN, 'pine-bark', { sway: true }),
    oldBark: bark(barkOld, barkOldN, 'old-bark', { sway: true }),
    mossyLog: bark(barkOld, barkOldN, 'mossy-log', { fragment: MOSS }),
    cutWood: atmosphere.apply(solid({ name: 'cut-wood', map: cutWood, roughness: 0.85 })),
    rock: atmosphere.apply(solid({ name: 'rock', map: trail, normalMap: trailN, color: '#b9bcc0', roughness: 0.86 }), { fragment: MOSS }),
    needles: atmosphere.apply(cutout({ name: 'needles', map: sprig, color: [0.62, 0.64, 0.66] }), { sway: true, soft: true }),
    fern: atmosphere.apply(cutout({ name: 'fern', map: frond, color: [1.9, 1.75, 1.6] }), { sway: true, soft: true }),
    grass: atmosphere.apply(cutout({ name: 'grass', map: grass, color: [1.7, 1.6, 1.5] }), { sway: true, soft: true }),
  };
}

// pads: ground kept clear for buildings, see Terrain.js. With `bare`, a list of
// { x0, x1, z0, z1 }, only those parts of a pad are, and plants grow on the rest.
export async function plantForest({ scene, terrain, colliders, atmosphere, config, pads = [] }) {
  const { forest, clearings, signs = [], bounds, trail, road, duckUnder, view } = config;
  const random = createRandom(config.seed);
  const noise = createNoise(config.seed + 3);
  const material = await makeMaterials(atmosphere, random);
  const scatter = new Scatter(scene, view);
  const outer = bounds.radius + 10;

  const ground = new THREE.Mesh(terrain.geometry(), material.ground);
  ground.receiveShadow = true;
  ground.renderOrder = 9; // after the plants, which hide much of it
  scene.add(ground);

  // ---------------------------------------------------------------- placing
  // Remembers what stands where, in 4 m squares.
  const register = () => {
    const taken = new Map();
    const square = (v) => Math.floor(v / 4);
    const claim = (x, z, r) => {
      const key = `${square(x)},${square(z)}`;
      if (!taken.has(key)) taken.set(key, []);
      const spot = { x, z, r };
      taken.get(key).push(spot);
      return spot;
    };
    const free = (x, z, r, except = null) => {
      for (let i = square(x) - 1; i <= square(x) + 1; i++) {
        for (let j = square(z) - 1; j <= square(z) + 1; j++) {
          for (const t of taken.get(`${i},${j}`) ?? []) if (t !== except && Math.hypot(t.x - x, t.z - z) < t.r + r) return false;
        }
      }
      return true;
    };
    return { claim, free };
  };
  const { claim, free } = register(); // big things
  const inClearing = (x, z, extra = 0) => clearings.some((c) => Math.hypot(x - c.x, z - c.z) < c.radius + extra)
    || signs.some((s) => Math.hypot(x - s.x, z - s.z) < 1.7 + extra)
    || terrain.distanceToRoad(x, z) < road.clear + extra;
  const onPad = (x, z, extra = 0) => pads.some((pad) => {
    const at = pad.frame.toLocal(x, z);
    return (pad.bare ?? [pad]).some(({ x0, x1, z0, z1 }) => at.x > x0 - extra && at.x < x1 + extra && at.z > z0 - extra && at.z < z1 + extra);
  });
  const anywhere = (radius) => {
    const a = random.range(0, Math.PI * 2);
    const r = radius * Math.sqrt(random.next());
    return { x: Math.cos(a) * r, z: Math.sin(a) * r };
  };
  const slopeNormal = (x, z, amount = 1) => {
    const s = terrain.slopeAt(x, z);
    return new THREE.Vector3(-s.x * amount, 1, -s.z * amount);
  };
  // Tries random spots until `count` pass the test, or it runs out of tries.
  const sow = (count, radius, accept) => {
    const spots = [];
    for (let tries = 0; spots.length < count && tries < count * 60; tries++) {
      const { x, z } = anywhere(radius);
      const spot = onPad(x, z) ? null : accept(x, z);
      if (spot) spots.push({ x, z, y: terrain.heightAt(x, z), turn: random.range(0, 6.28), ...spot });
    }
    return spots;
  };
  // Deals the spots out between a few different shapes.
  const share = (spots, variants) => variants.forEach((v, i) => v.use(spots.filter((_, k) => k % variants.length === i)));

  // ---------------------------------------------------------------- the leaning trunk
  // One end on the ground, the other caught in a pine: crouch to pass on the trail.
  const pines = Array.from({ length: 4 }, () => plants.pine(random));
  {
    const { x, z, angle, length, radius, clearance } = duckUnder;
    const a = degrees(angle);
    const along = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const middle = terrain.heightAt(x, z) + clearance + radius;
    const low = new THREE.Vector3(x, 0, z).addScaledVector(along, -length / 2);
    const high = new THREE.Vector3(x, 0, z).addScaledVector(along, length / 2);
    low.y = terrain.heightAt(low.x, low.z) + radius * 0.35;
    high.y = middle + (middle - low.y);
    const axis = high.clone().sub(low);
    const span = axis.length();
    const log = plants.fallenLog(random, { length: span, radius, limbs: 5 });
    const matrix = new THREE.Matrix4().compose(
      low.clone().add(high).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), axis.normalize()),
      new THREE.Vector3(1, 1, 1),
    );
    scatter.add([{ geometry: log.wood, material: material.mossyLog }, { geometry: log.ends, material: material.cutWood }], [{ x, z, matrix }]);
    const gap = (p) => p.y - radius - terrain.heightAt(p.x, p.z);
    colliders.addLog(low.x, low.z, high.x, high.z, radius, Math.max(0, gap(low)), gap(high));
    for (let t = 0; t <= 1; t += 0.2) claim(low.x + (high.x - low.x) * t, low.z + (high.z - low.z) * t, 0.8);

    const hold = high.clone().addScaledVector(along, -0.5);
    const side = new THREE.Vector3(-along.z, 0, along.x).multiplyScalar(radius + pines[0].radius * 0.95);
    const px = hold.x + side.x;
    const pz = hold.z + side.z;
    const tree = pines[0];
    scatter.add([{ geometry: tree.wood, material: material.pineBark }, { geometry: tree.needles, material: material.needles }], [{ x: px, z: pz, y: terrain.heightAt(px, pz), turn: 1 }]);
    colliders.addPost(px, pz, tree.radius);
    claim(px, pz, 1);
  }

  // ---------------------------------------------------------------- trees
  // Anything solid keeps `forest.gap` from the next solid thing, so the mimic's
  // true form always finds a way. What closes the view between the trunks is
  // brush: you and it can both push through that, but not see through it.
  const { gap } = forest;
  // Round a place you look down from (`overlook` on its pad, in metres), the trees
  // are low, or bare to above your eyes.
  const overlooked = (x, z) => pads.some(({ frame, overlook = 0 }) => Math.hypot(x - frame.x, z - frame.z) < overlook);
  const beyond = (x, z) => Math.hypot(x, z) > bounds.radius + 0.5; // nobody walks there
  const shapes = { pines: [], halfGrown: [], spruces: [], saplings: [], ferns: [], grass: [] }; // for the road out, NightRoad.js
  const pineSpots = [];
  const highest = pines.reduce((best, tree, i) => (tree.crown > pines[best].crown ? i : best), 0);
  const plantPine = (x, z, host = null) => {
    const kind = overlooked(x, z) ? highest : pineSpots.length % pines.length;
    const scale = random.range(...(kind === highest ? [1, 1.2] : [0.85, 1.18]));
    const radius = pines[kind].radius * scale;
    const room = radius + (beyond(x, z) ? 0.5 : gap / 2);
    if (onPad(x, z) || terrain.distanceToTrail(x, z) < forest.verge + radius || inClearing(x, z) || !free(x, z, room, host)) return null;
    pineSpots.push({ kind, x, z, y: terrain.heightAt(x, z), turn: random.range(0, 6.28), scale, tint: random.range(0.62, 1.05), normal: slopeNormal(x, z, 0.12) });
    return claim(x, z, room);
  };
  for (let tries = 0; pineSpots.length < forest.pines && tries < forest.pines * 60; tries++) {
    const { x, z } = anywhere(outer);
    const first = plantPine(x, z);
    if (!first || !random.chance(forest.twins)) continue;
    // Some grow in pairs, too close to pass between.
    const a = random.range(0, 6.28);
    const apart = random.range(0.6, 0.95);
    plantPine(x + Math.cos(a) * apart, z + Math.sin(a) * apart, first);
  }
  pines.forEach((tree, i) => {
    const spots = pineSpots.filter(({ kind }) => kind === i);
    const parts = [
      { geometry: tree.wood, far: tree.far.wood, material: i % 3 === 2 ? material.oldBark : material.pineBark },
      { geometry: tree.needles, far: tree.far.needles, material: material.needles },
    ];
    shapes.pines.push(parts);
    scatter.add(parts, spots);
    for (const s of spots) colliders.addPost(s.x, s.z, tree.radius * s.scale * 1.08);
  });

  const grow = (kind, tree, spots, { solid = true, brush = true } = {}) => {
    const parts = [
      { geometry: tree.wood, far: tree.far.wood, material: material.oldBark },
      { geometry: tree.needles, far: tree.far.needles, material: material.needles },
    ];
    shapes[kind].push(parts);
    scatter.add(parts, spots);
    for (const s of spots) {
      if (solid) colliders.addPost(s.x, s.z, tree.radius * s.scale);
      if (brush) colliders.addBrush(s.x, s.z, tree.brush * s.scale, s.y + tree.height * s.scale * 0.85);
    }
  };
  const snagSpots = sow(forest.snags, bounds.radius, (x, z) => {
    const room = 0.25 + gap / 2;
    if (terrain.distanceToTrail(x, z) < forest.verge + 0.2 || inClearing(x, z) || !free(x, z, room)) return null;
    claim(x, z, room);
    return { tint: random.range(0.8, 1.15), scale: random.range(0.85, 1.15) };
  });
  share(snagSpots, Array.from({ length: 3 }, () => plants.snag(random)).map((tree) => ({
    use: (spots) => {
      scatter.add([{ geometry: tree.wood, far: tree.far.wood, material: material.oldBark }], spots);
      for (const s of spots) colliders.addPost(s.x, s.z, tree.radius * s.scale * 1.05);
    },
  })));

  // Needles that never see the sun: darker, and less green.
  const shaded = (least, most) => {
    const t = random.range(least, most);
    return [t, t * random.range(0.8, 0.95), t * 0.85];
  };

  // Half-grown spruces, bare to above your head, that close the gap between the
  // thickets and the crowns of the pines.
  const poleSpots = sow(forest.halfGrown, outer, (x, z) => {
    const room = 0.13 + (beyond(x, z) ? 0.35 : gap / 2);
    if (terrain.distanceToTrail(x, z) < forest.verge + 0.45 || inClearing(x, z, 0.8) || overlooked(x, z) || !free(x, z, room)) return null;
    claim(x, z, room);
    return { scale: random.range(0.85, 1.15), tint: random.range(0.55, 0.9) };
  });
  share(poleSpots, Array.from({ length: 3 }, () => plants.spruce(random, { tall: [6, 9], wide: [0.17, 0.21], from: random.range(1.7, 2.3) })).map((tree) => ({ use: (spots) => grow('halfGrown', tree, spots, { brush: false }) })));

  const spruceSpots = sow(forest.spruces, outer, (x, z) => {
    const away = terrain.distanceToTrail(x, z);
    // Thickest beside the trail and at the edge of the map, where it hides the most.
    const beside = 1 - smoothstep(3, 9, away);
    const edge = smoothstep(bounds.radius - 6, bounds.radius, Math.hypot(x, z));
    const clump = smoothstep(-0.3, 0.3, noise(x * 0.09, z * 0.09));
    if (!random.chance(Math.max(clump * 0.7, beside * 0.9, edge))) return null;
    const room = 0.1 + (beyond(x, z) ? 0.35 : gap / 2);
    if (away < trail.width + 0.85 || inClearing(x, z, 0.8) || !free(x, z, room)) return null;
    claim(x, z, room);
    return { scale: overlooked(x, z) ? 0.75 : random.range(0.75, 1.3), tint: shaded(0.42, 0.8) };
  });
  share(spruceSpots, Array.from({ length: 4 }, () => plants.spruce(random)).map((tree) => ({ use: (spots) => grow('spruces', tree, spots) })));

  // Thickets of young spruce: a wall along the trail, islands further in.
  const thickets = register();
  const saplingSpots = sow(forest.saplings, bounds.radius + 5, (x, z) => {
    const away = terrain.distanceToTrail(x, z);
    const wall = 1 - smoothstep(2.4, 5.5, away);
    const island = smoothstep(-0.05, 0.25, noise(x * 0.13 - 11, z * 0.13 + 5));
    if (!random.chance(Math.max(wall, island))) return null;
    if (away < forest.verge + 0.25 || inClearing(x, z, 0.3) || !thickets.free(x, z, forest.saplingSpacing / 2)) return null;
    thickets.claim(x, z, forest.saplingSpacing / 2);
    return { scale: random.range(0.7, 1.25), tint: shaded(0.3, 0.62) };
  });
  share(saplingSpots, Array.from({ length: 3 }, () => plants.sapling(random)).map((tree) => ({ use: (spots) => grow('saplings', tree, spots, { solid: false }) })));

  // ---------------------------------------------------------------- floor
  const logParts = (log) => [{ geometry: log.wood, material: material.mossyLog }, { geometry: log.ends, material: material.cutWood }];
  for (let made = 0, tries = 0; made < forest.logs && tries < 900; tries++) {
    const { x, z } = anywhere(bounds.radius);
    const a = random.range(0, 6.28);
    const length = random.range(2.6, 6.2);
    const radius = random.range(0.14, 0.27);
    const along = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const ends = [-0.5, 0.5].map((t) => ({ x: x + along.x * length * t, z: z + along.z * length * t }));
    const points = [-0.5, -0.25, 0, 0.25, 0.5].map((t) => ({ x: x + along.x * length * t, z: z + along.z * length * t }));
    if (points.some((p) => onPad(p.x, p.z, 0.6) || terrain.distanceToTrail(p.x, p.z) < trail.width + 0.2 || inClearing(p.x, p.z, -1) || !free(p.x, p.z, radius + 0.15))) continue;
    const [p, q] = ends.map((e) => new THREE.Vector3(e.x, terrain.heightAt(e.x, e.z) + radius * 0.6, e.z));
    const matrix = new THREE.Matrix4().compose(
      p.clone().add(q).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), q.clone().sub(p).normalize()),
      new THREE.Vector3(1, 1, 1),
    );
    scatter.add(logParts(plants.fallenLog(random, { length, radius, limbs: random.int(4) })), [{ x, z, matrix, tint: random.range(0.6, 0.95) }]);
    colliders.addLog(p.x, p.z, q.x, q.z, radius);
    for (const at of points) claim(at.x, at.z, radius + 0.2);
    made++;
  }

  const stumps = sow(forest.stumps, bounds.radius, (x, z) => {
    if (terrain.distanceToTrail(x, z) < trail.width || !free(x, z, 0.6) || inClearing(x, z, -1.2)) return null;
    claim(x, z, 0.5);
    return { normal: slopeNormal(x, z, 0.5) };
  });
  share(stumps, [plants.stump(random), plants.stump(random)].map((shape) => ({
    use: (spots) => {
      scatter.add([{ geometry: shape.wood, material: material.mossyLog }, { geometry: shape.ends, material: material.cutWood }], spots);
      for (const s of spots) colliders.addPost(s.x, s.z, shape.radius, terrain.heightAt(s.x, s.z) + 0.5);
    },
  })));

  const rocks = sow(forest.rocks, bounds.radius + 3, (x, z) => {
    const scale = random.chance(0.22) ? random.range(0.55, 1.05) : random.range(0.14, 0.42);
    if (terrain.distanceToTrail(x, z) < trail.width * 0.8 + scale || inClearing(x, z, scale - 1) || !free(x, z, scale)) return null;
    claim(x, z, scale * 0.9);
    return { scale, normal: slopeNormal(x, z), tint: random.range(0.55, 1.0), sink: 0.25 };
  });
  for (const r of rocks) r.y -= r.scale * r.sink;
  share(rocks, [0, 1, 2].map(() => plants.rock(random)).map((geometry) => ({
    use: (spots) => {
      scatter.add([{ geometry, material: material.rock }], spots);
      for (const s of spots) if (s.scale > 0.24) colliders.addPost(s.x, s.z, s.scale * 0.86, terrain.heightAt(s.x, s.z) + s.scale * 0.42);
    },
  })));

  const ferns = sow(forest.ferns, outer, (x, z) => {
    const away = terrain.distanceToTrail(x, z);
    if (away < trail.width * 0.8 + 0.25 || away > 17 || inClearing(x, z, -1.6)) return null;
    if (!random.chance(smoothstep(-0.25, 0.35, noise(x * 0.14 + 40, z * 0.14)) + 0.07)) return null;
    return { scale: random.range(0.55, 1.25), normal: slopeNormal(x, z, 0.8), tint: [random.range(0.7, 1.15), random.range(0.7, 1.05), random.range(0.6, 0.95)] };
  });
  shapes.ferns = [0, 1, 2].map(() => [{ geometry: plants.fern(random), material: material.fern, far: false }]);
  share(ferns, shapes.ferns.map((parts) => ({ use: (spots) => scatter.add(parts, spots) })));

  const tufts = sow(forest.grass, outer, (x, z) => {
    const away = terrain.distanceToTrail(x, z);
    if (away < trail.width * 0.65 + random.next() * 0.4 || away > 15) return null;
    if (!random.chance(smoothstep(0, 0.45, noise(x * 0.11 - 20, z * 0.11 + 9)) + (inClearing(x, z, 1.5) ? 0.5 : 0.05))) return null;
    return { scale: random.range(0.6, 1.35), normal: slopeNormal(x, z), tint: random.range(0.55, 1.0) };
  });
  shapes.grass = [0, 1].map(() => [{ geometry: plants.grassTuft(random), material: material.grass, cast: false, far: false }]);
  share(tufts, shapes.grass.map((parts) => ({ use: (spots) => scatter.add(parts, spots) })));

  const sticks = sow(forest.sticks, bounds.radius, (x, z) => ({ normal: slopeNormal(x, z), scale: random.range(0.7, 1.3), tint: random.range(0.6, 1.2) }));
  share(sticks, [0, 1, 2].map(() => plants.stick(random)).map((geometry) => ({ use: (spots) => scatter.add([{ geometry, material: material.oldBark, cast: false, far: false }], spots) })));

  return { scatter, shapes, materials: material, placed: { pines: pineSpots.length, spruces: spruceSpots.length, halfGrown: poleSpots.length, saplings: saplingSpots.length, snags: snagSpots.length, ferns: ferns.length, grass: tufts.length } };
}
