// DevPanel.js
// @version 0.1.0
// Test panel, off by default. Press T to see the live numbers behind what you
// feel. Systems add their own rows with panel.row(name, read).

export class DevPanel {
  #rows = [];
  #started = performance.now();
  #frames = 0;

  constructor(bus, renderer, version) {
    this.root = document.getElementById('panel');
    this.root.querySelector('caption').textContent = `Test panel, version ${version}`;
    this.body = this.root.querySelector('tbody');
    this.renderer = renderer;
    this.fps = 0;
    bus.on('input:action', ({ action }) => {
      if (action === 'panel') this.root.hidden = !this.root.hidden;
    });
    this.row('Frames a second', () => Math.round(this.fps));
    this.row('Picture sharpness', () => `${Math.round(renderer.sceneScale * 100)}%`);
  }

  get open() {
    return !this.root.hidden;
  }

  row(name, read) {
    const line = this.body.insertRow();
    line.insertCell().textContent = name;
    this.#rows.push({ cell: line.insertCell(), read });
  }

  update() {
    this.#frames++;
    const passed = (performance.now() - this.#started) / 1000;
    if (passed < 0.25) return;
    this.fps = this.#frames / passed;
    this.#started = performance.now();
    this.#frames = 0;
    if (this.root.hidden) return;
    for (const { cell, read } of this.#rows) cell.textContent = read();
  }
}
