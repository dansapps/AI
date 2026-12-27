// Rain. It is built from single drops: a click where each one lands and the short, rising note of the bubble it traps, thousands of them, each with its own pitch, weight and place.
// Four loops of different lengths never line up the same way twice, and a few drops close by are played one at a time on top.
let rainKit=null,rainWork=null,nearDrop=0;
function* brewRain(){
 const sr=audio.sampleRate,rnd=Math.random,kit={loops:{},single:[]},sheet=sec=>{const n=round(sr*sec),b=audio.createBuffer(2,n,sr);return {b,n,L:b.getChannelData(0),R:b.getChannelData(1)}};
 // click: how loud and how short the tap is. note: pitch, loudness, how long it rings and how far it rises. dull keeps only the low part of the tap.
 function drop(o,at,pan,{click=0,tap=.001,f=0,note=0,ring=.005,rise=0,wait=0,dull=0}){
  const {L,R,n}=o,l=cos((pan+1)*PI/4),r=sin((pan+1)*PI/4);let i=at|0;
  if(click){const len=min(sr*.05,tap*6*sr)|0,k=exp(-1/(tap*sr));let e=click,low=0;for(let j=0;j<len;j++){const x=rnd()*2-1;low+=(x-low)*(dull||.45);const y=(dull?low*2.2:x-low)*e*min(1,j/3+.25);e*=k;const q=(i+j)%n;L[q]+=y*l;R[q]+=y*r}}
  if(note){
   i+=wait*sr|0;const len=min(sr*.16,ring*6*sr)|0,k=exp(-1/(ring*sr));let e=note;
   if(rise){let p=0,w=f*TAU/sr;const up=1+rise/len;for(let j=0;j<len;j++){p+=w;w*=up;const y=sin(p)*e*min(1,j/14);e*=k;const q=(i+j)%n;L[q]+=y*l;R[q]+=y*r}}
   else{const c=2*cos(f*TAU/sr);let a=sin(f*TAU/sr)*e,b=0;for(let j=0;j<len;j++){const y=a;a=(c*a-b*k)*k;b=y;const q=(i+j)%n;L[q]+=y*l;R[q]+=y*r}}
  }
 }
 // Most drops are small and a few are big, as in real rain.
 const weight=()=>min(6,pow(rnd()+.004,-.55)-.8),pitch=(a,b)=>a*pow(b/a,rnd());
 // Close by, on water: every drop can be told apart.
 {const o=sheet(5.3);for(let i=0,n=5.3*330;i<n;i++){const w=weight();drop(o,rnd()*o.n,rnd()*1.8-.9,{click:.034*w,tap:.0003+.0008*rnd(),f:pitch(1900,9200)/(1+.14*w),note:rnd()<.62?.021*w:0,ring:.0014+.0055*rnd(),wait:.001+.006*rnd()});if(i%40===0)yield}
  for(let i=0;i<5.3*6;i++){drop(o,rnd()*o.n,rnd()*1.6-.8,{click:.07,tap:.001,f:pitch(620,1700),note:.016+.034*rnd(),ring:.007+.012*rnd(),rise:.06+.2*rnd(),wait:.004+.012*rnd()});if(i%12===0)yield}kit.loops.close=o.b;yield}
 // Farther off: too many to count, but still a crackle and not a hiss.
 {const o=sheet(7.7);for(let i=0,n=7.7*2300;i<n;i++){const w=weight();drop(o,rnd()*o.n,rnd()*2-1,{click:.0175*w,tap:.0003+.0009*rnd()*rnd(),f:rnd()<.3?pitch(1500,7000):0,note:.0068*w,ring:.0011+.0032*rnd()});if(i%90===0)yield}
  for(let i=0;i<7.7*20;i++){drop(o,rnd()*o.n,rnd()*2-1,{f:pitch(700,2100),note:.004+.009*rnd(),ring:.005+.009*rnd(),rise:.03+.14*rnd()});if(i%25===0)yield}kit.loops.wide=o.b;yield}
 // The whole lake: a soft roar that swells and thins, darker than noise, different in each ear.
 {const o=sheet(9.1),swell=Array.from({length:5},(_,i)=>[(i+1+(rnd()*2|0))/9.1*TAU,rnd()*TAU,.5/(i+1.4)]);
  for(const S of [o.L,o.R]){
   let a=0,b=0,c=0,d=0,e=0;const fade=sr*.4|0,m=o.n+fade,tmp=new Float32Array(m);for(let i=0;i<m;i++){const x=rnd()*2-1;a+=(x-a)*.03;b+=(x-b)*.13;c+=(b-c)*.05;d+=(x-d)*.36;e+=(d-e)*.12;tmp[i]=a*.24+(b-c)*.5+(d-e)*.42;if(i%9000===0)yield}
   for(let i=0,g=1,step=0;i<o.n;i++){if(i%480===0){const at=t=>{let g=1;for(const [w,p,k]of swell)g+=k*sin(w*t+p+(S===o.R?.7:0));return max(.25,g)};g=at(i/sr);step=(at((i+480)/sr)-g)/480;if(i%9600===0)yield}const y=i<fade?tmp[i]*sqrt(i/fade)+tmp[o.n+i]*sqrt(1-i/fade):tmp[i];S[i]=y*.12*g;g+=step}
  }
  kit.loops.lake=o.b}
 // On a roof, a hood or the deck: dull knocks with a little hollow behind them.
 {const o=sheet(6.1);for(let i=0,n=6.1*125;i<n;i++){const w=weight();drop(o,rnd()*o.n,rnd()*1.5-.75,{click:.045*w,tap:.0012+.003*rnd(),dull:.05+.13*rnd(),f:pitch(150,520),note:.02*w,ring:.006+.014*rnd()});if(i%25===0)yield}
  kit.loops.roof=o.b;yield}
 for(let i=0;i<10;i++){const o=sheet(.2),big=i>6;drop(o,0,0,{click:big?.12:.09,tap:big?.0016:.0008,f:big?pitch(640,1200):pitch(1700,5200),note:big?.16:.15,ring:big?.012+.01*rnd():.003+.007*rnd(),rise:big?.22:.05+.12*rnd(),wait:.004+.008*rnd()});kit.single.push(o.b)}
 // Each loop runs all the time at its own level.
 kit.gain={};kit.tone=audio.createBiquadFilter();kit.tone.type='lowpass';kit.tone.frequency.value=15000;kit.tone.connect(mixer.lake);
 for(const [k,b]of Object.entries(kit.loops)){const s=audio.createBufferSource(),g=audio.createGain();s.buffer=b;s.loop=true;g.gain.value=0;s.connect(g).connect(k==='roof'?mixer.lake:kit.tone);s.start(0,rnd()*b.duration);kit.gain[k]=g.gain}
 rainKit=kit
}
// True where something keeps the rain off: the lodge or a hardtop.
function sheltered(){
 if(player.state==='foot')return inLodge();const r=boat.roof;if(!r)return false;const l=player.local,k=boat.cs;return abs(l.x)<r.w*k&&l.z>boat.zc+r.z0*k&&l.z<boat.zc+r.z1*k
}
function mixRain(dt,set){
 const coming=rain>.02||[3,4,5].includes(weather);if(!rainKit){if(coming&&dt>0){rainWork??=brewRain();const t=performance.now();while(!rainWork.next().done&&performance.now()-t<3.5);}return}
 const r=smoothstep(rain,.02,1),K=rainKit,roof=sheltered(),inside=roof&&player.state==='foot',gust=1+.2*sin(now*.37)+.14*sin(now*.93+1.7)+.08*sin(now*2.3),open=roof?inside?.22:.62:1,on=rain>.02?1:0;
 // Keep individual drops audible over lake noise in light rain. Fade the
 // last drops as the shower clears instead of cutting them off at 2%.
 const patter=smoothstep(rain,0,.12)*(.55+.45*r+.26*(1-r)**2);
 set(K.gain.close,patter*1.4*open,.4);set(K.gain.wide,on*pow(r,.8)*2.4*gust*open,.35);set(K.gain.lake,on*pow(r,1.3)*.66*gust*(roof?.8:1),.4);set(K.gain.roof,on*(roof?1.2:onDeck()||helm()?.42:.22)*(.25+.75*r),.3);
 set(K.tone.frequency,inside?1700:roof?7000:15000,.2);
 if(on&&!under&&(nearDrop-=dt)<0){
  nearDrop=(.03+.16*Math.random())/(.35+r);const s=audio.createBufferSource(),g=audio.createGain(),p=audio.createStereoPanner(),big=Math.random()<.16;s.buffer=K.single[big?7+(Math.random()*3|0):Math.random()*7|0];s.playbackRate.value=.75+Math.random()*.7;
  g.gain.value=(.04+.15*Math.random()**2)*(big?1.1:1)*open;p.pan.value=Math.random()*1.7-.85;s.connect(g).connect(p).connect(K.tone);s.start()
 }
}
