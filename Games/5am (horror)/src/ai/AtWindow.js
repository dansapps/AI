// AtWindow.js
// @version 0.8.0
// What it does at a window of the cabin, or of another place. It bends down and looks in, and then an
// arm comes through. With its arm in the hole it sees nothing: the hand goes to
// where it last saw or heard the player and feels about there, or in front of
// the hiding place it came for. Whoever moves aside without a sound is safe.

import { clamp } from '../core/math.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class AtWindow {
  time = 0;
  reaching = false;
  hand = null; // where its hand is, once the arm is in

  // spot: the hiding place it wants to look into, if there is one.
  constructor(m, opening, spot = null) {
    const { look, feel } = m.config.window;
    this.opening = opening;
    this.room = m.rooms.find(({ windows }) => windows.includes(opening));
    this.spot = spot;
    this.look = m.random.range(...look);
    this.feel = m.random.range(...feel);
    this.turn = m.random.range(0, Math.PI * 2);
    const wall = flat(opening, { x: opening.outX, z: opening.outZ });
    this.inward = { x: (opening.x - opening.outX) / wall, z: (opening.z - opening.outZ) / wall };
  }

  // Returns "grab" when its hand meets the player, "done" when it has had
  // enough, and otherwise null.
  update(m, dt) {
    const { arm, blind, hand: speed, soon, touch } = m.config.window;
    this.time += dt;
    m.mover.face(Math.atan2(-this.inward.x, -this.inward.z));
    if (!this.reaching) {
      m.act = 'listen';
      const { tracks } = m.senses;
      m.lookAt = tracks ? { ...m.player.eye } : this.#inside(2.4, 1.6 * Math.sin(this.time * 0.9 + this.turn), this.room.floor + 1.1);
      if (this.time < (tracks ? Math.min(soon, this.look) : this.look)) return null;
      if (!tracks && !this.spot && !m.random.chance(blind)) return 'done';
      this.reaching = true;
      this.time = 0;
      this.hand = this.#inside(0.4, 0, (this.opening.low + this.opening.high) / 2);
    }
    m.act = 'reach';
    const goal = this.#goal(m);
    const away = Math.hypot(goal.x - this.hand.x, goal.y - this.hand.y, goal.z - this.hand.z);
    const step = away > 0 ? Math.min(1, (speed * dt) / away) : 0;
    for (const axis of ['x', 'y', 'z']) this.hand[axis] += (goal[axis] - this.hand[axis]) * step;
    m.lookAt = { ...this.hand };
    if (this.time < arm) return null;
    if (m.indoors && !m.hidden && flat(this.hand, m.player.position) < touch && m.reaches(this.opening, m.player.position)) return 'grab';
    return this.time > arm + this.feel ? 'done' : null;
  }

  #goal(m) {
    const { spot, time, turn } = this;
    const { arm, forgets, sweep } = m.config.window;
    if (m.known && this.room.contains(m.known.x, m.known.z) && m.knownFor < (spot ? 2 : forgets)) {
      const wide = sweep[0] + sweep[1] * m.knownFor;
      return { x: m.known.x + wide * Math.sin(time * 2.3 + turn), y: m.player.eye.y, z: m.known.z + wide * Math.cos(time * 1.7 + turn) };
    }
    if (!spot) return this.#inside(1.9 + 0.7 * Math.sin(time * 1.1 + turn), 1.5 * Math.sin(time * 1.6 + turn), this.room.floor + 1);
    // To and fro in front of the doors or along the bed, closer and closer.
    const { front, inside, position } = spot;
    const [dx, dz] = [front.x - position.x, front.z - position.z];
    const off = 0.5 * clamp(1 - time / (arm + this.feel), 0, 1);
    const aside = 0.45 * Math.sin(time * 2.1 + turn);
    return { x: front.x + dx * off - dz * aside, y: Math.max(position.y, (inside?.y ?? 0) - 0.2), z: front.z + dz * off + dx * aside };
  }

  // A point in the room, so far from the window and so far to one side.
  #inside(deep, side, y) {
    const { inward, opening } = this;
    return { x: opening.x + inward.x * deep - inward.z * side, y, z: opening.z + inward.z * deep + inward.x * side };
  }
}
