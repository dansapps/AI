// What lies under the water and what moves it: weed beds, fallen trees, rocks, drop-offs, currents, clarity and the barometer.
// The fishing simulation asks about all of it, and what it is told is what the player can see.
let logs=[],logIndex=new Map(),logMesh=null,habitat=null;
const bottom=new Map(),barometer={now:1016,to:1016,trend:0};
// ---- Weeds grow in patches where there is light, never in the lane in front of the marina where a beginner makes the first cast.
function weedAt(x,z,h=-terrain(x,z)){
 const k=FISHING.water.weeds[region];if(!k||h<.5||h>4.8||abs(x)<8&&z>-46)return 0;
 return (.55+.45*k)*smoothstep(n2(x*.043+11,z*.043+3)*.62+n2(x*.017+40,z*.017)*.5,.8-.36*k,.97-.3*k)*smoothstep(h,.5,.95)*(1-smoothstep(h,3.4,4.8))
}
// ---- Trees that have come down off the bank. Each lies with its roots ashore and its crown out in the water.
function fellTrees(){
 logs=[];logMesh=null;logIndex=new Map();bottom.clear();const r=rng(5519+region*97),want=round(46*FISHING.water.logs[region]);
 for(let t=0;t<9000&&logs.length<want;t++){
  // Half of them within reach of the marina. Starting from open water, walk to the nearest bank that way and lay one back out from it.
  const close=logs.length<want*.5,wx=close?r()*320-160:r()*2600-1300,wz=close?-r()*320-8:-r()*2900-30,a=r()*TAU,dx=sin(a),dz=-cos(a);if(terrain(wx,wz)>-1.2)continue;
  let s=0;while(s<44&&terrain(wx-dx*s,wz-dz*s)<.25)s+=1;if(s>=44)continue;const x=wx-dx*s,z=wz-dz*s,h=terrain(x,z),L=8+r()*6,far=terrain(x+dx*L,z+dz*L),mid=terrain(x+dx*L*.5,z+dz*L*.5);
  if(h>1.7||far>-1.1||far<-9||mid>-.2||abs(x)<17&&z>-55||hypot(x-falls.x,z-falls.z)<36||collision({x:x+dx*L*.5,z:z+dz*L*.5},7)||lodges.some(l=>dist(l,{x,z})<12)||logs.some(l=>hypot(l.x-x,l.z-z)<15))continue;
  const o={x,z,a,L,y0:h+.32,y1:max(far+.5,-1.1-1.2*r()),thick:.8+r()*.5,turn:r()*TAU,ex:x+dx*L,ez:z+dz*L};logs.push(o);
  for(let i=0;i<=4;i++){const k=floor((x+dx*L*i/4)/32)+floor((z+dz*L*i/4)/32)*4096;if(!logIndex.has(k))logIndex.set(k,new Set());logIndex.get(k).add(o)}
 }
 if(!logs.length)return;
 // One bare, broken tree, one unit long toward -z, is used for all of them.
 const tree=group(null),bark=decorate(std(0xffffff,.96),'',`vec2 q=vec2(vP.y*2.1+vP.x*.7,vP.z*.45);float g=texture(uNoise,q*.4).r,k=texture(uNoise,vP.xz*1.3+vP.y).a;
  diffuseColor.rgb=mix(vec3(.052,.038,.026),vec3(.25,.2,.145),smoothstep(.3,.75,g))*(.55+.7*k);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.07,.02),smoothstep(.55,.8,k)*.7);diffuseColor.rgb*=mix(.45,1.,smoothstep(-.1,.35,vP.y));`);
 const R=rng(77),limb=(a,b,p,q,n=8)=>rod(tree,bark,a,b,p,q,n);
 limbTube(tree,bark,[[0,0,.06],[.004,.004,-.2],[-.006,0,-.5],[.008,-.004,-.78],[.002,0,-1]],[.031,.026,.021,.014,.006],12,20);
 for(let i=0;i<9;i++){const a=i/9*TAU+R();limb([0,0,.05],[cos(a)*.075,sin(a)*.075,.085+.03*R()],.012,.003,6)}
 for(let i=0;i<17;i++){const t=.24+.73*i/17,a=R()*TAU,l=(.2-.13*t)*(.55+R()*.8),x=cos(a)*l,y=abs(sin(a))*l*.9+.01,e=-t-.1-.12*R();limb([0,0,-t],[x,y,e],.0095*(1.15-t),.003,6);if(R()<.75)limb([x*.55,y*.55,lerp(-t,e,.55)],[x*.7+.05*(R()-.5),y*.75+.05*R(),e-.06],.004,.0013,5)}
 batch(tree);const m=tree.children[0],o=new T.InstancedMesh(m.geometry,bark,logs.length),e=new T.Euler(),q=new T.Quaternion();
 for(const l of logs){e.set(-Math.asin(clamp((l.y0-l.y1)/l.L,-.6,.6)),-l.a,l.turn*.12,'YXZ');l.m=new T.Matrix4().compose(vec(l.x,l.y0,l.z),q.setFromEuler(e),vec(l.L*l.thick,l.L*l.thick,l.L))}
 o.count=0;o.castShadow=o.receiveShadow=true;o.frustumCulled=false;world.add(o);logMesh=o
}
// Only the trees near enough to be made out are drawn.
function placeLogs(eye){if(!logMesh)return;let n=0;for(const l of logs)if(hypot(l.x-eye.x,l.z-eye.z)<230)logMesh.setMatrixAt(n++,l.m);logMesh.count=n;logMesh.visible=n>0||!!curtain;logMesh.instanceMatrix.needsUpdate=true}
const toLog=(l,x,z)=>{const dx=l.ex-l.x,dz=l.ez-l.z,t=clamp(((x-l.x)*dx+(z-l.z)*dz)/(dx*dx+dz*dz),0,1);return hypot(x-l.x-dx*t,z-l.z-dz*t)};
// ---- Everything a fish could hide in or a hook could catch on, at one place. Remembered for each square metre.
function structureAt(x,z){
 const i=floor(x),j=floor(z),key=i*8192+j,known=bottom.get(key);if(known)return known;if(bottom.size>30000)bottom.clear();
 const X=i+.5,Z=j+.5,h=-terrain(X,Z),c={weed:0,wood:0,rock:0,drop:0};bottom.set(key,c);if(h<.05)return c;
 c.weed=weedAt(X,Z,h);const cell=(x,z)=>floor(x/32)+floor(z/32)*4096,cells=new Set([cell(X-4,Z-4),cell(X+4,Z-4),cell(X-4,Z+4),cell(X+4,Z+4)]);
 for(const k of cells){
  for(const l of logIndex.get(k)||[])c.wood=max(c.wood,smoothstep(3-toLog(l,X,Z),0,1.9));
  for(const [rx,rz,s,ry]of rockIndex.get(k)||[]){if(ry<.35)c.rock=max(c.rock,.9*smoothstep(s*1.15+1.3-hypot(X-rx,Z-rz),0,1.2))}
 }
 for(const o of ruins){const d=hypot(X-o.x,Z-o.z);if(d<7)if(o.name==='Submerged timber')c.wood=max(c.wood,smoothstep(3.4-d,0,2.2));else c.rock=max(c.rock,smoothstep(7-d,0,3))}
 // Shade under a dock is as good as a fallen tree.
 for(const l of lodges)if(l.dock&&abs(X-l.x)<l.w+2.4&&abs(Z-l.z)<l.d+2.4)c.wood=max(c.wood,.55*(1-smoothstep(max(abs(X-l.x)-l.w,abs(Z-l.z)-l.d),0,2.2)));
 const slope=hypot(terrain(X+4,Z)-terrain(X-4,Z),terrain(X,Z+4)-terrain(X,Z-4))/8;c.drop=smoothstep(slope,.28,.8)*smoothstep(h,1.8,3.6)*(1-smoothstep(h,20,32));return c
}
const structureName=c=>{const k=['weed','wood','rock','drop'].reduce((a,b)=>c[b]>c[a]?b:a);return c[k]<.3?'':{weed:'weeds',wood:'timber',rock:'rocks',drop:'drop-off'}[k]};
// ---- The current: a steady drift for each region, eddies that never run into the bank, a tide on the coast, and the race below the falls.
function currentAt(x,z){
 const F=FISHING.water.flow[region],e=.6,psi=(a,b)=>n2(a*.021+7,b*.021+19)*47,room=smoothstep(-terrain(x,z),.2,2.4),tide=F.tide?cos(simTime/170):1;
 let vx=F.x*tide+F.eddy*(psi(x,z+e)-psi(x,z-e))/(2*e),vz=F.z*tide-F.eddy*(psi(x+e,z)-psi(x-e,z))/(2*e);
 const dx=x-falls.x,dz=z-falls.z,c=cos(falls.a),s=sin(falls.a),along=dx*c+dz*s,across=abs(dz*c-dx*s);
 if(along>-10&&along<110&&across<16){const k=1.15*exp(-max(0,along)/34)*(1-smoothstep(across,4,16));vx+=c*k;vz+=s*k}
 return {x:vx*room,z:vz*room}
}
// It blows the way the rain slants and the mist drifts, and swings a little to either side.
function windVector(){const a=.3+.34*sin(simTime*.0061+region*2),v=wind*FISHING.water.wind_top;return {x:cos(a)*v,z:sin(a)*v}}
const waterClarity=()=>FISHING.water.clarity[region]*(1-FISHING.water.storm_mud*clamp(rain*1.1+storm*.35-.2,0,1));
const waterNow=()=>({light:clamp(ambient,0,1),clarity:waterClarity(),chop:clamp(wind*1.1,0,1),pressure:barometer.now,trend:barometer.trend});
// The barometer moves ahead of the weather, so a falling glass is worth a cast before the rain comes.
function readBarometer(dt,settled=false){
 const P=FISHING.water.pressure,f=forecasts[coming??weather],b=barometer;b.to=lerp(P.fair,P.storm,clamp(.8*f[2]+.3*f[3],0,1));
 b.now=settled?b.to:damp(b.now,b.to,P.drift,dt);b.trend=clamp((b.to-b.now)/6,-3,3)
}
// ---- What can be seen of it.
// Pondweed stands round the viewer wherever the beds are; in shallow water it lies on top in mats.
function weedTexture(){
 return leafTexture(512,1024,(c,w,h)=>{
  c.lineCap='round';for(let i=0;i<46;i++){
   const back=i<20,x0=w*(.5+(rand()-.5)*.4),lean=(rand()-.5)*190,top=30+rand()*460,hue=62+rand()*30,dim=back?.62:1;let x=x0,y=h;c.strokeStyle=`hsl(${hue-14} 26% ${9*dim+rand()*6}%)`;c.lineWidth=2.6;c.beginPath();c.moveTo(x,y);
   const pts=[];for(let k=1;k<=58;k++){const t=k/58;x=x0+lean*t*t+sin(k*.33+i)*6;y=lerp(h,top,t);c.lineTo(x,y);pts.push([x,y,t])}c.stroke();
   // Narrow leaves in whorls, thinner toward the growing tip and brown with silt lower down.
   for(const [px,py,t]of pts)for(const s of [-1,-.55,.5,1]){const l=(23-11*t)*(.65+rand()*.6),a=-.15-rand()*.75;c.strokeStyle=`hsl(${hue-22*(1-t)+rand()*12} ${17+15*t+rand()*8}% ${(9+rand()*8+t*10)*dim}%)`;c.lineWidth=(3.5-1.7*t)*(.7+rand()*.5);c.beginPath();c.moveTo(px,py);c.quadraticCurveTo(px+s*l*.55,py+a*l*.45,px+s*l,py+a*l);c.stroke()}
  }
 },[44,52,24])
}
function matTexture(){
 return leafTexture(384,384,(c,w,h)=>{for(let i=0;i<330;i++){const a=rand()*TAU,r=sqrt(rand())*w*.47,x=w/2+cos(a)*r,y=h/2+sin(a)*r,s=5+rand()*8.6;c.save();c.translate(x,y);c.rotate(rand()*TAU);c.fillStyle=`hsl(${rand()<.16?38+rand()*16:62+rand()*32} ${24+rand()*20}% ${14+rand()*17}%)`;c.beginPath();c.ellipse(0,0,s,s*.46,0,0,TAU);c.fill();c.strokeStyle='rgba(196,196,132,.28)';c.lineWidth=.8;c.beginPath();c.moveTo(-s*.8,0);c.lineTo(s*.8,0);c.stroke();c.restore()}},[64,72,32])
}
// Things that float ride the same waves the water is drawn with.
const glFloat=`{vec3 p=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz;vec2 slope=vec2(0.);float shelter=uRegion==4.?.13+.87*smoothstep(15.,165.,length(p.xz)):1.;p.y=0.;${glWave}transformed.y+=p.y;}`;
function makeHabitat(){
 fellTrees();const leafy=(map,vs,cut)=>decorate(new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:cut}),vs,'','','',{soft:true});
 const weed=new T.InstancedMesh(crossCards(2,1,4,1.6),leafy(weedTexture(),`{float far=distance(instanceMatrix[3].xz,uEye.xz);transformed*=1.-smoothstep(34.,44.,far);float s=uv.y*uv.y;transformed.xz+=s*vec2(.16*sin(uTime*.9+instanceMatrix[3].x*.8+uv.y*2.),.13*cos(uTime*.7+instanceMatrix[3].z*.7+uv.y*1.7));}`,.3),2600);
 const flatCard=new T.PlaneGeometry(1,1);flatCard.rotateX(-PI/2);const mats=new T.InstancedMesh(flatCard,leafy(matTexture(),`transformed*=1.-smoothstep(46.,60.,distance(instanceMatrix[3].xz,uEye.xz));`+glFloat,.35),900);
 for(const o of [weed,mats]){o.setColorAt(0,col(1));o.count=0;o.frustumCulled=false;o.receiveShadow=true;world.add(o)}
 // Weeds stand below the surface, so the mirror has no use for them.
 weed.layers.set(1);camera.layers.enable(1);
 // Rafts of leaves and sticks. The simulation says where they are.
 const raft=group(null),leaf=[0x6d5a2a,0x59652c,0x7c4a22,0x4a4a22].map(c=>std(c,.9,0,{side:T.DoubleSide})),R=rng(31);
 for(let i=0;i<26;i++){const a=R()*TAU,r=sqrt(R())*.92,l=mesh(raft,flatCard,leaf[i%4],cos(a)*r,.012+.02*R(),sin(a)*r);l.scale.set(.1+.1*R(),1,.06+.05*R());l.rotation.set(.25*(R()-.5),R()*TAU,.25*(R()-.5))}
 for(let i=0;i<5;i++){const a=R()*TAU,x=(R()-.5)*.9,z=(R()-.5)*.9,l=.35+.4*R();rod(raft,0x4a3a28,[x-cos(a)*l,.02,z-sin(a)*l],[x+cos(a)*l,.03+.04*R(),z+sin(a)*l],.013,.007,6)}batch(raft);
 const rafts=raft.children.map(m=>{const o=new T.InstancedMesh(m.geometry,m.material,FISHING.events.debris.count);o.count=0;o.frustumCulled=false;world.add(o);return o});
 // Baitfish that jump clear when something chases them up, and flecks that show which way the top of the water is going.
 const P=[],I=[],n=7;for(let i=0;i<=n;i++){const t=i/n,h=.19*pow(sin(PI*min(1,t*1.06+.04)),.8)+(t>.93?.1:0);P.push(.5-t,h*.5,0,.5-t,-h*.5,0,.5-t,0,.05*sin(PI*t),.5-t,0,-.05*sin(PI*t));if(i<n){const k=i*4;for(const [a,b]of [[0,2],[2,1],[1,3],[3,0]])I.push(k+a,k+b,k+4+a,k+b,k+4+b,k+4+a)}}
 const bait=new T.InstancedMesh(geometry(P,I),std(0xdfe9ec,.2,.6,{side:T.DoubleSide}),120),fleck=new T.InstancedMesh(new T.CircleGeometry(1,6).rotateX(-PI/2),std(0xd9d4bd,.9,0,{side:T.DoubleSide}),190);
 for(const o of [bait,fleck]){o.count=0;o.frustumCulled=false;o.castShadow=false;world.add(o)}
 habitat={weed,mats,rafts,bait,fleck,at:vec(1e6),flecks:Array.from({length:190},()=>({x:1e6,z:0,vx:0,vz:0,s:.012+.02*R()})),turn:0,veg:-1,patter:0}
}
const _fq=new T.Quaternion(),_fe=new T.Euler();
function placeWeeds(eye){
 placeLogs(eye);const H=habitat,v=prefs.vegetation,S=[2.1,1.6,1.28,1.05][v],n=ceilTo(44/S),ex=floor(eye.x/S),ez=floor(eye.z/S);H.at.copy(eye);H.veg=v;let a=0,b=0;
 const put=(o,i,x,y,z,t,w,h,k)=>{o.setMatrixAt(i,_m.compose(_p.set(x,y,z),_q.setFromAxisAngle(_y,t),_s.set(w,h,w)));o.setColorAt(i,_c.setRGB(k*1.06,k,k*.86))};
 if(FISHING.water.weeds[region])for(let j=-n;j<=n;j++)for(let i=-n;i<=n;i++){
  if(i*i+j*j>n*n)continue;const cx=ex+i,cz=ez+j,k=((cx*73856093)^(cz*19349663))&65535,h1=lut[k],h2=lut[(k+977)&65535],h3=lut[(k+4211)&65535],x=(cx+h1)*S,z=(cz+h2)*S,h=-terrain(x,z);
  if(h<.5||h>4.8)continue;const w=weedAt(x,z,h);if(w<.18+.5*h3)continue;
  if(a<2600){const tall=min(h-.05,(.9+2.4*w)*(.6+.55*h1));put(H.weed,a++,x,-h-.08,z,h2*TAU,.8+.5*h3,tall,.7+.55*h2)}
  if(h<2.7&&w>.5+.4*h1&&b<900)put(H.mats,b++,x+h3-.5,.018,z+h1-.5,h2*TAU,1.1+1.3*h3,1,.75+.5*h1)
 }
 for(const [o,c]of [[H.weed,a],[H.mats,b]]){o.count=c;o.visible=c>0||!!curtain;o.instanceMatrix.needsUpdate=true;o.instanceColor.needsUpdate=true}
}
// Once a frame: weeds round the viewer, drifting things, and any boil.
function tendHabitat(dt){
 const H=habitat;if(!H)return;const eye=camera.position,W=angling.water;if(dist(eye,H.at)>5||H.veg!==prefs.vegetation)placeWeeds(eye);
 W.debris.forEach((d,i)=>{const y=wave(d.x,d.z)+.005;_m.compose(_p.set(d.x,y,d.z),_fq.setFromEuler(_fe.set((wave(d.x,d.z+.5)-y)*1.6,d.turn,-(wave(d.x+.5,d.z)-y)*1.6)),_s.setScalar(d.r*1.15));for(const o of H.rafts)o.setMatrixAt(i,_m)});
 for(const o of H.rafts){o.count=W.debris.length;o.instanceMatrix.needsUpdate=true}
 // Flecks: a few at a time ask how fast the water moves where they are.
 let n=0;const slow=prefs.vegetation<1?90:190;for(let i=0;i<slow;i++){
  const f=H.flecks[i];if(hypot(f.x-eye.x,f.z-eye.z)>26){const a=random()*TAU,r=f.x>9e5?26*sqrt(random()):19+6*random();f.x=eye.x+cos(a)*r;f.z=eye.z+sin(a)*r;f.vx=f.vz=0;f.new=true}
  if(f.new||(i+H.turn)%24===0){const v=angling.flowAt(f.x,f.z);f.vx=v.x;f.vz=v.z;f.ok=terrain(f.x,f.z)<-.2;f.new=false}
  f.x+=f.vx*dt;f.z+=f.vz*dt;if(!f.ok||under)continue;H.fleck.setMatrixAt(n++,_m.compose(_p.set(f.x,wave(f.x,f.z)+.008,f.z),_q.setFromAxisAngle(_y,i),_s.set(f.s*1.5,1,f.s)))
 }H.turn++;H.fleck.count=n;H.fleck.instanceMatrix.needsUpdate=true;
 // A boil: silver fish skipping out of torn water while something larger swirls beneath them.
 let k=0;for(const b of W.boils){
  const near=dist(b,eye);if(near>120)continue;const go=smoothstep(b.t,0,2.5)*(1-smoothstep(b.t,b.lasts-4,b.lasts));
  for(let i=0;i<56&&k<120;i++){
   const T0=.62+.3*lut[i*37&65535],c=(now+i*.37)/T0,u=c%1,s=floor(c)*131+i*977,q=lut[s&65535],a=lut[s+311&65535]*TAU,r=b.r*.8*pow(lut[s+619&65535],.8);if(q>.6*go+.1)continue;
   const L=.45+.7*q,x=b.x+cos(a)*r+cos(a*3)*L*(u-.5),z=b.z+sin(a)*r+sin(a*3)*L*(u-.5),y=wave(x,z)+(.2+.62*q)*sin(PI*u)-.03;H.bait.setMatrixAt(k++,_m.compose(_p.set(x,y,z),_fq.setFromEuler(_fe.set(.5*sin(c*9),-a*3,.95*cos(PI*u),'YXZ')),_s.setScalar(.2+.11*q)))
  }
  if(dt>0){
   // Densest in the middle: hard little splashes, a haze of fine spray over them, and foam that never settles.
   const m=[.4,.7,1,1.2][prefs.water]*go,spot=()=>{const a=random()*TAU,r=b.r*.75*random();return [b.x+cos(a)*r,b.z+sin(a)*r,a]};
   for(let i=floor(dt*130*m+random());i>0;i--){const [x,z]=spot(),y=wave(x,z)+.01,big=.55+random();for(let j=0;j<8;j++)drop(x,y,z,(random()-.5)*1.7*big,(1.1+2.5*random())*big,(random()-.5)*1.7*big,.015+.03*random()*random()*big)}
   for(let i=floor(dt*9*m+random());i>0;i--){const [x,z]=spot();drop(x,wave(x,z)+.12,z,0,.5+.6*random(),0,-(.16+.2*random()))}
   if(random()<dt*30*go){const [x,z,a]=spot();wake.push([x,z,now,cos(a),sin(a),.5,.34+.5*random()])}
   if(random()<dt*2.6*go){const [x,z]=spot();splash({x,z},.55+.7*random(),false);if(near<60)sfx('slap',.45*(1-near/70))}
  }
  if(near<70&&(H.patter-=dt)<0){H.patter=.09;if(audio)playTone(mixer.lake,1700+900*random(),.05,.05*go*(1-near/75),'noise',700,0,clamp(sin(angle(player.pos,b)-look),-1,1)*.7)}
 }H.bait.count=k;H.bait.visible=k>0||!!curtain;if(k)H.bait.instanceMatrix.needsUpdate=true
}
