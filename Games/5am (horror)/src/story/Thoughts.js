// Thoughts.js
// @version 0.11.0
// What goes through the player's head, muttered under their breath: the words on the
// screen and the voice. One at a time, never while somebody talks to them, and never the
// same one twice, unless whoever sends it says so. A new game starts afresh.

const PAUSE = 0.7; // seconds between two thoughts
const AFTER_TALK = 1.4;

export class Thoughts {
  #waiting = []; // { name, left, again }
  #heard = new Set();
  #busy = 0; // seconds until the next one may come
  #talk = false;
  #voice = null;

  constructor(bus, audio, { lines }) {
    this.bus = bus;
    this.audio = audio;
    this.lines = lines;
    this.root = document.getElementById('thought');
    audio.define(Object.fromEntries(Object.keys(lines).map((name) => [`think-${name}`, { files: [`voices/think-${name}`], gain: 0.62 }])));
    bus.on('story:think', (thought) => this.#add(thought));
    bus.on('talk:started', () => (this.#talk = true));
    bus.on('talk:ended', () => {
      this.#talk = false;
      this.#busy = Math.max(this.#busy, AFTER_TALK);
    });
    bus.on('story:caption', ({ seconds }) => (this.#busy = Math.max(this.#busy, seconds + PAUSE)));
    bus.on('story:chapter', ({ chapter, fresh }) => {
      if (fresh) this.#heard.clear();
      if (fresh || chapter === 'caught' || chapter === 'escape') this.hush();
    });
  }

  heard(name) {
    return this.#heard.has(name);
  }

  // now: it cannot wait, and whatever was on their mind before is gone.
  #add({ name, after = 0, again = false, now = false }) {
    if (!this.lines[name]) throw new Error(`Unknown thought "${name}". Add it to thoughts.json.`);
    if (this.#waiting.some((other) => other.name === name) || (!again && this.#heard.has(name))) return;
    if (now) this.hush();
    this.#waiting.push({ name, left: after, again });
  }

  hush() {
    this.#waiting = [];
    this.#voice?.stop(0.15);
    this.#voice = null;
    this.#busy = this.#left = 0;
    this.#talk = false;
    this.root.classList.remove('shown');
  }

  #left = 0; // seconds until the words go

  update(dt, game) {
    if (game.state !== 'playing') return;
    if (this.#left > 0 && (this.#left -= dt) <= 0) this.root.classList.remove('shown');
    this.#busy -= dt;
    for (const thought of this.#waiting) thought.left -= dt;
    if (this.#busy > 0 || this.#talk) return;
    const next = this.#waiting.reduce((first, thought) => (thought.left <= 0 && !(first?.left <= thought.left) ? thought : first), null);
    if (!next) return;
    this.#waiting.splice(this.#waiting.indexOf(next), 1);
    const { name } = next;
    const { text, seconds } = this.lines[name];
    this.#heard.add(name);
    this.#busy = seconds + PAUSE;
    this.#left = seconds + 1.1;
    this.#voice = this.audio.play(`think-${name}`, { bus: 'voices' });
    this.root.textContent = text;
    this.root.classList.add('shown');
    this.bus.emit('story:thought', { name, text, seconds });
  }
}
