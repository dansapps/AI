// colliders.test.js
// @version 0.4.0
import { describe, expect, it } from 'vitest';
import { Colliders } from '../src/world/Colliders.js';

const wall = (options) => ({ x: 0, z: 0, halfX: 2, halfZ: 0.1, ...options });

describe('boxes', () => {
  it('push a body straight out of a wall, and round its corners', () => {
    const c = new Colliders();
    c.addBox(wall());
    const face = c.resolve(0.5, 0.2, 0.3, 1.8);
    expect(face.z).toBeCloseTo(0.4, 6);
    expect(face.x).toBeCloseTo(0.5, 6);
    expect(face.push.z).toBeCloseTo(1, 6);
    const corner = c.resolve(2.1, 0.2, 0.3, 1.8);
    expect(Math.hypot(corner.x - 2, corner.z - 0.1)).toBeCloseTo(0.3, 6);
    expect(c.resolve(0.5, 0.41, 0.3, 1.8).push).toBeNull();
  });

  it('work at any angle', () => {
    const c = new Colliders();
    c.addBox(wall({ x: 5, z: -3, angle: Math.PI / 6 }));
    // Straight off the middle of the turned wall, along its own z.
    const [nx, nz] = [Math.sin(Math.PI / 6), Math.cos(Math.PI / 6)];
    const hit = c.resolve(5 + nx * 0.2, -3 + nz * 0.2, 0.3, 1.8);
    expect(hit.x).toBeCloseTo(5 + nx * 0.4, 6);
    expect(hit.z).toBeCloseTo(-3 + nz * 0.4, 6);
  });

  it('let a low body in underneath', () => {
    const c = new Colliders();
    c.addBox(wall({ gap: 0.6 }));
    expect(c.fits(0, 0, 0.3, 0.5)).toBe(true);
    expect(c.fits(0, 0, 0.3, 0.7)).toBe(false);
  });

  it('can be moved and taken away', () => {
    const c = new Colliders();
    const box = c.addBox(wall());
    c.moveBox(box, 20, 20, Math.PI / 2);
    expect(c.fits(0, 0, 0.3, 1.8)).toBe(true);
    expect(c.fits(20, 21.5, 0.3, 1.8)).toBe(false);
    c.remove(box);
    expect(c.fits(20, 21.5, 0.3, 1.8)).toBe(true);
    expect(c.count).toBe(0);
  });
});

describe('lines of sight', () => {
  const eye = { x: 0, y: 1.6, z: 5 };
  const at = (z, y = 1.6, x = 0) => ({ x, y, z });

  it('stop at walls, doors and trunks, and report how far they got', () => {
    const c = new Colliders();
    c.addBox(wall({ base: 0, top: 2.4 }));
    expect(c.firstHit(eye, at(1))).toBe(1);
    expect(c.firstHit(eye, at(-5))).toBeCloseTo(0.49, 6);
    c.addPost(0, 3, 0.2);
    expect(c.firstHit(eye, at(-5))).toBeCloseTo(0.18, 6);
  });

  it('pass over low things and through a window', () => {
    const c = new Colliders();
    c.addBox(wall({ top: 1 }));
    c.addBox(wall({ gap: 2, top: 2.4 }));
    expect(c.firstHit(eye, at(-5))).toBe(1);
    expect(c.firstHit(eye, at(-5, 0))).toBeLessThan(1);
    c.addPost(0, 3, 0.4, 0.5); // a low rock
    expect(c.firstHit(eye, at(-5))).toBe(1);
  });

  it('can look past the thing being aimed at', () => {
    const c = new Colliders();
    const door = c.addBox(wall());
    expect(c.firstHit(eye, at(-5), door)).toBe(1);
  });
});
