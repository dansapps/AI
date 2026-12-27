// TalkBar.js
// @version 0.11.0
// The bar at the bottom of the screen while somebody talks to the player: who seems to
// speak, each word as it is said, and what the player can say, on the keys 1 to 4.
// It goes by the voice alone, as anybody would who listens, so it is taken in
// whenever the player is. The letters lose their hold as the mimic does.

const KEYS = ['answer1', 'answer2', 'answer3', 'answer4'];

// When each word begins if the recording does not say: by the length of the words.
export function spread(words, seconds) {
  const size = words.map((word) => word.length + (/[.,?!]$/.test(word) ? 5 : 1));
  const all = size.reduce((sum, n) => sum + n, 0) - 4;
  let before = 0;
  return size.map((n) => ((before += n) - n) / all * seconds);
}

export class TalkBar {
  #coming = []; // words still to be said: { element, at }
  #time = 0; // since the line began
  #who = null; // the voice whose words are on the bar
  #letters = 0;
  #answers = 0; // how many are on offer
  #left = null; // seconds until the bar goes, once the talk is over

  open = false;

  constructor(bus, config, keys) {
    this.bus = bus;
    this.config = config;
    this.root = document.getElementById('talk');
    [this.name, this.speech, this.list] = ['h2', 'p', 'ol'].map((tag) => this.root.querySelector(tag));
    this.labels = KEYS.map((key) => keys[key][0].replace(/^Digit|^Key/, ''));

    bus.on('talk:started', () => this.#start());
    bus.on('talk:said', (said) => this.#say(said));
    bus.on('talk:offered', ({ answers }) => this.#offer(answers));
    bus.on('talk:ended', ({ thought }) => {
      this.#offer([]);
      if (this.open) this.#left = config.lingers;
      if (thought) bus.emit('story:think', { name: thought, after: config.thoughtAfter });
    });
    bus.on('mimic:call', ({ line }) => line === null && (this.#coming = [])); // cut off in the middle of a word
    bus.on('mimic:moved', ({ strain }) => {
      if (this.open) this.root.style.setProperty('--strain', strain.toFixed(2));
    });
    bus.on('input:action', ({ action }) => {
      const index = KEYS.indexOf(action);
      if (index >= 0 && index < this.#answers) bus.emit('talk:answered', { index });
    });
    for (const over of ['mimic:caught', 'mimic:sleep', 'story:begin']) bus.on(over, () => this.close());
  }

  #start() {
    this.#who = this.#left = null;
    this.#coming = [];
    this.name.textContent = '';
    this.speech.replaceChildren();
    this.#offer([]);
    this.open = true;
  }

  close() {
    this.open = false;
    this.#left = null;
    this.#coming = [];
    this.#offer([]);
    this.root.classList.remove('shown');
  }

  // The same voice goes on where it was; another one, or too many words, begins afresh.
  #say({ who, name, text, seconds, beats, pitch = 1 }) {
    if (who !== this.#who || name !== this.name.textContent || this.#letters + text.length > this.config.letters) {
      this.speech.replaceChildren();
      this.#letters = 0;
    }
    this.#who = this.root.dataset.who = who;
    this.name.textContent = name;
    this.#letters += text.length;
    this.root.classList.add('shown');
    this.#coming = [];
    this.#time = 0;
    const words = text.split(' ');
    const times = beats ?? spread(words, seconds);
    words.forEach((word, i) => {
      const element = document.createElement('span');
      element.textContent = word;
      // Which way this word gives when the strain grows.
      element.style.setProperty('--tilt', (Math.random() * 2 - 1).toFixed(2));
      element.style.setProperty('--drop', (Math.random() * 2 - 1).toFixed(2));
      this.speech.append(element, ' ');
      this.#coming.push({ element, at: times[i] / pitch });
    });
  }

  #offer(answers) {
    this.#answers = answers.length;
    this.list.classList.toggle('shown', answers.length > 0);
    if (!answers.length) return; // the old ones stay in place while they fade out
    this.list.replaceChildren(...answers.map((text, i) => {
      const item = document.createElement('li');
      const key = document.createElement('kbd');
      key.textContent = this.labels[i];
      item.append(key, ` ${text}`);
      return item;
    }));
  }

  update(dt, game) {
    if (game.state !== 'playing') return;
    this.#time += dt;
    while (this.#coming.length && this.#coming[0].at <= this.#time) this.#coming.shift().element.classList.add('said');
    if (this.#left !== null && (this.#left -= dt) <= 0) this.close();
  }
}
