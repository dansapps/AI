import { FIELDS, KITS, PROJECTILES } from '../kit';
import { add, direction, dist, mul, v } from '../math';

// Ice specialist. The blaster builds chill (Simulation.chill) until targets freeze.
KITS.rime = {
  speed(sim, a) { return sim.active(a, 'cryo') ? 0 : 1; },
  primary(sim, a) {
    if (a.ammo <= 0) { sim.reload(a); return true; }
    const hit = sim.shot(a, 5.5, 10, .02, 0, 1, true, false);
    if (hit.target && hit.target.team !== a.team) sim.chill(hit.target, .08, a);
    a.ammo = Math.max(0, a.ammo - 2); a.fireTimer = .1; a.status.fired = sim.time; return true;
  },
  ability(sim, a, id) {
    if (sim.active(a, 'cryo')) return false;
    if (id === 'icicle') {
      if (a.ammo < 25 || a.reload > 0) return false;
      const p = sim.projectile(a, 'icicle', 75, 115); p.radius = .08; a.ammo -= 25; a.fireTimer = .8; return true;
    }
    if (id === 'cryo') {
      a.status.cryo = sim.time + 4; a.status.rooted = sim.time + 4; a.status.regen = sim.time + 4; a.status.regenRate = 37.5; a.status.regenOwner = sim.state.actors.indexOf(a);
      for (const key of ['burn', 'poison', 'chill', 'slow', 'antiheal', 'discord', 'hacked']) a.status[key] = 0;
      return true;
    }
    if (id === 'icewall') {
      const point = sim.pointAt(a, 20); point.y = sim.groundAt(point);
      const across = direction(a.yaw + Math.PI / 2);
      for (let i = -2; i <= 2; i++) {
        const c = add(point, mul(v(across.x, 0, across.z), i * 1.35));
        if (!sim.lineOfSight(add(point, v(0, 1, 0)), add(c, v(0, 1, 0))) && i !== 0) continue;
        // Pillars lift heroes standing where they rise.
        for (const p of sim.state.actors) if (p.alive && Math.abs(p.pos.x - c.x) < .9 && Math.abs(p.pos.z - c.z) < .9) { p.pos.y = c.y + 4.05; p.vel.y = Math.max(0, p.vel.y); }
        sim.wall(a, { x: c.x, y: c.y + 2, z: c.z, w: 1.3, h: 4, d: 1.3, style: 'ice', hp: 500, life: 4.5 });
      }
      return true;
    }
    return false;
  },
  ultimate(sim, a) { const p = sim.projectile(a, 'blizzard', 0, 22, 0, 12); p.radius = .3; p.life = 3; return true; },
  bot(sim, a, input, ctx) {
    const enemy = ctx.target && ctx.target.team !== a.team ? ctx.target : undefined;
    if (enemy && ctx.distance > 10 && ctx.distance < 40) { input.fire = false; input.alt = !a.lastInput.alt; }
    if (!ctx.think) return;
    if (a.hp < sim.hero(a).health * .3 && ctx.enemyDistance < 15) input.shift = true;
    if (a.hp < sim.hero(a).health * .55 && ctx.enemies.length >= 2 && ctx.enemyDistance < 18 && ctx.enemyDistance > 6) input.ability = true;
    input.ultimate = a.ult >= 100 && ctx.enemies.length >= 2 && ctx.enemyDistance < 22;
  },
};
PROJECTILES.icicle = { headshot: true };
PROJECTILES.blizzard = {
  ghost: true,
  impact(sim, p, owner) { const pos = { ...p.pos, y: sim.groundAt(p.pos) }; sim.field(owner, 'blizzard', pos, 10, 5, 20); sim.event('explosion', add(pos, v(0, 1, 0)), { actor: owner.id, team: owner.team, value: 3, kind: 'blizzard' }); return true; },
};
FIELDS.blizzard = {
  tick(sim, f, owner, dt) {
    if (f.life > 4.5) return;
    const top = add(f.pos, v(0, 3, 0));
    for (const a of sim.state.actors) if (a.alive && a.team !== f.team && dist(a.pos, f.pos) < f.radius && sim.lineOfSight(top, sim.center(a))) { sim.chill(a, dt * .75, owner); sim.damage(a, f.strength * dt, owner, 'blizzard'); }
  },
};
