import * as T from 'three'
import { G, airGlsl, dress, noiseGlsl, pass, draw } from '../engine/air'
import type { Stage } from '../engine/stage'
// Fire, smoke, sparks, tracers, debris, scorch marks and light.
const V = T.Vector3
// kinds of particle
export const SMOKE = 0,
  FIRE = 1,
  DUST = 2,
  WATER = 3,
  SPARK = 4,
  GLOW = 5
const MAX = 7000,
  STRIDE = 16
export function createFx(s: Stage, height: (x: number, z: number) => number) {
  const r = s.renderer
  // four puffs, each with its shape, its slope and its fine tears
  const sheet = new T.WebGLRenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter })
  const puff = pass(
    noiseGlsl +
      `float dens(vec2 q,float k){float r=length(q);vec3 p=vec3(q*2.1+k*3.7,k);vec3 w=vec3(fb(p*1.7,vec3(64.),4),fb(p*1.7+9.,vec3(64.),4),0.)-.5;r+=(fb(p*2.3+4.,vec3(64.),4)-.5)*.55;p+=w*1.5;float b=0.;
 for(int i=0;i<3;i++){float s=pow(2.,float(i));vec3 c=cells(p*(1.05*s)+k,vec3(64.));b+=(1.-c.x)/(s*sqrt(s));}
 return clamp((b*.42+fb(p*2.4,vec3(64.),6)*1.05-.12)*(1.-smoothstep(.12,.9,r))*1.4,0.,1.)*(1.-smoothstep(.82,.98,length(q)));}
void main(){vec2 g=vUv*2.,c=floor(g),q=fract(g)*2.-1.;float k=c.x+c.y*2.+1.3;float d=dens(q,k),e=.02;
 vec2 n=vec2(dens(q-vec2(e,0.),k)-dens(q+vec2(e,0.),k),dens(q-vec2(0.,e),k)-dens(q+vec2(0.,e),k))*4.6;
 vec3 N=normalize(vec3(n+q*1.1,1.));gl_FragColor=vec4(N.xy*.5+.5,fb(vec3(q*5.,k*9.),vec3(64.),5),d);}`,
  )
  draw(r, puff, sheet)
  puff.dispose()
  const scene = new T.Scene()
  // particles
  const P = new Float32Array(MAX * STRIDE),
    live: number[] = [],
    free = Array.from({ length: MAX }, (_, i) => MAX - 1 - i)
  // x y z vx vy vz age life size0 size1 kind seed drag lift bright spin
  const g = new T.InstancedBufferGeometry()
  const base = new T.PlaneGeometry(2, 2)
  g.setAttribute('position', base.attributes.position)
  g.setIndex(base.index)
  const aPos = new T.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(T.DynamicDrawUsage),
    aInfo = new T.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(T.DynamicDrawUsage),
    aVel = new T.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(T.DynamicDrawUsage)
  g.setAttribute('aPos', aPos)
  g.setAttribute('aInfo', aInfo)
  g.setAttribute('aVel', aVel)
  const depthU = { uDepthTex: s.post.D.uDepthTex, uCam: s.post.D.uCam, uPx: s.post.px }
  const depthGlsl = 'uniform sampler2D uDepthTex;uniform vec4 uCam;uniform vec2 uPx;float sceneZ(){float d=textureLod(uDepthTex,gl_FragCoord.xy*uPx,0.).r;return uCam.x*uCam.y/(uCam.y-d*(uCam.y-uCam.x));}'
  const blend = { transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendEquation: T.AddEquation }
  const lampU = { uLamp: { value: Array.from({ length: 4 }, () => new T.Vector4()) }, uLampColor: { value: Array.from({ length: 4 }, () => new V()) } }
  const mat = new T.ShaderMaterial({
    uniforms: Object.assign({}, G, depthU, lampU, { uSheet: { value: sheet.texture } }),
    ...blend,
    vertexShader: `attribute vec4 aPos,aInfo,aVel;varying vec2 vQ;varying vec4 vI;varying float vZ;varying vec3 vW;varying float vSeed;varying mat2 vR;
void main(){vI=aInfo;vSeed=aVel.w;vec4 m=viewMatrix*vec4(aPos.xyz,1.);vec2 q=position.xy;vQ=q;float a=vSeed*6.283+aInfo.w*(fract(vSeed*7.7)-.5)*1.4;vR=mat2(cos(a),sin(a),-sin(a),cos(a));
 if(aInfo.x>3.5&&aInfo.x<4.5){vec3 v=(viewMatrix*vec4(aVel.xyz,0.)).xyz;float L=length(v.xy);vec2 d=L>.01?v.xy/L:vec2(0.,1.);m.xy+=d*q.y*(aPos.w+min(L*.022,2.6))+vec2(-d.y,d.x)*q.x*aPos.w;vR=mat2(1.);}
 else m.xy+=q*aPos.w;
 vZ=-m.z;vW=(vec4(m.xyz,1.)*mat4(viewMatrix)).xyz;vW=cameraPosition+m.xyz*mat3(viewMatrix);gl_Position=projectionMatrix*m;}`,
    fragmentShader:
      airGlsl + depthGlsl +
      `uniform sampler2D uSheet;uniform vec4 uLamp[4];uniform vec3 uLampColor[4];varying vec2 vQ;varying vec4 vI;varying float vZ,vSeed;varying vec3 vW;varying mat2 vR;
vec3 heat(float t){return vec3(1.,.27,.04)*smoothstep(.0,.42,t)*2.4+vec3(1.,.5,.12)*smoothstep(.38,.85,t)*3.4+vec3(1.,.82,.5)*smoothstep(.85,1.15,t)*4.;}
void main(){
 float z=sceneZ();float soft=clamp((z-vZ)/(vI.x<3.5?1.6:.15),0.,1.);if(soft<=0.)discard;
 float near=smoothstep(.6,5.,vZ);int k=int(vI.x+.5);float age=vI.y,bright=vI.z;
 if(k==4){float d=(1.-abs(vQ.x))*smoothstep(1.,.2,abs(vQ.y));vec3 c=mix(vec3(1.,.25,.04),vec3(1.,.8,.45),1.-age)*d*d*(1.-age)*bright*7.;gl_FragColor=vec4(c*airThrough(vW-cameraPosition)*soft,0.);return;}
 if(k==5){float l=length(vQ);float d=max(0.,1.-l);vec3 c=vec3(1.,.55,.2)*d*d*d*bright*(1.-age)*(1.-age);gl_FragColor=vec4(c*airThrough(vW-cameraPosition)*soft,0.);return;}
 vec2 q=vR*vQ;if(max(abs(q.x),abs(q.y))>1.)discard;
 float n=floor(fract(vSeed*3.17)*4.);vec4 t=texture2D(uSheet,(vec2(mod(n,2.),floor(n/2.))+clamp(q*.5+.5,.01,.99))*.5);
 // the puff tears apart as it gets old
 float d=smoothstep(age*.75*t.z,age*.55+.5,t.a*(1.15-.3*age))*smoothstep(1.,.62+.0*age,length(vQ));
 float a=d*soft*near;
 if(k==1){a*=1.-smoothstep(.55,1.,age);float hot=clamp(t.a*1.5-age*1.55+.28+t.z*.25,0.,1.15);vec3 f=heat(hot)*bright*a;float ash=smoothstep(.2,.75,age)*a;vec3 smoke=vec3(.022,.02,.019)*(uSunLight*.35+skyLight(vec3(0.,1.,0.))*1.5);
  vec3 v=vW-cameraPosition;gl_FragColor=vec4((f*(1.-ash*.8)+smoke*ash)*airThrough(v)+airColor(v)*(1.-airThrough(v))*ash,ash);return;}
 vec3 N=vec3((t.xy*2.-1.)*mat2(vR),0.);N.z=sqrt(max(.05,1.-dot(N.xy,N.xy)));vec3 W=normalize(N*mat3(viewMatrix));
 vec3 eye=normalize(vW-cameraPosition);
 float back=pow(max(dot(eye,uSun),0.),6.);
 float lit=.5+.5*dot(W,uSun);vec3 sun=uSunLight*(lit*lit*.62+back*.55*(1.-t.a*.6))*sunReach(vW)*.32;
 vec3 amb=skyLight(normalize(vec3(W.x,abs(W.y)+.25,W.z)))*(.62+.5*W.y);
 vec3 c;
 if(k==0)c=mix(vec3(.035,.033,.032),vec3(.34,.33,.32),bright);else if(k==2)c=mix(vec3(.2,.165,.12),vec3(.3,.26,.2),t.z);else c=vec3(.78,.84,.88);
 vec3 o=c*(sun+amb*1.15);
 for(int i=0;i<4;i++){vec3 L=uLamp[i].xyz-vW;float l2=dot(L,L);o+=c*uLampColor[i]*max(.25,dot(normalize(L),W)*.6+.5)/(1.+l2*uLamp[i].w);}
 a*=(k==0?mix(.94,.34,bright):k==2?.5:.55)*(1.-smoothstep(.45,1.,age))*smoothstep(0.,.06,age);
 vec3 v=vW-cameraPosition,th=airThrough(v);
 gl_FragColor=vec4((o*th+airColor(v)*(1.-th))*a,a);
}`,
  })
  const cloud = new T.Mesh(g, mat)
  cloud.frustumCulled = false
  scene.add(cloud)
  function emit(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, bright = 1, drag = 1, lift = 0) {
    const i = free.pop()
    if (i === undefined) return
    live.push(i)
    P.set([x, y, z, vx, vy, vz, 0, life, s0, s1, kind, Math.random(), drag, lift, bright, 0], i * STRIDE)
  }
  // streaks: tracers and rocket trails, stretched between two points
  const TR = 500,
    tg = new T.InstancedBufferGeometry()
  tg.setAttribute('position', base.attributes.position)
  tg.setIndex(base.index)
  const tA = new T.InstancedBufferAttribute(new Float32Array(TR * 4), 4).setUsage(T.DynamicDrawUsage),
    tB = new T.InstancedBufferAttribute(new Float32Array(TR * 4), 4).setUsage(T.DynamicDrawUsage),
    tC = new T.InstancedBufferAttribute(new Float32Array(TR * 3), 3).setUsage(T.DynamicDrawUsage)
  tg.setAttribute('aA', tA)
  tg.setAttribute('aB', tB)
  tg.setAttribute('aC', tC)
  const streakMat = new T.ShaderMaterial({
    uniforms: Object.assign({}, G, depthU),
    ...blend,
    vertexShader: `attribute vec4 aA,aB;attribute vec3 aC;varying vec2 vQ;varying vec3 vC,vW;varying float vZ;
void main(){vQ=position.xy;vC=aC;vec4 a=viewMatrix*vec4(aA.xyz,1.),b=viewMatrix*vec4(aB.xyz,1.);if(a.z>-.3&&b.z>-.3){gl_Position=vec4(9.);return;}
 if(a.z>-.3)a=mix(b,a,(b.z+.3)/(b.z-a.z));if(b.z>-.3)b=mix(a,b,(a.z+.3)/(a.z-b.z));
 vec4 m=mix(a,b,position.y*.5+.5);vec2 d=a.xy/-a.z-b.xy/-b.z;float L=length(d);d=L>1e-5?d/L:vec2(0.,1.);float w=mix(aA.w,aB.w,position.y*.5+.5);w=max(w,-m.z*.0011);m.xy+=vec2(-d.y,d.x)*position.x*w;vZ=-m.z;vW=m.xyz*mat3(viewMatrix);gl_Position=projectionMatrix*m;}`,
    fragmentShader: airGlsl + depthGlsl + 'varying vec2 vQ;varying vec3 vC,vW;varying float vZ;void main(){if(sceneZ()<vZ)discard;float d=1.-abs(vQ.x);float e=smoothstep(-1.,.9,vQ.y)*smoothstep(1.,.93,vQ.y);gl_FragColor=vec4(vC*(d*d*.6+pow(d,6.)*1.6)*e*airThrough(vW),0.);}',
  })
  const streaks = new T.Mesh(tg, streakMat)
  streaks.frustumCulled = false
  scene.add(streaks)
  let nt = 0
  function streak(a: T.Vector3, b: T.Vector3, w: number, r2: number, g2: number, b2: number) {
    if (nt >= TR) return
    tA.array.set([a.x, a.y, a.z, w], nt * 4)
    tB.array.set([b.x, b.y, b.z, w], nt * 4)
    tC.array.set([r2, g2, b2], nt * 3)
    nt++
  }
  // smoke ribbons behind rockets and missiles
  class Ribbon {
    pts: { p: T.Vector3; t: number }[] = []
    done = false
    geo = new T.BufferGeometry()
    mesh: T.Mesh
    pos = new Float32Array(80 * 2 * 3)
    dir = new Float32Array(80 * 2 * 3)
    info = new Float32Array(80 * 2 * 3)
    constructor(public width: number, public life: number, public glow: number) {
      const dyn = (a: Float32Array) => new T.BufferAttribute(a, 3).setUsage(T.DynamicDrawUsage)
      this.geo.setAttribute('position', dyn(this.pos))
      this.geo.setAttribute('aDir', dyn(this.dir))
      this.geo.setAttribute('aInfo', dyn(this.info))
      const idx: number[] = []
      for (let i = 0; i < 79; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
      this.geo.setIndex(idx)
      this.mesh = new T.Mesh(this.geo, ribbonMat)
      this.mesh.frustumCulled = false
      scene.add(this.mesh)
    }
    push(p: T.Vector3, now: number) {
      const l = this.pts[this.pts.length - 1]
      if (l && l.p.distanceToSquared(p) < 9) return
      this.pts.push({ p: p.clone(), t: now })
      if (this.pts.length > 79) this.pts.shift()
    }
    build(head: T.Vector3 | null, now: number) {
      while (this.pts.length && now - this.pts[0].t > this.life) this.pts.shift()
      const n = this.pts.length + (head ? 1 : 0)
      if (n < 2) {
        this.geo.setDrawRange(0, 0)
        return this.pts.length > 0
      }
      const d = new V()
      for (let i = 0; i < n; i++) {
        const a = i < this.pts.length ? this.pts[i] : { p: head!, t: now },
          b = this.pts[Math.max(0, Math.min(i, this.pts.length - 1) - 1)],
          age = (now - a.t) / this.life
        d.copy(a.p).sub(b.p)
        if (d.lengthSq() < 1e-6) d.set(0, 1, 0)
        for (let k = 0; k < 2; k++) {
          const o = (i * 2 + k) * 3
          this.pos.set([a.p.x, a.p.y + age * age * 1.5, a.p.z], o)
          this.dir.set([d.x, d.y, d.z], o)
          this.info.set([k * 2 - 1, age, this.width * (0.2 + 2.1 * age ** 0.7) * Math.min(1, 0.08 + i / 4)], o)
        }
      }
      for (const k of ['position', 'aDir', 'aInfo']) (this.geo.attributes[k] as T.BufferAttribute).needsUpdate = true
      this.geo.setDrawRange(0, (n - 1) * 6)
      return true
    }
  }
  const ribbonMat = new T.ShaderMaterial({
    uniforms: Object.assign({}, G, depthU, { uSheet: { value: sheet.texture } }),
    ...blend,
    side: T.DoubleSide,
    vertexShader: `attribute vec3 aDir,aInfo;varying vec3 vI,vW;varying float vZ,vL;void main(){vI=aInfo;vec3 e=normalize(position-cameraPosition);vec3 s=cross(normalize(aDir),e);float l=length(s);s=l>.02?s/l:vec3(0.);vec3 p=position+s*aInfo.x*aInfo.z;vL=dot(position,vec3(.31,.17,.23));vec4 m=viewMatrix*vec4(p,1.);vZ=-m.z;vW=p-cameraPosition;gl_Position=projectionMatrix*m;}`,
    fragmentShader: airGlsl + depthGlsl + `uniform sampler2D uSheet;varying vec3 vI,vW;varying float vZ,vL;void main(){float s=clamp((sceneZ()-vZ)/1.2,0.,1.);if(s<=0.)discard;vec4 t=texture2D(uSheet,vec2(vI.x*.2+.25,fract(vL*.13)*.46+.02));
 float d=(1.-vI.x*vI.x);float a=smoothstep(vI.y*.9,vI.y*.5+.8,d*d*(.35+t.z*1.1))*(1.-vI.y)*.58*s*smoothstep(1.,7.,vZ)*(.6+.4*d);
 vec3 c=vec3(.72)*(uSunLight*.16*sunReach(cameraPosition+vW)*(1.+.8*pow(max(dot(normalize(vW),uSun),0.),5.))+skyLight(vec3(0.,1.,0.))*1.1);vec3 th=airThrough(vW);gl_FragColor=vec4((c*th+airColor(vW)*(1.-th))*a,a);}`,
  })
  const ribbons = new Set<Ribbon>()
  function ribbon(width: number, life: number) {
    const b = new Ribbon(width, life, 0)
    ribbons.add(b)
    return b
  }
  // light from muzzles and explosions, on the world and on the smoke
  const lamps = Array.from({ length: 4 }, () => {
    const l = new T.PointLight(0xffa050, 0, 90, 2)
    s.scene.add(l)
    return { l, power: 0, fade: 1 }
  })
  let nextLamp = 0
  function flash(p: T.Vector3, power: number, fade = 6, color = 0xff9a48) {
    let q = lamps[nextLamp]
    // take the weakest
    for (const c of lamps) if (c.power < q.power) q = c
    nextLamp = (nextLamp + 1) % 4
    if (q.power > power) return
    q.l.position.copy(p)
    q.l.color.setHex(color)
    q.power = power
    q.fade = fade
  }
  // pieces that fly off and lie about
  const PIECES = 160,
    chunkGeo = new T.BoxGeometry(1, 0.35, 0.7, 2, 1, 1)
  {
    const p = chunkGeo.attributes.position
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (0.7 + ((i * 7) % 5) / 9), p.getY(i) * (0.6 + ((i * 3) % 7) / 7), p.getZ(i) * (0.7 + ((i * 11) % 6) / 8))
    chunkGeo.computeVertexNormals()
  }
  const chunks = new T.InstancedMesh(chunkGeo, new T.MeshStandardMaterial({ color: 0x1b1a19, roughness: 0.8, metalness: 0.5 }), PIECES)
  chunks.castShadow = true
  chunks.frustumCulled = false
  const pieces = Array.from({ length: PIECES }, () => ({ p: new V(0, -999, 0), v: new V(), r: new T.Euler(), w: new V(), size: 0, life: 0, hot: 0 }))
  let nextPiece = 0
  s.scene.add(chunks)
  // scorch marks lie on the ground
  const SCARS = 90
  const scarTex = (() => {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const x = c.getContext('2d')!,
      gr = x.createRadialGradient(128, 128, 6, 128, 128, 126)
    gr.addColorStop(0, 'rgba(6,5,4,.95)')
    gr.addColorStop(0.35, 'rgba(12,10,8,.85)')
    gr.addColorStop(0.65, 'rgba(18,15,12,.42)')
    gr.addColorStop(1, 'rgba(18,15,12,0)')
    x.fillStyle = gr
    x.fillRect(0, 0, 256, 256)
    x.translate(128, 128)
    for (let i = 0; i < 70; i++) {
      x.rotate(Math.random() * 7)
      x.fillStyle = `rgba(8,7,6,${0.2 + Math.random() * 0.4})`
      x.beginPath()
      x.moveTo(20, -4)
      x.lineTo(70 + Math.random() * 56, 0)
      x.lineTo(20, 4)
      x.fill()
    }
    const t = new T.CanvasTexture(c)
    t.colorSpace = T.SRGBColorSpace
    return t
  })()
  const scars = Array.from({ length: SCARS }, () => {
    const ge = new T.PlaneGeometry(1, 1, 7, 7).rotateX(-Math.PI / 2),
      m = new T.Mesh(ge, scarMat())
    m.visible = false
    m.receiveShadow = true
    m.renderOrder = 1
    s.scene.add(m)
    return m
  })
  function scarMat() {
    return ((scarMat as { m?: T.Material }).m ??= new T.MeshStandardMaterial({ map: scarTex, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }))
  }
  let nextScar = 0
  function scar(x: number, z: number, size: number) {
    if (height(x, z) < 0.3) return
    const m = scars[nextScar]
    nextScar = (nextScar + 1) % SCARS
    const p = m.geometry.attributes.position as T.BufferAttribute,
      a = Math.random() * 7,
      c = Math.cos(a) * size,
      d = Math.sin(a) * size
    for (let i = 0; i < 64; i++) {
      const u = (i % 8) / 7 - 0.5,
        v = Math.floor(i / 8) / 7 - 0.5,
        X = x + u * c - v * d,
        Z = z + u * d + v * c
      p.setXYZ(i, X - x, height(X, Z) + 0.12, Z - z)
    }
    p.needsUpdate = true
    m.geometry.computeVertexNormals()
    m.geometry.computeBoundingSphere()
    m.position.set(x, 0, z)
    m.visible = true
  }
  const rnd = (a: number) => (Math.random() * 2 - 1) * a
  const tmp = new V(),
    dummy = new T.Object3D(),
    sun = new V()
  let nextShock = 0
  const shocks = s.post.shock.map(() => ({ p: new V(), t: 9, size: 0 }))
  function shock(p: T.Vector3, size: number) {
    const k = shocks[nextShock]
    nextShock = (nextShock + 1) % shocks.length
    k.p.copy(p)
    k.t = 0
    k.size = size
  }
  // size 1 is a car
  function explode(p: T.Vector3, size: number, water = false) {
    const h = Math.max(0, height(p.x, p.z)),
      low = p.y - h < 5 * size
    flash(tmp.copy(p).setY(p.y + 2 * size), 4600 * size * Math.sqrt(size), 3.4)
    emit(GLOW, p.x, p.y + size, p.z, 0, 0, 0, 0.14, 8 * size, 12 * size, 13, 0)
    const n = Math.round(9 + 9 * size)
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283,
        e = Math.random(),
        q = size * (2 + Math.random() * 7)
      emit(FIRE, p.x + rnd(size), p.y + rnd(size) + size * 0.6, p.z + rnd(size), Math.cos(a) * q, (low ? 1.5 + e * 7 : rnd(6)) * size, Math.sin(a) * q, 0.55 + Math.random() * 0.75, 1.1 * size, (2.6 + Math.random() * 2.2) * size, 1.35, 2.4, 3)
    }
    for (let i = 0; i < 7 + 7 * size; i++) {
      const a = Math.random() * 6.283,
        q = size * Math.random() * 6
      emit(SMOKE, p.x + rnd(size * 1.5), p.y + size + Math.random() * size * 2, p.z + rnd(size * 1.5), Math.cos(a) * q, (3 + Math.random() * 6) * Math.sqrt(size), Math.sin(a) * q, 2.8 + Math.random() * 3.4, 1.8 * size, (5 + Math.random() * 5) * size, Math.random() * 0.22, 1.1, 1.4)
    }
    for (let i = 0; i < 18 + 16 * size; i++) {
      const v = tmp.set(rnd(1), Math.random() * 1.2 - (low ? 0.05 : 0.6), rnd(1)).normalize().multiplyScalar((14 + Math.random() * 38) * Math.sqrt(size))
      emit(SPARK, p.x, p.y + 0.5, p.z, v.x, v.y, v.z, 0.5 + Math.random() * 1.1, 0.07 * size + 0.04, 0.03, 1.4, 0.9, -11)
    }
    if (low) {
      if (water || height(p.x, p.z) < 0) {
        splash(p.x, p.z, 1.6 * size)
      } else {
        for (let i = 0; i < 12 * size + 6; i++) {
          const a = Math.random() * 6.283,
            q = (9 + Math.random() * 16) * size
          emit(DUST, p.x, h + 0.8, p.z, Math.cos(a) * q, 1 + Math.random() * 4, Math.sin(a) * q, 1.6 + Math.random() * 2, 1.4 * size, (5 + Math.random() * 4) * size, 1, 2.6, 0.2)
        }
        scar(p.x, p.z, 9 * size + 3)
      }
    }
    if (size > 0.7) shock(p, size)
    for (let i = 0; i < 6 * size; i++) piece(p, size)
  }
  function piece(p: T.Vector3, size: number, v?: T.Vector3) {
    const c = pieces[nextPiece]
    nextPiece = (nextPiece + 1) % PIECES
    c.p.copy(p)
    c.v.set(rnd(1), 0.4 + Math.random() * 1.2, rnd(1)).normalize().multiplyScalar((8 + Math.random() * 22) * Math.sqrt(size))
    if (v) c.v.addScaledVector(v, 0.7)
    c.w.set(rnd(12), rnd(12), rnd(12))
    c.size = (0.25 + Math.random() * 0.75) * Math.sqrt(size)
    c.life = 9 + Math.random() * 5
    c.hot = Math.random() < 0.45 ? 1.6 + Math.random() : 0
  }
  function splash(x: number, z: number, size: number) {
    s.water.ring(x, z, 3 * size)
    for (let i = 0; i < 10 + 9 * size; i++) {
      const a = Math.random() * 6.283,
        q = Math.random() * 3.4 * size
      emit(WATER, x + rnd(0.5 * size), 0.4, z + rnd(0.5 * size), Math.cos(a) * q, (6 + Math.random() * 11) * Math.sqrt(size), Math.sin(a) * q, 0.9 + Math.random() * 0.9, 0.5 * size, (1.5 + Math.random() * 1.6) * size, 1, 0.5, -10)
    }
  }
  function impact(p: T.Vector3, metal: boolean, big = 1) {
    if (metal) {
      for (let i = 0; i < 7 * big; i++) emit(SPARK, p.x, p.y, p.z, rnd(14), rnd(9) + 5, rnd(14), 0.2 + Math.random() * 0.35, 0.045, 0.02, 1.5, 1, -12)
      emit(GLOW, p.x, p.y, p.z, 0, 0, 0, 0.07, 1.4 * big, 2, 7, 0)
      emit(SMOKE, p.x, p.y, p.z, rnd(2), 2, rnd(2), 0.7, 0.4, 1.4, 0.4, 1.5, 0.6)
    } else if (height(p.x, p.z) < 0.05) splash(p.x, p.z, 0.42 * big)
    else {
      for (let i = 0; i < 4; i++) emit(DUST, p.x, p.y + 0.2, p.z, rnd(3), 3 + Math.random() * 7, rnd(3), 0.7 + Math.random() * 0.7, 0.4 * big, (1.5 + Math.random() * 1.4) * big, 1, 1.6, -2)
      emit(SPARK, p.x, p.y + 0.2, p.z, rnd(9), 8, rnd(9), 0.25, 0.05, 0.02, 1, 1, -14)
    }
  }
  const keys = new Float32Array(MAX),
    order: number[] = []
  let clock = 0
  function update(dt: number) {
    clock += dt
    const e = s.camera.position,
      f = s.camera.getWorldDirection(tmp.clone())
    order.length = 0
    for (let n = live.length - 1; n >= 0; n--) {
      const i = live[n],
        o = i * STRIDE
      P[o + 6] += dt
      if (P[o + 6] >= P[o + 7]) {
        live[n] = live[live.length - 1]
        live.pop()
        free.push(i)
        continue
      }
      const k = Math.exp(-P[o + 12] * dt)
      P[o + 3] *= k
      P[o + 4] = P[o + 4] * k + P[o + 13] * dt
      P[o + 5] *= k
      P[o] += P[o + 3] * dt + (P[o + 10] < 3 ? 1.6 * dt * Math.min(1, P[o + 6]) : 0)
      P[o + 1] += P[o + 4] * dt
      P[o + 2] += P[o + 5] * dt
      if (P[o + 10] === SPARK && P[o + 4] < 0) {
        const h = height(P[o], P[o + 2])
        if (P[o + 1] < h) {
          P[o + 1] = h
          P[o + 4] *= -0.35
        }
      }
      keys[i] = (P[o] - e.x) * f.x + (P[o + 1] - e.y) * f.y + (P[o + 2] - e.z) * f.z
      if (keys[i] > -4) order.push(i)
    }
    order.sort((a, b) => keys[b] - keys[a])
    const A = aPos.array as Float32Array,
      I = aInfo.array as Float32Array,
      U = aVel.array as Float32Array
    order.forEach((i, n) => {
      const o = i * STRIDE,
        t = P[o + 6] / P[o + 7],
        grow = 1 - (1 - t) ** 2.4
      A[n * 4] = P[o]
      A[n * 4 + 1] = P[o + 1]
      A[n * 4 + 2] = P[o + 2]
      A[n * 4 + 3] = P[o + 8] + (P[o + 9] - P[o + 8]) * grow
      I[n * 4] = P[o + 10]
      I[n * 4 + 1] = t
      I[n * 4 + 2] = P[o + 14]
      I[n * 4 + 3] = P[o + 6]
      U[n * 4] = P[o + 3]
      U[n * 4 + 1] = P[o + 4]
      U[n * 4 + 2] = P[o + 5]
      U[n * 4 + 3] = P[o + 11]
    })
    g.instanceCount = order.length
    for (const a of [aPos, aInfo, aVel]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, order.length * 4)
      a.needsUpdate = true
    }
    // debris
    pieces.forEach((c, i) => {
      if (c.life > 0) {
        c.life -= dt
        c.v.y -= 11 * dt
        c.p.addScaledVector(c.v, dt)
        const h = height(c.p.x, c.p.z)
        if (c.p.y < h + 0.1) {
          if (h < 0) {
            if (c.v.y < -4) splash(c.p.x, c.p.z, 0.4)
            c.life = 0
          }
          c.p.y = h + 0.1
          c.v.multiplyScalar(0.45)
          c.v.y = Math.abs(c.v.y) * 0.5
          c.w.multiplyScalar(0.5)
        }
        c.r.x += c.w.x * dt
        c.r.y += c.w.y * dt
        c.r.z += c.w.z * dt
        if (c.hot > 0) {
          c.hot -= dt
          if (Math.random() < dt * 26) emit(SMOKE, c.p.x, c.p.y, c.p.z, rnd(0.6), 0.8, rnd(0.6), 0.9 + Math.random(), 0.25, 1.3, 0.12, 1, 0.5)
          if (Math.random() < dt * 20) emit(FIRE, c.p.x, c.p.y, c.p.z, 0, 0.6, 0, 0.28, 0.3, 0.55, 1, 1, 1)
        }
      }
      dummy.position.copy(c.p)
      dummy.rotation.copy(c.r)
      dummy.scale.setScalar(c.life > 0 ? c.size * Math.min(1, c.life) : 0.0001)
      dummy.updateMatrix()
      chunks.setMatrixAt(i, dummy.matrix)
    })
    chunks.instanceMatrix.needsUpdate = true
    // light
    lamps.forEach((q, i) => {
      q.power *= Math.exp(-q.fade * dt)
      if (q.power < 2) q.power = 0
      q.l.intensity = q.power
      q.l.distance = 40 + Math.sqrt(q.power) * 1.6
      lampU.uLamp.value[i].set(q.l.position.x, q.l.position.y, q.l.position.z, 0.02)
      lampU.uLampColor.value[i].set(q.l.color.r, q.l.color.g, q.l.color.b).multiplyScalar(q.power * 0.0016)
    })
    // rings of pressed air
    shocks.forEach((k, i) => {
      k.t += dt
      const u = s.post.shock[i]
      u.w = 0
      if (k.t > 0.55) return
      sun.copy(k.p).sub(e)
      const d = sun.dot(f)
      if (d < 2) return
      const R = k.t * 62 * Math.sqrt(k.size)
      sun.copy(k.p).project(s.camera)
      const v = s.camera.projectionMatrix.elements[5] / (2 * d)
      u.set(sun.x * 0.5 + 0.5, sun.y * 0.5 + 0.5, R * v, 0.022 * (1 - k.t / 0.55) * Math.min(1, (60 * k.size) / d))
    })
    for (const b of ribbons)
      if (b.done && !b.build(null, clock)) {
        scene.remove(b.mesh)
        b.geo.dispose()
        ribbons.delete(b)
      }
  }
  function render(target: T.WebGLRenderTarget) {
    tg.instanceCount = nt
    for (const [a, n] of [[tA, 4], [tB, 4], [tC, 3]] as const) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, nt * n)
      a.needsUpdate = true
    }
    streaks.visible = nt > 0
    const auto = r.autoClear
    r.autoClear = false
    r.setRenderTarget(target)
    r.render(scene, s.camera)
    r.autoClear = auto
  }
  return {
    scene, emit, streak, ribbon, flash, explode, splash, impact, piece, update, render, scar,
    begin() {
      nt = 0
    },
    get clock() {
      return clock
    },
    get count() {
      return live.length
    },
    clear() {
      for (const i of live) free.push(i)
      live.length = 0
      for (const b of ribbons) {
        scene.remove(b.mesh)
        b.geo.dispose()
      }
      ribbons.clear()
      for (const c of pieces) c.life = 0
      for (const m of scars) m.visible = false
      for (const q of lamps) q.power = 0
      for (const k of shocks) k.t = 9
    },
  }
}
export type Fx = ReturnType<typeof createFx>
void dress
