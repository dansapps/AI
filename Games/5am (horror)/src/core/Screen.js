// Screen.js
// @version 0.9.0
// The start and pause screens, and the settings on them. Nothing here is
// drawn while you play.

import { clamp } from './math.js';

const SAVED = 'horror-game-settings';

export class Screen {
  #hours = 5; // what the clock says
  #caught = 0; // how often, since the evening

  settings = { mouseSpeed: 1, headBob: 1, volume: 1, brightness: 1 };

  constructor(bus, input, game) {
    this.bus = bus;
    this.input = input;
    this.game = game;
    this.root = document.getElementById('screen');
    this.button = document.getElementById('play');
    this.other = document.getElementById('skip'); // straight to 5 AM
    this.note = document.getElementById('note');

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) this.settings.headBob = 0.3;
    this.#load();
    for (const slider of this.root.querySelectorAll('input[type=range]')) {
      slider.value = this.settings[slider.name] * 100;
      slider.addEventListener('input', () => {
        this.settings[slider.name] = clamp(slider.value / 100, 0, 2);
        this.#save();
        this.bus.emit('settings:changed', { ...this.settings });
      });
    }
    this.button.addEventListener('click', () => this.#play());
    this.other.addEventListener('click', () => {
      bus.emit('story:begin', { chapter: 'night' });
      this.#play();
    });
    bus.on('game:state', ({ state }) => this.#show(state));
    bus.on('story:time', ({ hours }) => (this.#hours = hours));
    bus.on('mimic:caught', () => this.#caught++);
    bus.on('story:escaped', () => this.#won());
  }

  // Call once everything has loaded.
  ready() {
    this.bus.emit('settings:changed', { ...this.settings });
    this.button.disabled = this.other.disabled = false;
    this.button.textContent = 'Click to start';
    this.root.dataset.ready = '';
    this.button.focus({ preventScroll: true, focusVisible: false });
    if (matchMedia('(hover: none) and (pointer: coarse)').matches) this.#say('This game needs a keyboard and a mouse. Open it on a computer to play.');
  }

  fail(message) {
    this.button.hidden = this.other.hidden = true;
    this.#say(message);
  }

  #say(message) {
    this.note.textContent = message;
    this.note.hidden = false;
  }

  async #play() {
    this.note.hidden = true;
    const result = await this.input.capture();
    if (result === 'retry') {
      this.#say('The browser needs a second after Esc. Click again.');
      return;
    }
    document.body.dataset.look = result;
    this.game.setState('playing');
  }

  #show(state) {
    this.root.hidden = state === 'playing';
    this.root.dataset.state = state;
    if (state === 'playing') return;
    const paused = state === 'paused';
    this.button.textContent = paused ? 'Click to continue' : 'Click to start';
    this.other.textContent = paused ? 'Start over from 5 AM' : 'Skip to 5 AM';
    this.button.focus({ preventScroll: true, focusVisible: false });
  }

  // Back to the start, with everything as it was in the evening.
  #won() {
    const minutes = Math.floor(this.#hours * 60);
    const times = ['It never caught you.', 'It caught you once before that.', 'It caught you twice before that.'][this.#caught] ?? `It caught you ${this.#caught} times before that.`;
    this.#caught = 0;
    this.bus.emit('story:begin', { chapter: 'evening' });
    this.game.setState('menu');
    this.input.release();
    this.#say(`You drove out at ${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')} AM. ${times}`);
  }

  // Remembering settings is a convenience: some pages may not store anything.
  #load() {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVED));
      for (const key in this.settings) {
        if (Number.isFinite(saved?.[key])) this.settings[key] = clamp(saved[key], 0, 2);
      }
    } catch {
      // Keep the defaults.
    }
  }

  #save() {
    try {
      localStorage.setItem(SAVED, JSON.stringify(this.settings));
    } catch {
      // The settings still apply until the page closes.
    }
  }
}
