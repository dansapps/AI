// Clouds with a body. A ray through every direction of the sky gathers light from a layer of billows, lit by the sun or the moon. That is far too much work for
// every picture, so the sky lies in a round map (straight up is its middle, the horizon its rim) which is redrawn strip by strip, once round in half a second. The
// dome shows the two latest maps, moved along with the wind and with the player, and fades from one to the other. Each new map also keeps a share of the one before,
// which smooths the grain away.
const SKY={size:[768,1280,1792,2048],steps:[36,48,64,80],cycle:.5,earth:6e5};
const skies={maps:[],old:0,now:1,next:2,row:0,k:1,drift:new T.Vector2(),at:[0,1,2].map(()=>new T.Vector2()),turn:0,fresh:0,cover:-1,blank:null};
// Tiling 3D noise: billows in the first channel, their finer edges in the second.
function puffNoise(N=64){
 const R=rng(4711),D=new Uint8Array(N*N*N*2);
 // How near the closest of a set of scattered points is, one point to a cell.
 const cells=f=>{
  const out=new Float32Array(N*N*N).fill(1),s=N/f,r=Math.ceil(s);
  for(let c=0;c<f*f*f;c++){
   const px=(c%f+R())*s,py=((c/f|0)%f+R())*s,pz=((c/f/f|0)+R())*s;
   for(let k=-r;k<=r;k++){const z=floor(pz)+k,dz=(z-pz)/s,Z=((z+N)%N)*N*N;for(let j=-r;j<=r;j++){const y=floor(py)+j,dy=(y-py)/s,Y=Z+((y+N)%N)*N,q=dz*dz+dy*dy;if(q>1)continue;
    for(let i=-r;i<=r;i++){const x=floor(px)+i,dx=(x-px)/s,v=q+dx*dx,at=Y+(x+N)%N;if(v<out[at])out[at]=v}}}
  }
  for(let i=0;i<out.length;i++)out[i]=1-sqrt(out[i]);return out
 };
 // Smooth noise from random slopes at the corners of each cell.
 const waves=f=>{
  const g=new Float32Array(f*f*f*3);for(let i=0;i<g.length;i+=3){const z=R()*2-1,a=R()*TAU,q=sqrt(1-z*z);g[i]=q*cos(a);g[i+1]=q*sin(a);g[i+2]=z}
  const out=new Float32Array(N*N*N),s=f/N,F=t=>t*t*t*(t*(t*6-15)+10);
  for(let z=0,at=0;z<N;z++){const w=z*s,iz=w|0,az=w-iz,uz=F(az);for(let y=0;y<N;y++){const v=y*s,iy=v|0,ay=v-iy,uy=F(ay);for(let x=0;x<N;x++,at++){const u=x*s,ix=u|0,ax=u-ix,ux=F(ax);let sum=0;
   for(let c=0;c<8;c++){const i=c&1,j=c>>1&1,k=c>>2,n=((ix+i)%f+((iy+j)%f)*f+((iz+k)%f)*f*f)*3;sum+=(g[n]*(ax-i)+g[n+1]*(ay-j)+g[n+2]*(az-k))*(i?ux:1-ux)*(j?uy:1-uy)*(k?uz:1-uz)}
   out[at]=sum}}}
  return out
 };
 const a=cells(4),b=cells(8),c=cells(16),p=waves(4),q=waves(8),r=waves(16),V=new Float32Array(N*N*N);let lo=9,hi=-9;
 for(let i=0;i<V.length;i++){
  const w=a[i]*.625+b[i]*.25+c[i]*.125,f=1-abs(p[i]*.9+q[i]*.45+r[i]*.22)*1.35,v=w+(1-w)*max(0,f)*.72;V[i]=v;if(v<lo)lo=v;if(v>hi)hi=v;
  D[i*2+1]=clamp((b[i]*.55+c[i]*.45-.18)*330,0,255)
 }
 for(let i=0;i<V.length;i++)D[i*2]=(V[i]-lo)/(hi-lo)*255;
 const t=new T.Data3DTexture(D,N,N,N);t.format=T.RGFormat;t.type=T.UnsignedByteType;t.wrapS=t.wrapT=t.wrapR=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.unpackAlignment=1;t.keep=true;t.needsUpdate=true;return t
}
// What the dome and everything the clouds throw their shadow on need to look something up in the maps.
const glClouds=`
uniform sampler2D uSkyA,uSkyB;uniform vec4 uSkyMove;uniform vec2 uSkyMix;
vec2 skyAt(vec3 d){return d.xz/(1.+d.y)*.49+.5;}
float shell(float y,float h){float b=${SKY.earth.toFixed(1)}*y;return sqrt(b*b+${(SKY.earth*2).toFixed(1)}*h)-b;}
// The colour of the light on the clouds, and of their shaded sides, at this hour.
void cloudLight(out vec3 ray,out vec3 dim){
 float dusk=1.-smoothstep(.0,.42,abs(uSun.y)),low=1.-smoothstep(-.12,.02,uSun.y);
 ray=mix(vec3(1.17,1.14,1.08),vec3(1.75,.82,.42),dusk)*mix(vec3(1.),vec3(1.,.55,.5),low)*(1.-smoothstep(.35,1.,uNight))*(1.-.45*uStorm)+vec3(.05,.085,.15)*smoothstep(.86,1.,uNight)*(1.-.7*uStorm);
 dim=mix(mix(vec3(.31,.41,.56),vec3(.29,.29,.4),dusk),vec3(.3,.335,.375),uStorm*.75)*(1.-.4*uStorm)*(1.-.965*uNight);
}
// Sunlight, light from the sky, how clear the air in front is, and how much of the sky behind shows through.
vec4 clouds(vec3 d){
 d.y=max(d.y,.002);vec3 x=d*shell(d.y,uSkyMix.y);
 return mix(textureLod(uSkyA,skyAt(normalize(x+vec3(uSkyMove.x,0.,uSkyMove.y))),0.),textureLod(uSkyB,skyAt(normalize(x+vec3(uSkyMove.z,0.,uSkyMove.w))),0.),uSkyMix.x);
}`;
// How much of the sun gets through the clouds to a place: straight up its rays, to where they cross the layer, and what that spot looks like in the map.
const glSunny=`
float sunny(vec3 P){
 vec3 q=vec3(P.x-cameraPosition.x,0.,P.z-cameraPosition.z)+uSun*(uSkyMix.y-P.y)/max(uSun.y,.05);q.y=uSkyMix.y;q.xz+=uSkyMove.zw;
 float clear=textureLod(uSkyB,skyAt(normalize(q)),0.).a;return mix(1.,.16+.84*clear,smoothstep(.03,.14,uSun.y)*(1.-.9*smoothstep(.3,.85,uStorm)));
}`;
// Every lit material gets it: the light of the sun is multiplied before the material sees it.
const underClouds=s=>s.replace('#include <lights_fragment_begin>',T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );','getDirectionalLightInfo( directionalLight, directLight );directLight.color*=sunThere;')).replace('#include <lights_fragment_begin>','');
function makeSky(){
 const q=skies;q.blank=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1);q.blank.keep=true;q.blank.needsUpdate=true;
 shared.uSkyA.value=shared.uSkyB.value=q.blank;
 q.u={uNoise:shared.uNoise,uPuff:{value:puffNoise()},uPast:{value:q.blank},uSkyMove:{value:new T.Vector4()},uKey:{value:vec(0,1,0)},uPlace:{value:new T.Vector4()},uSort:{value:new T.Vector4()},uLayer:{value:new T.Vector2(1500,2700)},uDense:{value:vec(.03,0,2.6)},uFine:{value:.0018},uKeep:{value:0},uTurn:{value:0},uSteps:{value:64}};
 q.scene=new T.Scene();q.quad=mesh(q.scene,new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:q.u,depthTest:false,depthWrite:false,
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`
  precision highp sampler3D;
  varying vec2 vUv;uniform sampler3D uPuff;uniform sampler2D uNoise,uPast;uniform vec4 uSkyMove,uPlace,uSort;uniform vec3 uKey;uniform vec2 uLayer;uniform vec3 uDense;uniform float uKeep,uTurn,uFine;uniform int uSteps;
  const float E=${SKY.earth.toFixed(1)};
  float sat(float x){return clamp(x,0.,1.);}
  float shell(float y,float h){float b=E*y;return sqrt(b*b+2.*E*h)-b;}
  // uSort: how much of the sky is covered, how tall the clouds grow, how evenly they are spread, how torn their edges are.
  // How thick the cloud is at a point. p is in metres, y above the lake.
  float thick(vec3 p,float lod,bool fine){
   vec2 q=p.xz+uPlace.xy;
   float lay=textureLod(uNoise,q*1.31e-5+.17,0.).r*.6+textureLod(uNoise,q*4.3e-5+.61,1.).r*.4,h=(p.y-uLayer.x)/(uLayer.y-uLayer.x)+(lay-.5)*uDense.y;
   if(h<0.||h>1.)return 0.;
   float much=sat(uSort.x+(lay-.5)*uSort.z);if(much<.02)return 0.;
   // Flat below, round on top; where more of the sky is covered the clouds are taller too.
   float top=mix(.3,1.,sat(much*uSort.y+(lay-.5)*uDense.y*2.4)),form=smoothstep(0.,.07,h)*smoothstep(top,top*.3,h);
   float b=textureLod(uPuff,vec3(q.x,p.y*1.35,q.y)*1.72e-4,max(0.,lod-6.5)).r*.72+textureLod(uPuff,vec3(q.y,p.y*1.2,q.x)*4.9e-4+.37,max(0.,lod-5.)).r*.28;
   float d=(b*form-1.+much)/max(much,.05);if(d<=0.)return 0.;
   if(!fine)return d;
   // Smaller billows eat into the edge: rounded heads above, torn shreds below.
   vec3 e=vec3(q.x+p.y*.35,p.y,q.y)+uPlace.z*vec3(260.,120.,60.)+b*140.;
   float f=textureLod(uPuff,e*1.12e-3,max(0.,lod-3.8)).g*.58+textureLod(uPuff,e.zxy*3.7e-3,max(0.,lod-2.1)).g*.42;f=sat((f-.22)*1.9);f=mix(f,1.-f,sat(h*4.));
   d=(d-f*uSort.w*(1.-sat(d)*.6))/(1.-f*uSort.w);
   return sat(d*uDense.z)*mix(.5,1.25,h);
  }
  float lobe(float m,float g){float k=1.+g*g-2.*g*m;return (1.-g*g)/(k*sqrt(k));}
  void main(){
   vec2 q=(vUv-.5)/.49;float r2=dot(q,q);
   if(r2>1.03){gl_FragColor=vec4(0.,0.,0.,1.);return;}
   vec3 d=vec3(2.*q.x,1.-r2,2.*q.y)/(1.+r2);d.y=max(d.y,.002);d=normalize(d);
   float t0=shell(d.y,uLayer.x*(1.-uDense.y*.4)),t1=min(shell(d.y,uLayer.y),t0+15000.),wide=(t1-t0)/22.,narrow=max(wide*.27,24.);
   float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*uTurn,vec2(.06711056,.00583715))));
   float m=dot(d,uKey),T=1.,sun=0.,air=0.,clear=0.,t=t0+grain*wide,none=9.;
   vec3 phase=vec3(mix(lobe(m,.76),lobe(m,-.2),.45),mix(lobe(m,.4),lobe(m,-.1),.5),1.);
   for(int i=0;i<96;i++){
    if(i>=uSteps||T<.012||t>t1)break;
    vec3 x=d*t;x.y+=t*t*(1.-d.y*d.y)/(2.*E);float lod=log2(t*uFine);
    // Long steps through empty air, short ones as soon as there is cloud.
    if(none>5.){if(thick(x,lod,false)>0.){t-=wide*(.5+.5*grain);none=0.;}else t+=wide;continue;}
    float k=thick(x,lod,true);none=k>.002?0.:none+1.;
    if(k>.002){
     // How much cloud lies between here and the light.
     float s=0.,stride=38.;vec3 y=x;
     for(int j=0;j<5;j++){y+=uKey*stride;s+=thick(y,lod+float(j)*.6,j<2)*stride;stride*=1.8;}
     float o=k*uDense.x,take=1.-exp(-o*narrow),a=s*uDense.x,h=sat((x.y-uLayer.x)/(uLayer.y-uLayer.x));
     // Light that has bounced once, a few times, and many times inside the cloud.
     float lit=exp(-a)*phase.x+exp(-a*.36)*phase.y*.42+exp(-a*.1)*phase.z*.2;
     float open=(.3+.7*h)*mix(1.,.6,sat(k)),far=exp(-max(0.,t-2500.)/19000.);
     sun+=T*take*lit;air+=T*take*open;clear+=T*take*far;T*=1.-take;
    }
    t+=narrow;
   }
   vec4 c=vec4(sun,air,clear,T<.02?0.:T);
   if(uKeep>0.){vec3 y=d*shell(d.y,(uLayer.x+uLayer.y)*.45);vec3 e=normalize(y+vec3(uSkyMove.x,0.,uSkyMove.y));c=mix(c,textureLod(uPast,e.xz/(1.+e.y)*.49+.5,0.),uKeep);}
   gl_FragColor=c;
  }`}),0,0,0,false);q.quad.frustumCulled=false
}
function skySize(){
 // As long as nobody knows how strong the graphics card is, a smaller sky will do.
 const q=skies,N=SKY.size[prefs.tuned||FIXED_SEED?prefs.preset:min(1,prefs.preset)]??1280;if(q.size===N)return;q.size=N;for(const m of q.maps)m.dispose();
 q.maps=[0,1,2].map(()=>new T.WebGLRenderTarget(N,N,{type:T.HalfFloatType,depthBuffer:false,generateMipmaps:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter}));q.row=0;q.fresh=0;q.turn=0
}
// What sort of clouds the weather brings.
function skySort(u){
 const s=storm,calm=clamp(s/.18,0,1),thickAir=smoothstep(s,.3,.85);
 u.uSort.value.set(lerp(lerp(.25,.37,calm),.74,thickAir),lerp(1.5,1.1,thickAir),lerp(lerp(.72,.74,calm),.62,thickAir),lerp(.72,.6,thickAir));
 u.uDense.value.set(lerp(.036,.0125,thickAir),lerp(.05,.42,thickAir),lerp(2.6,1.5,thickAir));
 u.uLayer.value.set(lerp(1450,950,thickAir),lerp(2750,2700,thickAir)+500*max(0,s-.9)*10)
}
const keyLight=vec();
function moonAt(){return keyLight.set(.42,.33+.17*cos(now*.001),-.85).normalize()}
// Begin a new map: from here on it shows the sky as it is at this moment.
function skyStart(){
 const q=skies,u=q.u,p=camera.position;skySort(u);u.uKey.value.copy(night>.88?moonAt():sunDir);
 q.at[q.next].set(p.x+q.drift.x,p.z+q.drift.y);u.uPlace.value.set(q.at[q.next].x+region*9100+4000,q.at[q.next].y+region*5300,now*.0011,0);
 u.uTurn.value=q.turn++%61;u.uFine.value=2.7/q.size;u.uSteps.value=(SKY.steps[prefs.preset]??64)*(q.fresh<1?.6:1)|0;
 // The first maps after a change of weather, hour or place start from nothing.
 const jump=q.fresh<1;u.uKeep.value=jump?0:min(.8,1-1/(q.fresh+1));u.uPast.value=jump?q.blank:q.maps[q.now].texture;
 u.uSkyMove.value.set(q.at[q.next].x-q.at[q.now].x,q.at[q.next].y-q.at[q.now].y,0,0)
}
function skyStrip(rows){
 const q=skies,m=q.maps[q.next],a=q.row,b=min(q.size,a+rows);if(!a)skyStart();
 m.scissorTest=true;m.scissor.set(0,a,q.size,b-a);renderer.setRenderTarget(m);renderer.render(q.scene,camera);q.row=b;
 if(b>=q.size){[q.old,q.now,q.next]=[q.now,q.next,q.old];q.row=0;q.fresh++;q.k=q.fresh<2?1:0}
}
// Redraw a strip as wide as the time that has passed, and tell everyone where the maps lie now.
let skyWas={region:-1,storm:-1,hour:-1};
function renderSky(){
 if(skies.off)return;const q=skies,at=performance.now(),dt=clamp((at-(q.clock||at))/1000,0,.1),gone=clamp(now-(q.time??now),0,.5);q.clock=at;q.time=now;skySize();if(camera.position.y<-.3&&q.fresh>1)return;
 const W=skyWas,change=W.region!==region||abs(storm-W.storm)>.08||min(abs(game.hour-W.hour),24-abs(game.hour-W.hour))>.2;Object.assign(W,{region,storm,hour:game.hour});
 q.drift.x+=gone*(5+13*wind);q.drift.y+=gone*(2+5*wind);
 if(change||q.fresh<1){q.fresh=0;q.row=0;skyStrip(q.size);q.k=1}
 else if(curtain){skyStrip(q.size-q.row);q.k=1}
 else{const share=min(.5,dt/SKY.cycle);q.k=min(1,q.k+share);skyStrip(max(1,Math.ceil(q.size*share)))}
 renderer.setRenderTarget(null);skyShow()
}
function skyShow(){
 const q=skies,p=camera.position,s=shared,x=p.x+q.drift.x,z=p.z+q.drift.y,u=q.u.uLayer.value;
 s.uSkyA.value=q.maps[q.old].texture;s.uSkyB.value=q.maps[q.now].texture;s.uSkyMove.value.set(x-q.at[q.old].x,z-q.at[q.old].y,x-q.at[q.now].x,z-q.at[q.now].y);s.uSkyMix.value.set(q.k,(u.x+u.y)*.45)
}
// The whole sky at once and without grain, for pictures.
function skyNow(){if(skies.off)return;skySize();skies.fresh=0;skies.row=0;for(let i=0;i<14;i++)skyStrip(skies.size);skies.k=1;renderer.setRenderTarget(null);skyShow()}
// ---- What smooth paint, chrome and glass show of the world round them: sky and clouds above, a dark uneven line of shore, water below. Worked out for every point
// and always up to date, without a picture of the surroundings having to be taken.
const glShine=`
uniform vec3 uSea;
vec3 mirrored(vec3 v,float rough){
 float a=atan(v.z,v.x),y=v.y,soft=.012+rough*.55,lit=(1.-.9*uNight)*(1.-.55*uStorm);
 vec3 up=vec3(v.x,max(y,.0)+rough*.12,v.z);up=normalize(up);vec3 sky=skyTone(up);
 vec4 k=clouds(up);vec3 ray,dim;cloudLight(ray,dim);vec3 body=ray*k.r+dim*k.g;
 sky=mix(sky,sky*k.a+body,smoothstep(.0,.12,y)*(1.-.5*rough));
 sky+=uLight*(pow(max(0.,dot(up,uSun)),mix(60.,6.,sat(rough*2.)))*mix(1.6,.5,sat(rough*2.)));
 float n=texture(uNoise,vec2(a*.35,.3)).r*.6+texture(uNoise,vec2(a*1.7,.7)).r*.4,rim=.015+.12*n*n;
 vec3 shore=(vec3(.02,.036,.026)+uFog*.1)*lit,sea=uSea*(.35+.4*lit)*lit+horizon(vec3(v.x,0.,v.z))*(.05+.55*pow(1.-min(1.,abs(y)),4.));
 vec3 c=mix(shore,sky,smoothstep(rim-soft*.6,rim+soft,y));
 return mix(c,sea,smoothstep(.01,-.05-soft*.5,y));
}`;
const shineUse=`
#ifndef USE_ENVMAP
{vec3 rv=reflect(-geometryViewDir,geometryNormal);rv=inverseTransformDirection(normalize(mix(rv,geometryNormal,pow4(material.roughness))),viewMatrix);radiance+=mirrored(rv,material.roughness)*(1.+uFlash*.2);
#ifdef USE_CLEARCOAT
 vec3 cv=inverseTransformDirection(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix);clearcoatRadiance+=mirrored(cv,material.clearcoatRoughness);
#endif
}
#endif`;
function polished(m){
 m.onBeforeCompile=s=>{Object.assign(s.uniforms,shared);s.vertexShader='varying vec3 vPlace;\n'+s.vertexShader.replace('#include <project_vertex>',placeUse);s.fragmentShader=glCommon+glClouds+glSunny+glShine+'\nvarying vec3 vPlace;\n'+underClouds(s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat sunThere=sunny(vPlace);').replace('#include <lights_fragment_maps>','#include <lights_fragment_maps>\n'+shineUse))};
 m.customProgramCacheKey=()=>'polished';return m
}
// The same for what is dull, without the mirror.
const placeUse='#include <project_vertex>\n{vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvPlace=(modelMatrix*q).xyz;}';
function shaded(m){
 m.onBeforeCompile=s=>{Object.assign(s.uniforms,shared);s.vertexShader='varying vec3 vPlace;\n'+s.vertexShader.replace('#include <project_vertex>',placeUse);s.fragmentShader=glCommon+glClouds+glSunny+'\nvarying vec3 vPlace;\n'+underClouds(s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat sunThere=sunny(vPlace);'))};
 m.customProgramCacheKey=()=>'shaded';return m
}
