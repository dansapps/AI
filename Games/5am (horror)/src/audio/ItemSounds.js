// ItemSounds.js
// @version 0.9.0
// Paper, keys, batteries, drawers, and getting into a hiding place.

const TAKEN = { batteries: 'take-batteries', brassKey: 'take-key', gateKey: 'take-key', truckBattery: 'take-battery', fuelCan: 'take-can' };

export class ItemSounds {
  constructor(bus, audio) {
    const near = (position, gain = 1, more = {}) => ({ position, gain, ...more });
    bus.on('item:taken', ({ kind, position }) => audio.play(TAKEN[kind] ?? 'cloth', near(position)));
    bus.on('pocket:searched', ({ position }) => audio.play('cloth', near(position)));
    bus.on('inventory:shown', ({ shown }) => audio.play('cloth', { gain: shown ? 0.5 : 0.35, pan: -0.3 }));
    bus.on('note:opened', () => audio.play('paper', { pan: -0.15 }));
    bus.on('note:closed', () => audio.play('paper', { gain: 0.6, pan: -0.25, pitch: 0.9 }));
    bus.on('drawer:locked', ({ position }) => audio.play('drawer-locked', near(position)));
    bus.on('drawer:unlocked', ({ position }) => audio.play('drawer-unlock', near(position)));
    bus.on('drawer:started', ({ opening, position }) => audio.play(opening ? 'drawer-open' : 'drawer-shut', near(position, 1, { delay: opening ? 0.05 : 0 })));
    bus.on('flashlight:swap', ({ seconds }) => {
      audio.play('battery-out', { pan: 0.2 });
      audio.play('battery-in', { pan: 0.2, delay: seconds * 0.42 });
      audio.play('battery-close', { pan: 0.2, delay: seconds * 0.74 });
    });
    bus.on('hiding:moved', ({ kind, way, position }) => {
      if (kind === 'wardrobe' || kind === 'locker') {
        audio.play(`${kind}-${way === 'shut' ? 'shut' : 'open'}`, near(position, 0.9));
        if (way !== 'shut') audio.play('cloth', { gain: 0.7, delay: 0.35 });
      } else {
        audio.play('crawl', { gain: way === 'in' ? 1 : 0.8 });
        if (kind === 'log') { // rotten wood and dead leaves
          audio.play('step-leaves', { gain: 0.5, delay: 0.55, pitch: 0.8 });
          audio.play('crawl', { gain: 0.7, delay: 0.8, pitch: 0.92 });
        } else audio.play('board-creak', { gain: 0.7, delay: 0.5, pitch: 0.9 });
      }
    });
  }
}
