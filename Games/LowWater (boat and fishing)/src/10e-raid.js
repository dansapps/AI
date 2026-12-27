// What the monster does to boats and to small fish. The first time it circles it only knocks on the hull and leaves.
// Once it has knocked, it loses patience on every later visit: after two minutes of circling it attacks the boat for a minute.
const raidMoves=['ram','bite','lift','ram','bite','lift','bite'],_rv=vec(),_rw=vec();
// How to come at the boat, in the boat's own frame: side, which end it heads for afterwards (d, 1 is the stern) and where along the hull it strikes.
// It picks the way the angler can see best, over deep water, without too long a swim to get there.
function runSpot(kind){
 const b=boat,hb=b.beam*.5;let best=-1e9,at=null;
 for(const s of [-1,1])for(const d of [-1,1])for(const k of kind==='lift'?[-.17]:[-.2,-.04,.1]){
  const r={kind,s,d,z:k*b.len},from=runHome(r),hit=b.point(s*hb,r.z),h=angle(player.pos,from),
   v=-hidden(h)*3-abs(wrap(h-look))*1.2-abs(wrap(angle(player.pos,hit)-look))*.5-dist(beast.head,from)*.045-(min(depthAt(from),depthAt(b.point(s*(hb+5),r.z+d*7)))<4.4?9:0)+random()*.35;
  if(v>best){best=v;at=r}
 }
 return at
}
// Where a run begins: off to one side, or straight out from the stretch of rail it means to bite.
function runHome(r=beast.run){
 const b=boat,hb=b.beam*.5;return r.kind==='bite'?b.point(r.x+r.ox*7,r.z+r.oz*7):r.kind==='lift'?b.point(r.s*(hb+9.5),r.z-r.d*5.5):b.point(r.s*(hb+11),r.z-r.d*9)
}
function mythRun(kind,soft=false){
 const b=beast;b.run={kind,soft,hit:false,since:0,rub:0,up:0,arch:0,...(kind==='bite'?biteSpot():runSpot(kind))};if(kind==='bite')sfx('deep',.8);mythState('gather')
}
// The stretch of rail in front of the player's eyes, a safe step away. ox and oz point outward from it. The bow counts as well as the sides.
function biteSpot(sides=false){
 const b=boat,hb=b.beam*.5;let best=-1e9,at=null;
 for(const [x,z,ox,oz]of [...(sides?[]:[[0,-b.len*.5,0,-1]]),...[-1,1].flatMap(s=>[-.34,-.22,-.08,.08,.24].map(k=>[s*hb,k*b.len,s,0]))]){
  const q=b.point(x,z),far=b.point(x+ox*3,z+oz*3),h=angle(player.pos,far),d=dist(player.pos,q),v=-hidden(h)*3-abs(wrap(h-look))*1.7-(d<1.25?6:0)-(d>4?(d-4)*.5:0)-(depthAt(far)<3?9:0);
  if(v>best){best=v;at={x,z,ox,oz,s:ox||(random()<.5?-1:1)}}
 }
 return at
}
// The instant it touches. touchHull() has already passed on the speed of its body; this throws the boat clear of the water, with the noise and the spray.
// x and z are where it struck, in the boat's frame. force is 1 for a full ram.
function mythBlow(force,x,z,kind){
 const b=boat,s=x<0?-1:1,small=clamp(2.7/b.beam,.7,1.3),grab=kind!=='ram'&&kind!=='lift',up=kind==='grab'?.25:grab?.7:1.5+1.6*force;
 b.toss=1.8;b.vy=max(b.vy,up*(.55+.45*small));b.vr+=s*(grab?-1.5:kind==='lift'?.8:2.3*force)*small*(kind==='grab'?.5:1);b.vp-=clamp(z/b.len,-.4,.4)*(grab?-2:2.6)*force*small;
 shake=max(shake,.02+.045*force);if(player.state==='deck')player.v.x+=s*2.6*force;
 const q=b.point(s*b.beam*.55,z),o=right(b.yaw).multiplyScalar(s),k=[.35,.6,1,1.25][prefs.water];
 // A sheet of water goes up between them, and some of it comes down on deck.
 if(kind!=='lift')for(let i=0;i<(150+260*force)*k;i++){const e=(random()+random()-1)*2.2,f=forward(b.yaw),v=2.2+4.8*random()*(.5+.5*force),t=random()*1.5-.75;drop(q.x+f.x*e,.1+.3*random(),q.z+f.z*e,o.x*t*1.8+f.x*e*.7,v,o.z*t*1.8+f.z*e*.7,.006+.02*pow(random(),2.2))}
 burst(q,1.4+2.6*force,{crown:true,quiet:true});sfx(kind==='bite'?'crunch':kind==='grab'?'grip':'slam',.6+.5*force);wet=max(wet,.34*force);
 if(!grab)slowUntil=max(slowUntil,performance.now()+110+170*force)
}
// Called from touchHull's findings, in the frame of the first contact of a run.
function mythStrike(){
 const r=beast.run,x=touching.x,z=touching.z,s=x<0?-1:1;r.hit=true;r.since=0;r.rub=r.soft?1.1:2;
 mythBlow(r.soft?.55:r.kind==='lift'?.75:1,r.kind==='lift'?-r.s*.2:x,z,r.kind);sfx('scrape',r.soft?.6:1);
 if(r.soft){game.mythKnocks++;announce('Something hit the hull',4);save()}else{hurt(r.kind==='lift'?.5:1,r.kind==='lift'?2:0,s,z+(random()-.5)*.5);if(r.kind==='ram')sfx('roar',.5)}
}
function mythRaid(dt){
 const b=beast,r=b.run;if(b.raid>0)b.raid=max(0,b.raid-dt);
 if(b.state==='gather'){if(dist(b.head,runHome())<(r.kind==='bite'?2.8:3.6)||b.t>8)mythState(r.kind==='bite'?'rear':'charge');return}
 if(b.state==='charge'){
  // Its body scrapes past for as long as it takes to go by.
  if(r.rub>0&&r.hit){r.rub-=dt;if(touching.n){shake=max(shake,r.soft?.006:.011);boat.vr+=(random()-.5)*(r.soft?.12:.26)}}
  if(r.hit&&r.since>(r.kind==='lift'?2.9:3.2)||b.t>8)return mythNext();return
 }
 if(!r.roared&&b.t>1.1){r.roared=true;sfx('roar',.8)}
 // It hangs on, dragging that part of the boat down and worrying it from side to side.
 if(r.hit&&r.since<1.4){if(r.oz)boat.vp-=5.6*dt;else boat.load=-r.s*.19;shake=max(shake,.014);boat.vr+=sin(r.since*17)*.32;boat.toss=0}
 if(b.t>7.5||r.hit&&r.since>3)mythNext()
}
function mythNext(){
 const b=beast;if(b.raid>0)return mythRun(raidMoves[b.k++%raidMoves.length]);
 const hit=b.run&&!b.run.soft;b.run=null;mythGone();save();
 notify(hit?'It has had enough and sinks away   ·   Hull '+round(hullOf())+'%':b.first?'It sinks out of sight   ·   Read about it in your journal':'It sinks out of sight',6)
}
// ---- Now and then a small fish nibbling at the lure is taken whole. It comes up out of the dark below, right through the fish, and out of the water with it.
const hush=()=>{const b=foe();if(b===angler)return b.state!=='lure';return ['omen','pass','lunge','strike','hooked','leap','cut','shown'].includes(b.state)||b.state==='circle'&&!b.asked};
// Which fish it may have, and when: nothing Legendary, not in a race, and never while another monster is about.
const mythMay=f=>!truce()&&f.def.tier<3&&!f.legend&&!f.doomed&&!race&&!tourney&&(game.count>0||free())&&['away','circle'].includes(beast.state)&&jaeger.state==='away'&&angler.state==='away';
// Rolled once for each fish that comes to nibble. It takes one in ten, and grows likelier with every one it leaves alone, so nobody waits all evening to see it.
const APPETITE={least:.04,grows:.01};
function mythHungry(f){
 if(!mythMay(f))return false;if(random()<APPETITE.least+APPETITE.grows*game.spared)return true;game.spared++;return false
}
// Its front fins reach three metres to either side, so the middle of it has to stay further away than that from the boat, the docks and whoever is watching.
const SPREAD=3.5,byDock=(q,r)=>lodges.some(l=>l.dock&&within(q,l,r));
// Open water beyond the fish for it to come down in.
function feastRoom(u,h){
 for(let r=1;r<22;r+=3){const q=vec(u.x+sin(h)*r,0,u.z-cos(h)*r);if(depthAt(q)<(r>6?4:2.4)||overBoat(q,SPREAD)||collision(q,2)||byDock(q,SPREAD)||dist(q,player.pos)<SPREAD+.7)return false}return true
}
function mythSnatch(f){
 const b=beast,u=fishery.pos,seen=angle(player.pos,u);let best=-1,way=0;
 // It needs a clear run of deep water to come up through, if it can across the view and with room to leap.
 for(let i=0;i<24;i++){const a=i*TAU/24;let low=99,sum=0;for(const r of [0,5,10,15,20,25]){const d=depthAt(vec(u.x+sin(a)*r,0,u.z-cos(a)*r));low=min(low,d);sum+=min(d,14)}if(low<=4.2)continue;if(feastRoom(u,a+PI))sum+=60+40*abs(sin(a-seen));if(sum>best){best=sum;way=a}}
 if(best<0)return false;
 b.back=b.state==='circle'?b.t:-1;
 if(b.back<0){
  b.head.copy(u).addScaledVector(forward(way),25);b.head.y=max(min(-12,u.y-7),terrain(b.head.x,b.head.z)+1.6);b.yaw=way+PI;b.tilt=0;b.speed=7;b.jaw=b.flare=0;b.fade=.3;b.spin=random()<.5?-1:1;
  for(let i=0;i<SPINE;i++){const q=b.nodes[i].copy(b.head).addScaledVector(forward(way),i*LINK);q.y=max(b.head.y-i*.12,terrain(q.x,q.z)+.8)}
 }
 b.mouth.copy(b.head).addScaledVector(forward(b.yaw),2.72);b.way=angle(b.head,u);b.prey=f;f.doomed=true;mythState('snatch');sfx('deep',.7);return true
}
// It has the fish. Until it has been seen for the first time there is only a swirl to show for it; after that it bursts out of the water with the fish in its teeth.
function mythGulp(){
 const b=beast,f=b.prey,q=b.mouth.clone(),R=game.mythSeen?feastPath():null;b.prey=null;
 const i=school.indexOf(f);if(i>=0){f.model?.removeFromParent();school[i]=spawnFish(i)}
 game.eaten++;game.spared=0;sfx('crunch',R?.7:.45);rodKit.nod=1.5;
 if(R){b.rail=R;holdMeal(f);return mythState('feast')}
 mythState('gulp');q.y=0;burst(q,3.4,{crown:false});shake=max(shake,.015);boat.vr+=(random()-.5)*.4;mythAte(f.def.name)
}
const mythAte=name=>notify((game.mythSeen?'The sea monster':'Something enormous')+' swallowed your '+name+' whole',5);
// The way its head takes from here: up through the surface, over on a true arc, back in, and on under water until the tail has followed. The path begins with
// the body as it lies, so nothing jumps. If the boat, a dock or the lake bed is in the way it tries a little to either side, and otherwise stays down.
const FEAST={top:3.3,steep:.94};
function feastPath(){
 const b=beast,n=b.nodes,vy=sqrt(19.62*FEAST.top);
 for(const turn of [0,.3,-.3,.6,-.6,.9,-.9]){
  const pts=[],q=n[0].clone(),sea=wave(q.x,q.z),A=FEAST.steep;let s=0,h=b.yaw,a=clamp(b.tilt,-.4,A),ok=q.y<sea-.3;
  for(let i=SPINE-1;i>=0;i--){if(pts.length)s+=n[i].distanceTo(pts.at(-1).q);pts.push({q:n[i].clone(),s})}
  const from=s,goal=h+turn,bend=clamp((sea-q.y)/max(.05,cos(a)-cos(A)),2.8,9),D=.2;
  const step=()=>{q.x+=sin(h)*cos(a)*D;q.z-=cos(h)*cos(a)*D;q.y+=sin(a)*D;s+=D;pts.push({q:q.clone(),s})};
  for(let k=0;k<400&&q.y<sea;k++){a=min(A,a+D/bend);h+=clamp(goal-h,-D/6,D/6);step()}
  const up=s,rise=max(.72,a),vx=vy/Math.tan(rise),long=2*vy/9.81,x0=q.x,z0=q.z;let peak=s;
  for(let k=1;k<=48;k++){const t=k/48*long,x=vx*t,was=pts.at(-1).q;q.set(x0+sin(h)*x,sea+vy*t-4.905*t*t,z0-cos(h)*x);s+=q.distanceTo(was);pts.push({q:q.clone(),s});if(k===24)peak=s}
  const down=s;a=-rise;
  // Under water again it levels out and keeps to the deeper side.
  for(let k=0;k<(MYTH_LEN+2)/D;k++){
   const floor=terrain(q.x,q.z),level=max(-7,floor+2.2);a+=clamp(clamp((level-q.y)*.4,-rise,.5)-a,-D/4,D/4);
   if(k%8===0&&k>20){const deep=w=>min(9,-terrain(q.x+sin(h+w)*9,q.z-cos(h+w)*9)),l=deep(-.5),r=deep(.5),c=deep(0);h+=max(l,r)>c+.5?(r>l?1:-1)*.2:0}
   step();if(q.y<floor+1.1)q.y=floor+1.1;pts.at(-1).q.y=q.y
  }
  for(const v of pts)if(ok&&v.s>from){const p=v.q;if(terrain(p.x,p.z)>min(-2.6,p.y-.6)||p.y>-5&&overBoat(p,p.y>-3?SPREAD:1.4)||collision(p,p.y>-3?2.4:1.4)||byDock(p,p.y>-3?SPREAD:1.4)||p.y>-3&&dist(p,player.pos)<SPREAD+.7||under&&p.distanceTo(camera.position)<2.6)ok=false}
  if(ok)return {pts,s:from,up,peak,down,end:s,way:forward(h),vx,v0:hypot(vx,vy),out:false,back:false}
 }
 return null
}
// The fish hangs out of the front of its mouth, flapping, on the side the angler is on.
function holdMeal(f){
 const b=beast,o=f.model||fishModel(f.def,fishCache.has(f.def.id+f.variant)?f.variant:''),r=right(b.yaw),L=f.cm/100;dropMeal();
 b.meal={o,L,name:f.def.name,s:(player.pos.x-b.head.x)*r.x+(player.pos.z-b.head.z)*r.z<0?-1:1,t:0,down:0};o.visible=true;o.scale.setScalar(L);b.model.head.add(o)
}
function dropMeal(){beast.meal?.o.removeFromParent();beast.meal=null}
// What happens along the way, and how far its jaws are open.
function feastBeats(dt){
 const b=beast,R=b.rail,m=b.meal,at=s=>railAt(R,s,vec()).setY(0),near=clamp(16/max(8,dist(b.head,boat.pos)),.2,1),f=R.way,spray=q=>{wet=max(wet,.4*(1-smoothstep(dist(q,player.pos),6,14)))};
 if(!R.out&&R.s+2.5>R.up){
  R.out=true;const q=at(R.up);for(const k of [-1.1,1.1])burst(q.clone().addScaledVector(f,k),5.4,{vx:f.x*3,vz:f.z*3,quiet:k>0});splash(q,1.8,false);spray(q);sfx('surge',1.2);alarmBirds(q,150);shake=max(shake,.012+.022*near);boat.vy+=.5*near;boat.vr+=.4*near*b.spin
 }
 // Water pours off it for as long as it takes to go by, at both ends of the arc.
 if(R.out&&R.s-MYTH_LEN<R.up&&random()<dt*17)burst(at(R.up).add(vec((random()-.5)*2,0,(random()-.5)*2)),1.5,{vx:f.x*2,vz:f.z*2,crown:random()<.25,quiet:random()<.6});
 if(!R.back&&R.s+2.5>R.down){R.back=true;const q=at(R.down);for(const k of [-1.2,1.2])burst(q.clone().addScaledVector(f,k),5,{vx:f.x*3,vz:f.z*3,quiet:k>0});splash(q,2,false);spray(q);sfx('slam',.55*near+.25);shake=max(shake,.01+.02*near);boat.vy+=.5*near;boat.vr-=.4*near*b.spin}
 if(R.back&&R.s-MYTH_LEN<R.down&&random()<dt*15)burst(at(R.down).add(vec((random()-.5)*2.4,0,(random()-.5)*2.4)),1.7,{crown:random()<.25,quiet:random()<.6});
 if(!m)return R.s<R.down?.12:.06;
 // At the top of the arc it throws the fish up, opens wide and shuts its jaws on it.
 m.t+=dt;if(R.s>R.peak-1.2&&!m.down){m.down=.001;slowUntil=max(slowUntil,performance.now()+700)}if(m.down)m.down+=dt;
 if(m.down>.44){dropMeal();sfx('gulp');sfx('crunch',.5);mythAte(m.name);return 0}
 const k=smoothstep(m.down,.02,.4),flap=(1-.6*k)*sin(m.t*27),d=_rv.set(1,.62*flap+.25,m.s*(.3+.25*sin(m.t*17))).normalize();
 // It is held by the head in front of the longest teeth, so that even a small one can be seen. Then it is thrown up, and comes down round the tip of the snout into the open mouth.
 const j=1-k,b0=j*j*j,b1=3*j*j*k,b2=3*j*k*k,b3=k*k*k;m.o.position.set(2.92*b0+3.9*b1+4.3*b2+1.4*b3,-.17*b0+1.3*b1-.55*b2-.4*b3,m.s*.1*j).addScaledVector(d,.32*m.L*j);
 // Nose in the mouth, tail outside, flank to the side.
 const z=_rw.set(0,0,1).addScaledVector(d,-d.z).normalize(),y=_eatY.crossVectors(z,_eatX.copy(d).negate());m.o.quaternion.setFromRotationMatrix(_m.makeBasis(_eatX,y,z));
 return m.down?1-smoothstep(m.down,.34,.44):clamp(.1+.22*m.L,.14,.4)
}
const _eatX=vec(),_eatY=vec();
