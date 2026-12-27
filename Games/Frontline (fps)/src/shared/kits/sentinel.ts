import { FIELDS, KITS, PROJECTILES } from '../kit';
import { add, direction, dist, mul, norm, sub, v } from '../math';
import type { Simulation } from '../simulation';
import type { Actor, Projectile } from '../types';

// Anchor tank: Fortify, a deployable barrier, Halt! pulls, and a damage-boosting Supercharger.
function implode(sim: Simulation, p: Projectile, owner: Actor) {
  sim.event('explosion', p.pos, { actor: owner.id, team: owner.team, value: 8, kind: 'halt' });
  for (const a of sim.state.actors) {
    if (!a.alive || a.team === owner.team || dist(sim.center(a), p.pos) > 8 || !sim.lineOfSight(p.pos, sim.center(a))) continue;
    const pull = sub(p.pos, sim.center(a)); sim.push(a, mul(norm(pull), Math.min(11, dist(p.pos, sim.center(a)) * 2.4)), 2, .45);
    a.status.slow = sim.time + .6; a.status.slowAmount = .5;
  }
  p.life = -1;
}
KITS.sentinel = {
  speed(_sim, _a, input) { return input.fire ? .5 : 1; },
  incoming(sim, target, amount) { return sim.active(target, 'fortify') ? amount * .5 : amount; },
  passive(sim, a, input) {
    // A second press of Halt! implodes the charge early.
    if (input.alt && !a.lastInput.alt) { const orb = sim.state.projectiles.find(p => p.owner === a.id && p.kind === 'halt' && p.life < 1.15); if (orb) implode(sim, orb, a); }
  },
  ability(sim, a, id) {
    if (id === 'halt') { const p = sim.projectile(a, 'halt', 0, 20); p.life = 1.25; p.radius = .4; return true; }
    if (id === 'fortify') { a.status.fortify = sim.time + 4; a.status.unstoppable = sim.time + 4; for (const key of ['stunned', 'sleep', 'frozen', 'rooted']) a.status[key] = 0; return true; }
    if (id === 'protect') { const p = sim.projectile(a, 'protector', 0, 22, 0, 14); p.data = a.yaw; return true; }
    return false;
  },
  ultimate(sim, a) {
    const pos = add(a.pos, mul(direction(a.yaw), 1.6)); pos.y = sim.groundAt(pos);
    sim.state.fields = sim.state.fields.filter(f => !(f.owner === a.id && f.kind === 'supercharger'));
    sim.field(a, 'supercharger', pos, 25, 15, 0, 400); a.status.ultActive = sim.time + 15;
    return true;
  },
  hud(a, time) { return (a.status.fortify ?? 0) > time ? '⬢ FORTIFIED' : ''; },
  bot(sim, a, input, ctx) {
    if (!ctx.think) return;
    const target = ctx.enemies[0];
    if (target && ctx.enemyDistance < 24 && ctx.enemies.filter(e => dist(e.pos, target.pos) < 6).length >= 2 && a.cooldowns[0] <= 0) input.alt = true;
    else if (sim.state.projectiles.some(p => p.owner === a.id && p.kind === 'halt' && target && dist(p.pos, target.pos) < 5)) input.alt = true;
    input.shift = a.hp < sim.hero(a).health * .5 || sim.incapacitated(a);
    input.ability = ctx.enemyDistance < 30 && !sim.state.barriers.some(b => b.owner === a.id);
  },
};
PROJECTILES.halt = { ghost: true, impact(sim, p, owner) { implode(sim, p, owner); return true; } };
// The barrier projector deploys where it lands, facing away from its owner.
PROJECTILES.protector = {
  ghost: true,
  impact(sim, p, owner) {
    sim.state.barriers = sim.state.barriers.filter(b => !(b.owner === owner.id && b.kind === 'protector'));
    const pos = { ...p.pos, y: sim.groundAt(p.pos) + 1.6 };
    sim.state.barriers.push({ id: sim.nextId(), owner: owner.id, team: owner.team, pos, yaw: p.data ?? owner.yaw, hp: 600, maxHp: 600, width: 5, height: 3.2, radius: 0, life: 10, attached: false, kind: 'protector' });
    return true;
  },
};
FIELDS.supercharger = {
  body: .9, size: .6,
  tick(sim, f) {
    const top = add(f.pos, v(0, 1.4, 0));
    for (const a of sim.state.actors) if (a.alive && a.team === f.team && dist(a.pos, f.pos) < f.radius && sim.lineOfSight(top, sim.center(a))) a.status.supercharged = sim.time + .25;
  },
};
