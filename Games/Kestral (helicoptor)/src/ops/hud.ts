import * as T from 'three'
import { limit, wrap } from '../aircraft'
import type { Battle } from './battle'
import type { Land } from '../land'
import { HALF } from '../fjord'
// The helmet display, drawn on one flat canvas above the picture
export type HudInfo = {
  title: string
  tasks: { text: string; count?: [number, number]; state: 0 | 1 | 2 }[]
  time?: number
  marks: T.Vector3[]
  zone?: { p: T.Vector3; r: number }
  score: number
  mult: number
  combo: number
  boss?: { name: string; hp: number; parts: number; total: number }
  aimYaw: number
  keys: Record<string, string>
  pad: boolean
  cockpit: boolean
  hot: number
}
const W = '#e8f1ee',
  G = '#9fe8c8',
  A = '#ffb347',
  R = '#ff4a38'
const FONT = "'Inter Variable',Inter,sans-serif"
export function createHud(canvas: HTMLCanvasElement, land: Land) {
  const x = canvas.getContext('2d')!
  let w = 0,
    h = 0,
    s = 1
  // the map: water, height and light
  const map = document.createElement('canvas')
  map.width = map.height = 512
  {
    const c = map.getContext('2d')!,
      im = c.createImageData(512, 512)
    for (let j = 0, k = 0; j < 512; j++)
      for (let i = 0; i < 512; i++, k += 4) {
        const X = -HALF + ((i + 0.5) * 2 * HALF) / 512,
          Z = -HALF + ((j + 0.5) * 2 * HALF) / 512,
          y = land.map.height(X, Z)
        const l = limit(0.55 + (land.map.height(X + 24, Z + 24) - y) * 0.016, 0.15, 1.1)
        if (y < 0) im.data.set([28, 66, 84, 255], k)
        else {
          const u = limit(y / 900, 0, 1)
          im.data.set([(54 + u * 90) * l, (76 + u * 70) * l, (60 + u * 84) * l, 255], k)
        }
      }
    c.putImageData(im, 0, 0)
    c.strokeStyle = '#a58f63'
    c.lineWidth = 1.4
    for (const r of land.map.sites ? roadsOf() : []) {
      c.beginPath()
      r.forEach(([a, b], i) => c[i ? 'lineTo' : 'moveTo'](((a + HALF) / (2 * HALF)) * 512, ((b + HALF) / (2 * HALF)) * 512))
      c.stroke()
    }
  }
  function roadsOf() {
    return land.roads ?? []
  }
  const pops: { t: number; text: string; color: string }[] = [],
    stings: { a: number; t: number; n: number }[] = []
  let mark = 0,
    markKill = false,
    radio: { who: string; text: string; t: number; life: number } | null = null
  const queue: { who: string; text: string }[] = []
  let banner: { big: string; small: string; t: number; life: number; color: string } | null = null,
    clock = 0
  const v = new T.Vector3(),
    f = new T.Vector3(),
    q = new T.Quaternion()
  function size() {
    const d = Math.min(1.5, devicePixelRatio || 1)
    w = innerWidth
    h = innerHeight
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
      canvas.width = Math.round(w * d)
      canvas.height = Math.round(h * d)
    }
    s = limit(Math.min(w / 1500, h / 860), 0.62, 1.5)
    x.setTransform(d, 0, 0, d, 0, 0)
  }
  const text = (t: string, X: number, Y: number, px: number, color = W, align: CanvasTextAlign = 'left', weight = 600, space = 0) => {
    x.font = `${weight} ${px * s}px ${FONT}`
    x.textAlign = align
    x.letterSpacing = space * s + 'px'
    x.fillStyle = 'rgba(0,0,0,.55)'
    x.fillText(t, X + 1, Y + 1.5)
    x.fillStyle = color
    x.fillText(t, X, Y)
    x.letterSpacing = '0px'
  }
  const line = (pts: number[], color: string, wd: number, close = false) => {
    x.beginPath()
    for (let i = 0; i < pts.length; i += 2) x[i ? 'lineTo' : 'moveTo'](pts[i], pts[i + 1])
    if (close) x.closePath()
    x.strokeStyle = 'rgba(0,0,0,.4)'
    x.lineWidth = wd * s + 2
    x.stroke()
    x.strokeStyle = color
    x.lineWidth = wd * s
    x.stroke()
  }
  function brackets(cx: number, cy: number, r: number, color: string, wd = 2, len = 0.35) {
    const l = r * 2 * len
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) line([cx + a * r, cy + b * (r - l / 1), cx + a * r, cy + b * r, cx + a * (r - l), cy + b * r], color, wd)
  }
  function plate(X: number, Y: number, W2: number, H2: number, cut = 10) {
    const c = cut * s
    x.beginPath()
    x.moveTo(X + c, Y)
    x.lineTo(X + W2, Y)
    x.lineTo(X + W2, Y + H2 - c)
    x.lineTo(X + W2 - c, Y + H2)
    x.lineTo(X, Y + H2)
    x.lineTo(X, Y + c)
    x.closePath()
    x.fillStyle = 'rgba(8,16,20,.46)'
    x.fill()
    x.strokeStyle = 'rgba(190,225,215,.16)'
    x.lineWidth = 1
    x.stroke()
  }
  function draw(cam: T.PerspectiveCamera, b: Battle, i: HudInfo, dt: number) {
    size()
    clock += dt
    x.clearRect(0, 0, w, h)
    const p = b.player,
      me = p.f,
      cx = w / 2,
      cy = h / 2
    f.set(0, 0, -1).applyQuaternion(cam.quaternion)
    const project = (at: T.Vector3) => {
      v.copy(at).sub(cam.position)
      const front = v.dot(f) > 0.5
      v.copy(at).project(cam)
      return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, front }
    }
    x.lineJoin = 'miter'
    // enemies
    for (const u of b.units) {
      if (!u.alive || u.spec.quiet || u.hp > 1e8) continue
      const d = u.mid.distanceTo(me.p)
      if (d > 3000 || (u.kind === 'goliath' && u.parts.some((k) => k.alive))) continue
      const at = project(u.mid.clone())
      if (!at.front || at.x < -20 || at.x > w + 20 || at.y < -20 || at.y > h + 20) continue
      const goal = u.goal,
        col = goal ? A : R,
        k = p.target === u
      if (k || u.hurt > 0 || p.locks.some((l) => l.u === u)) {
        const r = limit((Math.max(...u.spec.box) * h * 0.62) / Math.max(d, 10), 15 * s, 120 * s)
        x.globalAlpha = 0.95
        if (k) {
          brackets(at.x, at.y, r, u.hurt > 0 ? '#fff' : col, 2, 0.28)
          text((u.label === 'engine' ? 'ENGINE' : u.label.startsWith('turret') ? 'GUN MOUNT' : u.label) + '   ' + Math.round(d) + ' m', cx, cy + 66 * s, 11.5, col, 'center', 700, 0.9)
        }
        const bw = Math.max(34 * s, r * 1.4)
        x.fillStyle = 'rgba(0,0,0,.55)'
        x.fillRect(at.x - bw / 2 - 1, at.y - r - 12 * s, bw + 2, 5 * s)
        x.fillStyle = col
        x.fillRect(at.x - bw / 2, at.y - r - 11 * s, bw * limit(u.hp / u.max, 0, 1), 3 * s)
      } else if (!goal) {
        const z = 4.4 * s
        x.globalAlpha = limit(1.25 - d / 3200, 0.35, 0.95)
        x.beginPath()
        const Y = at.y - limit((u.spec.box[1] * 1.9 * h) / Math.max(d, 10), 0, 90) - 12 * s
        x.moveTo(at.x, Y + z)
        x.lineTo(at.x - z, Y - z * 0.6)
        x.lineTo(at.x + z, Y - z * 0.6)
        x.closePath()
        x.fillStyle = 'rgba(0,0,0,.5)'
        x.lineWidth = 3
        x.strokeStyle = 'rgba(0,0,0,.45)'
        x.stroke()
        x.fillStyle = col
        x.fill()
      }
      x.globalAlpha = 1
    }
    // locks close in on their targets
    p.locks.forEach((l, n) => {
      const at = project(l.u.mid.clone())
      if (!at.front) return
      const t = limit(l.t / 0.25, 0, 1),
        r = (60 - 36 * t + n * 1.5) * s
      x.save()
      x.translate(at.x, at.y)
      x.rotate((1 - t) * 1.2 + Math.PI / 4)
      line([-r, -r, r, -r, r, r, -r, r], t >= 1 ? R : A, 2, true)
      x.restore()
    })
    // where to go; marks that crowd each other share one label
    const drawn: number[] = []
    for (const m of i.marks) {
      const at = project(m),
        d = m.distanceTo(me.p),
        pad = 70 * s,
        inside = at.front && at.x > pad && at.x < w - pad && at.y > pad && at.y < h - pad
      const label = d > 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m'
      if (inside) {
        if (p.target && p.target.mid.distanceTo(m) < 9) continue
        let crowd = Math.hypot(at.x - cx, at.y - cy) < 60 * s
        for (let n = 0; n < drawn.length; n += 2) if (Math.abs(drawn[n] - at.x) < 44 * s && Math.abs(drawn[n + 1] - at.y) < 26 * s) crowd = true
        drawn.push(at.x, at.y)
        const z = (crowd ? 6.5 : 9) * s
        line([at.x, at.y - z, at.x + z, at.y, at.x, at.y + z, at.x - z, at.y], A, 2.2, true)
        x.fillStyle = A
        x.fillRect(at.x - 1.5 * s, at.y - 1.5 * s, 3 * s, 3 * s)
        if (!crowd) text(label, at.x, at.y + 25 * s, 12, W, 'center', 650)
      } else {
        let dx = at.x - cx,
          dy = at.y - cy
        if (!at.front) {
          dx = -dx
          dy = Math.abs(dy) + h
        }
        const k = Math.min((w / 2 - pad) / Math.max(1, Math.abs(dx)), (h / 2 - pad) / Math.max(1, Math.abs(dy)))
        const X = cx + dx * k,
          Y = cy + dy * k,
          a = Math.atan2(dy, dx)
        x.save()
        x.translate(X, Y)
        x.rotate(a)
        line([-7 * s, -10 * s, 7 * s, 0, -7 * s, 10 * s], A, 3.4)
        x.restore()
        text(label, X - Math.cos(a) * 28 * s, Y - Math.sin(a) * 22 * s + 4 * s, 11.5, W, 'center', 650)
      }
    }
    if (p.alive) {
      // the sight
      const busy = p.target ? A : W
      x.strokeStyle = 'rgba(0,0,0,.45)'
      x.lineWidth = 3.4 * s
      const ring = (r: number, a0: number, a1: number, c: string, wd: number) => {
        x.beginPath()
        x.arc(cx, cy, r * s, a0, a1)
        x.strokeStyle = 'rgba(0,0,0,.4)'
        x.lineWidth = wd * s + 2
        x.stroke()
        x.strokeStyle = c
        x.lineWidth = wd * s
        x.stroke()
      }
      const open = 17 + p.heat * 9
      for (let k = 0; k < 4; k++) ring(open, k * 1.5708 + 0.5, k * 1.5708 + 1.07, busy, 2)
      x.fillStyle = busy
      x.beginPath()
      x.arc(cx, cy, 1.9 * s, 0, 7)
      x.fill()
      // heat to the right, sprint to the left
      ring(46, -0.62, 0.62, 'rgba(230,245,240,.18)', 4)
      if (p.heat > 0.01) ring(46, 0.62 - 1.24 * p.heat, 0.62, p.jam ? (clock % 0.3 < 0.15 ? R : '#661b14') : p.heat > 0.72 ? A : W, 4)
      ring(46, Math.PI - 0.62, Math.PI + 0.62, 'rgba(230,245,240,.18)', 4)
      ring(46, Math.PI - 0.62, Math.PI - 0.62 + 1.24 * me.boost, me.spent ? R : me.boosting ? '#7fd8ff' : G, 4)
      if (p.jam) text('OVERHEAT', cx + 66 * s, cy + 4 * s, 12, R, 'left', 750, 1.4)
      // speed and height beside it
      const kt = Math.round(Math.hypot(me.v.x, me.v.z) / 0.5144),
        ft = Math.round(Math.max(0, me.agl - 1.8) / 0.3048)
      text(String(kt), cx - 118 * s, cy + 6 * s, 21, W, 'right', 640)
      text('KT', cx - 112 * s, cy + 6 * s, 10.5, G, 'left', 650, 0.8)
      text(String(ft), cx + 142 * s, cy + 6 * s, 21, ft < 60 && me.v.y < -4 ? R : W, 'right', 640)
      text('FT', cx + 148 * s, cy + 6 * s, 10.5, G, 'left', 650, 0.8)
      if (p.locks.length) text(p.locks.length + (p.locks.length > 1 ? ' TARGETS LOCKED' : ' TARGET LOCKED'), cx, cy + 84 * s, 12.5, R, 'center', 750, 1.6)
      if (mark > 0) {
        mark -= dt
        const k = limit(mark / 0.16, 0, 1),
          r = (markKill ? 15 : 10) * s,
          o = (markKill ? 27 : 21) * s
        x.globalAlpha = k
        for (let n = 0; n < 4; n++) {
          const a = n * 1.5708 + 0.7854,
            c = Math.cos(a),
            e = Math.sin(a)
          line([cx + c * r, cy + e * r, cx + c * o, cy + e * o], markKill ? R : '#fff', markKill ? 3.4 : 2.2)
        }
        x.globalAlpha = 1
      }
      // seekers on the way
      const inc = b.incoming()
      if (inc.length) {
        const flash = clock % 0.36 < 0.2
        if (flash) text('MISSILE', cx, cy - 118 * s, 21, R, 'center', 800, 5)
        text(p.flares >= 1 ? (i.pad ? 'LB' : i.keys.flare) + '  FLARES' : 'BREAK HARD', cx, cy - 98 * s, 12, W, 'center', 650, 1.2)
        for (const r of inc) {
          v.copy(r.p).sub(me.p)
          q.copy(cam.quaternion).invert()
          v.applyQuaternion(q)
          const a = Math.atan2(-v.y, v.x),
            d = v.length(),
            rr = (92 + limit(d / 12, 0, 46)) * s
          x.save()
          x.translate(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)
          x.rotate(a)
          x.fillStyle = flash ? R : '#ff9a88'
          x.beginPath()
          x.moveTo(-15 * s, 0)
          x.lineTo(7 * s, -9 * s)
          x.lineTo(7 * s, 9 * s)
          x.fill()
          x.restore()
        }
      } else if (i.hot > 0.98 && b.units.some((u) => u.kind === 'sam' && u.alive && u.lock > 0.8)) text('SAM TRACKING', cx, cy - 100 * s, 13, A, 'center', 750, 2.4)
      // which way the blow came from
      for (let n = stings.length - 1; n >= 0; n--) {
        const k = stings[n]
        k.t -= dt
        if (k.t <= 0) {
          stings.splice(n, 1)
          continue
        }
        const a = -wrap(k.a - i.aimYaw) - Math.PI / 2
        x.globalAlpha = limit(k.t / 0.7, 0, 1)
        x.beginPath()
        x.arc(cx, cy, 168 * s, a - 0.22, a + 0.22)
        x.strokeStyle = R
        x.lineWidth = (6 + k.n * 0.3) * s
        x.stroke()
        x.globalAlpha = 1
      }
      if (me.agl < 26 && me.v.y < -9 && clock % 0.4 < 0.24) text('PULL UP', cx, cy + 112 * s, 22, R, 'center', 800, 4)
    }
    // points
    for (let n = pops.length - 1; n >= 0; n--) {
      const k = pops[n]
      k.t += dt
      if (k.t > 1.7) {
        pops.splice(n, 1)
        continue
      }
      x.globalAlpha = limit((1.7 - k.t) * 2.2, 0, 1)
      text(k.text, cx + 78 * s, cy - (34 + (pops.length - 1 - n) * 19) * s, 14, k.color, 'left', 700, 0.4)
      x.globalAlpha = 1
    }
    // compass
    {
      const yaw = -i.aimYaw,
        wd = 230 * s,
        y0 = 30 * s
      x.save()
      x.beginPath()
      x.rect(cx - wd, 0, wd * 2, 62 * s)
      x.clip()
      for (let k = 0; k < 72; k++) {
        const a = wrap((k * Math.PI) / 36 - yaw),
          X = cx + a * 215 * s
        if (Math.abs(a) > 1.12) continue
        x.globalAlpha = 1 - (Math.abs(a) / 1.12) ** 2
        const big = k % 9 === 0
        x.fillStyle = W
        x.fillRect(X - 0.7, y0, 1.5, (big ? 9 : k % 3 ? 4 : 6) * s)
        if (big) text(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][k / 9], X, y0 - 5 * s, k % 18 ? 10.5 : 13, k ? W : A, 'center', 700)
      }
      for (const m of i.marks) {
        const a = wrap(Math.atan2(m.x - me.p.x, -(m.z - me.p.z)) - yaw),
          X = cx + limit(a, -1.05, 1.05) * 215 * s
        x.globalAlpha = 1
        x.fillStyle = A
        x.beginPath()
        x.moveTo(X, y0 + 12 * s)
        x.lineTo(X - 5 * s, y0 + 20 * s)
        x.lineTo(X + 5 * s, y0 + 20 * s)
        x.fill()
      }
      x.restore()
      x.globalAlpha = 1
    }
    // orders
    {
      const X = 34 * s
      let Y = 44 * s
      text(i.title.toUpperCase(), X, Y, 12, G, 'left', 750, 2.6)
      Y += 24 * s
      for (const t of i.tasks) {
        if (t.state === 2) continue
        x.fillStyle = t.state ? A : 'rgba(230,240,236,.4)'
        x.fillRect(X, Y - 9 * s, 3 * s, 11 * s)
        text(t.text + (t.count ? `  ${t.count[0]}/${t.count[1]}` : ''), X + 12 * s, Y, 15.5, t.state ? W : 'rgba(225,236,232,.6)', 'left', 620)
        Y += 23 * s
        break
      }
      if (i.time !== undefined) {
        const t = Math.max(0, i.time),
          m = Math.floor(t / 60)
        text(`${m}:${String(Math.floor(t % 60)).padStart(2, '0')}.${Math.floor((t % 1) * 10)}`, X + 12 * s, Y + 10 * s, 25, t < 15 ? R : W, 'left', 660)
      }
    }
    // score
    {
      const X = w - 86 * s
      text(Math.round(i.score).toLocaleString('en-US'), X, 48 * s, 25, W, 'right', 680)
      if (i.mult > 1) {
        text('×' + i.mult, X, 77 * s, 20, A, 'right', 800)
        x.fillStyle = 'rgba(0,0,0,.4)'
        x.fillRect(X - 110 * s, 85 * s, 110 * s, 3 * s)
        x.fillStyle = A
        x.fillRect(X - 110 * s * limit(i.combo, 0, 1), 85 * s, 110 * s * limit(i.combo, 0, 1), 3 * s)
      }
    }
    // map
    {
      const r = 88 * s,
        X = 34 * s + r,
        Y = h - 34 * s - r,
        range = 1500,
        k = (512 / (2 * HALF)) * 1
      x.save()
      x.beginPath()
      x.arc(X, Y, r, 0, 7)
      x.fillStyle = 'rgba(6,14,18,.6)'
      x.fill()
      x.clip()
      x.translate(X, Y)
      x.rotate(i.aimYaw)
      const z = r / range / k
      x.scale(z, z)
      x.globalAlpha = 0.8
      x.drawImage(map, -(me.p.x + HALF) * k, -(me.p.z + HALF) * k)
      x.restore()
      x.globalAlpha = 1
      x.beginPath()
      x.arc(X, Y, r, 0, 7)
      x.strokeStyle = 'rgba(200,232,222,.42)'
      x.lineWidth = 1.5
      x.stroke()
      const c = Math.cos(i.aimYaw),
        e = Math.sin(i.aimYaw)
      const spot = (at: T.Vector3, edge: boolean) => {
        let dx = (at.x - me.p.x) / range,
          dz = (at.z - me.p.z) / range
        const l = Math.hypot(dx, dz)
        if (l > 0.96) {
          if (!edge) return null
          dx *= 0.96 / l
          dz *= 0.96 / l
        }
        return [X + (dx * c - dz * e) * r, Y + (dx * e + dz * c) * r]
      }
      for (const u of b.units) {
        if (!u.alive || u.spec.quiet || u.parent || u.hp > 1e8) continue
        const o = spot(u.p, false)
        if (!o) continue
        x.fillStyle = u.goal ? A : R
        const z2 = (u.spec.air ? 3.4 : 2.8) * s
        if (u.spec.air) {
          x.beginPath()
          x.moveTo(o[0], o[1] - z2 * 1.3)
          x.lineTo(o[0] + z2, o[1] + z2)
          x.lineTo(o[0] - z2, o[1] + z2)
          x.fill()
        } else x.fillRect(o[0] - z2, o[1] - z2, z2 * 2, z2 * 2)
      }
      for (const m of b.incoming()) {
        const o = spot(m.p, true)!
        x.fillStyle = '#fff'
        x.beginPath()
        x.arc(o[0], o[1], 2.6 * s, 0, 7)
        x.fill()
      }
      for (const m of i.marks) {
        const o = spot(m, true)!
        x.strokeStyle = A
        x.lineWidth = 2 * s
        x.beginPath()
        x.arc(o[0], o[1], 5 * s, 0, 7)
        x.stroke()
      }
      x.fillStyle = W
      x.save()
      x.translate(X, Y)
      x.rotate(-wrap(me.yaw - i.aimYaw))
      x.beginPath()
      x.moveTo(0, -8 * s)
      x.lineTo(5.5 * s, 6 * s)
      x.lineTo(0, 3 * s)
      x.lineTo(-5.5 * s, 6 * s)
      x.fill()
      x.restore()
    }
    // hull
    {
      const bw = 300 * s,
        X = cx - bw / 2,
        Y = h - 46 * s,
        low = p.hull < 30
      plate(X - 14 * s, Y - 20 * s, bw + 28 * s, 50 * s)
      text('HULL', X, Y - 5 * s, 10, G, 'left', 700, 1.4)
      text(Math.ceil(p.hull) + '%', X + bw, Y - 5 * s, 12, low ? R : W, 'right', 700)
      for (let k = 0; k < 4; k++) {
        const sx = X + (k * (bw + 4 * s)) / 4,
          sw = (bw - 12 * s) / 4,
          v2 = limit((p.hull - k * 25) / 25, 0, 1)
        x.fillStyle = 'rgba(220,240,232,.16)'
        x.fillRect(sx, Y, sw, 8 * s)
        x.fillStyle = low ? (clock % 0.5 < 0.3 ? R : '#8f2a1f') : p.hull < 55 ? A : W
        x.fillRect(sx, Y, sw * v2, 8 * s)
      }
      // overdrive
      const full = p.drive >= 1
      x.fillStyle = 'rgba(220,240,232,.14)'
      x.fillRect(X, Y + 14 * s, bw, 4 * s)
      x.fillStyle = p.over > 0 ? '#fff' : full ? (clock % 0.6 < 0.35 ? '#ffd98a' : A) : '#c9854a'
      x.fillRect(X, Y + 14 * s, bw * (p.over > 0 ? p.over : Math.min(1, p.drive)), 4 * s)
      if (full && p.over <= 0) text((i.pad ? 'R3' : i.keys.drive) + '  OVERDRIVE READY', cx, Y - 28 * s, 12.5, A, 'center', 750, 1.6)
    }
    // arms
    {
      const X = w - 34 * s,
        Y = h - 36 * s,
        rows: [string, string, number, number][] = [
          ['FLARES', i.pad ? 'LB' : i.keys.flare, p.flares, 3],
          ['MISSILES', i.pad ? 'LT' : 'RMB', p.missiles, 4],
          ['ROCKETS', i.pad ? 'RB' : i.keys.rocket, p.rockets, 14],
        ]
      plate(X - 214 * s, Y - 82 * s, 214 * s, 96 * s)
      rows.forEach(([n, key, have, max], k) => {
        const y = Y - k * 26 * s
        text(n, X - 200 * s, y, 11, have >= 1 ? W : 'rgba(255,140,120,.9)', 'left', 680, 1)
        text(key, X - 126 * s, y, 10.5, G, 'left', 600)
        const wd = 80 * s,
          g = max > 6 ? 1.6 * s : 4 * s,
          c = (wd - g * (max - 1)) / max
        for (let m = 0; m < max; m++) {
          const u = limit(have - m, 0, 1)
          x.fillStyle = 'rgba(220,240,232,.17)'
          x.fillRect(X - 92 * s + m * (c + g), y - 9 * s, c, 10 * s)
          x.fillStyle = u >= 1 ? W : 'rgba(255,179,71,.75)'
          x.fillRect(X - 92 * s + m * (c + g), y - 9 * s + 10 * s * (1 - u), c, 10 * s * u)
        }
      })
    }
    if (i.boss) {
      const bw = Math.min(520 * s, w * 0.5),
        X = cx - bw / 2,
        Y = 92 * s
      text(i.boss.name, cx, Y - 8 * s, 14, W, 'center', 750, 5)
      x.fillStyle = 'rgba(0,0,0,.5)'
      x.fillRect(X - 1, Y - 1, bw + 2, 9 * s + 2)
      x.fillStyle = R
      x.fillRect(X, Y, bw * limit(i.boss.hp, 0, 1), 9 * s)
      text(i.boss.parts ? `ARMORED · DESTROY THE ENGINES AND GUNS ${i.boss.total - i.boss.parts}/${i.boss.total}` : 'EXPOSED · FINISH IT', cx, Y + 25 * s, 10.5, A, 'center', 700, 1.2)
    }
    // radio
    if (!radio && queue.length) {
      const n = queue.shift()!
      radio = { ...n, t: 0, life: 1.7 + n.text.length * 0.047 }
    }
    if (radio) {
      radio.t += dt
      const a = limit(Math.min(radio.t * 6, (radio.life - radio.t) * 3), 0, 1),
        shown = radio.text.slice(0, Math.floor(radio.t * 62)),
        Y = h - 90 * s
      x.globalAlpha = a
      x.font = `560 ${16 * s}px ${FONT}`
      const tw = x.measureText(radio.text).width
      x.fillStyle = 'rgba(6,12,15,.5)'
      x.fillRect(cx - tw / 2 - 18 * s, Y - 35 * s, tw + 36 * s, 48 * s)
      text(radio.who, cx, Y - 19 * s, 10.5, A, 'center', 750, 2)
      text(shown, cx - tw / 2, Y + 2 * s, 16, W, 'left', 560)
      x.globalAlpha = 1
      if (radio.t > radio.life) radio = null
    }
    if (banner) {
      banner.t += dt
      const a = limit(Math.min(banner.t * 5, (banner.life - banner.t) * 2.4), 0, 1),
        Y = h * 0.29,
        sp = (1 - limit(banner.t * 2.6, 0, 1)) ** 2
      x.globalAlpha = a
      const g = x.createLinearGradient(cx - 420 * s, 0, cx + 420 * s, 0)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(0.5, 'rgba(0,0,0,.42)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      x.fillStyle = g
      x.fillRect(cx - 420 * s, Y - 42 * s, 840 * s, 80 * s)
      text(banner.big, cx, Y, 34, banner.color, 'center', 780, 7 + sp * 26)
      text(banner.small, cx, Y + 24 * s, 13, W, 'center', 600, 2.4)
      x.globalAlpha = 1
      if (banner.t > banner.life) banner = null
    }
  }
  return {
    draw, map,
    clear() {
      size()
      x.clearRect(0, 0, w, h)
    },
    reset() {
      pops.length = stings.length = queue.length = 0
      radio = banner = null
    },
    hit(kill: boolean) {
      mark = kill ? 0.34 : 0.16
      markKill = kill
    },
    pop(t: string, color = W) {
      pops.push({ t: 0, text: t, color })
      if (pops.length > 6) pops.shift()
    },
    sting(a: number, n: number) {
      stings.push({ a, t: 1.1, n })
      if (stings.length > 7) stings.shift()
    },
    say(who: string, t: string, now = false) {
      if (now) {
        queue.length = 0
        radio = null
      }
      if (queue.length < 4 && !queue.some((k) => k.text === t)) queue.push({ who, text: t })
    },
    banner(big: string, small: string, life = 3, color = W) {
      banner = { big, small, t: 0, life, color }
    },
  }
}
export type Hud = ReturnType<typeof createHud>
