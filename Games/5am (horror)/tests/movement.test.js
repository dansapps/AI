// movement.test.js
// @version 0.9.0
import { describe, expect, it } from 'vitest';
import { HeadBob } from '../src/player/HeadBob.js';
import { Locomotion } from '../src/player/Locomotion.js';
import { config, flatGround, openWorld, run, sprint, still, walk } from './helpers.js';

const settle = (intent, world = openWorld(), fps = 60) => {
  const body = new Locomotion(config);
  run(4, fps, (dt) => body.step(dt, intent, world));
  return body;
};

describe('speeds', () => {
  it('has three clearly different speeds', () => {
    const walking = settle(walk).speed;
    const sprinting = settle(sprint).speed;
    const crouching = new Locomotion(config);
    crouching.wantsCrouch = true;
    run(4, 60, (dt) => crouching.step(dt, walk, openWorld()));
    expect(walking).toBeCloseTo(config.speed.walk, 2);
    expect(sprinting).toBeCloseTo(config.speed.sprint, 1);
    expect(crouching.speed).toBeCloseTo(config.speed.crouch, 2);
    expect(sprinting).toBeGreaterThan(walking * 2);
    expect(walking).toBeGreaterThan(crouching.speed * 2);
  });

  it('is slower backwards and sideways, and never faster on a diagonal', () => {
    expect(settle({ ...walk, z: -1 }).speed).toBeCloseTo(config.speed.walk * config.speed.backward, 2);
    expect(settle({ ...walk, z: 0, x: 1 }).speed).toBeCloseTo(config.speed.walk * config.speed.sideways, 2);
    expect(settle({ ...walk, x: 1 }).speed).toBeLessThanOrEqual(config.speed.walk);
  });

  it('does not sprint backwards or sideways', () => {
    expect(settle({ ...sprint, z: -1 }).speed).toBeLessThan(config.speed.walk);
    expect(settle({ ...sprint, z: 0, x: 1 }).speed).toBeLessThan(config.speed.walk);
  });

  it('moves the way the camera faces', () => {
    const ahead = settle(walk).position;
    expect(ahead.z).toBeLessThan(-5);
    expect(Math.abs(ahead.x)).toBeLessThan(1e-6);
    expect(settle({ ...walk, yaw: Math.PI / 2 }).position.x).toBeLessThan(-5);
    expect(settle({ ...still, x: 1 }).position.x).toBeGreaterThan(5);
  });
});

describe('weight', () => {
  it('takes time to reach a sprint and to stop from one', () => {
    const body = new Locomotion(config);
    const world = openWorld();
    run(0.25, 60, (dt) => body.step(dt, sprint, world));
    expect(body.speed).toBeLessThan(config.speed.sprint * 0.6);
    run(3, 60, (dt) => body.step(dt, sprint, world));
    const from = body.position.z;
    run(2, 60, (dt) => body.step(dt, still, world));
    expect(body.speed).toBe(0);
    expect(from - body.position.z).toBeGreaterThan(0.8);
  });

  it('covers the same ground at 30 and 144 frames a second', () => {
    const slow = settle(sprint, openWorld(), 30).position.z;
    const fast = settle(sprint, openWorld(), 144).position.z;
    expect(Math.abs(slow - fast)).toBeLessThan(0.15);
  });

  it('is slower uphill than on the flat', () => {
    const hill = { ...openWorld(), terrain: { ...flatGround(), slopeAt: () => ({ x: 0, z: -0.4 }) } };
    expect(settle(walk, hill).speed).toBeLessThan(config.speed.walk * 0.75);
  });
});

describe('obstacles', () => {
  it('slides round a tree instead of passing through it', () => {
    const world = openWorld();
    world.colliders.addPost(0.1, -3, 0.3);
    const body = new Locomotion(config);
    let nearest = Infinity;
    run(4, 60, (dt) => {
      body.step(dt, sprint, world);
      nearest = Math.min(nearest, Math.hypot(body.position.x - 0.1, body.position.z + 3));
    });
    expect(nearest).toBeGreaterThanOrEqual(0.3 + config.body.radius - 1e-3);
    expect(body.position.z).toBeLessThan(-6);
  });

  it('stays inside the edge of the map', () => {
    const world = openWorld();
    world.colliders.boundsRadius = 5;
    expect(Math.hypot(...Object.values(settle(sprint, world).position))).toBeLessThanOrEqual(5);
  });

  it('passes under a leaning trunk only when crouched, and cannot stand up under it', () => {
    const world = openWorld();
    world.colliders.addLog(-3, -2, 3, -2, 0.25, 1.28);
    expect(settle(walk, world).position.z).toBeGreaterThan(-2);

    const body = new Locomotion(config);
    body.wantsCrouch = true;
    while (body.position.z > -2) body.step(1 / 60, walk, world);
    body.wantsCrouch = false;
    run(1, 60, (dt) => body.step(dt, still, world));
    expect(body.stance).toBe('crouch');
    run(3, 60, (dt) => body.step(dt, walk, world));
    expect(body.stance).toBe('stand');
    expect(body.position.z).toBeLessThan(-2.5);
  });

  it('is slowed by branches', () => {
    const world = openWorld();
    world.colliders.addBrush(0, -20, 30);
    expect(settle(walk, world).speed).toBeLessThan(config.speed.walk * (config.speed.brushPenalty + 0.05));
  });
});

describe('steps', () => {
  const perSecond = (intent, crouch = false) => {
    const body = new Locomotion(config);
    body.wantsCrouch = crouch;
    const world = openWorld();
    run(3, 60, (dt) => body.step(dt, intent, world));
    let steps = 0;
    run(10, 60, (dt) => (steps += body.step(dt, intent, world)));
    return steps / 10;
  };

  it('has a believable rhythm for each speed', () => {
    expect(perSecond(walk)).toBeGreaterThan(1.8);
    expect(perSecond(walk)).toBeLessThan(2.6);
    expect(perSecond(sprint)).toBeGreaterThan(2.7);
    expect(perSecond(sprint)).toBeLessThan(3.6);
    expect(perSecond(walk, true)).toBeLessThan(1.8);
  });

  it('makes no steps when a tree blocks the way', () => {
    const world = openWorld();
    world.colliders.addLog(-5, -1, 5, -1, 0.3);
    const body = settle(walk, world);
    let steps = 0;
    run(3, 60, (dt) => (steps += body.step(dt, walk, world)));
    expect(steps).toBe(0);
  });
});

describe('head-bob', () => {
  const sway = (speed, amount = 1) => {
    const bob = new HeadBob(config.headBob, config.speed.walk, config.speed.sprint);
    let [low, high, stride, landed] = [Infinity, -Infinity, 0, 0];
    run(6, 60, (dt, t) => {
      stride += speed * dt;
      if (Math.floor(stride) > landed) bob.land(speed > 3 ? 'sprint' : 'walk'), landed++;
      const { up } = bob.update(dt, { stride, speed, crouched: 0, sideSpeed: 0, amount });
      if (t > 2) [low, high] = [Math.min(low, up), Math.max(high, up)];
    });
    return high - low;
  };

  it('is stronger when sprinting, small in absolute terms, and off when turned off', () => {
    const walking = sway(config.speed.walk);
    const sprinting = sway(config.speed.sprint);
    expect(walking).toBeGreaterThan(0.02);
    expect(sprinting).toBeGreaterThan(walking * 1.6);
    expect(sprinting).toBeLessThan(0.14);
    expect(sway(config.speed.sprint, 0)).toBe(0);
  });
});
