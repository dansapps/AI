import { FIELDS, KITS } from '../kit';
import { add, direction, dist, len, mul, v } from '../math';
import type { Simulation } from '../simulation';
import type { Actor, Input } from '../types';

// Rolling dive tank. Ball form keeps its own momentum (status.bvx/bvz); the claw swings it around an anchor.
const ON = 1e9;
const rolling = (sim: Simulation, a: Actor) => sim.active(a, 'ball');
function release(a: Actor) { if (a.status.grappling) { a.status.grappling = 0; a.cooldowns[0] = 5; } }
function heading(a: Actor, input: Input) { const f = direction(a.yaw), r = direction(a.yaw + Math.PI / 2); const x = f.x * input.moveZ + r.x * input.moveX, z = f.z * input.moveZ + r.z * input.moveX, l = Math.hypot(x, z); return l > .01 ? v(x / l, 0, z / l) : v(); }
KITS.gyro = {
  busy: ['ball'],
  passive(sim, a, input) {
    if (!rolling(sim, a)) release(a);
    else if (input.alt && !a.lastInput.alt && a.cooldowns[0] <= 0 && !a.status.grappling && !sim.active(a, 'hacked') && !sim.incapacitated(a)) {
      const origin = sim.eye(a), dir = direction(a.yaw, a.pitch), d = sim.wallDistance(origin, dir, 20);
      if (d < 20) {
        const anchor = add(origin, mul(dir, d)); a.status.ax = anchor.x; a.status.az = anchor.z; a.status.ay = anchor.y;
        a.status.rope = Math.max(3, Math.hypot(a.pos.x - anchor.x, a.pos.z - anchor.z)); a.status.grappling = ON; a.status.grappleStart = sim.time;
        sim.event('beam', origin, { end: anchor, actor: a.id, team: a.team, kind: 'hook' });
      }
    }
    if (a.status.grappling && (!input.alt || sim.time - a.status.grappleStart > 6 || sim.incapacitated(a))) release(a);
    // Piledriver: crouch in the air to slam down and launch enemies around the landing point.
    if (input.crouch && !a.lastInput.crouch && !a.grounded && a.pos.y > sim.groundAt(a.pos) + 1.2 && sim.time >= (a.status.pileReady ?? 0) && !sim.active(a, 'hacked')) { a.status.piling = ON; a.status.pileReady = sim.time + 10; release(a); }
    if (a.status.piling && a.grounded) {
      a.status.piling = 0; sim.event('explosion', a.pos, { actor: a.id, team: a.team, value: 8, kind: 'piledriver' });
      for (const p of sim.state.actors) if (p.alive && p.team !== a.team && dist(p.pos, a.pos) < 8 && Math.abs(p.pos.y - a.pos.y) < 2.5 && sim.lineOfSight(add(a.pos, v(0, .5, 0)), sim.center(p))) { sim.damage(p, 100 * (1 - dist(p.pos, a.pos) / 8 * .6), a, 'piledriver'); sim.push(p, v(), 9, .6); }
    }
    if ((a.status.adaptiveHp ?? 0) > 0 && !sim.active(a, 'adaptive')) { a.overhealth = Math.max(0, a.overhealth - a.status.adaptiveHp); a.status.adaptiveHp = 0; }
    // Ramming enemies at full speed (fireball) damages and scatters them.
    if (rolling(sim, a)) {
      const speed = Math.hypot(a.vel.x, a.vel.z);
      for (const p of sim.state.actors) {
        if (!p.alive || p.team === a.team || dist(p.pos, a.pos) > 1.9 || sim.active(p, 'rammed') || speed < 6) continue;
        p.status.rammed = sim.time + .8; sim.damage(p, speed > 14 ? 50 : 20, a, 'fireball');
        sim.push(p, mul(v(a.vel.x / speed, 0, a.vel.z / speed), speed > 14 ? 14 : 7), 4);
      }
    }
  },
  move(sim, a, input, dt) {
    if (a.status.piling) { a.vel = v(0, -28, 0); return; }
    if (!rolling(sim, a) || sim.active(a, 'knockback')) { a.status.bvx = a.vel.x; a.status.bvz = a.vel.z; return; }
    let vx = a.status.bvx ?? a.vel.x, vz = a.status.bvz ?? a.vel.z;
    const want = mul(heading(a, input), sim.incapacitated(a) || sim.active(a, 'rooted') ? 0 : 8.8), grip = a.grounded ? 2.4 : .6;
    if (Math.hypot(vx, vz) <= 8.9 || len(want) > 0) { vx += (want.x - vx) * Math.min(1, dt * grip); vz += (want.z - vz) * Math.min(1, dt * grip); }
    if (a.status.grappling) {
      const rx = a.pos.x - a.status.ax, rz = a.pos.z - a.status.az, rl = Math.hypot(rx, rz);
      if (rl > .5) {
        const nx = rx / rl, nz = rz / rl, radial = vx * nx + vz * nz;
        if (rl >= a.status.rope && radial > 0) { vx -= nx * radial; vz -= nz * radial; }
        let tx = -nz, tz = nx; if (tx * vx + tz * vz < 0) { tx = -tx; tz = -tz; }
        const speed = Math.min(22, Math.hypot(vx, vz) + 16 * dt);
        vx = tx * speed - nx * Math.max(0, rl - a.status.rope) * 4; vz = tz * speed - nz * Math.max(0, rl - a.status.rope) * 4;
      }
    }
    if (a.grounded && Math.hypot(vx, vz) > 8.9 && !a.status.grappling) { const s = Math.hypot(vx, vz), drag = Math.max(8.9, s - dt * 3) / s; vx *= drag; vz *= drag; }
    a.vel.x = vx; a.vel.z = vz; a.status.bvx = vx; a.status.bvz = vz;
  },
  ability(sim, a, id) {
    if (id === 'roll') { if (rolling(sim, a)) { a.status.ball = 0; release(a); } else { a.status.ball = ON; a.status.bvx = a.vel.x; a.status.bvz = a.vel.z; } return true; }
    if (id === 'adaptive') {
      const near = sim.state.actors.filter(p => p.alive && p.team !== a.team && dist(p.pos, a.pos) < 10).length, gain = Math.min(475, 150 + 75 * near);
      a.overhealth += gain; a.status.adaptiveHp = (a.status.adaptiveHp ?? 0) + gain; a.status.adaptive = sim.time + 7; return true;
    }
    return false;
  },
  ultimate(sim, a) {
    for (let i = 0; i < 15; i++) {
      const angle = i / 15 * Math.PI * 2 + sim.random() * .4, r = 2 + sim.random() * 7, pos = add(a.pos, v(Math.cos(angle) * r, 0, Math.sin(angle) * r));
      if (!sim.lineOfSight(add(a.pos, v(0, .6, 0)), add(pos, v(0, .6, 0)))) continue;
      const mine = sim.field(a, 'mine', { ...pos, y: sim.groundAt(pos) }, 1.8, 20, 130, 50); mine.data = sim.time + .8;
    }
    return true;
  },
  hud(a, time) { return (a.status.ball ?? 0) > time ? `◉ BALL ${a.status.grappling ? '· GRAPPLED' : ''}` : '◎ MECH'; },
  bot(sim, a, input, ctx) {
    // Roll only to travel (no enemy within 30 m and a distant goal); unroll as soon as an enemy is within cannon
    // range. The gap between the two thresholds stops the bot flipping forms at the boundary.
    if (ctx.think) {
      if (!rolling(sim, a) && ctx.enemyDistance > 30 && flatDistance(a, ctx.goal) > 25) input.shift = true;
      else if (rolling(sim, a) && (ctx.enemyDistance < 22 || flatDistance(a, ctx.goal) < 8)) input.shift = true;
      if (ctx.enemies.filter(p => dist(p.pos, a.pos) < 10).length >= 2 || a.hp < sim.hero(a).health * .6 && ctx.enemyDistance < 12) input.ability = true;
      if (!a.grounded && ctx.enemies.some(p => dist(p.pos, a.pos) < 7)) input.crouch = true;
      input.ultimate = a.ult >= 100 && ctx.enemyDistance < 12;
    }
  },
};
const flatDistance = (a: Actor, goal: { x: number; z: number }) => Math.hypot(a.pos.x - goal.x, a.pos.z - goal.z);
FIELDS.mine = {
  body: .15, size: .45,
  tick(sim, f, owner) {
    if (sim.time < (f.data ?? 0)) return;
    const victim = sim.state.actors.find(p => p.alive && p.team !== f.team && dist(p.pos, f.pos) < f.radius);
    if (!victim) return;
    sim.damage(victim, f.strength, owner, 'mine'); sim.event('explosion', add(f.pos, v(0, .4, 0)), { actor: owner.id, team: owner.team, value: 2.5, kind: 'mine' });
    for (const p of sim.state.actors) if (p !== victim && p.alive && p.team !== f.team && dist(p.pos, f.pos) < 2.5) sim.damage(p, f.strength * .4, owner, 'mine');
    f.life = 0;
  },
};
