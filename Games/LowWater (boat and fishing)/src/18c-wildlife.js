// The animals that live round the lake. A few dozen birds are kept near the player and moved on, out of sight, when he leaves them behind.
// Each belongs to a party that shares a place: a raft on the water, a perch, a stretch of shallows or a piece of sky. They notice boats, people and the monster.
const flocks={},aviary={},parties=[],wild=[],_bf=vec(),_bu=vec(),_br=vec(),_bm=new T.Matrix4(),_bq=vec();
let skein=null,skeinWait=25,hunt=null,huntWait=50,startle=null;
// How many of each party a region has: [kind, how it lives, size, how many parties].
const residents=[
 [['gull','post',1,7],['gull','wheel',5,1],['goose','raft',7,1],['duck','raft',5,3],['loon','raft',2,1],['heron','wade',1,4],['crow','tree',3,2],['swallow','dart',8,1],['eagle','soar',1,1],['duck','pass',4,1],['gull','pass',3,1],['crow','pass',3,1],['heron','pass',1,1]],
 [['gull','post',1,5],['gull','wheel',4,1],['goose','raft',8,2],['loon','raft',2,2],['duck','raft',4,1],['raven','tree',2,2],['eagle','soar',1,2],['goose','pass',5,1],['gull','pass',3,1],['raven','pass',2,1]],
 [['egret','wade',1,6],['heron','wade',1,3],['duck','raft',5,3],['vulture','soar',3,1],['crow','tree',3,2],['swallow','dart',7,1],['pelican','raft',3,1],['egret','pass',3,1],['duck','pass',4,1],['crow','pass',3,1]],
 [['vulture','soar',3,1],['eagle','soar',1,1],['raven','tree',2,2],['swallow','dart',9,2],['duck','raft',5,1],['heron','wade',1,3],['gull','post',1,4],['duck','pass',4,1],['raven','pass',2,1],['gull','wheel',3,1]],
 [['gull','post',1,8],['gull','wheel',7,2],['pelican','line',5,1],['pelican','raft',3,1],['eagle','soar',1,1],['egret','wade',1,3],['gull','raft',5,1],['gull','pass',4,1],['pelican','pass',4,1]],
 [['gull','wheel',5,1],['raven','tree',2,2],['vulture','soar',2,1],['gull','post',1,4],['loon','raft',2,1],['raven','pass',3,1],['gull','pass',3,1]]];
// Drawn a little larger than life, so that they read at a distance.
const plump={gull:1.2,duck:1.25,hen:1.25,loon:1.15,crow:1.25,raven:1.3,swallow:1.7,goose:1.12,heron:1.1,egret:1.1,eagle:1.12,vulture:1.1,pelican:1.05};
const daylight=()=>night<.62,rough=()=>storm>.5||rain>.6;
function settleWildlife(){
 for(const k in flocks){flocks[k].removeFromParent();delete flocks[k]}parties.length=wild.length=0;hunt?.fish?.removeFromParent();skein=hunt=null;skeinWait=18+rand()*30;huntWait=35+rand()*40;
 for(const [kind,way,size,many]of residents[region])for(let m=0;m<many;m++){
  const p={kind,way,at:vec(),n:m,t:rand()*9,alarm:0,birds:[],heading:rand()*TAU,far:true,calls:4+rand()*20};parties.push(p);
  for(let i=0;i<size;i++)addBird(kind==='duck'&&i%2?'hen':kind,p,i)
 }
 // The skein that crosses high overhead now and then.
 if(region<2||region===4){skein={kind:region===4?'pelican':'goose',way:'skein',at:vec(),t:0,alarm:0,birds:[],heading:0,on:false,calls:3};for(let i=0;i<9;i++)addBird(skein.kind,skein,i)}
 const count={};for(const b of wild)count[b.kind]=(count[b.kind]||0)+1;for(const k in count){flocks[k]=aviary[k]??=birdFlockOf(k,48);world.add(flocks[k])}
 for(const p of parties)if(p.way==='pass'){p.far=false;p.on=false;p.t=0;p.wait=3+rand()*16}else homeFor(p,true)
}
function addBird(kind,p,i){
 const K=birdKinds[kind],b={kind,K,party:p,i,state:'gone',pos:vec(0,-99,0),v:0,yaw:0,pitch:0,bank:0,ph:rand()*TAU,beat:0,raise:0,fold:1,neck:1,legs:1,turn:0,look:0,t:rand()*5,to:vec(),off:vec(),size:(.93+rand()*.14)*plump[kind],rise:0,want:0,dip:0,tone:.86+rand()*.24,idle:rand()*8};p.birds.push(b);wild.push(b);return b
}
// A new place for a party: near enough to be seen, never popping up in front of the player.
function homeFor(p,first=false){
 const o=player.pos,ahead=look,seen=(x,z,r)=>r<150&&abs(wrap(angle(o,{x,z})-ahead))<.95&&!first;
 const fits=(x,z)=>{
  const h=terrain(x,z);
  switch(p.way){
   case 'raft':return h<-.7&&h>-16&&[0,1,2,3].every(i=>terrain(x+sin(i*PI/2)*7,z+cos(i*PI/2)*7)<-.45)&&!collision({x,z},5)&&dist({x,z},boat.pos)>26&&!parties.some(q=>q!==p&&q.way==='raft'&&dist(q.at,{x,z})<34);
   case 'wade':return h<-.07&&h>-.3&&abs(terrain(x+1,z)-terrain(x-1,z))+abs(terrain(x,z+1)-terrain(x,z-1))<.7&&!collision({x,z},1)&&floorAt({x,z})<0&&!parties.some(q=>q!==p&&q.way==='wade'&&dist(q.at,{x,z})<22);
   case 'dart':return h<.4&&h>-8;case 'line':return h<-3;case 'soar':case 'wheel':return true
  }return true
 };
 if(p.way==='post'){const free=perches.filter(q=>!q.by&&dist(q,o)<320&&(first||!seen(q.x,q.z,dist(q,o))));if(!free.length){p.far=true;return false}const q=free[random()*free.length|0];if(p.post)p.post.by=null;p.post=q;q.by=p;p.at.set(q.x,q.y,q.z);landParty(p);return true}
 if(p.way==='tree'){const t=treeTop(o,first);if(!t){p.far=true;return false}p.at.copy(t);landParty(p);return true}
 for(let i=0;i<70;i++){const a=random()*TAU,r=(first?p.way==='soar'?45:p.way==='raft'?30:14:p.way==='wheel'?40:70)+(p.way==='soar'?70*random():p.way==='wheel'?26*random():p.way==='dart'?40*random():95*random()**1.5);let x=o.x+cos(a)*r,z=o.z+sin(a)*r;if(p.way==='wade'){const q=shallows(x,z);if(!q)continue;[x,z]=q}if(!fits(x,z)||seen(x,z,dist(o,{x,z})))continue;p.at.set(x,0,z);landParty(p);return true}
 p.far=true;return false
}
// From a point in the water, walk toward land until it is only shin deep.
function shallows(x,z){
 if(terrain(x,z)>-.3)return null;const a=random()*TAU,dx=cos(a),dz=sin(a);let s=0;while(s<70&&terrain(x+dx*s,z+dz*s)<-.18)s+=2.5;if(s>=70)return null;let lo=s-2.5,hi=s;for(let i=0;i<9;i++){const m=(lo+hi)/2;terrain(x+dx*m,z+dz*m)<-.18?lo=m:hi=m}return [x+dx*lo,z+dz*lo]
}
// Tops of trees near the water's edge.
function treeTop(o,first){
 for(let i=0;i<26;i++){const a=random()*TAU,r=(first?22:60)+random()*120,list=treeIndex.get(floor((o.x+cos(a)*r)/32)+floor((o.z+sin(a)*r)/32)*4096);if(!list)continue;const t=list[random()*list.length|0];if(t[1]>13||dist({x:t[0],z:t[2]},o)<14)continue;if(!first&&abs(wrap(angle(o,{x:t[0],z:t[2]})-look))<.8&&r<120)continue;return vec(t[0],t[1]+t[4]*(region===2?.8:.955),t[2])}return null
}
let perches=[];
// Posts, buoys and roof ridges a gull would sit on.
function findPerches(){
 perches=[];const add=(x,y,z,o=null)=>perches.push({x,y,z,o,by:null});
 for(let i=0;i<=22;i+=3.6){add(-1.265,1.25,-4.6+i);if(i>7)add(1.265,1.25,-4.6+i)}for(let i=0;i<=17;i+=3.6)for(const s of [-1,1])add(-16+s*1.48,1.25,-.4+i);for(let i=0;i<=10;i+=3.6)add(-8.98,1.25,8+i);
 for(const o of floats)add(o.position.x,1.18*o.scale.x,o.position.z,o);
 for(const [x,z]of [[-16,2],[-16,6.4],[-96,-103]])add(x,z===-103?5.98:5.02,z)
}
function landParty(p){
 p.far=false;p.alarm=0;p.t=random()*4;const K=birdKinds[p.kind];
 for(const b of p.birds){
  b.v=0;b.pitch=b.bank=b.beat=b.dip=0;b.yaw=p.way==='raft'?p.heading+(random()-.5)*1.2:random()*TAU;b.t=random()*6;
  if(p.way==='raft'){b.off.set((random()-.5)*(2.2+1.3*p.birds.length),0,(random()-.5)*(2.2+1.3*p.birds.length));b.pos.copy(p.at).add(b.off);b.state='swim';b.fold=b.neck=1;b.legs=0}
  else if(p.way==='wade'){b.pos.set(p.at.x,terrain(p.at.x,p.at.z),p.at.z);b.state='stand';b.fold=b.neck=b.legs=1}
  else if(p.way==='post'){b.pos.copy(p.at);b.state='stand';b.fold=b.neck=b.legs=1}
  else if(p.way==='tree'){const t=b.i?treeNear(p.at,b.i)||p.at:p.at;b.pos.copy(t);b.state='stand';b.fold=b.neck=b.legs=1}
  else{b.state='fly';b.fold=b.neck=b.legs=0;b.off.set(random()*TAU,random(),random());b.pos.set(p.at.x+(random()-.5)*20,p.way==='soar'?34+random()*24:p.way==='dart'?2.5+3*random():p.way==='line'?1.4:7+random()*8,p.at.z+(random()-.5)*20);if(p.way==='soar')b.pos.y=max(b.pos.y,overLand(b.pos,0)+12);b.v=K.speed}
 }
}
function treeNear(at,n){const list=treeIndex.get(floor(at.x/32)+floor(at.z/32)*4096);if(!list)return null;const t=list[(n*7)%list.length];return vec(t[0],t[1]+t[4]*(region===2?.8:.955),t[2])}
// Height of the middle of a standing bird above its feet, and how deep a swimming one sits.
const standing=K=>-(K.legs.at[1]+K.body[2][3]-K.legs.up-K.legs.down),draws=K=>K.body[2][4]*.38-K.body[2][3];
// How high something has to fly to clear the land, and the trees on it, here and a little way ahead.
const overLand=(u,yaw)=>{const h=max(0,terrain(u.x,u.z),terrain(u.x+sin(yaw)*24,u.z-cos(yaw)*24));return h>.5?h+smoothstep(h,.5,3)*23:0};
// Steer toward a point at a given speed. Turns are banked, climbing takes wing beats and gliding does not.
function wing(b,to,speed,dt,agile=1){
 const K=b.K,dx=to.x-b.pos.x,dz=to.z-b.pos.z,flat=hypot(dx,dz),most=9.81*1.05/max(3,b.v)*agile,turn=clamp(wrap(atan2(dx,-dz)-b.yaw)*1.7,-most,most);
 b.turn=damp(b.turn,turn,4,dt);b.yaw+=b.turn*dt;b.bank=damp(b.bank,clamp(b.turn*b.v/9.81*1.15,-1.1,1.1),6,dt);
 const climb=clamp((to.y-b.pos.y)/max(1.2,flat/max(1,b.v)),-speed*.42,speed*.3);b.v=damp(b.v,speed,1.4,dt);b.rise=damp(b.rise,climb,2.6,dt);b.pitch=damp(b.pitch,atan2(b.rise,b.v)*.8,5,dt);
 // Effort decides whether it beats its wings or lets them ride.
 const work=clamp(.55+b.rise*.55+(speed-b.v)*.3,0,1.25);b.idle-=dt;if(b.idle<0){b.gliding=random()<K.glide&&work<.8;b.idle=b.gliding?1+4*random()*K.glide:.8+2*random()}
 b.want=b.gliding&&work<.95?0:clamp(work,.5,1.2);b.pos.x+=sin(b.yaw)*b.v*cos(b.pitch)*dt;b.pos.z-=cos(b.yaw)*b.v*cos(b.pitch)*dt;b.pos.y+=b.rise*dt;return flat
}
// A splash the size of a foot.
const patter=(x,z,k)=>{for(let i=0;i<5*k;i++)mistDrop(x,z,(random()-.5)*.8,(random()-.5)*.8,.05+.1*k);wake.push([x,z,now,1,0,.5,.16*k])};
function takeWing(b,from){
 if(b.state==='launch'||b.state==='fly')return;const away=from?angle(from,b.pos):random()*TAU;b.state='launch';b.t=0;b.turnTo=away+(random()-.5)*.9;b.v=max(b.v,1);b.on=b.party.way==='raft';b.step=0;b.dip=0
}
function flushParty(p,from){if(p.alarm>0||p.far)return;p.alarm=1;p.leave=0;for(const b of p.birds){b.wait=random()*.7+(b.i*.06);b.fled=false}p.from=from.clone();cry(p.kind,p.at,1,true);const a=angle(from,p.at)+(random()-.5)*.6;p.goal=awayFrom(p,a)}
function awayFrom(p,a){for(let i=0;i<40;i++){const h=a+(random()-.5)*(.5+i*.12),r=110+random()*120;let x=p.at.x+sin(h)*r,z=p.at.z-cos(h)*r;if(p.way==='wade'){const q=shallows(x,z);if(!q)continue;[x,z]=q}const d=terrain(x,z);if(p.way==='raft'?d<-.8&&terrain(x+8,z)<-.5&&terrain(x-8,z)<-.5&&terrain(x,z+8)<-.5&&!collision({x,z},5):p.way==='wade'?d<-.07&&d>-.32:true)return vec(x,0,z)}return null}
function mindParty(p,dt){
 p.t+=dt;if(p.way==='pass')return passBy(p,dt);const o=player.pos,gap=dist(p.at,o),K=birdKinds[p.kind];
 if(p.far){if((p.retry=(p.retry||0)-dt)<0){p.retry=3+random()*3;homeFor(p)}return}
 // Left behind, or asleep somewhere else for the night.
 const lost={raft:210,wade:200,post:330,tree:220,soar:240,wheel:150,dart:150,line:260}[p.way];
 if(gap>lost){for(const b of p.birds){b.state='gone';b.pos.y=-99}if(p.post){p.post.by=null;p.post=null}p.far=true;p.retry=random()*2;return}
 const grounded=['raft','wade','post','tree'].includes(p.way);
 if(grounded&&!p.alarm){
  // What frightens them: someone close, a boat coming fast, a heavy splash, and above all the monster.
  const drive=dist(boat.pos,p.at),fast=abs(boat.speed),shy={raft:17,wade:21,post:2.6,tree:9}[p.way]*(p.kind==='gull'?.8:1),near=p.way==='tree'?hypot(gap,max(0,p.at.y-o.y)):gap;
  if(near<shy*(player.v.length()>4?1.5:1)&&player.state==='foot'||player.state!=='foot'&&drive<shy*.75+boat.len*.5+fast*(p.way==='post'?.5:1.7)&&(fast>1.2||drive<shy*.6+boat.len*.5))flushParty(p,player.state==='foot'?o:boat.pos);
  else if(startle&&dist(startle.at,p.at)<startle.r)flushParty(p,startle.at)
 }
 if(p.alarm){let up=0;for(const b of p.birds){if((b.wait-=dt)<0&&!b.fled&&(b.state==='swim'||b.state==='stand')){b.fled=true;takeWing(b,p.from)}if(b.state==='fly')up++}
  if(up===p.birds.length&&!p.leave){p.leave=p.t}}
 if((p.calls-=dt)<0){p.calls=(p.alarm?1.2:{gull:7,crow:9,raven:11,goose:12,duck:13,loon:22,eagle:26,heron:40,egret:45,swallow:3.5}[p.kind]??60)*(.6+random());if(!lurking())cry(p.kind,p.way==='raft'||grounded?p.birds[0].pos:p.birds[random()*p.birds.length|0].pos,p.alarm?.9:.6)}
 if(p.way==='raft'&&!p.alarm){
  // The raft drifts along slowly and turns back from the shore.
  const f=forward(p.heading),x=p.at.x+f.x*9,z=p.at.z+f.z*9;if(terrain(x,z)>-.6||collision({x,z},3)||dist({x,z},boat.pos)<21)p.heading+=dt*(p.n%2?.9:-.9);else p.heading+=sin(p.t*.13+p.n*3)*dt*.09;p.at.addScaledVector(f,dt*.22)
 }
}
// Nobody goes through a hillside, however steeply it rises, and nobody swims up a beach.
function clearGround(b,dt){
 const u=b.pos,g=terrain(u.x,u.z);if(b.state==='gone')return;
 // Low flyers lift over the boat and whoever is on it.
 if(b.state==='fly'&&u.y<3.6&&dist(u,boat.pos)<boat.len*.5+5)u.y=damp(u.y,3.9,overBoat(u,1.5)?9:3,dt);
 if(b.state==='swim'&&u.y<g+.12)u.y=g+.12;if(g<-.3)return;
 if(b.state==='swim'){const c=b.party.at,k=exp(-dt*1.5);b.off.x*=k;b.off.z*=k;u.x=damp(u.x,c.x,1.2,dt);u.z=damp(u.z,c.z,1.2,dt)}
 else if(b.state==='fly'||b.state==='launch'){const low=g+(b.state==='fly'?.8:.05);if(u.y<low){u.y=low;b.rise=max(b.rise,1.6)}}
 else if(u.y<g)u.y=g
}
function mindBird(b,dt){
 const p=b.party,K=b.K,u=b.pos;b.t+=dt;
 switch(b.state){
 case 'gone':return;
 case 'swim':{
  const sea=wave(u.x,u.z);
  // Now and then one tips up to feed, a loon dives, or one stretches and beats its wings.
  if(b.dip>0){b.dip-=dt;const k=sin(PI*clamp(1-b.dip/b.long,0,1));
   if(b.act==='tip'){b.pitch=-1.35*min(1,k*2.2);u.y=sea+draws(K)-.02;if(random()<dt*4)patter(u.x+sin(b.yaw)*.1,u.z-cos(b.yaw)*.1,.4)}
   else if(b.act==='flap'){b.pitch=.75*min(1,k*2);b.want=1.1;b.fold=damp(b.fold,k>.12?0:1,9,dt);u.y=sea+draws(K)+.09*k}
   else{b.pitch=lerp(b.pitch,-.9,min(1,dt*5));u.y=sea+draws(K)-min(1.6,(b.long-b.dip)*1.3)*(b.dip>.6?1:b.dip/.6);u.x+=sin(b.yaw)*dt*1.5;u.z-=cos(b.yaw)*dt*1.5;if(b.dip<=0){b.pitch=0;patter(u.x,u.z,1)}}
   if(b.dip<=0)b.fold=1;break}
  b.fold=damp(b.fold,1,6,dt);b.want=0;const goal=_bq.copy(p.at).add(b.off),d=dist(goal,u),go=d>1?angle(u,goal):p.heading+.5*sin(b.t*.4+b.i*2);b.yaw+=clamp(wrap(go-b.yaw),-1.1*dt,1.1*dt);b.v=damp(b.v,min(.85,.2+.32*max(0,d-.6)),2,dt);b.legs=0;u.x+=sin(b.yaw)*b.v*dt;u.z-=cos(b.yaw)*b.v*dt;
  u.y=sea+draws(K);b.pitch=damp(b.pitch,(wave(u.x+sin(b.yaw)*.3,u.z-cos(b.yaw)*.3)-sea)*1.6,5,dt);b.bank=damp(b.bank,(wave(u.x+cos(b.yaw)*.25,u.z+sin(b.yaw)*.25)-sea)*-1.8,5,dt);b.neck=damp(b.neck,1,4,dt);
  if((b.step=(b.step||0)-dt)<0&&dist(u,camera.position)<60){b.step=.5+random()*.3;if(b.v>.12)wake.push([u.x-sin(b.yaw)*.2,u.z+cos(b.yaw)*.2,now,sin(b.yaw),-cos(b.yaw),.3,.055])}
  if((b.idle-=dt)<0){b.idle=7+random()*16;const r=random();if(b.kind==='loon'&&r<.6){b.act='dive';b.long=b.dip=5+random()*7}else if(['duck','hen','goose'].includes(b.kind)&&r<.55){b.act='tip';b.long=b.dip=2.2+random()*2.6}else if(r<.8){b.act='flap';b.long=b.dip=1.7}if(b.act==='dive')patter(u.x,u.z,1.4)}
  break}
 case 'stand':{
  b.v=b.want=0;b.fold=damp(b.fold,1,7,dt);b.neck=damp(b.neck,1,4,dt);b.legs=1;b.pitch=damp(b.pitch,b.peck?-.5*b.peck:0,6,dt);b.bank=damp(b.bank,0,6,dt);
  if(p.way==='wade'){
   // It takes a slow step, waits, then strikes at something in the shallows.
   if((b.idle-=dt)<0){b.idle=3+random()*7;b.peck=0;if(random()<.4){const a=b.yaw+(random()-.5)*1.6,x=u.x+sin(a)*1.6,z=u.z-cos(a)*1.6,h=terrain(x,z);if(h<-.05&&h>-.34&&!collision({x,z},.4)){b.to.set(x,h,z);b.walk=1}}else if(random()<.5){b.peck=1;b.idle=.5;patter(u.x+sin(b.yaw)*.7,u.z-cos(b.yaw)*.7,.7)}}
   if(b.walk){const d=dist(u,b.to);b.yaw+=clamp(wrap(angle(u,b.to)-b.yaw),-1.4*dt,1.4*dt);if(d<.08)b.walk=0;else{const q=min(d,.32*dt);u.x+=sin(angle(u,b.to))*q;u.z-=cos(angle(u,b.to))*q}}u.y=terrain(u.x,u.z)+standing(K)*b.size
  }else{
   u.y=p.at.y+standing(K)*b.size;if(p.post?.o){const o=p.post.o;u.set(o.position.x,o.position.y+p.post.y+standing(K)*b.size,o.position.z);b.bank=o.rotation.z}else if(p.way==='tree'){u.y=(b.top??=u.y);}
   if((b.idle-=dt)<0){b.idle=2+random()*9;b.peck=0;if(random()<.25){b.peck=.7;b.idle=.6}else if(random()<.3)b.to.x=b.yaw+(random()-.5)*2;}
  }
  b.look=damp(b.look,.85*sin(b.t*.31+b.i*5)*(sin(b.t*.77+b.i)>.2?1:.15),7,dt);
  // A gull on a post goes for a turn round the harbour by itself every so often.
  if(p.way==='post'&&!p.alarm&&(b.roam=(b.roam??20+random()*80)-dt)<0&&daylight()&&!rough()){b.roam=30+random()*90;p.loop=1;takeWing(b)}
  break}
 case 'launch':{
  // Heavy water birds run along the surface before they lift; the others just push off.
  const run=b.on?K.len>.7?1.7:.55:.12,k=smoothstep(b.t,0,run+.7);b.fold=damp(b.fold,0,11,dt);b.want=1.35;b.neck=damp(b.neck,0,5,dt);b.legs=damp(b.legs,b.t>run?0:1,6,dt);b.look=damp(b.look,0,8,dt);b.yaw+=clamp(wrap((b.turnTo??b.yaw)-b.yaw),-2.4*dt,2.4*dt);b.v=damp(b.v,K.speed*(.35+.65*k),1.5,dt);b.pitch=damp(b.pitch,b.t<run?.16:.38,5,dt);b.bank=damp(b.bank,0,5,dt);
  u.x+=sin(b.yaw)*b.v*dt;u.z-=cos(b.yaw)*b.v*dt;b.rise=damp(b.rise,b.t<run?0:2.9,2.4,dt);if(b.on&&b.t<run){u.y=max(u.y,wave(u.x,u.z)+draws(K)+.12*k);if((b.step-=dt)<0){b.step=.13;patter(u.x-sin(b.yaw)*.15,u.z+cos(b.yaw)*.15,K.len>.7?2.4:1.3)}}else u.y+=b.rise*dt;
  if(b.t>run+.9){b.state='fly';b.t=0;b.idle=2;b.gliding=false}break}
 case 'fly':{
  b.fold=damp(b.fold,0,8,dt);b.neck=damp(b.neck,0,3,dt);b.legs=damp(b.legs,0,3,dt);b.look=damp(b.look,0,4,dt);const ground=max(0,terrain(u.x,u.z)),K0=K.speed;
  if(p===skein){flySkein(b,dt);break}if(p.way==='pass'){flyPast(b,dt);break}if(hunt&&hunt.b===b){flyHunt(b,dt);break}
  if(['raft','wade','post','tree'].includes(p.way)){
   // Up and round, then down again where the party has decided to go.
   if(p.loop&&!p.alarm){const a=b.t*.34+b.i,c=p.at;b.to.set(c.x+cos(a)*(18+9*sin(b.t*.2)),9+3*sin(b.t*.6),c.z+sin(a)*(18+9*sin(b.t*.2)));if(b.t>16){b.to.copy(p.at);if(dist(u,b.to)<26)return void(b.state='down',b.t=0)}wing(b,b.to,K0,dt,1.3);break}
   const g=p.goal;if(!g||p.way==='tree'||p.way==='post'){const a=angle(p.from||player.pos,u);b.to.set(u.x+sin(a)*60,max(14,overLand(u,b.yaw))+b.i*1.5,u.z-cos(a)*60);wing(b,b.to,K0,dt);if(dist(u,player.pos)>130&&b.t>5){b.state='gone';u.y=-99;if(p.birds.every(q=>q.state==='gone')){if(p.post){p.post.by=null;p.post=null}p.far=true;p.retry=4+random()*8;p.loop=0}}break}
   const d=dist(u,g),row=b.i%2?1:-1,lag=Math.ceil(b.i/2),side=p.way==='raft'?lag*1.7*row:0;b.to.set(g.x+cos(b.yaw)*side,d>55?max(overLand(u,b.yaw),11+lag*.4):3+d*.12,g.z+sin(b.yaw)*side);wing(b,b.to,K0,dt);if(d<34){b.state='down';b.t=0;b.to.set(g.x+(random()-.5)*(2+1.3*p.birds.length),0,g.z+(random()-.5)*(2+1.3*p.birds.length));if(p.way==='wade')b.to.copy(g)}break
  }
  const c=p.at;
  if(p.way==='soar'){
   // Round and round on rising air, hardly moving a feather.
   const R=26+14*b.off.y,a=b.off.x+b.t*(K0/R)*(b.i%2?1:-1);b.to.set(c.x+cos(a+.5)*R,max(overLand(u,b.yaw)+9,38+16*b.off.z+9*sin(b.t*.09+b.i)),c.z+sin(a+.5)*R);b.gliding=true;wing(b,b.to,K0,dt,.8);if(b.rise<1)b.want=b.want>1?b.want*.6:sin(b.t*.21+b.i*2)>.94?.6:0;c.x+=dt*(player.pos.x-c.x>70?2:player.pos.x-c.x<-70?-2:.4*sin(p.t*.05));c.z+=dt*(player.pos.z-c.z>70?2:player.pos.z-c.z<-70?-2:.4*cos(p.t*.04))
  }else if(p.way==='wheel'){
   // Gulls circle loosely over the water, drop to look at it, and drift after a boat. Baitfish at the top bring them in from far off.
   const boil=angling.water.boils.find(q=>q.t>1&&dist(q,player.pos)<120),a=b.t*(boil?.75:.42)*(b.i%2?1:-1)+b.off.x,R=boil?3+6*b.off.y:8+12*b.off.y+4*sin(b.t*.23+b.i);if(boil)b.stoop=min(b.stoop??9,3.5);if((b.stoop=(b.stoop??6+random()*20)-dt)<0){b.stoop=boil?1.5+random()*3:14+random()*30;b.low=2.6}b.low=max(0,(b.low||0)-dt);b.to.set(c.x+cos(a)*R,b.low>0?.55:4.8+5.5*b.off.z+1.5*sin(b.t*.7+b.i*2),c.z+sin(a)*R);wing(b,b.to,K0*(b.low>0?1.15:1),dt,1.35);if(b.low>0&&u.y<.8&&terrain(u.x,u.z)<-.3){b.low=0;patter(u.x,u.z,1.3)}
   if(!b.i){const goal=boil||(player.state==='foot'?player.pos:boat.pos),far=dist(c,goal);if(far>(boil?1:17))c.addScaledVector(_bq.set(goal.x-c.x,0,goal.z-c.z).normalize(),dt*(boil?11:far>60?9:3))}
  }else if(p.way==='dart'){
   if((b.idle2=(b.idle2||0)-dt)<0){b.idle2=.5+random()*1.3;const r=4+17*random(),a=random()*TAU,low=random()<.3;b.to.set(c.x+cos(a)*r,(low?.22:1.2+5.5*random()**1.5)+max(0,terrain(c.x+cos(a)*r,c.z+sin(a)*r)),c.z+sin(a)*r)}wing(b,b.to,K0*(.85+.3*b.off.y),dt,2.6);if(u.y<.34&&terrain(u.x,u.z)<-.2&&random()<dt*5)patter(u.x,u.z,.5)
  }else if(p.way==='line'){
   // Pelicans in single file, skimming the swell.
   const lead=p.birds[0];if(b===lead){const a=p.heading+.35*sin(p.t*.11);b.to.set(u.x+sin(a)*30,1.5+.6*sin(p.t*.5),u.z-cos(a)*30);const f=forward(b.yaw);if(terrain(u.x+f.x*60,u.z+f.z*60)>-1.5)p.heading+=dt*.6;p.at.copy(u).setY(0)}else{const q=p.birds[b.i-1];b.to.set(q.pos.x-sin(q.yaw)*2.1+sin(b.yaw)*7,q.pos.y+.1,q.pos.z+cos(q.yaw)*2.1-cos(b.yaw)*7)}wing(b,b.to,K0*(b===lead?1:clamp(dist(u,p.birds[b.i-1].pos)/2.3,.8,1.3)),dt);u.y=max(u.y,wave(u.x,u.z)+.55)
  }
  if(p.way!=='soar'&&u.y<ground+2.2&&ground>.2)u.y=damp(u.y,ground+2.6,3,dt);break}
 case 'down':{
  // Flare, legs forward, and settle.
  const q=b.to,d=dist(u,q),post=p.way==='post'||p.way==='tree',floor=post?p.at.y+standing(K)*b.size:p.way==='wade'?terrain(q.x,q.z)+standing(K)*b.size:wave(u.x,u.z)+draws(K);
  const slow=smoothstep(d,1,20);b.yaw+=clamp(wrap(angle(u,q)-b.yaw),-2.6*dt,2.6*dt);b.v=damp(b.v,lerp(1.4,K.speed*.85,slow),2.2,dt);const go=min(d,b.v*dt);u.x+=sin(b.yaw)*go;u.z-=cos(b.yaw)*go;u.y=damp(u.y,floor+(post?.35:.12)*min(1,d)+d*.17,2.8,dt);b.pitch=damp(b.pitch,lerp(.62,.06,slow),4,dt);b.bank=damp(b.bank,0,4,dt);b.legs=damp(b.legs,1,3,dt);b.want=lerp(1.15,.1,slow);b.fold=damp(b.fold,0,8,dt);
  if(d<(post?.18:.5)||b.t>14){b.state=p.way==='raft'?'swim':'stand';if(p.way==='raft'){b.off.set(u.x-p.goal.x,0,u.z-p.goal.z);patter(u.x,u.z,2.4);b.v=1.6}else{u.x=q.x;u.z=q.z}b.t=0;b.idle=4+random()*8;p.loop=0;if(p.goal&&p.birds.every(q=>['swim','stand'].includes(q.state))){p.at.copy(p.goal);if(p.way==='wade')p.at.y=0;p.goal=null;p.alarm=0}}
  break}
 }
}
// Small groups on their way somewhere, crossing in front of the player.
function passBy(p,dt){
 const o=player.pos,K=birdKinds[p.kind];
 if(!p.on){
  if((p.wait-=dt)>0||mode!=='playing'||under||lurking())return;p.on=true;p.t=0;p.calls=1.5+2*random();const ahead=look+(random()-.5)*1.1,near=13+30*random()**1.3,side=random()<.5?-1:1,a=ahead+side*(PI/2+(random()-.5)*.8),c=o.clone().addScaledVector(forward(ahead),near);p.heading=a;p.high=4.5+11*random()**1.4;
  for(const b of p.birds){const lag=b.i*(1.1+.5*random())*K.len*1.6;b.off.set((random()-.5)*2.2*K.len*p.birds.length,(random()-.5)*2.4,lag);b.state='fly';b.fold=b.neck=b.legs=0;b.yaw=a;b.v=K.speed;b.pos.set(c.x-sin(a)*(125+lag)+cos(a)*b.off.x,0,c.z+cos(a)*(125+lag)+sin(a)*b.off.x);b.pos.y=max(p.high,overLand(b.pos,a))+b.off.y}return
 }
 const lead=p.birds[0];p.at.copy(lead.pos).setY(0);if((p.calls-=dt)<0){p.calls=2.5+4*random();cry(p.kind,lead.pos,.7)}
 if(p.t>9&&dist(lead.pos,o)>150||p.t>40){p.on=false;p.wait=9+random()*22;for(const b of p.birds){b.state='gone';b.pos.y=-99}}
}
function flyPast(b,dt){
 const p=b.party,a=p.heading+.16*sin(p.t*.31+p.n),lead=p.birds[0];b.to.set(b.pos.x+sin(a)*40,max(p.high,overLand(b.pos,b.yaw))+b.off.y+.7*sin(p.t*.7+b.i),b.pos.z-cos(a)*40);
 // Stragglers beat a little harder.
 const back=b.i?((lead.pos.x-b.pos.x)*sin(a)-(lead.pos.z-b.pos.z)*cos(a))-b.off.z:0;wing(b,b.to,b.K.speed*clamp(1+back*.07,.85,1.2),dt)
}
// A long V passes over, high up, from one horizon to the other.
function startSkein(){
 const s=skein,a=random()*TAU,o=player.pos;s.heading=a;s.on=true;s.t=0;s.calls=2;const off=(random()-.5)*110,h=34+random()*22;s.at.set(o.x-sin(a)*330+cos(a)*off,h,o.z+cos(a)*330+sin(a)*off);
 for(const b of s.birds){const lag=Math.ceil(b.i/2),row=b.i%2?1:-1;b.off.set(lag*(1.9*b.K.len)*row,0,lag*2.1*b.K.len);b.state='fly';b.fold=b.neck=b.legs=0;b.yaw=a;b.v=b.K.speed;b.pos.copy(s.at);b.pos.x+=cos(a)*b.off.x-sin(a)*b.off.z;b.pos.z+=sin(a)*b.off.x+cos(a)*b.off.z}
}
function flySkein(b,dt){
 const s=skein,a=s.heading+.12*sin(s.t*.13);if(!b.i){b.to.set(b.pos.x+sin(a)*80,max(s.at.y,overLand(b.pos,b.yaw)+12)+2*sin(s.t*.2),b.pos.z-cos(a)*80);s.at.x=b.pos.x;s.at.z=b.pos.z}else{const l=s.birds[0],w=.5*sin(s.t*.5+b.i*1.9);b.to.set(l.pos.x+cos(l.yaw)*(b.off.x+w)-sin(l.yaw)*b.off.z+sin(l.yaw)*26,l.pos.y+.3*sin(s.t*.4+b.i),l.pos.z+sin(l.yaw)*(b.off.x+w)+cos(l.yaw)*b.off.z-cos(l.yaw)*26)}
 const l=s.birds[0],back=b.i?((l.pos.x-b.pos.x)*sin(l.yaw)-(l.pos.z-b.pos.z)*cos(l.yaw))-b.off.z:0;wing(b,b.to,b.K.speed*clamp(1+back*.09,.8,1.25),dt)
}
// The eagle folds its wings, comes down like a stone, and takes a fish off the top of the water.
function startHunt(){
 const p=parties.find(p=>p.kind==='eagle'&&!p.far&&p.birds[0].state==='fly');if(!p||!daylight()||rough()||under||lurking())return false;const o=player.pos;
 for(let i=0;i<24;i++){const a=look+(random()-.5)*1.5,r=20+random()*26,x=o.x+sin(a)*r,z=o.z-cos(a)*r;if(terrain(x,z)>-1.2||collision({x,z},3)||dist({x,z},boat.pos)<13||hidden(a)>.4)continue;hunt={b:p.birds[0],at:vec(x,0,z),stage:0,t:0,fish:caughtFish()};cry('eagle',hunt.b.pos,1);return true}return false
}
function flyHunt(b,dt){
 const h=hunt,u=b.pos,K=b.K;h.t+=dt;
 if(h.stage===0){
  // Line up from well above and far enough back.
  const a=angle(h.at,u),d=dist(u,h.at);b.to.set(h.at.x+sin(a)*34,max(30,overLand(u,b.yaw)+5),h.at.z-cos(a)*34);wing(b,b.to,K.speed*1.15,dt,1.2);if(d<46&&d>16&&u.y>17||h.t>14){h.stage=1;h.t=0}
 }else if(h.stage===1){
  const d=dist(u,h.at),fall=u.y;b.yaw+=clamp(wrap(angle(u,h.at)-b.yaw),-2.6*dt,2.6*dt);const go=atan2(max(0,fall-.45),max(.5,d));b.v=damp(b.v,24,1.1,dt);b.pitch=damp(b.pitch,-go,5,dt);b.bank=damp(b.bank,0,5,dt);b.turn=0;u.x+=sin(b.yaw)*b.v*cos(go)*dt;u.z-=cos(b.yaw)*b.v*cos(go)*dt;u.y-=b.v*sin(go)*dt;b.want=0;b.tuck=damp(b.tuck||0,u.y>4?1:0,7,dt);b.legs=damp(b.legs,u.y<5?1:0,7,dt);
  if(d<1.6||u.y<.5){h.stage=2;h.t=0;const q=vec(u.x+sin(b.yaw)*.6,0,u.z-cos(b.yaw)*.6);burst(q,1.15,{vx:sin(b.yaw)*3.4,vz:-cos(b.yaw)*3.4});h.fish.visible=true;u.y=max(u.y,.5)}
 }else{
  // It labours off with its catch, low at first.
  b.tuck=damp(b.tuck||0,0,8,dt);b.legs=1;const a=h.away??=angle(player.pos,u)+(random()<.5?1:-1)*.7;b.to.set(u.x+sin(a)*40,max(overLand(u,b.yaw),min(26,2.5+h.t*2.3)),u.z-cos(a)*40);b.gliding=false;b.idle=1;wing(b,b.to,K.speed*(.62+.05*min(8,h.t)),dt);b.want=1.25;if(random()<dt*30*max(0,1-h.t/3))drop(u.x,u.y-.35,u.z,0,-.5,0,.008);
  if(h.t>16||dist(u,player.pos)>170){h.fish?.removeFromParent();hunt=null;huntWait=80+random()*110;b.t=0;b.legs=0}
 }
}
// Its catch is made ready when the hunt begins, because painting a fish takes a moment.
function caughtFish(){const f=school.find(f=>f.model&&f.cm<70&&!f.def.tier)||school.find(f=>!f.def.tier&&f.cm<70)||school[0],m=fishModel(f.def,'');m.scale.setScalar(.42);m.visible=false;world.add(m);return m}
// Something loud on the water. Rafts and waders within reach take off.
function alarmBirds(at,r){if(!startle||r>startle.r)startle={at:at.clone(),r}}
function drawBirds(dt){
 const n={};for(const k in flocks)n[k]=0;
 for(const b of wild){
  if(b.state==='gone')continue;const f=flocks[b.kind],K=b.K,u=b.pos;if(!f)continue;
  // The beat: a strong stroke down with the wing spread, a quicker one up with the hand folded back.
  b.beat=damp(b.beat,b.want,b.want>b.beat?9:4,dt);b.ph+=dt*TAU*K.beat*(.72+.36*b.beat)*(b.want>.05||b.beat>.12?1:0);const A=b.beat*(K.len<.3?.95:.72),up=cos(b.ph),s=sin(b.ph+.35*up),tuck=b.tuck||0,glide=1-min(1,b.beat);
  const i=n[b.kind]++,a=f.geometry.attributes.iA.array,c=f.geometry.attributes.iB.array,o=i*4;
  a[o]=K.lift*(.4+.6*glide)+A*s*.92+.02*sin(b.t*2.3+b.i)*glide-.1*tuck;a[o+1]=A*(.55*sin(b.ph-1.15)-.12)-.03*glide+.35*tuck;a[o+2]=max(b.fold,tuck*.34);a[o+3]=A*max(0,up)*.62+tuck*.9;
  c[o]=b.legs;c[o+1]=b.neck;c[o+2]=b.look;c[o+3]=-A*up*.16;
  const cp=cos(b.pitch),sp=sin(b.pitch),cb=cos(b.bank),sb=sin(b.bank);_bf.set(sin(b.yaw)*cp,sp,-cos(b.yaw)*cp);_br.set(cos(b.yaw),0,sin(b.yaw));_bu.crossVectors(_br,_bf);_bq.copy(_br).multiplyScalar(cb).addScaledVector(_bu,-sb);_bu.multiplyScalar(cb).addScaledVector(_br,sb);
  _bm.makeBasis(_bf,_bu,_bq).scale(_nv.setScalar(b.size));_bm.setPosition(u.x,u.y-A*s*.05*K.len*(b.state==='swim'?0:1),u.z);f.setMatrixAt(i,_bm);f.instanceColor||f.setColorAt(0,col(1));f.instanceColor.setXYZ(i,b.tone,b.tone,b.tone)
 }
 for(const k in flocks){const f=flocks[k];f.count=n[k]||0;f.visible=f.count>0;if(!f.count)continue;f.instanceMatrix.needsUpdate=f.geometry.attributes.iA.needsUpdate=f.geometry.attributes.iB.needsUpdate=f.instanceColor.needsUpdate=true}
 if(hunt?.fish){const b=hunt.b,m=hunt.fish;m.position.set(b.pos.x-sin(b.yaw)*.05,b.pos.y-.36*b.size,b.pos.z+cos(b.yaw)*.05);m.rotation.set(0,PI/2-b.yaw,.12*sin(now*14)*max(0,1-hunt.t/9))}
}
function tendWildlife(dt){
 if(!parties.length)return;
 if(dt>0){
  {const b=foe();if(mode==='playing'&&b.state==='omen'&&!b.hushed){b.hushed=true;alarmBirds(boat.pos,190)}else if(b.state==='away')beast.hushed=jaeger.hushed=false}
  const calm=daylight()&&!rough();for(const p of parties){const asleep=!calm&&(['soar','dart','line','pass'].includes(p.way)||p.way==='wheel'&&!daylight());if(asleep){if(!p.far){for(const b of p.birds){b.state='gone';b.pos.y=-99}p.far=true}p.on=false;p.retry=4;p.wait=5;continue}mindParty(p,dt)}tendBeasts(dt);startle=null;
  if(skein){if(skein.on){skein.t+=dt;if((skein.calls-=dt)<0){skein.calls=.5+random()*1.3;if(skein.kind==='goose')cry('goose',skein.birds[random()*9|0].pos,.8)}if(skein.t>60||skein.t>14&&dist(skein.birds[0].pos,player.pos)>350){skein.on=false;skeinWait=70+random()*130;for(const b of skein.birds){b.state='gone';b.pos.y=-99}}}else if(calm&&(skeinWait-=dt)<0)startSkein()}
  if(!hunt&&calm&&(huntWait-=dt)<0&&!startHunt())huntWait=9;
  for(const b of wild){mindBird(b,dt);clearGround(b,dt)}
 }
 drawBirds(dt)
}
