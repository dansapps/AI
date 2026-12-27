// Disguise.js
// @version 0.11.0
// Which form the mimic is in. While it is a man, a light held in its face and rude
// company strain it, and at 1 it has had enough of the talk. The body that is drawn
// only follows `form` and `unfold`.

import { clamp } from '../core/math.js';

export class Disguise {
  // talking: the seconds that count while it talks, "talk" in mimic.json.
  constructor(config, onChange = () => {}, talking = config) {
    this.config = config;
    this.talking = talking;
    this.onChange = onChange;
    this.reset('hiker');
  }

  reset(form) {
    this.form = form;
    this.unfold = form === 'true' ? 1 : 0;
    this.strain = 0;
  }

  get changing() {
    return this.unfold !== (this.form === 'true' ? 1 : 0);
  }

  become(form) {
    if (form === this.form) return;
    this.form = form;
    this.strain = 0;
    this.onChange(form, form === 'true' ? this.config.unfoldSeconds : this.config.foldSeconds);
  }

  // Returns true once it has had enough.
  update(dt, { lit = 0, talks = false } = {}) {
    const { unfoldSeconds, foldSeconds } = this.config;
    const { beamSeconds, calmSeconds } = this.talking;
    this.unfold = clamp(this.unfold + (this.form === 'true' ? dt / unfoldSeconds : -dt / foldSeconds), 0, 1);
    if (this.form === 'true') return false;
    if (lit > 0 && talks) this.strain += (dt / beamSeconds) * (0.55 + lit * 0.9);
    else this.strain = Math.max(0, this.strain - dt / calmSeconds);
    return this.strain >= 1;
  }
}
