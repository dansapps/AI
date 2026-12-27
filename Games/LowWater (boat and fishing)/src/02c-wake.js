// The boat's wake and the water its hull throws up. Its recent path is kept as a ribbon and drawn into a small map each frame. The water reads that map
// for froth (r), aerated water (g), flattened ripples (b) and height (a). The map is finest around the camera.
const TRAIL=184,HULL_ROWS=7,LANES=48,wash=[];let washArc=0;
const glTrack=`
uniform sampler2D uTrack;uniform vec2 uCenter;uniform float uWake;
vec2 trackUV(vec2 p){vec2 q=p-uCenter;return q/(abs(q)+46.)*.5+.5;}
`;
function makeWake(w){
 w.track=new T.WebGLRenderTarget(1024,1024,{type:T.HalfFloatType,depthBuffer:false,generateMipmaps:false});
 w.path=new Float32Array(TRAIL*8);w.pathMap=new T.DataTexture(w.path,TRAIL,2,T.RGBAFormat,T.FloatType);
 w.wakeScene=new T.Scene();w.flat=new T.OrthographicCamera(-1,1,1,-1,0,1);
 // Froth keeps the strongest value where the ribbon crosses itself. Heights add up.
 const over={transparent:true,depthTest:false,depthWrite:false,side:T.DoubleSide,blending:T.CustomBlending,blendEquation:T.MaxEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendEquationAlpha:T.AddEquation,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneFactor};
 const P=[],I=[];for(let i=0;i<TRAIL;i++)for(let j=0;j<=LANES;j++){const x=j/LANES*2-1;P.push(i,Math.sign(x)*pow(abs(x),1.35),0);if(i&&j<LANES){const n=i*(LANES+1)+j,q=n-LANES-1;I.push(q,q+1,n,n,q+1,n+1)}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setIndex(I);
 const shape=`
  // How far out the bow wave has travelled after t seconds, and how wide it has become.
  float arm(float t,float v){return uHull.x*mix(.5,1.04,smoothstep(0.,1.6,t*max(v,2.2)))+mix(1.05,2.15,smoothstep(4.5,12.,v))*t;}
  float girth(float t){return .27+.2*sqrt(t)+.05*t;}`;
 const head='uniform sampler2D uPath,uNoise;uniform vec2 uCenter,uHull;uniform float uRows,uTime;varying vec4 vW;varying vec3 vV;'+shape;
 w.ribbon=mesh(w.wakeScene,g,new T.ShaderMaterial({...over,uniforms:{uPath:{value:w.pathMap},uRows:{value:0},uHull:{value:new T.Vector2(1,1)},uCenter:w.centre={value:new T.Vector2()},uTime:shared.uTime,uNoise:shared.uNoise},
  vertexShader:head+`
  void main(){
   int i=int(min(position.x,uRows-1.));vec4 a=texelFetch(uPath,ivec2(i,0),0),b=texelFetch(uPath,ivec2(i,1),0);
   float t=max(0.,uTime-a.z),wide=arm(t,b.w)+girth(t)*3.+.4,x=position.y*wide;
   vec2 g=a.xy+vec2(cos(b.x),sin(b.x))*x,q=g-uCenter;q/=abs(q)+46.;
   vW=vec4(x,t,b.z,a.w);vV=vec3(b.w,g);gl_Position=vec4(q,0.,1.);
  }`,
  fragmentShader:head+`
  void main(){
   float t=vW.y,rag=texture(uNoise,vV.yz*.061).r-.5,fray=texture(uNoise,vV.yz*.23).r-.5;
   float x=vW.x,ax=abs(x)+(rag*1.3+fray*.5)*min(1.,t*.55),s=vW.z,pw=vW.w,v=vV.x,hb=uHull.x,size=uHull.y,pl=smoothstep(4.5,12.,v);
   float age=smoothstep(11.,7.,t),aft=smoothstep(0.,.5,s),d=arm(t,v),w=girth(t),e=(ax-d)/w;
   // Bow wave: a crest with a hollow and a smaller second crest inside it.
   float crest=exp(-e*e),h=size*pw*mix(.19,.34,pl)*exp(-t*.27)*smoothstep(-.1,.4,t)*age*(crest-.6*exp(-(e+1.75)*(e+1.75)*.8)+.34*exp(-(e+3.4)*(e+3.4)*.6));
   // Behind the transom the water is left hollow, then jumps up in a hump where the sides meet.
   float z=s/(1.2+v*.2),core=exp(-x*x/(hb*hb*.62));
   h+=aft*size*pw*pl*(-.3*core*exp(-z*z*1.5)+.34*exp(-x*x/(.34+.1*hb))*exp(-(z-1.7)*(z-1.7)*2.6)+.12*core*exp(-(z-3.3)*(z-3.3)*.9));
   // At displacement speed, waves follow squarely behind.
   h+=aft*.05*size*pw*(1.-pl)*cos(s*9.81/max(v*v,2.5))*smoothstep(d*1.05,d*.6,ax)*exp(-t*.2)*age;
   // Froth: the propeller's boil, two bright streaks off the chines and the breaking tops of the bow wave.
   float spread=hb*.55+.62*pow(t,.72)*mix(.7,1.,pl);
   float boil=aft*pw*mix(.5,1.1,pl)*exp(-t*.34)*smoothstep(spread*1.35,spread*.2,ax)*(1.+.9*fray);
   float c=(ax-hb*.92-.42*t)/(.17+.13*t),chine=pw*pl*.95*exp(-c*c)*exp(-t*.75)*(1.+fray)*smoothstep(-.05,.1,t);
   float top=pw*mix(.35,1.1,pl)*exp(-(e+.12)*(e+.12)*1.3)*exp(-t*.45)*(1.+1.1*rag+.6*fray);
   float froth=max(boil,max(chine,top))*age;
   float milk=aft*pw*exp(-t*.19)*age*smoothstep(spread*2.,spread*.2,ax);
   float calm=aft*pw*smoothstep(d,d*.55,ax)*exp(-t*.12)*age;
   gl_FragColor=vec4(froth,milk,calm,h);
  }`}),0,0,0,false);w.ribbon.frustumCulled=false;
 // Patches of foam left by a splash.
 const quad=new T.InstancedBufferGeometry();quad.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));quad.setIndex([0,1,2,0,2,3]);
 quad.setAttribute('aP',w.patchData=new T.InstancedBufferAttribute(new Float32Array(96*4),4).setUsage(T.DynamicDrawUsage));quad.instanceCount=0;
 w.patches=mesh(w.wakeScene,quad,new T.ShaderMaterial({...over,uniforms:{uCenter:w.centre},
  vertexShader:`attribute vec4 aP;uniform vec2 uCenter;varying vec2 vU;varying float vA;void main(){vU=position.xy;vA=aP.w;vec2 q=aP.xy+position.xy*aP.z-uCenter;gl_Position=vec4(q/(abs(q)+46.),0.,1.);}`,
  fragmentShader:`varying vec2 vU;varying float vA;void main(){float m=smoothstep(1.,.1,length(vU))*vA;gl_FragColor=vec4(m*.95,m*.7,m*.4,0.);}`}),0,0,0,false);w.patches.frustumCulled=false
}
// Where the hull first meets the water, as a distance from its centre. A planing hull runs on its after half.
const entry=(b,k)=>b.len*lerp(-.4,.06,smoothstep(k,4.5,12));
function leaveTrail(){
 const b=boat,k=abs(b.speed),p=b.point(0,b.len*.45),last=wash[wash.length-1],step=last?hypot(p.x-last.x,p.z-last.z):9;
 while(wash.length&&(now-wash[0].t>11||wash.length>TRAIL-HULL_ROWS-1))wash.shift();
 if(k<.55||step<.22+k*.066)return;
 // A jump means the boat was moved, so start afresh.
 if(last&&step>14)wash.length=0;
 washArc+=min(step,14);wash.push({x:p.x,z:p.z,t:now-(b.len*.45-entry(b,k))/max(k,2.2),yaw:b.yaw,power:wakePower(b),v:k,arc:washArc})
}
const wakePower=b=>smoothstep(abs(b.speed),.5,b.id===1?5:8)*(b.speed<0?.45:1)*(b.id===7?1-.5*smoothstep(b.speed,9,16):1);
function drawWake(){
 const w=water,b=boat,u=w.ribbon.material.uniforms;w.centre.value.set(camera.position.x,camera.position.z);w.uniforms.uCenter.value.copy(w.centre.value);
 const near=b&&wash.length>1,k=near?abs(b.speed):0;w.uniforms.uWake.value=+(near||wake.length>0);
 w.ribbon.visible=near;w.patches.visible=wake.length>0;if(!w.uniforms.uWake.value)return;
 if(near){
  const D=w.path,put=(i,x,z,t,power,yaw,arc,v)=>{const a=i*4,c=a+TRAIL*4;D[a]=x;D[a+1]=z;D[a+2]=t;D[a+3]=power;D[c]=yaw;D[c+1]=0;D[c+2]=arc;D[c+3]=v};
  // The first rows run along the hull itself, from the drawn position, so the wake never lags behind the boat.
  const yaw=-b.root.rotation.y,q=b.root.position,z0=entry(b,k),z1=b.len*.45,power=wakePower(b),end=wash[wash.length-1],gap=hypot(q.x-z1*sin(yaw)-end.x,q.z+z1*cos(yaw)-end.z);let n=0;
  for(let i=0;i<HULL_ROWS;i++){const z=lerp(z0,z1,i/(HULL_ROWS-1));put(n++,q.x-z*sin(yaw),q.z+z*cos(yaw),now-(z-z0)/max(k,2.2),power,yaw,z-z1,k)}
  for(let i=wash.length-1;i>=0;i--){const r=wash[i];put(n++,r.x,r.z,r.t,r.power,r.yaw,end.arc-r.arc+gap,r.v)}
  u.uRows.value=n;u.uHull.value.set(b.beam*(b.id===3?.5:.41),clamp(b.beam/2.4,.35,1.45)*(b.id===6?.6:1));w.pathMap.needsUpdate=true
 }
 if(wake.length){
  const a=w.patchData.array,n=min(96,wake.length);for(let i=0;i<n;i++){const [x,z,t,c,s,,size]=wake[wake.length-1-i],age=now-t,r=size*(1.2+.2*age);a[i*4]=x+c*r*.6;a[i*4+1]=z+s*r*.6;a[i*4+2]=r*1.35;a[i*4+3]=(1-age/8)**2}
  w.patchData.needsUpdate=true;w.patches.geometry.instanceCount=n
 }
}
const _clear=new T.Color();
function renderWake(){
 const w=water;if(!w.uniforms.uWake.value)return;
 const a=renderer.getClearAlpha();renderer.getClearColor(_clear);renderer.setClearColor(0,0);
 renderer.setRenderTarget(w.track);renderer.clear();renderer.render(w.wakeScene,w.flat);renderer.setClearColor(_clear,a)
}
// Two curved sheets of white water peeling off the hull, one each side. They grow with speed and with lean.
function makeSheets(w){
 const P=[],I=[],U=44,V=9;for(const s of [-1,1]){const o=P.length/3;for(let i=0;i<=U;i++)for(let j=0;j<=V;j++){P.push(i/U,j/V,s);if(i&&j){const n=o+i*(V+1)+j,q=n-V-1;I.push(q-1,q,n-1,n-1,q,n)}}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setIndex(I);
 const u={uAt:{value:new T.Vector4()},uRun:{value:new T.Vector4()},uSide:{value:new T.Vector4()},uSea:{value:new T.Vector4()}};
 // uAt: x, z, yaw, travel. uRun: entry, end, half beam, speed. uSide: strength to port and starboard. uSea: water height at the corners.
 w.peel=mesh(w.layer,g,new T.ShaderMaterial({uniforms:{...w.uniforms,...u},transparent:true,depthTest:false,depthWrite:false,side:T.DoubleSide,
  vertexShader:glCommon+`uniform vec4 uAt,uRun,uSide,uSea;varying vec4 vS;varying float vK;
  void main(){
   float a=position.x,v=position.y,s=position.z,k=s<0.?uSide.x:uSide.y,z=mix(uRun.x,uRun.y,a),grow=smoothstep(0.,.55,a);
   float jag=.7+.6*textureLod(uNoise,vec2((z-uAt.w)*.021+s*.31,.4),0.).r;
   float reach=(.2+1.7*grow+.6*a)*k*jag,rise=(.12+.3*smoothstep(0.,.2,a)+.5*grow)*k*jag,x=s*(uRun.z*(1.-.12*smoothstep(.75,1.,a))+reach*v);
   float sea=s<0.?mix(uSea.x,uSea.y,a):mix(uSea.z,uSea.w,a);
   vec3 p=vec3(uAt.x+cos(uAt.z)*x-sin(uAt.z)*z,sea-.03+rise*3.1*v*(1.05-v),uAt.y+sin(uAt.z)*x+cos(uAt.z)*z);
   vS=vec4(a,v,z-uAt.w,s);vK=k;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  fragmentShader:glCommon+sprayHead+`varying vec4 vS;varying float vK;
  void main(){
   float z=gap();if(z<0.||uUnder>.5||vK<.02)discard;
   float a=vS.x,v=vS.y,l=vS.z*.045,n=texture(uNoise,vec2(l-v*.05,v*.05+vS.w*.2)).r*.5+texture(uNoise,vec2(l*4.-v*.16,v*.16+vS.w*.4)).a*.34+texture(uNoise,vec2(l*13.-v*.4,v*.5)).r*.24;
   float cut=.2+.4*v+.24*a*a,m=smoothstep(cut,cut+.26,n)*smoothstep(0.,.05,a)*(1.-smoothstep(.6,1.,a))*(1.-smoothstep(.75,1.,v));
   gl_FragColor=vec4(tone()*(.72+.62*n),m*.94*min(1.,vK*1.9)*smoothstep(0.,.1,z));
  }`}),0,0,0,false);
 w.peel.frustumCulled=false;w.peel.renderOrder=2;w.peel.userData=u
}
function drawPeel(){
 const o=water.peel,b=boat,k=b?abs(b.speed):0,pl=b&&b.id!==1?smoothstep(k,4.5,15)*(b.id===7?1-.85*smoothstep(k,11,18):1):0;o.visible=pl>.03&&b.speed>0;if(!o.visible)return;
 const u=o.userData,yaw=-b.root.rotation.y,q=b.root.position,z0=entry(b,k)-.04*b.len,z1=b.len*.5+.6+k*.07,hb=b.beam*(b.id===3?.47:.42),size=clamp(b.beam/2.4,.8,1.35)*(b.id===6?.6:1)*pl*(.62+.38*smoothstep(k,14,40)),lean=clamp(-b.roll*3.4,-.75,.9),sea=(x,z)=>wave(q.x+cos(yaw)*x-sin(yaw)*z,q.z+sin(yaw)*x+cos(yaw)*z);
 u.uAt.value.set(q.x,q.z,yaw,washRun);u.uRun.value.set(z0,z1,hb,k);u.uSide.value.set(size*(1-lean),size*(1+lean),0,0);u.uSea.value.set(sea(-hb,z0),sea(-hb,z1),sea(hb,z0),sea(hb,z1))
}
// Water thrown by the hull: sheets off both chines, more on the side it leans toward, and a plume behind the motor.
let sprayDebt=0,plumeDebt=0,washRun=0;
function hullSpray(dt){
 const b=boat,k=abs(b.speed);washRun=(washRun+b.speed*dt)%2222;
 const pw=wakePower(b),pl=smoothstep(k,5,14);if(dt<=0||pw<.12||b.anchor||b.id===1&&k<2)return;
 const q=[.3,.55,1,1.3][prefs.water],f=forward(b.yaw),r=right(b.yaw),V=b.v,hb=b.beam*.43,at=b.root.position,foil=b.id===7?1-.8*pl:1;
 sprayDebt=min(90,sprayDebt+dt*q*foil*(50*pw+640*pl*min(1.25,k/22)));
 while(sprayDebt>=1){
  sprayDebt--;const lean=clamp(-b.roll*3.2,-.8,.8),s=random()<.5+lean*.5?1:-1,z=lerp(entry(b,k),b.len*.34,pow(random(),1.6)),x=s*hb*(.82+.2*random()),out=(.7+2.6*random())*(.5+pl)*(1+max(0,s*lean)),up=(.5+2.1*pow(random(),1.5))*(.55+pl*.95)*(1+.5*max(0,s*lean));
  const px=at.x+r.x*x-f.x*z,pz=at.z+r.z*x-f.z*z,mist=random()<.34*pl;
  drop(px,wave(px,pz)+.03,pz,V.x*.42+r.x*s*out,up*(mist?.6:1),V.z*.42+r.z*s*out,mist?-(.05+.075*random()):.005+.021*pow(random(),2.2)*(.7+.5*pl))
 }
 if(b.id===6)return;
 plumeDebt=min(40,plumeDebt+dt*q*(24*pw+330*pl)*(.35+.65*max(0,b.throttle)));
 while(plumeDebt>=1){
  plumeDebt--;const o=b.outboards.length>1?(random()<.5?-1:1)*b.beam*.18:0,z=b.len*.5+.25+random()*.5,x=o+(random()-.5)*.5,px=at.x+r.x*x-f.x*z,pz=at.z+r.z*x-f.z*z,side=(random()-.5)*2.4+b.steer*1.4*pl,mist=random()<.4*pl;
  drop(px,wave(px,pz)+.02,pz,V.x*.3+r.x*side,(1.1+3.4*random()*pl)*(mist?.7:1),V.z*.3+r.z*side,mist?-(.06+.09*random()):.005+.017*pow(random(),2))
 }
}
// The hull dropping back onto the water after leaving it.
function slam(b,k){
 const f=forward(b.yaw),r=right(b.yaw),q=[.35,.6,1,1.25][prefs.water];sfx('slap',.6+.8*k);shake=max(shake,.012+.03*k);if(helm()&&view===0)wet=max(wet,.25+.35*k);
 for(let i=0;i<150*k*q;i++){const s=random()<.5?-1:1,z=(random()*.55-.3)*b.len,x=s*b.beam*.44,px=b.pos.x+r.x*x-f.x*z,pz=b.pos.z+r.z*x-f.z*z,out=(1.5+4*random())*(.5+k);drop(px,wave(px,pz)+.05,pz,b.v.x*.6+r.x*s*out,1+3.2*random()*(.5+k),b.v.z*.6+r.z*s*out,.006+.018*pow(random(),2))}
}
