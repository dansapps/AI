// The fish around the player. They persist while the player travels and are replaced once they are far behind.
// What each one wants is decided in sim/angling.js. This file puts them in the water, moves the giants and draws them all.
let school=[],wildlifeClock=0,legendSeen=false,sonarClock=0,fishCounter=0;
function populate(){
 for(const f of school)f.model?.removeFromParent();school=[];fishCounter=0;legendSeen=false;angling.arrive();
 for(let i=0;i<105;i++)school.push(spawnFish(i));angling.fish=school
}
function spawnFish(i,legend=false){
 const angle=i<7?.16+i*.067:random()*TAU;
 let r=i<7?5+4*i:6+random()*72,p=player.pos.clone().addScaledVector(forward(angle),r);
 if(legend){p=landmarks[region===3||region===5?8:2];p=vec(p.x+11,0,p.z+8)}
 for(let t=0;t<16&&depthAt(p)<1;t++){p.x=player.pos.x+random()*120-60;p.z=player.pos.z+random()*120-60}
 const depth=depthAt(p);
 // A few fish in every school are giants. The coast and the Abyss hold the most.
 const big=depth>3&&random()<[.019,.03,.032,.024,.1,.2][region];
 const options=species.filter(s=>(s.tier===3)===big&&s.tier<4&&!named(s)&&s.regions.includes(''+region));
 let def;
 for(let t=0;t<9;t++){
  def=options[floor(random()*options.length)];
  const habitat=depth<4&&def.cm>100?.35:depth>32&&def.cm<35?.14:1;
  if(random()<habitat*[1,.61,.26,1][def.tier])break
 }
 if(legend)def=species[54+region];
 if(!region&&!game.count&&i<7)def=species[[0,16,1,0,2,18,0][i]];
 // Each kind keeps to the water it likes: of a few places nearby it takes the one with the best cover.
 else if(!legend&&!big){
  const P=angling.profile(def),rate=q=>angling.worth(P,structureAt(q.x,q.z))+(depthAt(q)>P.depth[0]&&depthAt(q)<P.depth[1]*2?.5:0);let best=rate(p);
  for(let t=0;t<5;t++){const a=random()*TAU,d=4+22*random(),q={x:p.x+cos(a)*d,z:p.z+sin(a)*d};if(depthAt(q)<1||dist(q,player.pos)>88)continue;const v=rate(q);if(v>best){best=v;p.x=q.x;p.z=q.z}}
 }
 const variety=random();let factor=.67+random()*.73,variant=variety<.007?'Golden':variety<.015?'Albino':variety<.024?'Melanistic':'';
 if(legend){variant='';factor=1}
 if(random()<.043&&!legend)factor*=1.37;
 const cm=round(factor*def.cm);p.y=-min(max(.52,depthAt(p)*.74),.45+random()*(i%4||i<8?2.84:22));
 return angling.enlist({i,pos:p,home:p.clone(),def,cm,kg:weightOf(def,cm),variant,rare:!!variant||factor>1.37,dir:random()*TAU,energy:.86+random()*.28,pace:def.tier>2&&!legend?.95+random()*.8:.23+random()*.62,model:null,legend,big:def.tier===3&&!legend,tilt:0})
}
function legendCondition(){
 const pt=landmarks[region===3||region===5?8:2],near=dist(player.pos,pt)<58;
 const ok=[abs(game.hour-(6+17/60))<.29||weather===6,night>.52,game.discovered.includes(23),depthAt(player.pos)>19,weather===5,(strength()>1.74&&game.discovered.includes(52))][region];
 return near&&(ok||game.mode==='Legend Hunter'&&region!==5)
}
// Thirty times a second: bring in legends, replace what has been left behind, and scatter whatever the engine frightens.
function tendSchool(dt){
 firstBite(dt);const target=fishery.target,noise=boat.motor?3+min(19,boat.rpm*.003):0;
 if(legendCondition()&&!school.some(f=>f.legend)){
  school.push(spawnFish(school.length,true));
  if(!legendSeen){legendSeen=true;game.sightings[region]=true;sfx('rare');notify('Unknown return  ·  '+featureNames[region][region===5||region===3?8:2],5)}
 }
 for(let i=0;i<school.length;i++){
  const f=school[i];if(f===target||f.doomed||f.penned)continue;
  if(dist(f.pos,player.pos)>92||depthAt(f.pos)<.21){f.model?.removeFromParent();if(f.legend)school.splice(i--,1);else school[i]=spawnFish(i);continue}
  if(noise&&f.state!=='escaped'&&dist(boat.pos,f.pos)<(f.big?3.5:noise))angling.flee(f,boat.pos,.8+random()*.6,'the engine')
 }
 if((wildlifeClock-=dt)<0){
  wildlifeClock=3+random()*5;const f=school.find(f=>f!==target&&f.state==='patrol'&&!f.big&&dist(f.pos,player.pos)<36&&f.pos.y>-2);
  if(f){splash(f.pos,.44,false);f.breach=now}
 }
}
// Beginner's luck: until the first fish is landed, one that likes the lure turns up before long wherever it falls.
let luck=0;
function firstBite(dt){
 if(game.count||game.mode==='Simulation'||!angling.inWater()||fishery.target){luck=0;return}
 if(school.some(f=>f.state==='curious'||f.state==='investigate')||(luck+=dt)<2.5)return;luck=-6;
 const u=fishery.pos,want=lures[game.lure].target,likes=species.filter(s=>s.regions.includes(''+region)&&s.cm<60&&!s.rod&&(s.bait===want||want===4)),def=likes[floor(random()*likes.length)]||species[0];
 for(let i=0;i<24;i++){
  const a=random()*TAU,q={x:u.x+cos(a)*8,z:u.z+sin(a)*8};if(depthAt(q)<1||collision(q,1)||overBoat(q,1))continue;
  const k=30+floor(random()*60);school[k].model?.removeFromParent();const f=school[k]=spawnFish(k);f.def=def;f.cm=round(def.cm*(.85+random()*.3));f.kg=weightOf(def,f.cm);f.variant='';f.rare=f.big=false;f.model=null;f.hunger=1.3;f.spook=0;f.pos.set(q.x,max(terrain(q.x,q.z)+.4,-1.4),q.z);return
 }
}
// Giants cruise in wide turns, and a legend stays near its home. Returns true for any fish moved here.
function cruise(f,dt){
 const p=f.pos;
 if(f.doomed){
  // About to be swallowed: it only has eyes for the lure.
  if(f.drawn)return true;const u=fishery.pos,a=simTime*2.4;f.dir=atan2(u.z-p.z,u.x-p.x);p.x=damp(p.x,u.x+.4*cos(a),2.4,dt);p.y=damp(p.y,u.y-.12,2.4,dt);p.z=damp(p.z,u.z+.4*sin(a),2.4,dt);return true
 }
 if(!f.big&&!f.legend)return false;
 const was=f.dir;let deep=f.fin>simTime?1:0;f.timer-=dt;
 if(f.timer<0){
  const h=depthAt(p);f.timer=1+random()*3;f.dir+=random()*2-1;f.depth=-min(h*.66,.52+random()*(f.i%4===0?11:2.8));
  // The lure is worth a detour, and so is something half its size.
  const call=angling.hailed(f);f.eager=call!==null;if(call!==null){f.dir=call;f.depth=clamp(fishery.pos.y+.3,-h*.8,-.6)}
  else if(f.big)for(const g of school)if(g.cm<f.cm*.52&&dist(g.pos,p)<14&&random()<.3){f.dir=atan2(g.pos.z-p.z,g.pos.x-p.x);break}
  // Now and then a shark comes up and cruises with its fin out of the water.
  if(f.big&&f.def.type==='shark'&&f.def.id!==64&&h>2.2){if(simTime>(f.fin||0)+7&&random()<.36)f.fin=simTime+9+random()*14;if(f.fin>simTime)f.depth=-.13*f.cm/100}
  f.want=f.dir;f.dir=was
 }
 if(f.want!==undefined)f.dir+=wrap(f.want-f.dir)*min(1,dt*.95);
 if(f.legend&&dist(f.home,p)>18)f.want=atan2(f.home.z-p.z,f.home.x-p.x);
 const v=f.eager?2.2:f.pace,x=p.x+cos(f.dir)*dt*v,z=p.z+sin(f.dir)*dt*v,y=terrain(x,z);
 if(y>-1.7){f.want=f.dir+2.2;f.dir+=dt*1.6}
 if(y>-.58)f.dir+=PI*.88;
 else{p.x=x;p.z=z;p.y=damp(p.y,max(y+.28,f.depth+sin(simTime*1.24+f.i)*(deep?.05:.127)),1.41,dt)}
 return true
}
// How the size of the tackle and the lure bear on this one fish, beyond what the tuning file says.
function appeal(f,rig){
 // The crane's mackerel is a mouthful for big fish only. The basket is for the small, though a big one may put its head in.
 if(rig.crane==='hook')return f.legend||f.cm<FISHING.crane.hook.least_cm?0:2.1;
 if(rig.crane==='basket')return f.legend||f.cm>FISHING.crane.basket.barge.cm?0:f.cm>FISHING.crane.basket.most_cm?.55:1.2;
 // The named legends come only for the Midnight spoon, except in the first two waters.
 if(f.legend)return rig.lure.target===4||region<2||free()?1.7:0;
 // Heavy tackle draws the giants and puts off the small fry. Only the boldest few take a light rod, and then they break away.
 if(f.big)return holds(f.def)?game.mode==='Arcade'?2.4:1.9:!game.count||f.hunger<1.18?0:.8;
 return (rig.rod.rank>1.5&&f.cm<60?.6:1)*(!game.count&&f.cm>100?.4:1)
}
// Painting a species takes a moment. All that live in these waters are painted behind the loading card, and rare colourings while a menu covers the water.
const paintFish=(def,variant='')=>fishModel(def,variant).traverse(o=>{if(o.isMesh&&o.material.map)renderer.initTexture(o.material.map)});
function paintLocals(){for(const s of species)if(s.tier<4&&s.regions.includes(''+region)&&!fishCache.has(s.id+''))paintFish(s)}
let warmClock=0;
function warmFish(dt){
 if((warmClock-=dt)>0)return;warmClock=.25;
 const f=school.find(f=>!fishCache.has(f.def.id+f.variant));if(f)paintFish(f.def,f.variant)
}
function poseFish(){
 fishCounter=0;const what=act();
 for(let f of school){
  const giant=f.def.tier===3,fin=f.fin>simTime&&f.pos.y>-.2*f.cm/100,far=dist(camera.position,f.pos),stalks=f.state==='curious'||f.state==='investigate';
  let show=f===fishery.target||f.penned&&far<30||far<(fin?90:under?giant?24:13:giant?13:stalks?16:8.6)||now-f.breach<1;
  // Painting a species for the first time takes a moment, so it waits until the boat has slowed down.
  if(show&&!f.model&&f!==fishery.target&&abs(boat.speed)>7&&!fishCache.has(f.def.id+f.variant))show=false;
  if(!show){if(f.model)f.model.visible=false;continue}
  fishCounter++;
  if(!f.model){f.model=fishModel(f.def,f.variant);scene.add(f.model)}
  let m=f.model;m.visible=true;m.scale.setScalar(f.cm/100);
  if(f===fishery.target&&what==='lift'&&!f.penned){
   // Out of the water it is close enough to deserve the detailed model.
   if(trophy?.key===trophyKey(f.def,f.variant)&&fishery.stage.beat!=='crane'){const t=trophy.p;m.visible=false;t.scale.setScalar(f.cm/100);if(t.parent!==scene)scene.add(t);trophyFlex.uFlex.value.set(0,.7,-now*21,0);trophyFlex.uKeyLight.value.copy(skyLight.color).multiplyScalar(.2+.35*ambient);poseHaul(t,f);continue}
   poseHaul(m,f);continue
  }
  if(f===fishery.target&&trophy?.p.parent===scene&&!showcase)trophy.p.removeFromParent();
  m.position.copy(f.pos);
  if(fin&&far<60&&now>(f.foam||0)){f.foam=now+.32;const k=.05*f.cm/100;wake.push([f.pos.x+cos(f.dir)*k,f.pos.z+sin(f.dir)*k,now,-cos(f.dir),-sin(f.dir),.5,.13+.02*f.cm/100])}
  m.rotation.set(.1*sin(now*2+f.i),-f.dir,f.tilt||0,'YXZ');
  if(f===fishery.target&&!f.penned&&['fighting','biting','brace'].includes(what))m.position.addScaledVector(vec(cos(f.dir),0,sin(f.dir)),-f.cm*.00464);
  if(now-f.breach<.81&&f!==fishery.target){
   let a=(now-f.breach)*PI/.81;
   m.position.y=wave(f.pos.x,f.pos.z)+sin(a)*.72-.13;m.rotation.z=cos(a)*.86
  }
 }
}
