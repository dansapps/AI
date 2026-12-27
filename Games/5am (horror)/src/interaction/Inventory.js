// Inventory.js
// @version 0.9.0
// What the player carries. There is no list on the screen: hold Tab to look at
// what is in your hand. R puts fresh batteries in the flashlight.

export class Inventory {
  items = {}; // kind -> how many
  #shown = false;
  #battery = 1;
  #swapping = 0;

  constructor(bus, input, config) {
    this.bus = bus;
    this.input = input;
    this.config = config;
    bus.on('item:taken', ({ kind }) => this.#change(kind, 1));
    bus.on('item:used', ({ kind }) => this.count(kind) && this.#change(kind, -1));
    bus.on('flashlight:beam', ({ battery }) => (this.#battery = battery));
    bus.on('input:action', ({ action }) => action === 'reload' && this.#reload());
  }

  count(kind) {
    return this.items[kind] ?? 0;
  }

  // Empties the pockets, or fills them with something else, to start over.
  reset(items = {}) {
    this.items = { ...items };
    this.#swapping = 0;
    this.bus.emit('inventory:changed', { items: { ...this.items } });
  }

  update(dt, game) {
    this.#swapping = Math.max(0, this.#swapping - dt);
    const shown = game.state === 'playing' && this.input.held('inventory');
    if (shown === this.#shown) return;
    this.#shown = shown;
    this.bus.emit('inventory:shown', { shown, items: { ...this.items } });
    if (shown && !Object.values(this.items).some(Boolean)) this.bus.emit('use:say', { text: 'Empty pockets.' });
  }

  #change(kind, by) {
    this.items[kind] = this.count(kind) + by;
    this.bus.emit('inventory:changed', { items: { ...this.items } });
  }

  #reload() {
    if (this.#swapping > 0) return;
    if (!this.count('batteries')) return void this.bus.emit('use:say', { text: 'No spare batteries.' });
    if (this.#battery > 0.9) return void this.bus.emit('use:say', { text: 'These are still fresh.' });
    this.#swapping = this.config.swapSeconds;
    this.#change('batteries', -1);
    this.bus.emit('flashlight:swap', { seconds: this.config.swapSeconds });
  }
}
