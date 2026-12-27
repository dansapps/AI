/* A robot angler for balancing and for tests. It presses the same two buttons, key and wheel a person has,
   and knows only what a person can see or feel, after a person's reaction time. */
const AnglerBot = (() => {
  const { abs, min, max, floor, sign, atan2, sin, cos } = Math;
  const wrap = a => atan2(sin(a), cos(a));
  // react    seconds from seeing something to acting on it, least and most
  // power    where on the casting meter it tends to let go, and how widely it misses
  // jumpy    chance of striking at a tap or nibble instead of waiting
  // eases    chance of dropping the rod for a jump          sides    chance of leaning against a run
  // drag     the share of the line's limit the drag gives at with both buttons held, or null to leave it alone
  // backs    line tension at which it lets go of the buttons  heave   how widely it misses the gold
  const SKILLS = {
    novice: { react: [.42, .8], power: [.82, .2], jumpy: .3, eases: .3, sides: .1, drag: null, backs: .97, heave: .13 },
    steady: { react: [.27, .48], power: [.95, .05], jumpy: .07, eases: .8, sides: .5, drag: .82, backs: .93, heave: .06 },
    expert: { react: [.2, .32], power: [.985, .015], jumpy: 0, eases: .98, sides: .92, drag: .92, backs: .97, heave: .025 },
  };
  /* sim is an angling simulation. `view` must offer look (read and write). plan may set cadence, notch and heading(). */
  function create(sim, view, skill = 'steady', { random = Math.random, plan = {} } = {}) {
    const K = SKILLS[skill], { s, hooks } = sim, held = { reel: false, rod: false, burn: false };
    const between = ([a, b]) => a + (b - a) * random(), miss = () => (random() + random() - 1) * 1.4;
    const set = (button, down) => { if (held[button] !== down) { held[button] = down; sim.press(button, down); } };
    let t = 0, due = [], aim = 0, phase = 0, wait = .6, notice = null, ease_until = 0, let_go = 0, side = 0;
    const later = (delay, fn) => due.push([t + delay, fn]);
    hooks.on('onState', next => {
      due = [];
      phase = 0;
      notice = null;
      if (next === 'idle') { wait = .5 + random() * .6; held.reel = held.rod = false; }
      if (next === 'bite_tease') { set('rod', false); }
      if (next === 'hookset') later(.45, () => set('rod', false));
      if (next === 'fighting') tuneDrag();
    });
    hooks.on('onBiteTelegraph', (stage, feel) => {
      // A faint touch takes longer to notice.
      const react = between(K.react) * (1.25 - .3 * feel);
      if (stage === 'commit') { set('reel', false); later(react, () => set('rod', true)); }
      else if (random() < K.jumpy) later(react, () => set('rod', true));
      else if (plan.cadence !== 'steady') later(react, () => set('reel', false));
    });
    hooks.on('onMove', (name, move) => {
      side = 0;
      if (name === 'breach' && random() < K.eases) later(between(K.react), () => { ease_until = t + 1.5; });
      else if (random() < K.sides) later(between(K.react), () => { side = sim.s.side; });
    });
    function tuneDrag() {
      if (K.drag === null) return;
      for (let i = 0; i < 25 && sim.drag_force(true, true) / sim.rig.limit > K.drag; i++) sim.notch(-1);
      for (let i = 0; i < 25 && sim.drag_force(true, true) / sim.rig.limit < K.drag - .07 && sim.drag_setting < 1; i++) sim.notch(1);
    }
    // Work the lure. Each pattern is buttons only, so it also checks that the simulation reads them as intended.
    const work = {
      steady() { set('reel', true); },
      twitch(q) { const u = q % 1.15; set('reel', u < .5); set('rod', u > .62 && u < .72 || u > .84 && u < .94); },
      jig(q) { const u = q % 2.1; set('rod', u < .8); set('reel', u > 1 && u < 1.35); },
      bottom(q) { set('reel', q > 2 && s.on_bottom && q % 1.3 < .85); },
      dead(q) { set('reel', q % 11 > 10.75); },
    };
    function step(dt) {
      t += dt;
      phase += dt;
      for (let i = due.length - 1; i >= 0; i--) if (due[i][0] <= t) due.splice(i, 1)[0][1]();
      if (s.state === 'idle') {
        if (phase < wait) return;
        aim = K.power[0] + miss() * K.power[1];
        if (plan.heading) view.look = plan.heading();
        set('reel', true);
      } else if (s.state === 'aiming') {
        if (s.power >= min(.995, aim) || s.held > 1.3) set('reel', false);
      } else if (s.state === 'drifting' || s.state === 'retrieving') {
        if (s.snag) return shake(phase);
        const how = plan.cadence === 'best' || !plan.cadence ? sim.rig.lure.preferred_cadence : plan.cadence;
        if (plan.notch !== undefined) while (sim.retrieve !== plan.notch) sim.notch(sign(plan.notch - sim.retrieve));
        if (s.fouled) { const u = phase % .5; set('reel', false); set('rod', u < .1); return; }
        // Let it sink first, unless it floats or is worked near the top.
        if (s.age < min(3.5, sim.rig.lure.sink_rate ? 1.2 : .3)) { set('reel', false); set('rod', false); return; }
        work[how](s.age);
      } else if (s.state === 'fighting' || s.state === 'landing') fight(dt);
    }
    // Snagged: stop, let the line fall slack, then flick.
    function shake(q) { const u = q % 1.1; set('reel', false); set('rod', u > .95); }
    function fight(dt) {
      const g = s.stage;
      if (g) {
        if (g.beat !== 'brace') return;
        const target = (g.gold[0] + g.gold[1]) / 2;
        let_go ||= target + miss() * K.heave;
        if (g.hold > .2 && g.meter >= let_go) { let_go = 0; set('rod', false); }
        return;
      }
      if (sim.canLand()) {
        if (held.rod && notice !== 'land') { set('rod', false); notice = 'land'; later(between(K.react), () => set('rod', true)); }
        else if (notice !== 'land') { notice = 'land'; later(between(K.react), () => set('rod', true)); }
        set('reel', true);
        return;
      }
      if (notice === 'land') notice = null;
      if (t < ease_until && (s.jump > 0 || s.move?.name === 'breach')) { set('reel', false); set('rod', false); return; }
      const run = sim.surging(), hot = s.line_tension > K.backs || s.break_timer > .05;
      if (hot) { set('reel', false); set('rod', false); notice = 'hot'; later(.35, () => { if (notice === 'hot') notice = null; }); return; }
      if (notice === 'hot') return;
      if (skill === 'novice') { set('reel', true); set('rod', random() < dt ? !held.rod : held.rod); return; }
      // Hold hard against a run, wind when it rests, and take up slack fast when it comes in.
      if (side && run) view.look += wrap(view.bearing() + side * .5 - view.look) * min(1, dt * 4);
      else view.look += wrap(view.bearing() - view.look) * min(1, dt * 4);
      set('burn', s.load <= 0 || s.move?.name === 'charge');
      set('rod', run && s.move.name !== 'charge' ? true : phase % 1.7 < .95);
      set('reel', !(s.drag_payout > .6));
    }
    return { step, skill: K, held };
  }
  return { create, SKILLS };
})();
if (typeof module !== 'undefined') module.exports = AnglerBot;
