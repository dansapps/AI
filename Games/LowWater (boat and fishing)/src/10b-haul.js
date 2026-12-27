// Getting a beaten fish out of the water. Brace to load the rod, let go in the gold to heave. The timing is the simulation's; the staging is here.
// Fish a person could hold swing aboard on the line; anything larger is heaved until it leaves the water completely.
const swings=f=>f.cm<=FISHING.landing.by_hand,liftsFor=f=>f.myth?(boat.id===8?2:4)+(isJaeger(f)?1:0):swings(f)?1:f.legend?3:2,bulk=f=>f.myth?3.4:f.cm/100,reachOf=f=>isAngler(f)?24:f.myth?9.5:craned(f)?11.5:max(4.3,3+f.cm*.0098);
// g is the stage of the lift: beat and meter come from the simulation, everything else is added here.
function stageLift(beat,g){
 const c=fishery,f=c.target;
 if(beat==='early')return notify('Hold it down, then let go in the gold',1.8);
 if(under){under=false;camSnap=true}
 if(beat==='brace')return takeHold(g,f);
 Object.assign(g,{from:c.pos.clone(),broke:false,fell:false,axis:vec(0,1,0),flank:1,thrash:0,last:c.pos.clone()});
 if(beat==='crane')return angling.rig.basket?basketUp(g):hookOn(g,f);
 if(beat==='cut'){g.way='cut';return}
 const leap=final=>isJaeger(f)?jaegerLeap(final):mythLeap(final);if(beat==='leap'){g.way='leap';return leap(false)}
 const len=bulk(f);g.way=!g.good?'flop':c.lifts<g.need?'rise':swings(f)?'swing':f.myth?'leap':'breach';if(g.way==='leap')leap(true);
 if(g.way==='breach'){
  // Leap across the view, toward whichever side has more water.
  const h=angle(player.pos,g.spot),side=s=>{const p=g.spot.clone().addScaledVector(right(h),s*len*.8);return min(3,depthAt(p))-(overBoat(p,.7)||pier(p)?6:0)};
  g.flank=side(1)>=side(-1)?1:-1;g.heading=h;g.top=min(3.9,.75+len*.52);g.span=(len*.8+.7)*clamp(.45+.2*min(side(g.flank),3),.25,1)
 }
 notify('',0);sfx('heave');if(f.model&&g.good)glowFish(f.model,.16)
}
function takeHold(g,f){
 const c=fishery,d=clamp(reachOf(f)*.7,2.6,7.4),h=angle(player.pos,c.pos);g.thrash=.2;g.bearing=h;
 // Pick water deep enough to work the fish in, closest to where it already lies.
 let best=-1e9;g.spot=c.pos.clone();
 const b=boat,aboard=onDeck()&&b.block&&swings(f);
 if(c.line_out<reachOf(f)*1.3)for(const a of [0,.35,-.35,.7,-.7,1.1,-1.1,1.5,-1.5])for(const k of [1,1.25]){
  const q=player.pos.clone().addScaledVector(forward(h+a),d*k),blind=aboard&&behindConsole(q);
  const s=min(1.6,depthAt(q))*3-abs(a)*2-abs(k-1)-(collision(q,.4)?5:0)-(overBoat(q,f.myth?2:.85)?9:0)-(lodges.some(l=>l.dock&&within(q,l,.6))?9:0)-(blind?4:0)-(f.myth?hidden(h+a)*7:lineVia(vec(q.x,-.1,q.z))?1.5:0);
  if(s>best){best=s;g.spot.copy(q)}
 }
 sfx('brace')
}
// True where the console stands between the player and a point on the water.
function behindConsole(q){
 const b=boat,a=player.local,l=b.local(q),k=b.block;
 for(let i=1;i<24;i++){const x=lerp(a.x,l.x,i/24),z=lerp(a.z,l.z,i/24);if(abs(x)<k.w&&z>k.spans[0][0]&&z<k.spans[0][1])return true}
 return false
}
// True where a point lies over the hull, with a little room to spare.
function overBoat(q,room=.85){
 const b=boat,dx=q.x-b.pos.x,dz=q.z-b.pos.z,u=dx*sin(b.yaw)-dz*cos(b.yaw),v=dx*cos(b.yaw)+dz*sin(b.yaw);
 return abs(u)<b.len/2+room&&abs(v)<b.beam/2+room
}
function brace(dt){
 const c=fishery,g=c.stage,f=c.target,u=c.pos,m=g.meter;
 u.x=damp(u.x,g.spot.x,5,dt);u.z=damp(u.z,g.spot.z,5,dt);if(!f.myth)keepOff(u,.3+min(.6,f.cm*.002));
 u.y=damp(u.y,wave(u.x,u.z)+(f.myth?.1+1.5*m:-.1-.2*m)+.04*sin(g.t*11),f.myth?4:9,dt);
 f.dir=atan2(player.pos.z-u.z,player.pos.x-u.x)+.42*sin(g.t*7.4)*(1-.5*m);f.tilt=.2+.12*sin(g.t*9);f.pos.copy(u);c.line_out=dist(u,player.pos);
 // A heavy fish pulls the boat down on its side.
 if(f.myth){holdOff(dt);titanRock(dt,.35+.6*m,{beat:2.4})}
 else if(onDeck())boat.load=-Math.sign(boat.local(u).x)*min(.055,f.kg/16000)*m;
 if((g.thrash-=dt)<0){
  g.thrash=.24+random()*.3;const len=bulk(f),q=u.clone().addScaledVector(vec(cos(f.dir),0,sin(f.dir)),-len*.7);
  splash(q,min(1.5,.35+len*.3),false);sfx('slap',min(1.4,.35+len*.4));
  for(let i=0;i<14+16*len;i++)drop(q.x+(random()-.5)*len*.4,.05,q.z+(random()-.5)*len*.4,(random()-.5)*2.6,1.2+random()*2.6,(random()-.5)*2.6,.005+.014*random())
 }
 aimAt(u,.25+.2*bulk(f),4.5,dt)
}
// Its weight stops the boat, and the head stays clear of the rail.
function holdOff(dt){const g=fishery.stage,p=player.pos,d=dist(g.spot,p);boat.v.multiplyScalar(exp(-dt*3));if(d<6.6)g.spot.addScaledVector(forward(angle(p,g.spot)),(6.6-d)*min(1,dt*5));}
const _ax=vec(),_ay=vec(),_az=vec();
// Water pouring off the body, from head to tail.
function pour(f,n,vy=0){
 const c=fishery,g=c.stage,len=bulk(f),prev=g.last,vx=clamp((c.pos.x-prev.x)*110,-5,5),vz=clamp((c.pos.z-prev.z)*110,-5,5);
 for(let i=0;i<n;i++){const s=random()*len,k=.1*len+.02;drop(c.pos.x-g.axis.x*s+(random()-.5)*k,c.pos.y-g.axis.y*s+(random()-.5)*k,c.pos.z-g.axis.z*s+(random()-.5)*k,vx*.6+(random()-.5)*1.1,vy*.5+(random()-.4)*1.1,vz*.6+(random()-.5)*1.1,.004+.012*random()*min(2,.7+len*.3))}
}
function haul(dt){
 const c=fishery,g=c.stage,f=c.target,u=c.pos,p=player.pos,len=bulk(f),k=min(6,1+len*1.35);if(g.beat==='crane')return angling.rig.basket?basketHaul(dt):craneHaul(dt);
 if(g.way==='cut')return jaegerCut(dt);
 if(g.way==='leap'){
  const R=foe().rail,m=foe().mouth;aimAt(vec(m.x,max(.4,m.y*.8),m.z),0,5,dt);c.line_tension=.98;c.line_out=dist(u,p);
  if(!R.final&&R.s>R.peak){g.way='';angling.lose(isJaeger(f)?'It tore the line off the reel   ·   Next time it can be yours':'The line is gone   ·   It will remember you','snap');return}
  if(R.done&&R.final)angling.lifted();return
 }
 g.last.copy(u);
 const surface=wave(g.from.x,g.from.z),out=()=>{if(!g.broke&&u.y>surface-.02){g.broke=true;return true}};
 if(g.way==='swing'){
  // The line swings it up and in, slowing at the top of the arc.
  const T1=1.02,s=min(1,g.t/T1),e=s*s*(1.6-.6*s),to=p.clone().addScaledVector(forward(look),.62+.3*len);to.y=p.y+1.32+.34*len;
  u.lerpVectors(g.from,to,e);u.y=lerp(g.from.y,to.y,smoothstep(s,0,.72))+.42*sin(PI*s);
  _ax.copy(rodKit.tip).sub(u).normalize();g.axis.copy(_ax).addScaledVector(vec(0,1,0),.7);
  const way=forward(angle(p,u)+PI/2);g.axis.addScaledVector(way,.2*sin(g.t*17)*(1-.5*s)).normalize();
  if(out()){burst(u,k);slowUntil=performance.now()+520;shake=max(shake,.03);if(dist(u,p)<3.2)wet=max(wet,.42)}
  if(g.broke&&random()<dt*150*(1.15-s))pour(f,3,2*(1-s));
  if(g.broke&&s<.8&&(g.thrash-=dt)<0){g.thrash=.13;sfx('slap',.25)}
  c.line_tension=lerp(.95,.3,s);aimAt(u,.1-.34*len*smoothstep(s,.6,1),9,dt);
  if(s>=1){sfx('catch');return angling.lifted()}
 }else if(g.way==='breach'){
  const wind=.46,vy=sqrt(19.62*(g.top+.35)),T1=2*vy/9.81,t=g.t-wind,s=t/T1,way=right(g.heading).multiplyScalar(g.flank);
  if(t<0){
   // It dives under the rod and the water boils where it went.
   u.copy(g.from).addScaledVector(way,-g.span*.4*smoothstep(g.t,0,wind));u.y=surface-.2-(1+len*.35)*smoothstep(g.t,0,.3);g.axis.copy(way).multiplyScalar(.5).y=-.8;g.axis.normalize();
   if(random()<dt*26){splash(vec(u.x+(random()-.5)*len*.5,0,u.z+(random()-.5)*len*.5),.35,false)}
   aimAt(vec(g.from.x,.1,g.from.z),0,6,dt);c.line_tension=.98
  }else{
   const th=lerp(1.32,-.98,smoothstep(s,.05,.98))+.07*sin(g.t*21);
   g.axis.copy(way).multiplyScalar(cos(th));g.axis.y=sin(th);g.axis.normalize();
   const y=surface-.35+vy*t-4.905*t*t;
   u.copy(g.from).addScaledVector(way,(min(s,1.05)-.5)*g.span);u.y=y;u.addScaledVector(g.axis,len*.46);
   if(!g.broke){g.broke=true;const q=g.from.clone().addScaledVector(way,-g.span*.42);burst(q,k,{vx:way.x*1.5,vz:way.z*1.5});slowUntil=performance.now()+950+90*len;shake=max(shake,.05+.012*len);wet=max(wet,.5)}
   if(s<.85&&random()<dt*230)pour(f,4+2*len,(vy-9.81*t)*.8);
   if(s>.8&&!g.fell){g.fell=true;const q=g.from.clone().addScaledVector(way,g.span*.5+len*.3*cos(th));burst(q,min(6,k*1.35),{vx:way.x*2,vz:way.z*2});shake=max(shake,.07+.018*len);wet=1}
   if(s>.8&&y<surface-.1)u.y=max(u.y,surface-1.4-len*.4);
   c.line_tension=.55;aimAt(vec(g.from.x+way.x*g.span*(min(s,1)-.5)*.5,lerp(.5,g.top*.62+len*.17,sin(PI*clamp(s,0,1))),g.from.z+way.z*g.span*(min(s,1)-.5)*.5),0,7,dt);
   if(t>T1+.42){u.copy(g.from);return angling.lifted()}
  }
 }else{
  // Part way out, then back. Either there is more lifting to do or the timing was off.
  const rise=g.way==='rise',T1=(rise?1.05:.72)*(f.myth?1.9:1),s=min(1,g.t/T1),h=rise?f.myth?4.4:min(1.9,.34+len*.36):.16+.12*len;
  if(f.myth){holdOff(dt);g.from.lerp(g.spot,min(1,dt*4))}
  u.lerpVectors(g.from,g.spot,.5*s);u.y=surface-.24+(h+.24)*sin(PI*pow(s,.8));
  _ax.copy(rodKit.tip).sub(u).normalize();g.axis.copy(_ax).addScaledVector(vec(0,1,0),rise?.8:.05).addScaledVector(forward(angle(p,u)+PI/2),(rise?.36:.7)*sin(g.t*13)).normalize();
  if(out()){burst(u,rise?k*.8:k*.42,{crown:rise});if(rise){if(f.myth)sfx(isJaeger(f)?'shriek':'roar');slowUntil=performance.now()+(f.myth?900:420);shake=max(shake,.03+.01*len);wet=max(wet,.35)}}
  if(g.broke&&random()<dt*(rise?170:70))pour(f,2+len);
  if(s>.86&&!g.fell){g.fell=true;const q=u.clone().addScaledVector(g.axis,-len*.3);burst(q,rise?k*.75:k*.4,{crown:false})}
  c.line_tension=rise?.9:.4;aimAt(u,.1,7,dt);
  if(s>=1){
   u.y=surface-.2;f.pos.copy(u);if(f.model)glowFish(f.model,.045);if(f.myth){Object.assign(tug,{run:rise?0:.55,nextRun:rise?5:3.4,nextJump:9});const ownWay=isJaeger(f);titanBegin(ownWay?angle(p,u):beast.yaw,2,ownWay?null:beast.nodes);tug.d=dist(p,u);if(ownWay)foe().off.subVectors(foe().mouth,u)}
   notify(rise?'Again  ·  Heave '+(c.lifts+1)+' of '+g.need:(g.weak?'Too soft':'Too hard')+'  ·  Let go while the marker is in the gold',rise?2:2.4);return angling.lifted()
  }
 }
 f.pos.copy(u);c.line_out=dist(u,p)
}
// Turn the view toward a point without fighting the player's own hand.
function aimAt(q,lift,rate,dt){
 const p=player.pos,d=max(.6,dist(p,q)),e=1-exp(-dt*rate);
 look+=wrap(angle(p,q)-look)*e;pitch+=(clamp(atan2(q.y+lift-p.y-player.eye-player.jump,d),-1.05,.8)-pitch)*e
}
// Head along the axis, flank toward the camera, thrashing.
function poseHaul(m,f){
 const c=fishery,g=c.stage,len=f.cm/100,crane=g.beat==='crane',wag=g.way==='breach'?.1:crane?.13*max(.15,1-g.t/5):.2;
 _ax.copy(g.axis);_az.copy(camera.position).sub(c.pos).multiplyScalar(g.way==='breach'?g.flank:1);
 _az.addScaledVector(_ax,-_az.dot(_ax)).normalize();_ay.crossVectors(_az,_ax).normalize();
 m.quaternion.setFromRotationMatrix(_m.makeBasis(_ax,_ay,_az));m.position.copy(c.pos).addScaledVector(_ax,-len*.47);
 m.rotateX(.3*sin(g.t*5.2));m.rotateY(wag*sin(g.t*24))
}
function heaveGauge(){
 const e=$('heave'),s=fishery.stage,on=s?.beat==='brace'&&!panel&&mode==='playing';e.hidden=!on;if(!on)return;
 const [a,b]=s.gold,q=s.meter,n=s.need,g=e.children;
 g[0].style.cssText=`left:${a*100}%;width:${(b-a)*100}%`;g[1].style.left=q*100+'%';e.classList.toggle('ready',q>=a&&q<=b);
 html('heavePips',n>1?Array.from({length:n},(_,i)=>`<i class="${i<fishery.lifts?'on':''}"></i>`).join(''):'')
}
