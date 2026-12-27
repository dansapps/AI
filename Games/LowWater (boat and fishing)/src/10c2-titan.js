// How something of that size moves on a line, and what that does to the boat. The fight in 10c-myth.js says how far out it may be, how hard it
// goes and how deep it wants to be. Here it swims there: always forward, turning and tilting only as fast as its weight allows. Its body follows
// along the path its head has taken, through every bend and over every leap, so nothing about it ever snaps from one place to another.
const TRACE=.14,TRAIL_LONG=240;
// h heading, w how fast it turns, v speed, vy climb, dir which way round the boat, d the line it may have, beat its stroke
function titanBegin(yaw,speed,nodes,link=LINK){
 const u=fishery.pos;Object.assign(tug,{h:yaw,w:0,v:max(2,speed),vy:0,dir:random()<.5?-1:1,d:dist(player.pos,u),beat:0,look:0,shy:0,cross:null,leap:null,lean:0,trail:[]});
 // It starts from wherever its body already lies.
 const T=tug.trail,add=(a,b)=>{const l=a.distanceTo(b),n=max(1,round(l/TRACE));for(let k=0;k<n;k++)T.push({x:lerp(a.x,b.x,k/n),y:lerp(a.y,b.y,k/n),z:lerp(a.z,b.z,k/n),t:simTime})};
 if(nodes){add(u,nodes[0]);for(let i=1;i<nodes.length&&T.length<TRAIL_LONG;i++)add(nodes[i-1],nodes[i])}
}
// How far a point is from the side of the boat, seen from above, and the way out.
const _ho={gap:0,x:0,z:0};
function hullOff(u){const b=boat,l=b.local(u),dx=max(0,abs(l.x)-b.beam*.5),dz=max(0,abs(l.z)-b.len*.5),g=hypot(dx,dz),a=g>.01?atan2(Math.sign(l.x)*dx,-Math.sign(l.z)*dz):l.x>0?PI/2:-PI/2,o=a+b.yaw;_ho.gap=g;_ho.x=sin(o);_ho.z=-cos(o);return _ho}
// There has to be water enough under the keel, and room to get down there first.
function titanCross(){
 const q=tug,u=fishery.pos,b=boat,d=dist(u,b.pos),a=angle(b.pos,u);if(q.cross||q.leap||d<11||depthAt(b.pos)<8||depthAt(b.pos.clone().addScaledVector(forward(a+PI),14))<5)return false;
 q.cross={t:0,x:-sin(a),z:cos(a)};return true
}
function titanStep(dt,{pace,y,agile=1,calm=false,berth=calm?4:8}){
 const q=tug,c=fishery,u=c.pos,p=player.pos,b=boat,d=q.d;let rx=u.x-p.x,rz=u.z-p.z,gx,gz;const r=hypot(rx,rz)||1e-3;rx/=r;rz/=r;
 if(q.cross){
  // First for the keel, then up on the other side.
  const X=q.cross,far=X.under||X.t>5?d:0,tx=b.pos.x+X.x*far-u.x,tz=b.pos.z+X.z*far-u.z,l=hypot(tx,tz)||1,go=max(pace,7)*(u.y>-3.6&&X.t<3?.55:1);X.t+=dt;gx=tx/l*go;gz=tz/l*go;y=min(y,-7.6);
  if(!X.under&&dist(u,b.pos)<2.6){X.under=true;b.vy+=.5;sfx('deep',.7);shake=max(shake,.008)}
  if(far&&l<7||X.t>10){q.cross=null;q.dir=sin(q.h)*-rz-cos(q.h)*rx>0?1:-1}
 }else{const vr=clamp((d-r)*1.25,-pace*1.6,pace*1.3);gx=-rz*q.dir*pace+rx*vr;gz=rx*q.dir*pace+rz*vr}
 // Never through the hull: within a few metres of it, it is either deep down or on its way out. Once it is spent it only keeps clear, and lies at the surface.
 const H=hullOff(u),wide=berth;if(H.gap<wide&&!q.leap){const k=1-H.gap/wide;if(!calm)y=min(y,lerp(-1.6,-7.4,smoothstep(k,0,.6)));if(calm||u.y>-4.6){gx+=H.x*k*11;gz+=H.z*k*11;const out=gx*H.x+gz*H.z;if(out<k*7){gx+=H.x*(k*7-out);gz+=H.z*(k*7-out)}}}
 gx+=b.v.x;gz+=b.v.z;let want=atan2(gx,-gz);
 // It looks ahead, and keeps to deep water.
 if((q.look-=dt)<0){
  q.look=.12;let best=-1e9;for(const a of [0,.45,-.45,.95,-.95,1.6,-1.6,2.4,-2.4]){let s=-abs(a)*2-abs(a-q.shy)*.8;for(const k of [5,10,16]){const x=u.x+sin(want+a)*k,z=u.z-cos(want+a)*k,h=-terrain(x,z);s+=min(h,5)*.8-(h<3.4?8:0)-(collision({x,z},1.4)?10:0)}if(s>best){best=s;q.next=a}}
 }
 q.shy+=clamp((q.next||0)-q.shy,-2.4*dt,2.4*dt);want+=q.shy;
 const air=q.leap?.at==='air',set=air||q.leap?.at==='up',k=5.2*agile;if(set)q.w*=exp(-dt*(air?1.5:7));else{q.w+=(clamp(wrap(want-q.h),-1.1,1.1)*k-q.w*2.2*sqrt(k))*dt;q.w=clamp(q.w,-1.3*agile,1.3*agile)}
 q.h=wrap(q.h+q.w*dt);if(!air)q.v+=(clamp(hypot(gx,gz),q.leap?8.6:1.3,17)-q.v)*min(1,dt*1.8);
 let gone=false;for(const a of [0,.5,-.5,1,-1,1.5,-1.5]){const x=u.x+sin(q.h+a)*q.v*dt,z=u.z-cos(q.h+a)*q.v*dt;if(terrain(x,z)<(a?-1.6:-2.4)&&!collision({x,z},.4)){u.x=x;u.z=z;gone=!a;break}}
 if(!gone){q.v*=exp(-dt*1.6);q.look=0;c.line_tension+=dt*.2}
 if(q.leap)titanLeap(dt);else{const top=wave(u.x,u.z),k=q.cross||H.gap<wide?6:3.1;q.vy+=((max(terrain(u.x,u.z)+1.6,y+top)-u.y)*k-q.vy*2*sqrt(k)*.97)*dt;u.y+=q.vy*dt}
 // Where it is too shallow to get underneath, it slides along the side.
 if(!q.leap&&u.y>-2.8){const G=hullOff(u),out=1.8-G.gap;if(out>0){const m=min(out,dt*(4+q.v));u.x+=G.x*m;u.z+=G.z*m}}
 // Never into the lake bed: a leap may come down where it is shallower.
 {const bed=terrain(u.x,u.z)+1;if(u.y<bed){u.y=bed;q.vy=max(0,q.vy)}}
 const T=q.trail,a=T[0];if(!a||hypot(u.x-a.x,u.y-a.y,u.z-a.z)>TRACE){T.unshift({x:u.x,y:u.y,z:u.z,t:simTime});if(T.length>TRAIL_LONG)T.pop()}
 return dist(p,u)
}
// Out of the water: down first for a run at it, up, over on a true arc, and back in through one hole. The tail is still leaving as the head goes under.
// It only leaps where the whole way is clear of the boat and deep enough to come down in.
function leapClear(){const q=tug,u=fishery.pos;for(const t of [5,11,17,23,29]){_tl.set(u.x+sin(q.h)*t,0,u.z-cos(q.h)*t);if(hullOff(_tl).gap<7||t<25&&depthAt(_tl)<5)return false}return true}
function titanJump(top=4,room=9){if(tug.leap||tug.cross||hullOff(fishery.pos).gap<room||!leapClear())return false;tug.leap={at:'down',t:0,v0:sqrt(19.62*top),deep:4.4};return true}
function titanLeap(dt){
 const q=tug,L=q.leap,c=fishery,u=c.pos,sea=wave(u.x,u.z),size=c.target?.myth?1:.8;L.t+=dt;
 if(L.at==='down'){if(!leapClear()){q.leap=null;return}q.vy+=(-4.4-q.vy)*min(1,dt*2.6);if(u.y<-L.deep||L.t>1.7||u.y<terrain(u.x,u.z)+2.6){L.at='up';L.t=0}}
 // Its last chance to think better of it.
 else if(L.at==='up'&&u.y<-1.2&&!leapClear()){q.leap=null;return}
 else if(L.at==='up'){q.vy=min(L.v0,q.vy+dt*16);if(u.y>sea-.05){L.at='air';L.t=0;L.long=max(.4,2*q.vy/9.81);c.jump=1;c.breaches++;L.out=u.clone();splash(u,1.66);burst(u,6*size,{vx:sin(q.h)*3,vz:-cos(q.h)*3});sfx('roar');shake=max(shake,.026);slowUntil=max(slowUntil,performance.now()+420)}}
 else if(L.at==='air'){q.vy-=9.81*dt;c.jump=clamp(1-L.t/L.long,.001,1);if(u.y<sea&&q.vy<0){c.jump=0;L.at='in';L.t=0;L.back=u.clone();splash(u,2.1);burst(u,5.5*size,{vx:sin(q.h)*3,vz:-cos(q.h)*3});shake=max(shake,.03);titanWash(u,1)}}
 else{
  q.vy+=(-2-q.vy)*min(1,dt*1.5);
  // Where it went out and where it goes in the water keeps boiling until the tail is through.
  if(random()<dt*16){const at=random()<.5?L.out:L.back;burst(at.clone().add(vec((random()-.5)*1.8,0,(random()-.5)*1.8)),1.3*size,{crown:false,quiet:true})}
  if(L.t>2.7)q.leap=null
 }
 u.y+=q.vy*dt
}
// The wave it makes reaches the boat a moment later and rolls it.
function titanWash(at,k){const b=boat,l=b.local(at),d=max(6,dist(at,b.pos)),s=clamp(l.x/d,-1,1);tug.wash={t:-d/16,s,f:clamp(l.z/d,-1,1),k:k*clamp(16/d,.4,1.3)}}
// The boat is hauled down toward it with every stroke and swings back in between, over and over. When it passes underneath, the boat goes from one side to the other.
function titanRock(dt,pull,{beat=2.1,k=1}={}){
 const b=boat,q=tug,u=fishery.pos,a=angle(b.pos,u)-b.yaw,near=smoothstep(dist(b.pos,u),2,7),side=sin(a)*near,fore=cos(a)*near,give=clamp(2.95/b.beam,.55,1.15)*k;q.beat=(q.beat||0)+dt*beat*(.8+.4*min(1,pull));
 // Each stroke pulls the rail down, and between strokes the boat rolls back past level.
 const T=min(1.1,pull),haul=(.075+.17*T)*(.3+.7*sin(q.beat))*give,swing=(.04+.05*T)*give*((1-abs(side))*sin(q.beat)+.6*sin(q.beat*.5+.6));let roll=-side*haul+swing,dip=-fore*haul*.42;
 const w=q.wash;if(w){w.t+=dt;if(w.t>0){const e=exp(-w.t*.9)*w.k*give;roll+=.15*e*sin(w.t*3.1)*(w.s||.3);dip+=.07*e*sin(w.t*3.1)*w.f;if(w.t>5)q.wash=null}}
 // Smoothed again, so that the boat never jerks: it is several tons, and so is what pulls it.
 q.lean=damp(q.lean||0,roll,6,dt);q.nod=damp(q.nod||0,dip,6,dt);b.load=q.lean;b.dip=q.nod
}
// Lay a chain of points along the path behind the head, the first of them `from` metres back.
const _tl=vec();
function titanBody(out,from,link,mouth,dt){
 const T=tug.trail;for(const s of T)if(s.y>-.9){const age=simTime-s.t;if(age>1.5)s.y-=dt*min(5,(age-1.5)*4)}
 // The newest points can lie a hair ahead of where the head is drawn. Those are left out.
 const hx=sin(tug.h),hz=-cos(tug.h);let i=-1;while(i<3&&T[i+1]&&(T[i+1].x-mouth.x)*hx+(T[i+1].z-mouth.z)*hz+(T[i+1].y-mouth.y)*tug.vy/max(1,tug.v)>-.01)i++;
 let done=0,ax=mouth.x,ay=mouth.y,az=mouth.z,bx=ax,by=ay,bz=az,l=0;const step=()=>{ax=bx;ay=by;az=bz;done+=l;i++;const s=T[i];if(!s){l=1e9;return}bx=s.x;by=s.y;bz=s.z;l=hypot(bx-ax,by-ay,bz-az)};step();
 for(let n=0;n<out.length;n++){
  const want=from+n*link;while(done+l<want&&l<1e8)step();
  if(l>1e8){const a=out[max(0,n-1)],b=out[max(0,n-2)];_tl.subVectors(a,b);if(n<2||_tl.lengthSq()<1e-6)_tl.set(-sin(tug.h),0,cos(tug.h));out[n].copy(n?a:mouth).addScaledVector(_tl.normalize(),n?link:from);continue}
  const t=l>1e-6?(want-done)/l:0;out[n].set(lerp(ax,bx,t),lerp(ay,by,t),lerp(az,bz,t))
 }
}
// Where the head is. Between two steps of the simulation glideShift() has already moved it along.
const titanNow=out=>out.copy(fishery.pos);
// ---- What both of them have in common on the line. How the line loads, when it gives, and how pulling tires them. pull is how hard it pulls, lean how much
// it costs to point the rod the wrong way, and open how much pulling counts at this moment. True once the line has gone.
function titanStrain(dt,{power,vigour,pull,error,lean=.051,extra=0,open=1,patience=6.4}){
 const c=fishery,q=tug,S=mythStrain,sim=game.mode==='Simulation',easy=game.mode==='Arcade',reel=+angling.input.reel,press=+angling.input.rod,leverage=q.leverage=clamp(.87+.19*cos(error)+pitch*.14,.48,1.12);
 const applied=(reel*.297+press*.229+pull+abs(error)*lean)*(.41+angling.drag_setting*1.16)+extra;
 c.line_tension=damp(c.line_tension,applied+(reel?.099:.039),5.8,dt);c.peak_tension=max(c.peak_tension,c.line_tension);c.load=c.line_tension*angling.line_limit();
 angling.hooks.onRodBendUpdate(c.line_tension,.5);angling.hooks.onLineStress(c.line_tension,c.line_tension>.88);
 c.break_timer=c.line_tension>1?c.break_timer+dt:max(0,c.break_timer-dt*1.9);
 if(c.break_timer>(sim?.31:.72))return angling.lose('the line broke','snap');
 if(c.line_tension<.14&&!reel&&!press)c.slack_timer+=dt;else c.slack_timer=max(0,c.slack_timer-2*dt);
 if(c.slack_timer>(sim?patience/3:patience))return angling.lose('it spat the hook on a slack line','slack');
 q.zone=(.7+.3*c.fish_stamina)*clamp(.5+.55*power,.6,1);
 const effort=smoothstep(c.line_tension,S.from*q.zone,S.to*q.zone),tire=1/(.56+power*.74+vigour);
 const fatigue=(.012+.126*reel+.083*press)*leverage*clamp(c.line_tension*2,.24,1.23)*effort*S.drain*open*(easy?1.45:1),recovery=(1-effort)*(S.regain*tire+S.rest)*(c.slack_timer>1?2:1)*(easy?.6:sim?1.35:1);
 c.gain=recovery-fatigue*tire;c.fish_stamina=clamp(c.fish_stamina+dt*c.gain,0,1);return false
}
// How much line it may have. It only comes nearer when it is reeled in, or when it turns on you.
function titanReel(dt,{pull,surge,near,far=1e3}){
 const c=fishery,q=tug,drag=angling.drag_setting,speed=+angling.input.reel*[3.8,4.94,5.52,7.4][game.reel]*q.leverage*min(1.04,drag*2.22)*max(.24,1-pull*.79)+angling.input.rod*.42;
 let run=surge?pull*(1-drag*.71)*8.25:pull*.67;if(q.d>64)run*=clamp((90-q.d)/26,.12,1);if(!c.fish_stamina)run=0;
 c.drag_payout=damp(c.drag_payout,surge?max(0,run-speed):0,8,dt);if(c.drag_payout>.15)angling.hooks.onDragScream(c.drag_payout);c.paid_out+=c.drag_payout*dt;
 q.d=max(8,q.d+dt*((q.rush>0?-12:run)-speed*.42));if(q.d<near)q.d=min(near,q.d+dt*7);else if(q.d>far)q.d=max(far,q.d-dt*6);
 return q.d>88?angling.lose('the spool ran out','snap'):false
}
