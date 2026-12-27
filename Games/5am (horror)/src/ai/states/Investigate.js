// Investigate.js
// @version 0.8.0
// It heard or saw something. It goes to where it thinks that was, looks round,
// pokes about nearby, and gives up. A fresh noise sends it on.
//
// data: a sign from Senses: { kind, strength, position }

import { yawTo } from '../Mover.js';

export const Investigate = {
  enter(m, sign) {
    const { config, mover, random } = m;
    m.plan = { sign, look: 0, pokes: Math.round(random.range(...config.investigate.pokes)) };
    // A startled head turns first; then the body follows.
    m.lookAt = { x: sign.position.x, y: m.position.y + 1, z: sign.position.z };
    if (!mover.goTo(sign.position, config.speed.investigate * (0.75 + sign.strength * 0.5))) m.plan.pokes = 0;
  },

  update(m, dt) {
    const { config, mover, plan, random } = m;
    const next = m.decide();
    if (next) return next;
    if (m.machine.time > config.investigate.giveUp) return 'patrol';
    if (mover.moving) return null;
    if (plan.look > 0) {
      plan.look -= dt;
      m.act = 'look';
      return null;
    }
    if (!plan.looked) {
      plan.looked = true;
      plan.look = random.range(...config.investigate.lookSeconds);
      m.lookAt = null;
      mover.face(mover.yaw + random.range(-1.6, 1.6));
      return null;
    }
    plan.looked = false;
    if (plan.pokes-- <= 0) return random.chance(m.stage.lures * 0.6) ? 'lure' : 'patrol';
    const { x, z } = plan.sign.position;
    const reach = config.investigate.pokeRadius;
    mover.goTo({ x: x + random.range(-reach, reach), z: z + random.range(-reach, reach) }, config.speed.patrol);
    return null;
  },

  notice(m, sign) {
    if (sign.strength < m.plan.sign.strength * 0.7 && m.mover.moving) return null;
    // Already on its way there: only correct the course, so steps do not make it stutter.
    if (m.mover.moving && m.machine.time < 0.8) return null;
    m.mover.face(yawTo(m.mover.position, sign.position));
    return ['investigate', sign];
  },

  exit(m) {
    m.lookAt = null;
  },
};
