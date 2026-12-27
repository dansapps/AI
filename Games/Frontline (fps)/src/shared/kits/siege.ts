import { KITS, PROJECTILES } from '../kit';
import type { Simulation } from '../simulation';
import type { Actor } from '../types';

// Configurations: recon (mobile rifle), sentry (rooted minigun, own ammo pool), tank (ultimate cannon).
// a.energy is the self-repair resource; status.sentryAmmo/reconAmmo hold the inactive magazine.
const ON = 1e9;
const sentry = (sim: Simulation, a: Actor) => sim.active(a, 'sentry');
const tank = (sim: Simulation, a: Actor) => sim.active(a, 'tankform');
KITS.siege = {
  busy: ['transforming', 'repairing'],
  spawned(_sim, a) { a.energy = 100; a.status.sentryAmmo = 300; },
  ammo(a, time) { return (a.status.tankform ?? 0) > time ? -1 : (a.status.sentry ?? 0) > time ? 300 : 25; },
  speed(sim, a) { return sentry(sim, a) ? 0 : 1; },
  incoming(sim, target, amount) { return sentry(sim, target) ? amount * .9 : amount; },
  primary(sim, a) {
    if (tank(sim, a)) { const p = sim.projectile(a, 'shell', 205, 32, 4, 6); p.radius = .3; a.fireTimer = .75; a.status.fired = sim.time; return true; }
    if (!sentry(sim, a)) return false;
    if (a.ammo <= 0) { sim.reload(a); return true; }
    sim.shot(a, 13, 35, .08, 0, 2); a.ammo--; a.fireTimer = 1 / 30; a.status.fired = sim.time; return true;
  },
  passive(sim, a, input, dt) {
    const repairing = input.ability && !input.fire && a.energy > 0 && a.hp < sim.hero(a).health && !sim.incapacitated(a) && !sim.active(a, 'hacked') && !tank(sim, a);
    if (repairing) { sim.heal(a, 75 * dt); a.energy = Math.max(0, a.energy - 30 * dt); a.status.repairing = sim.time + .1; a.status.repairUsed = sim.time; }
    else if (sim.time - (a.status.repairUsed ?? -9) > 1) a.energy = Math.min(100, a.energy + 20 * dt);
    if (a.status.tankform && !tank(sim, a)) { a.status.tankform = 0; a.ammo = a.status.reconAmmo ?? 25; }
  },
  ability(sim, a, id) {
    if (id === 'reconfigure') {
      if (tank(sim, a)) return false;
      a.reload = 0; a.status.transforming = sim.time + .9;
      if (sentry(sim, a)) { a.status.sentry = 0; a.status.sentryAmmo = a.ammo; a.ammo = a.status.reconAmmo ?? 25; }
      else { a.status.sentry = ON; a.status.reconAmmo = a.ammo; a.ammo = a.status.sentryAmmo ?? 300; }
      return true;
    }
    return false;
  },
  ultimate(sim, a) {
    if (sentry(sim, a)) { a.status.sentry = 0; a.status.sentryAmmo = a.ammo; }
    else a.status.reconAmmo = a.ammo;
    a.status.tankform = sim.time + 8; a.status.ultActive = sim.time + 8; a.ammo = -1; a.reload = 0; a.overhealth += 150;
    return true;
  },
  hud(a, time) { return (a.status.tankform ?? 0) > time ? '▣ TANK CONFIGURATION' : `${(a.status.sentry ?? 0) > time ? '▤ SENTRY' : '▥ RECON'} · REPAIR ${Math.round(a.energy)}%`; },
  bot(sim, a, input, ctx) {
    const onPoint = Math.hypot(a.pos.x - sim.state.match.objective.x, a.pos.z - sim.state.match.objective.z) < 12;
    if (a.hp < sim.hero(a).health * .45 && a.energy > 30 && ctx.enemyDistance > 6) { input.ability = true; input.fire = false; }
    if (sentry(sim, a) && ctx.target && ctx.target.team !== a.team) input.fire = ctx.distance < 35;
    if (!ctx.think) return;
    if (!sentry(sim, a) && !tank(sim, a) && onPoint && ctx.enemyDistance < 28 && ctx.enemyDistance > 6) input.shift = true;
    else if (sentry(sim, a) && (ctx.enemyDistance > 40 || !onPoint && !ctx.enemies.length || ctx.enemyDistance < 4)) input.shift = true;
    input.ultimate = a.ult >= 100 && ctx.enemyDistance < 25;
  },
};
PROJECTILES.shell = { impact(sim, p, owner, hit) { sim.area(owner, p.pos, p.splash, p.damage, 0, 'shell', 0, hit?.id); return true; } };
