// Reasons to look around: salvage adrift, the 6:17 trail, level rewards, and the small aids that carry them.
const milestones={2:['lure',6],3:['lure',9],4:['reel',1],5:['rod',2],6:['lure',10],8:['line',2],10:['mods',2],12:['lure',14],14:['rod',3],16:['craft',2],18:['reel',2],20:['lure',15],24:['line',3],28:['lure',17],32:['craft',4],36:['rod',5],40:['reel',3],43:['craft',8],45:['craft',5],48:['rod',6],50:['craft',7]};
const prizeName=([cat,id])=>cat==='craft'?craft[id][0]:cat==='mods'?upgrades[id][0]:gear[cat][id].name;
function nextMilestone(){const n=Object.keys(milestones).map(Number).find(n=>n>level());return n?'Level '+n+'  ·  '+prizeName(milestones[n]):'Every reward earned'}
function promote(){
 const to=level();if(game.rank>=to||free())return;
 const won=[];let cash=0;
 while(game.rank<to){
  game.rank++;cash+=40+game.rank*15;const m=milestones[game.rank];if(!m)continue;
  const own=m[0]==='mods'?game.mods:game.owned[m[0]];if(!own.includes(m[1])){own.push(m[1]);won.push(prizeName(m))}
 }
 game.money+=cash;sfx('rare');save();announce('Level '+to+'   ·   +$'+cash+(won.length?'   ·   '+won.join(', ')+' unlocked':''),5)
}
// News that should not talk over other news.
const newsQueue=[];
// For what cannot wait: anything still in the queue is out of date by then.
function alarm(text,seconds=4){newsQueue.length=0;notify(text,seconds)}
function announce(text,seconds=4){if(toastTimer>0||panel)newsQueue.push([text,seconds]);else notify(text,seconds)}

// ---- Salvage. Positions are fixed per region, so a recovered item stays recovered.
let salvage=[],salvageRoot=null;
const letters=[
 '“If you read this, the water came up faster than they said it would.”','“Look for the light under the north wall. It was there before the snow.”','“We count the gators each night. One of them is not a gator.”',
 '“The rock is warm at the bottom. Nobody believes me.”','“Lights out at the Cape. Something keeps pace with the ferry.”','“Do not anchor in the caldera.”'];
function scatter(){
 dispose(salvageRoot);salvageRoot=group(world);salvage=[];const r=rng(9173+region*631);
 for(let i=0;i<10;i++){
  const id=region*10+i,l=landmarks[1+i%8];let x=0,z=0,ok=false;
  for(let t=0;t<40&&!ok;t++){const a=r()*TAU,d=16+r()*48;x=l.x+cos(a)*d;z=l.z+sin(a)*d;ok=terrain(x,z)<-1.1&&!collision({x,z},3)&&hypot(x-falls.x,z-falls.z)>16}
  if(!ok||game.finds.includes(id))continue;
  const p=group(salvageRoot,x,0,z),kind=i%3,turn=r()*TAU;p.rotation.y=turn;
  if(kind===0){
   for(let k=0;k<4;k++)for(const s of [-1,1]){timber(p,0,-.24+k*.155,s*.33,.92,.14,.035,0x9c7d55);timber(p,s*.45,-.24+k*.155,0,.035,.14,.62,0x9c7d55)}
   for(let k=0;k<5;k++)timber(p,0,.31,-.27+k*.135,.92,.035,.125,0xb0905f);for(const s of [-1,1])timber(p,s*.3,.335,0,.1,.03,.68,0x7d6243);
   pipe(p,ropeMat,[[-.45,.05,.35],[0,.0,.36],[.45,.06,.35],[.5,.3,0],[.2,.36,-.1]],.014)
  }else if(kind===1){
   const glass=std(0x3f7d57,.08,.1,{transparent:true,opacity:.62});const b=group(p);b.rotation.z=1.1;b.scale.setScalar(1.5);
   cyl(b,glass,0,0,0,.055,.2,.055,18);cyl(b,glass,0,.13,0,.055,.06,.02,18);cyl(b,glass,0,.19,0,.02,.07,.02,14);cyl(b,cedar,0,.235,0,.018,.04,.02,12);cyl(b,ivory,0,-.005,0,.026,.15,.026,12);hoop(b,ropeMat,0,-.005,0,.027,.004).rotation.x=PI/2
  }else{
   box(p,std(0x9a3326,.4,.15),0,.05,0,.56,.24,.3);box(p,std(0xb5432f,.4,.15),0,.2,0,.58,.08,.32);for(const s of [-1,1])box(p,chrome,s*.17,.16,.16,.05,.07,.015);pipe(p,dark,[[-.13,.24,0],[-.11,.33,0],[.11,.33,0],[.13,.24,0]],.012)
  }
  // Lost gear carries a short flag so it can be picked out from the helm.
  if(kind!==1){rod(p,alloy,[.3,.1,-.2],[.34,1.25,-.24],.009);const f=mesh(p,geometry([.34,1.24,-.24,.34,1.02,-.24,.66,1.12,-.2],[0,1,2]),std(0xf07a2a,.7,0,{side:T.DoubleSide}));f.castShadow=false}
  batch(p);salvage.push({id,kind,p,x,z,i})
 }
}
function recover(s){
 game.finds.push(s.id);s.p.removeFromParent();s.p.traverse(o=>{if(o.geometry&&!o.geometry.keep)o.geometry.dispose()});salvage.splice(salvage.indexOf(s),1);splash(vec(s.x,0,s.z),.5,false);sfx('win');
 const spare=lures.map((l,i)=>i).filter(i=>!game.owned.lure.includes(i)&&i!==17&&lures[i].cost<=120+region*70);
 if(s.kind===2&&spare.length&&!free()){const pick=spare[(s.id*7)%spare.length];game.owned.lure.push(pick);game.xp+=50;announce('Lost tackle box   ·   '+lures[pick].name+'  +50 XP',4.5)}
 else if(s.kind===1){
  const hidden=landmarks.filter(l=>!game.discovered.includes(l.id)).sort((a,b)=>dist(a,s)-dist(b,s))[0];game.xp+=60;
  announce('Message in a bottle  +60 XP   ·   '+letters[region],6);if(hidden){game.waypoint={x:hidden.x,z:hidden.z,name:'Marked on the letter'};announce('A place is circled on the back   ·   Waypoint set',4)}
 }else{const cash=110+region*65+(s.id%4)*15;game.money+=cash;game.xp+=45;announce((s.kind?'Lost tackle box':'Supply crate')+'   ·   +$'+cash+'  +45 XP',4.5)}
 save()
}

// ---- The sixth hour. Six pieces of evidence around the flooded town.
const trail=[
 ['A snapped rod','Widow’s Jetty walkway','A heavy boat rod, broken just above the grip. The line was not cut. It was worn through, a little at a time, by something with a curved edge. Someone scratched a time into the cork: 6:17.'],
 ['The photograph','Inside the cabin at Widow’s Jetty','Blackpine, market day, 1931. Behind the crowd the river is low and clear. Under the footbridge there is a pale shape as long as the bridge is wide.'],
 ['The keeper’s journal','On the cabin table','“Again this morning. Silver, slow, once around the tower and gone. It wears a scar like a new moon. I set my watch by it now.”'],
 ['Sonar recording','Run sonar beside the Old Town Clock','One return, longer than the boat, circling the tower at walking pace. It never quite leaves the edge of the beam.'],
 ['The stopped clock','Take a close look at the tower','All four faces read 6:17. The hands are not rusted. The glass is scored from the outside.'],
 ['The wake','Be near the tower when the clock is right','Flat water, no wind. At 6:17 a single wake opened from the foot of the tower, turned once, and closed again.']
];
let relics=[],note6=null;
function plantClues(){
 relics=[];if(region)return;
 const p=group(world,-88.6,1.36,-103.2);p.rotation.y=.7;
 limbTube(p,std(0xb98f5a,.85),[[0,.035,.34],[0,.04,.12],[0,.035,-.05]],[.02,.017,.013],12,12);rod(p,dark,[0,.035,-.05],[.02,.03,-.62],.0095,.007);rod(p,dark,[.16,.02,-.7],[.62,.018,-1.32],.0065,.002);rod(p,alloy,[-.05,.03,.02],[.04,.03,.02],.032,.032,18);
 pipe(p,ivory,[[.02,.03,-.62],[.1,.012,-.55],[.2,.012,-.72],[.12,.012,-.86],[.3,.012,-.9]],.0016);batch(p);
 const q=group(world,-98.1,2.43,-102.6);q.rotation.y=.5;const f=group(q);f.rotation.x=-1.2;framed(f,0,.12,0,0,.34,.22,evidencePhoto);rod(q,cedar,[0,.0,-.1],[0,.16,-.02],.012);
 relics.push({id:0,x:-88.6,y:1.36,z:-103.2,verb:'Examine rod'},{id:1,x:-98.1,y:2.43,z:-102.6,verb:'Look at photograph'})
}
function evidencePhoto(c,w,h){
 valleyPhoto(0)(c,w,h);c.save();c.globalAlpha=.55;c.fillStyle='#efe6cf';c.beginPath();c.moveTo(w*.1,h*.84);c.quadraticCurveTo(w*.3,h*.77,w*.46,h*.83);c.lineTo(w*.51,h*.79);c.lineTo(w*.5,h*.88);c.lineTo(w*.45,h*.85);c.quadraticCurveTo(w*.28,h*.89,w*.1,h*.84);c.fill();c.strokeStyle='#5a4a35';c.lineWidth=3;c.beginPath();c.arc(w*.24,h*.835,h*.03,1.8,4.4);c.stroke();c.restore()
}
function nearRelic(){return relics.find(r=>dist(r,player.pos)<2.3&&abs(r.y-player.pos.y)<1.7)}
function learnClue(id){
 if(region||game.clues.includes(id))return;
 game.clues.push(id);game.xp+=40;sfx('rare');announce('The sixth hour   ·   '+trail[id][0]+'   ·   '+game.clues.length+' / 6',4.5);
 if(game.clues.length===6){
  if(!game.owned.lure.includes(17))game.owned.lure.push(17);game.xp+=220;const t=landmarks[2];game.waypoint={x:t.x,z:t.z,name:'Dawn, beside the tower'};
  announce('You know when and where   ·   Midnight spoon added to your tackle  +220 XP',6);if(!holds(species[54]))announce('It will take a '+rodName(species[54].rod)+' rod to hold it',5)
 }
 save()
}
function examine(r){note6=r.id;learnClue(r.id);show('note')}
function notePanel(){
 const [title,,text]=trail[note6];let image='';
 if(note6===1){const c=document.createElement('canvas');c.width=640;c.height=414;evidencePhoto(c.getContext('2d'),640,414);image=`<img class="photoThumb" alt="Old photograph of Blackpine with a pale shape in the river" src="${c.toDataURL('image/jpeg',.85)}">`}
 return boxPanel(title,image+`<p class="blurb" style="margin-top:.9em">${text}</p><div class="actions">${btn('journal','Field journal')+btn('back','Put it back','primary')}</div>`,true,'Blackpine  /  '+game.clues.length+' of 6')
}
function trailRows(){return heading3('The sixth hour   /   '+game.clues.length+' of 6')+trail.map(([name,where,text],i)=>game.clues.includes(i)?`<div class="row"><div><b>${name}</b><p>${text}</p></div></div>`:row('Missing',where)).join('')}

let secretClock=0;
function secrets(dt){
 if(mode!=='playing')return;
 for(const s of salvage){const y=wave(s.x,s.z);s.p.position.y=y+(s.kind===1?.03:.02);s.p.rotation.x=(wave(s.x,s.z+.5)-y)*1.4+.05*sin(now*1.1+s.i);s.p.rotation.z=(wave(s.x+.5,s.z)-y)*1.4+.06*sin(now*.9+s.i*2);s.p.visible=dist(s.p.position,camera.position)<420}
 if((secretClock-=dt)>0)return;secretClock=.2;
 for(const s of salvage){
  const l=boat.local(s),alongside=player.state!=='foot'&&abs(l.x)<boat.beam*.5+1.25&&abs(l.z)<boat.len*.5+1.25;
  if(alongside||dist(s,player.pos)<2.4){recover(s);break}
 }
 promote();
 if(region)return;
 const d=dist(player.pos,landmarks[2]);
 if(d<30){learnClue(4);if(sonarOn&&depthAt(player.pos)>2)learnClue(3)}
 if(signal&&d<150)learnClue(5);
}

// ---- Landing marker for newcomers. It runs the same flight model as the lure.
let castRing,castReach=0,castSpot='';
// Depth and cover at a point, in a few words.
function bottomName(u){const h=-terrain(u.x,u.z),n=structureName(structureAt(u.x,u.z));return h<.28?'land':(h<10?h.toFixed(1):round(h))+' m deep'+(n?'  ·  '+n:'')}
function aimCast(){
 const drawing=fishery.state==='aiming'&&!panel,on=drawing&&prefs.assist&&game.mode!=='Simulation';
 if(!castRing){castRing=mesh(scene,new T.RingGeometry(.86,1,56).rotateX(-PI/2),new T.MeshBasicMaterial({color:0xffcf8a,transparent:true,opacity:.75,depthWrite:false,side:T.DoubleSide}),0,0,0,false);castRing.renderOrder=9}
 castRing.visible=on;if(!drawing)return;
 if(netting()){
  // The basket goes straight down from the tip.
  const h=craneHeading(),u=craneFoot().addScaledVector(forward(h),angling.castRange(fishery.power)),bad=overHull(u)||depthAt(u)<FISHING.crane.basket.clear+.8;castReach=angling.castRange(fishery.power);castSpot=overHull(u)?'over the boat':bottomName(u);
  castRing.visible=!!on;castRing.material.color.set(bad?0xff6a4a:0xffcf8a);castRing.position.set(u.x,wave(u.x,u.z)+.09,u.z);castRing.scale.setScalar(.95);return
 }
 const A=manning()?operator():null,v=angling.castVelocity(fishery.power),u=(A?vec(A.x,A.y,A.z):player.pos.clone()).addScaledVector(forward(A?A.look:look),1.26),dt=1/60;u.y+=2.07;let land=false;
 for(let i=0;i<420;i++){angling.flyStep(u,v,dt);if(u.y<=wave(u.x,u.z))break;if(floorAt(u)>u.y||collision(u,.1)){land=true;break}}
 castReach=dist(u,player.pos);castSpot=bottomName(u);const bad=land||terrain(u.x,u.z)>-.28||overHull(u);castRing.material.color.set(bad?0xff6a4a:0xffcf8a);castRing.position.set(u.x,(bad?max(terrain(u.x,u.z),0):wave(u.x,u.z))+.09,u.z);const loose=angling.castSpread(fishery.power);castRing.scale.setScalar(.3+dist(u,player.pos)*(.008+loose*.9))
}

// ---- Loading card for the moments when a whole region is being built.
let passing=false,curtain=3;
function passage(name,fn){
 if(passing)return;
 radioAhead(6);$('loadName').textContent=name;$('loading').classList.add('show');clearInputs();passing=true;
 setTimeout(()=>{try{fn()}finally{passing=false;curtain=3}},70)
}
function liftCurtain(){if(curtain&&--curtain===0)$('loading').classList.remove('show')}

// ---- Gamepad. Sticks and buttons feed the same actions as the keyboard.
const padKeys={};let rumbleAt=0;
function padFocus(step){
 const root=panel?$('panel'):$('title'),list=[...root.querySelectorAll('button,select,input')].filter(o=>!o.disabled&&o.offsetParent),i=list.indexOf(document.activeElement);
 if(list.length)(i<0?root.querySelector('.primary')||list[0]:list[(i+step+list.length)%list.length]).focus()
}
let padId=null;
function releasePad(){
 // A release would cast, heave, or fire the net. Cancel those gestures first.
 if(padHeld.has('Mouse0')&&!keys.has('Mouse0')){
  if(fishery.state==='aiming')clearLine();
  if(gunning()){net.held=false;net.k=0}
  angling.press('reel',false)
 }
 if((padHeld.has('Mouse2')||padHeld.has('KeyF'))&&!keys.has('Mouse2')&&!keys.has('KeyF')){
  angling.unbrace();angling.input.rod=false
 }
 padHeld.clear();for(const k in padKeys)delete padKeys[k];
 usingPad=false;padId=null
}
addEventListener('gamepaddisconnected',e=>{if(padId===e.gamepad.index+'-'+e.gamepad.id)releasePad()});
function pollPad(dt){
 const g=[...(navigator.getGamepads?.()||[])].find(p=>p&&p.connected!==false);
 const id=g?g.index+'-'+g.id:null;
 if(padId!==null&&id!==padId)releasePad();
 if(!g)return;padId=id;
 const b=i=>g.buttons[i]?.pressed||g.buttons[i]?.value>.4,ax=i=>abs(g.axes[i]||0)<.14?0:g.axes[i],menu=!!panel||mode==='title',wheel=helm()&&!menu;
 const edge=(k,v,fn,off)=>{v=!!v;if(v!==!!padKeys[k]){padKeys[k]=v;if(v){usingPad=true;fn?.()}else off?.()}},bindTo=(k,v,code)=>edge(k,v,()=>{padKeys[k+'c']=code;initSound();dispatch(code,true,padHeld)},()=>dispatch(padKeys[k+'c'],false,padHeld));
 if(menu){
  edge('up',b(12)||ax(1)<-.5,()=>padFocus(-1));edge('down',b(13)||ax(1)>.5,()=>padFocus(1));
  edge('a',b(0),()=>{initSound();document.activeElement?.click?.()});edge('b',b(1),()=>panel&&dispatch('Escape',true,padHeld));edge('start',b(9),()=>panel==='pause'&&resume());return
 }
 bindTo('fw',ax(1)<-.35||wheel&&b(7),'KeyW');bindTo('bk',ax(1)>.35||wheel&&b(6),'KeyS');bindTo('lf',ax(0)<-.35,'KeyA');bindTo('rt',ax(0)>.35,'KeyD');
 if(!wheel){bindTo('cast',b(7),'Mouse0');bindTo('set',b(6),'Mouse2')}
 bindTo('a',b(0),hooked()?'KeyF':'KeyE');bindTo('b',b(1),idle()?'Space':'KeyR');bindTo('x',b(2),wheel?'KeyX':'Digit1');bindTo('y',b(3),wheel?'KeyC':idle()?'Tab':'KeyV');
 bindTo('lb',b(4),'WheelDown');bindTo('rb',b(5),'WheelUp');bindTo('back',b(8),'KeyM');bindTo('start',b(9),'Escape');bindTo('l3',b(10),'ShiftLeft');bindTo('up',b(12),'KeyF');bindTo('down',b(13),'KeyG');bindTo('left',b(14),wheel?'KeyL':'KeyQ');bindTo('right',b(15),wheel?'KeyB':'KeyP');
 const k=2.7*prefs.sensitivity*(tool===2?.31:1)*dt,x=ax(2),y=ax(3);
 if(x||y){usingPad=true;lastLook=now;if(wheel&&view===3){orbit+=x*k;orbitPitch=clamp(orbitPitch+y*k,.14,1.45)}else{look+=x*abs(x)*k;pitch=clamp(pitch-y*abs(y)*k*.8,-1.37,1.36)}}
 const c=fishery,t=c.view.touch,force=act()==='biting'&&t?t.stage==='commit'?1:t.stage==='nibble'?.32*t.k:.4*exp(-(now-t.at)*7)*t.k:hooked()?clamp((c.line_tension-.45)*1.5,0,1):0;
 if(force>.05&&now-rumbleAt>.16){rumbleAt=now;g.vibrationActuator?.playEffect?.('dual-rumble',{duration:180,strongMagnitude:force*.7,weakMagnitude:force})?.catch?.(()=>{})}
}
