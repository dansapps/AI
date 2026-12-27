import { HEROES, HERO_LIST, ROSTER, baseHeroId } from './heroes';
import { MAPS, MAP_SETS } from './maps';
import { Navigation } from './navigation';
import { advanceObjective } from './objectives';
import { HordeDirector } from './horde';
import { EMOTES, cleanEmote, cleanLook, cleanSpray, voiceLines } from './cosmetics';
import { FIELDS, KITS, PROJECTILES, type BotContext } from './kit';
import './kits';
import { add, aim, clamp, direction, dist, dot, flatDist, len, mul, norm, rampHeight, rayBox, raySphere, routePoint, seededRandom, sub, v } from './math';
import { COMMS, emptyInput, type Actor, type Attempt, type Barrier, type Box, type Field, type GameEvent, type GameOptions, type GameState, type Input, type MapDef, type Projectile, type Team, type V3, type Wall } from './types';

export class Simulation {
  state: GameState;
  map: MapDef;
  readonly options: GameOptions;
  private nav: Navigation;
  private ffaPoints: V3[] | null = null;
  // Arena ids for this match; Control plays one per round.
  private stages: string[];
  private sequence = 0;
  // Lag compensation: while resolving a network player's actions, hitscan tests other heroes where that player saw them.
  private rewindTo = 0;
  positionAt(p: Actor, t: number): V3 {
    if (!t || t >= this.time - .005) return p.pos;
    const h = p.history; let after: { time: number; pos: V3 } = { time: this.time, pos: p.pos };
    for (let i = h.length - 1; i >= 0; i--) { if (h[i].time <= t) { const k = (t - h[i].time) / Math.max(1e-6, after.time - h[i].time); return add(h[i].pos, mul(sub(after.pos, h[i].pos), clamp(k, 0, 1))); } after = h[i]; }
    return p.pos;
  }
  nextId() { return ++this.sequence; }
  random: () => number;
  // Co-op wave defense: spawns attackers, tracks the gate, and decides the run.
  private horde: HordeDirector | null = null;
  private bots = new Map<string, { path: V3[]; refresh: number; think: number; strafe: number; retreat: boolean; regroupUntil: number; mode: string }>();
  constructor(options: GameOptions) {
    this.options = options; this.stages = MAP_SETS[options.mapId]?.stages ?? [MAPS[options.mapId] ? options.mapId : 'helios'];
    if (options.mode === 'practice') this.stages = ['range'];
    this.map = MAPS[this.stages[0]]; this.nav = new Navigation(this.map); this.random = seededRandom(options.seed ?? 1937);
    this.state = { tick: 0, actors: [], projectiles: [], fields: [], barriers: [], walls: [], events: [], packs: this.map.packs.map(() => 0), match: {
      mode: options.mode, mapId: this.map.id, phase: options.mode === 'practice' ? 'playing' : 'prepare', time: 0,
      phaseTimer: options.mode === 'ffa' ? Math.min(5, options.preparation ?? 5) : options.preparation ?? 8, remaining: options.mode === 'deathmatch' || options.mode === 'ffa' ? 600 : options.mode === 'ctf' ? 480 : options.mode === 'elimination' ? 120 : 240, round: 1, score: [0, 0], progress: [0, 0], owner: -1,
      capture: 0, capturing: -1, contested: false, overtime: 3, overtimeActive: false, objectiveIndex: 0,
      payload: 0, checkpoint: 0, attacker: 0, winner: -1, objective: options.mode === 'escort' ? routePoint(this.map.route, 0) : { ...this.map.points[0] }, payloadIdle: 0,
      spawns: [{ ...this.map.spawns[0] }, { ...this.map.spawns[1] }], stage: 0,
      competitive: !!options.competitive && ['escort', 'assault', 'hybrid'].includes(options.mode), half: 1, attempts: [null, null], flags: [],
    } };
    if (options.mode === 'horde') this.horde = new HordeDirector(this);
    if (options.mode === 'ctf') this.state.match.flags = [0, 1].map(t => { const home = this.flagHome(t as Team); return { home, pos: { ...home }, carrier: '', dropped: 0 }; });
    this.updateSpawns();
  }
  get time() { return this.state.match.time; }
  hero(a: Actor) { return HEROES[a.heroId]; }
  eye(a: Actor): V3 { return add(a.pos, v(0, this.hero(a).height * .9 - (a.lastInput.crouch ? .45 : 0), 0)); }
  center(a: Actor): V3 { return add(a.pos, v(0, this.hero(a).height * .53, 0)); }
  active(a: Actor, status: string) { return (a.status[status] ?? 0) > this.time; }
  kit(a: Actor) { return KITS[a.heroId]; }
  // The selectable hero an actor counts as, even while in an alternate form.
  baseId(a: Actor) { return baseHeroId(a); }
  incapacitated(a: Actor) { return !this.active(a, 'unstoppable') && (this.active(a, 'stunned') || this.active(a, 'sleep') || this.active(a, 'frozen')); }
  // The world point under the crosshair, limited by range and the first wall or floor hit.
  pointAt(a: Actor, range: number): V3 { const origin = this.eye(a), dir = direction(a.yaw, a.pitch), d = this.wallDistance(origin, dir, range); const p = add(origin, mul(dir, Math.max(0, d - .3))); p.y = Math.max(this.groundAt(p), p.y); return p; }
  // Co-op champions charge their ultimates at half rate.
  ultRate(a: Actor) { return (this.active(a, 'duplicate') ? 5 : 1) * (a.toughness && a.team === 1 ? .5 : 1) * (this.options.ultScale ?? 1); }
  get teamSize() { return this.options.mode === 'horde' ? 4 : clamp(Math.round(this.options.teamSize ?? 6), 1, 6); }
  // Builds freeze on a target: slowed while chilled, frozen solid once fully chilled.
  chill(target: Actor, amount: number, source: Actor) {
    if (!target.alive || target.team === source.team || this.active(target, 'frozen') || ['cryo', 'immune', 'invulnerable'].some(st => this.active(target, st))) return;
    target.status.chill = Math.min(1, (target.status.chill ?? 0) + amount); target.status.chilled = this.time + .25;
    if (target.status.chill >= 1 && !this.active(target, 'unstoppable')) { target.status.frozen = this.time + 1.5; target.status.chill = 0; this.event('freeze', this.center(target), { actor: source.id, target: target.id }); }
  }
  // Ends a temporary transformation (for example a duplicated hero) and restores the original hero.
  revertForm(a: Actor) {
    if (!a.baseHero) return;
    a.heroId = a.baseHero; a.baseHero = undefined; const h = this.hero(a);
    a.hp = clamp(a.status.formHp ?? h.health, 1, h.health); a.shieldHp = Math.min(h.shields, a.hp); a.overhealth = 0; a.ammo = h.weapon.ammo; a.reload = 0; a.cooldowns = [0, 0, 0]; a.ult = 0;
    a.status.duplicate = 0; a.status.invulnerable = this.time + .5; a.status.ultActive = 0;
    this.event('transform', a.pos, { actor: a.id, team: a.team, kind: a.heroId });
  }
  // Map geometry plus temporary walls created by abilities.
  solids(): Box[] { return this.state.walls.length ? [...this.map.boxes, ...this.state.walls] : this.map.boxes; }
  wallHit(origin: V3, dir: V3, range: number): { wall: Wall; distance: number } | null { let found: { wall: Wall; distance: number } | null = null; for (const w of this.state.walls) { const t = rayBox(origin, dir, w); if (t !== null && t < range && (!found || t < found.distance)) found = { wall: w, distance: t }; } return found; }
  hurtWall(w: Wall, amount: number) { w.hp -= amount; if (w.hp <= 0) this.event('explosion', { x: w.x, y: w.y, z: w.z }, { value: 1, kind: 'wallbreak', team: w.team }); }
  // Deployables with hp along a ray, for weapons that can destroy turrets, drones, and teleporters.
  fieldHit(origin: V3, dir: V3, range: number, team: Team): { f: Field; distance: number } | null {
    let found: { f: Field; distance: number } | null = null;
    for (const f of this.state.fields) { if (f.hp === undefined || f.hp <= 0 || f.team === team) continue; const kind = FIELDS[f.kind]; const t = raySphere(origin, dir, add(f.pos, v(0, kind?.body ?? .8, 0)), kind?.size ?? .7); if (t !== null && t < range && (!found || t < found.distance)) found = { f, distance: t }; }
    return found;
  }
  hurtField(f: Field, amount: number, source?: Actor) { if (f.hp === undefined) return; f.hp -= amount; if (source) this.event('hit', f.pos, { actor: source.id, value: amount, kind: 'deployable' }); if (f.hp <= 0) { f.life = 0; this.event('explosion', add(f.pos, v(0, .6, 0)), { value: 1, kind: 'deployable', team: f.team }); } }
  event(type: string, pos: V3, details: Partial<GameEvent> = {}) {
    this.state.events.push({ id: ++this.sequence, time: this.time, type, pos: { ...pos }, ...details });
    if (this.state.events.length > 160) this.state.events.shift();
  }
  addPlayer(id: string, name: string, heroId: string, team: Team, bot = false): Actor {
    if (!HEROES[heroId]) heroId = 'ranger';
    const a: Actor = { id, name: name.slice(0, 20), heroId, team, bot, pos: v(), vel: v(), yaw: 0, pitch: 0, grounded: true,
      hp: 1, shieldHp: 0, overhealth: 0, ammo: 0, ult: 0, cooldowns: [0, 0, 0], reload: 0, fireTimer: 0, meleeTimer: 0, respawn: 0, alive: true,
      status: {}, stats: { eliminations: 0, deaths: 0, assists: 0, damage: 0, healing: 0, blocked: 0, objective: 0 }, lastDamage: -10,
      barrier: 1600, charges: 3, chargeTimer: 0, energy: 0, target: null, beamTarget: null, lastInput: emptyInput(), history: [], contributors: {} };
    this.state.actors.push(a); this.spawn(a);
    return a;
  }
  // Free-for-all spawns: the open spot farthest from every living opponent.
  private ffaSpawn(a: Actor): V3 {
    if (!this.ffaPoints) { this.ffaPoints = []; for (let x = -this.map.width / 2 + 6; x < this.map.width / 2 - 5; x += 6) for (let z = -this.map.depth / 2 + 6; z < this.map.depth / 2 - 5; z += 6) { const p = v(x, 0, z); if (this.nav.walkable(p) && this.nav.floorAt(p) < .2 && !this.map.holes?.some(h => Math.abs(p.x - h.x) < h.w / 2 + 2 && Math.abs(p.z - h.z) < h.d / 2 + 2)) this.ffaPoints.push(p); } }
    const rivals = this.state.actors.filter(p => p.alive && p !== a);
    let best = this.ffaPoints[0] ?? v(), score = -Infinity;
    for (const p of this.ffaPoints) { const near = rivals.reduce((m, r) => Math.min(m, flatDist(r.pos, p)), 60) + this.random() * 4; if (near > score) { score = near; best = p; } }
    return { ...best };
  }
  fillBots() {
    const names = ['NOVA', 'ATLAS', 'CIRRUS', 'ION', 'LYRA', 'AXIOM', 'ONYX', 'CIPHER', 'EMBER', 'SABLE', 'FLUX', 'RUNE'];
    // Smaller custom teams keep a balanced role order: tank, damage, support, then repeat.
    const size = this.teamSize, roles = (this.state.match.mode === 'horde' ? ['tank', 'damage', 'support', 'damage'] : ['tank', 'damage', 'support', 'tank', 'damage', 'support']).slice(0, size);
    if (this.state.match.mode === 'ffa') {
      while (this.state.actors.length < 8 && this.options.bots !== false) { const n = this.state.actors.length, hero = ROSTER[Math.floor(this.random() * ROSTER.length)]; this.addPlayer(`bot-ffa-${n}`, names[n], hero.id, Math.max(1, ...this.state.actors.map(p => p.team)) + 1 as Team, true); }
      return;
    }
    // Co-op attackers come from the wave director, not from bot backfill.
    for (const team of (this.state.match.mode === 'horde' ? [0] : [0, 1]) as Team[]) {
      let n = this.state.actors.filter(a => a.team === team).length;
      while (n < size && this.options.bots !== false) {
        const current = this.state.actors.filter(a => a.team === team);
        const missing = roles.find(r => current.filter(a => this.hero(a).role === r).length < roles.filter(x => x === r).length) ?? 'damage';
        const free = this.options.noLimits || this.options.mystery, available = HERO_LIST.filter(h => !h.hidden && (free || h.role === missing && !current.some(a => this.baseId(a) === h.id)));
        // Compositions always keep two tanks, two damage, and two supports; the seed varies which heroes fill them.
        const selected = available[Math.floor(this.random() * available.length)];
        this.addPlayer(`bot-${team}-${n}`, names[team * 6 + n], selected?.id ?? 'ranger', team, true); n++;
      }
    }
    if (this.state.match.mode === 'practice') {
      this.state.actors = this.state.actors.filter(a => !a.bot || a.team === 1);
      this.state.actors.filter(a => a.bot).forEach((a, i) => { a.pos = v((i % 3 - 1) * 5, 0, -3 - Math.floor(i / 3) * 9); a.yaw = Math.PI; });
      const player = this.state.actors.find(a => !a.bot); if (player) player.pos = v(0, 0, 15);
    }
  }
  spawn(a: Actor) {
    a.heroId = this.baseId(a); a.baseHero = undefined;
    // Mystery heroes: a random hero on every spawn after the first.
    if (this.options.mystery && this.state.match.mode !== 'practice' && a.status.diedAt !== undefined) a.heroId = ROSTER[Math.floor(this.random() * ROSTER.length)].id;
    const attacker = this.horde && a.team === 1, h = this.hero(a), spawn = this.state.match.mode === 'ffa' ? this.ffaSpawn(a) : attacker ? this.horde!.door() : this.state.match.spawns[a.team];
    const index = this.state.match.mode === 'ffa' || attacker ? 1 : this.state.actors.filter(p => p.team === a.team).indexOf(a);
    // Offsets are rotated with the team's facing so both teams spawn in mirrored formations.
    const side = a.team ? -1 : 1; a.pos = add(spawn, v((index % 3 - 1) * 2 * side, 0, Math.floor(index / 3) * 2 * side));
    a.vel = v(); a.yaw = a.team ? Math.PI : 0; a.pitch = 0; a.grounded = true; a.hp = h.health; a.shieldHp = h.shields; a.overhealth = 0;
    a.ammo = h.weapon.ammo; a.alive = true; a.respawn = 0; a.reload = 0; a.fireTimer = 0; a.cooldowns = [0, 0, 0];
    a.status = { invulnerable: this.time + 1.5, fuel: 100 }; a.barrier = 1600; a.charges = 3; a.energy = 0; a.history = []; a.contributors = {};
    a.target = null; a.beamTarget = null; a.lastInput = emptyInput();
    this.kit(a)?.spawned?.(this, a); if (this.kit(a)?.ammo) a.ammo = this.kit(a)!.ammo!(a, this.time);
    if (this.state.match.mode === 'practice' && a.bot) a.pos = v((index % 3 - 1) * 5, 0, -3 - Math.floor(index / 3) * 9);
    if (this.state.match.mode === 'practice' && !a.bot) a.pos = v(0, 0, 15);
    this.event('spawn', a.pos, { actor: a.id, team: a.team });
  }
  switchHero(id: string, heroId: string): boolean {
    const a = this.state.actors.find(p => p.id === id), h = HEROES[heroId];
    if (!a || !h || h.hidden || this.baseId(a) === heroId || this.options.mystery) return false;
    if (this.state.match.phase === 'playing' && a.alive && (this.state.match.mode === 'ffa' || flatDist(a.pos, this.state.match.spawns[a.team]) > 7) && this.state.match.mode !== 'practice') return false;
    if (!this.options.noLimits && this.state.actors.some(p => p.team === a.team && this.baseId(p) === heroId && !p.bot)) return false;
    const occupied = this.options.noLimits ? undefined : this.state.actors.find(p => p.team === a.team && this.baseId(p) === heroId && p.bot);
    if (occupied) { occupied.heroId = this.baseId(a); occupied.ult = 0; this.spawn(occupied); }
    const oldRole = this.hero(a).role;
    const wasDead = !a.alive, respawnDelay = a.respawn, deathPosition = { ...a.pos };
    a.heroId = heroId; a.ult = 0; this.spawn(a);
    if (wasDead) { a.alive = false; a.hp = 0; a.respawn = respawnDelay; a.pos = deathPosition; a.status = {}; }
    if (this.options.roleLock !== false && oldRole !== h.role && !occupied) {
      const swap = this.state.actors.find(p => p.team === a.team && p.bot && this.hero(p).role === h.role);
      const alternative = HERO_LIST.find(hh => hh.role === oldRole && !hh.hidden && !this.state.actors.some(p => p.team === a.team && this.baseId(p) === hh.id));
      if (swap && alternative) { swap.heroId = alternative.id; swap.ult = 0; this.spawn(swap); }
    }
    return true;
  }
  lineOfSight(from: V3, to: V3) { const delta = sub(to, from), length = len(delta), dir = norm(delta); return !this.solids().some(b => { const t = rayBox(from, dir, b); return t !== null && t < length - .05; }); }
  wallDistance(origin: V3, dir: V3, range: number) { let nearest = range; for (const b of this.solids()) { const t = rayBox(origin, dir, b); if (t !== null && t < nearest) nearest = t; } if (dir.y < -.001) { const t = -origin.y / dir.y; if (t > 0) nearest = Math.min(nearest, t); } return nearest; }
  aimTarget(a: Actor, ally: boolean, range = 25, dead = false, cone = .7): Actor | null {
    const origin = this.eye(a), dir = direction(a.yaw, a.pitch); let best: Actor | null = null, score = -Infinity;
    for (const p of this.state.actors) {
      if (p.id === a.id || (p.team === a.team) !== ally || p.alive === dead || dist(origin, this.center(p)) > range) continue;
      const d = dot(norm(sub(this.center(p), origin)), dir);
      if (d < cone || !this.lineOfSight(origin, this.center(p))) continue;
      const value = d * 100 - dist(a.pos, p.pos) * .1 + (ally && !dead ? (1 - p.hp / this.hero(p).health) * 2 : 0);
      if (value > score) { score = value; best = p; }
    }
    return best;
  }
  heal(target: Actor, amount: number, source?: Actor): number {
    if (!target.alive || this.active(target, 'antiheal')) return 0;
    if (this.active(target, 'healboost')) amount *= 1.5;
    const max = this.hero(target).health + (this.active(target, 'rage') ? 500 : 0);
    amount *= this.options.healScale ?? 1;
    const actual = Math.max(0, Math.min(amount, max - target.hp));
    const bodyMissing = max - this.hero(target).shields - (target.hp - target.shieldHp);
    target.shieldHp = Math.min(this.hero(target).shields, target.shieldHp + Math.max(0, actual - bodyMissing)); target.hp += actual;
    if (source && source.id !== target.id) { source.stats.healing += actual; if (!this.active(source, 'ultActive')) source.ult = Math.min(100, source.ult + actual * 100 * this.ultRate(source) / this.hero(source).ultCost); }
    return actual;
  }
  damage(target: Actor, amount: number, source?: Actor, kind = 'weapon', head = false): number {
    if (!target.alive || source?.team === target.team && source.id !== target.id || this.state.match.phase !== 'playing') return 0;
    if (['invulnerable', 'wraith', 'fade', 'transcendence', 'cryo', 'immune'].some(status => this.active(target, status))) return 0;
    if (this.state.match.mode !== 'ffa' && !(this.horde && target.team === 1) && flatDist(target.pos, this.state.match.spawns[target.team]) < 5.8) return 0;
    amount *= this.options.damageScale ?? 1;
    if (target.toughness) amount /= target.toughness;
    if (source) {
      if (this.active(source, 'boosted')) amount *= 1.3;
      if (this.active(source, 'nano')) amount *= 1.5;
      if (this.active(source, 'supercharged')) amount *= 1.5;
      if (source.heroId === 'grav') amount *= 1 + source.energy / 100;
    }
    const incoming = this.kit(target)?.incoming; if (incoming) amount = incoming(this, target, amount, source, kind);
    if (this.active(target, 'discord')) amount *= 1.25;
    if (this.active(target, 'nano') || this.active(target, 'breather')) amount *= .5;
    if (this.active(target, 'bubble')) {
      const block = Math.min(target.status.bubbleHp ?? 200, amount); target.status.bubbleHp -= block;
      const owner = this.state.actors.find(p => p.status.bubbleTarget === Number(target.status.bubbleId));
      const charger = owner ?? (target.heroId === 'grav' ? target : null);
      if (charger) { charger.energy = Math.min(100, charger.energy + block * .4); charger.stats.blocked += block; }
      if (target.status.bubbleHp <= 0) target.status.bubble = 0;
      this.event('shieldHit', this.center(target), { value: block, actor: source?.id, target: target.id });
      return 0;
    }
    const absorb = Math.min(target.overhealth, amount); target.overhealth -= absorb; amount -= absorb;
    const shieldDamage = Math.min(target.shieldHp, amount); target.shieldHp -= shieldDamage; amount -= shieldDamage;
    // Armor removes 5 damage per hit (at most half the hit). Beams ignore armor, as in the original game.
    if (!['beam', 'drain'].includes(kind) && target.hp - shieldDamage > this.hero(target).health - this.hero(target).shields - this.hero(target).armor) amount -= Math.min(5, amount * .5);
    // Immortality fields keep allies at 10% health or above.
    const floor = this.active(target, 'immortal') ? this.hero(target).health * .1 : 0;
    const actual = Math.max(0, Math.min(target.hp - floor, amount + shieldDamage)); target.hp -= actual; target.lastDamage = this.time;
    if (this.active(target, 'sleep') && this.time - (target.status.sleepStart ?? 0) > .5) target.status.sleep = 0;
    if (source && source.id !== target.id) {
      target.contributors[source.id] = this.time; source.stats.damage += actual + absorb;
      if (!this.active(source, 'ultActive')) source.ult = Math.min(100, source.ult + (actual + absorb) * 100 * this.ultRate(source) / this.hero(source).ultCost);
      if (source.heroId === 'wraith') this.heal(source, actual * .35);
    }
    this.event('hit', this.center(target), { actor: source?.id, target: target.id, value: actual + absorb, kind: head ? 'critical' : kind });
    if (target.hp <= 0 && target.baseHero && target.status.duplicate) { this.revertForm(target); return actual; }
    if (target.hp <= 0 && !this.kit(target)?.lethal?.(this, target, source, kind)) this.kill(target, source, kind);
    return actual;
  }
  kill(target: Actor, source?: Actor, kind = 'weapon') {
    if (!target.alive) return;
    const m = this.state.match;
    target.alive = false; target.hp = 0; target.respawn = m.mode === 'practice' ? 3 : m.mode === 'elimination' || this.horde && target.team === 1 ? 1e6 : (m.mode === 'ffa' ? 4 : 8) * (this.options.respawnScale ?? 1); target.stats.deaths++;
    // Team Deathmatch scores every elimination (environmental and self-inflicted deaths count for the other team).
    if (m.mode === 'deathmatch' && m.phase === 'playing') m.score[1 - target.team]++;
    target.vel = v(); target.status = { diedAt: this.time }; target.beamTarget = null;
    this.state.barriers = this.state.barriers.filter(b => b.owner !== target.id || !b.attached);
    const credited = new Set<string>();
    if (source && source.team !== target.team) credited.add(source.id);
    for (const [id, time] of Object.entries(target.contributors)) if (this.time - time < 5) credited.add(id);
    for (const p of this.state.actors) if (credited.has(p.id)) { p.stats.eliminations++; if (p.id !== source?.id) { p.stats.assists++; this.event('assist', target.pos, { actor: p.id, target: target.id }); } if (p.heroId === 'ronin') p.cooldowns[1] = 0; }
    this.event('elimination', target.pos, { actor: source?.id, target: target.id, team: source?.team, kind });
    this.kit(target)?.died?.(this, target, source);
  }
  barrierHit(origin: V3, dir: V3, range: number, team: Team): { b: Barrier; distance: number } | null {
    let found: { b: Barrier; distance: number } | null = null;
    for (const b of this.state.barriers) {
      if (b.team === team || b.hp <= 0 || b.kind === 'matrix') continue;
      let t: number | null = null;
      if (b.radius) {
        const oc = sub(origin, b.pos), proj = dot(oc, dir), d = proj * proj - dot(oc, oc) + b.radius * b.radius;
        if (d >= 0) { const first = -proj - Math.sqrt(d), second = -proj + Math.sqrt(d); t = first > .01 ? first : second > .01 ? second : null; }
      } else {
        const normal = direction(b.yaw), denom = dot(dir, normal);
        if (Math.abs(denom) > .001) {
          const candidate = dot(sub(b.pos, origin), normal) / denom;
          const p = add(origin, mul(dir, candidate)), right = direction(b.yaw + Math.PI / 2);
          if (candidate > 0 && Math.abs(dot(sub(p, b.pos), right)) < b.width / 2 && Math.abs(p.y - b.pos.y) < b.height / 2) t = candidate;
        }
      }
      if (t !== null && t < range && (!found || t < found.distance)) found = { b, distance: t };
    }
    return found;
  }
  hurtBarrier(b: Barrier, amount: number) {
    b.hp -= amount; const owner = this.state.actors.find(p => p.id === b.owner);
    if (owner) { owner.stats.blocked += amount; if (b.attached) { owner.barrier = Math.max(0, b.hp); owner.status.barrierHit = this.time; if (b.hp <= 0) owner.status.shieldBroken = this.time + 5; } }
  }
  shot(a: Actor, damage: number, range: number, spread = 0, healing = 0, headshot = 2, beam = false, falloff = true): { target: Actor | null; critical: boolean; end: V3; dealt: number; barrier: boolean } {
    const origin = this.eye(a), dir = direction(a.yaw + (this.random() - .5) * spread, a.pitch + (this.random() - .5) * spread);
    let nearest = this.wallDistance(origin, dir, range), target: Actor | null = null, critical = false, dealt = 0;
    for (const p of this.state.actors) {
      if (!p.alive || p.id === a.id || p.team === a.team && !healing) continue;
      const h = this.hero(p), at = this.rewindTo ? this.positionAt(p, this.rewindTo) : p.pos, centers = [add(at, v(0, h.height * .48, 0)), add(at, v(0, h.height * .9, 0))];
      for (let i = 0; i < centers.length; i++) {
        const t = raySphere(origin, dir, centers[i], (i ? .27 : h.radius * 1.2) + (beam ? .22 : 0));
        if (t !== null && t < nearest) { nearest = t; target = p; critical = i === 1; }
      }
    }
    const deployable = this.fieldHit(origin, dir, nearest, a.team); if (deployable) { nearest = deployable.distance; target = null; critical = false; }
    const barrier = this.barrierHit(origin, dir, nearest, a.team);
    const end = add(origin, mul(dir, barrier?.distance ?? nearest)), amp = this.amplified(origin, dir, barrier?.distance ?? nearest, a.team);
    if (barrier) { this.hurtBarrier(barrier.b, damage * amp); this.event('shieldHit', end, { actor: a.id }); }
    else if (target) {
      if (target.team === a.team) dealt = this.heal(target, healing * amp, a);
      else if (this.active(target, 'deflect') && dot(direction(target.yaw), norm(sub(origin, this.eye(target)))) > 0) this.damage(a, damage, target, 'deflect');
      else dealt = this.damage(target, damage * amp * (critical ? headshot : 1) * (falloff && range > 20 ? 1 - clamp((nearest - range * .55) / range, 0, .5) : 1), a, beam ? 'beam' : 'weapon', critical);
    } else if (deployable) this.hurtField(deployable.f, damage * amp, a);
    else { const wall = this.wallHit(origin, dir, nearest + .01); if (wall) this.hurtWall(wall.wall, damage * amp); }
    this.event(beam ? 'beam' : 'shot', origin, { end, actor: a.id, team: a.team, kind: a.heroId });
    return { target, critical, end, dealt, barrier: !!barrier };
  }
  // Allied amplification matrices double damage and healing that pass through them.
  amplified(origin: V3, dir: V3, range: number, team: Team) {
    for (const b of this.state.barriers) {
      if (b.kind !== 'matrix' || b.team !== team) continue;
      const normal = direction(b.yaw), denom = dot(dir, normal); if (Math.abs(denom) < .001) continue;
      const t = dot(sub(b.pos, origin), normal) / denom; if (t <= 0 || t > range) continue;
      const p = add(origin, mul(dir, t)); if (Math.abs(dot(sub(p, b.pos), direction(b.yaw + Math.PI / 2))) < b.width / 2 && Math.abs(p.y - b.pos.y) < b.height / 2) return 2;
    }
    return 1;
  }
  projectile(a: Actor, kind: string, damage: number, speed: number, splash = 0, gravity = 0, spread = 0, heal = 0) {
    const dir = direction(a.yaw + (this.random() - .5) * spread, a.pitch + (this.random() - .5) * spread);
    const p: Projectile = { id: ++this.sequence, owner: a.id, team: a.team, pos: add(this.eye(a), mul(dir, .65)), vel: mul(dir, speed), life: kind === 'pulsebomb' ? 1.5 : 4, damage, radius: .14, splash, kind, gravity, heal };
    // Lag compensation for projectiles: a network player's shot starts advanced along its path by their view lag (never through walls).
    const lag = this.rewindTo ? Math.min(.25, this.time - this.rewindTo) : 0;
    if (lag > .005 && speed > 0) { const ahead = Math.max(0, Math.min(speed * lag, this.wallDistance(p.pos, dir, speed * lag) - .2)); p.pos = add(p.pos, mul(dir, ahead)); }
    this.state.projectiles.push(p); this.event('fire', p.pos, { actor: a.id, team: a.team, kind: a.heroId }); return p;
  }
  area(a: Actor, pos: V3, radius: number, damage: number, healing = 0, kind = 'explosion', knockback = 0, directId?: string, self = 0) {
    this.event(kind === 'heal' ? 'heal' : 'explosion', pos, { actor: a.id, team: a.team, value: radius, kind });
    for (const p of this.state.actors) {
      if (!p.alive || dist(this.center(p), pos) > radius + .7 || !this.lineOfSight(pos, this.center(p))) continue;
      const scale = 1 - clamp(dist(this.center(p), pos) / radius, 0, 1) * .65;
      if (p.id === a.id && self) { this.selfDamage(a, damage * self * scale, kind); if (knockback) this.push(p, mul(norm(sub(this.center(p), pos)), knockback)); continue; }
      if (p.team === a.team) { if (healing) this.heal(p, healing, a); continue; }
      const barrier = this.barrierHit(pos, norm(sub(this.center(p), pos)), dist(this.center(p), pos), a.team);
      if (barrier) { this.hurtBarrier(barrier.b, damage * .5); continue; }
      this.damage(p, p.id === directId ? damage : damage * scale, a, kind);
      if (knockback) this.push(p, mul(norm(sub(this.center(p), pos)), knockback * (p.heroId === 'bulwark' ? .5 : 1)));
    }
    if (damage) {
      for (const f of this.state.fields) if (f.hp !== undefined && f.team !== a.team && dist(f.pos, pos) < radius + .7) this.hurtField(f, damage * .6, a);
      for (const w of this.state.walls) if (Math.abs(w.x - pos.x) < w.w / 2 + radius && Math.abs(w.z - pos.z) < w.d / 2 + radius && Math.abs(w.y - pos.y) < w.h / 2 + radius) this.hurtWall(w, damage * .5);
    }
  }
  // Knockback that respects unstoppable states (charges, fortify, ultimates that root the hero).
  push(p: Actor, force: V3, lift = 5, duration = .35) {
    if (this.active(p, 'unstoppable') || this.active(p, 'charge')) return;
    p.vel = add(p.vel, force); p.vel.y = Math.max(p.vel.y, lift); p.status.knockback = this.time + duration; p.grounded = false;
  }
  // Self-inflicted explosive damage (rocket jumps, mines) ignores team rules but not invulnerability.
  selfDamage(a: Actor, amount: number, kind: string) {
    if (!a.alive || amount <= 0 || this.state.match.phase !== 'playing' || ['invulnerable', 'cryo', 'immune', 'wraith', 'fade'].some(st => this.active(a, st))) return;
    const shield = Math.min(a.shieldHp, amount); a.shieldHp -= shield; a.hp -= Math.min(a.hp, amount); a.lastDamage = this.time;
    if (a.hp <= 0 && !this.kit(a)?.lethal?.(this, a, a, kind)) this.kill(a, undefined, kind);
  }
  field(a: Actor, kind: string, pos: V3, radius: number, life: number, strength: number, hp?: number): Field { const f: Field = { id: ++this.sequence, owner: a.id, team: a.team, pos: { ...pos }, radius, life, kind, strength, ...(hp !== undefined ? { hp, maxHp: hp } : {}) }; this.state.fields.push(f); return f; }
  wall(a: Actor, box: Omit<Wall, 'id' | 'owner' | 'team'>): Wall { const w: Wall = { ...box, id: ++this.sequence, owner: a.id, team: a.team }; this.state.walls.push(w); return w; }
  private primary(a: Actor, input: Input) {
    const h = this.hero(a), weapon = h.weapon;
    if (a.fireTimer > 0 || a.reload > 0 || ['wraith', 'fade', 'deflect', 'breather', 'transcendence', 'charge', 'blossom', 'barrage', 'coalescence', 'wholehog', 'cryo'].some(status => this.active(a, status))) return;
    const kit = this.kit(a); if (kit?.busy?.some(status => this.active(a, status))) return;
    if (kit?.primary?.(this, a, input)) return;
    if (this.active(a, 'blade') || this.active(a, 'rage')) {
      this.meleeAttack(a, this.active(a, 'blade') ? 120 : 40, 5, this.active(a, 'rage') ? 15 : 0); a.fireTimer = .7; return;
    }
    if (a.status.sidearm && a.heroId === 'solace') { this.projectile(a, 'blaster', 20, 50); a.fireTimer = .2; return; }
    if (weapon.type === 'heal') {
      if (a.heroId === 'prism' && a.ammo <= 0) return;
      const target = this.aimTarget(a, true, weapon.range, false, a.heroId === 'prism' ? .8 : .6);
      if (target) {
        a.beamTarget = target.id; this.heal(target, weapon.heal ?? 5.5, a); this.event('beam', this.eye(a), { end: this.center(target), actor: a.id, team: a.team, kind: 'heal' });
        if (this.active(a, 'valkyrie')) for (const p of this.state.actors) if (p.alive && p.team === a.team && p.id !== target.id && dist(p.pos, target.pos) < 10 && this.lineOfSight(this.eye(target), this.center(p))) this.heal(p, 6, a);
      }
      if (a.heroId === 'prism') a.ammo = Math.max(0, a.ammo - 1); a.fireTimer = weapon.rate; return;
    }
    if (a.ammo === 0) { this.reload(a); return; }
    let damage = weapon.damage, rate = weapon.rate;
    if (a.heroId === 'vesper' && input.alt) { damage = 12 + 108 * clamp(a.status.scopeCharge ?? 0, 0, 1); rate = 1; a.status.scopeCharge = 0; }
    if (this.active(a, 'visor')) { const target = this.aimTarget(a, false, 65, false, .2); if (target) { const angle = aim(this.eye(a), this.center(target)); a.yaw = angle.yaw; a.pitch = angle.pitch; } }
    if (weapon.type === 'melee') this.meleeAttack(a, damage, weapon.range);
    else if (weapon.type === 'beam') this.shot(a, damage, weapon.range, 0, 0, 1, true);
    else for (let i = 0; i < (weapon.pellets ?? 1); i++) {
      if (weapon.type === 'projectile') this.projectile(a, h.id, damage, weapon.speed ?? 40, weapon.splash ?? 0, 0, weapon.spread ?? 0);
      else this.shot(a, damage, weapon.range, a.heroId === 'vesper' && input.alt ? 0 : (weapon.spread ?? 0) + (a.status.bloom ?? 0), weapon.heal ?? 0, a.heroId === 'vesper' && input.alt ? 2.5 : weapon.headshot);
    }
    if (a.ammo > 0) a.ammo = Math.max(0, a.ammo - (a.heroId === 'blink' ? 2 : a.heroId === 'ronin' ? 3 : a.heroId === 'vesper' && input.alt ? 5 : 1));
    a.fireTimer = rate * (this.active(a, 'overload') ? .65 : 1); a.status.fired = this.time;
    // Sustained rifle fire blooms (the visor ignores it); recovery happens in passive().
    if (a.heroId === 'ranger' && !this.active(a, 'visor')) a.status.bloom = Math.min(.045, (a.status.bloom ?? 0) + .0045);
  }
  maxAmmo(a: Actor) { return this.kit(a)?.ammo?.(a, this.time) ?? this.hero(a).weapon.ammo; }
  reload(a: Actor) { const h = this.hero(a); if (a.reload <= 0 && a.ammo >= 0 && a.ammo < this.maxAmmo(a) && h.weapon.type !== 'heal' && h.weapon.reload > 0) { a.reload = h.weapon.reload; this.event('reload', a.pos, { actor: a.id }); } }
  meleeAttack(a: Actor, damage: number, range: number, knockback = 0) {
    const origin = this.eye(a), dir = direction(a.yaw, a.pitch);
    for (const p of this.state.actors) if (p.alive && p.team !== a.team && dist(origin, this.center(p)) < range && dot(norm(sub(this.center(p), origin)), dir) > .25 && this.lineOfSight(origin, this.center(p))) {
      const barrier = this.barrierHit(origin, norm(sub(this.center(p), origin)), dist(origin, this.center(p)), a.team);
      if (barrier && a.heroId !== 'bulwark') this.hurtBarrier(barrier.b, damage); else this.damage(p, damage, a, 'melee');
      if (knockback) { p.vel = add(mul(direction(a.yaw), knockback), v(0, 5, 0)); p.status.knockback = this.time + .4; }
    }
    this.event('melee', origin, { actor: a.id, team: a.team });
  }
  ability(a: Actor, slot: number, input: Input): boolean {
    const h = this.hero(a), ability = [h.alt, h.shift, h.e][slot], id = ability.id;
    if (a.cooldowns[slot] > 0 || ['none', 'scope', 'hover', 'sprint', 'barrier', 'boost', 'drain'].includes(id)) return false;
    if (this.active(a, 'wraith') || this.active(a, 'fade') || this.incapacitated(a) || this.active(a, 'hacked')) return false;
    const dir = direction(a.yaw, a.pitch), origin = this.eye(a);
    let success = true; const eliminationsBefore = a.stats.eliminations;
    switch (id) {
      case 'charge': a.status.charge = this.time + 2; a.status.chargeHit = 0; a.vel = mul(direction(a.yaw), 18); break;
      case 'firestrike': this.projectile(a, 'firestrike', 100, 25, 0); break;
      case 'leap': a.vel = add(mul(direction(a.yaw), 12), v(0, 12, 0)); a.status.leap = this.time + 3; a.grounded = false; a.status.knockback = this.time + .5; break;
      case 'dome': this.state.barriers.push({ id: ++this.sequence, owner: a.id, team: a.team, pos: add(a.pos, v(0, .3, 0)), yaw: 0, hp: 700, maxHp: 700, width: 0, height: 0, radius: 5, life: 9, attached: false }); break;
      case 'particle': if (a.ammo < 25) return false; this.projectile(a, 'particle', 47, 25, 2.5, 10); a.ammo -= 25; break;
      case 'bubble': a.status.bubble = this.time + 2; a.status.bubbleHp = 200; break;
      case 'allybubble': { const t = this.aimTarget(a, true, 30); if (!t) return false; t.status.bubble = this.time + 2; t.status.bubbleHp = 200; t.status.bubbleId = ++this.sequence; a.status.bubbleTarget = t.status.bubbleId; break; }
      case 'scrap': if (a.ammo <= 0) return false; this.projectile(a, 'scrap', 100, 40, 2.5); a.ammo--; break;
      // The chain travels (40 m/s, 20 m) and pulls the first enemy it reaches; see the hookline projectile.
      case 'hook': { const p = this.projectile(a, 'hookline', 30, 40); p.life = .5; p.radius = .45; this.event('beam', origin, { end: add(origin, mul(dir, 2)), actor: a.id, kind: 'hook', team: a.team }); break; }
      case 'breather': a.status.breather = this.time + 2; break;
      case 'helix': this.projectile(a, 'helix', 120, 50, 3); break;
      case 'station': this.field(a, 'station', a.pos, 4.5, 5, 40); break;
      case 'blink': {
        if (a.charges <= 0) return false; a.charges--;
        const move = len(v(input.moveX, 0, input.moveZ)) > .1 ? norm(add(mul(direction(a.yaw), input.moveZ), mul(direction(a.yaw + Math.PI / 2), input.moveX))) : direction(a.yaw);
        this.event('blink', a.pos, { actor: a.id, team: a.team }); this.moveTo(a, add(a.pos, mul(move, 7.5))); a.status.invulnerable = this.time + .12; break;
      }
      case 'recall': { const past = a.history.find(p => p.time >= this.time - 3) ?? a.history[0]; if (past) { this.moveTo(a, past.pos); a.hp = Math.max(a.hp, past.hp); } a.status.invulnerable = this.time + .65; a.ammo = h.weapon.ammo; a.status.antiheal = 0; this.event('recall', a.pos, { actor: a.id, team: a.team }); break; }
      case 'wraith': a.status.wraith = this.time + 3; a.ammo = h.weapon.ammo; break;
      case 'teleport': { const distance = this.wallDistance(origin, dir, 20); const to = add(a.pos, mul(dir, Math.max(0, distance - 1))); this.moveTo(a, to); a.status.invulnerable = this.time + .3; break; }
      case 'jet': a.vel.y = 17; a.grounded = false; break;
      case 'concuss': this.projectile(a, 'concuss', 0, 45, 5); break;
      case 'fan': if (a.ammo < 3) return false; for (let i = 0; i < 3; i++) this.projectile(a, 'ronin', 28, 55, 0, 0, .3); a.ammo -= 3; a.fireTimer = .65; break;
      case 'dash': { const before = this.eye(a); this.moveTo(a, add(a.pos, mul(dir, 14))); for (const p of this.state.actors) if (p.alive && p.team !== a.team) { const t = raySphere(before, dir, this.center(p), 1.7); if (t !== null && t < dist(before, this.eye(a)) + 1 && this.lineOfSight(before, this.center(p))) this.damage(p, 50, a, 'dash'); } this.event('dash', before, { actor: a.id, end: this.eye(a), team: a.team }); break; }
      case 'deflect': a.status.deflect = this.time + 2; break;
      case 'grapple': { const d = this.wallDistance(origin, dir, 30); if (d >= 30) return false; a.vel = mul(dir, 20); a.vel.y = Math.max(8, a.vel.y); a.grounded = false; a.status.knockback = this.time + Math.min(1.2, d / 20); this.event('beam', origin, { end: add(origin, mul(dir, d)), actor: a.id, kind: 'hook', team: a.team }); break; }
      case 'venom': this.field(a, 'venom', add(a.pos, mul(direction(a.yaw), 3)), 3, 60, 75); break;
      case 'forgeblast': if (a.ammo < 3) return false; for (let i = 0; i < 10; i++) this.shot(a, 12, 20, .2); a.ammo -= 3; a.fireTimer = .7; break;
      case 'overload': a.status.overload = this.time + 5; a.overhealth += 100; a.status.overloadHealth = 100; break;
      case 'turret': { this.state.fields = this.state.fields.filter(f => f.owner !== a.id || f.kind !== 'turret'); const d = this.wallDistance(origin, direction(a.yaw), 3); this.field(a, 'turret', add(a.pos, mul(direction(a.yaw), Math.max(.5, d - .8))), 25, 120, 12, 250); break; }
      case 'guardian': { const t = this.aimTarget(a, true, 30, false, .1); if (!t) return false; a.vel = mul(norm(sub(this.center(t), this.center(a))), 18); a.status.knockback = this.time + Math.min(1.4, dist(a.pos, t.pos) / 18); a.grounded = false; break; }
      case 'resurrect': { const t = this.aimTarget(a, true, 5, true, -.2); if (!t) return false; const pos = { ...t.pos }; this.spawn(t); t.pos = pos; t.status.invulnerable = this.time + 1; this.event('resurrect', pos, { actor: a.id, target: t.id, team: a.team }); break; }
      case 'boop': this.area(a, add(origin, mul(direction(a.yaw), 2)), 5, 25, 0, 'soundwave', 15); break;
      case 'crossfade': a.status.speedAura = a.status.speedAura ? 0 : 1; break;
      case 'amp': a.status.amp = this.time + 3; break;
      case 'sleep': this.projectile(a, 'sleep', 5, 60); break;
      case 'biotic': this.projectile(a, 'biotic', 60, 30, 4, 12, 0, 100); break;
      case 'volley': if (a.ammo < 5) return false; for (let i = 0; i < 5; i++) { const p = this.projectile(a, 'zenith', 48, 70, 0, 0, .025); p.pos = add(p.pos, mul(dir, i * .3)); } a.ammo -= 5; a.fireTimer = 1.6; break;
      case 'harmony': { const t = this.aimTarget(a, true, 40); if (!t) return false; a.target = t.id; break; }
      case 'discord': { const t = this.aimTarget(a, false, 40); if (!t) return false; for (const p of this.state.actors) if (p.team !== a.team) p.status.discord = 0; t.status.discord = this.time + 8; break; }
      case 'fade': a.status.fade = this.time + .8; a.status.antiheal = 0; break;
      case 'orb': { const p = this.projectile(a, input.alt ? 'damageorb' : 'healorb', input.alt ? 50 : 0, 7, 0, 0, 0, input.alt ? 0 : 65); p.life = 7; break; }
      default: success = this.kit(a)?.ability?.(this, a, id, input, slot) ?? false;
    }
    if (success) { a.cooldowns[slot] = (id === 'dash' && a.stats.eliminations > eliminationsBefore ? 0 : this.active(a, 'rage') && id === 'leap' ? 2 : ability.cooldown) * (this.options.cooldownScale ?? 1); this.event('ability', a.pos, { actor: a.id, team: a.team, text: ability.name, kind: id }); }
    return success;
  }
  ultimate(a: Actor) {
    if (a.ult < 100 || !a.alive || this.incapacitated(a) || this.active(a, 'hacked') || this.active(a, 'wraith') || this.active(a, 'fade')) return false;
    const id = this.hero(a).ultimate.id, dir = direction(a.yaw, a.pitch), origin = this.eye(a), kit = this.kit(a);
    if (kit?.ultimate) {
      const name = this.hero(a).ultimate.name;
      a.ult = 0; a.status.ultActive = this.time + 6; a.reload = 0;
      if (!kit.ultimate(this, a, id)) { a.ult = 100; a.status.ultActive = 0; return false; }
      this.event('ultimate', a.pos, { actor: a.id, team: a.team, text: name, kind: id }); return true;
    }
    if (id === 'nano' && !this.aimTarget(a, true, 40)) return false;
    a.ult = 0; a.status.ultActive = this.time + 6; a.reload = 0;
    switch (id) {
      case 'shatter': for (const p of this.state.actors) if (p.alive && p.team !== a.team && flatDist(a.pos, p.pos) < 20 && p.pos.y < 2 && dot(norm(sub(p.pos, a.pos)), direction(a.yaw)) > .55 && this.lineOfSight(origin, this.center(p)) && !this.barrierHit(origin, norm(sub(this.center(p), origin)), dist(origin, this.center(p)), a.team)) { this.damage(p, 50, a, 'shatter'); p.status.stunned = this.time + 2.5; } this.field(a, 'shockwave', a.pos, 18, .7, 0); break;
      case 'rage': a.status.rage = this.time + 10; a.hp = this.hero(a).health + 500; a.cooldowns[1] = 0; a.status.ultActive = this.time + 10; break;
      case 'gravity': this.projectile(a, 'gravity', 0, 22, 6, 5); break;
      case 'wholehog': a.status.wholehog = this.time + 6; break;
      case 'visor': a.status.visor = this.time + 6; break;
      case 'pulsebomb': this.projectile(a, 'pulsebomb', 350, 15, 4, 10); break;
      case 'blossom': a.status.blossom = this.time + 3; break;
      case 'barrage': a.status.barrage = this.time + 3; break;
      case 'blade': a.status.blade = this.time + 6; a.cooldowns[1] = 0; break;
      case 'recon': for (const p of this.state.actors) if (p.team === a.team) p.status.recon = this.time + 15; break;
      case 'molten': for (let i = 0; i < 7; i++) { const d = direction(a.yaw + (i - 3) * .12, -.1); const length = Math.min(this.wallDistance(origin, d, 25), 12 + this.random() * 8); const pos = add(a.pos, mul(d, length)); pos.y = 0; this.field(a, 'molten', pos, 2.7, 10, 100); } break;
      case 'valkyrie': a.status.valkyrie = this.time + 15; a.status.ultActive = this.time + 15; break;
      case 'soundbarrier': for (const p of this.state.actors) if (p.alive && p.team === a.team && dist(a.pos, p.pos) < 25 && this.lineOfSight(origin, this.center(p))) { p.overhealth += 750; p.status.soundbarrier = this.time + 6; } break;
      case 'nano': { const target = this.aimTarget(a, true, 40)!; target.status.nano = this.time + 8; this.heal(target, 250, a); break; }
      case 'transcendence': a.status.transcendence = this.time + 6; break;
      case 'coalescence': a.status.coalescence = this.time + 8; a.status.ultActive = this.time + 8; break;
    }
    this.event('ultimate', a.pos, { actor: a.id, team: a.team, text: this.hero(a).ultimate.name, kind: id }); return true;
  }
  // How far the current attack got: payload fraction or captured points, used to break ties between halves.
  attackProgress() { const m = this.state.match; return m.mode === 'escort' ? m.payload : m.mode === 'assault' ? m.objectiveIndex + m.capture : m.objectiveIndex === 0 ? m.capture : 1 + m.payload; }
  // Competitive attack/defense: after the first attack the teams swap sides; the second attack must beat the first.
  private competitiveRules() {
    const m = this.state.match, attack = m.attacker, done = m.phase === 'finished';
    const attempt = (): Attempt => ({ score: m.score[attack], progress: this.attackProgress(), bank: m.winner === attack ? m.remaining : 0, complete: m.winner === attack });
    if (m.half === 1 && done) {
      m.attempts[attack] = attempt(); m.half = 2; m.phase = 'roundEnd'; m.phaseTimer = 8; m.winner = -1;
      this.event('announce', m.objective, { text: 'SWITCHING SIDES' });
      return;
    }
    if (m.half !== 2) return;
    const first = m.attempts[1 - attack]!;
    // The second attack wins the moment it out-scores the first.
    if (!done && m.score[attack] > first.score) { m.attempts[attack] = attempt(); m.winner = attack; m.phase = 'finished'; this.event('announce', m.objective, { text: 'MATCH COMPLETE' }); return; }
    if (!done) return;
    const second = m.attempts[attack] = attempt();
    m.winner = second.score !== first.score ? (second.score > first.score ? attack : 1 - attack) as Team
      : second.complete && first.complete ? (Math.abs(second.bank - first.bank) < .5 ? -1 : (second.bank > first.bank ? attack : 1 - attack) as Team)
      : Math.abs(second.progress - first.progress) > .01 ? (second.progress > first.progress ? attack : 1 - attack) as Team : -1;
  }
  // A flag stand a third of the way from the team's spawn toward the centre, nudged forward until it is clear of geometry.
  flagHome(team: Team): V3 {
    const s = this.map.spawns[team];
    for (let k = .32; k < .6; k += .02) { const p = v(s.x * (1 - k), 0, s.z * (1 - k)); if (!this.map.boxes.some(b => b.y - b.h / 2 < 2 && Math.abs(p.x - b.x) < b.w / 2 + 1.5 && Math.abs(p.z - b.z) < b.d / 2 + 1.5) && this.nav.walkable(p)) return p; }
    return v(s.x * .6, 0, s.z * .6);
  }
  // Bot goals in Capture the Flag: carry home, chase or return your own flag, escort your carrier, otherwise attack or guard.
  private ctfGoal(a: Actor): V3 {
    const [mine, theirs] = [this.state.match.flags[a.team], this.state.match.flags[1 - a.team]];
    const at = (id: string) => this.state.actors.find(p => p.id === id);
    if (theirs.carrier === a.id) return { ...mine.home };
    if (mine.carrier && at(mine.carrier)) return { ...at(mine.carrier)!.pos };
    if (flatDist(mine.pos, mine.home) > .5) return { ...mine.pos };
    if (theirs.carrier && at(theirs.carrier)) return { ...at(theirs.carrier)!.pos };
    const index = this.state.actors.filter(p => p.team === a.team).indexOf(a);
    return index % 3 === 2 ? add(mine.home, v((index % 2 ? 3 : -3), 0, 0)) : { ...theirs.pos };
  }
  // Attack/defense arenas move spawn rooms forward as objectives fall; spawns are [attack, defense].
  updateSpawns() {
    const m = this.state.match;
    if (['control', 'practice', 'deathmatch', 'elimination', 'ctf', 'ffa', 'horde'].includes(m.mode)) { m.spawns = [{ ...this.map.spawns[0] }, { ...this.map.spawns[1] }]; return; }
    const progress = m.mode === 'assault' ? m.objectiveIndex : m.mode === 'hybrid' ? m.objectiveIndex + m.checkpoint : m.checkpoint;
    const stages = this.map.spawnStages ?? [], pair = progress > 0 && stages.length ? stages[Math.min(progress, stages.length) - 1] : this.map.spawns;
    m.spawns = m.attacker === 0 ? [{ ...pair[0] }, { ...pair[1] }] : [{ ...pair[1] }, { ...pair[0] }];
  }
  // Loads the arena for a Control round; everyone respawns there.
  setArena(round: number) {
    const id = this.stages[(round - 1) % this.stages.length]; if (!MAPS[id]) return;
    this.map = MAPS[id]; this.nav = new Navigation(this.map); this.bots.clear();
    const m = this.state.match; m.mapId = id; m.stage = (round - 1) % this.stages.length; m.objective = { ...this.map.points[0] };
    this.state.packs = this.map.packs.map(() => 0); this.state.walls = []; this.updateSpawns();
  }
  nearWall(a: Actor, reach = .9) { return this.solids().some(b => a.pos.y < b.y + b.h / 2 && a.pos.y + 1 > b.y - b.h / 2 && Math.abs(a.pos.x - b.x) < b.w / 2 + reach && Math.abs(a.pos.z - b.z) < b.d / 2 + reach); }
  groundAt(pos: V3) {
    let height = this.map.holes?.some(h => Math.abs(pos.x - h.x) < h.w / 2 && Math.abs(pos.z - h.z) < h.d / 2) ? -100 : 0;
    for (const r of this.map.ramps) if (Math.abs(pos.x - r.x) < r.w / 2 && Math.abs(pos.z - r.z) < r.d / 2) height = Math.max(height, rampHeight(r, pos));
    return height;
  }
  private collides(pos: V3, a: Actor) {
    const h = this.hero(a);
    return this.solids().some(b => pos.y < b.y + b.h / 2 - .12 && pos.y + h.height > b.y - b.h / 2 && Math.abs(pos.x - b.x) < b.w / 2 + h.radius && Math.abs(pos.z - b.z) < b.d / 2 + h.radius);
  }
  moveTo(a: Actor, destination: V3) {
    const start = { ...a.pos }, delta = sub(destination, start), steps = Math.ceil(len(delta) / .2);
    for (let i = 1; i <= steps; i++) { const next = add(start, mul(delta, i / steps)); if (this.collides(next, a)) break; a.pos = next; }
    a.pos.x = clamp(a.pos.x, -this.map.width / 2 + 1, this.map.width / 2 - 1); a.pos.z = clamp(a.pos.z, -this.map.depth / 2 + 1, this.map.depth / 2 - 1); a.pos.y = Math.max(this.groundAt(a.pos), a.pos.y);
  }
  // Communication wheel callouts. Bots react to some of them: healers prioritise heal calls, teammates group up.
  comms(id: string, call: string) {
    const a = this.state.actors.find(p => p.id === id); if (!a || !COMMS.includes(call)) return;
    if (call === 'NEED HEALING') a.status.callHeal = this.time + 6;
    if (call === 'GROUP UP') for (const p of this.state.actors) if (p.bot && p.team === a.team) p.status.groupUp = this.time + 8, p.status.groupWith = this.state.actors.indexOf(a);
    this.event('comms', a.pos, { actor: a.id, team: a.team, text: call });
  }
  // Cosmetics: skin and golden weapon, emotes (cancelled by moving or attacking), sprays on the wall ahead, and voice lines.
  setLook(id: string, raw: unknown) { const a = this.state.actors.find(p => p.id === id); if (!a) return; const look = cleanLook(raw); a.skin = look.skin; a.golden = look.golden || undefined; a.endorsement = look.endorsement; }
  emote(id: string, value: unknown) {
    const a = this.state.actors.find(p => p.id === id), kind = cleanEmote(value);
    if (!a?.alive || !kind || !a.grounded || this.state.match.phase === 'finished' || this.incapacitated(a)) return;
    a.status.emote = this.time + 3.2; a.status.emoteKind = Object.keys(EMOTES).indexOf(kind); this.event('emote', a.pos, { actor: a.id, team: a.team, text: kind });
  }
  spray(id: string, value: unknown) {
    const a = this.state.actors.find(p => p.id === id), spray = cleanSpray(value);
    if (!a?.alive || !spray || this.time - (a.status.sprayed ?? -9) < 4) return;
    const origin = this.eye(a), dir = direction(a.yaw, a.pitch), d = this.wallDistance(origin, dir, 8); if (d >= 8) return;
    const at = add(origin, mul(dir, d - .03)); a.status.sprayed = this.time;
    this.event('spray', at, { actor: a.id, team: a.team, text: spray, end: this.surfaceNormal(at) });
  }
  voice(id: string, value: unknown) {
    const a = this.state.actors.find(p => p.id === id); if (!a?.alive || this.time - (a.status.spoke ?? -9) < 3) return;
    const line = voiceLines(this.baseId(a))[Number(value)]; if (typeof line !== 'string') return;
    a.status.spoke = this.time; this.event('voice', a.pos, { actor: a.id, team: a.team, text: line, kind: this.baseId(a) });
  }
  // Client-side prediction: runs only the movement step for a detached copy of the local hero.
  predictMove(a: Actor, input: Input, dt: number) { const yaw = a.yaw; a.yaw = input.yaw; a.pitch = clamp(input.pitch, -1.5, 1.5); this.movement(a, input, dt); a.lastInput = { ...input }; if (!Number.isFinite(a.pos.x)) a.yaw = yaw; }
  private movement(a: Actor, input: Input, dt: number) {
    const h = this.hero(a), stunned = this.incapacitated(a) || this.active(a, 'rooted'), kit = this.kit(a);
    let speed = h.speed * (input.crouch ? .55 : 1);
    if (kit?.speed) speed *= kit.speed(this, a, input);
    if (this.active(a, 'slow')) speed *= 1 - clamp(a.status.slowAmount ?? .3, 0, 1);
    if (input.shift && h.shift.id === 'sprint' && !input.fire) speed *= 1.5;
    if (this.active(a, 'wraith')) speed *= 1.5;
    if (this.active(a, 'fade')) speed *= 2.8;
    if (this.active(a, 'overload') || this.active(a, 'speed')) speed *= 1.3;
    if (this.active(a, 'speedAmp')) speed *= 1.6;
    if (this.active(a, 'transcendence')) speed *= 2;
    if (input.alt && h.alt.id === 'barrier') speed *= .7;
    if (input.alt && h.alt.id === 'scope') speed *= .45;
    if (this.active(a, 'blossom') || this.active(a, 'breather')) speed *= .5;
    const moving = norm(add(mul(direction(a.yaw), input.moveZ), mul(direction(a.yaw + Math.PI / 2), input.moveX)));
    const charging = this.active(a, 'charge');
    if (charging) { a.vel.x = direction(a.yaw).x * 18; a.vel.z = direction(a.yaw).z * 18; }
    // Air control is weaker than ground control: a jump commits you to most of its direction.
    else if (!this.active(a, 'knockback')) { const grip = Math.min(1, dt * (a.grounded ? 18 : 5)); a.vel.x += ((stunned ? 0 : moving.x * speed) - a.vel.x) * grip; a.vel.z += ((stunned ? 0 : moving.z * speed) - a.vel.z) * grip; }
    if (this.active(a, 'barrage')) { a.vel = v(); return; }
    if (input.jump && !a.lastInput.jump && !stunned) {
      if (a.grounded) { a.vel.y = 8; a.grounded = false; a.status.doubleJump = 0; }
      else if (a.heroId === 'ronin' && !a.status.doubleJump) { a.vel.y = 8; a.status.doubleJump = 1; }
    }
    if (input.jump && !a.grounded && ['ronin', 'tempo'].includes(a.heroId)) {
      const beside = this.solids().some(b => a.pos.y < b.h && Math.abs(a.pos.x - b.x) < b.w / 2 + .9 && Math.abs(a.pos.z - b.z) < b.d / 2 + .9);
      if (beside) { a.vel.y = a.heroId === 'ronin' ? 5 : 1; if (a.heroId === 'tempo') { a.vel.x *= 1.03; a.vel.z *= 1.03; } }
    }
    const flying = this.active(a, 'valkyrie');
    if (flying) a.vel.y = input.jump ? 7 : input.crouch ? -7 : 0;
    else {
      a.vel.y -= 22 * dt;
      if (a.heroId === 'kestrel' && input.alt && (a.status.fuel ?? 100) > 0) { a.vel.y = Math.min(3, a.vel.y + 30 * dt); a.status.fuel -= 28 * dt; }
      if (a.heroId === 'solace' && input.jump && a.vel.y < -2) a.vel.y = -2;
    }
    if (a.grounded) a.status.fuel = Math.min(100, (a.status.fuel ?? 0) + dt * 40);
    kit?.move?.(this, a, input, dt);
    const old = { ...a.pos }, vertical = a.pos.y + a.vel.y * dt;
    a.pos.y = vertical;
    // Swept substeps avoid dashes/charge tunneling through thin walls.
    const segments = Math.max(1, Math.ceil(Math.hypot(a.vel.x, a.vel.z) * dt / .2));
    let wall = false;
    for (let i = 0; i < segments; i++) {
      const nx = { ...a.pos, x: a.pos.x + a.vel.x * dt / segments }; nx.y = Math.max(nx.y, this.groundAt(nx));
      if (!this.collides(nx, a)) a.pos = nx; else wall = true;
      const nz = { ...a.pos, z: a.pos.z + a.vel.z * dt / segments }; nz.y = Math.max(nz.y, this.groundAt(nz));
      if (!this.collides(nz, a)) a.pos = nz; else wall = true;
    }
    let ground = this.groundAt(a.pos);
    for (const b of this.solids()) if (Math.abs(a.pos.x - b.x) < b.w / 2 + h.radius * .6 && Math.abs(a.pos.z - b.z) < b.d / 2 + h.radius * .6) {
      const top = b.y + b.h / 2;
      if (old.y >= top - .15 && a.pos.y <= top && a.vel.y <= 0) ground = Math.max(ground, top);
      if (old.y + h.height < b.y - b.h / 2 && a.pos.y + h.height >= b.y - b.h / 2) { a.pos.y = b.y - b.h / 2 - h.height; a.vel.y = 0; }
    }
    if (a.pos.y <= ground) {
      if (!a.grounded && this.active(a, 'leap')) { this.area(a, add(a.pos, v(0, 1, 0)), 5, 50, 0, 'landing'); a.status.leap = 0; }
      a.pos.y = ground; a.vel.y = 0; a.grounded = true;
    } else a.grounded = false;
    a.pos.x = clamp(a.pos.x, -this.map.width / 2 + h.radius, this.map.width / 2 - h.radius); a.pos.z = clamp(a.pos.z, -this.map.depth / 2 + h.radius, this.map.depth / 2 - h.radius);
    a.pos.y = Math.min(30, a.pos.y);
    // Charge pins the first enemy hit and carries them; the pin ends in a 300-damage slam at a wall or when the charge expires.
    const pinned = a.status.pinned ? this.state.actors[a.status.pinned - 1] : undefined;
    if (pinned && (!charging || wall || !pinned.alive)) {
      if (pinned.alive) { this.damage(pinned, 300, a, 'charge'); pinned.status.stunned = this.time + .5; pinned.vel = v(); this.event('explosion', this.center(pinned), { actor: a.id, team: a.team, value: 1.5, kind: 'pin' }); }
      a.status.pinned = 0; a.status.charge = 0;
    } else if (charging) {
      if (wall) a.status.charge = 0;
      const ahead = direction(a.yaw);
      for (const p of this.state.actors) {
        if (!p.alive || p.team === a.team || dist(a.pos, p.pos) > 1.8 || p === pinned || this.active(p, 'chargeHit')) continue;
        if (!a.status.pinned && !this.active(p, 'unstoppable')) { a.status.pinned = this.state.actors.indexOf(p) + 1; p.status.stunned = this.time + 3; continue; }
        // Others in the path are knocked aside.
        const side = dot(sub(p.pos, a.pos), direction(a.yaw + Math.PI / 2)) >= 0 ? 1 : -1;
        this.damage(p, 50, a, 'charge'); this.push(p, mul(direction(a.yaw + side * Math.PI / 2), 10), 4); p.status.chargeHit = this.time + 1;
      }
      const carried = a.status.pinned ? this.state.actors[a.status.pinned - 1] : undefined;
      if (carried?.alive) { this.moveTo(carried, add(a.pos, v(ahead.x * 1.3, 0, ahead.z * 1.3))); carried.vel = { ...a.vel }; carried.status.knockback = this.time + .1; if (flatDist(carried.pos, a.pos) < .9) { a.status.charge = 0; } }
    }
    if (this.state.match.phase === 'prepare' && this.state.match.mode !== 'ffa' && flatDist(a.pos, this.state.match.spawns[a.team]) > 7) { const d = norm(sub(a.pos, this.state.match.spawns[a.team])); a.pos = add(this.state.match.spawns[a.team], mul(d, 7)); }
  }
  private passive(a: Actor, input: Input, dt: number) {
    if (a.baseHero && a.status.duplicate && !this.active(a, 'duplicate')) this.revertForm(a);
    const h = this.hero(a);
    a.beamTarget = null;
    if (a.status.bloom && this.time - (a.status.fired ?? 0) > .12) a.status.bloom = Math.max(0, a.status.bloom - dt * .09);
    if (!this.active(a, 'ultActive')) a.ult = Math.min(100, a.ult + dt * 5 * 100 * this.ultRate(a) / h.ultCost);
    // Damage over time and freeze build-up shared by several kits.
    if (this.active(a, 'burn')) this.damage(a, 20 * dt, this.state.actors[a.status.burnOwner], 'burn');
    if (a.status.chill && !this.active(a, 'chilled')) a.status.chill = Math.max(0, a.status.chill - dt * .6);
    if (this.active(a, 'chilled')) { a.status.slow = this.time + .1; a.status.slowAmount = Math.max(a.status.slowAmount && this.active(a, 'slow') ? a.status.slowAmount : 0, .2 + .3 * a.status.chill); }
    if (this.active(a, 'regen')) this.heal(a, (a.status.regenRate ?? 0) * dt, this.state.actors[a.status.regenOwner]);
    if (h.shields && this.time - a.lastDamage > 3 && !this.active(a, 'antiheal')) { const recovery = Math.min(30 * dt, h.shields - a.shieldHp); a.shieldHp += recovery; a.hp += recovery; }
    if (a.heroId === 'solace' && this.time - a.lastDamage > 1) this.heal(a, 20 * dt);
    if (this.state.match.mode !== 'ffa' && !(this.horde && a.team === 1) && flatDist(a.pos, this.state.match.spawns[a.team]) < 5.5) this.heal(a, 300 * dt);
    if (a.heroId === 'prism') a.ammo = Math.min(100, a.ammo + 3 * dt);
    if (a.heroId === 'grav') a.energy = Math.max(0, a.energy - 1.6 * dt);
    if (this.active(a, 'breather')) this.heal(a, 150 * dt);
    if (this.active(a, 'soundbarrier')) a.overhealth = Math.max(0, a.overhealth - 125 * dt);
    if (!this.active(a, 'overload') && a.status.overloadHealth) { a.overhealth = Math.max(0, a.overhealth - a.status.overloadHealth); a.status.overloadHealth = 0; }
    if (!this.active(a, 'rage') && a.hp > h.health) a.hp = h.health;
    if (a.heroId === 'blink' && a.charges < 3) { a.chargeTimer += dt; if (a.chargeTimer >= 3) { a.charges++; a.chargeTimer -= 3; } } else a.chargeTimer = 0;
    if (a.heroId === 'vesper') a.status.scopeCharge = input.alt ? Math.min(1, (a.status.scopeCharge ?? 0) + dt) : 0;
    if (a.heroId === 'bulwark') {
      const existing = this.state.barriers.find(b => b.owner === a.id && b.attached);
      if (input.alt && !this.active(a, 'shieldBroken') && !this.active(a, 'charge') && a.barrier > 0 && !this.incapacitated(a) && !this.active(a, 'hacked')) {
        const pos = add(add(a.pos, v(0, 1.5, 0)), mul(direction(a.yaw), 1.1));
        if (existing) { existing.life = .1; existing.pos = pos; existing.yaw = a.yaw; existing.hp = a.barrier; }
        else this.state.barriers.push({ id: ++this.sequence, owner: a.id, team: a.team, pos, yaw: a.yaw, hp: a.barrier, maxHp: 1600, width: 6, height: 3.5, radius: 0, life: .1, attached: true });
      } else if (this.time - (a.status.barrierHit ?? -3) > 2) a.barrier = Math.min(1600, a.barrier + 250 * dt);
    }
    this.kit(a)?.passive?.(this, a, input, dt);
    if (this.incapacitated(a)) return;
    if (a.heroId === 'tempo') {
      const amped = this.active(a, 'amp');
      for (const p of this.state.actors) if (p.alive && p.team === a.team && dist(a.pos, p.pos) < 12 && this.lineOfSight(this.eye(a), this.center(p))) {
        if (a.status.speedAura) p.status[amped ? 'speedAmp' : 'speed'] = this.time + .15;
        else this.heal(p, dt * (amped ? 52 : 16) * (p.id === a.id ? .75 : 1), a);
      }
    }
    if (a.heroId === 'zenith' && a.target) { const target = this.state.actors.find(p => p.id === a.target); if (target?.alive && dist(a.pos, target.pos) < 40 && this.lineOfSight(this.eye(a), this.center(target))) { this.heal(target, 30 * dt, a); target.status.harmony = this.time + .15; } else a.target = null; }
    if (input.alt && a.heroId === 'solace' && !a.status.sidearm) { const target = this.aimTarget(a, true, 15, false, .6); if (target) { target.status.boosted = this.time + .15; a.beamTarget = target.id; if (this.state.tick % 6 === 0) this.event('beam', this.eye(a), { end: this.center(target), actor: a.id, kind: 'boost', team: a.team }); } }
    if (input.alt && a.heroId === 'prism') { const t = this.aimTarget(a, false, 20, false, .95); if (t && !this.barrierHit(this.eye(a), norm(sub(this.center(t), this.eye(a))), dist(this.eye(a), this.center(t)), a.team)) { this.damage(t, 50 * dt, a, 'drain'); this.heal(a, 20 * dt); a.ammo = Math.min(100, a.ammo + dt * 15); a.beamTarget = t.id; if (this.state.tick % 6 === 0) this.event('beam', this.eye(a), { end: this.center(t), actor: a.id, kind: 'drain', team: a.team }); } }
    if (this.active(a, 'blossom')) for (const p of this.state.actors) if (p.alive && p.team !== a.team && dist(a.pos, p.pos) < 8 && this.lineOfSight(this.eye(a), this.center(p))) this.damage(p, 170 * dt, a, 'blossom');
    if (this.active(a, 'transcendence')) for (const p of this.state.actors) if (p.alive && p.team === a.team && dist(a.pos, p.pos) < 10 && this.lineOfSight(this.eye(a), this.center(p))) this.heal(p, 300 * dt, a);
    if (this.active(a, 'coalescence') && a.fireTimer <= 0) { this.shot(a, 7, 30, 0, 14, 1, true); this.heal(a, 5); a.fireTimer = .1; }
    if (this.active(a, 'barrage') && a.fireTimer <= 0) { this.projectile(a, 'barrage', 40, 35, 2, 0, .3); a.fireTimer = .06; }
    if (this.active(a, 'wholehog') && a.fireTimer <= 0) { for (let i = 0; i < 6; i++) this.shot(a, 7, 22, .3); const t = this.aimTarget(a, false, 18, false, .8); if (t) { t.vel = add(mul(direction(a.yaw), 6), v(0, 1, 0)); t.status.knockback = this.time + .2; } a.fireTimer = .08; }
  }
  // Outward normal of the surface at a projectile impact point, for bouncing projectiles.
  surfaceNormal(pos: V3): V3 {
    if (pos.y <= .15) return v(0, 1, 0);
    let best = v(0, 1, 0), gap = Infinity;
    for (const b of this.solids()) {
      const faces: [number, V3][] = [[Math.abs(pos.x - (b.x - b.w / 2)), v(-1, 0, 0)], [Math.abs(pos.x - (b.x + b.w / 2)), v(1, 0, 0)], [Math.abs(pos.z - (b.z - b.d / 2)), v(0, 0, -1)], [Math.abs(pos.z - (b.z + b.d / 2)), v(0, 0, 1)], [Math.abs(pos.y - (b.y + b.h / 2)), v(0, 1, 0)], [Math.abs(pos.y - (b.y - b.h / 2)), v(0, -1, 0)]];
      if (Math.abs(pos.x - b.x) > b.w / 2 + .3 || Math.abs(pos.z - b.z) > b.d / 2 + .3 || Math.abs(pos.y - b.y) > b.h / 2 + .3) continue;
      for (const [g, n] of faces) if (g < gap) { gap = g; best = n; }
    }
    return best;
  }
  private updateProjectiles(dt: number) {
    for (const p of this.state.projectiles) {
      const owner = this.state.actors.find(a => a.id === p.owner); if (!owner) { p.life = 0; continue; }
      p.life -= dt;
      const kind = PROJECTILES[p.kind];
      if (kind?.tick) { kind.tick(this, p, owner, dt); if (p.life <= -1) continue; }
      if (p.kind === 'healorb' || p.kind === 'damageorb') {
        for (const a of this.state.actors) if (a.alive && dist(this.center(a), p.pos) < 5 && this.lineOfSight(p.pos, this.center(a))) { if (a.team === p.team && p.heal) this.heal(a, p.heal * dt, owner); else if (a.team !== p.team && p.damage) this.damage(a, p.damage * dt, owner, p.kind); }
      }
      if (p.kind.startsWith('stuck:')) { const target = this.state.actors.find(a => a.id === p.kind.slice(6)); if (target?.alive) p.pos = this.center(target); if (p.life <= 0) this.area(owner, p.pos, p.splash, p.damage, 0, 'pulsebomb'); continue; }
      if (p.target && kind?.impact) { const target = this.state.actors.find(a => a.id === p.target); if (target?.alive) p.pos = add(target.pos, v(0, this.hero(target).height * .55, 0)); if (p.life <= 0 && kind.impact(this, p, owner, null, false)) p.life = -1; continue; }
      p.vel.y -= p.gravity * dt;
      const travel = len(p.vel) * dt, dir = norm(p.vel);
      if (travel < 1e-6) { if (p.life <= 0 && kind?.impact && kind.impact(this, p, owner, null, false)) p.life = -1; continue; }
      let nearest = kind?.phase ? travel : this.wallDistance(p.pos, dir, travel), hit: Actor | null = null, headshot = false;
      for (const a of this.state.actors) {
        if (kind?.ghost) break;
        if (!a.alive || a.id === p.owner || a.team === p.team && !kind?.hitAllies || p.hits?.includes(a.id)) continue;
        const t = raySphere(p.pos, dir, this.center(a), this.hero(a).radius + p.radius + .15);
        if (t !== null && t <= nearest) { nearest = t; hit = a; headshot = false; }
        if (!p.splash && (['ronin', 'zenith', 'forge', 'tempo', 'blaster'].includes(p.kind) || kind?.headshot)) { const head = raySphere(p.pos, dir, add(a.pos, v(0, this.hero(a).height * .9, 0)), .27 + p.radius); if (head !== null && head <= nearest) { nearest = head; hit = a; headshot = true; } }
      }
      const deployable = kind?.ghost ? null : this.fieldHit(p.pos, dir, nearest, p.team); if (deployable) { nearest = deployable.distance; hit = null; headshot = false; }
      const barrier = this.barrierHit(p.pos, dir, nearest, p.team);
      if (barrier && !['firestrike', 'healorb', 'damageorb'].includes(p.kind) && !kind?.passBarriers) { this.hurtBarrier(barrier.b, p.damage); p.pos = add(p.pos, mul(dir, barrier.distance)); this.event('shieldHit', p.pos, { actor: owner.id }); if (kind?.impact) kind.impact(this, p, owner, null, false); p.life = -1; continue; }
      if (!p.data && this.amplified(p.pos, dir, nearest, p.team) > 1) { p.damage *= 2; p.heal *= 2; p.data = 1; }
      const absorber = this.state.actors.find(a => a.alive && a.team !== p.team && this.kit(a)?.absorbs?.(this, a, p, nearest));
      if (absorber) { p.life = -1; continue; }
      p.pos = add(p.pos, mul(dir, Math.max(0, nearest - (nearest < travel && !hit ? .025 : 0))));
      if (hit && this.active(hit, 'deflect') && dot(direction(hit.yaw), mul(dir, -1)) > 0) { p.vel = mul(p.vel, -1); p.owner = hit.id; p.team = hit.team; p.pos = add(p.pos, mul(norm(p.vel), 1)); continue; }
      const surface = !hit && !deployable && (nearest < travel - .0001 || p.pos.y <= .1);
      if (deployable && kind?.impact) this.hurtField(deployable.f, p.damage, owner);
      if (surface && (p.bounces ?? 0) > 0 && p.life > 0) {
        const n = this.surfaceNormal(p.pos), along = dot(p.vel, n); p.vel = mul(sub(p.vel, mul(n, 2 * along)), .62); p.pos = add(p.pos, mul(n, .06)); p.bounces!--; if (p.pos.y < .12) p.pos.y = .12; continue;
      }
      const impact = hit !== null || !!deployable || surface;
      if (kind?.impact) { if ((impact || p.life <= 0) && kind.impact(this, p, owner, hit, headshot)) p.life = -1; continue; }
      if (p.kind === 'pulsebomb' && impact) { if (hit) p.kind = `stuck:${hit.id}`; p.vel = v(); p.gravity = 0; p.pos.y = Math.max(.15, p.pos.y); if (hit) continue; }
      if (p.kind === 'healorb' || p.kind === 'damageorb') { if (impact) { p.vel.x *= -1; p.vel.z *= -1; p.pos = add(p.pos, mul(norm(p.vel), .4)); } continue; }
      if (impact && p.kind !== 'pulsebomb' || p.life <= 0) {
        if (p.kind === 'gravity') this.field(owner, 'gravity', p.pos, 6, 4, 8);
        else if (p.kind === 'biotic') {
          this.area(owner, p.pos, 4, 60, 100, 'biotic');
          for (const a of this.state.actors) if (a.alive && dist(this.center(a), p.pos) < 4 && this.lineOfSight(p.pos, this.center(a))) a.status[a.team === p.team ? 'healboost' : 'antiheal'] = this.time + 4;
        } else if (p.kind === 'concuss') { this.area(owner, p.pos, 5, 0, 0, 'concuss', 18); if (dist(owner.pos, p.pos) < 5) { owner.vel = add(mul(norm(sub(this.center(owner), p.pos)), 15), v(0, 5, 0)); owner.status.knockback = this.time + .5; } }
        else if (p.splash) this.area(owner, p.pos, p.splash, p.damage, p.heal, p.kind, 0, hit?.id);
        else if (hit) {
          this.damage(hit, p.damage * (headshot ? 2 : 1), owner, p.kind, headshot);
          if (p.kind === 'sleep') { hit.status.sleep = this.time + 5; hit.status.sleepStart = this.time; }
        } else if (deployable) this.hurtField(deployable.f, p.damage, owner);
        else { const wall = this.wallHit(sub(p.pos, mul(dir, .1)), dir, .5); if (wall) this.hurtWall(wall.wall, p.damage); }
        if (p.kind === 'firestrike' && hit) { p.pos = add(p.pos, mul(dir, 1.8)); } else p.life = -1;
      }
    }
    this.state.projectiles = this.state.projectiles.filter(p => p.life > 0);
  }
  private updateFields(dt: number) {
    for (const f of this.state.fields) {
      f.life -= dt; const owner = this.state.actors.find(a => a.id === f.owner); if (!owner) { f.life = 0; continue; }
      if (f.hp !== undefined && f.hp <= 0) { f.life = 0; continue; }
      const kind = FIELDS[f.kind]; if (kind?.tick) { kind.tick(this, f, owner, dt); continue; }
      if (f.kind === 'turret') {
        // About 3.3 shots a second (12 damage each, ~40 DPS).
        if (this.state.tick % 18 === 0) {
          const t = this.state.actors.filter(a => a.alive && a.team !== f.team && dist(a.pos, f.pos) < f.radius && this.lineOfSight(add(f.pos, v(0, 1, 0)), this.center(a))).sort((a, b) => dist(a.pos, f.pos) - dist(b.pos, f.pos))[0];
          if (t) { const from = add(f.pos, v(0, 1, 0)), barrier = this.barrierHit(from, norm(sub(this.center(t), from)), dist(from, this.center(t)), f.team); if (barrier) this.hurtBarrier(barrier.b, f.strength); else this.damage(t, f.strength, owner, 'turret'); this.event('shot', from, { actor: owner.id, end: this.center(t), team: f.team, kind: 'turret' }); }
        }
        continue;
      }
      for (const a of this.state.actors) if (a.alive && dist(a.pos, f.pos) < f.radius && this.lineOfSight(add(f.pos, v(0, .5, 0)), this.center(a))) {
        if (f.kind === 'station' && a.team === f.team) this.heal(a, f.strength * dt, owner);
        if (a.team === f.team) continue;
        if (f.kind === 'molten') this.damage(a, f.strength * dt, owner, 'molten');
        if (f.kind === 'gravity') { this.moveTo(a, add(a.pos, mul(norm(sub(f.pos, a.pos)), Math.min(dist(f.pos, a.pos), 9 * dt)))); this.damage(a, f.strength * dt, owner, 'gravity'); }
        if (f.kind === 'venom') { a.status.poison = this.time + 5; a.status.poisonOwner = this.state.actors.indexOf(owner); f.life = 0; this.event('explosion', f.pos, { actor: owner.id, value: 3, kind: 'venom' }); }
      }
    }
    this.state.fields = this.state.fields.filter(f => f.life > 0);
  }
  // Lower is a better target: close, wounded, and squishy supports first.
  // Co-op defenders also weigh how close an attacker is to the gate.
  private threatScore(a: Actor, p: Actor) { const h = this.hero(p); return dist(a.pos, p.pos) * .6 + p.hp / h.health * 14 - (h.role === 'support' ? 4 : h.role === 'tank' ? -3 : 0) - (this.active(p, 'revealed') ? 2 : 0) + (this.horde && a.team === 0 ? flatDist(p.pos, this.state.match.objective) * .5 : 0); }
  // A nearby spot out of a telegraphed blast (self-destruct line of sight, tires, area denial), or null when safe.
  private escapeRoute(a: Actor): V3 | null {
    for (const f of this.state.fields) {
      if (f.team === a.team) continue;
      const blast = f.kind === 'selfdestruct', radius = blast ? f.radius + 1 : f.kind === 'tire' ? 7 : ['blizzard', 'molten', 'gravity', 'flux'].includes(f.kind) ? f.radius + 1 : 0;
      if (!radius || dist(a.pos, f.pos) > radius) continue;
      const source = add(f.pos, v(0, 1.2, 0));
      if (blast && !this.lineOfSight(source, this.center(a))) continue;
      if (blast) for (const r of [4, 8, 12]) for (let i = 0; i < 12; i++) {
        const c = add(a.pos, v(Math.cos(i / 12 * Math.PI * 2) * r, 0, Math.sin(i / 12 * Math.PI * 2) * r));
        if (this.nav.walkable(c) && !this.lineOfSight(source, add(c, v(0, 1.2, 0)))) return c;
      }
      const away = norm(v(a.pos.x - f.pos.x, 0, a.pos.z - f.pos.z));
      return add(a.pos, mul(len(away) ? away : v(1, 0, 0), 10));
    }
    return null;
  }
  // Nearest ready health pack or healing ally while retreating.
  private healingSpot(a: Actor): V3 | null {
    let best: V3 | null = null, d = 32;
    this.map.packs.forEach((p, i) => { if (this.state.packs[i] <= 0 && dist(p.pos, a.pos) < d) { d = dist(p.pos, a.pos); best = p.pos; } });
    for (const p of this.state.actors) if (p.alive && p.team === a.team && p.id !== a.id && (['solace', 'prism', 'oracle', 'tempo', 'zenith'].includes(p.heroId) || this.kit(p)?.healer) && dist(p.pos, a.pos) < d) { d = dist(p.pos, a.pos); best = p.pos; }
    return best ? { ...best } : null;
  }
  // True when this bot is well ahead of its living teammates on the way to a contested objective (avoids trickling in).
  private outrunningTeam(a: Actor) {
    const m = this.state.match, mine = flatDist(a.pos, m.objective);
    if (m.phase !== 'playing' || m.mode === 'ctf' || m.mode === 'ffa' || m.mode === 'horde' || mine < 10 || m.overtimeActive || m.mode !== 'control' && m.remaining < 25) return false;
    const others = this.state.actors.filter(p => p.alive && p.team === a.team && p.id !== a.id).map(p => flatDist(p.pos, m.objective)).sort((x, y) => x - y);
    if (others.length < 2) return false;
    const median = others[Math.floor(others.length / 2)], enemiesAhead = this.state.actors.some(p => p.alive && p.team !== a.team && flatDist(p.pos, m.objective) < mine + 4);
    return enemiesAhead && median - mine > 10;
  }
  // Hold short of a defended objective until enough teammates arrive, unless time is running out.
  private regroupPoint(a: Actor, brain: { regroupUntil: number }): V3 | null {
    const m = this.state.match, objective = m.objective;
    if (m.phase !== 'playing' || m.mode === 'ctf' || m.mode === 'deathmatch' || m.mode === 'ffa' || m.mode === 'horde' || m.overtimeActive || m.mode !== 'control' && m.remaining < 25 || flatDist(a.pos, objective) < 24) { brain.regroupUntil = 0; return null; }
    const allies = this.state.actors.filter(p => p.alive && p.team === a.team && p.id !== a.id);
    const defenders = this.state.actors.filter(p => p.alive && p.team !== a.team && flatDist(p.pos, objective) < 18).length;
    if (allies.filter(p => flatDist(p.pos, objective) < 18).length >= 3 || defenders < 2 || allies.filter(p => dist(p.pos, a.pos) < 12).length >= Math.min(4, allies.length)) { brain.regroupUntil = 0; return null; }
    if (!brain.regroupUntil) brain.regroupUntil = this.time + 12;
    if (this.time > brain.regroupUntil) return null;
    const spawn = m.spawns[a.team], d = flatDist(spawn, objective);
    return add(spawn, mul(sub(objective, spawn), Math.max(0, (d - 26) / d)));
  }
  // Co-op defenders hold a line in front of the gate, spread across it, rather than standing on the gate itself.
  private hordeHold(a: Actor): V3 {
    const gate = this.state.match.objective, doors = this.map.doors ?? [this.map.spawns[1]], front = doors.reduce((s, d) => add(s, mul(d, 1 / doors.length)), v());
    const toward = norm(v(front.x - gate.x, 0, front.z - gate.z)), side = v(-toward.z, 0, toward.x), index = this.state.actors.filter(p => p.team === 0).indexOf(a);
    return add(add(gate, mul(toward, 13)), mul(side, (index - 1.5) * 4));
  }
  private botInput(a: Actor, dt: number): Input {
    const input = emptyInput(); input.yaw = a.yaw; input.pitch = a.pitch;
    if (this.state.match.mode === 'practice') return input;
    let brain = this.bots.get(a.id);
    if (!brain) { brain = { path: [], refresh: 0, think: 0, strafe: this.random() > .5 ? 1 : -1, retreat: false, regroupUntil: 0, mode: 'advance' }; this.bots.set(a.id, brain); }
    brain.refresh -= dt; brain.think -= dt;
    const h = this.hero(a), origin = this.eye(a);
    const visible = this.state.actors.filter(p => p.alive && p.id !== a.id && (this.state.match.mode === 'ffa' || flatDist(p.pos, this.state.match.spawns[p.team]) > 6) && !(p.team !== a.team && this.active(p, 'invisible') && dist(p.pos, a.pos) > 4) && this.lineOfSight(origin, this.center(p)));
    const enemies = visible.filter(p => p.team !== a.team).sort((p, q) => dist(a.pos, p.pos) - dist(a.pos, q.pos));
    const need = (p: Actor) => p.hp / this.hero(p).health - (this.active(p, 'callHeal') ? .35 : 0);
    const injured = visible.filter(p => p.team === a.team && p.hp < this.hero(p).health * .9).sort((p, q) => need(p) - need(q));
    const healing = ['solace', 'prism', 'oracle'].includes(a.heroId) || !!this.kit(a)?.healer;
    // Focus fire: within effective range, prefer wounded targets and supports over whoever is nearest.
    const reach = h.weapon.type === 'melee' ? 6 : h.weapon.range * 1.1;
    const focus = enemies.filter(p => dist(a.pos, p.pos) < reach).sort((p, q) => this.threatScore(a, p) - this.threatScore(a, q))[0] ?? enemies[0];
    const target = healing && injured[0] ? injured[0] : focus;
    let goal = this.state.match.mode === 'ctf' ? this.ctfGoal(a) : this.horde && a.team === 0 ? this.hordeHold(a) : { ...this.state.match.objective };
    const thinking = brain.think <= 0;
    if (target) {
      // Projectile heroes lead moving enemies by the shot's travel time; better bots lead more accurately.
      // In co-op the difficulty setting scales the waves; allied defenders always play at the standard level.
      const skill = this.horde && a.team === 0 ? 'standard' : this.options.difficulty;
      const lead = h.weapon.type === 'projectile' && target.team !== a.team ? (skill === 'veteran' ? 1 : skill === 'standard' ? .6 : 0) * dist(origin, this.center(target)) / (h.weapon.speed ?? 40) : 0;
      const d = dist(a.pos, target.pos), angles = aim(origin, add(this.center(target), v(target.vel.x * lead, 0, target.vel.z * lead)));
      const error = skill === 'casual' ? .1 : skill === 'veteran' ? .012 : .035;
      input.yaw = angles.yaw + Math.sin(this.time * 3 + a.id.length * 1.7 + a.team) * error;
      input.pitch = angles.pitch + Math.cos(this.time * 2.1 + a.id.length) * error;
      const range = h.weapon.type === 'melee' ? 4.3 : h.weapon.range * .9;
      input.fire = d < range && !(a.heroId === 'solace' && target.team !== a.team);
      if (a.heroId === 'prism' && target.team !== a.team) { input.alt = d < 20; input.fire = false; }
      if (h.weapon.type === 'melee' || h.weapon.range < 26 || target.team === a.team) goal = { ...target.pos };
      if (a.heroId === 'solace' && !injured.length) { const ally = visible.find(p => p.team === a.team); if (ally) { Object.assign(input, aim(origin, this.center(ally))); input.alt = true; goal = { ...ally.pos }; } }
      if (a.heroId === 'bulwark') input.alt = d > 5 && d < 25 && a.barrier > 100;
      if (a.heroId === 'vesper' || a.heroId === 'oracle') input.alt = d > 12;
      if (a.heroId === 'kestrel') { input.alt = !a.grounded; if (d < 35 && a.cooldowns[1] <= 0 && a.grounded) input.shift = true; }
      if (brain.think <= 0) {
        brain.think = .6 + this.random() * .7;
        const enemy = enemies[0], ed = enemy ? dist(a.pos, enemy.pos) : 100;
        if (a.heroId === 'blink') { input.shift = ed < 18 && a.charges > 1; input.ability = a.hp < 65; }
        if (a.heroId === 'bulwark') { input.ability = ed < 30; input.shift = ed > 8 && ed < 18 && a.hp > 200; }
        if (a.heroId === 'volt') { input.shift = ed > 9 && ed < 25; input.ability = ed < 10; }
        // Barriers go up when someone is actually under fire (that is what builds energy); grenades cover mid range.
        if (a.heroId === 'grav') {
          const shotAt = (p: Actor) => this.time - p.lastDamage < .4, ally = injured.find(p => p.id !== a.id && shotAt(p) && dist(p.pos, a.pos) < 25);
          input.shift = shotAt(a) && ed < 25; input.ability = !input.shift && !!ally; if (input.ability && ally) Object.assign(input, aim(origin, this.center(ally)));
          if (!input.ability && ed > 6 && ed < 22 && a.ammo >= 25 && target.team !== a.team) { input.alt = true; input.fire = false; }
        }
        if (a.heroId === 'goliath') { input.shift = ed < 18; input.ability = a.hp < 350; }
        if (a.heroId === 'ranger') { input.alt = ed < 30 && ed > 4; input.ability = a.hp < 150 || injured.length > 1; }
        if (a.heroId === 'wraith') { input.shift = a.hp < 90; input.ability = ed > 15 && ed < 25; }
        if (a.heroId === 'ronin') { input.shift = ed < 14 && ed > 4; input.ability = a.hp < 140 && ed < 20; }
        if (a.heroId === 'forge') { input.ability = !this.state.fields.some(f => f.kind === 'turret' && f.owner === a.id) && flatDist(a.pos, goal) < 20; input.shift = ed < 15; }
        if (a.heroId === 'tempo') { input.ability = injured.length >= 2; input.alt = ed < 5; }
        if (a.heroId === 'oracle') { input.shift = ed < 15 && target.team !== a.team; input.ability = ed < 20 || injured.length > 1; }
        if (a.heroId === 'zenith') { input.shift = !!injured[0]; if (input.shift) Object.assign(input, aim(origin, this.center(injured[0]))); else input.ability = ed < 30; }
        if (a.heroId === 'prism') { input.shift = a.hp < 70; input.ability = ed < 20 || injured.length > 0; }
        if (a.heroId === 'solace') { const dead = this.state.actors.find(p => !p.alive && p.team === a.team && dist(p.pos, a.pos) < 5); if (dead) { Object.assign(input, aim(origin, this.center(dead))); input.ability = true; } input.shift = target.team === a.team && d > 10; }
        if (a.heroId === 'vesper') input.ability = ed < 15;
        input.ultimate = a.ult >= 100 && (ed < 18 || injured.length > 1) && (h.ultimate.id !== 'nano' || target.team === a.team);
      }
      const preferred = h.weapon.type === 'melee' ? 2.6 : h.weapon.range < 26 ? 6 : healing ? 10 : 16;
      if (d < preferred && flatDist(a.pos, this.state.match.objective) < 9) { input.moveX = brain.strafe * .5; input.moveZ = target.team === a.team ? 0 : -.35; }
    }
    if (thinking && brain.think <= 0) brain.think = .6 + this.random() * .7;
    const kit = this.kit(a);
    if (kit?.bot) {
      const enemy = enemies[0];
      const ctx: BotContext = { target, enemies, injured, allies: visible.filter(p => p.team === a.team), dead: this.state.actors.filter(p => !p.alive && p.team === a.team), distance: target ? dist(a.pos, target.pos) : 100, enemyDistance: enemy ? dist(a.pos, enemy.pos) : 100, think: thinking, goal, setGoal: g => { goal = g; } };
      kit.bot(this, a, input, ctx);
    }
    const onPoint = this.state.match.mode !== 'ctf' && this.state.match.mode !== 'deathmatch' && flatDist(a.pos, this.state.match.objective) < 5.5;
    if (onPoint && (!target || h.weapon.range > 25)) goal = add(this.state.match.objective, v(brain.strafe * 2, 0, a.team ? -2 : 2));
    // Tactical overrides, in priority order: escape telegraphed danger, retreat to heal, regroup before pushing alone.
    let mode = 'advance';
    const danger = this.escapeRoute(a), maxHp = h.health;
    if (a.hp < maxHp * .35 && !this.active(a, 'ultActive') && !(this.horde && a.team === 1)) brain.retreat = true; else if (a.hp > maxHp * .75) brain.retreat = false;
    if (danger) { goal = danger; mode = 'escape'; }
    else if (brain.retreat) { const heal = this.healingSpot(a); if (heal) { goal = heal; mode = 'retreat'; } else brain.retreat = false; }
    else if (this.active(a, 'groupUp') && this.state.actors[a.status.groupWith]?.alive && flatDist(a.pos, this.state.actors[a.status.groupWith].pos) > 6) { goal = { ...this.state.actors[a.status.groupWith].pos }; mode = 'group'; }
    else { const staging = this.regroupPoint(a, brain); if (staging) { goal = staging; mode = 'regroup'; } else if (this.outrunningTeam(a)) { goal = { ...a.pos }; mode = 'hold'; } }
    if (mode !== brain.mode) { brain.mode = mode; brain.refresh = 0; }
    if (brain.refresh <= 0) { brain.path = this.nav.path(a.pos, goal, this.random); brain.refresh = .8 + this.random() * .6; }
    while (brain.path.length && flatDist(a.pos, brain.path[0]) < .8) brain.path.shift();
    const waypoint = brain.path[0];
    if (waypoint && (flatDist(a.pos, goal) > 3 || !target)) {
      const travel = norm(sub(waypoint, a.pos));
      if (!target) { input.yaw = Math.atan2(travel.x, -travel.z); input.pitch = 0; }
      input.moveZ = dot(travel, direction(input.yaw)); input.moveX = dot(travel, direction(input.yaw + Math.PI / 2));
      if (a.heroId === 'ranger' && !input.fire) input.shift = true;
    }
    if (a.ammo === 0 || !target && a.ammo > 0 && a.ammo < h.weapon.ammo * .5) input.reload = true;
    return input;
  }
  step(dt = 1 / 60, inputs = new Map<string, Input>()) {
    dt = clamp(dt, 0, .05); const s = this.state, m = s.match;
    s.tick++; m.time += dt;
    if (m.phase === 'finished') return;
    if (m.phase === 'roundEnd') {
      m.phaseTimer -= dt;
      if (m.phaseTimer <= 0) {
        m.round++; m.phase = 'prepare'; m.phaseTimer = 7; m.progress = [0, 0]; m.owner = -1; m.capturing = -1; m.capture = 0; m.winner = -1; m.overtimeActive = false; m.overtime = 3;
        if (m.mode === 'control' || m.mode === 'elimination') { this.setArena(m.round); m.remaining = 120; }
        else { m.attacker = (1 - m.attacker) as Team; m.score = [0, 0]; m.objectiveIndex = 0; m.payload = 0; m.checkpoint = 0; m.payloadIdle = 0; m.remaining = 240; m.objective = m.mode === 'escort' ? routePoint(this.map.route, 0) : { ...this.map.points[0] }; this.updateSpawns(); }
        s.projectiles = []; s.fields = []; s.barriers = []; s.walls = [];
        for (const a of s.actors) { a.ult = 0; this.spawn(a); }
      }
      return;
    }
    if (m.phase === 'prepare') { m.phaseTimer -= dt; if (m.phaseTimer <= 0) { m.phase = 'playing'; this.event('announce', m.objective, { text: m.mode === 'control' ? 'CAPTURE THE OBJECTIVE' : m.mode === 'escort' ? 'ESCORT THE PAYLOAD' : m.mode === 'deathmatch' ? 'ELIMINATE THE ENEMY' : m.mode === 'ctf' ? 'CAPTURE THE ENEMY FLAG' : m.mode === 'elimination' ? 'ROUND START' : m.mode === 'horde' ? 'DEFEND THE GATE' : 'ATTACK OBJECTIVE A' }); } }
    // Fairness: every bot decides from the same snapshot, and the update order alternates each tick,
    // so neither team always moves or fires first.
    const decided = new Map<string, Input>();
    for (const a of s.actors) if (a.alive && a.bot) decided.set(a.id, this.botInput(a, dt));
    for (const a of s.tick % 2 ? [...s.actors].reverse() : s.actors) {
      if (!a.alive) { a.respawn -= dt; if (a.respawn <= 0) this.spawn(a); continue; }
      const input = (a.bot ? decided.get(a.id) : inputs.get(a.id)) ?? { ...emptyInput(), yaw: a.yaw, pitch: a.pitch };
      if (![input.yaw, input.pitch, input.moveX, input.moveZ].every(Number.isFinite)) continue;
      input.moveX = clamp(input.moveX, -1, 1); input.moveZ = clamp(input.moveZ, -1, 1);
      a.yaw = input.yaw; a.pitch = clamp(input.pitch, -1.5, 1.5);
      if (this.active(a, 'emote') && (input.moveX || input.moveZ || input.fire || input.alt || input.jump || input.shift || input.ability || input.ultimate || input.melee)) a.status.emote = 0;
      // The epsilon keeps fixed-step timers from losing a tick to floating-point remainders (0.1 s must be exactly 6 ticks).
      a.cooldowns = a.cooldowns.map(c => Math.max(0, c - dt - 1e-9)); a.fireTimer = Math.max(0, a.fireTimer - dt - 1e-9); a.meleeTimer = Math.max(0, a.meleeTimer - dt - 1e-9);
      if (a.reload > 0) { a.reload -= dt; if (a.reload <= 0) { a.ammo = this.maxAmmo(a); this.kit(a)?.reloaded?.(this, a); } }
      if (input.weapon && a.heroId === 'solace') a.status.sidearm = input.weapon === 2 ? 1 : 0;
      this.movement(a, input, dt); this.passive(a, input, dt);
      if (this.active(a, 'poison')) this.damage(a, 15 * dt, s.actors[a.status.poisonOwner], 'venom');
      this.rewindTo = !a.bot && input.viewTime !== undefined ? clamp(input.viewTime, this.time - .25, this.time) : 0;
      if (m.phase === 'playing' && !this.incapacitated(a)) {
        if (input.reload) this.reload(a);
        if (input.shift && !a.lastInput.shift) this.ability(a, 1, input);
        if (input.ability && !a.lastInput.ability) this.ability(a, 2, input);
        if (input.ultimate && !a.lastInput.ultimate) this.ultimate(a);
        if (input.alt && (!a.lastInput.alt || ['particle', 'fan', 'scrap', 'forgeblast', 'volley'].includes(this.hero(a).alt.id) || this.kit(a)?.held?.includes(this.hero(a).alt.id))) this.ability(a, 0, input);
        if (input.melee && a.meleeTimer <= 0 && !['wraith', 'fade', 'transcendence', 'blossom', 'barrage', 'coalescence', 'wholehog', 'cryo'].some(status => this.active(a, status)) && !this.kit(a)?.busy?.some(status => this.active(a, status))) { this.meleeAttack(a, 30, 2.8); a.meleeTimer = 1; a.fireTimer = .5; }
        if (input.fire && !(input.alt && ['barrier', 'boost', 'drain'].includes(this.hero(a).alt.id))) this.primary(a, input);
      }
      a.lastInput = { ...input }; this.rewindTo = 0;
      if (s.tick % 3 === 0) { a.history.push({ time: this.time, pos: { ...a.pos }, hp: a.hp }); a.history = a.history.filter(p => p.time > this.time - 3.5); }
    }
    if (m.phase === 'playing') { this.updateProjectiles(dt); this.updateFields(dt); }
    for (const b of s.barriers) { b.life -= dt; if (b.vel) { const next = add(b.pos, mul(b.vel, dt)); if (this.lineOfSight(b.pos, next)) b.pos = next; else b.vel = undefined; } }
    s.barriers = s.barriers.filter(b => b.life > 0 && b.hp > 0);
    for (const w of s.walls) w.life -= dt;
    if (s.walls.length) s.walls = s.walls.filter(w => w.life > 0 && w.hp > 0);
    for (let i = 0; i < s.packs.length; i++) {
      s.packs[i] = Math.max(0, s.packs[i] - dt);
      if (s.packs[i] > 0) continue;
      const pack = this.map.packs[i];
      const a = s.actors.find(p => p.alive && p.hp < this.hero(p).health && dist(p.pos, pack.pos) < 1.3 && !this.active(p, 'antiheal'));
      if (a) { this.heal(a, pack.amount); s.packs[i] = pack.amount > 100 ? 15 : 10; this.event('heal', pack.pos, { actor: a.id, value: pack.amount }); }
    }
    this.horde?.step(dt);
    // The payload repairs attackers escorting it (10 health per second within its 5 m push radius).
    if (m.phase === 'playing' && (m.mode === 'escort' || m.mode === 'hybrid' && m.objectiveIndex > 0)) for (const a of s.actors) if (a.alive && a.team === m.attacker && a.pos.y < 4 && flatDist(a.pos, m.objective) < 5) this.heal(a, 10 * dt);
    const announcement = advanceObjective(s, this.map, dt); if (announcement) { this.event('announce', m.objective, { text: announcement, team: m.owner === -1 ? undefined : m.owner }); this.updateSpawns(); }
    if (m.competitive) this.competitiveRules();
    // Falling into a pit eliminates the hero; the last enemy to damage them gets the credit.
    for (const a of s.actors) if (a.alive && a.pos.y < -6) { const recent = Object.entries(a.contributors).filter(([, t]) => this.time - t < 6).sort((x, y) => y[1] - x[1])[0]; a.hp = 0; this.kill(a, s.actors.find(p => p.id === recent?.[0]), 'environment'); }
  }
  snapshot(): GameState {
    return { ...this.state, actors: this.state.actors.map(a => ({ ...a, history: [], contributors: {}, lastInput: emptyInput() })) };
  }
}
