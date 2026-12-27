// Water thrown high into the air: what a whale breathes out, and what comes up where one falls back in. One mesh of soft sprites and streaks serves three columns at a
// time; where every one of them is follows in the shader from the moment its column began. A strength of 1 goes up some thirty metres and falls again.
const GEYSER=2550,spouts=[0,1,2].map(()=>({at:new T.Vector4(0,0,-99,1),how:new T.Vector4(0,0,.2,1.6)}));
let spoutNext=0,geyserMesh=null;
function makeGeyser(){
 const w=water,g=new T.InstancedBufferGeometry(),S=new Float32Array(GEYSER*4),I=new Float32Array(GEYSER),r=rng(911);
 g.setAttribute('position',new T.BufferAttribute(new Float32Array([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0]),3));g.setIndex([0,1,2,0,2,3]);for(let i=0;i<GEYSER;i++){for(let j=0;j<4;j++)S[i*4+j]=r();I[i]=i%3}
 g.setAttribute('aS',new T.InstancedBufferAttribute(S,4));g.setAttribute('aI',new T.InstancedBufferAttribute(I,1));g.instanceCount=GEYSER;
 geyserMesh=mesh(w.layer,g,new T.ShaderMaterial({uniforms:{...w.uniforms,uG:{value:spouts.map(s=>s.at)},uH:{value:spouts.map(s=>s.how)}},transparent:true,depthTest:false,depthWrite:false,
  vertexShader:glCommon+`uniform float uPx;uniform vec4 uG[3],uH[3];attribute vec4 aS;attribute float aI;varying vec2 vU,vW;varying float vA,vM,vH;
  void main(){
   int e=int(aI+.5);vec4 G=uG[e],H=uH[e];float s=sqrt(G.w),m=step(aS.w,.56),t=uTime-G.z-aS.x*H.w,life=mix(4.7,5.6,m)*(.7+.5*aS.y)*sqrt(s);
   // The last of it comes out slower. Mist is stopped by the air sooner than drops are, and sinks more slowly.
   float v0=s*(25.+10.*aS.y)*(1.-.5*aS.x*aS.x),a=aS.z*43.98,rr=sqrt(fract(aS.z*17.31)),k=mix(.3,.62,m),g=mix(9.4,6.3,m),q=exp(-k*max(t,0.)),E=(1.-q)/k;
   vec2 o=vec2(cos(a),sin(a))*rr*H.z*(.3+.9*fract(aS.w*7.7));vec3 v=vec3(o.x+H.x,1.,o.y+H.y)*v0,p=vec3(G.x,0.,G.y)+vec3(o.x,0.,o.y)*3.*s+v*E;p.y=(v.y+g/k)*E-g*t/k;p.xz+=vec2(1.,.4)*uWind*t*t*mix(.12,.42,m);
   vec3 u=vec3(v.x*q,(v.y+g/k)*q-g/k,v.z*q);vec4 c=viewMatrix*vec4(p,1.);vec3 d=mat3(viewMatrix)*u*.075;float px=-c.z*uPx;vW=fract(aS.xy*3.7+aS.zw);vM=m;vH=p.y/(30.*G.w);
   if(m>.5){float z=max(s*(.5+1.7*sqrt(max(t,0.))*(.55+.9*aS.y))*(1.+.9*smoothstep(.4,1.,H.z)),1.6*px),b=aS.z*50.;c.xy+=mat2(cos(b),sin(b),-sin(b),cos(b))*position.xy*z*2.;vA=mix(.42,.26,smoothstep(.4,1.,H.z))*smoothstep(0.,.16,t)*pow(max(0.,1.-t/life),1.25);}
   else{float w=.05+.15*aS.y*aS.y*s,wide=max(w,1.25*px);vec2 dir=length(d.xy)>1e-5?normalize(d.xy):vec2(0.,1.);c.xy+=dir*position.y*(length(d.xy)+wide)+vec2(dir.y,-dir.x)*position.x*wide;vA=.85*smoothstep(life,life*.75,t)*mix(.3,1.,min(1.,w/(1.25*px)));}
   vA*=smoothstep(.3,2.5,-c.z);vU=position.xy*2.;gl_Position=t<0.||t>life||p.y<-.4||c.z>-.1?vec4(2.,2.,2.,1.):projectionMatrix*c;
  }`,
  fragmentShader:glCommon+sprayHead+`varying vec2 vU,vW;varying float vA,vM,vH;
  void main(){
   float z=gap();if(z<0.||uUnder>.5)discard;float r=length(vU),a;vec3 c=tone();
   if(vM>.5){float n=texture(uNoise,vU*.12+vW).r*.55+texture(uNoise,vU*.33-vW).r*.45;a=vA*smoothstep(1.,-.1,r+(n-.42)*1.7)*(.4+1.1*n)*smoothstep(1.,.5,r)*smoothstep(0.,1.2,z);c*=.86+.3*n+.12*vH;}
   else{a=vA*smoothstep(1.,.4,r);c*=.75+.7*smoothstep(-.7,.9,vU.y);}
   gl_FragColor=vec4(c,a);
  }`}),0,0,0,false);geyserMesh.frustumCulled=false;geyserMesh.renderOrder=3
}
// wide is how far it spreads, as a share of its height, long for how many seconds it is thrown up, and lean which way it tips.
function spout(x,z,k=1,{wide=.2,long=1.6,lx=0,lz=0}={}){const s=spouts[spoutNext++%3];s.at.set(x,z,now,k);s.how.set(lx,lz,wide,long)}
// A ring of water thrown up round whatever has come down on it, r metres across the hole and h metres high.
function ringUp(x,z,r,h){const s=sheets.reduce((a,b)=>a.userData.u.value.z<b.userData.u.value.z?a:b);s.position.set(x,wave(x,z),z);s.userData.u.value.set(r,h,now,random())}
const tendGeyser=()=>{geyserMesh.visible=!!curtain||spouts.some(s=>now-s.at.z<9&&now>=s.at.z)};
