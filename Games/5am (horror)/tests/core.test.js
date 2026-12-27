// core.test.js
// @version 0.1.0
import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../src/core/EventBus.js';
import { createNoise, createRandom, damp } from '../src/core/math.js';

describe('EventBus', () => {
  it('delivers events until the listener is removed', () => {
    const bus = new EventBus();
    const heard = vi.fn();
    const stop = bus.on('player:stance', heard);
    bus.emit('player:stance', { stance: 'crouch' });
    stop();
    bus.emit('player:stance', { stance: 'stand' });
    expect(heard.mock.calls).toEqual([[{ stance: 'crouch' }]]);
  });

  it('refuses event names that are not on the list', () => {
    const bus = new EventBus();
    expect(() => bus.emit('player:footstpe')).toThrow(/Unknown event/);
    expect(() => bus.on('nope', () => {})).toThrow(/Unknown event/);
  });
});

describe('math', () => {
  it('eases by the same amount at any frame rate', () => {
    const after = (fps) => {
      let v = 0;
      for (let i = 0; i < fps; i++) v = damp(v, 10, 3, 1 / fps);
      return v;
    };
    expect(after(30)).toBeCloseTo(after(144), 6);
  });

  it('gives the same random numbers and noise for the same seed', () => {
    expect(createRandom(7).next()).toBe(createRandom(7).next());
    expect(createNoise(7)(1.3, 4.2)).toBe(createNoise(7)(1.3, 4.2));
    expect(createNoise(7)(1.3, 4.2)).not.toBe(createNoise(8)(1.3, 4.2));
  });
});
