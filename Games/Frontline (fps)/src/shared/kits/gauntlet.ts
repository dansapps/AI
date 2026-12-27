import { KITS } from '../kit';
import { add, direction, dist, dot, len, mul, norm, sub, v } from '../math';
import type { Simulation } from '../simulation';
import type { Actor, Input } from '../types';

// Close-range brawler. Hand-cannon ammo regenerates; ability hits grant decaying shields (The Best Defense).
const ON = 1e9;
function defend(a: Actor, hits: number) { const gain = Math.min(150 - (a.status.bdShield ?? 0), 30 * hits); if (gain > 0) { a.overhealth += gain; a.status.bdShield = (a.status.bdShield ?? 0) + gain; } a.status.bdTime = 0; }
function strike(sim: Simulation, a: Actor, p: Actor, damage: number, kind: string) { const before = p.hp; sim.damage(p, damage, a, kind); return before !== p.hp || !p.alive ? 1 : 0; }
function flat(a: Actor) { const d = direction(a.yaw); return v(d.x, 0, d.z); }
function steer(a: Actor, input: Input) { const f = direction(a.yaw), r = direction(a.yaw + Math.PI / 2); const m = add(mul(f, input.moveZ), mul(r, input.moveX)); return len(m) > .1 ? norm(v(m.x, 0, m.z)) : v(); }
KITS.gauntlet = {
  busy: ['punching', 'meteor'],
  speed(sim, a) { return a.status.punchCharge ? .55 : sim.active(a, 'meteor') ? 0 : 1; },
  primary(_sim, a) { return a.ammo <= 0; },
  passive(sim, a, input, dt) {
    if (a.ammo < 4 && sim.time - (a.status.fired ?? -9) > .25) { a.status.ammoTimer = (a.status.ammoTimer ?? 0) + dt; if (a.status.ammoTimer >= .4) { a.ammo++; a.status.ammoTimer = 0; } }
    if ((a.status.bdShield ?? 0) > 0) { a.status.bdTime = (a.status.bdTime ?? 0) + dt; if (a.status.bdTime > 1) { const decay = Math.min(3 * dt, a.status.bdShield, a.overhealth); a.overhealth -= decay; a.status.bdShield -= Math.max(decay, 3 * dt); } }
    // Rocket punch: hold secondary to charge for up to one second, release to launch.
    const blocked = sim.incapacitated(a) || sim.active(a, 'hacked') || sim.active(a, 'meteor');
    if (input.alt && a.cooldowns[0] <= 0 && !blocked && !sim.active(a, 'punching')) a.status.punchCharge = Math.min(1, (a.status.punchCharge ?? 0) + dt);
    else if (a.status.punchCharge && (!input.alt || blocked)) {
      const charge = a.status.punchCharge; a.status.punchCharge = 0;
      if (!blocked) { a.status.punching = sim.time + (8 + 17 * charge) / 30; a.status.punchPower = charge; a.status.punchHit = 0; a.cooldowns[0] = 4; sim.event('ability', a.pos, { actor: a.id, team: a.team, text: 'Rocket punch', kind: 'punch' }); }
    }
    if (sim.active(a, 'punching') && !a.status.punchHit) {
      const target = sim.state.actors.find(p => p.alive && p.team !== a.team && dist(p.pos, a.pos) < 1.9);
      if (target) {
        const power = a.status.punchPower ?? 0, dir = flat(a); a.status.punchHit = 1; a.status.punching = 0;
        let hits = strike(sim, a, target, 50 + 50 * power, 'punch');
        if (target.alive && !sim.active(target, 'unstoppable')) {
          const wall = sim.wallDistance(sim.center(target), dir, 5);
          if (wall < 5) { hits += strike(sim, a, target, 15 + 15 * power, 'punch'); target.status.stunned = sim.time + .5 + .5 * power; }
          else sim.push(target, mul(dir, 12 + 6 * power), 3, .5);
        }
        defend(a, hits); a.vel = v();
      }
    }
    // Seismic slam lands with a shockwave that pulls enemies toward the impact.
    if (a.status.slamming && a.grounded && sim.time > a.status.slamStart + .1) {
      a.status.slamming = 0; let hits = 0; const aim = flat(a);
      sim.event('explosion', a.pos, { actor: a.id, team: a.team, value: 8, kind: 'slam' });
      for (const p of sim.state.actors) if (p.alive && p.team !== a.team && dist(p.pos, a.pos) < 8 && dot(norm(sub(p.pos, a.pos)), aim) > -.2 && sim.lineOfSight(add(a.pos, v(0, .8, 0)), sim.center(p))) { hits += strike(sim, a, p, 80, 'slam'); sim.push(p, mul(norm(sub(a.pos, p.pos)), 6), 3, .4); }
      defend(a, hits);
    }
    if (a.status.meteorPhase && (!sim.active(a, 'meteor') || input.fire && !a.lastInput.fire && sim.time - a.status.meteorStart > .8)) {
      a.status.meteorPhase = 0; a.status.meteor = 0; a.pos.y = sim.groundAt(a.pos); a.vel = v(); let hits = 0;
      sim.event('explosion', a.pos, { actor: a.id, team: a.team, value: 8, kind: 'meteor' });
      for (const p of sim.state.actors) if (p.alive && p.team !== a.team && dist(p.pos, a.pos) < 8 && sim.lineOfSight(add(a.pos, v(0, .8, 0)), sim.center(p))) { const d = dist(p.pos, a.pos); hits += strike(sim, a, p, d < 2 ? 300 : 300 - (d - 2) / 6 * 285, 'meteor'); p.status.slow = sim.time + 2; p.status.slowAmount = .5; }
      defend(a, hits); a.status.invulnerable = sim.time + .3; a.status.ultActive = 0;
    }
  },
  move(sim, a, input) {
    if (sim.active(a, 'punching')) { const d = flat(a); a.vel = v(d.x * 30, Math.min(a.vel.y, 0), d.z * 30); return; }
    if (a.status.meteorPhase) {
      const s = steer(a, input), ground = sim.groundAt(a.pos);
      a.vel = v(s.x * 12, a.pos.y < ground + 9 ? 18 : 0, s.z * 12);
    }
  },
  ability(sim, a, id) {
    if (id === 'punch') return false;
    if (id === 'slam') { const d = flat(a); a.vel = add(mul(d, 12), v(0, a.grounded ? 7 : -12, 0)); a.grounded = false; a.status.slamming = ON; a.status.slamStart = sim.time; a.status.knockback = sim.time + .25; return true; }
    if (id === 'uppercut') {
      let hits = 0; const origin = sim.eye(a), aim = flat(a);
      for (const p of sim.state.actors) if (p.alive && p.team !== a.team && dist(p.pos, a.pos) < 4.5 && dot(norm(sub(sim.center(p), origin)), aim) > .45) { hits += strike(sim, a, p, 50, 'uppercut'); sim.push(p, mul(aim, 2), 11, .8); }
      a.vel = add(mul(aim, 3), v(0, 11, 0)); a.grounded = false; a.status.knockback = sim.time + .3; defend(a, hits);
      return true;
    }
    return false;
  },
  ultimate(sim, a) { a.status.meteor = sim.time + 3; a.status.meteorPhase = 1; a.status.meteorStart = sim.time; a.status.immune = sim.time + 3; a.grounded = false; return true; },
  hud(a, time) { return (a.status.meteor ?? 0) > time ? '☄ METEOR · FIRE TO LAND' : a.status.punchCharge ? `✊ CHARGE ${Math.round(a.status.punchCharge * 100)}%` : (a.status.bdShield ?? 0) > 0 ? `◇ SHIELDS ${Math.round(a.status.bdShield)}` : ''; },
  bot(sim, a, input, ctx) {
    const enemy = ctx.enemies[0];
    if (a.status.meteorPhase) { input.fire = !!enemy && Math.hypot(enemy.pos.x - a.pos.x, enemy.pos.z - a.pos.z) < 2 || sim.time - a.status.meteorStart > 2.5; if (enemy) { const d = norm(sub(enemy.pos, a.pos)); const f = direction(a.yaw), r = direction(a.yaw + Math.PI / 2); input.moveZ = dot(d, f); input.moveX = dot(d, r); } return; }
    if (a.status.punchCharge) input.alt = a.status.punchCharge < .8 && ctx.enemyDistance < 22;
    if (!ctx.think) return;
    if (a.cooldowns[0] <= 0 && ctx.enemyDistance < 16 && ctx.enemyDistance > 3) input.alt = true;
    if (ctx.enemyDistance < 12 && ctx.enemyDistance > 4) input.shift = true;
    if (ctx.enemyDistance < 4) input.ability = true;
    input.ultimate = a.ult >= 100 && ctx.enemies.filter(p => dist(p.pos, a.pos) < 15).length >= 2;
  },
};
