/* LOWWATER angling simulation.

   Pure logic. It draws nothing, plays nothing and touches no browser object, so the same file runs
   inside the game and in tools/fishsim.cjs.

     cfg    every number, from data/fishing.json
     env    what it may ask about the world (listed above `create`)
     hooks  what it reports, so that picture, sound and HUD stay out of the maths

   Time only moves in fixed steps of 1 / cfg.sim.hz. A long frame is clamped to cfg.sim.max_dt and cut
   into those steps. It is never simulated in one leap. */
const Angling = (() => {
  const { abs, min, max, sin, cos, sqrt, hypot, atan2, exp, pow, floor, round, log2, sign, PI } = Math;
  const TAU = 2 * PI;
  const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (v, lo, hi) => { const t = clamp((v - lo) / (hi - lo || 1e-9), 0, 1); return t * t * (3 - 2 * t); };
  const wrap = a => atan2(sin(a), cos(a));
  const settle = (from, to, rate, dt) => to + (from - to) * exp(-rate * dt);
  // 1 inside a window, falling to `least` over `soft` beyond either end.
  const inside = (v, [lo, hi], soft, least = 0) => 1 - (1 - least) * ease(max(lo - v, v - hi, 0), 0, soft);
  // Headings run clockwise from north, which is -z.
  const toward = (a, b) => atan2(b.x - a.x, a.z - b.z);
  const flat = (a, b) => hypot(a.x - b.x, a.z - b.z);

  // The states of the fishing loop, and the only ways from one to the next.
  const FLOW = {
    idle:       ['aiming'],
    aiming:     ['airborne', 'idle'],
    airborne:   ['drifting', 'idle'],
    drifting:   ['retrieving', 'bite_tease', 'idle'],
    retrieving: ['drifting', 'bite_tease', 'idle'],
    bite_tease: ['hookset', 'drifting', 'idle'],
    hookset:    ['fighting', 'drifting', 'idle'],
    fighting:   ['landing', 'resolved', 'idle'],
    landing:    ['fighting', 'resolved', 'idle'],
    resolved:   ['idle'],
  };
  const FISH_STATES = ['patrol', 'curious', 'investigate', 'strike', 'hooked', 'thrash', 'breach', 'exhausted', 'escaped'];

  const HOOKS = {
    onState: 'next, was, why',
    onCast: 'power, perfect            the lure leaves the rod tip',
    onStop: 'why, was, fish            the line comes in, for whatever reason',
    onSplash: 'position, intensity, type, radius',
    onFishState: 'fish, next, was, why',
    onSpook: 'fish, why, amount',
    onRefuse: 'fish, why',
    onBiteTelegraph: 'stage, feel, fish     tap, nibble or commit, and how clearly it comes up the line',
    onHookset: 'quality, name, fish',
    onSnag: 'what                      weed, wood, rock, debris, free or clear',
    onRodBendUpdate: 'angle, curvature',
    onLineStress: 'ratio, isWarning',
    onDragScream: 'payout_speed',
    onSlack: 'share                     how near it is to spitting the hook, 0 to 1',
    onMove: 'name, move, fish          what a hooked fish does next',
    onFishBreach: 'species, height, fish',
    onSecondWind: 'fish, says, round',
    onLanding: 'beat, stage               brace, lift or slip',
    onBasket: 'what, fish, inside         in, out, shut, spill or empty',
    onLost: 'result, how, fish',
    onResolved: 'result',
    onWaterEvent: 'kind, event               boil, gust or over',
  };
  // Anyone may listen. bus.on(name, fn) adds a listener and bus.onName(...) calls them all.
  function hookBus() {
    const heard = {}, bus = {};
    for (const name in HOOKS) {
      heard[name] = [];
      bus[name] = (...args) => { for (const fn of heard[name]) fn(...args); };
    }
    bus.on = (name, fn) => {
      if (!heard[name]) throw new Error('No such hook: ' + name);
      heard[name].push(fn);
      return bus;
    };
    return bus;
  }

  /* What the host provides. Metres, seconds, radians.
       angler()           { x, y, z, look, pitch }
       depth(x, z)        metres of water, 0 on land
       surface(x, z)      height of the water
       cover(x, z)        { weed, wood, rock, drop }, each 0 to 1
       flow(x, z)         { x, z }, the current without wind
       wind()             { x, z }, the steady wind
       conditions()       { light, clarity, chop, pressure, trend }: 0 to 1, but hPa and hPa per hour for the last two
       boat()             { x, z, noise }, noise being how far it carries
       mode, novice()     which cfg.modes entry applies, and whether nothing has been caught yet
     and may provide
       solid(x, z, r)     true inside an obstacle             blocked(pos)     why a cast stops in the air, or null
       route(pos)         { x, z, run } where the line last bends on its way to pos, or null
       keep(pos, room)    push a point out of the boat        lead(s, pos, step, room)   walk a fish round the boat
       leash()            how far from the rail it may be on that walk before it is hauled in again; 4 if not given
       holds(fish)        false if the rod can never hold it  help(fish)       { pull, tire, land } from a crane
       reach(fish)        how near it must be to lift it      patrol(fish, dt) true if the host moved it
       shy(fish)          true if it will not look at a lure  appeal(fish, rig) a factor on its interest
       taken(fish)        true if something else gets it just before it bites
       special(dt)        runs the fight for a fish marked `special`
       boom()             { x, z } under the tip of a crane, for its basket to hang from
       shoal(pos, how)    send small fish past a basket      summon(pos, how)   send something big toward a crane's hook
       staged             true if the host stages the lift and calls lifted() when it is over */
  function create(cfg, env, { random = Math.random, vec = () => ({ x: 0, y: 0, z: 0 }), hooks = hookBus(), strict = true } = {}) {
    const between = ([lo, hi]) => lo + (hi - lo) * random();
    const bell = () => (random() + random() + random()) / 1.5 - 1;
    const solid = env.solid || (() => false);

    // ------------------------------------------------------------------ State
    const s = {}, pos = vec(), velocity = vec(), track = [], pressure = new Map();
    const input = { reel: false, rod: false, burn: false };
    const water = { boils: [], gusts: [], debris: [], next_boil: null, next_gust: null };
    const clock = { t: 0, left: 0, mind: 0, score: 0, rod: 9, reel: 0, still: 0 };
    let fish = [], rig = null, rules = null, sky = null;
    let drag_setting = cfg.fight.drag.start, retrieve = cfg.retrieve.start;

    const blank = () => ({
      state: 'idle', since: 0, last_stop: '',
      // the cast
      power: 0, held: 0, perfect: false, release_in: 0, flight: 0,
      // the lure and the line to it
      age: 0, line_out: 0, belly: 0, lure_speed: 0, on_bottom: false, twitch: 0, rod_lift: 0, snag: null, snag_risk: 0, fouled: 0,
      cadence: 'dead', cadence_weights: { steady: 0, twitch: 0, jig: 0, bottom: 0, dead: 1 },
      // the bite
      target: null, bite: null, hook: null, hookset_quality: 0,
      // the fight
      line_tension: 0, load: 0, drag_payout: 0, slack_timer: 0, break_timer: 0, line_wear: 0, throw_hook_chance: 0,
      fish_stamina: 1, gain: 0, tired: false, move: null, jump: 0, jump_height: 0, eased: 0, heading: 0, pull: 0,
      round: 0, second_winds: 0, breaches: 0, buried: 0, side: 0, turning: 0, led: false, halted: 0, stuck: 0, mark: null, look: 1, run_length: null, overrun: 0, outgunned: false, spike: null,
      fight_time: 0, peak_tension: 0, paid_out: 0,
      // the landing
      stage: null, lifts: 0, clean: true, dive_in: null, dived: false,
      // the basket
      inside: [], bait: 1, called: 0, depth_goal: 0, hoist: 0, lid: 0, kick: 0, kick_in: 1, spilled: 0, full: false,
      result: null,
      // scratch space for whoever draws it, emptied with the rest
      view: {},
    });
    function wipe() {
      for (const k in s) if (k !== 'pos' && k !== 'velocity') delete s[k];
      Object.assign(s, { pos, velocity }, blank());
      track.length = 0;
      input.reel = input.rod = false;
    }
    wipe();

    function readRules() {
      const m = { ...cfg.modes.standard, ...cfg.modes[env.mode] };
      if (env.novice?.()) for (const k in cfg.modes.first_catch) m[k] *= cfg.modes.first_catch[k];
      return m;
    }
    rules = readRules();

    // ------------------------------------------------------------------ Telemetry: a running log for a HUD or a terminal.
    const tele = { log: [], echo: null, scores: [], tension: [], payout: null };
    function tell(kind, text) {
      const row = { t: clock.t, kind, text };
      tele.log.push(row);
      if (tele.log.length > 400) tele.log.shift();
      tele.echo?.(row);
    }
    function go(next, why = '') {
      if (s.state === next) return;
      if (!FLOW[s.state].includes(next)) {
        tell('error', `${s.state} cannot become ${next}`);
        if (strict) throw new Error(`Angling: ${s.state} cannot become ${next}`);
      }
      const was = s.state;
      s.state = next;
      s.since = 0;
      tell('state', `${was} -> ${next}${why ? '  (' + why + ')' : ''}`);
      hooks.onState(next, was, why);
    }
    function setFish(f, next, why = '') {
      if (f.state === next) return;
      const was = f.state;
      f.state = next;
      f.state_time = 0;
      if (f === s.target || next === 'strike' || next === 'investigate' || was === 'investigate')
        tell('fish', `${f.def.name}: ${was} -> ${next}${why ? '  (' + why + ')' : ''}`);
      hooks.onFishState(f, next, was, why);
    }

    // ------------------------------------------------------------------ Gear. Each piece trades one thing for another.
    // ids.crane is 'hook' or 'basket' when the crane does the fishing instead of a rod.
    function equip(ids) {
      const C = ids.crane ? cfg.crane.hook : null, basket = ids.crane === 'basket' ? cfg.crane.basket : null;
      const rod = C?.rod || cfg.rods[ids.rod], reel = C?.reel || cfg.reels[ids.reel], line = C?.line || cfg.lines[ids.line], lure = basket?.bait || C?.lure || cfg.lures[ids.lure];
      rig = {
        rod, reel, line, lure, ids: { ...ids }, crane: ids.crane || null, basket,
        // What fish remember a lure by.
        key: ids.crane || ids.lure,
        max_drag: rod.power * reel.max_drag,
        torque: rod.power * reel.torque,
        limit: rod.power * line.breaking_strength,
        crank: reel.gear_ratio * cfg.fight.reel_speed,
        // How badly the lure suits the rod: 0 is a match, 1 is three doublings of weight away from it.
        mismatch: clamp(abs(log2(lure.mass / rod.ideal_mass)) / 3, 0, 1),
      };
      return rig;
    }
    // The pull, in kilograms, at which the spool starts to give line.
    function drag_force(rod = input.rod, reel = input.reel) {
      const D = cfg.fight.drag;
      return rig.max_drag * (D.floor + (1 - D.floor) * pow(drag_setting, D.curve)) * (rod ? D.press : 1) * (reel ? D.crank : 1);
    }
    const line_limit = () => rig.limit * (1 - cfg.fight.wear.weaken * s.line_wear);

    // ------------------------------------------------------------------ Water: wind and gusts, boils of baitfish, drifting debris.
    function windNow() {
      const w = env.wind(), out = { x: w.x, z: w.z };
      for (const g of water.gusts) {
        const k = sin(PI * clamp(g.t / g.lasts, 0, 1)) * g.power;
        out.x += cos(g.angle) * k;
        out.z += sin(g.angle) * k;
      }
      return out;
    }
    // The current at a point. Wind drags the top layer along with it.
    function flowAt(x, z, y = 0) {
      const f = env.flow(x, z), w = windNow(), k = cfg.water.wind_drift * exp(min(0, y) / 1.4);
      return { x: f.x + w.x * k, z: f.z + w.z * k };
    }
    function boilAt(p) {
      let k = 0;
      for (const b of water.boils) k = max(k, ease(b.r * 1.8 - flat(b, p), 0, b.r));
      return k;
    }
    function startBoil(x, z) {
      const B = cfg.events.boil, b = { x, z, r: B.radius, t: 0, lasts: between(B.lasts) };
      water.boils.push(b);
      tell('water', `baitfish boil ${flat(b, env.angler()).toFixed(0)} m away for ${b.lasts.toFixed(0)} s`);
      hooks.onWaterEvent('boil', b);
      return b;
    }
    function startGust() {
      const G = cfg.events.gust, w = env.wind();
      const g = { t: 0, lasts: between(G.lasts), power: between(G.power), angle: atan2(w.z, w.x) + (random() - .5) * 2 * G.swing };
      water.gusts.push(g);
      tell('water', `gust of ${g.power.toFixed(1)} m/s for ${g.lasts.toFixed(0)} s`);
      hooks.onWaterEvent('gust', g);
      return g;
    }
    function stirWater(dt) {
      const E = cfg.events, p = env.angler();
      water.next_boil ??= between(E.boil.every) * .5;
      water.next_gust ??= between(E.gust.every);
      if ((water.next_boil -= dt) < 0) {
        water.next_boil = between(E.boil.every);
        for (let i = 0; i < 14; i++) {
          const a = random() * TAU, r = between(E.boil.range), x = p.x + sin(a) * r, z = p.z - cos(a) * r;
          if (env.depth(x, z) > 1.6 && !solid(x, z, 3)) { startBoil(x, z); break; }
        }
      }
      if ((water.next_gust -= dt) < 0) { water.next_gust = between(E.gust.every); startGust(); }
      for (const list of [water.boils, water.gusts])
        for (let i = list.length - 1; i >= 0; i--)
          if ((list[i].t += dt) > list[i].lasts) hooks.onWaterEvent('over', list.splice(i, 1)[0]);
      // Rafts of leaves and sticks ride the current. One left far behind turns up again nearer the angler.
      const D = E.debris;
      while (water.debris.length < D.count) {
        const id = water.debris.length;
        water.debris.push({ id, x: 1e9, z: 0, r: D.radius * (.6 + .8 * random()), turn: random() * TAU });
      }
      for (const d of water.debris) {
        const f = flowAt(d.x, d.z);
        d.x += f.x * dt;
        d.z += f.z * dt;
        d.turn += dt * .12 * (d.id % 2 ? 1 : -1);
        if (flat(d, p) < D.spread * 1.3 && env.depth(d.x, d.z) > .4) continue;
        const a = random() * TAU, r = D.spread * (.35 + .8 * random()), x = p.x + sin(a) * r, z = p.z - cos(a) * r;
        if (env.depth(x, z) > .8 && !solid(x, z, 1)) { d.x = x; d.z = z; }
      }
    }

    // ------------------------------------------------------------------ Fishing pressure. The same lure in the same place,
    // cast after cast, stops being interesting. A new place, a new cadence or a new lure starts afresh; so does time.
    const cellOf = p => floor(p.x / cfg.mind.pressure.cell) + ':' + floor(p.z / cfg.mind.pressure.cell);
    const faded = m => m.level * pow(.5, (clock.t - m.at) / cfg.mind.pressure.half_life);
    function pressure_penalty(p) {
      const P = cfg.mind.pressure, m = pressure.get(cellOf(p));
      if (!m) return 0;
      let v = faded(m);
      if (m.lure !== rig.key) v *= P.new_lure;
      else if (s.age > 1.5 && m.cadence && m.cadence !== s.cadence) v *= P.new_cadence;
      return min(P.most, v);
    }
    function addPressure(p) {
      const P = cfg.mind.pressure, key = cellOf(p), m = pressure.get(key);
      const level = m ? faded(m) * (m.lure === rig.key ? 1 : .5) : 0;
      pressure.set(key, { level: min(1, level + P.per_cast), at: clock.t, lure: rig.key, cadence: m?.cadence || null });
      if (pressure.size > 200) for (const [k, v] of pressure) if (faded(v) < .03) pressure.delete(k);
    }

    // ------------------------------------------------------------------ Casting.
    // The meter climbs, slows toward the top, falls away if held too long, and climbs again.
    function castPower(t) {
      const C = cfg.cast, again = C.rise * .85;
      if (t < C.rise) return .04 + .96 * (1 - pow(1 - t / C.rise, 1.5));
      const u = (t - C.rise) % (C.hold + C.fall + again);
      if (u < C.hold) return 1;
      if (u < C.hold + C.fall) return 1 - (1 - C.floor) * pow((u - C.hold) / C.fall, 1.5);
      return C.floor + (1 - C.floor) * (1 - pow(1 - (u - C.hold - C.fall) / again, 1.5));
    }
    const sweetSpot = () => cfg.cast.sweet[env.mode] ?? cfg.cast.sweet.standard;
    function castRange(power) {
      const C = cfg.cast, suits = 1 - C.mismatch_range * rig.mismatch;
      if (rig.basket) return mix(rig.basket.reach[0], rig.basket.reach[1], power);
      return min(C.max_range, (C.base_range + power * rig.rod.cast) * rig.lure.cast * rig.reel.cast * suits * (power >= sweetSpot() ? C.perfect_range : 1));
    }
    // Spread of a cast, in radians and as a share of its length: mistimed, blown about, or thrown on a rod that does not suit the lure.
    function castSpread(power) {
      const C = cfg.cast.scatter, w = windNow(), a = env.angler().look, across = abs(w.x * cos(a) + w.z * sin(a));
      const late = C.timing * .5 * max(0, sweetSpot() - power);
      return (late + C.wind * across + C.mismatch * rig.mismatch) * rig.reel.accuracy * (power >= sweetSpot() ? C.perfect : 1);
    }
    function castVelocity(power, off_line = 0, off_length = 0) {
      const p = env.angler(), up = clamp(.39 + p.pitch * .51, .224, .971), a = p.look + off_line;
      const v = sqrt(9.81 * castRange(power) * (1 + off_length) / max(.48, sin(2 * up))) * .964;
      return { x: sin(a) * v * cos(up), y: v * sin(up), z: -cos(a) * v * cos(up) };
    }
    function flyStep(at, v, dt) {
      const w = windNow(), C = cfg.cast, k = 1 - C.air_drag * dt;
      v.y -= 9.81 * dt;
      v.x = (v.x + w.x * C.wind_push * dt) * k;
      v.y *= k;
      v.z = (v.z + w.z * C.wind_push * dt) * k;
      at.x += v.x * dt;
      at.y += v.y * dt;
      at.z += v.z * dt;
    }
    function release() {
      const spread = castSpread(s.power), [least, more] = rig.crane ? cfg.crane.hook.throw : cfg.cast.throw;
      if (rig.basket) return lower();
      s.perfect = s.power >= sweetSpot();
      s.release_in = least + more * s.power;
      Object.assign(velocity, castVelocity(s.power, spread * bell(), spread * bell() * .9));
      tell('cast', `power ${s.power.toFixed(2)}${s.perfect ? ' perfect' : ''}, range ${castRange(s.power).toFixed(1)} m, spread ${(spread * 57.3).toFixed(1)} deg`);
      go('airborne', s.perfect ? 'perfect' : '');
    }
    // A basket is not thrown. The boom reaches out as far as the meter says, and it goes straight down.
    function lower() {
      const p = env.angler(), d = castRange(s.power);
      pos.x = p.x + sin(p.look) * d;
      pos.z = p.z - cos(p.look) * d;
      velocity.x = velocity.z = 0;
      velocity.y = -rig.basket.lower;
      tell('cast', `basket ${d.toFixed(1)} m out`);
      hooks.onCast(s.power, false);
      go('airborne', 'lowering');
    }
    function airborneStep(dt) {
      if (rig.basket) {
        const top = env.surface(pos.x, pos.z);
        s.flight += dt;
        if (s.flight === dt) pos.y = top + 3.2;
        const why = env.blocked?.({ x: pos.x, y: top + .3, z: pos.z });
        if (why) return stop(why);
        pos.y += velocity.y * dt;
        if (pos.y <= top) env.depth(pos.x, pos.z) < rig.basket.clear + .8 ? stop('too shallow') : touchDown();
        return;
      }
      if (s.release_in > 0) {
        const p = env.angler();
        pos.x = p.x + sin(p.look) * 1.26;
        pos.y = p.y + 2.07;
        pos.z = p.z - cos(p.look) * 1.26;
        if ((s.release_in -= dt) > 0) return;
        s.release_in = 0;
        hooks.onCast(s.power, s.perfect);
      }
      s.flight += dt;
      flyStep(pos, velocity, dt);
      const why = env.blocked?.(pos);
      if (why) return stop(why);
      if (pos.y <= env.surface(pos.x, pos.z)) env.depth(pos.x, pos.z) < .28 ? stop('too shallow') : touchDown();
    }
    function touchDown() {
      const S = cfg.splash, fall = hypot(velocity.x, velocity.y, velocity.z);
      const loud = (S.base + S.per_gram * rig.lure.mass + S.per_speed * fall) * rig.rod.quiet * (s.perfect ? S.perfect : 1);
      const radius = mix(S.radius[0], S.radius[1], clamp(loud, 0, 1.4));
      pos.y = env.surface(pos.x, pos.z) - .06;
      s.line_out = flat(pos, env.angler());
      s.age = 0;
      addPressure(pos);
      if (rig.basket) s.depth_goal = min(rig.basket.depth, env.depth(pos.x, pos.z) - rig.basket.clear);
      go('drifting', `${s.line_out.toFixed(1)} m out`);
      hooks.onSplash(pos, loud, 'lure', radius);
      splashSpook(pos, loud, radius);
    }
    // A splash frightens whatever is close to it, less so the deeper it lies.
    function splashSpook(at, loud, radius) {
      for (const f of fish) {
        const d = flat(f.pos, at);
        if (d > radius || f === s.target || f.state === 'escaped') continue;
        const deep = 1 + cfg.splash.depth_shield * max(0, -f.pos.y), busy = (boilAt(at) > .3 ? .25 : 1) * (1 - cfg.water.chop.muffles * sky.chop);
        const spook_impulse = cfg.splash.spook * loud * (1 - d / radius) * profile(f.def).wariness * rules.spook * busy / deep;
        f.spook += spook_impulse;
        f.interest *= 1 - min(.8, spook_impulse);
        hooks.onSpook(f, 'splash', spook_impulse);
        if (spook_impulse > .05) tell('spook', `${f.def.name} +${spook_impulse.toFixed(2)} from the splash ${d.toFixed(1)} m away`);
      }
    }

    // ------------------------------------------------------------------ The lure in the water.
    const inWater = () => s.state === 'drifting' || s.state === 'retrieving';
    // How well the last few seconds of handling match each way of working a lure. `track` holds those seconds.
    function readCadence() {
      const C = cfg.cadence, W = { steady: 0, twitch: 0, jig: 0, bottom: 0, dead: 0 }, n = track.length;
      if (n < 8) { W.dead = 1; return W; }
      let reel = 0, low = 0, speed = 0, pulses = 0, lifts = 0, y0 = 1e9, y1 = -1e9;
      for (let i = 0; i < n; i++) {
        const q = track[i], b = track[i - 1];
        reel += q.reel / n;
        low += q.low / n;
        speed += q.speed / n;
        y0 = min(y0, q.y);
        y1 = max(y1, q.y);
        if (!b) continue;
        if (q.twitch > b.twitch) pulses++;                 // a tap of the rod
        if (!q.reel && b.reel && b.burst < .55) pulses++;  // a short turn of the handle, then a stop
        if (q.lift > .3 && b.lift <= .3) lifts++;
      }
      const full = min(1, 1.4 * n / (cfg.retrieve.memory * cfg.sim.mind_hz));
      W.jig = min(1, lifts / (C.jig.lifts * full * .5)) * ease(y1 - y0, C.jig.swing * .4, C.jig.swing * 1.4);
      W.twitch = min(1, pulses / (C.twitch.pulses * full)) * (1 - .5 * ease(reel, .75, 1)) * (1 - .6 * W.jig);
      W.bottom = ease(low, .35, .7) * inside(speed, C.bottom.speed, .4) * (1 - .6 * W.jig);
      W.steady = ease(reel, .45, C.steady.duty) * (1 - .8 * W.twitch) * (1 - .7 * W.jig) * (1 - .6 * W.bottom);
      W.dead = 1 - ease(reel + .25 * pulses + .3 * lifts, C.dead.duty * .4, C.dead.duty * 2.6);
      return W;
    }
    function sampleLure() {
      const above = pos.y - env.surface(pos.x, pos.z) + env.depth(pos.x, pos.z), keep = floor(cfg.retrieve.memory * cfg.sim.mind_hz);
      track.push({ reel: +input.reel, burst: clock.reel, twitch: +(s.twitch > 0), lift: s.rod_lift, y: pos.y, low: +(above < cfg.cadence.bottom.height), speed: s.lure_speed });
      if (track.length > keep) track.shift();
      const W = s.cadence_weights = readCadence();
      s.cadence = Object.keys(W).reduce((a, b) => W[b] > W[a] ? b : a);
      const m = pressure.get(cellOf(pos));
      if (m && s.age > 2) m.cadence = s.cadence;
    }
    const lifting = () => input.rod && clock.rod > .18;
    function lureStep(dt) {
      if (rig.basket) return basketStep(dt);
      if (rig.crane) callFish(cfg.crane.hook.call.after, env.summon, cfg.crane.hook.call);
      const R = cfg.retrieve, l = rig.lure, p = env.angler(), route = env.route?.(pos) || null, a = toward(pos, route || p);
      const before = { x: pos.x, y: pos.y, z: pos.z }, top = env.surface(pos.x, pos.z), f = flowAt(pos.x, pos.z, pos.y);
      const lift = clamp(s.rod_lift + dt * (lifting() ? 1 / R.lift_time[0] : -1 / R.lift_time[1]), 0, 1), rising = max(0, lift - s.rod_lift) / dt;
      s.rod_lift = lift;
      s.twitch = max(0, s.twitch - dt);
      let v = input.reel ? R.speeds[retrieve] * rig.reel.gear_ratio / 6 * (input.burn ? R.burn : 1) : 0;
      // Wind and current put a bow in the line. It has to come in before the lure moves properly.
      const B = cfg.belly, w = windNow(), push = abs(cos(a) * w.x + sin(a) * w.z) * B.wind + abs(cos(a) * f.x + sin(a) * f.z) * B.current;
      s.belly = clamp(s.belly + dt * push * s.line_out / 30 * (input.reel ? .35 : 1), 0, B.most * s.line_out);
      const taken = min(s.belly, v * B.take_up * dt);
      s.belly -= taken;
      if (taken > 0) v *= .45;
      if (s.snag) return snagStep(dt);

      const pull = v + (s.twitch > 0 ? R.twitch[0] : 0) + rising * R.lift_height * .5;
      pos.x += (sin(a) * pull + f.x) * dt;
      pos.z += (-cos(a) * pull + f.z) * dt;
      const depth = env.depth(pos.x, pos.z), bed = top - depth + .12;
      if (l.sink_rate === 0) pos.y = top + .02;
      else {
        // Reeled in it planes up, but no higher than the top of the band it is built to run in.
        let vy = input.reel ? .17 * v - .55 * l.sink_rate : -l.sink_rate;
        if (input.reel && top - pos.y < l.depth_band[0]) vy = -.35;
        if (input.reel && (l.action === 'Dive' || l.action === 'Wobble')) {
          const runs_at = top - mix(l.depth_band[0], l.depth_band[1], clamp(v / 1.8, .25, 1));
          vy = clamp((runs_at - pos.y) * 1.4, -1.1, .7);
        }
        vy += rising * R.lift_height + (s.twitch > 0 ? .9 : 0);
        pos.y = clamp(pos.y + vy * dt, min(bed, top - .07), top - .07);
      }
      env.keep?.(pos, .14);
      s.on_bottom = pos.y < bed + .16;
      s.line_out = route ? route.run + flat(route, pos) : flat(p, pos);
      const moved = hypot(pos.x - before.x, pos.y - before.y, pos.z - before.z);
      s.lure_speed = settle(s.lure_speed, hypot(pos.x - before.x - f.x * dt, pos.y - before.y, pos.z - before.z - f.z * dt) / dt, 7, dt);

      if (dragThrough(pos.y - bed, moved)) return;
      foulStep(top, rising, dt);
      if (s.line_out < 1.9 || depth < .24 || solid(pos.x, pos.z, .12) || route && flat(route, pos) < .45) return stop('retrieved');
      if (s.line_out > rig.reel.max_spool) return stop('out of line');
      const working = input.reel || s.twitch > 0 || input.rod;
      clock.still = working ? 0 : clock.still + dt;
      if (working && s.state === 'drifting') go('retrieving');
      else if (s.state === 'retrieving' && clock.still > .7) go('drifting');
    }
    // Weeds, timber and rock take hold of whatever is dragged through them. True once the lure is caught.
    function dragThrough(height, moved) {
      const S = cfg.snag, c = env.cover(pos.x, pos.z), weeds = c.weed * S.weed * ease(1.5 - height, 0, 1.2);
      const thick = weeds + (c.wood * S.wood + c.rock * S.rock) * ease(S.height - height, 0, S.height), rate = thick * rig.lure.snag_profile * (s.on_bottom ? 1.4 : 1);
      s.snag_risk = clamp(rate * 2, 0, 1);
      if (thick < .02 || random() > 1 - exp(-S.per_metre * rate * moved)) return false;
      catchSnag(weeds > thick * .5 ? 'weed' : c.wood > c.rock ? 'wood' : 'rock');
      return true;
    }
    // Floating leaves and weed wrap round a lure near the top. A sharp twitch shakes them off.
    function foulStep(top, rising, dt) {
      if (!s.fouled && input.reel && pos.y > top - .5 && water.debris.some(d => flat(d, pos) < d.r)) {
        s.fouled = 1;
        tell('snag', 'fouled by drifting debris');
        hooks.onSnag('debris');
      } else if (s.fouled && (s.twitch > 0 || rising > .5) && (s.fouled -= dt * 3.2) <= 0) {
        s.fouled = 0;
        tell('snag', 'debris shaken off');
        hooks.onSnag('clear');
      }
    }

    // ------------------------------------------------------------------ Snags. Reeling only loads the line.
    // A pop of the rod works it loose, and a flick after letting the line go slack works better on wood and rock.
    function catchSnag(kind) {
      s.snag = { kind, hold: .55 + .45 * random(), rest: 0 };
      s.line_tension = .3;
      tell('snag', `caught on ${kind}`);
      hooks.onSnag(kind);
      if (s.state === 'drifting') go('retrieving', 'snagged');
    }
    function snagStep(dt) {
      const S = cfg.snag, g = s.snag, slack = g.rest > .25;
      g.rest = input.reel || input.rod ? 0 : g.rest + dt;
      s.lure_speed = 0;
      s.line_tension = settle(s.line_tension, input.reel ? 1.25 : lifting() ? .8 : slack ? .02 : .3, input.reel ? 1.1 : 6, dt);
      s.load = s.line_tension * line_limit();
      hooks.onRodBendUpdate(s.line_tension, .5 + .5 * s.line_tension);
      hooks.onLineStress(s.line_tension, s.line_tension > cfg.fight.warn);
      // Weeds also tear under a steady pull.
      if (g.kind === 'weed' && s.line_tension > .45 && s.line_tension < .95) g.hold -= S.pull * dt;
      if (g.hold <= 0) return freeSnag();
      s.break_timer = s.line_tension > 1 ? s.break_timer + dt : max(0, s.break_timer - dt);
      if (s.break_timer > cfg.fight.break_buffer) stop('snapped off');
    }
    function popSnag() {
      const S = cfg.snag, g = s.snag, slack = g.rest > S.flick_rest, hard = g.kind !== 'weed';
      const force = (slack ? S.flick * (hard ? 1.25 : .8) : between(S.pop) * (hard ? .75 : 1.2)) * mix(.75, 1.25, rig.rod.action);
      g.hold -= force;
      g.rest = 0;
      s.line_tension = min(1, s.line_tension + .22);
      s.line_wear = min(1, s.line_wear + (hard ? .04 : .012) * (1 - rig.line.abrasion_resistance));
      tell('snag', `${slack ? 'slack flick' : 'rod pop'} -${force.toFixed(2)}, ${max(0, g.hold).toFixed(2)} left`);
      if (g.hold <= 0) freeSnag();
    }
    function freeSnag() {
      if (s.snag.kind === 'weed' && random() < .5) s.fouled = 1;
      s.snag = null;
      s.break_timer = s.line_tension = 0;
      pos.y = min(pos.y + .35, env.surface(pos.x, pos.z) - .07);
      tell('snag', 'free');
      hooks.onSnag('free');
    }

    // ------------------------------------------------------------------ Fish. Each is an agent with a temperament, a memory and a mood.
    const profiles = new Map();
    // A species is its archetype with its own changes on top. Numbers under `override.fight` multiply.
    function profile(def) {
      if (profiles.has(def)) return profiles.get(def);
      const a = cfg.archetypes[def.archetype], o = def.override || {};
      const p = { ...a, ...o, key: def.archetype, cover: { ...a.cover, ...o.cover }, fight: { ...a.fight, moves: { ...a.fight.moves } } };
      for (const k in o.fight) (k in p.fight.moves ? p.fight.moves : p.fight)[k] *= o.fight[k];
      profiles.set(def, p);
      return p;
    }
    // Give a fish what an agent needs. The host owns the list and may add fields of its own.
    // It must come with def, pos, cm, kg and dir (its heading, measured from +x toward +z).
    const enlist = f => Object.assign(f, {
      state: 'patrol', state_time: 0, resting: false, interest: 0, spook: 0, rest: 0, timer: random() * 3, look_time: 0, last_jolt: 0, last_speed: 0,
      hunger: .65 + .7 * random(), seen: {}, score: null, depth: f.pos.y,
    });
    const lureFits = kind => kind === rig.lure.preferred_cadence ? cfg.cadence.match_best : kind === rig.lure.second_cadence ? cfg.cadence.match_second : cfg.cadence.match_other;

    // How much this fish wants the lure right now, and why. Every part is about 1 when it is right.
    // `beside` asks how much it would want it if it were right next to it.
    function attraction(f, beside = false) {
      const M = cfg.mind, P = profile(f.def), l = rig.lure, S = P.sense;
      const d = hypot(f.pos.x - pos.x, (f.pos.y - pos.y) * 1.25, f.pos.z - pos.z);
      // It sees the lure in clear, bright water, feels it in dark water, or smells it close by.
      const glow = l.action === 'Glow' ? .5 * (1 - sky.light) : 0, view = mix(cfg.water.see[0], cfg.water.see[1], sky.clarity) * (.35 + .65 * sky.light + glow) * (1 - cfg.water.chop.dims * sky.chop);
      const see = S.sight * mix(.6, 1.1, l.flash) * clamp(1.15 - d / (view * 2 + 2.5), 0, 1);
      const feel = S.vibration * l.vibration * 1.25 * min(1, .25 + s.lure_speed * .8) * clamp(1.2 - d / (6 + 15 * l.vibration), 0, 1);
      const smell = S.smell * (l.natural ? 1.1 : .12) * clamp(1.15 - d / 13, 0, 1);
      const notice = beside ? 1 : min(1.25, max(see, feel, smell) + .25 * min(see, max(feel, smell)));
      // Is it food, is it the right mouthful, and does it move like food?
      const food = l.target === 4 ? M.any_match : f.def.bait === l.target ? M.lure_match : M.lure_other;
      const meal = inside(log2(l.size / f.cm), M.meal.ratio.map(log2), M.meal.octaves, M.meal.least);
      let cadence = 0, all = 0;
      for (const k in s.cadence_weights) {
        cadence += s.cadence_weights[k] * P.cadence[k] * lureFits(k);
        all += s.cadence_weights[k];
      }
      cadence = clamp(cadence / max(.35, all), .2, 1.6);
      const speed = s.cadence === 'dead' ? 1 : inside(s.lure_speed, P.speed, 1.2, M.wrong_speed);
      // Does it like the water here and now?
      const light = inside(sky.light, P.light, .35, M.wrong_window), clarity = inside(sky.clarity, P.clarity, .4, M.wrong_window);
      const level = inside(-pos.y, P.depth, max(2, P.depth[1] * .5), M.wrong_window);
      const c = env.cover(pos.x, pos.z), open = 1 - max(c.weed, c.wood, c.rock, c.drop);
      const cover = 1 + clamp(P.cover.weed * c.weed + P.cover.wood * c.wood + P.cover.rock * c.rock + P.cover.drop * c.drop + P.cover.open * open, -.45, .8);
      const glass = 1 + (sky.trend < -.4 ? cfg.water.pressure.falling_bonus * min(1, -sky.trend / 1.6) : sky.trend > .8 ? -.18 : 0);
      const frenzy = 1 + (cfg.events.boil.frenzy - 1) * boilAt(pos);
      const memory = (1 - pressure_penalty(pos)) * pow(.62, f.seen[rig.key] || 0), clean = s.fouled || s.snag ? cfg.snag.fouled : 1;
      const total = notice * food * meal * cadence * speed * light * clarity * level * cover * glass * f.hunger * frenzy * memory * clean
        * l.attraction * (s.perfect ? 1.08 : 1) * (env.appeal?.(f, rig) ?? 1);
      return { total, d, notice, lure: food * meal, cadence, speed, water: light * clarity * level, cover, hunger: f.hunger * glass, frenzy, memory, clean };
    }
    // What puts it off while it looks: a line it can see, a lure too loud for clear water, the boat overhead. A ripple hides the line.
    function unease(f, d) {
      const M = cfg.mind, b = env.boat(), clear = sky.clarity * (.4 + .6 * sky.light), near = flat(b, f.pos), carries = b.noise + 2;
      let v = 0;
      if (d < 2.6) v += M.line_fear * rig.line.visibility * clear * (1 - d / 2.6) * (1 - cfg.water.chop.hides_line * sky.chop);
      if (d < 5) v += M.loud_fear * .8 * clear * max(0, rig.lure.vibration * min(1, s.lure_speed) - .5);
      if (near < carries) v += M.boat_fear * (1 - near / carries) / (1 + .25 * max(0, -f.pos.y - 1));
      return v * profile(f.def).wariness * rules.spook * (1 - .75 * boilAt(f.pos));
    }
    function forget(f, rest) { f.interest = f.look_time = f.last_jolt = 0; f.rest = rest; f.score = null; }
    function flee(f, from, time, why) {
      forget(f, time + 4);
      f.dir = atan2(f.pos.z - from.z, f.pos.x - from.x) + (random() - .5) * .6;
      f.timer = time;
      f.spook = clamp(f.spook, 1.05, 1.4);
      setFish(f, 'escaped', why);
    }
    function refuse(f, why) {
      const seen = f.seen;
      seen[rig.key] = (seen[rig.key] || 0) + 1;
      forget(f, between(cfg.mind.refuse_rest));
      setFish(f, 'patrol', why);
      hooks.onRefuse(f, why);
    }
    // One decision for one fish. Interest grows while the lure attracts it more than everything else puts it off.
    function think(f, dt) {
      const M = cfg.mind, P = profile(f.def);
      f.state_time += dt;
      f.spook = max(0, f.spook - M.spook_decay * dt);
      f.rest = max(0, f.rest - dt);
      if (f.state === 'escaped') {
        if ((f.timer -= dt) < 0) { setFish(f, 'patrol'); f.timer = 1 + random() * 2; }
        return;
      }
      if (!inWater() || s.age < .35 || f.rest || env.shy?.(f) || flat(f.pos, pos) > M.range) {
        if (f.state !== 'patrol') { setFish(f, 'patrol'); f.interest = 0; }
        f.score = null;
        return;
      }
      const a = f.score = attraction(f);
      f.spook += unease(f, a.d) * dt;
      if (f.spook > M.spook_limit) {
        hooks.onSpook(f, 'nerves', f.spook);
        return flee(f, pos, between(M.escape_time) * .5, 'spooked');
      }
      const rivals = f.state === 'patrol' ? 0 : fish.reduce((n, o) => n + (o !== f && o.def === f.def && (o.state === 'curious' || o.state === 'investigate')), 0);
      const net = a.total * rules.interest * (rig.basket?.draw ?? 1) * (1 + M.rivalry * min(2, rivals)) - M.threshold - f.spook * .9;
      if (a.notice < M.notice) f.interest = max(0, f.interest - M.loss * dt);
      else f.interest = clamp(f.interest + dt * net * (net > 0 ? M.gain * P.curiosity : M.loss * 2.2), 0, 1.2);
      // From a distance it can only be curious. To make up its mind it has to come and look.
      if (f.state !== 'investigate') f.interest = min(f.interest, M.at_a_distance);

      if (f.state === 'patrol') {
        if (f.interest > M.curious) setFish(f, 'curious', `attraction ${a.total.toFixed(2)}`);
      } else if (f.state === 'curious') {
        if (f.interest < M.curious * .5) setFish(f, 'patrol', 'lost interest');
        else if (f.interest > M.investigate && a.d < P.follow + 2.2) {
          f.look_time = 0;
          f.last_speed = s.lure_speed;
          setFish(f, 'investigate', `attraction ${a.total.toFixed(2)}`);
        }
      } else if (f.state === 'investigate') {
        f.look_time += dt;
        // A change of pace right under its nose can tip a hunter over. A slow feeder dislikes a sudden stop less than a sudden rush.
        const jolt = s.lure_speed - f.last_speed;
        f.last_speed = settle(f.last_speed, s.lure_speed, 1 / M.trigger_time, dt);
        if (abs(jolt) > .55 && a.d < P.follow + 1.3 && f.look_time > f.last_jolt + .8) {
          f.last_jolt = f.look_time;
          f.interest += M.trigger * clamp(a.total, 0, 1.4) * (P.speed[1] > 1 ? 1 : jolt < 0 ? .35 : -.6);
        }
        if (f.interest >= M.strike && !s.target && a.d < P.follow + .9) strike(f);
        else if (f.interest < M.curious) refuse(f, 'turned away');
        else if (f.look_time > P.patience && f.interest < .92) refuse(f, 'had a good look and left');
      }
    }
    // The most interested fish and the thing that most holds it back, for whoever wants to give a hint.
    function advice() {
      let f = null;
      for (const o of fish) if (o.score && (o.state === 'curious' || o.state === 'investigate') && (!f || o.interest > f.interest)) f = o;
      if (!f) return null;
      const a = f.score, P = profile(f.def), at = { clean: a.clean, memory: a.memory, speed: a.speed, cadence: a.cadence / 1.1, lure: a.lure / 1.2, water: a.water };
      const why = Object.keys(at).reduce((x, y) => at[y] < at[x] ? y : x);
      return { fish: f, why: f.spook > .45 ? 'nervous' : at[why] < .72 ? why : null, fast: s.lure_speed > P.speed[1], likes: Object.keys(P.cadence).reduce((x, y) => P.cadence[y] > P.cadence[x] ? y : x) };
    }

    // Where it swims. The host may move a patrolling fish itself; everything to do with the lure is decided here.
    const close = f => f.state === 'curious' || f.state === 'investigate' || f === s.target;
    function swim(f, dt) {
      const P = profile(f.def), u = f.pos, stalking = f.state === 'curious' || f.state === 'investigate';
      let speed, y = f.depth, goal = null;
      if (stalking) {
        // It comes up behind the lure and keeps station, nearer once it is looking hard.
        const gap = f.state === 'curious' ? 1.6 + P.follow : P.follow, d = flat(u, pos), a = atan2(u.z - pos.z, u.x - pos.x) + dt * .5;
        goal = { x: pos.x + cos(a) * gap, z: pos.z + sin(a) * gap };
        speed = clamp((d - gap) * 1.7 + .3, .15, f.state === 'curious' ? P.approach : max(P.approach, s.lure_speed + 1));
        y = pos.y - .18;
      } else if (f === s.target) {
        goal = pos;
        speed = 3.4;
        y = pos.y - .04;
      } else if (f.state === 'escaped') speed = 4.3;
      else if (env.patrol?.(f, dt)) return;
      else { speed = patrol(f, dt); y = f.depth; }
      if (goal) {
        const a = atan2(goal.z - u.z, goal.x - u.x), step = min(flat(goal, u), speed * dt);
        f.dir += wrap(atan2(pos.z - u.z, pos.x - u.x) - f.dir) * min(1, dt * 7);
        u.x += cos(a) * step;
        u.z += sin(a) * step;
      } else {
        const x = u.x + cos(f.dir) * speed * dt, z = u.z + sin(f.dir) * speed * dt;
        if (env.depth(x, z) < .58) f.dir += PI * .88;
        else { u.x = x; u.z = z; }
      }
      const top = env.surface(u.x, u.z), bed = top - env.depth(u.x, u.z) + .22;
      u.y = settle(u.y, clamp(y, min(bed, top - .12), top - .12), goal ? 3.2 : 1.4, dt);
    }
    // Word gets around. Now and then a cruising fish that would like this lure turns toward it from beyond its own senses.
    // Returns the way to go, or null.
    function hailed(f) {
      const H = cfg.mind.hail, d = flat(f.pos, pos);
      if (!inWater() || f.rest || s.age < 1.5 || d > H.range * (f.def.rod > 2 ? H.giants : 1) || env.shy?.(f)) return null;
      if (random() > H.chance * clamp(attraction(f, true).total * rules.interest * (rig.basket?.draw ?? 1) - cfg.mind.threshold, 0, 1)) return null;
      return atan2(pos.z - f.pos.z, pos.x - f.pos.x);
    }
    // Cruising about its own water, toward the cover it likes and to any boil within reach.
    function patrol(f, dt) {
      const P = profile(f.def), u = f.pos;
      if ((f.timer -= dt) < 0) {
        f.timer = 1 + random() * 3;
        f.dir += (random() - .5) * 2.2;
        f.resting = random() < .12;
        f.depth = -clamp(between(P.depth) * .6, .4, max(.5, env.depth(u.x, u.z) * .8));
        const call = hailed(f), way = call ?? seekCover(f, 6);
        f.eager = call !== null;
        if (way !== null) f.dir = way;
      }
      return f.eager ? cfg.mind.hail.speed : f.resting ? .05 : f.pace ?? .5;
    }
    const worth = (P, c) => P.cover.weed * c.weed + P.cover.wood * c.wood + P.cover.rock * c.rock + P.cover.drop * c.drop;
    // The direction of better cover within a few metres, or of a boil, or null.
    function seekCover(f, tries) {
      const P = profile(f.def), u = f.pos;
      if (P.speed[1] > 1) for (const b of water.boils) if (flat(b, u) < 30) return atan2(b.z - u.z, b.x - u.x);
      let best = worth(P, env.cover(u.x, u.z)) + .1, way = null;
      for (let i = 0; i < tries; i++) {
        const a = random() * TAU, r = 3 + 9 * random(), v = worth(P, env.cover(u.x + cos(a) * r, u.z + sin(a) * r));
        if (v > best) { best = v; way = a; }
      }
      return way;
    }

    // ------------------------------------------------------------------ The bite: a tap, a nibble, then it commits.
    function strike(f) {
      if (rig.basket) return enter(f);
      if (env.taken?.(f)) return forget(f, 9);
      const B = profile(f.def).bite, l = rig.lure, script = [], add = (stage, time) => script.push({ stage, time });
      // A lure on the move is hit hard. A bait lying still is mouthed first.
      const quick = s.lure_speed > .6 && !l.natural, taps = max(0, round(between(B.taps)) + (l.natural ? cfg.bite.natural_taps : 0) - (quick ? 1 : 0));
      add('wait', .12 + .2 * random());
      for (let i = 0; i < taps; i++) { add('tap', cfg.bite.tap); add('wait', between(B.tap_gap)); }
      const nibble = between(B.nibble) * (quick ? .3 : l.natural ? 1.2 : 1);
      if (nibble > .18) add('nibble', nibble);
      add('commit', between(B.commit) * rules.window);
      takeLure(f, script);
      setFish(f, 'strike', `interest ${f.interest.toFixed(2)}`);
      for (const o of fish) if (o !== f && close(o)) { setFish(o, 'patrol', 'beaten to it'); forget(o, 3); }
      go('bite_tease', f.def.name);
    }
    function takeLure(f, script) {
      s.target = f;
      s.bite = { script, at: 0, t: 0, stage: 'wait', said: -1, feel: 1, dragged: 0, signalled: false, slow: !f.special && profile(f.def).speed[1] < cfg.bite.pull_away };
    }
    // For a creature that takes the lure in its own way: one long pull and nothing before it.
    function seize(f, window) {
      if (!inWater()) return false;
      takeLure(f, [{ stage: 'commit', time: window }]);
      f.state = 'strike';
      go('bite_tease', f.def.name);
      return true;
    }
    // How clearly a touch comes up the line: a good tip, little stretch and no bow in it.
    const touch = () => clamp(.1 + rig.rod.sensitivity * (1 - .7 * rig.line.stretch * min(1, s.line_out / 35)) * (1 - cfg.belly.dull * min(1, s.belly / 4)), .15, 1);
    function biteStep(dt) {
      const T = s.bite, f = s.target, step = T.script[T.at];
      T.t += dt;
      if (T.said !== T.at) {
        T.said = T.at;
        T.stage = step.stage;
        T.feel = touch();
        if (step.stage !== 'wait') {
          T.signalled = true;
          tell('bite', `${step.stage} (felt ${T.feel.toFixed(2)})`);
          hooks.onBiteTelegraph(step.stage, T.feel, f);
        }
      }
      if (T.stage === 'commit') {
        // It turns away with the lure in its mouth.
        const a = toward(env.angler(), pos) - PI / 2 + .5 * sin(T.t * 5);
        if (!f.special) f.dir = a;
        pos.x += cos(a) * .55 * dt;
        pos.z += sin(a) * .55 * dt;
        pos.y = max(pos.y - .2 * dt, env.surface(pos.x, pos.z) - env.depth(pos.x, pos.z) + .1);
      } else {
        if (T.stage === 'nibble') { pos.x += sin(T.t * 31) * .05 * dt; pos.y += sin(T.t * 23) * .12 * dt; }
        // A slow feeder lets go of anything that is wound away from it.
        // The quiet approach gives no warning. Once the first tap is felt, gaps count too.
        if (input.reel && T.signalled) T.dragged += dt;
        if (T.slow && T.dragged > .5) return loseBite(f, cfg.bite.miss_scare, 'the lure was pulled away');
      }
      if (T.t < step.time) return;
      T.t = 0;
      if (++T.at < T.script.length) return;
      // Whoever happens to be winding at that moment may still be lucky.
      if (input.reel && !f.special && random() < rules.self_hook) {
        s.hook = { react: .95, wait: .1, t: 0, drive: .4 };
        return go('hookset', 'it hooked itself');
      }
      loseBite(f, cfg.bite.miss_scare, 'it spat the lure');
    }
    function loseBite(f, scare, why) {
      s.bite = s.hook = s.target = null;
      s.line_tension = 0;
      if (f.special) { hooks.onRefuse(f, why); return stop(why); }
      f.seen[rig.key] = (f.seen[rig.key] || 0) + 1;
      f.spook += scare;
      tell('bite', why);
      hooks.onRefuse(f, why);
      flee(f, pos, between(cfg.mind.escape_time) * .4, why);
      s.age = 0;
      go('drifting', why);
    }

    // ------------------------------------------------------------------ The basket. It hangs at one depth with a sack of bait in the middle and
    // its lid open. Whatever wants the bait swims in, eats and leaves again when it has had enough. Shut the lid and hoist, but not too fast.
    function basketStep(dt) {
      callFish(rig.basket.shoal.after, env.shoal, rig.basket.shoal);
      const B = rig.basket, top = env.surface(pos.x, pos.z), under_tip = env.boom?.(), bed = env.depth(pos.x, pos.z) - B.clear;
      if (under_tip) { pos.x = settle(pos.x, under_tip.x, 1.6, dt); pos.z = settle(pos.z, under_tip.z, 1.6, dt); }
      s.depth_goal = clamp(s.depth_goal, .8, max(.8, bed));
      s.hoist = settle(s.hoist, input.reel ? B.hoist.speeds[retrieve] : clamp((top - s.depth_goal - pos.y) * 1.3, -B.sink, B.sink * .5), 4, dt);
      pos.y += s.hoist * dt;
      if (input.reel) s.depth_goal = top - pos.y;
      s.line_out = flat(pos, env.angler());
      s.lure_speed = 0;
      s.on_bottom = pos.y < top - bed + .2;
      s.bait = max(0, s.bait - dt * s.inside.length / B.feeds);
      for (let i = s.inside.length - 1; i >= 0; i--) {
        const f = s.inside[i];
        circle(f, dt);
        // It stays while there is food, and not for long in a basket on the move.
        if ((f.stay -= dt * (s.bait > 0 ? 1 : 3.5) * (1 + 5 * max(0, abs(s.hoist) - .15))) < 0) letOut(f, 'had enough', 'out');
      }
      if (input.reel && pos.y > top - .3) stop('retrieved');
    }
    // Nobody should stare at still water for long. If nothing has noticed the bait by itself, something comes by.
    function callFish(after, send, how) {
      if (!send || s.age < after || clock.t < s.called || s.inside.length) return;
      s.called = clock.t + 14;
      if (!fish.some(f => f.state === 'curious' || f.state === 'investigate')) send(pos, how);
    }
    function circle(f, dt) {
      f.round += dt * f.whirl;
      const k = 1 - .35 * s.lid;
      f.pos.x = settle(f.pos.x, pos.x + cos(f.round) * f.ring * k, 7, dt);
      f.pos.z = settle(f.pos.z, pos.z + sin(f.round) * f.ring * k, 7, dt);
      f.pos.y = settle(f.pos.y, pos.y - .42 + .26 * sin(f.round * .7 + f.cm), 9, dt);
      f.dir += wrap(f.round + PI / 2 * sign(f.whirl) - f.dir) * min(1, dt * 6);
    }
    function enter(f) {
      const B = rig.basket, big = f.cm > B.most_cm;
      if (s.full || s.inside.length >= B.room || big && (s.inside.length || f.cm > B.barge.cm || random() > B.barge.chance)) return refuse(f, 'found no way in');
      Object.assign(f, { penned: true, stay: between(B.stay), round: atan2(f.pos.z - pos.z, f.pos.x - pos.x), ring: big ? .12 : .22 + .3 * random(), whirl: (random() < .5 ? -1 : 1) * (.9 + .8 * random()) });
      s.full = big;
      s.inside.push(f);
      setFish(f, 'strike', 'swam in');
      tell('basket', `${f.def.name}, ${f.kg.toFixed(1)} kg, swims in: ${s.inside.length} inside`);
      hooks.onBiteTelegraph('tap', .9, f);
      hooks.onBasket('in', f, s.inside.length);
    }
    function letOut(f, why, what) {
      const i = s.inside.indexOf(f);
      if (i >= 0) s.inside.splice(i, 1);
      f.penned = false;
      s.full = false;
      flee(f, pos, between(cfg.mind.escape_time) * .5, why);
      f.pos.y -= .7;
      if (what) hooks.onBasket(what, f, s.inside.length);
    }
    function shutLid() {
      if (!s.inside.length) return hooks.onBasket('empty', null, 0);
      s.hook = { t: 0, wait: rig.basket.shut };
      go('bite_tease', 'lid');
      go('hookset', 'lid');
    }
    function shutStep(dt) {
      const B = rig.basket, h = s.hook, n = s.inside.length;
      h.t += dt;
      s.lid = min(1, h.t / h.wait);
      for (const f of s.inside) circle(f, dt);
      if (h.t < h.wait) return;
      for (const f of [...s.inside]) if (random() < B.slip) letOut(f, 'darted out as the lid closed', 'out');
      if (!s.inside.length) { s.hook = null; s.lid = 0; hooks.onBasket('empty', null, 0); return go('drifting', 'the last one got out'); }
      s.hook = null;
      s.hookset_quality = s.inside.length / n;
      s.target = s.inside.reduce((a, b) => b.kg > a.kg ? b : a);
      s.kick_in = between(B.hoist.kick_every);
      s.fight_time = s.peak_tension = 0;
      s.from = env.surface(pos.x, pos.z) - pos.y;
      tell('basket', `lid shut on ${s.inside.length} of ${n}`);
      hooks.onBasket('shut', s.target, s.inside.length);
      go('fighting', 'hoisting');
    }
    // Up it comes. The faster, the harder the water presses on the lid; and every so often they all thrash at once.
    function hoistStep(dt) {
      const B = rig.basket, H = B.hoist, top = env.surface(pos.x, pos.z), under_tip = env.boom?.(), kg = s.inside.reduce((a, f) => a + f.kg, 0);
      s.fight_time += dt;
      if (under_tip) { pos.x = settle(pos.x, under_tip.x, 1.6, dt); pos.z = settle(pos.z, under_tip.z, 1.6, dt); }
      s.hoist = settle(s.hoist, input.reel ? H.speeds[retrieve] * (input.burn ? 1.4 : 1) * (input.rod ? H.slows : 1) : 0, 3, dt);
      pos.y += s.hoist * dt;
      for (const f of s.inside) circle(f, dt * (1 + 2 * s.kick));
      if ((s.kick_in -= dt) < 0) {
        s.kick_in = between(H.kick_every);
        s.kick = between(H.kick) * min(1.3, .7 + .07 * s.inside.length);
        hooks.onMove('shake', { name: 'shake', t: 0, time: .6 }, s.target);
      }
      s.kick = max(0, s.kick - dt * .75);
      const strain = H.hang + H.per_kg * kg + H.water * pow(max(0, s.hoist) / H.speeds[2], 1.6) * rules.pull + s.kick * (input.rod ? H.steady : 1);
      s.line_tension = settle(s.line_tension, strain, 12, dt);
      s.load = s.line_tension * line_limit() * .3;
      s.peak_tension = max(s.peak_tension, s.line_tension);
      s.line_out = flat(pos, env.angler());
      s.fish_stamina = clamp((top - pos.y) / max(1, s.from), 0, 1);
      hooks.onRodBendUpdate(.4 + .5 * s.line_tension, .5);
      hooks.onLineStress(s.line_tension, s.line_tension > cfg.fight.warn);
      s.break_timer = s.line_tension > 1 ? s.break_timer + dt : max(0, s.break_timer - 2 * dt);
      if (s.break_timer > H.buffer * rules.break_buffer) {
        // The lid springs open for a moment.
        for (let n = round(between(H.spill)); n > 0 && s.inside.length; n--) {
          const f = s.inside[floor(random() * s.inside.length)];
          s.spilled++;
          tell('basket', `${f.def.name} is out: ${s.inside.length - 1} left`);
          letOut(f, 'slipped out', 'spill');
        }
        s.break_timer = s.kick = 0;
        if (!s.inside.length) { s.target = null; return stop('the basket came up empty'); }
        if (!s.inside.includes(s.target)) s.target = s.inside.reduce((a, b) => b.kg > a.kg ? b : a);
      }
      if (pos.y > top - .15) { go('landing', 'at the surface'); hoist('crane'); }
    }

    // ------------------------------------------------------------------ The hookset: how soon, how firmly, and what the rod, the stretch
    // and the bow in the line let through.
    function setHook() {
      const T = s.bite, f = s.target, H = cfg.hookset, step = T.script[T.at];
      if (T.stage !== 'commit') return loseBite(f, cfg.bite.early_scare, `struck too early, on the ${T.stage === 'wait' ? 'approach' : T.stage}`);
      const sweep = mix(H.sweep[1], H.sweep[0], rig.rod.action), wait = sweep + rig.line.stretch * H.stretch_delay * min(1, s.line_out / 40) + min(3, s.belly) * H.belly_delay;
      s.hook = { react: T.t / step.time, wait, t: 0, drive: 0 };
      go('hookset', `reaction ${T.t.toFixed(2)} s`);
    }
    const hookName = q => cfg.hookset.names.find(([v]) => q < v)[1];
    function hooksetStep(dt) {
      if (rig.basket) return shutStep(dt);
      const H = cfg.hookset, h = s.hook, f = s.target, stretch = rig.line.stretch * min(1, s.line_out / 40);
      h.t += dt;
      if (input.rod) h.drive = min(1, h.drive + dt / h.wait);
      s.line_tension = settle(s.line_tension, .55 * h.drive, 14, dt);
      hooks.onRodBendUpdate(.3 + .5 * h.drive, .5 + .4 * h.drive);
      if (h.t < h.wait) return;
      const soon = h.react < H.reaction_best ? 1 : mix(1, H.late, (h.react - H.reaction_best) / (1 - H.reaction_best));
      const firm = mix(H.early_release, 1, h.drive), tackle = (.74 + .26 * rig.rod.action) * (1 - .55 * stretch) * (1 - .06 * min(3, s.belly));
      const q = s.hookset_quality = clamp(soon * firm * tackle + bell() * H.luck, 0, 1);
      if (q < H.floor && !f.special) return loseBite(f, cfg.bite.miss_scare, 'the hook did not hold');
      tell('hook', `quality ${q.toFixed(2)} (${hookName(q)}): timing ${soon.toFixed(2)}, drive ${firm.toFixed(2)}, tackle ${tackle.toFixed(2)}`);
      s.bite = s.hook = null;
      startFight(f);
      hooks.onHookset(q, hookName(q), f);
    }

    // ------------------------------------------------------------------ The fight. The line is a spring between rod and fish, and the drag
    // lets it run when the load gets too high.
    const SURGES = new Set(['away', 'side', 'cover', 'dive', 'charge', 'circle', 'last_dive', 'breach']);
    const surging = () => !!s.move && SURGES.has(s.move.name);
    const last_round = f => s.round >= (f.def.rounds?.length || 0);
    const worn_out = () => s.fish_stamina <= cfg.fight.exhausted_at;
    function startFight(f) {
      s.target = f;
      s.age = s.rod_lift = s.fight_time = s.peak_tension = s.paid_out = s.breaches = s.round = s.second_winds = 0;
      s.fish_stamina = 1;
      s.line_wear = min(s.line_wear, .3);
      s.pull = cfg.fight.pull.base * pow(f.kg, cfg.fight.pull.mass_power) * profile(f.def).fight.pull * (f.energy ?? 1) * rules.pull * (env.help?.(f)?.pull ?? 1);
      // A legend rises to whatever is used against it, so heavier tackle never makes it easy.
      if (f.def.rounds) s.pull *= pow(max(1, rig.rod.power / cfg.rods[f.def.rod].power), cfg.fight.rounds.rises);
      s.outgunned = !(env.holds?.(f) ?? true);
      s.run_length = null;
      s.heading = toward(env.angler(), pos);
      f.interest = f.spook = 0;
      setFish(f, 'hooked');
      go('fighting', f.def.name);
      if (f.special) return;
      s.line_out = lineRun().length;
      begin('away', .5 + .6 * random());
    }
    // Straight to the angler, or by way of the rail when the boat is in between.
    function lineRun() {
      const p = env.angler(), via = env.route?.(pos) || null, from = via || p, run = via ? via.run : 0;
      const gap = max(.2, flat(from, pos)), out = toward(from, pos);
      return { via, run, gap, length: max(.3, run + gap), out, ox: sin(out), oz: -cos(out) };
    }

    // ---- what it decides to do
    function begin(name, time) {
      const f = s.target, F = profile(f.def).fight, out = toward(env.angler(), pos), side = random() < .5 ? -1 : 1;
      const m = { name, t: 0, time: time ?? between(F.run_time), way: out, side, goal: null };
      if (name === 'away') m.way = out + (random() - .5) * .9;
      else if (name === 'side' || name === 'circle') m.way = out + side * (1.25 + .45 * random());
      else if (name === 'charge') { m.way = out + PI + (random() - .5) * .5; m.time *= cfg.fight.charge.time; }
      else if (name === 'cover') {
        if ((m.goal = nearestCover())) { m.way = toward(pos, m.goal); m.time *= 1.5; }
        else { m.name = name = 'side'; m.way = out + side * 1.3; }
      } else if (name === 'shake') m.time = time ?? .7 + .9 * random();
      else if (name === 'breach') m.time = cfg.fight.jump.telegraph;
      else if (name === 'rest' || name === 'sulk') m.time = time ?? between(F.rest_time) * (name === 'sulk' ? 1.2 : 1) * mix(1.5, 1, s.fish_stamina);
      else if (name === 'last_dive') m.time = between(cfg.landing.dive.time) + cfg.landing.dive.telegraph;
      s.move = m;
      s.eased = 0;
      setFish(f, name === 'shake' ? 'thrash' : name === 'breach' ? 'breach' : worn_out() && name !== 'last_dive' ? 'exhausted' : 'hooked');
      if (name !== 'rest') tell('move', `${name} for ${m.time.toFixed(1)} s, stamina ${s.fish_stamina.toFixed(2)}, ${s.line_out.toFixed(0)} m out`);
      hooks.onMove(name, m, f);
    }
    // Weeds or timber within a few metres that it could bury itself in.
    function nearestCover() {
      let best = .28, goal = null;
      for (let i = 0; i < 16; i++) {
        const a = i * TAU / 16, r = 5 + 4.5 * (i % 3), x = pos.x + sin(a) * r, z = pos.z - cos(a) * r, c = env.cover(x, z);
        const v = max(c.weed * .8, c.wood, c.rock * .7) - .02 * r;
        if (v > best && env.depth(x, z) > .6) { best = v; goal = { x, z }; }
      }
      return goal;
    }
    function nextMove() {
      const F = profile(s.target.def).fight, last = s.move?.name, fresh = s.fish_stamina;
      if (s.outgunned) return begin('away', 3);
      if (s.state === 'landing') return begin(last === 'rest' && random() < .4 ? 'shake' : 'rest');
      if (last !== 'rest' && last !== 'sulk') return begin(random() < F.moves.sulk / 8 * (1.4 - fresh) ? 'sulk' : 'rest');
      if (worn_out()) return begin('rest');
      const W = { ...F.moves, sulk: 0 };
      if (env.depth(pos.x, pos.z) < 1.6) W.dive = 0;
      W.breach *= fresh > .14 ? .5 + .8 * fresh : 0;
      W.cover *= .5 + .5 * fresh;
      if (s.line_out < 7) W.charge *= .2;
      if (s.line_out < 6) { W.away *= 1.4; W.dive *= 1.5; }
      if (s.line_tension > .7) W.shake *= 1.5;
      let r = random() * Object.values(W).reduce((a, b) => a + b, 0);
      for (const k in W) if ((r -= W[k]) <= 0) return begin(k);
      begin('away');
    }
    const fit = () => .32 + .68 * s.fish_stamina;
    // How hard it is swimming, as a share of what it can pull when rested.
    function effort(m, F) {
      const C = cfg.fight, full = F.burst * fit();
      if (s.jump > 0) return .35;
      if (s.outgunned) return F.burst * 1.2;
      if (m.name === 'last_dive') return m.t < cfg.landing.dive.telegraph ? .2 : cfg.landing.dive.force;
      if (worn_out()) return C.exhausted;
      switch (m.name) {
        case 'rest': return mix(C.hold[0], C.hold[1], .5 + .5 * sin(s.fight_time * 1.3)) * fit();
        case 'sulk': case 'breach': return .5 * fit();
        case 'shake': return full * (.62 + .75 * F.shake * shakeWave());
        case 'charge': return C.charge.force * full;
        case 'circle': return .85 * full;
      }
      return full * ease(m.t, -.05, .18);
    }
    const shakeWave = () => sin(s.fight_time * TAU * cfg.fight.shake_rate);

    // ---- one step of it
    function fightStep(dt) {
      const f = s.target;
      if (rig.basket) return hoistStep(dt);
      s.fight_time += dt;
      if (f.special) return env.special(dt);
      const F = profile(f.def).fight, line = lineRun();
      s.move.t += dt;
      if (s.jump > 0) { if (jumpStep(f, F, dt)) return; }
      else if (s.move.t > s.move.time) s.move.name === 'breach' ? leap(f, F) : nextMove();
      const thrust = fishThrust(f, F, line, dt), load = workLine(line, thrust, dt);
      carry(f, F, line, thrust, load, dt);
      f.pos.x = pos.x;
      f.pos.y = pos.y;
      f.pos.z = pos.z;
      if (strainTackle(f, F, load, dt)) return;
      tireFish(f, F, thrust, load, dt);
      if (!s.stage) nearTheEnd(f, F, line, dt);
    }
    function fishThrust(f, F, line, dt) {
      const C = cfg.fight, m = s.move, SP = C.side_pressure;
      if (m.name === 'circle') m.way += dt * m.side * .22;
      if (m.name === 'cover') m.way = toward(pos, m.goal);
      if (m.name === 'rest') m.way = line.out + .8 * sin(s.fight_time * .9 + f.cm);
      if (m.name === 'charge' && line.gap < 3) m.t = m.time;
      // Leaning the rod against the way it runs turns it sooner and tires it faster.
      const p = env.angler(), across = wrap(m.way - line.out), lean = wrap(p.look - toward(p, pos));
      s.side = surging() && abs(across) > .35 && abs(across) < 2.6 ? -sign(across) : 0;
      s.turning = s.side && (input.rod || input.reel) && sign(lean) === s.side && abs(lean) < SP.angle[1] * 1.5 ? ease(abs(lean), SP.angle[0] * .5, SP.angle[0] * 1.6) : 0;
      m.t += dt * SP.turn * s.turning;
      s.heading += clamp(wrap(m.way - s.heading), -3.2 * dt, 3.2 * dt);
      const E = max(0, effort(m, F)), size = s.pull * E * (1 - SP.weaken * s.turning), diving = m.name === 'dive' || m.name === 'last_dive', along = diving ? .55 : 1;
      const speed = s.outgunned ? max(F.speed, C.outgunned.speed) : F.speed;
      // Drag through the water, so that a rested fish on a free line tops out at its speed.
      const thick = max(1e-3, s.pull * F.burst / speed * (m.name === 'sulk' ? 1.7 : 1) * (s.buried > .5 ? C.cover.grip : 1));
      // Until it is beaten it will not be led right up to the angler.
      const berth = reach(f) * C.berth.share, shies = s.tired || s.jump > 0 ? 0 : s.pull * C.berth.force * fit() * max(0, 1 - line.gap / berth);
      return { E, size, x: sin(s.heading) * size * along + line.ox * shies, z: -cos(s.heading) * size * along + line.oz * shies, down: diving ? .55 * size : 0, thick, speed };
    }
    // Rod, drag and reel. Returns the load on the line in kilograms.
    function workLine(line, thrust, dt) {
      const C = cfg.fight, D = C.drag, give = (C.compliance.base + C.compliance.flex * (1 - rig.rod.action) + C.compliance.line * rig.line.stretch * s.line_out) / rig.rod.power;
      s.rod_lift = clamp(s.rod_lift + dt * (input.rod ? 1 / C.rod.up : -1 / C.rod.down), 0, 1);
      // Slipping off one edge of the boat and onto another changes how much line is out, not how hard it pulls.
      const slip = line.length - (s.run_length ?? line.length);
      if (abs(slip) > 30 * dt) s.line_out = max(1.2, s.line_out + slip);
      s.run_length = line.length;
      // Solved for the end of the step, so that a small fish on a stiff rod cannot make the spring ring.
      const swim_out = (thrust.x * line.ox + thrust.z * line.oz + thrust.down) / thrust.thick, soft = give + dt / thrust.thick;
      let load = max(0, (line.length + s.rod_lift * C.rod.stroke - s.line_out + swim_out * dt) / soft);
      // Past its setting the spool turns. It takes a little more to start it, and a shaking head jerks it.
      const free = rig.reel.max_spool - s.line_out, jerk = s.move.name === 'shake' ? 1 + D.jerk * profile(s.target.def).fight.shake * max(0, shakeWave()) : 1;
      const holds = drag_force() * (s.drag_payout > .1 ? 1 : D.stick) * jerk;
      let paid = 0;
      if (load > holds && free > 0) {
        paid = min((load - holds) * soft, D.payout_max * dt, free);
        load -= paid / soft;
        s.line_out += paid;
      }
      s.paid_out += paid;
      s.drag_payout = settle(s.drag_payout, paid / dt, 16, dt);
      if (s.drag_payout > .15) hooks.onDragScream(s.drag_payout);
      // The reel is quick with nothing on it, slower against a load, and cannot wind past its strength.
      let won = 0;
      if (input.reel) won = rig.crank * (input.burn ? C.burn : 1) * pow(max(0, 1 - load / rig.torque), .8) * (load <= 0 ? C.slack_reel : 1) * dt;
      s.line_out = max(1.2, s.line_out - won);
      s.lure_speed = won / dt;
      notePayout(dt);
      return load;
    }
    function notePayout(dt) {
      let q = tele.payout;
      if (!q && s.drag_payout > .25) q = tele.payout = { from: s.paid_out, t: 0, top: 0, idle: 0 };
      if (!q) return;
      q.t += dt;
      q.top = max(q.top, s.drag_payout);
      q.idle = s.drag_payout < .2 ? q.idle + dt : 0;
      if (q.idle < .35) return;
      if (s.paid_out - q.from > .3) tell('drag', `gave ${(s.paid_out - q.from).toFixed(1)} m in ${(q.t - q.idle).toFixed(1)} s, up to ${q.top.toFixed(1)} m/s`);
      tele.payout = null;
    }
    function noteSpike(during, spent, dt) {
      const q = s.spike, warn = cfg.fight.warn;
      if (!q) return void (s.line_tension > warn && (s.spike = { t: 0, top: 0, during, spent }));
      q.t += dt;
      q.top = max(q.top, s.line_tension);
      if (s.line_tension > warn * .92) return;
      tell('tension', `spike to ${q.top.toFixed(2)} for ${q.t.toFixed(1)} s during ${q.during}${q.spent ? ', spool empty' : ''}`);
      s.spike = null;
    }
    // Its own push, the pull of the line and the current decide where it goes.
    function carry(f, F, line, thrust, load, dt) {
      const m = s.move, flow = flowAt(pos.x, pos.z, pos.y);
      let vx = (thrust.x - line.ox * load) / thrust.thick, vz = (thrust.z - line.oz * load) / thrust.thick;
      const v = hypot(vx, vz), top_speed = thrust.speed * 1.35;
      if (v > top_speed) { vx *= top_speed / v; vz *= top_speed / v; }
      vx += flow.x;
      vz += flow.z;
      const q = { x: pos.x + vx * dt, y: pos.y, z: pos.z + vz * dt }, room = .3 + min(.9, f.cm * .0026);
      // Hanging right under the rail it cannot come nearer that way, so it is walked round the side.
      s.led = !!line.via && !surging() && line.gap < (s.led ? env.leash?.() ?? 4 : 1.3 + f.cm * .004) && load > .1 * s.pull;
      if (s.led && env.lead) {
        q.x = pos.x;
        q.z = pos.z;
        env.lead(s, q, clamp(-(vx * line.ox + vz * line.oz), .8, 2.4) * dt, room);
      }
      env.keep?.(q, room);
      s.halted = max(0, s.halted - dt);
      if (env.depth(q.x, q.z) < .3 || solid(q.x, q.z, .18)) {
        s.halted = 1.2;
        m.way += dt * 5;
        if (m.name === 'cover') m.t = m.time;
      } else { pos.x = q.x; pos.z = q.z; }
      if (s.jump > 0) return;
      const top = env.surface(pos.x, pos.z), depth = env.depth(pos.x, pos.z), dives = m.name === 'dive' || m.name === 'last_dive';
      let y = -min(depth * .6, .35 + 2.4 * s.fish_stamina * min(1, line.gap / 9));
      if (dives || m.name === 'sulk') y = -depth * .85;
      else if (m.name === 'cover') y = -depth * .7;
      else if (m.name === 'breach') y = -.15;
      pos.y = settle(pos.y, top + clamp(y, min(-.12, .24 - depth), -.12), dives ? 1.5 : 2.4, dt);
      const faces = atan2(thrust.z - line.oz * load * .4, thrust.x - line.ox * load * .4);
      f.dir += wrap(faces - f.dir) * (1 - exp(-9 * dt));
      f.tilt = .14 * sin(s.fight_time * 4) + (m.name === 'shake' ? .3 * shakeWave() : 0);
    }
    // What the load does to the tackle. True if the fish is gone.
    function strainTackle(f, F, load, dt) {
      const C = cfg.fight, m = s.move, spent = rig.reel.max_spool - s.line_out < .2;
      if (s.jump > 0 && (input.rod || input.reel)) load *= C.jump.weight;
      // With no line left on the reel it hangs on the knot, and nothing gives any more.
      s.overrun = clamp(s.overrun + dt * (spent && load > .1 * s.pull ? 1 / C.spool_out : -1), 0, 1);
      const tension = max(load / line_limit(), s.overrun * 1.35);
      s.load = load;
      s.line_tension = settle(s.line_tension, tension, 22, dt);
      s.peak_tension = max(s.peak_tension, s.line_tension);
      hooks.onRodBendUpdate(clamp(load / (rig.rod.power * 1.1), 0, 1.5), rig.rod.action);
      hooks.onLineStress(s.line_tension, s.line_tension > C.warn || spent);
      noteSpike(m.name, spent, dt);
      // Timber and rock saw at the line, and whatever is buried in them is hard to move.
      const c = env.cover(pos.x, pos.z), rough = max(c.wood, c.rock * .8) * ease(-pos.y, .3, 1.2), thick = max(rough, c.weed * ease(-pos.y, .2, 1));
      if (rough > .15) s.line_wear = min(1, s.line_wear + C.wear.rate * rough * (1 - rig.line.abrasion_resistance) * min(1.3, tension) * dt);
      s.buried = clamp(s.buried + dt * (thick > C.cover.depth && pos.y < -.4 ? 1.5 : -1.2), 0, 1);
      // Over the limit there is a moment to react, and a line that stretches gives a longer one.
      s.break_timer = s.line_tension > 1 ? s.break_timer + dt * (1 + 3 * (s.line_tension - 1)) : max(0, s.break_timer - 1.9 * dt);
      if (s.break_timer > C.break_buffer * (1 + C.stretch_buffer * rig.line.stretch) * rules.break_buffer)
        return lose(s.line_wear > .45 ? 'the frayed line parted' : spent ? 'the spool ran out' : 'the line broke', 'snap');
      if (s.outgunned && s.fight_time > C.outgunned.time) return lose('too big for the rod', 'snap');
      const S = C.slack, enough = S.time * mix(1 / S.weak, 1, s.hookset_quality) * rules.slack;
      s.slack_timer = s.jump <= 0 && load < S.load * s.pull ? s.slack_timer + dt * (worn_out() ? S.exhausted : 1) : max(0, s.slack_timer - 2 * dt);
      hooks.onSlack(min(1, s.slack_timer / enough));
      if (s.slack_timer > enough) return lose('it spat the hook on a slack line', 'slack');
      const tear = C.pull_out.rate * (1 - s.hookset_quality) * max(0, tension - C.pull_out.tension) * rules.throw;
      return random() < tear * dt && lose('the hook pulled out', 'pull');
    }
    // What it does to the fish. Hard work and running both cost it; an easy line lets it recover.
    function tireFish(f, F, thrust, load, dt) {
      const C = cfg.fight, T = C.tire, work = load / s.pull;
      if (s.outgunned) return void (s.gain = 0);
      const lasts = T.base * pow(f.kg, T.mass_power) * F.endurance * (f.def.rod > 2 ? T.giant : 1) * (env.help?.(f)?.tire ?? 1);
      const effort_ = min(1.2, thrust.E), spends = (surging() ? T.exertion * effort_ : 0) + pow(work, T.work_power) * (.45 + .55 * effort_);
      const drain = spends * (1 + C.side_pressure.drain * s.turning) * (s.buried > .5 ? .5 : 1) * rules.drain / lasts;
      // The longer it takes to tire, the longer it takes to recover.
      const rest = surging() ? 0 : C.regain * pow(T.base / max(T.base, lasts), .8) * max(0, 1 - work / C.regain_below);
      s.gain = rest - drain;
      s.fish_stamina = clamp(s.fish_stamina + dt * s.gain, 0, 1);
      if (s.fish_stamina < C.tired) s.tired = true;
      else if (s.fish_stamina > C.tired * 1.5) s.tired = false;
      if (s.fish_stamina <= (last_round(f) ? C.exhausted_at : C.rounds.ends)) spentFish(f, dt);
    }
    // A legend tires in rounds. Between them it gets its breath back and shows what it is.
    function spentFish(f, dt) {
      const W = cfg.fight.second_wind;
      if (!last_round(f)) {
        const r = f.def.rounds[s.round++];
        s.fish_stamina = cfg.fight.rounds.restores[min(s.round, cfg.fight.rounds.restores.length) - 1];
        s.tired = false;
        s.jump = 0;
        tell('move', `round ${s.round + 1}: ${r.say}`);
        begin(r.move, 2.6 + .5 * s.round);
        return hooks.onSecondWind(f, r.say, s.round);
      }
      if (s.move.name === 'rest') setFish(f, 'exhausted');
      if (s.state === 'fighting' && s.second_winds < W.most && s.line_out > 7 && random() < W.rate * dt) {
        s.second_winds++;
        s.fish_stamina = between(W.stamina);
        tell('move', 'second wind');
        begin(random() < .5 ? 'away' : 'dive');
        hooks.onSecondWind(f, null, s.second_winds);
      }
    }

    // ---- the jump. Whoever drops the rod tip and stops reeling keeps the hook in. Whoever hangs on may lose it, or the line.
    function leap(f, F) {
      const height = clamp(.55 + F.speed * .13 * (.5 + .5 * s.fish_stamina), .5, 2.1);
      s.jump = 1;
      s.jump_height = height;
      s.eased = 0;
      s.breaches++;
      s.fish_stamina = max(.02, s.fish_stamina - cfg.fight.jump.cost);
      tell('breach', `${f.def.name} clears ${height.toFixed(1)} m`);
      hooks.onFishBreach(f.def.name, height, f);
      hooks.onSplash(pos, .5 + f.cm * .006, 'breach', 6);
    }
    function jumpStep(f, F, dt) {
      const J = cfg.fight.jump, was = s.jump;
      s.jump = max(0, s.jump - dt / J.time);
      pos.y = env.surface(pos.x, pos.z) + sin(s.jump * PI) * s.jump_height - .07;
      f.tilt = -cos(s.jump * PI) * .83;
      if (!input.rod && !input.reel) s.eased += dt / J.time;
      if (was > .45 && s.jump <= .45) {
        // At the top it shakes its head.
        const tight = s.line_tension > J.ease || s.eased < J.let_go, loose = pow(1 - .92 * s.hookset_quality, 1.4), stiff = 1 + J.taut_line * max(0, 1 - 4 * rig.line.stretch);
        const risk = s.throw_hook_chance = min(.95, J.throw * F.shake * loose * stiff * (tight ? 1 + 1.2 * max(0, s.line_tension - J.ease) : J.eased) * rules.throw);
        tell('breach', `${tight ? 'held tight' : 'rod dropped'}, chance to throw the hook ${(risk * 100).toFixed(0)}%`);
        if (random() < risk) return lose(tight ? 'it threw the hook on a tight line' : 'it threw the hook', 'throw');
        if (!tight) s.fish_stamina = max(.02, s.fish_stamina - J.cost * .8);
      }
      if (s.jump === 0) {
        hooks.onSplash(pos, .7 + f.cm * .008, 'fall', 7);
        begin(random() < .3 ? 'shake' : 'rest', .6);
      }
      return false;
    }
    function summary(outcome, why) {
      const f = s.target;
      return { outcome, why, species: f.def.name, kg: f.kg, cm: f.cm, fight_time: s.fight_time, peak_tension: s.peak_tension, breaches: s.breaches,
        hookset_quality: s.hookset_quality, hookset: hookName(s.hookset_quality), line_paid_out: s.paid_out, line_wear: s.line_wear, second_winds: s.second_winds };
    }
    function lose(why, how) {
      // Whatever gives first, it was the wrong rod.
      if (s.outgunned) { why = 'too big for the rod'; how = 'snap'; }
      const f = s.target, r = s.result = summary('lost', why);
      tell('lost', `${f.def.name}: ${why} after ${r.fight_time.toFixed(1)} s, peak tension ${r.peak_tension.toFixed(2)}`);
      s.target = null;
      s.jump = 0;
      pos.y = min(pos.y, -.1);
      if (!f.special) { flee(f, env.angler(), between(cfg.mind.escape_time), why); f.seen[rig.key] = (f.seen[rig.key] || 0) + 2; }
      go('resolved', why);
      hooks.onLost(r, how, f);
      hooks.onResolved(r);
      if (s.state === 'resolved') stop(why);
      return true;
    }

    // ------------------------------------------------------------------ Landing. A beaten fish lies alongside until the angler braces and
    // heaves it out. Wait too long and it may see the boat and make one last dive.
    const reach = f => env.reach?.(f) ?? max(4.3, 3 + f.cm * .0098);
    function nearTheEnd(f, F, line, dt) {
      const L = cfg.landing, weak = s.tired || s.fish_stamina < (env.help?.(f)?.land ?? 0), far = line.length > reach(f) * (s.state === 'landing' ? L.leave : 1);
      // Worn out, with the boat, a dock or a shoal in the way, and getting nowhere for two seconds: it is as near as it can come.
      if ((s.look -= dt) < 0) {
        s.look = 1;
        const still = s.tired && !surging() && (line.via || s.halted) && s.mark && flat(pos, s.mark) < .55;
        s.stuck = still ? s.stuck + (input.reel ? 1 : 0) : 0;
        s.mark = { x: pos.x, z: pos.z };
      }
      const ready = weak && last_round(f) && (!far || s.stuck > 1) && s.jump <= 0 && (!surging() || worn_out()) && s.move.name !== 'last_dive' && !s.outgunned;
      if (s.state === 'fighting') {
        if (!ready) return;
        if (!s.dived) {
          s.dived = true;
          s.dive_in = random() < F.last_dive * rules.last_dive ? between(L.dive.delay) : null;
        }
        go('landing', 'alongside');
        if (s.move.name !== 'rest') begin('rest');
      } else if (s.dive_in !== null && (s.dive_in -= dt) < 0) {
        s.dive_in = null;
        go('fighting', 'it saw the boat');
        begin('last_dive');
      } else if (!ready) go('fighting', 'it moved off');
    }
    function goldZone(f) {
      const M = cfg.landing.meter, hand = f.cm <= cfg.landing.by_hand;
      const width = (env.novice?.() ? M.first : hand ? mix(M.by_hand[0], M.by_hand[1], clamp((f.cm - 30) / 82, 0, 1)) : f.def.rounds ? M.legend : M.giant) * rules.gold;
      return [M.centre - width / 2, min(.97, M.centre + width / 2)];
    }
    function liftsFor(f) {
      const L = cfg.landing.lifts;
      return env.lifts?.(f) ?? (f.cm <= cfg.landing.by_hand ? L.by_hand : f.def.rounds ? L.legend : L.giant);
    }
    const canLand = () => s.state === 'landing' && !s.stage;
    // For a fight run by the host: whether the fish lies alongside, ready to be lifted.
    function alongside(ready) {
      if (ready && s.state === 'fighting') go('landing', 'alongside');
      else if (!ready && canLand()) go('fighting', 'it moved off');
    }
    // Take hold. The meter swings up and down until the button is let go.
    function brace() {
      if (!canLand()) return false;
      s.stage = { beat: 'brace', t: 0, hold: 0, meter: 0, gold: goldZone(s.target), need: liftsFor(s.target), good: false };
      s.dive_in = null;
      s.jump = 0;
      input.reel = false;
      hooks.onLanding('brace', s.stage);
      return true;
    }
    // Let go without heaving, for when the player is called away.
    function unbrace() { if (s.stage?.beat === 'brace') s.stage = null; }
    function heave(late = false) {
      const g = s.stage, M = cfg.landing.meter, [lo, hi] = g?.gold || [];
      if (g?.beat !== 'brace') return;
      if (g.hold < M.least) { s.stage = null; hooks.onLanding('early', g); return; }
      g.good = !late && g.meter >= lo && g.meter <= hi;
      g.weak = g.meter < lo;
      g.beat = g.good ? 'lift' : 'slip';
      g.t = 0;
      s.clean = s.clean && g.good && abs(g.meter - (lo + hi) / 2) < (hi - lo) * M.clean;
      if (g.good) s.lifts++;
      tell('land', `${g.good ? 'heave ' + s.lifts + ' of ' + g.need : g.weak ? 'too soft' : 'too hard'} at ${g.meter.toFixed(2)}, gold ${lo.toFixed(2)} to ${hi.toFixed(2)}`);
      hooks.onLanding(g.beat, g);
    }
    // Straight into the lift, for a host that does it by machine.
    function hoist(beat) {
      if (s.state === 'fighting' && s.target.special) go('landing', beat);
      if (!canLand()) return false;
      s.stage = { beat, t: 0, hold: 0, meter: 1, gold: [0, 1], need: ++s.lifts, good: true };
      s.dive_in = null;
      s.jump = 0;
      input.reel = input.rod = false;
      hooks.onLanding(beat, s.stage);
      return true;
    }
    function stageStep(dt) {
      const g = s.stage, M = cfg.landing.meter;
      g.t += dt;
      if (g.beat !== 'brace') { if (!env.staged && g.t > cfg.landing.lift_time) lifted(); return; }
      g.hold += dt;
      g.meter = 1 - abs((g.hold * (s.target.def.rounds ? M.legend_rate : M.rate)) % 2 - 1);
      s.line_tension = settle(s.line_tension, .36 + .56 * g.meter, 12, dt);
      if (g.hold > M.give_up) heave(true);
    }
    // The lift is over. Either the fish is aboard, or there is more lifting to do, or it slipped back.
    function lifted() {
      const g = s.stage, C = cfg.fight;
      if (!g) return;
      if (g.good && s.lifts >= g.need) return landed();
      s.stage = null;
      s.fish_stamina = g.good ? min(s.fish_stamina, cfg.landing.again) : max(s.fish_stamina, cfg.landing.slipped * (env.mode === 'Arcade' ? .6 : 1));
      s.tired = s.fish_stamina < C.tired;
      s.line_out = lineRun().length;
      s.break_timer = s.slack_timer = s.line_tension = 0;
      go('fighting', g.good ? 'lift again' : 'it slipped back');
      if (!s.target.special) begin(g.good ? 'rest' : 'away', g.good ? 2 : .55);
    }
    function landed() {
      const f = s.target, r = s.result = summary('landed', '');
      r.clean = s.clean;
      if (rig.basket) {
        r.haul = [...s.inside];
        r.spilled = s.spilled;
        tell('landed', `${r.haul.length} fish, ${r.haul.reduce((a, f) => a + f.kg, 0).toFixed(1)} kg, ${s.spilled} spilled: ${r.haul.map(f => f.def.name).join(', ')}`);
        go('resolved', 'landed');
        hooks.onResolved(r);
        return f;
      }
      tell('landed', `${r.species}, ${r.kg.toFixed(2)} kg, ${r.cm} cm in ${r.fight_time.toFixed(1)} s, peak tension ${r.peak_tension.toFixed(2)}, ${r.breaches} breaches, hookset ${r.hookset}`);
      go('resolved', 'landed');
      hooks.onResolved(r);
      return f;
    }

    // ------------------------------------------------------------------ Ending it, from any state.
    function stop(why = '') {
      const was = s.state, f = s.target;
      if (was === 'idle') return;
      for (const f of s.inside) { f.penned = false; if (was !== 'resolved') flee(f, pos, 4, 'the basket is gone'); }
      if (f && was !== 'resolved' && !f.special) flee(f, env.angler(), 6, 'line cleared');
      s.target = null;
      go('idle', why);
      wipe();
      s.last_stop = why;
      hooks.onStop(why, was, f);
    }

    // ------------------------------------------------------------------ Input. Two buttons, a fast key and a wheel.
    function press(button, down) {
      if (button === 'burn') return void (input.burn = down);
      if (button === 'reel') {
        if (down && s.state === 'idle') { s.held = 0; s.power = castPower(0); return go('aiming'); }
        if (!down && s.state === 'aiming') return release();
        input.reel = down;
        return;
      }
      if (input.rod === down) return;
      const was = clock.rod;
      input.rod = down;
      clock.rod = 0;
      if (down) {
        if (s.state === 'aiming') stop('cancelled');
        else if (rig.basket && inWater()) shutLid();
        else if (s.state === 'bite_tease') setHook();
        else if (canLand()) brace();
      } else if (s.stage) heave();
      else if (inWater() && !rig.basket && was <= .18) s.snag ? popSnag() : s.twitch = cfg.retrieve.twitch[1];
    }
    // The wheel sets the retrieve while the lure is in the water, and the drag at any other time.
    function notch(d) {
      if (rig?.basket && inWater()) s.depth_goal = max(.8, s.depth_goal - sign(d) * rig.basket.step);
      else if (inWater() || rig?.basket && s.state === 'fighting') retrieve = clamp(retrieve + sign(d), 0, cfg.retrieve.speeds.length - 1);
      else drag_setting = round(clamp(drag_setting + d * .05, .05, 1) * 100) / 100;
    }

    // ------------------------------------------------------------------ The clock.
    function tick(dt) {
      clock.t += dt;
      s.since += dt;
      s.age += dt;
      clock.rod += dt;
      clock.reel = input.reel ? clock.reel + dt : 0;
      sky ??= env.conditions();
      switch (s.state) {
        case 'aiming': s.held += dt; s.power = castPower(s.held); break;
        case 'airborne': airborneStep(dt); break;
        case 'drifting': case 'retrieving': lureStep(dt); break;
        case 'bite_tease': biteStep(dt); break;
        case 'hookset': hooksetStep(dt); break;
        case 'fighting': case 'landing': s.stage ? stageStep(dt) : fightStep(dt); break;
      }
      // Fish near the lure move every step. The rest, and all decisions, take turns at a slower rate.
      for (const f of fish) if (!f.penned && close(f) && !(f === s.target && s.state !== 'bite_tease' && s.state !== 'hookset') && !f.special) swim(f, dt);
      if ((clock.mind += dt) >= 1 / cfg.sim.mind_hz) { clock.mind -= 1 / cfg.sim.mind_hz; mindTick(1 / cfg.sim.mind_hz); }
    }
    function mindTick(dt) {
      rules = readRules();
      sky = env.conditions();
      stirWater(dt);
      if (inWater()) sampleLure();
      for (let i = 0; i < fish.length; i++) {
        const f = fish[i];
        if (f === s.target || f.penned) continue;
        think(f, dt);
        if (!close(f)) swim(f, dt);
      }
      tele.tension.push(s.state === 'fighting' || s.state === 'landing' ? s.line_tension : 0);
      if (tele.tension.length > 240) tele.tension.shift();
      if ((clock.score -= dt) < 0) { clock.score = .5; reportScores(); }
    }
    function reportScores() {
      tele.scores = !inWater() ? [] : fish.filter(f => f.score).sort((a, b) => b.interest - a.interest).slice(0, 4)
        .map(f => ({ name: f.def.name, state: f.state, interest: f.interest, spook: f.spook, ...f.score }));
      const best = tele.scores.filter(q => q.state !== 'patrol').slice(0, 2);
      if (best.length) tell('score', best.map(q => `${q.name} ${q.state} at ${q.d.toFixed(1)} m: interest ${q.interest.toFixed(2)}, attraction ${q.total.toFixed(2)}, spook ${q.spook.toFixed(2)}`).join('  |  '));
    }
    // However long the frame took, time passes in equal small steps, and never more than max_dt of it.
    function step(dt) {
      const h = 1 / cfg.sim.hz;
      clock.left += clamp(dt, 0, cfg.sim.max_dt);
      while (clock.left >= h - 1e-9) { clock.left -= h; tick(h); }
    }
    // A new place: nothing here has seen a lure yet.
    function arrive() {
      pressure.clear();
      water.boils.length = water.gusts.length = water.debris.length = 0;
      water.next_boil = water.next_gust = null;
      sky = null;
    }

    return {
      s, hooks, tele, water, clock, input, step, press, notch, equip, stop, arrive,
      // casting
      castPower, castRange, castSpread, castVelocity, flyStep, sweetSpot,
      // water and fish
      windNow, flowAt, boilAt, startBoil, startGust, pressure_penalty, inWater, enlist, profile, attraction, hailed, seekCover, worth, advice, flee, setFish, strike, seize, splashSpook, catchSnag,
      // fight and landing
      startFight, begin, surging, last_round, lose, drag_force, line_limit, canLand, alongside, brace, unbrace, heave, hoist, lifted, goldZone, liftsFor,
      get rig() { return rig; }, get rules() { return rules; }, get sky() { return sky; },
      get fish() { return fish; }, set fish(v) { fish = v; },
      get drag_setting() { return drag_setting; }, set drag_setting(v) { drag_setting = clamp(v, .05, 1); },
      get retrieve() { return retrieve; }, set retrieve(v) { retrieve = clamp(v, 0, cfg.retrieve.speeds.length - 1); },
    };
  }
  return { create, hookBus, FLOW, FISH_STATES, HOOKS };
})();
if (typeof module !== 'undefined') module.exports = Angling;
