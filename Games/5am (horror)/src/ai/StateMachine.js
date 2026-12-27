// StateMachine.js
// @version 0.8.0
// One state at a time. A state is an object with any of:
//
//   enter(owner, data)      once, when it starts
//   update(owner, dt)       every frame; return a state's name, or [name, data], to switch
//   notice(owner, sign)     something was heard or seen; may return the same
//   exit(owner)             once, when it ends

const LONGEST_CHAIN = 4; // two states that hand over to each other forever would hang the game

export class StateMachine {
  name = null;
  time = 0; // seconds in this state

  constructor(owner, states, onChange = () => {}) {
    this.owner = owner;
    this.states = states;
    this.onChange = onChange;
  }

  go(name, data = {}) {
    if (!this.states[name]) throw new Error(`Unknown state "${name}"`);
    const from = this.name;
    this.states[from]?.exit?.(this.owner);
    this.name = name;
    this.time = 0;
    this.onChange(name, from, data);
    this.states[name].enter?.(this.owner, data);
  }

  #follow(next) {
    if (!next) return false;
    if (Array.isArray(next)) this.go(...next);
    else this.go(next);
    return true;
  }

  update(dt) {
    this.time += dt;
    for (let i = 0; i < LONGEST_CHAIN; i++) {
      if (!this.#follow(this.states[this.name]?.update?.(this.owner, i ? 0 : dt))) return;
    }
  }

  notice(sign) {
    this.#follow(this.states[this.name]?.notice?.(this.owner, sign));
  }
}
