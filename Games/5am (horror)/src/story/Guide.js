// Guide.js
// @version 0.12.0
// Makes sure the player always knows what to do and where to go. It works out the next
// step from what they have done, shows it as the objective, and lets them think of the
// way there. That is said once. When they get nowhere for a while they remember, once,
// what it was they wanted, and once in each step they may notice that they have gone the
// wrong way. Everything else is on the map (see TrailMap.js), so nobody has to keep
// telling them where it is.
//
// The steps, their words and their places are under "guide" in story.json.

import { turnBetween, yawTo } from '../ai/Mover.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Guide {
  #player = null;
  #trail = [];
  #long = []; // metres along the trail up to each of its points
  #at = {}; // where each step leads, in the world
  #step = null;
  #text = '';
  #best = Infinity; // the least way that was still to go in this step
  #still = 0; // seconds without getting any nearer
  #quiet = 0; // seconds until the next hint about the way
  #hints = 0; // how many there were in this step
  #strayed = false; // they have noticed that they are lost, in this step
  #seen = new Set(); // places the player has come upon
  #hunted = false;
  #mapped = false; // they have thought of the map
  #later = []; // thoughts that may turn out to be pointless: { name, unless, left }

  // facts: () => { chapter, split, stacked, lit, out, met, looked, found: Set, used: Set, gate, map, busy }
  constructor(bus, config, facts) {
    this.bus = bus;
    this.config = config;
    this.facts = facts;
    bus.on('world:ready', (world) => this.#enter(world));
    bus.on('player:moved', (state) => (this.#player = state));
    bus.on('mimic:moved', ({ active, state }) => (this.#hunted = active && ['talk', 'hunt', 'search', 'catch'].includes(state)));
    bus.on('story:chapter', ({ fresh }) => this.reset(fresh));
  }

  get step() {
    return this.#step;
  }

  #enter({ terrain, truck, gate, cabin, places = [], props }) {
    this.#trail = terrain.loop ?? [];
    let long = 0;
    this.#long = this.#trail.map((point, i) => (long += i ? flat(point, this.#trail[i - 1]) : 0));
    this.cabin = cabin;
    this.door = cabin?.openings?.find(({ kind }) => kind === 'door') ?? null;
    const thing = (kind) => props?.loose.find((one) => one.kind === kind)?.at;
    this.#at = { truck: truck && { x: truck.plan.x, z: truck.plan.z }, gate: gate && { x: gate.bar.x, z: gate.bar.z }, truckBattery: thing('truckBattery'), fuelCan: thing('fuelCan'), gateKey: thing('gateKey') };
    this.places = Object.fromEntries(places.map(({ id, frame }) => [id, frame.toWorld(0, 0)]));
  }

  reset(fresh = false) {
    this.#step = null;
    this.#seen.clear();
    if (fresh) this.#mapped = false;
    this.#show('');
  }

  // What comes next, by its name in story.json.
  #next() {
    const { chapter, split, stacked, lit, out, met, looked, found, used, gate } = this.facts();
    const { goal } = this.config;
    if (chapter === 'evening') {
      if (lit) return 'sleep';
      if (split < goal.split) return 'split';
      return stacked < goal.stacked ? 'stack' : 'light';
    }
    if (chapter !== 'night') return null;
    if (!met) return out ? 'truck' : null;
    const missing = ['truckBattery', 'fuelCan', 'gateKey'].find((kind) => !found.has(kind));
    if (missing === 'truckBattery' && !looked && !found.size) return 'hood';
    if (missing) return missing;
    if (!used.has('truckBattery')) return 'fit';
    if (!used.has('fuelCan')) return 'pour';
    return gate ? 'drive' : 'gate';
  }

  #show(text) {
    if (text === this.#text) return;
    this.#text = text;
    this.bus.emit('story:objective', { text });
  }

  // unless: a fact that makes a thought pointless. That is looked up when its time comes.
  #think(list = []) {
    for (const thought of list) {
      if (thought.unless) this.#later.push({ name: thought.name, unless: thought.unless, left: thought.after ?? 0 });
      else this.bus.emit('story:think', typeof thought === 'string' ? { name: thought } : thought);
    }
  }

  update(dt, game) {
    if (game.state !== 'playing' || !this.#player) return;
    if (this.facts().busy) return this.#show(''); // somebody stands at the window
    const step = this.#next();
    if (step !== this.#step) {
      this.#step = step;
      this.#best = Infinity;
      this.#still = this.#hints = 0;
      this.#strayed = false;
      this.#later = [];
      this.#quiet = this.config.firstHint;
      this.#think(this.config.steps[step]?.thoughts);
    }
    if (!step) return this.#show('');
    const { text, count } = this.config.steps[step];
    const facts = this.facts();
    this.#show(count ? text.replace('#', `${Math.min(facts[count], this.config.goal[count])} of ${this.config.goal[count]}`) : text);
    for (const thought of this.#later) thought.left -= dt;
    for (const { name, unless } of this.#later.filter(({ left }) => left <= 0)) if (!facts[unless]) this.#think([name]);
    this.#later = this.#later.filter(({ left }) => left > 0);
    this.#look();
    this.#remind(dt);
  }

  // Coming upon the place they are looking for.
  #look() {
    const { place, sees } = this.config.steps[this.#step];
    if (!place || this.#seen.has(place) || flat(this.#player.position, this.places[place]) > this.config.seesWithin) return;
    this.#seen.add(place);
    this.#think([sees]);
  }

  #remind(dt) {
    const { config } = this;
    const step = config.steps[this.#step];
    const goal = this.#at[step.to];
    this.#quiet -= dt;
    if (this.#hunted) { // now is not the time
      this.#quiet = Math.max(this.#quiet, 12);
      return;
    }
    this.#still += dt;
    const left = goal ? this.way(goal).left : Infinity;
    if (left < this.#best - 2.5) {
      this.#best = left;
      this.#still = 0;
    }
    const lost = goal && left > this.#best + config.astray;
    const notices = lost && !this.#strayed;
    // Lost, they notice soon. Slow, they are left alone for longer.
    if (notices ? this.#quiet > config.between - 10 : this.#quiet > 0 || this.#still < config.idle) return;
    this.#quiet = config.between;
    this.#still = 0;
    if (notices) return this.#stray(goal);
    const reminder = step.hints?.[this.#hints++];
    if (reminder) this.#think([{ name: reminder, again: true }]);
  }

  // The map is the better help, so that is what comes to mind first.
  #stray(goal) {
    const looks = this.facts().map && !this.#mapped;
    if (!looks && !this.#behind(this.way(goal).next)) return;
    this.#strayed = true;
    if (looks) this.#mapped = true;
    this.#think([looks ? 'check-map' : { name: 'way-behind', again: true }]);
  }

  #behind(to) {
    const { position, yaw } = this.#player;
    return Math.abs(turnBetween(yaw, yawTo(position, to))) > 2.2;
  }

  // How far it is by the trail, and the spot to head for next.
  way(goal) {
    const { position } = this.#player;
    if (this.cabin?.contains(position.x, position.z) && this.door) return { left: flat(position, this.door) + flat(this.door, goal) + 4, next: { x: this.door.outX, z: this.door.outZ } };
    const direct = flat(position, goal);
    if (direct < this.config.direct || !this.#trail.length) return { left: direct, next: goal };
    const near = (spot) => this.#trail.reduce((best, point, i) => (flat(point, spot) < flat(this.#trail[best], spot) ? i : best), 0);
    const [a, b] = [near(position), near(goal)];
    const all = this.#long.at(-1) + flat(this.#trail.at(-1), this.#trail[0]);
    const ahead = (this.#long[b] - this.#long[a] + all) % all;
    const way = ahead <= all / 2 ? 1 : -1;
    const along = Math.min(ahead, all - ahead);
    const off = flat(position, this.#trail[a]);
    if (off + along + flat(this.#trail[b], goal) > direct * 6) return { left: direct, next: goal };
    // A few steps on along the trail, or first back to it.
    let i = a;
    if (off < 6) for (let gone = 0; gone < Math.min(8, along); i = (i + way + this.#trail.length) % this.#trail.length) gone += flat(this.#trail[i], this.#trail[(i + way + this.#trail.length) % this.#trail.length]);
    return { left: off + along + flat(this.#trail[b], goal), next: along < 8 && off < 6 ? goal : this.#trail[i] };
  }
}
