// Visit.js
// @version 0.11.0
// The player stays indoors and will not come out. So it comes to a window, as the
// Hiker, and talks through the glass. Seen on its way there it cannot move, and
// speaks from where it stands. With nothing left to say it just looks in.

import { yawTo } from '../Mover.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const NEAR = 0.55; // metres from the middle of the wall
const LONGEST = 45; // seconds it may take to get there
const STARED = 1.5; // seconds somebody looks at it before it speaks up

export const Visit = {
  enter(m) {
    const { config, finder, mover, player, random } = m;
    // A window the player can see from where they are, if possible.
    const opening = [...m.windows].sort((a, b) => flat(a, player.position) - flat(b, player.position))[random.chance(0.7) ? 0 : m.windows.length - 1];
    const wall = flat(opening, { x: opening.outX, z: opening.outZ });
    const at = finder.nearest(opening.x + ((opening.outX - opening.x) / wall) * NEAR, opening.z + ((opening.outZ - opening.z) / wall) * NEAR, 'hiker', 1);
    m.plan = { opening, there: false, stared: 0, left: random.range(...config.talk.looksIn) };
    if (!at || !mover.goTo(at, config.speed.patrol)) m.plan.opening = null;
  },

  update(m, dt) {
    const { config, mover, plan, player, senses } = m;
    if (!m.indoors) return m.decide() ?? 'lure';
    if (!plan.opening || m.hidden || (m.machine.time > LONGEST && !plan.there)) return 'lure';
    plan.stared = senses.watched && m.distance < config.talk.within ? plan.stared + dt : 0;
    if (mover.moving && plan.stared < STARED) return null;
    const at = !mover.moving;
    plan.there = true;
    mover.stop();
    mover.face(yawTo(m.position, plan.opening));
    if (m.talks.choose('door', m.boldness)) return ['talk', { kind: 'door', opening: at ? plan.opening : null }];
    m.lookAt = { ...player.eye };
    plan.left -= dt;
    return plan.left > 0 ? null : ['patrol', { away: true }];
  },

  exit(m) {
    m.lookAt = null;
  },
};
