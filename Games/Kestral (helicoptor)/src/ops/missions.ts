import { Vector3 as V } from 'three'
import type { Battle, Kind, Unit } from './battle'
import type { Land } from '../land'
import type { Fx } from './fx'
import { roads } from '../fjord'
import { FIRE, SMOKE } from './fx'
export type Task = {
  text: string
  start?: () => void
  tick?: (dt: number) => void
  marks: () => V[]
  count?: () => [number, number]
  done: () => boolean
  fail?: () => string | undefined
  time?: number
}
export type Mission = {
  id: string
  name: string
  hour: string
  blurb: string
  start: [number, number, number, number]
  par: number
  // everything that stands around, by the task it belongs to
  world: () => void
  tasks: Task[]
  endless?: boolean
}
export type Kit = {
  b: Battle
  land: Land
  fx: Fx
  say: (who: string, t: string) => void
  banner: (a: string, b: string, life?: number, color?: string) => void
  award: (n: number, why: string) => void
  groups: Record<string, Unit[]>
}
const HQ = 'COMMAND',
  WING = 'RAVEN 2'
export const list = [
  { id: 'light', name: 'First Light', place: 'South Fjord', hour: 'morning', blurb: 'Burn the fuel depot, blind the radar on the ridge and get home alive.' },
  { id: 'gorge', name: 'Gorge Run', place: 'The Gorge', hour: 'golden', blurb: 'Race through the canyon under their radar and break the harbor behind it. Something big is based there.' },
  { id: 'left', name: 'No One Left', place: 'West Valley', hour: 'storm', blurb: 'A crew is down in a thunderstorm. Stop the convoy, land under fire and bring them home.' },
  { id: 'stand', name: 'Last Stand', place: 'Firebase Osprey', hour: 'dusk', blurb: 'Wave after wave until the hull gives out. How long can you hold?' },
]
export function build(id: string, k: Kit): Mission {
  const { b, land, say, banner, groups } = k,
    S = land.map.sites,
    H = land.map.height,
    info = list.find((m) => m.id === id)!
  const at = (x: number, y: number, z: number) => new V(x, y, z)
  const put = (group: string, kind: Kind, x: number, z: number, yaw = 0, o: Parameters<Battle['add']>[4] = {}) => {
    const u = b.add(kind, x, z, yaw, o)
    ;(groups[group] ??= []).push(u)
    return u
  }
  const alive = (g: string, goal = false) => (groups[g] ?? []).filter((u) => u.alive && (!goal || u.goal))
  const total = (g: string) => (groups[g] ?? []).filter((u) => u.goal).length
  const killed = (g: string): [number, number] => [total(g) - alive(g, true).length, total(g)]
  const spots = (g: string) => alive(g, true).map((u) => u.mid.clone())
  const rnd = (n: number) => (Math.random() * 2 - 1) * n
  const wake = (g: string) => groups[g]?.forEach((u) => (u.sleep = false))
  const near = (x: number, z: number, r: number) => Math.hypot(b.player.f.p.x - x, b.player.f.p.z - z) < r
  // where the land ends, looking from a site towards the water
  const shore = (x: number, z: number, dx: number, dz: number) => {
    const l = Math.hypot(dx, dz)
    for (let t = 0; t < 900; t += 4) if (H(x + (dx / l) * t, z + (dz / l) * t) < 0) return [x + (dx / l) * t, z + (dz / l) * t, Math.atan2(-dx, -dz)] as const
    return [x, z, 0] as const
  }
  const friendly = (kind: Kind, x: number, z: number, yaw = 0) => {
    const u = b.add(kind, x, z, yaw)
    u.hp = u.max = 1e9
    return u
  }
  function base() {
    const { x, z } = S.base
    friendly('hangar', x - 74, z - 26, -1.57)
    friendly('barrack', x - 52, z + 58, 0.3)
    friendly('barrack', x - 24, z + 78, 0.3)
    friendly('tower', x + 78, z - 62)
    friendly('tower', x - 96, z + 66)
    friendly('box', x + 46, z + 44, 0.4)
    friendly('box', x + 50, z + 38, 0.42)
    friendly('box', x + 40, z + 54, 1.9)
    friendly('sandbags', x + 34, z - 58, 0)
    friendly('sandbags', x - 30, z - 72, 0.4)
    friendly('mast', x - 88, z + 28)
    friendly('fuel', x + 62, z + 82)
  }
  function wasps(n: number, group: string, dist = 750, up = 90) {
    const p = b.player.f.p
    for (let i = 0; i < n; i++) {
      const a = b.player.f.yaw + Math.PI + rnd(1.5),
        x = p.x - Math.sin(a) * (dist + i * 35),
        z = p.z - Math.cos(a) * (dist + i * 35)
      put(group, 'wasp', x, z, 0, { y: Math.max(H(x, z), 0, p.y) + up * 0.4 + Math.random() * 50, goal: true })
    }
  }
  function vultures(n: number, group: string, x: number, z: number, goal = true) {
    for (let i = 0; i < n; i++) {
      const X = x + rnd(120) + i * 60,
        Z = z + rnd(120)
      put(group, 'vulture', X, Z, 0, { y: Math.max(0, H(X, Z)) + 130 + i * 20, goal })
    }
  }
  if (id === 'light') {
    let wave = 0,
      t = 0
    return {
      ...info, start: [-420, 75, 5050, 0], par: 420,
      world() {
        base()
        const loop = (o: number) => [[-560, 2500], [-80, 2150], [240, 1480], [620, 700], [330, 1500], [-250, 2050]].map(([x, z]) => at(x + o, 0, z + o))
        for (let i = 0; i < 3; i++) {
          const path = loop(i * 45 - 45)
          put('boats', 'boat', [-300, 40, 330][i], [2250, 1780, 1250][i], 3, { goal: true, path, leg: i * 2, speed: 10 + i, sleep: true })
        }
        const d = S.depot
        for (const [x, z] of [[-60, -40], [-38, -52], [-62, -64], [44, 60]]) put('depot', 'fuel', d.x + x * 1.25, d.z + z * 1.25, 0, { goal: true })
        put('depot', 'hangar', d.x + 70, d.z - 50, 0.3)
        put('depot', 'barrack', d.x + 10, d.z + 90, 1.6)
        put('depot', 'barrack', d.x - 40, d.z + 74, 1.6)
        for (let i = 0; i < 6; i++) put('depot', 'box', d.x - 10 + (i % 3) * 4, d.z - 6 + Math.floor(i / 3) * 9, 0.1 + (i % 2) * 0.05)
        put('depot', 'tower', d.x - 120, d.z - 88)
        put('depot', 'tower', d.x + 118, d.z + 40)
        put('depot', 'flak', d.x - 108, d.z + 10, 1, { sleep: true })
        put('depot', 'flak', d.x + 92, d.z + 96, 1, { sleep: true })
        put('depot', 'boar', d.x - 10, d.z - 104, 1.2, { sleep: true })
        put('depot', 'boar', d.x + 34, d.z + 12, 2, { sleep: true })
        put('depot', 'truck', d.x + 20, d.z + 34, 0.4)
        put('depot', 'truck', d.x + 28, d.z + 38, 0.4)
        const [sx, sz, sy] = shore(d.x, d.z, -0.2, -1)
        put('depot', 'pier', sx - Math.sin(sy) * 11, sz - Math.cos(sy) * 11, sy)
        put('depot', 'crane', sx + Math.sin(sy) * 22, sz + Math.cos(sy) * 22, sy + 1.57)
        const r = S.ridge
        put('ridge', 'radar', r.x, r.z, 0.4, { goal: true })
        put('ridge', 'bunker', r.x - 30, r.z + 16, 2.2)
        put('ridge', 'mast', r.x + 22, r.z - 20)
        put('ridge', 'sam', r.x + 34, r.z + 20, 1, { sleep: true })
        put('ridge', 'sam', r.x - 34, r.z - 26, 4, { sleep: true })
        put('ridge', 'flak', r.x + 4, r.z + 38, 3, { sleep: true })
      },
      tasks: [
        {
          text: 'Follow the fjord north',
          start() {
            say(HQ, 'Raven 1, you are clear of the base. Follow the fjord north.')
            say(HQ, 'Keep low over the water. They are not awake yet.')
          },
          marks: () => [at(-430, 45, 3350)],
          done: () => b.player.f.p.z < 3500,
        },
        {
          text: 'Sink the patrol boats',
          start() {
            wake('boats')
            say(HQ, 'Patrol boats ahead. Take them out before they can call it in.')
          },
          count: () => killed('boats'), marks: () => spots('boats'), done: () => !alive('boats', true).length,
        },
        {
          text: 'Burn the fuel depot',
          start() {
            wake('depot')
            say(HQ, 'Good work. The depot is on the eastern shore. Light it up.')
            say(HQ, 'Watch the flak. Keep moving and it cannot settle on you.')
          },
          count: () => killed('depot'), marks: () => spots('depot'), done: () => !alive('depot', true).length,
        },
        {
          text: 'Shoot down the gunships',
          start() {
            say(WING, 'Two Vultures coming in from the north! They are fast!')
            vultures(2, 'air', 900, -700)
          },
          count: () => killed('air'), marks: () => spots('air'), done: () => !alive('air', true).length,
        },
        {
          text: 'Destroy the radar on the ridge',
          start() {
            wake('ridge')
            say(HQ, 'The radar station is high on the northern ridge, guarded by missiles.')
            say(HQ, 'Stay behind the mountain until you are close. Flares when they launch.')
          },
          count: () => killed('ridge'), marks: () => spots('ridge'), done: () => !alive('ridge', true).length,
        },
        {
          text: 'Fight your way back to base',
          start() {
            wave = 0
            t = 1.5
            banner('DRONE SWARM', 'Get out of there', 3, '#ff4a38')
            say(HQ, 'They are launching drones, a lot of them. Come home, Raven 1!')
          },
          tick(dt) {
            t -= dt
            if (t < 0 && wave < 6) {
              wave++
              t = 9
              wasps(3 + (wave % 2), 'swarm', 620)
              if (wave === 3) vultures(1, 'swarm', b.player.f.p.x + 700, b.player.f.p.z - 300, false)
            }
          },
          marks: () => [at(S.base.x, S.base.y + 20, S.base.z)],
          done: () => near(S.base.x, S.base.z, 230),
        },
      ],
    }
  }
  if (id === 'gorge') {
    const gates = [[-220, 45, -1720], [-690, 40, -2190], [-1020, 42, -2650], [-900, 45, -3150], [-350, 45, -3470], [250, 45, -3410], [700, 48, -3700], [1080, 50, -4160]].map(([x, y, z]) => at(x, y, z))
    let g = 0,
      high = 0,
      told = false
    return {
      ...info, start: [900, 55, 520, 1.05], par: 400,
      world() {
        base()
        const h = S.harbor
        const [sx, sz, sy] = shore(h.x, h.z, -450, -570)
        put('harbor', 'crane', sx + Math.sin(sy) * 24, sz + Math.cos(sy) * 24, sy + 1.57, { goal: true })
        put('harbor', 'pier', sx - Math.sin(sy) * 11, sz - Math.cos(sy) * 11, sy)
        put('harbor', 'pier', sx - Math.sin(sy) * 41, sz - Math.cos(sy) * 41, sy)
        put('harbor', 'hangar', h.x + 74, h.z + 38, 0.9, { goal: true })
        put('harbor', 'hangar', h.x + 98, h.z - 16, 0.9, { goal: true })
        for (const [x, z] of [[-10, 92], [14, 104], [-4, 118]]) put('harbor', 'fuel', h.x + x, h.z + z, 0, { goal: true })
        for (let i = 0; i < 9; i++) put('harbor', 'box', h.x - 52 + (i % 3) * 5, h.z - 18 + Math.floor(i / 3) * 9, 0.8 + (i % 2) * 0.06)
        put('harbor', 'barrack', h.x + 40, h.z - 90, 0.5)
        put('harbor', 'barrack', h.x + 62, h.z - 78, 0.5)
        put('harbor', 'tower', h.x - 128, h.z + 46)
        put('harbor', 'tower', h.x + 30, h.z - 146)
        put('harbor', 'mast', h.x + 128, h.z + 60)
        put('harbor', 'bunker', h.x - 92, h.z + 84, 1.2)
        put('harbor', 'flak', h.x - 84, h.z - 62, 1, { sleep: true })
        put('harbor', 'flak', h.x + 40, h.z + 60, 1, { sleep: true })
        put('harbor', 'sam', h.x + 4, h.z - 40, 1, { sleep: true })
        put('harbor', 'boar', h.x - 30, h.z + 26, 1, { sleep: true })
        put('harbor', 'boar', h.x + 10, h.z + 6, 2, { sleep: true })
        for (let i = 0; i < 2; i++) {
          const path = [[1650, -4650], [2020, -5140], [1720, -5240], [1430, -4820]].map(([x, z]) => at(x + i * 40, 0, z))
          put('harbor', 'boat', 1700 + i * 160, -4900, 0, { goal: true, path, leg: i * 2, speed: 9, sleep: true })
        }
        const gg = S.gorge
        put('rim', 'flak', gg.x, gg.z, 1, { sleep: true })
        put('rim', 'boar', S.fork.x, S.fork.z, 1, { sleep: true })
      },
      tasks: [
        {
          text: 'Fly up the fjord to the mouth of the gorge',
          start() {
            g = 0
            say(HQ, 'Raven 1, the gorge is the only way in that their radar cannot see.')
          },
          marks: () => [gates[0]], done: () => near(gates[0].x, gates[0].z, 190),
        },
        {
          text: 'Run the gorge below the rim',
          time: 105,
          start() {
            g = 1
            high = 0
            told = false
            banner('GORGE RUN', 'Stay below 600 feet', 3)
            say(HQ, 'The jammer will hold for a hundred seconds. Go, go, go!')
            wake('rim')
          },
          tick(dt) {
            if (g < gates.length && near(gates[g].x, gates[g].z, 135)) {
              g++
              k.award(150, 'GATE')
              if (g === 3) wasps(3, 'chase', 420, 30)
              if (g === 5) {
                say(WING, 'More of them on your tail!')
                wasps(4, 'chase', 380, 30)
              }
            }
            // above the rim the launchers see you
            high = b.player.f.p.y > 190 ? high + dt : Math.max(0, high - dt * 2)
            if (high > 1.2 && !told) {
              told = true
              say(HQ, 'You are too high! Get down into the gorge!')
            }
            if (high > 3) {
              high = -2.5
              const p = b.player.f.p
              const u = put('rim', 'sam', S.gorge.x + rnd(30), S.gorge.z + 20 + rnd(20), 0)
              u.see = true
              u.aim = 9
              u.cool = 0
              void p
            }
          },
          count: () => [Math.min(g, gates.length), gates.length],
          marks: () => (g < gates.length ? [gates[g]] : []),
          done: () => g >= gates.length,
        },
        {
          text: 'Wreck the harbor',
          start() {
            wake('harbor')
            alive('chase').forEach((u) => (u.goal = false))
            say(HQ, 'You are through! Hit everything that floats or burns.')
          },
          count: () => killed('harbor'), marks: () => spots('harbor'), done: () => !alive('harbor', true).length,
        },
        {
          text: 'Bring down the Goliath',
          start() {
            banner('GOLIATH', 'Heavy assault gunship', 4.5, '#ff4a38')
            say(WING, 'What is that thing? It is as big as a ship!')
            say(HQ, 'Its hull is armored. Go for the engines and the guns first.')
            const u = b.boss(1250, Math.max(0, H(1250, -5900)) + 190, -5900, Math.PI)
            u.goal = true
            groups.boss = [u]
          },
          marks: () => {
            const u = alive('boss')[0]
            if (!u) return []
            const p = u.parts.filter((x) => x.alive)
            return p.length ? p.map((x) => x.p.clone()) : [u.p.clone()]
          },
          done: () => !!groups.boss && groups.boss[0] && !groups.boss[0].alive && !groups.boss[0].fall,
        },
      ],
    }
  }
  if (id === 'left') {
    const r = roads[0],
      v = S.village,
      crash = at(v.x + 34, 0, v.z - 22)
    crash.y = H(crash.x, crash.z)
    let t = 0,
      wave = 0,
      late = false
    const path = () => [...r.slice(2, 7)].reverse().map(([x, z]) => at(x, H(x, z), z))
    return {
      ...info, start: [-560, 95, 2500, 0.75], par: 460,
      world() {
        base()
        for (const [x, z, y] of [[-60, 30, 0.4], [-34, 62, 1.7], [22, 58, 0.2], [-70, -30, 1.2], [60, 40, 0.9]]) friendly('barrack', v.x + x, v.z + z, y)
        friendly('box', v.x - 12, v.z + 20, 0.5)
        // the crew's machine
        const w = b.add('truck', crash.x + 17, crash.z - 13, 0.7)
        w.root.visible = false
        w.alive = false
        w.burn = 999
        groups.smoke = [w]
        const kinds: Kind[] = ['boar', 'truck', 'truck', 'flak', 'truck', 'truck', 'boar']
        const pts = path(),
          d = pts[0].clone().sub(pts[1]).setY(0).normalize()
        kinds.forEach((kind, i) => {
          const x = pts[0].x + d.x * (i * 21 - 40),
            z = pts[0].z + d.z * (i * 21 - 40)
          put('convoy', kind, x, z, Math.atan2(d.x, d.z), { goal: true, path: pts.slice(1), speed: 0, sleep: true })
        })
      },
      tasks: [
        {
          text: 'Stop the convoy before it reaches the crash site',
          start() {
            wake('convoy')
            groups.convoy.forEach((u) => (u.speed = 8.2))
            late = false
            say(HQ, 'Raven 2 is down in the west valley. The crew is alive.')
            say(HQ, 'An armored convoy is driving there right now. Stop it, Raven 1.')
          },
          tick() {
            const u = alive('convoy').find((x) => Math.hypot(x.p.x - v.x, x.p.z - v.z) < 520)
            if (u && !late) {
              late = true
              banner('CONVOY CLOSING IN', 'Stop it now', 3, '#ff4a38')
              say(WING, 'We can see their headlights! Please hurry!')
            }
          },
          fail: () => (alive('convoy').some((x) => Math.hypot(x.p.x - crash.x, x.p.z - crash.z) < 95) ? 'The convoy reached the crash site' : undefined),
          count: () => killed('convoy'), marks: () => spots('convoy'), done: () => !alive('convoy', true).length,
        },
        {
          text: 'Set down next to the crew',
          start() {
            t = 7
            wave = 0
            b.player.crew = 0
            const n = [[0, 0], [3, 2], [-3, 3], [5, -3], [-4, -3], [1, 6]]
            for (const [x, z] of n) b.person(crash.x + x, crash.z + z)
            say(WING, 'Raven 1, we are popping smoke. Set down close to us!')
            say(HQ, 'Hold still and low until all six are aboard.')
          },
          tick(dt) {
            t -= dt
            if (Math.random() < dt * 16) k.fx.emit(SMOKE, crash.x + 6, crash.y + 0.5, crash.z + 6, rnd(0.5), 3.4, rnd(0.5), 6, 0.7, 6.5, 0.85, 0.25, 0.2)
            if (Math.random() < dt * 10) k.fx.emit(FIRE, crash.x + 6, crash.y + 0.4, crash.z + 6, 0, 1, 0, 0.3, 0.3, 0.6, 2, 0.5, 1)
            if (t < 0 && wave < 7) {
              wave++
              t = 11
              if (wave === 1) {
                say(WING, 'Contacts from the north! Armor on the road!')
                const p = path().slice(2)
                for (let i = 0; i < 2; i++) put('attack', 'boar', p[0].x + i * 16, p[0].z - i * 16, 0, { path: [...p, at(v.x - 60, 0, v.z - 80 - i * 25)], speed: 14 })
              } else if (wave === 3) vultures(1, 'attack', v.x - 500, v.z - 900, false)
              else wasps(2 + (wave > 4 ? 1 : 0), 'attack', 700)
            }
          },
          count: () => [b.player.crew, 6],
          marks: () => [at(crash.x, crash.y + 3, crash.z)],
          done: () => b.player.crew >= 6,
        },
        {
          text: 'Fly the crew home and land at the base',
          start() {
            t = 9
            wave = 0
            say(WING, 'All six aboard! Get us out of here!')
            vultures(2, 'home', -900, 2100, false)
          },
          tick(dt) {
            t -= dt
            if (t < 0 && wave < 4) {
              wave++
              t = 10
              wasps(3, 'home', 650)
            }
          },
          marks: () => [at(S.base.x, S.base.y + 4, S.base.z)],
          done: () => near(S.base.x, S.base.z, 46) && b.player.f.landed && b.player.f.v.length() < 3,
        },
      ],
    }
  }
  // the endless one
  let wave = 0,
    rest = 3
  const c = S.base
  const dry = (min: number, max: number) => {
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * 6.283,
        d = min + Math.random() * (max - min),
        x = c.x + Math.cos(a) * d,
        z = c.z + Math.sin(a) * d
      if (H(x, z) > 3 && H(x, z) < 160 && land.map.slope(x, z) < 0.24) return [x, z]
    }
    return [c.x + 120, c.z]
  }
  const mission: Mission = {
    ...info, endless: true, start: [c.x + 250, 70, c.z + 300, 0.4], par: 1e9,
    world: base,
    tasks: [
      {
        text: 'Hold out',
        start() {
          wave = 0
          rest = 4
          say(HQ, 'They are coming for the base. There is nobody else, Raven 1.')
          say(HQ, 'Land on the pad between attacks. The ground crew will patch you up.')
        },
        tick(dt) {
          if (alive('wave', true).length) return
          if (rest <= 0) {
            rest = 9
            if (wave) {
              banner(`WAVE ${wave} CLEARED`, 'Land on the pad to repair', 3, '#9fe8c8')
              k.award(400 + wave * 150, 'WAVE CLEARED')
            }
            groups.wave = []
          }
          rest -= dt
          if (rest > 0) return
          wave++
          banner('WAVE ' + wave, wave % 6 === 0 ? 'GOLIATH INBOUND' : 'Incoming', 2.6, '#ffb347')
          const n = wave
          wasps(Math.min(9, 2 + n), 'wave', 800)
          if (n > 1) vultures(Math.min(4, Math.floor(n / 2)), 'wave', c.x + rnd(900), c.z - 1300)
          for (let i = 0; i < Math.min(5, Math.ceil(n / 2)); i++) {
            const [x, z] = dry(320, 900)
            put('wave', n % 3 === 0 && i === 0 ? 'sam' : i % 2 ? 'boar' : 'flak', x, z, Math.random() * 6, { goal: true })
          }
          if (n % 2 === 0)
            for (let i = 0; i < Math.min(3, n / 2); i++) {
              const path = [[-560, 3300], [-300, 4000], [-600, 4500], [-200, 3600]].map(([x, z]) => at(x, 0, z))
              put('wave', 'boat', -350 + i * 50, 2700 + i * 60, 3, { goal: true, path, speed: 11 })
            }
          if (n % 6 === 0) {
            const u = b.boss(c.x + 300, 260, c.z - 1500, Math.PI)
            u.goal = true
            groups.wave.push(u)
          }
        },
        count: () => [wave, Infinity],
        marks: () => (alive('wave', true).length ? spots('wave') : [at(c.x, c.y + 4, c.z)]),
        done: () => false,
      },
    ],
  }
  return mission
}
