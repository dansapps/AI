// MimicVoice.js
// @version 0.9.0
// Plays what the mimic calls out or says to the player. The hunting behaviour
// decides which line, when and from where, and sends "mimic:call"; this answers
// with "mimic:spoke" the moment it can be heard. The same line always sounds
// exactly the same, unless the strain of a talk drags its voice down.

const ALMOST = 0.1; // with less than this to go, the next line may follow

export class MimicVoice {
  #playing = null;
  #left = 0;

  line = null; // what it is saying now

  constructor(bus, audio, outdoors, config) {
    this.bus = bus;
    this.audio = audio;
    this.outdoors = outdoors;
    this.config = config;
    audio.define(Object.fromEntries(Object.keys(config.lines).map((line) => [`voice-${line}`, { files: [`voices/${line}`] }])));
    bus.on('mimic:call', (call) => (call.line === null ? this.#cut() : this.#speak(call)));
  }

  #speak({ line, position = null, strength = 1, pitch = 1 }) {
    const about = this.config.lines[line];
    if (!about) throw new Error(`Unknown line "${line}". Add it to voices.json or talk.json.`);
    if (this.line && this.#left > ALMOST) return;
    // Talking quietly carries less far and leaves no echo.
    const loud = Math.min(1, strength);
    const carry = Math.max(0.8, about.carry * strength);
    const name = `voice-${line}`;
    this.#playing = position
      ? this.outdoors.play(name, { ...position }, { bus: 'voices', carry, pitch, gain: 0.55 + 0.45 * loud, echo: this.config.echo * 2 * loud })
      : this.audio.play(name, { bus: 'voices', gain: 0.6, muffle: 5200, echo: this.config.echo }); // nowhere in particular: on a black screen
    this.line = line;
    this.#left = about.seconds / pitch;
    this.bus.emit('mimic:spoke', { line, position, seconds: this.#left, noise: about.noise * loud });
  }

  #cut() {
    this.#playing?.stop(0.03);
    this.#playing = null;
    this.line = null;
  }

  update(dt) {
    if (!this.line) return;
    this.#left -= dt;
    if (this.#left <= 0) this.line = this.#playing = null;
  }
}
