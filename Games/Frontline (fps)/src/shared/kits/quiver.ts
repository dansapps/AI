import { FIELDS, KITS, PROJECTILES } from '../kit';
import { add, direction, dist, len, mul, norm, v } from '../math';
import type { Simulation } from '../simulation';
import type { Actor, Input } from '../types';

// Archer: hold fire to draw (up to 0.75 s), release to loose. Damage and arrow speed scale with draw.
function loose(sim: Simulation, a: Actor, damage: number, speed: number, kind = 'arrow') {
  const p = sim.projectile(a, kind, damage, speed, 0, 9.8); p.radius = .1; a.status.fired = sim.time; return p;
}
function lungeDirection(a: Actor, input: Input) { const f = direction(a.yaw), r = direction(a.yaw + Math.PI / 2); const m = add(mul(f, input.moveZ), mul(r, input.moveX)); return len(m) > .1 ? norm(v(m.x, 0, m.z)) : norm(v(f.x, 0, f.z)); }
KITS.quiver = {
  speed(_sim, a) { return a.status.draw ? .7 : 1; },
  primary(sim, a, input) {
    if ((a.status.storm ?? 0) > 0 && sim.active(a, 'stormTime') && input.fire) { loose(sim, a, 70, 110); a.status.storm--; a.fireTimer = .3; return true; }
    return true;
  },
  passive(sim, a, input, dt) {
    if (!sim.active(a, 'stormTime')) a.status.storm = 0;
    const blocked = sim.incapacitated(a) || a.fireTimer > 0 || (a.status.storm ?? 0) > 0;
    if (input.fire && !blocked) a.status.draw = Math.min(.75, (a.status.draw ?? 0) + dt);
    else if (a.status.draw && (!input.fire || sim.incapacitated(a))) {
      const power = a.status.draw / .75; a.status.draw = 0;
      if (!sim.incapacitated(a) && power > .05) { loose(sim, a, 29 + 96 * power, 25 + 85 * power); a.fireTimer = .5; }
    }
    if (a.grounded) a.status.lunged = 0;
  },
  move(sim, a, input) {
    if (input.jump && !a.lastInput.jump && !a.grounded && !a.status.lunged && !sim.incapacitated(a) && !sim.active(a, 'rooted')) { const d = lungeDirection(a, input); a.vel = v(d.x * 13, 5, d.z * 13); a.status.lunged = 1; a.status.knockback = sim.time + .3; return; }
    if (input.jump && !a.grounded && sim.nearWall(a) && (a.status.climb ?? 0) < 1.2) { a.vel.y = 5.5; a.status.climb = (a.status.climb ?? 0) + 1 / 60; }
    if (a.grounded) a.status.climb = 0;
  },
  ability(sim, a, id) {
    if (id === 'sonic') { const p = loose(sim, a, 40, 90, 'sonic'); p.radius = .12; return true; }
    if (id === 'storm') { a.status.storm = 5; a.status.stormTime = sim.time + 6; a.status.draw = 0; return true; }
    return false;
  },
  ultimate(sim, a) {
    const p = sim.projectile(a, 'dragon', 180, 20, 4); p.vel = mul(norm(v(p.vel.x, 0, p.vel.z)), 20); p.life = 4.5; p.radius = 1.2; p.pos.y = Math.max(1.4, p.pos.y);
    return true;
  },
  hud(a) { return (a.status.storm ?? 0) > 0 ? `➶ STORM ARROWS ${a.status.storm}` : a.status.draw ? `➶ DRAW ${Math.round(a.status.draw / .75 * 100)}%` : ''; },
  bot(_sim, a, input, ctx) {
    const enemy = ctx.target && ctx.target.team !== a.team ? ctx.target : undefined;
    // Hold to draw, release at nearly full draw; aim slightly high to compensate for arrow drop at range.
    if (enemy) { input.fire = (a.status.draw ?? 0) < .62 || (a.status.storm ?? 0) > 0; input.pitch += Math.min(.06, ctx.distance * .0012); }
    else input.fire = !!a.status.draw && a.status.draw < .3;
    if (!ctx.think) return;
    if (enemy && ctx.distance > 14 && ctx.distance < 40) input.shift = true;
    if (enemy && ctx.distance < 15) input.ability = true;
    input.ultimate = a.ult >= 100 && ctx.enemies.length >= 2 && ctx.enemyDistance < 30;
  },
};
PROJECTILES.arrow = { headshot: true };
PROJECTILES.sonic = {
  headshot: true,
  impact(sim, p, owner, hit) {
    if (hit) sim.damage(hit, p.damage, owner, 'sonic');
    sim.field(owner, 'sonic', p.pos, 9, 6, 0); sim.event('explosion', p.pos, { actor: owner.id, team: owner.team, value: 1, kind: 'sonic' });
    return true;
  },
};
FIELDS.sonic = { tick(sim, f) { for (const a of sim.state.actors) if (a.alive && a.team !== f.team && dist(a.pos, f.pos) < f.radius) a.status.revealed = sim.time + .25; } };
// The spirit dragon passes through walls and barriers, damaging everything in its path after a short wind-up.
PROJECTILES.dragon = {
  ghost: true, phase: true, passBarriers: true,
  tick(sim, p, owner, dt) {
    if (p.life > 4) return;
    for (const a of sim.state.actors) if (a.alive && a.team !== owner.team && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < 4 && Math.abs(sim.center(a).y - p.pos.y) < 4) sim.damage(a, p.damage * dt, owner, 'dragon');
  },
  impact() { return true; },
};
