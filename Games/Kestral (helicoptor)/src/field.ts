import * as T from 'three'
import { group, box, mesh, plain, paint, rod, texture, ball } from './shapes'
import { share } from './engine/air'
import { pads, random } from './lake'
import type { State } from './physics'
export function airfield(world: T.Group) {
  const { ctx: c, map } = texture(1024, 1024),
    rng = random()
  c.fillStyle = '#898781'
  c.fillRect(0, 0, 1024, 1024)
  for (let i = 0; i < 120000; i++) {
    c.fillStyle = rng() < 0.5 ? '#ffffff19' : '#00000021'
    c.fillRect(rng() * 1024, rng() * 1024, 3, 2)
  }
  for (let i = 0; i < 1024; i += 205) {
    c.fillStyle = '#56524c'
    c.fillRect(i, 0, 3, 1024)
    c.fillRect(0, i, 1024, 3)
  }
  c.strokeStyle = '#ffbe42'
  c.lineWidth = 14
  c.strokeRect(26, 26, 972, 972)
  c.lineWidth = 28
  c.strokeStyle = '#fff'
  c.beginPath()
  c.arc(512, 512, 372, 0, 7)
  c.stroke()
  c.fillStyle = 'white'
  c.font = 'bold 580px sans-serif'
  c.textAlign = 'center'
  c.fillText('H', 512, 718)
  const mat = new T.MeshStandardMaterial({ map }),
    steel = paint(0x596162),
    white = paint(0xe3ddce),
    red = paint(0xeb4812),
    dark = paint(0x454847),
    glow = plain(0xffefab)
  const socks: T.Group[] = []
  for (const [x, z, h] of pads) {
    const g = group(world, x, h, z)
    box(g, mat, 0, -0.064, 0, 24, 0.134, 24)
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        ball(g, glow, i * 11.6, 0.09, j * 11.6, 0.115)
        box(g, steel, i * 11.6, 0.044, j * 11.6, 0.32, 0.084, 0.32)
      }
    for (let k = -4; k < 5; k++) rod(g, steel, [k * 6, 0, 21], [k * 6, 1.65, 21], 0.04)
    for (const a of [0.42, 1.1, 1.52]) rod(g, steel, [-24, a, 21], [24, a, 21], 0.029)
    rod(g, white, [14, 0, -19], [14, 6, -19], 0.054)
    const sock = group(g, 14, 6, -19)
    socks.push(sock)
    for (let i = 0; i < 5; i++)
      mesh(
        sock,
        new T.CylinderGeometry(0.39 - i * 0.053, 0.337 - i * 0.053, 0.63, 16, 1, true),
        i % 2 ? white : red,
        0.3 + i * 0.63,
        0,
        0,
      ).rotation.z = Math.PI / 2
  }
  box(world, dark, 0, 12.006, 61, 515, 0.012, 25)
  for (let j = -11; j <= 11; j++) box(world, white, j * 21, 12.018, 61, 11, 0.01, 0.45)
  for (let i = 0; i < 4; i++) {
    const x = -110 + 76 * i
    box(world, white, x, 17, 123, 41, 10, 36)
    box(world, steel, x, 17, 104.81, 35, 9.7, 0.36)
    box(world, red, x, 22.23, 123, 44, 0.61, 39)
    for (let j = -3; j <= 3; j++) box(world, dark, x + 4 * j, 19, 104.5, 3.6, 1.6, 0.38)
  }
  const grass = new T.InstancedMesh(new T.ConeGeometry(0.052, 0.46, 3), paint(0xa1a754), 18000),
    o = new T.Object3D()
  for (let i = 0; i < grass.count; i++) {
    const [x, z, h] = pads[i % 2],
      a = rng() * 6.283,
      r = 14 + rng() * 19
    o.position.set(x + Math.cos(a) * r, h + 0.087, z + Math.sin(a) * r)
    o.scale.y = 0.42 + rng()
    o.rotation.z = rng() - 0.5
    o.updateMatrix()
    grass.setMatrixAt(i, o.matrix)
  }
  grass.receiveShadow = true
  world.add(grass)
  const uniforms = { windFlow: { value: new T.Vector2() }, wash: { value: new T.Vector4() } }
  grass.material.onBeforeCompile = (shader) => {
    share(shader)
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader =
      'uniform vec2 windFlow;uniform vec4 wash;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
 vec3 transformed=position;
 vec2 d=instanceMatrix[3].xz-wash.xy;
 transformed.xz+=max(0.,position.y)*(windFlow*(.8+.2*sin(wash.z+d.x))+normalize(d)*wash.w*max(0.,1.-length(d)/20.));
 `,
      )
  }
  return (s: State, load: number) => {
    for (const sock of socks) {
      sock.rotation.order = 'YXZ'
      sock.rotation.y = -Math.atan2(s.wind.z, s.wind.x)
      sock.rotation.z = -1.14 + Math.min(0.98, s.wind.length() * 0.22) + Math.sin(s.tick * 0.059) * 0.058
    }
    uniforms.windFlow.value.set(s.wind.x * 0.14, s.wind.z * 0.14)
    uniforms.wash.value.set(s.p.x, s.p.z, s.tick / 24, load * 2)
  }
}
