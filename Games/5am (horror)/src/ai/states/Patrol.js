// Patrol.js
// @version 0.10.0
// Nothing on its mind. It wanders between places it picks afresh each time,
// stopping now and then to listen, so there is no route to learn. After a while
// it tries luring or stalking instead.
//
// data: { away, seconds }  stay far from the player for this long, to let them breathe

import { degrees } from '../../core/math.js';
import { yawTo } from '../Mover.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export const Patrol = {
  enter(m, { away = false, seconds = m.random.range(...m.config.patrol.lap) }) {
    // Leaving them in peace it walks off at once, so that they hear its steps go.
    m.plan = { away, until: seconds, pause: 0, rested: away };
  },

  update(m, dt) {
    const { config, mover, plan, random } = m;
    const next = m.decide();
    if (next) return next;

    if (m.machine.time > plan.until && !mover.moving) {
      if (random.chance(m.stage.lures) || m.indoors) return 'lure';
      if (m.stage.stalks && m.scents) return 'stalk';
      plan.until = m.machine.time + random.range(...config.patrol.lap);
      plan.away = false;
    }
    if (mover.moving) return null;
    if (plan.pause > 0) {
      plan.pause -= dt;
      m.act = 'listen';
      return null;
    }
    // Arrived. Often it stands and listens first, facing another way.
    if (!plan.rested && random.chance(config.patrol.pauseChance)) {
      plan.rested = true;
      plan.pause = random.range(...config.patrol.pause);
      mover.face(mover.yaw + degrees(random.range(-1, 1) * config.patrol.listenTurn));
      return null;
    }
    plan.rested = false;
    const to = this.choose(m);
    if (to) mover.goTo(to, plan.away ? config.speed.investigate : config.speed.patrol);
    return null;
  },

  // Somewhere in the player's part of the forest, and not back the way it came.
  choose(m) {
    const { config, finder, mover, plan, random } = m;
    const { nearPlayer, tries } = config.patrol;
    const near = m.guess().position;
    const ring = plan.away ? [config.pressure.restDistance, config.pressure.restDistance + 20] : nearPlayer;
    let best = null;
    let bestScore = -Infinity;
    for (let i = 0; i < tries; i++) {
      const turn = random.range(0, Math.PI * 2);
      const away = random.range(...ring);
      const at = finder.nearest(near.x + Math.cos(turn) * away, near.z + Math.sin(turn) * away, mover.body, 4);
      if (!at) continue;
      const far = flat(at, mover.position);
      const bend = Math.abs(Math.sin((yawTo(mover.position, at) - mover.yaw) / 2));
      const score = random.next() * 1.2 - bend * 0.6 - Math.abs(far - 16) * 0.03 - Math.max(0, ring[0] - flat(at, near)) * 0.2;
      if (score > bestScore) [best, bestScore] = [at, score];
    }
    return best;
  },

  notice(m, sign) {
    if (m.plan.away && sign.strength < 0.5) return null;
    return ['investigate', sign];
  },
};
