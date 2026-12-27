// Repeatable display, input and sound checks, independent of the host refresh rate.
const {start}=require('./harness.cjs');
(async()=>{
 const {p,read,wait,check,click,delay,done}=await start(1280,720);
 await click('free');await wait('!!vault.dreadGain && !!callKit && lakeKit.over',45000);
 await read('renderer.setAnimationLoop(null);prefs.limit=2;prefs.smooth=true;true');
 for(const hz of [60,75,120,144,165,240]){
  await check(`(()=>{
   frameTime=-1;Object.assign(ease,{times:[],sum:0,res:1,far:0,bad:0,good:0,skip:1.5});
   let count=0,last=0;
   for(let i=0;i<24*${hz};i++){
    const t=i*1000/${hz};
    if(!frameDue(t))continue;
    if(count++)easeOff(t-last);
    last=t
   }
   return count===1440&&ease.res===1&&ease.far===0
  })()`,'60 fps without loss of detail at '+hz+' Hz')
 }
 await check('frameDue(90000)&&!frameDue(90001)&&(prefs.limit=1,frameDue(90002))','stall and cap changes reset the deadline');
 await read(`board();drive();toggleMotor();boat.anchor=true;
  prefs.bindings.KeyX='KeyZ';hudClock=0;hud(.1);
  window.gp={index:0,id:'test',connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false}))};
  navigator.getGamepads=()=>gp.connected?[gp]:[];
  window.padDown=n=>{gp.connected=true;gp.buttons[n].pressed=true;pollPad(.016)};
  window.unplug=()=>{gp.connected=false;pollPad(.016);gp.buttons.forEach(b=>b.pressed=false)};true`);
 await check("/Z.*quieter fishing/.test($('hint').textContent)&&boat.motor",'anchoring offers the bound engine key and leaves the choice to the player');
 await read("padDown(7);true");await check("held('KeyW')",'RT accelerates');
 await read('unplug();true');await check("!held('KeyW')",'unplugging releases throttle');
 await p.keyboard.down('w');await read('padDown(7);unplug();true');
 await check("held('KeyW')",'a held keyboard key survives unplugging');await p.keyboard.up('w');
 await read("brakeAndStand();tool=1;padDown(7);true");
 await check("act()==='aiming'&&controlText('LMB / RMB')==='RT / LT'",'the pad draws the rod and gets trigger prompts');
 await read('unplug();true');await check("idle()&&!reeling()",'unplugging cancels a cast without throwing');
 await read(`delete prefs.bindings.KeyX;prefs.bindings.Mouse2='KeyZ';
  window.atLure=player.pos.clone().addScaledVector(forward(look),12).setY(-1);
  lab.soak(atLure);angling.seize(lab.fish(0),2);stepFishing(STEP);hudClock=0;hud(.1);true`);
 await check("/Z.*Set the hook/.test($('hint').textContent)&&resolveCode('KeyZ')==='Mouse2'",'bite prompt matches the rebound hook button');
 await read('lab.hook(lab.fish(8,60),atLure);true');
 for(const exit of ['Escape','p']){
  await p.keyboard.press('p');await check('photo','photo overlay opens mid-fight');
  await p.keyboard.press(exit);await p.mouse.down();
  await check('!photo&&tool===1&&hooked()&&reeling()','reeling works after leaving with '+exit);
  await p.mouse.up()
 }
 await read("fishery.state='landing';padDown(6);true");
 await check("act()==='brace'",'LT braces for landing');
 await read("fishery.stage.hold=.45;unplug();true");
 await check("angling.canLand()&&!angling.input.rod",'a disconnected trigger never heaves');
 await read("clearLine();show('settings');true");
 for(const [name,value] of [['engineVolume',.2],['environmentVolume',.4],['fishingVolume',.8]]){
  await p.locator('[data-setting="'+name+'"]').evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}))},value)
 }
 await check("saved.get('settings',{}).fishingVolume===.8",'sound mix saved');
 await read('resume();under=true;mixSound(.016);true');await delay(850);
 await check('abs(mixer.engine.gain.value-.2)<.01&&abs(mixer.lake.gain.value-.4)<.01&&abs(mixer.gear.gain.value-.624)<.01','independent engine, lake and tackle levels');
 await check('filter.frequency.value<700&&mixer.cues.frequency.value>4500','underwater gear stays clear');
 await check(`['splash','burst'].every(id=>Array.from({length:300},(_,n)=>(n+1)/100).every(k=>waterGain(id,k,0)<waterGain(id,k+.01,0)&&waterGain(id,k,60)<waterGain(id,k,0)))`,'impact gain rises with strength and falls with distance');
 await check(`(()=>{const old=sfx,pans=[];try{
  sfx=(id,k,d,pan)=>pans.push(pan);
  const r=vec().setFromMatrixColumn(camera.matrixWorld,0);
  for(const sign of [-1,1])waterSound('splash',1,camera.position.clone().addScaledVector(r,sign*12));
  return pans[0]<-.6&&pans[1]>.6
 }finally{sfx=old}})()`,'splashes follow the camera left and right');
 await check(`['splash','burst'].every(id=>vault[id].takes.every(({b})=>{
  const n=round(b.sampleRate*.3);let energy=0;
  for(let c=0;c<2;c++){const x=b.getChannelData(c);for(let i=0;i<n;i++)energy+=x[i]*x[i]}
  return abs(10*Math.log10(energy/(2*n))+20)<3
 }))`,'water samples have comparable impact energy before distance and size');
 await read("sfx('nibble',1);true");await delay(110);
 await check('mixer.background.gain.value<.8','a nibble briefly softens the background');
 await delay(850);await check('mixer.background.gain.value>.98','the background recovers without needing a frame');
 await read("prefs.fishingVolume=0;mixSound(.016);sfx('bite');true");await delay(120);
 await check('mixer.background.gain.value>.98','muted fishing cues leave the background alone');
 await read("prefs.fishingVolume=1;under=false;lab.soak(atLure);angling.press('reel',true);fishery.lure_speed=1.5;true");
 await check(`(()=>{
  const levels=[];
  for(let i=0;i<4;i++){
   game.reel=i;mixSound(.016);
   const a=ratchet.wind.src.buffer.getChannelData(0);
   const set=(param,v)=>{if(param===ratchet.wind.gain)levels.push(v*sqrt(a.reduce((s,x)=>s+x*x,0)/a.length))};
   mixReel(set,0,0)
  }
  return levels.length===4&&min(...levels)>.001&&max(...levels)<min(...levels)*2
 })()`,'each reel has a winding loop at a comparable level');
 await p.keyboard.press('k');await read('mixSound(.016);true');await delay(600);
 await check('master.gain.value<.001','master mute covers both paths');
 await done()
})().catch(e=>{console.error(e);process.exit(1)})
