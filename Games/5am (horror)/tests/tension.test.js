// tension.test.js
// @version 0.8.0
import { describe, expect, it } from 'vitest';
import config from '../src/config/tension.json';
import { EventBus } from '../src/core/EventBus.js';
import { Tension } from '../src/tension/Tension.js';

function feel(mimic, seconds = 8, before = null) {
  const bus = new EventBus();
  const tension = new Tension(bus, config);
  const beats = [];
  let screen = null;
  let time = 0;
  bus.on('tension:beat', (beat) => beats.push({ ...beat, time }));
  bus.on('screen:effect', (effect) => (screen = effect));
  const live = (state, length) => {
    bus.emit('mimic:moved', { active: true, distance: 60, unfold: 0, watched: false, state: 'patrol', ...state });
    for (const end = time + length; time < end; time += 1 / 60) tension.update(1 / 60);
  };
  if (before) live(before, 5);
  beats.length = 0;
  const from = time;
  live(mimic, seconds);
  return { level: tension.level, beats, rate: (beats.length / (time - from)) * 60, screen };
}

describe('tension', () => {
  it('is calm and silent when the mimic is far away or asleep', () => {
    expect(feel({ distance: 45 })).toMatchObject({ level: 0, beats: [] });
    expect(feel({ active: false, distance: 1, unfold: 1 }).level).toBe(0);
  });

  it('grows as it comes closer, more for the true form than for the Hiker', () => {
    const at = (distance, unfold) => feel({ distance, unfold }).level;
    expect(at(6, 1)).toBeGreaterThan(at(14, 1));
    expect(at(14, 1)).toBeGreaterThan(at(26, 1));
    expect(at(5, 1)).toBeGreaterThan(at(5, 0));
    expect(at(5, 0)).toBeGreaterThan(0.1);
  });

  it('races when hunted', () => {
    const hunted = feel({ distance: 12, unfold: 1, state: 'hunt' });
    expect(hunted.rate).toBeGreaterThan(105);
    expect(hunted.rate).toBeLessThan(155);
    expect(hunted.screen.vignette).toBeGreaterThan(0.1);
    expect(hunted.screen.sway).toBeGreaterThan(0.2);
  });

  it('rises at once and takes a while to settle', () => {
    expect(feel({ distance: 3, unfold: 1, state: 'hunt' }, 1).level).toBeGreaterThan(0.9);
    expect(feel({ distance: 60 }, 2, { distance: 3, unfold: 1, state: 'hunt' }).level).toBeGreaterThan(0.6);
    expect(feel({ distance: 60 }, 14, { distance: 3, unfold: 1, state: 'hunt' }).level).toBe(0);
  });
});
