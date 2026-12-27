// Bird calls. Each is built from the pitch line, overtones and roughness of the real one, a few versions of each, and heard with the echo of a lake.
let callKit=null,callWork=null;
function* brewCalls(){
 const sr=audio.sampleRate,rnd=Math.random,kit={},pick=(a,b)=>a+(b-a)*rnd();
 const sheet=s=>{const b=audio.createBuffer(1,Math.ceil(sr*s),sr);return {b,D:b.getChannelData(0)}};
 // One syllable. f gives the pitch from start (0) to end (1); body is how strong an overtone at a given pitch is; rough flutters it; hiss adds breath.
 function* say(o,at,d,f,{body,loud=1,a=.02,r=.07,rough=0,flutter=60,hiss=0}){
  const n=min(o.D.length-(at*sr|0),d*sr)|0,from=at*sr|0;let p=0,fp=rnd()*TAU,low=0,amps=[],step=0;
  for(let i=0;i<n;i++){
   const x=i/n;if(i%128===0){const hz=f(x);step=hz*TAU/sr;amps=[];for(let k=1;k<=18&&k*hz<9500;k++){const v=body(k*hz,k);amps.push(v)}const s=hypot(...amps)||1;amps=amps.map(v=>v/s)}
   p+=step;let y=0;for(let k=0;k<amps.length;k++)y+=amps[k]*sin(p*(k+1));
   if(rough){fp+=TAU*flutter*(1+.25*(rnd()-.5))/sr;y*=1-rough*(.5+.5*sin(fp))}if(hiss){low+=(rnd()*2-1-low)*.32;y=y*(1-hiss*.5)+low*hiss*1.5}
   const t=i/sr,left=d-t;o.D[from+i]+=y*loud*min(1,t/a)*min(1,left/r)*.8;if(i%2400===2399)yield
  }
 }
 const rise=(x,a,b)=>smoothstep(x,a,b),peak=(c,w)=>h=>exp(-(((h-c)/w)**2)),dull=(...v)=>(h,k)=>v[k-1]||0;
 const make=function*(name,many,fn){kit[name]=[];for(let i=0;i<many;i++){yield* fn(i,b=>kit[name].push(b));yield}};
 yield* make('loon',3,function*(i,done){const o=sheet(2.7);
  if(i<2){const lo=pick(610,680),hi=lo*pick(1.45,1.56);yield* say(o,.02,2.3,x=>lerp(lo,hi,rise(x,.2,.32))-(hi-lo*1.06)*rise(x,.7,.84)+3*sin(x*70),{body:dull(1,.07,.03),a:.16,r:.4})}
  else yield* say(o,.02,1.25,x=>lerp(780,1120,sin(PI*min(1,x*1.1)))+130*sin(x*TAU*9.5),{body:dull(1,.13,.06),a:.06,r:.22});done(o.b)});
 yield* make('gull',4,function*(i,done){const n=[1,3,5,4][i],o=sheet(.45*n+.2),top=pick(1080,1230);for(let k=0;k<n;k++)yield* say(o,k*.42,pick(.3,.36),x=>lerp(760,top*(1-.02*k),rise(x,0,.24))-(top-800)*rise(x,.38,1),{body:dull(.45,1,.85,.5,.34,.2,.1),loud:.95**k,rough:.18,flutter:88,a:.03,r:.12});done(o.b)});
 yield* make('goose',4,function*(i,done){const n=i<2?1:2,o=sheet(.42*n+.1),lo=pick(300,345),hi=lo*pick(1.76,1.9);for(let k=0;k<n;k++)yield* say(o,k*.4,pick(.26,.33),x=>x<.3?lo:hi+26*sin(PI*x)-60*rise(x,.8,1),{body:dull(.5,1,.95,.75,.5,.34,.22,.13,.08),rough:.22,flutter:52,a:.012,r:.06});done(o.b)});
 yield* make('duck',4,function*(i,done){const n=[2,4,6,5][i],o=sheet(.24*n+.2);let t=0;for(let k=0;k<n;k++){const d=pick(.14,.19)*(k?1:1.25);yield* say(o,t,d,x=>lerp(292,238,x),{body:h=>peak(1150,420)(h)+.65*peak(2450,650)(h)+.12,loud:.93**k,rough:.4,flutter:47,hiss:.12,a:.01,r:.05});t+=d+pick(.045,.075)}done(o.b)});
 yield* make('crow',4,function*(i,done){const n=[1,3,2,3][i],o=sheet(.54*n+.1);for(let k=0;k<n;k++)yield* say(o,k*pick(.46,.52),pick(.25,.31),x=>510+95*sin(PI*x**.8)-60*x,{body:h=>peak(1500,620)(h)+.35*peak(2900,700)(h)+.1,rough:.5,flutter:78,hiss:.34,a:.015,r:.07});done(o.b)});
 yield* make('raven',3,function*(i,done){const n=[1,2,3][i],o=sheet(.5*n+.1);for(let k=0;k<n;k++)yield* say(o,k*.46,pick(.3,.38),x=>lerp(318,258,x),{body:h=>peak(980,430)(h)+.3*peak(2000,500)(h)+.12,rough:.82,flutter:35,hiss:.2,a:.015,r:.08});done(o.b)});
 yield* make('heron',2,function*(i,done){const n=1+i,o=sheet(.75*n+.1);for(let k=0;k<n;k++)yield* say(o,k*.66,pick(.42,.52),x=>lerp(205,168,x),{body:h=>peak(820,360)(h)+.6*peak(1650,520)(h)+.2,rough:.85,flutter:41,hiss:.42,a:.02,r:.12});done(o.b)});
 yield* make('eagle',3,function*(i,done){const o=sheet(1.7);let t=0;for(let k=0;k<8;k++){const long=k>5,d=long?.17:pick(.06,.085),hi=3350-k*70;yield* say(o,t,d,x=>hi-(long?760:420)*x+(long?120*sin(x*TAU*3):0),{body:dull(1,.24,.08),loud:k<2?.6+.2*k:1,a:.008,r:.03,rough:.12,flutter:110});t+=d+(long?.07:pick(.05,.075))}done(o.b)});
 yield* make('swallow',4,function*(i,done){const o=sheet(.9);let t=0;for(let k=0;k<7+rnd()*5;k++){const d=pick(.024,.055),a=pick(3300,5600),b=a*pick(.72,1.35);yield* say(o,t,d,x=>lerp(a,b,x),{body:dull(1,.12),loud:pick(.5,1),a:.004,r:.014});t+=d+pick(.012,.05);if(t>.8)break}done(o.b)});
 yield* make('dolphin',3,function*(i,done){const o=sheet(1.3);let t=0;for(let k=0;k<2+i;k++){const a=pick(5200,7000),b=pick(8200,10500),d=pick(.22,.36);yield* say(o,t,d,x=>lerp(a,b,rise(x,.1,.6))-(b-a)*.6*rise(x,.7,1),{body:dull(1),a:.03,r:.06,loud:.8});t+=d+pick(.04,.1);if(t>.9)break}for(let k=0;k<16;k++)yield* say(o,.7+k*.028*(1-k*.02),.006,()=>4200,{body:dull(1,.6),a:.0008,r:.004,loud:.5});done(o.b)});
 // Small birds in the trees: a clear two-note whistle, a rolling phrase and a trill.
 yield* make('song',6,function*(i,done){const o=sheet(1.9);
  if(i<2){const f=pick(3750,4150);yield* say(o,.02,.42,x=>f+18*sin(x*9),{body:dull(1,.03),a:.04,r:.07});yield* say(o,.52,.5,x=>f*.84,{body:dull(1,.03),a:.04,r:.1})}
  else if(i<4){let t=0;for(let k=0;k<6;k++){const a=pick(2100,2900),b=a*pick(.78,1.28),d=pick(.12,.2);yield* say(o,t,d,x=>lerp(a,b,x)+90*sin(x*TAU*2),{body:dull(1,.1,.03),loud:pick(.6,1),a:.02,r:.05});t+=d+pick(.05,.12);if(t>1.6)break}}
  else{const a=pick(4200,5200);for(let k=0;k<14;k++)yield* say(o,k*.075,.05,x=>a-700*x,{body:dull(1,.05),loud:.4+.6*sin(PI*k/14),a:.006,r:.02})}done(o.b)});
 // The far shore answering: a soft, dark tail that starts a moment late.
 {const n=sr*2.4|0,b=audio.createBuffer(2,n,sr);for(let c=0;c<2;c++){const D=b.getChannelData(c);let l=0;for(let i=0;i<n;i++){const t=i/sr-.07;if(t>0){l+=(rnd()*2-1-l)*.24;D[i]=l*exp(-t/.5)*(1+1.4*exp(-(((t-.34-.05*c)/.03)**2)))}if(i%9600===0)yield}}
  const v=audio.createConvolver();v.buffer=b;const g=audio.createGain();g.gain.value=.5;v.connect(g).connect(filter);kit.echo=v;
  // Three sends share the same reverb. Changing a slider also fades the
  // echo of a call or horn that is already playing.
  for(const bus of [mixer.lake,mixer.engine,mixer.gear]){
   bus.send=audio.createGain();bus.send.gain.value=bus.gain.value;bus.send.connect(v)
  }
 }
 callKit=kit
}
const voices={gull:.2,goose:.22,duck:.17,hen:.17,crow:.2,raven:.2,heron:.17,egret:.12,eagle:.2,loon:.24,swallow:.05,song:.07,dolphin:.05};
// Play one call from where the bird is. far is how much of the echo comes with it.
function cry(kind,at,k=1,all=false){
 if(!audio||!callKit||!prefs.volume||under||mode!=='playing'||panel)return;const name={hen:'duck',egret:'heron'}[kind]||kind,list=callKit[name],loud=voices[kind];if(!list)return;
 const d=hypot(at.x-camera.position.x,at.y-camera.position.y,at.z-camera.position.z);if(d>420)return;const g=audio.createGain(),lp=audio.createBiquadFilter(),pan=audio.createStereoPanner(),side=sin(angle(player.pos,at)-look);
 lp.type='lowpass';lp.frequency.value=max(1500,15000/(1+d/110));pan.pan.value=clamp(side*min(1,d/6)*.85,-.9,.9);g.gain.value=k*loud*1.7/(1+d/13)*(1-.5*rain);g.connect(lp).connect(pan).connect(mixer.lake);const wetG=audio.createGain();wetG.gain.value=min(.9,.12+d/140)*({loon:1.7,eagle:1.2,goose:1}[name]||.7);lp.connect(wetG).connect(mixer.lake.send);
 for(let i=0,n=all?2+Math.random()*2:1;i<n;i++){const s=audio.createBufferSource();s.buffer=list[Math.random()*list.length|0];s.playbackRate.value=.95+Math.random()*.1;s.connect(g);s.start(audio.currentTime+i*(.12+.3*Math.random()))}
}
// Built a little at a time once sound is running, then small birds sing from the trees by day.
let songClock=3;
function mixCalls(dt){
 if(!callKit){if(dt>0&&(!rainWork||rainKit)){callWork??=brewCalls();const t=performance.now();while(!callWork.next().done&&performance.now()-t<2.5);}return}
 if((songClock-=dt)<0){songClock=3+Math.random()*8;if(daylight()&&!rough()&&!lurking()&&region!==5&&region!==4){const a=Math.random()*TAU,r=16+Math.random()*50,x=player.pos.x+cos(a)*r,z=player.pos.z+sin(a)*r;if(terrain(x,z)>.6)cry('song',vec(x,8,z),1)}}
}
