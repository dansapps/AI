// What Jäger does away from the boat. About every eight minutes it takes one of the great sharks somewhere within sight: a fin races over the water, two
// feelers shoot out after it, and arms as long as a bus rise all round it, wind about it, shake it and drag it under. The squid itself never shows: all
// there is to see is arms, and something dark below them. Every third time it meets the Undertow there
// instead, and whoever wins rules the lake until the next time.
const HUNT_EVERY=480,prowl={wait:290,n:0,t:0,at:vec(),dir:0,flank:1,kind:'',prey:null,def:null,len:5,p:vec(),axis:vec(1,0,0),up:vec(0,1,0),seen:0,done:0,win:0,lean:1,wet:true};
function huntReset(){const H=prowl;H.prey?.removeFromParent();H.prey=null;H.t=0;H.wait=max(25,H.wait);if(beast.state==='clash')beast.state='away'}
// A place out on open water that can be seen from here, best somewhere ahead: deep, clear of docks, and with nothing but water in between.
function huntSpot(){
 const p=player.pos,eye=p.y+1.6;let best=-1e9,at=null;
 for(let i=0;i<90;i++){
  const a=look+(random()+random()-1)*(i<50?.8:PI),d=48+random()*20,q=p.clone().addScaledVector(forward(a),d);q.y=0;let low=99,open=true;
  for(let k=0;k<10&&open;k++){const s=q.clone().addScaledVector(forward(k*TAU/8),k<8?11:(k-8)*20);low=min(low,depthAt(s));if(low<5||collision(s,3))open=false}
  for(let t=.06;t<1&&open;t+=.05){const x=lerp(p.x,q.x,t),z=lerp(p.z,q.z,t);if(terrain(x,z)>lerp(eye,.6,t)-.5)open=false}
  if(!open)continue;const s=-abs(wrap(a-look))*2-abs(d-58)*.04+min(low,16)*.2;if(s>best){best=s;at=q}
 }
 return at
}
const huntCalm=()=>mode==='playing'&&!race&&!tourney&&!under&&!hooked()&&!['biting','resolved'].includes(act())&&beast.state==='away'&&angler.state==='away'&&!showcase&&!(player.state==='foot'&&inLodge());
// Thirty times a second.
function huntThink(dt){
 const H=prowl,b=jaeger;
 if(b.state==='hunt'||b.state==='clash'){
  if(race||tourney){huntEnd();return}
  // It counts as seen once it has been in view for a while.
  const a=abs(wrap(angle(player.pos,H.at)-look));if(a<camera.fov*PI/360*camera.aspect&&!under)H.seen+=dt;return
 }
 if(mode!=='playing'||race||tourney||truce())return;if((H.wait-=dt)>0)return;
 if(b.state!=='away'||!huntCalm()||!game.count&&!free()){H.wait=1.5;return}const at=huntSpot();if(!at){H.wait=3;return}
 huntBegin(at,++H.n%3===0?'clash':'shark')
}
// As far as d metres from p that way, but no further than there is enough water to hide in.
function deepFrom(p,way,d){const q=vec();for(;d>=0;d-=2)if(depthAt(q.copy(p).addScaledVector(way,d))>=8)break;return q.setY(-8)}
// Whatever the lake bed does, nobody sees more of it out there than its arms.
const keepUnder=J=>{if(J.at.y>-3.5){J.at.y=-3.5;J.v.y=min(J.v.y,0)}};
const compassWay=a=>['north','north-east','east','south-east','south','south-west','west','north-west'][((round(a/(PI/4))%8)+8)%8];
function huntBegin(at,kind){
 const H=prowl,b=jaeger,J=b.body,p=player.pos,a=angle(p,at),d=round(dist(p,at));H.at.copy(at);H.kind=kind;H.t=H.seen=H.done=0;H.wet=true;
 // It runs across the view, on whichever side has more water to run in.
 const room=s=>{let k=0;for(const r of [10,20,30])k+=min(7,depthAt(at.clone().addScaledVector(right(a),-s*r)));return k+random()};H.flank=room(1)>=room(-1)?1:-1;H.dir=a+H.flank*PI/2;H.lean=clamp((depthAt(at)-6)/22,.2,.95);
 const known=game.jaegerSeen||game.hunts,look2=`   ·   Look ${compassWay(a)}, ${d} m`;
 if(kind==='shark'){
  const list=species.filter(s=>s.type==='shark'&&s.tier===3&&!named(s)&&s.cm>=360);H.def=list[floor(random()*list.length)];H.len=max(5.4,H.def.cm*(1.12+.22*random())/100);H.prey?.removeFromParent();H.prey=fishModel(H.def,'');H.prey.scale.setScalar(H.len);H.prey.visible=true;scene.add(H.prey);
  const s=huntRun(0,vec());H.p.copy(s);squidPlace(J,deepFrom(s,forward(H.dir+PI),30),forward(H.dir));announce((known?'Jäger is after a '+H.def.name:'Something is hunting out there')+look2,6)
 }else{
  H.win=random()<.5+.08*(game.reign||0)?1:-1;squidPlace(J,deepFrom(at,forward(H.dir),46),forward(H.dir+PI));clashBegin();announce((game.mythSeen&&known?'Jäger and the Undertow have found each other':'Two huge shapes are closing on each other')+look2,6)
 }
 for(const L of J.limbs)L.want=L.feeler?7*BIG:L.len;b.fade=1;jaegerState(kind==='shark'?'hunt':'clash');sfx('call',.8)
}
function huntEnd(){
 const H=prowl,b=jaeger,first=!game.jaegerSeen&&!game.hunts;H.prey?.removeFromParent();H.prey=null;H.wait=HUNT_EVERY*(.9+.2*random());b.wait=max(b.wait,45);b.model.root.visible=false;
 if(H.kind==='clash'&&beast.state==='clash'){beast.state='away';beast.wait=max(beast.wait,60);beast.model.root.visible=false}jaegerState('away');
 if(H.seen>1.6){game.hunts++;save();if(first)notify(H.kind==='shark'?'Whatever that was, it eats sharks   ·   There is a page about it in your journal':'Two monsters, and one lake   ·   There is a page about them in your journal',6)}
}
// Far off: quieter, and a moment late.
function farSfx(id,k=1){const d=dist(player.pos,prowl.at);setTimeout(()=>{if(mode==='playing'&&!panel)sfx(id,k*clamp(30/d,.2,.9),d)},d*2.9)}
// The way the shark takes, t seconds into its flight.
const huntRun=(t,out)=>out.copy(prowl.at).addScaledVector(forward(prowl.dir),(t-4.3)*6.3).addScaledVector(right(prowl.dir),1.5*sin(t*1.7)-1.5*sin(4.3*1.7)).setY(t>1.9&&t<2.85?-.2+1.95*sin(PI*(t-1.9)/.95):-.115*prowl.len+.05*sin(t*5));
const _hp=vec(),_hq2=vec(),_hr=vec();
function huntSwim(b,J,h,f,u){
 const H=prowl,g=_jg,near=dist(player.pos,H.at);H.t+=h;let T=H.t,turn=3,rage=.5,jaw=.3;
 // Moments that happen once. One that has been skipped over stays skipped.
 const once=(n,at,fn)=>{if(T>=at&&!(H.done>>n&1)){H.done|=1<<n;if(T-at<1)fn()}};
 // Come too close and it takes its prey down at once.
 if(near<34&&T<12.4&&T>4.8)T=H.t=12.4;
 if(H.kind==='clash')return clashSwim(b,J,h,f,u,T,once);
 const S=H.p,P=H.prey,L=H.len;
 if(T<4.75){
  // The chase.
  const was=_hq2.copy(S);huntRun(T,S);_hp.subVectors(S,was);if(h>0&&_hp.lengthSq()>1e-6)H.axis.lerp(_hp.normalize(),1-exp(-h*12)).normalize();H.up.set(0,1,0);
  // It keeps to deep water: where the bed rises behind the shark it comes up closer.
  let lag=lerp(29,20,smoothstep(T,0,4.2));g.copy(S).addScaledVector(H.axis,-lag);while(lag>2&&depthAt(g)<8){lag-=2;g.addScaledVector(H.axis,2)}g.y=lerp(-8,-5,smoothstep(T,.6,3.6));squidGo(J,g,12,h,{stroke:.3,quick:4,climb:3,near:3});keepUnder(J);f.subVectors(S,J.at);f.y*=.4;turn=4;jaw=T>3?.8:.2;
  squidArms(J,{flare:.16,curl:.04,tip:.1,wave:.12,beat:3},{flare:.03,curl:0,wave:.04});once(0,1.9,()=>{burst(S,2.6);farSfx('splash',1)});once(1,2.8,()=>burst(S,3,{crown:false}));
  if(T>4.28){once(2,4.28,()=>farSfx('swish',1));for(const l of J.limbs)if(l.feeler){l.want=clamp((J.at.distanceTo(S)+1)/.9,14,43);l.stiff=5;laidArm(J,l,[S.clone().addScaledVector(H.axis,(sin(l.phi)*.2)*L)],{curl:.3})}}
  else if(random()<h*9)wake.push([S.x,S.z,now,-H.axis.x,-H.axis.z,.5,.5])
 }else{
  // Caught, hauled up in its arms, shaken, and taken below.
  once(3,4.75,()=>{burst(S,5.2);farSfx('slam',1);farSfx('surge',1.6);alarmBirds(H.at,120)});once(4,6.5,()=>{farSfx('shriek',1.2);burst(vec(J.at.x,0,J.at.z),5.6)});once(5,9.4,()=>{farSfx('crunch',1);burst(vec(S.x,0,S.z),3,{crown:false})});once(6,12.9,()=>{farSfx('slam',1);for(const k of [-2,0,2])burst(H.at.clone().add(vec(k,0,k*.5)),5.4,{quiet:true})});
  const up=smoothstep(T,4.9,7.2),down=smoothstep(T,12.4,14.8),wild=smoothstep(T,6.6,7.6)*(1-smoothstep(T,11.6,12.6)),k=1-exp(-h*lerp(3,14,smoothstep(T,5,7.4)));
  // Its head hangs in the dark right under the place, and only the arms come out.
  g.copy(H.at).setY(lerp(lerp(-6.4,-4.3,up),-19,down));squidGo(J,g,5,h,{quick:3,climb:T<8?3.2:5.2});keepUnder(J);
  const side=sqrt(1-H.lean*H.lean);f.copy(forward(H.dir)).multiplyScalar(side*up+.7*(1-up)).setY(lerp(.25,H.lean,up)).addScaledVector(right(H.dir),.1*sin(T*3.3)*wild).addScaledVector(forward(H.dir),.08*sin(T*2.7)*wild);u.copy(forward(H.dir+PI));turn=2.6;rage=1;jaw=.6+.4*sin(T*9);
  _hp.copy(H.at).addScaledVector(right(H.dir),1.5*sin(T*3.4)*wild).addScaledVector(forward(H.dir),1.1*sin(T*2.6)*wild).setY(lerp(lerp(-1.2,4+.9*sin(T*2.1),up),-9,down));S.lerp(_hp,k);_hr.copy(right(H.dir+.55*sin(T*.9))).setY(.34*sin(T*3.3)+.1).normalize();H.axis.lerp(_hr,1-exp(-h*3.4)).normalize();H.up.set(0,1,0).addScaledVector(right(H.dir),0).addScaledVector(forward(H.dir),.4*sin(T*6.7)*wild);
  const hold=smoothstep(T,5.2,6.8);J.limbs.forEach((l,i)=>{
   // The feelers let go once the arms have it, and stand over it with open clubs.
   if(l.feeler){const s=sin(l.phi)>0?1:-1;l.stiff=1.6;if(T<6.2){l.want=clamp(J.at.distanceTo(S)+9,14,34);wrapArm(J,l,S,H.axis,s*.27*L,s,.06*L+.34);return}
    l.want=33;const o=right(H.dir).multiplyScalar(s),at=(d,y)=>H.at.clone().addScaledVector(o,d).addScaledVector(forward(H.dir),.8*sin(T*1.7+s)*y*.1).setY(lerp(y,-6,down));laidArm(J,l,[at(6.2,0),at(8,8.6),at(6.8+.7*sin(T*1.5+s),15.6),at(3,17.8+.8*sin(T*1.1+s))],{curl:.3,round:forward(H.dir).multiplyScalar(-s)});return}
   if(hold<.2+.05*i){looseArm(J,l,BLOOM);return}
   // Two hold it round the middle, so that head and tail stay free. The others tower round them, as high as a house.
   if(i%4===1){l.stiff=2.2;wrapArm(J,l,S,H.axis,(i>3?.12:-.1)*L,i%4<2?1:-1,.095*L+.34)}
   else{
    l.stiff=1.2;const a=H.dir+l.phi+.5,o=forward(a),s=right(a),q=T*1.35+i,rise=smoothstep(T,5.2+.12*i,7.6+.12*i)*(1-down),at=(d,y,w)=>H.at.clone().addScaledVector(o,d).addScaledVector(s,w).setY(lerp(-3,y,rise));
    laidArm(J,l,[at(4.6,-.8,0),at(6.6,6,.7*sin(q)),at(5.6+.8*sin(q*.8),12.2,1.8*sin(q-.6)),at(2.3,15+.7*sin(q),2.6*sin(q-1.2))],{curl:.3,round:s.clone().negate()})
   }
  });
  // Water runs off it, and it goes on fighting for a while.
  if(S.y>.4&&random()<h*90)for(let i=0;i<3;i++){const s=(random()-.5)*L;drop(S.x+H.axis.x*s,S.y-.3,S.z+H.axis.z*s,(random()-.5)*3,random()*1.4,(random()-.5)*3,.008+.018*random())}
  if((S.y<0)!==H.wet){H.wet=S.y<0;burst(vec(S.x,0,S.z),4.6)}if(T>14.6&&T<18&&random()<h*7)burst(H.at.clone().add(vec((random()-.5)*4,0,(random()-.5)*4)),1.2,{crown:false,quiet:true});if(T>18.4)huntEnd()
 }
 // The shark itself: nose along its axis, thrashing while it can.
 if(H.prey){const m=P,wag=T>4.75?.34*sin(T*15)*(1-smoothstep(T,9.4,11)):.1*sin(T*9);_ax.copy(H.axis);_ay.copy(H.up).addScaledVector(_ax,-H.up.dot(_ax)).normalize();_az.crossVectors(_ax,_ay);m.quaternion.setFromRotationMatrix(_m.makeBasis(_ax,_ay,_az));m.position.copy(S);m.rotateY(wag);m.visible=S.y>-9}
 return {turn,rage,jaw}
}
// An arm laid round something long: up beside it, then over and round.
function wrapArm(J,L,at,axis,s,side,r){
 const out=_hr.crossVectors(axis,_worldUp).normalize().multiplyScalar(side),q=at.clone().addScaledVector(axis,s).addScaledVector(out,r),mid=q.clone().lerp(J.at,.45).addScaledVector(out,.8);
 laidArm(J,L,[mid,q],{curl:min(.95,L.link/r),round:axis.clone().multiplyScalar(-side),turns:.95})
}
// ---- The two rulers of the lake.
const _coil=Array.from({length:SPINE},()=>vec());
function clashBegin(){
 const H=prowl,b=beast,way=forward(H.dir);b.model??=mythModel();if(!b.model.root.parent)scene.add(b.model.root);b.state='clash';b.t=0;b.fade=1;b.jaw=b.flare=0;for(let i=0;i<SPINE;i++)b.nodes[i].copy(H.at).addScaledVector(way,-34-i*LINK).setY(-1.6);b.last=null
}
// It swims in, winds itself round the squid with its head high, and strikes down at it again and again. The loser is thrown off or dragged under.
function clashSerpent(dt){
 const H=prowl,b=beast,M=b.model,T=H.t,n=b.nodes,J=jaeger.body,h=min(dt,.05),e=k=>1-exp(-h*k),way=forward(H.dir),turn=T*.55+H.dir,grip=smoothstep(T,3.4,5.4),end=smoothstep(T,13,14.6),won=H.win<0;b.t+=h;
 const strike=pow(max(0,sin(T*2.7)),8)*grip*(1-end),mid=J.at,sink=won?smoothstep(T,16.2,18.4)*9:end*11;let jaw=.2,flare=.3;
 for(let i=0;i<SPINE;i++){
  const o=_coil[i];
  if(T<3.6){const s=(T-3.6)*8.4-i*LINK;o.copy(H.at).addScaledVector(way,s-2.6).addScaledVector(right(H.dir),1.1*sin(s*.42)*smoothstep(i,0,6)).setY(-.35+.5*sin(s*.55))}
  else{
   const c=won&&T>13?H.at:mid;
   if(i<10){const k=i/9,a=turn+k*1.1,r=lerp(5-3*strike,4.5,k);o.set(c.x+cos(a)*r,lerp(6.4+.5*sin(T*1.3)-3.4*strike+(won?end*1.2:0),1.5,pow(k,.85)),c.z+sin(a)*r)}
   else{const a=turn+1.1+(i-9)*.215;o.set(c.x+cos(a)*4.6,1.5-(i-9)*.13,c.z+sin(a)*4.6)}o.y-=sink
  }
  n[i].lerp(o,e(T<3.6?14:lerp(2.2,7,grip)))
 }
 for(let i=1;i<SPINE;i++){_hp.subVectors(n[i],n[i-1]);if(_hp.lengthSq()<1e-6)_hp.set(0,-1,0);n[i].copy(n[i-1]).addScaledVector(_hp.normalize(),LINK)}
 if(T>3.6){jaw=won&&end>.4?1:.45+.5*strike+.2*sin(T*3);flare=1;_face.copy(won&&end>.3?forward(angle(H.at,player.pos)).setY(.25):_hp.subVectors(mid,n[0]).setY(-1.2)).normalize()}else _face.subVectors(n[0],n[2]).normalize();
 b.gaze.lerp(_face,e(6)).normalize();_face.copy(b.gaze);b.jaw=damp(b.jaw,jaw,8,h);b.flare=damp(b.flare,flare,4,h);b.shape.forEach((o,i)=>o.copy(n[i]));b.head.copy(n[0]);b.mouth.copy(n[0]).addScaledVector(_face,2.72);b.speed=T<3.6?7:3;
 M.root.visible=n[0].y>-7||n[14].y>-7;if(M.root.visible){poseMythModel(M,b.shape,{face:_face,jaw:b.jaw,flare:b.flare,rear:grip});mythFoam(h)}
}
function clashSwim(b,J,h,f,u,T,once){
 const H=prowl,g=_jg,won=H.win>0,end=smoothstep(T,13,14.4),grip=smoothstep(T,3.7,5.2),n=beast.nodes;let turn=3,jaw=.6+.4*sin(T*6);g.copy(H.at);
 once(0,3.7,()=>{for(const k of [-2,1])burst(H.at.clone().add(vec(k,0,k)),6,{quiet:k<0});farSfx('slam',1.3);farSfx('roar',1.2);alarmBirds(H.at,140)});for(let i=0;i<6;i++)once(1+i,5+i*1.35,()=>{burst(H.at.clone().add(vec((random()-.5)*6,0,(random()-.5)*6)),3.4,{crown:i%2>0});farSfx(['shriek','roar','slam'][i%3],1.1)});
 once(7,13.1,()=>{farSfx(won?'shriek':'roar',1.4);for(const k of [-2,0,2])burst(H.at.clone().add(vec(k,0,-k)),5.6,{quiet:true})});
 once(8,15.4,()=>{game.reign=clamp((game.reign||0)+(won?1:-1),-3,3);if(won&&game.reign<=0)game.reign=1;if(!won&&game.reign>=0)game.reign=-1;save();announce(won?'Jäger drags the Undertow under   ·   The lake is Jäger’s':'The Undertow throws Jäger off   ·   The lake is the Undertow’s',6)});
 if(T<3.7){g.addScaledVector(forward(H.dir),lerp(46,5,smoothstep(T,0,3.7)));g.y=lerp(-8,-5,smoothstep(T,1,3.6));squidGo(J,g,10,h,{stroke:.3,quick:4,near:3});keepUnder(J);f.subVectors(H.at,J.at);f.y=.1;squidArms(J,{flare:.3,curl:.1,tip:.3,wave:.2,beat:3});return {turn:4,rage:.8,jaw}}
 // Under water inside the serpent's coils. Its arms stand out of the sea and close round the serpent from below.
 if(end>.1&&!won){g.addScaledVector(forward(H.dir),20*end);g.y=lerp(-4.4,-17,smoothstep(T,13.6,16.5))}else g.y=lerp(-4.4,-19,end);squidGo(J,g,end>.1?8:3,h,{quick:3,climb:4.6});keepUnder(J);
 const side=sqrt(1-H.lean*H.lean),w=(1-end)*grip;f.copy(forward(H.dir)).multiplyScalar(side).setY(H.lean).addScaledVector(right(H.dir),.13*sin(T*1.7)*w).addScaledVector(forward(H.dir),.12*sin(T*1.3+1)*w);u.copy(forward(H.dir+PI));if(end>.2&&!won){f.copy(J.v).negate();turn=4}
 J.limbs.forEach((L,i)=>{
  if(end>.25&&!won){looseArm(J,L,STREAM);return}
  L.stiff=2;if(L.feeler){L.want=33;const q=n[L.phi>0?2:7];wrapArm(J,L,q,_hq2.subVectors(n[L.phi>0?1:6],n[L.phi>0?3:8]).normalize().clone(),0,L.phi>0?1:-1,1.15);return}
  if(grip<.12*i){looseArm(J,L,BLOOM);return}const k=i%2?5+(i>>1):13+i*2,q=n[k];wrapArm(J,L,q,_hq2.subVectors(n[k-1],n[k+1]).normalize().clone(),0,i%4<2?1:-1,girthAt(k/(SPINE-1))+.4)
 });if(T>19)huntEnd();return {turn,rage:1,jaw}
}
