// The great net of the Beast Catcher. Whoever stands at the launcher in the bow holds a button down to build up pressure, and lets go: four harpoons on rocket motors
// carry the corners out and apart, the net opens in the air, comes down over whatever lies there, and is drawn shut underneath it. It is a real cloth, some 1400 knots
// that pull on each other (netStep). It falls on a body that is given as a row of sections, and once it is shut it moves with that body. What it can hold, and what
// happens then, is said by a quarry: see anglerQuarry in 10k-angler.js and whaleQuarry in 10n-whale.js.
const NET={side:104,n:36,meshes:72,near:46,far:140,charge:1.9,high:22,reload:7};
const net={on:false,sat:0,k:0,held:false,state:'ready',t:0,mesh:null,mid:vec(),goal:vec(),from:vec(),way:vec(),side:vec(),reach:[0,0],T:2,quarry:null,touch:0,out:0,most:1,pull:0,jerk:0,next:0,ring:null,seen:vec(),idle:0,spot:'',wet:0};
const gunning=()=>net.on&&!!boat?.net&&player.state==='deck',netBusy=()=>!!boat?.net&&['close','fight','haul','shown'].includes(net.state);
function netTo(s){net.state=s;net.t=0}
// ---- A body as a row of sections from head to tail, in metres behind its own origin: the middle, two axes, and how far the skin lies above, below and beside it.
const SECT=26,sections=()=>({from:0,to:1,at:vec(),f:vec(1,0,0),c:Array.from({length:SECT},()=>vec()),y:Array.from({length:SECT},()=>vec()),z:Array.from({length:SECT},()=>vec()),up:new Float32Array(SECT),down:new Float32Array(SECT),wide:new Float32Array(SECT)});
const _sx=vec(),_bl={s:0,ly:0,lz:0,along:0,up:1,down:1,wide:1,c:vec(),y:vec(),z:vec()};
function sectionAt(S,s,o=_bl){
 const k=clamp((s-S.from)/(S.to-S.from),0,1)*(SECT-1),i=min(SECT-2,floor(k)),t=k-i;o.s=s;o.c.lerpVectors(S.c[i],S.c[i+1],t);o.y.lerpVectors(S.y[i],S.y[i+1],t);o.z.lerpVectors(S.z[i],S.z[i+1],t);o.up=lerp(S.up[i],S.up[i+1],t);o.down=lerp(S.down[i],S.down[i+1],t);o.wide=lerp(S.wide[i],S.wide[i+1],t);return o
}
// Where a point is, seen from the body: how far back, how high over its middle and how far aside.
function bodyLocal(S,x,y,z,o=_bl){
 let s=-((x-S.at.x)*S.f.x+(y-S.at.y)*S.f.y+(z-S.at.z)*S.f.z);
 for(let i=0;i<2;i++){sectionAt(S,s,o);_sx.crossVectors(o.y,o.z);o.along=(x-o.c.x)*_sx.x+(y-o.c.y)*_sx.y+(z-o.c.z)*_sx.z;if(!i)s=clamp(s-o.along,S.from,S.to)}
 const dx=x-o.c.x,dy=y-o.c.y,dz=z-o.c.z;o.ly=dx*o.y.x+dy*o.y.y+dz*o.y.z;o.lz=dx*o.z.x+dy*o.z.y+dz*o.z.z;return o
}
// The hull against such a body: whatever overlaps is pushed back out along the shortest way, and speed toward it is lost.
function bodyBerth(S,dt){
 const b=boat;if(player.state==='foot'&&b.anchor&&dist(b.pos,S.at)>200)return;let worst=0,nx=0,nz=0;
 for(let i=0;i<SECT;i++){const c=S.c[i],R=max(S.up[i],S.wide[i],S.down[i]);if(abs(c.y)>=R)continue;const r=sqrt(R*R-c.y*c.y)*.94,H=hullOff(c),g=H.gap-r;if(g<worst){worst=g;nx=H.x;nz=H.z}}
 if(worst>=0)return;const push=min(-worst,max(6*dt,-worst*min(1,dt*9)));b.pos.x-=nx*push;b.pos.z-=nz*push;b.old.x-=nx*push;b.old.z-=nz*push;const v=b.v.x*nx+b.v.z*nz;if(v>0){if(v>1.6&&b.cool<0){b.cool=3;shake=max(shake,min(.06,.012+v*.005));sfx('thud',min(1,.3+v*.08))}b.v.x-=nx*v*1.15;b.v.z-=nz*v*1.15}
}
// ---- The cloth
function makeNet(){
 const n=NET.n+1,N=n*n,cell=NET.side/NET.n,L=[],R=[],id=(i,j)=>i+j*n,uv=new Float32Array(N*2),I=[],rim=new Uint8Array(N);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const a=id(i,j);uv[a*2]=i/NET.n*NET.meshes;uv[a*2+1]=j/NET.n*NET.meshes;rim[a]=!i||!j||i===n-1||j===n-1?1:0;
  if(i<n-1){L.push(a,a+1);R.push(cell)}if(j<n-1){L.push(a,a+n);R.push(cell)}if(i<n-1&&j<n-1){L.push(a,a+n+1,a+1,a+n);R.push(cell*1.43,cell*1.43);I.push(a,a+1,a+n,a+1,a+n+1,a+n)}
 }
 Object.assign(net,{N,P:new Float32Array(N*3),Q:new Float32Array(N*3),B:new Float32Array(N*3),L:new Uint16Array(L),R:new Float32Array(R),rim,corners:[id(0,0),id(n-1,0),id(0,n-1),id(n-1,n-1)]});
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(N*3),3).setUsage(T.DynamicDrawUsage));g.setAttribute('normal',new T.BufferAttribute(new Float32Array(N*3),3).setUsage(T.DynamicDrawUsage));g.setAttribute('aGrid',new T.BufferAttribute(uv,2));g.setIndex(I);
 // Every rope is drawn by the shader: never thinner than the eye can follow, thick along the edge, with a knot wherever two of them cross.
 const cut=`vec2 nf=fwidth(vGrid),nd=abs(fract(vGrid-.5)-.5),ne=min(vGrid,${NET.meshes.toFixed(1)}-vGrid),nw=max(vec2(.043),min(nf*.6,vec2(.21)));if(ne.x<.5)nw.x=max(nw.x,.15);if(ne.y<.5)nw.y=max(nw.y,.15);
  float nk=max(step(nd.x,nw.x),step(nd.y,nw.y));if(nk<.5&&length(nd)>.1)discard;`;
 const rope=decorate(std(0xffffff,.9,0,{side:T.DoubleSide}),'vGrid=aGrid;',cut+`{bool up=nd.x/nw.x<nd.y/nw.y;float across=up?nd.x/nw.x:nd.y/nw.y,run=up?vGrid.y:vGrid.x,far=smoothstep(.06,.2,max(nf.x,nf.y));
   float ply=.5+.5*sin(run*42.+(up?fract(vGrid.x-.5)-.5:fract(vGrid.y-.5)-.5)*46.);diffuseColor.rgb=mix(vec3(.34,.27,.165),vec3(.62,.53,.36),mix(ply,.55,far))*mix(1.-.62*min(1.,across*across),.82,far)*(.82+.3*texture(uNoise,vGrid*.07).r);diffuseColor.rgb*=1.-.42*uSoaked;}`,'','uniform float uSoaked;varying vec2 vGrid;',{vhead:'attribute vec2 aGrid;varying vec2 vGrid;'});
 const soaked=net.soaked={value:0},base=rope.onBeforeCompile;rope.onBeforeCompile=s=>{base(s);s.uniforms.uSoaked=soaked};rope.customProgramCacheKey=()=>'greatnet';
 const shade=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});shade.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 aGrid;varying vec2 vGrid;').replace('#include <begin_vertex>','#include <begin_vertex>\nvGrid=aGrid;');s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vGrid;').replace('#include <map_fragment>',cut)};shade.customProgramCacheKey=()=>'greatnetshade';
 const root=net.root=group(scene),o=net.mesh=mesh(root,g,rope);o.customDepthMaterial=shade;o.frustumCulled=false;
 // Floats along the edge and in rows across it.
 const F=net.floatAt=[];for(let i=0;i<N;i++){const x=i%n,y=floor(i/n);if(rim[i]&&(x+y)%2===0||x%6===0&&y%6===0&&!rim[i])F.push(i)}
 net.floats=new T.InstancedMesh(new T.SphereGeometry(1,14,10),decorate(std(0xe2571c,.55)),F.length);net.floats.frustumCulled=false;net.floats.castShadow=true;root.add(net.floats);
 // The harpoons in flight, each with a flame behind it.
 const flame=flat(0xffffff,{vertexColors:true,side:T.DoubleSide,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false});net.darts=net.corners.map(()=>{const h=group(root),m=harpoon(h);m.scale.setScalar(1.5);batch(m);const f=group(h);for(const [r,l,c]of [[.26,3.4,[1,.34,.06]],[.15,2.1,[1,.78,.42]]]){const g=new T.ConeGeometry(r,l,14,6,true).rotateX(PI/2).translate(0,0,l/2),Z=g.attributes.position,C=[];for(let i=0;i<Z.count;i++){const k=(1-Z.getZ(i)/l)**1.6;C.push(c[0]*k,c[1]*k,c[2]*k)}g.setAttribute('color',new T.Float32BufferAttribute(C,3));mesh(f,g,flame,0,0,0,false)}h.userData={f,was:vec()};return h});
 net.lines=[0,1].map(()=>{const n=30,m=6,I=[],g=new T.BufferGeometry();for(let i=0;i<n;i++)for(let j=0;j<m;j++){const a=i*(m+1)+j;I.push(a,a+1,a+m+1,a+1,a+m+2,a+m+1)}g.setAttribute('position',new T.BufferAttribute(new Float32Array((n+1)*(m+1)*3),3).setUsage(T.DynamicDrawUsage));g.setAttribute('normal',new T.BufferAttribute(new Float32Array((n+1)*(m+1)*3),3).setUsage(T.DynamicDrawUsage));g.setIndex(I);const o=mesh(root,g,decorate(std(0x9b8a63,.9)));o.frustumCulled=false;return o});
 net.ring=mesh(scene,new T.RingGeometry(.972,1,110).rotateX(-PI/2),new T.MeshBasicMaterial({color:0xffcf8a,transparent:true,opacity:.75,depthWrite:false,side:T.DoubleSide}),0,0,0,false);net.ring.renderOrder=9;net.ring.visible=false;
 root.traverse(o=>{if(o.isMesh)o.geometry.keep=o.material.keep=true});net.body=sections();net.warm=8
}
// One step of the cloth. Rope can only pull. Over the water the air carries the wide meshes, under it the lead in the edge goes down first.
function netStep(h){
 const {N,P,Q,L,R,rim,corners,state}=net,fly=state==='fly',S=net.quarry&&net.near?net.body:null,shut=state==='close',top=62*h;
 for(let i=0,k=0;i<N;i++,k+=3){
  const x=P[k],y=P[k+1],z=P[k+2],e=rim[i];let vx=clamp(x-Q[k],-top,top),vy=clamp(y-Q[k+1],-top,top),vz=clamp(z-Q[k+2],-top,top);Q[k]=x;Q[k+1]=y;Q[k+2]=z;
  if(y>.08){const d=e?.997:.99;vx*=d;vz*=d;vy=vy*(e?.9975:.9955)-9.81*h*h}else{vx*=.95;vz*=.95;vy=vy*.9-(e?.46:.12)*h}
  P[k]=x+vx;P[k+1]=y+vy;P[k+2]=z+vz
 }
 if(fly)for(let c=0;c<4;c++){const q=net.dartAt[c],k=corners[c]*3;P[k]=q.x;P[k+1]=q.y;P[k+2]=q.z}
 if(shut)drawShut(h);
 const hold=fly?1:0;
 for(let pass=0;pass<4;pass++)for(let l=0,m=R.length;l<m;l++){
  const q=pass&1?m-1-l:l,a=L[q*2]*3,b=L[q*2+1]*3,dx=P[b]-P[a],dy=P[b+1]-P[a+1],dz=P[b+2]-P[a+2],d2=dx*dx+dy*dy+dz*dz,r=R[q];if(d2<=r*r)continue;
  const wa=rim[a/3]?hold&&corners.includes(a/3)?0:.45:1,wb=rim[b/3]?hold&&corners.includes(b/3)?0:.45:1,d=sqrt(d2),f=(d-r)/d/(wa+wb||1),fa=f*wa,fb=f*wb;P[a]+=dx*fa;P[a+1]+=dy*fa;P[a+2]+=dz*fa;P[b]-=dx*fb;P[b+1]-=dy*fb;P[b+2]-=dz*fb
 }
 if(!S)return;let hits=0,inside=0;
 for(let i=0,k=0;i<N;i++,k+=3){
  const o=bodyLocal(S,P[k],P[k+1],P[k+2]);if(!rim[i])inside++;if(abs(o.along)>2.6)continue;const u=(o.ly>0?o.up:o.down)+.32,w=o.wide+.32,r=hypot(o.ly/u,o.lz/w);if(r>=1)continue;if(!rim[i])hits++;
  // Out the shortest way: round the body, or off the end of its nose.
  if(o.s<S.from+(1-r)*w*.8&&o.s<S.from+6){P[k]+=S.f.x*(o.s-S.from+.6);P[k+1]+=S.f.y*(o.s-S.from+.6);P[k+2]+=S.f.z*(o.s-S.from+.6)}
  else{const g=1/max(.06,r),ly=r<.06?u:o.ly*g,lz=o.lz*g;P[k]=o.c.x+o.y.x*ly+o.z.x*lz;P[k+1]=o.c.y+o.y.y*ly+o.z.y*lz;P[k+2]=o.c.z+o.y.z*ly+o.z.z*lz;const X=_sx.crossVectors(o.y,o.z);P[k]+=X.x*o.along;P[k+1]+=X.y*o.along;P[k+2]+=X.z*o.along}
  Q[k]=lerp(Q[k],P[k],.62);Q[k+1]=lerp(Q[k+1],P[k+1],.62);Q[k+2]=lerp(Q[k+2],P[k+2],.62)
 }
 net.touch=hits/inside
}
// The line in the edge is hauled in: both sides go down and round and meet under the belly, and what hangs past the head or the tail is pulled back over it.
function drawShut(h){
 const {N,P,Q,rim,body:S}=net,v=19*h,long=S.to-S.from;
 for(let i=0,k=0;i<N;i++,k+=3){
  if(!rim[i])continue;const o=bodyLocal(S,P[k],P[k+1],P[k+2]),w=o.ly<0?1:smoothstep(abs(o.lz),o.wide*.3,o.wide*.95);if(w<.02)continue;const s=clamp(o.s,S.from+.13*long,S.to-.3*long),X=_sx.crossVectors(o.y,o.z);
  // Down past the flank first, then in under the keel.
  const beside=abs(o.lz)>o.wide*.35&&o.ly>-o.down*.7,ty=-o.down*1.06-.5,tz=beside?Math.sign(o.lz)*max(o.wide*1.12,abs(o.lz)*.9):0,dx=(o.s-s)-o.along,dy=ty-o.ly,dz=tz-o.lz,d=hypot(dx,dy,dz),m=min(1,v*w/max(.01,d));
  const mx=dx*m,my=dy*m,mz=dz*m;P[k]+=X.x*mx+o.y.x*my+o.z.x*mz;P[k+1]+=X.y*mx+o.y.y*my+o.z.y*mz;P[k+2]+=X.z*mx+o.y.z*my+o.z.z*mz;Q[k]=lerp(Q[k],P[k],.3);Q[k+1]=lerp(Q[k+1],P[k+1],.3);Q[k+2]=lerp(Q[k+2],P[k+2],.3)
 }
}
// From here on every knot keeps its place on the body. B holds how far back it lies, how high and how far aside.
function bindNet(){const {N,P,B,body:S}=net;for(let k=0;k<N*3;k+=3){const o=bodyLocal(S,P[k],P[k+1],P[k+2]);B[k]=o.s-o.along;B[k+1]=o.ly;B[k+2]=o.lz}net.bound=true}
function followBody(){
 const {N,P,Q,B,body:S,state}=net,give=state==='fight'?.4:.14,tight=.7*smoothstep(net.t,0,1.6);
 for(let i=0,k=0;i<N;i++,k+=3){
  const s=B[k],o=sectionAt(S,s),u=(B[k+1]>0?o.up:o.down)+.3,w=o.wide+.3,r=hypot(B[k+1]/u,B[k+2]/w)||1,q=(r>1?lerp(1,1/r,tight*(net.rim[i]?.4:1)):1)*(1+give*.05*(1+sin(now*7+i*.7+s*.3))),X=_sx.crossVectors(o.y,o.z),past=clamp(s,S.from,S.to)-s;
  const x=o.c.x+X.x*past+o.y.x*B[k+1]*q+o.z.x*B[k+2]*q,y=o.c.y+X.y*past+o.y.y*B[k+1]*q+o.z.y*B[k+2]*q,z=o.c.z+X.z*past+o.y.z*B[k+1]*q+o.z.z*B[k+2]*q;Q[k]=P[k]=x;Q[k+1]=P[k+1]=y;Q[k+2]=P[k+2]=z
 }
}
// ---- At the launcher
function atLauncher(){
 const b=boat;if(!b?.net||!onDeck()||net.on||tool>1||!idle()||photo||under)return false;
 const l=player.local,dx=-l.x,dz=GUN.z+1.6-l.z,a=atan2(dx,-dz)+b.yaw;return l.z<GUN.z+6.4&&abs(wrap(a-look))<.75
}
function takeLauncher(){
 if(!boat.net||!onDeck()||!idle())return;notify('',0);tool=0;sonarOn=photo=false;net.on=true;net.sat=0;net.k=0;net.held=false;pitch=clamp(pitch,-.06,.12);player.v.setScalar(0);sfx('step');sfx('switch');
 notify(net.state==='ready'?'The net is ready   ·   Hold LMB, and let go when the ring is over it':'The net is still coming in',3.4)
}
function leaveLauncher(){
 if(!net.on)return;if(netBusy())return notify('It is in the net   ·   Bring it in first');net.on=false;net.held=false;net.k=0;player.eye=1.68;player.local.set(-1.12,boat.deck,GUN.z+4.4);pitch=-.12;camSnap=true;sfx('step')
}
function netReset(){
 const q=net.quarry;Object.assign(net,{on:false,sat:0,k:0,held:false,quarry:null,bound:false,near:false,touch:0,pull:0,wet:0});netTo('ready');if(net.root){net.root.visible=false;net.ring.visible=false}if(q&&(!boat?.net||q===whaleQuarry))q.lost?.()
}
// Everything with two buttons: pressure on the left one, and once there is something in the net, the winch.
function netInput(button,down){
 if(button){if(down&&net.held){net.held=false;net.k=0;sfx('tick')}return}
 if(net.state==='ready'){if(down){net.held=true;net.k=0;sfx('winch',.12)}else if(net.held){net.held=false;fireNet()}}
 else{net.held=down;if(down&&['drape','back','load','fly'].includes(net.state))notify('The net is out   ·   Wait until it is back in',1.6)}
}
// The eye stays right behind the ring sight, however the launcher is tipped.
const GUNEYE={up:.74,back:1.5};
function standAtGun(p,b,dt){
 if(showcase)return;net.sat=min(1,net.sat+dt*2);const t=boat.net.tip,r=GUNEYE.back*cos(t)+GUNEYE.up*sin(t),a=b.net.yaw,x=-sin(a)*r,z=GUN.z+cos(a)*r,y=GUN.up+GUN.pivot+GUNEYE.up*cos(t)-GUNEYE.back*sin(t);
 look=b.yaw+clamp(wrap(look-b.yaw),-1.9,1.9);pitch=clamp(pitch,-.42,.5);p.v.setScalar(0);p.jump=p.vy=0;const k=net.sat<1?6.5:40;p.local.x=damp(p.local.x,x,k,dt);p.local.z=damp(p.local.z,z,k,dt);p.eye=damp(p.eye,y,net.sat<1?5.5:40,dt)
}
function poseLauncher(b,dt){
 const G=b.net;if(!G)return;const on=gunning(),yaw=on?wrap(look-b.yaw):0,tip=on?pitch:-.02,rate=on?net.sat<1?6:60:1.6;G.yaw+=wrap(yaw-G.yaw)*(1-exp(-dt*rate));G.tip=damp(G.tip,tip,rate,dt);G.kick=damp(G.kick,0,5,dt);G.turret.rotation.y=-G.yaw;G.gun.rotation.x=G.tip+.03*G.kick;G.gun.position.z=.22*G.kick;
 const full=net.state==='ready'?1:net.state==='load'?smoothstep(net.t,NET.reload*.45,NET.reload*.92):0;G.pack.visible=full>.02;G.pack.scale.setScalar(max(.05,full));G.darts.visible=net.state==='ready'||net.state==='load'&&net.t>NET.reload*.6;G.darts.position.z=net.state==='load'?.9*(1-smoothstep(net.t,NET.reload*.6,NET.reload*.95)):0;
 G.spin+=dt*net.reel;G.drum.rotation.x=G.spin
}
function handsOnGun(b){
 if(!gunning()||net.sat<.75||showcase||under||photo)return false;const G=b.net;b.root.updateMatrixWorld(true);
 G.grips.forEach((at,i)=>{const h=b.grips[i],s=i?1:-1,grip=barGrip(21,{tilt:16,thumb:'over'}),q=_nhq.setFromRotationMatrix(_nhm.copy(b.root.matrixWorld).invert().multiply(G.gun.matrixWorld)),f=vec(0,1,0).applyQuaternion(q),n=vec(-s*.5,-.08,-.86).normalize().applyQuaternion(q);
  seatBar(h,grip,b.root.worldToLocal(G.gun.localToWorld(at.clone())),f,n);if(h.pose!==grip.pose)poseHand(h,grip.pose);const e=vec(s*.34,-.5,.16).applyQuaternion(q).add(_nhv.set(player.local.x,b.deck+player.eye,player.local.z));aimArm(h,e.sub(h.g.position).applyQuaternion(h.g.quaternion.clone().invert()))});return true
}
const _nhq=new T.Quaternion(),_nhm=new T.Matrix4(),_nhv=vec();
// Where it will come down: the longer the button is held, the farther. What lies there is led, so that a beast on the move swims under it.
function netAim(){
 const b=boat,R=lerp(NET.near,NET.far,net.k),g=b.point(0,GUN.z).addScaledVector(forward(look),R);g.y=0;net.fair=null;const q=quarryNow();let near=1e9;
 if(q){q.sections(net.body);const L=q.lead(netTime(R)+NETFALL);for(const f of [.3,.42,.54]){const o=sectionAt(net.body,lerp(net.body.from,net.body.to,f));_nhv.set(o.c.x+L.x,0,o.c.z+L.z);const d=dist(_nhv,g);if(d<near){near=d;net.fair=_naf.copy(_nhv)}}}
 net.good=near<30;net.off=near;return g
}
// How long it is on its way, and how long it then takes to come down on something that lies low in the water.
const _naf=vec(),netTime=R=>1.05+R*.0085,NETFALL=1.9;
function fireNet(){
 const b=boat;if(!net.mesh)makeNet();const g=net.goal.copy(netAim());net.k=0;
 // A little help: a throw that is nearly right is drawn in toward the middle of the beast.
 const help=game.mode==='Simulation'?0:game.mode==='Arcade'?.8:.6;if(net.good&&net.fair)g.lerp(net.fair,help);
 b.root.updateMatrixWorld(true);const G=b.net;net.from.set(0,0,-1.6);G.gun.localToWorld(net.from);net.way.copy(forward(angle(net.from,g)));net.side.copy(right(angle(net.from,g)));const R=net.range=dist(net.from,g),half=NET.side/2;net.T=netTime(R);net.reach=[min(half,R-13),half];net.dartAt??=net.corners.map(()=>vec());
 const up=vec(0,1,0),dir=net.dir=vec(0,0,-1).transformDirection(G.gun.matrixWorld),{P,Q,N}=net,n=NET.n+1;for(let i=0;i<N;i++){const u=(i%n)/NET.n-.5,v=floor(i/n)/NET.n-.5,k=i*3,j=.05;P[k]=net.from.x+net.side.x*u*.6+(random()-.5)*j;P[k+1]=net.from.y+v*.5+(random()-.5)*j;P[k+2]=net.from.z+net.side.z*u*.6+(random()-.5)*j;for(let c=0;c<3;c++)Q[k+c]=P[k+c]-[dir.x,dir.y+.12,dir.z][c]*46/120}
 for(const d of net.darts)d.userData.was.copy(net.from);net.root.visible=net.mesh.visible=true;net.quarry=quarryNow();net.touch=net.grip=net.flat=net.splashed=0;net.bound=net.near=net.open=net.fell=false;net.wet=0;netTo('fly');dartsNow(0);
 G.kick=1;sfx('netgun');sfx('burst',.4);shake=max(shake,.05);b.vp-=.35;b.v.addScaledVector(net.way,-.7);for(let i=0;i<46;i++)drop(net.from.x+(random()-.5)*.7,net.from.y+(random()-.5)*.7,net.from.z+(random()-.5)*.7,net.way.x*(2+7*random())+(random()-.5)*3,(random()-.3)*2.4,net.way.z*(2+7*random())+(random()-.5)*3,-(.3+.6*random()))
}
// The four corners on their way: out of the barrels, up, and apart until the net is stretched flat over its goal.
function dartsNow(t){
 const s=clamp(t/net.T,0,1),go=1-(1-s)**1.75,open=smoothstep(s,.05,.97),lie=smoothstep(s,.12,.72),x=lerp(net.from.x,net.goal.x,go),z=lerp(net.from.z,net.goal.z,go),y=net.from.y+(NET.high-net.from.y)*sin(min(1,s*1.08)*PI/2)+4*sin(PI*s);
 net.corners.forEach((_,c)=>{const a=c&1?1:-1,b=c>1?1:-1,w=lerp(.33,NET.side/2,open),l=lerp(.3,net.reach[b<0?0:1],open),q=net.dartAt[c];q.set(x+net.side.x*a*w+net.way.x*b*l*lie,y+b*l*(1-lie)*.5,z+net.side.z*a*w+net.way.z*b*l*lie)});return s
}
// ---- What there is to catch. Only what is bigger than anything Mythical is worth a net.
const quarryNow=()=>[whaleQuarry,anglerQuarry].find(q=>q.up())||null;
function netSwim(dt){
 const b=boat;net.reel=0;if(!b?.net){if(net.root?.visible)net.root.visible=false;if(net.ring)net.ring.visible=false;if(net.on||net.state!=='ready')netReset();return}if(!net.mesh)makeNet();
 const s=net,S=s.body;s.t+=dt;if(s.warm>0){s.warm--;s.root.visible=true;s.P.fill(0);for(let i=1;i<s.P.length;i+=3)s.P[i]=-60;drawNet(dt)}
 // Pressure, and the ring that shows where the net would open.
 if(s.held&&s.state==='ready'&&gunning()){const was=s.k;s.k=min(1,s.k+dt/NET.charge);if(floor(was*9)!==floor(s.k*9))sfx('tick')}
 {const on=s.held&&s.state==='ready'&&gunning(),g=on||gunning()&&s.state==='ready'?netAim():null;if(on)s.seen.copy(g);s.ring.visible=on&&prefs.assist&&game.mode!=='Simulation'&&!panel;if(s.ring.visible){s.ring.position.set(g.x,.5,g.z);s.ring.scale.setScalar(NET.side*.46);s.ring.material.color.set(s.good?0x7dffb0:0xffcf8a)}}
 if(s.warm>0){s.ring.position.copy(b.pos).setY(-40);s.ring.visible=true}
 if(s.state==='ready')return;const q=s.quarry;if(q&&!q.here()){if(s.bound||['close','fight','haul'].includes(s.state)){s.bound=false;netTo('back')}s.quarry=null}
 if(s.quarry){s.quarry.sections(S);s.near=true}else s.near=false;
 if(s.state==='shown'){followBody();return drawNet(dt)}
 const h=1/120;s.left=min(5*h,(s.left||0)+dt);
 while(s.left>=h){s.left-=h;s.clock=(s.clock||0)+h;if(s.state==='fly'){const e=dartsNow(s.t);if(e>=1){netTo('drape');for(let i=1;i<s.P.length;i+=3)s.Q[i]=s.P[i]+(s.rim[(i-1)/3]?13:10)*h}}if(!s.bound&&s.state!=='load'){carry(S);netStep(h)}}
 if(s.state==='fly'){
  if(!s.open&&s.t>s.T*.72){s.open=true;sfx('gust',.8);if(s.good)slowUntil=performance.now()+1100}
  net.darts.forEach((d,c)=>{const p=net.dartAt[c],v=_nhv.subVectors(p,d.userData.was);if(dt>0)for(let i=0;i<2;i++)drop(p.x-v.x*random(),p.y-v.y*random(),p.z-v.z*random(),(random()-.5)*1.4,.3+random(),(random()-.5)*1.4,-(.32+.5*random()))})
 }else if(s.state==='drape'){
  s.wet=damp(s.wet,1,.6,dt);let low=0,mean=0;const n=NET.n+1;for(const c of s.corners){const y=s.P[c*3+1];if(y<.2&&!(s.splashed>>s.corners.indexOf(c)&1)){s.splashed=(s.splashed||0)|1<<s.corners.indexOf(c);burst(vec(s.P[c*3],0,s.P[c*3+2]),1.6,{quiet:low++>0})}}for(let i=1;i<s.P.length;i+=3)mean+=s.P[i];mean/=s.N;
  if(!s.fell&&mean<7){s.fell=true;sfx('netfall');for(let i=0;i<s.N;i++)if(s.rim[i]&&random()<.5){const k=i*3;if(s.P[k+1]<4)splash(vec(s.P[k],0,s.P[k+2]),.5,false)}}
  // It has missed only when it has lain on the water for a while and still holds nothing: a back that is barely awash is felt late.
  s.flat=mean<.7?(s.flat||0)+dt:0;if(s.quarry&&s.touch>.035&&(s.grip=(s.grip||0)+dt)>.4){
   if(s.quarry.ripe()){netTo('close');s.quarry.taken();sfx('purse');shake=max(shake,.03);b.anchor=false}else{const says=s.quarry.wild();netTo('back');sfx('snap');sfx('creak');if(says)notify(says,6)}
  }else if(s.flat>1.7&&s.touch<.04||s.t>9){netTo('back');notify(s.quarry&&s.off<70?'Just past it   ·   The winch is bringing the net back':'Nothing under it   ·   The winch is bringing the net back',4)}
 }else if(s.state==='close'){s.reel=-4;if(s.t>2.7){bindNet();s.ties=null;s.quarry.shut();netTo(s.quarry.fights?'fight':'haul');s.out=s.most=netGap();s.next=2.2+2*random();s.idle=0;sfx('clank')}}
 else if(s.state==='fight'){if(s.quarry.done()){netTo('haul');s.out=s.most=netGap();s.idle=3;s.next=99}}
 else if(s.state==='haul')netHaul(dt);
 else if(s.state==='back'){
  // Hauled home over the water by its two nearest corners, and stowed.
  s.reel=6;const m=1-exp(-dt*1.7);for(const [i,c]of s.corners.slice(0,2).entries()){const to=b.point((i?1:-1)*1.2,GUN.z-3.2),k=c*3;to.y=1.6;for(const [j,v]of [to.x,to.y,to.z].entries()){const step=clamp((v-s.P[k+j])*m,-24*dt,24*dt);s.P[k+j]+=step;s.Q[k+j]=s.P[k+j]}}
  if(s.t>4.4)netTo('load')
 }else if(s.state==='load'){s.reel=5*(1-smoothstep(s.t,NET.reload*.7,NET.reload));s.root.visible=false;s.quarry=null;s.bound=false;s.splashed=0;s.fell=false;s.grip=s.flat=0;if(s.t>NET.reload){netTo('ready');s.held=false;sfx('clank',.7);if(gunning())notify('The net is ready again',2)}return}
 if(s.bound)followBody();netPull(dt);drawNet(dt)
}
// While it lies on something that swims, it goes along with it.
const _cm=new T.Matrix4(),_cw=new T.Matrix4();
function carry(S){
 if(!net.near)return;const o=sectionAt(S,(S.from+S.to)*.42),X=_sx.crossVectors(o.y,o.z);_cm.makeBasis(X,o.y,o.z).setPosition(o.c);
 if(net.was&&net.wasOf===net.quarry&&['drape','close'].includes(net.state)){const k=net.state==='close'?1:smoothstep(net.touch,.02,.1);if(k>0){_cw.copy(net.was).invert().premultiply(_cm);const e=_cw.elements,{N,P,Q}=net;for(let i=0;i<N*3;i+=3)for(const A of [P,Q]){const x=A[i],y=A[i+1],z=A[i+2];A[i]=lerp(x,e[0]*x+e[4]*y+e[8]*z+e[12],k);A[i+1]=lerp(y,e[1]*x+e[5]*y+e[9]*z+e[13],k);A[i+2]=lerp(z,e[2]*x+e[6]*y+e[10]*z+e[14],k)}}}
 (net.was??=new T.Matrix4()).copy(_cm);net.wasOf=net.quarry
}
// How much water lies between the hull and the skin of the beast.
function netGap(){const S=net.body;let best=1e9;for(let i=0;i<SECT;i++){const c=S.c[i],r=min(S.wide[i],max(S.up[i],S.down[i]));best=min(best,hullOff(c).gap-r)}return best}
// Winding it in. Nobody has to hurry: left alone, the winches take it up by themselves after a while. Twice it gives one last heave.
function netHaul(dt){
 const s=net,b=boat,q=s.quarry,gap=netGap(),want=s.held&&gunning();s.idle=want?0:s.idle+dt;const wind=want||s.idle>5;s.jerk=max(0,s.jerk-dt);
 if((s.next-=wind?dt:0)<0&&s.most-gap>4&&gap>12&&(s.heaves=(s.heaves||0)+1)<=2){s.next=3.4;s.jerk=1.7;q.heave?.();sfx('creak',1.3);sfx('surge',.8);shake=max(shake,.03)}
 const v=s.jerk>0?-2.6*s.jerk:wind&&gap>5.4?5.6:0;q.draw(dt,v,s);s.reel=v>0?-5:v<0?3:0;s.pull=damp(s.pull,s.jerk>0?1.1:wind?.62:.2,4,dt);if(wind&&(s.click=(s.click||0)-dt)<0){s.click=.14;if(audio)playTone(mixer.gear,58,.18,.05,'sawtooth',62,0,0,.04);if(audio)playTone(mixer.gear,2100,.02,.03,'noise',1300)}
 if(gap<6.5&&s.t>4){s.heaves=0;s.bound=true;q.won();netTo('shown');s.pull=0}
}
// What the cables do to the ship: they hold her bow toward the beast, and dip it.
function netPull(dt){
 const s=net,b=boat;if(!['fight','haul'].includes(s.state)||!s.quarry)return;const c=s.tie??=vec();c.set(0,0,0);tieAt(0,_nhv);c.add(_nhv);tieAt(1,_nhv);c.add(_nhv).multiplyScalar(.5);const h=angle(b.pos,c),e=wrap(h-b.yaw),k=s.pull;
 b.a+=clamp(e,-1,1)*dt*(1+2.4*k);b.load=lerp(b.load,-sin(e)*.05*k+.03*k*sin(now*1.7),min(1,dt*6));b.dip=lerp(b.dip||0,-.05*k*cos(e)-.022*k*sin(now*2.3),min(1,dt*6))
}
// Where the cables hold the net: the two places on it that are nearest the ship, chosen when it shuts, one for each side of the bow.
function tieAt(i,out){
 if(!net.ties){const {N,P}=net,b=boat;net.ties=[-1,1].map(s=>{const f=b.point(s*1.3,GUN.z-3),r=right(angle(b.pos,net.body.c[SECT>>1]));let best=1e9,at=0;for(let k=0;k<N*3;k+=3){const d=hypot(P[k]-f.x,P[k+2]-f.z)+abs(P[k+1]-1.2)*3-s*.8*((P[k]-f.x)*r.x+(P[k+2]-f.z)*r.z);if(d<best){best=d;at=k}}return at})}
 const k=net.ties[i],P=net.P;return out.set(P[k],P[k+1],P[k+2])
}
const _la=vec(),_lb=vec(),_lc=vec(),_ld=vec(),_le=vec();
function layLine(o,a,b,r,slack){
 const n=30,m=6,G=o.geometry.attributes,P=G.position.array,N=G.normal.array;let k=0;const sag=slack*a.distanceTo(b)*.2;for(let i=0;i<=n;i++){const t=i/n;_lc.lerpVectors(a,b,t);_lc.y-=sag*4*t*(1-t);if(_lc.y<-.5&&min(a.y,b.y)>-1)_lc.y=-.5+.3*(_lc.y+.5)*0;_ld.subVectors(b,a).setY(b.y-a.y-sag*4*(1-2*t)).normalize();_le.set(-_ld.z,0,_ld.x).normalize();const ux=_le.y*_ld.z-_le.z*_ld.y,uy=_le.z*_ld.x-_le.x*_ld.z,uz=_le.x*_ld.y-_le.y*_ld.x;for(let j=0;j<=m;j++){const w=j/m*TAU,c=cos(w),s=sin(w),x=_le.x*c+ux*s,y=_le.y*c+uy*s,z=_le.z*c+uz*s;N[k]=x;P[k++]=_lc.x+x*r;N[k]=y;P[k++]=_lc.y+y*r;N[k]=z;P[k++]=_lc.z+z*r}}
 G.position.needsUpdate=G.normal.needsUpdate=true;o.visible=true
}
const _nfm=new T.Matrix4(),_nfz=vec(0,0,-1),_nfq=new T.Quaternion();
function drawNet(dt){
 const s=net,{N,P}=s,g=s.mesh.geometry,A=g.attributes.position.array,m=s.mid.set(0,0,0);for(const c of s.corners)m.add(_nhv.set(P[c*3],P[c*3+1],P[c*3+2]));m.multiplyScalar(.25);s.root.position.copy(m);for(let k=0;k<N*3;k+=3){A[k]=P[k]-m.x;A[k+1]=P[k+1]-m.y;A[k+2]=P[k+2]-m.z}
 g.attributes.position.needsUpdate=true;g.computeVertexNormals();s.soaked.value=s.wet;
 s.floatAt.forEach((i,j)=>{const k=i*3,e=(s.rim[i]?.42:.3)*(s.state==='fly'?smoothstep(s.t,.12,.7):1)+.001;_nfm.makeScale(e*1.25,e,e*1.25).setPosition(A[k],A[k+1],A[k+2]);s.floats.setMatrixAt(j,_nfm)});s.floats.instanceMatrix.needsUpdate=true;
 s.darts.forEach((d,c)=>{const k=s.corners[c]*3,w=d.userData.was;_lb.set(P[k],P[k+1],P[k+2]);_la.subVectors(_lb,w);if(_la.lengthSq()>1e-4)d.quaternion.slerp(_nfq.setFromUnitVectors(_nfz,_la.normalize()),min(1,dt*(s.state==='fly'?30:5)));d.position.set(A[k],A[k+1],A[k+2]);w.copy(_lb);const f=d.userData.f;f.visible=s.state==='fly'||s.warm>0;f.scale.set(.85+.3*random(),.85+.3*random(),.6+.7*random());d.visible=!s.bound});
 // The hauling lines run from the fairleads in the bow to the near corners, and later to the net itself.
 const b=boat,held=['fight','haul'].includes(s.state);
 s.lines.forEach((o,i)=>{const sg=i?1:-1;if(s.state==='shown'||s.warm>0){o.visible=false;return}_la.set(sg*1.3,b.deck+.95,GUN.z-2.9);b.root.localToWorld(_la);if(held)tieAt(i,_lb);else{const k=s.corners[i]*3;_lb.set(P[k],P[k+1],P[k+2])}layLine(o,_la.sub(m),_lb.sub(m),.075,held?.32*(1-min(1,s.pull*1.25)):s.state==='back'?.1:.5)})
}
// ---- The catch: what it is worth, and a picture of it with the ship alongside, from far enough away to see all of both.
function landNet(f,spent){
 const id=f.def.id,old=game.records[id],best=!old||old.kg<f.kg,cash=fishWorth(f,old,best),xp=round(32+cash*.46);
 newCatch={id,name:f.def.name,kg:f.kg,cm:f.cm,variant:'',region,place:nearest().name,best,rare:false,cash,xp,clean:false,gear:'Beast Catcher &nbsp; / &nbsp; Great net',net:{spent,range:round(net.range||0)}};
 if(best)game.records[id]=newCatch;if(night>.55)game.nightCatch=true;game.count++;game.money+=cash;game.xp+=xp;game.totalKg+=f.kg;game.mythCaught++;if(tourney)tourneyCatch(newCatch);under=false;tool=0;catchAngle=0
}
function presentNet(q,len){
 const b=boat,S=net.body,side=s=>{let k=0;for(const z of [-40,-20,0,20,40])k+=min(20,depthAt(b.point(s*30,z)));return k},s=side(1)>=side(-1)?1:-1;b.v.setScalar(0);b.a=0;b.anchor=true;q.lay(s);q.sections(S);followBody();
 showcase=group(scene);showcase.userData={big:true,myth:true,net:true,cm:len*100,cam:vec(),fov:42,side:s,len,quarry:q};net.on=true;camSnap=true;poseNetCatch();show('catch')
}
function poseNetCatch(){
 const u=showcase.userData,b=boat,o=b.yaw+u.side*PI/2,k=Math.tan(u.fov*PI/360),wide=openFrame(),part=(wide.r-wide.l)/2,turn=.4*u.side,D=u.len*.56*(.66+.34*abs(cos(turn-catchAngle*.8)))/(k*camera.aspect*part),a=o-turn+catchAngle*.8+.05*sin(now*.11),el=.29,at=_la.copy(b.pos).addScaledVector(forward(o),14);at.y=3;
 u.cam.copy(at).addScaledVector(forward(a),D*cos(el));u.cam.y=max(terrain(u.cam.x,u.cam.z)+6,at.y+D*sin(el));floodCatch(u,b,o);const h=angle(u.cam,at),off=Math.atan((wide.l+wide.r)/2*k*camera.aspect);look=h-off;pitch=-atan2(u.cam.y-at.y,dist(u.cam,at))+Math.atan((wide.t+wide.b)/2*k)*-.6
}
// At night the ship turns her floodlights on it. The lamp is the one from the aquarium, as for the Angler's light, and anglerLamp() takes it back.
function floodCatch(u,b,o){
 const L=lodgeLamp;if(!L?.parent||night<.05)return;L.home??={at:L.position.clone(),colour:L.color.clone(),intensity:L.intensity,distance:L.distance,decay:L.decay};L.parent.updateWorldMatrix(true,false);L.lent=true;
 L.position.copy(b.pos).addScaledVector(forward(o),4).addScaledVector(forward(b.yaw),16).setY(33);L.parent.worldToLocal(L.position);L.color.setRGB(1,.9,.76);L.intensity=3500*night;L.distance=260;L.decay=1.45
}
// After the catch screen: the net is let go, and the beast with it.
function freeNet(){const u=showcase.userData;u.quarry.freed();net.bound=false;net.quarry=null;net.on=true;look=boat.yaw+u.side*1.2;pitch=0;camSnap=true;netTo('back')}
// ---- What stands on the screen while somebody is at the launcher.
function netHud(help){
 const s=net,key=kbd,small=t=>`<small>${t}</small>`,head='Beast Catcher',q=s.quarry;let txt='',meter=small(head)+'<h3>Great net</h3>'+small('104 m wide');
 if(s.state==='ready'){const p=quarryNow();if(s.held){txt='Let go to fire   <kbd>RMB</kbd> Cancel';meter+=small('Range  '+round(lerp(NET.near,NET.far,s.k))+' m')+bar(s.k,s.good?'#7dffb0':'#ffb74a')}else txt='<kbd>LMB</kbd> Hold for range, let go to fire   '+key('KeyE')+' Leave';if(p){p.sections(s.body);const d=round(dist(boat.pos,s.body.c[SECT*.45|0]));meter+=small(p.name+'   ·   '+d+' m away'+(d>NET.far+20?'   ·   Too far':d<NET.near-14?'   ·   Too near':''))}}
 else if(s.state==='fight'&&q)return q.hud();
 else if(s.state==='haul'){const g=max(0,netGap());meter=small(head)+'<h3>'+q.name+'</h3>'+small('Cable  '+round(100*s.pull)+'%')+gauge(min(1,s.pull),.3,.96,'#ffb74a')+small(round(g)+' m to the ship')+bar(1-clamp((g-6)/max(1,s.most-6),0,1),'#7cc4ff');txt=s.jerk>0?'One last heave':'<kbd>LMB</kbd> Hold to winch it in'}
 else txt={fly:'',drape:'',close:'Drawing the net shut',back:'The winch is bringing the net back',load:'Loading the next net'}[s.state]||'';
 return [txt,meter]
}
