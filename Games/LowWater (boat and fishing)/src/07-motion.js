const cameraNames=['Helm','Chase','Rear quarter','Orbit','Docking'];
const keys=new Set(),padHeld=new Set();
function clearInputs(){keys.clear();padHeld.clear()}
const held=k=>keys.has(k)||padHeld.has(k),axis=(p,n)=>+held(p)-held(n);
let camSnap=true,orbit=0,orbitPitch=.32,lastLook=0,shake=0,moveClock=0;
function depthAt(p){return max(0,wave(p.x,p.z)-terrain(p.x,p.z))}
function within(p,o,pad=0){return abs(p.x-o.x)<o.w+pad&&abs(p.z-o.z)<o.d+pad}
function pier(p){return lodges.find(d=>d.dock&&within(p,d))}
function floorAt(p){
 let y=terrain(p.x,p.z);
 for(const l of lodges)if(within(p,l))y=max(l.y,y);
 return y
}
function collision(p,r=0){return solids.some(o=>within(p,o,r))}
function launch(id,record){
 if(boat)dispose(boat.root);
 const [name,cost,mph,accel,turn,len,beam,draft,stability,grip]=craft[id];
 let pos=record?vec(record[0],.02,record[1]):vec(1.64+beam*.5,.03,-.53-max(0,len-10.3)*.5);
 let yaw=record?.[2]||0;
 boat={...hullModel(id),id,len,beam,stability,draft,grip,name,pos,old:pos.clone(),yaw,oldYaw:yaw,v:vec(),a:0,accel,turn,max:mph/2.237,
  pitch:0,roll:0,vp:0,vr:0,vy:0,steer:0,speed:0,throttle:0,rpm:0,lights:false,motor:false,anchor:true,trolling:false,stopping:false,cool:0,
  tail(){return this.point(0,this.len*.47)},
  point(x,z){
   return vec(this.pos.x+x*cos(this.yaw)-z*sin(this.yaw),this.pos.y,this.pos.z+x*sin(this.yaw)+z*cos(this.yaw))
  },
  local(p){
   let x=p.x-this.pos.x,z=p.z-this.pos.z;
   return vec(x*cos(this.yaw)+z*sin(this.yaw),0,z*cos(this.yaw)-x*sin(this.yaw))
  }
 };
 game.craft=id;fitStereo(boat);strikeRigs();netReset();boat.root.position.copy(pos);boat.root.rotation.y=-yaw;paintScars(boat);
 player={state:'foot',pos:vec(.12,.72,2.34),v:vec(),local:vec(),old:vec(.12,.72,2.34),jump:0,vy:0,eye:1.68};
 tool=view=0;under=photo=sonarOn=false;look=.25;pitch=-.17;camSnap=true;wake.length=wash.length=rippleEvents.length=0;tempo=1;slowUntil=wet=0;
}
function onDeck(){return player.state==='deck'}
function helm(){return player.state==='drive'}
// A clear place to stand beside the console, on the port side.
function standAt(z){const b=boat;player.local.set(b.block?-b.block.w-.2:-.126*b.beam,b.deck,z)}
function board(){
 const p=player;p.state='deck';standAt(boat.seatZ);p.pos.copy(boat.point(p.local.x,p.local.z));p.old.copy(p.pos);
 p.v.setScalar(0);p.jump=p.vy=0;look=boat.yaw;pitch=-.22;sfx('step');notify('On deck   ·   E to take the helm')
}
function drive(){
 notify('',0);player.state='drive';tool=0;under=false;sonarOn=false;look=boat.yaw;pitch=-.14;view=0;camSnap=true;
 player.local.set(0,boat.deck,boat.seatZ);sfx('switch')
}
function toggleMotor(){
 let b=boat;
 if(b.id===1)return notify('Use W and S to paddle');
 b.motor=!b.motor;b.trolling=false;sfx(b.motor?'ignition':'switch');
 if(!b.motor)b.throttle=0;
 if(b.motor&&b.anchor){b.anchor=false;notify('Engine on  ·  Anchor raised')}
}
function brakeAndStand(){
 let b=boat;
 if(abs(b.speed)>1.24||b.v.length()>1.65){b.stopping=true;notify('Slowing to leave the helm');return}
 b.stopping=false;b.throttle=0;player.state='deck';view=0;camSnap=true;look=b.yaw;pitch=-.159;
 standAt(b.block?b.block.spans[0][0]+.15:.61);player.v.setScalar(0);sfx('switch');
 notify('Walk to the bow   ·   1 for rod')
}
function shoreStep(){
 let b=boat,p=player,best=null,score=99;
 for(let i=0;i<28;i++){
  const a=TAU*i/28;
  for(let r=.5;r<4.8;r+=.42){
   let q=vec(p.pos.x+cos(a)*r,0,p.pos.z+sin(a)*r),y=floorAt(q);
   if(y<-.25||y>2.21||collision(q,.26))continue;
   let k=r-.28*(sin(look)*cos(a)-cos(look)*sin(a));
   if(k<score){best=q;best.y=y;score=k}break;
  }
 }
 return best
}
function disembark(q){
 boat.anchor=true;boat.motor=false;boat.trolling=false;
 player.state='foot';player.pos.copy(q);player.old.copy(q);player.v.setScalar(0);player.jump=0;
 sonarOn=false;camSnap=true;sfx('step');notify('Boat secured')
}
function nearBoat(){
 const l=boat.local(player.pos);
 return hypot(max(0,abs(l.x)-boat.beam*.48),max(0,abs(l.z)-boat.len*.45))<2.34
}
function nearWheel(){const l=player.local,b=boat;return b.block?l.z>b.block.spans[0][0]-.05&&l.z<b.seatZ+.85:abs(l.z-.49)<1.14}
function inLodge(){return abs(player.pos.x)<6.12&&player.pos.z>17.19&&player.pos.z<29.56}
function interact(){
 if(manning())return leaveCrane();if(gunning())return leaveLauncher();if(atLauncher())return takeLauncher();
 if(atStereo())return show('radio');
 if(atCrane())return manCrane();
 if(helm())return brakeAndStand();
 if(!idle())return;
 const relic=player.state==='foot'&&nearRelic();if(relic)return examine(relic);
 if(onDeck()){
  if(nearWheel())return drive();
  let q=shoreStep();if(q)return disembark(q);
  return notify('Move closer to the wheel')
 }
 if(nearBoat())return board();
 if(inLodge())return show('lodge');
 if(dist(player.pos,landmarks[3])<26)return show('journal');
 if(pier(player.pos))return show('inventory');
}
// Hull contacts. Each has a horizontal normal that points away from the obstacle, a depth and an offset from the hull centre.
const touches=[];
function touch(x,z,nx,nz,depth,soft=false){touches.push({x,z,nx,nz,depth,soft})}
function hullTouches(b,f,r){
 touches.length=0;
 const near=[];for(const o of lodges)if(o.dock&&abs(b.pos.x-o.x)<o.w+b.len&&abs(b.pos.z-o.z)<o.d+b.len)near.push(o);for(const o of solids)if(abs(b.pos.x-o.x)<o.w+b.len&&abs(b.pos.z-o.z)<o.d+b.len)near.push(o);
 for(const s of [-1,1])for(const t of [-1,0,1]){
  const x=s*b.beam*(t<0?.305:.437),z=t*b.len*.414,ox=x*r.x-z*f.x,oz=x*r.z-z*f.z,px=b.pos.x+ox,pz=b.pos.z+oz;
  for(const o of near){
   const ex=o.w+.08-abs(px-o.x),ez=o.d+.08-abs(pz-o.z);
   if(ex>0&&ez>0)ex<ez?touch(ox,oz,Math.sign(px-o.x)||1,0,ex):touch(ox,oz,0,Math.sign(pz-o.z)||1,ez)
  }
  const over=terrain(px,pz)+b.draft;
  if(over>0){
   const gx=terrain(px+.6,pz)-terrain(px-.6,pz),gz=terrain(px,pz+.6)-terrain(px,pz-.6),g=hypot(gx,gz)||1;
   touch(ox,oz,-gx/g,-gz/g,min(.35,over/max(.18,g/1.2)),true)
  }
 }
 // Corners of docks and pilings that slip between the sampled points.
 for(const o of near)for(const i of [-1,1])for(const j of [-1,1]){
  const ox=o.x+i*o.w-b.pos.x,oz=o.z+j*o.d-b.pos.z,lx=ox*r.x+oz*r.z,lz=-(ox*f.x+oz*f.z),ex=b.beam*.437-abs(lx),ez=b.len*.414-abs(lz);
  if(ex>0&&ez>0){const k=ex<ez?-Math.sign(lx||1):Math.sign(lz||1),n=ex<ez?r:f;touch(ox,oz,n.x*k,n.z*k,min(ex,ez))}
 }
 return touches
}
function collide(b,dt,prev){
 let impact=0,ground=false,deep=0;const spin=12/(b.len*b.len+b.beam*b.beam),was=b.v.length();
 for(const c of touches){
  const lever=c.x*c.nz-c.z*c.nx,vn=b.v.x*c.nx+b.v.z*c.nz+b.a*lever;
  if(vn<0){const j=-(c.soft?1:1.14)*vn/(1+lever*lever*spin);b.v.x+=j*c.nx;b.v.z+=j*c.nz;b.a+=j*lever*spin;impact=max(impact,-vn)}
  ground||=c.soft;deep=max(deep,c.depth)
 }
 // It may turn some of its spin into speed, but never leaves faster than it came.
 if(b.v.length()>was)b.v.setLength(was);
 if(deep>1.1){b.pos.copy(b.old);b.yaw=prev;b.v.multiplyScalar(-.1);b.a=0}
 else for(const [x,z]of [[1,0],[0,1]]){let hi=0,lo=0;for(const c of touches){const k=(c.nx*x+c.nz*z)*c.depth;hi=max(hi,k);lo=min(lo,k)}b.pos.x+=(hi+lo)*x*.6;b.pos.z+=(hi+lo)*z*.6}
 b.v.multiplyScalar(exp(-dt*(ground?2.6:.5)));b.speed=b.v.x*sin(b.yaw)-b.v.z*cos(b.yaw);
 if(impact>1.6){shake=min(.06,.012+impact*.006);sfx('hit')}
 if(b.cool<0&&(impact>1.6||ground&&abs(b.throttle)>.3)){notify(ground?'Shallow water   ·   Reverse to deeper water':'Contact   ·   Ease off the throttle');b.cool=5}
}
function physics(b,dt){
 b.old.copy(b.pos);b.oldYaw=b.yaw;
 const driving=helm(),stop=(race&&race.time<0)||b.stopping||held('Space')||b.anchor;
 const power=(b.motor&&game.fuel>0||b.trolling||b.id===1)&&!stop;
 const gas=driving&&power?axis('KeyW','KeyS'):0;
 // The rudder still bites while slowing down or coasting.
 const steering=driving&&!b.anchor&&!(race&&race.time<0)?axis('KeyD','KeyA'):0;
 const mag=abs(b.speed),ratio=min(1,mag/b.max),planing=b.id===1?0:smoothstep(mag,4.5,11),tuned=game.mods.includes(1);
 // The wheel takes longer to wind on at speed than it does to come back.
 b.steer=damp(b.steer,steering,steering&&steering*b.steer>=0?5.2-1.9*ratio:6.5,dt);
 b.throttle=damp(b.throttle,gas,stop?12:gas?3.05:4.3,dt);
 let throttle=b.throttle;
 if(b.id===1)throttle*=1+.62*cos(simTime*6.7);
 let assist=prefs.assist?1.15:1;
 // The motor turns the boat by pushing the stern sideways, so it needs thrust or water moving past it.
 // Slow, it can spin almost on the spot. Fast, the hull can only hold so much sideways load.
 const flow=1-exp(-mag*.5),bite=max(flow,.62*abs(throttle)),reverse=b.speed<-.3||b.speed<.6&&throttle<-.1?-1:1;
 const tightest=min(b.grip*.58,b.turn*min(b.id===1?.62:1,14.4*(tuned?1.18:1)/max(mag,1)));
 // A hull sliding sideways swings back into line with its own course.
 const slip=mag>2?clamp((b.v.x*cos(b.yaw)+b.v.z*sin(b.yaw))/mag,-.6,.6):0;
 b.a=damp(b.a,b.steer*bite*tightest*reverse+slip*flow*.32,(3.5-1.1*ratio+(tuned?1.5:0))*assist*pow(6.4/b.len,.4),dt);
 let prev=b.yaw;
 b.yaw+=b.a*dt;
 const f=forward(b.yaw),r=right(b.yaw);
 const long=b.v.dot(f),side=b.v.dot(r);
 const vmax=b.max*(game.mods.includes(0)?1.18:1)*(b.trolling?.21:1)*(.74+.26*hullOf(b.id)/100);
 const force=b.accel*(game.mods.includes(0)?1.17:1)*(b.trolling?.39:1);
 // Climbing over its own bow wave costs power. Past that it planes and surges.
 const hump=b.motor&&b.id!==7?.34*exp(-(((ratio-.2)/.1)**2)):0;
 let thrust=force*throttle*(long*throttle<0?1.64:1-hump);
 if(throttle<0&&long<0)thrust*=.44;
 const friction=force*long*abs(long)/vmax**2*(long<0?3.9:.88)+long*(.12*force/vmax+(abs(throttle)<.25?.135:0));
 // A hard turn scrubs off speed, which lets the boat come round tighter.
 const scrub=(b.id===6?0:.15)*abs(b.a*long)*Math.sign(long)*planing;
 b.v.addScaledVector(f,(thrust-friction-scrub)*dt);
 b.v.addScaledVector(r,-side*b.grip*(tuned?1.37:1)*assist*dt);
 if(!b.anchor){const w=angling.windNow(),c=currentAt(b.pos.x,b.pos.z);b.v.x+=dt*(w.x*.0072+c.x*.24);b.v.z+=dt*(w.z*.0072+c.z*.24+.009*sin(simTime*.21))}
 if(stop)b.v.multiplyScalar(exp(-dt*(b.anchor?3.2:1.36)));
 if(b.anchor&&b.v.length()<.08){b.v.setScalar(0);b.a=0}
 b.pos.addScaledVector(b.v,dt);b.speed=b.v.dot(f);b.cool-=dt;
 let heave=0,bank=0,nose=b.dip||0;b.load*=exp(-dt*2.2);b.dip=(b.dip||0)*exp(-dt*2.2);b.sunk=(b.sunk||0)*exp(-dt*2.2);
 if(abs(b.pos.x)>EDGE.x||b.pos.z<EDGE.north||b.pos.z>EDGE.south){b.pos.x=clamp(b.pos.x,-EDGE.x,EDGE.x);b.pos.z=clamp(b.pos.z,EDGE.north,EDGE.south);b.v.multiplyScalar(-.2);if(b.cool<0){notify('Edge of the chart   ·   Turn back');b.cool=5}}
 // Six damped contact patches, including a narrower pair at the bow.
 for(let s of [-1,1])for(let t of [-1,0,1]){
  let x=s*b.beam*(t<0?.305:.437),z=t*b.len*.414;
  let px=b.pos.x+x*r.x-z*f.x,pz=b.pos.z+x*r.z-z*f.z;
  let waterY=wave(px,pz)+(b.swell||0)-b.sunk;
  let depth=waterY-(b.pos.y+b.roll*x-b.pitch*z);
  heave+=depth/6;bank+=depth/x/6;nose-=t?depth/z/4:0
 }
 if(!b.anchor&&hullTouches(b,f,r).length)collide(b,dt,prev);
 // Planing hulls ride higher and lean into a turn. A pontoon stays flat and leans out a little.
 const lean=b.id===3?-.0035:.006+.0125*planing,lift=(b.id===7?.86:.17)*planing+abs(b.roll)*b.beam*.16;
 const climb=b.motor?max(0,throttle)*exp(-(((ratio-.22)/.17)**2)):0,falling=b.vy,above=heave<-.05;
 // Knocked clear of the water it flies and falls freely, with nothing to slow it or to right it.
 const loft=b.toss>0?1-smoothstep(heave,-.26,-.03):0;if(b.toss>0)b.toss-=dt;
 b.vy+=max(-9.8,(heave+lift)*48-b.vy*10*(1-loft))*dt;
 b.vp+=((nose+.03*planing+climb*.115+max(0,throttle-ratio)*.03-max(0,ratio-max(0,throttle))*.045*planing)*39*(1-.7*loft)-b.vp*9*(1-.8*loft))*dt;
 b.vr+=((bank+b.load-clamp(b.a*b.speed*lean,-.36,.36))*34/b.stability*(1-.7*loft)-b.vr*8.3*(1-.8*loft))*dt;
 // Coming down hard off a wave.
 if(above)b.air=(b.air||0)+dt;else{if(b.air>.12&&falling<-1.1&&(mag>9||b.toss>0)){slam(b,min(1,-falling*.3));if(b.toss>0&&falling<-1.6){sfx('slap',1.4);for(const s of [-1,1])burst(b.point(s*b.beam*.55,b.len*(random()-.5)*.4),.9-.35*falling,{crown:false,quiet:true})}}b.air=0}
 b.pos.y+=b.vy*dt;b.roll=clamp(b.roll+b.vr*dt,-.42,.42);b.pitch=clamp(b.pitch+b.vp*dt,-.35,.41);
 b.rpm=damp(b.rpm,b.motor?780+abs(throttle)*3440+ratio*1860:b.trolling?368:0,5,dt);
 if(b.motor&&!free())game.fuel=max(0,game.fuel-dt*(.007+.035*abs(throttle)));
 if(game.fuel===0&&b.motor){b.motor=false;notify('Tank empty   ·   B for electric trolling')}
 if(b.stopping&&mag<=1.2&&b.v.length()<1.6)brakeAndStand();
 if(driving){
  look+=b.yaw-prev;
  if(view!==3&&now-lastLook>1.62&&mag>1.4)look+=wrap(b.yaw-look)*(1-exp(-dt*2.65))
 }
}
function walk(dt){
 let p=player,b=boat;p.old.copy(p.pos);
 if(manning()){
  // Up in the seat, which goes round with the crane.
  const q=craneSeat();p.v.setScalar(0);p.jump=p.vy=0;p.local.x=damp(p.local.x,q.x,7,dt);p.local.z=damp(p.local.z,q.z,7,dt);p.eye=damp(p.eye,SEAT.eye,4.6,dt);tendSwap(dt)
 }else if(gunning())standAtGun(p,b,dt);
 else if(!helm()){
  const acc=axis('KeyW','KeyS'),side=axis('KeyD','KeyA'),speed=held('ControlLeft')?1.76:onDeck()?2.61:held('ShiftLeft')?7.46:3.88;
  let a=look-(onDeck()?b.yaw:0),v=forward(a).multiplyScalar(acc).addScaledVector(right(a),side).normalize().multiplyScalar(speed);
  p.v.lerp(v,1-exp(-dt*13));p.eye=damp(p.eye,held('ControlLeft')?1.09:1.68,12,dt);
  if(onDeck()){
   const q=p.local,k=b.block;q.z=b.walk?clamp(q.z+dt*p.v.z,...b.walk):clamp(q.z+dt*p.v.z,-.413*b.len,b.len*(b.id===6?.23:.382));q.x+=p.v.x*dt;
   // Walk round the console and the leaning post, sliding off their ends.
   if(k)for(const [z0,z1]of k.spans){
    if(abs(q.x)>=k.w||q.z<=z0||q.z>=z1)continue;
    const s=q.x<0?-1:1,ox=k.w-abs(q.x),oz=min(q.z-z0,z1-q.z);
    if(ox<oz)q.x=s*k.w;else{q.z=q.z-z0<z1-q.z?z0:z1;q.x+=s*abs(p.v.z)*dt*.9}
   }
   const edge=b.beam*(.365-.146*smoothstep(-q.z,b.len*.26,b.len*.415))*(b.id===1?.75:1);
   if(b.crane&&rigger.kind==='hook'){const dx=q.x-PARK.x,dz=q.z-PARK.z,d=hypot(dx,dz);if(d<1.04){const s=1.04/max(.01,d);q.x=PARK.x+dx*s;q.z=PARK.z+dz*s}}
   q.x=clamp(q.x,-edge,edge);
  }else{
   for(let k of ['x','z']){
    let old=p.pos[k];p.pos[k]+=dt*p.v[k];let y=floorAt(p.pos);
    if(y<-.48||y>p.pos.y+.57+p.jump||collision(p.pos,.214)||abs(p.pos.x)>EDGE.x+40||p.pos.z<EDGE.north-40||p.pos.z>EDGE.south+40)p.pos[k]=old;
   }
   p.pos.y=damp(p.pos.y,floorAt(p.pos),27,dt);
  }
  p.jump=max(0,p.jump+(p.vy-=dt*12)*dt);if(!p.jump)p.vy=0;
  moveClock+=p.v.length()*dt;
  if(moveClock>=1.77){moveClock=0;if(!p.jump)sfx('step')}
 }
 if(p.state!=='foot'){p.pos.copy(b.point(p.local.x,p.local.z));p.pos.y+=b.deck}
}
function poseBoat(dt,alpha){
 let b=boat,yaw=lerp(b.oldYaw,b.yaw,alpha);
 b.root.position.lerpVectors(b.old,b.pos,alpha);b.root.rotation.set(b.pitch,-yaw,b.roll,'YXZ');
 if(b.helm)b.helm.rotation.z=-b.steer*1.92;
 if(b.id===1){b.lever.rotation.z=sin(simTime*3.35)*b.throttle*.6;b.lever.rotation.y=cos(simTime*3.35)*b.throttle*.43}
 else b.lever.rotation.x=-b.throttle*.47;
 for(let o of b.outboards){
  o.rotation.y=-b.steer*.51;
  if(o.userData.blade)o.userData.blade.rotation.z+=b.rpm*.003*dt
 }
 b.spot.intensity=b.lights?850:0;
 b.navs[0].color.set(b.lights?0xff2308:0x39191a);b.navs[1].color.set(b.lights?0x18ff8a:0x122424);
 poseLauncher(b,dt);poseHands(b);b.root.updateMatrixWorld();poseCrane(b,dt);display(b);
 for(let o of floats){let {x,z}=o.position;o.position.y=wave(x,z);o.rotation.z=(wave(x+.45,z)-o.position.y)*2}
}
function placeCamera(dt,alpha){
 let p=player,b=boat,cam=camera.position;
 let fov=tool===2?20:showcase?.userData.fov||prefs.fov;
 camera.rotation.order='YXZ';
 if(mode==='title'){
  let narrow=max(0,1.64-camera.aspect);
  cam.set(.43+.109*sin(now*.158),2.75+.06*sin(now*.36),7.69+narrow*3);
  camera.rotation.set(-.14,.115+.016*sin(now*.109)-narrow*.43,0);
  fov=53+narrow*26;
 }else if(under){
  const v=fishery.pos,pt=fishery.target||angling.advice()?.fish||beast.prey,foul=foe();
  let radius=pt?clamp(.98+pt.cm*.008+dist(v,pt.pos)*.19,1.29,4.3):2.36;
  let q=v.clone().addScaledVector(forward(look),radius*.78).addScaledVector(right(look),radius*.64);
  // Once a fish commits, swing round to its nearer flank.
  if(pt&&['biting','fighting'].includes(act())){
   const mid=vec(v.x-cos(pt.dir)*pt.cm*.004,0,v.z-sin(pt.dir)*pt.cm*.004),s=(cam.x-mid.x)*-sin(pt.dir)+(cam.z-mid.z)*cos(pt.dir)<0?-1:1;
   if(pt.myth)mid.set(foul.mouth.x-sin(foul.yaw)*2,0,foul.mouth.z+cos(foul.yaw)*2);
   radius=pt.myth?7.2:clamp(pt.cm*.0135,1.35,5.2);q.set(mid.x-sin(pt.dir)*s*radius+cos(pt.dir)*radius*.35,0,mid.z+cos(pt.dir)*s*radius+sin(pt.dir)*radius*.35)
  }
  // When the monster comes for the lure, look past the lure at what is coming.
  const lunge=foul.state==='lunge',from=lunge?angle(foul.mouth,v):0;if(lunge)q=v.clone().addScaledVector(forward(from),2.1).addScaledVector(right(from),.75);
  // When it takes a fish, watch from the side as it goes by.
  const gulp=['snatch','gulp','feast'].includes(beast.state);if(gulp)q=v.clone().addScaledVector(right(beast.way),5.6).addScaledVector(forward(beast.way),.5);
  if(netting())q=v.clone().addScaledVector(forward(look),-3.1).addScaledVector(right(look),.9);
  q.y=clamp(v.y+(netting()?.42:-(gulp?.55:.29)),terrain(q.x,q.z)+.36,-.64);
  if(terrain(q.x,q.z)>-.8){q.copy(v).addScaledVector(forward(look),-2);q.y=min(-.58,v.y+.18)}
  cam.lerp(q,camSnap?1:1-exp(-dt*6));
  let aim=v.clone();if(gulp)aim.lerp(beast.mouth,.3*(1-smoothstep(dist(beast.mouth,v),4,16)));else if(lunge)aim.lerp(foul.mouth,min(.5,3/max(1,dist(foul.mouth,v))));else if(pt&&dist(pt.pos,v)<4)aim.lerp(pt.pos,.34);
  if(netting())aim.set(v.x,v.y-.35,v.z);camera.lookAt(aim);fov=46
 }else if(showcase?.userData.cam){
  cam.copy(showcase.userData.cam);cam.y+=.03*sin(now*.7);camera.rotation.set(pitch+.004*sin(now*.5),-look,0)
 }else if(helm()&&view){
  let yaw=view===2?b.yaw-.82:view===3?b.yaw+orbit:look;
  const ring=b.net?34:b.crane?17:11;let len=view===4?0:view===3?cos(orbitPitch)*ring:7+b.len*.72;
  const target=b.root.position.clone().addScaledVector(forward(yaw),-len);
  target.y+=view===4?b.net?34:19:view===3?sin(orbitPitch)*ring:(view===2?3.26:4.4+pitch*4)*(b.net?2.2:1);
  target.y=max(1.8,target.y,terrain(target.x,target.z)+1.31);
  cam.lerp(target,camSnap||view===4?1:1-exp(-dt*(5.3+abs(b.speed)*.12)));
  const at=b.root.position.clone().addScaledVector(forward(b.yaw),view===1?3:0);at.y+=.87;
  if(view===4){camera.rotation.set(-PI/2,-b.yaw,0)}
  else camera.lookAt(at);
 }else{
  let bob=prefs.bob?sin(moveClock*TAU/1.77)*.021*min(1,p.v.length()/3):0;
  if(p.state==='foot'){cam.lerpVectors(p.old,p.pos,alpha);cam.y+=p.eye+p.jump+bob}
  else{
   cam.copy(p.local);cam.y+=helm()?b.eye:p.eye+p.jump+bob;
   cam.applyMatrix4(b.root.matrixWorld)
  }
  cam.y+=.004*sin(now*1.96)+(helm()&&b.motor?.0027*sin(now*57):0);
  camera.rotation.set(pitch+(helm()?b.pitch*.68:0),-look,p.state!=='foot'?b.roll*.56:0);
  if(p.state!=='foot'){stagger(dt);const L=lurch.p,k=prefs.bob?1:.35;cam.addScaledVector(L,k);camera.rotation.z-=.5*k*(L.x*cos(look)+L.z*sin(look));camera.rotation.x+=.4*k*(L.x*sin(look)-L.z*cos(look))+.3*k*L.y}
  // Leaning back for a cast and into the throw.
  if(tool===1&&prefs.bob&&rodKit.lean){const l=rodKit.lean;camera.rotation.x+=.02*max(0,l)+.05*min(0,l);camera.rotation.z-=.022*l;camera.rotation.y-=.02*l;cam.addScaledVector(forward(look),-.05*l)}
 }
 if(manning())fov+=7*rigger.sat;
 if(fishery.state==='aiming')fov*=1-.045*fishery.power;
 if(helm())fov+=15*(1-exp(-abs(b.speed)*.036));
 if(!under&&act()==='lift'){const way=fishery.stage.way||fishery.stage.beat;fov*=fishery.target?.myth?1.14:['breach','crane'].includes(way)?1+.17*smoothstep(fishery.target.cm,250,650):way==='swing'?.84:.94}
 if(fishery.jump>.08&&!under&&prefs.assist&&fishery.line_out>6&&now-lastLook>.6){
  let zoom=smoothstep(fishery.jump,.08,.32)*(1-smoothstep(fishery.jump,.68,1));
  fov=lerp(fov,fishery.target?.myth?clamp(1500/fishery.line_out,34,62):clamp(365/fishery.line_out,18,42),zoom);
  const target=fishery.pos.clone().sub(cam);
  camera.rotation.x=lerp(camera.rotation.x,atan2(target.y,hypot(target.x,target.z)),zoom);
  camera.rotation.y-=wrap(atan2(target.x,-target.z)+camera.rotation.y)*zoom;
 }
 if(shake>0){cam.y+=shake*sin(123*now);shake=max(0,shake-dt*.18)}
 camera.fov=camSnap?fov:damp(camera.fov,fov,11,dt);camSnap=false;
 camera.updateProjectionMatrix();camera.updateMatrixWorld()
}
