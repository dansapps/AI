// Lifting with the crane. The hook comes down to the fish, takes hold, and the winch draws it straight up out of the water.
const _flat=vec();
let falling=null;
const craneLift=()=>{fishery.clean=false;angling.hoist('crane')};
function hookOn(g,f){
 const c=fishery,b=boat,len=f.cm/100,l=b.local(c.pos),z=player.local.z,reach=z<-2?-2.5:z>1.2?1.1:-.9,at=s=>b.point(s*(b.beam*.5+2.3),reach);
 g.free=g.held=false;g.axis.set(1,0,0);g.reach=reach;
 // Alongside, wherever it already lies unless the other side has more water.
 const score=s=>min(4,depthAt(at(s)))+(l.x*s>0?1.4:0)-(pier(at(s))||collision(at(s),1)?9:0);g.side=score(1)>=score(-1)?1:-1;
 g.high=clamp(len+2.4,6,10.2);g.hook=c.pos.clone();g.hook.y=5;notify('',0);sfx('winch')
}
function craneHaul(dt){
 const c=fishery,g=c.stage,f=c.target,u=c.pos,b=boat,len=f.cm/100,k=min(6,1+len*1.35),grab=1.35,T=2.4+.3*len,t=g.t-grab;
 g.last.copy(u);const spot=b.point(g.side*(b.beam*.5+2.3),g.reach),sea=wave(spot.x,spot.z),near=min(1,.45+f.kg/900);
 if(t<0){
  const s=smoothstep(g.t,0,grab*.86);u.lerpVectors(g.from,spot,s);u.y=lerp(g.from.y,sea-.13,min(1,s*3))+.045*sin(g.t*15);
  _flat.set(spot.x-g.from.x,0,spot.z-g.from.z);if(_flat.lengthSq()<.5)_flat.copy(forward(b.yaw));_flat.normalize();g.axis.copy(_flat).addScaledVector(right(angle(vec(),_flat)),.3*sin(g.t*11));g.axis.y=.12;g.axis.normalize();
  g.hook.set(lerp(g.hook.x,u.x,1-exp(-dt*9)),lerp(5,u.y,smoothstep(g.t,grab*.35,grab)),lerp(g.hook.z,u.z,1-exp(-dt*9)));
  if((g.thrash-=dt)<0){g.thrash=.17+random()*.2;splash(vec(u.x-_flat.x*len*.7,0,u.z-_flat.z*len*.7),min(1.5,.4+len*.25),false);sfx('slap',min(1.3,.3+len*.3))}
 }else{
  if(!g.held){g.held=true;sfx('clank');shake=max(shake,.025);b.vr-=g.side*.35*near}
  const s=min(1,t/T),e=s*s*(3-2*s),up=smoothstep(t,.1,.9+.14*len),kick=(1-s)*(1-s);
  u.copy(spot).addScaledVector(_flat.copy(forward(b.yaw)),.16*sin(t*1.9)*e);u.y=sea-.13+(len+1.05)*e;g.hook.copy(u);
  g.axis.copy(forward(b.yaw)).multiplyScalar(1-up).addScaledVector(vec(0,1,0),.12+up).addScaledVector(right(b.yaw),.16*sin(t*13)*kick+.05*sin(t*1.7)).normalize();
  if(!g.broke&&u.y>sea+.3){g.broke=true;burst(vec(spot.x,0,spot.z),k*.62);slowUntil=performance.now()+260;shake=max(shake,.03)}
  if(!g.free&&u.y-g.axis.y*len>sea-.08){g.free=true;burst(vec(spot.x,0,spot.z),k*1.05);slowUntil=performance.now()+850;shake=max(shake,.05);wet=max(wet,.5);sfx('rare')}
  if(g.broke&&random()<dt*190*(1.1-.7*s))pour(f,3+len*1.6);
  if(g.broke&&!g.free&&(g.fell=(g.fell||0)+dt)>.16){g.fell=0;splash(vec(spot.x+(random()-.5)*.5,0,spot.z+(random()-.5)*.5),.3+.12*len,false)}
  b.load=-g.side*.1*near*smoothstep(t,0,1.1);if(t>T+.95)return angling.lifted()
 }
 c.line_tension=.24;f.pos.copy(u);c.line_out=dist(u,player.pos);aimAt(vec(u.x,t<0?.3:max(.5,u.y-len*.42),u.z),0,4.5,dt)
}
// The photograph: seen from over the water, the fish hanging at full size with the boat and its crane behind.
function presentCrane(f){
 const b=boat,len=f.cm/100,at=fishery.pos.clone(),m=fishModel(f.def,f.variant),fov=54,room=len+3.4,D=clamp(room*(.98+.02*max(0,len-9)),7,18.5)/(min(1,camera.aspect/1.25)),side=fishery.stage.side,out=b.yaw+side*PI/2;
 let best=-1e9,cam=null,to=0;
 for(const k of [.62,.42,.82,.2,1.05,-.2,-.5]){
  // Swung toward the bow, so the crane stands behind the fish.
  const a=out-side*k,q=at.clone().addScaledVector(forward(a),D),s=min(2,depthAt(q))*2-abs(k-.62)*2-(collision(q,1)||pier(q)||overBoat(q,1)?20:0)-(terrain(q.x,q.z)>.6?12:0);
  if(s>best){best=s;cam=q;to=a+PI}
 }
 cam.y=max(1.5,terrain(cam.x,cam.z)+1.6);
 showcase=group(scene);showcase.userData={big:true,crane:true,fish:m,cm:f.cm,kg:f.kg,at,high:fishery.stage.high,cam,fov,to,side,turn:f.def.id===52?1.3:{mola:.2,oar:.35}[f.def.type]??.75};showcase.add(m);m.scale.setScalar(len);catchAngle=0;glowFish(m,.36);
 const off=Math.atan(Math.tan(fov*PI/360)*camera.aspect*.3)*(camera.aspect<1.25?0:1);look=to-off;pitch=atan2(at.y*.52-cam.y+.35,D);camSnap=true
}
function poseCrane2(m,u){
 if(u.haul)return poseHaulCatch(u);const len=u.cm/100,spin=-u.to+u.turn+catchAngle+.1*sin(now*.55);
 showcase.position.copy(u.at);showcase.rotation.set(.018*sin(now*.9),spin,.022*sin(now*.7),'YXZ');m.position.set(0,-len*.475,0);m.rotation.set(0,0,PI/2);
 if(random()<.35){const a=random();drop(u.at.x+(random()-.5)*.2,u.at.y-len*(.55+.45*a),u.at.z+(random()-.5)*.2,0,-.2,0,.005+.006*random())}
}
// Let go: it drops back in with a splash.
function dropCatch(){
 const u=showcase.userData,m=u.fish;scene.attach(m);falling={m,len:u.cm/100,x:u.at.x,z:u.at.z,y:u.at.y-u.cm*.00475,v:0,hit:false};
 look=angle(player.pos,u.at);pitch=.06;camSnap=true;sfx('clank')
}
const clearFall=()=>{if(falling){dispose(falling.m);falling=null}};
function fallCatch(dt){
 const f=falling;if(!f)return;f.v-=9.81*dt;f.y+=f.v*dt*(f.hit?.5:1);if(f.hit)f.v*=exp(-dt*3.2);f.m.position.y=f.y;
 if(!f.hit&&f.y-f.len*.5<wave(f.x,f.z)){f.hit=true;burst(vec(f.x,0,f.z),min(6,1.4+f.len*1.3));shake=max(shake,.03+.01*f.len);if(dist(player.pos,f)<9)wet=max(wet,.55)}
 if(f.y<-f.len*.6-1.5){glowFish(f.m,.045);dispose(f.m);falling=null}
}
