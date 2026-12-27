// thick-forest.test.js
// @version 0.9.0
// The forest is as thick as it should be: the trail is free, there is little to
// see from it, and nothing grows on the ways to the places beside it.
import { describe, expect, it } from 'vitest';
import worldConfig from '../src/config/world.json';
import mimicConfig from '../src/config/mimic.json';
import { measureCanopy } from '../src/world/Canopy.js';
import { Colliders } from '../src/world/Colliders.js';
import { trace } from '../src/world/Terrain.js';
import { realForest } from './forest.js';

const EYES = 1.66;

describe('branches in the way', () => {
  it('measures how much of a line runs through them, and lets you look over low ones', () => {
    const colliders = new Colliders(30);
    colliders.addBrush(5, 0, 1, 2);
    const line = (ax, y, bx, z = 0) => colliders.thicketBetween({ x: ax, y, z }, { x: bx, y, z });
    expect(line(0, 1.6, 10)).toBeCloseTo(2, 5);
    expect(line(0, 1.6, 5)).toBeCloseTo(1, 5);
    expect(line(5, 1.6, 5.5)).toBeCloseTo(0.5, 5);
    expect(line(0, 1.6, 3.9)).toBe(0);
    expect(line(0, 1.6, 10, 1.01)).toBe(0);
    expect(line(0, 2.2, 10)).toBe(0);
    colliders.addBrush(8, 0, 0.5);
    expect(line(0, 1.6, 10)).toBeCloseTo(3, 5);
  });
});

describe('the real forest', () => {
  it('leaves the trail and the side paths free, and their middle clear of branches', async () => {
    const { terrain, colliders } = await realForest();
    const { duckUnder, trail } = worldConfig;
    for (const { x, z } of terrain.loop) {
      if (Math.hypot(x - duckUnder.x, z - duckUnder.z) < 6) continue;
      expect(colliders.fits(x, z, 0.75, 1.8), `trail at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(true);
      expect(colliders.brushAt(x, z, 0.3)).toBeLessThan(0.35);
    }
    expect(terrain.spurs).toHaveLength(Object.keys(trail.spurs).length);
    for (const points of Object.values(trail.spurs)) {
      for (const { x, z } of trace(points, false)) {
        expect(terrain.distanceToTrail(x, z)).toBeLessThan(0.01);
        expect(terrain.trailAt(x, z)).toBeGreaterThan(0.5);
        expect(colliders.fits(x, z, 0.75, 1.8), `side path at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(true);
      }
    }
  });

  it('lets nobody see far from the trail', async () => {
    const { terrain, colliders } = await realForest();
    const far = [];
    terrain.loop.filter((_, i) => i % 5 === 0).forEach(({ x, z }) => {
      for (let turn = 0; turn < 16; turn++) {
        const y = terrain.heightAt(x, z) + EYES;
        const to = (d) => ({ x: x + Math.sin(turn * 0.3927) * d, y, z: z + Math.cos(turn * 0.3927) * d });
        let d = 1;
        while (d < 40 && colliders.firstHit(to(0), to(d)) === 1 && colliders.thicketBetween(to(0), to(d)) < mimicConfig.sight.throughBrush) d++;
        far.push(d);
      }
    });
    far.sort((a, b) => a - b);
    expect(far[Math.floor(far.length * 0.5)]).toBeLessThan(10);
    expect(far[Math.floor(far.length * 0.9)]).toBeLessThan(25);
  });

  it('is darker between the trees than on the trail, and open to the sky at the cabin', async () => {
    const { terrain, world } = await realForest();
    const { data, size, across } = measureCanopy(terrain, worldConfig, world.pads);
    const at = (x, z) => data[Math.floor((z / across + 0.5) * size) * size + Math.floor((x / across + 0.5) * size)] / 255;
    const { canopy, cabin } = worldConfig;
    for (const { x, z } of terrain.loop) expect(at(x, z)).toBeGreaterThan(canopy.trail * 0.85);
    expect(at(-10, -5)).toBeLessThan(canopy.deep * 1.1);
    expect(at(cabin.x, cabin.z)).toBeCloseTo(1, 1);
  });
});
