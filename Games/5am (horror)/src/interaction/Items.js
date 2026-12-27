// Items.js
// @version 0.9.0
// Things that lie about and can be taken, and pockets that can be searched.

import { distance, meetsBall } from './aim.js';

const REACH = 0.085; // the ball around a small thing that counts as looking at it

export class Items {
  #open = new Set(); // drawers that stand open
  #evening = false; // nobody needs a way out yet

  constructor(bus, config) {
    this.bus = bus;
    this.config = config;
    bus.on('drawer:moved', ({ id, open }) => (open > 0.8 ? this.#open.add(id) : this.#open.delete(id)));
    bus.on('story:chapter', ({ chapter }) => (this.#evening = chapter === 'evening'));
    bus.on('world:ready', ({ props }) => {
      this.props = props;
      for (const thing of props.loose) this.#offerLoose(thing);
      for (const pocket of props.pockets) this.#offerPocket(pocket);
    });
  }

  // Puts everything back where it was, to start over.
  reset() {
    for (const thing of this.props.loose) {
      thing.object.visible = true;
      this.bus.emit('use:withdraw', { id: thing.id });
      this.#offerLoose(thing);
    }
    for (const pocket of this.props.pockets) this.#offerPocket(pocket);
  }

  #offerLoose(thing) {
    const { name, take, evening, reach = REACH, middle = 0 } = this.config.kinds[thing.kind];
    const at = { ...thing.at, y: thing.at.y + middle };
    this.bus.emit('use:offer', {
      thing: {
        id: thing.id,
        solid: null,
        aim: (eye, look) => {
          if (thing.inside && !this.#open.has(thing.inside)) return null;
          const away = meetsBall(eye, look, at, reach);
          return away === null ? null : { distance: Math.max(0, away - reach), plain: false };
        },
        near: (eye) => distance(eye, at),
        words: () => ({ name, use: { tap: take } }),
        tap: () => {
          if (evening && this.#evening) return this.bus.emit('use:say', { text: evening });
          thing.object.visible = false;
          this.bus.emit('use:withdraw', { id: thing.id });
          this.#give(thing.kind, thing.at);
        },
      },
    });
  }

  #offerPocket(pocket) {
    let full = true;
    this.bus.emit('use:withdraw', { id: pocket.id });
    this.bus.emit('use:offer', {
      thing: {
        id: pocket.id,
        solid: null,
        aim: (eye, look) => {
          const away = meetsBall(eye, look, pocket.at, pocket.radius);
          return away === null ? null : { distance: Math.max(0, away - pocket.radius), plain: !full };
        },
        near: (eye) => Math.max(0, distance(eye, pocket.at) - pocket.radius),
        words: () => ({ name: pocket.name, use: { tap: pocket.words } }),
        tap: () => {
          this.bus.emit('pocket:searched', { id: pocket.id, found: full, position: pocket.at });
          if (full) this.#give(pocket.gives, pocket.at);
          else this.bus.emit('use:say', { text: pocket.empty });
          full = false;
        },
      },
    });
  }

  #give(kind, position) {
    this.bus.emit('item:taken', { kind, position });
    const { said, noise } = this.config.kinds[kind];
    this.bus.emit('use:say', { text: said });
    if (noise) this.bus.emit('noise:made', { position, noise, source: 'item' });
  }
}
