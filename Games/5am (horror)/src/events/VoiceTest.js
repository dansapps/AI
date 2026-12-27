// VoiceTest.js
// @version 0.6.0
// Testing help: plays every line and sound of the mimic one after another, from
// a spot among the trees, without the mimic. Press V while the test panel is open.

import { spotAround } from './tricks.js';

const CLOSE = 7;
const FAR = 22;

export class VoiceTest {
  #player = null;
  #tested = -1;

  last = 'none yet';

  constructor(bus, voices) {
    this.bus = bus;
    this.list = [
      ...Object.entries(voices.lines).map(([line, { use }]) => ({ name: line, play: () => this.#call(line, use) })),
      { name: 'its steps as a hiker', play: () => this.#walk('hiker', 0.55) },
      { name: 'its steps in true form', play: () => this.#walk('true', 0.95) },
      { name: 'unfolding', play: () => this.#unfold() },
    ];
    bus.on('player:moved', (player) => (this.#player = player));
  }

  #spot(distance, side, height) {
    return { ...spotAround(this.#player, distance, side), y: this.#player.position.y + height };
  }

  #call(line, use) {
    const position = use === 'caught' ? null : this.#spot(use === 'close' ? CLOSE : FAR, -50, 1.6);
    this.bus.emit('mimic:call', { line: null });
    this.bus.emit('mimic:call', { line, position, strength: 1 });
  }

  #walk(form, pace) {
    for (let i = 0; i < 6; i++) {
      const position = this.#spot(form === 'true' ? 14 : CLOSE, -60 + i * 20, 0);
      setTimeout(() => this.bus.emit('mimic:footstep', { position, form, foot: i % 2 ? 'left' : 'right', strength: 0.9, surface: 'leaves' }), i * pace * 1000);
    }
  }

  #unfold() {
    this.bus.emit('mimic:moved', { active: true, position: this.#spot(9, -40, 2), distance: 9, form: 'hiker', state: 'stalk' });
    this.bus.emit('mimic:form', { form: 'true', seconds: 4 });
    this.bus.emit('mimic:moved', { active: false, position: this.#spot(9, -40, 2), distance: 9, form: 'true', state: 'dormant' });
  }

  next() {
    if (!this.#player) return;
    this.#tested = (this.#tested + 1) % this.list.length;
    this.last = this.list[this.#tested].name;
    this.list[this.#tested].play();
  }
}
