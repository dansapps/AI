// Fishing with the crane. Look at its base and climb into the seat; from there the same two buttons, the wheel and the same rules work a boom instead of a rod.
// It carries one of two rigs: a hook with a whole bonito, for one big fish, or a basket full of bait, for many small ones.
// The rules are in sim/angling.js (rig.crane, rig.basket). This file is the seat, the rigs, the movements and the haul.
const rigger={on:false,kind:'hook',sat:0,swap:null,basket:null,bait:null,hold:0,lid:0,sway:0,screenAt:0,dip:0};
const manning=()=>rigger.on&&!!boat?.crane&&player.state==='deck',netting=()=>manning()&&rigger.kind==='basket';
// The seat hangs on the port side of the turret and turns with it. x, height of the eye above the deck, z.
const SEAT={x:-1.04,eye:3.1,z:.2},PARK={x:1.12,z:4.72};
const craneFoot=()=>boat.point(0,CRANE.z),craneHeading=()=>boat.yaw+(boat.crane?.slew||0);
function craneSeat(){const s=boat.crane.slew,c=cos(s),d=sin(s);return {x:SEAT.x*c-SEAT.z*d,z:CRANE.z+SEAT.x*d+SEAT.z*c}}
// What the simulation takes for the angler: the foot of the crane, or while the bait is being thrown, a point behind the tip of the boom.
const _op={};
function operator(){
 const h=craneHeading(),f=craneFoot(),throwAt=['aiming','airborne'].includes(fishery.state)&&rigger.kind==='hook'?7.5:0;
 _op.x=f.x+sin(h)*throwAt;_op.z=f.z-cos(h)*throwAt;_op.y=boat.pos.y+boat.deck+(throwAt?5.6:2);_op.look=h;_op.pitch=clamp(pitch+.2,-.3,.4);return _op
}
// True while the middle of the view is on the foot of the crane, from close by.
function atCrane(){
 const b=boat;if(!b?.crane||!onDeck()||manning()||tool>1||!idle()||photo||under)return false;
 const l=b.local(camera.position),dx=-l.x,dz=CRANE.z-l.z,d=hypot(dx,dz),a=look-b.yaw,f=sin(a)*dx-cos(a)*dz,off=abs(cos(a)*dx+sin(a)*dz);if(d>3.4||f<.2||off>.72)return false;
 const y=camera.position.y-b.pos.y-b.deck+Math.tan(pitch)*f;return y>-.35&&y<2.5
}
function manCrane(){
 const r=rigger;if(!boat.crane||!onDeck()||!idle())return;
 notify('',0);tool=1;sonarOn=photo=false;r.on=true;r.sat=0;look=craneHeading()+0;pitch=-.24;player.v.setScalar(0);fitTackle();sfx('step');sfx('switch');
 notify(r.kind==='hook'?'Heavy hook   ·   One big fish at a time':'Basket   ·   Small fish by the dozen',3)
}
function leaveCrane(){
 const r=rigger;if(!r.on)return;if(!idle())return notify('Bring the line in first   ·   R');if(r.swap)return;
 r.on=false;tool=0;player.eye=1.68;player.local.set(-1.05,boat.deck,CRANE.z-1.15);look=boat.yaw;pitch=-.16;camSnap=true;fitTackle();sfx('step')
}
// A new boat, or the marina: everything back where it belongs.
function strikeRigs(){Object.assign(rigger,{on:false,kind:'hook',sat:0,swap:null,lid:0,basket:null,bait:null})}

// ---- The two rigs
let netMap=null;
function basketModel(){
 const {steel,wire}=craneFinish(),p=group(null),B=group(p),R=.8,H=.92,top=-.95,ring=(y,r,t,m)=>{const o=hoop(B,m,0,y,0,r,t);o.rotation.x=PI/2;return o};
 netMap??=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.clearRect(0,0,128,128);x.strokeStyle='#8c9a7c';x.lineWidth=4.6;for(let i=-1;i<3;i++){x.beginPath();x.moveTo(i*64,0);x.lineTo(i*64+128,128);x.moveTo(i*64+128,0);x.lineTo(i*64,128);x.stroke()}const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;t.keep=true;return t})();
 const net=(u,v)=>{const t=netMap.clone();t.repeat.set(u,v);t.needsUpdate=true;return std(0xffffff,.9,0,{map:t,alphaTest:.45,side:T.DoubleSide})};
 // Frame: three hoops, ribs, a ring on four slings, floats round the rim.
 ring(top,R,.028,orange);ring(top-H*.5,R*.99,.016,steel);ring(top-H,R*.93,.026,steel);ring(top-H,R*.45,.014,steel);
 for(let i=0;i<10;i++){const a=i*TAU/10+.3;rod(B,steel,[cos(a)*R,top,sin(a)*R],[cos(a)*R*.93,top-H,sin(a)*R*.93],.013,.013,8);if(i%2)rod(B,steel,[cos(a)*R*.93,top-H,sin(a)*R*.93],[cos(a)*R*.45,top-H,sin(a)*R*.45],.011,.011,6);const f=cushion(B,orange,cos(a+.314)*R*1.03,top-.02,sin(a+.314)*R*1.03,.13,.11,.13);f.rotation.y=-a}
 for(let i=0;i<4;i++){const a=i*PI/2+PI/4;rod(B,wire,[cos(a)*R,top+.02,sin(a)*R],[cos(a)*.05,-.1,sin(a)*.05],.012,.012,8);cyl(B,chrome,cos(a)*R*.96,top+.05,sin(a)*R*.96,.026,.09)}
 hoop(B,steel,0,-.04,0,.075,.022);
 // The bait sack hangs in the middle, with a light above it to draw them in.
 const sack=limbTube(p,std(0x8a7350,.95),[[0,top-.12,0],[0,top-.24,0],[0,top-.42,0],[0,top-.52,0]],[.03,.11,.12,.05],16,14);rod(B,wire,[0,top+.0,0],[0,top-.14,0],.007);rod(B,wire,[-R,top,0],[R,top,0],.009);
 batch(B);
 const side=mesh(p,new T.CylinderGeometry(R,R*.93,H,40,1,true),net(26,5),0,top-H/2,0,true),floor=mesh(p,new T.CircleGeometry(R*.93,40).rotateX(-PI/2),net(5,5),0,top-H,0,true);side.material.map.repeat.set(13,2.6);
 const lamp=ball(p,flat(0xd9fff0),0,top-.07,0,.035);lamp.castShadow=false;
 // Two halves of a lid, hinged on opposite sides of the rim.
 const lids=[-1,1].map(s=>{const g=group(p,0,top+.03,s*R),n=20,P=[],I=[],U=[];for(let i=0;i<=n;i++){const a=PI*i/n,x=cos(a)*R,z=-s*R+s*sin(a)*R*0;P.push(x,0,-s*R,x,0,-s*R+s*sin(a)*R);U.push(x*3.2,0,x*3.2,sin(a)*R*3.2);if(i<n){const k=i*2;I.push(k,k+1,k+2,k+1,k+3,k+2)}}
  const m=mesh(g,geometry(P,I,U),net(1,1)),rim=pipe(g,steel,Array.from({length:15},(_,i)=>{const a=PI*i/14;return [cos(a)*R,0,-s*R+s*sin(a)*R]}),.012,false,28);rod(g,steel,[-R,0,-s*R],[R,0,-s*R],.012,.012,8);return {g,s}});
 return {p,lids,lamp,sack,R,H,top}
}
function baitModel(){
 const {steel,wire}=craneFinish(),p=group(null),g=group(p);
 limbTube(g,steel,[[0,.14,0],[0,.02,0],[0,-.12,0],[.035,-.21,0],[.11,-.22,0],[.15,-.15,0],[.15,-.08,0]],[.008,.011,.013,.014,.013,.01,.002],12,34);rod(g,steel,[.15,-.09,0],[.115,-.13,0],.004,.007,6);hoop(g,steel,0,.16,0,.024,.007);cyl(g,wire,0,.21,0,.012,.06);
 batch(g);const m=fishModel(species.find(s=>s.name==='Coho Salmon'));m.scale.setScalar(.5);m.rotation.set(0,0,PI/2);m.position.set(-.01,-.25,0);p.add(m);p.scale.setScalar(1.55);return {p,fish:m}
}
// Q: the crane swings round to the after deck, sets one rig down and picks the other up.
function swapRig(){
 const r=rigger;if(!manning()||!idle()||r.swap)return;r.swap={to:r.kind==='hook'?'basket':'hook',t:0,done:false,look,pitch,from:boat.crane.slew};sfx('winch',.5);notify(r.swap.to==='basket'?'Picking up the basket':'Setting the basket down',2)
}
const SWAP=3.4;
function tendSwap(dt){
 const r=rigger,s=r.swap;if(!s)return;s.t+=dt;
 if(!s.done&&s.t>SWAP*.5){s.done=true;r.kind=s.to;fitTackle();sfx('clank',.8);shake=max(shake,.008)}
 // The seat looks where the boom points, down at the deck and back again.
 const h=craneHeading(),k=smoothstep(s.t,0,.7)*(1-smoothstep(s.t,SWAP-.8,SWAP));look+=wrap(lerp(s.look,h+wrap(0),k)-look)*min(1,dt*9);if(k>0){look+=wrap(h-look)*min(1,dt*6*k)}pitch=damp(pitch,lerp(s.pitch,-.62,k),6,dt);
 if(s.t>=SWAP){r.swap=null;notify(r.kind==='basket'?'Basket on   ·   Hold LMB to swing it out':'Heavy hook on   ·   Hold LMB to swing back and cast',3)}
}
// Where the boom should be, for poseCrane: either a point to reach with the hook (aim, high) or angles (a, j, drop).
function boomPose(k){
 const r=rigger,c=fishery,b=boat,what=act(),heading=wrap(look-b.yaw),foot=craneFoot(),out=(h,R,y)=>vec(foot.x+sin(b.yaw+h)*R,y,foot.z-cos(b.yaw+h)*R);
 if(r.swap){
  // Down over the parking place and up again.
  const s=r.swap,u=s.t/SWAP,low=smoothstep(u,.22,.44)*(1-smoothstep(u,.56,.78)),there=smoothstep(u,0,.12)*(1-smoothstep(u,.86,1)),q=b.point(PARK.x,PARK.z);q.y=b.pos.y+b.deck+lerp(4.6,1.98,low);
  return there>.05?{aim:q,high:b.pos.y+b.deck+5.4,grip:true,quick:2.2}:{slew:heading,a:1,j:-.3,drop:1.1,quick:1.5}
 }
 if(r.kind==='basket'){
  if(what==='idle'||what==='aiming'||what==='resolved'){r.hold=heading;const R=what==='aiming'?angling.castRange(c.power):5.2;return {aim:out(k.slew+wrap(heading-k.slew)*0,R,b.pos.y+3.35+.05*sin(now*.9)),slew:heading,high:b.pos.y+b.deck+(what==='aiming'?5.1:5.4),hang:true,quick:what==='aiming'?2.6:1.25}}
  return {aim:vec(c.pos.x,c.pos.y+.95,c.pos.z),slew:r.hold,high:b.pos.y+b.deck+5-.5*c.line_tension,grip:true,quick:2}
 }
 if(what==='idle'||what==='resolved')return {slew:heading,a:1+.012*sin(now*.7),j:-.3,drop:.9,quick:1.25};
 if(what==='aiming'){const p=smoothstep(c.power,0,1);return {slew:heading,a:1+.5*p,j:-.3+1.95*p,drop:.9-.35*p,quick:2.4}}
 if(what==='airborne'){const t=c.release_in>0?0:c.flight;return t<.5?{slew:heading,a:.6,j:.06,drop:.5,quick:8}:{slew:heading,a:.74,j:-.12,drop:.5,quick:2}}
 const to=wrap(angle(foot,c.pos)-b.yaw),tug=what==='fighting'?c.line_tension:what==='biting'?c.bite?.stage==='commit'?.4:.12*exp(-(now-(c.view.touch?.at||0))*6):.03,jerk=what==='fighting'?.012*sin(now*23)*tug+(c.move?.name==='shake'?.022*sin(now*39):0):0;
 return {slew:to,a:.8+.4*c.rod_lift-.13*tug+jerk,j:-.1+.2*c.rod_lift-.2*tug+jerk*1.5,drop:.5,quick:1.7}
}
// Rigs, levers, screen and hands, once a frame after the crane itself has moved.
const _rk=vec(),_rw2=vec(),_rq=new T.Quaternion();
function poseRigger(dt){
 const r=rigger,b=boat,k=b?.crane;if(!k)return;const c=fishery,here=manning(),show=showcase?.userData.haul?showcase.userData:null;
 r.sat=here?min(1,r.sat+dt*1.6):0;
 if(!r.basket||r.basket.owner!==b){r.basket=basketModel();r.basket.owner=b;r.bait=baitModel();b.root.add(r.basket.p,r.bait.p)}
 const B=r.basket,hung=r.kind==='basket',p=B.p,out=hung&&here&&!['idle','aiming','resolved'].includes(act());
 // On the hook, or parked on the after deck.
 if(hung){p.position.copy(k.hook.position);p.position.y-=.02;p.rotation.set(clamp(k.sway.z*.12,-.3,.3),show?-(show.to-b.yaw)+PI/2+catchAngle:-k.slew,clamp(-k.sway.x*.12,-.3,.3))}
 else{p.position.set(PARK.x,b.deck+1.9,PARK.z);p.rotation.set(0,.4,0)}
 const shut=show?.12:c.stage&&angling.rig?.basket?1:out?c.lid||0:hung?0:1;r.lid=damp(r.lid,shut,shut>r.lid?26:7,dt);for(const {g,s}of B.lids)g.rotation.x=s*(1-r.lid)*1.95;
 B.sack.visible=!show;B.sack.scale.set(.45+.55*(out?c.bait:1),1,.45+.55*(out?c.bait:1));
 B.lamp.material.color.setScalar(hung&&here?.7+.3*sin(now*3):.12);
 // The bait hangs from the block until it is thrown.
 const q=r.bait.p,what=act();q.visible=here&&!hung&&!hooked()&&!c.stage&&what!=='resolved'&&!r.swap;
 if(q.visible){
  if(['idle','aiming'].includes(what)||throwing()){q.position.copy(k.hook.position);q.position.y-=.42;q.rotation.set(clamp(k.sway.z*.3,-.5,.5),-k.slew,clamp(-k.sway.x*.3,-.5,.5));b.root.localToWorld(_rk.copy(q.position));c.view.bait=(c.view.bait||vec()).copy(_rk)}
  else{_rk.copy(c.pos);if(what==='airborne'&&c.view.bait)_rk.lerpVectors(c.view.bait,c.pos,smoothstep(c.flight,0,.28));q.position.copy(b.root.worldToLocal(_rk));q.rotation.set(0,now*.4,what==='airborne'?1.1+c.flight*5:1.2+.08*sin(now*1.3))}
 }
 if(!k.levers)return;
 // Left lever slews, right lever works the winch.
 const turning=clamp(wrap(look-b.yaw-k.slew)*2,-1,1),wind=(reeling()?-1:0)+(angling.input.rod?.5:0)+(what==='aiming'?.8:0);r.sway=damp(r.sway,here?turning:0,8,dt);r.dip=damp(r.dip,here?wind:0,10,dt);
 k.levers[0].rotation.set(0,0,-r.sway*.32);k.levers[1].rotation.set(-r.dip*.34,0,0);
 if(here&&now-r.screenAt>.12&&!curtain){r.screenAt=now;drawLoad(k.screen)}
}
// The little screen between the levers: load, how deep, how much line, how many fish.
function drawLoad(o){
 const c=o.userData.ctx,W=512,H=c.canvas.height,f=fishery,net=rigger.kind==='basket',busy=hooked()||!!f.stage,t=clamp(busy?f.line_tension:0,0,1.2),wet=!['idle','aiming','airborne','resolved'].includes(act());
 c.fillStyle='#061012';c.fillRect(0,0,W,H);c.fillStyle='#8fb3ab';c.font='600 34px monospace';c.textAlign='left';c.textBaseline='middle';c.fillText(net?'BASKET':'HOOK',22,34);c.textAlign='right';c.fillText('30 T',W-22,34);
 for(let i=0;i<20;i++){const on=i/20<t;c.fillStyle=on?i>16?'#ff5a3c':i>13?'#ffb74a':'#79e0c4':'#16282a';c.fillRect(22+i*23.6,62,18,44)}
 c.fillStyle='#f3efdc';c.font='700 66px monospace';c.textAlign='left';c.fillText(net?(f.inside?.length||0)+'':wet?f.line_out.toFixed(0):'--',22,H-56);c.textAlign='right';c.fillText(wet?max(0,-f.pos.y).toFixed(1):'--',W-22,H-56);c.fillStyle='#6d908a';c.font='600 26px monospace';c.textAlign='left';c.fillText(net?'FISH INSIDE':'METRES OUT',22,H-16);c.textAlign='right';c.fillText('METRES DEEP',W-22,H-16);
 o.material.map.needsUpdate=true
}
// Two gloved hands on the levers. True if they have been placed.
function handsOnLevers(b){
 const k=b.crane;if(!manning()||rigger.sat<.55||!k.levers||showcase||under||photo)return false;
 b.root.updateMatrixWorld(true);const s=craneSeat(),eye=_rk.set(s.x,b.deck+player.eye,s.z),turn=_rq.setFromAxisAngle(_cu,-k.slew);
 k.levers.forEach((o,i)=>{
  const h=b.grips[i],side=i?1:-1,grip=barGrip(19,{tilt:20,thumb:'over'}),f=vec(0,1,0),n=vec(-side*.55,-.1,-.83).normalize();
  seatBar(h,grip,b.root.worldToLocal(o.localToWorld(vec(0,.155,0))),f.applyQuaternion(o.quaternion).applyQuaternion(turn),n.applyQuaternion(turn));if(h.pose!==grip.pose)poseHand(h,grip.pose);
  aimArm(h,_rw2.set(side*.3,-.62,.12).applyQuaternion(turn).add(eye).sub(h.g.position).applyQuaternion(h.g.quaternion.clone().invert()))
 });return true
}

// ---- Fish that come for it. Both are called by the simulation when nothing has noticed the bait by itself.
// Fish that nobody is watching are moved up to take part.
function understudies(n,at){return school.map((f,i)=>i).filter(i=>{const f=school[i];return f!==fishery.target&&!f.doomed&&!f.penned&&!f.legend&&f.state==='patrol'&&!(f.model?.visible)}).sort((a,b)=>dist(school[b].pos,at)-dist(school[a].pos,at)).slice(0,n)}
function castIn(i,def,cm,at,near,far,deep){
 for(let t=0;t<30;t++){
  const a=random()*TAU,r=lerp(near,far,random())+t*.2,q={x:at.x+cos(a)*r,z:at.z+sin(a)*r},h=depthAt(q);if(h<deep||collision(q,1)||overBoat(q,1.5))continue;
  school[i].model?.removeFromParent();const f=school[i]=spawnFish(i);Object.assign(f,{def,cm:round(cm),kg:weightOf(def,cm),variant:'',rare:false,big:def.tier===3,model:null,spook:0,hunger:1.25});f.pos.set(q.x,-clamp(-at.y+(random()-.5)*2,.8,h-.6),q.z);f.dir=atan2(at.z-q.z,at.x-q.x);return f
 }
}
function sendShoal(at,how){
 const most=FISHING.crane.basket.most_cm,list=species.filter(s=>s.tier<3&&s.regions.includes(''+region)&&s.cm*.75<most),pick=()=>{for(let t=0;t<20;t++){const s=list[floor(random()*list.length)];if(random()<[1,.45,.12][s.tier])return s}return list[0]};if(!list.length)return;
 const a=pick(),b=random()<.45?pick():a,n=round(lerp(...how.size,random())),r=random()*TAU;
 for(const i of understudies(n,at)){const d=random()<.7?a:b,f=castIn(i,d,min(most*(.78+.2*random()),d.cm*(.72+.5*random())),at,...how.range,1.6);if(f)f.look_time=0}
}
// One big one: a giant of these waters, or an ordinary fish of record size.
function sendGiant(at,call){
 const here=species.filter(s=>s.regions.includes(''+region)&&!named(s)&&s.tier<4),giants=here.filter(s=>s.tier===3),others=here.filter(s=>s.tier<3&&s.cm*call.trophy[1]>105),big=giants.length&&(random()<call.legendary||!others.length),list=big?giants:others;if(!list.length)return;
 const s=list[floor(random()*list.length)],cm=big?s.cm*(.8+.45*random()):max(FISHING.crane.hook.least_cm+8,s.cm*lerp(...call.trophy,random())),[i]=understudies(1,at);if(i===undefined)return;
 const f=castIn(i,s,cm,at,...call.range,2.4);if(f){f.hunger=1.4;f.rare=!big;if(big)sfx('deep',.35)}
}

// ---- The basket comes up
function basketUp(g){
 const c=fishery,b=boat,l=b.local(c.pos);g.side=l.x>=0?1:-1;g.from=c.pos.clone();g.broke=false;g.hook=vec(c.pos.x,c.pos.y+.95,c.pos.z);g.high=b.pos.y+b.deck+5.7;notify('',0);sfx('winch',.7);
}
function basketHaul(dt){
 const c=fishery,g=c.stage,u=c.pos,b=boat,T1=2.5,s=min(1,g.t/T1),e=s*s*(3-2*s),sea=wave(u.x,u.z),n=c.inside.length;
 u.y=lerp(g.from.y,sea+2.35,e);g.hook.set(u.x,u.y+.95,u.z);
 if(!g.broke&&u.y>sea+.05){g.broke=true;burst(vec(u.x,0,u.z),1.6+.12*n);shake=max(shake,.02);wet=max(wet,.25);slowUntil=performance.now()+320}
 // Water runs out through the net for as long as there is any.
 if(g.broke)for(let i=0;i<dt*(420*(1-s)+90);i++){const a=random()*TAU,r=.76*sqrt(random());drop(u.x+cos(a)*r,u.y-.92*(random()<.6?1:random()),u.z+sin(a)*r,(random()-.5)*.5,-.4*random(),(random()-.5)*.5,.004+.009*random())}
 if((g.thrash=(g.thrash??.2)-dt)<0){g.thrash=.12+random()*.2;sfx('slap',.22+.03*n)}
 c.inside.forEach((f,i)=>packFish(f,i,n,u,dt));
 b.load=-g.side*.055*smoothstep(s,.2,.8);aimAt(vec(u.x,u.y-.3,u.z),0,4,dt);if(g.t>T1+.35)angling.lifted()
}
// Out of the water they lie on top of each other in the bottom of the basket and flap.
function packFish(f,i,n,u,dt){
 const a=i*2.4,r=n>1?.16+.3*((i*37)%10)/10:.05,k=1-exp(-dt*9),lie=.86-.07*floor(i/3)-.05*((i*7)%3);f.pos.x+=(u.x+cos(a)*r-f.pos.x)*k;f.pos.z+=(u.z+sin(a)*r-f.pos.z)*k;f.pos.y+=(u.y-lie+.05*abs(sin(now*(7+i)+i*2))-f.pos.y)*min(1,k*1.6);f.dir+=.9*sin(now*(5+i%3)+i)*dt*3;f.tilt=.35*sin(now*(9+i)+i*3)
}
// ---- And is looked over
function landHaul(r){
 const rows=new Map();let cash=0,xp=0,kg=0,fresh=0,top=null;
 for(const f of r.haul){
  const id=f.def.id,old=game.records[id],best=!old||old.kg<f.kg,v=round(fishWorth(f,old,best)*.8),e=round(24+v*.4);cash+=v;xp+=e;kg+=f.kg;if(!old)fresh++;
  const rec={id,name:f.def.name,kg:f.kg,cm:f.cm,variant:f.variant,region,place:nearest().name,best,rare:f.rare,cash:v,xp:e,clean:false};if(best)game.records[id]=rec;if(!top||f.kg>top.kg)top=rec;
  game.count++;game.totalKg+=f.kg;if(tourney)tourneyCatch(rec);
  const q=rows.get(id)||{id,name:f.def.name,n:0,kg:0,best:false,fresh:!old};q.n++;q.kg=max(q.kg,f.kg);q.best||=best;rows.set(id,q);
  f.model?.removeFromParent();const i=school.indexOf(f);if(i>=0)school[i]=spawnFish(i)
 }
 if(night>.55)game.nightCatch=true;game.money+=cash;game.xp+=xp;
 newCatch={...top,haul:[...rows.values()].sort((a,b)=>b.n-a.n||b.kg-a.kg),n:r.haul.length,all:kg,cash,xp,spilled:r.spilled,fresh};
 under=false;tool=1;catchAngle=0;presentHaul(r.haul);sfx(newCatch.n>5||r.haul.some(f=>f.def.tier>1)?'rare':'win');save();show('catch')
}
function presentHaul(list){
 const b=boat,at=fishery.pos.clone(),side=fishery.stage?.side||1,out=b.yaw+side*PI/2,fov=34,D=4.1/min(1,camera.aspect/1.25);let best=-1e9,cam=null,to=0;at.y=wave(at.x,at.z)+2.75;
 // From over the water, with the boat behind it.
 for(const k of [.5,.25,.8,0,1.1,-.3,-.7,1.5]){const a=out-side*k,q=at.clone().addScaledVector(forward(a),D),s=min(2,depthAt(q))*2-abs(k-.5)*2-(collision(q,1)||pier(q)||overBoat(q,1)?20:0)-(terrain(q.x,q.z)>.6?12:0);if(s>best){best=s;cam=q;to=a+PI}}
 cam.y=max(4.9,terrain(cam.x,cam.z)+1.6);showcase=group(scene);const fish=[];
 for(const [i,f]of list.entries()){const m=fishModel(f.def,f.variant),n=list.length,a=i*2.4,r=n>1?.14+.3*((i*37)%10)/10:.02;m.scale.setScalar(f.cm/100);glowFish(m,.2);rigger.basket.p.add(m);fish.push({m,at:vec(cos(a)*r,-.95-.83+.095*floor(i/2.4)+.03*((i*7)%3),sin(a)*r),yaw:a+1.3,i})}
 showcase.userData={big:true,crane:true,haul:true,fish:null,at,high:b.pos.y+b.deck+6,cam,fov,to,side,list:fish};
 const off=Math.atan(Math.tan(fov*PI/360)*camera.aspect*.3)*(camera.aspect<1.25?0:1);look=to-off;pitch=atan2(at.y-1.15-cam.y,D);camSnap=true
}
function poseHaulCatch(u){
 for(const q of u.list){const w=now*(6+q.i%4)+q.i*2,k=max(0,sin(now*.9+q.i*1.7))**3;q.m.position.copy(q.at);q.m.position.y+=.05*k*abs(sin(w));q.m.rotation.set(.5*sin(q.i*3)+.3*k*sin(w),q.yaw+.25*k*sin(w*.7),.18*k*sin(w*1.3))}
 if(random()<.5)drop(u.at.x+(random()-.5)*1.2,u.at.y-1.9,u.at.z+(random()-.5)*1.2,0,-.2,0,.004+.005*random())
}
// The lid opens and back they go.
function tipOut(){
 const u=showcase.userData,q=vec();for(const f of u.list){f.m.getWorldPosition(q);glowFish(f.m,.045);f.m.removeFromParent();if(f.i<6)splash(vec(q.x+(random()-.5),0,q.z+(random()-.5)),.35+.1*random(),f.i<2)}
 burst(vec(u.at.x,0,u.at.z),1.2,{crown:false});look=angle(player.pos,u.at);pitch=-.2;camSnap=true;sfx('clank',.6)
}
const haulRows=c=>c.haul.map(q=>`<li><b>${q.n} ×</b> ${q.name}<small>${q.n>1?'best ':''}${weigh(q.kg)}${q.fresh?'  ·  <em>New</em>':q.best?'  ·  <em>Record</em>':''}</small></li>`).join('');
