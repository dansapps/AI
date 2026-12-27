import * as T from 'three'
import { limit, wrap } from '../aircraft'
import type { Land } from '../land'
import type { Stage } from '../engine/stage'
import type { Fx } from './fx'
import type { Sound } from './sound'
import { charred, craft, type Craft, type ModelName, type Models } from './models'
import { Flight } from './flight'
import { DUST, FIRE, GLOW, SMOKE, SPARK, WATER } from './fx'
const V = T.Vector3
type V3 = T.Vector3
export type Kind =
  | 'boar' | 'flak' | 'sam' | 'truck' | 'boat' | 'vulture' | 'wasp' | 'goliath'
  | 'fuel' | 'radar' | 'hangar' | 'barrack' | 'tower' | 'bunker' | 'box' | 'mast' | 'crane' | 'pier' | 'sandbags' | 'part'
type Spec = { name: string; hp: number; box: [number, number, number]; up: number; score: number; size: number; air?: boolean; still?: boolean; model?: ModelName; quiet?: boolean }
const spec: Record<Kind, Spec> = {
  boar: { name: 'BOAR', hp: 95, box: [1.7, 1.3, 3.3], up: 1.2, score: 150, size: 1.1, model: 'boar' },
  flak: { name: 'FLAK', hp: 75, box: [1.7, 1.5, 3.3], up: 1.4, score: 200, size: 1.1, model: 'flak' },
  sam: { name: 'SAM', hp: 60, box: [1.4, 1.6, 4.1], up: 1.6, score: 250, size: 1.5, model: 'sam' },
  truck: { name: 'TRUCK', hp: 36, box: [1.4, 1.5, 3.5], up: 1.5, score: 75, size: 1.1, model: 'truck' },
  boat: { name: 'PATROL BOAT', hp: 140, box: [2.3, 2, 7.6], up: 1.4, score: 250, size: 1.7, model: 'boat' },
  vulture: { name: 'VULTURE', hp: 165, box: [1.8, 1.5, 6], up: 0.2, score: 500, size: 1.8, air: true, model: 'vulture' },
  wasp: { name: 'WASP', hp: 9, box: [1.8, 0.8, 1.5], up: 0, score: 60, size: 0.55, air: true, model: 'wasp' },
  goliath: { name: 'GOLIATH', hp: 1500, box: [2.6, 2.6, 10.5], up: 0.2, score: 6000, size: 4.5, air: true, model: 'goliath' },
  fuel: { name: 'FUEL TANK', hp: 85, box: [5, 4, 5], up: 3.8, score: 200, size: 3, still: true },
  radar: { name: 'RADAR', hp: 190, box: [3.2, 8, 3.2], up: 8, score: 600, size: 2.4, still: true },
  hangar: { name: 'HANGAR', hp: 260, box: [9, 3.8, 12], up: 3.6, score: 400, size: 3, still: true },
  barrack: { name: 'BARRACK', hp: 120, box: [3.8, 2.4, 7.2], up: 2.2, score: 100, size: 1.8, still: true },
  tower: { name: 'WATCHTOWER', hp: 40, box: [2.2, 5.5, 2.2], up: 5.5, score: 100, size: 1, still: true },
  bunker: { name: 'BUNKER', hp: 230, box: [5, 1.8, 3.2], up: 1.4, score: 250, size: 1.8, still: true },
  box: { name: 'CONTAINER', hp: 45, box: [1.3, 1.3, 3.1], up: 1.3, score: 25, size: 0.9, still: true, quiet: true },
  mast: { name: 'ANTENNA', hp: 50, box: [0.9, 12, 0.9], up: 12, score: 100, size: 0.9, still: true, quiet: true },
  crane: { name: 'CRANE', hp: 320, box: [4.2, 6, 7], up: 6, score: 500, size: 2.4, still: true },
  pier: { name: '', hp: 1e9, box: [3, 1, 15], up: 1, score: 0, size: 1, still: true, quiet: true },
  sandbags: { name: '', hp: 40, box: [3.2, 0.6, 2], up: 0.5, score: 0, size: 0.4, still: true, quiet: true },
  part: { name: 'WEAK POINT', hp: 260, box: [1.6, 1.4, 2.2], up: 0, score: 750, size: 1.6, air: true },
}
export class Unit {
  p = new V()
  v = new V()
  yaw = 0
  pitch = 0
  bank = 0
  hp = 1
  max = 1
  alive = true
  goal = false
  root: T.Object3D
  craft?: Craft
  turret?: T.Object3D
  gun?: T.Object3D
  t = Math.random() * 10
  cool = 1 + Math.random() * 2
  burst = 0
  see = false
  look = Math.random()
  aim = 0
  path?: V3[]
  leg = 0
  speed = 0
  mode = 0
  modeT = 0
  side = Math.random() < 0.5 ? 1 : -1
  parent?: Unit
  offset = new V()
  parts: Unit[] = []
  flares = 2
  lock = 0
  burn = 0
  fall?: { spin: number; t: number }
  hurt = 0
  hide?: string
  label = ''
  sleep = false
  constructor(public kind: Kind, public spec: Spec, root: T.Object3D) {
    this.root = root
  }
  get mid() {
    return mid.set(this.p.x, this.p.y + this.spec.up, this.p.z)
  }
}
const mid = new V()
type Shot = { p: V3; v: V3; t: number; dmg: number; mine: boolean; big: number; fuse: number; color: [number, number, number] }
type Rocket = { p: V3; v: V3; t: number; mine: boolean; dmg: number; splash: number; mesh: T.Object3D; trail: ReturnType<Fx['ribbon']>; target?: Unit | 'player'; bait?: Flare; turn: number; top: number; speed: number; near: number; from?: Unit; seen: number }
type Flare = { p: V3; v: V3; t: number }
export type Man = { root: T.Object3D; p: V3; state: 'wait' | 'run' | 'in'; t: number; limbs: T.Object3D[] }
export type Level = { name: string; damage: number; aim: number; hp: number; rate: number }
export const difficulties: Level[] = [
  { name: 'Recruit', damage: 0.5, aim: 1.7, hp: 0.8, rate: 0.75 },
  { name: 'Veteran', damage: 0.85, aim: 1, hp: 1, rate: 1 },
  { name: 'Ace', damage: 1.6, aim: 0.7, hp: 1.2, rate: 1.3 },
]
export type Events = {
  kill: (u: Unit, points: number) => void
  hit: (kill: boolean) => void
  hurt: (n: number, from: V3 | null) => void
  die: () => void
  near: () => void
  say: (s: string) => void
}
export function createBattle(st: Stage, land: Land, models: Models, fx: Fx, snd: Sound, on: Events) {
  const height = land.map.height,
    root = new T.Group()
  st.scene.add(root)
  const pieces = new Map<string, T.Object3D>()
  for (const o of [...models.base.children]) pieces.set(o.name, o)
  const units: Unit[] = [],
    shots: Shot[] = [],
    rockets: Rocket[] = [],
    flares: Flare[] = [],
    wrecks: { root: T.Object3D; p: V3; t: number; size: number; v?: V3; w?: V3 }[] = [],
    men: Man[] = []
  let level = difficulties[1]
  // the player
  const me = new Flight(),
    ship = craft(models.shrike, [['rotor', 6.85, 4, '#5d6870'], ['tail', 1.1, 4, '#5d6870']])
  st.scene.add(ship.root)
  const player = {
    f: me, ship, hull: 100, alive: true, god: false, since: 9, rockets: 14, missiles: 4, flares: 3, heat: 0, jam: false,
    drive: 0, over: 0, rTimer: 0, mTimer: 0, fTimer: 0, gunT: 0, side: 1, aim: new V(), target: null as Unit | null,
    locks: [] as { u: Unit; t: number }[], warned: 0, dead: 0, spin: 0, treeT: 0, crew: 0, dist: 500, flash: 0, bump: 0,
  }
  const turret = ship.node('turret')!,
    gun = ship.node('gun')!
  const a = new V(),
    b = new V(),
    c = new V(),
    d = new V(),
    q = new T.Quaternion(),
    e = new T.Euler(0, 0, 0, 'YXZ'),
    m4 = new T.Matrix4()
  const rnd = (n: number) => (Math.random() * 2 - 1) * n
  // a straight look past the mountains
  function clear(from: V3, to: V3) {
    const dx = to.x - from.x,
      dy = to.y - from.y,
      dz = to.z - from.z,
      n = Math.min(26, Math.ceil(Math.hypot(dx, dz) / 45))
    for (let i = 1; i < n; i++) {
      const t = i / n
      if (from.y + dy * t < height(from.x + dx * t, from.z + dz * t) + 1) return false
    }
    return true
  }
  function add(kind: Kind, x: number, z: number, yaw = 0, o: Partial<Unit> & { y?: number } = {}) {
    const s = spec[kind]
    let r: T.Object3D, k: Craft | undefined
    if (s.model) {
      const rotors: [string, number, number, string][] =
        kind === 'vulture' ? [['rotor', 7.4, 5, '#7a1410'], ['tailblades', 1.2, 3, '#7a1410']]
        : kind === 'goliath' ? [['rotor', 10.5, 4, '#7a1410'], ['rotor2', 10.5, 4, '#7a1410']]
        : []
      k = craft(models[s.model], rotors)
      r = k.root
    } else if (kind === 'part') r = new T.Group()
    else r = pieces.get(kind)!.clone(true)
    r.position.set(0, 0, 0)
    root.add(r)
    const u = new Unit(kind, s, r)
    u.craft = k
    u.turret = k?.node('turret')
    u.gun = k?.node('gun')
    u.hp = u.max = s.hp * (s.still ? 1 : level.hp)
    const y = height(x, z)
    u.p.set(x, o.y ?? (s.air ? y + 60 : kind === 'boat' ? 0 : y), z)
    delete o.y
    u.yaw = yaw
    u.label = s.name
    Object.assign(u, o)
    units.push(u)
    pose(u)
    return u
  }
  function pose(u: Unit) {
    if (u.parent) {
      a.copy(u.offset).applyQuaternion(u.parent.root.quaternion).add(u.parent.p)
      u.p.copy(a)
      return
    }
    u.root.position.copy(u.p)
    if (!u.spec.air && !u.spec.still && u.kind !== 'boat') {
      // wheels and tracks lie on the slope
      const n = 2.4,
        sn = Math.sin(u.yaw),
        cs = Math.cos(u.yaw),
        f = height(u.p.x - sn * n, u.p.z - cs * n) - height(u.p.x + sn * n, u.p.z + cs * n),
        l = height(u.p.x + cs * n, u.p.z - sn * n) - height(u.p.x - cs * n, u.p.z + sn * n)
      u.pitch += (Math.atan2(f, 2 * n) - u.pitch) * 0.2
      u.bank += (Math.atan2(l, 2 * n) - u.bank) * 0.2
    }
    u.root.quaternion.setFromEuler(e.set(u.pitch, u.yaw, u.bank))
  }
  // the first box that a short straight line meets, as a share of its length
  const inv = new T.Quaternion()
  function meets(u: Unit, from: V3, to: V3, grow: number) {
    const B = u.spec.box
    inv.setFromEuler(e.set(0, u.parent ? u.parent.yaw : u.yaw, 0)).invert()
    c.set(from.x - u.p.x, from.y - u.p.y - u.spec.up, from.z - u.p.z)
    d.set(to.x - from.x, to.y - from.y, to.z - from.z)
    const far = d.length() + Math.max(...B) + grow
    if (c.lengthSq() > far * far * 1.8 + 400) return -1
    c.applyQuaternion(inv)
    d.applyQuaternion(inv)
    let lo = 0,
      hi = 1
    const C = [c.x, c.y, c.z],
      D = [d.x, d.y, d.z]
    for (let i = 0; i < 3; i++) {
      const h = B[i] + grow
      if (Math.abs(D[i]) < 1e-6) {
        if (Math.abs(C[i]) > h) return -1
        continue
      }
      let t0 = (-h - C[i]) / D[i],
        t1 = (h - C[i]) / D[i]
      if (t0 > t1) [t0, t1] = [t1, t0]
      lo = Math.max(lo, t0)
      hi = Math.min(hi, t1)
      if (lo > hi) return -1
    }
    return lo
  }
  function hurt(u: Unit, n: number, mine: boolean, from?: V3) {
    if (!u.alive || u.hp > 1e8) return
    if (mine && player.over > 0) n *= 1.5
    // the giant is only soft once its engines are gone
    if (u.kind === 'goliath' && u.parts.some((p) => p.alive && p.hide)) n *= 0.12
    u.hp -= n
    u.hurt = 1
    u.sleep = false
    if (mine) on.hit(u.hp <= 0)
    if (u.hp <= 0) kill(u, mine, from)
  }
  function wreck(u: Unit, burn = 26) {
    u.root.traverse((o) => {
      const m = o as T.Mesh
      if (m.isMesh) m.material = Array.isArray(m.material) ? m.material : charred(m.material as T.Material)
    })
    u.burn = burn
  }
  function toss(o: T.Object3D | undefined, p: V3, up: number, size: number) {
    if (!o) return
    o.updateWorldMatrix(true, false)
    st.scene.attach(o)
    wrecks.push({ root: o, p: o.position, t: 14, size, v: new V(rnd(6), up, rnd(6)), w: new V(rnd(4), rnd(3), rnd(4)) })
    void p
  }
  function kill(u: Unit, mine: boolean, from?: V3) {
    u.alive = false
    u.hp = 0
    const s = u.spec.size,
      p = u.mid.clone()
    if (!u.spec.quiet || u.spec.score) on.kill(u, mine ? u.spec.score : 0)
    if (u.kind === 'part') {
      fx.explode(p, s)
      snd.boom(p, s)
      const host = u.parent!
      u.burn = 60
      if (u.hide) toss(host.craft?.node(u.hide), p, 9, 1)
      host.hurt = 1
      if (!host.parts.some((x) => x.alive && x.burn >= 0 && x.hide)) on.say('goliath-open')
      return
    }
    fx.explode(p, s, u.kind === 'boat')
    snd.boom(p, s)
    splashHurt(p, 5 + s * 4.5, u.kind === 'fuel' ? 130 : 30 * s, mine, u)
    if (u.kind === 'fuel') {
      // it goes up in stages
      for (let i = 0; i < 3; i++)
        setTimeout(() => {
          if (!root.parent) return
          const w = p.clone().add(new V(rnd(5), 2 + i * 4, rnd(5)))
          fx.explode(w, 1.6 + Math.random())
          snd.boom(w, 2)
        }, 160 + i * 230)
    }
    if (u.kind === 'vulture' || u.kind === 'goliath') {
      u.fall = { spin: (u.kind === 'goliath' ? 0.5 : 3.2) * u.side, t: 0 }
      wreck(u, 99)
      for (const x of u.parts) x.alive = false
      return
    }
    if (u.kind === 'wasp') {
      u.root.visible = false
      u.burn = 0
      return
    }
    if (u.kind === 'boar' || u.kind === 'flak') toss(u.turret, p, 11 + Math.random() * 7, 1)
    if (u.kind === 'tower' || u.kind === 'box' || u.kind === 'mast' || u.kind === 'sandbags') {
      u.root.visible = u.kind === 'box'
      for (let i = 0; i < 9; i++) fx.piece(p, 1)
    } else if (u.spec.still) {
      u.root.scale.y = u.kind === 'fuel' ? 0.3 : 0.5
      u.root.rotation.z = rnd(0.06)
    }
    void from
    wreck(u, u.kind === 'fuel' || u.kind === 'radar' ? 70 : 32)
  }
  function splashHurt(p: V3, r: number, dmg: number, mine: boolean, skip?: Unit) {
    for (const u of units) {
      if (!u.alive || u === skip) continue
      const k = u.mid.distanceTo(p) - Math.max(u.spec.box[0], u.spec.box[2]) * 0.7
      if (k < r) {
        // let chains run through the depot one after the other
        const n = dmg * limit(1 - Math.max(0, k) / r, 0.15, 1)
        if (skip && u.spec.still) setTimeout(() => hurt(u, n, mine), 180 + Math.random() * 420)
        else hurt(u, n, mine)
      }
    }
    if (!mine) {
      const k = me.p.distanceTo(p) - 3
      if (k < r) wound(dmg * limit(1 - Math.max(0, k) / r, 0, 1), p)
    }
  }
  function wound(n: number, from: V3 | null) {
    if (!player.alive || player.god) return
    n *= level.damage * (player.over > 0 ? 0.5 : 1)
    player.hull -= n
    player.since = 0
    on.hurt(n, from)
    if (player.hull <= 0) {
      player.hull = 0
      player.alive = false
      player.dead = 0
      player.spin = Math.random() < 0.5 ? -1 : 1
      fx.explode(me.p, 1.2)
      snd.boom(me.p, 1.5)
      on.die()
    }
  }
  function shoot(p: V3, dir: V3, speed: number, dmg: number, mine: boolean, big = 1, fuse = 0) {
    if (shots.length > 420) return
    shots.push({ p: p.clone(), v: dir.clone().normalize().multiplyScalar(speed), t: 0, dmg, mine, big, fuse, color: mine ? [9, 4.2, 1.1] : big > 2 ? [12, 5, 2] : [1.6, 8, 2.2] })
  }
  const missile = pieces.get('missile')!
  function launch(p: V3, v: V3, o: Partial<Rocket> & { mine: boolean }) {
    const mesh = missile.clone(true)
    mesh.scale.setScalar(o.top && o.top > 100 && !o.mine ? 2.1 : o.target ? 1.15 : 0.62)
    root.add(mesh)
    const r: Rocket = { p: p.clone(), v: v.clone(), t: 0, dmg: 45, splash: 9, mesh, trail: fx.ribbon(o.target ? 0.75 : 0.42, o.target ? 2.6 : 1.5), turn: 0, top: 220, speed: v.length(), near: 1e9, seen: 0, ...o }
    rockets.push(r)
    fx.flash(p, 1400, 14)
    return r
  }
  function flare() {
    if (player.flares < 1 || !player.alive) return false
    player.flares--
    for (let i = 0; i < 10; i++) {
      const s = i % 2 ? 1 : -1,
        k = Math.floor(i / 2)
      a.set(s * (13 + k * 2.4), 3 - k * 2.2, 5 + k * 3.2).applyQuaternion(me.q).add(me.v)
      b.set(s * 0.7, 0.2, 2.8).applyQuaternion(me.q).add(me.p)
      flares.push({ p: b.clone(), v: a.clone(), t: -k * 0.09 })
    }
    snd.flare()
    // seekers that already look at us take the bait
    for (const r of rockets) if (r.target === 'player' && Math.random() < 0.9) r.bait = flares[flares.length - 1 - Math.floor(Math.random() * 8)]
    return true
  }
  // what lies under the sight, with a little help on moving targets
  function look(from: V3, dir: V3) {
    let best = 2600
    for (let t = 12; t < 2600; t += 8 + t * 0.022) {
      const x = from.x + dir.x * t,
        z = from.z + dir.z * t
      if (from.y + dir.y * t < Math.max(0, height(x, z))) {
        let lo = t - (8 + t * 0.022),
          hi = t
        for (let i = 0; i < 7; i++) {
          const m = (lo + hi) / 2
          if (from.y + dir.y * m < Math.max(0, height(from.x + dir.x * m, from.z + dir.z * m))) hi = m
          else lo = m
        }
        best = hi
        break
      }
    }
    b.copy(dir).multiplyScalar(2600).add(from)
    player.target = null
    let pull = 9
    for (const u of units) {
      if (!u.alive || u.hp > 1e8 || (u.kind === 'goliath' && u.parts.some((x) => x.alive))) continue
      const h = meets(u, from, b, 0.6)
      if (h >= 0 && h * 2600 < best) {
        best = h * 2600
        player.target = u
        pull = 0
      }
    }
    if (!player.target)
      for (const u of units) {
        if (!u.alive || u.spec.quiet || u.sleep) continue
        a.copy(u.mid).sub(from)
        const l = a.length()
        if (l > best + 30 || l > 1500) continue
        const off = Math.acos(limit(a.dot(dir) / l, -1, 1)),
          tol = 0.02 + Math.max(u.spec.box[0], 2) / l
        if (off < tol && off / tol < pull) {
          pull = off / tol
          player.target = u
        }
      }
    player.dist = best
    player.aim.copy(dir).multiplyScalar(best).add(from)
    const u = player.target as Unit | null
    if (u) {
      a.copy(u.mid)
      const t = a.distanceTo(me.p) / 640
      player.aim.copy(a.addScaledVector(u.v, t))
      player.dist = u.mid.distanceTo(me.p)
    }
  }
  const muzzle = new V(),
    way = new V()
  function guns(dt: number, k: { fire: boolean; rocket: boolean; lock: boolean; loose: boolean }, from: V3, dir: V3) {
    look(from, dir)
    // point the turret
    a.copy(player.aim).sub(me.p).applyQuaternion(q.copy(me.q).invert())
    const y = Math.atan2(-a.x, -a.z),
      pch = Math.atan2(a.y + 1.1, Math.hypot(a.x, a.z))
    turret.rotation.y += wrap(limit(y, -2, 2) - turret.rotation.y) * (1 - Math.exp(-dt * 22))
    gun.rotation.x += (limit(pch, -1.1, 0.32) - gun.rotation.x) * (1 - Math.exp(-dt * 22))
    ship.root.updateMatrixWorld()
    gun.localToWorld(muzzle.set(0, 0.02, -1.75))
    player.heat = Math.max(0, player.heat - dt * (k.fire && !player.jam ? 0 : 0.42))
    if (player.jam && player.heat < 0.3) player.jam = false
    player.gunT -= dt
    player.flash = Math.max(0, player.flash - dt * 20)
    if (k.fire && !player.jam && player.alive) {
      const hot = player.over > 0
      while (player.gunT <= 0) {
        player.gunT += hot ? 0.048 : 0.082
        way.copy(player.aim).sub(muzzle).normalize()
        way.x += rnd(0.0042)
        way.y += rnd(0.0042)
        way.z += rnd(0.0042)
        shoot(muzzle, way, 640, 8, true)
        player.heat = Math.min(1, player.heat + (hot ? 0 : 0.0152))
        player.flash = 1
        fx.emit(GLOW, muzzle.x, muzzle.y, muzzle.z, me.v.x, me.v.y, me.v.z, 0.05, 1.5, 2.6, 9, 0)
        fx.emit(FIRE, muzzle.x + way.x * 0.6, muzzle.y + way.y * 0.6, muzzle.z + way.z * 0.6, me.v.x + way.x * 22, me.v.y + way.y * 22, me.v.z + way.z * 22, 0.07, 0.24, 0.7, 2.6, 2)
        if (Math.random() < 0.5) fx.emit(SMOKE, muzzle.x, muzzle.y, muzzle.z, me.v.x * 0.8 + way.x * 9, me.v.y, me.v.z * 0.8 + way.z * 9, 0.6, 0.25, 1.3, 0.75, 1.5, 0.6)
        a.set(0.4, -0.2, 0.4).applyQuaternion(me.q)
        fx.emit(SPARK, muzzle.x, muzzle.y, muzzle.z, me.v.x + a.x * 8, me.v.y + 1, me.v.z + a.z * 8, 0.5, 0.03, 0.02, 0.5, 0.4, -10)
        snd.gun(hot)
        if (player.heat >= 1) {
          player.jam = true
          snd.jam()
          break
        }
      }
      fx.flash(muzzle, 420, 30)
    } else player.gunT = Math.max(player.gunT, 0)
    // rockets
    player.rTimer -= dt
    if (k.rocket && player.rockets >= 1 && player.rTimer <= 0 && player.alive) {
      player.rTimer = player.over > 0 ? 0.07 : 0.135
      player.rockets--
      player.side *= -1
      a.set(player.side * 1.25, -0.6, -1.2).applyQuaternion(me.q).add(me.p)
      way.copy(player.aim).sub(a).normalize()
      way.x += rnd(0.008)
      way.y += rnd(0.008) + player.dist * 0.000004
      way.z += rnd(0.008)
      launch(a, b.copy(way).multiplyScalar(90).addScaledVector(me.v, 0.7), { mine: true, dmg: 48, splash: 11, top: 330, turn: 0 }).speed = 90
      snd.rocket()
      shake(0.12)
    }
    if (!k.rocket) player.rockets = Math.min(14, player.rockets + dt * 1.15)
    player.missiles = Math.min(4, player.missiles + dt / 7)
    player.flares = Math.min(3, player.flares + dt / 11)
    // missiles: hold to lock, let go to fire
    player.locks = player.locks.filter((l) => l.u.alive && inCone(l.u, from, dir, 0.42))
    if (k.lock && player.alive) {
      const room = Math.floor(player.missiles)
      player.mTimer -= dt
      if (player.locks.length < room && player.mTimer <= 0) {
        let pick: Unit | null = null,
          score = 1e9
        for (const u of units) {
          if (!u.alive || u.spec.quiet || u.hp > 1e8 || (u.kind === 'goliath' && u.parts.some((x) => x.alive))) continue
          const n = player.locks.filter((l) => l.u === u).length
          if (n && (u.max < 150 || n > 2)) continue
          if (!inCone(u, from, dir, 0.2)) continue
          a.copy(u.mid).sub(from)
          const l = a.length(),
            off = Math.acos(limit(a.dot(dir) / l, -1, 1)),
            w = off * 9 + l / 2400 + n * 0.8 - (u.goal ? 0.15 : 0) - (u.spec.still ? 0 : 0.3)
          if (w < score && clear(me.p, u.mid)) {
            score = w
            pick = u
          }
        }
        if (pick) {
          player.locks.push({ u: pick, t: 0 })
          player.mTimer = 0.26
          snd.lock(player.locks.length)
        }
      }
      for (const l of player.locks) l.t += dt
    } else player.mTimer = 0
    if (k.loose) {
      player.locks.forEach((l, i) => {
        if (player.missiles < 1) return
        player.missiles--
        const s = i % 2 ? 1 : -1
        a.set(s * 1.98, -0.6 - (i >> 1) * 0.2, -0.8).applyQuaternion(me.q).add(me.p)
        b.set(s * 9, 5 + i * 2, -34).applyQuaternion(me.q).add(me.v)
        launch(a, b, { mine: true, dmg: 170, splash: 10, target: l.u, turn: 3.6, top: 230 })
      })
      if (player.locks.length) {
        snd.missile()
        shake(0.25)
      }
      player.locks = []
    }
  }
  function inCone(u: Unit, from: V3, dir: V3, w: number) {
    a.copy(u.mid).sub(from)
    const l = a.length()
    return l < 2300 && a.dot(dir) / l > Math.cos(w)
  }
  let trauma = 0
  const shake = (n: number) => (trauma = Math.min(1, trauma + n))
  const lead = new V()
  // where to aim so that the shot and the player meet, wide of the mark by an honest amount
  function leadOn(u: Unit, from: V3, speed: number, miss: number) {
    const t = from.distanceTo(me.p) / speed
    lead.copy(me.p).addScaledVector(me.v, t * 0.94)
    const w = miss * level.aim * (1 + me.v.length() / 70) * (from.distanceTo(me.p) / 300) * (1.7 - 0.7 * Math.min(1, u.aim / 4))
    lead.x += rnd(w)
    lead.y += rnd(w * 0.8)
    lead.z += rnd(w)
    return lead
  }
  function point(u: Unit, to: V3, dt: number, rate: number) {
    if (!u.turret) return 0
    a.copy(to).sub(u.p)
    a.applyQuaternion(q.copy(u.root.quaternion).invert())
    const y = Math.atan2(-a.x, -a.z),
      off = wrap(y - u.turret.rotation.y)
    u.turret.rotation.y += limit(off, -rate * dt, rate * dt)
    if (u.gun) u.gun.rotation.x += limit(limit(Math.atan2(a.y - 2, Math.hypot(a.x, a.z)), -0.5, 1.3) - u.gun.rotation.x, -rate * dt, rate * dt)
    return Math.abs(off)
  }
  const mz = new V()
  function muzzleOf(u: Unit, z: number, x = 0) {
    u.root.updateMatrixWorld(true)
    return (u.gun ?? u.root).localToWorld(mz.set(x, 0, -z))
  }
  function think(u: Unit, dt: number) {
    const range = me.p.distanceTo(u.p)
    u.look -= dt
    if (u.look <= 0) {
      u.look = 0.35 + Math.random() * 0.2
      u.see = player.alive && range < 1900 && clear(b.copy(u.mid).setY(u.p.y + u.spec.up + 2), me.p)
    }
    u.aim = u.see ? u.aim + dt : Math.max(0, u.aim - dt * 2)
    u.cool -= dt * level.rate
    const s = u.spec
    // driving and sailing
    if (u.path && u.speed) {
      const to = u.path[u.leg]
      a.copy(to).sub(u.p).setY(0)
      const l = a.length()
      if (l < 9) {
        u.leg++
        if (u.leg >= u.path.length) {
          if (u.kind === 'boat') u.leg = 0
          else {
            u.path = undefined
            u.v.set(0, 0, 0)
          }
        }
      } else {
        const want = Math.atan2(-a.x, -a.z),
          off = wrap(want - u.yaw)
        u.yaw += limit(off, -(u.kind === 'boat' ? 0.5 : 1.1) * dt, (u.kind === 'boat' ? 0.5 : 1.1) * dt)
        const go = u.speed * limit(1.2 - Math.abs(off), 0.25, 1)
        u.v.set(-Math.sin(u.yaw) * go, 0, -Math.cos(u.yaw) * go)
        u.p.addScaledVector(u.v, dt)
        if (u.kind === 'boat') {
          u.p.y = Math.sin(u.t * 1.3) * 0.12
          u.pitch = 0.05 + Math.sin(u.t * 1.7) * 0.02
          u.bank = -limit(off, -0.4, 0.4) * 0.35 + Math.sin(u.t) * 0.02
          if (range < 1400) {
            b.set(0, 0, 6.6).applyQuaternion(u.root.quaternion).add(u.p)
            if (Math.random() < dt * 34) fx.emit(WATER, b.x + rnd(1.4), 0.3, b.z + rnd(1.4), rnd(1.4), 2 + Math.random() * 2, rnd(1.4), 1.5, 0.7, 2.6, 1, 0.6, -3)
            b.set(0, 0.2, -6).applyQuaternion(u.root.quaternion).add(u.p)
            for (const sd of [-1, 1]) if (Math.random() < dt * 20) fx.emit(WATER, b.x, 0.5, b.z, Math.cos(u.yaw) * sd * 5, 3 + Math.random() * 2, -Math.sin(u.yaw) * sd * 5, 0.9, 0.4, 1.8, 1, 0.5, -8)
          }
        } else {
          u.p.y = height(u.p.x, u.p.z)
          if (range < 900 && Math.random() < dt * 16) fx.emit(DUST, u.p.x - u.v.x * 0.35, u.p.y + 0.5, u.p.z - u.v.z * 0.35, rnd(1), 1.2, rnd(1), 2.4, 0.9, 4.2, 1, 0.8, 0.3)
        }
      }
    } else if (u.kind === 'boat') u.p.y = Math.sin(u.t * 1.3) * 0.12
    if (u.sleep) return
    const reach = u.kind === 'flak' ? 1250 : u.kind === 'sam' ? 1800 : 850
    if (!u.see || range > reach) {
      u.burst = 0
      return
    }
    if (u.kind === 'boar' || u.kind === 'boat') {
      const off = point(u, me.p, dt, 1.6)
      if (off < 0.12 && u.cool <= 0) {
        if (u.burst === 0) u.burst = u.kind === 'boat' ? 14 : 9
        u.burst--
        u.cool = u.burst ? 0.11 : 1.5 + Math.random() * 1.6
        const p = muzzleOf(u, u.kind === 'boat' ? 2 : 3.1, u.kind === 'boat' ? (u.burst % 2 ? 0.12 : -0.12) : 0)
        shoot(p, b.copy(leadOn(u, p, 340, 5.5)).sub(p), 340, 3.1, false)
        fx.emit(GLOW, p.x, p.y, p.z, 0, 0, 0, 0.06, 1.6, 2.4, 7, 0)
        snd.enemyGun(p)
        // now and then the big one, at those who sit still
        if (u.kind === 'boar' && u.burst === 0 && me.v.length() < 26 && u.aim > 3) {
          shoot(p, b.copy(leadOn(u, p, 250, 2.6)).sub(p), 250, 19, false, 5)
          fx.explode(p.clone(), 0.18)
          snd.cannon(p)
        }
      }
    } else if (u.kind === 'flak') {
      const off = point(u, me.p, dt, 1.9)
      if (off < 0.15 && u.cool <= 0) {
        if (u.burst === 0) u.burst = 12
        u.burst--
        u.cool = u.burst ? 0.1 : 1.3 + Math.random()
        const p = muzzleOf(u, 2.8, u.burst % 2 ? 0.98 : -0.98),
          t = leadOn(u, p, 420, 9)
        // shells burst at the height of the target
        shoot(p, b.copy(t).sub(p), 420, 3.4, false, 1.5, p.distanceTo(t) / 420 + rnd(0.05))
        fx.emit(GLOW, p.x, p.y, p.z, 0, 0, 0, 0.06, 2.2, 3, 9, 0)
        snd.enemyGun(p, true)
      }
    } else if (u.kind === 'sam') {
      point(u, me.p, dt, 0.9)
      u.lock = u.aim
      if (u.aim > 2.1 && u.cool <= 0 && me.agl > 12 && rockets.filter((r) => r.target === 'player').length < 3) {
        u.cool = 8 + Math.random() * 4
        u.aim = 0.4
        const p = muzzleOf(u, 1.6, rnd(0.4)).clone()
        b.copy(me.p).sub(p).normalize().multiplyScalar(45)
        b.y += 24
        launch(p, b, { mine: false, target: 'player', dmg: 34, splash: 13, turn: 1.5, top: 165, from: u })
        for (let i = 0; i < 9; i++) fx.emit(DUST, p.x, p.y, p.z, rnd(7), rnd(2) + 1, rnd(7), 1.8, 1, 4.5, 1, 1.5, 0.4)
        snd.samLaunch(p)
      }
    }
    void s
  }
  function hunt(u: Unit, dt: number) {
    // enemy helicopters
    const boss = u.kind === 'goliath',
      to = b.copy(me.p).sub(u.p),
      range = to.length(),
      flat = Math.hypot(to.x, to.z) || 1
    u.look -= dt
    if (u.look <= 0) {
      u.look = 0.3
      u.see = player.alive && range < 1700 && clear(u.p, me.p)
    }
    u.aim = u.see ? u.aim + dt : 0
    u.modeT -= dt
    if (u.modeT <= 0) {
      u.mode = boss ? 1 : range > 520 ? 0 : [1, 1, 2, 3][Math.floor(Math.random() * 4)]
      u.modeT = 3 + Math.random() * 3.5
      if (Math.random() < 0.6) u.side *= -1
    }
    const ux = to.x / flat,
      uz = to.z / flat
    const want = a.set(0, 0, 0)
    if (boss) {
      const keep = 330
      want.set(ux * (flat > keep ? 26 : -18) - uz * u.side * 22, 0, uz * (flat > keep ? 26 : -18) + ux * u.side * 22)
    } else if (u.mode === 0) want.set(ux * 58, 0, uz * 58)
    else if (u.mode === 1) want.set(-uz * u.side * 38 + ux * (flat > 260 ? 16 : -14), 0, ux * u.side * 38 + uz * (flat > 260 ? 16 : -14))
    else if (u.mode === 2) want.set(ux * 50, 0, uz * 50)
    else want.set(-ux * 46 - uz * u.side * 30, 0, -uz * 46 + ux * u.side * 30)
    if (u.path && !u.see) {
      const g = u.path[u.leg]
      want.copy(g).sub(u.p).setY(0)
      if (want.length() < 80) u.leg = (u.leg + 1) % u.path.length
      want.setLength(boss ? 26 : 50)
    }
    // stay off the ground, off each other, and near the height of the target
    let floor = 0
    for (let i = 0; i <= 4; i++) floor = Math.max(floor, height(u.p.x + u.v.x * i * 0.7, u.p.z + u.v.z * i * 0.7))
    const level2 = Math.max(floor + (boss ? 75 : 34), me.p.y + (boss ? 25 : u.mode === 2 ? 6 : 14) + Math.sin(u.t * 0.6) * 9)
    want.y = limit((level2 - u.p.y) * 0.9, -20, 24)
    for (const o of units)
      if (o !== u && o.alive && o.spec.air && !o.parent) {
        c.copy(u.p).sub(o.p)
        const l = c.length()
        if (l < 45) want.addScaledVector(c, ((45 - l) / Math.max(l, 1)) * 1.4)
      }
    want.sub(u.v)
    const push = want.multiplyScalar(boss ? 0.5 : 1.25).clampLength(0, boss ? 9 : 23)
    u.v.addScaledVector(push, dt)
    u.p.addScaledVector(u.v, dt)
    const face = u.see || range < 700 ? Math.atan2(-to.x, -to.z) : Math.atan2(-u.v.x, -u.v.z)
    const turn = limit(wrap(face - u.yaw) * 2.2, boss ? -0.4 : -1.7, boss ? 0.4 : 1.7)
    u.yaw = wrap(u.yaw + turn * dt)
    const sn = Math.sin(u.yaw),
      cs = Math.cos(u.yaw),
      fw = -(push.x * sn + push.z * cs),
      lt = push.x * cs - push.z * sn,
      soft = 1 - Math.exp(-dt * (boss ? 1.6 : 4))
    u.pitch += (limit(-fw * 0.018 - 0.03, -0.5, 0.4) - u.pitch) * soft
    u.bank += (limit(-lt * 0.024 + turn * 0.12, -0.7, 0.7) - u.bank) * soft
    u.root.position.copy(u.p)
    u.root.quaternion.setFromEuler(e.set(u.pitch, u.yaw, u.bank))
    u.craft!.spin(u.t * (boss ? 24 : 38), 400)
    if (u.hp < u.max * 0.45 && Math.random() < dt * 24) fx.emit(SMOKE, u.p.x, u.p.y + 1, u.p.z, rnd(2), 2, rnd(2), 1.8, 0.8, 3.4, 0.1, 1, 0.8)
    u.cool -= dt * level.rate
    const nose = Math.abs(wrap(Math.atan2(-to.x, -to.z) - u.yaw))
    if (!boss) {
      point(u, me.p, dt, 3)
      if (u.see && nose < 0.6 && range < 950 && u.cool <= 0) {
        if (u.burst === 0) {
          u.burst = Math.random() < 0.3 && range > 150 ? 104 : 12
        }
        if (u.burst > 100) {
          u.burst--
          u.cool = u.burst === 100 ? ((u.burst = 0), 2.6) : 0.2
          c.set(u.burst % 2 ? 1.7 : -1.7, -0.5, -1).applyQuaternion(u.root.quaternion).add(u.p)
          const t = leadOn(u, c, 190, 7)
          launch(c, a.copy(t).sub(c).normalize().multiplyScalar(110), { mine: false, dmg: 13, splash: 9, top: 210, turn: 0 })
          snd.rocket(c)
        } else {
          u.burst--
          u.cool = u.burst ? 0.075 : 1.2 + Math.random() * 1.4
          const p = muzzleOf(u, 1.5)
          shoot(p, a.copy(leadOn(u, p, 420, 5)).sub(p), 420, 2.5, false)
          fx.emit(GLOW, p.x, p.y, p.z, u.v.x, u.v.y, u.v.z, 0.05, 1.3, 2, 7, 0)
          snd.enemyGun(p)
        }
      }
    } else {
      // the giant: three gun mounts, salvos of missiles, swarms of drones
      for (const x of u.parts) pose(x)
      for (const [i, nm] of ['turret', 'turret2', 'turret3'].entries()) {
        const part = u.parts.find((x) => x.label === nm)
        if (part && !part.alive) continue
        const t = u.craft!.node(nm),
          g = u.craft!.node('gun' + nm.slice(6))
        if (!t || !g) continue
        c.copy(me.p).sub(u.p).applyQuaternion(q.copy(u.root.quaternion).invert()).sub(t.position)
        t.rotation.y += limit(wrap(Math.atan2(-c.x, -c.z) - t.rotation.y), -2 * dt, 2 * dt)
        g.rotation.x = limit(Math.atan2(c.y, Math.hypot(c.x, c.z)), -1.2, 1.2)
        if (!u.see || range > 900) continue
        const beat = (u.t * level.rate + i * 1.35) % 4.2
        if (beat < 1.5 && Math.floor(beat * 11) !== Math.floor((beat - dt * level.rate) * 11)) {
          u.root.updateMatrixWorld(true)
          const p = g.localToWorld(mz.set(rnd(0.15), 0, -2.6))
          shoot(p, a.copy(leadOn(u, p, 380, 7)).sub(p), 380, 2.7, false, 1.4)
          fx.emit(GLOW, p.x, p.y, p.z, u.v.x, u.v.y, u.v.z, 0.05, 2, 3, 8, 0)
          snd.enemyGun(p, true)
        }
      }
      if (u.see && u.cool <= 0 && u.aim > 1.5) {
        const wasps = units.filter((x) => x.kind === 'wasp' && x.alive).length
        if (u.mode === 9 || wasps > 3) {
          u.mode = 1
          for (let i = 0; i < 4; i++) {
            c.set((i % 2 ? 1 : -1) * (3.4 + (i >> 1) * 2.4), -0.4, -2).applyQuaternion(u.root.quaternion).add(u.p)
            a.set((i % 2 ? 1 : -1) * 16, 14 + i * 4, -30).applyQuaternion(u.root.quaternion).add(u.v)
            launch(c, a, { mine: false, target: 'player', dmg: 20, splash: 11, turn: 1.35, top: 135, from: u })
          }
          snd.samLaunch(u.p)
          u.cool = 10
        } else {
          u.mode = 9
          for (let i = 0; i < 3; i++) {
            c.set(rnd(3), -3, 6 + i * 2).applyQuaternion(u.root.quaternion).add(u.p)
            add('wasp', c.x, c.z, u.yaw, { y: c.y })
          }
          u.cool = 6
        }
      }
    }
  }
  function sting(u: Unit, dt: number) {
    a.copy(me.p).addScaledVector(me.v, 0.35).sub(u.p)
    const l = a.length()
    a.multiplyScalar(1 / Math.max(l, 0.1))
    // it weaves on its way in
    const wv = l > 60 ? 0.42 : 0.1
    a.x += Math.sin(u.t * 2.3 + u.side * 2) * wv
    a.y += Math.cos(u.t * 1.9) * wv * 0.6 + 0.03
    a.z += Math.cos(u.t * 2.1 + u.side) * wv
    const floor = Math.max(0, height(u.p.x + u.v.x, u.p.z + u.v.z)) + 14
    if (u.p.y < floor && l > 60) a.y += 0.8
    a.normalize().multiplyScalar(player.alive ? 66 : 30)
    u.v.lerp(a, 1 - Math.exp(-dt * 2.4))
    u.p.addScaledVector(u.v, dt)
    u.yaw = Math.atan2(-u.v.x, -u.v.z)
    u.pitch = Math.asin(limit(u.v.y / Math.max(1, u.v.length()), -1, 1))
    u.bank = Math.sin(u.t * 2.3) * 0.7
    u.root.position.copy(u.p)
    u.root.quaternion.setFromEuler(e.set(u.pitch, u.yaw, u.bank))
    const r = u.craft?.node('rotor')
    if (r) r.rotation.z = u.t * 60
    if (l < 7 && player.alive) {
      fx.explode(u.p, 0.8)
      snd.boom(u.p, 1)
      wound(17, u.p)
      me.kick.copy(u.v).multiplyScalar(0.12)
      u.alive = false
      u.root.visible = false
      on.kill(u, 0)
    } else if (u.p.y < Math.max(0, height(u.p.x, u.p.z)) + 0.8) kill(u, false)
    if (l < 700) snd.buzz(u.p, l)
  }
  function drop(u: Unit, dt: number) {
    // a shot-down machine on its way to the ground
    const f = u.fall!
    f.t += dt
    u.v.y -= (u.kind === 'goliath' ? 5.5 : 9) * dt
    u.v.x *= 1 - dt * 0.25
    u.v.z *= 1 - dt * 0.25
    u.yaw += f.spin * dt * Math.min(1.4, f.t + 0.3)
    u.pitch += (-0.45 - u.pitch) * dt * 0.6
    u.bank += u.side * dt * 0.5
    u.p.addScaledVector(u.v, dt)
    u.root.position.copy(u.p)
    u.root.quaternion.setFromEuler(e.set(u.pitch, u.yaw, u.bank))
    u.craft?.spin(u.t * 26, 260)
    const n = u.kind === 'goliath' ? 3 : 1
    for (let i = 0; i < n; i++) {
      if (Math.random() < dt * 50) fx.emit(SMOKE, u.p.x + rnd(n), u.p.y + 1, u.p.z + rnd(n), rnd(2), 2, rnd(2), 3.2, 1.1 * n, 5 * n, 0.04, 0.8, 1.2)
      if (Math.random() < dt * 40) fx.emit(FIRE, u.p.x + rnd(1.5 * n), u.p.y + 1, u.p.z + rnd(2 * n), u.v.x * 0.6, u.v.y * 0.6, u.v.z * 0.6, 0.6, 0.8 * n, 2.2 * n, 1.3, 1, 2)
    }
    if (u.kind === 'goliath' && Math.random() < dt * 3.2) {
      c.set(rnd(3), rnd(2), rnd(9)).applyQuaternion(u.root.quaternion).add(u.p)
      fx.explode(c.clone(), 1.2 + Math.random())
      snd.boom(c.clone(), 1.6)
    }
    const h = height(u.p.x, u.p.z)
    if (u.p.y < Math.max(0, h) + 1.2) {
      const p = u.p.clone()
      u.fall = undefined
      const s = u.kind === 'goliath' ? 6 : 2.6
      fx.explode(p, s, h < 0)
      snd.boom(p, s)
      shake(limit(400 / me.p.distanceTo(p), 0, 0.8))
      splashHurt(p, 14 * Math.sqrt(s), 90, true, u)
      if (h < 0) {
        u.root.visible = false
        u.burn = 0
      } else {
        u.p.y = h + 0.4
        u.root.position.copy(u.p)
        u.root.rotation.set(rnd(0.3), u.yaw, 0.5 * u.side)
        u.burn = 60
        u.craft?.spin(0, 0)
        for (const nm of ['blades', 'blades2', 'tailblades']) {
          const o = u.craft?.node(nm)
          if (o) o.visible = false
        }
      }
    }
  }
  function burning(p: V3, size: number, left: number, dt: number) {
    const far = p.distanceTo(st.camera.position)
    if (far > 2600) return
    const k = Math.min(1, left / 8) * (far > 900 ? 0.5 : 1)
    if (Math.random() < dt * 9 * k) fx.emit(SMOKE, p.x + rnd(size), p.y + size * 0.9, p.z + rnd(size), rnd(0.7), 3.4 + Math.random() * 2, rnd(0.7), 5 + Math.random() * 3, 1.1 * size, 6.5 * size, 0.05 + Math.random() * 0.1, 0.25, 0.25)
    if (Math.random() < dt * 15 * k) fx.emit(FIRE, p.x + rnd(size * 0.8), p.y + size * 0.35, p.z + rnd(size * 0.8), rnd(0.5), 2.5 + Math.random() * 2, rnd(0.5), 0.6 + Math.random() * 0.5, 0.7 * size, 1.5 * size, 0.95, 0.5, 1.4)
  }
  function drive(r: Rocket, dt: number) {
    r.t += dt
    const burn = r.t > (r.target && r.mine ? 0.22 : r.target ? 0.35 : 0)
    if (burn) r.speed = Math.min(r.top, r.speed + (r.target ? 190 : 620) * dt)
    let to: V3 | null = null
    if (r.target === 'player') {
      if (r.bait && r.bait.t < 3.2) to = r.bait.p
      else if (player.alive) to = me.p
    } else if (r.target) {
      const u = r.target
      if (u.alive) {
        to = u.mid
        if (u.kind === 'vulture' && u.flares > 0 && r.p.distanceTo(u.p) < 260 && Math.random() < dt * 1.1) {
          u.flares--
          for (let i = 0; i < 6; i++) flares.push({ p: u.p.clone(), v: new V(rnd(18), rnd(6), rnd(18)).add(u.v), t: -i * 0.07 })
          if (Math.random() < 0.45) r.target = undefined
        }
      } else r.target = undefined
    }
    if (burn && to) {
      a.copy(to)
      const l = r.p.distanceTo(a)
      if (r.mine && r.target && r.target !== 'player') a.addScaledVector(r.target.v, l / r.speed)
      else if (r.target === 'player' && !r.bait) a.addScaledVector(me.v, (l / r.speed) * 0.75)
      // climb over ridges
      if (l > 160) {
        b.copy(r.v).normalize()
        const ahead = height(r.p.x + b.x * 90, r.p.z + b.z * 90)
        if (r.p.y < ahead + 18) a.y = Math.max(a.y, ahead + 70)
      }
      a.sub(r.p).normalize()
      b.copy(r.v).normalize()
      const ang = Math.acos(limit(b.dot(a), -1, 1)),
        max = r.turn * dt * (r.mine ? 1 + r.t : 1)
      if (ang > 1e-4) b.lerp(a, Math.min(1, max / ang)).normalize()
      // a seeker that lost sight of its target flies on
      if (!r.mine && ang > 1.75 && r.t > 1.5) {
        r.target = undefined
        r.t = Math.max(r.t, 6)
        on.near()
      }
      r.v.copy(b).multiplyScalar(r.speed)
    } else if (burn) r.v.setLength(r.speed)
    else r.v.y -= 6 * dt
    c.copy(r.p)
    r.p.addScaledVector(r.v, dt)
    r.mesh.position.copy(r.p)
    r.mesh.quaternion.setFromUnitVectors(a.set(0, 0, -1), b.copy(r.v).normalize())
    if (burn) {
      r.trail.push(c, fx.clock)
      fx.emit(GLOW, r.p.x - b.x, r.p.y - b.y, r.p.z - b.z, r.v.x * 0.9, r.v.y * 0.9, r.v.z * 0.9, 0.06, r.target ? 1.8 : 1.1, 0.8, 9, 0)
      fx.emit(FIRE, r.p.x - b.x, r.p.y - b.y, r.p.z - b.z, r.v.x * 0.5, r.v.y * 0.5, r.v.z * 0.5, 0.12, 0.34, 0.6, 2, 0)
    }
    r.trail.build(r.p, fx.clock)
    let end = r.t > (r.target ? 9 : r.mine ? 5 : 7)
    if (r.p.y < Math.max(0, height(r.p.x, r.p.z)) + 0.2) end = true
    if (r.mine) {
      for (const u of units) {
        if (!u.alive || end) continue
        if (meets(u, c, r.p, r.target === u ? 1.6 : 0.7) >= 0) {
          hurt(u, r.dmg, true, r.p)
          end = true
        }
      }
    } else if (player.alive) {
      const l = r.p.distanceTo(me.p)
      if (l < (r.target ? 7 : 4.5)) end = true
      else if (r.near < 16 && l > r.near + 4 && !r.seen) {
        r.seen = 1
        on.near()
        snd.whoosh(r.p)
      }
      r.near = Math.min(r.near, l)
    }
    if (r.bait && r.p.distanceTo(r.bait.p) < 8) end = true
    if (end) {
      fx.explode(r.p, r.mine ? (r.target || r.dmg > 100 ? 1.15 : 0.72) : r.dmg > 15 ? 1.0 : 0.6)
      snd.boom(r.p, r.dmg > 60 || !r.mine ? 1.1 : 0.7)
      splashHurt(r.p, r.splash, r.dmg * 0.62, r.mine)
      if (!r.mine && r.dmg > 15) shake(limit(18 / Math.max(6, r.p.distanceTo(me.p)), 0, 0.7))
      r.trail.done = true
      root.remove(r.mesh)
    }
    return !end
  }
  // The world moves on by dt. Returns nothing; look at units and player.
  function update(dt: number) {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i]
      s.t += dt
      c.copy(s.p)
      s.p.addScaledVector(s.v, dt)
      let end = s.t > 3.4
      if (s.mine) {
        let best = 2,
          who: Unit | null = null
        for (const u of units) {
          if (!u.alive) continue
          const from = b.copy(c),
            h = meets(u, from, s.p, 0.55)
          if (h >= 0 && h < best) {
            best = h
            who = u
          }
        }
        c.copy(s.p).addScaledVector(s.v, -dt)
        if (who) {
          a.copy(s.p).sub(c).multiplyScalar(best).add(c)
          fx.impact(a, true)
          hurt(who, s.dmg, true, a)
          snd.clank(a)
          end = true
        }
      } else if (player.alive) {
        // how close did it pass
        d.copy(s.p).sub(c)
        const l2 = d.lengthSq(),
          k = limit(a.copy(me.p).sub(c).dot(d) / l2, 0, 1),
          near = a.copy(c).addScaledVector(d, k).distanceTo(me.p)
        if (near < 3.1) {
          wound(s.dmg, b.copy(me.p).addScaledVector(s.v, -1))
          fx.impact(a, true, s.big > 2 ? 3 : 1)
          snd.hit()
          if (s.big > 2) {
            fx.explode(a.clone(), 0.5)
            me.kick.copy(s.v).normalize().multiplyScalar(7)
          }
          end = true
        } else if (near < 13 && s.fuse === 0) snd.crack(a)
        if (s.fuse && s.t > s.fuse) {
          end = true
          for (let n = 0; n < 3; n++) fx.emit(FIRE, s.p.x, s.p.y, s.p.z, rnd(7), rnd(7), rnd(7), 0.24, 0.5, 1.6, 1.1, 2)
          for (let n = 0; n < 3; n++) fx.emit(SMOKE, s.p.x, s.p.y, s.p.z, rnd(3), rnd(3), rnd(3), 2 + Math.random() * 1.4, 0.9, 3.6, 0.08, 1.4, 0.2)
          fx.emit(GLOW, s.p.x, s.p.y, s.p.z, 0, 0, 0, 0.08, 3, 5, 3.5, 0)
          const l = s.p.distanceTo(me.p)
          snd.flakBurst(s.p, l)
          if (l < 13) {
            wound(s.dmg * (1.5 - l / 13), s.p)
            shake(0.16)
          }
        }
      }
      if (!end && s.p.y < Math.max(0, height(s.p.x, s.p.z))) {
        end = true
        const x = s.p.x,
          z = s.p.z
        s.p.y = Math.max(0, height(x, z)) + 0.1
        if (s.mine || s.p.distanceTo(st.camera.position) < 700) fx.impact(s.p, false, s.mine ? 1.25 : 1)
        if (s.mine) splashHurt(s.p, 2.6, s.dmg * 0.5, true)
        if (s.big > 2) fx.explode(s.p.clone(), 0.6)
      }
      if (end) {
        shots[i] = shots[shots.length - 1]
        shots.pop()
      }
    }
    for (let i = rockets.length - 1; i >= 0; i--) if (!drive(rockets[i], dt)) rockets.splice(i, 1)
    for (let i = flares.length - 1; i >= 0; i--) {
      const f = flares[i]
      f.t += dt
      if (f.t < 0) {
        f.p.addScaledVector(me.v, dt)
        continue
      }
      f.v.multiplyScalar(Math.exp(-1.1 * dt))
      f.v.y -= 7 * dt
      f.p.addScaledVector(f.v, dt)
      if (f.t > 3.6 || f.p.y < height(f.p.x, f.p.z)) {
        flares.splice(i, 1)
        continue
      }
      const k = 1 - f.t / 3.6
      fx.emit(GLOW, f.p.x, f.p.y, f.p.z, f.v.x, f.v.y, f.v.z, 0.07, 3.4 * k + 0.8, 1, 22 * k, 0)
      if (Math.random() < dt * 40) fx.emit(SMOKE, f.p.x, f.p.y, f.p.z, rnd(0.6), 0.4, rnd(0.6), 2.2, 0.4, 2.6, 1, 0.6, 0.3)
    }
    for (let i = units.length - 1; i >= 0; i--) {
      const u = units[i]
      u.t += dt
      u.hurt = Math.max(0, u.hurt - dt * 4)
      if (u.alive) {
        if (u.parent) pose(u)
        else if (u.kind === 'wasp') sting(u, dt)
        else if (u.spec.air) hunt(u, dt)
        else if (!u.spec.still) {
          think(u, dt)
          pose(u)
        } else if (u.kind === 'radar') {
          const o = u.root.children.find((x) => x.name.startsWith('dish'))
          if (o) o.rotation.y += dt * 0.9
        }
      } else if (u.fall) drop(u, dt)
      else if (u.burn > 0) {
        u.burn -= dt
        if (u.parent) {
          pose(u)
          if (u.parent.root.visible && u.parent.alive) burning(u.p, 1, 20, dt)
        } else burning(u.p, Math.min(2.6, 0.7 + u.spec.size * 0.45), u.burn, dt)
        if (u.kind === 'boat' && u.root.visible) {
          u.p.y -= dt * 0.55
          u.bank += dt * 0.05
          u.pitch += dt * 0.022
          pose(u)
          if (u.p.y < -5) {
            u.root.visible = false
            u.burn = 0
          }
        }
      }
    }
    for (let i = wrecks.length - 1; i >= 0; i--) {
      const w = wrecks[i]
      w.t -= dt
      if (w.v && w.w) {
        w.v.y -= 12 * dt
        w.p.addScaledVector(w.v, dt)
        w.root.rotation.x += w.w.x * dt
        w.root.rotation.z += w.w.z * dt
        const h = height(w.p.x, w.p.z)
        if (w.p.y < h + 0.5) {
          if (h < 0) {
            fx.splash(w.p.x, w.p.z, 1)
            w.t = 0
          } else {
            w.p.y = h + 0.4
            if (Math.abs(w.v.y) < 4) w.v = w.w = undefined
            else {
              w.v.y *= -0.3
              w.v.x *= 0.5
              w.v.z *= 0.5
              w.w.multiplyScalar(0.4)
            }
          }
        }
        if (Math.random() < dt * 30) fx.emit(SMOKE, w.p.x, w.p.y, w.p.z, 0, 1, 0, 1.5, 0.5, 2, 0.05, 1, 0.4)
      }
      if (w.t <= 0) {
        w.root.removeFromParent()
        wrecks.splice(i, 1)
      }
    }
    for (const m of men) walk(m, dt)
  }
  function walk(m: Man, dt: number) {
    m.t += dt
    const near = me.agl < 6.5 && me.v.length() < 5 && player.alive && Math.hypot(me.p.x - m.p.x, me.p.z - m.p.z) < 34
    if (m.state === 'in') return
    m.state = near ? 'run' : 'wait'
    const sw = near ? Math.sin(m.t * 12) : 0,
      [al, ar, ll, lr] = m.limbs
    if (near) {
      a.copy(me.p).sub(m.p).setY(0)
      const l = a.length()
      m.p.addScaledVector(a.multiplyScalar(1 / l), Math.min(l, 5.4 * dt))
      m.root.rotation.y = Math.atan2(-a.x, -a.z)
      if (l < 3.4) {
        m.state = 'in'
        m.root.visible = false
        player.crew++
        snd.aboard()
        on.say('aboard')
      }
    } else m.root.rotation.y = Math.atan2(m.p.x - me.p.x, m.p.z - me.p.z)
    if (al && ar && ll && lr) {
      const wave = near ? 0 : Math.sin(m.t * 6 + m.p.x) * 0.45 + 2.6
      al.rotation.x = near ? sw : wave
      ar.rotation.x = near ? -sw : wave * (Math.sin(m.p.z) > 0 ? 1 : 0.1)
      ll.rotation.x = -sw * 0.9
      lr.rotation.x = sw * 0.9
    }
    m.p.y = height(m.p.x, m.p.z)
    m.root.position.copy(m.p)
    m.root.position.y += 0.98
  }
  function person(x: number, z: number) {
    const r = pieces.get('man')!.clone(true)
    r.position.set(x, height(x, z) + 0.98, z)
    r.scale.setScalar(1.12)
    root.add(r)
    const limb = (n: string) => r.children.find((o) => o.name.startsWith(n))!
    const m: Man = { root: r, p: new V(x, height(x, z), z), state: 'wait', t: Math.random() * 9, limbs: ['armL', 'armR', 'legL', 'legR'].map(limb) }
    men.push(m)
    return m
  }
  // the player's machine against the world
  function contact(dt: number) {
    const p = me.p,
      h = Math.max(0, height(p.x, p.z)),
      wet = height(p.x, p.z) < 0,
      foot = 1.78
    player.treeT -= dt
    player.bump -= dt
    me.landed = false
    if (p.y < h + foot) {
      // how hard, measured against the slope of the ground
      a.set(Math.max(0, height(p.x - 3, p.z)) - Math.max(0, height(p.x + 3, p.z)), 6, Math.max(0, height(p.x, p.z - 3)) - Math.max(0, height(p.x, p.z + 3))).normalize()
      const vn = -me.v.dot(a),
        hs = Math.hypot(me.v.x, me.v.z)
      if (vn > 7 || (wet && vn > 5) || hs > 26) {
        me.v.addScaledVector(a, Math.max(0, vn) * 1.3 + 3)
        me.v.x *= 0.8
        me.v.z *= 0.8
        if (player.bump <= 0) {
          player.bump = 0.5
          wound(limit((vn - 5) * 1.25 + Math.max(0, hs - 30) * 0.15, 4, 32), null)
          shake(limit(0.25 + vn / 45, 0, 0.9))
          snd.crash()
          for (let i = 0; i < 12; i++) fx.emit(wet ? WATER : DUST, p.x + rnd(2), h + 0.5, p.z + rnd(2), rnd(8), 4 + Math.random() * 4, rnd(8), 1.4, 0.8, 3, 1, 1, -3)
          if (!wet) for (let i = 0; i < 22; i++) fx.emit(SPARK, p.x + rnd(1), h + 0.3, p.z + rnd(1), me.v.x + rnd(9), 5, me.v.z + rnd(9), 0.6, 0.05, 0.02, 1.3, 1, -11)
        }
      } else {
        me.v.y = Math.max(0, me.v.y)
        me.landed = !wet
        const k = Math.exp(-dt * 4)
        me.v.x *= k
        me.v.z *= k
      }
      p.y = h + foot
    }
    if (me.agl < 34 && player.treeT <= 0 && player.alive) {
      const t = land.forest.hit(p.x, p.y - 0.6, p.z, 2.1)
      if (t) {
        player.treeT = 0.3
        const sp = me.v.length()
        wound(2 + sp * 0.09, null)
        shake(0.34)
        snd.tree()
        a.set(p.x - t[0], 0, p.z - t[2]).normalize()
        me.v.multiplyScalar(0.8)
        me.v.addScaledVector(a, 4)
        me.v.y += 3
        for (let i = 0; i < 16; i++) fx.emit(DUST, p.x - a.x * 2 + rnd(2), p.y + rnd(2), p.z - a.z * 2 + rnd(2), rnd(9), rnd(5) + 2, rnd(9), 1 + Math.random(), 0.1, 0.35, 1, 1.4, -4)
      }
    }
    for (const u of units) {
      if (!u.spec.still && !(u.spec.air && u.kind !== 'wasp')) continue
      if (!u.root.visible || u.kind === 'part' || (!u.alive && u.spec.still)) continue
      const g = u.spec.box
      if (Math.abs(p.x - u.p.x) > g[2] + 6 || Math.abs(p.z - u.p.z) > g[2] + 6) continue
      a.copy(p).setY(p.y + 0.01)
      if (meets(u, p, a, 2.2) >= 0) {
        b.copy(p).sub(u.mid)
        b.normalize()
        const vn = -me.v.dot(b)
        if (vn > 0) me.v.addScaledVector(b, vn * 1.5 + 2)
        p.addScaledVector(b, 0.4)
        if (vn > 6 && player.bump <= 0) {
          player.bump = 0.5
          wound(Math.min(34, vn * 0.8), u.p)
          shake(0.5)
          snd.crash()
        }
      }
    }
  }
  function move(dt: number, stick: Parameters<Flight['step']>[1]) {
    if (player.alive) {
      me.step(dt, stick, (x, z) => Math.max(0, height(x, z)), 1)
      contact(dt)
    } else {
      player.dead += dt
      // out of control
      me.v.y -= 9 * dt
      me.v.x *= 1 - dt * 0.3
      me.v.z *= 1 - dt * 0.3
      me.yaw += player.spin * dt * Math.min(5, 1.5 + player.dead * 2.4)
      me.bank += player.spin * dt * 0.3
      me.pitch += (-0.35 - me.pitch) * dt
      me.p.addScaledVector(me.v, dt)
      me.e.set(me.pitch, me.yaw, me.bank, 'YXZ')
      me.q.setFromEuler(me.e)
      me.phase += 30 * dt
      const h = Math.max(0, height(me.p.x, me.p.z))
      if (ship.root.visible) {
        for (let i = 0; i < 2; i++) if (Math.random() < dt * 60) fx.emit(SMOKE, me.p.x, me.p.y + 1, me.p.z, rnd(2), 2, rnd(2), 3, 1, 5, 0.04, 0.8, 1)
        if (Math.random() < dt * 40) fx.emit(FIRE, me.p.x, me.p.y + 1, me.p.z, me.v.x * 0.6, me.v.y * 0.6, me.v.z * 0.6, 0.6, 0.8, 2.2, 1.3, 1, 2)
        if (me.p.y < h + 1.4) {
          me.p.y = h + 1
          me.v.set(0, 0, 0)
          player.spin = 0
          fx.explode(me.p, 2.6, height(me.p.x, me.p.z) < 0)
          snd.boom(me.p, 3)
          shake(1)
          ship.root.visible = false
        }
      }
    }
    if (player.alive) {
      player.since += dt
      // field repairs: below half strength, the airframe slowly patches itself up to 50% and no higher
      if (player.since > 4 && player.hull < 50) player.hull = Math.min(50, player.hull + 0.4 * dt)
      if (player.hull < 45 && Math.random() < dt * (player.hull < 25 ? 30 : 12)) {
        a.set(0.8, 1, 2.4).applyQuaternion(me.q).add(me.p)
        fx.emit(SMOKE, a.x, a.y, a.z, me.v.x * 0.4, 1.5 + me.v.y * 0.4, me.v.z * 0.4, 1.6, 0.4, 2.2, player.hull < 25 ? 0.05 : 0.4, 0.9, 0.6)
        if (player.hull < 25 && Math.random() < 0.4) fx.emit(FIRE, a.x, a.y, a.z, me.v.x * 0.8, me.v.y * 0.8 + 1, me.v.z * 0.8, 0.3, 0.3, 0.8, 1.1, 1, 1)
      }
    }
    ship.root.position.copy(me.p)
    ship.root.quaternion.copy(me.q)
    ship.spin(me.phase, me.rpm)
    // dust, spray and leaves under the rotor
    const h = height(me.p.x, me.p.z)
    if (me.agl < 17 && player.alive) {
      const k = 1 - me.agl / 17
      for (let i = 0; i < 3; i++)
        if (Math.random() < dt * 30 * k) {
          const w = Math.random() * 6.283,
            r = 4 + Math.random() * 4
          fx.emit(h < 0 ? WATER : DUST, me.p.x + Math.cos(w) * r, Math.max(0, h) + 0.4, me.p.z + Math.sin(w) * r, Math.cos(w) * (9 + k * 9), 0.8 + Math.random() * 2, Math.sin(w) * (9 + k * 9), 1.5 + Math.random(), 0.8, 3.6, 1, 1.3, h < 0 ? -1 : 0.3)
        }
    }
    trauma = Math.max(0, trauma - dt * 1.5)
  }
  function clearAll() {
    for (const u of units) u.root.removeFromParent()
    for (const w of wrecks) w.root.removeFromParent()
    for (const r of rockets) root.remove(r.mesh)
    for (const m of men) m.root.removeFromParent()
    units.length = wrecks.length = rockets.length = shots.length = flares.length = men.length = 0
    player.locks = []
    player.target = null
    fx.clear()
  }
  function reset(x: number, y: number, z: number, yaw: number, speed: number) {
    Object.assign(player, { hull: 100, alive: true, rockets: 14, missiles: 4, flares: 3, heat: 0, jam: false, since: 9, over: 0, dead: 0, target: null })
    player.locks = []
    me.p.set(x, y, z)
    me.v.set(-Math.sin(yaw) * speed, 0, -Math.cos(yaw) * speed)
    me.yaw = yaw
    me.turn = me.pitch = me.bank = me.pitchRate = me.bankRate = 0
    me.boost = 1
    me.spent = false
    ship.root.visible = true
    trauma = 0
  }
  function draw() {
    for (const s of shots) {
      const l = s.mine ? 0.017 : 0.026
      a.copy(s.v).multiplyScalar(-Math.min(l, s.t + 0.003)).add(s.p)
      fx.streak(a, s.p, s.big > 2 ? 0.2 : s.mine ? 0.075 : 0.085 * Math.sqrt(s.big), ...s.color)
    }
  }
  function boss(x: number, y: number, z: number, yaw: number) {
    const g = add('goliath', x, z, yaw, { y })
    for (const [label, ox, oy, oz, hide] of [['turret', 0, -2.5, -6.8, ''], ['turret2', 0, -2.5, 4.5, ''], ['turret3', 0, 2.8, -1.2, ''], ['engine', 2.7, 1.9, 6.8, 'L'], ['engine', -2.7, 1.9, 6.8, 'R']] as const) {
      const p = add('part', x, z, yaw, { y })
      p.parent = g
      p.offset.set(ox, oy, oz)
      p.label = label
      p.hide = hide || undefined
      p.max = p.hp = (hide ? 300 : 170) * level.hp
      g.parts.push(p)
      pose(p)
    }
    return g
  }
  return {
    units, shots, rockets, flares, men, player, root, add, boss, person, update, move, guns, draw, flare, hurt, wound, clearAll, reset, clear, shake, spec,
    get trauma() { return trauma },
    set level(l: Level) {
      level = l
      me.assist = l !== difficulties[2]
    },
    get level() { return level },
    incoming: () => rockets.filter((r) => r.target === 'player' && !r.bait),
    m4,
  }
}
export type Battle = ReturnType<typeof createBattle>
