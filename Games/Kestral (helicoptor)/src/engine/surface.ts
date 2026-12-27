import * as T from 'three'
import { draw, noiseGlsl, pass } from './air'
// Ground textures, worked out on the graphics card when the game starts.
// 0 meadow, 1 forest floor, 2 rock, 3 scree, 4 snow, 5 sand and gravel
export const LAYERS = 6
const body = noiseGlsl + `
uniform float uLayer;
float ridge(vec3 p,vec3 r,int n){float s=0.,a=.5,t=0.;for(int i=0;i<n;i++){float v=1.-abs(vn(p,r)*2.-1.);s+=a*v*v;t+=a;p=p*2.+vec3(0.,0.,9.);r*=2.;a*=.55;}return s/t;}
// broken stone: every piece is a flat face with its own tilt
vec2 facet(vec2 p,vec2 r,float seed){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;vec2 at=vec2(0.);vec3 id=vec3(0.);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y);vec3 q=h33(vec3(mod(i+o,r)+3.,seed));vec2 d=o+q.xy-f;float e=dot(d,d);if(e<a){b=a;a=e;at=d;id=h33(q*91.+seed);}else if(e<b)b=e;}
 return vec2(id.z*.55+dot(at,id.xy-.5)*1.25,sqrt(b)-sqrt(a));}
float tall(vec2 u){
 int l=int(uLayer+.5);vec3 p=vec3(u,.5);
 if(l==0){float g=fb(p*vec3(96.,40.,1.),vec3(96.,40.,64.),3)*.35+fb(p*vec3(40.,96.,1.)+3.,vec3(40.,96.,64.),3)*.35;float t=1.-cells(p*vec3(18.,18.,1.),vec3(18.,18.,8.)).x;return g+t*.34+fb(p*5.,vec3(5.),3)*.2;}
 if(l==1){float t=1.-cells(p*vec3(34.,34.,1.),vec3(34.,34.,8.)).x;return ridge(p*vec3(60.,22.,1.),vec3(60.,22.,64.),3)*.35+t*.25+fb(p*7.,vec3(7.),5)*.6;}
 if(l==2){vec2 w=vec2(fb(p*6.,vec3(6.),3),fb(p*6.+5.,vec3(6.),3))-.5;
  vec2 A=facet((u+w*.05)*vec2(4.,6.),vec2(4.,6.),1.),B=facet((u+w*.03)*vec2(11.,17.),vec2(11.,17.),2.),C=facet(u*vec2(31.,45.),vec2(31.,45.),3.);
  float big=fb(p*3.,vec3(3.),4);
  return .16+big*.3+A.x*.42+B.x*.24+C.x*.09-(1.-smoothstep(0.,.07,A.y))*.12-(1.-smoothstep(0.,.08,B.y))*.05+fb(p*60.,vec3(60.),2)*.05;}
 if(l==3){vec3 a=cells(p*vec3(9.,9.,1.),vec3(9.,9.,8.)),b=cells(p*vec3(23.,23.,1.)+.5,vec3(23.,23.,8.)),c=cells(p*vec3(52.,52.,1.),vec3(52.,52.,8.));
  return max(max((1.-a.x)*(.55+.5*a.z)*step(.45,a.z),(1.-b.x)*.72*(.6+.4*b.z)),(1.-c.x)*.5)+fb(p*60.,vec3(60.),2)*.08;}
 if(l==4)return fb(p*vec3(6.,14.,1.),vec3(6.,14.,64.),5)*.7+fb(p*70.,vec3(70.),2)*.12;
 vec3 a=cells(p*vec3(44.,44.,1.),vec3(44.,44.,8.));return (1.-a.x)*.3*step(.4,a.z)+fb(p*9.,vec3(9.),6)*.7;
}
vec3 tint(vec2 u,float h){
 int l=int(uLayer+.5);vec3 p=vec3(u,.5);float a=fb(p*6.+2.,vec3(6.),4),b=fb(p*17.+4.,vec3(17.),4),f=fb(p*90.,vec3(90.),2);
 if(l==0)return mix(mix(vec3(.052,.078,.02),vec3(.16,.165,.055),smoothstep(.35,.75,a+f*.2-.1)),vec3(.2,.165,.085),smoothstep(.55,.8,b)*.6)*(.45+.95*smoothstep(.2,.95,h));
 if(l==1)return mix(mix(vec3(.055,.04,.024),vec3(.115,.08,.045),f),vec3(.045,.066,.018),smoothstep(.42,.66,a))*(.5+.8*h);
 if(l==2)return mix(mix(vec3(.10,.105,.112),vec3(.245,.235,.225),smoothstep(.3,.75,a)),vec3(.18,.155,.10),smoothstep(.58,.8,b)*.6)*(.5+.66*smoothstep(.2,.95,h));
 if(l==3)return mix(vec3(.13,.125,.12),vec3(.25,.235,.215),cells(p*vec3(23.,23.,1.)+.5,vec3(23.,23.,8.)).z)*(.3+1.*smoothstep(.05,.8,h));
 if(l==4)return vec3(.78,.82,.87)*(.93+.1*h);
 return mix(vec3(.15,.125,.092),vec3(.26,.225,.17),a)*(.7+.45*h);
}`
export function surfaces(r: T.WebGLRenderer, size = 1024) {
  const make = (space: T.ColorSpace) => {
    const t = new T.WebGLArrayRenderTarget(size, size, LAYERS, {
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
      magFilter: T.LinearFilter,
      wrapS: T.RepeatWrapping,
      wrapT: T.RepeatWrapping,
      anisotropy: 8,
    })
    t.texture.colorSpace = space
    return t
  }
  const color = make(T.NoColorSpace),
    shape = make(T.NoColorSpace),
    layer = { value: 0 }
  const a = pass(body + 'void main(){float h=tall(vUv);gl_FragColor=vec4(sqrt(tint(vUv,h)),clamp(h,0.,1.));}', { uLayer: layer }),
    b = pass(
      body + `void main(){float e=1./${size}.,h=tall(vUv),k=int(uLayer+.5)==2?8.:int(uLayer+.5)==4?3.:6.;
 vec2 d=vec2(tall(vUv-vec2(e,0.))-tall(vUv+vec2(e,0.)),tall(vUv-vec2(0.,e))-tall(vUv+vec2(0.,e)))*k*${(size / 1024).toFixed(2)};
 vec3 n=normalize(vec3(d*2.,1.));int l=int(uLayer+.5);float rough=l==2?.82-.2*h:l==4?.55+.3*h:l==3?.88:.96;
 gl_FragColor=vec4(n.xy*.5+.5,rough,clamp(.35+h*1.1,0.,1.));}`,
      { uLayer: layer },
    )
  for (let i = 0; i < LAYERS; i++) {
    layer.value = i
    draw(r, a, color as unknown as T.WebGLRenderTarget, i)
    draw(r, b, shape as unknown as T.WebGLRenderTarget, i)
  }
  a.dispose()
  b.dispose()
  return { color: color.texture, shape: shape.texture }
}
