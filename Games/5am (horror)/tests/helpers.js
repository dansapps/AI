// helpers.js
// @version 0.1.0
// Shared set-up for the tests.

import playerConfig from '../src/config/player.json';
import { Colliders } from '../src/world/Colliders.js';

export const config = playerConfig;

export const flatGround = (surface = 'leaves') => ({
  heightAt: () => 0,
  slopeAt: () => ({ x: 0, z: 0 }),
  surfaceAt: () => surface,
});

export const openWorld = () => ({ terrain: flatGround(), colliders: new Colliders(500) });

export const still = { x: 0, z: 0, yaw: 0, sprint: false };
export const walk = { ...still, z: 1 };
export const sprint = { ...walk, sprint: true };

// Runs `step` for a number of seconds at a frame rate.
export function run(seconds, fps, step) {
  for (let i = 0; i < Math.round(seconds * fps); i++) step(1 / fps, i / fps);
}
