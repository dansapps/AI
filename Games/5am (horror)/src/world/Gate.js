// Gate.js
// @version 0.9.0
// The steel gate that closes the forest road, with boulders on either side so
// nothing can drive round it. The arm is a part of its own, so it can swing.

import { createFrame, createRandom } from '../core/math.js';
import { Carpentry } from './Carpentry.js';
import { TILES } from './Cabin.js';

const HALF = 2.15; // half the width of the opening

export function buildGate({ scene, terrain, colliders, config }, materials) {
  const { gate } = config.road;
  const frame = createFrame(gate);
  const random = createRandom(config.seed + 31);
  const ground = terrain.groundAt(gate.x, gate.z);
  const local = (x, z) => {
    const at = frame.toWorld(x, z);
    return terrain.groundAt(at.x, at.z) - ground;
  };
  const steel = [0.17, 0.16, 0.12];
  const rust = [0.16, 0.075, 0.035];
  const pipe = (kit, from, to, radius, tint = steel) => kit.log(from, to, radius, { material: 'iron', ends: 'iron', tint, endTint: tint, sides: 12, uneven: 0, bend: 0 });

  const posts = new Carpentry(random, TILES);
  for (const s of [-1, 1]) {
    const x = s * HALF;
    pipe(posts, [x, local(x, 0) - 0.2, 0], [x, 1.32, 0], 0.075);
    posts.stones([0.42, 0.3, 0.42], [x, local(x, 0) + 0.02, 0], { tint: 0.85, rough: 0.03 });
    // Boulders between the post and the trees.
    for (const [away, size, z] of [[0.95, 0.95, 0.15], [1.95, 1.15, -0.2], [3.0, 0.9, 0.25]]) {
      const bx = x + s * away;
      posts.stones([size, size * 0.86, size * 0.9], [bx, local(bx, z) + size * 0.24, z], { tint: [0.62, 0.64, 0.6], turn: random.range(0, 3), rough: 0.16, step: 0.15 });
      const at = frame.toWorld(bx, z);
      colliders.addPost(at.x, at.z, size * 0.52, ground + size * 0.7);
    }
  }
  const still = posts.build(materials);

  // The arm hangs from the left post; its own origin is the hinge.
  const arm = new Carpentry(random, TILES);
  const long = HALF * 2 - 0.12;
  pipe(arm, [0.06, 1.12, 0], [long, 1.12, 0], 0.042);
  pipe(arm, [0.06, 0.52, 0], [long, 0.52, 0], 0.034);
  pipe(arm, [0.1, 0.52, 0], [0.1, 1.12, 0], 0.034);
  pipe(arm, [long - 0.05, 0.52, 0], [long - 0.05, 1.12, 0], 0.034);
  pipe(arm, [0.12, 1.08, 0], [long / 2, 0.55, 0], 0.024);
  pipe(arm, [long / 2, 0.55, 0], [long - 0.08, 1.08, 0], 0.024);
  // A board with worn red and white stripes.
  arm.board('paint', [1.25, 0.24, 0.012], [long / 2, 0.86, 0.05], { tint: [0.4, 0.38, 0.33], edge: 0.003 });
  for (let i = 0; i < 5; i++) arm.board('paint', [0.105, 0.245, 0.003], [long / 2 - 0.5 + i * 0.25, 0.86, 0.0572], { tint: [0.24, 0.028, 0.018], turn: [0, 0, 0], edge: 0, spread: 0.25 });
  const swing = arm.build(materials);
  swing.position.set(-HALF, 0, 0);

  // Chain and padlock at the far post. They are a part of their own and can come off.
  const lock = new Carpentry(random, TILES);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    lock.log([long + 0.05 + Math.cos(a) * 0.12, 1.02 - Math.max(0, Math.sin(a)) * 0.02, Math.sin(a) * 0.12], [long + 0.05 + Math.cos(a + 0.62) * 0.12, 1.02, Math.sin(a + 0.62) * 0.12], 0.009, { material: 'iron', ends: null, tint: rust, sides: 6, uneven: 0, bend: 0 });
  }
  lock.board('iron', [0.06, 0.065, 0.03], [long + 0.03, 0.94, 0.135], { tint: [0.3, 0.22, 0.09], edge: 0.006 });
  lock.log([long + 0.012, 0.97, 0.135], [long + 0.012, 1.03, 0.13], 0.006, { material: 'iron', ends: null, tint: steel, sides: 6, uneven: 0, bend: 0 });
  lock.log([long + 0.048, 0.97, 0.135], [long + 0.048, 1.03, 0.13], 0.006, { material: 'iron', ends: null, tint: steel, sides: 6, uneven: 0, bend: 0 });
  const chain = lock.build(materials);
  chain.position.set(-HALF, 0, 0);

  still.add(swing, chain);
  still.name = 'gate';
  still.position.set(gate.x, ground, gate.z);
  still.rotation.y = frame.angle;
  scene.add(still);
  const bar = colliders.addBox({ x: gate.x, z: gate.z, halfX: HALF + 0.08, halfZ: 0.08, angle: frame.angle, base: ground, top: 1.2 });
  for (const s of [-1, 1]) {
    const at = frame.toWorld(s * HALF, 0);
    colliders.addPost(at.x, at.z, 0.1, ground + 1.35); // they stay when the arm swings away
  }
  return { frame, floor: ground, half: HALF, group: still, arm: swing, chain, bar };
}
