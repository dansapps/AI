import { KITS, PROJECTILES } from '../kit';
import { direction, dist, dot, len, mul, norm, sub, v, add } from '../math';
import type { Simulation } from '../simulation';
import type { Actor } from '../types';

// Revolver duelist. Deadeye accumulates damage per target in status keys `de<actor index>`.
function fireDeadeye(sim: Simulation, a: Actor) {
  a.status.deadeye = 0; a.status.ultActive = 0;
  sim.state.actors.forEach((p, i) => {
    const charge = a.status[`de${i}`] ?? 0; a.status[`de${i}`] = 0;
    if (charge <= 0 || !p.alive || p.team === a.team || !sim.lineOfSight(sim.eye(a), sim.center(p))) return;
    sim.event('shot', sim.eye(a), { end: sim.center(p), actor: a.id, team: a.team, kind: 'deadeye' });
    sim.damage(p, charge, a, 'deadeye');
  });
}
KITS.marshal = {
  held: ['fanhammer'],
  speed(sim, a) { return sim.active(a, 'deadeye') ? .3 : 1; },
  primary(sim, a, input) {
    if (!sim.active(a, 'deadeye')) return false;
    if (input.fire && !a.lastInput.fire && sim.time - (a.status.deadeyeStart ?? 0) > .25) fireDeadeye(sim, a);
    return true;
  },
  passive(sim, a, _input, dt) {
    if (!a.status.deadeye) return;
    if (!sim.active(a, 'deadeye') || sim.incapacitated(a) || sim.active(a, 'hacked')) { fireDeadeye(sim, a); return; }
    const origin = sim.eye(a), aim = direction(a.yaw, a.pitch);
    sim.state.actors.forEach((p, i) => {
      if (!p.alive || p.team === a.team || dist(origin, sim.center(p)) > 60 || dot(norm(sub(sim.center(p), origin)), aim) < .72 || !sim.lineOfSight(origin, sim.center(p))) return;
      a.status[`de${i}`] = Math.min(1500, (a.status[`de${i}`] ?? 0) + 130 * dt * (sim.time - a.status.deadeyeStart > .5 ? 1.8 : 1));
    });
  },
  ability(sim, a, id, input) {
    if (sim.active(a, 'deadeye')) return false;
    if (id === 'fanhammer') {
      if (a.fireTimer > 0 || a.reload > 0) return false;
      if (a.ammo <= 0) { sim.reload(a); return false; }
      sim.shot(a, 45, 30, .14, 0, 1); a.ammo--; a.fireTimer = .133; a.status.fired = sim.time; return false;
    }
    if (id === 'roll') {
      const f = direction(a.yaw), r = direction(a.yaw + Math.PI / 2), move = add(mul(f, input.moveZ), mul(r, input.moveX));
      const dir = len(move) > .1 ? norm(v(move.x, 0, move.z)) : v(f.x, 0, f.z);
      sim.moveTo(a, add(a.pos, mul(dir, 6))); a.ammo = sim.hero(a).weapon.ammo; a.reload = 0; a.status.rolling = sim.time + .4;
      return true;
    }
    if (id === 'flashbang') { const p = sim.projectile(a, 'flashbang', 25, 22, 3, 8); p.life = .4; return true; }
    return false;
  },
  ultimate(sim, a) {
    a.status.deadeye = sim.time + 6; a.status.deadeyeStart = sim.time; a.status.ultActive = sim.time + 6;
    sim.state.actors.forEach((_p, i) => { a.status[`de${i}`] = 0; });
    return true;
  },
  hud(a, time) { return (a.status.deadeye ?? 0) > time ? '☉ DEADEYE · FIRE TO SHOOT' : ''; },
  bot(sim, a, input, ctx) {
    if (sim.active(a, 'deadeye')) {
      const ready = sim.state.actors.some((p, i) => p.alive && p.team !== a.team && (a.status[`de${i}`] ?? 0) >= p.hp + p.overhealth);
      input.fire = ready || sim.time - a.status.deadeyeStart > 3; if (input.fire && a.lastInput.fire) input.fire = false;
      return;
    }
    if (ctx.target && ctx.target.team !== a.team && ctx.distance < 6) { input.alt = true; input.fire = false; }
    if (!ctx.think) return;
    if (a.ammo === 0 && ctx.enemyDistance < 18) input.shift = true;
    if (ctx.enemyDistance < 5) input.ability = true;
    input.ultimate = a.ult >= 100 && ctx.enemies.filter(e => dist(e.pos, a.pos) < 30).length >= 2;
  },
};
PROJECTILES.flashbang = {
  impact(sim, p, owner) {
    sim.event('explosion', p.pos, { actor: owner.id, team: owner.team, value: 3, kind: 'flashbang' });
    for (const t of sim.state.actors) if (t.alive && t.team !== owner.team && dist(sim.center(t), p.pos) < 3 && sim.lineOfSight(p.pos, sim.center(t))) { sim.damage(t, p.damage, owner, 'flashbang'); if (!sim.active(t, 'unstoppable')) t.status.stunned = sim.time + .7; }
    return true;
  },
};
