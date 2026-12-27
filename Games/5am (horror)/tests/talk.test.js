// talk.test.js
// @version 0.11.0
// What he says to the player: every talk through every answer, and then what happens
// around a talk in the real forest.
import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { Conversation } from '../src/ai/Conversation.js';
import { yawTo } from '../src/ai/Mover.js';
import { gatherWords, Talks } from '../src/ai/Talks.js';
import { POSES } from '../src/ai/body/poses.js';
import config from '../src/config/mimic.json';
import talk from '../src/config/talk.json';
import thoughts from '../src/config/thoughts.json';
import voices from '../src/config/voices.json';
import { createRandom } from '../src/core/math.js';
import { spread } from '../src/story/TalkBar.js';
import { realForest } from './forest.js';
import { createHunt, stroller, YARD } from './hunt.js';

const words = gatherWords(voices, talk);
const parts = (talk) => Object.entries(talk).filter(([, part]) => part?.say);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const linesOf = (say) => say.filter((item) => typeof item === 'string' && !item.startsWith('@'));

// Plays a talk to its end with these choices: a number for an answer, or "silent". Returns what was
// said, how it ended, and what else could have been chosen where the choices ran out.
const playThrough = (talk, choices, { from = 'start' } = {}) => {
  const conversation = new Conversation(talk, { from, patience: 1, glance: 1 });
  const said = [];
  const seen = new Set();
  let next = 0;
  for (let t = 0; t < 400 && !conversation.end; t += 0.1) {
    seen.add(conversation.part);
    if (!conversation.waiting) {
      const now = conversation.update(0.1);
      if (now?.line) said.push(now.line);
      continue;
    }
    const choice = choices[next++];
    if (choice === undefined) return { more: [...conversation.answers.keys(), 'silent'], seen, said };
    if (choice === 'silent') while (conversation.waiting) conversation.update(0.1);
    else said.push(conversation.answer(choice).say);
  }
  return { end: conversation.end, seen, said, more: [] };
};

const everyWay = (talk, visit, options) => {
  const open = [[]];
  while (open.length) {
    const choices = open.pop();
    const way = playThrough(talk, choices, options);
    visit(way, choices);
    for (const choice of way.more) open.push([...choices, choice]);
  }
};

describe('what is written in talk.json', () => {
  it('leads every talk to an end, whatever the player asks, and leaves no part out', () => {
    for (const [id, talk] of Object.entries(words.talks)) {
      const seen = new Set();
      everyWay(talk, (way, choices) => {
        expect(choices.length, `${id} goes round in circles`).toBeLessThan(9);
        if (!way.more.length) expect(way.end, `${id} after ${choices}`).toBeTruthy();
        way.seen.forEach((part) => seen.add(part));
      });
      expect([...seen].sort(), id).toEqual(parts(talk).map(([name]) => name).sort());
    }
  });

  it('never lets anybody say the same thing twice', () => {
    for (const [id, talk] of Object.entries(words.talks)) {
      everyWay(talk, ({ said }, choices) => expect(new Set(said).size, `${id} after ${choices}: ${said}`).toBe(said.length));
    }
    // And he never speaks in the player's voice.
    for (const [id, talk] of Object.entries(words.talks)) for (const [, { say, again = [] }] of parts(talk)) for (const line of linesOf([...say, ...again])) expect(words.lines[line].who, `${id}: ${line}`).toBe('eli');
    const texts = Object.values(talk.lines).map(({ who, text }) => `${who} ${text}`);
    expect(new Set(texts).size).toBe(texts.length);
  });

  it('asks at the truck for the way: told, he thanks you, and in any other way he turns on you', () => {
    const { directions } = words.talks;
    for (const from of ['start', 'still']) {
      everyWay(directions, ({ end, said }) => {
        if (!end) return;
        expect(end, said.join(', ')).toBe(said.includes('give-directions') ? 'thanks' : 'slip');
        if (end === 'thanks') expect(said).toContain('thank-you');
      }, { from });
    }
    const first = directions.ask.answers.map(({ say }) => words.lines[say].text);
    expect(first).toContain('Who are you?');
    expect(first).toContain('Are you lost?');
    expect(first).toHaveLength(4);
  });

  it('is friendly at first, and only the last talk ends in the change', () => {
    for (const [id, { kind, stages: [from, to] }] of Object.entries(words.talks)) {
      const ends = new Set();
      everyWay(words.talks[id], ({ end }) => end && ends.add(end));
      expect(from, id).toBeLessThanOrEqual(to);
      if (kind === 'reveal') expect([...ends], id).toEqual(['slip']);
      else if (kind !== 'truck') expect(ends.has('slip'), id).toBe(false);
    }
  });

  it('names only lines, gestures and thoughts that exist, and uses every line it has', () => {
    const used = new Set();
    for (const [id, talk] of Object.entries(words.talks)) {
      for (const [name, { say, again = [], answers = [], thought }] of parts(talk)) {
        for (const line of linesOf([...say, ...again])) used.add(line);
        for (const item of [...say, ...again]) if (`${item}`.startsWith('@')) for (const form of ['man', 'hiker']) expect(POSES[form][item.slice(1)], `${id} ${name} ${item}`).toBeDefined();
        if (thought) expect(thoughts.lines[thought], thought).toBeDefined();
        expect(answers.length, `${id} ${name}`).toBeLessThanOrEqual(4);
        for (const { say: line } of answers) {
          expect(words.lines[line]?.who, line).toBe('you');
          used.add(line);
        }
      }
    }
    for (const [name, lines] of Object.entries(words.asides)) {
      expect(lines, name).toHaveLength(3);
      for (const line of lines) if (line) used.add(line);
    }
    for (const line of used) expect(words.lines[line], line).toBeDefined();
    expect(Object.keys(talk.lines).filter((line) => !used.has(line))).toEqual([]);
  });

  it('knows how long each recording is, and how his mouth moves with it', () => {
    const lengthOf = (line) => {
      const path = `public/audio/voices/${line}.mp3`;
      expect(existsSync(path), path).toBe(true);
      const file = readFileSync(path);
      const tag = file.toString('latin1', 0, 3) === 'ID3' ? 10 + ((file[6] << 21) | (file[7] << 14) | (file[8] << 7) | file[9]) : 0;
      return ((file.length - tag) * 8) / 80000; // recorded at 80 kbit/s
    };
    for (const [line, { seconds, mouth, text, who, name }] of Object.entries(words.lines)) {
      expect(text, line).toBeTruthy();
      expect(talk.names[who], line).toBeDefined();
      expect(Math.abs(lengthOf(line) - seconds), line).toBeLessThan(0.12);
      if (who === 'eli') {
        expect(mouth, line).toMatch(/^\d+$/);
        expect(Math.abs(mouth.length / 15 - seconds), line).toBeLessThan(0.15);
      }
      if (name) expect(talk.names[who], line).toContain(name);
    }
    for (const [name, { seconds }] of Object.entries(thoughts.lines)) expect(Math.abs(lengthOf(`think-${name}`) - seconds), name).toBeLessThan(0.12);
  });

  it('spreads the words over a line that does not say when they begin', () => {
    const beats = spread(['Good.', 'That', 'is', 'good.'], 2);
    expect(beats[0]).toBe(0);
    expect(beats.every((beat, i) => !i || beat > beats[i - 1])).toBe(true);
    expect(beats[1] - beats[0]).toBeGreaterThan(beats[2] - beats[1]); // a breath after a full stop
    expect(beats.at(-1)).toBeLessThan(2);
  });
});

describe('a conversation', () => {
  const small = {
    start: { say: ['@wave', 0.5, 'hello'], then: 'ask' },
    ask: { say: ['well'], again: ['anything-else'], answers: [{ say: 'who', to: 'who' }, { say: 'why', to: 'why' }, { say: 'bye', to: 'leave' }], silence: 'quiet' },
    who: { say: ['me'], then: 'ask', thought: 'him' },
    why: { say: ['because'], then: 'ask' },
    quiet: { say: ['boo'], then: 'slip' },
  };
  const run = (conversation, seconds, state) => {
    const out = [];
    for (let t = 0; t < seconds; t += 0.1) {
      const now = conversation.update(0.1, state);
      if (now) out.push(now.line ?? (now.act ? `@${now.act}` : '?'));
    }
    return out;
  };
  const start = () => new Conversation(small, { patience: 3 });

  it('says one thing after the other, waits for whoever speaks, and offers no question twice', () => {
    const c = start();
    expect(run(c, 2, { busy: true })).toEqual([]);
    expect(run(c, 0.3)).toEqual(['@wave']);
    expect(run(c, 1.2)).toEqual(['hello', 'well', '?']);
    expect(c.waiting).toBe('answer');
    expect(c.answers.map(({ say }) => say)).toEqual(['who', 'why', 'bye']);
    expect(c.answer(5)).toBe(null);
    expect(c.answer(0).say).toBe('who');
    expect(run(c, 1)).toEqual(['me', 'anything-else', '?']);
    expect(c.thought).toBe('him');
    expect(c.answers.map(({ say }) => say)).toEqual(['why', 'bye']);
    c.answer(0);
    expect(run(c, 1)).toEqual(['because', '?']); // and that is not asked a third time either
    c.answer(0);
    expect(c.end).toBe('leave');
    expect(c.answer(0)).toBe(null);
  });

  it('takes silence for an answer, and cannot be stopped once it leads to the change', () => {
    const c = start();
    run(c, 2);
    expect(c.doomed).toBe(false);
    run(c, 3);
    expect(c.doomed).toBe(true);
    run(c, 1);
    expect(c.end).toBe('slip');
  });

  it('lets in a remark, and can be cut short', () => {
    const c = start();
    c.interject('the-light');
    expect(run(c, 0.1)).toEqual(['the-light']);
    c.finish(['wait'], 'leave');
    expect(run(c, 0.5)).toEqual(['wait']);
    expect(c.end).toBe('leave');
  });
});

describe('what has been said', () => {
  const make = () => new Talks(words, createRandom(3));

  it('has the talks in order, none of them twice, and then nothing more', () => {
    const talks = make();
    const told = (stage) => {
      const id = talks.choose('meet', stage);
      if (id) talks.had(id, true);
      return id;
    };
    expect([told(0), told(0), told(0)]).toEqual(['friend', 'cabin', null]);
    expect([told(1), told(1), told(1)]).toEqual(['warm', 'picture', null]);
    expect([told(2), told(2)]).toEqual(['unveiled', null]);
    expect(told(3)).toBe(null);
    talks.forget();
    expect(told(2)).toBe('unveiled');
  });

  it('tries again if the player walked off at once', () => {
    const talks = make();
    talks.had('friend', false);
    expect(talks.choose('meet', 0)).toBe('friend');
  });

  it('is a stranger until he says his name', () => {
    const talks = make();
    expect(['hey-sorry', 'name-eli', 'lost-yes', 'who-are-you'].map((line) => talks.speaker(line).name)).toEqual(['Stranger', 'Eli', 'Eli', 'You']);
  });
});

describe('near the player', () => {
  beforeAll(() => realForest());

  // He stands so far in front of the player, in the open.
  const meet = async ({ away = 5, id, ...options } = {}) => {
    const hunt = await createHunt({ seed: 5, ...options });
    const { bus, game, mimic, player, world } = hunt;
    const log = { said: [], started: [], ended: 0, thought: null, offered: null, form: null, formAt: null, spokeAt: null };
    bus.on('talk:started', ({ kind }) => log.started.push(kind));
    bus.on('talk:said', ({ by, line }) => {
      log.said.push(by === 'player' ? `>${line}` : line);
      if (by === 'mimic') log.spokeAt = game.time;
    });
    bus.on('talk:offered', ({ answers }) => (log.offered = answers.length ? answers : null));
    bus.on('talk:ended', ({ thought }) => (log.ended++, (log.thought = thought ?? log.thought)));
    bus.on('mimic:form', ({ form }) => form === 'true' && ((log.form = form), (log.formAt = game.time)));
    const { eye } = player.state;
    for (let turn = 0; turn < 6.28; turn += 0.1) {
      const at = { x: YARD.x + Math.sin(turn) * away, z: YARD.z + Math.cos(turn) * away };
      const head = { x: at.x, y: world.terrain.heightAt(at.x, at.z) + 1.2, z: at.z };
      if (!mimic.finder.canStand(at.x, at.z, 'true') || !mimic.senses.free(eye, head)) continue;
      mimic.mover.place(at.x, at.z, yawTo(at, player.body.position));
      break;
    }
    hunt.lookAt(mimic.position);
    mimic.spare = 0;
    if (id) mimic.machine.go('talk', { id });
    hunt.talk = log;
    // Runs on, looking at him. answers: which one to pick each time, null to say nothing.
    hunt.listen = (seconds, { answers = [], act = () => {}, until = () => false } = {}) => {
      let due = null;
      let next = 0;
      hunt.run(seconds, () => {
        hunt.lookAt(mimic.position);
        if (!log.offered) due = null;
        else if (due === null) due = game.time + 1;
        if (due !== null && game.time > due) {
          due = Infinity;
          const pick = answers[next++] ?? null;
          if (pick !== null) bus.emit('talk:answered', { index: pick });
        }
        act();
      }, until);
    };
    return hunt;
  };

  it('greets whoever comes near, answers what they ask, comes up to them, and leaves them in peace', async () => {
    const hunt = await meet({ away: 9 });
    const { mimic, talk } = hunt;
    hunt.listen(20, { act: () => hunt.hold(...(mimic.distance > 5 ? ['forward'] : [])), until: () => talk.said.length > 1 });
    expect(talk.started).toEqual(['story']);
    expect(talk.said).toEqual(['hey-its-you', 'found-no-road']);
    hunt.hold();
    hunt.listen(90, { answers: [0, 0, 1], until: () => talk.ended > 0 }); // a battery, anybody else, and good luck
    expect(talk.said.slice(2)).toEqual(['>seen-a-battery', 'shed-help', '>seen-anyone', 'just-us', '>i-have-to-go', 'you-too']);
    expect(talk.thought).toBe('nice-guy');
    expect(mimic.distance).toBeLessThan(4);
    expect(mimic.talks.told).toEqual(['friend']);
    hunt.listen(20);
    expect(talk.form).toBe(null);
  });

  it('stands on the trail ahead of the player, out of their sight', async () => {
    let spots = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { mimic, player, world } = await createHunt({ seed });
      player.yaw = yawTo(YARD, world.terrain.loop[40]);
      const spot = mimic.ahead();
      if (!spot) continue;
      spots++;
      expect(world.terrain.distanceToTrail(spot.x, spot.z)).toBeLessThan(1.6);
      expect(flat(spot, player.state.position)).toBeGreaterThan(config.lure.onTrail.along[0] * 0.7);
      const eye = { x: spot.x, y: world.terrain.heightAt(spot.x, spot.z) + 1.4, z: spot.z };
      expect(flat(spot, player.state.position) > config.lure.onTrail.sight || !mimic.senses.free(player.state.eye, eye)).toBe(true);
    }
    expect(spots).toBeGreaterThan(8);
  });

  it('asks for the light to go out, thanks for it, and goes when it stays on', async () => {
    const kind = await meet({ id: 'friend' });
    kind.lamp(true);
    kind.listen(30, { until: () => kind.talk.said.includes('easy-light') });
    expect(kind.talk.said).toContain('easy-light');
    kind.lamp(false);
    kind.listen(6);
    expect(kind.talk.said).toContain('thats-better');

    const rude = await meet({ id: 'friend' });
    rude.lamp(true);
    rude.listen(60, { until: () => rude.talk.ended > 0 });
    expect(rude.talk.said.at(-1)).toBe('i-should-go');
    expect(rude.talk.form).toBe(null); // he means no harm
  });

  // Puts him on the trail, so many metres ahead of the player, or behind them.
  const onTrail = (hunt, away) => {
    const { loop } = hunt.world.terrain;
    const here = loop.reduce((best, p, i) => (flat(p, YARD) < flat(loop[best], YARD) ? i : best), 0);
    const { x, z } = loop[(here + Math.round(away / flat(loop[0], loop[1])) + loop.length) % loop.length];
    hunt.mimic.mover.place(x, z, 0);
    return stroller(hunt, { light: false, sprint: away > 0 });
  };

  it('remarks on somebody who runs or stands too close', async () => {
    const runner = await meet();
    const run = onTrail(runner, 11);
    runner.mimic.machine.go('talk', { id: 'friend' });
    runner.run(12, run, () => runner.talk.said.includes('whats-the-hurry'));
    expect(runner.talk.said).toContain('whats-the-hurry');

    const close = await meet({ id: 'friend', away: 3 });
    close.listen(25, { act: () => close.hold(...(close.mimic.distance > 0.8 ? ['forward'] : [])), until: () => close.talk.said.includes('bit-close') });
    expect(close.talk.said).toContain('bit-close');
    expect(close.talk.form).toBe(null);
  });

  it('says goodbye to somebody who walks off, and wonders about somebody who hides', async () => {
    const gone = await meet();
    const walk = onTrail(gone, -5);
    gone.mimic.machine.go('talk', { id: 'friend' });
    gone.run(25, walk, () => gone.talk.ended > 0);
    expect(gone.talk.said.at(-1)).toBe('see-you-around');

    const hidden = await meet({ id: 'friend' });
    hidden.listen(2);
    hidden.bus.emit('player:hidden', { hidden: true, spot: { id: 'log', kind: 'log', position: { x: YARD.x, y: 0, z: YARD.z }, front: { x: YARD.x, z: YARD.z } } });
    hidden.listen(8, { until: () => hidden.talk.ended > 0 });
    expect(hidden.talk.said.at(-1)).toBe('are-we-hiding');
  });

  it('shows what he is at the end of the last talk, and hunts', async () => {
    for (const answers of [[0], [1], [2], [null]]) {
      const hunt = await meet({ boldness: 2, away: 5 });
      let shown = 0;
      hunt.bus.on('mimic:revealed', () => shown++);
      hunt.listen(70, { answers, until: () => hunt.talk.form !== null });
      expect(hunt.talk.started).toEqual(['reveal']);
      expect(hunt.talk.said.slice(0, 2)).toEqual(['dont-look', 'wont-stay-on']);
      expect(hunt.talk.form).toBe('true');
      expect(hunt.mimic.machine.name).toBe('hunt');
      expect(shown).toBe(1);
      expect(hunt.mimic.boldness).toBe(3);
    }
  });

  it('does not talk any more as the monster', async () => {
    const hunt = await meet({ boldness: 3, away: 5 });
    hunt.listen(30);
    expect(hunt.talk.started).toEqual([]);
    expect(hunt.log.hunts).toBeGreaterThan(0);
  });

  // The player sits in the cabin and he comes to a window.
  const visit = async (fire, answers, boldness = 0) => {
    const hunt = await meet({ at: 'cabin', fire, boldness });
    Object.assign(hunt.player.body.position, hunt.world.cabin.frame.toWorld(-1.3, 0.8));
    hunt.run(0.2);
    hunt.mimic.machine.go('visit');
    hunt.listen(140, { answers, act: () => (hunt.player.yaw += Math.PI), until: () => hunt.talk.ended > 0 });
    return hunt;
  };

  it('comes to the window of a cabin, talks through the glass, and goes', async () => {
    const hunt = await visit(true, [0, 0]);
    expect(hunt.talk.started).toEqual(['door']);
    expect(hunt.talk.said).toEqual(['anyone-home', '>whos-there', 'just-eli', '>then-come-in', 'rather-come-out']);
    const { x, z } = hunt.world.cabin.frame.toLocal(hunt.mimic.position.x, hunt.mimic.position.z);
    expect(hunt.world.cabin.contains(hunt.mimic.position.x, hunt.mimic.position.z)).toBe(false);
    expect(Math.min(...hunt.mimic.windows.map((opening) => flat(opening, hunt.mimic.position))), `${x} ${z}`).toBeLessThan(1.2);
    hunt.run(60);
    expect(hunt.talk.form).toBe(null);
    expect(hunt.log.caught).toBe(null);
  });

  it('keeps what has been said through a capture, and forgets it with a new game', async () => {
    const hunt = await meet({ id: 'friend' });
    const { bus, mimic, talk } = hunt;
    hunt.listen(12);
    mimic.announceCatch();
    bus.emit('mimic:sleep', {});
    expect(talk.ended).toBeGreaterThan(0);
    expect(mimic.lookAt).toBe(null);
    bus.emit('story:chapter', { chapter: 'night', fresh: false });
    expect(mimic.talks.told).toEqual(['friend']);
    bus.emit('story:chapter', { chapter: 'evening', fresh: true });
    expect(mimic.talks.told).toEqual([]);
  });
});
