// Visits by Jäger, the giant squid that disputes the lake with the Undertow. It too comes up under a boat lying still over deep water, looks it over
// and leaves. Once it has felt its way along the rail it attacks on every later visit, with its arms over both sides of the boat. It takes a lure only
// from the best rod, reel and line there are. What it does on the line is in 10i-kraken.js, how it hunts far off in 10j-hunt.js, its body in 08f-jaeger.js.
const JAW=1.15*BIG,jaeger={state:'away',t:0,wait:400,model:null,body:squidState(),fish:null,mouth:vec(0,-60,0),head:vec(0,-60,0),yaw:0,fade:0,spin:1,way:0,first:false,asked:false,heard:0,
 stay:70,call:0,raid:0,k:0,run:null,rail:null,rocked:false,warned:false,brief:false,shot:0,free:0,ink:0,inkAt:vec(),inkWide:4,off:vec(),was:vec(),turn:0,sore:0,gulp:0,inking:false,lure:vec(),_hook:vec(),
 // Where the line ends: at the lure while its feelers have it, and then at its beak.
 get hook(){return ['lunge','strike'].includes(this.state)?fishery.pos:this.gulp>0?this._hook.lerpVectors(this.mouth,this.lure,smoothstep(this.gulp,0,1)):this.mouth}};
// Whichever of the two is at the boat. They never come at the same time.
const foe=()=>angler.state!=='away'?angler:['away','hunt','clash'].includes(jaeger.state)?beast:jaeger;
// Loose poses: streaming behind in a jet, hanging in the water, and wide open.
const TOWED={flare:.1,curl:.05,tip:.1,wave:.24,beat:1.05},STREAM={flare:.12,curl:.04,tip:.08,wave:.17,beat:1.5},DRIFT={flare:.5,curl:.35,tip:.7,wave:.32,beat:.85},BLOOM={flare:1,curl:.25,tip:.4,wave:.3,beat:1};
// The three things it asks for: the Titan rod, the deep electric reel and the titanium leader, or anything stronger.
const jaegerGear=()=>[['rod',rods,species[JAEGER].rod,'rank'],['reel',reels,3,'max_drag'],['line',lines,4,'breaking_strength']].map(([kind,a,id,by])=>({kind,id,name:kind==='rod'?rodName(id)+' rod':a[id].name+(/leader/.test(a[id].name)?'':' '+kind),have:a[game[kind]][by]>=a[id][by]}));
const inWords=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
function jaegerLuck(){
 const g=game,list=[['Every visit',20],['Sightings',8*min(5,g.jaegerSeen)],['Times it broke away',12*min(3,g.jaegerLost)]];
 if(dim())list.push(['Night, fog or storm',10]);if(g.lure===17)list.push(['Midnight spoon',10]);if(boat?.id===8)list.push(['Crane boat',10]);if(g.reign>0)list.push(['It rules the lake',10]);
 return {list,total:min(95,list.reduce((a,v)=>a+v[1],0))}
}
// Whoever rules the lake comes more often, and the other one less. reign runs from -3, all the Undertow's, to 3, all Jäger's.
const claim=who=>game.reign*who>0?.8:game.reign*who<0?1.35:1;
function jaegerPause(){
 const quick=game.mode!=='Career'&&game.mode!=='Simulation';
 return (game.jaegerSeen?(quick?190:290)*(1+.7*random()):(quick?140:310)*(1+.35*random()))*(game.records[JAEGER]?1.6:1)*claim(1)
}
function jaegerReset(){
 const b=jaeger;b.model??=jaegerModel();if(!b.model.root.parent)scene.add(b.model.root);
 Object.assign(b,{state:'away',t:0,fish:null,fade:0,wait:jaegerPause(),rail:null,raid:0,run:null,brief:false,ink:0,inking:false,gulp:0});b.model.root.visible=false;blot=0;huntReset()
}
function jaegerState(s){jaeger.state=s;jaeger.t=0}
// Put it somewhere at once, with its arms trailing.
function squidPlace(J,at,front,up=_worldUp){
 J.at.copy(at);J.last.copy(at);J.v.set(0,0,0);squidTurn(J,front,up,1e3,1);J.bend[0]=J.bend[1]=0;J.rage=0;
 for(const L of J.limbs){L.want=L.feeler?7*BIG:L.len;L.link=L.want/L.n;looseArm(J,L,STREAM);L.pts.forEach((p,i)=>{p.copy(L.goal[i]);L.raw[i].copy(p);L.vel[i].set(0,0,0)})}
}
function jaegerArrive(){
 const b=jaeger,way=wayIn(),at=boat.pos.clone().addScaledVector(forward(way),84);at.y=max(-36,terrain(at.x,at.z)+4);squidPlace(b.body,at,forward(way));
 Object.assign(b,{spin:random()<.5?-1:1,way:way+PI,asked:false,heard:0,rocked:false,warned:false,brief:false,raid:0,run:null,fade:0,shot:0,first:!game.jaegerSeen});
 jaegerState('omen');sfx('call');shake=max(shake,.016);notify('Something very big is moving, far down',3)
}
const jaegerGone=()=>{const b=jaeger;b.inking=false;if(b.state==='away'||b.state==='sink')return;b.turn=angle(boat.pos,b.body.at)+b.spin*.7;b.run=null;jaegerState('sink')};
function jaegerFree(loss){
 const b=jaeger,was=b.state;b.fish=null;
 if(loss&&['hooked','leap','cut'].includes(was)){game.jaegerLost++;save()}
 if(was!=='leap')jaegerGone()
}
function jaegerBite(){
 const b=jaeger,c=fishery,cm=round(species[JAEGER].cm*(.94+random()*.12)),def=species[JAEGER];
 b.fish={i:-1,pos:b.mouth.clone(),home:b.mouth.clone(),def,cm,kg:weightOf(def,cm),variant:'',rare:false,dir:0,energy:1,pace:3,model:null,depth:-3,legend:false,myth:true,special:true,tilt:0};
 angling.seize(b.fish,game.mode==='Simulation'?1.7:game.mode==='Arcade'?5:3.6);
 jaegerState('strike');burst(c.pos,4.2);shake=max(shake,.09);wet=max(wet,.3);sfx('bite');sfx('shriek',.6);boat.vr+=.6*b.spin;boat.vy+=.7
}
// Decisions, thirty times a second.
function jaegerThink(dt){
 const b=jaeger,J=b.body,c=fishery,at=boat.pos,aboard=player.state!=='foot',gap=dist(b.head,at);
 if(b.state==='away'){
  if(!aboard||race||tourney||beast.state!=='away'||angler.state!=='away'||!game.count&&!free()||depthAt(at)<9)return;
  if(truce())return;b.wait-=dt*(region>3?1.4:1)*(dim()?1.3:1);
  if(b.wait>0||abs(boat.speed)>5||hooked()||['biting','resolved'].includes(act())||under)return;
  if(!mythRoom()){b.wait=6;return}
  return jaegerArrive()
 }
 if(b.state==='hunt'||b.state==='clash')return;
 for(const f of school)if(f!==c.target&&!f.doomed&&dist(f.pos,b.head)<30){f.fin=0;if(f.state!=='escaped')angling.flee(f,b.head,1.4,'the hunter')}
 const raiding=b.state==='raid';
 if(raiding||['omen','pass','circle'].includes(b.state)){
  if(!aboard||race||gap>95||abs(boat.speed)>15||raiding&&depthAt(b.head)<3.4){if(b.raid>0){save();notify('You leave it behind   ·   Hull '+round(hullOf())+'%',5)}b.raid=0;return jaegerGone()}
  if(b.state==='circle'&&depthAt(_nv.copy(b.head).addScaledVector(J.v,1.6))<6)return jaegerGone()
 }
 if(raiding)return jaegerRaid(dt);
 switch(b.state){
 case 'omen':if(b.t>2.6)jaegerState('pass');break;
 case 'pass':
  if(gap<13&&!b.rocked){b.rocked=true;shake=max(shake,.008);sfx('deep')}
  if(b.rocked&&gap>20||b.t>26){
   jaegerState('circle');b.call=8;b.stay=game.jaegerKnocks?115:60+50*random();game.jaegerSeen++;save();
   if(b.first)announce('There is something with arms under the boat',5)
  }break;
 case 'circle':{
  if((b.call-=dt)<0){b.call=9+random()*8;sfx('call',.7)}
  if(angling.inWater()&&c.age>1.6&&!b.asked&&(b.heard+=dt)>3.2){
   b.asked=true;b.heard=0;const short=jaegerGear().filter(v=>!v.have).map(v=>v.name);
   if(manning())notify('It has no use for the crane   ·   Fish for it with your own rod',6);
   else if(short.length)notify('It turns your lure over and lets go   ·   You still need the '+inWords(short),7);
   else if(b.first)notify('One huge eye follows your lure   ·   Not today',5);
   else{const k=jaegerLuck().total;if(random()*100<k){b.shot=0;jaegerState('lunge');sfx('call')}else notify('It touches the lure and draws back   ·   Your luck was '+k+'%',6)}
  }
  if(game.jaegerKnocks&&!b.warned&&b.t>b.stay-14){b.warned=true;notify('Its arms are opening',4);sfx('shriek',.4)}
  if(b.t>b.stay){
   if(!game.jaegerKnocks)return jaegerRun('feel');
   b.raid=60;b.k=0;announce('Jäger is attacking the boat   ·   Ride it out, or tear free at full throttle',6);sfx('shriek');return jaegerNext()
  }break}
 case 'lunge':{
  if(!angling.inWater()){jaegerGone();break}
  const club=min(...J.limbs.slice(8).map(L=>L.pts[33].distanceTo(c.pos)));if(b.shot&&(club<1.3||b.t-b.shot>1.1)||b.t>8)jaegerBite();break}
 case 'strike':case 'hooked':if(c.target!==b.fish)jaegerGone();break;
 // The line was taken in while it was still in the air.
 case 'leap':if(b.rail.done&&(!c.target||c.target!==b.fish)){b.turn=b.yaw+PI;jaegerState('sink')}break;
 case 'cut':if(c.target!==b.fish)jaegerGone();break;
 case 'shown':if(!showcase&&!panel)jaegerGone();break;
 case 'sink':if(b.t>(b.brief?6:10)){jaegerState('away');b.wait=jaegerPause();b.fade=0}break
 }
}
// ---- Attacks. The first is only a touch: one arm feels its way along the rail. Later ones take hold of the boat from below on both sides, or strike it from beside.
const jaegerMoves=['grip','slam','grip','slam','slam'];
function jaegerRun(kind){
 const b=jaeger,spot=kind==='grip'?{x:0,z:.02*boat.len,ox:0,oz:0,s:random()<.5?-1:1}:biteSpot();b.run={kind,phase:'gather',at:0,down:0,blows:0,free:0,...spot};jaegerState('raid');sfx('deep',.8)
}
function jaegerNext(){
 const b=jaeger;if(b.raid>0)return jaegerRun(jaegerMoves[b.k++%jaegerMoves.length]);
 const hit=b.run&&b.run.kind!=='feel';b.run=null;jaegerGone();save();
 notify(hit?'It lets go and sinks away   ·   Hull '+round(hullOf())+'%':b.first?'It slides back into the dark   ·   Read about it in your journal':'It slides back into the dark',6)
}
// Where along the boat each of its arms goes when it hangs under the keel: the side, and the place on the rail.
const gripSpot=(L,r)=>{const b=boat,s=sin(L.phi)>0?1:-1,z=clamp(r.z+cos(L.phi)*min(5,b.len*.42),-.42*b.len,.42*b.len);return {x:s*(b.hold??=holdOf(b)).wide(z),z:clamp(z+s*.42,-.42*b.len,.42*b.len),ox:s,oz:0}};
function jaegerRaid(dt){
 const b=jaeger,J=b.body,r=b.run,o=boat,T=b.t-r.at,next=p=>{r.phase=p;r.at=b.t;r.said=false};if(b.raid>0)b.raid=max(0,b.raid-dt);
 if(r.phase==='gather'){const g=raidHome(r);if(dist(J.at,g)<4.5&&abs(J.at.y-max(g.y,terrain(g.x,g.z)+4))<3||T>11){next('rise');sfx('call',.6)}return}
 if(r.kind==='grip'){
  if(r.phase==='rise'){if(!r.said&&T>.5){r.said=true;sfx('surge',1.2);sfx('shriek',.8);shake=max(shake,.02)}if(T>3.6)next('hold')}
  else if(r.phase==='hold'){
   // One arm after another comes down on the rail.
   while(r.down<8&&T>.15+.24*r.down){const L=J.limbs[[0,5,2,7,4,1,6,3][r.down++]],q=gripSpot(L,r);mythBlow(.34,q.x,q.z,'grab');if(r.down%3===1)hurt(.7,3,q.ox,q.z)}
   // It tries to take her down: three long heaves, each until the sea stands at the deck. She always comes up again.
   const e=smoothstep(T,1.6,3.2)*(1-smoothstep(T,12,13)),w=T*1.32,give=clamp(2.95/o.beam,.6,1.15);dragDown(e*(.5+.5*smoothstep(sin(w-.4),-.2,.7)),dt);o.load=.21*give*sin(w*.5+.4)*e*r.s;o.dip=.07*give*sin(w*.61+.7)*e;o.v.multiplyScalar(exp(-dt*2.4*e));shake=max(shake,.006*e);
   if(floor(w/PI)!==r.beat){r.beat=floor(w/PI);if(e>.4){sfx('creak');sfx('surge',.8);sfx('grip',.6);overRail(sin(w*.5+.4)*r.s>0?1:-1,1);if(!r.told){r.told=true;notify('It is trying to drag you under   ·   Full throttle',4)}}}
   game.hull[o.id]=max(10,hullOf()-.11*dt*e);
   // Full throttle tears the boat out of its arms.
   const gun=helm()&&(o.motor||o.id===1)&&abs(o.throttle)>.55&&T>2.4;r.free=clamp(r.free+dt*(gun?.34:-.2),0,1);if(gun)shake=max(shake,.012);
   if(r.free>=1){b.raid=min(b.raid,9);sfx('grip');sfx('slam',.7);o.v.addScaledVector(forward(o.yaw),2.6);notify('You tear free   ·   Keep going',3);next('slip')}
   else if(T>13){notify('She comes up again   ·   It could not take her under',4);next('slip')}
  }else if(T>3)jaegerNext();return
 }
 if(r.kind==='slam'){
  if(r.phase==='rise'){if(!r.said&&T>.7){r.said=true;sfx('shriek')}if(T>2.7)next('lash')}
  else if(r.phase==='lash'){
   if(!r.hit&&T>.3){r.hit=true;r.blows++;mythBlow(.95,r.ox?r.x:r.s*.3,r.z,'arm');hurt(1.1,3,r.s,r.oz?-o.len*.4:r.z);sfx('grip')}
   if(T>.45&&T<1.1){if(r.oz)o.vp-=4*dt;else o.load=-r.s*.2;o.toss=0}
   if(T>1.9){r.hit=false;if(r.blows<3)next('lash');else next('slip')}
  }else if(T>1.7)jaegerNext();return
 }
 // Only curious.
 if(r.phase==='rise'){if(T>2.4){next('hold');sfx('grip',.7);o.vr-=r.s*.35;shake=max(shake,.01);announce('Something is feeling its way along the rail',5)}}
 else if(r.phase==='hold'){if(T>1&&!r.said){r.said=true;sfx('creak')}o.load=-(r.oz?0:r.s)*.05*smoothstep(T,0,1);if(T>7.5){next('slip');sfx('grip',.8);game.jaegerKnocks++;save()}}
 else if(T>1.8)jaegerNext()
}
// Pulls the whole boat down. k is 1 when the sea stands right at the deck, and no further: she floats, whatever holds on to her.
const _dd=vec();
function dragDown(k,dt){
 const b=boat;
 // In a storm the waves already take part of the way, and different boats ride them differently. What they have taken lately is left out of the pull.
 let mean=0;for(const z of [-.36,-.12,.12,.36]){_dd.set(0,b.deck,z*b.len).applyMatrix4(b.root.matrixWorld);mean+=(_dd.y-wave(_dd.x,_dd.z))/4}b.rough=max((b.rough||0)*exp(-dt*.3),clamp(b.deck-(b.sunk||0)-mean-.1,0,1.2));
 b.sunk=max(b.sunk||0,k*max(0,max(.12,b.deck-.04)+(b.swell||0)+abs(b.roll)*b.beam*.16-b.rough));if(k<.35)return;
 // Water boils up all along both sides.
 const n=dt*150*k*[.35,.6,1,1.25][prefs.water];for(let i=0;i<n||random()<n-i;i++){const s=random()<.5?-1:1,z=(random()-.5)*b.len*.86,q=b.point(s*(b.hold??=holdOf(b)).wide(z)*1.04,z),o=right(b.yaw).multiplyScalar(-s*(.4+1.5*random()));drop(q.x,.05,q.z,o.x,.7+1.9*random()*k,o.z,.005+.013*random()**2)}
 if(random()<dt*2.6*k){const s=random()<.5?-1:1;splash(b.point(s*b.beam*.55,(random()-.5)*b.len*.8),.6,false)}
}
// Water comes in over the side that has been dragged down.
function overRail(s,k){
 const b=boat,n=170*k*[.35,.6,1,1.25][prefs.water],o=right(b.yaw).multiplyScalar(-s),f=forward(b.yaw);for(let i=0;i<n;i++){const z=(random()-.5)*b.len*.7,q=b.point(s*b.beam*(.5+.06*random()),z),v=1+2.6*random();drop(q.x,b.deck*(.6+.5*random()),q.z,o.x*v+f.x*(random()-.5),1.2+2.4*random(),o.z*v+f.z*(random()-.5),.005+.014*random()**2)}
 for(const z of [-.25,0,.25])splash(b.point(s*b.beam*.6,z*b.len),.7,z===0);wet=max(wet,.16*k)
}
// Where a run waits for it to be in place: under the keel, or a little way off the stretch of rail it has picked.
const raidHome=r=>{const b=boat,q=r.kind==='grip'?b.point(0,r.z):b.point(r.x+r.ox*(r.kind==='slam'?13:11),r.z+r.oz*(r.kind==='slam'?13:11));q.y=r.kind==='grip'?-(b.draft+6.8):r.kind==='slam'?-8:-6.4;return q};
// How far in over the rail an arm can lie before it meets the console or the crane.
function railRoom(z){
 const b=boat,w=(b.hold??=holdOf(b)).wide(z);let lim=w*.8;if(b.block)for(const [a,c]of b.block.spans)if(z>a-.35&&z<c+.35)lim=min(lim,w-b.block.w-.16);if(b.crane&&abs(z-CRANE.z)<1.5)lim=min(lim,w-1.15);return max(.2,lim)
}
const deckAt=z=>boat.id!==3&&z<-.42*boat.len?(boat.hold??=holdOf(boat)).top(z)-.12:boat.deck,_ra2=vec();
// An arm up the side of the boat and over the rail at q, a place on the rail with the way out. k is 0 while it stands in the air over it and 1 once it has
// come down, over the gunwale and along the inside of it. At the bow it lies straight in over the foredeck. over means that it comes down from above.
function railArm(J,L,q,k,{tall=1,inn=.42,slide=0,sway=0,run=0,over=false,cross=false}={}){
 const b=boat,H=b.hold??=holdOf(b),M=b.root.matrixWorld,top=H.top(q.z),bow=!!q.oz,s=q.ox||1,go=bow?.8:min(inn,railRoom(q.z+slide)),way=run||(q.z<0?-1:1)*(abs(q.z)<.2*b.len?1:-1);
 // d is measured outward from the rail, a along it.
 const at=(d,y,a)=>{if(bow)return vec(q.x+a,y??deckAt(q.z-q.oz*-d)+.3,q.z+q.oz*d);const z=clamp(q.z+a,-.42*b.len,.44*b.len);return vec(s*(H.wide(z)+d),y??deckAt(z)+.3,z)};
 const air=[at(.5*tall+.1,top+tall,slide+sway*.3),at(.62*tall,top+2.1*tall,slide+sway*.7),at(.2,top+3.2*tall,slide+sway),at(-.4,top+3.8*tall,slide+sway*1.2),at(-1,top+3.6*tall,slide+sway*1.3)],
  down=cross?crossOver(b,q.z+slide,s,at):bow?[at(.02,top+.54,slide*.5),at(-.45,top+.42,slide),at(-.95,null,slide),at(-1.6,null,slide*1.2+.1),at(-2.3,null,slide*1.3+.3)]:[at(.02,top+.54,slide*.7),at(-go*.62,top+.32,slide+.14*way),at(-go,deckAt(q.z)+.46,slide+.55*way),at(-go*.7,top+.32,slide+1.3*way),at(.04,top+.54,slide+1.8*way),at(.62,top*.4,slide+2.1*way),at(.55,-.9,slide+2.2*way),at(-.5,-b.draft-.75,slide+2.1*way)];
 // The part that goes on down swings out wide over the water, and does not cut through the hull on its way.
 const mid=vec((cross?-s:s)*(H.wide(clamp(q.z,-.4*b.len,.4*b.len))+4.2),3,q.z+slide),swing=(v,k)=>v.multiplyScalar(k*k).addScaledVector(mid,2*k*(1-k)).addScaledVector(air[4],(1-k)**2);
 const line=[...(over?[at(3,top+1.5,0),at(1.1,top+.95,0)]:[at(2.1,-2.7,-slide*.2),at(1.1,-.1,0),at(.66,top*.72,slide*.3)]),...air.map((v,i)=>v.lerp(down[min(i,down.length-1)],k)),...down.slice(5).map(v=>swing(v,k))].map(v=>v.applyMatrix4(M));
 // What is left over curls in over the deck while it stands, and closes round the keel once it is down.
 _ra2.set(bow?-1:0,0,bow?0:s);if(k>.6&&bow)_ra2.set(0,1,0);_ra2.transformDirection(M);laidArm(J,L,line,k>.6?bow?{curl:.42*way,round:_ra2,flat:true}:{curl:cross?.16:-.16,round:_ra2}:{curl:.36,round:_ra2})
}
// Right across the boat and down the other side: over the boards, or over the console and the roof where they stand, and on under the keel.
// Not where somebody stands, unless there is a roof to lie on.
const mayCross=z=>{const b=boat,r=b.roof;return abs(player.local.z-z)>1.9||!!r&&z>b.zc+r.z0*b.cs-.3&&z<b.zc+r.z1*b.cs+.3};
function crossOver(b,z,s,at){
 const H=b.hold,Z=clamp(z,-.41*b.len,.41*b.len),far=clamp(Z+s*.5,-.41*b.len,.41*b.len),w=H.wide(Z),v=H.wide(far),r=b.roof,k=b.cs;let y=deckAt(Z)+.48,edge=H.top(far)+.52;
 if(r&&Z>b.zc+r.z0*k-.6&&Z<b.zc+r.z1*k+.6)y=r.y*k+.55;else if(b.block&&b.block.spans.some(([a,c])=>Z>a-.5&&Z<c+.5))y=max(y,2.08);
 return [vec(s*w,H.top(Z)+.54,Z),vec(s*w*.56,y+.1,Z+(far-Z)*.25),vec(0,y+.06,(Z+far)/2),vec(-s*v*.56,y+.1,Z+(far-Z)*.75),vec(-s*v,edge,far),vec(-s*(v+.6),H.top(far)*.4,far),vec(-s*(v+.52),-.7,far),vec(-s*v*.7,-b.draft-.75,far)]
}
// A feeler standing far above the rail, its club nodding over the boat.
function mastArm(J,L,q,high,nod=0){
 const M=boat.root.matrixWorld,at=(d,y,a=0)=>vec(q.x+q.ox*d+(q.oz?a:0),y,q.z+q.oz*d+(q.oz?0:a)).applyMatrix4(M);
 _ra2.set(q.oz?-1:0,0,q.ox).transformDirection(M);laidArm(J,L,[at(.95,-.9),at(.8,.4),at(1.25,high*.42),at(1.35+nod,high*.75,nod*.6),at(.75+nod,high,nod)],{curl:.3,round:_ra2})
}
// ---- Movement and drawing, once a frame.
const _jg=vec(),_jf=vec(),_ju=vec(),_jw=vec(),_jx=vec(),_ji=new T.Matrix4();
// Swim toward a point. The speed comes in strokes, and neither speed nor direction ever jumps. drift is the speed of whatever it keeps up with.
function squidGo(J,g,speed,dt,{stroke=.26,quick=1.9,climb=1.4+.4*speed,drift=null,near=1.2}={}){
 J.beat+=dt*(1+.1*speed);const s=max(0,sin(J.beat))**2,dx=g.x-J.at.x,dz=g.z-J.at.z,d=hypot(dx,dz)||1e-3,v=min(speed*(1-stroke*.42+stroke*1.55*s),d*near)/d;
 J.jet=damp(J.jet,max(0,sin(J.beat+.75))**2*smoothstep(speed,1,6),6,dt);J.wag=damp(J.wag||0,.35+.65*smoothstep(hypot(J.v.x,J.v.z),.6,5),1.2,dt);
 J.v.x=damp(J.v.x,dx*v+(drift?.x||0),quick,dt);J.v.z=damp(J.v.z,dz*v+(drift?.z||0),quick,dt);J.v.y=damp(J.v.y,clamp((g.y-J.at.y)*1.25,-climb,climb),quick*1.2,dt);
 J.at.addScaledVector(J.v,dt);const bed=terrain(J.at.x,J.at.z)+4;J.v.y=max(J.v.y,-1.6*max(0,J.at.y-bed));if(J.at.y<bed)J.at.y=damp(J.at.y,bed,6,dt)
}
// Free swimming. It steers the way a ship does: the way it goes comes round a little at a time, faster and slower, and the body is laid along that way.
function squidSteer(J,g,speed,dt,{most=.52}={}){
 J.beat+=dt*(.8+.08*speed);const dx=g.x-J.at.x,dz=g.z-J.at.z,flat=hypot(J.v.x,J.v.z),way=flat>.3?atan2(J.v.x,-J.v.z):J.way??atan2(-J.f.x,J.f.z),off=wrap(atan2(dx,-dz)-way);
 J.helm=damp(J.helm||0,clamp(off*.9,-most,most),1.5,dt);J.way=way+J.helm*dt;const v=damp(flat,speed*(1+.1*sin(J.beat))*(1-.25*min(1,abs(off))),1.1,dt);
 J.v.x=sin(J.way)*v;J.v.z=-cos(J.way)*v;J.v.y=damp(J.v.y,clamp((g.y-J.at.y)*.45,-.3*speed,.3*speed),1.2,dt);J.jet=damp(J.jet,.5*max(0,sin(J.beat+.75))**2,3,dt);J.wag=damp(J.wag||0,1,1.2,dt);
 J.at.addScaledVector(J.v,dt);const bed=terrain(J.at.x,J.at.z)+4;J.v.y=max(J.v.y,-1.2*max(0,J.at.y-bed));if(J.at.y<bed)J.at.y=damp(J.at.y,bed,2.5,dt)
}
const squidArms=(J,arms,feelers=arms)=>{for(const L of J.limbs)looseArm(J,L,L.feeler?feelers:arms)};
function jaegerSwim(dt){
 const b=jaeger,J=b.body,M=b.model,c=fishery;if(!M)return;inkFade(dt);
 if(b.state==='away'){if(!b.warm)M.root.visible=false;return}
 b.t+=dt;const h=min(dt,.05),o=boat.pos,gap=dist(J.at,o),g=_jg.copy(J.at),f=_jf.copy(J.f),u=_ju.set(0,1,0);let turn=2.1,rage=.05,jaw=.12+.08*sin(now*1.1),held=null;
 for(const L of J.limbs){L.stiff=1;L.want=L.feeler?7*BIG:L.len}
 if(b.state==='omen'||b.state==='pass'){
  if(!b.rocked&&gap>14)b.way=angle(J.at,vec(o.x+boat.v.x*1.4,0,o.z+boat.v.z*1.4));g.addScaledVector(forward(b.way),14);g.y=lerp(-27,-36,smoothstep(gap,26,64));
  squidSteer(J,g,b.state==='omen'?5:8.6,h);f.copy(J.v).negate();squidArms(J,STREAM);b.fade=damp(b.fade,1,.8,h)
 }else if(b.state==='circle'){
  // It goes round the boat so far down that the water swallows everything but one eye. It never stops, and it never shows more until it comes for the boat.
  // Now and then it drifts in closer and lies over on its side, so that the eye looks straight up.
  const R=19+boat.len*.3-4*smoothstep(b.t,b.stay-30,b.stay),k=b.t%34,close=smoothstep(k,11,16)*(1-smoothstep(k,24,29)),a=angle(o,J.at)+b.spin*.62;g.copy(o).addScaledVector(forward(a),lerp(R,R*.62,close));
  g.y=lerp(-31+2*sin(b.t*.31),-25,max(close,smoothstep(b.t,b.stay-16,b.stay)));squidSteer(J,g,lerp(5.4,3.6,close),h);f.copy(J.v).negate();
  _jw.subVectors(o,J.at).setY(0).normalize();u.set(0,1,0).addScaledVector(_jw,-lerp(.35,1.5,close));squidArms(J,TOWED);turn=1.5;rage=.2*smoothstep(b.t,b.stay-20,b.stay);b.fade=damp(b.fade,.42,.8,h)
 }else if(b.state==='sink'){
  g.addScaledVector(forward(b.turn),44);g.y=-40;squidSteer(J,g,8.6,h);if(J.at.y>-9)J.v.y=damp(J.v.y,min(J.v.y,-3.2),1.6,h);f.copy(J.v).negate();squidArms(J,STREAM);b.fade=max(0,b.fade-h*.13)
 }else if(b.state==='lunge'||b.state==='strike'){
  // It faces the lure and shoots both feelers at it.
  const q=c.pos,d=J.at.distanceTo(q);f.subVectors(q,J.at).normalize();if(!b.shot&&(d<31&&J.f.dot(f)>.92||b.t>6.4)){b.shot=b.t||.01;sfx('swish');sfx('ink',.3)}
  g.copy(q).addScaledVector(f,-lerp(24,28,b.shot?1:0));g.y=min(-4.6,q.y-1.5);squidGo(J,g,b.shot?2.4:11,h,{quick:3});turn=4.4;jaw=b.shot?1:.4;rage=.4;
  for(const L of J.limbs)if(L.feeler&&b.shot){L.want=clamp((d+.8)/.9,14,43);L.stiff=b.state==='lunge'?5:3;_jw.copy(q).addScaledVector(J.r,sin(L.phi)*.3);_jx.lerpVectors(J.at,q,.5).addScaledVector(J.u,.5).addScaledVector(J.r,sin(L.phi)*.8);laidArm(J,L,[_jx.clone(),_jw.clone()],{curl:.2})}else looseArm(J,L,L.feeler?{flare:.04,curl:0,wave:.05}:{flare:.42,curl:.2,tip:.5,wave:.2,beat:1.8});b.fade=1
 }else if(b.state==='raid'){({turn,rage,jaw}=raidSwim(b,J,h,g,f,u));b.fade=1}
 else if(b.state==='hunt'||b.state==='clash'){({turn,rage,jaw}=huntSwim(b,J,h,f,u));b.fade=1;if(b.state==='away')return}
 else{const s=krakenSwim(b,J,h,f,u);turn=s.turn;rage=s.rage;jaw=s.jaw;held=s.mouth;b.fade=1}
 squidTurn(J,f,u,turn,h);if(held){_jw.copy(held).addScaledVector(J.f,-JAW);if(h>0)J.v.subVectors(_jw,J.at).divideScalar(h).clampLength(0,24);J.at.copy(_jw)}
 const by=gap<boat.len*.5+48;if(by){_ji.copy(boat.root.matrixWorld).invert();if(b.state!=='shown')squidClear(h,held)}
 followArms(J,h,{carry:b.state==='raid'?.5:.8,clear:by?armClear:null});if(by&&onDeck()&&!manning())elbowRoom(h);
 J.rage=damp(J.rage,rage,1.5,h);J.jaw=damp(J.jaw,jaw,8,h);J.gaze=camera.position;b.mouth.copy(J.at).addScaledVector(J.f,JAW);b.head.copy(J.at);b.yaw=atan2(J.f.x,-J.f.z);if(b.fish)b.fish.dir=b.yaw-PI/2;
 showSquid(b,h)
}
// What it looks like, the white water it makes, and the swell under the boat.
function showSquid(b,h){
 const J=b.body,M=b.model;let top=J.at.y;for(const L of J.limbs)for(let i=3;i<=L.n;i+=4)top=max(top,L.pts[i].y);top=max(top,J.at.y-J.f.y*7*BIG);
 M.root.visible=(top>-7.5||under)&&b.fade>.02;if(!M.root.visible)return;skinJaeger(M,J);squidFoam(h);
 if(dist(J.at,boat.pos)<boat.len+20){const s=1.8*exp(-((dist(J.at,boat.pos)/(boat.len*.5+6))**2)+min(0,J.at.y+1)*.3);boat.swell=damp(boat.swell||0,min(.14,s*.12),2.6,h)}
}
// The three ways it comes at the boat, drawn: hanging under the keel with its arms up both sides, head up beside the rail, or one arm over it.
function raidSwim(b,J,h,g,f,u){
 const r=b.run,o=boat,T=b.t-r.at,p=r.phase,drift=o.v;let turn=3,rage=.55,jaw=.3;g.copy(raidHome(r));
 if(r.kind==='grip'){
  const deep=depthAt(o.pos),lean=clamp((deep-9)/19,.2,.97);if(p==='slip'&&T>1.4)g.y=-19;squidGo(J,g,p==='gather'?9:4,h,{quick:3.2,drift,climb:p==='gather'?4:5});
  // Upright in deep water. Where there is less of it the mantle lies off to one side.
  f.copy(right(o.yaw)).multiplyScalar(-r.s*sqrt(1-lean*lean));f.y=lean;u.copy(forward(o.yaw+PI));turn=2.6;rage=p==='hold'?1:.7;jaw=p==='hold'?.7+.3*sin(T*5):.4;
  for(const L of J.limbs){
   const q=gripSpot(L,r),i=[0,5,2,7,4,1,6,3].indexOf(J.limbs.indexOf(L)),cross=mayCross(q.z);
   if(p==='gather'||p==='slip'&&(L.feeler||T>1.5)){looseArm(J,L,p==='slip'?{...STREAM,flare:.35}:L.feeler?DRIFT:BLOOM);L.stiff=p==='slip'?.8:1}
   else if(p==='slip'){railArm(J,L,q,1-smoothstep(T,.05*i,1+.05*i),{tall:1.7,cross});L.stiff=2.2}
   else if(L.feeler){L.want=lerp(7*BIG,34,smoothstep(p==='rise'?T:9,0,2.8));mastArm(J,L,{...q,z:clamp(r.z+(q.ox>0?.24:-.3)*o.len,-.4*o.len,.4*o.len),x:q.ox*o.hold.wide(clamp(r.z+(q.ox>0?.24:-.3)*o.len,-.4*o.len,.4*o.len))},16.5+.7*sin(now*.8+q.ox),1.1*sin(now*.95+q.ox*2)-(p==='hold'?1.2:0));L.stiff=1.3}
   else if(o.len<8.6&&abs(cos(L.phi))<.6&&q.ox<0){
    // On a small boat there is not room for all of them. The two that are left stand over her on that side.
    const up=p==='rise'?smoothstep(T,.3,2.6):1,w=now*.8+i,at=(d,y,a=0)=>o.point(q.x-d,q.z*2.6+a).setY(lerp(-5,y,up));L.stiff=1.3;laidArm(J,L,[at(3.6,-1),at(4.4,5,.5*sin(w)),at(3.4+.6*sin(w*.7),10.5,1.1*sin(w-.6)),at(.2,13.2+.6*sin(w),1.6*sin(w-1.1))],{curl:.24,round:forward(o.yaw)})
   }else{const down=p==='hold'?smoothstep(T,.02+.24*i,.3+.24*i):0,up=p==='rise'?smoothstep(T,.1*i,1.4+.12*i):1;if(up<.35)looseArm(J,L,{flare:.45,curl:.1,wave:.1});else railArm(J,L,q,down,{sway:.7*sin(now*1.2+i),tall:2.35+.4*sin(i*2.2),cross});L.stiff=down>0?3.2:1.6}
  }
 }else if(r.kind==='slam'){
  // Its head stays down in the dark. What comes up beside the boat are the two feelers, higher than any mast, and they come down across her.
  const up=p==='rise'?smoothstep(T,0,2.1):p==='lash'?1:0;if(p==='slip')g.y=-17;else g.y=lerp(-8,-4,up);squidGo(J,g,p==='gather'?9:3.4,h,{quick:3.4,drift,climb:p==='gather'?4:5.5});
  _jw.set(-r.ox*cos(o.yaw)+r.oz*sin(o.yaw),0,-r.ox*sin(o.yaw)-r.oz*cos(o.yaw));f.copy(_jw);f.y=lerp(.05,.3,up);if(p==='slip')f.y=.5;u.set(0,1,0);turn=3.4;rage=.9;jaw=up*(.5+.5*sin(T*6));
  if(prefs.assist&&onDeck()&&!under&&!hooked()&&p!=='slip'&&now-lastLook>.8&&game.mode!=='Simulation'){look+=wrap(angle(player.pos,J.at)-look)*(1-exp(-h*2.2));pitch=damp(pitch,.24,1.8,h)}
  for(const L of J.limbs){
   if(!L.feeler){looseArm(J,L,p==='slip'?{...STREAM,flare:.3}:{flare:1.05,curl:.25,tip:1.1,wave:.3,beat:2});continue}
   const s=sin(L.phi),q={x:r.x+(r.oz?s*.55:0),z:r.z+(r.oz?0:s*.75),ox:r.ox,oz:r.oz};
   if(p==='gather'||p==='slip'){looseArm(J,L,{flare:1.2,curl:.4,tip:.4,wave:.2});continue}
   L.want=p==='rise'?lerp(7*BIG,35,up):35;
   if(p==='lash'&&T<1.15){L.stiff=5;railArm(J,L,q,1,{inn:1.1,run:s>0?1:-1,over:true})}
   else{L.stiff=1.8;const w=vec(-J.f.x,0,-J.f.z).normalize();laidArm(J,L,[J.at.clone().addScaledVector(w,-2.4).setY(2).addScaledVector(J.r,s*3),J.at.clone().addScaledVector(w,1.4).setY(9.5).addScaledVector(J.r,s*5),J.at.clone().addScaledVector(w,-1.8).setY(15.5).addScaledVector(J.r,s*4.4)],{curl:.22,round:_jx.copy(J.r).multiplyScalar(-1).clone()})}
  }
 }else{
  const up=p==='rise'?smoothstep(T,0,1.8):p==='hold'?1:0;g.y=p==='slip'?-13:lerp(-6.4,-4.7,up);squidGo(J,g,p==='gather'?6:2,h,{quick:2.6,drift});rage=.12;jaw=.1;
  _jw.set(-r.ox*cos(o.yaw)+r.oz*sin(o.yaw),0,-r.ox*sin(o.yaw)-r.oz*cos(o.yaw));f.copy(_jw).addScaledVector(right(atan2(_jw.x,-_jw.z)),.35);f.y=.1;turn=2;
  if(prefs.assist&&onDeck()&&!under&&!hooked()&&p!=='slip'&&now-lastLook>.8&&game.mode!=='Simulation'){look+=wrap(angle(player.pos,o.point(r.x+r.ox,r.z+r.oz))-look)*(1-exp(-h*1.6));pitch=damp(pitch,-.32,1.4,h)}
  J.limbs.forEach((L,i)=>{
   if(i>0||p==='gather'||p==='slip'&&T>.9){looseArm(J,L,L.feeler?{flare:1.5,curl:.5,tip:.4,wave:.2}:{...DRIFT,flare:.8});return}
   const k=p==='rise'?smoothstep(T,1.3,2.4):1;L.stiff=p==='rise'?1.3:1.1;railArm(J,L,r,p==='slip'?1-smoothstep(T,0,.7):k,{tall:1.6,inn:1.1,slide:p==='hold'?.7*sin(T*.85):0,sway:.2*sin(now*2),run:r.z<0?1:-1})
  })
 }
 return {turn,rage,jaw}
}
// Its body against the hull: a row of balls from the head to the tip of the mantle. Neither ever gets into the other, and the boat feels the push.
const squidBalls=[[.55,.72],[-.15,.98],[-1.3,1.12],[-2.8,1.24],[-4.4,1.14],[-5.9,.84],[-7.2,.42]].map(([x,r])=>[-.62-x,r*BIG]);
function squidClear(dt,held){
 const b=boat,J=jaeger.body;b.hold??=holdOf(b);let moved=0,shoved=false;
 for(let pass=0;pass<2;pass++)for(const [s,r]of squidBalls){
  spineAt(J,s,_jw).applyMatrix4(_ji);const g=hullGap(b,_jw)-r;if(g>=0||_jw.y-r>b.hold.top(_jw.z))continue;
  if(!pass&&dt>0){const cy=cos(b.yaw),sy=sin(b.yaw);_wn.copy(_on).negate();const come=J.v.x*(_wn.x*cy-_wn.z*sy)+J.v.z*(_wn.x*sy+_wn.z*cy)+J.v.y*_wn.y,dv=min(4,come-hullSpeed(b,_jw.x-_on.x*r,_jw.z-_on.z*r,_wn));if(dv>0){shoved=true;pushHull(b,_jw.x-_on.x*r,_jw.z-_on.z*r,_wn,dv*giveOf(b)*min(1,r))}if(dv>2.2&&!(jaeger.sore>now)){jaeger.sore=now+1.2;sfx('thud',.6);shake=max(shake,.018)}}
  // Pushed out quickly, but not all at once.
  const by=min(-g,.02+dt*4.5);_wn.copy(_on).transformDirection(b.root.matrixWorld).multiplyScalar(by);J.at.add(_wn);if(held)held.add(_wn);moved+=by
 }
 // However long it leans on the hull, the boat is only tipped so fast.
 if(shoved){b.vr=clamp(b.vr,-1.7,1.7);b.vp=clamp(b.vp,-.9,.9);b.vy=min(b.vy,2)}return moved
}
// The same for one point of an arm. Over the rail it lies on the boards and against the console, it goes round the edge of the roof, and anywhere else it
// slides along the planking.
function armClear(p,r,dt){
 const b=boat,H=b.hold??=holdOf(b),c=_fo.copy(p).applyMatrix4(_ji);
 // Never through whoever stands there: round them, or over their head.
 if(player.state!=='foot'){const q=player.local,low=b.deck,eye=low+(helm()?b.eye-q.y:1.7),y=clamp(c.y,low,eye),dx=c.x-q.x,dz=c.z-q.z,dy=c.y-y,d=hypot(dx,dy,dz),need=r*1.12+.5;if(d<need){const k=min(need-d,.08+dt*24),f=max(d,.05);c.x+=dx/f*k;c.z+=dz/f*k;c.y+=(dy/f+.35)*k;p.copy(_jx.copy(c).applyMatrix4(b.root.matrixWorld))}}
 if(c.y<-2.4||abs(c.z)>b.len*.5+1||abs(c.x)>b.beam*.5+1||c.y-r>H.top(c.z)+.02&&!b.block)return;const w=H.wide(c.z),bow=abs(c.z)>b.len*.5-.25,q=b.roof,k=b.cs;_jx.copy(c);
 if(q&&abs(c.y-q.y*k)<.1+r&&c.z>b.zc+q.z0*k-r&&c.z<b.zc+q.z1*k+r&&abs(c.x)<q.w*k+r)c.x=(c.x<0?-1:1)*(q.w*k+r);else
 if(!bow&&abs(c.x)<w-.04&&c.y>deckAt(c.z)-.3){
  c.y=max(c.y,deckAt(c.z)+r*.72);if(b.block&&c.y<(b.roof?b.roof.y*b.cs:1.6))for(const [z0,z1]of b.block.spans)if(c.z>z0-r&&c.z<z1+r&&abs(c.x)<b.block.w+r)c.x=(c.x<0?-1:1)*(b.block.w+r)
 }else{if(c.y-r>H.top(c.z))return;const g=hullGap(b,c);if(g>=r)return;c.addScaledVector(_on,r-g)}
 const d=c.distanceTo(_jx),most=.05+dt*20;if(d>most)c.sub(_jx).multiplyScalar(most/d).add(_jx);p.copy(c.applyMatrix4(b.root.matrixWorld))
}
// An arm on deck pushes whoever stands there aside.
function elbowRoom(dt){
 const q=player.local,low=boat.deck-.2,wide=.75;let x=0,z=0,near=wide;
 for(const L of jaeger.body.limbs)for(let j=5;j<=L.n;j++){const c=_jx.copy(L.pts[j]).applyMatrix4(_ji);if(c.y<low||c.y>low+1.7)continue;const dx=q.x-c.x,dz=q.z-c.z,d=hypot(dx,dz);if(d<near){near=d;x=dx;z=dz}}
 if(near<wide){const d=max(near,.02),k=(wide-near)*min(1,dt*9);q.x+=(near<.02?-Math.sign(q.x||1):x/d)*k;q.z+=z/d*k}
}
// ---- White water. Wherever part of it breaks the surface there is a splash as big and as fast as that part, and whatever is in the air drips.
const squidMarks=[];
function squidFoam(dt){
 if(dt<=0)return;const b=jaeger,J=b.body,S=squidMarks,q=[.3,.6,1,1.3][prefs.water];let n=0,big=0;
 const mark=(p,r,part)=>{
  const m=S[n]??=({y:p.y,x:p.x,z:p.z,rest:0});n++;const sea=wave(p.x,p.z),y=p.y-sea,vy=clamp((p.y-m.y)/dt,-16,16),vx=clamp((p.x-m.x)/dt,-14,14),vz=clamp((p.z-m.z)/dt,-14,14),was=m.y-sea,v=hypot(vx,vy,vz);m.x=p.x;m.y=p.y;m.z=p.z;m.rest-=dt;
  if(y*was<=0&&v>1.3&&m.rest<=0&&!(jumped>0)){m.rest=part?.9:.4;if(part&&r>.5&&v>3&&big<2){big++;burst(p,min(5.6,.8+r*2.1*min(1.5,v/6)),{vx:vx*.3,vz:vz*.3,crown:v>5,quiet:big>1})}else fling(p,r,vx,vy,vz,v)}
  else if(abs(y)<r*1.2&&hypot(vx,vz)>1&&random()<dt*(3+9*r))wake.push([p.x+(random()-.5)*r,p.z+(random()-.5)*r,now,-vx/(v||1),-vz/(v||1),.5,min(1.1,.16+r*.6)]);
  if(y>r*.5&&random()<dt*(16+70*r)*q){const a=random()*TAU;drop(p.x+cos(a)*r*.7,p.y-r*.7,p.z+sin(a)*r*.7,vx*.5+(random()-.5)*.8,min(1.5,vy*.4),vz*.5+(random()-.5)*.8,.005+.011*random())}
 };
 const jumped=dist(J.at,b.was)-20;b.was.copy(J.at);
 for(let i=0;i<7;i++){const s=i*1.22;mark(spineAt(J,i?s:-.62,_jw),BIG*(i?girthOf(s/SQUID.mantle):.9),true)}
 for(const L of J.limbs)for(let j=L.feeler?6:4;j<=L.n;j+=L.feeler?6:3)mark(L.pts[j],limbGirth(j/L.n,L.feeler),false)
}
function fling(p,r,vx,vy,vz,v){
 const k=[.35,.6,1,1.25][prefs.water]*min(1.6,.3+r*3)*min(1.5,v/5);rippleEvents.unshift([p.x,p.z,now,min(1.2,.3+r*2)]);if(rippleEvents.length>10)rippleEvents.pop();
 for(let i=0;i<60*k;i++){const a=random()*TAU,o=random()*(1+r*3);drop(p.x+cos(a)*r,.05,p.z+sin(a)*r,vx*.3*random()+cos(a)*o,(1+3.2*random())*min(1.5,.5+v*.12),vz*.3*random()+sin(a)*o,.005+.014*random()**2)}
 sfx('splash',min(.7,.12+r))
}
// ---- Ink: a black cloud in the water, and black runs on the lens.
let blot=0;
function inkFade(dt){const b=jaeger;blot=max(0,blot-dt*.17);if(!b.inking)b.ink=max(0,b.ink-dt*.07);if(b.inking){b.inkWide=min(34,b.inkWide+dt*4.5);if(b.fish)b.inkAt.lerp(_jx.copy(boat.pos).lerp(fishery.pos,.55),1-exp(-dt*.9))}else b.inkWide=min(34,b.inkWide+dt*(b.ink>0?1.2:0));const u=water.uniforms;u.uInk.value.set(b.inkAt.x,b.inkAt.z,b.inkWide,b.ink);u.uBlot.value=blot}
function squirt(p,k=1){const b=jaeger;if(b.ink<.05){b.inkAt.copy(p);b.inkWide=4}b.ink=max(b.ink,k);sfx('ink',.5+.5*k);for(let i=0;i<90*k;i++){const a=random()*TAU,r=random()*1.6;drop(p.x+cos(a)*r,.05,p.z+sin(a)*r,cos(a)*1.5,.8+2*random(),sin(a)*1.5,.006+.012*random())}}
// The parts of it that the sonar hears.
const jaegerEchoes=()=>{const J=jaeger.body,at=(p,i)=>({i,pos:p,cm:260,legend:true});return [at(J.at,2),at(spineAt(J,2.8,vec()),9),at(spineAt(J,5.8,vec()),16),at(J.limbs[2].pts[13],23),at(J.limbs[5].pts[13],30)]};
// Its shape as seen through the water: mantle and head first, then every arm as a line of its own.
function squidShade(){
 const J=jaeger.body,hunting=['omen','pass','circle'].includes(jaeger.state);let i=0;const put=(p,r)=>deep[i++].set(p.x,p.z,r<0?r:max(.02,r*(1-smoothstep(p.y,.3,1.6))),max(.05,-p.y)),at=s=>spineAt(J,s,_nv);
 put(at(7.4),.05);put(at(5.2),.78*BIG);put(at(2.4),1.2*BIG);put(at(0),BIG);put(at(-1.2),.75*BIG);
 for(const L of J.limbs){const e=round(L.n*.72);put(L.pts[0],-(L.feeler?.5:.8));put(L.pts[e],L.feeler?.3:.28)}
 // The eye that is turned to whoever is watching. It opens slowly, and now and then it closes.
 {const b=jaeger,side=_jw.subVectors(camera.position,J.at).dot(J.r)>0?1:-1,e=_nv.copy(J.at).addScaledVector(J.f,.03*BIG).addScaledVector(J.u,.1*BIG).addScaledVector(J.r,side*1.02*BIG),far={omen:0,pass:.5,circle:1,lunge:.9,sink:.7}[b.state]??.55,t=now*.23%1,blink=smoothstep(abs(t-.5),.012,.035);b.lid=damp(b.lid||0,far>0?blink:0,9,1/60);
  if(e.y<-.3)setGlow(0,e,far*(hunting?.85+.75*night:.45+.95*night)*min(1,b.fade*2.4),[1.5,.52,.07],(hunting?.74:.4)*BIG,.05+.9*b.lid)}
 // Until it comes for the boat there is no body to be seen, not even as a shadow. Only the eye is there, and it is looking up.
 if(hunting){deepCount=0;lurk.w=0;return}
 deepCount=i;const m=at(1);lurk.set(m.x,m.z,44,jaeger.fade);water.uniforms.uGlimmer.value.set(1,max(0,-m.y));water.uniforms.uEmber.value=1
}
// Drawn once behind the loading screen, so that nothing is left to compile when it first shows itself.
function jaegerWarm(){
 const b=jaeger,M=b.model;if(!M||b.state!=='away')return;
 if(!curtain){if(b.warm){b.warm=false;M.root.visible=false}return}
 b.warm=true;const d=camera.getWorldDirection(vec()),s=vec(-d.z,0,d.x).normalize();squidPlace(b.body,camera.position.clone().addScaledVector(d,42),s);M.root.visible=true;skinJaeger(M,b.body)
}
