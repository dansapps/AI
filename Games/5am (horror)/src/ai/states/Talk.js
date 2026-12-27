// Talk.js
// @version 0.11.0
// The player came near, and he is, or was, a person. So he turns to them and talks
// (Conversation.js), and they can ask him things. At first he means no harm at all: what
// is rude to a stranger he remarks on, and if it goes on he walks off. Only when nothing
// is left of him does a talk end in the change.
//
// data: { kind, id, opening }  what kind of talk, see talk.json, or exactly this
// one; opening: the window he stands at

import { lerp, smoothstep } from '../../core/math.js';
import { Conversation } from '../Conversation.js';
import { handAt } from '../gestures.js';
import { turnBetween, yawTo } from '../Mover.js';

const BEHIND = 1.8; // radians: from here on the player has turned their back on him
const RETRY = 0.5; // seconds until he looks for a way again

export const Talk = {
  enter(m, { kind = 'meet', id = null, opening = null } = {}) {
    const { config: { talk }, disguise, mover, talks } = m;
    id ??= talks.choose(kind, m.boldness);
    const { kind: sort } = talks.talks[id];
    const { warns: [least, later] } = talk;
    m.plan = {
      id, opening, words: new Conversation(talks.talks[id], { patience: talk.patience, glance: talk.glance }),
      from: Math.max(m.distance, m.stage.huntWithin), indoors: m.indoors, hidden: !!m.hidden,
      ending: false, // from then on nothing the player does matters
      act: 'talk', acted: 0,
      remarks: new Set(), warns: Math.max(least, disguise.strain + later),
      dark: 0, unseen: 0, retry: 0, offers: false,
    };
    mover.stop();
    m.bus.emit('talk:started', { kind: sort });
  },

  update(m, dt) {
    const { disguise, plan, player, senses, voices } = m;
    const { words } = plan;
    m.known = { x: player.position.x, z: player.position.z }; // he is all ears
    m.knownFor = 0;
    senses.awareness = 1;
    plan.acted += dt;
    if (words.doomed) {
      plan.ending = true;
      disguise.strain = Math.min(1, disguise.strain + dt / m.config.talk.frays);
    }
    if (!plan.ending) {
      bear(m, dt);
      const gone = leaves(m);
      if (gone === 'meet') return over(m, 'meet');
      if (disguise.strain >= 1) had(m);
      else if (gone) {
        plan.ending = true;
        words.finish(...gone);
      }
    }

    const looked = Math.abs(turnBetween(player.yaw, yawTo(player.position, m.position))) > BEHIND;
    const now = words.update(dt, { busy: voices.busy > 0, looked });
    if (now?.line) say(m, now.line);
    if (now?.act) gesture(m, now.act);
    const offers = words.waiting === 'answer';
    if (offers !== plan.offers) {
      plan.offers = offers;
      m.bus.emit('talk:offered', { answers: offers ? words.answers.map((answer) => voices.lines[answer.say].text) : [] });
    }
    if (words.end) return over(m, words.end);
    stand(m, dt);
    return null;
  },

  // The player said the first (0) or a later one of the answers offered.
  answer(m, index) {
    const { bus, config, disguise, plan, talks, voices } = m;
    const answer = plan.words.answer(index);
    if (!answer) return;
    disguise.strain = Math.max(0, disguise.strain + (answer.strain ?? 0));
    voices.listen(answer.say, config.talk.pause / 2);
    bus.emit('talk:said', { by: 'player', line: answer.say, ...voices.lines[answer.say], ...talks.speaker(answer.say) });
  },

  exit(m) {
    const { bus, plan, talks } = m;
    talks.had(plan.id, plan.words.parts > 1);
    m.hush();
    m.lookAt = m.hand = null;
    bus.emit('talk:ended', { thought: plan.words.thought });
  },
};

// One line. The harder it is to keep up, the deeper.
function say(m, line) {
  const { bus, config: { talk }, disguise, talks, voices } = m;
  const pitch = 1 - talk.sinks * Math.min(1, disguise.strain) ** 2;
  m.say(line, lerp(...talk.strength, smoothstep(4, talk.within, m.distance)), pitch);
  bus.emit('talk:said', { by: 'mimic', line, ...voices.lines[line], ...talks.speaker(line), pitch });
}

function gesture(m, act) {
  const { bus, plan } = m;
  if (act === 'knock' && plan.opening?.kind !== 'window') return; // no glass within reach
  plan.act = act;
  plan.acted = 0;
  bus.emit('talk:gesture', { act, position: act === 'knock' ? hand(m) : m.mouth });
}

function hand(m) {
  const { goal, mover, plan, player, position } = m;
  const { opening } = plan;
  const pane = opening && { x: opening.x, y: Math.min((opening.low + opening.high) / 2, position.y + 1.6), z: opening.z };
  return handAt(plan.act, { position, yaw: mover.yaw, to: player.position, target: goal ?? player.position, pane, time: plan.acted });
}

// What the player does that is hard to bear, and what he says about it.
function bear(m, dt) {
  const { boldness, config: { talk }, disguise, plan, player, senses, talks } = m;
  const { remarks, words } = plan;
  const remark = (name) => {
    if (remarks.has(name)) return;
    remarks.add(name);
    const line = talks.aside(name, boldness);
    if (line.length) words.interject(...line, talk.pause);
  };
  const suffer = (what, strain) => {
    remark(what);
    disguise.strain += strain;
  };
  if (senses.lit > 0) {
    plan.dark = 0; // Disguise.js adds the strain
    if (disguise.strain > plan.warns) remark('light');
  } else if (remarks.has('light') && !remarks.has('dark') && (plan.dark += dt) > talk.darkFor) {
    remark('dark');
    disguise.strain = Math.max(0, disguise.strain - talk.relief);
  }
  if (plan.indoors) return; // there is a wall between them
  if (m.distance < talk.tooClose) suffer('close', dt / talk.closeSeconds);
  if (player.speed > talk.runs && m.distance < talk.runWithin) suffer('run', dt / talk.runSeconds);
}

// The player walks off, goes in or hides. Returns his last words and how it ends.
function leaves(m) {
  const { boldness, config: { talk }, plan, talks } = m;
  if (m.hidden && !plan.hidden) return [talks.aside('hidden', boldness), 'leave'];
  if (m.indoors !== plan.indoors) return plan.indoors ? 'meet' : [talks.aside('indoors', boldness), 'leave'];
  if (!plan.indoors && m.distance > plan.from + talk.leaves) return [talks.aside('leaving', boldness), m.stage.stalks ? 'follow' : 'leave'];
  return null;
}

// He has had enough: he goes, or he cannot hold himself together any longer.
function had(m) {
  const { boldness, config: { talk }, plan, talks } = m;
  m.hush();
  Object.assign(plan, { ending: true, act: 'talk' });
  plan.words.finish([0.4, ...talks.aside('enough', boldness), talk.silence], m.stage.reveals ? 'slip' : 'leave');
}

function over(m, end) {
  const { config: { talk }, random } = m;
  if (end === 'meet') return m.distance < m.stage.huntWithin * 1.5 && m.greet() || 'lure';
  m.quiet = random.range(...talk.rest);
  if (end === 'slip' && !m.safe) return 'hunt';
  if (end === 'follow' && !m.indoors) return ['stalk', { seconds: random.range(...talk.follows) }];
  return ['patrol', { away: true, seconds: random.range(...talk.rest) }];
}

// He faces whoever he talks to and comes up to them, as people do. When little is left of him,
// he only moves while they look away: then he stands closer than he did.
function stand(m, dt) {
  const { config: { speed, talk }, mover, plan, player, position, senses, stage } = m;
  m.act = plan.act;
  m.hand = hand(m);
  m.lookAt = { ...player.eye };
  if (plan.opening) return mover.face(yawTo(position, plan.opening));
  plan.unseen = senses.watched && stage.still ? 0 : plan.unseen + dt;
  plan.retry -= dt;
  // Somebody who walks off he lets go.
  if (m.distance <= talk.creepTo || plan.indoors || player.speed > 0.6) mover.stop();
  else if (!mover.moving && plan.unseen > talk.dares && plan.retry <= 0 && m.distance > talk.creepTo + 0.6) {
    plan.retry = RETRY;
    const share = talk.creepTo / m.distance;
    mover.goTo({ x: lerp(player.position.x, position.x, share), z: lerp(player.position.z, position.z, share) }, speed.patrol);
  }
  if (!mover.moving) mover.face(yawTo(position, player.position));
}
