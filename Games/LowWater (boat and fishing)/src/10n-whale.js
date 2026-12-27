// The sperm whale. It hunts, and nothing tells anyone but one line at the top of the screen. The first time that is all: for three minutes nothing else in the lake dares
// to move. The second time it can be seen far off, breathing out a column of water as high as a tower. From the third time on it comes up out of nowhere, rams the
// boat, slides through under her with its whole length, and goes round her in wide, uneven circles between one run and the next. No line holds it. Only the net of
// the Beast Catcher does (10m-net.js), and then it drags the ship about for a minute until it is spent. Its body is in 08i-whale.js.
const WHALE=75,whale={state:'away',t:0,wait:600,n:0,model:null,body:whaleState(),truce:-1,runs:0,most:3,h:0,w:0,v:0,vy:0,p:0,roll:0,rise:0,spin:1,lock:false,aim:0,blow:9,mood:'',moodFor:0,wash:null,towed:0,rope:60,said:0,beats:0,cm:0,click:0};
const isWhale=f=>f?.def?.id===WHALE,whaleNear=()=>!['away','watch','spout'].includes(whale.state);
// While it watches, and for three minutes from the moment it began to, nothing else comes near the boat.
const TRUCE=180,truce=()=>whale.state!=='away'||simTime<whale.truce;
function whaleTo(s){whale.was=whale.state;whale.state=s;whale.t=0;whale.said=0}
const whalePause=()=>(free()||game.mode==='Arcade'?[70,120,150]:[260,300,340])[min(2,game.whaleSeen)]*(1+.7*random())*(game.records[WHALE]?1.8:1);
function whaleReset(){
 const b=whale;b.model??=whaleModel();if(!b.model.root.parent)scene.add(b.model.root);Object.assign(b,{state:'away',t:0,truce:-1,wait:whalePause(),runs:0,wash:null,towed:0});b.model.root.visible=false;b.body.at.set(0,-200,0);hideOmen()
}
// ---- The one sign it gives.
let omenOff=0;
function hideOmen(){omenOff=0;$('omen').classList.remove('on')}
function observe(){$('omen').textContent="It's observing you.";$('omen').classList.add('on');omenOff=7.5}
// Deep under the boat, and nearly everywhere round her.
function whaleRoom(){const p=boat.pos;if(depthAt(p)<34)return false;let k=0;for(let i=0;i<8;i++){const q=p.clone().addScaledVector(forward(i*PI/4),95);if(depthAt(q)>24&&!collision(q,14))k++}return k>=7}
const whaleQuiet=()=>beast.state==='away'&&jaeger.state==='away'&&angler.state==='away';
function whaleWatch(){
 const b=whale;b.n=min(3,game.whaleSeen+1);b.runs=0;b.most=3+(random()<.45?1:0);b.lead=8+6*random();b.truce=simTime+TRUCE;b.spin=random()<.5?-1:1;whaleTo('watch');observe();if(b.n<3){game.whaleSeen=b.n;save()}
}
// A place with deep water for all of its length, in view if there is one: dir is where to look first, near and far how far off.
function whalePlace(dir,near,far,least,sight){
 const p=boat.pos;let best=-1e9,at=null;
 for(let i=0;i<150;i++){
  const a=dir+(random()+random()-1)*(i<90?.75:PI),d=lerp(near,far,random()),q=p.clone().addScaledVector(forward(a),d);q.y=0;let low=99;for(let k=0;k<7&&low>least;k++){const s=k?q.clone().addScaledVector(forward(k*TAU/6),60):q;low=min(low,abs(s.x)>EDGE.x||s.z<EDGE.north||s.z>EDGE.south||collision(s,16)?0:depthAt(s))}
  if(low<least)continue;if(sight){let open=true;for(let t=.03;t<1&&open;t+=.02)if(terrain(lerp(p.x,q.x,t),lerp(p.z,q.z,t))>1.2)open=false;if(!open)continue}
  const s=-abs(wrap(a-dir))*2+min(low,80)*.01;if(s>best){best=s;at=q}
 }return at
}
// The nearest heading to h that keeps it in deep water.
function deepHead(p,h,ahead=130){
 for(const k of [0,.35,-.35,.7,-.7,1.1,-1.1,1.6,-1.6,2.2,-2.2,3]){let ok=true;for(const d of [ahead*.5,ahead]){const x=p.x+sin(h+k)*d,z=p.z-cos(h+k)*d;if(-terrain(x,z)<24||abs(x)>EDGE.x||z<EDGE.north||z>EDGE.south){ok=false;break}}if(ok)return h+k}return h
}
// ---- Decisions, thirty times a second.
function whaleThink(dt){
 const b=whale,o=boat,aboard=player.state!=='foot';
 if(b.state==='away'){
  if(!aboard||race||tourney||mode!=='playing'||!game.count&&!free()||simTime<b.truce||!whaleQuiet())return;if((b.wait-=dt)>0)return;
  if(hooked()||['biting','resolved'].includes(act())||under||showcase||panel||netBusy()||!whaleRoom()){b.wait=4;return}return whaleWatch()
 }
 const T=b.t+=dt;
 if(!aboard&&whaleNear()&&!['leave','spent'].includes(b.state)&&!netBusy())return whaleLeave();
 if((race||tourney)&&b.state!=='away'){b.wait=whalePause();b.model.root.visible=false;return whaleTo('away')}
 switch(b.state){
 case 'watch':
  if(b.n===1){if(T>TRUCE){b.wait=whalePause();whaleTo('away')}break}
  if(!aboard){if(T>TRUCE){b.wait=whalePause();whaleTo('away')}break}
  if(T>b.lead&&!hooked()&&act()!=='biting'&&!under&&!showcase){
   if(b.n===2){const q=whalePlace(look,215,330,26,true);if(!q){b.lead+=5;if(T>TRUCE)whaleTo('away');break}const a=angle(o.pos,q);Object.assign(b,{h:a+b.spin*(PI/2+.25),w:0,v:3,vy:0,p:0,roll:0,blow:1.4,beats:0});b.body.at.copy(q).setY(-26);whaleSet();whaleTo('spout');break}
   if(!whaleRoom()){b.lead+=4;if(T>TRUCE){b.wait=30;whaleTo('away')}break}
   const q=whalePlace(look,150,175,34,false)||whalePlace(look+PI,150,175,30,false);if(!q){b.lead+=4;if(T>TRUCE)whaleTo('away');break}
   if(!['idle','resolved'].includes(act()))clearLine('Line taken in');Object.assign(b,{h:angle(q,o.pos),w:0,v:7,vy:0,p:1.12,roll:0,slammed:false});b.body.at.copy(q).setY(-82);whaleSet();b.cm=round(species[WHALE].cm*(.96+.08*random()));game.whaleSeen=min(999,game.whaleSeen+1);save();whaleTo('breach');sfx('deep',.8)
  }break;
 case 'spout':if(b.beats>=5&&b.blow<-5||T>95||dist(b.body.at,o.pos)>1200)whaleTo('dive');break;
 case 'circle':
  if(dist(b.body.at,o.pos)>430){notify('You have left it behind',5);return whaleLeave()}
  if(depthAt(o.pos)<16){notify('It does not follow into the shallows',5);return whaleLeave()}
  if(dist(b.body.at,o.pos)<142&&b.mood!=='sink')b.close+=dt;if((b.close>b.moodFor||T>70)&&b.mood!=='sink'&&!['fly','drape'].includes(net.state)){whaleCharge();sfx('whale',1,dist(b.body.at,o.pos)*.3)}break;
 case 'charge':if(depthAt(o.pos)<16)return whaleCircle();break;
 case 'dive':if(T>10){b.model.root.visible=false;b.wait=whalePause();whaleTo('away')}break
 }
}
function whaleLeave(){const b=whale;if(['away','leave','dive'].includes(b.state))return;b.aim=angle(boat.pos,b.body.at);whaleTo('leave')}
function whaleCircle(){const b=whale;b.moodFor=11+8*random();b.close=0;b.mood='';b.next=9+3*random();b.R=100;b.phase=random()*TAU;if(random()<.35)b.spin*=-1;whaleTo('circle')}
// It is over, for this time.
function whaleRunDone(){const b=whale;if(++b.runs>=b.most){notify('It has had enough   ·   Hull '+round(hullOf())+'%',6);save();return whaleLeave()}whaleCircle()}
// A heading that keeps it R metres off the boat: if the one it wants leads closer by, it goes past on the side it is already on.
function wideOf(b,to,R){
 const d=dist(b.body.at,boat.pos),a=angle(b.body.at,boat.pos),e=wrap(to-a),least=d>R?Math.asin(R/d):PI/2+.5*(1-d/R);if(abs(e)<least)to=a+(e<0||!e&&b.spin<0?-least:least);
 // Coming about, it swings its nose away from the boat and never across her.
 const turn=wrap(to-b.h),side=wrap(a-b.h);return d<R*2.1&&turn*side>0&&abs(turn)>abs(side)-.2?b.h-Math.sign(turn)*1.2:to
}
// ---- Movement, once a frame.
const _wf=vec(),_wu=vec(),_ww=vec(),_wn2=vec();
// Turned to where h, p and roll say at once.
function whaleSet(){const b=whale,W=b.body;b.solidAt=-1;whaleAim(b);squidTurn(W,_wf,_wu,1e3,1);W.curl[0]=W.curl[1]=0}
function whaleAim(b){const c=cos(b.p);_wf.set(sin(b.h)*c,sin(b.p),-cos(b.h)*c);_wu.set(0,cos(b.roll),0).addScaledVector(right(b.h),sin(b.roll))}
// It answers its helm like a ship: w is how fast it comes round, and the whole body lies along the curve.
function whaleGo(b,dt,{to=b.h,v=8,y=-8.6,roll=0,turn=1,climb=4,quick=.7}={}){
 const W=b.body,most=clamp(b.v/50,.05,.3)*turn;b.w=damp(b.w,clamp(wrap(to-b.h)*1.1,-most,most),1.5,dt);b.h+=b.w*dt;b.v=damp(b.v,v,quick,dt);b.vy=damp(b.vy,clamp((y-W.at.y)*.95,-climb,climb),1.7,dt);const was=b.p;b.p=damp(b.p,clamp(atan2(b.vy,max(7,b.v))*.75,-.6,.6),2.2,dt);b.roll=damp(b.roll,roll-b.w*.7,1.5,dt);
 W.v.set(sin(b.h)*b.v,b.vy,-cos(b.h)*b.v);W.at.addScaledVector(W.v,dt);b.bow=(b.p-was)/max(dt,1e-4)
}
function whaleSwim(dt){
 const b=whale,W=b.body,M=b.model,o=boat;if(omenOff>0&&(omenOff-=dt)<=0)hideOmen();if(!M)return;if(['away','watch'].includes(b.state)){if(!b.warm)M.root.visible=false;return}
 const h=min(dt,.05),T=b.t,d=dist(W.at,o.pos),to=angle(W.at,o.pos);let jaw=.03,stare=.35,effort=1,wag=null,curl=null,seen=true;W.gaze=player.pos;
 if(b.state==='spout'){
  // Far off, on its way across the view. It lies a little higher whenever it breathes out.
  b.blow-=h;if(b.blow<0&&b.beats<5){b.blow=11+3*random();b.beats++;whaleBlow(1,d)}whaleGo(b,h,{to:deepHead(W.at,b.h),v:3.4,y:b.blow>9||b.blow<1?-9.4:-11.2,climb:2});W.gaze=null
 }else if(b.state==='breach'){
  // Straight up out of the deep, as far as the flippers, and over on its belly. Before that the water only heaves.
  const s=T-1.5,air=max(0,s);if(s<0){W.at.y=lerp(-82,-49,smoothstep(T,0,1.5)**1.4);if(random()<h*26){const a=random()*TAU,r=14*sqrt(random()),n=noseOf(_ww);burst(vec(n.x+cos(a)*r,0,n.z+sin(a)*r),1.6+2.8*T,{crown:random()<.2,quiet:random()<.75})}b.p=1.12}
  else{
   W.at.y=max(-49+27*air-4.9*air*air,-14);b.p=1.12-1.08*smoothstep(air,2,4.7)-.1*smoothstep(air,4.4,5.4);b.v=damp(b.v,8,1,h);
   if(!b.out){b.out=true;const n=noseOf(_ww);spout(n.x,n.z,.42,{wide:.75,long:1.1});sfx('whaleout',1.2);sfx('burst',5);shake=max(shake,.07);alarmBirds(n,420);slowUntil=performance.now()+1500;alarm('It is coming for you',4);const a=angle(player.pos,W.at);if(lookingOn()&&now-lastLook>.5)look+=wrap(a-look)*.6}
   if(air<3.4&&random()<h*30){const q=whalePoint(W,random()*16,(random()-.5)*5,(random()-.5)*5,_ww);for(let i=0;i<8;i++)drop(q.x+random()*2,q.y-random()*3,q.z+random()*2,(random()-.5)*5,-2-3*random(),(random()-.5)*5,-(.5+.8*random()))}
   if(!b.slammed&&b.p<.2){b.slammed=true;b.out=false;for(const [k,q,w]of [[2,.75,.8],[12,.95,1],[22,.7,.9]]){const p=whalePoint(W,k,0,0,_ww);spout(p.x,p.z,q,{wide:w,long:.7});ringUp(p.x,p.z,7+3*q,17*q)}for(let i=0;i<12;i++){const p=whalePoint(W,random()*26,0,(i%2?1:-1)*(2+2*random()),_ww);burst(vec(p.x,0,p.z),4+2.5*random(),{quiet:i>1})}sfx('slam',2);sfx('whaleout',.8);shake=max(shake,.11);wet=max(wet,.5);whaleWash(W.at,1.5)}
   if(air>6)whaleCharge(2)}
  W.at.addScaledVector(forward(b.h),(s<0?2:7)*h);b.w=0;b.roll=damp(b.roll,.22*b.spin*smoothstep(air,1.4,3.6),2,h);curl=[-.006*smoothstep(air,1,3),0];wag=1.3;jaw=.5*smoothstep(air,.3,1.6)*(1-smoothstep(air,4,5.2));stare=1
 }else if(b.state==='circle'){
  // Wide of her and never twice the same way: now nearer, now farther, now under water, now the other way round.
  // It does not see the net coming: what it has begun it goes on with until that is down.
  if((b.mood==='sink'||!net.held&&!['fly','drape'].includes(net.state))&&(b.next-=h)<0){b.next=5+5*random();const r=random();b.mood=r<.26?'sink':r<.44?'near':r<.62?'far':r<.76?'turn':'look';if(b.mood==='look')b.next+=3;if(b.mood==='turn')b.spin*=-1}
  const R=clamp((b.mood==='near'?78:b.mood==='far'?126:100)+18*sin(T*.31+b.phase)+9*sin(T*.77+b.phase*2),74,150);b.R=damp(b.R,R,.5,h);
  const a=angle(o.pos,W.at),q=o.pos.clone().addScaledVector(forward(a+b.spin*.52),b.R),down=b.mood==='sink',v=d>R+36?16:b.mood==='far'?14:b.mood==='look'?8:11;
  whaleGo(b,h,{to:wideOf(b,deepHead(W.at,angle(W.at,q),90),72),v,y:down?-31:b.mood==='look'?-5+.35*sin(T*.7):-8.7+.9*sin(T*.7),climb:down?7:6,turn:d>R+36?1.8:1.25,roll:-b.spin*(b.mood==='look'?1.32:.1)});b.blow-=h;if(b.blow<0&&W.at.y>-11){b.blow=9+6*random();whaleBlow(.75,d)}stare=b.mood==='look'?.9:.45;effort=1.1;whaleFoam(b,h);bodyHold(h)
 }else if(b.state==='charge'){
  // First out for room, then round until its brow points at her, and then in. It follows her as far as something that size can, up to the last moment.
  const e=wrap(to-b.h),nose=d-WPIV*WH;if(b.leg===0&&(d>158||T>16))b.leg=1;if(b.leg===1&&abs(e)<.12)b.leg=2;if((b.click-=h)<0){b.click=clamp((d-45)/260,.045,.5);sfx('whaleclick',clamp(1.4-d/220,.4,1.1))}
  if(b.leg===0){whaleGo(b,h,{to:wideOf(b,deepHead(W.at,to+PI+b.spin*.5,90),72),v:14,y:-9,turn:1.4});bodyHold(h)}else if(b.leg===1){whaleGo(b,h,{to,v:10,y:-8.8,turn:1.9});bodyHold(h)}else{if(nose>16)b.aim=to;whaleGo(b,h,{to:b.aim,v:21,y:-8.2+.6*sin(T*1.5),turn:nose>60?.8:.42,quick:.8})}effort=1.5;stare=1;jaw=.34*smoothstep(150-d,20,70);whaleFoam(b,h,1.8);
  const G=whaleFront(b,_wn2);if(G.gap<.6&&abs(G.off)<9+G.e2){whaleShove(b,G);whaleStrike(G)}else if(b.leg>1&&G.along<WPIV*WH-14||T>40){if(b.leg>1&&lookingOn())notify('It goes past',2.4);whaleCircle()}
 }else if(b.state==='push'){
  // It carries her along in front of its brow, and sinks away under her while it does.
  whaleGo(b,h,{to:b.aim,v:12,y:T<1.1?-7.4:-(whaleRow('up',.05)*WH+o.draft+3.2),climb:T<1.1?2:5,quick:.4});if(T<1.1)b.p=max(b.p,-.015);jaw=.12;effort=1.2;stare=1;const G=whaleFront(b,_wn2),f=forward(b.h);
  whaleShove(b,G);
  o.a+=clamp(wrap(b.h+PI/2*b.lean-o.yaw),-1,1)*h*1.7;const k=clamp(5.2/o.beam,.55,1.1),e=smoothstep(T,0,.25);o.load=.2*k*e*sin(T*8.5)-.05*b.lean;o.dip=.1*k*e*sin(T*6.7+1);shake=max(shake,.017);wet=max(wet,.3);
  if(random()<h*34){const s=random()<.5?-1:1,q=o.point(s*o.beam*(.5+.4*random()),(random()-.5)*o.len);burst(q,1.8+2.4*random(),{vx:f.x*4,vz:f.z*4,crown:random()<.25,quiet:random()<.8})}
  const top=whalePoint(W,2.2,whaleRow('up',.05),0,_ww).y;if(top<keelOf(o)-.35||T>4){whaleTo('under');b.said=0;b.knock=0}
 }else if(b.state==='under')whaleUnder(b,h,T);
 else if(b.state==='tail'){
  // The flukes come up behind the boat and strike the water.
  whaleGo(b,h,{to:b.aim,v:11,y:-13,climb:5});curl=T<1?[.034*smoothstep(T,0,.9),0]:[lerp(.034,-.012,smoothstep(T,1.05,1.5)),0];W.fluke=damp(W.fluke,T<1.1?.7:-.5,7,h);wag=.3;
  if(!b.said&&T>1.42){b.said=1;const q=whalePoint(W,41,0,0,_ww);q.y=0;spout(q.x,q.z,.36,{wide:1.2,long:.35});for(let i=0;i<7;i++)burst(q.clone().add(vec((random()-.5)*26,0,(random()-.5)*10)),4+2*random(),{quiet:i>0});sfx('slam',2);sfx('slap',1.4);shake=max(shake,.08);whaleWash(q,1.6);wet=max(wet,.4)}
  if(T>2.4)whaleRunDone()
 }else if(b.state==='leave'){whaleGo(b,h,{to:deepHead(W.at,b.aim),v:10,y:-8.8});whaleFoam(b,h);bodyHold(h);if(T>4.5||d>240)whaleTo('dive')}
 else if(b.state==='dive'){
  // Down by the head. The back rolls over, the flukes stand up against the sky, and slide under.
  const y0=b.t0?.y??0;if(!b.t0||b.t0.of!==b){b.t0={of:b,y:W.at.y}}b.p=-1.22*smoothstep(T,.2,4.6);const lift=15*smoothstep(T,1.6,4.6)-70*smoothstep(T,5,9.4)**1.5;b.w=damp(b.w,0,1,h);b.v=damp(b.v,4,.6,h);W.at.addScaledVector(forward(b.h),b.v*cos(b.p)*h);W.at.y=lerp(b.t0.y,-6-(WLONG*.95-WPIV)*WH*sin(-b.p)+lift,smoothstep(T,0,1.6));b.roll=damp(b.roll,0,1,h);curl=[-.012*sin(PI*smoothstep(T,.4,5)),0];wag=.35;W.fluke=damp(W.fluke,.25,1.5,h);effort=.5;stare=.2;
  if(T>4&&T<8&&random()<h*14){const q=whalePoint(W,40,0,(random()-.5)*8,_ww);if(q.y>0)for(let i=0;i<5;i++)drop(q.x,q.y-random()*2,q.z,(random()-.5)*2,-1,(random()-.5)*2,.02+.03*random())}if(T>7.2&&!b.said&&d<500){b.said=1;const q=whalePoint(W,40,0,0,_ww);burst(vec(q.x,0,q.z),4,{quiet:d>200})}
 }else if(b.state==='net')whaleFight(b,h,T,o);
 else if(b.state==='spent'){
  // Worn out: over on its side, breathing slowly.
  const y=-7.6+.5*sin(T*.6);b.v=damp(b.v,0,.9,h);b.w=damp(b.w,0,1,h);b.p=damp(b.p,-.02,1,h);b.h+=(b.turn||0)*h;b.vy=damp(b.vy,(y-W.at.y)*.8,1.5,h);W.at.x+=sin(b.h)*b.v*h+(b.dx||0)*h;W.at.z+=-cos(b.h)*b.v*h+(b.dz||0)*h;W.at.y+=b.vy*h;b.twitch=max(0,(b.twitch||0)-h);b.roll=damp(b.roll,.85*b.lean+.12*b.twitch*sin(T*9),.8,h);wag=.15+1.4*min(1,b.twitch);effort=.35+2*min(1,b.twitch);jaw=.16+.04*sin(T*.7)+.2*min(1,b.twitch);stare=.12;curl=[0,.008*b.lean];b.dx=b.dz=b.turn=0;if(!showcase)bodyHold(h);
  if((b.blow-=h)<0&&!showcase){b.blow=7+3*random();whaleBlow(.16,d,.6)}
 }
 // How the boat answers a wave it has made.
 const w=b.wash;if(w){w.t+=h;if(w.t>0){const e=exp(-w.t*.55)*w.k*clamp(4.4/o.beam,.5,1.15);o.load=lerp(o.load,.17*e*sin(w.t*2.5)*w.s,.5);o.dip=lerp(o.dip||0,.1*e*sin(w.t*2.5+.5)*w.f,.5);if(w.t<.2)o.vy=max(o.vy,1.1*w.k);if(w.t>6)b.wash=null}}
 whaleAim(b);squidTurn(W,_wf,_wu,b.state==='breach'||b.state==='dive'?12:7,h);const v=max(5,b.v);curl??=[clamp((b.bow||0)/v*WH,-.02,.02),clamp(b.w/v*WH*.95,-.036,.036)];W.curl[0]=damp(W.curl[0],curl[0],2.6,h);W.curl[1]=damp(W.curl[1],curl[1],1.5,h);
 W.beat+=h*(.5+.105*b.v)*effort;W.wag=damp(W.wag,wag??(.75+.075*b.v),1.3,h);if(!['tail','dive'].includes(b.state))W.fluke=damp(W.fluke,.4*cos(W.beat-WLONG*.115+.7)*min(1,W.wag/1.4),6,h);W.jaw=damp(W.jaw,jaw,4,h);W.stare=damp(W.stare,stare,2,h);W.flip[0]=damp(W.flip[0],.28+.12*sin(T*.8)+.5*abs(b.w),2,h);W.flip[1]=damp(W.flip[1],.2*sin(T*.8+1)-b.w*.8,2,h);
 for(const i of M.iron){let k=0;if(['push','under','tail'].includes(b.state)){const q=hullOff(whalePoint(W,i.s,i.y,i.z,_ww));k=1-smoothstep(q.gap,2,10)}i.flat=damp(i.flat||0,k,k>(i.flat||0)?14:2,h)}
 M.root.visible=seen&&(W.at.y>-72||b.state!=='away');if(M.root.visible)poseWhaleModel(M,W)
}
const noseOf=out=>whalePoint(whale.body,0,0,0,out),keelOf=o=>o.pos.y-o.draft-abs(o.roll)*o.beam*.42-(o.sunk||0);
// Where the flat of its brow stands against the side of the boat: how far off, and how far to one side.
function whaleFront(b){const o=boat,f=forward(b.h),dx=o.pos.x-b.body.at.x,dz=o.pos.z-b.body.at.z,F=forward(o.yaw),along=dx*f.x+dz*f.z,c=abs(f.x*F.x+f.z*F.z),s=sqrt(max(0,1-c*c)),e=c*o.len*.485+s*o.beam*.485;const brow=WPIV*WH*cos(b.p)+.16*WH*(1+clamp((.9-b.body.at.y-WPIV*WH*sin(b.p))/WH,-1,4));return {along,off:dx*cos(b.h)+dz*sin(b.h),gap:along-brow-e,e,e2:s*o.len*.485+c*o.beam*.485}}
// The hull never gets into its brow: she is moved along with it.
function whaleShove(b,G){if(G.gap>=.45)return;const o=boat,f=forward(b.h),m=.45-G.gap;for(const p of [o.pos,o.old]){p.x+=f.x*m;p.z+=f.z*m}const u=o.v.x*f.x+o.v.z*f.z;if(u<b.v){o.v.x+=f.x*(b.v-u);o.v.z+=f.z*(b.v-u)}}
function whaleStrike(G){
 const b=whale,o=boat,f=forward(b.h),l=o.local(vec(o.pos.x-f.x*G.e,0,o.pos.z-f.z*G.e)),s=l.x<0?-1:1,z=clamp(l.z,-.4*o.len,.4*o.len);b.lean=wrap(o.yaw-b.h)>0?1:-1;b.aim=b.h;whaleTo('push');mythBlow(1.35,l.x||.1,z,'ram');hurt(1.7,0,s,z);shake=max(shake,.14);sfx('slam',2);sfx('crunch',1.1);sfx('whale',1.2);slowUntil=performance.now()+420;o.anchor=false;spout(o.pos.x-f.x*(G.e+3),o.pos.z-f.z*(G.e+3),.26,{wide:.9,long:.4});if(player.state==='deck'){player.v.x+=(random()-.5)*3}alarm('It has rammed the boat',2.6)
}
// All of it goes through under the keel, close enough to feel. Whatever part of it is under her is held just clear of the hull.
function whaleUnder(b,h,T){
 const W=b.body,o=boat,f=forward(b.h),along=(o.pos.x-W.at.x)*f.x+(o.pos.z-W.at.z)*f.z,s=WPIV-along/WH,F=forward(o.yaw),half=(abs(f.x*F.x+f.z*F.z)*o.len*.5+o.beam*.5+3)/WH;let room=1e9;
 for(let k=-1;k<=1;k+=.25){const q=clamp(s+k*half,.8,WLONG*.97),t=q/WLONG;room=min(room,keelOf(o)-whalePoint(W,q,whaleRow('up',t)+(t>.6&&t<.93?.5:abs(t-.327)<.035?.42:.14),0,_ww).y)}
 whaleGo(b,h,{to:b.aim,v:16,y:W.at.y+clamp((room-.8)*3,-9,2.4),climb:9});if(room<.35)W.at.y-=(.35-room)*min(1,h*14);
 const e=smoothstep(T,0,.5)*(1-smoothstep(s,WLONG-4,WLONG+3)),k=clamp(5/o.beam,.5,1.15),w=T*6.3;o.load=.27*k*e*(sin(w)*.75+.25*sin(w*2.7+1));o.dip=.13*k*e*sin(w*.61+.8);o.a+=(cos(w*.8)*1.5*e*k-o.a)*min(1,h*5);o.swell=damp(o.swell||0,(.8+.5*sin(T*3.1))*e,3,h);const u=o.v.x*f.x+o.v.z*f.z;if(u<3*e){o.v.x+=f.x*h*5;o.v.z+=f.z*h*5}shake=max(shake,.016*e);
 if(floor(w/PI)!==b.knock){b.knock=floor(w/PI);const side=b.knock%2?1:-1;if(e>.4){sfx(['scrape','creak','grind','thud'][b.knock%4],.9);overRail(side,.9);if(b.knock%5===2)hurt(.8,2,side,(random()-.5)*o.len*.5)}}
 // The hump and the knuckles of its back go by one after another.
 const n=s>26?1+floor((s-29.2)/1.275):0;if(s>26.6&&n!==b.bump&&n<9){b.bump=n;o.vy=max(o.vy,1.5);o.toss=1.2;shake=max(shake,.035);sfx('thud',1)}
 if(random()<h*26*e){const q=o.point((random()<.5?-1:1)*o.beam*(.55+.9*random()),(random()-.5)*o.len*1.2);burst(q,1.2+2*random(),{crown:false,quiet:random()<.85})}
 if(s>WLONG+5||T>16){b.bump=-1;whaleTo('tail')}
}
function whaleCharge(leg=0){whale.leg=leg;whaleTo('charge')}
const whaleWash=(at,k)=>{const o=boat,l=o.local(at),d=max(6,dist(at,o.pos));whale.wash={t:-max(0,d-45)/22,s:clamp(l.x/d,-1,1)||.4,f:clamp(l.z/d,-1,1),k:k*clamp(60/d,.4,1)}};
// Foam along its sides, and a bow wave when it is in a hurry.
function whaleFoam(b,h,k=1){
 const W=b.body;if(W.at.y<-13)return;b.foam=(b.foam||0)-h;if(b.foam<0){b.foam=.07;for(const s of [-1,1])for(const u of [1.5,14,27]){const q=whalePoint(W,u,1.2,s*whaleRow('wide',u/WLONG),_ww);wake.push([q.x,q.z,now,-W.f.x,-W.f.z,1,(u<2?3.4:2.2)*k])}}
 if(random()<h*(3+b.v*.9)*k){const s=random()<.5?-1:1,q=whalePoint(W,random()*3,0,s*(.6+1.6*random()),_ww),r=W.r;burst(vec(q.x,0,q.z),(1.4+1.8*random())*k,{vx:r.x*s*3+W.v.x*.5,vz:r.z*s*3+W.v.z*.5,crown:false,quiet:random()<.8})}
}
// It breathes out: a column of water that stands for a moment and falls. The sound takes its time to get here.
function whaleBlow(k,d,loud=1){
 const W=whale.body,q=whalePoint(W,.9,whaleRow('up',.02),-.9,_ww),f=W.f;spout(q.x,q.z,k,{wide:.15,long:1.6,lx:f.x*.07,lz:f.z*.07});if(k>.5)spout(q.x,q.z,k*.86,{wide:.33,long:2.1,lx:f.x*.1,lz:f.z*.1});for(let i=0;i<5;i++)burst(vec(q.x+(random()-.5)*5,0,q.z+(random()-.5)*5),1+3*k*random(),{crown:false,quiet:true});sfxLater('blow',loud*clamp(1.25-d/900,.35,1.1),d)
}
const sfxLater=(id,k,d)=>{const at=loadId;setTimeout(()=>{if(mode==='playing'&&!panel)sfx(id,k,d*.05)},min(4e3,d/340*1000))};
// The boat cannot sail through it.
const bodyHold=h=>bodyBerth(whaleSections(whale.solid??=sections()),h);
function whaleSections(S){
 const W=whale.body;whalePoint(W,0,0,0,S.at);S.f.copy(W.f);S.from=0;S.to=WLONG*.95*WH;
 for(let i=0;i<SECT;i++){const s=lerp(0,WLONG*.95,i/(SECT-1)),t=s/WLONG,o=whaleSpine(W,s,_wo),k=i?1:.55;S.c[i].copy(W.at).addScaledVector(W.f,o.c.x*WH).addScaledVector(W.u,o.c.y*WH).addScaledVector(W.r,o.c.z*WH);S.y[i].set(0,0,0).addScaledVector(W.f,o.y.x).addScaledVector(W.u,o.y.y).addScaledVector(W.r,o.y.z);S.z[i].set(0,0,0).addScaledVector(W.f,o.z.x).addScaledVector(W.u,o.z.y).addScaledVector(W.r,o.z.z);S.up[i]=whaleRow('up',t)*k*WH;S.down[i]=whaleRow('down',t)*k*WH;S.wide[i]=whaleRow('wide',t)*k*WH}
 return S
}
// ---- In the net. For a minute it tows the ship wherever it likes, sounds, rolls over and beats the water beside her bow, a little weaker every time.
function whaleFight(b,h,T,o){
 const W=b.body,bound=net.state==='fight';if(bound)b.towed+=h;const t=b.towed,left=1-smoothstep(t,40,60),str=bound?1-.72*smoothstep(t,6,60):.5,wild=sin(t*.83+b.phase)+.6*sin(t*1.9);
 const away=angle(o.pos,W.at),aim=deepHead(W.at,away+.62*sin(t*.23+b.phase)+.4*sin(t*.57)),deep=max(0,sin(t*.36+1.1))**3;whaleGo(b,h,{to:aim,v:(bound?5.4+6.2*str*(.55+.45*sin(t*.9)):7),y:-8.6-17*deep*str,climb:7,turn:1.5,roll:.95*str*max(0,sin(t*.47))**2*sin(t*1.3)});b.effortNow=1.2+1.3*str;W.wag=damp(W.wag,1.6+1.5*str,2,h);W.jaw=damp(W.jaw,.3+.3*sin(t*2.1),4,h);whaleFoam(b,h,1.5);bodyHold(h);
 if(!bound)return;const tie=net.tie;if(!tie)return;const bow=o.point(0,GUN.z-3),d=dist(bow,tie),to=forward(angle(bow,tie)),pull=clamp((d-b.rope*.9)/(b.rope*.16),0,1.6),surge=pull*(.6+.4*max(0,wild));o.anchor=false;o.motor=false;o.v.addScaledVector(to,pull*9*h);if(d>b.rope*1.12){const m=(d-b.rope*1.12)*min(1,h*4);for(const p of [o.pos,o.old]){p.x+=to.x*m;p.z+=to.z*m}}
 net.pull=damp(net.pull,clamp(.3+.62*pull*(.75+.35*wild*.6)*(.55+.45*str),.12,1.15),5,h);
 // She is hauled about by the bow, and every beat of the flukes goes right through her.
 const k=clamp(6.4/o.beam,.6,1.1)*(.35+.65*str),e=smoothstep(t,0,1.5)*(1-smoothstep(t,57,60)*.6);o.load=lerp(o.load,(.21*sin(t*2.9)+.1*sin(t*6.1+1))*k*e,min(1,h*9));o.dip=lerp(o.dip||0,(-.075*surge+.075*sin(t*3.7+.6))*k*e,min(1,h*9));o.a+=.55*sin(t*2.3+.4)*k*e*h*4;shake=max(shake,(.0115+.0085*surge)*e*(.5+.5*str));dragDown(clamp(.25+.42*deep+.2*wild,0,.85)*str*e,h);
 if((b.slap=(b.slap??2)-h)<0){b.slap=lerp(3.6,1.7,str)*(.75+.5*random());const q=whalePoint(W,40.5,0,(random()-.5)*8,_ww);q.y=0;burst(q,3+3.4*str*random(),{quiet:true});spout(q.x,q.z,.05+.1*str,{wide:.8,long:.25});sfx('slap',1.2);sfx('slam',.7+.8*str);shake=max(shake,.03+.05*str);o.vy=max(o.vy,.5+1.1*str);o.toss=1;o.vr+=(random()<.5?-1:1)*.55*str;if(dist(q,o.pos)<60){wet=max(wet,.25+.3*str);overRail(random()<.5?-1:1,.6+.5*str)}if(random()<.4)hurt(.45,1,random()<.5?-1:1,-.3*o.len);if(random()<.5)sfx('whale',.7+.4*str)}
 if((b.blow-=h)<0&&W.at.y>-11){b.blow=6+4*random();whaleBlow(.2+.5*str,d)}if(random()<h*1.3)sfx('creak',.7);if(lookingOn()&&gunning()&&now-lastLook>.8)look+=wrap(angle(player.pos,tie)-look)*min(1,h*1.3);
 for(const [at,says]of [[15,'It sounds   ·   Hold on'],[33,'It is getting tired'],[50,'It has hardly any strength left']])if(t>at&&b.said<at){b.said=at;notify(says,3)}
}
// lead is how far it will have swum in t seconds if it keeps its helm where it is.
const whaleQuarry={name:'The sperm whale',fights:true,lead(t){const b=whale;let x=0,z=0;for(let i=0;i<12;i++){const h=b.h+b.w*t*(i+.5)/12;x+=sin(h)*b.v*t/12;z-=cos(h)*b.v*t/12}return {x,z}},sections:whaleSections,
 up:()=>['circle','charge','tail','leave','net','spent'].includes(whale.state)&&whale.body.at.y>-17&&!(whale.state==='circle'&&whale.mood==='sink')||whale.state==='breach'&&whale.slammed,here:()=>['breach','circle','charge','push','under','tail','leave','net','spent'].includes(whale.state),ripe:()=>!['push','under'].includes(whale.state),wild:()=>'It has slid out from under the net',
 // The net is gone, whatever the reason: it swims off.
 lost(){const b=whale;if(b.state==='net'||b.state==='spent'){b.towed=0;b.aim=b.h;whaleTo('leave')}},
 taken(){const b=whale;b.towed=0;b.phase=random()*TAU;b.lean=b.spin;whaleTo('net');sfx('whale',1.3);sfx('whaleout',.7);shake=max(shake,.05);alarm('The net is on it',3)},
 shut(){const b=whale;b.towed=0;b.said=0;b.slap=1;b.rope=clamp(netGap()+34,48,110);sfx('whale',1.2);alarm('It has the ship in tow   ·   Hold on for a minute',5)},
 done(){if(whale.towed<60)return false;const b=whale;b.twitch=0;b.blow=3;whaleTo('spent');notify('It is worn out   ·   LMB winches it in',6);sfx('deep');sfx('rare');return true},
 heave(){whale.twitch=1.7;sfx('whale',.7)},
 draw(dt,v){const b=whale,c=net.body.c[SECT*.42|0],a=angle(c,boat.pos),to=wrap(boat.yaw-b.h),e=abs(to)>PI/2?wrap(to+PI):to;b.dx=sin(a)*v;b.dz=-cos(a)*v;b.turn=clamp(e,-1,1)*.07*(v>0?1:0)},
 hud(){const t=whale.towed,left=max(0,60-t),small=t=>`<small>${t}</small>`;return ['It is towing the ship   ·   Hold on',small('Beast Catcher')+'<h3>The sperm whale</h3>'+small('Cable  '+round(100*net.pull)+'%')+gauge(min(1,net.pull),.3,.96,'#ffb74a')+small('Its strength   ·   '+Math.ceil(left)+' s')+bar(left/60,'#ff8f6a')]},
 won(){const b=whale,def=species[WHALE],cm=b.cm||def.cm;landNet({def,cm,kg:weightOf(def,cm),rare:false,legend:false},b.towed);presentNet(whaleQuarry,cm/100)},
 lay(side){const b=whale,o=boat,W=b.body;Object.assign(b,{h:o.yaw,w:0,v:0,vy:0,p:-.02,roll:.62*side,lean:side,dx:0,dz:0,turn:0,twitch:0});W.at.copy(o.pos).addScaledVector(right(o.yaw),side*(18+o.beam/2)).addScaledVector(forward(o.yaw),12).setY(-7.4);W.wag=.2;whaleSet()},
 freed(){const b=whale;b.aim=b.h;whaleTo('leave')}};
// ---- What the sonar hears of it, its shape under the water, and what the journal says.
const whaleEchoes=()=>[2,9,16,24,33].map((s,i)=>({i:i*5,pos:whalePoint(whale.body,s,0,0,vec()),cm:900,legend:true}));
function whaleShade(){
 const b=whale,W=b.body;for(let i=0;i<12;i++){const s=lerp(1.2,WLONG*.93,i/11),q=whalePoint(W,s,0,0,_ww);deep[i].set(q.x,q.z,max(.02,whaleRow('wide',s/WLONG)*WH*(1-smoothstep(q.y+whaleRow('up',s/WLONG)*WH,-4,1.5))),max(.05,-q.y))}
 for(const [i,s]of [[12,-1],[13,1]]){const q=whalePoint(W,WLONG*.965,0,s*3.2,_ww);deep[i].set(q.x,q.z,max(.02,5.4*(1-smoothstep(q.y,-9,-4))),max(.05,-q.y))}deepCount=14;lurk.set(W.at.x,W.at.z,95,.8);water.uniforms.uGlimmer.value.set(0,max(0,-W.at.y))
}
function whaleWarm(){
 const b=whale,M=b.model;if(!M||b.state!=='away')return;if(!curtain){if(b.warm){b.warm=false;M.root.visible=false}return}
 b.warm=true;const d=camera.getWorldDirection(vec()),W=b.body;Object.assign(b,{h:atan2(d.x,-d.z)+PI/2,p:0,roll:0});W.at.copy(camera.position).addScaledVector(d,150);whaleSet();M.root.visible=true;poseWhaleModel(M,W)
}
function whalePage(){
 const g=game,n=g.whaleSeen;if(!n)return heading3('World class   /   Unknown')+'<p>There are days when every other thing in the lake is gone at once, and nobody can say why.</p>';const have=g.owned.craft.includes(CATCHER)||free();
 return heading3('World class   /   Sperm whale')+`<p>${n<2?'Something has been watching you. For three minutes nothing else in the lake moved.':n<3?'A bull sperm whale of a hundred and thirty-six metres. It has been watching you, and you have seen it breathe: a column of water as high as a tower, far out.':'A bull sperm whale of a hundred and thirty-six metres, twice as long as Jäger, whose suckers have left their rings all over its head. It watches first. Then it comes up without warning, rams the boat and slides through under her.'}</p>`+
  row('It has watched you '+times(n),'The only sign it gives stands at the top of the screen   ·   Nothing else comes near for three minutes',g.records[WHALE]?'<em>Caught</em>':'')+(n<3?'':row('The great net','No line holds it   ·   Throw the net over it when it is at the surface, and hold on for a minute',have?'<em>Yours</em>':'$'+craft[CATCHER][1].toLocaleString('en-US'))+row('Where it comes','Deep, open water, at any hour   ·   It does not follow into the shallows'))
}
