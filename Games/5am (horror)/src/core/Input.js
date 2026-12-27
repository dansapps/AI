// Input.js
// @version 0.4.0
// Keyboard and mouse. Turns keys into named actions, so rebinding a key means
// changing player.json and nothing else. Mouse buttons count as keys named
// Mouse0 (left) and Mouse2 (right).

const SPIKE = 350; // some mice report one huge jump when captured; ignore those

export class Input {
  #canvas;
  #bus;
  #held = new Set();
  #lookX = 0;
  #lookY = 0;
  #dragging = false;
  #everLocked = false;

  // "locked": the mouse is captured. "drag": hold a button and drag to look.
  mode = null;

  constructor(canvas, bus, { hold, press }) {
    this.#canvas = canvas;
    this.#bus = bus;
    this.keyToHold = new Map(Object.entries(hold).flatMap(([action, keys]) => keys.map((k) => [k, action])));
    this.keyToPress = new Map(Object.entries(press).flatMap(([action, keys]) => keys.map((k) => [k, action])));

    addEventListener('keydown', (e) => this.#key(e, true));
    addEventListener('keyup', (e) => this.#key(e, false));
    addEventListener('blur', () => this.clear());
    document.addEventListener('pointerlockchange', () => this.#lockChanged());
    document.addEventListener('mousemove', (e) => this.#move(e));
    canvas.addEventListener('mousedown', () => (this.#dragging = true));
    addEventListener('mouseup', () => (this.#dragging = false));
    // While a button is needed to look round, it can't also use things.
    document.addEventListener('mousedown', (e) => this.mode === 'locked' && this.#key(e, true, `Mouse${e.button}`));
    addEventListener('mouseup', (e) => this.#key(e, false, `Mouse${e.button}`));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // Captures the mouse. Call it from a click. Resolves to "locked", "drag"
  // (this page may not capture the mouse) or "retry" (the browser wants a pause
  // after Esc before it captures again).
  async capture() {
    if (this.mode === 'drag') return 'drag';
    const locked = new Promise((done) => {
      const finish = () => {
        clearTimeout(timer);
        document.removeEventListener('pointerlockchange', finish);
        document.removeEventListener('pointerlockerror', finish);
        done(document.pointerLockElement === this.#canvas);
      };
      const timer = setTimeout(finish, 1500);
      document.addEventListener('pointerlockchange', finish);
      document.addEventListener('pointerlockerror', finish);
    });
    try {
      await this.#canvas.requestPointerLock?.();
    } catch {
      // The promise above reports the outcome.
    }
    if (await locked) return 'locked';
    if (this.#everLocked) return 'retry';
    this.mode = 'drag';
    return 'drag';
  }

  release() {
    this.clear();
    if (document.pointerLockElement) document.exitPointerLock();
    else if (this.mode === 'drag') this.#bus.emit('input:released');
  }

  held(action) {
    return this.#held.has(action);
  }

  // -1, 0 or 1 for a pair of opposite actions.
  axis(minus, plus) {
    return (this.held(plus) ? 1 : 0) - (this.held(minus) ? 1 : 0);
  }

  // Mouse travel in pixels since the last call.
  takeLook() {
    const look = { x: this.#lookX, y: this.#lookY };
    this.#lookX = this.#lookY = 0;
    return look;
  }

  clear() {
    this.#held.clear();
    this.#lookX = this.#lookY = 0;
    this.#dragging = false;
  }

  get active() {
    return this.enabled === true;
  }

  #key(e, down, code = e.code) {
    const holdAction = this.keyToHold.get(code);
    const pressAction = this.keyToPress.get(code);
    if (!down) {
      if (holdAction) this.#held.delete(holdAction);
      return;
    }
    if (!this.active || e.ctrlKey || e.metaKey || e.altKey) return;
    if (holdAction) {
      this.#held.add(holdAction);
      e.preventDefault();
    }
    if (pressAction) {
      e.preventDefault();
      if (!e.repeat) this.#bus.emit('input:action', { action: pressAction });
    }
    if (code === 'Escape' && this.mode === 'drag') this.release();
  }

  #move(e) {
    if (!this.active) return;
    if (this.mode === 'drag' && !this.#dragging) return;
    if (Math.abs(e.movementX) > SPIKE || Math.abs(e.movementY) > SPIKE) return;
    this.#lookX += e.movementX;
    this.#lookY += e.movementY;
  }

  #lockChanged() {
    if (document.pointerLockElement === this.#canvas) {
      this.mode = 'locked';
      this.#everLocked = true;
    } else {
      this.clear();
      this.#bus.emit('input:released');
    }
  }
}
