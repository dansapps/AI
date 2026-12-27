// Hunt.js
// @version 0.11.0
// It is sure. It unfolds into its true form and runs the player down. Out of
// sight it runs to where it last saw them, and then searches. If they are in a
// building, and no fire keeps it off, it goes from window to window, looks in and reaches
// in (AtWindow.js). The corner by the hearth is too far from every window.

import { AtWindow } from '../AtWindow.js';
import { yawTo } from '../Mover.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export const Hunt = {
  // rears: it came upon the player as the giant it is. First it rises and screams, so
  // that they know, and have a moment to run. Changing, it screams at the end of that.
  enter(m, { rears = false } = {}) {
    const fresh = m.disguise.form !== 'true';
    m.disguise.become('true');
    if (fresh) {
      m.turning = 0;
      m.boldness = m.config.stages.length - 1; // for good
      m.bus.emit('mimic:revealed', { position: { ...m.position } });
    }
    if (!m.hidden) m.sawHide = null;
    m.plan = { lost: 0, repath: 0, to: { ...(m.knownFor < 3 ? m.known : m.player.position) }, opening: null, last: null, rears: 0, screams: fresh };
    m.hush();
    if (fresh) m.plan.rears = m.config.hunt.rears.after;
    if (!rears || m.indoors || m.hidden) return;
    m.plan.rears = m.config.hunt.rears.seconds;
    m.scream();
  },

  update(m, dt) {
    const { config, disguise, mover, plan, player, senses } = m;
    if (disguise.changing) {
      mover.stop();
      mover.face(yawTo(mover.position, player.position));
      m.act = 'unfold';
      return null;
    }
    if (plan.screams) {
      plan.screams = false;
      m.scream();
    }
    if (m.safe) return 'lure';
    if (m.indoors && m.hidden) return 'search';
    if (m.indoors) return this.reachIn(m, dt);
    m.lookAt = { ...player.eye };
    if ((plan.rears -= dt) > 0) {
      mover.stop();
      mover.face(yawTo(mover.position, player.position));
      m.act = 'call';
      return null;
    }

    if (m.canGrab()) return 'catch';
    const { lead, repath, unsure, losesAfter } = config.hunt;
    if (m.hidden) {
      if (!m.sawHide) return 'search';
      plan.to = m.sawHide.stand ?? m.sawHide.front ?? m.sawHide.position;
    } else if (senses.tracks) {
      plan.lost = 0;
      plan.blind = false;
      const { lastSeen } = senses;
      plan.to = { x: lastSeen.x + lastSeen.vx * lead, z: lastSeen.z + lastSeen.vz * lead };
    } else {
      plan.lost += dt;
      if (plan.lost > losesAfter && !plan.blind) senses.loseTrack();
      plan.blind = plan.lost > losesAfter;
      if (plan.lost > m.stage.giveUp) return 'search';
    }
    if ((plan.repath -= dt) < 0) {
      plan.repath = repath;
      if (!mover.goTo(plan.to, config.speed.hunt * m.stage.speed * (senses.tracks ? 1 : unsure))) return 'search';
    }
    if (!senses.tracks && (!mover.moving || flat(mover.position, plan.to) < 1.2)) return 'search';
    return null;
  },

  reachIn(m, dt) {
    const { config, mover, plan, player, random } = m;
    if (m.window) {
      const end = m.window.update(m, dt);
      if (end === 'grab') return 'catch';
      if (!end) return null;
      m.window = null;
    }
    if (plan.opening) {
      m.lookAt = { ...player.eye };
      if (mover.moving) return null;
      plan.last = plan.opening;
      if (m.isAt(plan.opening)) m.window = new AtWindow(m, plan.opening); // else something was in its way
      plan.opening = null;
      return null;
    }
    if (m.machine.time > m.stage.giveUp * 2.5) return 'lure';
    // The window closest to where it thinks they are, but rarely the same one twice.
    const at = m.knownFor < 3 || !m.known ? player.position : m.known;
    const away = new Map(m.windows.map((o) => [o, flat(o, at) * random.range(0.8, 1.25) * (o === plan.last ? 1.8 : 1)]));
    plan.opening = [...m.windows].sort((a, b) => away.get(a) - away.get(b))[0];
    if (!mover.goTo({ x: plan.opening.outX, z: plan.opening.outZ }, config.speed.search)) return 'lure';
    return null;
  },

  notice(m, sign) {
    // It cannot see them, but it can hear them run.
    if (m.senses.tracks || !m.plan.to || sign.strength < 0.12) return null;
    m.plan.to = sign.position;
    m.plan.lost = Math.min(m.plan.lost, 1);
    return null;
  },

  exit(m) {
    m.lookAt = null;
  },
};
