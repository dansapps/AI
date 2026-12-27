// world.test.js
// @version 0.4.0
import { describe, expect, it } from 'vitest';
import worldConfig from '../src/config/world.json';
import { createFrame } from '../src/core/math.js';
import { cabinPad } from '../src/world/Cabin.js';
import { Terrain } from '../src/world/Terrain.js';

const { cabin } = worldConfig;
const frame = createFrame(cabin);
const terrain = new Terrain(worldConfig, [cabinPad(cabin)]);

describe('terrain', () => {
  it('gives the cabin level ground at height zero, in reach of the trail and the road', () => {
    for (const [x, z] of [[0, 0], [-3.6, -3], [3.6, -3], [-3.6, 3], [3.7, 4.9], [1.4, 5.7]]) {
      const at = frame.toWorld(x, z);
      expect(terrain.heightAt(at.x, at.z)).toBeCloseTo(0, 5);
    }
    const steps = frame.toWorld(1.45, 6);
    expect(terrain.distanceToTrail(steps.x, steps.z)).toBeLessThan(7);
    expect(terrain.distanceToRoad(steps.x, steps.z)).toBeLessThan(7);
  });

  it('keeps the road gentle all the way to the gate', () => {
    const { gate } = worldConfig.road;
    expect(terrain.distanceToRoad(gate.x, gate.z)).toBeLessThan(0.5);
    for (const { x, z } of terrain.lane) {
      if (z > gate.z) continue;
      const s = terrain.slopeAt(x, z);
      expect(Math.hypot(s.x, s.z)).toBeLessThan(0.4);
    }
  });

  it('lets floors lie above the ground, with their own surface', () => {
    const land = new Terrain(worldConfig, [cabinPad(cabin)]);
    land.addFloor({ frame, x0: 0, x1: 1, z0: 0, z1: 2, y: 0.4, y2: 0, surface: 'boards' });
    const top = frame.toWorld(0.5, 1e-6);
    const middle = frame.toWorld(0.5, 1);
    const beside = frame.toWorld(-0.5, 1);
    expect(land.heightAt(top.x, top.z)).toBeCloseTo(0.4, 5);
    expect(land.heightAt(middle.x, middle.z)).toBeCloseTo(0.2, 5);
    expect(land.heightAt(beside.x, beside.z)).toBeCloseTo(0, 5);
    expect(land.surfaceAt(middle.x, middle.z)).toBe('boards');
    expect(land.surfaceAt(beside.x, beside.z)).not.toBe('boards');
    const uphill = land.slopeAt(middle.x, middle.z);
    expect(Math.hypot(uphill.x, uphill.z)).toBeCloseTo(0.2, 5);
  });

  it('reads heights off the triangles that are drawn', () => {
    const { position } = terrain.geometry().attributes;
    for (const i of [0, 777, 9001, 20000]) {
      expect(terrain.heightAt(position.getX(i), position.getZ(i))).toBeCloseTo(position.getY(i), 4);
    }
    // Halfway along an edge is the average of its two corners.
    const mid = (position.getX(9001) + position.getX(9002)) / 2;
    expect(terrain.heightAt(mid, position.getZ(9001))).toBeCloseTo((position.getY(9001) + position.getY(9002)) / 2, 4);
  });

  it('keeps the trail walkable and inside the map', () => {
    let steepest = 0;
    for (const { x, z } of terrain.loop) {
      const s = terrain.slopeAt(x, z);
      steepest = Math.max(steepest, Math.hypot(s.x, s.z));
      expect(Math.hypot(x, z)).toBeLessThan(worldConfig.bounds.radius - 2);
      expect(terrain.trailAt(x, z)).toBeGreaterThan(0.5);
    }
    expect(steepest).toBeLessThan(0.6);
  });

  it('puts the leaning trunk across the trail', () => {
    const { x, z } = worldConfig.duckUnder;
    expect(terrain.distanceToTrail(x, z)).toBeLessThan(0.6);
  });
});
