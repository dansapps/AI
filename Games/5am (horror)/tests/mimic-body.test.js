// mimic-body.test.js
// @version 0.11.0
// The mimic's shape and movement, without drawing it.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import config from '../src/config/mimic-body.json';
import { Motion } from '../src/ai/body/Motion.js';
import { readModel } from '../src/ai/body/model.js';
import { POSES } from '../src/ai/body/poses.js';
import { createRandom } from '../src/core/math.js';

let model;
beforeAll(async () => {
  const file = readFileSync('public/models/mimic.bin');
  model = await readModel(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
});

const still = (form, act = 'stand') => ({ position: new THREE.Vector3(), yaw: 0, speed: 0, stride: 0, form, unfold: form === 'true' ? 1 : 0, act, lookAt: null });

// Straight ahead at a steady speed. Calls back after each frame.
function go(motion, form, speed, step, seconds, each = () => {}, fps = 60) {
  const state = { ...still(form, 'move'), speed };
  for (let i = 0; i < seconds * fps; i++) {
    state.position.z -= speed / fps;
    state.stride += speed / fps / step;
    motion.update(1 / fps, state);
    each(state, i / fps);
  }
  return state;
}

// Where the skin is, for a share of the points of one body.
function skin(motion, form, { antlers = true } = {}) {
  const { rig } = motion;
  const g = model[form];
  const { position, skinIndex, skinWeight, aFold } = g.attributes;
  const rest = form === 'true' ? rig.trueRest : rig.hikerRest;
  const out = [];
  const v = new THREE.Vector3();
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 5) {
    if (!antlers && position.getY(i) > 3.53) continue;
    let grow = 0;
    for (let k = 0; k < 4; k++) grow += skinWeight.getComponent(i, k) * rig.grow[skinIndex.getComponent(i, k)];
    p.fromBufferAttribute(position, i);
    if (aFold) p.lerpVectors(v.fromBufferAttribute(aFold, i), p.clone(), grow);
    const sum = new THREE.Vector3();
    for (let k = 0; k < 4; k++) {
      const b = skinIndex.getComponent(i, k);
      sum.addScaledVector(v.copy(p).sub(rest[b]).applyQuaternion(rig.facing[b]).add(rig.at[b]), skinWeight.getComponent(i, k));
    }
    out.push(sum);
  }
  return out;
}

const size = (points) => new THREE.Box3().setFromPoints(points);

describe('the model', () => {
  it('has sound points in both bodies', () => {
    for (const form of ['hiker', 'true']) {
      const g = model[form];
      const { count } = g.attributes.position;
      expect(count).toBeGreaterThan(5000);
      expect(Math.max(...g.index.array.filter((_, i) => i % 7 === 0))).toBeLessThan(count);
      for (let i = 0; i < count; i++) {
        const w = [0, 1, 2, 3].reduce((sum, k) => sum + g.attributes.skinWeight.getComponent(i, k), 0);
        if (Math.abs(w - 1) > 0.005) throw new Error(`${form} point ${i} has weights that add up to ${w}`);
        for (const name of ['normal', 'aFoldNormal']) {
          const n = g.attributes[name];
          if (n && Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) < 0.9) throw new Error(`${form} point ${i} has no ${name}, which would draw as a black hole`);
        }
      }
    }
  });
});

describe('size', () => {
  it('is a person as the hiker and about 12 feet tall in true form', () => {
    const motion = new Motion(model, config);
    for (let i = 0; i < 120; i++) motion.update(1 / 60, still('hiker'));
    const small = size(skin(motion, 'hiker'));
    expect(small.max.y).toBeGreaterThan(1.7);
    expect(small.max.y).toBeLessThan(1.85);
    expect(small.min.y).toBeGreaterThan(-0.03);
    motion.settle();
    for (let i = 0; i < 120; i++) motion.update(1 / 60, still('true'));
    const points = skin(motion, 'true');
    const ys = points.map((p) => p.y).sort((a, b) => a - b);
    const withoutBranches = ys[Math.floor(ys.length * 0.985)];
    expect(withoutBranches).toBeGreaterThan(3.4);
    expect(withoutBranches).toBeLessThan(3.95);
    expect(ys[0]).toBeGreaterThan(-0.09);
    expect(ys[0]).toBeLessThan(0.05);
  });

  it('folds the giant up to the size of the hiker', () => {
    const motion = new Motion(model, config);
    motion.update(1 / 60, { ...still('hiker'), unfold: 0 });
    const big = size(skin(motion, 'true'));
    expect(big.max.y).toBeLessThan(1.95);
    expect(big.max.x - big.min.x).toBeLessThan(1.1);
  });
});

describe('standing', () => {
  it('the man is never quite still, what is left of him is, and the true form breathes', () => {
    const drift = (form, melt = 0) => {
      const motion = new Motion(model, config);
      for (let i = 0; i < 600; i++) motion.update(1 / 60, { ...still(form), melt });
      const chest = motion.rig.at[motion.rig.index.head].clone();
      let most = 0;
      for (let i = 0; i < 400; i++) {
        motion.update(1 / 60, { ...still(form), melt });
        most = Math.max(most, chest.distanceTo(motion.rig.at[motion.rig.index.head]));
      }
      return most;
    };
    expect(drift('hiker')).toBeGreaterThan(0.002);
    expect(drift('hiker', 1)).toBeLessThan(0.03); // it trembles a little
    expect(drift('true')).toBeGreaterThan(0.01);
  });

  it('steps round when it turns on the spot', () => {
    const motion = new Motion(model, config);
    const state = still('true');
    for (let i = 0; i < 300; i++) motion.update(1 / 60, { ...state, yaw: (i / 300) * 2 });
    for (let i = 0; i < 120; i++) motion.update(1 / 60, { ...state, yaw: 2 });
    for (const foot of motion.limbs.filter((l) => !l.hand)) expect(Math.abs(foot.yaw - 2)).toBeLessThan(0.6);
  });
});

describe('moving', () => {
  it.each([['hiker', 1.2, 0.62], ['true', 1.7, 1.35], ['true', 5.6, 2.2]])('%s at %s m/s: a planted foot does not slide', (form, speed, step) => {
    const motion = new Motion(model, config);
    const last = {};
    let planted = 0;
    let steps = 0;
    go(motion, form, speed, step, 6, (state, t) => {
      for (const limb of motion.limbs) {
        if (limb.hand && motion.fours < 0.9) continue;
        const foot = motion.rig.at[motion.rig.index[limb.name]].clone().add(state.position);
        const before = last[limb.name];
        if (t > 2 && before && before.t < 0 && limb.t < 0) {
          planted++;
          // The legs must reach where the foot is planted, or the drawn foot would drag.
          expect(limb.now.distanceTo(before.now)).toBeLessThan(1e-6);
          if (!limb.hand) expect(Math.hypot(foot.x - before.foot.x, foot.z - before.foot.z)).toBeLessThan(0.022);
        }
        if (before && before.t >= 0 && limb.t < 0 && t > 2) steps++;
        last[limb.name] = { t: limb.t, now: limb.now.clone(), foot };
      }
    });
    expect(planted).toBeGreaterThan(100);
    // Feet land as often as the stride says: one a step on two legs.
    const wanted = (speed / step) * 4 * (speed > 3 ? 2 : 1);
    expect(Math.abs(steps - wanted)).toBeLessThanOrEqual(speed > 3 ? 4 : 2);
  });

  it('lands a foot on every whole number of the stride', () => {
    const motion = new Motion(model, config);
    const landings = [];
    const before = {};
    go(motion, 'true', 1.7, 1.35, 6, (state) => {
      for (const limb of motion.limbs.slice(0, 2)) {
        if (before[limb.name] >= 0 && limb.t < 0) landings.push(state.stride);
        before[limb.name] = limb.t;
      }
    });
    for (const at of landings.slice(2)) expect(Math.abs(at - Math.round(at))).toBeLessThan(0.06);
  });

  it('drops to all fours to run, and does not flicker near the switch', () => {
    const motion = new Motion(model, config);
    go(motion, 'true', 5.6, 2.2, 2);
    expect(motion.fours).toBeGreaterThan(0.95);
    const state = go(motion, 'true', 1.7, 1.35, 3);
    expect(motion.fours).toBe(0);
    let changes = 0;
    let was = false;
    for (let i = 0; i < 600; i++) {
      state.speed = 2.85 + Math.sin(i / 4) * 0.3;
      state.position.z -= state.speed / 60;
      state.stride += state.speed / 60 / 1.5;
      motion.update(1 / 60, state);
      const now = motion.fours > 0.5;
      if (now !== was) changes++;
      was = now;
    }
    expect(changes).toBeLessThanOrEqual(1);
  });
});

describe('reaching', () => {
  it('brings its hand to the point it reaches for', () => {
    const motion = new Motion(model, config);
    const lookAt = new THREE.Vector3(0.3, 1.3, -2.6);
    for (let i = 0; i < 150; i++) motion.update(1 / 60, { ...still('true', 'reach'), lookAt });
    const { rig } = motion;
    const nearest = Math.min(...['hand_r', 'finger1a_r', 'finger1b_r'].map((n) => rig.at[rig.index[n]].distanceTo(lookAt)));
    expect(nearest).toBeLessThan(0.45);
  });
});

describe('at a cabin window', () => {
  // The front window: the wall's inner face is 1.1 m in front of it, 0.27 m thick.
  const window = { kind: 'window', x: 0, z: -1.1, outX: 0, outZ: 0, width: 1.2, low: 1.41, high: 2.35 };
  const at = (act, ...lookAt) => ({ ...still('true', act), lookAt: new THREE.Vector3(...lookAt) });
  const standing = () => {
    const motion = new Motion(model, config);
    motion.openings = [window];
    for (let i = 0; i < 60; i++) motion.update(1 / 60, still('true'));
    return motion;
  };
  // How far the skin comes out of the inner side of the wall, beside the hole.
  const throughWall = (motion) => Math.max(0, ...skin(motion, 'true', { antlers: false }).filter((p) => p.z < -1.12 && p.z > -1.2) // those go through walls, and are meant to
    .map((p) => Math.max(Math.abs(p.x) - window.width / 2, window.low - p.y, p.y - window.high)));

  it.each([[0.3, 2.0, -3.6], [-0.9, 2.0, -3.0], [1.2, 1.5, -2.9], [0.2, 2.0, -2.4]])('puts its arm through the hole for somebody at %s, %s, %s', (...eye) => {
    const motion = standing();
    const { rig } = motion;
    for (let i = 0; i < 110; i++) {
      motion.update(1 / 60, at('reach', ...eye));
      if (i > 20 && i % 8 === 0) expect(throughWall(motion), `after ${i} frames`).toBeLessThan(0.3); // a splinter at most
    }
    const tip = Math.min(...['finger0b_r', 'finger1b_r', 'finger0b_l', 'finger1b_l'].map((n) => rig.at[rig.index[n]].distanceTo(new THREE.Vector3(...eye))));
    expect(tip).toBeLessThan(0.75);
    expect(Math.min(rig.at[rig.index.hand_r].z, rig.at[rig.index.hand_l].z)).toBeLessThan(-1.4);
  });

  it('bends down to look in, with its face in the window', () => {
    const motion = standing();
    for (let i = 0; i < 150; i++) motion.update(1 / 60, at('listen', 0.3, 2.0, -3.8));
    for (const point of [motion.eye, motion.mouth]) {
      expect(Math.abs(point.x)).toBeLessThan(0.4);
      expect(point.y).toBeGreaterThan(window.low);
      expect(point.y).toBeLessThan(window.high);
      expect(point.z).toBeGreaterThan(-1.1);
      expect(point.z).toBeLessThan(-0.4);
    }
    expect(throughWall(motion)).toBeLessThan(0.22);
  });

  it('pulls out and stands up again', () => {
    const motion = standing();
    const before = motion.rig.at.map((p) => p.clone());
    for (let i = 0; i < 90; i++) motion.update(1 / 60, at('reach', 0.3, 2.0, -3.4));
    for (let i = 0; i < 400; i++) motion.update(1 / 60, still('true'));
    for (const name of ['hips', 'head', 'hand_r', 'hand_l']) expect(motion.rig.at[motion.rig.index[name]].distanceTo(before[motion.rig.index[name]]), name).toBeLessThan(0.3);
  });
});

describe('anything at all', () => {
  it('never breaks, whatever it is told', () => {
    const random = createRandom(8);
    const motion = new Motion(model, config, (x, z) => Math.sin(x * 0.4) * 0.4 + Math.cos(z * 0.3) * 0.3);
    motion.openings = Array.from({ length: 60 }, () => {
      const [x, z, turn] = [random.range(-40, 40), random.range(-40, 40), random.range(0, 6)];
      return { kind: 'window', x, z, outX: x + Math.sin(turn) * 1.1, outZ: z + Math.cos(turn) * 1.1, width: 1.1, low: 1.4, high: 2.3 };
    });
    const acts = [...Object.keys(POSES.true), 'unfold', 'fold', 'nonsense'];
    const state = still('hiker');
    for (let i = 0; i < 6000; i++) {
      if (random.chance(0.02)) state.act = random.pick(acts);
      if (random.chance(0.01)) state.speed = random.range(0, 7);
      if (random.chance(0.01)) state.goal = random.next() < 0.5 ? 0 : 1;
      if (random.chance(0.02)) state.lookAt = random.chance(0.3) ? null : new THREE.Vector3(random.range(-9, 9), random.range(-1, 4), random.range(-9, 9)).add(state.position);
      if (random.chance(0.002)) state.position.set(random.range(-40, 40), 0, random.range(-40, 40));
      if (random.chance(0.01)) { // to a window, to do something there
        const { outX, outZ } = random.pick(motion.openings);
        state.position.set(outX, 0, outZ);
        state.speed = 0;
        state.goal = state.unfold = 1;
        state.act = random.pick(['reach', 'listen', 'catch']);
      }
      const dt = random.pick([0, 1 / 144, 1 / 60, 1 / 20]);
      state.unfold += Math.sign((state.goal ?? 0) - state.unfold) * Math.min(dt / 3, Math.abs((state.goal ?? 0) - state.unfold));
      state.yaw += random.range(-0.05, 0.05);
      state.position.x -= Math.sin(state.yaw) * state.speed * dt;
      state.position.z -= Math.cos(state.yaw) * state.speed * dt;
      state.stride += (state.speed * dt) / 1.3;
      motion.update(dt, state);
      const [low, high] = motion.rig.span();
      if (!(low > -1.6 && high < 5.2)) throw new Error(`frame ${i}, ${state.act}: the skeleton spans ${low} to ${high}`);
      for (const q of motion.rig.turn) if (!(Math.abs(q.length() - 1) < 1e-3)) throw new Error(`frame ${i}: a bone has a broken turn`);
    }
  });
});
