// Radio.js
// @version 0.9.0
// The two-way radio on the desk. It plays what is said over it, one line after
// another, with the words on the screen.

import { distance, meetsBox } from '../interaction/aim.js';

const PLACE = { at: [-0.15, 0.86, -2.55], half: [0.2, 0.13, 0.14] }; // in the cabin's own metres
const PAUSE = 0.9; // seconds between two lines

export class Radio {
  #queue = []; // { wait, line } or { wait, call }
  #voice = null; // the recording that plays right now

  talking = false;

  constructor(bus, audio, captions) {
    this.bus = bus;
    this.audio = audio;
    this.captions = captions;
    this.answer = () => ''; // what comes of calling, in words, or '' if a talk begins; set by the story
    bus.on('world:ready', ({ cabin: { frame, floor } }) => {
      const { at, half } = PLACE;
      this.position = { ...frame.toWorld(at[0], at[2]), y: floor + at[1] };
      const target = { ...this.position, halfX: half[0], halfY: half[1], halfZ: half[2], angle: frame.angle };
      bus.emit('use:offer', {
        thing: {
          id: 'radio',
          solid: null,
          aim: (eye, look, reach) => {
            const away = meetsBox(eye, look, target);
            return away === null || away > reach ? null : { distance: away, plain: false };
          },
          near: (eye) => distance(eye, target),
          words: () => ({ name: 'radio', use: { tap: 'call Walt' } }),
          tap: () => {
            if (this.talking) return;
            const text = this.answer();
            if (!text) return;
            this.#click('radio-on');
            bus.emit('use:say', { text });
          },
        },
      });
    });
  }

  // Says the lines after some seconds, then calls `then`. It waits for a talk
  // that is going on, but not for one that has yet to begin.
  say(lines, { after = 0, then } = {}) {
    const talk = [
      { wait: after, call: () => this.#open() }, { wait: 0.35 },
      ...lines.map((line, i) => ({ wait: i ? PAUSE : 0, line })),
      { wait: 0.25, call: () => this.#close() }, ...(then ? [{ wait: 1.2, call: then }] : []),
    ];
    this.#queue = this.talking ? [...this.#queue, ...talk] : [...talk, ...this.#queue];
  }

  hush() {
    this.#queue = [];
    this.#voice?.stop(0.2);
    this.#voice = null;
    this.talking = false;
  }

  #open() {
    this.talking = true;
    this.#click('radio-on');
  }

  #close() {
    this.talking = false;
    this.#click('radio-off');
  }

  #click(name) {
    this.audio.play(name, { position: this.position, nearest: 1.2, gain: 0.7 });
  }

  update(dt, game) {
    const next = this.#queue[0];
    if (!next || game.state !== 'playing') return;
    next.wait -= dt;
    if (next.wait > 0) return;
    this.#queue.shift();
    next.call?.();
    if (!next.line) return;
    const { seconds, text, who = 'Walt' } = this.captions[next.line];
    const from = who === 'Walt' ? { position: this.position, nearest: 2.4 } : {}; // the player's own voice is in their head
    this.#voice = this.audio.play(next.line, { ...from, bus: 'voices' });
    this.bus.emit('story:caption', { who, text, seconds: seconds + 0.4 });
    if (this.#queue[0]) this.#queue[0].wait += seconds;
  }
}
