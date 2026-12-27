// Game.js
// @version 0.2.0
// The game loop and the menu, playing and paused states.

const LONGEST_STEP = 1 / 20; // after a hiccup, slow down instead of jumping ahead

export class Game {
  #last = 0;
  #running = false;

  state = 'menu';
  time = 0;

  renderer = null; // set before start()

  constructor(bus, input) {
    this.bus = bus;
    this.input = input;
    this.systems = [];
    bus.on('input:released', () => this.state === 'playing' && this.setState('paused'));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') input.release();
    });
  }

  // A system is any object with update(dt, game). They run in the order added.
  add(system) {
    this.systems.push(system);
    return system;
  }

  setState(state) {
    if (state === this.state) return;
    this.state = state;
    this.input.enabled = state === 'playing';
    if (state !== 'playing') this.input.clear();
    this.bus.emit('game:state', { state });
  }

  // Advances everything by dt seconds without drawing. The tests call this.
  // Nothing moves, recovers or hunts while the game is paused.
  step(dt) {
    if (this.state === 'paused') return;
    this.time += dt;
    for (const system of this.systems) system.update?.(dt, this);
  }

  start() {
    this.#running = true;
    this.#last = performance.now();
    const frame = (now) => {
      if (!this.#running) return;
      requestAnimationFrame(frame);
      const raw = (now - this.#last) / 1000;
      this.#last = now;
      if (raw <= 0) return;
      const dt = Math.min(raw, LONGEST_STEP);
      this.renderer.measure(raw, this.time);
      this.step(dt);
      this.renderer.render(dt, this.time);
    };
    requestAnimationFrame(frame);
  }

  stop() {
    this.#running = false;
  }
}
