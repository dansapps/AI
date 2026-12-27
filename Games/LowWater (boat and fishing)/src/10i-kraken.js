// The fight with Jäger. It has six stages, and each asks for something else: reel between its strokes, follow the line by hand through black water, pull when
// the boat rolls back, stay with it as it swings the boat round, let go while it is in the air, and lift it off the bottom metre by metre.
// Whoever hooks it loses it twice, once at the end of the second stage and once at the end of the fourth. After that it can be landed.
const KRAKEN={power:2.55,vigour:2.95};
const jaegerStages=[
 {way:'haul',name:'The haul',tip:'Reel between its strokes',says:''},
 {way:'ink',name:'Black water',tip:'Point the rod along the line, then reel',says:'It pours out its ink   ·   Follow the line yourself'},
 {way:'grip',name:'Arms aboard',tip:'She is rolling back   ·   Pull now',says:'It is coming for the boat   ·   Pull whenever she rolls back'},
 {way:'whirl',name:'The whirl',tip:'Keep facing it and reel steadily',says:'It is swinging the boat round   ·   Stay with it'},
 {way:'rage',name:'The rage',tip:'Reel, hardest right after it lands',says:'It has lost its temper   ·   Let go while it is in the air'},
 {way:'deep',name:'The deep',tip:'Lift with RMB, then wind in with LMB',says:'It is going for the bottom   ·   Lift with RMB, wind in with LMB'}];
function jaegerHooked(){
 const b=jaeger,c=fishery,u=c.pos;jaegerState('hooked');Object.assign(tug,{run:0,nextRun:1.7,nextJump:5,rush:0,turn:0,wash:null,at:0,arm:0,cue:0,dazed:0,spot:null,flying:false});titanBegin(angle(player.pos,u),3,null);
 b.off.subVectors(b.mouth,u);b.gulp=1;b.lure=u.clone();c.line_out=dist(u,player.pos);c.line_tension=.34;
 if(boat.anchor){boat.anchor=false;newsQueue.unshift(['The anchor tore loose',3])}
 notify('Mythical   ·   Jäger is on the line',4)
}
function jaegerFight(dt){
 const b=jaeger,c=fishery,f=c.target,u=c.pos,p=player.pos,q=tug,sim=game.mode==='Simulation',easy=game.mode==='Arcade',reel=+angling.input.reel,press=+angling.input.rod,st=c.fish_stamina,last=c.round>=5,way=jaegerStages[min(5,c.round)].way,
  helped=boat.id===8&&onDeck(),power=KRAKEN.power*f.energy/strength()*(easy?.64:1)*(helped?.78:1)*(1.02+.06*sin(c.fight_time*1.3)),vigour=KRAKEN.vigour*(easy?.5:sim?1.25:1)*(helped?.66:1),heading=angle(p,u),error=wrap(heading-look),ahead=cos(error);
 let hard=.3,open=1,lean=.051,extra=0,follow=1,pace=3,y=-4.2,near=22,far=1e3,hold=false;q.at+=dt;
 // ---- When it pulls. Each stage has its own beat.
 // It turns back toward deep water whenever it gets out of it.
 if((q.sound=(q.sound||0)-dt)<0){q.sound=.4;if(depthAt(u)<9&&!q.cross&&way!=='grip'){const to=wrap(deepWay()-heading);if(abs(to)>.25)q.dir=to>0?1:-1}}
 const stroke=(run,gap,flip)=>{q.run=run*min(1,st*2.4);q.nextRun=run+gap;if(random()<flip&&!q.cross&&depthAt(u)>9)q.dir*=-1;if(st>.15)sfx('run',.8)};
 if((q.nextRun-=dt)<=0){
  if(way==='haul')stroke(1+.5*random(),1.6+1.1*random(),.5);
  else if(way==='ink'){stroke(.8+.5*random(),1.5+1.4*random(),1);if(random()<.45){blot=max(blot,.8);squirt(u,1)}}
  else if(way==='whirl')stroke(1,4.6+2.6*random(),1);
  else if(way==='rage')stroke(.9+.4*random(),1.9+1.2*random(),.6);
  else if(way==='deep')stroke(1.1,3.8+1.8*random(),.4);else q.nextRun=1e9
 }
 q.run=max(0,q.run-dt);const surge=q.run>0&&st>.08&&!c.tired;let air=false;
 if(way==='haul'){hard=surge?.83:.29;open=surge?.25:1.1;pace=surge?8:3.2;y=-4.4-(surge?2:0)+.5*sin(c.fight_time*.9)}
 else if(way==='ink'){hard=surge?.79:.34;open=(surge?.25:1.2)*smoothstep(ahead,.55,.93);lean=.22;follow=easy?1:0;pace=surge?8.6:5;y=-5+.7*sin(c.fight_time*.8)}
 else if(way==='grip')({hard,open,hold}=gripBeat(dt,st));
 else if(way==='whirl'){hard=surge?.82:.5;open=(surge?.25:1.15)*smoothstep(ahead,.35,.9);lean=.15;follow=.5;pace=surge?5:9.4;y=-4;near=20;far=27}
 else if(way==='rage'){
  if((q.nextJump-=dt)<0&&!q.leap&&st>.12&&titanJump(8.6+2*random(),20))q.nextJump=8.6+2.6*random();
  air=q.leap?.at==='air';if(q.flying&&!air){q.dazed=2.7;titanWash(u,1.35);sfx('slam',.6);wet=max(wet,.3)}q.flying=air;q.dazed=max(0,q.dazed-dt);
  // Holding on while it is in the air is what breaks the line.
  if(air||q.leap?.at==='up'){hard=.1;open=0;if(reel||press)extra=.62}else if(q.dazed>0){hard=.12;open=2}else{hard=surge?.86:.36;open=surge?.25:1.15}
  pace=surge?8.6:5;y=-4.2
 }else{
  // Too heavy to wind straight up. The rod lifts it a little, and the line that gains is wound in as the rod comes down again.
  const lifting=press&&!surge&&q.arm<1,winding=reel&&!press&&q.arm>.02;q.arm=clamp(q.arm+dt*(lifting?.62:winding?-.85:surge?-.5:-.12),0,1);
  hard=surge?.86:.4;open=c.tired?1:lifting?1.55:winding?.95:.06;if(press&&q.arm>=1)extra=.24;pace=surge?5.4:2.6;near=st>.26?9:10;far=20;y=c.tired||st<.12?-3:-max(3,min(21,depthAt(u)-3)*(.32+.68*st))
 }
 q.air=air;q.hold=hold;q.cue=c.tired?1:surge||air||hold?-1:open>.45?1:0;
 // ---- How the line takes it.
 const pull=power*(.3+.7*st)*hard;if(titanStrain(dt,{power,vigour,pull,error,lean,extra,open,patience:way==='grip'?60:5.4}))return;
 if(last){if(c.fish_stamina<.25)c.tired=true;else if(c.fish_stamina>.42)c.tired=false}
 if(c.tired&&c.line_out<reachOf(f))q.run=0;
 if(c.fish_stamina<.06&&!last&&!q.leap){
  // The first two who tried it both got this far.
  if(c.round===1&&!game.jaegerLost){c.jump=0;return angling.hoist('cut')}if(c.round===3&&game.jaegerLost===1){c.jump=0;return angling.hoist('leap')}jaegerWind(c)
 }
 if(way!=='grip'&&titanReel(dt,{pull:way==='whirl'?pull*.5:pull,surge,near,far}))return;
 // ---- Where it goes, and what that does to the boat.
 const spirit=.35+.65*st;
 if(way==='grip')gripMove(dt,st);
 else{
  if(way==='haul'||way==='ink'||way==='rage')mythTow(c,heading,surge,dt,false);else boat.v.multiplyScalar(exp(-dt*.8));
  if(way==='whirl'){const w=q.dir*.64*spirit*(surge?.3:1);boat.a+=clamp(w-boat.a,-1,1)*dt*2.4;boat.anchor=false}
  const out=titanStep(dt,{pace:pace*spirit+.6,calm:c.tired,agile:way==='whirl'?1.35:1.1,y});c.line_out=way==='deep'?hypot(out,max(0,-u.y-1)):out;
  titanRock(dt,c.line_tension*(surge?1.3:.85)*spirit,{beat:way==='haul'?2.4:way==='whirl'?3:2.1,k:way==='rage'?1.25:1.1});if(way==='deep'){q.under=damp(q.under||0,surge&&!c.tired?.95*spirit:.2*c.line_tension,surge?2.2:1.4,dt);dragDown(q.under,dt)}
 }
 f.dir=q.h-PI/2;f.tilt=0;f.pos.copy(u);angling.alongside(last&&c.line_out<reachOf(f)*(angling.canLand()?1.2:1)&&c.fish_stamina<(c.tired?.42:.28)&&!(q.run>0)&&!q.leap);
 if(!under&&lookingOn()&&now-lastLook>.43&&follow){look+=wrap(heading-look)*min(1,dt*3.2*follow);pitch=damp(pitch,clamp(-atan2(1.65-max(-2.5,u.y)*.7,max(3,dist(p,u))),-.6,.4),2.4,dt)}
}
// The bearing from the boat with the most deep water.
function deepWay(){const p=boat.pos;let best=-1,way=0;for(let i=0;i<16;i++){const a=i*TAU/16;let s=0;for(const r of [12,22,34])s+=min(16,depthAt(_kv.set(p.x+sin(a)*r,0,p.z-cos(a)*r)));if(s>best){best=s;way=a}}return way}
// Between two stages it gets its breath back and tries something else.
function jaegerWind(c){
 const b=jaeger,q=tug,k=++c.round,S=jaegerStages[k];c.fish_stamina=1;c.tired=false;q.cross=null;Object.assign(q,{run:0,nextRun:2.4,nextJump:1.6,at:0,arm:0,dazed:0});
 burst(c.pos,4);sfx('shriek',.8);sfx('rare');shake=max(shake,.026);titanWash(c.pos,.9);
 if(S.way==='ink'){b.inking=true;squirt(c.pos,1);b.inkAt.copy(boat.pos).lerp(c.pos,.6);b.inkWide=9;blot=1}else b.inking=false;
 if(S.way==='grip')q.spot=biteSpot(true);if(S.way==='deep')sfx('deep');notify('Stage '+(k+1)+'   ·   '+S.says,4.6)
}
// ---- Arms aboard. It lies beside the boat under water with its arms right round her, and tries to take her down in long heaves, until the sea stands at the
// deck. In between she comes up again and its grip slips: that is the moment.
// As it tires, one arm after another has to let go.
function gripBeat(dt,st){
 const q=tug,s=q.spot,d=dist(fishery.pos,boat.point(s.x+s.ox*5.4,s.z+s.oz*5.4));q.held=clamp((q.held||0)+dt*(d<4.2?.8:-1),0,1);if(q.held<1){q.phase=0;return {hard:.12,open:0,hold:false}}
 const was=q.phase;q.phase+=dt*TAU/4.2;const w=sin(q.phase),hold=w>-.12;if(floor(was/PI)!==floor(q.phase/PI)){if(w>0){sfx('creak');sfx('surge',.7);sfx('grip',.7);overRail(s.ox||s.s,.8)}else sfx('grip',.4)}
 return {hard:hold?.32+.62*max(0,w):.14,open:hold?.08:1.9,hold}
}
function gripMove(dt,st){
 const c=fishery,q=tug,s=q.spot,u=c.pos,b=boat,to=b.point(s.x+s.ox*5.4,s.z+s.oz*5.4),dx=to.x-u.x,dz=to.z-u.z,d=hypot(dx,dz)||1e-3,v=min(9.5,d*2.2)/d;
 let vx=damp(sin(q.h)*q.v,dx*v+b.v.x,3.4,dt),vz=damp(-cos(q.h)*q.v,dz*v+b.v.z,3.4,dt);q.v=hypot(vx,vz);if(q.v>.02)q.h=atan2(vx,-vz);u.x+=vx*dt;u.z+=vz*dt;const y=d>7?-5.4:-3.9;q.vy=damp(q.vy,clamp((y-u.y)*2,-3,3),4,dt);u.y+=q.vy*dt;
 const w=sin(q.phase||0),on=q.held||0,k=(.5+.5*st)*clamp(2.95/b.beam,.6,1.15),side=s.ox;b.v.multiplyScalar(exp(-dt*1.6*on));
 // Down she goes, and back past level.
 q.lean=damp(q.lean||0,-side*k*(w>0?.25*w:.13*w)*on,5,dt);q.nod=damp(q.nod||0,(s.oz?-.13*k*w:.04*sin((q.phase||0)*.5))*on,6,dt);b.load=q.lean;b.dip=q.nod;dragDown(on*(.12+.86*max(0,w))*(.62+.38*st),dt);if(w>.2&&on)shake=max(shake,.005);
 if(w>.55&&on&&hullOf()>25)game.hull[b.id]=hullOf()-.12*dt;c.line_out=max(2,dist(u,player.pos))
}
// ---- The two escapes.
function jaegerLeap(final){const b=jaeger;b.rail=leapPath(final,b.spin,true);b.rail.from=b.mouth.clone();jaegerState('leap');burst(fishery.pos,3.6,{crown:false})}
// It rises beside the boat until its brow breaks the surface, looks at whoever holds the rod, and bites the line in two.
function jaegerCut(dt){
 const c=fishery,g=c.stage,u=c.pos,s=g.spot2??=biteSpot(),T=g.t,to=boat.point(s.x+s.ox*9.4,s.z+s.oz*9.4);if(jaeger.state!=='cut'){jaegerState('cut');jaeger.inking=false}
 u.x=damp(u.x,to.x,2.1,dt);u.z=damp(u.z,to.z,2.1,dt);u.y=damp(u.y,T<1?-4.4:-1.7,2,dt);boat.v.multiplyScalar(exp(-dt*2));boat.load=-(s.ox||0)*.12*smoothstep(T,1,2.2);c.line_tension=lerp(.5,.98,smoothstep(T,.4,3));c.line_out=max(2,dist(u,player.pos));c.target.pos.copy(u);
 aimAt(vec(jaeger.head.x,1.4,jaeger.head.z),.3,2.6,dt);if(!g.said&&T>1.5){g.said=true;sfx('shriek',.7);shake=max(shake,.02)}
 if(T>3.7){sfx('beak');burst(u,2.4,{crown:false,quiet:true});squirt(u,1);blot=1;shake=max(shake,.03);angling.lose('It bit clean through the line   ·   It knows your boat now','snap')}
}
// ---- Its body through all of that. Gives back where its beak has to be; the rest follows from there.
const _km=vec(),_kh=vec(),_kv=vec();
function krakenSwim(b,J,h,f,u){
 const c=fishery,q=tug,g=c.stage,p=player.pos,mouth=_km,e=k=>1-exp(-h*k);let turn=2.7,rage=.1+.16*c.round,jaw=.25+.2*sin(now*1.3);const stroke=(rate,k)=>{J.beat+=h*rate;J.jet=damp(J.jet,max(0,sin(J.beat))**2*k,14,h)};
 if(b.state==='shown')return shownSwim(b,J,h,f,u);
 if(b.state==='leap')return leapSwim(b,J,h,f,u);
 if(b.state==='cut'||g){
  // Beside the boat: glaring over the rail, or drawn up out of the water by its beak with the arms hanging.
  mouth.copy(b.mouth).lerp(c.pos,e(15));const tip=b.state==='cut'?null:rodKit.tip,out=smoothstep(mouth.y,.1,2.6);_kh.subVectors(tip||_kv.set(p.x,mouth.y-1.6,p.z),mouth).normalize();stroke(3,.4);
  if(tip){f.copy(_kh).multiplyScalar(.7);f.y=max(f.y,.12+.8*out);squidArms(J,{flare:lerp(.45,.95,out),curl:lerp(.4,1.75,out),tip:.1,wave:.22+.25*(1-out),beat:g.beat==='brace'?3.4:4.6},{flare:.5+.5*out,curl:1.5*out+.2,wave:.25});rage=c.tired?-.55:.3;jaw=.6+.4*sin(g.t*5);turn=3.2}
  else{f.copy(_kh);f.y=-.3;const k=smoothstep(b.t,.8,2);squidArms(J,{flare:lerp(.4,1.15,k),curl:.25,tip:1.15*k,wave:.3,beat:1.8},{flare:.9*k+.1,curl:.5,tip:1.2,wave:.3});for(const L of J.limbs)if(L.feeler)L.want=31;rage=.8;jaw=b.t>3.4?0:smoothstep(b.t,1.6,2.8)}
  return {turn,rage,jaw,mouth}
 }
 // On the line. The lure goes from its feelers to its beak, and it swims with its mantle first and its arms toward the boat.
 titanNow(mouth);b.off.multiplyScalar(exp(-h*.95));mouth.add(b.off);b.gulp=max(0,(b.gulp||0)-h*1.1);
 const way=jaegerStages[min(5,c.round)].way,surge=q.run>0,air=!!q.leap&&q.leap.at!=='in';_kv.set(sin(q.h)*q.v,q.vy,-cos(q.h)*q.v);const speed=_kv.length();_kv.divideScalar(max(speed,.01));_kh.set(p.x-mouth.x,1.4-mouth.y,p.z-mouth.z).normalize();
 stroke(surge?7:2.6,surge?1:.45);const fast=smoothstep(speed,1.8,6.5);f.copy(_kh).multiplyScalar(.45+.5*c.line_tension).addScaledVector(_kv,-1.05*fast);let arms={...STREAM,flare:.17},feelers={flare:.05,curl:0,tip:.05,wave:.08};
 if(air){f.copy(_kv).negate();turn=6;rage=1;jaw=1;arms={flare:.3,curl:.2,tip:.4,wave:.4,beat:5}}
 else if(way==='whirl'){f.copy(_kh).multiplyScalar(.9).addScaledVector(_kv,-.55);f.y+=.2;arms={flare:.85,curl:.3,tip:.6,wave:.32,swirl:-.7*q.dir,beat:2.4};feelers={flare:.7,curl:.4,tip:.5,wave:.3,swirl:-.8*q.dir};turn=3.4}
 else if(way==='rage'&&q.dazed>0){arms={flare:1,curl:.3,tip:.6,wave:.5,beat:4};f.y+=.35}
 else if(way==='deep'){f.y+=1.1+.6*c.fish_stamina;arms={flare:.3,curl:.1,tip:.3,wave:.2,beat:1.8};if(c.tired){rage=-.5;arms=DRIFT}}
 else if(way==='grip'){
  const s=q.spot,on=q.held||0,ox=-s.ox*cos(boat.yaw)+s.oz*sin(boat.yaw),oz=-s.ox*sin(boat.yaw)-s.oz*cos(boat.yaw);if(on>.05){f.set(ox,.16,oz);turn=3}rage=.5+.4*max(0,sin(q.phase||0));
  // The angler has to see the line. No arm lies between the two, and those that have no room on the boat stand up out of the water to both sides of it.
  const at=player.local,end=boat.local(c.pos),aim=atan2(end.x-at.x,at.z-end.z),inView=(x,z)=>abs(wrap(atan2(x-at.x,at.z-z)-aim))<.66,between=z=>(z-at.z)*(z-end.z)<0||abs(z-at.z)<1.9||abs(z-end.z)<.8;
  J.limbs.forEach((L,i)=>{
   const k=[0,7,1,6,2,5,3,4].indexOf(i),z=clamp(s.z+(k%2?1:-1)*(1.2+1.15*(k>>1)),-.43*boat.len,.43*boat.len);
   if(L.feeler){L.want=lerp(7*BIG,34,on);if(on>.3){mastArm(J,L,{x:s.x,z:clamp(s.z+sin(L.phi)*3.4,-.45*boat.len,.45*boat.len),ox:s.ox,oz:s.oz},15.5,1.1*sin(now*.95+i));L.stiff=1.2}else looseArm(J,L,feelers);return}
   const tight=on>.45+.06*k&&(k<2||c.fish_stamina>.13*(k-1)),free=!inView(s.x,z)&&(abs(z-at.z)>1.3||at.x*s.ox<0);
   if(tight&&free){L.stiff=2.4;railArm(J,L,{x:s.x,z,ox:s.ox,oz:0},smoothstep(on,.5+.06*k,.98),{sway:.5*sin(now*1.3+i),tall:2.2,run:z>end.z?1:-1,cross:!between(z)});return}
   if(on<.3||!tight){looseArm(J,L,{flare:.95,curl:.4,tip:.8,wave:.36,beat:1.6});return}
   const w=(k%2?1:-1)*(3.9+1.7*(k>>1)),d=6+1.1*(k>>1),q=now*.9+i,stand=(o,y,a=0)=>boat.point(s.x+s.ox*(d+o),s.z+w+a).setY(y);L.stiff=1.2;
   laidArm(J,L,[stand(.2,-2),stand(1.2,4.6,.4*sin(q)),stand(.6+.7*sin(q*.7),9.6,1.1*sin(q-.6)),stand(-2.6,12+.6*sin(q),1.6*sin(q-1.1))],{curl:.28,round:forward(boat.yaw).multiplyScalar(-s.ox)})
  });return {turn,rage,jaw:.5+.5*max(0,sin(now*3)),mouth}
 }
 squidArms(J,arms,feelers);
 // Until the lure is in its beak the feelers still have it.
 if(b.gulp>0)for(const L of J.limbs)if(L.feeler){L.want=clamp(J.at.distanceTo(b.hook)/.9,10,43);L.stiff=3;laidArm(J,L,[b.hook.clone().addScaledVector(J.r,sin(L.phi)*.2)],{curl:.2})}
 return {turn,rage,jaw,mouth}
}
// Mantle first along the curve, arms last. The speed is what gravity allows.
function leapSwim(b,J,h,f,u){
 const R=b.rail,c=fishery,mouth=_km;railAt(R,R.s,_kv);const v=sqrt(max(18,R.v0**2-19.62*max(0,_kv.y)));R.s+=min(v,R.s>R.down?13:99)*h;railAt(R,R.s,_kv);railAt(R,R.s-4.5,_kh);f.subVectors(_kh,railAt(R,R.s+4.5,_jx)).normalize();
  const mix=smoothstep(b.t,0,.7);mouth.lerpVectors(R.from,_kv,mix);J.beat+=h*5;J.jet=damp(J.jet,R.s<R.up?1:.2,6,h);squidArms(J,{flare:.2+.25*smoothstep(R.s,R.up,R.peak),curl:.15,tip:.35,wave:.3,beat:4},{flare:.12,curl:.1,wave:.2});for(const L of J.limbs)if(L.feeler)L.want=31;
 if(!R.out&&R.s+19>R.up){R.out=true;sfx('shriek');slowUntil=performance.now()+(R.final?3300:2600);shake=max(shake,.13);wet=1;boat.vy+=1.5;boat.vr+=.9*b.spin;for(const k of [-1.6,1.6])burst(railAt(R,R.up,vec()).addScaledVector(R.way,k),6,{vx:R.way.x*3,vz:R.way.z*3,quiet:k>0})}
 if(R.out&&R.s-19<R.up&&random()<h*24)burst(railAt(R,R.up,vec()).add(vec((random()-.5)*2.4,0,(random()-.5)*2.4)),1.7,{vx:R.way.x*2,vz:R.way.z*2,crown:random()<.3,quiet:true});
 if(!R.back&&R.s+19>R.down){R.back=true;for(const k of [-2,0,2])burst(railAt(R,R.down,vec()).addScaledVector(R.way,k),6,{vx:R.way.x*3,vz:R.way.z*3,quiet:!!k});shake=max(shake,.17);wet=1;boat.vy+=2.2;boat.vr-=1.3*b.spin}
 if(R.back&&R.s-20<R.down&&random()<h*20)burst(railAt(R,R.down,vec()).add(vec((random()-.5)*3,0,(random()-.5)*3)),2,{crown:random()<.25,quiet:true});
 if(R.s-20>R.down&&!R.done){R.done=true;burst(railAt(R,R.down,vec()),4.5);if(!R.final){b.turn=J.v.lengthSq()>1?atan2(J.v.x,-J.v.z):0;jaegerState('sink')}}
 if(c.target===b.fish&&c.target){c.pos.copy(mouth);b.fish.pos.copy(mouth)}return {turn:7,rage:1,jaw:R.s<R.peak?1:.5,mouth}
}
// Beaten and shown beside the boat: the mantle stands high over the deck, both eyes on whoever caught it, and the arms lie round it on the water.
function shownSwim(b,J,h,f,u){
 const s=showcase?.userData.at||b.mouth,to=angle(s,player.pos)+1.05+.13*sin(now*.23)+catchAngle,mouth=_km;J.beat+=h*1.8;J.jet=damp(J.jet,.5*max(0,sin(J.beat))**2,8,h);
 f.set(sin(to)*.62,-.62,-cos(to)*.62);const rise=smoothstep(b.t,0,2.2);_kv.set(s.x,wave(s.x,s.z)+lerp(-9.5,4.9,rise)+.1*sin(now*.8),s.z).addScaledVector(J.f,JAW);mouth.copy(b.mouth).lerp(_kv,1-exp(-h*4));
 for(const L of J.limbs){const c=cos(L.phi);if(L.feeler){L.want=33;looseArm(J,L,{flare:1.5,curl:.8,tip:.9,wave:.25,beat:.9})}else looseArm(J,L,{flare:.95+.3*c,curl:.35+.25*c,tip:.6+.5*c,wave:.26,beat:1})}
 return {turn:3,rage:.25+.2*sin(now*.5),jaw:.35+.25*sin(now*.7)+.4*pow(max(0,sin(now*.37)),12),mouth}
}
// What the angler reads during the fight.
function jaegerHud(help){
 const c=fishery,q=tug,k=min(5,c.round),S=jaegerStages[k],small=t=>`<small>${t}</small>`,hot=c.line_tension>.88,low=mythStrain.to*(q.zone||1)*.9,gaining=c.gain>.0015&&c.fight_time>2&&c.fish_stamina<.995;
 let meter=small(rodName(game.rod)+'  ·  '+round(angling.drag_setting*100)+'% drag')+'<h3>Jäger</h3>'+small('Line tension  '+round(100*c.line_tension)+'%')+gauge(c.line_tension,low,.88,hot?'#ff7150':c.line_tension<low?'#8fb7d6':'#81ddcc');
 meter+=small(`<span class="pips">${jaegerStages.map((_,i)=>`<i class="${i<=k?'on':''}"></i>`).join('')}</span> Stage ${k+1} / 6   ·   ${S.name}`)+bar(c.fish_stamina,gaining?'#8fc6ff':'#efba6f');
 if(S.way==='deep'&&!c.tired)meter+=small('Rod lifted')+bar(q.arm,'#ffc06a');meter+=small(c.line_out.toFixed(0)+' m out');
 const off=abs(wrap(angle(player.pos,c.pos)-look)),lost=['ink','whirl'].includes(S.way)&&off>.7,txt=angling.canLand()?'<kbd>RMB</kbd> or '+kbd('KeyF')+' Hold to brace, then heave it out':c.jump>0||q.air?'It is in the air   ·   Let go of both buttons':hot?'Ease off   ·   Let go':feel.slack>.2&&S.way!=='grip'?'The line is slack   ·   Reel fast':
  lost?'Turn to the line   ·   It is '+(wrap(angle(player.pos,c.pos)-look)>0?'right':'left')+' of you':c.tired?'It is spent   ·   Reel it in':q.hold?'It is hauling her down   ·   Hold on':S.way==='grip'&&(q.held||0)<1?'It is coming for the boat':q.cue<0?'It is pulling   ·   Let go':
  S.way==='rage'&&q.dazed>0?'It is stunned   ·   Reel with everything':S.way==='deep'?q.arm>.93||q.wound?'Wind in   ·   Hold LMB':'Lift   ·   Hold RMB':S.tip;
 q.wound=S.way==='deep'&&(q.arm>.93||q.wound&&q.arm>.08);return [txt,meter]
}
