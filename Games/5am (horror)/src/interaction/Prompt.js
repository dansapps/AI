// Prompt.js
// @version 0.5.0
// A small dot when something in reach can be used, and a few words about the
// keys until the player has used each one a couple of times. After that the
// words never come back. Short lines about what just happened show up in the
// same place: "Locked. It takes a small key."

export class Prompt {
  #used = new Map(); // "door use hold" -> how often
  #focus = null;
  #wait = 0;
  #shown = '';
  #said = { text: '', left: 0 };

  constructor(bus, { times, after }, keys) {
    this.times = times;
    this.after = after;
    this.dot = document.getElementById('dot');
    this.hint = document.getElementById('hint');
    this.labels = Object.fromEntries(['use', 'undo'].map((key) => [key, keys[key][0].replace(/^Key/, '')]));

    bus.on('use:focus', (focus) => {
      this.#focus = focus.name ? focus : null;
      if (!this.#focus) this.#wait = 0;
    });
    bus.on('use:say', ({ text }) => (this.#said = { text, left: 1.6 + text.length * 0.045 }));
    bus.on('use:done', ({ name, key, way }) => {
      const what = `${name} ${key} ${way}`;
      this.#used.set(what, (this.#used.get(what) ?? 0) + 1);
    });
  }

  update(dt, game) {
    const focus = game.state === 'playing' ? this.#focus : null;
    this.dot.hidden = !focus || focus.plain;
    this.#wait = focus ? this.#wait + dt : 0;
    if (game.state === 'playing') this.#said.left -= dt;
    const lines = this.#said.left > 0 ? [{ text: this.#said.text }] : focus && this.#wait > this.after ? this.#lines(focus) : [];
    const text = JSON.stringify(lines);
    if (text === this.#shown) return;
    this.#shown = text;
    // The old words stay in place while they fade out.
    this.hint.classList.toggle('shown', lines.length > 0);
    if (lines.length) this.hint.replaceChildren(...lines.map((line) => this.#draw(line)));
  }

  // What this player has yet to learn about this thing.
  #lines({ name, use, undo }) {
    return Object.entries({ use, undo }).flatMap(([key, can]) => {
      if (!can || (key === 'undo' && !can.hold && can.tap === use?.tap)) return [];
      const fresh = (way) => can[way] && (this.#used.get(`${name} ${key} ${way}`) ?? 0) < this.times;
      if (!fresh('hold') && !fresh('tap')) return [];
      return [{ key: this.labels[key], hold: can.hold, tap: can.tap }];
    });
  }

  #draw({ text, key, hold, tap }) {
    const line = document.createElement('p');
    if (text) {
      line.textContent = text;
      return line;
    }
    const cap = document.createElement('kbd');
    cap.textContent = key;
    const words = [hold && `hold to ${hold}`, tap && (hold ? `tap to ${tap}` : tap)].filter(Boolean).join(', ');
    line.append(cap, ` ${words}`);
    return line;
  }
}
