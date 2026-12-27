import { FIELDS, KITS, PROJECTILES } from '../kit';
import { add, direction, dist, v } from '../math';
import type { Simulation } from '../simulation';
import type { Actor } from '../types';

// Combat medic. status.nades holds healing-grenade ammo (refilled on reload); status.exo charges the exo boots.
function regen(sim: Simulation, target: Actor, owner: Actor, rate: number, duration: number) { target.status.regen = sim.time + duration; target.status.regenRate = rate; target.status.regenOwner = sim.state.actors.indexOf(owner); }
KITS.relay = {
  healer: true,
  spawned(_sim, a) { a.status.nades = 10; },
  reloaded(_sim, a) { a.status.nades = 10; },
  primary(sim, a) {
    if (a.ammo <= 0) { sim.reload(a); return true; }
    for (let i = 0; i < 3; i++) sim.shot(a, 25, 50, .012, 0, 2);
    a.ammo = Math.max(0, a.ammo - 3); a.fireTimer = .58; a.status.fired = sim.time; return true;
  },
  move(sim, a, input, dt) {
    if (a.grounded && input.crouch) a.status.exo = Math.min(1, (a.status.exo ?? 0) + dt / .2);
    else if (a.grounded && !input.jump) a.status.exo = 0;
    // The standard jump has already cleared `grounded` this tick, so check the feet are still at ground height.
    const onGround = a.pos.y <= sim.groundAt(a.pos) + .02;
    if (onGround && input.jump && !a.lastInput.jump && (a.status.exo ?? 0) >= 1 && !sim.incapacitated(a) && !sim.active(a, 'rooted')) { a.vel.y = 13; a.grounded = false; a.status.exo = 0; }
    else if (!onGround) a.status.exo = 0;
  },
  ability(sim, a, id) {
    if (id === 'healnade') {
      if ((a.status.nades ?? 0) <= 0 || a.reload > 0) { if (a.reload <= 0) sim.reload(a); return false; }
      const p = sim.projectile(a, 'healnade', 0, 30, 3, 12, 0, 60); p.bounces = 1; p.radius = .15; a.status.nades--; return true;
    }
    if (id === 'burst') {
      for (const p of sim.state.actors) if (p.alive && p.team === a.team && dist(p.pos, a.pos) < 10 && sim.lineOfSight(sim.eye(a), sim.center(p))) { sim.heal(p, 25, a); regen(sim, p, a, 14, 5); }
      sim.event('heal', a.pos, { actor: a.id, value: 10 }); return true;
    }
    if (id === 'immortal') { const p = sim.projectile(a, 'immortalthrow', 0, 16, 0, 14); p.radius = .2; return true; }
    return false;
  },
  ultimate(sim, a) {
    const d = direction(a.yaw), pos = add(sim.eye(a), v(d.x * 2.5, 0, d.z * 2.5));
    sim.state.barriers.push({ id: sim.nextId(), owner: a.id, team: a.team, pos, yaw: a.yaw, hp: 1e9, maxHp: 1e9, width: 9, height: 5, radius: 0, life: 10, attached: false, kind: 'matrix' });
    return true;
  },
  hud(a) { return `✚ GRENADES ${a.status.nades ?? 0} / 10${(a.status.exo ?? 0) >= 1 ? ' · EXO READY' : ''}`; },
  bot(sim, a, input, ctx) {
    const ally = ctx.injured[0];
    if (ally && (!ctx.target || ctx.target === ally || ctx.enemyDistance > 12)) {
      const angles = { yaw: Math.atan2(ally.pos.x - a.pos.x, -(ally.pos.z - a.pos.z)), pitch: Math.atan2(sim.center(ally).y - sim.eye(a).y, Math.hypot(ally.pos.x - a.pos.x, ally.pos.z - a.pos.z)) + Math.min(.25, dist(ally.pos, a.pos) * .012) };
      Object.assign(input, angles); input.fire = false; input.alt = !a.lastInput.alt;
    }
    if (!ctx.think) return;
    const hurt = ctx.allies.filter(p => p.hp < sim.hero(p).health * .7 && dist(p.pos, a.pos) < 10).length + (a.hp < sim.hero(a).health * .6 ? 1 : 0);
    if (hurt >= 2) input.shift = true;
    if (ctx.allies.some(p => p.hp < sim.hero(p).health * .3 && dist(p.pos, a.pos) < 15) && ctx.enemyDistance < 25) { input.ability = true; input.pitch = -.4; }
    input.ultimate = a.ult >= 100 && ctx.enemyDistance < 20 && ctx.allies.length >= 2;
  },
};
PROJECTILES.healnade = { hitAllies: true, impact(sim, p, owner) { sim.area(owner, p.pos, p.splash, 0, p.heal, 'heal'); return true; } };
PROJECTILES.immortalthrow = { ghost: true, impact(sim, p, owner) { sim.state.fields = sim.state.fields.filter(f => !(f.owner === owner.id && f.kind === 'immortal')); sim.field(owner, 'immortal', { ...p.pos, y: sim.groundAt(p.pos) }, 5, 5, 0, 150); return true; } };
FIELDS.immortal = {
  body: .5, size: .45,
  tick(sim, f) {
    const top = add(f.pos, v(0, .9, 0));
    for (const a of sim.state.actors) if (a.alive && a.team === f.team && dist(a.pos, f.pos) < f.radius && sim.lineOfSight(top, sim.center(a))) a.status.immortal = sim.time + .2;
  },
};
