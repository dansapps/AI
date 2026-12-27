import * as T from 'three'
// Uniforms every material can see, and the changes to three's shaders that use them: haze that takes
// its colour from the sky behind it, mountains that throw shadows across the whole map, and clouds
// that dim the sun.
const blank = (r: number, g = r, b = r, a = 255) => {
  const t = new T.DataTexture(new Uint8Array([r, g, b, a]), 1, 1)
  t.needsUpdate = true
  return t as T.Texture
}
export const black = blank(0),
  white = blank(255),
  clear = blank(0, 0, 0, 255)
export const G = {
  uTime: { value: 0 },
  uSun: { value: new T.Vector3(0, 1, 0) },
  uSunLight: { value: new T.Vector3(1, 1, 1) },
  uSkyMap: { value: black },
  // haze per metre, its scale height, mist per metre, the scale height of the mist
  uHaze: { value: new T.Vector4(0.00003, 900, 0, 60) },
  uShade: { value: black },
  // west and north edge, one over the width, switched on
  uShadeBox: { value: new T.Vector4(0, 0, 1, 0) },
  uCloudA: { value: clear },
  uCloudB: { value: clear },
  uCloudMove: { value: new T.Vector4() },
  // blend, height of the layer, strength of the shadow, light of a flash
  uCloudMix: { value: new T.Vector4(0, 1600, 0, 0) },
  uWet: { value: 0 },
  uWash: { value: new T.Vector4() },
  uEye: { value: new T.Vector3() },
}
export const airGlsl = `
#ifndef AIR
#define AIR
uniform sampler2D uSkyMap,uShade,uCloudA,uCloudB;
uniform vec3 uSun,uSunLight;
uniform vec4 uHaze,uShadeBox,uCloudMove,uCloudMix;
vec2 skyUv(vec3 d){float e=asin(clamp(d.y,-1.,1.))/1.5707963;return vec2(atan(d.z,d.x)/6.2831853+.5,.5+.5*sign(e)*sqrt(abs(e)));}
vec3 skyLight(vec3 d){return textureLod(uSkyMap,skyUv(d),0.).rgb;}
float airMass(float y,float dy,float d,float H){float k=dy/H;return exp(-max(y,0.)/H)*d*(abs(k)<.002?1.:(1.-exp(-clamp(k,-30.,60.)))/k);}
vec3 airThrough(vec3 v){
 float d=length(v),y=cameraPosition.y;
 return exp(-(airMass(y,v.y,d,uHaze.y)*uHaze.x*vec3(.62,1.,1.72)+airMass(y,v.y,d,uHaze.w)*uHaze.z));
}
vec3 airColor(vec3 v){vec3 d=normalize(v);d.y=max(d.y,.012)+.02;return skyLight(normalize(d))*.94+uCloudMix.w*vec3(.35,.42,.6);}
vec3 throughAir(vec3 c,vec3 v){vec3 k=airThrough(v);return c*k+airColor(v)*(1.-k);}
vec2 cloudUv(vec3 d){return d.xz/(1.+d.y)*.49+.5;}
float cloudShell(float y,float h){float b=6e5*y;return sqrt(b*b+1.2e6*h)-b;}
// What share of the sun reaches a place: past the mountains, then past the clouds.
float sunReach(vec3 p){
 float s=1.;
 if(uShadeBox.w>.5){vec2 q=(p.xz-uShadeBox.xy)*uShadeBox.z;s=smoothstep(-5.,9.,p.y+3.-textureLod(uShade,q,0.).r);}
 if(uCloudMix.z>.01){
  vec3 q=vec3(p.x-cameraPosition.x,0.,p.z-cameraPosition.z)+uSun*(uCloudMix.y-p.y)/max(uSun.y,.06);q.y=uCloudMix.y;q.xz+=uCloudMove.zw;
  s*=mix(1.,textureLod(uCloudB,cloudUv(normalize(q)),1.).a,uCloudMix.z);
 }
 return s;
}
#endif
`
let done = false
export function install() {
  if (done) return
  done = true
  const C = T.ShaderChunk as Record<string, string>
  C.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogPos;\n#endif\n'
  C.fog_vertex = '#ifdef USE_FOG\nvFogPos=mvPosition.xyz;\n#endif\n'
  C.fog_pars_fragment = '#ifdef USE_FOG\nvarying vec3 vFogPos;\n' + airGlsl + '#endif\n'
  C.fog_fragment =
    '#ifdef USE_FOG\ngl_FragColor.rgb=throughAir(gl_FragColor.rgb,vFogPos*mat3(viewMatrix));\n#endif\n'
  // The sun is dimmed before the material sees it.
  const sun = 'getSunLightInfo( sunLight, directLight );',
    dir = 'getDirectionalLightInfo( directionalLight, directLight );'
  C.lights_fragment_begin = C.lights_fragment_begin.replace(
    sun,
    sun +
      '\n#ifdef USE_FOG\ndirectLight.color*=sunReach(cameraPosition-vViewPosition*mat3(viewMatrix));\n#endif\n',
  )
  if (!C.lights_fragment_begin.includes('sunReach') || !C.lights_fragment_begin.includes(dir))
    throw Error('three.js changed its light loop')
  T.Material.prototype.onBeforeCompile = share
}
export function share(shader: { uniforms: Record<string, T.IUniform> }) {
  Object.assign(shader.uniforms, G)
}
type Shader = T.WebGLProgramParametersWithUniforms
// Adds code to a standard material. Pairs of text in three's shader and what takes its place.
export function dress(
  m: T.Material,
  key: string,
  uniforms: Record<string, T.IUniform>,
  vertex: [string, string][],
  fragment: [string, string][] = [],
  more?: (s: Shader) => void,
) {
  m.onBeforeCompile = (s) => {
    share(s)
    Object.assign(s.uniforms, uniforms)
    for (const [a, b] of vertex) {
      if (!s.vertexShader.includes(a)) throw Error(key + ': no ' + a)
      s.vertexShader = s.vertexShader.replace(a, () => b)
    }
    for (const [a, b] of fragment) {
      if (!s.fragmentShader.includes(a)) throw Error(key + ': no ' + a)
      s.fragmentShader = s.fragmentShader.replace(a, () => b)
    }
    more?.(s)
  }
  m.customProgramCacheKey = () => key
  return m
}
// Full-screen passes
const tri = new T.BufferGeometry()
tri.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1),
  stage = new T.Scene(),
  quad = new T.Mesh(tri)
quad.frustumCulled = false
stage.add(quad)
export function pass(fragment: string, uniforms: Record<string, T.IUniform> = {}, extra = {}) {
  return new T.ShaderMaterial({
    uniforms: Object.assign({}, G, uniforms),
    vertexShader: 'varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: 'precision highp sampler3D;varying vec2 vUv;\n' + fragment,
    depthTest: false,
    depthWrite: false,
    blending: T.NoBlending,
    ...extra,
  })
}
export function draw(
  r: T.WebGLRenderer,
  m: T.Material,
  target: T.WebGLRenderTarget | null,
  layer = 0,
) {
  quad.material = m
  const auto = r.autoClear,
    shadow = r.shadowMap.autoUpdate
  r.autoClear = false
  r.shadowMap.autoUpdate = false
  r.setRenderTarget(target as T.WebGLRenderTarget, layer)
  r.render(stage, flat)
  r.autoClear = auto
  r.shadowMap.autoUpdate = shadow
}
export const half = (w: number, h = w, extra = {}) =>
  new T.WebGLRenderTarget(w, h, {
    type: T.HalfFloatType,
    depthBuffer: false,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
    ...extra,
  })
// Noise that repeats after a whole number of cells, for textures without seams
export const noiseGlsl = `
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p,vec3 r){vec3 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
#define HN(a,b,c) h13(mod(i+vec3(a,b,c),r)+17.)
 return mix(mix(mix(HN(0,0,0),HN(1,0,0),f.x),mix(HN(0,1,0),HN(1,1,0),f.x),f.y),mix(mix(HN(0,0,1),HN(1,0,1),f.x),mix(HN(0,1,1),HN(1,1,1),f.x),f.y),f.z);}
float fb(vec3 p,vec3 r,int n){float s=0.,a=.5,t=0.;for(int i=0;i<n;i++){s+=a*vn(p,r);t+=a;p=p*2.+vec3(0.,0.,7.);r*=2.;a*=.5;}return s/t;}
// distance to the nearest and second nearest point, and a number for the cell
vec3 cells(vec3 p,vec3 r){vec3 i=floor(p),f=fract(p);float a=9.,b=9.,c=0.;
 for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 o=vec3(x,y,z),q=mod(i+o,r)+3.;vec3 d=o+h33(q)-f;float e=dot(d,d);if(e<a){b=a;a=e;c=h13(q+5.);}else if(e<b)b=e;}
 return vec3(sqrt(a),sqrt(b),c);}
`
