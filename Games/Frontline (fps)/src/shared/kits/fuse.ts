import { FIELDS, KITS, PROJECTILES } from '../kit';
import { add, direction, dist, mul, norm, sub, v } from '../math';
import type { Simulation } from '../simulation';
import type { Actor, Field } from '../types';

// Explosives specialist. Two concussion-mine charges recharge independently (status.mines / mineTimer).
const tire = (sim: Simulation, a: Actor) => sim.state.fields.find(f => f.owner === a.id && f.kind === 'tire' && f.life > 0);
function frag(sim: Simulation, a: Actor, damage = 120) { const p = sim.projectile(a, 'frag', damage, 24, 2, 14); p.bounces = 2; p.life = 2.2; p.radius = .16; return p; }
function blowTire(sim: Simulation, f: Field, owner: Actor) {
  f.life = 0; const pos = add(f.pos, v(0, .6, 0));
  sim.area(owner, pos, 5.5, 600, 0, 'tire');
}
KITS.fuse = {
  busy: ['driving'],
  spawned(_sim, a) { a.status.mines = 2; a.status.mineTimer = 0; },
  speed(sim, a) { return sim.active(a, 'driving') ? 0 : 1; },
  primary(sim, a) {
    if (a.ammo <= 0) { sim.reload(a); return true; }
    frag(sim, a); a.ammo--; a.fireTimer = .65; a.status.fired = sim.time; return true;
  },
  passive(sim, a, input, dt) {
    if ((a.status.mines ?? 0) < 2) { a.status.mineTimer = (a.status.mineTimer ?? 0) + dt; if (a.status.mineTimer >= 8) { a.status.mines = (a.status.mines ?? 0) + 1; a.status.mineTimer = 0; } }
    // Secondary fire detonates the concussion mine, launching enemies and Fuse himself.
    if (input.alt && !a.lastInput.alt && !sim.incapacitated(a)) {
      const mine = sim.state.projectiles.find(p => p.owner === a.id && p.kind === 'cmine');
      if (mine) {
        mine.life = -1; sim.area(a, mine.pos, 4, 120, 0, 'cmine', 16);
        if (dist(sim.center(a), mine.pos) < 4.5) { a.vel = add(mul(norm(sub(sim.center(a), mine.pos)), 16), v(0, 7, 0)); a.grounded = false; a.status.knockback = sim.time + .6; }
      }
    }
    const t = tire(sim, a);
    if (t) {
      a.status.driving = sim.time + .1;
      if (input.fire && !a.lastInput.fire && sim.time - (t.timer ?? 0) > .4) blowTire(sim, t, a);
    }
  },
  ability(sim, a, id) {
    if (sim.active(a, 'driving')) return false;
    if (id === 'mine') {
      if ((a.status.mines ?? 0) <= 0) return false;
      sim.state.projectiles = sim.state.projectiles.filter(p => !(p.owner === a.id && p.kind === 'cmine'));
      const p = sim.projectile(a, 'cmine', 120, 16, 4, 12); p.life = 30; p.radius = .2; a.status.mines--;
      return true;
    }
    if (id === 'trap') {
      sim.state.fields = sim.state.fields.filter(f => !(f.owner === a.id && f.kind === 'trap'));
      const p = sim.projectile(a, 'trapthrow', 0, 10, 0, 14); p.radius = .2; return true;
    }
    return false;
  },
  ultimate(sim, a) {
    const d = direction(a.yaw), pos = add(a.pos, v(d.x * 1.5, 0, d.z * 1.5));
    const t = sim.field(a, 'tire', { ...pos, y: sim.groundAt(pos) }, 1.4, 10, 600, 100); t.yaw = a.yaw; t.timer = sim.time; t.vel = v(d.x * 12, 0, d.z * 12);
    a.status.driving = sim.time + .1; a.status.ultActive = sim.time + 10;
    return true;
  },
  // Total Mayhem: a ring of live grenades drops where Fuse is eliminated.
  died(sim, a) {
    for (let i = 0; i < 6; i++) {
      const p = sim.projectile(a, 'frag', 60, 4, 2, 14); p.pos = add(a.pos, v(0, 1, 0)); const angle = i / 6 * Math.PI * 2;
      p.vel = v(Math.cos(angle) * 3, 4, Math.sin(angle) * 3); p.life = .9 + i * .05; p.bounces = 3;
    }
  },
  hud(a) { return `● MINES ${a.status.mines ?? 0}/2`; },
  bot(sim, a, input, ctx) {
    const t = tire(sim, a), enemy = ctx.enemies[0];
    if (t) {
      const target = ctx.enemies.slice().sort((p, q) => dist(p.pos, t.pos) - dist(q.pos, t.pos))[0];
      if (target) { input.yaw = Math.atan2(target.pos.x - t.pos.x, -(target.pos.z - t.pos.z)); input.fire = dist(target.pos, t.pos) < 3 && !a.lastInput.fire; }
      else input.fire = t.life < 1 && !a.lastInput.fire;
      return;
    }
    if (enemy && ctx.target === enemy) input.pitch += .04 + Math.min(.25, ctx.distance * .006);
    const mine = sim.state.projectiles.find(p => p.owner === a.id && p.kind === 'cmine');
    if (mine && ctx.enemies.some(e => dist(e.pos, mine.pos) < 3.5) && !a.lastInput.alt) input.alt = true;
    if (!ctx.think) return;
    if (!mine && enemy && ctx.enemyDistance < 9) input.shift = true;
    if (!sim.state.fields.some(f => f.owner === a.id && f.kind === 'trap') && Math.hypot(a.pos.x - sim.state.match.objective.x, a.pos.z - sim.state.match.objective.z) < 10) input.ability = true;
    input.ultimate = a.ult >= 100 && !!enemy && ctx.enemyDistance < 30;
  },
};
PROJECTILES.frag = {
  impact(sim, p, owner, hit) { sim.area(owner, p.pos, p.splash, p.damage, 0, 'frag', 0, hit?.id); return true; },
};
// The concussion mine sticks where it lands until detonated.
PROJECTILES.cmine = { ghost: true, impact(_sim, p) { if (p.life <= 0) return true; p.vel = v(); p.gravity = 0; p.pos.y = Math.max(.12, p.pos.y); return false; } };
PROJECTILES.trapthrow = { ghost: true, impact(sim, p, owner) { const pos = { ...p.pos, y: sim.groundAt(p.pos) }; sim.field(owner, 'trap', pos, 1.2, 60, 80, 100); return true; } };
FIELDS.trap = {
  body: .15, size: .55,
  tick(sim, f, owner) {
    if (f.life > 59.5) return;
    const victim = sim.state.actors.find(p => p.alive && p.team !== f.team && Math.hypot(p.pos.x - f.pos.x, p.pos.z - f.pos.z) < f.radius && p.pos.y - f.pos.y < 1);
    if (!victim) return;
    sim.damage(victim, f.strength, owner, 'trap'); if (!sim.active(victim, 'unstoppable')) victim.status.rooted = sim.time + 2.5;
    victim.vel = v(); sim.event('explosion', f.pos, { actor: owner.id, team: owner.team, value: 1, kind: 'trap' }); f.life = 0;
  },
};
// The tire is steered by its owner's aim and can climb over low cover; it is destroyed if it takes 100 damage.
FIELDS.tire = {
  body: .55, size: .65,
  tick(sim, f, owner, dt) {
    if (f.life <= 0 || !owner.alive) { if (owner.alive) blowTire(sim, f, owner); f.life = 0; return; }
    const d = direction(owner.yaw); f.yaw = owner.yaw; f.vel = v(d.x * 12, 0, d.z * 12);
    const next = add(f.pos, mul(f.vel, dt)), lifted = add(next, v(0, .5, 0));
    if (sim.lineOfSight(add(f.pos, v(0, .5, 0)), lifted)) { f.pos = { ...next, y: sim.groundAt(next) }; }
    else if (sim.lineOfSight(add(f.pos, v(0, 2.6, 0)), add(next, v(0, 2.6, 0)))) { const top = sim.solids().filter(b => Math.abs(next.x - b.x) < b.w / 2 && Math.abs(next.z - b.z) < b.d / 2).reduce((h, b) => Math.max(h, b.y + b.h / 2), 0); f.pos = { ...next, y: top }; }
    for (const p of sim.state.actors) if (p.alive && p.team !== f.team && dist(sim.center(p), add(f.pos, v(0, .6, 0))) < 1.6 && f.life < 9.6) { blowTire(sim, f, owner); return; }
  },
};
