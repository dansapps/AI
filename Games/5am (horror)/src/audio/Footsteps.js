// Footsteps.js
// @version 0.1.0
// Plays the sound of each step: what you walk on, how fast, and whether you are
// pushing through branches.

export class Footsteps {
  constructor(bus, audio, config) {
    bus.on('player:footstep', (step) => {
      const { gain, pitch, muffle } = config[step.gait];
      const pan = step.foot === 'left' ? -config.sidePan : config.sidePan;
      audio.play(`step-${step.surface}`, { gain: gain * step.strength, pitch, muffle, pan });
      if (step.brush > 0.15) audio.play('brush', { gain: step.brush * (0.35 + gain * 0.65), pan: -pan * 2, muffle: muffle * 1.2 });
      if (step.twig) audio.play('twig', { gain: 0.45 + gain * 0.55, pan: pan * 1.5 });
    });
  }
}
