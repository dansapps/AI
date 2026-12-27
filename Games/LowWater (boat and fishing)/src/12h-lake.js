// The voice of the lake itself: water along a moving hull, small waves that knock and gurgle under a resting one, wind, leaves, surf, the waterfall, and what sings at night.
// 12i-works.js makes loops of odd lengths, which never line up the same way twice, and single knocks. Here is decided what is heard where, and how loud.
const lakeKit={loops:{},gain:{},laps:[],knocks:[],over:false};let lapClock=1,knockClock=1,shoreClock=0;
const shoreAt={d:200,a:0,trees:0};
const lakeNames=['rush','wind','leaves','surf','falls','crickets','frogs'],freshTakes=new Set();
// A loop has been delivered: from now on it runs all the time, at its own level.
function lakeLoop(name,b){
 const s=audio.createBufferSource(),g=audio.createGain(),lp=audio.createBiquadFilter(),p=audio.createStereoPanner();s.buffer=b;s.loop=true;g.gain.value=0;lp.type='lowpass';lp.frequency.value=16000;s.connect(lp).connect(p).connect(g).connect(mixer.lake);s.start(0,Math.random()*b.duration);
 lakeKit.loops[name]=b;lakeKit.gain[name]={v:g.gain,lp:lp.frequency,pan:p.pan,rate:s.playbackRate}
}
function playBit(b,v,pan=0,cut=16000){const s=audio.createBufferSource(),g=audio.createGain(),p=audio.createStereoPanner(),f=audio.createBiquadFilter();s.buffer=b;s.playbackRate.value=.86+.3*Math.random();g.gain.value=v;p.pan.value=clamp(pan,-1,1);f.type='lowpass';f.frequency.value=cut;s.connect(f).connect(g).connect(p).connect(mixer.lake);s.start()}
// How far the nearest land is and where, and how many trees stand round about. Looked up twice a second.
function listenRound(dt){
 if((shoreClock-=dt)>0)return;shoreClock=.5;const S=shoreAt,p=player.pos;let best=200,a=0;for(let i=0;i<12;i++){const w=i/12*TAU;for(const r of [0,6,14,26,45,75,120]){if(r>=best)break;if(terrain(p.x+sin(w)*r,p.z-cos(w)*r)>.15){best=r;a=w;break}}}S.d=best;S.a=a;
 let n=0;const i=floor(p.x/32),j=floor(p.z/32);for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)n+=treeIndex.get(i+x+(j+y)*4096)?.length||0;S.trees=min(1,n/26)
}
function mixLake(dt,set){
 if(Object.keys(motorKits).length||!engineOf[boat.id]||now>9)askCrew('lake',{want:'lake'});if(lakeNames.some(n=>!lakeKit.gain[n]))return false;
 listenRound(dt);const K=lakeKit.gain,S=shoreAt,b=boat,on=mode==='playing'&&!under,aboard=player.state!=='foot',speed=abs(b.speed),run=min(1,speed/24),house=inLodge()?.12:sheltered()?.75:1,gust=min(1,shared.uWind.value),blow=.35*wind+.65*gust,dark=smoothstep(night,.35,.8)*(1-smoothstep(rain,.05,.3)),quiet=1-.8*run;
 const go=(k,v,r=.35)=>set(K[k].v,on?v:0,r);
 go('wind',house*(.03+.36*blow**1.3+.2*run*run),.5);set(K.wind.rate,.86+.3*blow+.25*run,.6);set(K.wind.lp,1100+9000*blow+5000*run,.5);
 // The rush along the hull grows with the speed and climbs in pitch.
 go('rush',aboard?.4*run**.8*(speed>.4?1:0):.4*run/(1+dist(player.pos,b.pos)/6),.18);set(K.rush.rate,.62+.62*run,.2);set(K.rush.lp,900+9500*run,.25);
 const near=1-smoothstep(S.d,8,110),side=sin(S.a-look);go('surf',house*near*(.09+.2*blow)*quiet,.6);set(K.surf.pan,side*.6*smoothstep(S.d,2,30),.5);set(K.surf.lp,2200+9000*near,.5);
 go('leaves',house*(1-smoothstep(S.d,30,120))*S.trees*(.04+.4*blow**1.2)*(region===5?0:1)*quiet,.6);set(K.leaves.pan,side*.35,.6);
 const f=landmarks[4]?dist(landmarks[4],player.pos):999;go('falls',house*.55/(1+(f/20)**2)*(f<260?1:0),.4);set(K.falls.lp,700+13000*exp(-f/55),.4);if(landmarks[4])set(K.falls.pan,sin(angle(player.pos,landmarks[4])-look)*min(.6,f/60),.3);
 const land=1-smoothstep(S.d,25,120);go('crickets',house*dark*land*(region===5||region===1?0:region===2?.5:1)*(game.season===3?0:1)*.085*quiet,1.2);set(K.crickets.lp,5200+9000*land,.8);set(K.crickets.pan,side*.3,.8);
 go('frogs',house*dark*land*(region===2?.2:region===0?.045:0)*(game.season===3?0:1)*quiet,1.2);set(K.frogs.pan,side*.35,.8);
 if(!on||panel)return true;
 // At rest, the small waves come and knock. The rougher the water, the more often and the harder.
 const chop=min(1,shared.uAmp.value*.75);if(aboard&&speed<4&&lakeKit.laps.length&&(lapClock-=dt)<0){lapClock=(.5+2.3*Math.random())/(.5+1.4*chop);playBit(lakeKit.laps[Math.random()*lakeKit.laps.length|0],(.05+.13*chop)*(.5+.5*Math.random()),(Math.random()*2-1)*.7,2500+5000*Math.random())}
 if(aboard&&speed>7&&lakeKit.knocks.length&&(knockClock-=dt)<0){knockClock=(.22+.9*Math.random())*(1.5-chop)/(.5+run);if(Math.random()<.25+.7*chop)playBit(lakeKit.knocks[Math.random()*lakeKit.knocks.length|0],(.05+.2*chop)*(.35+.65*Math.random())*(.4+.6*run),(Math.random()*2-1)*.35,3000+7000*Math.random())}
 return true
}
