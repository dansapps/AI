import * as T from 'three'
import { G, dress } from './air'
import { random } from '../lake'
// Trees: real branches close by, and beyond that a picture of the same tree, taken from many
// directions when the game starts.
const FRAMES = 9,
  SHOT = 224
type Kind = { geo: T.BufferGeometry; tall: number; wide: number }
function leafSheet() {
  // four quarters: needles, leaves, bark, bare twigs
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const x = c.getContext('2d')!,
    r = random(9120)
  const twig = (ax: number, ay: number, bx: number, by: number, w: number) => {
    x.strokeStyle = '#4a3826'
    x.lineWidth = w
    x.beginPath()
    x.moveTo(ax, ay)
    x.lineTo(bx, by)
    x.stroke()
  }
  // Solid needle boughs first: a ragged pine-feather silhouette under the fine needle strokes.
  // Without this, single-needle cards vanish to speckle at mountain distance.
  const bough = (cx: number, cy: number, rw: number, rh: number, n: number, hue = 0) => {
    const grad = x.createLinearGradient(0, cy + rh, 0, cy - rh)
    grad.addColorStop(0, hue ? 'rgb(76,88,54)' : 'rgb(28,48,28)')
    grad.addColorStop(.55, hue ? 'rgb(112,120,68)' : 'rgb(47,74,40)')
    grad.addColorStop(1, hue ? 'rgb(146,144,80)' : 'rgb(72,104,54)')
    x.fillStyle = grad
    x.beginPath()
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = Math.pow(Math.sin(Math.PI * Math.pow(t, .78)), .68), w = rw * a * (.82 + r() * .22)
      x.lineTo(cx + w, cy + rh - rh * 2 * t)
    }
    for (let i = n; i >= 0; i--) {
      const t = i / n, a = Math.pow(Math.sin(Math.PI * Math.pow(t, .78)), .68), w = rw * a * (.82 + r() * .22)
      x.lineTo(cx - w, cy + rh - rh * 2 * t)
    }
    x.closePath()
    x.fill()
    // layered needle pads break up the silhouette into lobed sprigs
    for (let i = 0; i < n * 2.4; i++) {
      const t = .04 + r() * .92, a = Math.pow(Math.sin(Math.PI * Math.pow(t, .78)), .68)
      const px = cx + (r() * 2 - 1) * rw * a * .82, py = cy + rh - rh * 2 * t, rad = (10 + r() * 17) * (.45 + a)
      x.fillStyle = hue ? `rgb(${104 + r() * 36},${114 + r() * 34},${58 + r() * 28})` : `rgb(${36 + r() * 24},${58 + r() * 32},${32 + r() * 20})`
      x.beginPath()
      x.ellipse(px, py, rad * (1.3 + r() * .4), rad * .72, r() * 6.28, 0, 7)
      x.fill()
    }
  }
  bough(256, 270, 228, 238, 44)
  bough(768, 256, 218, 222, 34, 1)
  // a spruce branch seen from above: a spine with side twigs, all full of needles
  const needles = (ax: number, ay: number, bx: number, by: number, len: number) => {
    const n = Math.hypot(bx - ax, by - ay),
      a = Math.atan2(by - ay, bx - ax)
    for (let i = 0; i < n * 0.86; i++) {
      const t = i / (n * 0.86),
        s = (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.65),
        l = len * (0.6 + r() * 0.6) * (1 - t * 0.45),
        g = 0.62 + r() * 0.6
      x.strokeStyle = `rgb(${78 * g},${112 * g},${56 * g})`
      x.lineWidth = 1.7 + r() * 1.1
      const px = ax + (bx - ax) * t,
        py = ay + (by - ay) * t
      x.beginPath()
      x.moveTo(px, py)
      x.lineTo(px + Math.cos(a + s) * l, py + Math.sin(a + s) * l)
      x.stroke()
    }
  }
  twig(256, 508, 256, 30, 7)
  for (let i = 0; i < 12; i++) {
    const y = 480 - i * 38,
      l = (1 - i / 14) * 200 + 14
    for (const s of [-1, 1]) {
      const ex = 256 + s * l,
        ey = y - l * 0.62
      twig(256, y, ex, ey, 2.5)
      needles(256, y, ex, ey, 17)
      for (let k = 1; k < 3; k++) {
        const t = k / 3
        needles(256 + s * l * t, y - l * 0.62 * t, 256 + s * l * t + s * l * 0.12, y - l * 0.62 * t - l * 0.3, 13)
      }
    }
  }
  needles(256, 300, 256, 14, 22)
  // a cluster of small leaves
  for (let i = 0; i < 26; i++) {
    const a = r() * 7,
      l = 60 + r() * 150
    twig(768, 256, 768 + Math.cos(a) * l, 256 + Math.sin(a) * l, 2.5)
  }
  for (let i = 0; i < 620; i++) {
    const a = r() * 7,
      d = Math.sqrt(r()) * 232,
      g = 0.62 + r() * 0.55
    x.save()
    x.translate(768 + Math.cos(a) * d, 256 + Math.sin(a) * d)
    x.rotate(r() * 7)
    x.fillStyle = `rgb(${172 * g},${160 * g},${104 * g})`
    x.beginPath()
    x.ellipse(0, 0, 15 + r() * 6, 8 + r() * 4, 0, 0, 7)
    x.fill()
    x.restore()
  }
  // bark: grey brown on the left, white with black marks on the right
  for (let i = 0; i < 9000; i++) {
    const g = 0.5 + r() * 0.7
    x.fillStyle = `rgb(${92 * g},${74 * g},${60 * g})`
    x.fillRect(r() * 250, 512 + r() * 512, 3 + r() * 5, 10 + r() * 34)
  }
  x.fillStyle = '#c9c5ba'
  x.fillRect(256, 512, 256, 512)
  for (let i = 0; i < 260; i++) {
    const g = 40 + r() * 70
    x.fillStyle = `rgb(${g},${g},${g * 0.95})`
    x.fillRect(256 + r() * 250, 512 + r() * 512, 10 + r() * 50, 2 + r() * 6)
  }
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  return t
}
class Build {
  p: number[] = []
  n: number[] = []
  uv: number[] = []
  c: number[] = []
  i: number[] = []
  // a sheet from a to b, w wide, facing up
  card(a: T.Vector3, b: T.Vector3, side: T.Vector3, w0: number, w1: number, q: number[], sag: number, mid: T.Vector3, shade: number, steps = 2) {
    const s = this.p.length / 3,
      v = new T.Vector3(),
      n = new T.Vector3()
    for (let k = 0; k <= steps; k++) {
      const t = k / steps
      for (const e of [-1, 1]) {
        v.lerpVectors(a, b, t)
        v.y -= sag * t * t
        v.addScaledVector(side, (e * (w0 + (w1 - w0) * t)) / 2)
        this.p.push(v.x, v.y, v.z)
        n.copy(v).sub(mid).normalize()
        n.y = n.y * 0.7 + 0.55
        n.normalize()
        this.n.push(n.x, n.y, n.z)
        this.uv.push(q[0] + (e * 0.5 + 0.5) * q[2], q[1] + t * q[3])
        const l = shade * (0.42 + 0.58 * t)
        this.c.push(l, l, l)
      }
      if (k) this.i.push(s + 2 * k - 2, s + 2 * k - 1, s + 2 * k, s + 2 * k - 1, s + 2 * k + 1, s + 2 * k)
    }
  }
  trunk(pts: [T.Vector3, number][], u: number, sides = 7) {
    const s = this.p.length / 3
    pts.forEach(([o, r], k) => {
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * Math.PI * 2
        this.p.push(o.x + Math.cos(a) * r, o.y, o.z + Math.sin(a) * r)
        this.n.push(Math.cos(a), 0.1, Math.sin(a))
        this.uv.push(u + (j / sides) * 0.23 + 0.01, 0.02 + 0.45 * ((k * 0.7) % 1))
        this.c.push(0.75, 0.75, 0.75)
        if (k && j) {
          const m = sides + 1,
            b = s + k * m + j
          this.i.push(b - m - 1, b - 1, b - m, b - m, b - 1, b)
        }
      }
    })
  }
  done(tall: number, wide: number): Kind {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3))
    g.setIndex(this.i)
    return { geo: g, tall, wide }
  }
}
// Trees one unit tall
function spruce(seed: number, slim: number): Kind {
  const r = random(seed),
    b = new Build(),
    o = (y: number) => new T.Vector3(0, y, 0)
  b.trunk([[o(-0.06), 0.017], [o(0.3), 0.012], [o(0.7), 0.006], [o(0.99), 0.001]], 0)
  const rings = 25
  for (let k = 0; k < rings; k++) {
    const t = k / (rings - 1),
      y = 0.08 + t * 0.87,
      len = slim * (Math.pow(1 - t, 0.8) * 0.30 + 0.022) * (0.86 + r() * 0.28),
      n = k < 17 ? 9 : k < 22 ? 7 : 5,
      a0 = r() * 7
    for (let j = 0; j < n; j++) {
      const a = a0 + ((j + r() * 0.45) / n) * Math.PI * 2,
        d = new T.Vector3(Math.cos(a), 0, Math.sin(a)),
        l = len * (0.8 + r() * 0.4),
        lift = -0.12 + t * 0.72
      const end = o(y).addScaledVector(d, l)
      end.y += l * lift
      b.card(o(y), end, new T.Vector3(-d.z, (r() - 0.5) * 0.7, d.x), l * 1.0, l * 1.02, [0.01, 0.51, 0.48, 0.48], l * 0.3, o(y - 0.12), 0.62 + 0.45 * t + r() * 0.12)
    }
  }
  for (let j = 0; j < 4; j++) {
    const a = j * 0.82, d = new T.Vector3(Math.cos(a), 0, Math.sin(a))
    b.card(o(0.82).addScaledVector(d, -0.015), o(0.95).addScaledVector(d, 0.012), new T.Vector3(-d.z, 0.35, d.x), 0.085, 0.045, [0.14, 0.72, 0.23, 0.27], 0, o(0.72), 1.14, 1)
  }
  return b.done(1, 0.7 * slim)
}
// A mature mountain pine: long bare lower trunk, dark scaffold limbs, needle pads clustered at the branch ends.
function pine(seed: number): Kind {
  const r = random(seed),
    b = new Build(),
    v = (x: number, y: number, z: number) => new T.Vector3(x, y, z),
    o = (y: number) => new T.Vector3(0, y, 0),
    q: number[] = [0.01, 0.51, 0.48, 0.48]
  const lean = v((r() - 0.5) * 0.08, 0, (r() - 0.5) * 0.08)
  b.trunk([
    [v(0, -0.06, 0), 0.02],
    [v(lean.x * 0.25, 0.32, lean.z * 0.25), 0.016],
    [v(lean.x * 0.7, 0.66, lean.z * 0.7), 0.01],
    [v(lean.x, 0.88, lean.z), 0.006],
    [v(lean.x * 1.05, 0.985, lean.z * 1.05), 0.002],
  ], 0, 8)
  // a couple of bare stubs below the crown break the pole-trunk silhouette
  for (const [sy, sa, sl] of [[0.24, 1.1, 0.085], [0.33, 3.8, 0.07]] as const) {
    const d = v(Math.cos(sa), 0.16, Math.sin(sa)), st = v(lean.x * sy * .5, sy, lean.z * sy * .5), en = st.clone().addScaledVector(d, sl)
    b.trunk([[st, 0.0075], [en, 0.002]], 0, 5)
  }
  const levels = 8
  for (let k = 0; k < levels; k++) {
    const t = k / (levels - 1),
      y = 0.39 + t * 0.57,
      nb = k < 2 ? 5 : 3 + (r() < 0.5 ? 1 : 0),
      phase = r() * 6.28,
      bx = lean.x * Math.min(1, y / .85), bz = lean.z * Math.min(1, y / .85)
    for (let j = 0; j < nb; j++) {
      const a = phase + (j / nb) * Math.PI * 2 + (r() - 0.5) * 0.5,
        d = v(Math.cos(a), 0.08 + r() * 0.24 - (1 - t) * 0.08, Math.sin(a)),
        l = (Math.pow(1 - t, 0.68) * 0.25 + 0.052) * (0.74 + r() * 0.42),
        st = v(bx, y, bz),
        mid = st.clone().addScaledVector(d, l * 0.52)
      mid.y += l * 0.035
      const en = st.clone().addScaledVector(d, l)
      en.y += l * 0.05
      b.trunk([[st, 0.0085 * (1 - .45 * t)], [mid, 0.0055], [en, 0.0026]], 0, 6)
      // needle tufts: two at the tip and three along the outer half of the limb
      for (let f = 0; f < 5; f++) {
        const e0 = f < 2 ? en : st.clone().lerp(en, 0.48 + 0.4 * r())
        const a2 = a + (f - 2) * 0.95 + (r() - 0.5) * 0.8,
          d2 = v(Math.cos(a2) * 0.8, 0.12 + r() * 0.42, Math.sin(a2) * 0.8).normalize(),
          len2 = l * (0.46 + r() * 0.3),
          tip = e0.clone().addScaledVector(d2, len2)
        b.card(e0, tip, v(-d2.z, (r() - 0.5) * 0.75, d2.x), len2 * 0.92, len2 * 0.5, q, len2 * 0.17, o(y - 0.1), 0.58 + 0.44 * t + r() * 0.13, 2)
        // a crossing tuft makes the pad read from the side and the air
        const c2 = e0.clone().lerp(tip, 0.5).add(v(-d2.z * len2 * .18, 0.02, d2.x * len2 * .18))
        b.card(c2, tip.clone().add(v(r() * .035 - .017, 0.02, r() * .035 - .017)), v(Math.cos(a2 + 1.57), (r() - .5) * .6, Math.sin(a2 + 1.57)), len2 * .5, len2 * .28, q, len2 * .12, o(y - .06), 0.62 + .42 * t + r() * .1, 1)
      }
    }
  }
  for (let j = 0; j < 7; j++) {
    const a = j * 0.9 + r() * 0.4,
      d = v(Math.cos(a) * .5, 0.42 + r() * .3, Math.sin(a) * .5).normalize(),
      st = v(lean.x, 0.91 + r() * .05, lean.z), tip = st.clone().addScaledVector(d, 0.075 + r() * 0.055)
    b.card(st, tip, v(-d.z, .35, d.x), 0.075, 0.035, q, 0.02, o(0.75), 1.12, 1)
  }
  return b.done(1, 0.78)
}
function birch(seed: number): Kind {
  const r = random(seed),
    b = new Build(),
    v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
  const bend = v((r() - 0.5) * 0.12, 0, (r() - 0.5) * 0.12)
  b.trunk([[v(0, -0.05, 0), 0.019], [v(bend.x * 0.3, 0.35, bend.z * 0.3), 0.014], [v(bend.x, 0.72, bend.z), 0.007], [v(bend.x * 1.2, 0.92, bend.z * 1.2), 0.002]], 0.25)
  const mid = v(bend.x * 0.7, 0.6, bend.z * 0.7)
  for (let k = 0; k < 74; k++) {
    // clusters on a shell that is fuller at the outside
    const a = r() * 6.283,
      h = r(),
      y = 0.27 + h * 0.7,
      s = Math.sin(Math.min(1, h * 1.12 + 0.1) * Math.PI) ** 0.62,
      d = (0.35 + 0.65 * Math.sqrt(r())) * 0.235 * s
    const p = v(mid.x + Math.cos(a) * d, y, mid.z + Math.sin(a) * d),
      e = v(r() - 0.5, r() - 0.5, r() - 0.5).normalize(),
      f = v(r() - 0.5, r() * 0.4, r() - 0.5).cross(e).normalize(),
      w = 0.13 + r() * 0.07
    b.card(p.clone().addScaledVector(e, -w / 2), p.clone().addScaledVector(e, w / 2), f, w, w, [0.51, 0.51, 0.48, 0.48], 0, mid, 0.62 + 0.42 * h + r() * 0.15, 1)
  }
  return b.done(1, 0.62)
}
const octaGlsl = `
vec3 fromOcta(vec2 e){e=vec2(e.x+e.y,e.x-e.y)*.5;return normalize(vec3(e.x,1.-abs(e.x)-abs(e.y),e.y));}
vec2 toOcta(vec3 d){d.y=max(d.y,.0);d/=abs(d.x)+abs(d.y)+abs(d.z);return vec2(d.x+d.z,d.x-d.z);}
void frameOf(vec3 d,out vec3 side,out vec3 up){side=abs(d.y)>.999?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),d));up=cross(d,side);}
`
export function createForest(r: T.WebGLRenderer) {
  const sheet = leafSheet()
  const kinds = [spruce(11, 0.98), pine(57), birch(23)]
  const near = new T.MeshStandardMaterial({ map: sheet, vertexColors: true, alphaTest: 0.36, side: T.DoubleSide, roughness: 0.88, alphaToCoverage: true })
  // take the pictures
  const W = FRAMES * SHOT,
    atlas = kinds.map(() =>
      [0, 1].map(() => {
        const t = new T.WebGLRenderTarget(W, W, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: 4, samples: 4 })
        return t
      }),
    )
  const shoot = (mode: number) =>
    new T.ShaderMaterial({
      uniforms: { map: { value: sheet } },
      side: T.DoubleSide,
      vertexShader: 'varying vec2 u;varying vec3 n,c;attribute vec3 color;void main(){u=uv;n=normal;c=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'uniform sampler2D map;varying vec2 u;varying vec3 n,c;void main(){vec4 t=texture2D(map,u);if(t.a<.34)discard;' +
        (mode ? 'gl_FragColor=vec4(normalize(n)*.5+.5,1.);}' : 'gl_FragColor=vec4(sqrt(t.rgb*c),1.);}'),
    })
  const shots = [shoot(0), shoot(1)],
    stage = new T.Scene(),
    cam = new T.OrthographicCamera(-0.56, 0.56, 0.56, -0.56, 0.1, 4),
    d = new T.Vector3(),
    was = r.getClearColor(new T.Color()),
    alpha = r.getClearAlpha(),
    auto = r.autoClear
  kinds.forEach((k, n) => {
    const m = new T.Mesh(k.geo)
    m.frustumCulled = false
    stage.add(m)
    for (let q = 0; q < 2; q++) {
      m.material = shots[q]
      r.setRenderTarget(atlas[n][q])
      r.setClearColor(q ? 0x80c080 : n === 2 ? 0x8c8a66 : 0x3c5038, 0)
      r.clear()
      r.autoClear = false
      for (let j = 0; j < FRAMES; j++)
        for (let i = 0; i < FRAMES; i++) {
          const ex = (i / (FRAMES - 1)) * 2 - 1,
            ey = (j / (FRAMES - 1)) * 2 - 1,
            x = (ex + ey) / 2,
            z = (ex - ey) / 2
          d.set(x, 1 - Math.abs(x) - Math.abs(z), z).normalize()
          cam.position.copy(d).multiplyScalar(2)
          cam.position.y += 0.5
          cam.up.set(0, 1, 0)
          if (Math.abs(d.y) > 0.999) cam.up.set(0, 0, -1)
          cam.lookAt(0, 0.5, 0)
          atlas[n][q].viewport.set(i * SHOT, j * SHOT, SHOT, SHOT)
          atlas[n][q].scissor.set(i * SHOT, j * SHOT, SHOT, SHOT)
          r.setRenderTarget(atlas[n][q])
          r.render(stage, cam)
        }
      r.autoClear = auto
    }
    stage.remove(m)
  })
  r.setRenderTarget(null)
  r.setClearColor(was, alpha)
  // the far trees
  const fade = { value: new T.Vector2(230, 200) }
  const farVertex = `
attribute vec4 aTree;attribute vec3 aLook;uniform vec3 uEye;uniform vec2 uFade;
varying vec2 vA,vB,vC;varying vec3 vW;varying float vNear;varying vec3 vTint;varying float vYaw;varying float vTall;
${octaGlsl}
vec2 cellUv(vec2 c,vec2 q){return(clamp(c,0.,${(FRAMES - 1).toFixed(1)})+clamp(q,.004,.996))/${FRAMES.toFixed(1)};}`
  const farBody = `
 float tall=aTree.w,cs=cos(aLook.x),sn=sin(aLook.x);vec3 foot=aTree.xyz,mid=foot+vec3(0.,tall*.5,0.);
 bool ortho=projectionMatrix[2][3]==0.;
 vec3 toEye=ortho?normalize(vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2])):normalize(cameraPosition-mid);
 vec3 L=vec3(cs*toEye.x-sn*toEye.z,toEye.y,sn*toEye.x+cs*toEye.z);L=normalize(vec3(L.x,max(L.y,.02),L.z));
 vec3 side,rise;frameOf(L,side,rise);vec2 q=position.xy;
 vec3 lp=(side*q.x+rise*q.y)*1.32*tall;vec3 transformed=vec3(cs*lp.x+sn*lp.z,lp.y,-sn*lp.x+cs*lp.z)+mid;
 float ed=distance(uEye,mid);vNear=ed;if(ed<uFade.y-tall)transformed=vec3(0.,-9e4,0.);
 vec2 g=(toOcta(L)*.5+.5)*${(FRAMES - 1).toFixed(1)},b=floor(g),f=g-b;vec2 uvq=q+.5;
 vec2 mm=f.x>f.y?vec2(1.,0.):vec2(0.,1.);vA=cellUv(b,uvq);vB=cellUv(b+mm,uvq);vC=cellUv(b+1.,uvq);
 vW=vec3(1.-max(f.x,f.y),abs(f.x-f.y),min(f.x,f.y));vTint=vec3(aLook.y,aLook.z,fract(aLook.x*7.31));vYaw=aLook.x;vTall=q.y+.5;`
  const mats = kinds.map((_, n) => {
    const m = new T.MeshStandardMaterial({ roughness: 0.95, metalness: 0, alphaToCoverage: true })
    const u = { uPic: { value: atlas[n][0].texture }, uTurn: { value: atlas[n][1].texture }, uFade: fade, uEye: G.uEye }
    const pick = 'vec4 pic=texture2D(uPic,vA)*vW.x+texture2D(uPic,vB)*vW.y+texture2D(uPic,vC)*vW.z;'
    dress(
      m,
      'far tree ' + (n === 2),
      u,
      [
        ['#include <common>', '#include <common>\n' + farVertex],
        ['#include <begin_vertex>', farBody],
      ],
      [
        ['#include <common>', '#include <common>\nuniform sampler2D uPic,uTurn;uniform vec2 uFade;varying vec2 vA,vB,vC;varying vec3 vW,vTint;varying float vNear,vYaw,vTall;'],
        [
          '#include <map_fragment>',
          pick +
            `float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 if(smoothstep(uFade.y,uFade.x,vNear)<ign)discard;
 float cut=mix(.38,.22,smoothstep(300.,2500.,vNear));if(pic.a<cut)discard;diffuseColor.a=1.;
 vec3 leaf=pic.rgb*pic.rgb/max(pic.a*pic.a,.1);diffuseColor.rgb=leaf*${n === 2 ? 'mix(vec3(.75,.92,.3),vec3(1.25,.72,.16),vTint.x)*1.0' : 'mix(vec3(.7,.86,.74),vec3(1.2,1.06,.7),vTint.x)'}*(.78+.44*vTint.y);`,
        ],
        [
          '#include <normal_fragment_maps>',
          `vec3 tn=(texture2D(uTurn,vA)*vW.x+texture2D(uTurn,vB)*vW.y+texture2D(uTurn,vC)*vW.z).xyz*2.-1.;float yc=cos(vYaw),ys=sin(vYaw);
 tn=vec3(yc*tn.x+ys*tn.z,tn.y,-ys*tn.x+yc*tn.z);normal=normalize((viewMatrix*vec4(tn,0.)).xyz);`,
        ],
        [
          '#include <aomap_fragment>',
          'float low=mix(.3,1.,smoothstep(0.,.75,vTall));reflectedLight.indirectDiffuse*=low;reflectedLight.directDiffuse*=mix(.45,1.,smoothstep(.05,.6,vTall));reflectedLight.directSpecular*=.25;reflectedLight.indirectSpecular*=.3*low;\n{vec3 vd=normalize(vViewPosition);vec3 sv=normalize((viewMatrix*vec4(uSun,0.)).xyz);reflectedLight.directDiffuse+=diffuseColor.rgb*uSunLight*.11*pow(max(0.,dot(-vd,sv)),5.)*sunReach(cameraPosition-vViewPosition*mat3(viewMatrix));}',
        ],
      ],
    )
    return m
  })
  const shadowMats = kinds.map((_, n) => {
    const m = new T.MeshDepthMaterial()
    m.side = T.DoubleSide
    dress(
      m,
      'far tree shadow',
      { uPic: { value: atlas[n][0].texture }, uFade: fade, uEye: G.uEye },
      [
        ['#include <common>', '#include <common>\n' + farVertex],
        ['#include <begin_vertex>', farBody],
      ],
      [
        ['#include <common>', '#include <common>\nuniform sampler2D uPic;varying vec2 vA,vB,vC;varying vec3 vW;'],
        ['#include <map_fragment>', 'if((texture2D(uPic,vA)*vW.x+texture2D(uPic,vB)*vW.y+texture2D(uPic,vC)*vW.z).a<.4)discard;'],
      ],
    )
    return m
  })
  dress(
    near,
    'near tree',
    { uFade: fade, uEye: G.uEye },
    [
      ['#include <common>', '#include <common>\nattribute vec4 aTree;attribute vec3 aLook;uniform vec3 uEye;uniform vec2 uFade;uniform float uTime;uniform vec4 uWash;varying vec3 vTint;varying float vNear,vLeaf;'],
      ['#include <beginnormal_vertex>', 'float cs=cos(aLook.x),sn=sin(aLook.x);vec3 objectNormal=vec3(cs*normal.x+sn*normal.z,normal.y,-sn*normal.x+cs*normal.z);'],
      [
        '#include <begin_vertex>',
        `float tall=aTree.w;vec3 transformed=position*tall;
 float sway=position.y*position.y*tall*.012;transformed.x+=sin(uTime*1.3+aTree.x*.1+position.y*3.)*sway;transformed.z+=cos(uTime*1.1+aTree.z*.1)*sway;
 transformed=vec3(cs*transformed.x+sn*transformed.z,transformed.y,-sn*transformed.x+cs*transformed.z)+aTree.xyz;
 vec3 fromHeli=transformed-uWash.xyz;float blow=uWash.w*exp(-dot(fromHeli.xz,fromHeli.xz)/500.)*smoothstep(-45.,-4.,fromHeli.y)*position.y;
 transformed.xz+=normalize(fromHeli.xz+.01)*blow*(1.6+.7*sin(uTime*23.+position.x*60.+aTree.x));
 vNear=distance(uEye,aTree.xyz+vec3(0.,tall*.5,0.));vTint=aLook;vLeaf=step(.5,uv.y);`,
      ],
    ],
    [
      ['#include <common>', '#include <common>\nuniform vec2 uFade;varying vec3 vTint;varying float vNear,vLeaf;'],
      [
        '#include <map_fragment>',
        `#include <map_fragment>
 float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));if(smoothstep(uFade.y,uFade.x,vNear)>=ign)discard;
 if(vLeaf>.5)diffuseColor.rgb*=(vMapUv.x>.5?mix(vec3(.75,.92,.3),vec3(1.25,.72,.16),vTint.y):mix(vec3(.7,.86,.74),vec3(1.2,1.06,.7),vTint.y))*(.78+.44*vTint.z);`,
      ],
      ['#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);'],
      [
        '#include <aomap_fragment>',
        'reflectedLight.directSpecular*=.25;reflectedLight.indirectSpecular*=.3;\n{vec3 vd=normalize(vViewPosition);vec3 sv=normalize((viewMatrix*vec4(uSun,0.)).xyz);reflectedLight.directDiffuse+=vLeaf*diffuseColor.rgb*uSunLight*.13*pow(max(0.,dot(-vd,sv)),5.)*sunReach(cameraPosition-vViewPosition*mat3(viewMatrix));}',
      ],
    ],
  )
  const nearShadow = new T.MeshDepthMaterial({ map: sheet, alphaTest: 0.36, side: T.DoubleSide })
  dress(
    nearShadow,
    'near tree shadow',
    {},
    [
      ['#include <common>', '#include <common>\nattribute vec4 aTree;attribute vec3 aLook;'],
      ['#include <begin_vertex>', 'float cs=cos(aLook.x),sn=sin(aLook.x);vec3 transformed=position*aTree.w;transformed=vec3(cs*transformed.x+sn*transformed.z,transformed.y,-sn*transformed.x+cs*transformed.z)+aTree.xyz;'],
    ],
  )
  const card = new T.PlaneGeometry(1, 1)
  // One wood per landscape
  function plant(root: T.Object3D, half: number, gap: number, wood: (x: number, z: number) => number, height: (x: number, z: number) => number, golden: number | ((x: number, z: number) => number) = 0.3, cx = 0, cz = 0, size = 1) {
    const CELL = 768,
      n = Math.ceil((2 * half) / CELL),
      rnd = random(4021)
    type Cell = { x: number; z: number; y: number; far: (T.Mesh | null)[]; tree: Float32Array[]; look: Float32Array[]; total: number[] }
    const cells: Cell[] = []
    const fill = new T.Vector2()
    for (let cj = 0; cj < n; cj++)
      for (let ci = 0; ci < n; ci++) {
        const x0 = cx - half + ci * CELL,
          z0 = cz - half + cj * CELL,
          tree: number[][] = [[], [], []],
          look: number[][] = [[], [], []],
          m = Math.floor(CELL / gap)
        let top = 0,
          low = 1e9
        // a shuffled order, so that any first part of the list is spread evenly
        const order = Uint32Array.from({ length: m * m }, (_, i) => i)
        for (let i = order.length - 1; i > 0; i--) {
          const k = Math.floor(rnd() * (i + 1)),
            t = order[i]
          order[i] = order[k]
          order[k] = t
        }
        for (const k of order) {
          fill.set((k % m) + rnd(), Math.floor(k / m) + rnd()).multiplyScalar(CELL / m)
          const x = x0 + fill.x,
            z = z0 + fill.y,
            w = wood(x, z),
            a = rnd(),
            b = rnd(),
            c = rnd()
          if (a > w) continue
          const y = height(x, z)
          // birches keep to the lower ground and the edges
          const leaf = typeof golden === 'number' ? b < golden * (1.5 - w) * Math.max(0, 1 - y / 330) : b < golden(x, z)
          const kind = leaf ? 2 : c < 0.42 ? 0 : 1,
            tall = (leaf ? 9 + c * 8 : 14 + c * 18) * (0.72 + 0.28 * w) * (1 - 0.24 * Math.min(1, y / 640)) * size
          tree[kind].push(x, y - 0.3, z, tall)
          look[kind].push(rnd() * 6.283, rnd(), rnd())
          top = Math.max(top, y + tall)
          low = Math.min(low, y)
        }
        const total = tree.map((t) => t.length / 4)
        if (!total.some(Boolean)) continue
        const cell: Cell = { x: x0 + CELL / 2, z: z0 + CELL / 2, y: (top + low) / 2, far: [], tree: tree.map((t) => new Float32Array(t)), look: look.map((t) => new Float32Array(t)), total }
        for (let k = 0; k < 3; k++) {
          if (!total[k]) {
            cell.far.push(null)
            continue
          }
          const g = new T.InstancedBufferGeometry()
          g.setAttribute('position', card.attributes.position)
          g.setAttribute('normal', card.attributes.normal)
          g.setAttribute('uv', card.attributes.uv)
          g.setIndex(card.index)
          g.setAttribute('aTree', new T.InstancedBufferAttribute(cell.tree[k], 4))
          g.setAttribute('aLook', new T.InstancedBufferAttribute(cell.look[k], 3))
          g.instanceCount = total[k]
          g.boundingSphere = new T.Sphere(new T.Vector3(cell.x, cell.y, cell.z), Math.hypot(CELL * 0.72, (top - low) / 2) + 10)
          const mesh = new T.Mesh(g, mats[k])
          mesh.customDepthMaterial = shadowMats[k]
          mesh.receiveShadow = true
          root.add(mesh)
          cell.far.push(mesh)
        }
        cells.push(cell)
      }
    const LIMIT = 2600,
      close = kinds.map((k) => {
        const g = new T.InstancedBufferGeometry()
        for (const a of ['position', 'normal', 'uv', 'color']) g.setAttribute(a, k.geo.attributes[a])
        g.setIndex(k.geo.index)
        const t = new T.InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4).setUsage(T.DynamicDrawUsage),
          l = new T.InstancedBufferAttribute(new Float32Array(LIMIT * 3), 3).setUsage(T.DynamicDrawUsage)
        g.setAttribute('aTree', t)
        g.setAttribute('aLook', l)
        g.instanceCount = 0
        const mesh = new T.Mesh(g, near)
        mesh.frustumCulled = false
        mesh.castShadow = true
        mesh.receiveShadow = true
        mesh.customDepthMaterial = nearShadow
        root.add(mesh)
        return { g, t, l }
      })
    const seen = new T.Vector3(1e9, 0, 0)
    let was = -1
    // trees that were knocked over
    const gone = new Set<string>()
    function update(quality: number) {
      const e = G.uEye.value,
        reach = [120, 190, 260][quality]
      fade.value.set(reach, reach - 34)
      const thin = [1.6, 1.0, 0.65][quality]
      for (const c of cells) {
        const d = Math.max(0, Math.hypot(e.x - c.x, e.z - c.z) - CELL * 0.5)
        const share = Math.min(1, Math.max(0.1, 1 / (1 + Math.max(0, (d - 1200) / 1800) * thin)))
        for (let k = 0; k < 3; k++) {
          const m = c.far[k]
          if (!m) continue
          m.visible = d < 11500
          ;(m.geometry as T.InstancedBufferGeometry).instanceCount = Math.ceil(c.total[k] * share)
          m.castShadow = d < 420
        }
      }
      if (seen.distanceTo(e) < 9 && was === quality) return
      seen.copy(e)
      was = quality
      const count = [0, 0, 0],
        R = reach + 12
      for (const c of cells) {
        if (Math.abs(c.x - e.x) > CELL / 2 + R || Math.abs(c.z - e.z) > CELL / 2 + R) continue
        for (let k = 0; k < 3; k++) {
          const t = c.tree[k],
            T3 = close[k].t.array as Float32Array,
            L3 = close[k].l.array as Float32Array
          for (let i = 0, o = 0; i < t.length; i += 4, o += 3) {
            const dx = t[i] - e.x,
              dz = t[i + 2] - e.z,
              dy = t[i + 1] - e.y
            if (dx * dx + dz * dz + dy * dy > R * R || count[k] >= LIMIT) continue
            const at = count[k]++
            T3.set(t.subarray(i, i + 4), at * 4)
            L3.set(c.look[k].subarray(o, o + 3), at * 3)
          }
        }
      }
      close.forEach((c, k) => {
        c.g.instanceCount = count[k]
        c.t.clearUpdateRanges()
        c.t.addUpdateRange(0, count[k] * 4)
        c.l.clearUpdateRanges()
        c.l.addUpdateRange(0, count[k] * 3)
        c.t.needsUpdate = c.l.needsUpdate = true
      })
    }
    // the tree that something this wide runs into, if any
    function hit(x: number, y: number, z: number, r: number) {
      const ci = Math.floor((x - cx + half) / CELL),
        cj = Math.floor((z - cz + half) / CELL)
      for (const c of cells) {
        if (Math.floor((c.x - cx + half) / CELL) !== ci || Math.floor((c.z - cz + half) / CELL) !== cj) continue
        for (let k = 0; k < 3; k++) {
          const t = c.tree[k]
          for (let i = 0; i < t.length; i += 4) {
            const up = (y - t[i + 1]) / t[i + 3]
            if (up > 0.96 || up < -0.2) continue
            const w = r + (1 - up) * t[i + 3] * 0.13
            if ((t[i] - x) ** 2 + (t[i + 2] - z) ** 2 < w * w) return [t[i], t[i + 1], t[i + 2], t[i + 3]]
          }
        }
      }
    }
    return { update, hit, gone, count: cells.reduce((a, c) => a + c.total[0] + c.total[1] + c.total[2], 0) }
  }
  return { plant, atlas, kinds, near }
}
