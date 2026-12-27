import { KITS } from '../kit';
import { add, direction, dist, mul, v } from '../math';
import type { Simulation } from '../simulation';
import type { Actor } from '../types';

// Close-quarters support. Hitting enemies triggers Inspire; a.barrier stores the personal shield's health.
const MAX_SHIELD = 300;
const shieldUp = (sim: Simulation, a: Actor) => sim.state.barriers.some(b => b.owner === a.id && b.attached);
function inspire(sim: Simulation, a: Actor, before: number) { if (a.stats.damage > before) a.status.inspire = sim.time + 5; }
KITS.aegis = {
  healer: true,
  spawned(_sim, a) { a.barrier = MAX_SHIELD; a.status.packs = 3; },
  speed(sim, a, input) { return (sim.active(a, 'rally') ? 1.3 : 1) * (input.alt ? .7 : 1); },
  primary(sim, a, input) {
    const before = a.stats.damage;
    if (input.alt && shieldUp(sim, a)) {
      // Shield bash: lunge forward and knock back the first enemy in the way.
      if (sim.time < (a.status.bashReady ?? 0)) return true;
      const start = { ...a.pos }, d = direction(a.yaw); sim.moveTo(a, add(a.pos, v(d.x * 6, 0, d.z * 6)));
      for (const p of sim.state.actors) if (p.alive && p.team !== a.team && dist(p.pos, add(start, v(d.x * 3, 0, d.z * 3))) < 3.6) { sim.damage(p, 50, a, 'bash'); sim.push(p, mul(d, 10), 3, .4); }
      a.status.bashReady = sim.time + (sim.active(a, 'rally') ? 1 : 5); a.fireTimer = .4; inspire(sim, a, before); sim.event('dash', sim.eye(a), { actor: a.id, team: a.team, end: sim.eye(a) });
      return true;
    }
    if (input.alt) return true;
    sim.meleeAttack(a, 35, 6); a.fireTimer = .6; a.status.fired = sim.time; inspire(sim, a, before);
    return true;
  },
  passive(sim, a, input, dt) {
    const existing = sim.state.barriers.find(b => b.owner === a.id && b.attached);
    if (input.alt && !sim.active(a, 'shieldBroken') && a.barrier > 0 && !sim.incapacitated(a) && !sim.active(a, 'hacked')) {
      const pos = add(add(a.pos, v(0, 1.15, 0)), mul(direction(a.yaw), .9));
      if (existing) { existing.life = .1; existing.pos = pos; existing.yaw = a.yaw; existing.hp = a.barrier; }
      else sim.state.barriers.push({ id: sim.nextId(), owner: a.id, team: a.team, pos, yaw: a.yaw, hp: a.barrier, maxHp: MAX_SHIELD, width: 2.6, height: 2.2, radius: 0, life: .1, attached: true });
    } else if (sim.time - (a.status.barrierHit ?? -3) > 2) a.barrier = Math.min(MAX_SHIELD, a.barrier + 100 * dt);
    if (a.barrier <= 0 && !sim.active(a, 'shieldBroken')) { a.status.shieldBroken = sim.time + 4; }
    if ((a.status.packs ?? 0) < 3) { a.status.packTimer = (a.status.packTimer ?? 0) + dt; if (a.status.packTimer >= 6) { a.status.packs = (a.status.packs ?? 0) + 1; a.status.packTimer = 0; } }
    const eye = sim.eye(a);
    if (sim.active(a, 'inspire')) for (const p of sim.state.actors) if (p.alive && p.team === a.team && dist(p.pos, a.pos) < 15 && sim.lineOfSight(eye, sim.center(p))) sim.heal(p, 20 * dt, a);
    if (sim.active(a, 'rally')) for (const p of sim.state.actors) if (p.alive && p.team === a.team && dist(p.pos, a.pos) < 15 && p.overhealth < 100) p.overhealth = Math.min(100, p.overhealth + 30 * dt);
  },
  ability(sim, a, id) {
    if (id === 'shield') return false;
    if (id === 'whip') {
      const t = sim.aimTarget(a, false, 20, false, .97); const before = a.stats.damage;
      const end = t ? sim.center(t) : add(sim.eye(a), mul(direction(a.yaw, a.pitch), sim.wallDistance(sim.eye(a), direction(a.yaw, a.pitch), 20)));
      sim.event('beam', sim.eye(a), { end, actor: a.id, team: a.team, kind: 'hook' });
      if (t && !sim.barrierHit(sim.eye(a), direction(a.yaw, a.pitch), dist(sim.eye(a), sim.center(t)), a.team)) { sim.damage(t, 70, a, 'whip'); sim.push(t, mul(direction(a.yaw), 13), 3, .5); inspire(sim, a, before); }
      return true;
    }
    if (id === 'repair') {
      if ((a.status.packs ?? 0) <= 0) return false;
      const t = sim.aimTarget(a, true, 30, false, .8) ?? (a.hp < sim.hero(a).health ? a : null); if (!t) return false;
      const healed = sim.heal(t, 60, a); t.status.regen = sim.time + 2; t.status.regenRate = 25; t.status.regenOwner = sim.state.actors.indexOf(a);
      if (healed < 60) t.overhealth = Math.min(50, t.overhealth + (60 - healed) * .5);
      a.status.packs--; sim.event('heal', sim.center(t), { actor: a.id, value: 1 }); return true;
    }
    return false;
  },
  ultimate(sim, a) { a.status.rally = sim.time + 10; a.status.ultActive = sim.time + 10; a.status.bashReady = 0; return true; },
  hud(a, time) { return `✚ PACKS ${a.status.packs ?? 0} · ⬡ ${Math.ceil(a.barrier)}${(a.status.inspire ?? 0) > time ? ' · INSPIRE' : ''}`; },
  bot(sim, a, input, ctx) {
    const enemy = ctx.enemies[0];
    if (enemy && ctx.enemyDistance < 6) { input.fire = true; Object.assign(input, { yaw: Math.atan2(enemy.pos.x - a.pos.x, -(enemy.pos.z - a.pos.z)) }); ctx.setGoal({ ...enemy.pos }); }
    input.alt = !!enemy && ctx.enemyDistance > 6 && ctx.enemyDistance < 22 && a.barrier > 80 && a.hp < sim.hero(a).health;
    if (!ctx.think) return;
    if (enemy && ctx.enemyDistance > 6 && ctx.enemyDistance < 18) input.shift = true;
    const hurt = ctx.injured.find(p => p.hp < sim.hero(p).health * .7 && dist(p.pos, a.pos) < 25);
    if (hurt && (a.status.packs ?? 0) > 0) { input.ability = true; Object.assign(input, { yaw: Math.atan2(hurt.pos.x - a.pos.x, -(hurt.pos.z - a.pos.z)), pitch: 0 }); }
    input.ultimate = a.ult >= 100 && ctx.enemyDistance < 15;
  },
};
