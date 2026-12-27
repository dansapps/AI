import * as T from 'three'
import { G, half } from './air'
import { domeGlsl } from './sky'
// The fjord: waves that mirror the mountains, shallows that show the ground, foam along the shore.
const waveGlsl = `
vec2 wh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.xx+p.yx)*p.xy);}
vec3 wn(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.),du=30.*f*f*(f*(f-2.)+1.);
 float a=wh(i).x,b=wh(i+vec2(1.,0.)).x,c=wh(i+vec2(0.,1.)).x,d=wh(i+1.).x;
 return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y,du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx));}
`
export function createWater(r: T.WebGLRenderer, scene: T.Scene, dome: Record<string, T.IUniform>) {
  let mirror = half(960, 540, { depthBuffer: true })
  const u = {
    uMirror: { value: mirror.texture as T.Texture | null },
    uMirrorOn: { value: 0 },
    uMirrorMat: { value: new T.Matrix4() },
    uDepth: { value: null as T.Texture | null },
    uDepthBox: { value: new T.Vector4(0, 0, 1, 0) },
    uLevel: { value: 0 },
    uMask: { value: null as T.Texture | null },
    uMode: { value: 0 },
    uRough: { value: 1 },
    // rings where something hit the water: x, z, age, size
    uRings: { value: Array.from({ length: 8 }, () => new T.Vector4(0, 0, 99, 0)) },
  }
  const m = new T.ShaderMaterial({
    uniforms: Object.assign({}, G, dome, u),
    vertexShader:
      'varying vec3 vP;varying vec4 vM;uniform mat4 uMirrorMat;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vM=uMirrorMat*w;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:
      domeGlsl +
      waveGlsl +
      `
uniform sampler2D uMirror,uDepth,uMask;uniform vec4 uDepthBox,uWash;uniform float uMirrorOn,uTime,uLevel,uRough,uWet;uniform int uMode;uniform vec4 uRings[8];varying vec3 vP;varying vec4 vM;
vec2 slope(vec2 p,float d,out float rough){
 vec2 s=vec2(0.);float t=uTime;rough=0.;
 // each size of wave fades into roughness once it is smaller than a pixel
 vec2 q=p;float f=.018,a=1.0,sp=.6;
 for(int i=0;i<8;i++){
  float px=d*.0011*f*3.2,k=1.-smoothstep(.25,.9,px);
  vec3 n=wn(q*f+vec2(t*sp*f*2.2,-t*sp*f*1.4));vec3 o=wn(mat2(.6,-.8,.8,.6)*q*f*1.27-vec2(t*sp*f*1.7,t*sp*f)+7.);
  vec2 g=(n.yz+mat2(.6,.8,-.8,.6)*o.yz)*f*a;s+=g*k;rough+=(1.-k)*f*f*a*a*.55;
  q=mat2(.8,.6,-.6,.8)*q;f*=1.93;a*=.6;sp*=1.32;
 }
 return s*uRough;
}
void main(){
 vec3 v=vP-cameraPosition;float dist=length(v);vec3 d=v/dist;vec2 p=vP.xz;
 float deep=30.;
 if(uMode==0)deep=uLevel-textureLod(uDepth,(p-uDepthBox.xy)*uDepthBox.z,0.).r;
 else{vec2 q=(p-uDepthBox.xy)*uDepthBox.z;if(any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.))))discard;float w=texture2D(uMask,q).r;if(w<.4)discard;deep=mix(.1,14.,smoothstep(.4,1.,w));}
 if(deep<-.6)discard;
 float rough;vec2 s=slope(p,dist,rough);
 // the air under the rotor presses rings into the water
 vec2 rel=p-uWash.xz;float ring=length(rel),blast=uWash.w*exp(-.0016*ring*ring);
 float rip=cos(ring*2.4-uTime*21.)*uWash.w*smoothstep(3.,8.,ring)*exp(-.03*max(0.,ring-9.));
 s+=rel/max(ring,.5)*rip*.24+(vec2(wh(floor(p*3.)+floor(uTime*30.))-.5))*blast*.5;
 float foam=0.;
 for(int i=0;i<8;i++){vec4 g=uRings[i];if(g.z>6.)continue;vec2 q=p-g.xy;float l=length(q),R=g.z*7.+g.w*.4,w=exp(-pow((l-R)/(1.2+g.z),2.))*exp(-g.z*.8)*g.w*.12;s+=q/max(l,.4)*w*sin((l-R)*2.5);foam+=exp(-pow(l/(g.w*.6+g.z*1.5),2.))*exp(-g.z*.9)*1.2;}
 vec3 n=normalize(vec3(-s.x,1.,-s.y));
 float nv=max(dot(n,-d),.02),fres=.02+.98*pow(1.-nv,5.)*mix(1.,.62,min(1.,sqrt(rough)*2.2));
 vec3 ref=reflect(d,n);ref.y=abs(ref.y)+.004;
 vec3 sky=dome(normalize(ref),false),mir=sky;
 if(uMirrorOn>.5){vec2 q=vM.xy/vM.w+n.xz*vec2(.55,.9)*(.025+.12/(1.+dist*.02));vec4 t=texture2D(uMirror,clamp(q,.002,.998));mir=mix(sky,t.rgb,t.a);}
 float reach=sunReach(vP);
 // the glitter of the sun: a lobe as wide as the waves too small to see
 vec3 h=normalize(uSun-d);float a2=clamp(.0009+rough*1.5+.0004*uRough,.0004,.09),nh=max(dot(n,h),0.),q2=nh*nh*(a2-1.)+1.;
 float spec=a2/(3.14159*q2*q2)*.25/max(.12,nv)*(.02+.98*pow(1.-max(dot(h,-d),0.),5.));
 vec3 glint=uSunLight*reach*min(spec,60.)*max(uSun.y+.12,0.)*1.8;
 // colour of the water itself
 vec3 amb=skyLight(vec3(0.,1.,0.))+uCloudAir*.6,down=amb*2.2+uSunLight*reach*max(uSun.y,.05)*.9;
 vec3 body=down*mix(vec3(.018,.05,.055),vec3(.0022,.0088,.0125),1.-exp(-max(deep,0.)*.24));
 float crest=wn(p*.55+uTime*.3).x*wn(p*1.7-uTime*.5).x;
 float shore=(1.-smoothstep(.0,1.5,deep+sin(uTime*.9+p.x*.09+p.y*.07)*.28))*smoothstep(.18,.42,crest);
 foam=clamp(foam*smoothstep(.1,.4,crest)+shore*.8+blast*smoothstep(.2,.45,crest)*1.3+max(0.,rip)*.35,0.,1.);
 vec3 c=mix(body,mir,fres)+glint;
 c=mix(c,down*.24,foam*.85);
 float alpha=clamp(smoothstep(-.15,1.1,deep)*.72+fres+smoothstep(.6,3.6,deep)+foam,0.,1.)*smoothstep(-.35,.05,deep);
 gl_FragColor=vec4(throughAir(c,v),alpha);
}`,
    transparent: true,
    depthWrite: true,
  })
  const plane = new T.Mesh(new T.PlaneGeometry(1, 1, 1, 1).rotateX(-Math.PI / 2), m)
  plane.scale.set(60000, 1, 60000)
  plane.renderOrder = 6
  plane.frustumCulled = false
  scene.add(plane)
  let next = 0
  const cam = new T.PerspectiveCamera(),
    clip = new T.Vector4(),
    pl = new T.Plane(),
    q = new T.Vector4(),
    inv = new T.Matrix4(),
    bias = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
  return {
    plane, u,
    ring(x: number, z: number, size: number) {
      u.uRings.value[next].set(x, z, 0, size)
      next = (next + 1) % 8
    },
    update(dt: number) {
      for (const g of u.uRings.value) g.z += dt
      plane.position.set(G.uEye.value.x, u.uLevel.value, G.uEye.value.z)
    },
    size(w: number, h: number) {
      mirror.setSize(Math.max(8, w), Math.max(8, h))
    },
    // the world upside down, from below the surface
    reflect(main: T.PerspectiveCamera, hide: T.Object3D[]) {
      const y = u.uLevel.value
      cam.copy(main, false)
      cam.matrixAutoUpdate = false
      const flip = inv.set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1)
      // mirroring twice (world and picture) keeps the faces the right way round
      cam.matrixWorld.multiplyMatrices(flip, main.matrixWorld).multiply(new T.Matrix4().makeScale(1, -1, 1))
      cam.matrixWorldInverse.copy(cam.matrixWorld).invert()
      cam.matrix.copy(cam.matrixWorld)
      cam.matrix.decompose(cam.position, cam.quaternion, cam.scale)
      cam.projectionMatrix.copy(main.projectionMatrix)
      // cut away what lies under the water
      pl.setComponents(0, 1, 0, -y + 0.4).applyMatrix4(cam.matrixWorldInverse)
      clip.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant)
      const e = cam.projectionMatrix.elements
      q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
      clip.multiplyScalar(2 / clip.dot(q))
      e[2] = clip.x
      e[6] = clip.y
      e[10] = clip.z + 1
      e[14] = clip.w
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
      u.uMirrorMat.value.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse)
      const was = hide.map((o) => o.visible)
      hide.forEach((o) => (o.visible = false))
      plane.visible = false
      const s = r.shadowMap.autoUpdate
      r.shadowMap.autoUpdate = false
      cam.matrixWorldAutoUpdate = false
      r.setRenderTarget(mirror)
      r.setClearColor(0, 0)
      r.clear()
      const hx = G.uHaze.value.x, mz = G.uHaze.value.z
      G.uHaze.value.x *= 0.15
      G.uHaze.value.z *= 0.15
      r.render(scene, cam)
      G.uHaze.value.x = hx
      G.uHaze.value.z = mz
      r.shadowMap.autoUpdate = s
      hide.forEach((o, i) => (o.visible = was[i]))
      plane.visible = true
      u.uMirror.value = mirror.texture
      u.uMirrorOn.value = 1
    },
  }
}
