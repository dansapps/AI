// Notes.js
// @version 0.12.0
// Picking a note up to read it, and putting it back where it was. The night does
// not wait while you read. One of them is Walt's map: that is taken along, and M
// opens and folds it from then on, wherever the player is.

import { distance, meetsBall, meetsBox } from './aim.js';

const STRAY = 1.1; // walk this far with it and you put it back
const REDRAW = { every: 0.25, moved: 0.5, turned: 0.12 }; // seconds, metres and radians until the map is drawn again

export class Notes {
  #open = new Set(); // drawers that stand open
  #reading = null;
  #player = null;
  #map = null;
  #carried = false; // they have the map with them
  #found = new Set(); // what is crossed out on it
  #drawn = { ago: 0, x: 0, z: 0, yaw: 0 };
  #busy = false; // no hand is free
  #caught = false; // he has them

  constructor(bus) {
    this.bus = bus;
    bus.on('drawer:moved', ({ id, open }) => (open > 0.8 ? this.#open.add(id) : this.#open.delete(id)));
    bus.on('player:moved', (state) => {
      this.#player = state;
      this.eye = state.eye;
    });
    bus.on('player:guide', () => this.putBack());
    bus.on('world:ready', ({ props }) => {
      for (const note of props.notes) this.#offer(note);
      this.#map = props.notes.find(({ keep }) => keep) ?? null;
    });
    bus.on('input:action', ({ action }) => action === 'map' && this.#map && this.#useMap());
    bus.on('item:taken', ({ kind }) => this.#cross(kind));
    bus.on('hands:busy', ({ busy }) => {
      this.#busy = busy;
      if (busy && this.#isMap) this.putBack();
    });
    // When the night starts over, everything lies where it was. Only a new game takes the map back.
    bus.on('story:chapter', ({ chapter, fresh }) => {
      if (chapter === 'caught') this.putBack();
      this.#caught = chapter === 'caught';
      if (chapter === 'evening' || chapter === 'night') this.#found.clear();
      if (!fresh || !this.#map) return;
      this.#carried = false;
      this.#map.object.visible = true;
    });
  }

  get reading() {
    return this.#reading?.note.id ?? null;
  }

  // Do they have the map with them?
  get map() {
    return this.#carried;
  }

  get #isMap() {
    return Boolean(this.#reading?.note.keep);
  }

  update(dt) {
    if (!this.#reading) return;
    if (this.#isMap) this.#follow(dt);
    else if (distance(this.eye, this.#reading.from) > STRAY) this.putBack();
  }

  putBack() {
    if (!this.#reading) return;
    const { note } = this.#reading;
    this.#reading = null;
    note.object.visible = !note.keep;
    this.bus.emit('note:closed', { id: note.id });
  }

  #read(note) {
    this.putBack();
    this.#reading = { note, from: { ...this.eye } };
    note.object.visible = false;
    if (note.keep) this.#take();
    this.bus.emit('note:opened', { id: note.id, paper: note.paper });
  }

  // ------------------------------------------------------ the map
  #take() {
    if (!this.#carried) this.bus.emit('use:say', { text: 'M folds the map, and opens it again.' });
    this.#carried = true;
    this.#draw();
  }

  #useMap() {
    if (this.#isMap) return this.putBack();
    if (this.#busy || this.#caught) return undefined;
    if (!this.#carried) return this.bus.emit('use:say', { text: 'The map is still on the wall, by the cabin door.' });
    return this.#read(this.#map);
  }

  #cross(kind) {
    this.#found.add(kind);
    if (this.#isMap) this.#draw();
  }

  #draw() {
    const { position, yaw } = this.#player;
    this.#drawn = { ago: 0, x: position.x, z: position.z, yaw };
    this.#map.paper.update({ position, yaw, found: this.#found });
  }

  // Draws where they are now, but only when that has changed and not in every frame.
  #follow(dt) {
    const last = this.#drawn;
    const { position, yaw } = this.#player;
    if ((last.ago += dt) < REDRAW.every) return;
    if (Math.hypot(position.x - last.x, position.z - last.z) > REDRAW.moved || Math.abs(yaw - last.yaw) > REDRAW.turned) this.#draw();
  }

  #words(note) {
    if (this.#reading) {
      const done = { tap: note.keep ? 'fold it up' : 'put it back' };
      return { name: note.keep ? 'open map' : 'open note', use: done, undo: done };
    }
    return { name: note.name, use: { tap: note.keep ? 'take the map' : 'read it' } };
  }

  #offer(note) {
    const { width, height } = note.paper;
    const radius = Math.max(width, height) * 0.45;
    this.bus.emit('use:offer', {
      thing: {
        id: `note ${note.id}`,
        solid: null,
        aim: (eye, look) => {
          if (this.#reading) return this.#reading.note === note ? { distance: 0, plain: true } : null;
          if (note.keep && this.#carried) return null;
          if (note.inside && !this.#open.has(note.inside)) return null;
          const away = note.wall
            ? meetsBox(eye, look, { ...note.at, halfX: width / 2, halfY: height / 2, halfZ: 0.02, angle: note.turn })
            : meetsBall(eye, look, note.at, radius);
          return away === null ? null : { distance: Math.max(0, away - (note.wall ? 0 : radius * 0.6)), plain: false };
        },
        near: (eye) => (this.#reading ? 0 : distance(eye, note.at)),
        words: () => this.#words(note),
        tap: () => (this.#reading ? this.putBack() : this.#read(note)),
      },
    });
  }
}
