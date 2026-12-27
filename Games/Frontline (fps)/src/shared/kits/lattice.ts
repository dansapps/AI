import { FIELDS, KITS, PROJECTILES } from '../kit';
import { add, direction, dist, mul, norm, sub, v } from '../math';
import type { Simulation } from '../simulation';
import type { Actor } from '../types';

// Hard-light architect. status.photon (0-3) is the beam's damage level; status.sentries holds turret charges.
const teleporters = (sim: Simulation, a: Actor) => sim.state.fields.filter(f => f.owner === a.id && (f.kind === 'tpentry' || f.kind === 'tpexit'));
KITS.lattice = {
  spawned(_sim, a) { a.status.sentries = 3; a.status.photon = 0; },
  primary(sim, a) {
    if (a.ammo <= 0) { sim.reload(a); return true; }
    const level = 1 + Math.floor(Math.min(2.99, a.status.photon ?? 0));
    const hit = sim.shot(a, 6 * level, 12, 0, 0, 1, true, false);
    if (hit.dealt > 0 || hit.barrier) a.status.photon = Math.min(3, (a.status.photon ?? 0) + .1 * (hit.barrier ? .5 : 1));
    a.status.beaming = sim.time + .25; a.ammo = Math.max(0, a.ammo - 1); a.fireTimer = .1; a.status.fired = sim.time; return true;
  },
  passive(sim, a, input, dt) {
    if (!sim.active(a, 'beaming')) a.status.photon = Math.max(0, (a.status.photon ?? 0) - dt * .5);
    if ((a.status.sentries ?? 0) < 3) { a.status.sentryTimer = (a.status.sentryTimer ?? 0) + dt; if (a.status.sentryTimer >= 10) { a.status.sentries = (a.status.sentries ?? 0) + 1; a.status.sentryTimer = 0; } }
    // Charged orb: hold secondary to charge, release to launch.
    const blocked = sim.incapacitated(a) || a.reload > 0 || a.ammo < 7;
    if (input.alt && !blocked) a.status.orbCharge = Math.min(1, (a.status.orbCharge ?? 0) + dt);
    else if (a.status.orbCharge && (!input.alt || blocked)) {
      const charge = a.status.orbCharge; a.status.orbCharge = 0;
      if (!blocked) { const p = sim.projectile(a, 'photonorb', 45 + 75 * charge, 15, 1.5 + charge); p.radius = .2 + .2 * charge; p.life = 3; a.ammo -= 7; a.fireTimer = .4; }
    }
  },
  ability(sim, a, id) {
    if (id === 'photonorb') return false;
    if (id === 'sentry') {
      if ((a.status.sentries ?? 0) <= 0) return false;
      const turrets = sim.state.fields.filter(f => f.owner === a.id && f.kind === 'sentry');
      if (turrets.length >= 6) turrets[0].life = 0;
      const pos = sim.pointAt(a, 25), f = sim.field(a, 'sentry', pos, 10, 1e4, 25, 30); f.timer = 0;
      a.status.sentries--; return true;
    }
    if (id === 'teleporter') {
      for (const f of teleporters(sim, a)) f.life = 0;
      const exit = sim.pointAt(a, 25); exit.y = sim.groundAt(exit);
      const d = direction(a.yaw), entry = add(a.pos, v(d.x * 1.5, 0, d.z * 1.5)); entry.y = sim.groundAt(entry);
      if (dist(entry, exit) < 3) return false;
      const e1 = sim.field(a, 'tpentry', entry, 1.1, 15, 0, 300), e2 = sim.field(a, 'tpexit', exit, 1.1, 15, 0, 300);
      e1.link = e2.id; e2.link = e1.id; return true;
    }
    return false;
  },
  ultimate(sim, a) {
    const d = direction(a.yaw), pos = add(a.pos, v(d.x * 2.5, 8, d.z * 2.5));
    sim.state.barriers.push({ id: sim.nextId(), owner: a.id, team: a.team, pos, yaw: a.yaw, hp: 5000, maxHp: 5000, width: 90, height: 16, radius: 0, life: 15, attached: false, kind: 'photon' });
    return true;
  },
  hud(a) { return `◆ BEAM ${'▮'.repeat(1 + Math.floor(Math.min(2.99, a.status.photon ?? 0)))} · TURRETS ${a.status.sentries ?? 0}`; },
  bot(sim, a, input, ctx) {
    const enemy = ctx.target && ctx.target.team !== a.team ? ctx.target : undefined;
    if (enemy && ctx.distance > 12 && ctx.distance < 30) { input.fire = false; input.alt = (a.status.orbCharge ?? 0) < .8; }
    if (!ctx.think) return;
    const objective = sim.state.match.objective;
    if ((a.status.sentries ?? 0) > 0 && Math.hypot(a.pos.x - objective.x, a.pos.z - objective.z) < 14 && ctx.enemyDistance > 6) { input.shift = true; input.pitch = -.35; }
    if (!teleporters(sim, a).length && sim.state.match.phase === 'prepare' && a.cooldowns[2] <= 0) { input.ability = true; input.pitch = -.08; }
    input.ultimate = a.ult >= 100 && ctx.enemyDistance < 25;
  },
};
PROJECTILES.photonorb = { passBarriers: false, impact(sim, p, owner, hit) { sim.area(owner, p.pos, p.splash, p.damage, 0, 'photonorb', 0, hit?.id); return true; } };
FIELDS.sentry = {
  body: .25, size: .35,
  tick(sim, f, owner) {
    if ((f.timer ?? 0) > sim.time) return;
    f.timer = sim.time + .1;
    const from = add(f.pos, v(0, .3, 0));
    const t = sim.state.actors.filter(p => p.alive && p.team !== f.team && !sim.active(p, 'invisible') && dist(p.pos, f.pos) < f.radius && sim.lineOfSight(from, sim.center(p))).sort((p, q) => dist(p.pos, f.pos) - dist(q.pos, f.pos))[0];
    if (!t) return;
    const barrier = sim.barrierHit(from, norm(sub(sim.center(t), from)), dist(from, sim.center(t)), f.team);
    if (barrier) sim.hurtBarrier(barrier.b, f.strength * .1);
    else { sim.damage(t, f.strength * .1, owner, 'sentry'); t.status.slow = sim.time + .3; t.status.slowAmount = Math.min(.6, (sim.active(t, 'slow') ? t.status.slowAmount ?? 0 : 0) + .05); }
    if (sim.state.tick % 3 === 0) sim.event('beam', from, { end: sim.center(t), actor: owner.id, team: f.team, kind: 'sentry' });
  },
};
// Allies (not enemies) stepping onto either pad travel to the linked pad.
const teleport = {
  body: .3, size: .9,
  tick(sim: Simulation, f: { pos: { x: number; y: number; z: number }; team: number; link?: number; radius: number }) {
    const other = sim.state.fields.find(x => x.id === f.link); if (!other) return;
    for (const a of sim.state.actors) if (a.alive && a.team === f.team && Math.hypot(a.pos.x - f.pos.x, a.pos.z - f.pos.z) < f.radius && Math.abs(a.pos.y - f.pos.y) < 1.2 && !sim.active(a, 'teleported')) {
      sim.event('blink', a.pos, { actor: a.id, team: a.team }); a.pos = { ...other.pos }; sim.moveTo(a, add(other.pos, mul(norm(sub(other.pos, f.pos)), 1.4))); a.status.teleported = sim.time + 1.2;
      sim.event('blink', a.pos, { actor: a.id, team: a.team });
    }
  },
};
FIELDS.tpentry = teleport;
FIELDS.tpexit = teleport;
