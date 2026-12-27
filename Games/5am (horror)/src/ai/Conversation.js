// Conversation.js
// @version 0.11.0
// Runs one talk from talk.json: lines, pauses, what the body does, the player's
// answers and their silence. It decides nothing about the mimic. Each frame it
// says what happens now, and the Talk state (src/ai/states/Talk.js) does it.
// Pure logic, so every talk can be played through in a test.

const ENDS = ['leave', 'follow', 'thanks', 'slip'];

export class Conversation {
  #queue = []; // what is still to come of this part
  #pause = 0;
  #left = 0; // how much longer it waits for an answer or a look
  #used = new Set(); // answers the player has given
  #been = new Map(); // how often it has been in each part

  part = null; // the part of the talk it is in
  parts = 0; // how many there have been
  waiting = null; // "answer" or "glance"
  end = null; // "leave", "follow", "thanks" or "slip" once it is over
  thought = null; // for the player, afterwards

  // from: the part it begins with. patience, glance: seconds.
  constructor(talk, { from = 'start', patience = 10, glance = 7 } = {}) {
    for (const end of ENDS) if (talk[end]) throw new Error(`A talk has a part called "${end}", which is how talks end`);
    Object.assign(this, { talk, patience, glance });
    this.#go(from);
  }

  // What the player can say now. What they have said once is not offered again.
  get answers() {
    return this.waiting === 'answer' ? this.#open(this.talk[this.part]) : null;
  }

  #open({ answers }) {
    return answers.filter(({ say }) => !this.#used.has(say));
  }

  // Nothing the player says or does can stop it any more: it is about to change.
  get doomed() {
    return this.end === 'slip' || this.talk[this.part]?.then === 'slip';
  }

  #go(part) {
    this.waiting = null;
    if (ENDS.includes(part)) {
      this.end = part;
      return;
    }
    const now = this.talk[part];
    if (!now) throw new Error(`A talk leads to "${part}", which it does not have`);
    this.part = part;
    this.parts++;
    this.thought = now.thought ?? this.thought;
    // Back at a question it does not ask it all over again.
    const times = this.#been.get(part) ?? 0;
    this.#queue = [...(times === 0 ? now.say : times === 1 ? now.again ?? [] : [])];
    this.#been.set(part, times + 1);
    this.#pause = 0;
  }

  // Something else to say first, for example about the light in its face.
  interject(...say) {
    this.#queue.unshift(...say);
    this.#pause = 0;
  }

  // Whatever it was going to say, it says this instead, and that is the end.
  finish(say, end) {
    this.waiting = null;
    this.#been.clear();
    this.talk = { last: { say, then: end } };
    this.#go('last');
  }

  // The player picks an answer. Returns it, or null if there was none to pick.
  answer(index) {
    const answer = this.answers?.[index];
    if (!answer) return null;
    this.#used.add(answer.say);
    this.#go(answer.to);
    return answer;
  }

  // busy: somebody is still speaking. looked: the player turned their back on it.
  // Returns { line }, { act }, { offer } or null.
  update(dt, { busy = false, looked = false } = {}) {
    if (this.end || busy) return null;
    if (this.#pause > 0) {
      this.#pause -= dt;
      return null;
    }
    if (this.#queue.length) return this.#next(this.#queue.shift());

    const now = this.talk[this.part];
    if (this.waiting) {
      this.#left -= dt;
      const { silence = 'leave', glance } = now;
      if (this.waiting === 'glance' && looked) this.#go(glance.looked);
      else if (this.#left <= 0) this.#go(this.waiting === 'glance' ? glance.stayed : silence);
      return null;
    }
    if (now.glance || (now.answers && this.#open(now).length)) {
      this.waiting = now.answers ? 'answer' : 'glance';
      this.#left = now.answers ? this.patience : this.glance;
      return now.answers ? { offer: this.answers } : null;
    }
    this.#go(now.answers ? now.silence ?? 'leave' : now.then);
    return null;
  }

  #next(item) {
    if (typeof item === 'number') {
      this.#pause = item;
      return null;
    }
    if (item.startsWith('@')) return { act: item.slice(1) };
    return { line: item };
  }
}
