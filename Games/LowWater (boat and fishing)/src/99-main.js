let stats={fps:0,ms:0,physics:0},frames=0,tick=0,frameTime=-1,frameLimit=0,stepTime=0,schoolStep=0;
function generate(index){
 if(world)dispose(world);
 region=game.region=index;shared.uSea.value.set(regionData[index][1]);
 world=group();rand=rng(4727+index*7921);
 makeLand();makeForest();marina();buildChart();setAnisotropy();
 adventure();makeHabitat()
}
function build(){
 makeWater();atmosphere();makeRig()
}
function setup(record){
 // The lake has been redrawn since some careers were saved: a boat that would now lie on land waits at the marina instead.
 if(record&&(-terrain(record.b[0],record.b[1])<craft[game.craft][7]+.15||collision({x:record.b[0],z:record.b[1]},craft[game.craft][6]*.5)))record=null;
 launch(game.craft,record?.b);fitLED();refreshTank();clearLine();clearFall();
 setWeather(game.weather,true);weatherTimer=209;sonarClock=0;echoAge=0;prevEcho=0;echoAlert=0;
 if(record){
  let [x,z,a]=record.p;
  if(record.state!=='foot'){board();if(record.state==='drive')drive()}
  else if(floorAt({x,z})>-.5&&!collision({x,z},.18)){player.pos.set(x,floorAt({x,z}),z);player.old.copy(player.pos)}
  look=a
 }
 netReset();scatter();fitTackle();populate();if(curtain||passing)paintLocals();mythReset();jaegerReset();anglerReset();whaleReset();findPerches();settleWildlife();settleBeasts();placeCamera(0,1);camSnap=true
}
function reset(){
 game=newGame();generate(0);setup();titleMenu()
}
function begin(style,i,stored=null){
 const goal=stored?.region||0;if(goal!==region&&!passing)return passage(regionData[goal][0],()=>begin(style,i,stored));
 mode='playing';slot=i;clearInputs();stopRace();if(style!=='Local Competition')tourney=null;
 game=stored||newGame(style);angling.drag_setting=FISHING.fight.drag.start;angling.retrieve=FISHING.retrieve.start;_accumulator=0;saveClock=0;
 if(style==='Legend Hunter'&&!stored){game.owned.lure.push(17);game.lure=17;game.owned.rod.push(3);game.rod=3}
 if(game.region!==region)generate(game.region);
 setup(game.location);prowl.wait=290*(.85+.3*random());prowl.n=0;
 $('title').classList.remove('show');resume();save();
 if(!tourney)notify(stored?'Welcome back  ·  '+nearest().name:'WASD to move   ·   Mouse to look   ·   F1 for controls',3.8)
}
function mainMenu(){
 if(region!==0&&!passing){save();return passage(regionData[0][0],mainMenu)}
 save();stopRace();slot=0;mode='title';clearInputs();stack=[];tourney=null;
 if(document.pointerLockElement)document.exitPointerLock();
 game=newGame();if(region!==0)generate(0);
 setup();resume();titleMenu();notify('',0)
}
function travel(index){
 if(index===region)return;
 stopRace();clearLine();game.waypoint=null;game.weather=regionData[index][5];
 generate(index);if(!game.discovered.includes(index*10))game.discovered.push(index*10);setup();save();resume();notify(regionData[region][0])
}
function returnMarina(){
 stopRace();clearLine();game.fuel=100;setup();save()
}
function update(dt){
 simTime+=dt;
 physics(boat,dt);walk(dt);stepFishing(dt);
 if(++schoolStep===4){tendSchool(dt*4);mythThink(dt*4);jaegerThink(dt*4);huntThink(dt*4);anglerThink(dt*4);whaleThink(dt*4);schoolStep=0}
 career(dt)
}
function draw(dt,alpha){
 const playing=mode==='playing'&&!panel,flyby=mode==='title';
 const t=playing||flyby||panel==='catch'?dt:0;
 now+=t;pollPad(dt);if(playing)echoAlert=max(0,echoAlert-dt);
 if(flyby)physics(boat,dt*.5);
 poseBoat(t,alpha);placeCamera(t,alpha);climate(dt,playing);
 cull();poseStereo(t);poseRigger(t);secrets(t);aimCast();if(mode==='playing'){jaegerSwim(t);mythSwim(t);anglerSwim(t);whaleSwim(t);netSwim(t);fallCatch(t)}mythWarm();jaegerWarm();anglerWarm();whaleWarm();poseRig(t);poseFish();deepShadow(t);trophyWarm();if(mode==='playing'&&hooked()&&fishery.target&&!fishery.target.penned&&fishery.fight_time>.35)readyTrophy(fishery.target);if(mode==='playing'&&panel&&panel!=='catch')warmFish(dt);disturbances(t);
 if(playing)sonar(dt);
 swimTank(dt);
 wildlife(t);tendHabitat(t);
 hud(dt);telemetry(dt);mixSound(dt);
 if(toastTimer>0&&(toastTimer-=dt)<=0)$('toast').textContent='';
 if(toastTimer<=0&&newsQueue.length&&!panel&&playing)notify(...newsQueue.shift())
}
// Carry fractional refresh intervals forward. A late callback must not set
// the cadence for every future frame (e.g. 60 fps on a 144 Hz monitor).
function frameDue(stamp){
 const limit=[0,30,60,90,120,144][prefs.limit];
 if(limit!==frameLimit){frameLimit=limit;frameTime=-1;ease.times.length=0;ease.sum=ease.bad=ease.good=0}
 if(!limit)return true;
 const period=1000/limit;
 if(frameTime>=0&&stamp-frameTime<period-.6)return false;
 frameTime=frameTime<0||stamp-frameTime>=period*2?stamp:frameTime+period;
 return true
}
document.addEventListener('visibilitychange',()=>{frameTime=beat.last=-1;beat.debt=0});
function frame(stamp){
 if(!frameDue(stamp))return;
 const [real,flow]=evenTime(stamp);tempo=damp(tempo,stamp<slowUntil&&!panel?.34:1,stamp<slowUntil?26:7,min(.1,flow));let dt=min(.1,flow)*tempo,ts=performance.now();tuneGraphics(real*1000);easeOff(real*1000);
 if(mode==='playing'&&!panel){
  _accumulator+=dt;
  for(let n=0;n<12&&_accumulator>=STEP&&!panel;n++){
   glideStep();_accumulator-=STEP
  }
 }else _accumulator=0;
 stepTime+=performance.now()-ts;
 drawBetween(dt,panel||mode==='title'?1:_accumulator/STEP);
 render();surveyShot();if(curtain===2){readyShaders();proveGear()}liftCurtain();if(extras)clearExtras();keepShaders();
 if(photoRequested){photoRequested=false;photograph()}
 frames++;tick+=min(.1,real);
 if(tick>=.6){
  let {calls,triangles}=renderer.info.render,mem=renderer.info.memory;
  stats={fps:frames/tick,ms:tick*1000/frames,physics:stepTime/frames,calls,triangles,geometries:mem.geometries,textures:mem.textures};
  if(showStats){
   let p=player.pos;
   $('stats').textContent=`LOWWATER   /   WEBGL 2
${stats.fps.toFixed(1)} FPS     ${stats.ms.toFixed(2)} ms
Physics  ${stats.physics.toFixed(2)} ms
Draws    ${calls}
Tris     ${triangles.toLocaleString()}
Fish     ${fishCounter} visible / ${school.length} active
Chunks   ${terrainChunks.filter(t=>t.obj.visible).length} in range
Buffers  ${mem.geometries} meshes / ${mem.textures} textures
XYZ      ${p.x.toFixed(1)}  ${p.y.toFixed(1)}  ${p.z.toFixed(1)}
Speed    ${(boat.speed*2.237).toFixed(1)} mph`
  }
  frames=tick=stepTime=0
 }
}
