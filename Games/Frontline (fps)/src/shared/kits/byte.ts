import { FIELDS, KITS } from '../kit';
import { add, direction, dist, dot, mul, norm, sub, v } from '../math';
import type { Simulation } from '../simulation';
import type { Actor } from '../types';

// Mech tank with a pilot form. Defense Matrix drains a.energy (100 = 2 seconds of use).
function eject(sim: Simulation, a: Actor) {
  a.heroId = 'bytepilot'; const h = sim.hero(a);
  a.hp = h.health; a.shieldHp = 0; a.overhealth = 0; a.ammo = h.weapon.ammo; a.reload = 0; a.cooldowns = [0, 0, 0];
  for (const key of ['boosting', 'matrix', 'missiles', 'ultActive']) a.status[key] = 0;
  a.vel = add(a.vel, v(0, 9, 0)); a.grounded = false; a.status.invulnerable = sim.time + .4;
  sim.event('transform', a.pos, { actor: a.id, team: a.team, kind: 'eject' });
}
KITS.byte = {
  busy: ['matrix'],
  spawned(_sim, a) { a.energy = 100; },
  speed(sim, a, input) { return input.fire && !sim.active(a, 'boosting') ? .6 : 1; },
  passive(sim, a, input, dt) {
    const on = input.alt && a.energy > 0 && !sim.incapacitated(a) && !sim.active(a, 'hacked');
    if (on) { a.energy = Math.max(0, a.energy - 60 * dt); a.status.matrix = sim.time + .1; a.status.matrixUsed = sim.time; }
    else if (sim.time - (a.status.matrixUsed ?? -9) > 1) a.energy = Math.min(100, a.energy + 12.5 * dt);
    if ((a.status.missiles ?? 0) > 0 && sim.time >= (a.status.missileNext ?? 0) && !sim.incapacitated(a)) {
      const p = sim.projectile(a, 'missile', 6, 40, 1.5, 0, .14); p.pos = add(p.pos, v(0, -.3, 0));
      a.status.missiles--; a.status.missileNext = sim.time + 1 / 18;
    }
    if (sim.active(a, 'boosting')) for (const p of sim.state.actors) {
      if (!p.alive || p.team === a.team || dist(p.pos, a.pos) > 1.8 || sim.active(p, 'boostHit')) continue;
      sim.damage(p, 15, a, 'boosters'); sim.push(p, mul(direction(a.yaw), 9), 4); p.status.boostHit = sim.time + .6;
    }
  },
  move(sim, a) { if (sim.active(a, 'boosting')) { const d = direction(a.yaw, a.pitch); a.vel = mul(d, 12.5); if (a.grounded && d.y < 0) a.vel.y = 0; } },
  absorbs(sim, a, p) {
    if (!sim.active(a, 'matrix') || p.kind === 'dragon' || p.kind === 'blizzard') return false;
    const eye = sim.eye(a), offset = sub(p.pos, eye);
    if (dist(p.pos, eye) > 8 || dot(norm(offset), direction(a.yaw, a.pitch)) < .88) return false;
    sim.event('absorb', p.pos, { actor: a.id, team: a.team }); return true;
  },
  ability(sim, a, id) {
    if (id === 'boosters') { a.status.boosting = sim.time + 2; a.grounded = false; return true; }
    if (id === 'missiles') { a.status.missiles = 18; a.status.missileNext = sim.time; return true; }
    return false;
  },
  // Destroying the mech ejects the pilot instead of eliminating the hero.
  lethal(sim, a) { eject(sim, a); return true; },
  ultimate(sim, a) {
    const f = sim.field(a, 'selfdestruct', a.pos, 20, 3, 1000); f.yaw = a.yaw;
    eject(sim, a); a.vel = add(mul(direction(a.yaw), -6), v(0, 9, 0)); a.status.knockback = sim.time + .6; a.status.ultActive = 0;
    return true;
  },
  hud(a) { return `◈ MATRIX ${Math.round(a.energy)}%`; },
  bot(sim, a, input, ctx) {
    const threat = sim.state.projectiles.find(p => p.team !== a.team && dist(p.pos, a.pos) < 12 && dot(norm(sub(a.pos, p.pos)), norm(p.vel)) > .7);
    if (threat && a.energy > 20) { input.alt = true; input.fire = false; Object.assign(input, { yaw: Math.atan2(threat.pos.x - a.pos.x, -(threat.pos.z - a.pos.z)) }); }
    if (!ctx.think) return;
    if (ctx.enemyDistance > 8 && ctx.enemyDistance < 22 && ctx.target && ctx.target.team !== a.team) input.shift = true;
    if (ctx.enemyDistance < 20) input.ability = true;
    input.ultimate = a.ult >= 100 && ctx.enemies.filter(e => dist(e.pos, a.pos) < 12).length >= 2;
  },
};
KITS.bytepilot = {
  ultimate(sim, a) {
    a.heroId = 'byte'; const h = sim.hero(a);
    a.hp = h.health; a.ammo = -1; a.energy = 100; a.status.invulnerable = sim.time + 1; a.status.ultActive = 0;
    for (const p of sim.state.actors) if (p.alive && p.team !== a.team && dist(p.pos, a.pos) < 3.5) sim.damage(p, 250, a, 'callmech');
    sim.event('transform', a.pos, { actor: a.id, team: a.team, kind: 'callmech' });
    return true;
  },
  bot(_sim, a, input) { if (a.ult >= 100) input.ultimate = true; },
};
// The abandoned mech explodes on everyone in line of sight within 20 meters: 1000 damage out to 10 m, falling to 300 at the edge.
FIELDS.selfdestruct = {
  tick(sim, f, owner) {
    if (f.life > 0 || f.data) return; f.data = 1;
    const center = add(f.pos, v(0, 1.2, 0)); sim.event('explosion', center, { actor: owner.id, team: owner.team, value: f.radius, kind: 'selfdestruct' });
    for (const p of sim.state.actors) {
      if (!p.alive || p.team === owner.team || dist(sim.center(p), center) > f.radius || !sim.lineOfSight(center, sim.center(p))) continue;
      const barrier = sim.barrierHit(center, norm(sub(sim.center(p), center)), dist(sim.center(p), center), owner.team);
      if (barrier) { sim.hurtBarrier(barrier.b, f.strength); continue; }
      const d = dist(sim.center(p), center); sim.damage(p, d <= 10 ? f.strength : f.strength * (1 - .7 * (d - 10) / 10), owner, 'selfdestruct');
    }
  },
};
