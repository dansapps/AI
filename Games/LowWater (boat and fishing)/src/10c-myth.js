// Visits by the Undertow. It is first seen as a shape far down, passing under the boat and circling it. The first visit is only a look.
// On later ones it may take the lure, if the rod is the biggest there is and luck allows. The first time it is hooked it always breaks away.
// How a visit ends, and what it does to boats and small fish, is in 10e-raid.js.
const beast={state:'away',t:0,wait:200,nodes:Array.from({length:SPINE},()=>vec(0,-60,0)),shape:Array.from({length:SPINE},()=>vec(0,-60,0)),head:vec(0,-60,0),mouth:vec(0,-60,0),
 flat:new Float32Array(SPINE),side:new Float32Array(SPINE),solid:false,off:Array.from({length:SPINE},()=>vec()),gaze:vec(0,0,-1),how:'',since:9,turning:0,
 yaw:0,tilt:0,speed:0,jaw:0,flare:0,fade:0,spin:1,first:false,asked:false,rocked:false,model:null,fish:null,rail:null,foam:0,call:0,stay:90,raid:0,k:0,run:null,prey:null,meal:null,back:-1,way:0,brief:false,warned:false,get hook(){return this.mouth}};
const dim=()=>night>.5||[4,5,6].includes(weather),lurking=()=>whaleNear()||anglerHere()||beast.state!=='away'||!['away','hunt'].includes(jaeger.state);
const mythRounds=['It dives, and the boat goes with it','It is coming straight at you   ·   Reel','One last run'];
function mythLuck(){
 const g=game,list=[['Every visit',25],['Sightings',10*min(5,g.mythSeen)],['Times it broke away',10*min(3,g.mythLost)]];
 if(dim())list.push(['Night, fog or storm',10]);if(g.lure===17)list.push(['Midnight spoon',10]);if(boat?.id===8)list.push(['Crane boat',15]);
 return {list,total:min(95,list.reduce((a,v)=>a+v[1],0))}
}
// Seconds until it comes again. Time only counts aboard a boat over deep water.
function mythPause(){
 const quick=game.mode!=='Career'&&game.mode!=='Simulation';
 return (game.mythSeen?(quick?170:260)*(1+.7*random())*(game.records[MYTH]?1.7:1):(quick?85:200)*(1+.35*random()))*claim(-1)
}
function mythReset(){
 const b=beast;b.model??=mythModel();if(!b.model.root.parent)scene.add(b.model.root);
 dropMeal();Object.assign(b,{state:'away',t:0,fish:null,fade:0,wait:mythPause(),rail:null,raid:0,run:null,prey:null,brief:false});b.model.root.visible=false;lurk.w=0
}
function mythState(s){beast.state=s;beast.t=0}
// Deep water all round is needed for it to turn in.
function mythRoom(){
 const c=boat.pos;if(depthAt(c)<8)return false;
 for(let i=0;i<14;i++)for(const r of [12,21])if(depthAt(vec(c.x+cos(i*TAU/14)*r,0,c.z+sin(i*TAU/14)*r))<5.4)return false;return true
}
// The direction it comes from: deep all the way, and in view if it can be.
function wayIn(){
 const c=boat.pos;let best=-1e9,way=0;for(let i=0;i<20;i++){const a=i*TAU/20;let s=-abs(wrap(a-look))*13;for(let r=14;r<=66;r+=8){const d=depthAt(vec(c.x+sin(a)*r,0,c.z-cos(a)*r));s+=min(d,12)-(d<6?26:0)}if(s>best){best=s;way=a}}return way
}
function mythArrive(){
 const b=beast,c=boat.pos,way=wayIn();
 b.head.copy(c).addScaledVector(forward(way),62);b.head.y=max(-9,terrain(b.head.x,b.head.z)+2);b.yaw=way+PI;b.tilt=b.speed=b.jaw=b.flare=b.fade=0;b.spin=random()<.5?-1:1;b.asked=b.rocked=b.warned=b.brief=false;b.raid=b.heard=0;b.first=!game.mythSeen;
 for(let i=0;i<SPINE;i++)b.nodes[i].copy(b.head).addScaledVector(forward(way),i*LINK);
 mythState('omen');sfx('deep');shake=max(shake,.022);notify('The water goes still',3)
}
const mythGone=()=>{const b=beast;if(b.state==='away'||b.state==='sink')return;mythState('sink');b.turn=b.yaw+b.spin*-.9};
// Called when the line comes free, for whatever reason.
function mythFree(loss){
 const b=beast,was=b.state;b.fish=null;
 if(loss&&['hooked','leap'].includes(was)){game.mythLost++;save()}
 if(was!=='leap')mythGone()
}
// How much of the view in one direction is hidden by the hardtop, the console or the crane.
function hidden(h){
 const b=boat,l=player.local,r=b.roof,cs=b.cs;if(!onDeck()||!b.block)return 0;
 const top=(x,z)=>r&&x<r.w*cs&&z>b.zc+r.z0*cs&&z<b.zc+r.z1*cs,solid=(x,z)=>x<b.block.w&&b.block.spans.some(s=>z>s[0]&&z<s[1]),inside=top(abs(l.x),l.z);let n=0;
 for(const k of [-.64,-.32,0,.32,.64]){const a=h+k-b.yaw;for(let t=.3;t<8;t+=.3){const x=abs(l.x+sin(a)*t),z=l.z-cos(a)*t;if(!inside&&top(x,z)||solid(x,z)){n++;break}}}
 return n/5
}
// The nearest direction with an open view and deep water, for the moments that deserve to be seen.
function openWay(h){
 let best=-1e9,way=h;const p=player.pos;
 for(let i=0;i<24;i++){const a=h+wrap(i*TAU/24),q=forward(a);let s=-hidden(a)*9-abs(wrap(a-h))*.9;for(const r of [8,13,19])s+=min(depthAt(vec(p.x+q.x*r,0,p.z+q.z*r)),6)*.5;if(s>best){best=s;way=a}}
 return way
}
function mythBite(){
 const b=beast,c=fishery,k=.93+random()*.12,cm=round(2400*k),def=species[MYTH];
 b.fish={i:-1,pos:b.mouth.clone(),home:b.mouth.clone(),def,cm,kg:(cm/100)**3*profiles.myth[0]*profiles.myth[2]*465,variant:'',rare:false,dir:0,energy:1,pace:3,model:null,depth:-3,legend:false,myth:true,special:true,tilt:0};
 angling.seize(b.fish,game.mode==='Simulation'?2:game.mode==='Arcade'?6:4.4);
 mythState('strike');burst(c.pos,4.6);shake=max(shake,.09);wet=max(wet,.35);sfx('bite');sfx('roar',.6);boat.vr+=.7*b.spin;boat.vy+=.8
}
function mythHooked(){
 const b=beast;mythState('hooked');Object.assign(tug,{run:2.4,nextRun:5,nextJump:7,rush:0,turn:0,wash:null});titanBegin(b.yaw,b.speed,b.nodes);fishery.line_out=dist(fishery.pos,player.pos);fishery.line_tension=.34;
 if(boat.anchor){boat.anchor=false;newsQueue.unshift(['The anchor tore loose',3])}
 notify('Mythical   ·   The Undertow is on the line',4)
}
// ---- The fight. It plays by its own rules: it decides how near it comes, tows the boat, and gets its breath back twice.
// Pulling starts to tire it at one line tension and does so fully at another. Both come down as it weakens.
const tug={},mythStrain={from:.36,to:.58,drain:.75,regain:.045,rest:.004};
// What it does in each round: sweeps to and fro ahead of the boat, passes under it from side to side, rushes in and circles, and runs and leaps.
const mythWays=['sweep','under','ring','run'];
function mythFight(dt){
 const c=fishery,f=c.target,u=c.pos,p=player.pos,q=tug,sim=game.mode==='Simulation',easy=game.mode==='Arcade';
 // The crane boat takes part of the strain and tires it sooner.
 const helped=boat.id===8&&onDeck(),power=2.41*f.energy/strength()*(easy?.64:1)*(helped?.74:1)*(1.05+.12*sin(c.fight_time*1.4)),way=mythWays[min(3,c.round)],vigour=3.46*(easy?.5:sim?1.25:1)*(helped?.62:1);
 const heading=angle(p,u);
 if((q.nextRun-=dt)<=0){
  q.run=(1.11+random()*1.14)*min(1,c.fish_stamina*2);q.nextRun=(3.6+random()*3)*(way==='under'?1.15:1);if(c.fish_stamina>.22)sfx('run');
  // A new run is a new direction. In the second round that is straight under the boat.
  if(!(way==='under'&&c.fish_stamina>.2&&titanCross())&&way!=='ring'&&random()<.7)q.dir*=-1
 }
 q.run=max(0,q.run-dt);const surge=q.run>0&&c.fish_stamina>.1;
 if((q.nextJump-=dt)<0&&c.fish_stamina>.16&&titanJump(3.5+random()*1.3))q.nextJump=(way==='run'?7:12)+random()*6;
 let pull=power*(.27+.73*c.fish_stamina)*(surge?.83:.36);
 if(q.rush>0){q.rush-=dt;pull*=.2;if(q.rush<=0)titanJump(4.2)}
 if(titanStrain(dt,{power,vigour,pull,error:wrap(heading-look)}))return;
 // Once it is worn out it stays that way unless it is given a real rest, so there is time to take hold.
 const last=c.round>=mythRounds.length,out=dist(p,u);if(last){if(c.fish_stamina<.25)c.tired=true;else if(c.fish_stamina>.42)c.tired=false}
 if(c.tired&&out<reachOf(f))q.run=0;
 if(c.fish_stamina<.06&&!last&&!q.leap){if(c.round===1&&!game.mythLost){c.jump=0;return angling.hoist('leap')}mythWind(c)}
 if(titanReel(dt,{pull,surge,near:!last||c.fish_stamina>.26?12.5:7.4}))return;
 // How it swims in this round, and how deep.
 const spirit=.3+.7*c.fish_stamina,pace=(q.rush>0?9:surge?6.4:way==='ring'?5.6:3.4)*spirit+.7,roll=.9*sin(c.fight_time*.83)+.5*sin(c.fight_time*1.37+1);
 mythTow(c,heading,surge,dt,last);
 c.line_out=titanStep(dt,{pace,calm:c.tired,agile:way==='ring'?1.25:1,y:-1.1-(surge?1:0)-(way==='under'?2.6*c.fish_stamina:way==='ring'?.2:1.3*c.fish_stamina)+roll*(way==='ring'?.8:.6)});
 titanRock(dt,c.line_tension*(surge?1.15:.85)*spirit,{beat:way==='ring'?2.7:2.1,k:way==='under'?1.12:1});
 f.dir=q.h-PI/2;f.tilt=clamp(atan2(q.vy,max(2,q.v)),-1,1);f.pos.copy(u);
 angling.alongside(last&&c.line_out<reachOf(f)*(angling.canLand()?1.2:1)&&c.fish_stamina<(c.tired?.42:.28)&&!(q.run>0)&&!q.leap);
 if(!under&&lookingOn()&&now-lastLook>.43){look+=wrap(heading-look)*min(1,dt*3.2);pitch=damp(pitch,clamp(-atan2(1.65-u.y*.7,c.line_out),-.5,.4),2.4,dt)}
}
// Between rounds it gets its breath back and shows what it is.
function mythWind(c){
 const q=tug,k=c.round++;c.fish_stamina=1-.1*k;c.tired=false;q.cross=null;Object.assign(q,{run:2.6+.5*k,nextRun:4.6,nextJump:3.4});if(k===1){q.rush=2.3;q.run=0;q.nextJump=9}
 burst(c.pos,4);sfx('roar',.7);shake=max(shake,.024);sfx('run');sfx('rare');splash(c.pos,1.5+.3*k);titanWash(c.pos,.8);notify(mythRounds[k],3)
}
// It tows the boat, bow first, and keeps to deep water.
function mythTow(c,heading,surge,dt,last){
 const b=boat,q=b.pos.clone().addScaledVector(forward(heading),26);b.anchor=false;let to=heading;
 if(depthAt(q)<6||terrain(c.pos.x,c.pos.z)>-5){let best=-1;for(let i=0;i<12;i++){const a=i*TAU/12,d=min(depthAt(b.pos.clone().addScaledVector(forward(a),30)),16)-abs(wrap(a-heading))*1.5;if(d>best){best=d;to=a}}if(abs(wrap(to-heading))>1.2)return}
 // It pulls in strokes, and the boat gathers way with each one.
 const go=(surge?5.6:1.5)*min(1,c.line_tension)*c.fish_stamina*(.65+.7*max(0,sin(tug.beat||0)))+.2;if(b.v.length()<8.5&&!tug.cross)b.v.addScaledVector(forward(to),go*dt);
 b.a+=clamp(wrap(to-b.yaw),-1,1)*dt*(tug.cross?1:3)*min(1,c.line_tension);if(last&&c.fish_stamina<.35)b.v.multiplyScalar(exp(-dt*.9))
}
// A leap along a fixed curve. The whole body follows the head over the top.
function mythLeap(final){
 const b=beast;b.rail=leapPath(final,b.spin);b.rail.from=b.nodes.map(v=>v.clone());mythState('leap');burst(fishery.pos,3.6,{crown:false})
}
// Across the view, on whichever side has more water. s is the way along it; up, peak and down are where it leaves the water, turns and goes back in.
function leapPath(final,spin,big=false){
 const p=player.pos,h=angle(p,fishery.pos),far=big?final?25:clamp(dist(p,fishery.pos),33,41):final?12.5:clamp(dist(p,fishery.pos),19,30),mid=p.clone().addScaledVector(forward(h),far),top=(final?7.6:9.4)+(big?4.6:0),g=9.81,vy=sqrt(2*g*top),T1=2*vy/g,vx=(final?21:23)/T1;
 const side=s=>{let k=0;for(const r of [-17,-9,0,9,17]){const q=mid.clone().addScaledVector(right(h),r*s);k+=min(5,depthAt(q))-(overBoat(q,big?9:2)?30:0)}return k+(s===spin?.5:0)},flank=side(1)>=side(-1)?1:-1,way=right(h).multiplyScalar(flank),D=7.5;
 const pts=[];let s=0;
 for(let i=0;i<=230;i++){
  const u=lerp(-3.5,T1+3.3,i/230),y=u<0?-D*(1-exp(vy*u/D)):u>T1?-D*(1-exp(-vy*(u-T1)/D)):vy*u-.5*g*u*u,q=mid.clone().addScaledVector(way,vx*(u-T1/2));q.y=y;if(i)s+=q.distanceTo(pts[i-1].q);pts.push({q,s,u})
 }
 const start=pts.find(v=>v.u>-1.05).s;
 return {pts,s:start,v0:sqrt(vx*vx+vy*vy),up:pts.find(v=>v.u>=0).s,peak:pts.find(v=>v.u>=T1/2).s,down:pts.find(v=>v.u>=T1).s,end:s,final,way,out:false,back:false,done:false}
}
const railAt=(R,s,out)=>{let a=0,b=R.pts.length-1;if(s<=0)return out.copy(R.pts[0].q).addScaledVector(R.way,s);while(b-a>1){const m=(a+b)>>1;R.pts[m].s<s?a=m:b=m}const u=R.pts[a],v=R.pts[b];return out.lerpVectors(u.q,v.q,clamp((s-u.s)/max(1e-4,v.s-u.s),0,1))};
// Decisions, thirty times a second.
function mythThink(dt){
 const b=beast,c=fishery,at=boat.pos,aboard=player.state!=='foot',gap=dist(b.head,at);
 if(b.state==='clash')return;
 if(b.state==='away'){
  // Never before the first catch of a career, while the basics are still new.
  if(!aboard||race||tourney||jaeger.state!=='away'||angler.state!=='away'||!game.count&&!free()||depthAt(at)<9)return;
  if(truce())return;b.wait-=dt*(region>3?1.4:1)*(dim()?1.3:1);
  if(b.wait>0||abs(boat.speed)>5||hooked()||['biting','resolved'].includes(act())||under)return;
  if(!mythRoom()){b.wait=6;return}
  return mythArrive()
 }
 // Everything smaller near it clears out, and until it has looked at the lure nothing else will touch it.
 for(const f of school)if(f!==c.target&&!f.doomed&&dist(f.pos,b.head)<(b.state==='snatch'?9:15)){f.fin=0;if(f.state!=='escaped')angling.flee(f,b.head,1.2,'the monster')}
 const raiding=['gather','charge','rear'].includes(b.state);
 if(raiding||['omen','pass','circle'].includes(b.state)){
  if(!aboard||race||gap>95||abs(boat.speed)>15||raiding&&depthAt(b.head)<2.2){if(b.raid>0){save();notify('You leave it behind   ·   Hull '+round(hullOf())+'%',5)}b.raid=0;return mythGone()}
  const p=forward(b.yaw).multiplyScalar(11).add(b.head);if(b.state==='circle'&&depthAt(p)<3.4)return mythGone()
 }
 if(raiding)return mythRaid(dt);
 switch(b.state){
 case 'omen':if(b.t>2.6)mythState('pass');break;
 case 'pass':
  if(gap<6&&!b.rocked){b.rocked=true;shake=max(shake,.008);sfx('deep')}
  if(b.rocked&&gap>9||b.t>18){
   mythState('circle');b.call=9;b.stay=game.mythKnocks?120:60+60*random();game.mythSeen++;save();
   if(b.first)announce('Something enormous is under the boat',5)
  }break;
 case 'circle':{
  if((b.call-=dt)<0){b.call=13+random()*7;sfx('deep',.7)}
  const soaking=angling.inWater()&&c.age>1.6;
  if(soaking&&!b.asked&&(b.heard=(b.heard||0)+dt)>3.2){
   b.asked=true;b.heard=0;
   if(!holds(species[MYTH])||manning())notify('It ignores your lure   ·   It takes the '+rodName(species[MYTH].rod)+' rod or bigger to hold it',6);
   else if(b.first)notify('It is watching you   ·   Not today',5);
   else{const k=mythLuck().total;if(random()*100<k){mythState('lunge');sfx('deep')}else notify('It noses the lure and turns away   ·   Your luck was '+k+'%',6)}
  }
  if(game.mythKnocks&&!b.warned&&b.t>b.stay-15){b.warned=true;notify('It is circling closer',4);sfx('roar',.4)}
  if(b.t>b.stay){
   if(!game.mythKnocks)return mythRun('ram',true);
   b.raid=60;b.k=0;announce('It is attacking the boat   ·   Ride it out or drive away',6);sfx('roar');return mythNext()
  }break}
 case 'lunge':if(!angling.inWater())mythGone();else if(b.mouth.distanceTo(c.pos)<1.7||b.t>7)mythBite();break;
 case 'strike':case 'hooked':if(!c.target?.myth)mythGone();break;
 // The line was taken in while it was still in the air.
 case 'leap':if(b.rail.done&&!c.target?.myth){b.turn=b.yaw;mythState('sink')}break;
 case 'shown':if(!showcase&&!panel)mythGone();break;
 case 'snatch':{
  // The fish has to be well inside the jaws before they close.
  const f=b.prey;if(!f||!angling.inWater()||!school.includes(f)||b.t>7){if(f)f.doomed=f.drawn=false;b.prey=null;return mythState('gulp')}
  _nv.subVectors(f.pos,b.head);const near=_nv.length();_nw.set(sin(b.yaw)*cos(b.tilt),sin(b.tilt),-cos(b.yaw)*cos(b.tilt));if(near<4.2&&_nv.dot(_nw)<1.95)mythGulp();break}
 case 'gulp':case 'feast':if(b.state==='feast'?b.rail.s>=b.rail.end-.1||b.t>14:b.t>1.3){dropMeal();if(b.back>=0){const t=b.back;mythState('circle');b.t=t}else{mythState('sink');b.turn=b.yaw;b.brief=true}}break;
 case 'sink':if(b.t>(b.brief?6:10)){mythState('away');if(!b.brief)b.wait=mythPause();b.brief=false;b.fade=0}break
 }
}
const _face=vec(),_nk=[vec(),vec(),vec(),vec()],_nv=vec(),_nw=vec();
// Movement and drawing, once a frame. The body trails behind the head and cannot bend too sharply.
function mythSwim(dt){
 const b=beast,c=fishery,g=c.stage,braced=g?.beat==='brace',lift=!!g&&!braced,M=b.model;if(!M)return;
 if(b.state==='clash')return clashSerpent(dt);
 if(b.state==='away'){if(!b.warm)M.root.visible=false;b.solid=false;if(foe()===b)boat.swell=0;return}
 b.t+=dt;const e=k=>1-exp(-dt*k),H=b.head,n=b.nodes,f=b.fish;
 // An unhurried animal gathers and loses its turn; one that is attacking turns at once.
 const calm=['omen','pass','circle','sink','strike','hooked','shown'].includes(b.state),steer=(goal,rate)=>{if(calm){b.turning=damp(b.turning,clamp(wrap(goal-b.yaw)*2.6,-rate,rate),4.5,dt);b.yaw+=b.turning*dt}else{b.turning=0;b.yaw+=clamp(wrap(goal-b.yaw),-rate*dt,rate*dt)}},swim=(speed,y,k=.8)=>{b.speed=damp(b.speed,speed,1.6,dt);H.addScaledVector(forward(b.yaw),b.speed*dt);const was=H.y;H.y=max(damp(H.y,y,k,dt),terrain(H.x,H.z)+1.3);b.tilt=damp(b.tilt,dt>0?clamp((H.y-was)/dt/max(1.5,b.speed),-.7,.7):0,4,dt)};
 let free=true,how='',jaw=.04+.03*sin(now*.9),flare=.06,wag=.55+.05*b.speed,neck=0,hump=0;
 if(['omen','pass','circle'].includes(b.state)){
  const o=boat.pos,gap=dist(H,o),bearing=angle(o,H);
  if(b.state==='circle'){
   // It shows its back now and then, and draws in as its patience runs out.
   const R=12.8+boat.len*.3-3.4*smoothstep(b.t,b.stay-30,b.stay),k=b.t%36,crest=smoothstep(k,15,18)*(1-smoothstep(k,25,28));
   steer(bearing+b.spin*(PI/2+clamp((gap-R)/7,-1,1)*1.05),.85);swim(4.7,lerp(-2.7+.5*sin(b.t*.43),-.5,crest),.7)
  }else{const past=b.rocked&&gap>4;if(!past)steer(angle(H,vec(o.x+boat.v.x*1.4,0,o.z+boat.v.z*1.4)),.7);swim(b.state==='omen'?4:6.6,lerp(-3.4,-8.5,smoothstep(gap,18,50)),.8)}
  b.fade=damp(b.fade,1,.8,dt)
 }else if(b.state==='sink'){steer(b.turn??b.yaw,.5);swim(7,-34,.24);b.fade=max(0,b.fade-dt*.13);b.jaw=damp(b.jaw,0,2,dt)}
 else if(b.state==='lunge'){steer(angle(H,c.pos),2.3);swim(b.t<.8?5:9.5,c.pos.y-.1,1.5);jaw=smoothstep(H.distanceTo(c.pos),9,3.5)<1?1-smoothstep(H.distanceTo(c.pos),3.5,9):0}
 else if(b.state==='gather'){
  // On its way to where the run begins. If the boat is in between it goes well down and passes underneath.
  const r=b.run,g=runHome(r);ringsNear(boat.pos,boat.pos);const under=overRing(boat.rings[0],H,g,3)||overRing(boat.rings[0],n[12],H,2.4);
  steer(angle(H,g),1.8);swim(r.soft?6.4:9,under?-6.2:r.kind==='ram'?-1.7:-5.2,under?2.4:1.3);b.fade=damp(b.fade,1,1.5,dt)
 }else if(b.state==='charge'){
  const r=b.run,hb=boat.beam*.5,l=boat.local(H),keel=-.38*boat.deck/.45;b.fade=1;if(r.hit)r.since+=dt;wag=.3;
  if(r.kind==='lift'){
   // Straight across under the forward half, low enough for the horns. Once the head is well past, the back arches up and takes the boat with it.
   const c=boat.point(0,r.z),f=forward(b.yaw),past=(H.x-c.x)*f.x+(H.z-c.z)*f.z;if(dist(H,c)>3&&!r.up)steer(angle(H,c),2.8);swim(r.up?6.2:9.5,keel-(r.since>1.4?5:3),2);if(past>3.4&&dist(H,c)<7&&!r.up)r.up=b.t;
   {const t=r.up?b.t-r.up:0;r.arch=(1-(1-min(1,t/1.1))**2)*(1-smoothstep(t,1.5,2.3))}jaw=.1
  }else if(!r.hit){
   const c=boat.point(r.s*hb*.2,r.z),g=dist(H,c);
   // The view turns to meet it, unless the player is looking somewhere on purpose.
   if(prefs.assist&&onDeck()&&!under&&!hooked()&&g<15&&now-lastLook>.7&&game.mode!=='Simulation'){look+=wrap(angle(player.pos,H)-look)*(1-exp(-dt*2.4));pitch=damp(pitch,-.3,2,dt)}
steer(angle(H,c),3.2);swim(r.soft?6.8:11.5,lerp(r.soft?-.2:-.05,-1.7,smoothstep(g,6.5,13)),4.6);
   jaw=r.soft?.05:.5*smoothstep(g,5,7);flare=r.soft?.1:.85*smoothstep(g,4.5,7);if(g<11&&random()<dt*18)splash(vec(b.mouth.x,0,b.mouth.z),r.soft?.45:.8,false)
  }else if(r.since<.26){
   // It leans into the hull and lifts.
   b.speed=damp(b.speed,r.soft?.8:2.4,12,dt);H.addScaledVector(forward(b.yaw),b.speed*dt);H.y=damp(H.y,-.12,7,dt);b.tilt=damp(b.tilt,.3,9,dt);jaw=0;flare=0
  }else{
   // Then it turns along the side and slides away downward, its body following round the same corner.
   steer(angle(H,boat.point(r.s*(hb+1.25+.4*max(0,r.since-1.2)),l.z+r.d*5.5)),2.9);swim(r.soft?6:9,lerp(-.8,-6.5,smoothstep(r.since,.6,3)),1.2);jaw=.08;flare=0
  }
 }else if(b.state==='snatch'){
  // Up from below on a slant that leads right through the fish, so that it has way enough on it to leave the water.
  const q=b.prey?.pos||c.pos,d=max(.2,q.distanceTo(b.mouth)),was=H.y,ahead=dist(q,b.mouth),slant=.74;
  steer(angle(H,q),3.4);b.speed=damp(b.speed,d<14?12.5:8.5,2.4,dt);H.addScaledVector(forward(b.yaw),b.speed*dt);
  H.y=max(H.y+clamp((q.y+.3-slant*clamp(ahead-1.4,0,9)-b.mouth.y)*7+(ahead<10.4&&ahead>1?slant*b.speed:0),-9,11)*dt,terrain(H.x,H.z)+1.2);b.tilt=damp(b.tilt,dt>0?clamp((H.y-was)/dt/b.speed,-.7,.7):0,7,dt);
  jaw=1-smoothstep(d,2.4,8);flare=jaw;b.fade=damp(b.fade,1,3,dt);
  // The rush of water draws the fish in.
  if(b.prey&&d<2.2){b.prey.drawn=true;b.prey.pos.lerp(_rw.copy(H).addScaledVector(_face,1.7).setY(b.mouth.y-.35),e(11))}
 }else if(b.state==='gulp')swim(8.5,b.back<0?-9:-3,.8);
 else if(b.state==='feast'){
  // Out of the water with the fish and in again, at the speed gravity allows. The whole body follows the head over the arc.
  const R=b.rail;free=false;how='rail';
  b.speed=R.s<R.up?damp(b.speed,min(16,R.v0+.4*(R.up-R.s)),4,dt):R.s<R.down?sqrt(max(R.vx*R.vx,R.v0*R.v0-19.62*max(0,H.y))):damp(b.speed,8.6,1.5,dt);R.s=min(R.s+b.speed*dt,R.end);
  for(let i=0;i<SPINE;i++)railAt(R,R.s-i*LINK,n[i]);
  H.copy(n[0]);_face.subVectors(n[0],n[2]).normalize();b.yaw=atan2(_face.x,-_face.z);b.tilt=Math.asin(clamp(_face.y,-1,1));b.fade=1;wag=.3;jaw=feastBeats(dt);flare=R.s<R.down?1:.3;
  // It shakes its head as a dog would.
  if(b.meal&&R.s>R.up&&!b.meal.down)_face.addScaledVector(right(b.yaw),.2*sin(b.meal.t*19)).normalize()
 }
 else if(b.state==='rear'){
  // Up beside the boat, then down on the rail. The mouth leads and the head faces the deck.
  const r=b.run,t=b.t,off=k=>boat.point(r.x+r.ox*k,r.z+r.oz*k);
  if(r.hit)r.since+=dt;const T=r.hit?r.since:-1,rail=()=>boat.scale.localToWorld(_rv.copy(boat.shell(r.oz?0:r.s,r.oz?-3.34:clamp(r.z/(boat.len/6.4),-2.4,2.3),'rail',-.05)));
  if(t<2.1){_rv.copy(off(3.9));_rv.y=boat.deck+2.9+.15*sin(now*3)}
  else if(T<1.4){rail();if(r.hit){_rv.x+=.09*sin(now*31);_rv.y+=.07*sin(now*27)-.05}else if(b.mouth.distanceTo(_rv)<.24||t>2.8){r.hit=true;r.since=0;mythBlow(r.oz?.5:.8,r.oz?r.s*.3:r.x,r.z,'bite');hurt(1.3,1,r.s,r.oz?-boat.len*.4:r.z)}}
  else if(T<2.1){_rv.copy(off(3.3));_rv.y=boat.deck+2.3}
  else{_rv.copy(off(4.2));_rv.y=-3.6}
  b.mouth.lerp(_rv,e(t<2.1?2.8:T<1.4?12:T<2.1?5:3.4));steer(angle(b.mouth,off(-2)),4);b.tilt=damp(b.tilt,t<1.2?.2:t<2.1?-.1:T<1.4?-.5:T<2.1?.1:-.25,7,dt);
  neck=smoothstep(b.mouth.y,.15,1.5);b.speed=3;jaw=t<.7?.2:!r.hit?1:T<1.4?.3:.5;flare=T<1.5?1:.3;hump=.7;b.fade=1;
  _face.set(sin(b.yaw)*cos(b.tilt),sin(b.tilt),-cos(b.yaw)*cos(b.tilt));H.copy(b.mouth).addScaledVector(_face,-2.72);H.y+=.12
 }
 else if(b.state==='leap'){
  // Along the curve at the speed gravity allows.
  const R=b.rail;free=false;how='rail';railAt(R,R.s,_nv);const v=sqrt(max(18,R.v0**2-19.62*max(0,_nv.y)));R.s+=min(v,R.s>R.down?13:99)*dt;
  const mix=smoothstep(b.t,0,.6);for(let i=0;i<SPINE;i++){railAt(R,R.s-i*LINK,_nv);n[i].lerpVectors(R.from[i],_nv,mix)}
  H.copy(n[0]);_face.subVectors(n[0],n[2]).normalize();b.yaw=atan2(_face.x,-_face.z);b.tilt=Math.asin(clamp(_face.y,-1,1));jaw=R.s<R.peak?1:.5;flare=R.s<R.down?1:.3;wag=.3;
  if(!R.out&&R.s+2.5>R.up){
   R.out=true;const q=railAt(R,R.up,vec());for(const k of [-1.6,0,1.6])burst(q.clone().addScaledVector(R.way,k),6,{vx:R.way.x*3,vz:R.way.z*3,quiet:!!k});sfx('roar');slowUntil=performance.now()+(R.final?3300:2500);shake=max(shake,.13);wet=1;boat.vy+=1.5;boat.vr+=.9*b.spin
  }
  if(R.out&&R.s-MYTH_LEN<R.up&&random()<dt*26)burst(railAt(R,R.up,vec()).add(vec((random()-.5)*2.4,0,(random()-.5)*2.4)),1.7,{vx:R.way.x*2,vz:R.way.z*2,crown:random()<.3});
  if(!R.back&&R.s+2.6>R.down){R.back=true;const q=railAt(R,R.down,vec());for(const k of [-2,0,2])burst(q.clone().addScaledVector(R.way,k),6,{vx:R.way.x*3,vz:R.way.z*3,quiet:!!k});shake=max(shake,.17);wet=1;boat.vy+=2.2;boat.vr-=1.3*b.spin}
  if(R.back&&R.s-MYTH_LEN<R.down&&random()<dt*22)burst(railAt(R,R.down,vec()).add(vec((random()-.5)*3,0,(random()-.5)*3)),2,{crown:random()<.25});
  if(R.s-MYTH_LEN>R.down&&!R.done){R.done=true;burst(railAt(R,R.down,vec()),4.5);if(!R.final){b.turn=b.yaw;mythState('sink')}}
 }else if(b.state==='hooked'&&act()==='fighting'&&tug.trail){
  // On the line and swimming: the head leads and every part of the body passes where it has been.
  const q=tug,was=b.how==='trail';if(!was&&q.trail.length<12)titanBegin(b.yaw,b.speed,n);free=false;how='trail';titanNow(b.mouth);titanBody(n,2.72,LINK,b.mouth,dt);_face.subVectors(b.mouth,n[0]).normalize();
  b.yaw=q.h;b.speed=q.v;b.tilt=Math.asin(clamp(_face.y,-1,1));H.copy(n[0]);const slow=1-smoothstep(q.v,1.8,5);
  for(let i=0;i<SPINE;i++){const o=n[i],k=smoothstep(i,2,9);o.y+=.42*slow*k*sin(i*.52-now*1.1);const by=(1-smoothstep(dist(o,boat.pos),boat.len*.5+.5,boat.len*.5+7))*k;if(by>0&&o.y>-3.6)o.y=lerp(o.y,-3.6,by);o.y=max(o.y,terrain(o.x,o.z)+.7)}
  const air=q.leap?.at==='air';jaw=air?1:q.rush>0?.7:.14+.1*sin(now*1.3)+.35*max(0,sin(now*.61))**6;flare=air?1:q.rush>0?.8:.22;wag=(air?.25:.5)+.03*q.v;b.fade=1
 }else{
  how=b.state==='strike'||b.state==='hooked'?'neck':'shown';
  // On the line, or shown beside the boat. The mouth goes where the line goes and the head turns round it.
  const shown=b.state==='shown',p=player.pos,goal=shown?showcase?.userData.at||b.mouth:c.pos,was=_nw.copy(b.mouth);
  if(shown)b.mouth.lerp(_nv.set(goal.x,wave(goal.x,goal.z)+3.3+.12*sin(now*.8),goal.z),e(3.2));else b.mouth.lerp(goal,e(b.t<.5?6:16));
  const vx=(b.mouth.x-was.x)/max(dt,1e-3),vz=(b.mouth.z-was.z)/max(dt,1e-3),pace=hypot(vx,vz),home=angle(b.mouth,p),spent=shown||!!g||c.fish_stamina<.3||c.jump>0;
  b.speed=damp(b.speed,min(9,pace),3,dt);neck=smoothstep(b.mouth.y,.15,1.5);
  steer(shown?home+.62+catchAngle:spent||pace<1.3?home:atan2(vx,-vz),shown?3:spent?2.3:1.7);
  const up=lift?-.1:shown?-.12:c.jump>0?.25*cos(c.jump*PI):clamp(-.03*b.mouth.y,-.1,.3);b.tilt=damp(b.tilt,lerp(up,shown?-.14:c.jump>0?up+.2:-.08,neck),5,dt);
  jaw=shown?.32+.1*sin(now*.7)+.5*pow(max(0,sin(now*.37)),12):lift&&g.way==='rise'?1:c.jump>0?1:braced?.45+.2*sin(g.t*6):.16+.14*sin(now*2.2);flare=shown?.62+.2*sin(now*.7):neck>.3||braced?1:.2;
  _face.set(sin(b.yaw)*cos(b.tilt),sin(b.tilt),-cos(b.yaw)*cos(b.tilt));H.copy(b.mouth).addScaledVector(_face,-2.72);H.y+=.12;hump=shown?1:spent?.8:0;b.fade=1
 }
 // From one way of moving to another it passes gradually: whatever separates the two poses melts away over a second.
 const change=how!==b.how;b.how=how;
 if(free){
  _face.set(sin(b.yaw)*cos(b.tilt),sin(b.tilt),-cos(b.yaw)*cos(b.tilt));n[0].copy(H);let from=1;
  if(neck>.01){
   // Out of the water the neck stands in an S, down to where it enters.
   const [A,B,C,D]=_nk,back=forward(b.yaw+PI);A.copy(H);B.copy(H).addScaledVector(_face,-1.9);D.copy(H).addScaledVector(back,2.6+.35*max(0,H.y));D.y=-2.1;C.copy(D).addScaledVector(back,-.7);C.y=lerp(-1,H.y*.55,.8);
   let u=0,last=_nv.copy(A);const at=(u,o)=>{const v=1-u;for(const x of ['x','y','z'])o[x]=v*v*v*A[x]+3*v*v*u*B[x]+3*v*u*u*C[x]+u*u*u*D[x];return o};
   while(from<16&&u<1){let go=0;while(go<LINK&&u<1){u+=.008;at(u,_nw);go+=_nw.distanceTo(last);last.copy(_nw)}if(u>=1)break;n[from].lerp(last,max(neck,e(9)*neck));from++}
  }else n[1].copy(n[0]).addScaledVector(_face,-LINK),from=2;
  const bend=cos(.36),sine=sin(.36);
  for(let i=max(1,from);i<SPINE;i++){
   const a=n[i-1],q=n[i];
   if(hump)q.y+=((-.85+1.35*sin(i*.56-now*.75)*smoothstep(i,from,from+5)-.03*i)-q.y)*e(2.6);else if(q.y>-.75*girthAt(i/(SPINE-1)))q.y+=(-1.3-q.y)*e(2.4);
   _nv.subVectors(q,a);if(_nv.lengthSq()<1e-6)_nv.set(0,-1,0);_nv.normalize();
   if(i>1){_nw.subVectors(a,n[i-2]).normalize();const k=_nv.dot(_nw);if(k<bend){_nv.addScaledVector(_nw,-k);if(_nv.lengthSq()<1e-5)_nv.set(_nw.z,.05,-_nw.x);_nv.normalize().multiplyScalar(sine).addScaledVector(_nw,bend)}}
   q.copy(a).addScaledVector(_nv,LINK);const bed=terrain(q.x,q.z)+.7;if(q.y<bed)q.y=bed
  }
 }
 b.jaw=damp(b.jaw,jaw,b.state==='gulp'||b.state==='feast'||b.run?.hit?17:5,dt);b.flare=damp(b.flare,flare,4,dt);
 // The swimming wave is added for drawing only.
 for(let i=0;i<SPINE;i++){
  const q=n[i],o=b.shape[i].copy(q),k=min(SPINE-1,i+1),j=max(0,i-1),dx=n[j].x-n[k].x,dz=n[j].z-n[k].z,l=hypot(dx,dz);if(l>.05){const s=wag*sin(i*.4-now*2.1)*smoothstep(i,neck>.01?13:2,neck>.01?20:13);o.x-=dz/l*s;o.z+=dx/l*s}
 }
 if(change){b.since=0;for(let i=0;i<SPINE;i++)b.off[i].subVectors(b.last?.[i]||b.shape[i],b.shape[i]).clampLength(0,14)}
 if(b.since<1.6){b.since+=dt;const k=(1+5*b.since)*exp(-5*b.since);for(let i=0;i<SPINE;i++)b.shape[i].addScaledVector(b.off[i],k)}
 if(calm||b.state==='leap'||b.state==='feast'){b.gaze.lerp(_face,e(how==='trail'?16:b.state==='feast'?13:7)).normalize();_face.copy(b.gaze);if(how==='trail')b.mouth.copy(b.shape[0]).addScaledVector(_face,2.72)}else b.gaze.copy(_face);
 b.last??=b.shape.map(v=>v.clone());b.shape.forEach((v,i)=>b.last[i].copy(v));
 if(b.run?.arch>0&&b.state==='charge'){
  const r=b.run,k=-.38*boat.deck/.45+1.05*clamp(2.9/boat.beam,.62,1),mid=boat.point(0,r.z);let c=b.shape[5];for(let i=6;i<SPINE;i++)if(dist(b.shape[i],mid)<dist(c,mid))c=b.shape[i];c=_nk[0].copy(c);
  for(let i=5;i<SPINE;i++){const o=b.shape[i],g=girthAt(i/(SPINE-1));o.y+=r.arch*max(0,k-g-o.y)*exp(-((dist(o,c)/3.3)**2))}
 }
 // A body this size lifts the water it moves through, and the boat with it.
 {let s=0;for(let i=2;i<SPINE;i+=3){const o=b.shape[i];s+=girthAt(i/(SPINE-1))*exp(-((dist(o,boat.pos)/(boat.len*.45))**2)+min(0,o.y+1)*.34)}boat.swell=damp(boat.swell||0,b.state==='charge'&&b.run?.hit?0:min(.17,s*.075),2.6,dt)}
 if(b.state!=='leap'){touchHull(dt,b.state==='rear'?5:b.state==='shown'?14:0);if(b.state==='charge'&&!b.run.hit&&touching.n&&touching.speed>.8&&(b.run.kind!=='lift'||touching.below))mythStrike()}
 let top=-99;for(let i=0;i<SPINE;i+=3)top=max(top,b.shape[i].y);
 M.root.visible=(top>-7.5||under)&&b.fade>.02;
 if(M.root.visible)poseMythModel(M,b.shape,{face:_face,jaw:b.jaw,flare:b.flare,rear:b.state==='rear'?1:neck,close:b.solid?b:null});
 if(b.state!=='strike'&&b.state!=='hooked'&&b.state!=='shown'&&b.state!=='rear')b.mouth.copy(H).addScaledVector(_face,2.72);
 if(f)f.dir=b.yaw-PI/2;
 if(f&&b.state==='leap'&&c.target===f){c.pos.copy(b.mouth);f.pos.copy(b.mouth)}
 mythFoam(dt)
}
// Drawn behind the loading screen, so that nothing is left to compile when it first shows itself.
function mythWarm(){
 const b=beast,M=b.model;if(!M||lurking())return;
 if(!curtain){if(b.warm){b.warm=false;M.root.visible=false}return}
 b.warm=true;const d=camera.getWorldDirection(vec()),s=vec(-d.z,0,d.x).normalize();
 for(let i=0;i<SPINE;i++)b.shape[i].copy(camera.position).addScaledVector(d,9).addScaledVector(s,(i-SPINE/2)*LINK);
 M.root.visible=true;poseMythModel(M,b.shape,{face:s.negate(),jaw:.5,flare:.5})
}
// White water where the back breaks the surface, and water running off whatever is in the air.
function mythFoam(dt){
 const b=beast;if(dt<=0||!b.model.root.visible)return;
 const q=[.3,.6,1,1.3][prefs.water];
 for(let n=0;n<dt*430*q;n++){
  const i=random()*(SPINE-2)|0,t=i/(SPINE-1),p=b.shape[i],r=girthAt(t),y=wave(p.x,p.z);
  if(p.y>y+r*.4){const a=random()*TAU;if(random()<.75)drop(p.x+cos(a)*r*.8,p.y-r*.6,p.z+sin(a)*r*.8,(random()-.5)*.8,-.2,(random()-.5)*.8,.007+.012*random())}
  else if(p.y+r*1.9>y&&b.speed>.6){
   const a=b.shape[max(0,i-1)],d=b.shape[i+1],l=hypot(a.x-d.x,a.z-d.z)||1,fx=(a.x-d.x)/l,fz=(a.z-d.z)/l,s=random()<.5?-1:1;
   drop(p.x-fz*s*r*.5,y+.05,p.z+fx*s*r*.5,fx*1.2-fz*s*1.1,.5+1.7*random()*min(1.4,b.speed*.25),fz*1.2+fx*s*1.1,.005+.012*random())
  }
 }
 if((b.foam-=dt)<0){
  b.foam=.13;
  for(let k=0;k<3;k++){const i=2+random()*(SPINE-6)|0,p=b.shape[i],r=girthAt(i/(SPINE-1)),y=wave(p.x,p.z);if(p.y+r*1.7>y&&p.y-r*.8<y)wake.push([p.x+(random()-.5)*r*1.6,p.z+(random()-.5)*r*1.6,now,cos(b.yaw),sin(b.yaw),.5,(.42+.4*random())*min(1.3,.35+b.speed*.2)])}
 }
}
// ---- Shapes under the surface. The monster takes precedence; otherwise the nearest giant fish is drawn.
let shadeOf=null;
// How uneasy it gets on the water while something circles underneath. It lifts again the moment it shows itself.
function tendGloom(dt){
 const b=foe(),k=mode==='playing'&&!panel?{omen:.5,pass:.75,circle:.85,lunge:.5,dive:1}[b.state]??0:0,u=water.uniforms.uGloom;u.value=damp(u.value,k*(1-smoothstep(dist(b.head,camera.position),45,95)),k?.35:1.1,dt)
}
function deepShadow(dt){
 const b=beast;deepCount=DEEP_FISH;water.uniforms.uEmber.value=0;for(const g of glows)g.w=0;tendGloom(dt);if(b.warm){lurk.set(camera.position.x,camera.position.z-14,14,.7);return}
 if(whaleNear()&&!whale.warm){shadeOf=null;return whaleShade()}if(foe()===angler){shadeOf=null;return anglerShade()}if(foe()===jaeger){shadeOf=null;return squidShade()}
 if(b.state!=='away'&&b.state!=='clash'){
  shadeOf=null;const s=b.shape;
  for(let i=0;i<DEEP_FISH;i++){
   const t=i<2?0:(i-1)/(DEEP_FISH-2),k=t*(SPINE-1),j=min(SPINE-2,floor(k)),q=_nv.lerpVectors(s[j],s[j+1],k-j);let r=i<2?.86:girthAt(t)*1.04;if(i===0){q.copy(b.head).addScaledVector(_face,2.7);r=.36}
   deep[i].set(q.x,q.z,max(.02,r*(1-smoothstep(q.y,.3,1.6))),max(.05,-q.y))
  }
  const m=s[SPINE*.42|0];lurk.set(m.x,m.z,16,b.fade);water.uniforms.uGlimmer.value.set(1,max(0,-m.y));return
 }
 // A giant's shadow fades out before another one takes its place.
 let best=null,near=44;
 for(const f of school)if(f.def.tier===3){const d=dist(camera.position,f.pos)*(f===shadeOf?.7:1);if(d<near&&f.pos.y<-.75){near=d;best=f}}
 if(best!==shadeOf){lurk.w=max(0,lurk.w-dt*1.7);if(lurk.w>0&&shadeOf&&school.includes(shadeOf))best=shadeOf;else{shadeOf=best;lurk.w=0}}
 else lurk.w=best?min(.92,lurk.w+dt*.9):0;
 if(!best){lurk.w=0;return}
 const f=best,L=f.cm/100,type=f.def.type,wide=L*({shark:.085,bill:.06,sail:.055,oar:.02,mola:.09,gar:.055,abyss:.09}[type]||.075),fx=cos(f.dir),fz=sin(f.dir),dep=max(.3,-f.pos.y),sway=.05*L*sin(now*3+f.i);let i=0;
 const put=(a,c,r)=>{const w=sway*max(0,.2-a)*2;deep[i++].set(f.pos.x+(fx*a-fz*c)*L-fz*w,f.pos.z+(fz*a+fx*c)*L+fx*w,r,dep)};
 for(const [a,r]of [[.47,.24],[.32,.8],[.1,1],[-.12,.78],[-.32,.32],[-.47,.14]])put(a,0,r*wide);
 if(f.def.id===52){put(.43,-.15,-wide*.34);put(.43,.15,wide*.34)}else if(type==='bill'||type==='sail'){put(.68,0,-.05);put(.42,0,.08)}
 if(type!=='oar'){put(.03,-.24,-wide*.12);put(.17,0,wide*.5);put(.03,.24,wide*.12)}
 while(i<DEEP_FISH)deep[i++].set(0,0,-1,0);
 lurk.set(f.pos.x,f.pos.z,L*.8+1.5,lurk.w);water.uniforms.uGlimmer.value.set(f.def.pattern==='ghost'?.8:0,dep)
}
