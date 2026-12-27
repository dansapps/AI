// tricks.js
// @version 0.7.0
// The tricks TrickDirector chooses from: things heard far off, sudden silence,
// steps that follow you, and lamps that fail. Trees that move are in
// ShiftingTrees.js, because they wait for you to look away, not for a turn.

import { degrees, lerp } from '../core/math.js';

const between = ([lo, hi]) => lerp(lo, hi, Math.random());
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// A spot at this distance, `off` degrees away from where the player looks.
export function spotAround({ eye, yaw }, distance, off) {
  const angle = yaw + degrees(off);
  return { x: eye.x - Math.sin(angle) * distance, z: eye.z - Math.cos(angle) * distance };
}

// Something far off makes a sound.
export function distantNoise(name, { bus, outdoors, terrain, config }) {
  return {
    name,
    begin(player) {
      const { sound, distance, behind, height, carry, times = [1, 1], every = 0 } = config.noises[name];
      const spot = spotAround(player, between(distance), between(behind) * pick([-1, 1]));
      const position = { ...spot, y: terrain.heightAt(spot.x, spot.z) + height };
      const count = Math.round(between(times));
      for (let i = 0; i < count; i++) outdoors.play(sound, position, { bus: 'ambience', carry, delay: i * every });
      bus.emit('forest:noise', { sound, position });
      return count * every + 3;
    },
  };
}

// Everything goes quiet for no visible reason. Sometimes a branch breaks in it.
export function silence({ hush, config, branch }) {
  let left = 0;
  let breaks = false;
  return {
    name: 'hush',
    begin() {
      const { length, branchAfter } = config.silence;
      left = between(length);
      breaks = Math.random() < branchAfter;
      hush.hold(left);
      return left + 1;
    },
    update(dt, player) {
      left -= dt;
      if (!breaks || left > 1.5) return;
      breaks = false;
      branch.begin(player);
    },
  };
}

// Steps behind you, in time with yours. They stop a moment after you do, and at
// once when you turn round.
export function followed({ bus, outdoors, terrain, config }) {
  let steps = 0;
  let extra = 0;
  let matched = false; // has one of its steps been heard yet?
  let still = 0;
  let walked = 0;
  let heading = 0;
  const { walkFirst, distance, lag, after, gain, carry, noticed } = config.followed;
  bus.on('player:moved', ({ gait, indoors }) => {
    if (gait === 'still' || indoors) walked = 0;
  });

  const step = (player, foot, delay) => {
    const angle = heading + degrees(180 + foot * 3);
    const spot = { x: player.position.x - Math.sin(angle) * distance, z: player.position.z - Math.cos(angle) * distance };
    outdoors.play(`step-${terrain.surfaceAt(spot.x, spot.z)}`, { ...spot, y: terrain.heightAt(spot.x, spot.z) }, { gain, carry, delay, echo: 0.4 });
  };
  let latest = null;
  bus.on('player:footstep', ({ position, foot, gait }) => {
    walked++;
    if (latest) heading = Math.atan2(latest.x - position.x, latest.z - position.z);
    latest = { x: position.x, z: position.z };
    if (steps <= 0 || gait === 'crouch') return;
    steps--;
    matched = true;
    still = 0;
    step({ position }, foot === 'left' ? -1 : 1, between(lag));
  });

  return {
    name: 'followed',
    // It needs somebody who has been walking for a while.
    ready: (player) => !player.indoors && player.gait !== 'still' && walked >= walkFirst,
    begin(player) {
      // The direction they walk in, for a test that starts it while standing.
      if (!latest) heading = player.yaw;
      steps = Math.round(between(config.followed.steps));
      extra = after;
      matched = false;
      still = 0;
      return 40;
    },
    update(dt, player) {
      // Turned round far enough to look back: it was never there.
      const off = Math.abs(Math.atan2(Math.sin(player.yaw - heading), Math.cos(player.yaw - heading)));
      if (off > degrees(180 - noticed)) steps = extra = 0;
      if (player.gait !== 'still' || !matched || !extra) return;
      still += dt;
      if (still < 0.3) return;
      extra--;
      still = -0.35;
      step(player, extra % 2 ? 1 : -1, 0);
      if (!extra) steps = 0;
    },
    stop() {
      steps = extra = 0;
    },
  };
}

// The lamps stutter, sink or go out for a moment. Skipped while nothing listens
// for "lamps:power" or when the player is too far away to see it.
export function lamps({ bus, config, centre, lit = () => true }) {
  let pattern = [];
  let left = 0;
  const { within, patterns } = config.lamps;
  const next = () => {
    const [level, seconds] = pattern.shift();
    left += seconds;
    bus.emit('lamps:power', { level });
  };
  return {
    name: 'lamps',
    ready: ({ position }) => bus.heard('lamps:power') && lit() && Math.hypot(position.x - centre.x, position.z - centre.z) < within,
    begin() {
      pattern = pick(patterns).map((step) => [...step]);
      const length = pattern.reduce((sum, [, seconds]) => sum + seconds, 0);
      left = 0;
      next();
      return length + 0.5;
    },
    update(dt) {
      left -= dt;
      while (left <= 0 && pattern.length) next();
    },
    stop() {
      pattern = [];
      bus.emit('lamps:power', { level: 1 });
    },
  };
}
