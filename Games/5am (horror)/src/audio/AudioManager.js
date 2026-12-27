// AudioManager.js
// @version 0.6.0
// Loads and plays every sound. Other systems never touch the browser's audio:
// they emit events, and small listeners such as Footsteps.js call play().

import { listFiles, loadBytes } from '../core/assets.js';
import { clamp, createRandom } from '../core/math.js';

const RATE = 44100;
const LOOP_LAP = 0.25; // seconds of overlap at each end of a loop, as in tools/prepare_forest_audio.py

// Where the sound really starts, so silence at the front of a file adds no delay.
export function findStart(samples, threshold = 0.004) {
  for (let i = 0; i < samples.length; i++) if (Math.abs(samples[i]) > threshold) return Math.max(0, i - 40);
  return 0;
}

// Turns "sfx/step-*" into the files that match it.
export function matchFiles(pattern, files) {
  const [before, after] = pattern.split('*');
  if (after === undefined) return files.filter((f) => f.replace(/\.\w+$/, '') === pattern);
  return files.filter((f) => f.startsWith(before) && f.replace(/\.\w+$/, '').endsWith(after));
}

// Leaves quiet and normal sound alone and bends only the loudest peaks, so the
// first instant of a slam, too quick for a limiter, still cannot clip.
export function ceilingCurve(from = 0.8, most = 0.98, points = 2049) {
  return Float32Array.from({ length: points }, (_, i) => {
    const x = (i / (points - 1)) * 4 - 2; // the node's input is halved to reach up to 2
    const size = Math.abs(x);
    return Math.sign(x) * (size <= from ? size : from + (most - from) * Math.tanh((size - from) / (most - from)));
  });
}

// What trees send back of a loud sound: no walls, so no clear repeats, only a
// scatter of dull, late reflections that thin out over a second and a half.
function forestEcho(context, seconds = 1.7) {
  const random = createRandom(5);
  const length = Math.round(seconds * context.sampleRate);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let side = 0; side < 2; side++) {
    const samples = buffer.getChannelData(side);
    let soft = 0;
    for (let i = 0; i < length; i++) {
      const t = i / context.sampleRate;
      const build = Math.min(1, Math.max(0, (t - 0.018) / 0.07));
      const hit = random.chance(0.035 + 0.1 * t) ? random.range(-1, 1) : 0;
      soft += (hit - soft) * (0.42 * Math.exp(-t * 1.9) + 0.05); // later ones are duller
      samples[i] = soft * build * Math.exp(-t * 3.4);
    }
  }
  return buffer;
}

export class AudioManager {
  #sounds = new Map();
  #userVolume = 1;

  constructor(bus, config) {
    this.config = config;
    this.context = null;
    bus.on('settings:changed', ({ volume }) => {
      this.#userVolume = volume;
      this.#setMaster();
    });
    bus.on('game:state', ({ state }) => {
      if (state === 'playing') this.context?.resume();
      else this.context?.suspend();
    });
    bus.on('player:moved', ({ eye, yaw, pitch }) => this.#listenFrom(eye, yaw, pitch));
    // Browsers only allow sound after a click or key press.
    const unlock = () => this.#unlock();
    addEventListener('pointerdown', unlock, { once: true });
    addEventListener('keydown', unlock, { once: true });
  }

  // Adds sounds to the list in audio.json. Call it before load().
  define(sounds) {
    this.config = { ...this.config, sounds: { ...this.config.sounds, ...sounds } };
  }

  async load() {
    const files = listFiles('audio').map((path) => path.replace(/^audio\//, ''));
    const decoder = new OfflineAudioContext(1, 1, RATE);
    const decoded = new Map();
    const decode = (file) => {
      if (!decoded.has(file)) {
        decoded.set(file, loadBytes(`audio/${file}`).then((bytes) => decoder.decodeAudioData(bytes)).then((buffer) => ({
          buffer, start: findStart(buffer.getChannelData(0)) / buffer.sampleRate,
        })));
      }
      return decoded.get(file);
    };
    await Promise.all(Object.entries(this.config.sounds).map(async ([name, sound]) => {
      const matches = sound.files.flatMap((pattern) => matchFiles(pattern, files));
      if (!matches.length) throw new Error(`No files in public/audio match "${sound.files}" for the sound "${name}"`);
      this.#sounds.set(name, { ...sound, takes: await Promise.all(matches.map(decode)), last: -1 });
    }));
  }

  #unlock() {
    if (this.context) return;
    const context = new AudioContext({ latencyHint: 'interactive' });
    this.context = context;
    // A limiter on the way out, so a scream over a twig snap cannot clip.
    const limiter = new DynamicsCompressorNode(context, { threshold: -10, knee: 8, ratio: 8, attack: 0.002, release: 0.16 });
    this.master = new GainNode(context);
    this.out = new WaveShaperNode(context, { curve: ceilingCurve() });
    this.master.connect(limiter).connect(new GainNode(context, { gain: 0.5 })).connect(this.out).connect(context.destination);
    this.echo = new ConvolverNode(context, { buffer: forestEcho(context) });
    this.echo.connect(this.master);
    this.buses = {};
    for (const name of Object.keys(this.config.volume)) {
      if (name === 'master') continue;
      this.buses[name] = new GainNode(context, { gain: this.config.volume[name] });
      this.buses[name].connect(this.master);
    }
    this.#setMaster();
  }

  #setMaster() {
    if (!this.master) return;
    this.master.gain.setTargetAtTime(this.config.volume.master * this.#userVolume, this.context.currentTime, 0.03);
  }

  #listenFrom(eye, yaw, pitch) {
    if (!this.context) return;
    const { listener } = this.context;
    const ahead = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    const up = [Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch)];
    if (listener.positionX) {
      const at = this.context.currentTime;
      [eye.x, eye.y, eye.z].forEach((v, i) => listener[`position${'XYZ'[i]}`].setTargetAtTime(v, at, 0.02));
      ahead.forEach((v, i) => listener[`forward${'XYZ'[i]}`].setTargetAtTime(v, at, 0.02));
      up.forEach((v, i) => listener[`up${'XYZ'[i]}`].setTargetAtTime(v, at, 0.02));
    } else {
      listener.setPosition(eye.x, eye.y, eye.z);
      listener.setOrientation(...ahead, ...up);
    }
  }

  // Plays one take of a sound. Give a position to place it in the world, or a
  // pan from -1 (left) to 1 (right) for the player's own sounds.
  //   nearest  how close, in metres, it is as loud as the recording
  //   echo     how much of it the forest throws back
  //   take     which recording, instead of a random one
  // A sound with "loop" in audio.json repeats until stop() is called on what this
  // returns. Returns null while the browser does not allow sound yet.
  play(name, { gain = 1, pitch = 1, pan = 0, position = null, muffle = 0, bus = 'effects', delay = 0, nearest = this.config.distance.nearest, echo = 0, take: chosen = null } = {}) {
    const sound = this.#sounds.get(name);
    if (!sound) throw new Error(`Unknown sound "${name}". Add it to audio.json.`);
    if (this.context?.state !== 'running') return null;
    const { context } = this;

    let pick = Math.floor(Math.random() * sound.takes.length);
    if (chosen !== null) pick = chosen % sound.takes.length;
    else if (pick === sound.last) pick = (pick + 1) % sound.takes.length;
    sound.last = pick;
    const take = sound.takes[pick];
    const spread = (amount = 0) => 1 + (Math.random() * 2 - 1) * amount;

    const source = new AudioBufferSourceNode(context, { buffer: take.buffer, playbackRate: pitch * spread(sound.pitchSpread) });
    const level = new GainNode(context, { gain: gain * (sound.gain ?? 1) * spread(sound.gainSpread) });
    const filter = muffle ? new BiquadFilterNode(context, { type: 'lowpass', frequency: muffle, Q: 0.4 }) : null;
    let end = source.connect(level);
    if (filter) end = end.connect(filter);
    if (echo) end.connect(new GainNode(context, { gain: echo })).connect(this.echo);
    if (position) {
      const { farthest, rolloff } = this.config.distance;
      end = end.connect(new PannerNode(context, {
        panningModel: 'HRTF', distanceModel: 'inverse', refDistance: nearest, maxDistance: farthest, rolloffFactor: rolloff,
        positionX: position.x, positionY: position.y, positionZ: position.z,
      }));
    } else if (pan) end = end.connect(new StereoPannerNode(context, { pan: clamp(pan, -1, 1) }));
    end.connect(this.buses[bus]);
    let from = take.start;
    if (sound.loop) {
      // The recording holds its loop once, plus a bit of overlap at both ends.
      from = LOOP_LAP / 2;
      Object.assign(source, { loop: true, loopStart: from, loopEnd: from + sound.loop });
      from += Math.random() * sound.loop;
    }
    source.start(context.currentTime + delay, from);
    const stop = (fade = 0.02) => {
      level.gain.cancelScheduledValues(context.currentTime);
      level.gain.setTargetAtTime(0, context.currentTime, fade / 3);
      source.stop(context.currentTime + fade * 2);
    };
    return { source, level, filter, stop, length: sound.loop ? Infinity : (take.buffer.duration - take.start) / source.playbackRate.value };
  }
}
