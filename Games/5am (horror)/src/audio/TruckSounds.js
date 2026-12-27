// TruckSounds.js
// @version 0.11.0
// The truck and the gate: hood, battery, fuel, padlock, doors, the starter, the
// engine that follows the gas, the road, and the radio in the dash.

import { clamp, lerp, smoothstep } from '../core/math.js';

const RECORDED = { idle: 720, pull: 2160 }; // the speeds in tools/prepare_truck_sounds.py

export class TruckSounds {
  #loops = new Map(); // name: what audio.play returned
  #radio = null;
  #since = 0; // when the engine caught

  constructor(bus, audio, config) {
    this.audio = audio;
    this.config = config;
    const near = (position, more = {}) => ({ position, ...more });

    bus.on('truck:hood', ({ way, position }) => audio.play(`hood-${way}`, near(position, { nearest: 2, echo: way === 'drop' ? 0.45 : 0.1 })));
    bus.on('truck:work', (work) => this.#work(work));
    bus.on('truck:fitted', ({ kind, position }) => audio.play(kind === 'fuelCan' ? 'fuel-can' : 'battery-in-place', near(position)));
    bus.on('truck:door', ({ way, position }) => audio.play(`truck-door-${way}`, near(position, { nearest: 2, delay: way === 'shut' ? 0.24 : 0, echo: 0.25 })));
    bus.on('truck:key', ({ way }) => this.#key(way));
    bus.on('truck:engine', (engine) => this.#run(engine));
    bus.on('truck:window', ({ position, whole }) => {
      if (whole) return;
      audio.play('glass-break', near(position, { nearest: 2.5, echo: 0.3 }));
      audio.play('truck-hit', { gain: 0.8, echo: 0.3 });
    });
    bus.on('truck:hit', () => audio.play('truck-hit', { echo: 0.3 }));
    bus.on('truck:radio', ({ line }) => this.#speak(line));

    bus.on('gate:unlocked', ({ position }) => audio.play('padlock', near(position)));
    bus.on('gate:moved', (gate) => this.#swing(gate));
    bus.on('gate:opened', ({ position }) => {
      this.#stop('gate-swing', 0.15);
      audio.play('gate-stop', near(position, { nearest: 3, echo: 0.6 }));
    });
    // Whatever begins now, nothing of this goes on from before.
    bus.on('story:chapter', ({ chapter }) => chapter !== 'escape' && this.#hush());
  }

  // Starts a loop once, and returns it. Null before the browser allows sound.
  #loop(name, options) {
    if (!this.#loops.has(name)) {
      const playing = this.audio.play(name, options);
      if (playing) this.#loops.set(name, playing);
    }
    return this.#loops.get(name) ?? null;
  }

  #stop(name, fade = 0.1) {
    this.#loops.get(name)?.stop(fade);
    this.#loops.delete(name);
  }

  #hush() {
    for (const name of [...this.#loops.keys()]) this.#stop(name);
    this.#speak(null);
  }

  #work({ kind, going, amount, position }) {
    const fuel = kind === 'fuelCan';
    const name = fuel ? 'fuel-pour' : 'battery-work';
    if (!going) return this.#stop(name, 0.12);
    if (fuel) this.audio.play('fuel-cap', { position });
    // The tank sounds fuller the more is in it.
    this.#loop(name, { position, delay: fuel ? 0.3 : 0.1, pitch: fuel ? lerp(0.92, 1.12, amount) : 1, nearest: 1.8 });
  }

  // open and speed 0: somebody shook it, and it is still locked.
  #swing({ open, speed, position }) {
    if (!open && !speed) return this.audio.play('gate-rattle', { position, nearest: 2, echo: 0.3 });
    if (!speed) return this.#stop('gate-swing', 0.3);
    const swing = this.#loop('gate-swing', { position, gain: 0.0001, nearest: 3, echo: 0.35 });
    if (!swing) return;
    const quick = clamp(speed / 26, 0, 1); // 26 degrees a second is as fast as it goes
    this.#set(swing.level.gain, this.config.swing * quick, 0.12);
    this.#set(swing.source.playbackRate, lerp(0.72, 1.05, quick), 0.15);
  }

  #set(param, value, soon) {
    param.setTargetAtTime(value, this.audio.context.currentTime, soon);
  }

  // The key and the starter are right in front of the player.
  #key(way) {
    const { audio } = this;
    if (way === 'click') audio.play('engine-click', { pan: -0.1 });
    if (way === 'crank') {
      audio.play('engine-key', { pan: 0.1 });
      const crank = this.#loop('engine-crank', { delay: 0.08, pitch: 0.8 });
      if (crank) this.#set(crank.source.playbackRate, 1, 0.5);
      return;
    }
    this.#stop('engine-crank', 0.06);
    if (way === 'die') audio.play('engine-cough');
    if (way === 'catch') {
      audio.play('engine-catch');
      this.#since = audio.context?.currentTime ?? 0;
    }
    if (way === 'stall') audio.play('engine-stall');
  }

  #run({ running, revs, gas, speed }) {
    const names = ['engine-idle', 'engine-pull', 'truck-road'];
    if (!running) return names.forEach((name) => this.#stop(name, 0.08));
    const [idle, pull, road] = names.map((name, i) => this.#loop(name, { gain: 0.0001, muffle: i < 2 ? 900 : 0 }));
    if (!idle || !pull || !road) return;
    const { rpm, mix, gain, muffle, road: tyres, comes } = this.config;
    const turning = lerp(...rpm, revs);
    const share = smoothstep(...mix, turning);
    const loud = lerp(...gain, gas ? 1 : 0) * smoothstep(...comes, this.audio.context.currentTime - this.#since);
    this.#set(idle.source.playbackRate, turning / RECORDED.idle, 0.09);
    this.#set(pull.source.playbackRate, turning / RECORDED.pull, 0.09);
    this.#set(idle.level.gain, loud * Math.sqrt(1 - share) , 0.08);
    this.#set(pull.level.gain, loud * Math.sqrt(share) , 0.08);
    for (const { filter } of [idle, pull]) this.#set(filter.frequency, lerp(...muffle, gas ? 1 : 0), 0.12);
    const rolling = clamp(speed / tyres.full, 0, 1.2);
    this.#set(road.level.gain, tyres.gain * rolling, 0.15);
    this.#set(road.source.playbackRate, lerp(0.7, 1.1, rolling), 0.2);
  }

  // line null switches it off. It moves along with the player, so it has no place in the world.
  #speak(line) {
    this.#radio?.stop(0.02);
    this.#radio = null;
    if (!line) return;
    this.audio.play('radio-on', { pan: 0.35, gain: 0.8 });
    this.#radio = this.audio.play(line, { pan: 0.35, bus: 'voices', delay: 0.35 });
  }
}
