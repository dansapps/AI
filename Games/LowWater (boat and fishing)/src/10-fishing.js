// Between the simulation and the player: what it may ask about the world, what the game does when it reports something, and the two buttons.
// The rules themselves are in sim/angling.js and every number is in data/fishing.json.
let showcase=null,newCatch=null,catchAngle=0,echoAlert=0,hushed=false;
const _me={},_tub={},feel={bend:0,stress:0,warn:false,payout:0,slack:0};
const angling=Angling.create(FISHING,{
 staged:true,get mode(){return game?.mode},novice:()=>!!game&&!game.count&&game.mode!=='Simulation',
 angler(){if(manning())return operator();const p=player.pos;_me.x=p.x;_me.y=p.y;_me.z=p.z;_me.look=look;_me.pitch=pitch;return _me},
 boat(){_tub.x=boat.pos.x;_tub.z=boat.pos.z;_tub.noise=boat.motor?3+min(19,boat.rpm*.003):onDeck()?1.2:0;return _tub},
 depth:(x,z)=>max(0,wave(x,z)-terrain(x,z)),surface:(x,z)=>wave(x,z),cover:structureAt,flow:currentAt,wind:windVector,conditions:waterNow,solid:(x,z,r)=>collision({x,z},r),
 blocked:u=>floorAt(u)>u.y||collision(u,.1)?'on land':u.y<boat.pos.y+boat.deck+.2&&overHull(u)?'hit the boat':null,
 route:u=>manning()?null:lineVia(u),keep:(q,room)=>keepOff(q,room),lead:(c,q,step,room)=>leadRound(c,q,step,room),leash:()=>boat.len>15?10:4,
 holds:f=>manning()||holds(f.def),boom:()=>{const k=boat.crane;return k?boat.point(k.tip.x,k.tip.z):null},shoal:(p,how)=>sendShoal(p,how),summon:(p,how)=>sendGiant(p,how),reach:f=>reachOf(f),lifts:f=>liftsFor(f),
 // The crane boat takes part of the strain and tires a big fish sooner.
 help:f=>boat.id===8&&onDeck()&&f.cm>112?{pull:.74,tire:.62,land:.45}:null,
 patrol:cruise,appeal,shy:()=>hush()||['snatch','feast'].includes(beast.state),taken:f=>mythHungry(f)&&mythSnatch(f),special:dt=>isAngler(fishery.target)?anglerFight(dt):isJaeger(fishery.target)?jaegerFight(dt):mythFight(dt)
},{random,vec:()=>vec(),strict:FIXED_SEED});
fishery=angling.s;
// The same states, grouped the way the pictures need them.
const act=()=>{const s=fishery.state;return s==='drifting'||s==='retrieving'?'soaking':s==='bite_tease'||s==='hookset'?'biting':s==='landing'?fishery.stage?fishery.stage.beat==='brace'?'brace':'lift':'fighting':s};
const idle=()=>fishery.state==='idle',hooked=()=>fishery.state==='fighting'||fishery.state==='landing',reeling=()=>angling.input.reel;
// True from letting go until the lure leaves the rod tip.
const throwing=()=>fishery.state==='airborne'&&fishery.release_in>0;
function equip(n){
 if(helm()||!idle()||manning()||gunning())return;
 tool=n===tool?0:n;notify('',0);sonarOn=tool===3;photo=tool===4;camSnap=true
}
function clearLine(message,loss=false){
 hushed=true;angling.stop('cleared');hushed=false;
 if(loss)sfx('snap');if(message)notify(message)
}
function fishingInput(button,down){
 if(!button&&down&&atCrane())return manCrane();if(!button&&down&&atLauncher())return takeLauncher();if(gunning())return netInput(button,down);
 if(tool!==1||helm()||rigger.swap)return;
 if(button===2&&down&&angling.canLand()&&craned(fishery.target))return craneLift();
 angling.press(button?'rod':'reel',down)
}
const letGo=()=>{angling.press('reel',false);angling.unbrace();if(!fishery.stage)angling.press('rod',false)};
const paces=['Dead slow','Slow','Medium','Quick','Fast'];
function turnWheel(d){
 if(tool!==1)return;angling.notch(d);sfx('notch');
 if(netting()&&hooked())notify('Winch speed  ·  '+paces[angling.retrieve],1);
 if(idle()&&!netting())notify('Reel drag  ·  '+round(angling.drag_setting*100)+'%',1)
}
// ---- What happens when the simulation reports something.
const isJaeger=f=>f?.def?.id===JAEGER,monsterFree=(f,loss)=>isAngler(f)?anglerFree(loss):isJaeger(f)?jaegerFree(loss):mythFree(loss);
const lostBecause={
 'the line broke':'The line broke   ·   Ease off when it turns red, or loosen the drag','the spool ran out':'It took every metre of line   ·   Tighten the drag before it gets that far',
 'the frayed line parted':'The line frayed and parted   ·   Keep it away from timber and rock','it spat the hook on a slack line':'It spat the hook on a slack line   ·   Reel fast when it runs at you',
 'the hook pulled out':'The hook pulled out   ·   A light hookset needs a gentle fight','it threw the hook on a tight line':'It threw the hook   ·   Let go of both buttons while it is in the air','it threw the hook':'It threw the hook'};
const cameIn={retrieved:'Line retrieved','too shallow':'Too shallow   ·   Cast a little farther','on land':'Snagged on land   ·   Aim for open water','hit the boat':'That hit the boat   ·   Cast clear of the rail','out of line':'Out of line','snapped off':'Snapped off   ·   Flick the rod to free a snag, do not pull'};
const why2=w=>w.startsWith('struck too early')?'Too soon   ·   Wait until it pulls the line away':w==='it spat the lure'?'Missed it   ·   Press RMB as soon as the line pulls away':w==='the lure was pulled away'?'You pulled it away   ·   Stop reeling at the first tap':w==='the hook did not hold'?'The hook did not hold':'';
const lookingOn=()=>prefs.assist&&game.mode!=='Simulation';
angling.hooks
 .on('onState',(next,was)=>{
  if(next==='aiming')sfx('draw');
  else if(next==='airborne'){fishery.view.let=now;sfx('cast',.35+.65*fishery.power)}
  else if(next==='hookset')sfx('swish')
 })
 .on('onCast',(power,perfect)=>{fishery.view.flick=rodKit.hung?rodKit.hang.clone():null;rodKit.reset=true;if(perfect){sfx('perfect');notify('Perfect cast',1.3)}})
 .on('onStop',(why,was,f)=>{
  if(f?.special)monsterFree(f,false);if(under)camSnap=true;under=false;dropTrophy();feel.payout=feel.stress=feel.slack=feel.bend=0;feel.warn=false;
  if(hushed)return;if(cameIn[why])notify(cameIn[why]);if(why==='snapped off'||why==='out of line')sfx('snap')
 })
 .on('onSplash',(p,k,type)=>{
  if(type==='lure'){splash(p,fishery.perfect?.4:.63);sfx('bail')}
  else splash(p,min(type==='breach'?1.66:2.1,k))
 })
 // Three touches that cannot be mistaken for each other: a tick, a tremble, and a pull.
 .on('onBiteTelegraph',(stage,k,f)=>{
  fishery.view.touch={stage,at:now,k};rodKit.nod=(stage==='tap'?.5:stage==='nibble'?.25:1.3)*(.4+.6*k);sfx(stage==='commit'?'bite':stage,k);
  if(stage==='commit'){if(fishery.pos.y>-1.6)splash(fishery.pos,.46,!under);shake=max(shake,.004)}
 })
 .on('onHookset',(q,name,f)=>{
  sfx('hook',.6+.6*q);if(f.special)return isAngler(f)?anglerHooked():isJaeger(f)?jaegerHooked():mythHooked();const big=f.def.tier>2;if(big){sfx('rare');shake=max(shake,.05)}
  notify(name+' hookset'+(big?'   ·   '+rarities[f.def.tier]+' fish on the line':q<.35?'   ·   Go easy on it':''),2.4)
 })
 .on('onBasket',(what,f,n)=>{
  if(what==='in'){sfx('tap');if(n===1&&lookingOn())notify('The first one is in   ·   RMB shuts the lid',3)}
  else if(what==='empty'){sfx('tick');notify('Nothing in it yet',1.6)}
  else if(what==='shut'){sfx('clank',.7);notify('Lid shut on '+n+' fish   ·   Hold LMB to winch up',3)}
  else if(what==='spill'){sfx('snap',.6);sfx('slap',.5);notify('The lid sprang open   ·   '+n+' left   ·   Not so fast',2.4)}
 })
 .on('onRefuse',(f,why)=>{if(netting())return;const t=why2(why);if(t){notify(t,3);if(why!=='the lure was pulled away')sfx('snap',.4)}else if(under&&lookingOn())notify(f.def.name+' '+why,2)})
 .on('onRodBendUpdate',(a,c)=>{feel.bend=a;feel.curve=c})
 .on('onLineStress',(k,warn)=>{feel.stress=k;feel.warn=warn})
 .on('onDragScream',v=>{feel.payout=v})
 .on('onSlack',k=>{feel.slack=k})
 .on('onSnag',what=>{
  sfx(what==='free'||what==='clear'?'tick':what==='debris'?'tap':'snag');
  if(what==='free')notify('Free',1.4);else if(what==='debris')notify('Weed on the lure   ·   Tap RMB to shake it off',3);
  else if(what!=='clear')notify('Snagged on '+{weed:'weeds',wood:'timber',rock:'rock'}[what]+'   ·   Let the line go slack, then tap RMB',4)
 })
 .on('onMove',(name,m,f)=>{
  fishery.view.moved=now;if(f.special)return;const k=clamp(.35+f.cm*.006,.4,1.5);
  if(name==='shake')sfx('headshake',k);else if(['away','side','dive','cover','circle','last_dive'].includes(name)&&fishery.fish_stamina>.1)sfx('run',k*.8);
  if(name==='last_dive'){notify('It saw the boat   ·   Let it go',1.8);shake=max(shake,.012)}
 })
 .on('onFishBreach',(name,height,f)=>{
  const c=fishery;shake=max(shake,.008+min(.05,f.cm*.00012)*height);burst(c.pos,min(5,.5+f.cm*.011));
  if(!c.view.known){c.view.known=true;notify((f.variant?f.variant+' ':'')+name+'   ·   '+(prefs.assist?'Let go of both buttons':'about '+weigh(f.kg)),2.4)}
 })
 .on('onSecondWind',(f,says,n)=>{
  if(!says){sfx('run');notify('Second wind',1.6);return}
  shake=.06;sfx('run');sfx('rare');splash(fishery.pos,1.5+.3*n);notify(says,3)
 })
 .on('onLanding',(beat,g)=>stageLift(beat,g))
 .on('onLost',(r,how,f)=>{
  if(f.special)monsterFree(f,true);else if(how==='snap'&&f.big)burst(fishery.pos,min(5,1+f.cm/110));
  sfx('snap');if(r.why==='too big for the rod'){notify('Too big for the '+rodName(game.rod)+'   ·   '+f.def.name+' needs the '+rodName(f.def.rod)+' rod'+(f.def.rod<rods.length-1?' or bigger':''),6)}
  else notify(lostBecause[r.why]||r.why,4)
 })
 .on('onResolved',r=>{if(r.outcome==='landed')landFish(r)})
 .on('onWaterEvent',(kind,e)=>{
  if(mode!=='playing')return;
  if(kind==='gust')sfx('gust',e.power/7);
  else if(kind==='boil'&&['away','lure'].includes(foe().state)&&!truce()&&dist(e,player.pos)<55&&!race&&!helm()&&lookingOn())announce('Baitfish boiling '+round(dist(e,player.pos))+' m away   ·   Get a fast lure in there',4)
 });
// The simulation carries whatever tackle the player does.
function fitTackle(){const g=angling.rig?.ids,crane=manning()?rigger.kind:undefined;if(!g||g.crane!==crane||g.rod!==game.rod||g.reel!==game.reel||g.line!==game.line||g.lure!==game.lure)angling.equip({rod:game.rod,reel:game.reel,line:game.line,lure:game.lure,crane})}
// ---- One step of fishing: the simulation, then everything around it that has to keep time with it.
function stepFishing(dt){
 const c=fishery,f=c.target,was=c.power;angling.input.burn=held('ShiftLeft');fitTackle();
 if(feel.payout)feel.payout=max(0,feel.payout-dt*14);
 angling.step(dt);
 if(c.state==='aiming'&&c.power>=angling.sweetSpot()&&was<angling.sweetSpot())sfx('tick');
 if(c.stage)return c.stage.beat==='brace'?brace(dt):haul(dt);
 if(!hooked()||!f||f.special)return;
 // On the crane the weight comes on high above the deck, and the boat feels it.
 if(manning()){const l=boat.local(c.pos);boat.load=-Math.sign(l.x)*min(1,abs(l.x)/3)*(netting()?.03+.03*c.line_tension:min(.13,.02+.12*c.line_tension*(.6+.4*c.rod_lift)));if(netting())return}
 // A heavy fish tows a boat that is not anchored.
 if(onDeck()&&!boat.anchor&&f.cm>110)boat.v.addScaledVector(forward(angle(player.pos,c.pos)),9.81*c.load/(230*boat.len)*dt);
 followFish(c,dt)
}
// The view keeps the fish in sight, and keeps to the side the angler has leaned to while it runs.
function followFish(c,dt){
 const v=c.view,to=angle(player.pos,c.pos);
 if(under||!lookingOn())return;
 if(now-lastLook<=.43){v.lean=clamp(wrap(look-to),-.8,.8);return}
 v.lean=damp(v.lean||0,0,c.side?.05:1.4,dt);look+=wrap(to+v.lean-look)*min(1,dt*3.8);pitch=damp(pitch,-atan2(1.65-c.pos.y,c.line_out),3.1,dt)
}
// What a fish is worth to the market and to the logbook.
// What only the net can bring in is paid for by the piece.
const fishWorth=(f,old,best)=>f.def.tier>4?round([96000,250000][f.def.tier-5]*f.cm/f.def.cm*(game.mode==='Arcade'?1.5:1)):round((45+sqrt(f.kg)*32+(f.def.id===JAEGER?5200:[0,48,140,420,11000][f.def.tier])+(f.legend?430:0)+(!old?82:best?45:0))*(f.rare?1.6:1)*(game.mode==='Arcade'?1.5:1));
function landFish(r){
 if(r.haul)return landHaul(r);
 const c=fishery,f=c.target,id=f.def.id,old=game.records[id],best=!old||old.kg<f.kg;
 // A fish hooked well and brought in without a scare is worth a little more.
 const style=1+.12*smoothstep(r.hookset_quality,.55,.9)+.04*min(3,r.breaches);
 const cash=round(fishWorth(f,old,best)*style),xp=round((32+cash*.46)*(c.clean?1.25:1));
 newCatch={id,name:f.def.name,kg:f.kg,cm:f.cm,variant:f.variant,region,place:nearest().name,best,rare:f.rare,cash,xp,clean:!!c.clean,gear:manning()?angling.rig.rod.name+' &nbsp; / &nbsp; '+angling.rig.lure.name:'',fight:{time:r.fight_time,peak:r.peak_tension,breaches:r.breaches,hookset:r.hookset,out:r.line_paid_out}};
 if(best)game.records[id]=newCatch;
 if(night>.55)game.nightCatch=true;game.count++;game.money+=cash;game.xp+=xp;game.totalKg+=f.kg;if(f.def.tier>3)game.mythCaught++;
 if(game.count===1){echoAlert=13;game.waypoint={x:landmarks[2].x,z:landmarks[2].z,name:landmarks[2].name}}
 if(tourney)tourneyCatch(newCatch);
 under=false;tool=1;catchAngle=0;presentCatch(f,c.pos);
 if(!f.myth){f.model?.removeFromParent();const i=school.indexOf(f);if(i>=0)school[i]=spawnFish(i)}
 sfx(f.def.tier>1?'rare':'win');if(f.myth){sfx(isJaeger(f)?'shriek':'roar');game.reign=isJaeger(f)?max(-3,min(-1,(game.reign||0)-2)):min(3,max(1,(game.reign||0)+2))}save();show('catch')
}
function release(keep){
 handLight.value.setScalar(0);
 if(keep&&!game.tank.includes(newCatch.id)){game.tank.unshift(newCatch.id);game.tank.length=min(6,game.tank.length)}
 if(showcase?.userData.fine)dropTrophy();else if(showcase?.userData.fish)glowFish(showcase.userData.fish,.045);const cranes=showcase?.userData.crane;
 const haul=showcase?.userData.haul;if(showcase?.userData.net)freeNet();if(haul)tipOut();else if(cranes)dropCatch();dispose(showcase);showcase=null;clearLine();refreshTank();save();resume();
 if(game.count===1)notify('Large sonar return   ·   '+landmarks[2].name+' marked on map',6);
 else notify((keep?'Replica added to lodge':haul?newCatch.n+' fish released':'Fish released')+'   ·   +$'+newCatch.cash)
}
