import * as T from 'three'
import { G, draw, dress, noiseGlsl, pass } from './air'
import type { surfaces } from './surface'
export type Field = { h: Float32Array; n: number; half: number; cx?: number; cz?: number }
// Mountains throw their shadow over kilometres. Every point stores the height below which it is dark,
// found by doubling the distance looked at with each step.
export function shader(r: T.WebGLRenderer, height: T.Texture, half: number, cx = 0, cz = 0) {
  const size = 1024,
    make = () =>
      new T.WebGLRenderTarget(size, size, { type: T.FloatType, format: T.RedFormat, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter })
  let a = make(),
    b = make()
  const u = { uFrom: { value: height }, uStep: { value: new T.Vector3() } }
  const m = pass(
    'uniform sampler2D uFrom;uniform vec3 uStep;void main(){vec2 q=vUv+uStep.xy;float h=textureLod(uFrom,vUv,0.).r;if(uStep.z>0.&&all(greaterThan(q,vec2(0.)))&&all(lessThan(q,vec2(1.))))h=max(h,textureLod(uFrom,q,0.).r-uStep.z);gl_FragColor=vec4(h);}',
    u,
  )
  return () => {
    const s = G.uSun.value,
      flat = Math.hypot(s.x, s.z)
    u.uFrom.value = height
    u.uStep.value.set(0, 0, 0)
    draw(r, m, a)
    for (let i = 0, d = 9; i < 10; i++, d *= 2) {
      u.uFrom.value = a.texture
      u.uStep.value.set((s.x / flat) * (d / (2 * half)), (s.z / flat) * (d / (2 * half)), (d * s.y) / flat)
      draw(r, m, b)
      ;[a, b] = [b, a]
    }
    G.uShade.value = a.texture
    G.uShadeBox.value.set(cx - half, cz - half, 1 / (2 * half), 1)
  }
}
export function heightMap(f: Field) {
  const t = new T.DataTexture(f.h, f.n, f.n, T.RedFormat, T.FloatType)
  t.minFilter = t.magFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}
// Normal in two channels, how enclosed a place is, and how sharply it bends
export function shapeMap(r: T.WebGLRenderer, height: T.Texture, f: Field) {
  const t = new T.WebGLRenderTarget(2048, 2048, {
    depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: 8,
    wrapS: T.MirroredRepeatWrapping, wrapT: T.MirroredRepeatWrapping,
  })
  const m = pass(
    `uniform sampler2D uH;const float C=${((2 * f.half) / 2048).toFixed(4)};float H(vec2 o){return textureLod(uH,vUv+o/2048.,0.).r;}
void main(){float h=H(vec2(0.));vec2 g=vec2(H(vec2(-1.,0.))-H(vec2(1.,0.)),H(vec2(0.,-1.))-H(vec2(0.,1.)));
 vec3 n=normalize(vec3(g.x,2.*C,g.y));float o=0.,b=0.;
 for(int i=0;i<12;i++){float a=float(i)*.5235988;vec2 d=vec2(cos(a),sin(a));float top=0.;for(int j=1;j<7;j++){float s=float(j*j)*1.3+1.;top=max(top,(H(d*s)-h)/(s*C));}o+=1.-top/sqrt(1.+top*top);b+=H(d*5.)-h;}
 gl_FragColor=vec4(n.xz*.5+.5,o/12.,clamp(.5+b/12.*.035,0.,1.));}`,
    { uH: { value: height } },
  )
  draw(r, m, t)
  m.dispose()
  return t.texture
}
// What the ground is made of. Shared by the fjord and the practice lake.
const layers = noiseGlsl + `
uniform highp sampler2DArray uColor,uShape;uniform sampler2D uPaint,uForm;uniform vec4 uRange;uniform vec4 uPaintBox;
vec4 gC,gS;vec3 gN;float gAo;
void put(int l,vec2 uv,vec2 wide,float far,float w,inout vec4 C,inout vec4 S,inout float sum){
 // the same texture twice, turned and at another size: neither pattern can be made out
 vec4 a=texture(uColor,vec3(uv,float(l))),b=texture(uColor,vec3(wide,float(l)));float k=.42+.34*far;vec4 c=vec4(mix(a.rgb*a.rgb,b.rgb*b.rgb,k),mix(a.a,b.a,k));
 w*=.25+c.a;w=w*w;C+=c*w;S+=mix(texture(uShape,vec3(uv,float(l))),texture(uShape,vec3(wide,float(l))),k)*w;sum+=w;}
void soil(vec3 p,vec3 n,float far,vec4 paint){
 float a=vn(vec3(p.xz*.0061,.5),vec3(4096.)),b=vn(vec3(p.xz*.037,3.5),vec3(4096.)),c=vn(vec3(p.xz*.19,7.5),vec3(4096.)),mixd=(a-.5)*.9+(b-.5)*.55+(c-.5)*.3;
 float s=1.-n.y,y=p.y;
 float high=smoothstep(uRange.x,uRange.y,y+mixd*90.);
 float rock=smoothstep(.26,.42,s+mixd*.18+high*.1);
 // snow lies on the gentle faces, reaches down the gullies, and thins on the steep head walls
 float crest=smoothstep(uRange.y+110.,uRange.y+270.,y+mixd*150.+b*55.);
 float lie=1.-smoothstep(.40,.66,s+mixd*.14);
 float snow=smoothstep(uRange.y-55.,uRange.y+130.,y+mixd*240.+b*95.)*(lie+(1.-lie)*crest*.42)*(.7+.3*smoothstep(.26,.74,b));
 float sand=(1.-smoothstep(1.2,3.4,y+mixd*2.2))*(1.-rock*.6);
 float scree=smoothstep(.16,.26,s+mixd*.1)*smoothstep(uRange.x*.55,uRange.x*1.1,y+mixd*120.)*(1.-rock);
 // a ragged, thinner tree line instead of a hard cut
 float wood=clamp(paint.b*(1.22+(b-.5)*.3)+(c-.5)*.18-.1,0.,1.)*(1.-rock);
 float open=1.-max(max(rock,scree),max(sand,wood));
 float dirt=clamp(paint.r*1.4-.2+(c-.5)*.5,0.,1.),pad=paint.g;
 // two sizes of every texture, so that no pattern repeats
 vec2 q=p.xz,q2=mat2(.8,.6,-.6,.8)*p.xz;
 vec4 C=vec4(0.),S=vec4(0.);float sum=1e-4;
 float near=1.-far;
 if(open>.01)put(0,q/7.,q2/47.,far,open,C,S,sum);
 if(wood>.01)put(1,q/6.,q2/41.,far,wood,C,S,sum);
 if(scree>.01)put(3,q/11.,q2/53.,far,scree,C,S,sum);
 if(sand>.01)put(5,q/8.,q2/45.,far,sand,C,S,sum);
 if(max(dirt,pad)>.01){float k=max(dirt,pad);C*=1.-k*.96;S*=1.-k*.96;sum*=1.-k*.96;put(5,q/9.,q2/57.,far,k*1.4,C,S,sum);C.rgb*=mix(vec3(1.),vec3(.62,.62,.64)*(.75+.5*b),pad*k);}
 vec3 N=vec3((S.xy/sum*2.-1.),0.);vec3 nn=normalize(n+vec3(N.x,0.,N.y)*(1.-.42*far)*(1.-rock));
 vec4 A=C/sum,Q=S/sum;
 if(rock>.01){
  // steep faces are covered from the side they look at
  vec3 w=pow(abs(n),vec3(5.));w/=w.x+w.y+w.z;vec4 R=vec4(0.),U=vec4(0.);vec3 bump=vec3(0.);
  for(int k=0;k<2;k++){float z=k==0?1./17.:1./83.;float g=k==0?mix(.62,.32,far):mix(.38,.8,far);
   vec4 cx=texture(uColor,vec3(p.zy*z,2.)),cz=texture(uColor,vec3(p.xy*z,2.)),sx=texture(uShape,vec3(p.zy*z,2.)),sz=texture(uShape,vec3(p.xy*z,2.));
   vec4 cy=texture(uColor,vec3(p.xz*z,2.)),sy=texture(uShape,vec3(p.xz*z,2.));
   R+=g*(vec4(cx.rgb*cx.rgb,cx.a)*w.x+vec4(cz.rgb*cz.rgb,cz.a)*w.z+vec4(cy.rgb*cy.rgb,cy.a)*w.y);U+=g*(sx*w.x+sz*w.z+sy*w.y);
   bump+=g*(vec3(0.,sx.y*2.-1.,sx.x*2.-1.)*w.x+vec3(sz.x*2.-1.,sz.y*2.-1.,0.)*w.z+vec3(sy.x*2.-1.,0.,sy.y*2.-1.)*w.y);}
  // bands of darker and lighter stone, streaks where water runs down, thin pale seams
  float band=vn(vec3(y*.045+mixd*1.4,a*3.,1.5),vec3(4096.)),streak=vn(vec3((p.x+p.z)*.13,y*.012,5.5),vec3(4096.)),fine=vn(vec3(y*.23+mixd*2.1,a*3.7,4.2),vec3(4096.));
  R.rgb*=mix(vec3(.58,.61,.66),vec3(1.22,1.15,1.05),band)*(.52+.70*streak)*(.66+.70*fine);
  R.rgb=mix(R.rgb,vec3(.085,.075,.03),smoothstep(.5,.75,b)*smoothstep(.55,.25,s)*(1.-smoothstep(uRange.x*.8,uRange.x*1.4,y))*.58);
  float k=smoothstep(.25,.75,rock+(R.a-A.a)*.45);
  A=mix(A,R,k);Q=mix(Q,U,k);nn=normalize(mix(nn,normalize(n+bump*1.7),k));
 }
 // from afar a forest is a dark rough cloth
 A.rgb=mix(A.rgb,vec3(.024,.038,.017)*(.7+.9*c),wood*smoothstep(.35,.95,far)*.85);
 A.rgb*=mix(1.,.62,wood);
 // alpine grass goes tawny and thin above the tree line
 A.rgb=mix(A.rgb,vec3(dot(A.rgb,vec3(.32,.5,.18)))*vec3(.92,.76,.5),high*open*.65);
 if(snow>.005){vec4 c4=texture(uColor,vec3(q/21.,4.)),s4=texture(uShape,vec3(q/21.,4.));float k=smoothstep(.2,.7,snow+(.5-A.a)*.5);A.rgb=mix(A.rgb,c4.rgb*c4.rgb*(.84+.3*s4.a),k);Q=mix(Q,s4,k);nn=normalize(mix(nn,normalize(n+vec3(s4.x-.5,0.,s4.y-.5)*.6),k));}
 A.rgb*=.78+.46*a;
 // wet stones at the water's edge
 float wet=1.-smoothstep(.1,1.5,y+mixd);A.rgb*=1.-.55*wet;Q.z=mix(Q.z,.25,wet*.8);
 gC=A;gS=Q;gN=nn;
}
`
export function soilMaterial(
  tex: ReturnType<typeof surfaces>,
  u: { form: T.Texture; paint: T.Texture; range: [number, number]; half: number; height?: T.Texture; n?: number; cx?: number; cz?: number },
) {
  const cx = u.cx ?? 0,
    cz = u.cz ?? 0
  const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 0 })
  const uniforms = {
    uColor: { value: tex.color },
    uShape: { value: tex.shape },
    uForm: { value: u.form },
    uPaint: { value: u.paint },
    uRange: { value: new T.Vector4(u.range[0], u.range[1], 0, 0) },
    uPaintBox: { value: new T.Vector4(cx - u.half, cz - u.half, 1 / (2 * u.half), 0) },
    uH: { value: u.height ?? null },
    uEye: G.uEye,
  }
  const lod = !!u.height
  const head = lod
    ? `attribute vec4 aPatch;uniform highp sampler2D uH;uniform vec3 uEye;varying vec3 vSoil;varying vec3 vUp;
float hAt(vec2 w){vec2 g=(w-vec2(${cx.toFixed(1)},${cz.toFixed(1)})+${u.half.toFixed(1)})/${((2 * u.half) / (u.n! - 1)).toFixed(4)};float n=${(u.n! - 1).toFixed(1)};g=abs(mod(g+n,2.*n)-n);vec2 i=min(floor(g),n-1.),f=g-i;ivec2 k=ivec2(i);
 float b=texelFetch(uH,k+ivec2(1,0),0).r,c=texelFetch(uH,k+ivec2(0,1),0).r;
 return f.x+f.y<1.?texelFetch(uH,k,0).r*(1.-f.x-f.y)+b*f.x+c*f.y:texelFetch(uH,k+ivec2(1),0).r*(f.x+f.y-1.)+b*(1.-f.y)+c*(1.-f.x);}
`
    : 'varying vec3 vSoil;varying vec3 vUp;\n'
  dress(
    m,
    ['soil', lod, u.half, cx, cz].join(' '),
    uniforms,
    [
      ['#include <common>', '#include <common>\n' + head],
      [
        '#include <begin_vertex>',
        lod
          ? `vec2 sw=aPatch.xy+position.xz*aPatch.z;
 float sd=length(vec3(sw.x-uEye.x,(uEye.y)*.6,sw.y-uEye.z)),sk=clamp((sd/aPatch.w-.72)/.26,0.,1.);
 sw-=fract(position.xz*16.)/16.*aPatch.z*sk;
 vec3 transformed=vec3(sw.x,hAt(sw),sw.y);vSoil=transformed;vUp=vec3(0.,1.,0.);`
          : 'vec3 transformed=position;vSoil=(modelMatrix*vec4(position,1.)).xyz;vUp=normal;',
      ],
    ],
    [
      ['#include <common>', '#include <common>\nvarying vec3 vSoil;varying vec3 vUp;\n' + layers],
      [
        '#include <map_fragment>',
        `vec2 sq=(vSoil.xz-uPaintBox.xy)*uPaintBox.z;vec4 form=texture2D(uForm,sq),paint=texture2D(uPaint,sq);
 vec3 up=${lod ? 'vec3(form.x*2.-1.,0.,form.y*2.-1.);up.y=sqrt(max(.02,1.-dot(up.xz,up.xz)))' : 'normalize(vUp)'};
 float sfar=smoothstep(140.,1500.,length(vViewPosition));soil(vSoil,normalize(up),sfar,paint);gAo=mix(1.,gS.w,.75-.45*sfar)*(.42+.58*form.z);
 diffuseColor.rgb=gC.rgb*(.86+.28*form.w);`,
      ],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor=mix(gS.z,.32,uWet*.6);'],
      ['#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);'],
      ['#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=gAo;reflectedLight.indirectSpecular*=gAo*gAo;reflectedLight.directDiffuse*=mix(1.,gAo,.35);'],
    ],
    (s) => {
      s.fragmentShader = 'uniform float uWet;\n' + s.fragmentShader
    },
  )
  return m
}
// The land as patches whose detail falls with distance and melts from one size to the next.
export function createGround(f: Field, m: T.Material) {
  const S = 32,
    cell = (2 * f.half) / (f.n - 1),
    size0 = S * cell,
    levels = 7
  const base = new T.PlaneGeometry(1, 1, S, S).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5)
  // the same diagonal as height(): from the corner with x to the corner with z
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', base.attributes.position)
  g.setAttribute('normal', base.attributes.normal)
  g.setAttribute('uv', base.attributes.uv)
  const idx: number[] = []
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const a = j * (S + 1) + i
      idx.push(a, a + S + 1, a + 1, a + S + 1, a + S + 2, a + 1)
    }
  g.setIndex(idx)
  const MAX = 1400,
    data = new T.InstancedBufferAttribute(new Float32Array(MAX * 4), 4)
  data.setUsage(T.DynamicDrawUsage)
  g.setAttribute('aPatch', data)
  const mesh = new T.Mesh(g, m)
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  mesh.castShadow = false
  // lowest and highest point of every block of 192 m
  const B = (f.n - 1) / S,
    top = new Float32Array(B * B)
  for (let j = 0; j < B; j++)
    for (let i = 0; i < B; i++) {
      let hi = -1e9
      for (let v = 0; v <= S; v += 2) for (let w = 0; w <= S; w += 2) hi = Math.max(hi, f.h[(j * S + v) * f.n + i * S + w])
      top[j * B + i] = hi
    }
  const fwd = new T.Vector3()
  let count = 0
  function update(cam: T.PerspectiveCamera, reach: number) {
    const e = G.uEye.value
    cam.getWorldDirection(fwd)
    const flat = Math.hypot(fwd.x, fwd.z),
      half = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * Math.max(1, cam.aspect)) + 0.12,
      // looking steeply down, everything around may be in view
      wide = Math.abs(fwd.y) > 0.62 || flat < 0.3 ? -2 : Math.cos(Math.min(3, half + Math.abs(fwd.y) * 0.8)),
      fx = fwd.x / (flat || 1),
      fz = fwd.z / (flat || 1),
      a = data.array as Float32Array
    count = 0
    const visit = (x: number, z: number, level: number) => {
      const s = size0 * 2 ** level,
        dx = Math.max(x - e.x, 0, e.x - x - s),
        dz = Math.max(z - e.z, 0, e.z - z - s),
        d = Math.hypot(dx, dz, e.y * 0.6)
      if (d > 26000) return
      const cx = x + s / 2 - e.x,
        cz = z + s / 2 - e.z,
        c = Math.hypot(cx, cz),
        r = s * 0.75
      if (c > r) {
        const cos = (cx * fx + cz * fz) / c
        if (cos < wide) {
          const lim = Math.acos(Math.max(-1, wide)),
            ang = Math.acos(Math.max(-1, Math.min(1, cos)))
          if (ang - lim > Math.asin(Math.min(1, r / c))) return
        }
      }
      if (level > 0 && d < reach * 2 ** (level - 1)) {
        const t = s / 2
        visit(x, z, level - 1)
        visit(x + t, z, level - 1)
        visit(x, z + t, level - 1)
        visit(x + t, z + t, level - 1)
      } else if (count < MAX) {
        a.set([x, z, s, reach * 2 ** level], count * 4)
        count++
      }
    }
    const big = size0 * 2 ** (levels - 1)
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) visit((f.cx ?? 0) - f.half + i * big, (f.cz ?? 0) - f.half + j * big, levels - 1)
    data.clearUpdateRanges()
    data.addUpdateRange(0, count * 4)
    data.needsUpdate = true
    g.instanceCount = count
  }
  return { mesh, update, get count() { return count } }
}
