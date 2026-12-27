// Voices.js
// @version 0.11.0
// What the mimic calls and where it calls from. It only chooses; the sound is made
// elsewhere from "mimic:call". No line comes twice before all the others have.

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Voices {
  busy = 0; // seconds until the line that is being said is over
  own = true; // it says that line; false while the player does

  constructor(config, lines, random) {
    this.config = config;
    this.lines = lines;
    this.random = random;
    this.called = []; // lines in the order they were last called
  }

  update(dt) {
    this.busy = Math.max(0, this.busy - dt);
  }

  // The player speaks. It lets them finish, and thinks for a moment.
  listen(line, moment) {
    this.busy = this.lines[line].seconds + moment;
    this.own = false;
  }

  // A line for this use that fits the stage: the one not heard for longest, or null.
  pick(use, stage) {
    const names = Object.keys(this.lines).filter((name) => {
      const { use: wanted, stages: [from, to] } = this.lines[name];
      return wanted === use && from <= stage && stage <= to;
    });
    if (!names.length) return null;
    const oldest = Math.min(...names.map((name) => this.called.indexOf(name)));
    const line = this.random.pick(names.filter((name) => this.called.indexOf(name) === oldest));
    this.called = [...this.called.filter((name) => name !== line), line];
    return line;
  }

  // Where to call from: near the player, out of sight, and in a direction that
  // draws them away from the cabin and from what they are looking for.
  spot({ player, from, body, anchors, cabin, finder, senses }) {
    const { ring, tries, fromCabin, pull, hidden } = this.config;
    let best = null;
    let bestScore = -Infinity;
    for (let i = 0; i < tries; i++) {
      const turn = this.random.range(0, Math.PI * 2);
      const away = this.random.range(...ring);
      const at = finder.nearest(player.position.x + Math.cos(turn) * away, player.position.z + Math.sin(turn) * away, body, 3);
      if (!at || flat(at, player.position) < ring[0] * 0.8) continue;
      if (cabin && flat(at, cabin.centre) < fromCabin) continue;
      if (!finder.canStand(at.x, at.z, 'true')) continue; // no room to unfold
      let score = this.random.range(0, 0.8) - flat(at, from) * 0.02;
      for (const anchor of anchors) {
        const gap = flat(anchor, player.position);
        if (gap < 1) continue;
        const along = ((at.x - player.position.x) * (anchor.x - player.position.x) + (at.z - player.position.z) * (anchor.z - player.position.z)) / (gap * flat(at, player.position));
        score -= (along * pull) / anchors.length;
      }
      const ground = senses.terrain.heightAt(at.x, at.z);
      if (!senses.free(player.eye, { x: at.x, y: ground + 1.4, z: at.z })) score += hidden;
      if (score > bestScore) [best, bestScore] = [at, score];
    }
    return best;
  }

  // On the trail, the way the player is going and out of their sight, so that
  // they come upon it. Null when they are not on the trail.
  ahead({ player, trail, body, finder, senses }) {
    const { along, beside, sight } = this.config.onTrail;
    const at = (i) => trail[(i + trail.length * 9) % trail.length];
    let here = 0;
    trail.forEach((point, i) => flat(point, player.position) < flat(trail[here], player.position) && (here = i));
    if (flat(trail[here], player.position) > beside) return null;
    const way = (at(here + 2).x - at(here).x) * -Math.sin(player.yaw) + (at(here + 2).z - at(here).z) * -Math.cos(player.yaw) < 0 ? -1 : 1;
    const step = flat(trail[0], trail[1]);
    for (let far = this.random.range(...along); far < along[1] * 1.5; far += 1.5) {
      const point = at(here + way * Math.round(far / step));
      const spot = finder.nearest(point.x, point.z, body, 1);
      const away = spot ? flat(spot, player.position) : 0;
      if (away < along[0] * 0.7 || !finder.canStand(spot.x, spot.z, 'true')) continue; // the trail winds back, or is too narrow to unfold
      const eye = { x: spot.x, y: senses.terrain.heightAt(spot.x, spot.z) + 1.4, z: spot.z };
      if (away > sight || !senses.free(player.eye, eye)) return spot;
    }
    return null;
  }
}
