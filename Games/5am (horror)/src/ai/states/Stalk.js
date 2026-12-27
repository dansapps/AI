// Stalk.js
// @version 0.11.0
// It follows in disguise, behind the player's back. It walks when they walk and
// stops when they stop, one step late, which is the only thing that gives it
// away. The gap closes, and then it speaks to them or lets them go.
//
// data: { seconds }  how long, for example after a talk

import { degrees, lerp } from '../../core/math.js';
import { yawTo } from '../Mover.js';

export const Stalk = {
  enter(m, { seconds = null } = {}) {
    const { random, stage, config } = m;
    m.plan = {
      seconds: seconds ?? random.range(...stage.stalkSeconds), side: 0, reaim: 0, late: 0, still: 0, repath: 0,
    };
  },

  update(m, dt) {
    const { config, mover, plan, player, random, stage } = m;
    if (m.distance < config.stalk.keeps && !m.hidden) { // so close behind, it hears every breath
      m.known = { x: player.position.x, z: player.position.z };
      m.knownFor = 0;
    }
    const next = m.decide();
    if (next && next !== 'stalk') return next;
    if (m.safe || m.indoors) return 'lure';
    if (m.knownFor > 9) return ['investigate', { kind: 'memory', strength: 0.5, position: m.known }];

    if (m.machine.time > plan.seconds) {
      const words = m.quiet <= 0 && m.greet();
      if (words) return words;
      return random.chance(0.5) ? 'lure' : ['patrol', { away: true }];
    }

    const walking = player.speed > 0.3;
    plan.late = walking ? config.stalk.lateStop : plan.late - dt;
    plan.still = walking ? 0 : plan.still + dt;
    if ((plan.reaim -= dt) < 0) {
      plan.reaim = random.range(...config.stalk.reaim);
      plan.side = degrees(random.range(-1, 1) * config.stalk.spread);
    }

    const gap = lerp(...stage.gap, Math.min(1, m.machine.time / plan.seconds));
    const behind = m.distance - gap;
    const creeping = plan.still > config.stalk.patience;
    const follow = plan.late > 0 || behind > config.stalk.far || creeping;
    if (!follow || behind < -config.stalk.slack) {
      mover.stop();
      mover.face(m.stage.still ? yawTo(player.position, mover.position) : yawTo(mover.position, player.position));
    } else if ((plan.repath -= dt) < 0) {
      plan.repath = 0.7;
      const back = player.yaw + plan.side;
      const to = { x: player.position.x + Math.sin(back) * gap, z: player.position.z + Math.cos(back) * gap };
      mover.goTo(to, creeping && behind < config.stalk.far ? config.speed.creep : Math.min(config.speed.stalk, Math.max(player.speed * 1.12, config.speed.patrol)));
    }
    return null;
  },
};
