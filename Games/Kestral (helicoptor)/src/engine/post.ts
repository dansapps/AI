import * as T from 'three'
import { G, airGlsl, draw, half, pass } from './air'
// From the bright picture the scene gives to the one on the screen.
const depthGlsl = `
uniform sampler2D uDepthTex;uniform vec4 uCam;uniform mat4 uInvView;
float zOf(vec2 q){float d=textureLod(uDepthTex,q,0.).r;return uCam.x*uCam.y/(uCam.y-d*(uCam.y-uCam.x));}
vec3 posOf(vec2 q,float z){return vec3((q*2.-1.)*uCam.zw*z,-z);}
`
const tone = `
vec3 agx(vec3 v){
 const mat3 A=mat3(.856627153315983,.137318972929847,.11189821299995,.0951212405381588,.761241990602591,.0767994186031903,.0482516061458583,.101439036467562,.811302368396859);
 const mat3 B=mat3(1.12710058,-.14132976,-.14132976,-.11060664,1.15782370,-.11060664,-.01649394,-.01649394,1.25193641);
 v=A*max(v,1e-6);v=clamp((log2(v)+12.47393)/(4.026069+12.47393),0.,1.);
 vec3 a=v*v,b=a*a;v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232;
 return v;}
vec3 agxEnd(vec3 v){const mat3 B=mat3(1.1271005818144368,-.1413297634984383,-.14132976349843826,-.11060664309660323,1.157823702216272,-.11060664309660294,-.016493938717834573,-.016493938717834257,1.2519364065950405);return pow(max(B*v,0.),vec3(2.2));}
`
export type Look = { hit: number; low: number; speed: number; slow: number; scope: number }
export function createPost(r: T.WebGLRenderer) {
  let w = 0,
    h = 0
  const depth = new T.DepthTexture(4, 4)
  depth.type = T.UnsignedIntType
  const scene = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4, depthTexture: depth, depthBuffer: true })
  const lit = half(4),
    ao = half(4, 4, { type: T.UnsignedByteType }),
    ao2 = half(4, 4, { type: T.UnsignedByteType }),
    rays = half(4),
    rays2 = half(4),
    blurT = half(4)
  const chain = Array.from({ length: 6 }, () => half(4)),
    up = Array.from({ length: 5 }, () => half(4))
  let eyeA = half(1),
    eyeB = half(1)
  const cam = { value: new T.Vector4() },
    invView = { value: new T.Matrix4() },
    px = { value: new T.Vector2() },
    D = { uDepthTex: { value: depth }, uCam: cam, uInvView: invView }
  // corners and creases
  const aoMat = pass(
    depthGlsl + `uniform vec2 uPx;
void main(){float z=zOf(vUv);if(z>900.){gl_FragColor=vec4(1.);return;}
 vec3 p=posOf(vUv,z),a=posOf(vUv+vec2(uPx.x,0.),zOf(vUv+vec2(uPx.x,0.)))-p,b=p-posOf(vUv-vec2(uPx.x,0.),zOf(vUv-vec2(uPx.x,0.))),c=posOf(vUv+vec2(0.,uPx.y),zOf(vUv+vec2(0.,uPx.y)))-p,e=p-posOf(vUv-vec2(0.,uPx.y),zOf(vUv-vec2(0.,uPx.y)));
 vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e));
 float R=clamp(z*.045,.35,9.),ph=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283,o=0.;
 for(int i=0;i<10;i++){float s=(float(i)+.6)/10.,t=ph+float(i)*2.4;vec2 q=vUv+vec2(cos(t),sin(t))*R*s/(uCam.zw*2.*z);vec3 v=posOf(q,zOf(q))-p;float l=length(v);o+=max(0.,dot(v,n)/max(l,1e-4)-.09)*smoothstep(R*1.6,R*.3,l);}
 gl_FragColor=vec4(clamp(1.-o*.23,0.,1.),0.,0.,1.);}`,
    { ...D, uPx: px },
  )
  const aoBlur = pass(
    depthGlsl + `uniform sampler2D uMap;uniform vec2 uDir;void main(){float z=zOf(vUv),s=0.,w=0.;for(int i=-3;i<=3;i++){vec2 q=vUv+uDir*float(i);float k=exp(-abs(zOf(q)-z)/(z*.02+.05))*(4.-abs(float(i)));s+=textureLod(uMap,q,0.).r*k;w+=k;}gl_FragColor=vec4(s/w);}`,
    { ...D, uMap: { value: null }, uDir: { value: new T.Vector2() } },
  )
  // shafts of light: smear the bright sky away from the sun
  const mask = pass(
    depthGlsl + 'uniform sampler2D uMap;void main(){float d=textureLod(uDepthTex,vUv,0.).r;vec3 c=textureLod(uMap,vUv,0.).rgb;gl_FragColor=vec4(d>=.99999?min(c,vec3(9.)):vec3(0.),1.);}',
    { ...D, uMap: { value: null } },
  )
  const sunAt = { value: new T.Vector3() }
  const smear = pass(
    'uniform sampler2D uMap;uniform vec3 uAt;uniform float uLen;void main(){vec2 d=(uAt.xy-vUv)*uLen/14.;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec3 c=vec3(0.);float w=1.,t=0.;for(int i=0;i<14;i++){c+=textureLod(uMap,vUv+d*(float(i)+j),0.).rgb*w;t+=w;w*=.93;}gl_FragColor=vec4(c/t,1.);}',
    { uMap: { value: null }, uAt: sunAt, uLen: { value: 0.3 } },
  )
  const join = pass(
    'uniform sampler2D uMap,uAo,uRays;uniform float uAoOn,uRayOn;' + depthGlsl + airGlsl +
      `void main(){vec3 c=texture2D(uMap,vUv).rgb;float z=zOf(vUv);
 if(uAoOn>.5&&z<900.)c*=mix(1.,texture2D(uAo,vUv).r,smoothstep(900.,260.,z));
 if(uRayOn>0.)c+=texture2D(uRays,vUv).rgb*uRayOn;gl_FragColor=vec4(min(c,vec3(400.)),1.);}`,
    { ...D, uMap: { value: null }, uAo: { value: ao.texture }, uRays: { value: rays.texture }, uAoOn: { value: 1 }, uRayOn: { value: 0 } },
  )
  const down = pass(
    `uniform sampler2D uMap;uniform vec2 uPx;uniform float uFirst;vec3 S(float x,float y){return textureLod(uMap,vUv+vec2(x,y)*uPx,0.).rgb;}float K(vec3 c){return uFirst>.5?1./(1.+max(c.r,max(c.g,c.b))*.25):1.;}
void main(){vec3 a=S(-1.,-1.),b=S(1.,-1.),c=S(-1.,1.),d=S(1.,1.),e=S(0.,0.),f=S(-2.,0.),g=S(2.,0.),h=S(0.,-2.),i=S(0.,2.);
 float ka=K(a)*.18,kb=K(b)*.18,kc=K(c)*.18,kd=K(d)*.18,ke=K(e)*.12,kf=K(f)*.04,kg=K(g)*.04,kh=K(h)*.04,ki=K(i)*.04;
 vec3 o=(a*ka+b*kb+c*kc+d*kd+e*ke+f*kf+g*kg+h*kh+i*ki)/(ka+kb+kc+kd+ke+kf+kg+kh+ki);gl_FragColor=vec4(o,1.);}`,
    { uMap: { value: null }, uPx: { value: new T.Vector2() }, uFirst: { value: 0 } },
  )
  const rise = pass(
    `uniform sampler2D uMap,uLow;uniform vec2 uPx;uniform float uMix;void main(){vec3 s=vec3(0.);for(int y=-1;y<2;y++)for(int x=-1;x<2;x++)s+=textureLod(uLow,vUv+vec2(x,y)*uPx,0.).rgb*float((2-abs(x))*(2-abs(y)));gl_FragColor=vec4(mix(textureLod(uMap,vUv,0.).rgb,s/16.,uMix),1.);}`,
    { uMap: { value: null }, uLow: { value: null }, uPx: { value: new T.Vector2() }, uMix: { value: 0.6 } },
  )
  // the eye gets used to bright and dark
  const meter = pass(
    `uniform sampler2D uMap,uWas;uniform float uRate;void main(){float s=0.,w=0.;for(int j=0;j<12;j++)for(int i=0;i<16;i++){vec2 q=(vec2(i,j)+.5)/vec2(16.,12.);float k=1.2-length(q-.5);vec3 c=textureLod(uMap,q,0.).rgb;s+=log2(max(dot(c,vec3(.25,.6,.15)),.0004))*k;w+=k;}
 float now=s/w,was=textureLod(uWas,vec2(.5),0.).r;gl_FragColor=vec4(uRate>=1.?now:mix(was,now,uRate));}`,
    { uMap: { value: null }, uWas: { value: null }, uRate: { value: 1 } },
  )
  const motion = pass(
    depthGlsl + `uniform sampler2D uMap;uniform mat4 uWas;uniform float uAmount,uKeep;
void main(){float z=zOf(vUv);vec4 p=uInvView*vec4(posOf(vUv,min(z,6000.)),1.);vec4 q=uWas*p;vec2 v=(vUv-(q.xy/q.w*.5+.5))*uAmount;float l=length(v);v*=min(1.,.045/max(l,1e-5));
 v*=smoothstep(uKeep,uKeep*1.7,z);
 vec3 c=vec3(0.);float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5,w=0.;
 for(int i=0;i<9;i++){vec2 o=vUv+v*((float(i)+j)/8.-.5);float k=step(uKeep,zOf(o))+.02;if(z<uKeep)k=1.;c+=textureLod(uMap,o,0.).rgb*k;w+=k;}gl_FragColor=vec4(c/w,1.);}`,
    { ...D, uMap: { value: null }, uWas: { value: new T.Matrix4() }, uAmount: { value: 0.5 }, uKeep: { value: 20 } },
  )
  const end = pass(
    tone + `uniform sampler2D uDepthTex;
uniform sampler2D uMap,uBloom,uEyeTex;uniform vec4 uFx,uFx2;uniform vec3 uGrade,uAt,uSunLight;uniform vec2 uPx;uniform float uExposure,uTime,uWet,uNight;uniform vec4 uShock[4];uniform vec4 uHeat[2];
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
vec2 drops(vec2 u,float t){vec2 g=u*vec2(17.,9.),c=floor(g);float n=hash(c);g.y+=t*(.35+n*.9)+n*5.;c=floor(g);vec2 f=fract(g)-.5;float a=hash(c+3.7),r=.07+.15*hash(c+9.1);vec2 o=f-(vec2(hash(c+1.3),hash(c+5.9))-.5)*.6;float d=length(o*vec2(1.,.72));return o*smoothstep(r,r*.35,d)*step(.8,a);}
void main(){
 vec2 q=vUv;float asp=uPx.y/uPx.x;
 for(int i=0;i<4;i++){vec4 s=uShock[i];if(s.w<=0.)continue;vec2 d=(q-s.xy)*vec2(asp,1.);float l=length(d),k=exp(-pow((l-s.z)/(.018+s.z*.16),2.));q-=d/max(l,.001)*k*s.w/vec2(asp,1.);}
 for(int i=0;i<2;i++){vec4 s=uHeat[i];if(s.w<=0.)continue;vec2 d=(q-s.xy)*vec2(asp,1.)/s.z;float k=exp(-dot(d,d)*vec2(1.6,1.6).x);q+=(vec2(nz(q*260./(s.z*8.)+vec2(0.,uTime*9.)),nz(q*230./(s.z*8.)-vec2(uTime*7.,3.)))-.5)*k*s.w;}
 if(uWet>.01)q+=(drops(q,uTime)+drops(q*1.7+.3,uTime*1.4)*.6)*uWet*.13;
 vec2 e=q-.5;float r2=dot(e,e);
 float ca=(.0012+uFx.x*.007+uFx.z*.0022)*r2*4.;
 vec3 c=vec3(texture2D(uMap,q-e*ca).r,texture2D(uMap,q).g,texture2D(uMap,q+e*ca).b);
 vec3 b=texture2D(uBloom,q).rgb;
 c=mix(c,b,.055+.05*uNight);
 // the lens answers a sun in view
 float open=0.;if(uAt.z>0.)for(int i=0;i<9;i++){vec2 o=uAt.xy+vec2(float(i%3)-1.,float(i/3)-1.)*vec2(.004/asp,.004);if(all(greaterThan(o,vec2(0.)))&&all(lessThan(o,vec2(1.))))open+=step(.99999,textureLod(uDepthTex,o,0.).r)/9.;}
 if(open>0.){vec2 s=uAt.xy;vec3 f=vec3(0.);vec2 k=.5-s;
  for(int i=0;i<4;i++){float t=.55+float(i)*.47;vec2 o=(q-(s+k*t*1.6))*vec2(asp,1.);float R=.018+.026*float((i*7)%4);f+=smoothstep(R,R*.72,length(o))*vec3(.35+.2*float(i%3),.42,.3+.25*float(i%2))*.0045;}
  float hz=exp(-abs(q.y-s.y)*150.)*exp(-abs(q.x-s.x)*2.6);f+=vec3(.5,.7,1.)*hz*.022;c+=f*uAt.z*open*uSunLight*.45;}
 float ev=texture2D(uEyeTex,vec2(.5)).r;
 c*=uExposure*exp2(clamp(-2.05-ev,-1.6,1.4)*.55);
 c*=mix(1.,smoothstep(.95,.12,r2*(1.35+uFx.w*.9)),.5);
 c*=uGrade;
 c=agx(c);
 // contrast and colour
 float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.34-.5*uFx.w);c=clamp(c,0.,1.);c=pow(c,vec3(1.21));c=mix(c,c*c*(3.-2.*c),.45);
 c=clamp(agxEnd(c),0.,1.);
 c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));
 // blood in the eyes
 float edge=smoothstep(.12,.62,r2+(nz(q*7.+uTime*.2)-.5)*.1);c=mix(c,c*vec3(.95,.16,.1)+vec3(.12,0.,0.),edge*clamp(uFx.x*1.1+uFx.y*(.45+.25*sin(uTime*7.)),0.,.9));
 c+=(hash(gl_FragCoord.xy+fract(uTime)*61.)-.5)*.022;
 gl_FragColor=vec4(c,1.);}`,
    {
      uDepthTex: { value: depth }, uMap: { value: null }, uBloom: { value: up[0].texture }, uEyeTex: { value: null }, uFx: { value: new T.Vector4() }, uFx2: { value: new T.Vector4() }, uGrade: { value: new T.Vector3(1, 1, 1) },
      uAt: { value: new T.Vector3() }, uPx: px, uExposure: { value: 1 }, uNight: { value: 0 },
      uShock: { value: Array.from({ length: 4 }, () => new T.Vector4(0, 0, 0, 0)) }, uHeat: { value: Array.from({ length: 2 }, () => new T.Vector4(0, 0, 0, 0)) },
    },
  )
  const was = new T.Matrix4(),
    vp = new T.Matrix4(),
    v = new T.Vector3()
  let first = true
  function size(W: number, H: number, samples: number) {
    if (W === w && H === h && scene.samples === samples) return
    w = W
    h = H
    if (scene.samples !== samples) {
      scene.samples = samples
      scene.dispose()
    }
    scene.setSize(w, h)
    lit.setSize(w, h)
    blurT.setSize(w, h)
    for (const t of [ao, ao2]) t.setSize(w >> 1, h >> 1)
    for (const t of [rays, rays2]) t.setSize(w >> 2, h >> 2)
    chain.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))
    up.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))
    px.value.set(1 / w, 1 / h)
    first = true
  }
  function finish(
    c: T.PerspectiveCamera,
    o: { ao: boolean; rays: number; blur: number; keep: number; exposure: number; grade: number[]; night: number; dt: number; look: Look; target?: T.WebGLRenderTarget | null },
    fx?: (target: T.WebGLRenderTarget) => void,
  ) {
    const t = Math.tan((c.fov * Math.PI) / 360)
    cam.value.set(c.near, c.far, t * c.aspect, t)
    invView.value.copy(c.matrixWorld)
    if (o.ao) {
      draw(r, aoMat, ao)
      aoBlur.uniforms.uMap.value = ao.texture
      aoBlur.uniforms.uDir.value.set(2 / w, 0)
      draw(r, aoBlur, ao2)
      aoBlur.uniforms.uMap.value = ao2.texture
      aoBlur.uniforms.uDir.value.set(0, 2 / h)
      draw(r, aoBlur, ao)
    }
    v.copy(G.uSun.value).multiplyScalar(1000).add(c.position).project(c)
    const facing = G.uSun.value.dot(c.getWorldDirection(new T.Vector3())),
      out = Math.max(Math.abs(v.x), Math.abs(v.y)),
      strength = facing > 0.05 ? Math.min(1, Math.max(0, 1.7 - out)) * o.rays : 0
    sunAt.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, 0)
    if (strength > 0) {
      mask.uniforms.uMap.value = scene.texture
      draw(r, mask, rays2)
      smear.uniforms.uMap.value = rays2.texture
      smear.uniforms.uLen.value = 0.32
      draw(r, smear, rays)
      smear.uniforms.uMap.value = rays.texture
      smear.uniforms.uLen.value = 0.75
      draw(r, smear, rays2)
      join.uniforms.uRays.value = rays2.texture
    }
    join.uniforms.uMap.value = scene.texture
    join.uniforms.uAoOn.value = o.ao ? 1 : 0
    join.uniforms.uRayOn.value = strength * 0.13
    draw(r, join, lit)
    fx?.(lit)
    let pic = lit
    vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
    if (o.blur > 0 && !first) {
      motion.uniforms.uMap.value = lit.texture
      motion.uniforms.uWas.value.copy(was)
      motion.uniforms.uAmount.value = o.blur
      motion.uniforms.uKeep.value = o.keep
      draw(r, motion, blurT)
      pic = blurT
    }
    was.copy(vp)
    let from = pic.texture,
      fw = w,
      fh = h
    chain.forEach((t2, i) => {
      down.uniforms.uMap.value = from
      down.uniforms.uPx.value.set(1 / fw, 1 / fh)
      down.uniforms.uFirst.value = i ? 0 : 1
      draw(r, down, t2)
      from = t2.texture
      fw = t2.width
      fh = t2.height
    })
    for (let i = 4; i >= 0; i--) {
      const low = i === 4 ? chain[5] : up[i + 1]
      rise.uniforms.uMap.value = chain[i].texture
      rise.uniforms.uLow.value = low.texture
      rise.uniforms.uPx.value.set(1 / low.width, 1 / low.height)
      rise.uniforms.uMix.value = 0.62
      draw(r, rise, up[i])
    }
    meter.uniforms.uMap.value = chain[4].texture
    meter.uniforms.uWas.value = eyeA.texture
    meter.uniforms.uRate.value = first ? 1 : 1 - Math.exp(-o.dt * 1.6)
    draw(r, meter, eyeB)
    ;[eyeA, eyeB] = [eyeB, eyeA]
    first = false
    const e = end.uniforms
    e.uMap.value = pic.texture
    e.uEyeTex.value = eyeA.texture
    e.uExposure.value = o.exposure
    e.uGrade.value.fromArray(o.grade)
    e.uNight.value = o.night
    e.uFx.value.set(o.look.hit, o.look.low, o.look.speed, o.look.slow)
    e.uAt.value.set(sunAt.value.x, sunAt.value.y, strength * (1 - o.night))
    draw(r, end, o.target ?? null)
  }
  return {
    scene, depth, size, finish, D, px,
    all: () => ({ scene, lit, blurT, rays, rays2, c0: chain[0], c5: chain[5], u0: up[0], u4: up[4], eyeA, eyeB }),
    end,
    shock: end.uniforms.uShock.value as T.Vector4[],
    heat: end.uniforms.uHeat.value as T.Vector4[],
    cut() {
      first = true
    },
  }
}
