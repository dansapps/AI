// The Angler, which only comes at night. The first time there is only a small island, a long way out, that is on no chart. Whoever goes near sees it sink, and then a mouth opens under the
// boat. The second time a blue light hangs over the water; it belongs to the same creature, which comes up and gives chase. From then on it only comes to lure,
// and a lure thrown in front of the light on a Storm class rod will be taken. Its body is in 08h-angler.js.
const angler={state:'away',t:0,wait:70,model:null,body:anglerState(),fish:null,mouth:vec(0,-60,0),head:vec(0,-60,0),home:vec(),light:vec(),yaw:0,n:1,way:0,spin:1,fade:0,first:false,raid:0,run:null,rail:null,stay:0,asked:false,shy:0,told:0,heard:0,
 off:vec(),grab:null,towed:0,beat:0,lamp:null,blows:0,shut:0,get hook(){return this.mouth}};
const ANGLER_FIGHT={power:3.05,vigour:2.7},anglerStages=[
 {way:'haul',name:'The pull',tip:'Reel between its strokes',says:''},
 {way:'dark',name:'Lights out',tip:'Point the rod along the line, then reel',says:'Its light goes out   ·   Follow the line yourself'},
 {way:'maw',name:'The maw',tip:'Reel, it is out of breath',says:'It is turning on you   ·   Reel fast when it comes at the boat'}];
const isAngler=f=>f?.def?.id===ANGLER,anglerHere=()=>!['away','lure'].includes(angler.state);
const anglerPause=()=>(game.mode==='Career'||game.mode==='Simulation'?[70,150,210]:[45,90,130])[min(2,game.anglerSeen)]*(1+.6*random())*(game.records[ANGLER]?1.7:1);
function anglerTo(s){angler.was=angler.state;angler.state=s;angler.t=0;angler.told=0}
function anglerReset(){
 const b=angler;b.model??=anglerModel();if(!b.model.root.parent)scene.add(b.model.root);
 Object.assign(b,{state:'away',t:0,fish:null,fade:0,raid:0,run:null,rail:null,grab:null,wait:anglerPause(),lamp:null});b.model.root.visible=false;Object.assign(b.body,{light:0,throat:0});
 // One that was beaten earlier still lies where it was left.
 const a=game.afloat;if(a&&a.region===region&&a.left>0){Object.assign(b,{n:3,left:a.left,lie:a.way,fade:1,twitch:0,prize:{cm:a.cm}});b.home.set(a.x,0,a.z);anglerLie(1);anglerTo('float')}else game.afloat=null
}
// Far out, deep, with open water all round and nothing in between.
function anglerSpot(){
 const p=boat.pos,eye=player.pos.y+1.6,least=region===2?15:30;let best=-1e9,at=null;
 for(let i=0;i<220;i++){
  const a=look+(random()+random()-1)*(i<120?1.1:PI),d=280+random()*170,q=p.clone().addScaledVector(forward(a),d);q.y=0;let low=99,open=true;
  for(let k=0;k<9&&open;k++){const s=k?q.clone().addScaledVector(forward(k*TAU/8),32):q;low=min(low,depthAt(s));if(low<least||collision(s,14)||abs(s.x)>EDGE.x||s.z<EDGE.north)open=false}
  for(let t=.03;t<1&&open;t+=.02){const x=lerp(p.x,q.x,t),z=lerp(p.z,q.z,t);if(terrain(x,z)>lerp(eye,.6,t)-.5)open=false}
  if(!open)continue;const s=-abs(wrap(a-look))*1.6+min(low,60)*.03;if(s>best){best=s;at=q}
 }
 return at
}
const anglerRests=()=>-(angAt('up',4.5)-.02)*ANG,LAIR=30.5;
function anglerArrive(q){
 const b=angler,A=b.body,to=angle(q,boat.pos),d=round(dist(q,boat.pos)),n=b.n=min(3,game.anglerSeen+1),side=random()<.5?1:-1;
 Object.assign(b,{spin:side,asked:false,shy:0,raid:0,heard:5,blows:0,towed:0,first:game.anglerSeen<2,fish:null,fade:1});b.home.copy(q);A.v.set(0,0,0);A.bend[0]=A.bend[1]=0;A.tv.set(0,0,0);
 // The island lies crosswise, so that nothing about it looks like a head.
 squidTurn(A,forward(n===1?to+side*1.9:to).setY(n===1?-.05:0),_worldUp,1e3,1);A.at.copy(q);A.light=0;A.open=.08;A.throat=0;
 if(n===1){A.at.y=anglerRests();A.at.addScaledVector(A.f,4.5*ANG)}else{A.at.y=-LAIR;A.at.addScaledVector(A.f,-9*ANG)}
 // Where its light and its head are is worked out at once: everything that asks how near the boat is goes by them.
 anglerTo('lure');anglerTip(b,1e3);anglerPoint(A,A.tip.x,A.tip.y,A.tip.z,b.light);b.head.copy(A.at);anglerPoint(A,6.2,0,0,b.mouth);const way=compassWay(angle(player.pos,q));
 announce(n===1?`There is a small island out there that is on no chart   ·   Look ${way}, ${d} m`:n===2?`A blue light has come up over the water   ·   Look ${way}, ${d} m`:`The blue light is back   ·   Look ${way}, ${d} m`,7);if(n>1)sfx('hum',.8,d)
}
const anglerGone=()=>{const b=angler;if(['away','sink'].includes(b.state))return;b.raid=0;b.run=null;b.way=angle(boat.pos,b.body.at)+b.spin*.4;anglerTo('sink')};
// An encounter is over. It is only counted once it has really come for the boat.
function anglerDone(says){game.anglerSeen=min(999,game.anglerSeen+1);save();notify(says,6);anglerGone()}
function anglerFree(loss){const b=angler;if(b.state==='float')return;b.fish=null;if(b.state==='tow')return anglerDone(b.towed>=60?'It tears itself off the hook and is gone   ·   The crane held her':'The hook comes free   ·   It lets go of the boat and sinks');if(loss&&b.state==='hooked'){game.anglerLost++;save()}anglerGone()}
const anglerStandIn=()=>{const b=angler,def=species[ANGLER],cm=round(def.cm*(.94+random()*.12));return {i:-1,pos:b.mouth.clone(),home:b.mouth.clone(),def,cm,kg:weightOf(def,cm),variant:'',rare:false,dir:0,energy:1,pace:3,model:null,depth:-3,legend:false,myth:true,special:true,tilt:0}};
// How close the boat is to whatever it has been drawn to: the shore of the island, which is so many metres from its middle, or the light.
const ISLE=4.5*ANG;
const anglerNear=()=>angler.n===1?dist(angler.home,boat.pos)-ISLE:dist(angler.light,boat.pos);
// ---- Decisions, thirty times a second.
function anglerThink(dt){
 const b=angler,A=b.body,c=fishery,o=boat,aboard=player.state!=='foot';
 if(b.state==='away'){
  if(!aboard||race||tourney||night<.6||beast.state!=='away'||jaeger.state!=='away'||!game.count&&!free()||mode!=='playing')return;
  if(truce())return;if((b.wait-=dt)>0||hooked()||['biting','resolved'].includes(act())||under||showcase)return;const q=anglerSpot();if(!q){b.wait=6;return}return anglerArrive(q)
 }
 for(const f of school)if(f!==c.target&&!f.doomed&&dist(f.pos,b.head)<(b.state==='lure'?26:60)){f.fin=0;if(f.state!=='escaped')angling.flee(f,b.head,1.2,'the light')}
 const T=b.t;
 switch(b.state){
 case 'lure':{
  const near=anglerNear();if(race||tourney||night<.28||T>780||near>1100){notify(b.n===1?'The island is gone':'The light has gone out',4);b.wait=max(b.wait,60);return anglerGone()}
  if(b.n>1&&(b.heard-=dt)<0){b.heard=9+random()*8;sfx('hum',.75,min(90,near*.4))}
  // From the third time on it takes a lure that is worked in front of its light, if there is a rod behind it that can hold it.
  if(b.n>2&&angling.inWater()&&c.age>1.2&&dist(c.pos,b.light)<14&&!c.target){
   if((b.shy+=dt)>1.6&&!b.asked){b.asked=true;if(manning()||!holds(species[ANGLER]))notify('Something breathes the lure in and spits it out   ·   It takes the '+rodName(species[ANGLER].rod)+' rod or bigger to hold it',7);else{b.fish=anglerStandIn();b.fish.pos.copy(c.pos);angling.seize(b.fish,game.mode==='Simulation'?1.8:game.mode==='Arcade'?5:3.6);anglerTo('strike');sfx('bite');sfx('gulp');shake=max(shake,.03);return}}
  }else if(!angling.inWater()){b.shy=0;b.asked=false}
  if(near<20&&aboard&&!hooked()&&act()!=='biting'){
   if(!['idle','resolved'].includes(act()))clearLine('Line taken in');if(b.n===1){anglerTo('dive');sfx('surge',1.5);sfx('deep');alarm('The island is sinking',4)}else{anglerTo('rise');sfx('deep');notify('The light goes out',3)}
  }break}
 case 'dive':{
  // Down with the island, then across under the boat and up.
  if(!aboard||race||tourney||T>36||dist(A.at,o.pos)>210){notify('Whatever it was, it has let you go',5);return anglerGone()}
  if(T>5&&!b.told){b.told=1;notify('Something enormous is under the boat',4);sfx('call',.8)}
  if(T>6&&depthAt(o.pos)<8){notify('It does not follow into the shallows',5);return anglerGone()}
  if(T>7.4&&dist(A.at,o.pos)<5&&A.f.y>.86&&A.at.y<-26||T>18&&dist(A.at,o.pos)<14){b.raid=1;b.shut=0;anglerTo('maw');sfx('gape',1.2);sfx('surge',1.4);shake=max(shake,.03)}break}
 case 'maw':return anglerMaw(dt,T);
 case 'tow':case 'strike':case 'hooked':if(c.target!==b.fish)anglerGone();break;
 case 'float':{
  // It gets its breath back in the end. The clock stands still while it is in the net.
  if(netBusy()&&net.quarry===anglerQuarry)break;const was=b.left;b.left-=dt;if(game.afloat)game.afloat.left=round(b.left);if(b.left<120&&was>=120)announce('The Angler is getting its breath back   ·   Two minutes',5);if(b.left<=0){game.afloat=null;anglerDone('It has got its breath back, and sinks')}break}
 case 'rise':if(T>1.5&&!b.told){b.told=1;sfx('gape',1.3);sfx('surge',1.5);shake=max(shake,.06);wet=max(wet,.35);alarmBirds(b.head,220);slowUntil=performance.now()+900}if(T>3.9||T>2.9&&dist(A.at,o.pos)>60){b.raid=1;b.stay=24;b.speed=hypot(A.v.x,A.v.z);b.gap=0;anglerTo('chase');alarm('It is coming for the boat   ·   Full throttle',5)}break;
 case 'chase':{
  const m=anglerPoint(A,7,-1,0,_nv),gap=hullOff(m).gap;b.beat-=dt;if(b.beat<0){b.beat=5+random()*3;sfx('gape',.8)}
  if(!aboard||race||T>b.stay||gap>(T<7?130:75)||depthAt(_nv.copy(A.at).addScaledVector(A.f,25))<7)return anglerDone('It gives up and sinks back   ·   You were faster');
  if(gap<1.6&&A.f.dot(_nv.subVectors(o.pos,A.at).setY(0).normalize())>.7){
   // It has her by whichever end was nearer.
   const l=o.local(A.at),z=clamp(l.z,-.36*o.len,.36*o.len),x=abs(l.z)>o.len*.5?0:Math.sign(l.x)*.3*o.beam;b.grab={x,z,way:wrap(angle(A.at,o.pos)-o.yaw)};b.blows=0;anglerTo('shake');sfx('crunch',1.2);sfx('clamp',1);mythBlow(.9,x||(l.x>0?.3:-.3),z,'bite');hurt(2.4,1,l.x<0?-1:1,z);alarm('It has the boat',3)
  }break}
 case 'shake':{
  const w=T*7.2,e=smoothstep(T,.3,1)*(1-smoothstep(T,8.4,9.3)),k=clamp(6.4/o.len,.55,1);
  // Like a dog with a rat: hard to one side, hard to the other, and a pause to get a better hold.
  const rest=.35+.65*smoothstep(sin(T*1.5),-.5,.2);o.a+=(cos(w)*2.5*k*e*rest-o.a)*min(1,dt*9);o.load=.24*sin(w*.9+.6)*e*rest*k;o.dip=.1*sin(w*.55)*e*k;o.v.multiplyScalar(exp(-dt*3));o.v.addScaledVector(right(o.yaw),cos(w+.5)*5*e*rest*dt);dragDown(e*(.3+.3*max(0,sin(w*.5))),dt);shake=max(shake,.014*e);
  if(floor(w/PI)!==b.blows){b.blows=floor(w/PI);if(e>.4){sfx(b.blows%2?'grind':'creak',.8);overRail(b.blows%2?1:-1,.7);if(b.blows%5===2)hurt(1.3,1,b.blows%2?1:-1,b.grab.z)}}
  if(T>9.4){o.v.addScaledVector(A.f,3.4);o.vr+=.7*b.spin;sfx('slam',.8);anglerDone('It lets go of her   ·   Hull '+round(hullOf())+'%')}break}
 case 'sink':if(T>9){anglerTo('away');b.wait=anglerPause();b.fade=0;b.model.root.visible=false}break
 }
}
// The mouth is round the boat. It closes, and it pulls, and she keeps coming up. On the crane boat there is something to be done about it.
function anglerMaw(dt,T){
 const b=angler,o=boat,c=fishery,crane=o.id===8,end=crane?52:23;if(player.state==='foot'){b.raid=0;return anglerGone()}
 if(T<4)o.v.multiplyScalar(exp(-dt*1.5));else{
  if(b.told<1){b.told=1;b.shut=1;sfx('clamp',1.2);sfx('grind',.8);mythBlow(.5,.3*b.spin*o.beam,0,'bite');hurt(1.6,1,b.spin,.1*o.len);shake=max(shake,.06);alarm(crane?'It is dragging her under   ·   Get to the crane and cast':'It is trying to swallow the boat',5)}
  const e=smoothstep(T,4,5.4)*(1-smoothstep(T,end-1.4,end)),w=(T-4)*1.18,give=clamp(2.95/o.beam,.6,1.15);dragDown(e*(.52+.48*smoothstep(sin(w-.5),-.2,.7)),dt);o.load=.2*give*sin(w*.62)*e;o.dip=.085*give*sin(w*.47+.8)*e;o.v.multiplyScalar(exp(-dt*3));shake=max(shake,.007*e);
  if(floor(w/PI)!==b.blows){b.blows=floor(w/PI);if(e>.4){sfx('creak');sfx(b.blows%2?'grind':'surge',.7);overRail(b.blows%2?1:-1,1);if(b.blows%3===1)hurt(.8,1,b.blows%2?1:-1,(random()-.5)*o.len*.6)}}
  if(crane&&!manning()&&T>9+b.told*9){b.told++;notify('The crane can hold it   ·   E at its foot, then cast',5)}
  // Anything thrown from the crane finds it: there is nothing else down there.
  if(manning()&&(angling.inWater()||c.state==='airborne'&&!throwing()&&c.flight>.3))return anglerSnag();
 }
 if(T>end){for(const k of [-1,1])burst(o.point(k*o.beam*.9,0),4,{quiet:k>0});o.vy+=1.3;anglerDone(crane?'It gives up   ·   It could not take her under':'It cannot take her under   ·   It lets go')}
}
function anglerSnag(){
 const b=angler,c=fishery;if(netting()){rigger.kind='hook'}clearLine();fitTackle();const f=b.fish=anglerStandIn();c.pos.copy(b.mouth);f.pos.copy(b.mouth);c.line_out=dist(c.pos,player.pos);c.hookset_quality=1;c.hook=null;c.state='hookset';angling.startFight(f);
 b.towed=0;b.raid=0;b.clear=false;b.haul=null;b.off.set(0,0,0);boat.anchor=false;titanBegin(angle(boat.pos,b.home)+.4*b.spin,3,null);Object.assign(tug,{run:0,nextRun:2,nextJump:99,rush:0,air:false,hold:false,cue:0,d:16});b.off.subVectors(b.mouth,c.pos);anglerTo('tow');sfx('clank');sfx('gape',1.2);shake=max(shake,.06);alarm('The hook has it   ·   Hold on, it is running with the boat',5)
}
function anglerHooked(){
 const b=angler,c=fishery,u=c.pos;anglerTo('hooked');Object.assign(tug,{run:0,nextRun:1.8,nextJump:99,rush:0,at:0,arm:0,cue:0,dazed:0,air:false,hold:false,flying:false});titanBegin(angle(player.pos,u),3,null);b.off.subVectors(b.mouth,u);c.line_out=dist(u,player.pos);c.line_tension=.34;
 if(boat.anchor){boat.anchor=false;newsQueue.push(['The anchor tore loose',3])}sfx('gape');notify('Storm class   ·   The Angler is on the line',4)
}
// ---- On the line. The crane only has to hold for a minute. With the rod there are three short stages.
function anglerFight(dt){
 const b=angler,c=fishery,f=c.target,u=c.pos,p=player.pos,q=tug;
 if(b.state==='tow'){
  b.towed+=dt;const T=b.towed,k=smoothstep(T,1.2,3.6)*(1-smoothstep(T,57,60)),surge=sin(T*.9)>-.2,to=deepWay();if((q.sound=(q.sound||0)-dt)<0){q.sound=1.4;q.goal=to}
  // It swims for deep water with the boat behind it, far enough ahead that the island on its back clears the bow. She swings from side to side
  // as she is dragged along, so that from the crane it is seen past the hardtop, now on one side and now on the other.
  b.haul=(b.haul??to)+clamp(wrap((q.goal??to)-(b.haul??to)),-.35,.35)*dt;const g=boat.pos.clone().addScaledVector(forward(b.haul+.25*sin(T*.37)),lerp(26,52,smoothstep(T,0,4.5))),v=T<6?21:surge?9.5:6.5;b.clear||=dist(u,boat.pos)>41||T>7;let vx=damp(sin(q.h)*q.v,clamp((g.x-u.x)*.9,-v,v)+boat.v.x,1.8,dt),vz=damp(-cos(q.h)*q.v,clamp((g.z-u.z)*.9,-v,v)+boat.v.z,1.8,dt);
  q.v=hypot(vx,vz);if(q.v>.1)q.h=atan2(vx,-vz);u.x+=vx*dt;u.z+=vz*dt;u.y=damp(u.y,b.clear?wave(u.x,u.z)+1.1+.5*sin(T*.9):-19,b.clear?1.3:3.8,dt);c.line_tension=damp(c.line_tension,k*(surge?.86:.6)+.06*sin(T*5),4,dt);c.line_out=dist(u,p);
  const h=angle(boat.pos,u);if(boat.v.length()<7.4)boat.v.addScaledVector(forward(h),(surge?5.4:2.6)*k*dt);boat.a+=clamp(wrap(h+.62*sin(T*.42+.5)*b.spin-boat.yaw),-1,1)*dt*3.2*k;boat.anchor=false;titanRock(dt,.55+.4*(surge?1:0),{beat:2.2,k:.8});if(random()<dt*1.1)sfx('creak',.6);
  if(lookingOn()&&now-lastLook>.6)look+=wrap(h-look)*min(1,dt*1.6);f.pos.copy(u);f.dir=q.h-PI/2;if(T>=60)return angling.lose('It tore itself off the hook','snap');return
 }
 const sim=game.mode==='Simulation',easy=game.mode==='Arcade',reel=+angling.input.reel,press=+angling.input.rod,st=c.fish_stamina,last=c.round>=2,way=anglerStages[min(2,c.round)].way,helped=boat.id===8&&onDeck(),
  power=ANGLER_FIGHT.power*f.energy/strength()*(easy?.64:1)*(helped?.8:1)*(1.02+.06*sin(c.fight_time*1.2)),vigour=ANGLER_FIGHT.vigour*(easy?.5:sim?1.25:1)*(helped?.7:1),heading=angle(p,u),error=wrap(heading-look),ahead=cos(error);
 let hard=.3,open=1,lean=.051,extra=0,follow=1,pace=3,y=-4.6,near=27,far=1e3;q.at+=dt;
 if((q.sound=(q.sound||0)-dt)<0){q.sound=.4;if(depthAt(u)<20){const to=wrap(deepWay()-heading);if(abs(to)>.25)q.dir=to>0?1:-1}}
 const stroke=(run,gap,flip)=>{q.run=run*min(1,st*2.4);q.nextRun=run+gap;if(random()<flip&&depthAt(u)>10)q.dir*=-1;if(st>.15)sfx('run',.8)};
 if((q.nextRun-=dt)<=0&&!(q.rush>0)){
  if(way==='haul')stroke(1.1+.5*random(),1.7+1.1*random(),.5);else if(way==='dark'){stroke(.9+.5*random(),1.7+1.3*random(),1);b.wink=random()<.5?.9:0}
  // It comes at the boat with its mouth open, snaps shut beside it and has to get its breath back.
  else if(c.tired||q.dazed>0)q.nextRun=.5;else{q.rush=2.6;q.nextRun=1;sfx('gape',.9);if(lookingOn())notify('It is coming   ·   Reel fast',1.6)}
 }
 q.run=max(0,q.run-dt);b.wink=max(0,(b.wink||0)-dt);const surge=q.run>0&&st>.08&&!c.tired;
 if(way==='haul'){hard=surge?.84:.3;open=surge?.25:1.1;pace=surge?8.4:3.4;y=-5-(surge?6:0)}
 else if(way==='dark'){hard=surge?.8:.35;open=(surge?.25:1.2)*smoothstep(ahead,.55,.93);lean=.2;follow=easy?1:0;pace=surge?9:5;y=-11}
 else{
  const rushing=q.rush>0;if(rushing){q.rush-=dt;if(q.rush<=0||q.d<near+1){q.rush=0;q.dazed=5.6;q.run=0;sfx('clamp');shake=max(shake,.05);burst(u,4);titanWash(u,1.2);wet=max(wet,.35)}}else if(q.dazed>0&&(q.dazed-=dt)<=0){q.run=1.5;q.nextRun=4.2;sfx('run')}
  if(rushing){hard=.03;open=.2;pace=11;y=-3}else if(q.dazed>0){hard=.3;open=1.35;pace=2;y=-3.4}else{hard=surge?.86:.38;open=surge?.25:.8;pace=surge?9:4.4;y=-6}
 }
 q.air=false;q.cue=c.tired?1:q.rush>0?2:surge?-1:open>.45?1:0;const pull=power*(.3+.7*st)*hard;if(titanStrain(dt,{power,vigour,pull,error,lean,extra,open,patience:q.rush>0?3.4:5.2}))return;
 if(last){if(c.fish_stamina<.25)c.tired=true;else if(c.fish_stamina>.42)c.tired=false}if(c.tired&&c.line_out<reachOf(f)*1.4)q.run=0;
 if(c.fish_stamina<.06&&!last){const S=anglerStages[++c.round];c.fish_stamina=1;c.tired=false;Object.assign(q,{run:0,nextRun:2.6,rush:0,dazed:0,at:0});burst(u,4);sfx('gape',.9);sfx('rare');shake=max(shake,.026);titanWash(u,.9);notify('Stage '+(c.round+1)+'   ·   '+S.says,4.6)}
 if(titanReel(dt,{pull,surge,near:c.tired?22:near,far}))return;const spirit=.35+.65*st;mythTow(c,heading,surge,dt,false);c.line_out=titanStep(dt,{pace:pace*spirit+.6,calm:c.tired,agile:.85,y,berth:c.tired?13:18});titanRock(dt,c.line_tension*(surge?1.3:.85)*spirit,{beat:2,k:1.1});
 f.dir=q.h-PI/2;f.tilt=0;f.pos.copy(u);if(last&&c.tired&&c.line_out<34&&!(q.run>0)&&!(q.rush>0))return anglerBeaten();
 if(!under&&lookingOn()&&now-lastLook>.43&&follow){look+=wrap(heading-look)*min(1,dt*3.2*follow);pitch=damp(pitch,clamp(-atan2(1.65-max(-2.5,u.y)*.7,max(3,dist(p,u))),-.6,.4),2.4,dt)}
}
// Beaten. It rolls over on its side at the surface and stays there: no rod will ever lift that. It lies there long enough to fetch the right boat.
const AFLOAT=900;
function anglerBeaten(){
 const b=angler,c=fishery,f=c.target;b.prize={cm:f.cm,spent:c.fight_time};b.fish=null;b.left=AFLOAT;b.twitch=0;b.lie=b.yaw;b.home.copy(b.body.at).setY(0);anglerTo('float');clearLine();tool=1;
 game.afloat={region,x:round(b.home.x),z:round(b.home.z),way:+b.lie.toFixed(3),cm:f.cm,left:AFLOAT};game.anglerSeen=min(999,game.anglerSeen+1);save();sfx('gape',.7);sfx('deep');sfx('rare');shake=max(shake,.03);slowUntil=performance.now()+900;
 alarm('The Angler is beaten   ·   It rolls over and lies at the surface',5);newsQueue.push([boat.net?'Now the net   ·   Take the launcher in the bow':free()||game.owned.craft.includes(CATCHER)?'No rod can lift that   ·   Fetch the Beast Catcher from the marina':'No rod can lift that   ·   It takes the Beast Catcher, $'+craft[CATCHER][1].toLocaleString('en-US')+' at the marina',8])
}
// How it lies: on its side, head a little low, a third of it out of the water. k is 1 to put it there at once.
function anglerLie(k,h=0){
 const b=angler,A=b.body,t=now,s=b.spin||1,roll=1.12+.03*sin(t*.31),f=_am.copy(forward(b.lie)),u=_an.set(0,cos(roll),0).addScaledVector(right(b.lie),s*sin(roll)*(1-.0));f.y=-.03+.02*sin(t*.4)+.05*(b.twitch||0)*sin(t*9);
 if(k)squidTurn(A,f,u,1e3,1);const y=wave(b.home.x,b.home.z)-7.6+.5*sin(t*.55);if(k){A.at.copy(b.home).setY(y);A.v.set(0,0,0)}return y
}
// ---- Movement and drawing, once a frame.
const _am=vec(),_an=vec(),_ao=vec();
function anglerGo(A,g,speed,dt,{quick=1.6,climb=speed*.6,drift=null}={}){
 const dx=g.x-A.at.x,dz=g.z-A.at.z,d=hypot(dx,dz)||1e-3,v=min(speed,d*1.1)/d;A.v.x=damp(A.v.x,dx*v+(drift?.x||0),quick,dt);A.v.z=damp(A.v.z,dz*v+(drift?.z||0),quick,dt);A.v.y=damp(A.v.y,clamp((g.y-A.at.y)*1.1,-climb,climb),quick*1.2,dt);A.at.addScaledVector(A.v,dt)
}
// Where the esca wants to hang, in the frame of the body: over the mouth, and in the lure high enough to clear the water by a good two metres.
function anglerTip(b,dt){
 const A=b.body;_ao.set(10.2,5.6,0);if(b.state==='lure'&&b.n>1){const y=(5.4+.5*sin(now*.8)-A.at.y)/ANG;_ao.set(10.4+.7*sin(now*.53),y,.9*sin(now*.41))}else if(b.state==='float'){_nv.copy(A.at).addScaledVector(A.f,9.6*ANG).addScaledVector(right(b.lie),b.spin*3*ANG).setY(.5).sub(A.at);_ao.set(_nv.dot(A.f)/ANG,_nv.dot(A.u)/ANG,_nv.dot(A.r)/ANG)}else if(b.state==='maw')_ao.set(9.5,lerp(7.4,4.4,smoothstep(b.t,4,6)),1.5*sin(now*.7));else if(b.state==='sink')_ao.set(4,11,0);else if(b.state==='shake')_ao.set(7.6,12.4,3.2*sin(now*2.1));else if(b.state==='tow')_ao.set(7,9.4,0);else if(b.state==='chase'||b.state==='rise')_ao.set(9.6,7.6+.5*sin(now*2),0);
 if(dt>99){A.tip.copy(_ao);A.tv.set(0,0,0)}else swingEsca(A,_ao,dt)
}
// How far its jaws stand open round a boat: as far as they must for the teeth to stay a hand's breadth off the hull, and how it holds one it has caught by the rail.
const MAW_Y=10.6,BITE={y:2.65,open:.484,back:5.9},anglerRoom=o=>.26+.0335*o.beam+.0185*o.len+(o.len>15?.065:0);
function anglerSwim(dt){
 const b=angler,A=b.body,M=b.model,c=fishery,o=boat,p9=player.pos;if(!M)return;const room=anglerRoom(o);if(b.state==='away'){if(!b.warm)M.root.visible=false;anglerLamp(0);return}
 b.t+=dt;const h=min(dt,.05),T=b.t,to=angle(A.at,o.pos),f=_am.copy(A.f),u=_an.set(0,1,0),g=_ao;let turn=1.6,open=.1,light=0,throat=0,wag=.35,beat=1.4,mouth=null;
 A.flat=damp(A.flat||0,b.n===1&&(b.state==='lure'||b.state==='dive'&&T<6)?1:0,2.5,h);
 if(b.state==='lure'){
  g.copy(b.home);if(b.n===1){A.flat=1;g.addScaledVector(A.f,4.5*ANG).setY(anglerRests()+.06*sin(T*.6));A.at.copy(g);A.v.set(0,0,0);beat=.5;wag=.12;open=.05}
  else{f.copy(forward(angle(b.home,o.pos)));turn=.35;g.addScaledVector(A.f,-9*ANG).setY(-LAIR+.5*sin(T*.5));anglerGo(A,g,1.5,h);light=smoothstep(T,.5,4);wag=.2;beat=.8;open=.3+.05*sin(T*.7)}
 }else if(b.state==='dive'){
  if(T<4.6){A.v.y=damp(A.v.y,-.8-T*2.1,2.5,h);A.at.addScaledVector(A.v,h);if(random()<h*16&&T<3.8)burst(b.home.clone().add(vec((random()-.5)*23,0,(random()-.5)*23)),2.2+1.8*random(),{crown:random()<.3,quiet:random()<.7})}
  else{g.copy(o.pos).addScaledVector(o.v,.6).setY(-46);anglerGo(A,g,22,h,{quick:1.5,climb:15,drift:o.v});const k=1-smoothstep(dist(A.at,o.pos),12,46);f.copy(A.v).setY(0).normalize().multiplyScalar(1-k).setY(lerp(-.1,1.4,k));u.copy(right(o.yaw)).multiplyScalar(b.spin);if(k<.4)u.set(0,1,0);turn=2;open=.2+.8*k;throat=k;beat=4;wag=1.1}
 }else if(b.state==='maw'){
  // Upright under the keel, the boat lengthwise between the corners of its mouth.
  const shut=b.shut?smoothstep(T,4,4.7):0,end=smoothstep(T,o.id===8?50.5:21.5,o.id===8?52:23);g.copy(o.pos).setY(lerp(-46,-MAW_Y,smoothstep(T,0,3.6))-.55*(o.sunk||0)-(shut?.7*sin(T*1.18):0));anglerGo(A,g,14,h,{quick:3,climb:17,drift:o.v});f.set(.04*sin(T*.9),1,.04*sin(T*.7));u.copy(right(o.yaw)).multiplyScalar(b.spin);turn=2.4;open=lerp(1.34,room+.03*(1+sin(T*2.4)),shut)+.3*end;throat=1;beat=3;wag=.7
 }else if(b.state==='tow'){
  // The hook sits in its forehead, where the stalk begins. All that shows is its back, with the island on it, ploughing ahead of the boat.
  // First it opens its jaws and drops out from round the boat, and it turns only when it is below her keel.
   const level=smoothstep(A.u.y,.3,.95);b.off.multiplyScalar(exp(-h*.8));if(T<.75)f.set(0,1,0);else{f.copy(forward(tug.h));f.y=.05}turn=2.1;open=T<1.6?1.3:.25+.2*max(0,sin(T*1.1));wag=1.2;beat=4.4;
   A.at.lerp(_nv.copy(c.pos).addScaledVector(A.f,.5*ANG*level).addScaledVector(A.u,-7.1*ANG*level).addScaledVector(_worldUp,-7.1*ANG*(1-level)),1-exp(-h*5));if(b.clear&&random()<h*7){const q=anglerPoint(A,random()*-9,5,(random()-.5)*13,_nv);burst(vec(q.x,0,q.z),1.6+1.6*random(),{crown:false,quiet:true})}
 }else if(b.state==='rise'){
  // First only the water moves. Then a head like a hillside comes up through it.
  const k=smoothstep(T,.9,3.2);light=T<.3?1-T/.3:smoothstep(T,1.8,2.6);f.copy(forward(to));f.y=.16*k;turn=1.1;g.copy(b.home).addScaledVector(A.f,-9*ANG).setY(lerp(-LAIR,-4.8,k));if(T>1.9)g.addScaledVector(A.f,26+dist(A.at,b.home));anglerGo(A,g,lerp(3,clamp(abs(o.speed)*.8,4,19),smoothstep(T,1.9,3)),h,{quick:2.6,climb:14});open=.1+1*smoothstep(T,1.7,2.9);throat=.8*k;beat=2.5;wag=.6;
  if(random()<h*(6+22*k)){const q=anglerPoint(A,8*random()-3,0,(random()-.5)*17,_nv);burst(vec(q.x,0,q.z),2.4+3.4*random(),{crown:random()<.4,quiet:random()<.75})}
 }else if(b.state==='chase'){
  // It ploughs after the boat half out of the water, slowly at first. However fast she runs, it stays right behind her until it is out of breath. It turns like a
  // ship, so a boat that keeps turning gains on it. A slow one it catches.
  const gap=b.gap=max(0,dist(A.at,o.pos)-7*ANG-o.len*.5),fast=clamp(abs(o.speed)*.97+(gap-9)*.55,0,38);b.speed=damp(b.speed,lerp(max(min(12.6,3+T*1.9),fast),4,smoothstep(T,16,20)),gap>14?2.4:1.4,h);const off=wrap(to-atan2(A.f.x,-A.f.z));b.helm=damp(b.helm||0,clamp(off*1.2,-.5,.5),2,h);const w=atan2(A.f.x,-A.f.z)+b.helm*.9;f.copy(forward(w));f.y=.07+.05*sin(T*2.2);u.addScaledVector(right(w),b.helm*.35);turn=2.6;const v=b.speed*(1-.3*min(1,abs(off)))*(.9+.16*sin(T*2.2));A.v.x=damp(A.v.x,A.f.x*v,2.4,h);A.v.z=damp(A.v.z,A.f.z*v,2.4,h);A.v.y=damp(A.v.y,(-4.8+.9*sin(T*2.2)-A.at.y)*1.6,3,h);A.at.addScaledVector(A.v,h);
  open=.62+.34*sin(T*2.2+.8);throat=.8;light=.75+.25*sin(T*9)*sin(T*2.3);wag=1.3;beat=5.6;for(const s of [-1,1]){const q=anglerPoint(A,3-6*random(),0,s*7.6,_nv);wake.push([q.x,q.z,now,-A.f.x,-A.f.z,1,2.6])}
  if(random()<h*min(15,4+b.speed*1.1)){const s=random()<.5?-1:1,q=anglerPoint(A,5*random(),0,s*(5+4*random()),_nv),r=A.r;burst(vec(q.x,0,q.z),2+2.4*random(),{vx:r.x*s*3+A.v.x*.4,vz:r.z*s*3+A.v.z*.4,crown:false,quiet:random()<.7})}
 }else if(b.state==='shake'){
  // Its head is tilted back, so that the upper teeth come down on her rail and the lower ones close below the keel.
  const G=b.grab,q=o.point(G.x,G.z),s=o.yaw+G.way,rail=(o.hold??=holdOf(o)).top(G.z),thick=clamp(rail+o.draft-1.4,0,2.2);f.copy(forward(s));f.y=.27;turn=6;g.copy(q).addScaledVector(forward(s),-BITE.back*ANG).setY(rail-BITE.y-.6*thick-.6*(o.sunk||0));A.at.lerp(g,1-exp(-h*9));A.v.set(0,0,0);open=lerp(.95,BITE.open+.0425*thick+.012*sin(T*7.2),smoothstep(T,.1,.5))+.4*smoothstep(T,9,9.4);throat=.6;light=.8;wag=1.5;beat=8;if(random()<h*9){const e=anglerPoint(A,7*random(),0,(random()-.5)*15,_nv);burst(vec(e.x,0,e.z),1.2+1.4*random(),{crown:false,quiet:random()<.6})}
 }else if(b.state==='strike'){f.subVectors(c.pos,A.at).normalize();f.y=min(f.y,.55);turn=1.8;g.copy(c.pos).addScaledVector(A.f,-7.4*ANG);g.y=min(-10,c.pos.y-4);anglerGo(A,g,14,h,{quick:2.4});open=.75;throat=.5;light=1-smoothstep(T,.2,.8)
 }else if(b.state==='sink'){
  const round=b.was==='maw'&&T<3&&A.f.y>.35&&A.at.y>-28,back=b.was==='shake'&&T<1.7;light=(b.n>1?.6:0)*(1-smoothstep(T,1,4));wag=1;beat=3.4;
  if(round){f.set(0,1,0);g.copy(A.at).setY(-70);anglerGo(A,g,8,h,{quick:3,climb:20,drift:o.v});open=1.3}
  else if(back){turn=.5;g.copy(A.at).addScaledVector(forward(b.yaw),-32).setY(-18);anglerGo(A,g,16,h,{quick:2.2,climb:5});open=.95}
  else{f.copy(forward(b.way)).setY(-.55);turn=.9;g.copy(A.at).addScaledVector(forward(b.way),46).setY(-90);anglerGo(A,g,13,h,{quick:.9,climb:5+T*2.6});open=lerp(A.open,.12,min(1,h*2))}
  if(T<4&&random()<h*9)burst(vec(A.at.x+(random()-.5)*28,0,A.at.z+(random()-.5)*28),2.4+1.6*random(),{crown:false,quiet:random()<.7})}
 else if(b.state==='float'){
  // It breathes, its light has nearly gone out, and now and then the tail gives a weak beat.
  const y=anglerLie(0);turn=.9;b.twitch=max(0,(b.twitch||0)-h);if(!b.twitch&&random()<h*.09)b.twitch=.7;const k=min(1,b.twitch);open=.34+.07*sin(T*.9)+.3*k;throat=.12+.1*sin(T*.9);light=.16+.1*sin(T*1.3)*sin(T*.37)+.5*k;wag=.12+1.1*k;beat=.7+7*k;
  A.v.x=damp(A.v.x,(b.home.x-A.at.x)*1.4,3,h);A.v.z=damp(A.v.z,(b.home.z-A.at.z)*1.4,3,h);A.v.y=damp(A.v.y,(y-A.at.y)*1.1,2,h);A.at.addScaledVector(A.v,h);
  if(k>.2&&random()<h*16*k){const q=anglerPoint(A,-17-5*random(),0,0,_nv);if(q.y>-9)burst(vec(q.x+(random()-.5)*8,0,q.z+(random()-.5)*8),1.6+2.6*random()*k,{crown:random()<.3,quiet:random()<.6})}
  if(!showcase)bodyBerth(anglerSections(b.solid??=sections()),h)
 }else({turn,open,light,throat,wag,beat,mouth}=anglerOnLine(b,A,h,f,u));
 squidTurn(A,f,u,turn,h);if(mouth){
  // Its head is as wide as a house. However near the line brings it, none of that comes into the boat.
  _ao.copy(mouth).addScaledVector(A.f,-6.2*ANG);{const H=hullOff(_ao),off=max(0,23-H.gap)*smoothstep(_ao.y,-30,-22);b.keep??=vec();b.keep.x=damp(b.keep.x,H.x*off,8,h);b.keep.z=damp(b.keep.z,H.z*off,8,h);_ao.add(b.keep)}if(h>0)A.v.subVectors(_ao,A.at).divideScalar(h).clampLength(0,24);A.at.copy(_ao)}
 A.gaze=['lure','sink','away'].includes(b.state)?null:p9;A.stare=damp(A.stare,{lure:.12,dive:.3,maw:.8,tow:.7,rise:1.3,chase:1.5,shake:1.5,strike:1.2,hooked:1.1,float:.12,sink:.3}[b.state]??.4,2.2,h);
 A.beat+=h*beat;A.wag=damp(A.wag,wag,1.6,h);A.open=damp(A.open,open,7,h);A.light=damp(A.light,light,5,h);A.throat=damp(A.throat,throat,3,h);anglerTip(b,h);b.mouth.copy(anglerPoint(A,6.2,0,0,_ao));b.head.copy(A.at);b.yaw=atan2(A.f.x,-A.f.z);anglerPoint(A,A.tip.x,A.tip.y,A.tip.z,b.light);if(b.fish)b.fish.dir=b.yaw-PI/2;
 M.root.visible=b.fade>.02;if(M.root.visible)poseAnglerModel(M,A);anglerLamp(A.light);
 // The sea is lifted by it before it is parted.
 if(dist(A.at,o.pos)<56){const k={maw:.9,rise:.8,chase:1,shake:.4,dive:.35}[b.state]||0;o.swell=damp(o.swell||0,k*.16*(1+.4*sin(T*3)),2,h)}
}
// Its body in the fight.
function anglerOnLine(b,A,h,f,u){
 const c=fishery,q=tug,p=player.pos,mouth=_km,R={turn:1.5,open:.35+.15*sin(now*1.4),light:.9,throat:.35,wag:.9,beat:3,mouth};
 // The lure is in its jaw, so its face is always more or less toward the boat. The faster it goes the more it turns away along its course.
 titanNow(mouth);b.off.multiplyScalar(exp(-h*.9));mouth.add(b.off);const way=anglerStages[min(2,c.round)].way,run=smoothstep(q.v,2.5,8);_kh.set(p.x-mouth.x,0,p.z-mouth.z).normalize();f.copy(_kh).addScaledVector(_kv.set(sin(q.h),0,-cos(q.h)),q.rush>0?0:-.75*run);f.y=clamp(q.vy*-.05,-.2,.2)+.05;R.turn=q.rush>0?2.2:1.25;R.wag=.7+.7*run;R.beat=2.6+3*run;
 if(way==='dark'){R.light=b.wink>0?.8*sin(PI*b.wink/.9):0;R.throat=.1}if(way==='maw'){R.open=q.rush>0?1.15:q.dazed>0?.25:.5;R.throat=q.rush>0?1:.3}if(c.tired){R.light=.3+.2*sin(now*5);R.open=.3;R.wag=.3;R.beat=1.2}return R
}
// Its light falls on the boat, the water and its own face. The lamp over the aquarium is borrowed for that: another light in the scene would mean compiling
// every material again, and nobody can see the aquarium from out here.
function anglerLamp(k){
 const b=angler,L=lodgeLamp;if(!L||!L.parent)return;L.home??={at:L.position.clone(),colour:L.color.clone(),intensity:L.intensity,distance:L.distance,decay:L.decay};const H=L.home;L.parent.updateWorldMatrix(true,false);_ao.copy(H.at).applyMatrix4(L.parent.matrixWorld);
 const maw=b.state==='maw'?b.body.throat*smoothstep(b.t,1.6,4):0;if(k<.02&&maw<.02||_ao.distanceTo(camera.position)<34){if(L.lent){L.lent=false;L.position.copy(H.at);L.color.copy(H.colour);Object.assign(L,{intensity:H.intensity,distance:H.distance,decay:H.decay})}return}
 L.lent=true;if(maw>.02){
  // From the throat, up between the teeth.
  L.position.copy(boat.pos).setY(-5.4);L.parent.worldToLocal(L.position);L.color.setRGB(1,.19,.11);L.intensity=640*maw*(.8+.2*sin(now*1.9));L.distance=70;L.decay=1.6;return}
 // While it has hold of the boat the light swings right over her, so that one can see what has hold of her.
 const held=b.state==='shake';if(held)anglerPoint(b.body,7.6,3.6+.5*sin(now*2.1),1.2*sin(now*1.7),L.position);else{L.position.copy(b.light);L.position.y=max(.4,L.position.y-2.4)}L.parent.worldToLocal(L.position);L.color.setRGB(.16,.5,1);L.intensity=(held?620:2300)*k*(.88+.12*sin(now*2.3));L.distance=190;L.decay=1.75
}
// The parts of it the sonar hears, its shape in the water, and the glow of what it carries.
const anglerEchoes=()=>{const A=angler.body,at=(x,y,i)=>({i,pos:anglerPoint(A,x,y,0,vec()),cm:900,legend:true});return [at(4,0,2),at(-4,2,9),at(-4,-4,12),at(-10,0,16),at(-17,0,23)]};
function anglerShade(){
 const b=angler,A=b.body,put=(i,x,r)=>{anglerPoint(A,x,0,0,_nv);deep[i].set(_nv.x,_nv.z,r*ANG*(1-smoothstep(_nv.y,.3,2)),max(.05,-_nv.y))};[[8.5,2],[5,6],[0,7.4],[-5,7.6],[-9.5,5.8],[-14,2.8],[-18.6,.8],[-24.5,3.2]].forEach(([x,r],i)=>put(i,x,r));deepCount=8;
 const hide=b.state==='lure'?.3:b.state==='dive'?.75:.8;lurk.set(A.at.x,A.at.z,92,b.fade*hide);water.uniforms.uGlimmer.value.set(0,max(0,-A.at.y));
 if(A.light>.01)setGlow(1,b.light,A.light*(b.light.y>0?.9:1.3),[.12,.52,1.35],b.light.y>0?1.7:2.1);if(A.throat>.02&&A.open>.4){const q=anglerPoint(A,-2.5,0,0,_nv);if(q.y<-.5)setGlow(2,q,A.throat*min(1,A.open)*(b.state==='maw'||b.state==='dive'?.62:.2),[1,.075,.04],10.5,-1)}
}
function anglerWarm(){
 const b=angler,M=b.model;if(!M||b.state!=='away')return;if(!curtain){if(b.warm){b.warm=false;M.root.visible=false;b.body.light=0}return}
 b.warm=true;const d=camera.getWorldDirection(vec()),A=b.body;squidTurn(A,vec(-d.x,0,-d.z).normalize(),_worldUp,1e3,1);A.at.copy(camera.position).addScaledVector(d,90);A.light=1;A.tip.set(9,8,0);M.root.visible=true;poseAnglerModel(M,A)
}
// ---- What the angler reads.
function deepAnglerHud(){
 const b=angler,c=fishery,q=tug,small=t=>`<small>${t}</small>`;
 if(b.state==='tow'){const left=max(0,60-b.towed);return ['It is running with the boat   ·   Hold on',small('Ironside crane')+'<h3>The Angler</h3>'+small('Cable tension  '+round(100*c.line_tension)+'%')+gauge(c.line_tension,.3,.96,'#ffb74a')+small('The hook holds for '+Math.ceil(left)+' s')+bar(left/60,'#7cc4ff')]}
 const k=min(2,c.round),S=anglerStages[k],hot=c.line_tension>.88,low=mythStrain.to*(q.zone||1)*.9,gaining=c.gain>.0015&&c.fight_time>2&&c.fish_stamina<.995;
 const meter=small(rodName(game.rod)+'  ·  '+round(angling.drag_setting*100)+'% drag')+'<h3>The Angler</h3>'+small('Line tension  '+round(100*c.line_tension)+'%')+gauge(c.line_tension,low,.88,hot?'#ff7150':c.line_tension<low?'#8fb7d6':'#81ddcc')+small(`<span class="pips">${anglerStages.map((_,i)=>`<i class="${i<=k?'on':''}"></i>`).join('')}</span> Stage ${k+1} / 3   ·   ${S.name}`)+bar(c.fish_stamina,gaining?'#8fc6ff':'#efba6f')+small(c.line_out.toFixed(0)+' m out');
 const off=wrap(angle(player.pos,c.pos)-look),txt=angling.canLand()?'<kbd>RMB</kbd> or '+kbd('KeyF')+' Hold to brace, then heave it out':hot?'Ease off   ·   Let go':q.rush>0||feel.slack>.2?'It is coming at the boat   ·   Reel fast':S.way==='dark'&&abs(off)>.7?'Turn to the line   ·   It is '+(off>0?'right':'left')+' of you':c.tired?'It is spent   ·   Reel it in':q.cue<0?'It is pulling   ·   Let go':S.tip;
 return [txt,meter]
}
function anglerPage(){
 const g=game,n=g.anglerSeen;if(!n)return heading3('Storm class   /   Unknown')+'<p>Some nights the pilots count one island more than the chart does.</p>';const need=species[ANGLER].rod,have=holds(species[ANGLER]);
 return heading3('Storm class   /   Angler')+`<p>An angler fish longer than a football pitch is wide, with a mouth that a whole boat fits into. It lies under the water at night and waits for boats: the first time with the island on its back, and since then with the blue light that hangs from its forehead. ${n<2?'It has been under your boat once. It will be back, and it will not look like an island again.':'Go within twenty metres of the light and it comes after you. Stay farther off, and throw a lure in front of the light. Once it is beaten it lies at the surface for a quarter of an hour, and nothing but the net of the Beast Catcher will bring it in.'}</p>`+
  row('Met '+times(n),g.anglerLost?'It got away from your line '+times(g.anglerLost):n<2?'You have not seen its light yet':'It has never been on your line',g.records[ANGLER]?'<em>Caught</em>':'')+(n<2?'':row(rodName(need)+' rod','Or a bigger one   ·   Nothing lighter can hold it',have?'<em>Equipped</em>':g.owned.rod.includes(need)||free()?btn('buy:rod:'+need,'Equip'):'$'+rods[need].cost.toLocaleString('en-US'))+row('Three stages',anglerStages.map(s=>s.name).join('   ·   '))+row('Then the net','It is far too big for any line to lift',g.owned.craft.includes(CATCHER)||free()?'<em>Beast Catcher</em>':'$'+craft[CATCHER][1].toLocaleString('en-US')))+row('When it comes','On the water, at night, over deep water   ·   The crane boat can hold it by its forehead for a minute')
}
// ---- What the net has to know about it: where its body is, whether it can be held, and what becomes of it.
function anglerSections(S){
 const A=angler.body;S.at.copy(A.at);S.f.copy(A.f);S.from=-8*ANG;S.to=(ANG_LONG-.6)*ANG;
 for(let i=0;i<SECT;i++){
  const s=lerp(S.from,S.to,i/(SECT-1))/ANG,c=S.c[i],y=S.y[i],z=S.z[i];
  if(s<0){const k=sqrt(max(.05,1-(s/8.5)**2));anglerPoint(A,-s,0,0,c);y.copy(A.u);z.copy(A.r);S.up[i]=angAt('up',0)*k*ANG;S.down[i]=angAt('down',0)*k*1.12*ANG;S.wide[i]=7.4*k*ANG}
  else{const o=anglerSpine(A,s);anglerPoint(A,o.c.x-.62,o.c.y,o.c.z,c);y.set(0,0,0).addScaledVector(A.f,o.y.x).addScaledVector(A.u,o.y.y).addScaledVector(A.r,o.y.z);z.set(0,0,0).addScaledVector(A.f,o.z.x).addScaledVector(A.u,o.z.y).addScaledVector(A.r,o.z.z);S.up[i]=angAt('up',s)*ANG;S.down[i]=angAt('down',s)*ANG;S.wide[i]=angAt('wide',s)*ANG}
 }return S
}
const anglerQuarry={name:'The Angler',fights:false,lead:t=>({x:angler.body.v.x*t,z:angler.body.v.z*t}),sections:anglerSections,
 up:()=>['float','rise','chase','shake'].includes(angler.state)||angler.state==='lure'&&angler.n===1,here:()=>!['away','sink','dive','maw'].includes(angler.state),ripe:()=>angler.state==='float',
 wild:()=>'It tears the net open like paper   ·   Wear it out with the rod first',taken(){angler.twitch=1.4;sfx('gape',.8)},shut(){},lost(){},
 heave(){angler.twitch=1.7;sfx('gape',.9)},
 // It comes in sideways, turning until it lies along the ship.
 draw(dt,v){const b=angler,c=net.body.c[SECT*.45|0],h=angle(c,boat.pos);b.home.addScaledVector(forward(h),v*dt);const to=wrap(boat.yaw-b.lie),e=abs(to)>PI/2?wrap(to+PI):to;b.lie+=clamp(e,-1,1)*dt*.09*(v>0?1:0)},
 won(){const b=angler,def=species[ANGLER],cm=b.prize.cm;landNet({def,cm,kg:weightOf(def,cm),rare:false,legend:false},b.prize.spent||0);game.afloat=null;presentNet(anglerQuarry,cm/100)},
 lay(side){const b=angler,o=boat;b.lie=o.yaw;b.spin=side;b.home.copy(o.pos).addScaledVector(right(o.yaw),side*(26+o.beam/2)).addScaledVector(forward(o.yaw),9);b.home.y=0;b.twitch=0;anglerLie(1)},
 freed(){anglerGone()}};
