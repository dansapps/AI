// Search.js
// @version 0.8.0
// It lost the player. It looks where they were heading, then checks hiding spots
// nearby and a few other places. If it saw them hide, it goes straight there.
// Heavy breathing or a light gives a hidden player away. Into a building it only
// looks and reaches from outside, through the windows (AtWindow.js).

import { degrees } from '../../core/math.js';
import { AtWindow } from '../AtWindow.js';
import { yawTo } from '../Mover.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export const Search = {
  enter(m) {
    const { config, random, senses, stage, spots } = m;
    const { ahead, astray, sniff, spotsWithin, wander } = config.search;
    // Where it last saw them, or heard them since.
    const last = senses.lastSeen && senses.sinceSeen <= m.knownFor + 0.1 ? senses.lastSeen : { ...(m.known ?? m.guess().position), vx: 0, vz: 0 };
    // Roughly the way they were running, but it is only a guess.
    const ran = Math.hypot(last.vx, last.vz) > 0.5;
    const way = ran ? Math.atan2(last.vx, last.vz) + degrees(random.range(-astray, astray)) : random.range(0, Math.PI * 2);
    const far = ran ? ahead : ahead * random.range(0, 1);
    const around = { x: last.x + Math.sin(way) * far, z: last.z + Math.cos(way) * far };
    const inside = m.roomAt(last.x, last.z);
    const somewhere = (at) => (inside ? { opening: random.pick(inside.windows) } : { at });
    const plan = [];
    if (m.sawHide && random.chance(config.hunt.sawHide)) plan.push({ spot: m.sawHide, sure: true });
    plan.push(somewhere(around));
    for (const spot of [...spots].sort((a, b) => flat(a.position, last) - flat(b.position, last))) {
      if (flat(spot.position, last) < spotsWithin && spot !== m.sawHide && random.chance(stage.checkSpots)) plan.push({ spot });
    }
    while (plan.length < stage.searchPoints) plan.push(somewhere({ x: around.x + random.range(-wander, wander), z: around.z + random.range(-wander, wander) }));
    m.plan = { points: plan, now: null, way: null, look: 0, sniff: m.sawHide ? 0 : random.range(...sniff) };
    m.window = null;
    m.mover.stop();
  },

  update(m, dt) {
    const { config, mover, plan, random, senses } = m;
    if (m.safe) return 'lure';
    if (senses.tracks || (m.indoors && !m.hidden && m.knownFor < 2)) return 'hunt';
    if (m.disguise.changing) return null;
    if (m.canGrab()) return 'catch';

    // First it stands and listens for them.
    if (plan.sniff > 0) {
      plan.sniff -= dt;
      m.act = 'listen';
      return null;
    }
    if (!plan.now) {
      plan.now = plan.points.shift();
      if (!plan.now || (m.machine.time > m.stage.giveUp && !plan.now.sure)) return m.giveUp();
      const { spot, at, opening } = plan.now;
      plan.way = spot ? m.approach(spot) : opening ? { stand: { x: opening.outX, z: opening.outZ }, opening } : { stand: at };
      plan.look = spot ? config.search.checkSeconds : random.range(...config.search.lookSeconds);
      plan.turn = random.range(-1.8, 1.8);
      if (!plan.way || !mover.goTo(plan.way.stand, config.speed.search)) plan.now = null;
      return null;
    }
    if (mover.moving) return null;

    const { spot, sure } = plan.now;
    if (plan.way.opening && !m.isAt(plan.way.opening)) return (plan.now = null); // something was in its way
    if (plan.way.opening) {
      m.window ??= new AtWindow(m, plan.way.opening, spot);
      const end = m.window.update(m, dt);
      if (end === 'grab') return 'catch';
      if (!end) return null;
    } else {
      mover.face(spot ? yawTo(mover.position, spot.position) : mover.yaw + plan.turn * dt);
      m.act = spot ? 'check' : 'look';
      m.lookAt = spot ? { ...spot.position } : null;
      plan.look -= dt;
      if (plan.look > 0) return null;
    }
    if (spot && m.hidden === spot && m.finds(sure)) return 'catch';
    m.window = null;
    plan.now = null;
    return null;
  },

  notice(m, sign) {
    if (sign.strength < 0.15) return null;
    // Breathing comes from a hiding spot: look inside that one.
    const { x, z } = sign.position;
    const nearest = (list) => [...list].sort((a, b) => flat(a, sign.position) - flat(b, sign.position))[0];
    const close = nearest(m.spots.map((spot) => ({ spot, ...spot.position })));
    const next = close && m.hidden && flat(close, sign.position) < 2.5 ? { spot: close.spot } : m.roomAt(x, z) ? { opening: nearest(m.roomAt(x, z).windows) } : { at: { x, z } };
    const { now } = m.plan;
    if (now?.sure || (now && flat(now.spot?.position ?? now.at ?? now.opening, sign.position) < 2)) return null;
    m.plan.sniff = 0;
    if (m.plan.points[0]?.heard) m.plan.points.shift();
    m.plan.points.unshift({ ...next, heard: true });
    if (m.window?.reaching) return null; // first it pulls its arm out
    m.plan.now = null;
    m.window = null;
    return null;
  },

  exit(m) {
    m.lookAt = null;
  },
};
