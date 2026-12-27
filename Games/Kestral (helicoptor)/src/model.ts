import * as T from 'three'
import { A, kt, limit, rad } from './aircraft'
import { type State } from './physics'
import { mesh, group, ball, box, paint, plain, rod, texture, V } from './shapes'
import { share } from './engine/air'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
const pearl = paint(0xf3f0e4, 0.24, 0.31),
  graphite = paint(0x232c34, 0.28, 0.4),
  black = paint(0x10171e),
  orange = paint(0xf05b16, 0.25, 0.32),
  steel = paint(0x9ba3a8, 0.64, 0.27),
  rubber = paint(0x34393c),
  glass = paint(0x173746, 0.7, 0.076)
glass.envMapIntensity = 1.5
glass.onBeforeCompile = (shader) => {
  share(shader)
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `
 float rim=pow(1.-abs(dot(normalize(vViewPosition),normal)),2.);
 outgoingLight+=vec3(.085,.166,.204)*smoothstep(-.12,.8,normal.y)*.72+vec3(.19,.22,.23)*rim;
 #include <opaque_fragment>
 `,
  )
}
// z, half-width, half-height, centerline
const stations = [
  [-2.11, 0.04, 0.05, -0.24],
  [-2.07, 0.29, 0.27, -0.21],
  [-1.96, 0.53, 0.48, -0.155],
  [-1.78, 0.72, 0.65, -0.09],
  [-1.56, 0.84, 0.765, -0.043],
  [-1.28, 0.93, 0.86, 0],
  [-0.91, 0.982, 0.91, 0.02],
  [-0.5, 1, 0.93, 0.027],
  [0.44, 0.979, 0.894, 0.039],
  [0.8, 0.9, 0.827, 0.057],
  [1.08, 0.78, 0.71, 0.105],
  [1.42, 0.6, 0.52, 0.176],
  [1.85, 0.385, 0.33, 0.238],
  [2.24, 0.24, 0.218, 0.276],
  [3.4, 0.156, 0.154, 0.335],
  [5.42, 0.095, 0.091, 0.46],
  [5.62, 0.012, 0.012, 0.46],
]
function section(i: number, a: number, r = 1) {
  const [z, w, h, c] = stations[i],
    f = (x: number) => Math.sign(x) * Math.pow(Math.abs(x), i >= 4 && i < 11 ? 0.82 : 1)
  return [w * f(Math.sin(a)) * r, c + h * f(Math.cos(a)) * r, z]
}
function panel(
  g: T.Group,
  m: T.Material,
  i: number,
  end: number,
  a: number,
  b: number,
  r = 1,
  segments = 16,
) {
  const p: number[] = [],
    f: number[] = []
  for (let j = i; j <= end; j++)
    for (let k = 0; k <= segments; k++) {
      const n = p.length / 3
      p.push(...section(j, (a + ((b - a) * k) / segments) * rad, r))
      if (j > i && k > 0) f.push(n - segments - 2, n - 1, n, n - segments - 2, n, n - segments - 1)
    }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setIndex(f)
  geo.computeVertexNormals()
  m.side = T.DoubleSide
  return mesh(g, geo, m)
}
function decal(g: T.Group, label: string, x: number, y: number, z: number, size: number, side: number) {
  const { ctx: c, map } = texture(512, 100)
  c.fillStyle = 'white'
  c.font = 'italic bold 82px sans-serif'
  c.textAlign = 'center'
  c.fillText(label, 256, 80, 490)
  const m = new T.MeshBasicMaterial({ map, transparent: true })
  mesh(g, new T.PlaneGeometry(size, size / 5), m, x, y, z).rotation.y = (side * Math.PI) / 2
}
export function helicopter(scene: T.Scene) {
  const body = group(scene),
    ext = group(body),
    inside = group(body),
    head = group(ext, 0, 1.45, 0),
    rotor = group(head),
    tail = group(ext, -0.212, 0.46, 5.4)
  panel(ext, pearl, 0, 12, 0, 360, 1, 64)
  panel(ext, graphite, 11, 16, 0, 360, 1.008, 40)
  panel(ext, orange, 12, 13, 0, 360, 1.019, 40)
  panel(ext, orange, 14, 15, 82, 106, 1.02)
  panel(ext, orange, 14, 15, 254, 278, 1.02)
  panel(ext, graphite, 0, 11, 125, 235, 1.012, 26)
  panel(ext, orange, 0, 12, 109, 118, 1.04)
  panel(ext, orange, 0, 12, 242, 251, 1.04)
  panel(ext, glass, 0, 6, -107, 107, 1.018, 48)
  panel(ext, graphite, 0, 6, 105, 109, 1.046)
  panel(ext, graphite, 0, 6, 251, 255, 1.046)
  panel(ext, graphite, 0, 6, -4.4, 4.4, 1.043)
  panel(ext, pearl, 0, 5, 148, 212, 1.04)
  panel(ext, glass, 0, 5, 119, 147, 1.03)
  panel(ext, glass, 0, 5, 213, 241, 1.03)
  panel(ext, black, 0, 6, -2.3, 2.3, 1.036)
  panel(ext, pearl, 4, 9, -33, 33, 1.03)
  panel(ext, graphite, 1, 11, 98, 113, 1.025)
  panel(ext, graphite, 1, 11, 247, 262, 1.025)
  for (const side of [-1, 1]) {
    const frame = new T.CatmullRomCurve3(
      Array.from({ length: 12 }, (_, i) => new V(...section(5, side * (30 + i * 7) * rad, 1.031))),
    )
    mesh(ext, new T.TubeGeometry(frame, 22, 0.022, 8, false), graphite)
    for (let j = 2; j < 9; j++) {
      const pt = section(j, side * 109 * rad, 1.048)
      ball(ext, steel, pt[0], pt[1], pt[2], 0.012)
    }
  }

  for (const s of [-1, 1]) {
    rod(ext, black, [0.68 * s, -0.58, -1.31], [0.8 * s, -0.78, -1.27], 0.018)
    ball(ext, steel, s * 0.815, -0.774, -1.247, 0.091, 0.064, 0.076)
    rod(ext, steel, [s * 0.89, -1.116, 1.16], [s * 0.67, -0.754, 0.45], 0.022)
    for (const [i, j] of [
      [6, 7],
      [7, 9],
    ]) {
      panel(ext, glass, i, j, s > 0 ? 36 : -97, s > 0 ? 97 : -36, 1.036, 24)
    }
    for (const i of [6, 7, 9]) {
      const line = new T.CatmullRomCurve3(
        Array.from({ length: 15 }, (_, k) => new V(...section(i, s * (26 + k * 6) * rad, 1.021))),
      )
      mesh(ext, new T.TubeGeometry(line, 24, 0.028, 8, false), graphite)
    }
    for (const z of [-0.68, 0.43]) box(ext, steel, s * 1.003, -0.19, z, 0.032, 0.034, 0.155)
    ball(ext, black, 0.83 * s, 0.14, 0.96, 0.054, 0.28, 0.33)
    for (let i = 0; i < 7; i++)
      box(ext, steel, 0.87 * s, 0.12, 0.79 + i * 0.05, 0.024, 0.32, 0.013).rotation.x = 0.25
    rod(ext, graphite, [s * 0.94, -1.176, -1.38], [s * 0.94, -1.176, 1.4], 0.044)
    rod(ext, graphite, [s * 0.94, -1.176, -1.38], [s * 0.94, -1.057, -1.64], 0.044)
    for (const z of [-0.86, 0.88]) {
      rod(ext, graphite, [s * 0.49, -0.59, z], [s * 0.94, -1.15, z], 0.049)
      box(ext, steel, s * 0.94, -1.138, z, 0.092, 0.064, 0.12)
    }
    rod(ext, graphite, [s * 0.81, -0.895, -0.8], [s * 0.81, -0.895, 0.7], 0.024)
    mesh(ext, new RoundedBoxGeometry(0.53, 0.54, 1.8, 5, 0.22), pearl, 0.314 * s, 0.825, 0.38)
    ball(ext, graphite, s * 0.311, 0.858, -0.433, 0.197, 0.148, 0.131)
    for (let k = 0; k < 6; k++)
      box(ext, graphite, s * 0.586, 0.84, 0.4 + k * 0.067, 0.02, 0.243, 0.031).rotation.x = 0.26
    rod(ext, steel, [s * 0.3, 0.86, 1.06], [s * 0.3, 0.96, 1.56], 0.139)
    rod(ext, black, [s * 0.3, 0.955, 1.55], [s * 0.3, 0.964, 1.582], 0.118)
    box(ext, graphite, s * 0.54, 0.364, 4.31, 1.05, 0.044, 0.34)
    box(ext, orange, s * 1.035, 0.412, 4.31, 0.035, 0.16, 0.346)
    ball(ext, plain(s === 1 ? 0x60ffab : 0xff3426), s * 1.07, 0.465, 4.26, 0.049)
    decal(ext, 'N41KT', 0.25 * s, 0.338, 2.82, 0.82, s)
  }
  box(ext, graphite, 0, 0.753, 5.35, 0.087, 1.85, 0.42).rotation.x = 0.29
  box(ext, orange, 0, 1.51, 5.58, 0.093, 0.28, 0.428).rotation.x = 0.29
  ball(ext, plain(0xff5629), 0, 1.681, 5.635, 0.046)
  rod(ext, black, [0, -0.71, 0.56], [0, -1, 1.09], 0.014)
  ball(ext, steel, 0, -0.72, -1.41, 0.134, 0.101, 0.133)
  ball(ext, plain(0xfffae4), 0, -0.708, -1.503, 0.099, 0.069, 0.071)
  rod(ext, steel, [0, 0.8, 0], [0, 1.492, 0], 0.064)
  for (let k = 0; k < 5; k++)
    rod(
      ext,
      k % 2 ? steel : graphite,
      [0, 1.1 + k * 0.06, 0],
      [0, 1.148 + k * 0.06, 0],
      k % 2 ? 0.194 : 0.145,
    )
  rod(ext, steel, [-0.2, 0.46, 5.4], [0.18, 0.46, 5.4], 0.043)
  const blur = graphite.clone()
  blur.transparent = true
  blur.depthWrite = false
  for (let k = 0; k < 3; k++) {
    const a = group(rotor)
    a.rotation.y = (k * Math.PI * 2) / 3
    rod(a, steel, [0, 0, 0], [0.61, 0, 0], 0.057)
    rod(a, graphite, [0.096, -0.267, 0], [0.351, 0, 0.096], 0.02)
    const streak = mesh(
      a,
      new T.RingGeometry(0.62, 5.05, 24, 1, 0, 0.39),
      new T.MeshBasicMaterial({
        color: 0x202934,
        transparent: true,
        depthWrite: false,
        opacity: 0.13,
        side: T.DoubleSide,
      }),
    )
    streak.rotation.x = Math.PI / 2
    streak.castShadow = false
    box(a, blur, 2.815, 0.012, 0, 4.47, 0.027, 0.182)
    box(group(tail), blur, 0, 0, 0, 0.02, 1.69, 0.093).rotation.x = (k * Math.PI) / 3
  }
  ball(rotor, graphite, 0, 0.049, 0, 0.167, 0.076, 0.167)
  const disc = new T.MeshBasicMaterial({
    side: T.DoubleSide,
    color: 0x3b4852,
    transparent: true,
    opacity: 0.143,
    depthWrite: false,
  })
  const blurred = mesh(head, new T.RingGeometry(0.55, 5.05, 96), disc)
  blurred.rotation.x = Math.PI / 2
  blurred.castShadow = false
  mesh(ext, new T.CircleGeometry(0.85, 36), disc, -0.21, 0.46, 5.4).rotation.y = Math.PI / 2
  // Interior
  for (const s of [-1, 1]) {
    rod(inside, graphite, [0.87 * s, 0.8, -1.04], [0.87 * s, -0.46, -1.61], 0.038)
    rod(inside, black, [0.81 * s, 0.84, -1.02], [0.885 * s, -0.44, -1.58], 0.022)
    rod(inside, graphite, [0.87 * s, -0.46, -1.61], [0.49 * s, -0.71, -1.16], 0.032)
    rod(inside, graphite, [0.87 * s, -0.46, -1.61], [0.46 * s, -0.34, -1.91], 0.027)
    rod(inside, graphite, [0.49 * s, -0.71, -1.16], [0.79 * s, -0.68, -0.48], 0.041)
    for (let i = 0; i < 4; i++)
      ball(
        inside,
        steel,
        s * (0.81 + (0.075 * (0.368 + i * 0.199)) / 1.28),
        0.472 - i * 0.199,
        -1.02 - (0.56 * (0.368 + i * 0.199)) / 1.28 + 0.023,
        0.006,
      )

    rod(inside, black, [0.87 * s, -0.46, -1.61], [0.94 * s, -0.36, 0.54], 0.042)
    rod(inside, graphite, [0.93 * s, 0.624, -0.98], [0.93 * s, -0.61, -0.44], 0.046)
    rod(inside, graphite, [0.93 * s, 0.624, -0.98], [0.93 * s, 0.65, 0.6], 0.059)
    box(inside, rubber, s * 0.87, -0.589, -0.12, 0.18, 0.366, 1.51)
    for (const z of [-0.136, 0.755]) {
      mesh(inside, new RoundedBoxGeometry(0.575, 0.616, 0.143, 4, 0.067), rubber, 0.422 * s, -0.082, z)
      mesh(
        inside,
        new RoundedBoxGeometry(0.556, 0.131, 0.526, 4, 0.063),
        black,
        0.422 * s,
        -0.39,
        z - 0.24,
      )
    }
  }
  // Narrow foot wells leave the outsides of the chin glazing clear.
  const pedals = group(inside)
  box(inside, graphite, 0.338, -0.717, -1.035, 0.524, 0.088, 0.38)
  ball(inside, rubber, 0.34, -0.676, -1.04, 0.086, 0.058, 0.092)
  rod(inside, graphite, [-0.47, -0.696, -1.16], [0.49, -0.696, -1.16], 0.032)
  for (const i of [-1, 1]) {
    const x = 0.346 + i * 0.142
    const p = group(pedals, x, -0.568, -1.19)
    rod(p, steel, [0, -0.1, 0.132], [0, 0.02, -0.022], 0.014)
    box(p, rubber, 0, 0.019, -0.024, 0.139, 0.081, 0.038).rotation.x = 0.36
    for (let j = 0; j < 4; j++) box(p, black, 0, j * 0.017 - 0.009, -0.002, 0.131, 0.007, 0.008)
    rod(inside, graphite, [0.795 * i, -0.674, -0.71], [0.87 * i, -0.46, -1.61], 0.039)
    box(inside, black, 0.85 * i, -0.32, -0.168, 0.127, 0.071, 0.31)
    rod(inside, steel, [0.788 * i, -0.295, -0.22], [0.788 * i, -0.195, -0.054], 0.017)
    rod(inside, orange, [0.788 * i, -0.26, -0.16], [0.788 * i, -0.195, -0.054], 0.024)
    rod(inside, graphite, [0.95 * i, -0.628, 0.25], [0.91 * i, 0.702, 0.25], 0.054)
  }
  box(inside, graphite, 0, 0.79, -0.064, 1.85, 0.16, 2.21)
  box(inside, black, 0, -0.71, -0.062, 1.8, 0.08, 1.76)
  box(inside, graphite, 0, 0.02, 0.99, 1.82, 1.32, 0.12)
  const panelG = group(inside, 0.14, -0.294, -1.567)
  panelG.rotation.x = -0.17
  mesh(panelG, new RoundedBoxGeometry(1.01, 0.61, 0.36, 5, 0.085), black)
  mesh(panelG, new RoundedBoxGeometry(1.081, 0.056, 0.442, 4, 0.026), rubber, 0, 0.305, 0.029)
  const { ctx: c, map } = texture(1024, 512)
  mesh(panelG, new T.PlaneGeometry(0.941, 0.47), new T.MeshBasicMaterial({ map, color: new T.Color(1.35, 1.35, 1.35) }), 0, 0.008, 0.185)
  for (const x of [-0.452, 0.452]) for (const y of [-0.24, 0.24]) ball(panelG, steel, x, y, 0.195, 0.009)
  for (let i = 0; i < 8; i++)
    rod(
      panelG,
      i === 6 ? orange : rubber,
      [-0.35 + i * 0.1, -0.249, 0.18],
      [-0.35 + i * 0.1, -0.249, 0.227],
      0.015,
    )
  const stick = group(inside, 0.34, -0.68, -1.04)
  rod(stick, steel, [0, 0, 0], [0, 0.355, 0], 0.016)
  rod(stick, black, [0, 0.35, 0], [0, 0.49, 0.038], 0.032)
  ball(stick, orange, 0, 0.495, 0.047, 0.016)
  const lever = group(inside, -0.08, -0.55, -0.54)
  rod(lever, black, [0, 0, 0], [0, 0, -0.53], 0.032)
  let last = -100
  function update(s: State, mode: number) {
    inside.visible = mode === 0
    ext.visible = mode >= 2
    head.rotation.x = s.actual.pitch * A.tilt
    head.rotation.z = s.actual.bank * A.tilt
    rotor.rotation.y = s.phase
    tail.rotation.x = s.tailPhase
    blur.opacity = limit(1 - s.rpm / 420, 0.115, 1)
    disc.opacity = 0.143 * limit(s.rpm / 400, 0, 1)
    pedals.children[0].position.z = -1.19 - (s.actual.pedal - 0.29) * 0.12
    pedals.children[1].position.z = -1.19 + (s.actual.pedal - 0.29) * 0.12
    stick.rotation.x = s.actual.pitch * 0.4
    stick.rotation.z = s.actual.bank * 0.36
    lever.rotation.x = s.actual.collective
    if (!inside.visible || (s.tick >= last && s.tick - last < 6)) return
    last = s.tick
    c.fillStyle = '#171d21'
    c.fillRect(0, 0, 1024, 512)
    const round = (x: number, y: number, r: number, col: string) => {
      c.beginPath()
      c.arc(x, y, r, 0, 7)
      c.fillStyle = col
      c.fill()
    }
    const gauge = (x: number, y: number, name: string, value: number, max: number) => {
      round(x, y, 115, '#505962')
      round(x, y, 111, '#080d10')
      round(x, y, 99, '#171b1f')
      c.textAlign = 'center'
      for (let i = 0; i <= 40; i++) {
        const a = (-141 + (282 * i) / 40) * rad
        c.strokeStyle = i > 36 ? '#fc653a' : '#eee'
        c.lineWidth = i % 5 ? 2 : 5
        c.beginPath()
        c.moveTo(x + 96 * Math.sin(a), y - 96 * Math.cos(a))
        c.lineTo(x + (i % 5 ? 89 : 78) * Math.sin(a), y - (i % 5 ? 89 : 78) * Math.cos(a))
        c.stroke()
      }
      c.fillStyle = 'white'
      c.font = 'bold 21px monospace'
      c.fillText(name, x, y - 30)
      c.fillStyle = '#91a5ae'
      c.font = 'bold 14px monospace'
      for (const i of [1, 2, 3, 5, 6, 7]) {
        const b = (-141 + (282 * i) / 8) * rad
        c.fillText(String(Math.round((max * i) / 8)), x + 68 * Math.sin(b), y - 68 * Math.cos(b) + 4)
      }
      const a = (-141 + 282 * limit(value / max, 0, 1)) * rad
      c.strokeStyle = '#ff9a46'
      c.lineWidth = 6
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + 84 * Math.sin(a), y - 84 * Math.cos(a))
      c.stroke()
      round(x, y, 9, '#b7bdbe')
      c.fillStyle = 'white'
      c.font = 'bold 31px monospace'
      c.fillText(String(Math.round(value)), x, y + 54)
    }
    gauge(127, 133, 'KTS', s.air.length() / kt, 140)
    gauge(127, 379, 'RPM', s.rpm, 470)
    gauge(896, 133, 'AGL FT', Math.max(0, s.agl - 1.22) / 0.3048, 2000)
    gauge(896, 379, 'TQ %', s.engine / 3100, 110)
    c.save()
    c.beginPath()
    c.rect(265, 32, 494, 452)
    c.clip()
    c.translate(512, 256)
    c.rotate(-s.e.z)
    c.translate(0, s.e.x * 390)
    c.fillStyle = '#438bb5'
    c.fillRect(-600, -1100, 1200, 1100)
    c.fillStyle = '#8e5536'
    c.fillRect(-600, 0, 1200, 1100)
    for (let i = -5; i <= 5; i++) {
      c.fillStyle = 'white'
      c.fillRect(i ? -51 : -500, i * 54, i ? 102 : 1000, 3)
    }
    c.restore()
    c.fillStyle = '#1e2e38'
    c.fillRect(265, 421, 494, 63)
    c.fillStyle = '#f3f6f8'
    c.font = 'bold 26px monospace'
    c.fillText(
      'VS ' + Math.round(s.v.y * 196.85) + '   COL ' + Math.round(s.actual.collective * 100) + '%',
      512,
      464,
    )
    c.fillStyle = '#ffd36a'
    c.fillRect(412, 254, 200, 6)
    c.fillStyle = 'black'
    c.fillRect(443, 34, 138, 54)
    c.font = 'bold 40px monospace'
    c.fillStyle = 'white'
    c.fillText(String(Math.round((360 - s.e.y / rad) % 360) % 360).padStart(3, '0') + '°', 512, 75)
    map.needsUpdate = true
  }
  return { body, update, glass }
}
