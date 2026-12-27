import { KITS, PROJECTILES } from '../kit';
import { add, direction, dist, dot, mul, norm, sub, v } from '../math';

// Fidelity hooks for heroes whose kits otherwise live in simulation.ts.
// VOLT's tesla cannon arcs to up to three enemies in a short cone instead of a single beam.
KITS.volt = {
  primary(sim, a) {
    if (sim.active(a, 'rage')) return false;
    if (a.ammo === 0) { sim.reload(a); return true; }
    const origin = sim.eye(a), aim = direction(a.yaw, a.pitch);
    const targets = sim.state.actors.filter(p => p.alive && p.team !== a.team && dist(origin, sim.center(p)) < 8.5 && dot(norm(sub(sim.center(p), origin)), aim) > .82 && sim.lineOfSight(origin, sim.center(p)))
      .sort((p, q) => dist(origin, sim.center(p)) - dist(origin, sim.center(q))).slice(0, 3);
    for (const t of targets) {
      const barrier = sim.barrierHit(origin, norm(sub(sim.center(t), origin)), dist(origin, sim.center(t)), a.team);
      if (barrier) sim.hurtBarrier(barrier.b, 8); else sim.damage(t, 8, a, 'beam');
      sim.event('beam', origin, { end: sim.center(t), actor: a.id, team: a.team, kind: 'volt' });
    }
    if (!targets.length) { const end = add(origin, mul(aim, sim.wallDistance(origin, aim, 8))); const b = sim.barrierHit(origin, aim, 8, a.team); if (b) sim.hurtBarrier(b.b, 8); sim.event('beam', origin, { end, actor: a.id, team: a.team, kind: 'volt' }); }
    a.ammo = Math.max(0, a.ammo - 1); a.fireTimer = sim.hero(a).weapon.rate; a.status.fired = sim.time; return true;
  },
};
PROJECTILES.hookline = {
  impact(sim, p, owner, hit) {
    if (!hit || !owner.alive) return true;
    sim.event('beam', sim.eye(owner), { end: sim.center(hit), actor: owner.id, kind: 'hook', team: owner.team });
    sim.damage(hit, p.damage, owner, 'hook');
    if (!sim.active(hit, 'unstoppable')) { hit.status.stunned = sim.time + .6; const f = direction(owner.yaw); sim.moveTo(hit, add(owner.pos, v(f.x * 2, 0, f.z * 2))); }
    return true;
  },
};
