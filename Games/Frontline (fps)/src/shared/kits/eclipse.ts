import { FIELDS, KITS, PROJECTILES } from '../kit';
import { add, direction, dist, dot, mul, norm, sub, v } from '../math';
import type { Simulation } from '../simulation';
import type { Actor } from '../types';

// Gravity tank. a.barrier stores the experimental barrier's health while it is not deployed.
const MAX_BARRIER = 700;
const deployed = (sim: Simulation, a: Actor) => sim.state.barriers.find(b => b.owner === a.id && b.kind === 'experimental');
const forward = (a: Actor) => { const d = direction(a.yaw); return v(d.x * 16, 0, d.z * 16); };
KITS.eclipse = {
  busy: ['grasp'],
  spawned(_sim, a) { a.barrier = MAX_BARRIER; },
  primary(sim, a) {
    // Two hyperspheres per shot; each bounces once and detonates after a short flight.
    for (const side of [-1, 1]) {
      const p = sim.projectile(a, 'sphere', 45, 28, 2.5, 0, .01);
      p.pos = add(p.pos, mul(direction(a.yaw + Math.PI / 2), side * .35)); p.bounces = 1; p.life = .85 + (side > 0 ? .08 : 0); p.radius = .22;
    }
    a.fireTimer = sim.hero(a).weapon.rate; a.status.fired = sim.time; return true;
  },
  passive(sim, a, input, dt) {
    const b = deployed(sim, a);
    if (b) {
      a.barrier = b.hp; b.pos.y = sim.groundAt(b.pos) + 2;
      if (dist(b.pos, a.pos) > 25) b.vel = undefined;
      if (input.reload && !a.lastInput.reload) { sim.state.barriers = sim.state.barriers.filter(x => x !== b); a.status.recalled = sim.time; }
    } else {
      if (a.status.barrierOut) { a.status.barrierOut = 0; if (sim.time - (a.status.recalled ?? -9) > .2) { a.barrier = 0; a.status.shieldBroken = sim.time + 2; } }
      if (!sim.active(a, 'shieldBroken') && sim.time - (a.status.recalled ?? -9) > 1) a.barrier = Math.min(MAX_BARRIER, a.barrier + 100 * dt);
    }
    if (b) a.status.barrierOut = 1;
    // Shields from Kinetic Grasp decay once the grasp ends.
    if (!sim.active(a, 'grasp') && (a.status.graspShield ?? 0) > 0) { const decay = Math.min(a.status.graspShield, 40 * dt, a.overhealth); a.overhealth -= decay; a.status.graspShield = Math.max(0, a.status.graspShield - Math.max(decay, 40 * dt)); }
  },
  ability(sim, a, id) {
    if (id === 'expbarrier') {
      const b = deployed(sim, a);
      if (!b) {
        if (a.barrier < 50 || sim.active(a, 'shieldBroken') || sim.active(a, 'hacked')) return false;
        const pos = add(sim.eye(a), mul(direction(a.yaw), 1.8));
        sim.state.barriers.push({ id: sim.nextId(), owner: a.id, team: a.team, pos, yaw: a.yaw, hp: a.barrier, maxHp: MAX_BARRIER, width: 7, height: 4, radius: 0, life: 1e6, attached: false, kind: 'experimental', vel: forward(a) });
      } else if (b.vel) b.vel = undefined;
      else { b.vel = forward(a); b.yaw = a.yaw; }
      return true;
    }
    if (id === 'grasp') { a.status.grasp = sim.time + 2; a.status.graspShield = a.status.graspShield ?? 0; return true; }
    if (id === 'accretion') { const p = sim.projectile(a, 'accretion', 70, 30, 3, 9); p.radius = .35; return true; }
    return false;
  },
  // Kinetic Grasp catches enemy projectiles in front and converts 60% of their damage into shields (up to 400).
  absorbs(sim, a, p) {
    if (!sim.active(a, 'grasp') || ['dragon', 'blizzard'].includes(p.kind)) return false;
    const offset = sub(p.pos, sim.eye(a));
    if (dist(p.pos, sim.eye(a)) > 4 || dot(norm(offset), direction(a.yaw, a.pitch)) < .3) return false;
    const gain = Math.min(400 - (a.status.graspShield ?? 0), p.damage * .6);
    if (gain > 0) { a.overhealth += gain; a.status.graspShield = (a.status.graspShield ?? 0) + gain; }
    sim.event('absorb', p.pos, { actor: a.id, team: a.team }); return true;
  },
  ultimate(sim, a) {
    const point = sim.pointAt(a, 30); point.y = sim.groundAt(point);
    sim.field(a, 'flux', point, 8, 2.2, 0); a.status.ultActive = sim.time + 2.2;
    return true;
  },
  hud(a, time) { return (a.status.shieldBroken ?? 0) > time ? '⬡ BARRIER RECHARGING' : `⬡ BARRIER ${Math.ceil(a.barrier)} / ${MAX_BARRIER}`; },
  bot(sim, a, input, ctx) {
    if (!ctx.think) return;
    const incoming = sim.state.projectiles.some(p => p.team !== a.team && dist(p.pos, a.pos) < 7 && dot(norm(sub(a.pos, p.pos)), norm(p.vel)) > .7);
    if (incoming && a.cooldowns[1] <= 0) input.shift = true;
    if (ctx.enemyDistance < 22 && ctx.target?.team !== a.team) input.ability = true;
    const b = deployed(sim, a);
    if (!b && ctx.enemyDistance < 30 && a.barrier > 300) input.alt = true;
    else if (b?.vel && ctx.enemies[0] && dist(b.pos, a.pos) > Math.min(9, ctx.enemyDistance * .5)) input.alt = true;
    else if (b && !ctx.enemies.length) input.reload = true;
    input.ultimate = a.ult >= 100 && ctx.enemies.filter(e => ctx.enemies[0] && dist(e.pos, ctx.enemies[0].pos) < 7).length >= 2;
  },
};
PROJECTILES.sphere = { impact(sim, p, owner, hit) { sim.area(owner, p.pos, p.splash, p.damage, 0, 'sphere', 0, hit?.id); return true; } };
PROJECTILES.accretion = {
  impact(sim, p, owner, hit) {
    if (hit) { sim.damage(hit, p.damage, owner, 'accretion'); if (!sim.active(hit, 'unstoppable')) hit.status.stunned = sim.time + .8; }
    sim.area(owner, p.pos, p.splash, 40, 0, 'accretion', 4);
    return true;
  },
};
// Gravitic Flux lifts everyone caught in it, then slams them down for half of their maximum health.
FIELDS.flux = {
  tick(sim, f, owner) {
    if (!f.data) {
      f.data = 1;
      for (const a of sim.state.actors) if (a.alive && a.team !== owner.team && dist(a.pos, f.pos) < f.radius && !sim.active(a, 'unstoppable')) { a.status.flux = sim.time + f.life + .1; a.status.rooted = sim.time + f.life + .1; a.status.fluxOwner = sim.state.actors.indexOf(owner); }
      sim.event('explosion', add(f.pos, v(0, .5, 0)), { actor: owner.id, team: owner.team, value: f.radius, kind: 'flux' });
    }
    for (const a of sim.state.actors) {
      if (!a.alive || !sim.active(a, 'flux') || sim.state.actors[a.status.fluxOwner] !== owner) continue;
      a.vel.y = a.pos.y < sim.groundAt(a.pos) + 3.5 ? 6 : 0; a.grounded = false; a.status.knockback = sim.time + .1;
    }
    if (f.life <= 0) for (const a of sim.state.actors) if (a.alive && sim.state.actors[a.status.fluxOwner] === owner && (a.status.flux ?? 0) > 0) {
      a.status.flux = 0; a.status.rooted = 0; a.vel.y = -25;
      sim.damage(a, sim.hero(a).health * .5, owner, 'flux');
    }
  },
};
