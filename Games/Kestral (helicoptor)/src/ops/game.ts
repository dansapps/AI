import * as T from 'three'
import { limit, wrap } from '../aircraft'
import { G, airGlsl } from '../engine/air'
import { hours } from '../engine/sky'
import type { Stage } from '../engine/stage'
import type { Land } from '../land'
import { createBattle, difficulties, type Unit } from './battle'
import { createFx } from './fx'
import { createHud } from './hud'
import type { Models } from './models'
import { build, list, type Kit, type Mission } from './missions'
import type { Sound } from './sound'
const V = T.Vector3
export const opsKeys = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', climb: 'Space', descend: 'KeyC', sprint: 'ShiftLeft',
  rocket: 'KeyE', flare: 'KeyF', drive: 'KeyQ', view: 'KeyV',
}
export type OpsKeys = typeof opsKeys
export type Result = { id: string; won: boolean; reason: string; score: number; time: number; kills: number; accuracy: number; rank: string; best: boolean; wave: number; task: number }
export type OpsPrefs = { sens: number; invert: boolean; reduce: boolean; keys: OpsKeys; fov: number }
export const nice = (c: string) => c.replace(/^Key|^Digit/, '').replace('ShiftLeft', 'SHIFT').replace('ControlLeft', 'CTRL').toUpperCase()
export function createOps(st: Stage, land: Land, models: Models, snd: Sound, canvas: HTMLCanvasElement, prefs: OpsPrefs, end: (r: Result) => void) {
  const height = land.map.height,
    fx = createFx(st, height),
    hud = createHud(canvas, land)
  // a cool rim light that only the showcase machine wears
  const rim = new T.PointLight(0xffd2a0, 0, 70, 2)
  const fill = new T.PointLight(0xa9c3dd, 0, 55, 2)
  st.scene.add(rim, fill)
  let mission: Mission | undefined,
    task = 0,
    phase: 'off' | 'intro' | 'play' | 'dead' | 'won' = 'off',
    t = 0,
    clock = 0,
    left = 0,
    score = 0,
    mult = 1,
    combo = 0,
    kills = 0,
    fired = 0,
    landedHits = 0,
    level = 1,
    pad = false,
    view = 0,
    heat = 0,
    slow = 1,
    hitStop = 0,
    warm = 0,
    reason = '',
    checkpoint = { score: 0, time: 0 }
  const aim = { yaw: 0, pitch: -0.06 },
    down = new Set<string>(),
    mouse = { fire: false, lock: false, loose: false },
    was = { flare: false, drive: false, view: false, lock: false }
  const say = (who: string, s: string) => {
    hud.say(who, s)
    snd.radio()
  }
  const battle = createBattle(st, land, models, fx, snd, {
    kill(u: Unit, points: number) {
      if (!points || phase !== 'play') return
      kills++
      mult = Math.min(5, combo > 0 ? mult + 1 : 1)
      combo = 1
      const n = points * mult
      score += n
      battle.player.drive = Math.min(1, battle.player.drive + 0.05 + points / 3200)
      hud.pop(`+${n}  ${u.spec.name}`, u.goal ? '#ffb347' : '#e8f1ee')
      // boldness pays: every kill patches the hull a little
      if (points >= 75 && battle.player.alive) battle.player.hull = Math.min(100, battle.player.hull + (points >= 500 ? 12 : 3))
      if (points >= 200) hitStop = 0.09
      if (points >= 5000) hitStop = 0.9
    },
    hit(k) {
      landedHits++
      hud.hit(k)
    },
    hurt(n, from) {
      st.look.hit = Math.min(1, st.look.hit + 0.16 + n / 45)
      battle.shake(limit(n / 26, 0.05, 0.6))
      if (from) hud.sting(Math.atan2(-(from.x - battle.player.f.p.x), -(from.z - battle.player.f.p.z)), n)
      if (battle.player.hull < 30 && battle.player.hull + n >= 30) say('RAVEN 1', 'We are hit badly. Hull at thirty percent.')
    },
    die() {
      if (phase !== 'play') return
      phase = 'dead'
      t = 0
      reason = 'Shot down'
      hud.reset()
    },
    near() {
      if (phase !== 'play') return
      battle.player.drive = Math.min(1, battle.player.drive + 0.08)
      score += 100
      hud.pop('+100  NEAR MISS', '#9fe8c8')
    },
    say(s) {
      if (s === 'goliath-open') {
        say('COMMAND', 'Its engines are gone! The hull is open, give it everything!')
        hud.banner('ARMOR BROKEN', 'Finish it', 2.6, '#ffb347')
      } else if (s === 'aboard' && battle.player.crew < 6) hud.pop(battle.player.crew + ' ABOARD', '#9fe8c8')
    },
  })
  // rain falls around the eye, wherever it goes
  const rainU = { uAmount: { value: 0 }, uFall: { value: new V(0, -11, 0) } }
  const drop = new T.InstancedBufferGeometry()
  drop.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3))
  drop.setIndex([0, 1, 2, 0, 2, 3])
  drop.setAttribute('aAt', new T.InstancedBufferAttribute(Float32Array.from({ length: 5200 * 3 }, () => Math.random()), 3))
  const rain = new T.Mesh(
    drop,
    new T.ShaderMaterial({
      uniforms: Object.assign({}, G, rainU, { uDepthTex: st.post.D.uDepthTex, uCam: st.post.D.uCam, uPx: st.post.px }),
      transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec3 aAt;uniform vec3 uFall;uniform float uTime;varying float vA,vZ;varying vec2 vQ;void main(){vec3 b=vec3(46.,30.,46.);vec3 p=mod(aAt*b+uFall*uTime*(1.+aAt.y*.25)*3.-cameraPosition,b)-b*.5;
 vec4 a=viewMatrix*vec4(cameraPosition+p,1.),e=viewMatrix*vec4(cameraPosition+p-uFall*.062,1.);vec4 m=mix(a,e,position.y);vec2 d=normalize(e.xy/-e.z-a.xy/-a.z+1e-5);m.xy+=vec2(-d.y,d.x)*position.x*max(.009,-m.z*.0011);vZ=-m.z;vQ=vec2(position.x,position.y);vA=smoothstep(23.,9.,length(p))*smoothstep(1.2,3.,vZ);gl_Position=projectionMatrix*m;if(a.z>-.3||e.z>-.3)gl_Position=vec4(9.);}`,
      fragmentShader: airGlsl + `uniform sampler2D uDepthTex;uniform vec4 uCam;uniform vec2 uPx;uniform float uAmount;varying float vA,vZ;varying vec2 vQ;void main(){float d=textureLod(uDepthTex,gl_FragCoord.xy*uPx,0.).r;if(uCam.x*uCam.y/(uCam.y-d*(uCam.y-uCam.x))<vZ)discard;float a=vA*uAmount*(1.-vQ.x*vQ.x)*sin(vQ.y*3.14159)*.75;gl_FragColor=vec4((skyLight(vec3(0.,1.,0.))*1.5+uCloudMix.w*2.)*a,a*.5);}`,
    }),
  )
  rain.frustumCulled = false
  fx.scene.add(rain)
  // lightning
  const bolt = { t: 9, wait: 4, pts: [] as T.Vector3[], power: 0 }
  function thunder(dt: number) {
    const on = st.mood.storm > 0.5
    bolt.t += dt
    if (on && (bolt.wait -= dt) < 0) {
      bolt.wait = 3 + Math.random() * 9
      bolt.t = 0
      const c = st.camera.position,
        a = Math.random() * 6.283,
        d = 900 + Math.random() * 3600,
        x = c.x + Math.sin(a) * d,
        z = c.z + Math.cos(a) * d
      bolt.pts = []
      let px = x + (Math.random() - 0.5) * 500,
        pz = z + (Math.random() - 0.5) * 500
      for (let i = 0; i <= 16; i++) {
        const k = i / 16,
          y = 1500 * (1 - k) + Math.max(0, height(x, z)) * k
        px += (x - px) * 0.18 + (Math.random() - 0.5) * 120
        pz += (z - pz) * 0.18 + (Math.random() - 0.5) * 120
        bolt.pts.push(new V(px, y, pz))
      }
      bolt.power = limit(2200 / d, 0.5, 1.6)
      const v = bolt.pts[0].clone().sub(c).normalize()
      st.sky.dome.uBolt.value.set(v.x, v.y, v.z, 0)
      snd.thunder(d / 343, limit(1.2 - d / 4500, 0.1, 1))
    }
    const f = bolt.t < 0.6 ? bolt.power * Math.exp(-bolt.t * 9) * (Math.sin(bolt.t * 70) > -0.3 ? 1 : 0.25) : 0
    G.uCloudMix.value.w = f * 0.5
    st.sky.dome.uBolt.value.w = f * 3
    st.scene.environmentIntensity = 1 + f * 2.6
    if (bolt.t < 0.24) for (let i = 1; i < bolt.pts.length; i++) fx.streak(bolt.pts[i], bolt.pts[i - 1], 3.4, 26 * f, 32 * f, 50 * f)
  }
  const kit: Kit = {
    b: battle, land, fx, say, groups: {},
    banner(a, b, life, color) {
      hud.banner(a, b, life, color)
      snd.deep()
    },
    award(n, why) {
      score += n * mult
      hud.pop(`+${n * mult}  ${why}`, '#9fe8c8')
      snd.blip(1.4)
    },
  }
  function begin(id: string, lv: number, from = 0) {
    level = lv
    rim.intensity = 0
    fill.intensity = 0
    battle.level = difficulties[lv]
    battle.clearAll()
    hud.reset()
    for (const k in kit.groups) delete kit.groups[k]
    mission = build(id, kit)
    if (st.mood !== hours[mission.hour]) {
      st.hour(hours[mission.hour])
      land.hour()
    }
    land.enter(st)
    mission.world()
    const [x, y, z, yaw] = mission.start
    let X = x,
      Y = y,
      Z = z,
      yw = yaw
    if (from > 0) {
      // pick up the thread where it broke: earlier targets are gone
      const old = mission.tasks.slice(0, from)
      void old
      const spot = checks[id + from]
      if (spot) [X, Y, Z, yw] = spot
      const names: Record<string, string[]> = { light: ['', 'boats', 'depot', 'air', 'ridge'], gorge: ['', 'rim', 'harbor'], left: ['convoy', '', ''] }
      for (let i = 0; i < from; i++)
        for (const u of kit.groups[names[id]?.[i]] ?? []) {
          u.alive = false
          u.root.visible = false
          u.burn = 0
        }
      score = checkpoint.score
      clock = checkpoint.time
    } else {
      score = clock = 0
      kills = fired = landedHits = 0
      checkpoint = { score: 0, time: 0 }
    }
    battle.reset(X, Math.max(Y, height(X, Z) + 30), Z, yw, 38)
    battle.player.drive = from ? 0.5 : 0
    aim.yaw = yw
    aim.pitch = -0.05
    mult = 1
    combo = 0
    task = from
    phase = from ? 'play' : 'intro'
    t = 0
    slow = 1
    heat = 0
    down.clear()
    Object.assign(mouse, { fire: false, lock: false, loose: false })
    st.post.cut()
    st.look.hit = st.look.low = st.look.slow = 0
    rainU.uAmount.value = hours[mission.hour].storm
    begun(false)
    if (!from) hud.banner(mission.name.toUpperCase(), list.find((m) => m.id === id)!.place, 3.4)
    eye.set(X, Y + 6, Z + 20)
  }
  // two small screens in front of the gunner: the ground ahead, and the state of the machine
  const glassC = document.createElement('canvas')
  glassC.width = 512
  glassC.height = 224
  const gx2 = glassC.getContext('2d')!,
    glassT = new T.CanvasTexture(glassC)
  glassT.colorSpace = T.SRGBColorSpace
  const screens = new T.Mesh(new T.PlaneGeometry(0.5, 0.219), new T.MeshBasicMaterial({ map: glassT, color: new T.Color(0.75, 0.75, 0.75) }))
  screens.position.set(0, 0.515, -3.575)
  screens.rotation.x = -0.33
  screens.visible = false
  battle.player.ship.root.add(screens)
  let glassAt = 0
  function gauges(real: number) {
    if ((glassAt -= real) > 0) return
    glassAt = 0.12
    const p = battle.player,
      f = p.f,
      x = gx2,
      k = 512 / 12288,
      z = 3.4
    x.fillStyle = '#020605'
    x.fillRect(0, 0, 512, 224)
    x.save()
    x.beginPath()
    x.rect(10, 10, 236, 204)
    x.clip()
    x.translate(128, 140)
    x.rotate(f.yaw)
    x.scale(z, z)
    x.drawImage(hud.map, -(f.p.x + 6144) * k, -(f.p.z + 6144) * k)
    for (const u of battle.units) {
      if (!u.alive || u.spec.quiet || u.hp > 1e8) continue
      x.fillStyle = u.goal ? '#ffb347' : '#ff4a38'
      x.fillRect((u.p.x - f.p.x) * k - 0.9, (u.p.z - f.p.z) * k - 0.9, 1.8, 1.8)
    }
    x.restore()
    x.fillStyle = '#eafff5'
    x.beginPath()
    x.moveTo(128, 128)
    x.lineTo(136, 150)
    x.lineTo(120, 150)
    x.fill()
    x.font = '600 21px monospace'
    const rows: [string, number, string][] = [
      ['HULL', p.hull / 100, p.hull < 35 ? '#ff4a38' : '#7dffc0'], ['HEAT', p.heat, p.jam ? '#ff4a38' : '#ffb347'],
      ['RKT', p.rockets / 14, '#7dffc0'], ['MSL', p.missiles / 4, '#7dffc0'], ['FLR', p.flares / 3, '#7dffc0'],
    ]
    rows.forEach(([n, v, c], i) => {
      const y = 40 + i * 39
      x.fillStyle = '#7dffc0'
      x.fillText(n, 272, y)
      x.fillStyle = '#12382a'
      x.fillRect(336, y - 15, 160, 17)
      x.fillStyle = c
      x.fillRect(336, y - 15, 160 * limit(v, 0, 1), 17)
    })
    x.strokeStyle = '#1d4a39'
    x.lineWidth = 3
    x.strokeRect(10, 10, 236, 204)
    x.strokeRect(260, 10, 242, 204)
    glassT.needsUpdate = true
  }
  const checks: Record<string, [number, number, number, number]> = {}
  function begun(mark = true) {
    const k = mission!.tasks[task]
    left = k.time ?? 0
    if (mark) {
      const f = battle.player.f
      checks[mission!.id + task] = [f.p.x, f.p.y, f.p.z, f.yaw]
      checkpoint = { score, time: clock }
    }
    k.start?.()
  }
  const best = (id: string): { score: number; rank: string; done: boolean; wave: number } => {
    try {
      return JSON.parse(localStorage.getItem('kestrel.best.' + id + '.' + level) ?? 'null') ?? { score: 0, rank: '', done: false, wave: 0 }
    } catch {
      return { score: 0, rank: '', done: false, wave: 0 }
    }
  }
  function finish(won: boolean) {
    const m = mission!,
      acc = fired ? Math.min(1, landedHits / fired) : 0
    let bonus = 0
    if (won) bonus = Math.max(0, Math.round((m.par - clock) * 12)) + Math.round(battle.player.hull * 15) + Math.round(acc * 2500)
    score += bonus
    const goal = { light: 20000, gorge: 60000, left: 17000, stand: 50000 }[m.id] ?? 20000,
      r = score / goal,
      rank = !won && !m.endless ? '–' : r > 1.5 ? 'S' : r > 1 ? 'A' : r > 0.65 ? 'B' : r > 0.35 ? 'C' : 'D'
    const wave = m.endless ? m.tasks[0].count!()[0] : 0,
      b = best(m.id),
      top = score > b.score && (won || !!m.endless)
    if (top || won)
      try {
        localStorage.setItem('kestrel.best.' + m.id + '.' + level, JSON.stringify({ score: Math.max(b.score, score), rank: top ? rank : b.rank, done: b.done || won, wave: Math.max(b.wave, wave) }))
      } catch {}
    end({ id: m.id, won, reason, score, time: clock, kills, accuracy: acc, rank, best: top, wave, task })
  }
  const eye = new V(),
    look = new V(),
    dir = new V(),
    from = new V(),
    a = new V(),
    b = new V(),
    q = new T.Quaternion(),
    qq = new T.Quaternion(),
    e = new T.Euler(0, 0, 0, 'YXZ')
  let fov = 62,
    dist = 12
  function camera(dt: number, real: number) {
    const f = battle.player.f,
      c = st.camera,
      sp = f.v.length()
    q.setFromEuler(e.set(aim.pitch, aim.yaw, 0))
    dir.set(0, 0, -1).applyQuaternion(q)
    const inside = view === 2 && phase === 'play'
    for (const n of ['crew', 'canopy']) {
      const o = battle.player.ship.node(n)
      if (o) o.visible = !inside
    }
    st.cfg.keep = inside ? 6 : dist + 11
    screens.visible = inside
    if (inside) gauges(real)
    if (inside) {
      // over the shoulder of the front seat, through the frames
      a.set(0, 0.88, -2.98).applyQuaternion(f.q).add(f.p)
      c.position.copy(a)
      q.setFromEuler(e.set(aim.pitch, aim.yaw, f.bank * 0.72))
      c.quaternion.copy(q)
      c.near = 0.08
    } else {
      c.near = 0.5
      const far = view === 1 ? 21 : 13
      dist += (far + sp * 0.035 + (f.boosting ? 2.5 : 0) - dist) * (1 - Math.exp(-real * 5))
      // the machine sits low in the picture, the sight stays free
      a.set(0, (view === 1 ? 4.8 : 3.35) + Math.max(0, -aim.pitch - 0.1) * 5, dist).applyQuaternion(q)
      look.lerp(f.v, 1 - Math.exp(-dt * 3.4))
      a.add(f.p).addScaledVector(look, -0.045)
      a.y += 0.6
      const g = Math.max(0, height(a.x, a.z)) + 1.4
      if (a.y < g) a.y = g
      if (phase === 'intro') {
        const k = limit(t / 3.4, 0, 1),
          s = k * k * (3 - 2 * k),
          w = f.yaw + 2.5 * (1 - s) ** 1.2 + 0.0
        b.set(Math.sin(w) * (13 + 3 * s), 1.2 + 3.4 * s, Math.cos(w) * (13 + 3 * s)).add(f.p)
        a.lerp(b, 1 - limit((k - 0.72) / 0.28, 0, 1))
        c.position.copy(a)
        qq.setFromRotationMatrix(new T.Matrix4().lookAt(a, b.copy(f.p).add(new V(0, 0.4, 0)), new V(0, 1, 0)))
        qq.slerp(q, limit((k - 0.6) / 0.4, 0, 1) ** 2)
        c.quaternion.copy(qq)
      } else if (phase === 'dead' || phase === 'won') {
        const w = aim.yaw + t * 0.35,
          r = 17 + t * 2.4
        b.set(Math.sin(w) * r, 5 + t * 1.3, Math.cos(w) * r).add(f.p)
        b.y = Math.max(b.y, Math.max(0, height(b.x, b.z)) + 2)
        c.position.lerp(b, 1 - Math.exp(-real * 2.2))
        qq.setFromRotationMatrix(new T.Matrix4().lookAt(c.position, f.p, new V(0, 1, 0)))
        c.quaternion.slerp(qq, 1 - Math.exp(-real * 5))
      } else {
        c.position.copy(a)
        q.setFromEuler(e.set(aim.pitch, aim.yaw, f.bank * 0.16))
        c.quaternion.copy(q)
      }
    }
    const shake = prefs.reduce ? battle.trauma ** 2 * 0.25 : battle.trauma ** 2,
      n = performance.now() * 0.001,
      gun = mouse.fire && !battle.player.jam && phase === 'play' && !prefs.reduce ? 0.0016 : 0,
      w = (s: number, z: number) => Math.sin(n * s + z) * 0.6 + Math.sin(n * s * 1.73 + z * 2.1) * 0.4
    c.rotateX(shake * 0.05 * w(37, 1) + gun * w(90, 5))
    c.rotateY(shake * 0.05 * w(33, 2) + gun * w(83, 9))
    c.rotateZ(shake * 0.07 * w(29, 3))
    const want = (inside ? prefs.fov + 6 : prefs.fov) + (prefs.reduce ? 0 : limit(sp - 30, 0, 90) * 0.12 + (f.boosting ? 11 : 0)) - (mouse.lock ? 7 : 0)
    fov += (want - fov) * (1 - Math.exp(-real * 5))
    c.fov = fov
    c.far = 40000
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    st.look.speed = prefs.reduce ? 0 : limit((sp - 45) / 60, 0, 1)
    // hot air behind the engines
    const h = st.post.heat[0]
    b.set(0, 0.95, 5.2).applyQuaternion(f.q).add(f.p)
    const d = b.distanceTo(c.position)
    a.copy(b).project(c)
    h.set(a.x * 0.5 + 0.5, a.y * 0.5 + 0.5, (0.95 * c.projectionMatrix.elements[5]) / (2 * d) + 0.001, battle.player.alive && !inside && a.z < 1 && phase !== 'off' ? 0.0026 : 0)
  }
  function pads() {
    try {
      return [...navigator.getGamepads()].find((g) => g && g.connected && g.axes.length >= 4) ?? null
    } catch {
      return null
    }
  }
  function input(real: number) {
    const k = prefs.keys,
      on = (n: keyof OpsKeys) => (down.has(k[n]) ? 1 : 0)
    let x = on('right') - on('left'),
      y = on('forward') - on('back'),
      lift = on('climb') - on('descend'),
      boost = !!on('sprint'),
      fire = mouse.fire,
      lock = mouse.lock,
      rocket = !!on('rocket'),
      flare = !!on('flare'),
      drive = !!on('drive'),
      cam = !!on('view')
    // arrow keys turn the sight for those without a mouse
    const ax = (down.has('ArrowRight') ? 1 : 0) - (down.has('ArrowLeft') ? 1 : 0),
      ay = (down.has('ArrowUp') ? 1 : 0) - (down.has('ArrowDown') ? 1 : 0)
    aim.yaw -= ax * real * 1.7
    aim.pitch += ay * real * 1.1
    if (down.has('Enter')) fire = true
    const g = pads()
    if (g) {
      const dz = (n: number) => (Math.abs(n) < 0.14 ? 0 : (Math.sign(n) * (Math.abs(n) - 0.14)) / 0.86),
        B = (n: number) => (g.buttons[n]?.value ?? 0) > 0.35
      const gx = dz(g.axes[0]),
        gy = dz(g.axes[1]),
        rx = dz(g.axes[2]),
        ry = dz(g.axes[3])
      if (gx || gy || rx || ry || g.buttons.some((b) => b.pressed)) pad = true
      x += gx
      y -= gy
      // slower on a target
      const calm = battle.player.target ? 0.5 : 1
      aim.yaw -= rx * Math.abs(rx) * real * 3.1 * calm
      aim.pitch -= ry * Math.abs(ry) * real * 2 * calm * (prefs.invert ? -1 : 1)
      fire ||= B(7)
      lock ||= B(6)
      rocket ||= B(5)
      flare ||= B(4)
      lift += (B(0) ? 1 : 0) - (B(1) ? 1 : 0)
      boost ||= B(10) || B(2)
      drive ||= B(11)
      cam ||= B(3)
    }
    aim.yaw = wrap(aim.yaw)
    aim.pitch = limit(aim.pitch, -1.15, 0.72)
    const l = Math.hypot(x, y)
    if (l > 1) {
      x /= l
      y /= l
    }
    const loose = (was.lock && !lock) || mouse.loose
    mouse.loose = false
    was.lock = lock
    const once = (n: 'flare' | 'drive' | 'view', v: boolean) => {
      const r = v && !was[n]
      was[n] = v
      return r
    }
    return { x, y, lift: limit(lift), boost, fire, lock, loose, rocket, flare: once('flare', flare), drive: once('drive', drive), cam: once('view', cam) }
  }
  function frame(real: number) {
    if (phase === 'off' || !mission) return
    const p = battle.player,
      f = p.f
    t += real
    const i = input(real)
    const live = phase === 'play'
    if (i.cam && live) {
      view = (view + 1) % 3
      st.post.cut()
    }
    // time
    if (live && i.drive && p.drive >= 1 && p.over <= 0) {
      p.over = 1
      p.drive = 0
      snd.deep()
      hud.banner('OVERDRIVE', '', 1.1, '#ffd98a')
    }
    if (p.over > 0) p.over = Math.max(0, p.over - real / 6)
    hitStop = Math.max(0, hitStop - real)
    const want = phase === 'dead' ? 0.5 : phase === 'won' ? 0.35 : p.over > 0 ? 0.36 : hitStop > 0 ? 0.22 : 1
    slow += (want - slow) * (1 - Math.exp(-real * (want < slow ? 16 : 5)))
    const dt = Math.min(0.05, real) * slow
    fx.begin()
    if (live) {
      clock += dt
      combo = Math.max(0, combo - dt / 6)
      if (!combo) mult = 1
    }
    // the world, in steps no longer than 1/60 s
    const n = Math.max(1, Math.ceil(dt / 0.0168)),
      stick = { x: live ? i.x : 0, y: live ? i.y : phase === 'intro' ? 0.6 : 0, lift: live ? i.lift : 0, boost: live && i.boost, aimYaw: aim.yaw }
    for (let k = 0; k < n; k++) {
      const h = dt / n
      battle.move(h, stick)
      battle.update(h)
    }
    if (live && i.flare && !battle.flare()) snd.blip(0.5)
    camera(dt, real)
    from.copy(st.camera.position)
    dir.set(0, 0, -1).applyQuaternion(st.camera.quaternion)
    // look past the player's own machine
    if (view !== 2) from.addScaledVector(dir, dist + 3)
    const shotsWas = battle.shots.length
    battle.guns(dt, { fire: live && i.fire, rocket: live && i.rocket, lock: live && i.lock, loose: live && i.loose }, from, dir)
    fired += Math.max(0, battle.shots.length - shotsWas)
    battle.draw()
    thunder(real)
    fx.update(dt)
    // the task
    if (phase === 'intro' && t > 3.4) {
      phase = 'play'
      t = 0
    }
    if (live) {
      const k = mission.tasks[task]
      k.tick?.(dt)
      if (k.time) left -= dt
      const bad = k.fail?.() ?? (k.time && left <= 0 ? 'Out of time' : undefined)
      if (bad) {
        phase = 'dead'
        reason = bad
        t = 2
      } else if (k.done()) {
        if (task + 1 < mission.tasks.length) {
          task++
          score += 500
          hud.pop('+500  OBJECTIVE', '#9fe8c8')
          snd.blip(1.7)
          begun()
        } else {
          phase = 'won'
          reason = 'Mission accomplished'
          t = 0
          hud.reset()
          snd.deep()
        }
      }
      // the crew at the base patches things up
      const s = land.map.sites.base
      if (Math.hypot(f.p.x - s.x, f.p.z - s.z) < 60 && f.agl < 7 && f.v.length() < 5) {
        p.hull = Math.min(100, p.hull + 24 * dt)
        p.rockets = Math.min(14, p.rockets + 6 * dt)
        p.missiles = Math.min(4, p.missiles + dt * 1.2)
        p.flares = Math.min(3, p.flares + dt)
      }
    }
    if ((phase === 'dead' && t > 4.4) || (phase === 'won' && t > 4)) {
      const won = phase === 'won'
      phase = 'off'
      hud.clear()
      finish(won)
      return
    }
    // how hot is it
    let danger = battle.incoming().length ? 0.4 : 0
    for (const u of battle.units) if (u.alive && !u.sleep && !u.spec.still) danger += u.see ? (u.kind === 'goliath' ? 0.8 : 0.17) : u.kind === 'wasp' ? 0.13 : 0
    if (p.since < 4) danger += 0.2
    if (mission.tasks[task].time) danger = Math.max(danger, 0.75)
    heat += (limit(danger, 0, 1) - heat) * (1 - Math.exp(-real * (danger > heat ? 1.6 : 0.22)))
    const inc = battle.incoming()
    let warn = 0
    for (const m of inc) warn = Math.max(warn, limit(1.15 - m.p.distanceTo(f.p) / 900, 0.05, 1))
    snd.frame(st.camera, { load: f.load, speed: f.v.length(), alive: p.alive, inside: view === 2, heat, warn, slow: limit((1 - slow) * 1.5, 0, 1) })
    // how the picture feels
    st.look.hit = Math.max(0, st.look.hit - real * 1.5)
    st.look.low = p.alive ? limit((32 - p.hull) / 32, 0, 1) : 0
    st.look.slow = limit((1 - slow) * 1.2, 0, phase === 'play' && hitStop > 0 && p.over <= 0 ? 0.3 : 0.8)
    const wash = p.alive ? limit(1 - f.agl / 18, 0, 1) : 0
    G.uWash.value.set(f.p.x, f.p.y, f.p.z, wash)
    if (live || phase === 'intro') {
      const k = mission.tasks[task],
        boss = battle.units.find((u) => u.kind === 'goliath' && u.alive),
        parts = boss?.parts.filter((x) => x.alive).length ?? 0
      hud.draw(st.camera, battle, {
        title: mission.name,
        tasks: [{ text: k.text, count: mission.endless ? undefined : k.count?.(), state: 1 }],
        time: k.time ? left : undefined,
        marks: phase === 'intro' ? [] : k.marks(),
        score, mult, combo,
        boss: boss ? { name: 'GOLIATH', hp: boss.hp / boss.max, parts, total: 5 } : undefined,
        aimYaw: aim.yaw,
        keys: Object.fromEntries(Object.entries(prefs.keys).map(([a2, c]) => [a2, nice(c)])),
        pad, cockpit: view === 2, hot: heat,
      }, real)
    } else hud.clear()
  }
  // the machine on show behind the menu
  function parade(real: number, now: number) {
    warm += real
    const f = battle.player.f,
      [x, z] = [3100, 700],
      narrow = innerWidth / innerHeight < 1.15
    battle.player.alive = true
    battle.player.ship.root.visible = true
    f.p.set(x, 62 + Math.sin(now * 0.5) * 0.7, z)
    f.v.set(0, 0, 0)
    f.phase += real * 42
    f.pitch = -0.06 + Math.sin(now * 0.43) * 0.015
    f.bank = 0.48 + Math.sin(now * 0.31) * 0.04
    f.yaw = 2.62
    f.q.setFromEuler(f.e.set(f.pitch, f.yaw, f.bank, 'YXZ'))
    const o = battle.player.ship
    o.root.position.copy(f.p)
    o.root.quaternion.copy(f.q)
    o.spin(f.phase, 200)
    for (const n of ['crew', 'canopy']) {
      const m = o.node(n)
      if (m) m.visible = true
    }
    const c = st.camera,
      w = Math.sin(now * 0.07) * 0.17,
      r = narrow ? 30 : 19.5
    c.position.set(x - Math.cos(w) * r, 62.4 + Math.sin(now * 0.11) * 1.1, z - Math.sin(w) * r)
    fill.intensity = 2600
    fill.position.set(c.position.x, f.p.y - 1, c.position.z)
    rim.intensity = 1600
    rim.position.set(x + Math.cos(w) * 3.5, f.p.y + 4.5, z + Math.sin(w) * 3.5)
    c.fov = 42
    c.near = 0.5
    c.far = 40000
    c.lookAt(f.p.x, f.p.y - (narrow ? 5 : 0.5), f.p.z)
    c.rotateY(narrow ? 0 : 0.17)
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    st.cfg.keep = 200
    st.look.hit = st.look.low = st.look.speed = st.look.slow = 0
    G.uWash.value.w = 0
    b.set(0, 0.95, 5.2).applyQuaternion(f.q).add(f.p)
    a.copy(b).project(c)
    st.post.heat[0].set(a.x * 0.5 + 0.5, a.y * 0.5 + 0.5, (0.95 * c.projectionMatrix.elements[5]) / (2 * b.distanceTo(c.position)), 0.0022)
    rainU.uAmount.value = st.mood.storm
    fx.begin()
    thunder(real)
    fx.update(real)
    snd.frame(c, { load: 0.35, speed: 0, alive: true, inside: false, heat: 0, warn: 0, slow: 0, menu: true })
  }
  return {
    battle, fx, hud, begin, frame, parade, down, mouse, aim, best,
    render: (target: T.WebGLRenderTarget) => fx.render(target),
    look(dx: number, dy: number) {
      // some browsers now and then report a leap that no hand made
      if (Math.abs(dx) > 500 || Math.abs(dy) > 500) return
      const k = 0.0021 * prefs.sens * (st.camera.fov / 62) * (mouse.lock ? 0.75 : 1)
      aim.yaw = wrap(aim.yaw - dx * k)
      aim.pitch = limit(aim.pitch - dy * k * (prefs.invert ? -1 : 1), -1.15, 0.72)
      pad = false
    },
    retry: () => begin(mission!.id, level, checks[mission!.id + task] ? task : 0),
    again: () => begin(mission!.id, level),
    stop() {
      phase = 'off'
      battle.clearAll()
      battle.reset(3100, 62, 700, 2.62, 0)
      hud.reset()
      hud.clear()
      rainU.uAmount.value = 0
      G.uCloudMix.value.w = 0
      st.look.hit = st.look.low = st.look.slow = 0
    },
    release() {
      down.clear()
      Object.assign(mouse, { fire: false, lock: false, loose: false })
      was.lock = false
      battle.player.locks = []
    },
    show(v: boolean) {
      battle.root.visible = v
      battle.player.ship.root.visible = v
      if (!v) rim.intensity = fill.intensity = 0
    },
    get phase() { return phase },
    get mission() { return mission },
    get task() { return task },
    get score() { return score },
    get view() { return view },
    set view(v: number) { view = v },
    get level() { return level },
    get left() { return left },
  }
}
export type Ops = ReturnType<typeof createOps>
