// Talks.js
// @version 0.11.0
// What there is to say, and which talks the player has had. No talk is held twice, not
// even after a capture: whoever has been through it once does not want to hear it again.
// Only a new evening starts afresh.

// The calls of voices.json and the talks of talk.json in one.
export function gatherWords(voices, talk) {
  const spoken = Object.entries(talk.lines).map(([name, line]) => [name, { use: 'talk', stages: [0, 3], carry: 3, noise: 14, ...line }]);
  return { ...voices, ...talk, lines: { ...voices.lines, ...Object.fromEntries(spoken) } };
}

export class Talks {
  told = []; // talks they had, in order

  constructor({ talks, asides, names, lines }, random) {
    Object.assign(this, { talks, asides, names, lines, random });
    this.forget();
  }

  forget() {
    this.told.length = 0;
    this.called = Object.fromEntries(Object.keys(this.names).map((who) => [who, 0])); // what the player calls each voice by now
  }

  // The talks of a kind that fit this stage and are still to be held.
  fresh(kind, stage) {
    return Object.keys(this.talks).filter((id) => {
      const { kind: sort, stages: [from, to] } = this.talks[id];
      return sort === kind && from <= stage && stage <= to && !this.told.includes(id);
    });
  }

  // kind: "meet" or "door". Meeting him, the last talk goes before the story, and the
  // story before small talk. Null when there is nothing left to say.
  choose(kind, stage) {
    for (const sort of kind === 'meet' ? ['reveal', 'story'] : []) {
      const [next] = this.fresh(sort, stage);
      if (next) return next;
    }
    const list = this.fresh(kind === 'meet' ? 'small' : kind, stage);
    return list.length ? this.random.pick(list) : null;
  }

  // The player walked off in the middle of his first sentences: another time.
  had(id, heard) {
    if (heard) this.told.push(id);
  }

  // What he says about something the player does, by how far he has come apart, as a list.
  aside(name, stage) {
    const line = this.asides[name][Math.min(stage, 2)];
    return line ? [line] : [];
  }

  // Who seems to say this line. Told a name, the player does not forget it again.
  speaker(line) {
    const { who, name } = this.lines[line];
    const names = this.names[who];
    this.called[who] = Math.max(this.called[who], names.indexOf(name));
    return { who, name: names[this.called[who]] };
  }
}
