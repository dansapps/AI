// ReachSounds.js
// @version 0.9.0
// The mimic at a window of the cabin, as heard from inside: its wet breath, the
// wall complaining when it leans in, and its hand feeling its way over the
// boards. And the moment it has you.

const between = ([least, most]) => least + Math.random() * (most - least);

export class ReachSounds {
  #mimic = null;
  #act = null; // what it was doing at a window a moment ago
  #next = 0;

  constructor(bus, audio, config) {
    this.audio = audio;
    this.config = config;
    bus.on('mimic:moved', (state) => (this.#mimic = state));
    bus.on('mimic:caught', (grip) => this.#caught(grip));
  }

  #play([name, gain, pitch], position, more = {}) {
    this.audio.play(name, { position: { ...position }, gain, pitch, ...more });
  }

  update(dt) {
    const { active, act, window, lookAt } = this.#mimic ?? {};
    const doing = active && window ? act : null;
    const { breath, every, hand, lean } = this.config;
    if (doing !== this.#act) {
      this.#act = doing;
      this.#next = doing === 'reach' ? every.hand[1] : every.breath[0] / 2;
      if (doing === 'reach') lean.forEach((sound) => this.#play(sound, window));
    }
    if (doing !== 'listen' && doing !== 'reach') return;
    this.#next -= dt;
    if (this.#next > 0) return;
    this.#next = between(doing === 'reach' ? every.hand : every.breath);
    if (doing === 'reach') this.#play(hand, lookAt ?? window);
    else this.#play(breath, window);
  }

  #caught({ position, window, spot }) {
    const { grab, wood } = this.config;
    if (spot?.kind === 'wardrobe' || spot?.kind === 'locker') wood.forEach((sound) => this.#play(sound, spot.position));
    grab.forEach(([name, gain, pitch, delay]) => this.audio.play(name, { gain, pitch, delay }));
  }
}
