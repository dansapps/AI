// Droplets, mist and crown sheets. They are drawn after the water surface, so they stay visible over deep water.
const SPRAY=5200,sheets=[];
let sprayAt=0,sprayNew=0,sprayA,sprayV,wet=0,tempo=1,slowUntil=0;
const sprayHead=`uniform sampler2D uDepth;uniform vec2 uSize;uniform float uUnder;
 float zOf(float z){return .038/(1.-z*(1.-.038/6500.));}
 float gap(){return zOf(texture(uDepth,gl_FragCoord.xy/uSize).x)-zOf(gl_FragCoord.z);}
 vec3 tone(){return uFog*.62+uLight*.34+vec3(.03,.045,.055);}`;
function makeSpray(){
 const w=water,g=new T.InstancedBufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(new Float32Array([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0]),3));g.setIndex([0,1,2,0,2,3]);
 sprayA=new T.InstancedBufferAttribute(new Float32Array(SPRAY*4).fill(-99),4);sprayV=new T.InstancedBufferAttribute(new Float32Array(SPRAY*4),4);
 for(const [n,a]of [['aA',sprayA],['aV',sprayV]]){a.setUsage(T.DynamicDrawUsage);g.setAttribute(n,a)}g.instanceCount=SPRAY;
 w.uniforms.uPx={value:.001};
 // aA is origin and birth time, aV is velocity and size. A negative size marks a puff of mist.
 const o=mesh(w.layer,g,new T.ShaderMaterial({uniforms:w.uniforms,transparent:true,depthTest:false,depthWrite:false,
  vertexShader:glCommon+`uniform float uPx;attribute vec4 aA,aV;varying vec2 vU,vW;varying float vA,vM;
  void main(){
   vW=fract(aA.xz*.37+aA.w);float t=uTime-aA.w,m=step(aV.w,0.),s=abs(aV.w),life=mix(2.6,1.5+s*.5,m),k=mix(.5,2.8,m),g=mix(9.81,1.1,m),q=exp(-k*max(t,0.)),e=(1.-q)/k;
   vec3 v=aV.xyz,p=aA.xyz+v*e;p.y=aA.y+(v.y+g/k)*e-g*t/k;p.xz+=vec2(1.,.4)*uWind*t*t*mix(.5,1.1,m);
   v=vec3(v.x*q,(v.y+g/k)*q-g/k,v.z*q);
   vec4 c=viewMatrix*vec4(p,1.);vec3 d=mat3(viewMatrix)*v*.021;
   vec2 dir=length(d.xy)>1e-5?normalize(d.xy):vec2(0.,1.);float px=-c.z*uPx,wide=max(s,1.15*px);
   if(m>.5){float a=aA.w*7.+aA.x,z=s*(.7+2.1*sqrt(max(t,0.)));c.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*z*2.;vA=.23*smoothstep(0.,.1,t)*pow(max(0.,1.-t/life),1.6);}
   else{c.xy+=dir*position.y*(length(d.xy)+wide)+vec2(dir.y,-dir.x)*position.x*wide;vA=.92*smoothstep(life,life*.7,t)*mix(.35,1.,min(1.,s/(1.15*px)));}
   vA*=smoothstep(.12,.7,-c.z);vU=position.xy*2.;vM=m;
   gl_Position=t<0.||t>life||(m<.5&&p.y<-.05)||c.z>-.05?vec4(2.,2.,2.,1.):projectionMatrix*c;
  }`,
  fragmentShader:glCommon+sprayHead+`varying vec2 vU,vW;varying float vA,vM;
  void main(){
   float z=gap();if(z<0.||uUnder>.5)discard;
   float r=length(vU),a;vec3 c=tone();
   if(vM>.5){float n=texture(uNoise,vU*.11+vW).r*.6+texture(uNoise,vU*.29-vW).r*.4;a=vA*smoothstep(1.,0.,r+(n-.42)*1.5)*(.4+n)*smoothstep(1.,.75,r)*smoothstep(0.,.6,z);c*=.94;}
   else{a=vA*smoothstep(1.,.45,r);c*=.62+.75*smoothstep(-.7,.9,vU.y)+.8*smoothstep(.5,0.,length(vU-vec2(-.2,.35)));}
   gl_FragColor=vec4(c,a);
  }`}),0,0,0,false);o.frustumCulled=false;o.renderOrder=3;
 const cup=new T.CylinderGeometry(1,1,1,88,12,true);
 for(let i=0;i<7;i++){
  const u={value:new T.Vector4(1,1,-99,0)},s=mesh(w.layer,cup,new T.ShaderMaterial({uniforms:{...w.uniforms,uS:u},transparent:true,depthTest:false,depthWrite:false,side:T.DoubleSide,
   vertexShader:glCommon+`uniform vec4 uS;varying vec2 vU;varying float vT;
   void main(){
    float T0=.5+.34*sqrt(uS.y),t=clamp((uTime-uS.z)/T0,0.,1.),v=uv.y,a=uv.x*6.28318;vU=uv;vT=t;
    float n=textureLod(uNoise,vec2(uv.x*.5+uS.w,uS.w),0.).a,jag=.45+.75*n+.3*textureLod(uNoise,vec2(uv.x*1.7,uS.w*3.),0.).r;
    float r=uS.x*(.32+.95*sqrt(t))*(1.+(.3+.5*n)*v*v),h=uS.y*jag*v*sin(3.14159*pow(t,.62));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(cos(a)*r,h-.04,sin(a)*r,1.);
   }`,
   fragmentShader:glCommon+sprayHead+`uniform vec4 uS;varying vec2 vU;varying float vT;
   void main(){
    float z=gap();if(z<0.||uUnder>.5)discard;
    float n=texture(uNoise,vec2(vU.x*3.+uS.w,vU.y*.1-vT*.16)).r*.6+texture(uNoise,vec2(vU.x*11.,vU.y*.34-vT*.5+uS.w)).a*.5;
    float cut=mix(.36,.86,sqrt(max(vT,0.))),a=smoothstep(cut,cut+.34,n+.22*(1.-vU.y))*smoothstep(0.,.3,vU.y)*(1.-smoothstep(.45,1.,vU.y))*(1.-smoothstep(.55,1.,vT));
    gl_FragColor=vec4(tone()*(.7+.7*n),a*.62*smoothstep(0.,.12,z));
   }`}),0,0,0,false);
  s.frustumCulled=false;s.visible=false;s.renderOrder=2;s.userData.u=u;sheets.push(s)
 }
}
function drop(x,y,z,vx,vy,vz,size){
 const i=sprayAt*4,a=sprayA.array,v=sprayV.array;a[i]=x;a[i+1]=y;a[i+2]=z;a[i+3]=now;v[i]=vx;v[i+1]=vy;v[i+2]=vz;v[i+3]=size;
 sprayAt=(sprayAt+1)%SPRAY;sprayNew=min(SPRAY,sprayNew+1)
}
function mistDrop(x,z,vx,vz,size){
 const a=random()*TAU,r=random()*2.8*size;
 drop(x,wave(x,z)+.02,z,vx+r*cos(a),(1+random()*4.2)*sqrt(size),vz+r*sin(a),.007+.013*random()*sqrt(size))
}
// Upload only the droplets added since the last frame.
function flushSpray(dt){
 water.uniforms.uPx.value=2*Math.tan(camera.fov*PI/360)/max(300,water.uniforms.uSize.value.y);
 tendGeyser();for(const s of sheets)s.visible=now-s.userData.u.value.z<.6+.36*sqrt(s.userData.u.value.y);
 wet=max(0,wet-dt*.42);water.uniforms.uWet.value=wet;
 if(!sprayNew)return;
 for(const a of [sprayA,sprayV]){
  a.clearUpdateRanges();const from=sprayAt-sprayNew;
  if(from<0){a.addUpdateRange((from+SPRAY)*4,-from*4);if(sprayAt)a.addUpdateRange(0,sprayAt*4)}else a.addUpdateRange(from*4,sprayNew*4);
  a.needsUpdate=true
 }
 sprayNew=0
}
// Rain close by: small splashes hop off the water, the dock and the open deck wherever a heavier drop lands.
function rainHops(dt){
 if(under||rain<.1||dt<=0)return;const b=boat,o=b.roof,k=b.cs,n=dt*rain*(.4+rain)*190*[.3,.6,1,1.3][prefs.water];
 for(let i=floor(n)+(random()<n%1?1:0);i>0;i--){
  const a=random()*TAU,r=.7+7.5*random(),x=camera.position.x+cos(a)*r,z=camera.position.z+sin(a)*r,l=b.local({x,z}),big=.5+random();let y=wave(x,z);
  if(abs(l.x)<b.beam*.5&&abs(l.z)<b.len*.5){
   if(abs(l.x)>b.beam*.34||abs(l.z)>b.len*.36||o&&abs(l.x)<o.w*k&&l.z>b.zc+o.z0*k&&l.z<b.zc+o.z1*k)continue;
   y=b.pos.y+b.deck+b.roll*l.x-b.pitch*l.z
  }else y=max(y,floorAt({x,z}));
  for(let j=0;j<2+2*random();j++){const c=random()*TAU,v=.15+.4*random();drop(x,y+.015,z,cos(c)*v,(.55+.75*random())*big,sin(c)*v,(.0022+.0025*random())*big)}
 }
}
// A heavy break of the surface. k runs from about 0.6 for a small fish to 6 for a leviathan.
function burst(p,k,{vx=0,vz=0,crown=true,quiet=false}={}){
 const y=wave(p.x,p.z),q=sqrt(k),many=[.35,.6,1,1.25][prefs.water];
 splash(p,min(2.4,.6+k*.5),false);if(!quiet)waterSound('burst',k,p);if(k>2)alarmBirds(p,12+12*k);
 for(let i=0,n=min(1500,280*k*many);i<n;i++){
  const a=random()*TAU,edge=.35+.65*sqrt(random()),r=.2*k*edge,out=(.5+1.9*random())*q*edge,up=(1.5+4.4*pow(random(),1.4)*(1.25-.55*edge))*q;
  drop(p.x+cos(a)*r,y+.02,p.z+sin(a)*r,cos(a)*out+vx*random(),up,sin(a)*out+vz*random(),(.005+.021*pow(random(),2.4))*(1+.16*k))
 }
 for(let i=0,n=min(30,9*k*many);i<n;i++){const a=random()*TAU,r=random()*.35*k;drop(p.x+cos(a)*r,y+.1+.25*k*random(),p.z+sin(a)*r,cos(a)*q*1.2,1.1*q*random(),sin(a)*q*1.2,-(.16+.2*random())*q)}
 if(crown){const s=sheets.reduce((a,b)=>a.userData.u.value.z<b.userData.u.value.z?a:b);s.position.set(p.x,y,p.z);s.userData.u.value.set(.3*k+.1,.42*k+.15,now,random())}
 // Foam left lying on the surface.
 for(let i=0;i<3+2*k;i++){const a=random()*TAU,r=random()*.42*q;wake.push([p.x+cos(a)*r,p.z+sin(a)*r,now-random(),cos(a),sin(a),.5,(.18+.22*random())*q])}
 wake.sort((a,b)=>a[2]-b[2])
}
