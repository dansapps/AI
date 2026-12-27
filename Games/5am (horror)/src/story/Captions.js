// Captions.js
// @version 0.7.0
// The words of whoever speaks to the player, at the bottom of the screen.

export class Captions {
  #left = 0;

  constructor(bus) {
    this.root = document.getElementById('caption');
    bus.on('story:caption', ({ who, text, seconds }) => {
      const name = document.createElement('b');
      name.textContent = who;
      this.root.replaceChildren(name, ` ${text}`);
      this.root.classList.add('shown');
      this.#left = seconds;
    });
  }

  update(dt, game) {
    if (this.#left <= 0 || game.state !== 'playing') return;
    this.#left -= dt;
    if (this.#left <= 0) this.root.classList.remove('shown');
  }
}
