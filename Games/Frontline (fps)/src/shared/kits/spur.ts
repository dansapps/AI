import { FIELDS, KITS, PROJECTILES } from '../kit';
import { add, direction, dist, dot, mul, norm, sub, v } from '../math';
import type { Simulation } from '../simulation';
import type { Actor } from '../types';

// Lever-action rifle: hip fire is fast; aiming down sights (held secondary) deals more damage and headshots harder.
function ignite(sim: Simulation, target: Actor, owner: Actor) { target.status.burn = sim.time + 5; target.status.burnOwner = sim.state.actors.indexOf(owner); }
KITS.spur = {
  speed(_sim, _a, input) { return input.alt ? .7 : 1; },
  primary(sim, a, input) {
    if (a.ammo <= 0) { sim.reload(a); return true; }
    const aimed = input.alt;
    sim.shot(a, aimed ? 75 : 40, 60, aimed ? 0 : .03, 0, 2);
    a.ammo--; a.fireTimer = aimed ? .65 : .25; a.status.fired = sim.time; return true;
  },
  ability(sim, a, id) {
    if (id === 'coach') {
      const origin = sim.eye(a), aim = direction(a.yaw, a.pitch);
      for (let i = 0; i < 15; i++) sim.shot(a, 4, 12, .32, 0, 1);
      for (const p of sim.state.actors) if (p.alive && p.team !== a.team && dist(sim.center(p), origin) < 7 && dot(norm(sub(sim.center(p), origin)), aim) > .7) sim.push(p, mul(direction(a.yaw), 11), 4);
      a.vel = add(mul(direction(a.yaw), -12), v(0, 6, 0)); a.grounded = false; a.status.knockback = sim.time + .45;
      return true;
    }
    if (id === 'dynamite') { const p = sim.projectile(a, 'dynamite', 50, 20, 4, 12); p.bounces = 3; p.life = 1.4; p.radius = .2; return true; }
    return false;
  },
  ultimate(sim, a) {
    const d = direction(a.yaw), pos = add(a.pos, v(d.x * 2, 0, d.z * 2));
    const bob = sim.field(a, 'bob', { ...pos, y: sim.groundAt(pos) }, 30, 12, 13, 1200);
    bob.vel = v(d.x * 10, 0, d.z * 10); bob.yaw = a.yaw; bob.data = sim.time + 1.6;
    return true;
  },
  bot(_sim, a, input, ctx) {
    if (ctx.target && ctx.target.team !== a.team) input.alt = ctx.distance > 12;
    if (!ctx.think) return;
    if (ctx.enemyDistance < 5) input.shift = true;
    if (ctx.enemyDistance < 22 && ctx.enemyDistance > 6) input.ability = true;
    input.ultimate = a.ult >= 100 && ctx.enemyDistance < 25;
  },
};
PROJECTILES.dynamite = {
  impact(sim, p, owner, hit) {
    sim.area(owner, p.pos, p.splash, p.damage, 0, 'dynamite', 0, hit?.id);
    for (const t of sim.state.actors) if (t.alive && t.team !== owner.team && dist(sim.center(t), p.pos) < p.splash && sim.lineOfSight(p.pos, sim.center(t))) ignite(sim, t, owner);
    return true;
  },
};
// The robot partner charges forward knocking enemies up, then plants itself and fires at the nearest enemy.
FIELDS.bob = {
  body: 1.2, size: 1,
  tick(sim, f, owner, dt) {
    const charging = sim.time < (f.data ?? 0) && f.vel;
    if (charging && f.vel) {
      const next = add(f.pos, mul(f.vel, dt));
      if (sim.lineOfSight(add(f.pos, v(0, 1, 0)), add(next, v(0, 1, 0)))) f.pos = { ...next, y: sim.groundAt(next) }; else f.data = 0;
      for (const p of sim.state.actors) if (p.alive && p.team !== f.team && dist(p.pos, f.pos) < 2 && !sim.active(p, 'bobHit')) { p.status.bobHit = sim.time + 2; sim.damage(p, 50, owner, 'bob'); sim.push(p, mul(norm(f.vel), 3), 9, .8); if (!sim.active(p, 'unstoppable')) p.status.stunned = sim.time + .7; }
      return;
    }
    if ((f.timer ?? 0) > sim.time) return;
    const from = add(f.pos, v(0, 1.6, 0));
    const t = sim.state.actors.filter(p => p.alive && p.team !== f.team && dist(p.pos, f.pos) < f.radius && sim.lineOfSight(from, sim.center(p))).sort((p, q) => dist(p.pos, f.pos) - dist(q.pos, f.pos))[0];
    if (!t) return;
    f.yaw = Math.atan2(t.pos.x - f.pos.x, -(t.pos.z - f.pos.z)); f.timer = sim.time + .1;
    const barrier = sim.barrierHit(from, norm(sub(sim.center(t), from)), dist(from, sim.center(t)), f.team);
    if (barrier) sim.hurtBarrier(barrier.b, f.strength); else sim.damage(t, f.strength, owner, 'bob');
    if (sim.state.tick % 3 === 0) sim.event('shot', from, { actor: owner.id, end: sim.center(t), team: f.team, kind: 'bob' });
  },
};
