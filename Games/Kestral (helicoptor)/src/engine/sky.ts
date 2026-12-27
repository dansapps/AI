import * as T from 'three'
import { SunLight } from 'three/examples/jsm/lights/SunLight.js'
import { G, airGlsl, draw, half, noiseGlsl, pass } from './air'
export type Hour = {
  name: string
  // degrees above the horizon and clockwise from north
  high: number
  // the height its colour comes from: a low red sun may still stand above the mountains
  warm: number
  from: number
  sun: number
  cover: number
  tall: number
  haze: number
  mist: number
  storm: number
  night: number
  exposure: number
  grade: [number, number, number]
  tint: [number, number, number]
  air?: number
}
const hour = (h: Partial<Hour>): Hour => ({
  name: '', high: 30, warm: 0, from: 120, sun: 1, cover: 0.42, tall: 1.2, haze: 1, mist: 0.2, storm: 0, night: 0,
  exposure: 1, grade: [1, 1, 1], tint: [1, 1, 1], air: 1, ...h,
})
export const hours: Record<string, Hour> = {
  morning: hour({ name: 'Morning', high: 21, warm: 10, from: 62, cover: 0.42, haze: 0.8, mist: 0.15, exposure: 1.05, grade: [1.03, 1, 0.97], tint: [1.1, 0.97, 0.95] }),
  first: hour({ name: 'First Light', high: 15, warm: 8, from: 70, cover: 0.22, haze: 0.32, mist: 0.02, exposure: 1.12, grade: [1.035, 1, 0.955], tint: [1.12, 0.95, 0.9] }),
  noon: hour({ name: 'Noon', high: 52, from: 160, cover: 0.44, haze: 0.65, mist: 0.06, exposure: 0.85 }),
  golden: hour({ name: 'Golden hour', high: 13, warm: 4.2, from: 326, cover: 0.47, haze: 0.58, mist: 0.08, exposure: 1.34, grade: [1.04, 1, 0.95], tint: [1.11, 0.95, 0.9] }),
  dusk: hour({ name: 'Dusk', high: 9, warm: 1.4, from: 300, cover: 0.54, haze: 0.6, mist: 0.06, exposure: 1.9, grade: [1.04, 0.97, 1.02], tint: [1.12, 0.93, 1.0] }),
  storm: hour({ name: 'Storm', high: 24, from: 205, sun: 0.34, cover: 0.86, tall: 1.05, haze: 2.4, mist: 0.42, storm: 1, exposure: 1.5, grade: [0.94, 1, 1.05] }),
  night: hour({ name: 'Night', high: 34, from: 215, sun: 0.017, cover: 0.4, haze: 0.8, mist: 0.45, night: 1, exposure: 5.6, grade: [0.86, 0.97, 1.16] }),
}
const POWER = 20
const Re = 6360,
  Ra = 6460,
  ray = [5.802e-3, 13.558e-3, 33.1e-3],
  ozone = [0.65e-3, 1.881e-3, 0.085e-3]
// The same air in numbers, for the colour of the light itself
export function sunColor(high: number, air = 1) {
  const y = Math.sin(high),
    c = Math.cos(high),
    r0 = Re + 0.3,
    b = r0 * y,
    t = -b + Math.sqrt(b * b + Ra * Ra - r0 * r0)
  let dr = 0,
    dm = 0,
    doz = 0
  for (let i = 0; i < 40; i++) {
    const s = (t * (i + 0.5)) / 40,
      h = Math.hypot(s * c, r0 + s * y) - Re
    dr += (Math.exp(-h / 8) * t) / 40
    dm += (Math.exp(-h / 1.2) * t) / 40
    doz += (Math.max(0, 1 - Math.abs(h - 25) / 15) * t) / 40
  }
  return ray.map((x, i) => Math.exp(-(x * dr + 8.4e-3 * air * dm + ozone[i] * doz)))
}
const airPass = `
uniform vec3 uKey,uLow,uTint;uniform vec4 uSet;
const vec3 bR=vec3(5.802e-3,13.558e-3,33.1e-3),bO=vec3(.65e-3,1.881e-3,.085e-3);
vec2 ball(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
vec3 thin(float h){return vec3(exp(-h/8.),exp(-h/1.2)*uSet.x,max(0.,1.-abs(h-25.)/15.));}
vec3 fade(vec3 k){return exp(-(bR*k.x+8.4e-3*k.y+bO*k.z));}
vec3 toSun(vec3 p){float t=ball(p,uLow,6460.).y;vec3 k=vec3(0.);for(int i=0;i<10;i++){float s=t*pow((float(i)+.5)/10.,1.5);float w=t*(pow((float(i)+1.)/10.,1.5)-pow(float(i)/10.,1.5));k+=thin(length(p+uLow*s)-6360.)*w;}
 vec2 g=ball(p,uLow,6358.);return g.x>0.&&g.x<1e8?vec3(0.):fade(k);}
void main(){
 float a=(vUv.x-.5)*6.2831853,e=(vUv.y-.5)*2.;e=sign(e)*e*e*1.5707963;
 vec3 d=vec3(cos(e)*cos(a),sin(e),cos(e)*sin(a)),o=vec3(0.,6360.35,0.);
 vec2 g=ball(o,d,6360.);bool down=g.x>0.&&g.x<1e8;float t=down?g.x:ball(o,d,6460.).y;
 float m=dot(d,uKey),pr=.0596831*(1.+m*m),gg=.8,pm=.1193662*(1.-gg*gg)*(1.+m*m)/((2.+gg*gg)*pow(1.+gg*gg-2.*gg*m,1.5));
 vec3 k=vec3(0.),c=vec3(0.),bounce=vec3(0.);float last=0.;
 for(int i=0;i<32;i++){
  float s=t*pow((float(i)+1.)/32.,2.),x=(last+s)*.5,w=s-last;last=s;
  vec3 p=o+d*x,n=thin(length(p)-6360.)*w;k+=n*.5;
  vec3 T=fade(k),S=toSun(p);k+=n*.5;
  c+=T*S*(bR*n.x*pr+3.996e-3*n.y*pm);
  // light that has bounced more than once, taken as even in all directions
  vec3 q=normalize(p);float up=dot(q,uLow);
  bounce+=T*(bR*n.x+3.996e-3*n.y)*.0795775*exp(-(bR*9.+vec3(.006))*(1.4/(max(up,0.)+.16)))*smoothstep(-.18,.12,up);
 }
 c+=bounce*1.9;
 if(down)c+=fade(k)*toSun(o)*vec3(.05,.06,.05)*max(uLow.y,0.)*.31831;
 c*=${POWER.toFixed(1)}*uSet.y;
 c*=mix(uTint,vec3(1.),smoothstep(.0,.55,abs(d.y))*.75);
 // under a storm the sky is one grey sheet; at night it glows faintly
 float l=dot(c,vec3(.3,.5,.2));
 c=mix(c,l*vec3(.78,.93,1.08)*(.55+.45*smoothstep(-.1,.7,d.y)),uSet.z*.88);
 c+=uSet.w*mix(vec3(.0042,.0062,.0105),vec3(.0016,.0026,.0058),smoothstep(0.,.6,d.y));
 gl_FragColor=vec4(c,1.);
}`
const puffPass = noiseGlsl + `
uniform float uSlice;
void main(){
 vec3 p=vec3(vUv,uSlice);
 float a=1.-cells(p*4.,vec3(4.)).x,b=1.-cells(p*8.+.3,vec3(8.)).x,c=1.-cells(p*16.+.7,vec3(16.)).x,e=1.-cells(p*32.,vec3(32.)).x;
 float w=a*.6+b*.27+c*.13,f=fb(p*4.,vec3(4.),5);
 float v=w+(1.-w)*(1.-abs(f*2.-1.)*2.1)*.55;
 gl_FragColor=vec4(clamp((v-.36)*1.72,0.,1.),clamp((b*.45+c*.35+e*.2-.2)*1.55,0.,1.),0.,1.);
}`
const cloudPass = `
uniform sampler3D uPuff;uniform sampler2D uPast,uGrain;uniform vec4 uPlace,uSort,uLayer,uDrift;uniform vec3 uKey;uniform float uKeep,uTurn;uniform int uSteps;
float sat(float x){return clamp(x,0.,1.);}
float shell(float y,float h){float b=6e5*y;return sqrt(b*b+1.2e6*h)-b;}
float thick(vec3 p,float lod,bool fine){
 vec2 q=p.xz+uPlace.xy;
 float lay=textureLod(uPuff,vec3(q*1.9e-5,.31),0.).r*.62+textureLod(uPuff,vec3(q*6.1e-5,.77),0.).r*.38;
 float h=(p.y-uLayer.x)/(uLayer.y-uLayer.x);if(h<0.||h>1.)return 0.;
 float much=sat(uSort.x+(lay-.5)*uSort.z);if(much<.02)return 0.;
 float top=mix(.3,1.,sat(much*uSort.y)),form=smoothstep(0.,.07,h)*smoothstep(top,top*.28,h);
 float b=textureLod(uPuff,vec3(q.x,p.y*1.35,q.y)*1.55e-4,max(0.,lod-6.5)).r*.7+textureLod(uPuff,vec3(q.y,p.y*1.2,q.x)*4.6e-4+.37,max(0.,lod-5.)).r*.3;
 float d=(b*form-1.+much)/max(much,.05);if(d<=0.)return 0.;
 if(!fine)return d;
 vec3 e=vec3(q.x+p.y*.35,p.y,q.y)+uPlace.z*vec3(260.,120.,60.)+b*140.;
 float f=textureLod(uPuff,e*9.7e-4,max(0.,lod-4.8)).g*.6+textureLod(uPuff,e.zxy*3.1e-3,max(0.,lod-3.)).g*.4;f=mix(f,1.-f,sat(h*4.));
 d=(d-f*uSort.w*(1.-sat(d)*.6))/(1.-f*uSort.w);
 return sat(d*uLayer.w)*mix(.5,1.25,h);
}
float lobe(float m,float g){float k=1.+g*g-2.*g*m;return(1.-g*g)/(k*sqrt(k));}
void main(){
 vec2 q=(vUv-.5)/.49;float r=dot(q,q);
 if(r>1.03){gl_FragColor=vec4(0.,0.,0.,1.);return;}
 vec3 d=vec3(2.*q.x,1.-r,2.*q.y)/(1.+r);d.y=max(d.y,.002);d=normalize(d);
 float t0=shell(d.y,uLayer.x),t1=min(shell(d.y,uLayer.y),t0+15000.),wide=(t1-t0)/22.,narrow=max(wide*.27,24.);
 float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*uTurn,vec2(.06711056,.00583715))));
 float m=dot(d,uKey),T=1.,sun=0.,air=0.,cl=0.,t=t0+grain*wide,none=9.;
 vec3 ph=vec3(mix(lobe(m,.76),lobe(m,-.2),.45),mix(lobe(m,.4),lobe(m,-.1),.5),1.);
 for(int i=0;i<96;i++){
  if(i>=uSteps||T<.012||t>t1)break;
  vec3 x=d*t;x.y+=t*t*(1.-d.y*d.y)/1.2e6;float lod=log2(t*.0018);
  if(none>5.){if(thick(x,lod,false)>0.){t-=wide*(.5+.5*grain);none=0.;}else t+=wide;continue;}
  float k=thick(x,lod,true);none=k>.002?0.:none+1.;
  if(k>.002){
   float s=0.,stride=38.;vec3 y=x;
   for(int j=0;j<5;j++){y+=uKey*stride;s+=thick(y,lod+float(j)*.6,j<2)*stride;stride*=1.8;}
   float take=1.-exp(-k*uLayer.z*narrow),a=s*uLayer.z,h=sat((x.y-uLayer.x)/(uLayer.y-uLayer.x));
   float lit=exp(-a)*ph.x+exp(-a*.36)*ph.y*.42+exp(-a*.1)*ph.z*.2,open=(.3+.7*h)*mix(1.,.6,sat(k)),far=exp(-max(0.,t-2500.)/16000.);
   sun+=T*take*lit;air+=T*take*open;cl+=T*take*far;T*=1.-take;
  }
  t+=narrow;
 }
 vec4 c=vec4(sun,air,cl,T<.02?0.:T);
 if(uKeep>0.){vec3 y=d*shell(d.y,(uLayer.x+uLayer.y)*.45);vec3 e=normalize(y+vec3(uDrift.x,0.,uDrift.y));c=mix(c,textureLod(uPast,e.xz/(1.+e.y)*.49+.5,0.),uKeep);}
 gl_FragColor=c;
}`
// Shared by the dome, the water and the light that things receive from the sky
export const domeGlsl = airGlsl + `
uniform vec4 uDome;uniform vec3 uCloudSun,uCloudAir;uniform vec4 uBolt;
float sh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
vec4 cloudsAt(vec3 d){
 d.y=max(d.y,.002);vec3 x=d*cloudShell(d.y,uCloudMix.y);
 return mix(textureLod(uCloudA,cloudUv(normalize(x+vec3(uCloudMove.x,0.,uCloudMove.y))),0.),textureLod(uCloudB,cloudUv(normalize(x+vec3(uCloudMove.z,0.,uCloudMove.w))),0.),uCloudMix.x);
}
vec3 dome(vec3 d,bool disc){
 vec3 c=skyLight(d);
 vec4 k=d.y>-.02?cloudsAt(d):vec4(0.,0.,0.,1.);
 float s=dot(d,uSun);
 if(disc){
  float r=uDome.y>.5?.99988:.99996;
  vec3 orb=uSunLight*(uDome.y>.5?26.:38.)*smoothstep(r,r+.00003,s)*smoothstep(-.004,.004,d.y);
  if(uDome.y>.5){vec3 g=floor(d*210.);float n=sh(g);vec3 o=fract(d*210.)-.5;c+=vec3(.75,.85,1.)*step(.9965,n)*smoothstep(.34,.05,length(o))*(n-.9965)*26.*smoothstep(.0,.3,d.y);}
  c+=orb*(1.-uDome.x);
 }
 float flash=uBolt.w*exp(-3.*length(d-uBolt.xyz));
 vec3 lit=uCloudSun*k.x+uCloudAir*k.y+vec3(.7,.8,1.)*(flash+uCloudMix.w*.16)*k.y;
 float away=k.b/max(k.y,.001);
 lit=mix(c*(1.-k.a),lit,clamp(k.b/max(1.-k.a,.06),0.,1.));
 return c*k.a+lit;
}
`
export function createSky(r: T.WebGLRenderer, scene: T.Scene) {
  const map = half(384, 192, { wrapS: T.RepeatWrapping })
  G.uSkyMap.value = map.texture
  const low = new T.Vector3(),
    airMat = pass(airPass, { uKey: G.uSun, uLow: { value: low }, uTint: { value: new T.Vector3(1, 1, 1) }, uSet: { value: new T.Vector4() } })
  const puff = new T.WebGL3DRenderTarget(96, 96, 96, {
    format: T.RGBAFormat,
    minFilter: T.LinearMipmapLinearFilter,
    magFilter: T.LinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
  })
  puff.texture.wrapS = puff.texture.wrapT = puff.texture.wrapR = T.RepeatWrapping
  puff.texture.generateMipmaps = false
  const slice = { value: 0 },
    puffMat = pass(puffPass, { uSlice: slice })
  for (let i = 0; i < 96; i++) {
    slice.value = (i + 0.5) / 96
    if (i === 95) puff.texture.generateMipmaps = true
    draw(r, puffMat, puff as unknown as T.WebGLRenderTarget, i)
  }
  puffMat.dispose()
  // clouds: two finished maps on show, a third being drawn strip by strip
  const u = {
    uPuff: { value: puff.texture },
    uPast: { value: null as T.Texture | null },
    uPlace: { value: new T.Vector4() },
    uSort: { value: new T.Vector4() },
    uLayer: { value: new T.Vector4() },
    uDrift: { value: new T.Vector4() },
    uKey: G.uSun,
    uKeep: { value: 0 },
    uTurn: { value: 0 },
    uSteps: { value: 48 },
  }
  const cloudMat = pass(cloudPass, u)
  let size = 1024,
    maps = [0, 1, 2].map(() => half(size)),
    old = 0,
    now = 1,
    next = 2,
    row = 0,
    turn = 0,
    fresh = 2,
    mix = 1
  const at = [0, 1, 2].map(() => new T.Vector2()),
    drift = new T.Vector2(),
    dome = {
      uDome: { value: new T.Vector4() },
      uCloudSun: { value: new T.Vector3() },
      uCloudAir: { value: new T.Vector3() },
      uBolt: { value: new T.Vector4(0, 1, 0, 0) },
    }
  const domeMat = new T.ShaderMaterial({
    uniforms: Object.assign({}, G, dome),
    vertexShader:
      'varying vec3 vDir;void main(){vDir=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}',
    fragmentShader: domeGlsl + 'varying vec3 vDir;void main(){gl_FragColor=vec4(dome(normalize(vDir),true),1.);}',
    side: T.BackSide,
    depthWrite: false,
    depthFunc: T.LessEqualDepth,
  })
  const ball = new T.Mesh(new T.IcosahedronGeometry(10, 4), domeMat)
  ball.frustumCulled = false
  ball.renderOrder = 5
  scene.add(ball)
  // what surfaces reflect: the sky above, dark ground below
  const envScene = new T.Scene(),
    envMat = new T.ShaderMaterial({
      uniforms: Object.assign({}, G, dome, { uFloor: { value: new T.Vector3() } }),
      vertexShader: 'varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      fragmentShader:
        domeGlsl +
        'uniform vec3 uFloor;varying vec3 vDir;void main(){vec3 d=normalize(vDir);vec3 c=dome(vec3(d.x,max(d.y,.004),d.z),false);gl_FragColor=vec4(mix(uFloor,c,smoothstep(-.05,.03,d.y)),1.);}',
      side: T.BackSide,
    })
  const envBall = new T.Mesh(new T.SphereGeometry(10, 48, 32), envMat)
  envScene.add(envBall)
  const pm = new T.PMREMGenerator(r)
  let env: T.WebGLRenderTarget | undefined
  function reflect() {
    const e = pm.fromScene(envScene, 0, 0.1, 100, { size: 128 })
    env?.dispose()
    env = e
    scene.environment = e.texture
  }
  const sun = new SunLight(0xffffff, 1)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.near = 1
  sun.shadow.camera.far = 420
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.06
  sun.shadow.radius = 1.6
  scene.add(sun)
  scene.fog = new T.FogExp2(0xffffff, 0.0001)
  let mood = hours.golden,
    wind = 9
  function finish(whole: boolean) {
    // start the next map from here
    const p = G.uEye.value
    at[next].set(p.x + drift.x, p.z + drift.y)
    u.uPlace.value.set(at[next].x + 4000, at[next].y + 1700, G.uTime.value * 0.0011, 0)
    u.uPast.value = maps[now].texture
    u.uDrift.value.set(at[next].x - at[now].x, at[next].y - at[now].y, 0, 0)
    u.uKeep.value = whole ? 0 : 0.72
    u.uTurn.value = ++turn % 64
    row = 0
  }
  function strip(rows: number) {
    const m = maps[next]
    m.scissorTest = true
    m.scissor.set(0, row, size, Math.min(rows, size - row))
    draw(r, cloudMat, m)
    row += rows
    if (row < size) return false
    ;[old, now, next] = [now, next, old]
    G.uCloudA.value = maps[old].texture
    G.uCloudB.value = maps[now].texture
    return true
  }
  function set(h: Hour) {
    mood = h
    const a = (h.high * Math.PI) / 180,
      b = (h.from * Math.PI) / 180,
      w = ((h.warm || h.high) * Math.PI) / 180
    G.uSun.value.set(Math.cos(a) * Math.sin(b), Math.sin(a), -Math.cos(a) * Math.cos(b))
    low.set(Math.cos(w) * Math.sin(b), Math.sin(w), -Math.cos(w) * Math.cos(b))
    const air = 1 + h.haze * 0.55 + h.storm
    airMat.uniforms.uSet.value.set(air, h.sun * (h.storm ? 1.6 : 1), h.storm, h.night)
    airMat.uniforms.uTint.value.fromArray(h.tint)
    draw(r, airMat, map)
    const c = h.night ? [0.62, 0.8, 1.12] : sunColor(w, air),
      grey = h.storm * 0.8
    const l = c.map((x) => x * h.sun * POWER * (h.night ? 1.4 : 1) * (1 - 0.7 * h.storm))
    G.uSunLight.value.fromArray(l)
    const top = Math.max(...l)
    sun.color.setRGB(l[0] / top, l[1] / top, l[2] / top)
    sun.intensity = top
    sun.position.copy(G.uSun.value)
    // clouds are lit from higher up, where the air is thinner
    const up = h.night ? c : sunColor(w + 0.03, air * 0.5),
      day = Math.min(1, 0.3 + w * 1.5)
    dome.uCloudSun.value.fromArray(up.map((x) => x * h.sun * POWER * 0.078 * (1 - 0.72 * h.storm)))
    const z = POWER * h.sun * (h.storm ? 0.016 : 0.026) * day
    dome.uCloudAir.value.set(z * (0.62 + grey * 0.22), z * (0.8 + grey * 0.1), z * (1.12 - grey * 0.1))
    if (h.night) dome.uCloudAir.value.set(0.0035, 0.005, 0.0085)
    dome.uDome.value.set(h.storm, h.night, 0, 0)
    G.uHaze.value.set(0.000028 * h.haze, 1100, 0.0011 * h.mist, 55)
    u.uSort.value.set(h.cover, h.tall, 0.95 - h.storm * 0.45, 0.64 - 0.1 * h.storm)
    u.uLayer.value.set(1750 - 250 * h.storm, 3000 + 300 * h.storm, 0.034 - 0.02 * h.storm, 2.6 - h.storm)
    G.uCloudMix.value.set(1, (u.uLayer.value.x + u.uLayer.value.y) * 0.45, h.night ? 0.5 : 0.85, 0)
    G.uWet.value = h.storm
    for (let i = 0; i < 2; i++) {
      finish(true)
      strip(size)
    }
    fresh = 2
    mix = 1
    finish(false)
    const f = envMat.uniforms.uFloor.value as T.Vector3
    f.fromArray(l).multiplyScalar(0.022 * Math.max(0.25, Math.sin(a)))
    f.add(dome.uCloudAir.value.clone().multiplyScalar(0.16))
    reflect()
  }
  function update(dt: number, quality: number) {
    const p = G.uEye.value,
      want = [768, 1024, 1536][quality]
    if (want !== size) {
      size = want
      maps.forEach((m) => m.dispose())
      maps = [0, 1, 2].map(() => half(size))
      set(mood)
    }
    u.uSteps.value = [34, 48, 64][quality]
    drift.x += wind * dt * (1 + mood.storm * 2)
    drift.y += wind * 0.4 * dt
    const cycle = 0.7
    mix = Math.min(1, mix + dt / cycle)
    if (strip(Math.max(8, Math.ceil((size * Math.min(dt, 0.05)) / cycle)))) {
      finish(false)
      mix = 0
      if (fresh) fresh--
    }
    G.uCloudMove.value.set(
      p.x + drift.x - at[old].x, p.z + drift.y - at[old].y,
      p.x + drift.x - at[now].x, p.z + drift.y - at[now].y,
    )
    G.uCloudMix.value.x = mix
    sun.position.copy(G.uSun.value)
  }
  return {
    set, update, sun, ball, dome, reflect,
    get mood() {
      return mood
    },
  }
}
