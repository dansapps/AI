#!/usr/bin/env node
/* Runs the fishing simulation without a browser and prints what happens.

     node tools/fishsim.cjs                        one session on the test lake, with a running log
     node tools/fishsim.cjs --fight "Blue Marlin"  one fight, blow by blow
     node tools/fishsim.cjs --balance              every species on sensible tackle: how long, how often it gets away and why
     node tools/fishsim.cjs --bites                every kind of fish against every way of working a lure: seconds to a strike
     node tools/fishsim.cjs --check                check data/fishing.json against its schema and for sense
     node tools/fishsim.cjs --help                 all options */
const fs = require('fs'), os = require('os'), path = require('path'), root = path.join(__dirname, '..');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const Angling = require('../sim/angling.js'), AnglerBot = require('../sim/bot.js');
const { min, max, hypot, sin, cos, atan2, abs, floor, round, sqrt, PI } = Math;

const HELP = `Options
  --fight NAME       hook this species at once and fight it
  --balance          fight every species --runs times (--angler, --mode, --species)
  --bites            seconds to a strike for each archetype and cadence
  --basket           lower the crane's basket --runs times: what comes up in it
  --crane            with --fight or --balance: the crane's hook instead of a rod
  --check            validate the tuning file
  --minutes N        length of a session (6)
  --region N         which waters fill the lake: 0 to 5 (0)
  --species NAME     only this species; several with commas for --balance
  --rod --reel --line --lure N|TEXT     tackle, by number or part of its name
  --angler NAME      novice, steady or expert (steady)
  --mode NAME        Career, Arcade or Simulation (Career)
  --cadence NAME     steady, twitch, jig, bottom, dead or best (best)
  --notch N          retrieve speed, 0 to 4
  --drag N           fixed drag setting, 0 to 1
  --hour N           time of day (8)     --clarity N   0 to 1     --wind N   m/s (3)
  --runs N           how many fights for --balance (40)
  --jobs N           how many processor cores to use (half of them)
  --seed N           same seed, same story (1)
  --first            nothing caught yet, so the first-catch rules apply
  --only KINDS       which log lines to print, such as state,tension,drag,score
  --config FILE      another tuning file`;

const opt = {}, argv = isMainThread ? process.argv.slice(2) : workerData.argv;
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2); opt[k] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; }
if (opt.help) { console.log(HELP); process.exit(0); }
const file = opt.config || path.join(root, 'data/fishing.json'), cfg = JSON.parse(fs.readFileSync(file, 'utf8'));

const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = (list, v, fallback) => { if (v === undefined) return fallback; if (/^\d+$/.test(v)) return +v; const i = list.findIndex(o => o.name.toLowerCase().includes(String(v).toLowerCase())); if (i < 0) { console.error(`Nothing called "${v}". Try: ${list.map(o => o.name).join(', ')}`); process.exit(1); } return i; };
const bump = (x, z, a, b, r) => { const d = hypot(x - a, z - b) / r; return d < 1 ? (1 - d * d) ** 2 : 0; };

/* The test lake. The angler stands on a dock at the origin and looks north. A shelf slopes from 1 m to 3 m, with a weed bed on the left,
   sunken timber on the right and rocks further out. At 30 m it drops away to deep water. */
function lake(random, { deep = 14, hour = 8, clarity, wind = 3, region = 0 } = {}) {
  const water = cfg.water, light = max(0, min(1, .5 + .5 * sin((hour - 6) / 12 * PI)));
  const env = {
    look: 0, pitch: 0, mode: opt.mode || 'Career', first: !!opt.first, at: null,
    angler: () => ({ x: 0, y: .5, z: 0, look: env.look, pitch: env.pitch }),
    bearing: () => atan2(env.at.x, -env.at.z),
    depth: (x, z) => { const d = hypot(x, z); return z > 1 ? max(0, 1 - z) : 1 + min(2, d * .07) + (deep - 3) / (1 + Math.exp((34 - d) / 4)); },
    surface: () => 0,
    cover: (x, z) => { const d = hypot(x, z), h = env.depth(x, z); return { weed: h > .6 && h < 4.5 ? min(1, 1.6 * bump(x, z, -15, -17, 13)) : 0, wood: min(1, 1.5 * bump(x, z, 13, -20, 6)), rock: min(1, 1.4 * bump(x, z, 2, -31, 8)), drop: 1 - min(1, abs(d - 34) / 9) }; },
    flow: (x, z) => { const f = water.flow[region]; return { x: f.x + f.eddy * sin(z * .11), z: f.z + f.eddy * cos(x * .13) }; },
    wind: () => ({ x: wind * .8, z: wind * .6 }),
    conditions: () => ({ light, clarity: clarity ?? water.clarity[region], chop: min(1, wind / 12), pressure: 1016, trend: 0 }),
    boat: () => ({ x: 0, z: 0, noise: 0 }),
    novice: () => env.first,
    holds: f => !!env.gear.crane || cfg.rods[env.gear.rod].rank >= cfg.rods[f.def.rod].rank,
    reach: f => env.gear.crane ? 11.5 : max(4.3, 3 + f.cm * .0098),
    help: f => env.gear.crane && f.cm > 112 ? { pull: .74, tire: .62, land: .45 } : null,
  };
  return env;
}
const mass = def => { const p = SHAPES[def.shape]; return k => max(.05, (k * def.cm / 100) ** 3 * p[0] * p[1] * 465); };
// Height and thickness of each body as shares of its length, as in src/08-species.js.
const SHAPES = Object.fromEntries([...fs.readFileSync(path.join(root, 'src/08-species.js'), 'utf8').match(/const profiles=\{([\s\S]*?)\n\}/)[1].matchAll(/(\w+):\[([\d.]+),[\d.]+,([\d.]+)\]/g)].map(m => [m[1], [+m[2], +m[3]]]));
function makeFish(sim, def, random, at, size = .85 + .4 * random()) {
  return sim.enlist({ def, cm: round(def.cm * size), kg: mass(def)(size), pos: { ...at }, dir: random() * 6.28, energy: .85 + random() * .3, pace: .3 + .5 * random() });
}
function stock(sim, env, random, list, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const def = list[floor(random() * list.length)];
    let best = null;
    for (let k = 0; k < 5; k++) { const a = (random() - .5) * 2.6, r = 5 + 45 * random(), x = sin(a) * r, z = -cos(a) * r, v = sim.worth(sim.profile(def), env.cover(x, z)) + random() * .5; if (!best || v > best.v) best = { v, x, z }; }
    out.push(makeFish(sim, def, random, { x: best.x, y: -min(env.depth(best.x, best.z) * .7, 1 + 3 * random()), z: best.z }));
  }
  return out;
}
function build(seed, gear, lakeOpts, skill, plan) {
  const random = rng(seed), env = lake(random, lakeOpts), sim = Angling.create(cfg, env, { random });
  env.at = sim.s.pos;
  env.gear = gear;
  sim.equip(gear);
  if (opt.drag !== undefined) sim.drag_setting = +opt.drag;
  if (typeof plan === 'function') plan = plan(sim, env, random);
  const bot = AnglerBot.create(sim, env, skill, { random, plan });
  if (opt.drag !== undefined) bot.skill = { ...bot.skill, drag: null };
  return { random, env, sim, bot };
}
const COLOURS = { state: 36, fish: 32, cast: 90, bite: 33, hook: 33, move: 35, breach: 95, drag: 34, tension: 31, spook: 90, snag: 31, water: 94, score: 90, land: 33, landed: 92, lost: 91 };
const paint = (kind, s) => process.stdout.isTTY ? `\x1b[${COLOURS[kind] || 0}m${s}\x1b[0m` : s;
const printer = only => row => { if (!only || only.includes(row.kind)) console.log(paint(row.kind, `${row.t.toFixed(2).padStart(8)}  ${row.kind.padEnd(8)}${row.text}`)); };
const gearNames = g => (g.crane ? [cfg.crane.hook.rod, cfg.crane.hook.reel, cfg.crane.hook.line, cfg.crane.hook.lure] : [cfg.rods[g.rod], cfg.reels[g.reel], cfg.lines[g.line], cfg.lures[g.lure]]).map(o => o.name).join(', ');

// ---- Tackle a sensible person would choose: a rod that can turn the fish, and a reel and line to match it.
function tackleFor(def) {
  const kg = mass(def)(1), pull = cfg.fight.pull.base * kg ** cfg.fight.pull.mass_power * cfg.archetypes[def.archetype].fight.pull;
  let rod = def.rod || (pull > 8.5 ? 3 : 1);
  const heavy = rod > 2, lures = cfg.lures.map((l, i) => i).filter(i => cfg.lures[i].target === def.bait || cfg.lures[i].target === 4);
  const size = l => abs(Math.log2(cfg.lures[l].size / def.cm / .13)) + (cfg.lures[l].target === 4 ? .5 : 0);
  if (opt.crane) return { rod: 6, reel: 3, line: 4, lure: 0, crane: 'hook' };
  return { rod, reel: heavy ? 2 : 0, line: rod > 4 ? 4 : heavy ? 3 : 0, lure: lures.sort((a, b) => size(a) - size(b))[0] };
}
// ---- One fish, hooked by the rules: cast, bite, hookset, fight, landing.
function duel(def, seed, { gear = tackleFor(def), skill = opt.angler || 'steady', echo = null, size } = {}) {
  const deep = def.cm > 200 ? 40 : def.cm > 90 ? 18 : 9, { random, env, sim, bot } = build(seed, gear, { deep, region: +def.regions[0] }, skill, { cadence: cfg.archetypes[def.archetype].speed[1] < cfg.bite.pull_away ? 'dead' : 'steady' });
  sim.tele.echo = echo;
  const out = { def, state: 'no bite', time: 0, peak: 0, breaches: 0, quality: 0, why: '', misses: 0, far: 0 };
  sim.hooks.on('onResolved', r => Object.assign(out, { state: r.outcome, time: r.fight_time, peak: r.peak_tension, breaches: r.breaches, quality: r.hookset_quality, why: r.why, kg: r.kg, paid: r.line_paid_out }));
  let f = null, clock = 0;
  for (; clock < 900 && out.state === 'no bite'; clock += 1 / 120) {
    if (sim.inWater() && sim.s.age > 1.4 && !sim.s.target) { f = makeFish(sim, def, random, { ...sim.s.pos }, size); sim.fish = [f]; sim.strike(f); if (++out.misses > 12) break; }
    bot.step(1 / 120);
    sim.step(1 / 120);
    if (sim.s.state === 'fighting') out.far = max(out.far, sim.s.line_out);
  }
  out.misses--;
  return out;
}
const median = a => a.length ? [...a].sort((x, y) => x - y)[floor(a.length / 2)] : NaN, share = (a, t) => a.length ? [...a].sort((x, y) => x - y)[min(a.length - 1, floor(a.length * t))] : NaN;

// Shares a list of tasks out over several cores and returns the answers in order.
function spread(kind, tasks) {
  const n = max(1, min(tasks.length, +opt.jobs || floor(os.cpus().length / 2))), out = [];
  let next = 0;
  return Promise.all(Array.from({ length: n }, () => new Promise((done, fail) => {
    const w = new Worker(__filename, { workerData: { argv, kind } }), more = () => next < tasks.length ? w.postMessage([next, tasks[next++]]) : w.terminate().then(done);
    w.on('message', ([i, answer]) => { out[i] = answer; more(); }).on('error', fail);
    more();
  }))).then(() => out);
}
async function balance() {
  const runs = +opt.runs || 40, list = cfg.species.filter(d => d.tier < 4 && (!opt.species || String(opt.species).toLowerCase().split(',').some(t => d.name.toLowerCase().includes(t.trim()))));
  console.log(`${opt.angler || 'steady'} angler, ${opt.mode || 'Career'}, ${runs} fights each. Times are seconds from the hookset until it is aboard.`);
  console.log(`${'species'.padEnd(22)}${'kg'.padStart(7)}  ${'tackle'.padEnd(34)}${'landed'.padStart(7)}${'median'.padStart(8)}${'slowest'.padStart(8)}${'peak'.padStart(6)}${'jumps'.padStart(6)}${'furthest'.padStart(9)}  lost to`);
  const all = [], setups = list.map(def => { const auto = tackleFor(def); return { rod: pick(cfg.rods, opt.rod, auto.rod), reel: pick(cfg.reels, opt.reel, auto.reel), line: pick(cfg.lines, opt.line, auto.line), lure: auto.lure }; });
  const results = await spread('duel', list.flatMap((def, k) => Array.from({ length: runs }, (_, i) => ({ id: cfg.species.indexOf(def), seed: 1000 * (+opt.seed || 1) + i, gear: setups[k] }))));
  for (const [k, def] of list.entries()) {
    const gear = setups[k], r = results.slice(k * runs, (k + 1) * runs);
    const won = r.filter(o => o.state === 'landed'), causes = {}; for (const o of r) if (o.state !== 'landed') causes[o.why || o.state] = (causes[o.why || o.state] || 0) + 1;
    all.push({ def, rate: won.length / runs, time: median(won.map(o => o.time)) });
    console.log(`${def.name.padEnd(22)}${mass(def)(1).toFixed(1).padStart(7)}  ${(gear.crane ? 'Ironside crane, hook' : cfg.rods[gear.rod].name.split(' •')[0] + ', ' + cfg.reels[gear.reel].name + ', ' + cfg.lines[gear.line].name).slice(0, 33).padEnd(34)}${(round(100 * won.length / runs) + '%').padStart(7)}${median(won.map(o => o.time)).toFixed(0).padStart(8)}${share(won.map(o => o.time), .95).toFixed(0).padStart(8)}${median(r.map(o => o.peak)).toFixed(2).padStart(6)}${(r.reduce((a, o) => a + o.breaches, 0) / runs).toFixed(1).padStart(6)}${(median(r.map(o => o.far)).toFixed(0) + ' m').padStart(9)}  ${Object.entries(causes).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => k + ' ' + n).join(', ')}`);
  }
  console.log(`\nLanded on average ${round(100 * all.reduce((a, o) => a + o.rate, 0) / all.length)}%`);
}
// ---- The basket: set down ten metres off, left for a while, shut, and winched up by someone who lets go when the lid strains.
function basketTrip({ seed, soak, notch }) {
  const region = seed % 6, { random, env, sim } = build(seed, { rod: 1, reel: 0, line: 0, lure: 0, crane: 'basket' }, { region, hour: 8 }), { s } = sim, small = cfg.species.filter(d => d.regions.includes(String(region)) && d.cm * .75 < cfg.crane.basket.most_cm && d.tier < 3);
  env.depth = () => 14;
  env.cover = () => ({ weed: 0, wood: 0, rock: 0, drop: .3 });
  const add = (n, near, far, defs) => { for (let i = 0; i < n; i++) { const a = random() * 6.28, r = near + (far - near) * random(); sim.fish.push(makeFish(sim, defs[floor(random() * defs.length)], random, { x: 4 + cos(a) * r, y: -2 - 3 * random(), z: -7 + sin(a) * r }, .7 + .6 * random())); } };
  sim.fish = [];
  add(12, 6, 45, small);
  env.shoal = (pos, how) => {
    const d = small[floor(random() * small.length)], from = sim.fish.length;
    add(round(how.size[0] + random() * (how.size[1] - how.size[0])), ...how.range, [d]);
    for (const f of sim.fish.slice(from)) if (f.cm > cfg.crane.basket.most_cm) { f.cm = round(cfg.crane.basket.most_cm * (.75 + .2 * random())); f.kg = mass(d)(f.cm / d.cm); }
  };
  let out = null, first = 0, most = 0, t = 0;
  sim.hooks.on('onResolved', r => out = r).on('onStop', () => out ??= { haul: [], spilled: 0, fight_time: 0, peak_tension: 0 }).on('onBasket', (what, f, n) => { if (what === 'in') { first ||= s.age; most = max(most, n); } });
  sim.press('reel', true); for (let i = 0; i < 110; i++) sim.step(1 / 120); sim.press('reel', false);
  for (let shut = false, back = 0; !out && t < 200; t += 1 / 120) {
    if (s.state === 'drifting' && s.age > soak && s.inside.length) { sim.press('rod', true); sim.press('rod', false); shut = true; }
    if (s.state === 'fighting') { sim.retrieve = notch; if (s.line_tension > .93) back = t + .35; sim.press('reel', t > back); }
    sim.step(1 / 120);
    if (s.state === 'drifting' && s.age > 120) break;
  }
  return { n: out?.haul?.length || 0, kg: (out?.haul || []).reduce((a, f) => a + f.kg, 0), spilled: out?.spilled || 0, first, most, time: out?.fight_time || 0, peak: out?.peak_tension || 0, big: (out?.haul || []).some(f => f.cm > cfg.crane.basket.most_cm) };
}
async function baskets() {
  const runs = +opt.runs || 60, mean = (a, k) => (a.reduce((x, o) => x + o[k], 0) / a.length).toFixed(1);
  console.log(`${runs} baskets each. Soak is how long it hangs before the lid is shut, notch the winch speed.\nsoak  notch   fish  most inside     kg  spilled  hoist s   peak  one big  empty  first in`);
  for (const [soak, notch] of [[8, 2], [16, 2], [25, 2], [40, 2], [25, 0], [25, 1], [25, 3], [25, 4]]) {
    const r = await spread('basket', Array.from({ length: runs }, (_, i) => ({ seed: 100 + i, soak, notch }))), ok = r.filter(o => o.n);
    console.log(`${String(soak).padStart(4)}${String(notch).padStart(7)}${mean(r, 'n').padStart(7)}${mean(r, 'most').padStart(13)}${mean(r, 'kg').padStart(7)}${mean(r, 'spilled').padStart(9)}${mean(ok, 'time').padStart(9)}${mean(ok, 'peak').padStart(7)}${String(r.filter(o => o.big).length).padStart(9)}${String(r.length - ok.length).padStart(7)}${mean(r.filter(o => o.first), 'first').padStart(10)}`);
  }
}
// ---- How long a lure waits, by kind of fish and by how it is worked.
async function bites() {
  const ways = ['steady', 'twitch', 'jig', 'bottom', 'dead'], runs = +opt.runs || 24, byKind = {};
  for (const d of cfg.species) if (d.cm < 130 && !d.rod) (byKind[d.archetype] ??= []).push(d);
  console.log(`Median seconds of fishing to a strike, ${runs} trips each, ${opt.angler || 'steady'} angler. Each kind has its own lake, and the lure that suits both fish and cadence.\n${'archetype'.padEnd(12)}${ways  .map(w => w.padStart(9)).join('')}   wrong lure`);
  const kinds = Object.keys(byKind), ask = (kind, how, wrong) => Array.from({ length: runs }, (_, i) => ({ kind, how, wrong, i, id: cfg.species.indexOf(byKind[kind][i % byKind[kind].length]) }));
  const cut = (list, n) => Array.from({ length: list.length / n }, (_, i) => median(list.slice(i * n, (i + 1) * n)));
  const times = cut(await spread('trip', kinds.flatMap(k => ways.flatMap(w => ask(k, w, false)))), runs), rows = kinds.map((_, i) => times.slice(i * ways.length, (i + 1) * ways.length));
  const best = rows.map(r => ways[r.indexOf(min(...r))]), wrong = cut(await spread('trip', kinds.flatMap((k, i) => ask(k, best[i], true))), runs), say = v => v >= LONGEST ? '>' + LONGEST : v.toFixed(0);
  kinds.forEach((kind, i) => console.log(`${kind.padEnd(12)}${rows[i].map(v => say(v).padStart(9)).join('')}${say(wrong[i]).padStart(13)}`));
}
const LONGEST = 150;
// The lure from the right group that is best worked this way and is a fair mouthful.
function suited(def, how) {
  const score = i => { const l = cfg.lures[i]; return (l.preferred_cadence === how ? 0 : l.second_cadence === how ? 1 : 2) + abs(Math.log2(l.size / def.cm / .14)) * .6 + l.cost / 2000; };
  return cfg.lures.map((l, i) => i).filter(i => cfg.lures[i].target === def.bait).sort((a, b) => score(a) - score(b))[0];
}
function trip({ id, kind, how, wrong, i }) {
  const def = cfg.species[id], region = +def.regions[0], others = cfg.lures.filter(l => l.target !== def.bait && l.target < 4), other = others.find(l => l.preferred_cadence === how) || others.find(l => l.second_cadence === how) || others[0], lure = wrong ? cfg.lures.indexOf(other) : suited(def, how);
  const { random, env, sim, bot } = build(i * 7 + 3, { rod: 1, reel: 0, line: 0, lure }, { deep: 9, region, hour: 7 }, opt.angler || 'steady', (sim, env, random) => ({ cadence: how, notch: cfg.archetypes[kind].speed[1] < 1 ? 0 : 2, heading: () => (random() - .5) * 1.6 }));
  sim.fish = stock(sim, env, random, [def], 22);
  let hit = false, t = 0;
  sim.hooks.on('onState', next => { if (next === 'bite_tease') hit = true; });
  for (; t < LONGEST && !hit; t += 1 / 120) { bot.step(1 / 120); sim.step(1 / 120); }
  return t;
}
// ---- A session: cast, wait, fight, cast again.
function session() {
  const region = +(opt.region || 0), gear = { rod: pick(cfg.rods, opt.rod, 1), reel: pick(cfg.reels, opt.reel, 0), line: pick(cfg.lines, opt.line, 0), lure: pick(cfg.lures, opt.lure, 1) };
  const { random, env, sim, bot } = build(+opt.seed || 1, gear, { deep: region > 3 ? 40 : 14, region, hour: +(opt.hour ?? 8), clarity: opt.clarity === undefined ? undefined : +opt.clarity, wind: +(opt.wind ?? 3) }, opt.angler || 'steady', (sim, env, random) => ({ cadence: opt.cadence || 'best', notch: opt.notch === undefined ? undefined : +opt.notch, heading: () => (random() - .5) * 1.5 }));
  const list = opt.species ? [cfg.species[pick(cfg.species, opt.species)]] : cfg.species.filter(d => d.regions.includes('' + region) && d.cm < 130 && !d.rod);
  sim.fish = stock(sim, env, random, list, 40);
  sim.tele.echo = printer(opt.only && String(opt.only).split(','));
  const tally = { casts: 0, bites: 0, landed: 0, lost: {}, refused: {}, first: null, kg: 0 };
  sim.hooks.on('onCast', () => tally.casts++).on('onState', n => { if (n === 'bite_tease') { tally.bites++; tally.first ??= sim.clock.t; } }).on('onResolved', r => { if (r.outcome === 'landed') { tally.landed++; tally.kg += r.kg; env.first = false; } else tally.lost[r.why] = (tally.lost[r.why] || 0) + 1; }).on('onRefuse', (f, why) => tally.refused[why] = (tally.refused[why] || 0) + 1);
  console.log(`${gearNames(gear)}. ${list.length} species, ${sim.fish.length} fish, ${opt.angler || 'steady'} angler, ${env.mode}.\n`);
  const end = 60 * (+opt.minutes || 6);
  for (let t = 0; t < end; t += 1 / 120) { bot.step(1 / 120); sim.step(1 / 120); if (sim.s.state === 'resolved') sim.stop('on to the next'); }
  console.log(`\n${tally.casts} casts, ${tally.bites} bites (the first after ${tally.first?.toFixed(0) ?? '-'} s), ${tally.landed} landed, ${tally.kg.toFixed(1)} kg`);
  if (Object.keys(tally.lost).length) console.log('Lost: ' + Object.entries(tally.lost).map(([k, n]) => `${k} ${n}`).join(', '));
  if (Object.keys(tally.refused).length) console.log('Refusals and missed bites: ' + Object.entries(tally.refused).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '));
}

if (!isMainThread && workerData?.kind) {
  parentPort.on('message', ([i, q]) => parentPort.postMessage([i, workerData.kind === 'trip' ? trip(q) : workerData.kind === 'basket' ? basketTrip(q) : (({ def, ...rest }) => rest)(duel(cfg.species[q.id], q.seed, { gear: q.gear }))]));
} else if (require.main === module) {
  if (opt.check) { const { check } = require('./schema.cjs'); process.exit(check(cfg, path.join(root, 'data/fishing.schema.json')) ? 0 : 1); }
  else if (opt.balance) balance();
  else if (opt.basket) baskets();
  else if (opt.bites) bites();
  else if (opt.fight) {
    const def = cfg.species[pick(cfg.species, opt.fight)], auto = tackleFor(def), gear = { rod: pick(cfg.rods, opt.rod, auto.rod), reel: pick(cfg.reels, opt.reel, auto.reel), line: pick(cfg.lines, opt.line, auto.line), lure: pick(cfg.lures, opt.lure, auto.lure) };
    console.log(`${def.name}, ${mass(def)(1).toFixed(1)} kg, on ${gearNames(gear)}\n`);
    const r = duel(def, +opt.seed || 1, { gear, echo: printer(opt.only && String(opt.only).split(',')) });
    console.log(`\n${r.state}${r.why ? ': ' + r.why : ''} after ${r.time.toFixed(1)} s, peak tension ${r.peak.toFixed(2)}, ${r.breaches} breaches, hookset quality ${r.quality.toFixed(2)}, ${(r.paid || 0).toFixed(0)} m of line given`);
  } else session();
}
module.exports = { cfg, duel, lake, build, stock, makeFish, tackleFor, mass, rng, median };
