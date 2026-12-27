// A test pilot. Runs inside the page and flies with the same inputs a person has.
window.bot = (o = {}) => {
  const k = window.kestrel, V = k.stage.camera.position.constructor
  let last = performance.now(), n = 0, held = 0, evade = 1, evT = 0
  const st = { on: true, log: [], minHull: 100, tasks: [], t0: 0, end: null, god: !!o.god }
  const over = setInterval(() => { if (k.screen === 'title' && st.started) { st.on = false; st.end = document.getElementById('result').innerText.replace(/\n+/g, ' | '); const c = document.getElementById('rcheck'); if (c && (st.tries = (st.tries || 0) + 1) < 9) { st.log.push('down: ' + st.end.split(' | ')[2] + ' in task ' + k.ops.task + ' foes near ' + k.ops.battle.units.length); st.end = null; st.on = true; st.started = false; st.tasks = []; c.click(); k.ops.frame = quick } else clearInterval(over) } }, 100)
  // faster than life: several steps for every picture
  const speed = o.speed || 1, real = k.ops.frame
  let clock = 0
  const quick = (k.ops.frame = (d) => { const h = speed > 1 ? 1 / 60 : d; for (let i = 0; i < speed && st.on; i++) { clock += h; tick(h); real(h) } if (!st.on) k.ops.frame = real })
  const again = () => {}
  const tick = (dt) => {
    if (!st.on) return
    const ops = k.ops, b = ops.battle, me = b.player.f, now = clock * 1000
    b.player.god = st.god
    if (k.screen !== 'ops' || ops.phase === 'off') return
    st.started = true
    if (st.tasks[ops.task] === undefined) { st.tasks[ops.task] = Math.round((now - st.t0) / 100) / 10; st.log.push('task ' + ops.task + ' at ' + st.tasks[ops.task] + 's hull ' + Math.round(b.player.hull)) }
    if (b.player.alive) st.minHull = Math.min(st.minHull, b.player.hull)
    if (ops.phase !== 'play') return
    const T = ops.mission.tasks[ops.task], marks = T.marks(), d = ops.down
    let foe = null, best = 1e9
    for (const u of b.units) {
      if (!u.alive || u.spec.quiet || u.hp > 1e8 || (u.kind === 'goliath' && u.parts.some((p) => p.alive))) continue
      const l = u.mid.distanceTo(me.p), w = l * (u.goal ? 0.7 : 1) * (u.kind === 'wasp' ? 0.5 : 1) * (u.kind === 'sam' ? 0.6 : 1)
      if (l < 1300 && w < best && (u.goal || !u.spec.still) && b.clear(me.p, u.mid)) { best = w; foe = u }
    }
    const goal = marks.map((m) => m.clone()).sort((p, q) => p.distanceTo(me.p) - q.distanceTo(me.p))[0]
    const cam = k.stage.camera, dir = new V()
    const at = foe ? foe.mid.clone().addScaledVector(foe.v, foe.mid.distanceTo(me.p) / 700) : goal ? goal : me.p.clone().add(new V(0, 0, -100))
    dir.copy(at).sub(cam.position)
    const yaw = Math.atan2(-dir.x, -dir.z), pitch = Math.atan2(dir.y, Math.hypot(dir.x, dir.z))
    const turn = (x) => Math.atan2(Math.sin(x), Math.cos(x)), rate = 3.2 * dt
    ops.aim.yaw += Math.max(-rate, Math.min(rate, turn(yaw - ops.aim.yaw))); ops.aim.pitch += Math.max(-rate, Math.min(rate, pitch - ops.aim.pitch))
    const on = foe && Math.abs(turn(yaw - ops.aim.yaw)) < 0.05 && Math.abs(pitch - ops.aim.pitch) < 0.05, range = foe ? foe.mid.distanceTo(me.p) : 9999
    ops.mouse.fire = !!on && range < 900 && b.player.heat < 0.93
    const key = (c, v) => (v ? d.add(c) : d.delete(c))
    key('KeyE', on && range < 520 && foe && !foe.spec.air && b.player.rockets > 1)
    // missiles: hold for a second, then let go
    held = foe && range < 1500 && b.player.missiles >= 1 ? held + dt : 0
    ops.mouse.lock = held > 0 && held < 1.1
    if (held >= 1.1) { ops.mouse.loose = true; held = -2 }
    key('KeyF', b.incoming().some((r) => r.p.distanceTo(me.p) < 330) && (n++ % 40) < 3)
    key('KeyQ', b.player.drive >= 1 && !!foe)
    // flying: towards the goal, around the enemy
    evT -= dt; if (evT < 0) { evT = 2 + Math.random() * 2; evade *= -1 }
    const land = T.text.startsWith('Set down') || T.text.startsWith('Fly the crew')
    const gd = goal ? Math.hypot(goal.x - me.p.x, goal.z - me.p.z) : 1e9
    if (land && goal && gd < 420) {
      // ease onto the spot whatever the nose does
      const s = Math.sin(me.yaw), c = Math.cos(me.yaw), wx = (goal.x - me.p.x) * 0.075 - me.v.x * 0.1, wz = (goal.z - me.p.z) * 0.075 - me.v.z * 0.1
      const f = -(wx * s + wz * c), r = wx * c - wz * s
      key('KeyW', f > 0.25); key('KeyS', f < -0.25); key('KeyD', r > 0.25); key('KeyA', r < -0.25); key('ShiftLeft', false)
      const want = gd > 60 ? 45 : gd > 16 ? 14 : T.text.startsWith('Set down') ? 3.4 : 0
      key('Space', me.agl < want - 2); key('KeyC', me.agl > want + 1)
    } else {
      const close = foe && range < 330
      // steer the body along the ground towards the goal, relative to the aim
      let gx = 0, gz = 0
      if (goal && (!foe || range > 330 || T.time)) { gx = (goal.x - me.p.x) / gd; gz = (goal.z - me.p.z) / gd } else if (foe) { const q = foe.mid; gx = -(q.z - me.p.z) / range * evade; gz = (q.x - me.p.x) / range * evade }
      const s = Math.sin(me.yaw), c = Math.cos(me.yaw), f = -(gx * s + gz * c), r = gx * c - gz * s
      key('KeyW', f > 0.3); key('KeyS', f < -0.3); key('KeyD', r > 0.3); key('KeyA', r < -0.3)
      key('ShiftLeft', !foe && gd > 500 || !!T.time)
      let hi = 0; const H = k.land.map.height, L = Math.max(1, me.v.length())
      for (let i = 0; i < 7; i++) hi = Math.max(hi, H(me.p.x + me.v.x * i * 0.6, me.p.z + me.v.z * i * 0.6))
      const top = T.time ? Math.max(hi + 28, goal ? goal.y : 45) : Math.max(hi + (o.high ?? 38), goal && gd < 500 ? goal.y - 30 : 0, foe && foe.spec.air ? foe.p.y - 25 : 0)
      key('Space', me.p.y < top - 3); key('KeyC', me.p.y > top + 12)
      void close; void L
    }
  }
  void last; void again
  return st
}
