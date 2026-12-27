// stamina.test.js
// @version 0.12.0
import { describe, expect, it } from 'vitest';
import audio from '../src/config/audio.json';
import { Breath } from '../src/player/Breath.js';
import { Locomotion } from '../src/player/Locomotion.js';
import { Stamina } from '../src/player/Stamina.js';
import { config, openWorld, run, sprint, still, walk } from './helpers.js';

const c = config.stamina;
const drained = (fps = 60) => {
  const s = new Stamina(c);
  let seconds = 0;
  while (!s.exhausted && seconds < 60) {
    s.update(1 / fps, { gait: 'sprint' });
    seconds += 1 / fps;
  }
  return { s, seconds };
};

// The body and the stamina working together, as in PlayerController.
function runner() {
  const body = new Locomotion(config);
  const stamina = new Stamina(c);
  const world = openWorld();
  return {
    body,
    stamina,
    go(seconds, intent) {
      run(seconds, 60, (dt) => {
        const wants = intent.sprint && !stamina.exhausted;
        body.step(dt, { ...intent, sprint: wants, limit: stamina.limit(wants ? 'sprint' : 'walk') }, world);
        stamina.update(dt, body);
      });
      return body.speed;
    },
  };
}

describe('stamina', () => {
  it('lasts as long as the config says, at any frame rate', () => {
    expect(drained(60).seconds).toBeCloseTo(c.sprintSeconds, 1);
    expect(drained(30).seconds).toBeCloseTo(c.sprintSeconds, 1);
  });

  it('lets a rested player run for more than ten seconds before anything is felt', () => {
    const s = new Stamina(c);
    run(12, 60, (dt) => s.update(dt, { gait: 'sprint' }));
    expect(s.effort).toBeLessThan(audio.breathing.hardFrom); // no panting
    expect(s.effort).toBeLessThan(config.strain.from); // and the view stays open
    expect(s.limit('sprint')).toBe(1); // at full speed
    run(10, 60, (dt) => s.update(dt, { gait: 'sprint' }));
    expect(s.exhausted).toBe(false);
  });

  it('gives back a good long run after a short walk', () => {
    const { s } = drained();
    let walked = 0;
    for (; s.exhausted; walked += 1 / 60) s.update(1 / 60, { gait: 'walk' });
    expect(walked).toBeLessThan(6);
    let ran = 0;
    for (; !s.exhausted; ran += 1 / 60) s.update(1 / 60, { gait: 'sprint' });
    expect(ran).toBeGreaterThan(9);
  });

  it('drains faster uphill', () => {
    const s = new Stamina(c);
    run(3, 60, (dt) => s.update(dt, { gait: 'sprint', climb: 0.3 }));
    expect(s.level).toBeLessThan(1 - 3 / c.sprintSeconds);
  });

  it('waits a moment, then comes back fully at rest and slower when walking', () => {
    const { s } = drained();
    run(c.recoverDelay * 0.9, 60, (dt) => s.update(dt, { gait: 'still' }));
    expect(s.level).toBe(0);
    run(c.recoverSeconds + c.recoverDelay, 60, (dt) => s.update(dt, { gait: 'still' }));
    expect(s.level).toBe(1);

    const walked = drained().s;
    run(c.recoverSeconds / 2, 60, (dt) => walked.update(dt, { gait: 'walk' }));
    const rested = drained().s;
    run(c.recoverSeconds / 2, 60, (dt) => rested.update(dt, { gait: 'still' }));
    expect(walked.level).toBeLessThan(rested.level * 0.9);
  });

  it('leaves the player exhausted until some strength is back', () => {
    const { s } = drained();
    run(c.recoverDelay + c.recoverSeconds * c.exhaustedUntil * 0.8, 60, (dt) => s.update(dt, { gait: 'still' }));
    expect(s.exhausted).toBe(true);
    run(c.recoverSeconds * c.exhaustedUntil * 0.4, 60, (dt) => s.update(dt, { gait: 'still' }));
    expect(s.exhausted).toBe(false);
  });

  it('does not drain while Shift is held but the player goes nowhere', () => {
    const player = runner();
    player.go(5, { ...still, sprint: true });
    expect(player.stamina.level).toBe(1);
  });
});

describe('speed when tired', () => {
  it('fades near the end of a sprint, then drops below a normal walk', () => {
    const player = runner();
    const fresh = player.go(3, sprint);
    const late = player.go(c.sprintSeconds - 3.4, sprint);
    expect(late).toBeLessThan(fresh * 0.93);
    expect(late).toBeGreaterThan(config.speed.walk * 1.5);
    const spent = player.go(2, sprint); // Shift still held
    expect(player.stamina.exhausted).toBe(true);
    expect(spent).toBeLessThan(config.speed.walk * 0.9);
    expect(spent).toBeGreaterThan(0.8);
  });

  it('comes back to a normal walk and then a sprint', () => {
    const player = runner();
    player.go(c.sprintSeconds + 1, sprint);
    player.go(12, walk);
    expect(player.stamina.exhausted).toBe(false);
    expect(player.go(1, walk)).toBeCloseTo(config.speed.walk, 1);
    expect(player.go(2, sprint)).toBeGreaterThan(config.speed.sprint * 0.75);
  });
});

describe('breath', () => {
  const count = (effort, seconds = 60) => {
    const breath = new Breath(config.breath);
    const parts = [];
    run(seconds, 60, (dt) => {
      const part = breath.update(dt, effort);
      if (part) parts.push(part);
    });
    return parts;
  };

  it('goes in, out, in, out, and quicker with effort', () => {
    const calm = count(0);
    const hard = count(1);
    expect(calm.filter((p) => p === 'in').length).toBeCloseTo(config.breath.calmRate, -1);
    expect(Math.abs(hard.filter((p) => p === 'in').length - config.breath.hardRate)).toBeLessThanOrEqual(1);
    for (const parts of [calm, hard]) parts.forEach((p, i) => i && expect(p).not.toBe(parts[i - 1]));
  });

  it('gets heavy during a sprint and settles afterwards, with a delay', () => {
    const { s } = drained();
    expect(s.effort).toBeGreaterThan(0.7);
    run(2, 60, (dt) => s.update(dt, { gait: 'still' }));
    expect(s.effort).toBeGreaterThan(0.7);
    run(30, 60, (dt) => s.update(dt, { gait: 'still' }));
    expect(s.effort).toBeLessThan(0.1);
  });

  it('keeps the chest between empty and full without jumps', () => {
    const breath = new Breath(config.breath);
    let last = null;
    run(20, 60, (dt) => {
      breath.update(dt, 1);
      expect(breath.chest).toBeGreaterThanOrEqual(0);
      expect(breath.chest).toBeLessThanOrEqual(1);
      if (last !== null) expect(Math.abs(breath.chest - last)).toBeLessThan(0.08);
      last = breath.chest;
    });
  });
});
