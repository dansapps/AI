// Lure.js
// @version 0.11.0
// It calls from somewhere near, or stands on the trail ahead of the player, so that
// they come upon it. As long as it is a man it looks at them, as anybody would. Come
// close and it talks (Mimic.decide). Later on it has its back to them, and when they
// look away it may be gone.

import { yawTo } from '../Mover.js';

export const Lure = {
  // here: call from where it stands. quickly: it was seen, so it hurries. line:
  // what to call, if not one of its own choice.
  enter(m, { quickly = false, here = false, line = null } = {}) {
    const { config, mover, random, voices } = m;
    const ahead = !here && !m.indoors && m.disguise.form === 'hiker' && random.chance(config.lure.onTrail.chance) ? m.ahead() : null;
    const spot = here ? null : ahead ?? m.lureSpot();
    m.plan = {
      line,
      calls: Math.round(random.range(...config.lure.calls)),
      wait: random.range(...config.lure.firstWait),
      there: false, from: 0, left: false, seen: false,
    };
    if (spot) mover.goTo(spot, quickly || ahead ? config.speed.relocate : config.speed.investigate);
  },

  update(m, dt) {
    const { config, mover, plan, random, voices } = m;
    const next = m.decide();
    if (next && next !== 'lure') return next;

    if (mover.moving && m.machine.time < config.lure.travel) return null;
    if (!plan.there) {
      mover.stop();
      plan.there = true;
      plan.from = m.distance;
    }
    const { player } = m;
    mover.face(m.disguise.form === 'hiker' && m.stage.still ? yawTo(player.position, mover.position) : yawTo(mover.position, player.position));
    m.lookAt = m.disguise.form === 'hiker' && !m.stage.still && m.distance < config.lure.looksWithin ? { ...player.eye } : null;
    m.act = voices.busy > 0 ? 'call' : 'stand';

    // The player looked at it, and now looks somewhere else.
    if (m.senses.watched) plan.seen = true;
    else if (plan.seen && m.disguise.form === 'hiker' && m.stage.still) {
      plan.seen = false;
      if (random.chance(config.lure.gone)) return ['lure', { quickly: true }];
    }

    if (voices.busy > 0) return null;
    // They are walking off: call after them once, then try from closer.
    if (m.distance > plan.from + config.lure.leaves && !plan.left && plan.line === null) {
      plan.left = true;
      plan.calls = 0;
      plan.wait = random.range(...config.lure.wait);
      m.say(voices.pick('leaving', m.boldness), random.range(...config.lure.strength));
      return null;
    }
    if (m.distance < config.lure.closeWithin && plan.line === null) return null; // they are nearly here
    plan.wait -= dt;
    if (plan.wait > 0) return null;
    if (plan.calls-- > 0) {
      m.say(plan.line ?? voices.pick('lure', m.boldness), random.range(...config.lure.strength));
      plan.line = null;
      plan.wait = random.range(...config.lure.wait);
      return null;
    }
    // They will not come out, and no fire keeps it off: go and fetch them.
    if (m.indoors && !m.safe && random.chance(m.stage.pounce)) return 'hunt';
    if (m.indoors && !m.hidden && m.disguise.form === 'hiker' && random.chance(config.talk.visits)) return 'visit';
    if (m.stage.stalks && !m.indoors && m.scents && random.chance(0.6)) return 'stalk';
    return m.indoors || random.chance(config.lure.again) ? 'lure' : 'patrol';
  },

  exit(m) {
    m.lookAt = null;
  },
};
