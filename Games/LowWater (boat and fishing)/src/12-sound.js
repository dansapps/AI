let audio,master,filter,mixer,air,lapping,prop,idling,engine,pad,ratchet,creak,noiseBuffer,soundClock=0,noteClock=0,reelClock=0;
// The underwater camera muffles the lake. Keep tackle readable on a separate
// path, with both paths passing through the same master gain and limiter.
function makeMixer(guard){
 const engine=audio.createGain(),lake=audio.createGain(),gear=audio.createGain(),cues=audio.createBiquadFilter();
 const background=audio.createGain();
 engine.connect(filter);lake.connect(filter);filter.connect(background).connect(master);
 gear.connect(cues).connect(master);cues.type='lowpass';cues.frequency.value=17600;
 return {engine,lake,gear,cues,background,guard}
}
const gearSounds=new Set(['draw','cast','tick','perfect','bail','hook','swish','tap','nibble','bite','notch','snag','headshake','run','snap','heave','brace','catch','winch','clank','purse','netgun','netfall']);
const lakeSounds=new Set(['splash','burst','slap','thunder','rumble','gust','deep','roar','crunch','slam','thud','scrape']);
function effectBus(id){
 if(audio!==filter.context)return master; // The offline recorder has its own destination.
 if(gearSounds.has(id))return mixer.gear;
 if(lakeSounds.has(id)||deepVoices[id]&&id!=='ignition'&&id!=='horn')return mixer.lake;
 return id==='ignition'||id==='horn'?mixer.engine:filter
}
function initSound(){
 if(audio){audio.resume();return}
 try{
  audio=new AudioContext();master=audio.createGain();filter=audio.createBiquadFilter();
  master.gain.value=0;filter.type='lowpass';
  // Several big sounds at once are held back a little here instead of being cut off at the top, which crackles.
  const guard=audio.createDynamicsCompressor();guard.threshold.value=-9;guard.knee.value=9;guard.ratio.value=14;guard.attack.value=.004;guard.release.value=.22;mixer=makeMixer(guard);master.connect(guard).connect(audio.destination);
  noiseBuffer=audio.createBuffer(1,audio.sampleRate*5,audio.sampleRate);
  let a=noiseBuffer.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;
  air=channel('noise',310,0,true,mixer.lake);lapping=channel('noise',629,-.43,true,mixer.lake);
  engine=channel('sawtooth',46,.17,true,mixer.engine);idling=channel('triangle',67,.17,true,mixer.engine);creak=channel('sawtooth',90,.1,true,mixer.gear);creak.lp.value=1300;ratchet=clicker(game?.reel??0);prop=channel('noise',432,-.27,true,mixer.lake);fillVault()
 }catch{audio=null}
}
function channel(type,freq,pan=0,loop=false,to=filter){
 const src=type==='noise'?audio.createBufferSource():audio.createOscillator();
 const gain=audio.createGain(),lp=audio.createBiquadFilter(),balance=audio.createStereoPanner();
 balance.pan.value=clamp(pan,-1,1);
 if(type==='noise'){src.buffer=noiseBuffer;src.loop=loop;lp.type='bandpass';lp.Q.value=.79;lp.frequency.value=freq}
 else{src.type=type;src.frequency.value=freq;lp.type='lowpass';lp.frequency.value=loop?168:12000}
 src.connect(lp).connect(gain).connect(balance).connect(to);gain.gain.value=0;
 if(loop)src.start();
 return {src,gain:gain.gain,lp:lp.frequency,pan:balance.pan}
}
// Teeth per half-second, pawl pitch, decay and electric drive. Each reel
// uses one loop for outgoing line and another for winding, independent of FPS.
const reelVoices=[[17,3100,420,0],[23,3900,590,0],[11,1670,265,0],[15,2240,360,1]];
function clicker(id){
 const [teeth,pitch,decay,electric]=reelVoices[id]||reelVoices[0],R=audio.sampleRate;
 function loop(winding){
  const b=audio.createBuffer(1,round(R*.5),R),a=b.getChannelData(0),n=winding?max(3,round(teeth*.32)):teeth;
  const f=pitch*(winding?.68:1);
  for(let k=0;k<n;k++){
   const at=floor((k+.06*sin(k*5))/n*a.length),loud=.8+.2*sin(k*2.3);
   for(let i=0;i<R*.026;i++){
    const t=i/R;
    a[(at+i)%a.length]+=loud*((Math.random()*2-1)*exp(-t*900)*.6+sin(t*TAU*f)*exp(-t*decay)*.42+sin(t*TAU*f*1.68)*exp(-t*decay*1.5)*.2)
   }
  }
  if(electric&&winding)for(let i=0;i<a.length;i++){
   const t=TAU*i/a.length;a[i]=.38*a[i]+.14*sin(108*t+.16*sin(9*t))+.04*sin(432*t)
  }
  const src=audio.createBufferSource(),gain=audio.createGain();gain.gain.value=0;
  src.buffer=b;src.loop=true;src.connect(gain).connect(mixer.gear);src.start();
  return {src,rate:src.playbackRate,gain:gain.gain}
 }
 return {...loop(false),id,wind:loop(true)}
}
function mixReel(set,out,stress){
 if(ratchet.id!==game.reel){
  for(const v of [ratchet,ratchet.wind]){set(v.gain,0,.008);v.src.stop(audio.currentTime+.06)}
  ratchet=clicker(game.reel)
 }
 const winding=!panel&&!manning()&&reeling()&&['soaking','fighting'].includes(act());
 const speed=min(3.5,fishery.lure_speed),load=clamp(stress,0,1);
 // Match the short mechanical clicks to the more sustained electric motor.
 const level=[.085,.075,.105,.026][ratchet.id]??.085;
 set(ratchet.wind.gain,winding?level*(1+.55*load)*min(1,speed*2):0,.025);
 set(ratchet.wind.rate,.35+.46*speed,.035);
 set(ratchet.gain,out>.12?min(.34,.09+.05*out):0,.02);
 set(ratchet.rate,.55+min(3.2,out*.44),.03)
}
function note(...args){playTone(filter,...args)}
function playTone(bus,f,d,v,type='sine',to=f,delay=0,pan=0,attack=.012){
 if(!audio||!prefs.volume)return;
 let t=audio.currentTime+delay,{src,gain,lp}=channel(type,f,pan,false,bus);
 let freq=type==='noise'?lp:src.frequency;
 freq.setValueAtTime(f,t);freq.exponentialRampToValueAtTime(max(1,to),t+d);
 gain.setValueAtTime(0,t);gain.linearRampToValueAtTime(v,t+attack);gain.exponentialRampToValueAtTime(.0001,t+d+attack);
 src.start(t);src.stop(t+d+attack+.01)
}
// far is the distance in metres, for what happens a long way off.
function sfx(id,k=1,far=0,pan=0){
 if(!audio||!prefs.volume)return;
 // Make room for the first tick before the next picture is due. Use audio
 // time so even a long frame cannot leave the engine or radio turned down.
 if((id==='tap'||id==='nibble'||id==='bite')&&prefs.fishingVolume){
  const t=audio.currentTime,g=mixer.background.gain;
  g.cancelScheduledValues(t);
  g.setTargetAtTime(1-.38*prefs.fishingVolume*min(1,k),t,.008);
  g.setTargetAtTime(1,t+(id==='tap'?.085:.32),.13)
 }
 if(!playTake(id,k,far,pan))synth(id,k,pan,waterAttenuation(id,far))
}
const splashRight=vec();
function waterSound(id,k,at){
 if(!audio)return;
 const d=dist(camera.position,at),side=splashRight.setFromMatrixColumn(camera.matrixWorld,0);
 const pan=clamp(((at.x-camera.position.x)*side.x+(at.z-camera.position.z)*side.z)/max(4,d),-1,1)*.82;
 sfx(id,k,d,pan)
}
function synth(id,k=1,side=0,level=1){
 const bus=effectBus(id),note=(f,d,v,type,to,t,pan=side,attack)=>playTone(bus,f,d,v*level,type,to,t,pan,attack);
 const n=(f,d,v,to=f,t=0)=>note(f,d,v,'noise',to,t);
 switch(id){
  case 'switch':n(2300,.06,.13);note(432,.12,.046,'sine',630);break;
  case 'ignition':n(200,.66,.5);note(36,.91,.18,'sawtooth',98);break;
  case 'hit':n(91,.94,.8);note(92,.43,.3,'sine',38);break;
  case 'step':n(pier(player.pos)||onDeck()?273:1197,.16,.14);n(131,.23,.24);break;
  case 'horn':for(let f of [314,386])note(f,.97,.094,'triangle',f*.98);break;
  case 'anchor':for(let i=0;i<6;i++)n(1250,.066,.13,716,.052*i);n(194,.74,.42,81,.34);break;
  case 'splash':n(1372,.54,.27*k,422);n(360,.77,.43*k,90);for(let i=0;i<9;i++)note(300+Math.random()*760,.089,.032*k,'sine',1542,Math.random()*.26);break;
  case 'burst':note(118,.62,min(.6,.24*k),'sine',34);n(240,.7+.12*k,min(1.1,.5*sqrt(k)),62);n(2100,.5+.16*k,min(.7,.32*sqrt(k)),500,.02);n(4200,.9+.2*k,.12*sqrt(k),1500,.14);for(let i=0;i<14+6*k;i++)note(420+Math.random()*1500,.05+.05*Math.random(),.03,'sine',1900,.25+Math.random()*(.7+.18*k));break;
  case 'heave':n(300,.34,.42,2600);n(900,.5,.2,5200,.05);note(96,.4,.12,'sawtooth',190);break;
  case 'brace':for(let i=0;i<5;i++)note(150+i*14+Math.random()*20,.05,.05,'sawtooth',120,i*.07);n(700,.4,.1,280);break;
  case 'slap':n(1500,.09,.34*k,340);n(210,.16,.4*k,80);n(3200,.3,.1*k,900,.03);break;
  case 'catch':n(170,.2,.6,64);note(82,.22,.3,'sine',44);n(1100,.16,.24,300,.02);break;
  // The rod through the air, then line running off the reel and slowing.
  case 'draw':n(900,.3,.05,420);note(1500,.03,.03,'square',900);n(3200,.04,.09,1800,.03);break;
  case 'cast':n(420,.13+.05*k,.34*k,2600);n(1500,.17,.3*k,6200,.05);n(300,.26,.2*k,120,.14);for(let i=0;i<30*k;i++){const t=.17+.02*i+.0011*i*i;note(2300-i*32,.022,.05*(1-i/42),'noise',1500,t);note(3900-i*50,.014,.012*(1-i/40),'triangle',2600,t)}break;
  case 'tick':note(1750,.05,.05,'sine',1900);break;
  case 'perfect':note(880,.5,.06,'sine',884);note(1318.5,.7,.05,'sine',1322,.07);break;
  case 'bail':n(2600,.03,.14,900);note(820,.05,.035,'square',520);n(1500,.05,.1,600,.05);break;
  case 'hook':n(1640,.137,.24*k,384);n(420,.16,.3*k,1500);note(174,.47,.15*k,'triangle',420);break;
  case 'swish':n(500,.2,.26,3400);break;
  // A tick, a tremble, and the pull itself.
  case 'tap':note(620,.05,.16*k,'triangle',430);n(1500,.03,.21*k,800);break;
  case 'nibble':for(let i=0;i<6;i++){const t=i*.07+Math.random()*.025;note(560+60*Math.random(),.035,.115*k*(.6+.4*Math.random()),'triangle',440,t);n(1700,.02,.095*k,900,t)}break;
  case 'bite':n(900,.3,.3,260);note(196,.34,.2,'triangle',98);for(let i=0;i<3;i++)note(790+i*205,.26,.095,'sine',935+i*154,.05+i*.09);break;
  case 'notch':note(1450,.02,.04,'square',1100);n(2600,.016,.06,1800);break;
  case 'snag':n(240,.22,.4,90);note(120,.3,.14,'sawtooth',74);break;
  case 'headshake':for(let i=0;i<4;i++){n(190,.09,.3*k,80,i*.13);note(96,.1,.1*k,'triangle',60,i*.13)}break;
  case 'gust':n(260,2.6*k,.2*k,820);n(700,1.8*k,.07*k,300,.6);break;
  case 'run':n(3572,.94,.16*k,840);note(268,.53,.046*k,'triangle',461);break;
  case 'snap':n(3358,.18,.36,220);note(154,.59,.18,'sine',48);break;
  case 'thud':note(66,.8,.34*k,'sine',36);n(170,.4,.34*k,70);note(236,.8,.035*k,'triangle',204);break;
  case 'slam':note(58,1,.42*k,'sine',30);n(240,.5,.42*k,70);note(188,1,.055*k,'triangle',158);note(431,.6,.03*k,'triangle',372);n(1500,.2,.16*k,400);break;
  case 'crunch':n(1500,.34,.34*k,320);note(112,.5,.15*k,'sawtooth',52);for(let i=0;i<6;i++)n(900+Math.random()*1900,.05,.2*k,500,.03+i*.055);note(61,.6,.3*k,'sine',34);break;
  case 'scrape':n(620,1.7,.1*k,360,.1);n(2300,1.3,.03*k,1500,.15);note(83,1.5,.05*k,'sawtooth',69,.1,0,.3);break;
  case 'winch':for(let i=0;i<34;i++){note(62+i*.7,.16,.075*k,'sawtooth',66+i*.7,i*.15,.1,.05);n(2400,.03,.13*k,1500,i*.15)}note(118,5.2,.05*k,'triangle',148,0,.1,.5);break;
  case 'clank':k*=.55;note(410,.5,.16*k,'square',180);note(1130,.34,.08*k,'triangle',760);note(96,.4,.4*k,'sine',52);n(3100,.12,.4*k,900);break;
  case 'deep':k*=.55;note(66,3,.46*k,'sine',37,0,-.2,.7);note(99,2.6,.17*k,'triangle',52,.25,.2,.8);note(148,2.2,.06*k,'sine',84,.5,.3,.9);n(95,3.2,.55*k,38);break;
  case 'roar':k*=.55;note(104,1.9,.3*k,'sawtooth',44,0,0,.09);note(157,1.7,.17*k,'sawtooth',61,.05,-.2,.12);note(52,2.3,.5*k,'sine',30,0,0,.1);for(let i=0;i<13;i++)note(86+Math.random()*52,.13,.13*k,'square',52,.12+i*.115,(Math.random()-.5)*.5,.03);n(520,1.8,.9*k,130);n(1900,1.1,.17*k,420,.12);note(74,2.4,.2*k,'triangle',41,1.5,.3,.4);break;
  // Jäger, for the moment before its own voice is ready, and for browsers that cannot prepare one: see 12f-voices.js.
  case 'call':note(46,4,.4*k,'sine',36,0,0,1.2);note(150,3.4,.07*k,'sine',250,.2,.1,1.3);n(140,3.6,.4*k,60);break;
  case 'shriek':note(74,2.6,.4*k,'sine',34,0,0,.2);note(118,2.4,.1*k,'sawtooth',62,0,.1,.25);n(1200,2,.4*k,500);break;
  case 'surge':n(300,2.4,.6*k,130);break;
  case 'ink':n(170,1.9,.8*k,64);n(560,1.4,.25*k,190,.08);break;
  case 'grip':n(430,.5,.45*k,130);note(68,.6,.35*k,'sine',38,0,0,.03);break;
  case 'beak':n(1700,.1,.6*k,480);note(240,.16,.24*k,'triangle',105);break;
  // The net: four rockets at once, a hundred metres of wet rope coming down, and the line in its edge running shut.
  case 'netgun':note(74,.7,.6*k,'sine',30);n(300,.5,.9*k,80);n(2600,.16,.5*k,700);n(900,2.1,.42*k,3400,.05);n(5200,1.7,.12*k,2200,.08);for(let i=0;i<4;i++)n(1500,.1,.3*k,500,i*.035);break;
  case 'netfall':n(700,1.5,.5*k,240);n(2400,1.1,.22*k,800,.06);for(let i=0;i<12;i++)n(1200+Math.random()*900,.12,.13*k,400,Math.random()*.9);break;
  case 'purse':for(let i=0;i<30;i++){note(96+i*2.2,.08,.05*k,'sawtooth',88+i*2.2,i*.086);n(1900,.03,.12*k,900,i*.086)}n(420,2.6,.16*k,900);break;
  // The whale: a breath as long as a train, its call, the clicks it feels its way with, and the noise it makes coming out of the water.
  case 'blow':n(210,2.2,.9*k,520);n(620,2.6,.75*k,190,.04);n(1700,1.7,.22*k,500,.05);note(52,1.6,.3*k,'sine',31);for(let i=0;i<10;i++)n(900+Math.random()*1500,.2,.07*k,500,1.6+Math.random()*1.9);break;
  case 'whale':note(41,3.6,.42*k,'sine',29,0,0,.7);note(82.5,3.3,.12*k,'triangle',58,.05,0,.8);note(123,2.8,.05*k,'sawtooth',84,.1,.1,.9);n(150,3.2,.4*k,60,.1);break;
  case 'whaleclick':n(2300,.018,.9*k,1500);note(168,.05,.3*k,'triangle',90);n(420,.16,.22*k,160,.012);break;
  case 'whaleout':note(38,2.6,.55*k,'sine',24,0,0,.12);n(130,3,.9*k,420);n(700,2.6,.5*k,180,.12);n(2600,2.4,.16*k,900,.3);for(let i=0;i<14;i++)n(500+Math.random()*1800,.3,.12*k,300,.5+Math.random()*2);break;
  case 'creak':note(40,1.6,.2*k,'sawtooth',30,0,-.1,.4);n(300,1.2,.14*k,200,.06);break;
  case 'thunder':case 'rumble':for(let j=0;j<8;j++)note(119,2.23,.68,'noise',43,j*.23,1-j*.21,.12);break;
  case 'win':case 'rare':for(let [j,f] of (id==='rare'?[147,220,294,440,659,880]:[293.66,440,554,660]).entries())note(f,2.5,.114,'sine',f*1.001,j*.142,0,.06);break;
 }
}
function mixSound(dt){
 if(!audio)return;
 const b=boat,at=audio.currentTime,k=b.rpm/6000,distB=dist(player.pos,b.pos);
 const set=(param,v,r=.07)=>param.setTargetAtTime(v,at,r);
 set(master.gain,prefs.volume*(panel&&panel!=='catch'&&panel!=='radio'?.28:1));set(filter.frequency,under?575:17600,.14);
 const volume=(bus,v)=>{set(bus.gain,v);if(bus.send)set(bus.send.gain,v)};
 volume(mixer.engine,prefs.engineVolume);volume(mixer.lake,prefs.environmentVolume);
 volume(mixer.gear,prefs.fishingVolume*(under?.78:1));set(mixer.cues.frequency,under?4600:17600,.14);
 // Plain hiss stands in for wind and water until the real ones are ready.
 unpackSounds();
 const lake=mixLake(dt,set)?0:1;set(air.gain,lake*(.012+.125*wind),.4);set(air.lp,271+100*sin(now*.66));
 set(lapping.gain,lake*(.032+.018*sin(now*1.79)+.16*max(0,1-dist(landmarks[4],player.pos)/68)),.4);
 set(lapping.lp,537+127*sin(now*.86));
 mixRain(dt,set);mixCalls(dt);mixStereo(dt,set);mixDread(set);set(prop.gain,lake*.17*(1-exp(-abs(b.speed)*.05)));
 // The two plain tones only hum until the engine has been worked out, and for the small electric motor.
 const real=mixMotor(dt,set,distB);let gain=b.rpm>4&&!real?(b.id===7||b.trolling?.023:.095)*min(1,5/(1+distB)):0;
 set(engine.gain,gain);set(idling.gain,gain*1.5);set(engine.lp,168+k*273);
 set(engine.src.frequency,29+k*124);set(idling.src.frequency,53+k*237+2*sin(now*12));
 set(engine.pan,sin(angle(player.pos,b.pos)-look)*.68);
 // The drag clicks as fast as line leaves the reel, and a line near its limit creaks, higher the harder it is pulled.
 {const out=hooked()&&!panel?feel.payout:0,s=hooked()&&!panel?feel.stress:0,k=smoothstep(s,.7,1.08);mixReel(set,out,s);
 set(creak.gain,k*.055*(.35+.65*abs(sin(now*7.3+2*sin(now*3.1)))),.03);set(creak.src.frequency,58+95*s+14*sin(now*11),.04);set(creak.lp,500+1500*k)}
 // The winch and the slewing motor of the crane.
 if(manning()&&!panel){const turn=min(1,abs(wrap(look-boat.yaw-boat.crane.slew))*3)*(idle()?1:.3),wind=reeling()&&['soaking','fighting'].includes(act())?1:0;if((reelClock-=dt)<0&&turn+wind>.12){reelClock=.12;playTone(mixer.gear,wind?74+20*fishery.line_tension:52,.17,.028*wind+.016*turn,'sawtooth',wind?78+20*fishery.line_tension:54,0,.1,.04);if(wind)playTone(mixer.gear,2300,.02,.03,'noise',1500)}}
 if((soundClock-=dt)<0){
  soundClock=4+Math.random()*9;
  let pan=Math.random()*2-1;
  if(lake&&(night>.5||region===2)){
   for(let i=0;i<6;i++)playTone(mixer.lake,region===2?206:3610,.19,.03,'triangle',region===2?137:3461,.155*i,pan)
  }
 }
 if((noteClock-=dt)<0&&prefs.music>0&&!(radioOn()&&prefs.radio)){
  noteClock=6+Math.random()*10;
  let root=(storm>.6?110:night>.48?146.83:164.815)*(hooked()?.749:1);
  for(let i=0;i<4;i++)note(root*[1,1.497,2,2.514][i],8,.168*prefs.music,'sine',root*[1,1.5,2.002,2.511][i],i*.45,i*.34-.61,1.91)
 }
}
