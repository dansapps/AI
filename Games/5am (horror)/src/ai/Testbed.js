// Testbed.js
// @version 0.11.0
// The mimic's test page. Only built with "npm run build:mimic"; the game itself
// never contains it. It wakes the mimic, puts it in front of the player so that it
// talks, starts again after a capture, stands in for hiding places in the forest
// and the fire, and while the test panel is open it draws a map of what the mimic
// knows and writes down what it calls.

import { yawTo } from './Mover.js';

const MAP = 260; // pixels
const SHOWN = 34; // metres from the player to the edge of the map
const YARD = { x: 4, z: 27.5, yaw: 35 }; // where the trail starts
const MEET = [9, 8, 7, 10, 11, 6]; // metres in front of the player, the best first
const COLORS = { patrol: '#8fa3b5', investigate: '#e8c15a', lure: '#7fc7d9', stalk: '#c79be0', talk: '#8fdc9a', visit: '#5fc9b0', hunt: '#ff5a3c', search: '#ff9d5c', catch: '#ff5a3c', dormant: '#555' };

export class Testbed {
  constructor(bus, { game, world, player, hiding, mimic, tension, panel, lines }) {
    Object.assign(this, { bus, game, world, player, hiding, mimic, tension, panel, lines });
    this.stage = 0;
    this.marks = []; // noises on the map
    this.fire = false;
    this.tricks = true;
    this.#page();
    this.#rows();
    this.#listen();
  }

  #page() {
    const { panel } = this;
    document.title = 'Mimic test';
    panel.root.querySelector('caption').textContent = `Mimic test ${__MIMIC_TEST__}`;
    document.querySelector('#screen h1').textContent = 'Mimic test';
    document.querySelector('#screen .lead').textContent = 'He calls from the trees. Go near him, and he talks to you. Headphones help.';
    document.getElementById('skip').hidden = true; // it is 5 AM already
    const keys = document.getElementById('keys');
    for (const [name, key] of [['Put it in front of you', 'P'], ['Bolder, in 4 stages', 'N'], ['Throw a stone', 'G'], ['Hide where you stand', 'H'], ['In or out of the cabin', 'J'], ['Cabin fire', 'K'], ['The forest’s own tricks', 'L']]) {
      const row = keys.appendChild(document.createElement('div'));
      row.appendChild(document.createElement('dt')).textContent = name;
      row.appendChild(document.createElement('dd')).appendChild(document.createElement('kbd')).textContent = key;
    }
    const add = (tag, css) => {
      const element = document.body.appendChild(document.createElement(tag));
      element.style.cssText = `position:fixed;pointer-events:none;${css}`;
      return element;
    };
    this.cover = add('div', 'inset:0;background:#000;opacity:0');
    this.cover.id = 'cover';
    this.caption = add('p', 'left:0;right:0;top:9vh;margin:0;text-align:center;font-size:1.15rem;color:#dfe6ec;text-shadow:0 1px 4px #000');
    this.caption.setAttribute('role', 'status');
    this.map = add('canvas', `right:12px;top:12px;width:${MAP}px;height:${MAP}px;background:rgb(5 8 11 / .8);border-radius:4px`);
    this.map.width = this.map.height = MAP * 2;
    this.map.hidden = true;
  }

  #rows() {
    const { mimic, panel, tension } = this;
    const percent = (v) => `${Math.round(v * 100)}%`;
    const others = panel.body.rows.length;
    panel.row('Mimic', () => `${mimic.machine.name}, ${mimic.act}${mimic.spare > 0 ? ', sparing you' : ''}`);
    panel.row('Stage', () => `${mimic.boldness + 1} of 4`);
    panel.row('Its distance', () => `${mimic.distance.toFixed(0)} m`);
    panel.row('Sees you', () => `${percent(mimic.senses.exposure)}, sure ${percent(mimic.senses.awareness)}`);
    panel.row('Last knew where you were', () => (mimic.knownFor < 600 ? `${mimic.knownFor.toFixed(0)} s ago` : 'never'));
    panel.row('You are looking at it', () => (mimic.senses.watched ? 'yes' : 'no'));
    panel.row('Disguise strain', () => percent(mimic.disguise.strain));
    panel.row('Talking', () => (mimic.machine.name === 'talk' ? `${mimic.plan.id}, ${mimic.plan.words.part}` : 'no'));
    panel.row('Talks so far', () => mimic.talks.told.join(', ') || 'none');
    panel.row('Fear', () => `${percent(tension.level)}, ${Math.round(tension.rate)} beats a minute`);
    panel.row('Hidden, cabin fire', () => `${mimic.hidden ? 'yes' : 'no'}, ${this.fire ? 'burning' : 'out'}`);
    panel.body.prepend(...[...panel.body.rows].slice(others)); // this page is about the mimic
  }

  #listen() {
    const { bus } = this;
    let started = false;
    bus.on('game:state', ({ state }) => {
      if (state !== 'playing' || started) return;
      started = true;
      this.#restart();
    });
    addEventListener('keydown', (e) => {
      if (this.game.state !== 'playing' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyN') {
        this.stage = (this.stage + 1) % 4;
        this.#restart();
        this.#say(`Stage ${this.stage + 1} of 4${this.stage === 3 ? '. It does not talk any more.' : ''}`);
      } else if (e.code === 'KeyP') this.#meet();
      else if (e.code === 'KeyG') this.#throw();
      else if (e.code === 'KeyH') this.#hide(!this.mimic.hidden);
      else if (e.code === 'KeyJ') this.#cabin();
      else if (e.code === 'KeyK') {
        this.fire = !this.fire;
        bus.emit('fire:changed', { burning: this.fire });
        this.#say(this.fire ? 'The fire burns. It will not touch you indoors.' : 'The fire is out.');
      } else if (e.code === 'KeyL') {
        this.tricks = !this.tricks;
        bus.emit('forest:tricks', { allowed: this.tricks });
        this.#say(this.tricks ? 'The forest plays tricks again.' : 'No more tricks. Every step and call you hear is the mimic.');
      }
    });
    bus.on('mimic:caught', ({ seconds }) => {
      this.caughtFor = 0;
      this.spoken = false;
      this.grab = seconds;
      this.game.input.clear();
    });
    // Written down only while the panel is open, because reading where a voice
    // comes from takes the fear out of it.
    bus.on('mimic:call', ({ line, position }) => line && this.panel.open && this.mimic.machine.name !== 'talk' && this.#say(`“${this.lines[line].text}”${position ? `, ${this.#where(position)}` : ''}`, this.lines[line].seconds + 2));
    bus.on('mimic:form', ({ form }) => form === 'true' && this.panel.open && this.#say('It unfolds.'));
    bus.on('world:changed', () => (this.picture = null));
    const mark = (kind) => ({ position, noise }) => noise > 0 && this.marks.push({ ...position, noise, kind, age: 0 });
    bus.on('player:footstep', mark('step'));
    bus.on('player:breath', mark('breath'));
    bus.on('noise:made', mark('made'));
  }

  #say(text, seconds = 3) {
    this.caption.textContent = text;
    this.captionFor = seconds;
  }

  #where({ x, z }) {
    const { yaw, state } = this.player;
    const [dx, dz] = [state.position.x - x, state.position.z - z];
    const turn = Math.atan2(dx, dz) - yaw;
    const side = Math.sin(turn);
    const away = Math.hypot(dx, dz);
    const far = away < 10 ? 'close' : away < 25 ? 'not far' : 'far off';
    return `${far}, ${Math.abs(side) < 0.4 ? (Math.cos(turn) > 0 ? 'ahead of you' : 'behind you') : side > 0 ? 'to your left' : 'to your right'}`;
  }

  // Moves the player at once, out of a hiding place too.
  #put({ x, z, yaw }) {
    const { player, hiding, bus } = this;
    hiding.reset();
    bus.emit('player:guide', { path: [{ x, z, yaw: yaw === undefined ? player.yaw : (yaw * Math.PI) / 180, pitch: 0, seconds: 0 }] });
    player.update(0, this.game);
  }

  #restart() {
    this.caughtFor = null;
    this.cover.style.opacity = 0;
    this.#hide(false);
    this.#put(YARD);
    this.player.stamina.level = 1;
    this.bus.emit('mimic:wake', { boldness: this.stage });
  }

  // He stands where the player looks, in the open. In the
  // cabin it comes to a window instead.
  #meet() {
    const { mimic, player, game, world: { terrain } } = this;
    this.#hide(false);
    if (mimic.boldness === 3) return this.#say('In stage 4 it does not talk any more.');
    if (mimic.machine.name === 'catch' || this.caughtFor !== null) return null;
    if (mimic.disguise.form === 'true') this.#restart();
    mimic.spare = mimic.quiet = 0;
    if (mimic.indoors) {
      mimic.machine.go('visit');
      return this.#say('It is on its way to a window.');
    }
    const { position, eye, yaw } = player.state;
    for (const away of MEET) {
      for (let i = 0; i < 32; i++) {
        const turn = yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.1; // straight ahead first, then to both sides
        const at = { x: position.x - Math.sin(turn) * away, z: position.z - Math.cos(turn) * away };
        const head = { x: at.x, y: terrain.heightAt(at.x, at.z) + 1.2, z: at.z };
        if (!mimic.finder.canStand(at.x, at.z, 'true') || !mimic.senses.free(eye, head)) continue;
        mimic.mover.place(at.x, at.z, yawTo(position, at));
        mimic.machine.go('lure', { here: true });
        mimic.update(0, game);
        return this.#say('It is right there. Go to it.');
      }
    }
    return this.#say('There is no room for it here. Try it on the trail.');
  }

  // A stone lands where the player looks, up to 16 m off.
  #throw() {
    const { eye, yaw, pitch } = this.player.state;
    const away = 16 * Math.cos(Math.max(-1.2, Math.min(0, pitch)));
    const x = eye.x - Math.sin(yaw) * away;
    const z = eye.z - Math.cos(yaw) * away;
    const position = { x, y: this.world.terrain.heightAt(x, z), z };
    const { outdoors } = this.world.forest.voice;
    outdoors.play('twig', position, { gain: 2, carry: 3 });
    outdoors.play('brush', position, { gain: 1.6, carry: 3 });
    this.bus.emit('noise:made', { position, noise: 22, source: 'stone' });
  }

  // A hiding place anywhere, because the real ones are all in the cabin so far.
  #hide(hidden) {
    if (this.hiding.spot || hidden === !!this.mimic.hidden) return;
    const { x, y, z } = this.player.state.position;
    this.bus.emit('player:hidden', { hidden, spot: { id: 'test', kind: 'test', position: { x, y, z }, front: { x, z } } });
    this.#say(hidden ? 'Hidden. Moving brings you out.' : 'Out in the open.');
  }

  #cabin() {
    this.#hide(false);
    if (this.player.state.indoors) this.#put(YARD);
    else {
      const { x, z } = this.world.cabin.frame.toWorld(-1.35, 1.45);
      this.#put({ x, z });
    }
  }

  update(dt) {
    if (this.caughtFor !== null && this.caughtFor !== undefined) {
      this.caughtFor += dt;
      this.cover.style.opacity = Math.min(1, Math.max(0, (this.caughtFor - this.grab * 0.65) / (this.grab * 0.35)));
      if (this.caughtFor > this.grab && this.captionFor <= 0) this.#say('It has you. Starting again.', 2.4);
      if (this.caughtFor > this.grab + 0.8 && !this.spoken) {
        this.spoken = true;
      }
      if (this.caughtFor > this.grab + 2.6) this.#restart();
    }
    if (this.mimic.hidden?.id === 'test' && this.player.state.speed > 0.3) this.#hide(false);
    this.captionFor = (this.captionFor ?? 0) - dt;
    if (this.captionFor <= 0) this.caption.textContent = '';
    for (const m of this.marks) m.age += dt;
    this.marks = this.marks.filter((m) => m.age < 1.2);
    this.map.hidden = !this.panel.open;
    if (this.panel.open) this.#draw();
  }

  // Trees and walls as a picture, one pixel per square. Drawn again when a tree moved.
  #ground() {
    const { finder } = this.mimic;
    const { room, need } = finder.map('hiker');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = finder.row;
    const g = canvas.getContext('2d');
    const image = g.createImageData(finder.row, finder.row);
    const pixels = new Uint32Array(image.data.buffer);
    const [solid, tight] = [0xff545c46, 0x5a545c46]; // #465c54, last byte first
    for (let i = 0; i < room.length; i++) pixels[i] = room[i] <= 0.05 ? solid : room[i] < need ? tight : 0;
    g.putImageData(image, 0, 0);
    return canvas;
  }

  // The player is in the middle and always faces up.
  #draw() {
    const { mimic, player, marks } = this;
    const g = this.map.getContext('2d');
    const { position, yaw } = player.state;
    const size = MAP * 2;
    const scale = size / 2 / SHOWN;
    this.picture ??= this.#ground();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, size, size);
    g.translate(size / 2, size / 2);
    g.rotate(yaw);
    g.scale(scale, scale);
    g.translate(-position.x, -position.z);
    const { reach } = mimic.finder;
    g.imageSmoothingEnabled = false;
    g.drawImage(this.picture, -reach, -reach, reach * 2, reach * 2);
    g.lineWidth = 2 / scale;

    for (const m of marks) {
      g.strokeStyle = `rgb(232 238 243 / ${0.35 * (1 - m.age / 1.2)})`;
      g.beginPath();
      g.arc(m.x, m.z, m.noise * Math.min(1, m.age * 3), 0, 7);
      g.stroke();
    }
    const color = COLORS[mimic.machine.name];
    if (mimic.active) {
      const { x, z } = mimic.position;
      g.strokeStyle = color;
      g.globalAlpha = 0.5;
      g.beginPath();
      g.moveTo(x, z);
      for (const p of mimic.mover.path) g.lineTo(p.x, p.z);
      g.stroke();
      if (mimic.known) {
        g.strokeRect(mimic.known.x - 0.7, mimic.known.z - 0.7, 1.4, 1.4);
      }
      g.globalAlpha = 1;
      this.#arrow(g, x, z, mimic.mover.yaw, mimic.disguise.form === 'true' ? 1.9 : 1.3, color);
    }
    this.#arrow(g, position.x, position.z, yaw, 1.3, '#e8eef3');
  }

  #arrow(g, x, z, yaw, size, color) {
    g.save();
    g.translate(x, z);
    g.rotate(-yaw);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, -size);
    g.lineTo(size * 0.65, size * 0.7);
    g.lineTo(-size * 0.65, size * 0.7);
    g.fill();
    g.restore();
  }
}
