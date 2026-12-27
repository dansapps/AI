// Interactor.js
// @version 0.8.0
// Finds what the player is looking at within reach, and turns two keys into taps
// and holds on it. The keys mean the same everywhere:
//   use    E or left mouse     open, take, read, get in
//   undo   Q or right mouse    close, put down, get out
// A tap is a quick press. A hold goes on for as long as the key is down.
//
// A system offers something to use by sending "use:offer" with a thing:
//   id              a unique name
//   solid           its own collider, if it has one, so it does not hide itself
//   aim(eye, look, reach)   where the view meets it: { distance, plain } or null.
//                   plain means it is not worth pointing out to the player.
//   words()         { name, use: { tap, hold }, undo: { tap, hold } } in plain
//                   words, leaving out whatever it can't do at the moment
//   near(eye)       metres from the eye to its nearest part
//   tap(key), hold(key, dt), release(key)

const KEYS = ['use', 'undo'];

export class Interactor {
  #things = new Map();
  #pressed = null;
  #grip = null; // { thing, key, time, holding }
  #said = '';
  #caught = false; // the mimic has the player, who can't use a thing

  constructor(bus, input, config) {
    this.bus = bus;
    this.input = input;
    this.config = config;
    this.focus = null;
    bus.on('use:offer', ({ thing }) => this.#things.set(thing.id, thing));
    bus.on('use:withdraw', ({ id }) => this.#withdraw(id));
    bus.on('world:ready', ({ colliders }) => (this.colliders = colliders));
    bus.on('player:moved', (state) => (this.player = state));
    bus.on('input:action', ({ action }) => {
      if (KEYS.includes(action)) this.#pressed = action;
    });
    bus.on('mimic:caught', () => (this.#caught = true));
    for (const over of ['mimic:wake', 'mimic:sleep']) bus.on(over, () => (this.#caught = false));
  }

  update(dt, game) {
    const pressed = this.#pressed;
    this.#pressed = null;
    if (!this.player || !this.colliders) return;
    const playing = game.state === 'playing' && !this.#caught;
    if (this.#grip) this.#keepHold(dt, playing);
    if (this.#grip) return;
    this.focus = playing ? this.#look() : null;
    if (pressed && this.focus) this.#take(this.focus.thing, pressed);
    this.#point();
  }

  #withdraw(id) {
    if (this.#grip?.thing.id === id) this.#grip = null;
    if (this.focus?.thing.id === id) this.focus = null;
    this.#things.delete(id);
  }

  // The nearest thing under the view that no wall hides.
  #look() {
    const { eye, yaw, pitch } = this.player;
    const { reach } = this.config;
    const look = { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
    let best = null;
    for (const thing of this.#things.values()) {
      const hit = thing.aim(eye, look, reach);
      if (!hit || (best && hit.distance >= best.distance)) continue;
      const short = Math.max(0, hit.distance - 0.02);
      const spot = { x: eye.x + look.x * short, y: eye.y + look.y * short, z: eye.z + look.z * short };
      if (this.colliders.firstHit(eye, spot, thing.solid) < 1) continue;
      best = { thing, ...hit };
    }
    return best;
  }

  #take(thing, key) {
    const can = thing.words()[key];
    if (!can) return;
    // Nothing to wait for when a press can only mean one thing.
    if (!can.hold) this.#tap(thing, key);
    else this.#grip = { thing, key, time: 0, holding: !can.tap };
  }

  #keepHold(dt, playing) {
    const grip = this.#grip;
    const { thing, key } = grip;
    const near = thing.near(this.player.eye) <= this.config.letGo;
    if (playing && near && this.input.held(key)) {
      grip.time += dt;
      if (!grip.holding && grip.time < this.config.holdAfter) return;
      if (!grip.holding || grip.time === dt) this.bus.emit('use:done', { id: thing.id, name: thing.words().name, key, way: 'hold' });
      grip.holding = true;
      thing.hold(key, dt);
      return;
    }
    this.#grip = null;
    if (grip.holding) thing.release(key);
    else if (playing && near) this.#tap(thing, key);
  }

  #tap(thing, key) {
    this.bus.emit('use:done', { id: thing.id, name: thing.words().name, key, way: 'tap' });
    thing.tap(key);
  }

  // Says what is in reach, but only when that changes.
  #point() {
    const words = this.focus?.thing.words() ?? null;
    const plain = this.focus?.plain ?? false;
    const said = words ? JSON.stringify([this.focus.thing.id, words, plain]) : '';
    if (said === this.#said) return;
    this.#said = said;
    this.bus.emit('use:focus', words ? { ...words, plain } : { name: null });
  }
}
