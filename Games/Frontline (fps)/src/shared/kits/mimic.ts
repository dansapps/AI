import { KITS, PROJECTILES } from '../kit';
import { HEROES } from '../heroes';
import { add, direction, dist, len, mul, norm, sub, v } from '../math';
import type { Actor, Input } from '../types';

// Adaptive flier. Duplicate turns the hero into a copy of an enemy hero (see Simulation.revertForm).
function flyDirection(a: Actor, input: Input) {
  const f = direction(a.yaw, a.pitch), r = direction(a.yaw + Math.PI / 2);
  const m = add(add(mul(f, input.moveZ), mul(r, input.moveX)), v(0, input.jump ? 1 : input.crouch ? -1 : 0, 0));
  return len(m) > .1 ? norm(m) : v();
}
KITS.mimic = {
  busy: ['focus'],
  passive(sim, a, _input, dt) {
    if (!sim.active(a, 'focus')) return;
    a.status.focusTick = (a.status.focusTick ?? 0) + dt;
    if (a.status.focusTick < .1) return;
    a.status.focusTick -= .1;
    const origin = sim.eye(a), aim = direction(a.yaw, a.pitch);
    const t = sim.aimTarget(a, false, 10, false, .985);
    const low = t && t.hp < sim.hero(t).health * .5;
    if (t && !sim.barrierHit(origin, norm(sub(sim.center(t), origin)), dist(origin, sim.center(t)), a.team)) { sim.damage(t, low ? 20 : 5, a, 'beam'); sim.event('beam', origin, { end: sim.center(t), actor: a.id, team: a.team, kind: 'focus' }); }
    else { const end = add(origin, mul(aim, sim.wallDistance(origin, aim, 10))); const b = sim.barrierHit(origin, aim, 10, a.team); if (b) sim.hurtBarrier(b.b, 5); sim.event('beam', origin, { end, actor: a.id, team: a.team, kind: 'focus' }); }
  },
  move(sim, a, input) {
    if (sim.active(a, 'flightDash')) { a.vel = mul(direction(a.yaw, a.pitch), 24); return; }
    if (sim.active(a, 'flight')) { a.vel = mul(flyDirection(a, input), 9); return; }
    if (!a.grounded && input.jump && a.vel.y < -2) a.vel.y = -2;
  },
  ability(sim, a, id) {
    if (id === 'sticky') { for (let i = 0; i < 6; i++) { const p = sim.projectile(a, 'sticky', 25, 50, 1.5, 0, .07); p.pos = add(p.pos, mul(direction(a.yaw, a.pitch), i * .2)); } return true; }
    if (id === 'flight') { a.status.flightDash = sim.time + .4; a.status.flight = sim.time + 4; a.grounded = false; return true; }
    if (id === 'focus') { a.status.focus = sim.time + 2.5; a.status.focusTick = .1; return true; }
    return false;
  },
  // Duplicate copies the enemy hero under the crosshair for 15 seconds, with full health and a fast-charging ultimate.
  ultimate(sim, a) {
    const t = sim.aimTarget(a, false, 40, false, .9); if (!t) return false;
    const copy = sim.baseId(t); if (!HEROES[copy] || copy === 'mimic') return false;
    a.status.formHp = a.hp; a.baseHero = 'mimic'; a.heroId = copy; const h = sim.hero(a);
    a.hp = h.health; a.shieldHp = h.shields; a.ammo = h.weapon.ammo; a.reload = 0; a.cooldowns = [0, 0, 0]; a.barrier = 1600; a.charges = 3;
    a.status.duplicate = sim.time + 15; a.status.ultActive = 0;
    sim.kit(a)?.spawned?.(sim, a); if (sim.kit(a)?.ammo) a.ammo = sim.kit(a)!.ammo!(a, sim.time);
    sim.event('transform', a.pos, { actor: a.id, team: a.team, kind: copy });
    return true;
  },
  bot(sim, a, input, ctx) {
    if (sim.active(a, 'focus')) { input.fire = false; return; }
    if (!ctx.think) return;
    const t = ctx.enemies[0];
    if (t && ctx.enemyDistance < 25) input.alt = true;
    if (t && ctx.enemyDistance < 9 && t.hp < sim.hero(t).health * .5) input.ability = true;
    if (ctx.enemyDistance > 15 && ctx.enemyDistance < 30 && a.hp > 120) input.shift = true;
    input.ultimate = a.ult >= 100 && !!t && ctx.enemyDistance < 30;
  },
};
PROJECTILES.mimic = { headshot: true };
// Sticky bolts attach to the first hero or surface they touch, then detonate after one second.
PROJECTILES.sticky = {
  impact(sim, p, owner, hit) {
    if (!p.data) { p.data = 1; p.vel = v(); p.gravity = 0; p.life = 1; if (hit) p.target = hit.id; return false; }
    sim.area(owner, p.pos, p.splash, p.damage, 0, 'sticky', 0, p.target);
    return true;
  },
};
