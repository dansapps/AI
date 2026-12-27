import { FIELDS, KITS, PROJECTILES } from '../kit';
import { dist, v } from '../math';
import type { Simulation } from '../simulation';
import type { Actor } from '../types';

// Infiltrator. Hack is a held channel tracked in status.hackTarget (actor index + 1) and status.hackProgress.
const beacon = (sim: Simulation, a: Actor) => sim.state.fields.find(f => f.owner === a.id && f.kind === 'beacon');
const reveal = (a: Actor) => { a.status.invisible = 0; };
KITS.glitch = {
  busy: ['hacking'],
  held: ['hack'],
  speed(sim, a) { return sim.active(a, 'invisible') ? 1.5 : 1; },
  incoming(_sim, target, amount) { if (amount > 0) { reveal(target); target.status.hackProgress = 0; } return amount; },
  primary(_sim, a) { reveal(a); return false; },
  passive(sim, a, input, dt) {
    const blocked = sim.incapacitated(a) || sim.active(a, 'hacked') || a.cooldowns[0] > 0;
    const t = input.alt && !blocked ? sim.aimTarget(a, false, 15, false, .93) : null;
    if (t && !sim.active(t, 'hacked')) {
      const index = sim.state.actors.indexOf(t) + 1;
      if (a.status.hackTarget !== index) { a.status.hackTarget = index; a.status.hackProgress = 0; }
      a.status.hackProgress = (a.status.hackProgress ?? 0) + dt; a.status.hacking = sim.time + .1;
      if (sim.state.tick % 6 === 0) sim.event('beam', sim.eye(a), { end: sim.center(t), actor: a.id, team: a.team, kind: 'hack' });
      if (a.status.hackProgress >= .65) {
        t.status.hacked = sim.time + 5; t.status.revealed = sim.time + 5; a.status.hackProgress = 0; a.status.hackTarget = 0; a.cooldowns[0] = 8; reveal(a);
        for (const key of ['matrix', 'grasp', 'deflect', 'fortify', 'repairing']) t.status[key] = 0;
        sim.event('hack', sim.center(t), { actor: a.id, target: t.id, team: a.team });
      }
    } else { a.status.hackProgress = 0; a.status.hackTarget = 0; }
    // A second press of the translocator key teleports to the beacon.
    const b = beacon(sim, a);
    if (b && input.ability && !a.lastInput.ability && b.life < 14.75 && !sim.incapacitated(a) && !sim.active(a, 'hacked')) {
      sim.event('blink', a.pos, { actor: a.id, team: a.team }); a.pos = { ...b.pos }; a.vel = v(); b.life = 0; a.cooldowns[2] = 4; a.status.translocated = sim.time + .2;
      sim.event('blink', a.pos, { actor: a.id, team: a.team });
    }
  },
  ability(sim, a, id) {
    if (id === 'stealth') { a.status.invisible = sim.time + 6; return true; }
    if (id === 'translocator') {
      if (beacon(sim, a) || sim.active(a, 'translocated')) return false;
      const p = sim.projectile(a, 'beacon', 0, 25, 0, 12); p.radius = .15; return true;
    }
    return false;
  },
  ultimate(sim, a) {
    reveal(a); const center = sim.center(a);
    sim.event('explosion', center, { actor: a.id, team: a.team, value: 15, kind: 'emp' });
    for (const b of sim.state.barriers) if (b.team !== a.team && dist(b.pos, a.pos) < 15) sim.hurtBarrier(b, b.hp);
    for (const p of sim.state.actors) if (p.alive && p.team !== a.team && dist(p.pos, a.pos) < 15) {
      sim.damage(p, p.hp * .4, a, 'emp'); p.status.hacked = sim.time + 4; p.status.revealed = sim.time + 4;
      for (const key of ['matrix', 'grasp', 'deflect', 'fortify', 'bubble']) p.status[key] = 0; p.overhealth = 0;
    }
    a.status.ultActive = 0; return true;
  },
  hud(a, time) { return a.status.hackProgress ? `⌁ HACKING ${Math.round(a.status.hackProgress / .65 * 100)}%` : (a.status.invisible ?? 0) > time ? '◌ STEALTHED' : ''; },
  bot(sim, a, input, ctx) {
    const enemy = ctx.target && ctx.target.team !== a.team ? ctx.target : undefined;
    // Hack sturdy targets up close (tanks, or anyone above 150 health) when not under fire; otherwise keep shooting.
    if (enemy && ctx.distance < 10 && a.cooldowns[0] <= 0 && !sim.active(enemy, 'hacked') && (sim.hero(enemy).role === 'tank' || enemy.hp > 150) && sim.time - a.lastDamage > .6) { input.alt = true; input.fire = false; }
    // Stealth is for closing in: walk up on the target unseen and open fire from inside 18 m.
    if (sim.active(a, 'invisible') && enemy && a.hp >= 90) { if (ctx.distance > 18) { input.fire = false; if (ctx.distance < 35) ctx.setGoal({ ...enemy.pos }); } }
    if (!ctx.think) return;
    if (!sim.active(a, 'invisible') && (ctx.enemyDistance > 30 || a.hp < 90)) input.shift = true;
    // Plant the translocator behind before engaging; jump back to it when badly hurt.
    const b = beacon(sim, a);
    if (!b && a.cooldowns[2] <= 0 && a.hp > 150 && ctx.enemyDistance > 16) { input.ability = true; input.yaw += Math.PI; input.pitch = -.3; input.fire = false; }
    else if (b && a.hp < 80) input.ability = true;
    input.ultimate = a.ult >= 100 && ctx.enemies.filter(p => dist(p.pos, a.pos) < 15).length >= 2;
  },
};
PROJECTILES.beacon = { ghost: true, impact(sim, p, owner) { const f = sim.field(owner, 'beacon', { ...p.pos, y: sim.groundAt(p.pos) }, .5, 15, 0, 5); f.data = 1; return true; } };
FIELDS.beacon = { body: .2, size: .3, tick() {} };
