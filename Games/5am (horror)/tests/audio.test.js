// audio.test.js
// @version 0.1.0
import { describe, expect, it } from 'vitest';
import files from 'virtual:game-files';
import { findStart, matchFiles } from '../src/audio/AudioManager.js';
import audioConfig from '../src/config/audio.json';

const sounds = Object.keys(files).filter((f) => f.startsWith('audio/')).map((f) => f.slice(6));

describe('sound files', () => {
  it('finds several takes for every sound in audio.json', () => {
    for (const [name, sound] of Object.entries(audioConfig.sounds)) {
      const takes = sound.files.flatMap((p) => matchFiles(p, sounds));
      expect(takes.length, name).toBeGreaterThan(0);
    }
    expect(matchFiles('sfx/step-leaves-*', sounds).length).toBeGreaterThanOrEqual(6);
  });

  it('skips silence at the front of a recording', () => {
    const samples = new Float32Array(1000);
    samples[600] = 0.5;
    expect(findStart(samples)).toBe(560);
    expect(findStart(new Float32Array(10))).toBe(0);
  });
});
