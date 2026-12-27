// Sounds that are prepared once and then played back. A big splash used to be some thirty oscillators of its own, and a monster thrashing about started
// hundreds of them in a second, more than the sound thread of a modest computer can take without stuttering. Now each is one recording.
// Jäger's own voice is made here as well: long and smooth, with an echo as from the bottom of the lake.
const vault={},gapOf={splash:.07,burst:.13,slap:.11,slam:.28,thud:.24,thunder:.5,rumble:.5,horn:.8,whale:2,blow:1.2,whaleout:1.4,whaleclick:.035,netgun:1,netfall:1,purse:2,ignition:1,grip:.4,creak:1.3,shriek:2.4,call:3.4,surge:1.5,ink:.9,beak:.35,hum:5,gape:1.8,clamp:.6,grind:1.1,gulp:.6,deep:1.6,roar:1.6,crunch:.3};
// How loud a take is when asked for k. Takes of a splash are made in three sizes, because a big one is not just a louder small one.
const takesOf={splash:[1,1,1],burst:[1,1,3,3,6],slap:[1,1],slam:[1,1],thud:[1],crunch:[1],deep:[1],roar:[1],netfall:[1],purse:[1]};
// How much of a sound comes back from the hills, and from how many metres on it loses its edge.
const backOf={thunder:.9,rumble:.7,horn:.9,netgun:.8,slam:.16,burst:.14,whaleout:.5,blow:.4,whale:.5,roar:.4,shriek:.4,crunch:.2},dullOf={thunder:900,rumble:900,horn:200,blow:130,whale:260,whaleout:170,whaleclick:120,burst:60,netgun:200};
const whaleSounds=new Set(['whale','blow','whaleclick','whaleout']);
// One bad number in the sound chain would silence the whole game until it is reloaded, so every take is looked over before it is let in, and set to its level.
function checked(b,level){
 let top=0;for(let c=0;c<2;c++){
  const a=b.getChannelData(c);
  for(let i=0;i<a.length;i++){const v=a[i];if(!Number.isFinite(v))throw Error('a prepared sound is broken');top=max(top,abs(v))}
 }
 if(level&&top>0)for(let c=0;c<2;c++){const a=b.getChannelData(c);for(let i=0;i<a.length;i++)a[i]*=level/top}return b
}
async function fillVault(){
 if(fillVault.done||!window.OfflineAudioContext)return;fillVault.done=true;
 const live=audio,sr=min(44100,live.sampleRate),rec=async(len,fn)=>{const o=new OfflineAudioContext(2,Math.ceil(len*sr),sr);fn(o);return o.startRendering()};
 try{
  // Render dry takes. All voices share the live lake reverb, including its tail.
  for(const [id,[len,level,fn]] of Object.entries(deepVoices)){
   let desk;const b=await rec(len,o=>{desk=voiceDesk(o,len);fn(desk)});
   vault[id]={takes:[{k:1,b:checked(b,level)}],wet:desk.send,at:-9,k:0}
  }
  for(const [id,ks] of Object.entries(takesOf)){
   const takes=[];for(const k of ks)takes.push({k,b:await rec({deep:4.4,roar:4.2,burst:2.3,slam:1.3,netfall:1.8,purse:3.4}[id]||1.1,o=>{const was=[audio,master,prefs.volume];audio=o;master=o.destination;prefs.volume=1;try{synth(id,k)}finally{[audio,master,prefs.volume]=was}})});
   for(const t of takes){checked(t.b,id==='splash'||id==='burst'?.62:0);balanceImpact(id,t.b)}vault[id]??={takes,at:-9,k:0}
  }
  vault.dread=checked(await dreadLoop(),.7);const s=live.createBufferSource(),g=live.createGain();s.buffer=vault.dread;s.loop=true;g.gain.value=0;s.connect(g).connect(mixer.lake);s.start();vault.dreadGain=g.gain
 }catch(e){console.warn('Prepared sounds are not available',e)}
}
// Plays one. far is the distance in metres: water and air take the top off a sound long before they silence it.
// The takes have matching impact levels. Select their texture by size, but
// keep volume continuous across the boundaries between adjacent sizes.
// The initial impact sets perceived size. Match its energy once per take
// so a change of texture does not sound like a sudden change in volume.
function balanceImpact(id,b){
 if(id!=='splash'&&id!=='burst')return;
 const n=min(b.length,round(b.sampleRate*.3));let energy=0;
 for(let c=0;c<2;c++){
  const a=b.getChannelData(c);
  for(let i=0;i<n;i++)energy+=a[i]*a[i]
 }
 const scale=clamp(.1/sqrt(energy/(2*n)),.74,1.32);
 for(let c=0;c<2;c++){
  const a=b.getChannelData(c);
  for(let i=0;i<a.length;i++)a[i]*=scale
 }
}
function waterAttenuation(id,far){
 if(!far||id!=='burst'&&id!=='splash')return 1;
 return 1/sqrt(1+(far/(id==='burst'?44:26))**2)
}
function waterGain(id,k,far){
 const level=id==='burst'?sqrt(k)*.82:pow(k,.72);
 return level*waterAttenuation(id,far)
}
function playTake(id,k,far=0,pan=0){
 const v=vault[id];if(!v?.takes)return false;
 const t=audio.currentTime,waterHit=id==='burst'||id==='splash';
 const strength=waterHit?waterGain(id,k,far):k;
 if(t-v.at<(gapOf[id]||.05)&&strength<v.k*1.5)return true;
 if(!prefs.volume)return true;v.at=t;v.k=strength;
 const near=v.takes.filter(q=>abs(q.k-k)===min(...v.takes.map(q=>abs(q.k-k))));
 const q=near[floor(Math.random()*near.length)],s=audio.createBufferSource(),g=audio.createGain();
 s.buffer=q.b;s.playbackRate.value=id==='horn'?boat.id>7?.56:1:.95+.1*Math.random();
 g.gain.value=waterHit?strength:k/q.k;let end=s.connect(g);
 if(far>12){
  const f=audio.createBiquadFilter();f.type='lowpass';
  f.frequency.value=max(700,15000*exp(-(far-12)/(dullOf[id]||30)));end=end.connect(f)
 }
 if(deepVoices[id]&&(whaleSounds.has(id)?whale.state!=='away':jaeger.state!=='away'||angler.state!=='away')){
  const at=whaleSounds.has(id)?whale.body.at:angler.state==='away'?jaeger.head:angler.head;
  pan=sin(angle(player.pos,at)-look)*.55
 }
 if(pan){const p=audio.createStereoPanner();p.pan.value=clamp(pan,-1,1);end=end.connect(p)}
 const bus=effectBus(id);end.connect(bus);
 const back=(under?0:backOf[id]||0)+.65*(v.wet||0);
 if(back&&bus.send){
  const e=audio.createGain();
  e.gain.value=back*(sheltered()&&player.state==='foot'?.2:1);end.connect(e).connect(bus.send)
 }
 s.start();return true
}
// ---- A small studio. Everything moves along smooth curves, so nothing in it can click.
function voiceDesk(o,len){
 const out=o.createGain(),comp=o.createDynamicsCompressor(),fade=o.createGain();
 comp.threshold.value=-16;comp.ratio.value=4;out.connect(comp).connect(fade).connect(o.destination);
 fade.gain.setValueAtTime(1,max(0,len-.5));fade.gain.linearRampToValueAtTime(0,len-.01);
 // pts are [time, value] pairs.
 const curve=(param,pts)=>{const n=Math.ceil(len*90),a=new Float32Array(n);for(let i=0,j=0;i<n;i++){const t=i/(n-1)*len;while(j<pts.length-2&&t>pts[j+1][0])j++;a[i]=pts.length<2?pts[0][1]:lerp(pts[j][1],pts[j+1][1],smoothstep(t,pts[j][0],pts[j+1][0]))}param.setValueCurveAtTime(a,0,len)};
 const D={o,out,send:0,wet:v=>D.send=v,curve,
  tone(type,f,g,{to=out,tune=0,shake=0,rate=5}={}){const s=o.createOscillator(),v=o.createGain();s.type=type;curve(s.frequency,f);s.detune.value=tune;if(shake){const l=o.createOscillator(),m=o.createGain();l.frequency.value=rate;m.gain.value=shake;l.connect(m).connect(s.detune);l.start()}v.gain.value=0;curve(v.gain,g);s.connect(v).connect(to);s.start();return v},
  hiss(g,{to=out}={}){const s=o.createBufferSource(),v=o.createGain();s.buffer=noiseBuffer;s.loop=true;curve(v.gain,g);s.connect(v).connect(to);s.start(0,Math.random()*3);return v},
  band(type,f,q,{to=out,gain=1}={}){const b=o.createBiquadFilter(),v=o.createGain();b.type=type;b.Q.value=q;curve(b.frequency,f);v.gain.value=gain;b.connect(v).connect(to);return b},
  drive(k,{to=out,gain=1}={}){const s=o.createWaveShaper(),v=o.createGain(),a=new Float32Array(1025);for(let i=0;i<1025;i++)a[i]=Math.tanh((i/512-1)*k);s.curve=a;s.oversample='2x';v.gain.value=gain;s.connect(v).connect(to);return s},
  bubbles(n,from,to,v){for(let i=0;i<n;i++){const t=lerp(from,to,Math.random()),d=.12+.2*Math.random(),f=130+360*Math.random()**2,s=o.createOscillator(),g=o.createGain(),p=o.createStereoPanner();p.pan.value=Math.random()*1.4-.7;s.frequency.setValueAtTime(f,t);s.frequency.exponentialRampToValueAtTime(f*2.1,t+d);const a=new Float32Array(24);for(let j=0;j<24;j++)a[j]=v*sin(PI*j/23)**2;g.gain.setValueAtTime(0,0);g.gain.setValueCurveAtTime(a,t,d);s.connect(g).connect(p).connect(out);s.start(t);s.stop(t+d+.02)}}};
 return D
}
// Length in seconds, how loud its loudest moment is, and what is in it.
const deepVoices={
 // The whale. A groan that climbs out of the depth and sinks back, with a rattle of clicks in it like a door that has not been opened for a hundred years.
 whale:[8,.6,D=>{
  D.wet(1.9);const f=[[0,47],[1.5,74],[2.9,88],[4.3,63],[6.8,38]],g=[[0,0],[1.2,.36],[3.2,.3],[6.4,0]],head=D.band('lowpass',[[0,160],[2,620],[3.4,480],[6.5,140]],3.2,{gain:.55});
  for(const d of [-13,2,11])D.tone('sawtooth',f,g,{to:head,tune:d,shake:17,rate:2.3+d*.01});D.tone('sine',f.map(v=>[v[0],v[1]*.5]),g.map(v=>[v[0],v[1]*1.25]));
  D.tone('sine',[[0,190],[2.1,412],[3,366],[4.6,268],[6.4,150]],[[0,0],[1.9,.07],[3.6,.045],[6,0]],{shake:26,rate:5.1});D.tone('triangle',[[0,141],[2.4,309],[4.4,205],[6.4,120]],[[0,0],[2.2,.05],[4,.035],[6,0]],{shake:18,rate:3.7});
  const jaw=D.o.createGain();jaw.connect(D.band('bandpass',[[0,1100],[3,1500],[6,900]],2.4,{gain:.5}));jaw.connect(D.band('bandpass',[[0,2700],[3,3300],[6,2300]],4,{gain:.26}));D.tone('sawtooth',[[0,5],[2.6,9],[4.4,34],[5.6,62],[6.6,20]],[[0,0],[2.4,.05],[4.6,.3],[5.8,.2],[6.7,0]],{to:jaw});
  D.hiss([[0,0],[2,.1],[6,0]],{to:D.band('lowpass',[[0,120],[2.4,420],[6,120]],1)})}],
 // One breath: a burst like a train letting off steam, a roar in a pipe as wide as a man, the long hiss after it, and then the air going back in.
 blow:[5.6,.52,D=>{
  D.wet(.7);const pipe=D.band('bandpass',[[0,190],[.12,520],[.9,360],[2.4,210]],1.1,{gain:1.5}),wide=D.band('lowpass',[[0,900],[.08,5200],[.8,3000],[2.8,900]],.7,{gain:.7});for(const to of [pipe,wide])D.hiss([[0,0],[.045,1],[.35,.72],[1.3,.3],[2.7,0]],{to});
  D.tone('sine',[[0,66],[.3,41],[1.6,30]],[[0,0],[.05,.7],[.6,.35],[1.7,0]]);D.tone('sawtooth',[[0,31],[.4,38],[2,24]],[[0,0],[.1,.3],[1.2,.12],[2.1,0]],{to:D.band('bandpass',[[0,170],[1,260],[2,150]],2.6),shake:120,rate:11});
  D.hiss([[0,0],[.5,.02],[1.2,.2],[3.6,0]],{to:D.band('highpass',[[0,3000],[3.6,5200]],.6,{gain:.5})});D.bubbles(18,1.1,4.2,.035);D.hiss([[0,0],[3.3,0],[3.9,.4],[4.35,.3],[4.5,0]],{to:D.band('bandpass',[[0,380],[3.3,380],[4.4,980]],1.6)})}],
 whaleclick:[.9,.32,D=>{D.wet(.9);D.hiss([[0,0],[.004,1],[.014,.2],[.05,0]],{to:D.band('bandpass',[[0,2500],[.05,1500]],1.6,{gain:1.6})});D.tone('triangle',[[0,210],[.06,96]],[[0,0],[.005,.5],[.09,0]]);D.tone('sine',[[0,1180],[.2,1040]],[[0,0],[.004,.12],[.2,0]])}],
 // A hundred metres of animal leaving the water.
 whaleout:[6,.52,D=>{
  D.wet(.6);D.hiss([[0,0],[.5,.9],[1.5,.7],[3,.5],[5.6,0]],{to:D.band('lowpass',[[0,170],[.7,1500],[2,620],[5.5,160]],.8)});D.hiss([[0,0],[.4,.05],[1.1,.3],[2.6,.22],[5.4,0]],{to:D.band('bandpass',[[0,1500],[1.2,3600],[5.4,1700]],.6)});
  D.tone('sine',[[0,30],[.9,52],[2.6,34],[4.6,25]],[[0,0],[.6,.7],[2.4,.4],[4.6,0]]);for(const d of [-17,9])D.tone('sawtooth',[[0,36],[1,61],[3,40]],[[0,0],[.7,.22],[2.8,0]],{to:D.band('lowpass',[[0,180],[1,560],[3,160]],2),tune:d,shake:30,rate:6});D.bubbles(30,1.2,5,.05)}],
 // Four rockets one after another, and a hundred metres of line going after them.
 netgun:[3.6,.66,D=>{
  D.wet(.5);for(const [t,v]of [[.004,1],[.03,.8],[.062,.85],[.1,.6]]){D.hiss([[0,0],[t,0],[t+.004,v],[t+.05,v*.35],[t+.3,0]],{to:D.band('lowpass',[[0,6500],[t+.02,6500],[t+.3,500]],.8,{gain:1.1})});D.tone('sine',[[0,120],[t,120],[t+.25,38]],[[0,0],[t,0],[t+.01,.8*v],[t+.4,0]])}
  D.hiss([[0,0],[.1,.5],[.9,.32],[2.6,0]],{to:D.band('bandpass',[[0,700],[.8,2600],[2.6,4200]],.9)});D.hiss([[0,0],[.15,.2],[1.6,.12],[3,0]],{to:D.band('bandpass',[[0,1800],[.5,5200],[3,2600]],5)});D.tone('sawtooth',[[0,30],[.3,96],[1.8,70],[3,28]],[[0,0],[.2,.1],[1.8,.07],[3,0]],{to:D.band('bandpass',[[0,1400],[1.5,2200],[3,1100]],3),shake:60,rate:13})}],
 // Two brass throats, a fifth apart, and the air that blows through them.
 horn:[2,.28,D=>{D.wet(.25);const bell=D.band('lowpass',[[0,500],[.12,2300],[1.1,1900],[1.4,500]],.9,{gain:.6});for(const f of [233,234.1,349.5,351])D.tone('sawtooth',[[0,f*.94],[.09,f],[1.1,f],[1.35,f*.95]],[[0,0],[.05,.3],[1.08,.3],[1.3,0]],{to:bell,shake:4,rate:5});D.hiss([[0,0],[.04,.2],[.3,.07],[1.2,0]],{to:D.band('bandpass',[[0,1900]],.8)})}],
 // The starter turns the engine over four times, then it catches and clears its throat.
 ignition:[1.9,.38,D=>{D.wet(.12);const box=D.band('bandpass',[[0,620],[.7,760],[.9,300]],1.3,{gain:1.3});for(let i=0;i<4;i++){const t=.03+i*.16;D.tone('sawtooth',[[0,88],[t,74],[t+.08,104],[t+.16,76]],[[0,0],[t,.05],[t+.07,.42],[t+.15,.08],[t+.18,0]],{to:box,shake:20,rate:23})}D.hiss([[0,0],[.05,.2],[.66,.2],[.7,0]],{to:D.band('bandpass',[[0,2600]],2)});
  for(const [t,v]of [[.7,.8],[.79,1],[.87,.9],[.95,.8],[1.03,.62],[1.12,.5]]){D.tone('sine',[[0,118],[t,118],[t+.09,58]],[[0,0],[t,0],[t+.008,v*.7],[t+.12,0]]);D.hiss([[0,0],[t,0],[t+.006,v*.6],[t+.09,0]],{to:D.band('lowpass',[[0,1500]],.9)})}}],
 // The Angler. Its light sings: glass bells that are never quite in tune, with something breathing behind them.
 hum:[7,.3,D=>{
  D.wet(2.4);for(const [f,t,g]of [[523,.2,.12],[622.6,1.1,.1],[784.5,2.1,.09],[739,3.2,.08],[466,4.1,.09]])for(const [d,k]of [[1,1],[1.0045,.8],[2.003,.2]])D.tone('sine',[[0,f*d]],[[0,0],[t,0],[t+.5,g*k],[t+2.3,0]],{shake:7,rate:3.4});
  D.hiss([[0,0],[2,.05],[4.4,.02],[6.4,0]],{to:D.band('bandpass',[[0,420],[3,900],[6.5,380]],2.2)});D.tone('sine',[[0,65],[3,61],[7,58]],[[0,0],[2,.16],[6.4,0]])}],
 // Its mouth opens: a hollow bellow from a throat as wide as a tunnel, with water pouring down it.
 gape:[5,.56,D=>{
  D.wet(1.3);const throat=D.drive(3.2,{to:D.band('lowpass',[[0,300],[.7,1100],[2.2,620],[4,200]],1.4)}),f=[[0,38],[.6,64],[1.7,57],[3.8,29]],g=[[0,0],[.45,.42],[1.9,.36],[4,0]];for(const d of [-19,-4,8,23])D.tone('sawtooth',f,g.map(v=>[v[0],v[1]*.42]),{to:throat,tune:d,shake:34,rate:9+d*.05});
  D.tone('sine',[[0,30],[.7,44],[3.6,24]],[[0,0],[.4,.5],[3.9,0]]);D.hiss([[0,0],[.5,.4],[2,.26],[4.4,0]],{to:D.band('bandpass',[[0,240],[.8,760],[4,210]],1)});D.bubbles(16,.8,4,.04)}],
 clamp:[1.8,.6,D=>{
  D.wet(.7);D.hiss([[0,0],[.01,1],[.07,.3],[.5,0]],{to:D.band('bandpass',[[0,900],[.4,300]],1.1,{gain:1.2})});D.tone('sine',[[0,96],[.35,34]],[[0,0],[.015,.9],[.8,0]]);for(const [t,q]of [[.02,1900],[.05,2600],[.09,1500]])D.hiss([[0,0],[t,0],[t+.006,.4],[t+.07,0]],{to:D.band('bandpass',[[0,q]],5)})}],
 grind:[2.6,.36,D=>{
  D.wet(.5);const hull=D.o.createGain();for(const [f,q,g]of [[230,9,1.2],[560,12,.8],[1240,14,.35],[2300,16,.12]])hull.connect(D.band('bandpass',[[0,f],[1.3,f*1.14],[2.6,f*.9]],q,{gain:g}));D.tone('sawtooth',[[0,29],[1,48],[2.4,24]],[[0,0],[.3,.5],[1.6,.4],[2.4,0]],{to:hull,shake:160,rate:5.3});D.hiss([[0,0],[.4,.3],[2.3,0]],{to:hull})}],
 gulp:[1.6,.4,D=>{D.wet(.5);D.tone('sine',[[0,180],[.22,58],[.7,40]],[[0,0],[.05,.6],[.7,0]]);D.hiss([[0,0],[.08,.5],[.6,0]],{to:D.band('lowpass',[[0,900],[.4,220]],2)});D.bubbles(12,.2,1.2,.06)}],
 // Heard before anything is seen: one long call from far down, like a whale that means it.
 call:[6.4,.46,D=>{
  D.wet(1.5);const mouth=D.band('lowpass',[[0,110],[1.6,430],[3,300],[5,120]],3.5,{gain:.5}),f=[[0,43],[1.4,57],[2.7,51],[5.2,34]],g=[[0,0],[1.3,.34],[2.8,.27],[5,0]];
  for(const d of [-11,0,9])D.tone('sawtooth',f,g,{to:mouth,tune:d,shake:9,rate:3.1});D.tone('sine',f.map(v=>[v[0],v[1]*1.003]),g.map(v=>[v[0],v[1]*1.3]));
  D.tone('sine',[[0,150],[1.7,287],[2.6,246],[4.8,118]],[[0,0],[1.5,.075],[3,.05],[4.7,0]],{shake:16,rate:4.3});D.tone('triangle',[[0,226],[1.9,431],[2.8,369],[4.8,177]],[[0,0],[1.8,.022],[3,.014],[4.4,0]],{shake:22,rate:4.7});
  D.hiss([[0,0],[1.5,.16],[4.8,0]],{to:D.band('lowpass',[[0,120],[1.7,340],[5,110]],1)})}],
 // Its rage. A throat of four voices, shaped by a mouth that opens and closes, with something like metal on top.
 shriek:[4.6,.52,D=>{
  D.wet(.8);const throat=D.drive(2.6,{gain:1,to:D.band('highpass',[[0,60]],.7)}),mouth=[[[0,330],[.5,760],[1.5,620],[3.2,300]],[[0,900],[.5,1720],[1.6,1380],[3.2,760]],[[0,2300],[.6,2950],[3.2,1900]]].map((f,i)=>D.band('bandpass',f,[3.2,5,6][i],{gain:[1.1,.62,.3][i]})),f=[[0,62],[.35,121],[1.3,134],[2.3,92],[3.6,48]],g=[[0,0],[.22,.4],[1.5,.36],[3.5,0]];
  const chest=D.o.createGain();for(const m of mouth)chest.connect(m);for(const [d,k]of [[-14,1],[0,1],[12,1],[1207,.5]])D.tone('sawtooth',f,g.map(v=>[v[0],v[1]*k*.5]),{to:chest,tune:d,shake:14,rate:6.3+d*.02});
  chest.connect(throat);D.tone('sine',[[0,38],[.4,56],[2,44],[3.8,28]],[[0,0],[.2,.55],[2,.36],[3.7,0]]);
  const c=D.tone('sine',[[0,560],[.55,1390],[1.4,1130],[2.9,330]],[[0,0],[.35,.075],[1.5,.05],[2.8,0]],{shake:130,rate:31});D.tone('sine',[[0,570],[.6,1405],[1.5,1096],[3,322]],[[0,0],[.4,.06],[1.6,.04],[2.9,0]],{shake:40,rate:7});
  D.hiss([[0,0],[.3,.2],[1.6,.13],[3.4,0]],{to:D.band('bandpass',[[0,900],[.6,2700],[2,1500],[3.6,500]],1.1)})}],
 // A great deal of water getting out of the way of something.
 surge:[3.8,.42,D=>{
  D.wet(.35);D.hiss([[0,0],[.9,.75],[1.7,.42],[3.4,0]],{to:D.band('lowpass',[[0,130],[.95,820],[2,360],[3.6,120]],.8)});D.hiss([[0,0],[.5,.02],[1.25,.16],[2.2,.07],[3.4,0]],{to:D.band('bandpass',[[0,1600],[1.2,3000],[3.4,1300]],.7)});
  D.tone('sine',[[0,34],[1,52],[3,30]],[[0,0],[.9,.42],[2.9,0]]);D.bubbles(12,.9,3,.05)}],
 // Suckers taking hold of a hull: a wet pull, the skin stretching over the planks, and a dull knock.
 grip:[1.9,.42,D=>{
  D.wet(.3);D.hiss([[0,0],[.07,.6],[.3,.22],[1.1,0]],{to:D.band('lowpass',[[0,1100],[.3,420],[1.2,150]],1.6)});D.tone('sine',[[0,92],[.25,46],[1.2,33]],[[0,0],[.05,.62],[.35,.3],[1.1,0]]);
  const skin=D.band('bandpass',[[0,210],[.5,330],[1.4,190]],6,{gain:1.4});D.tone('sawtooth',[[0,52],[.5,71],[1.4,45]],[[0,0],[.3,.16],[.8,.1],[1.5,0]],{to:skin,shake:60,rate:8});
  for(const [t,a]of [[.06,390],[.17,310],[.31,440],[.5,280]])D.tone('sine',[[0,a],[t,a],[t+.16,a*.3]],[[0,0],[max(0,t-.02),0],[t+.03,.12],[t+.2,0]])}],
 // The boat herself. Long timbers under a load they were not made for.
 creak:[3,.3,D=>{
  D.wet(.45);const chest=D.o.createGain();for(const [f,q,g]of [[168,13,1.5],[391,15,.9],[842,17,.4],[1490,14,.14]])chest.connect(D.band('bandpass',[[0,f],[1.2,f*1.09],[2.8,f*.95]],q,{gain:g}));
  D.tone('sawtooth',[[0,23],[.8,41],[1.5,33],[2.6,19]],[[0,0],[.35,.5],[1.3,.42],[2.6,0]],{to:chest,shake:85,rate:2.7});D.tone('sawtooth',[[0,31],[1,52],[2.6,27]],[[0,0],[.8,.26],[2.4,0]],{to:chest,shake:60,rate:3.9})}],
 ink:[3.2,.42,D=>{
  D.wet(.5);D.hiss([[0,0],[.35,.85],[1.3,.4],[2.9,0]],{to:D.band('lowpass',[[0,120],[.4,640],[1.4,260],[3,90]],1.2)});D.tone('sine',[[0,70],[.5,41],[2.6,30]],[[0,0],[.25,.5],[2.5,0]]);D.bubbles(26,.25,2.6,.07)}],
 beak:[1.5,.5,D=>{
  D.wet(.5);for(const [t,g]of [[.01,1],[.13,.55]]){D.hiss([[0,0],[t,0],[t+.012,g],[t+.06,g*.3],[t+.24,0]],{to:D.band('bandpass',[[0,1500],[t+.05,1200],[t+.3,500]],1.4,{gain:1.1})});D.tone('triangle',[[0,240],[t,240],[t+.2,96]],[[0,0],[t,0],[t+.015,.4*g],[t+.22,0]])}
  D.tone('sine',[[0,82],[.4,34]],[[0,0],[.03,.6],[.6,0]])}]
};
// A pressure under everything for as long as it is near: more felt than heard. Whole numbers of waves, so that the loop has no seam.
async function dreadLoop(){
 const R=12000,L=12,n=R*L,f=R*1.5,b=audio.createBuffer(2,n,R),q=noiseBuffer.getChannelData(0);
 for(let c=0;c<2;c++){
  const a=b.getChannelData(c),N=new Float32Array(n+f);let l=0,m=0;for(let i=-R;i<n+f;i++){l+=(q[((i+R)*2+c*7001)%q.length]-l)*.03;m+=(l-m)*.03;if(i>=0)N[i]=m}
  // The noise runs on past the end, and that part is laid over its beginning.
  for(let i=0;i<n;i++){
   if(!(i%12000))await new Promise(resolve=>setTimeout(resolve,0));
   const w=TAU*i/R,k=i/f,r=k<1?N[i]*sqrt(k)+N[n+i]*sqrt(1-k):N[i];a[i]=.3*sin(w*35)*(.6+.4*sin(w*2/L))+.22*sin(w*42.25+c)*(.6+.4*sin(w*3/L+1))+.13*sin(w*52.5+c*2)*(.5+.5*sin(w*5/L+2))+r*2.6}
 }
 return b
}
// How loud it is, from how near and in what temper.
function mixDread(set){
 if(!vault.dreadGain)return;const b=angler.state==='away'?jaeger:angler;let v=0;if(!panel&&b.state!=='away'){const near=1-smoothstep(dist(b.head,player.pos),16,75);v=near*({omen:.5,pass:.8,circle:.42+.4*smoothstep(b.t,b.stay-30,b.stay),raid:1,hooked:.6,lunge:.9,strike:1,leap:.8,cut:1,sink:.35,hunt:.7,clash:.8,lure:.3,dive:1,maw:1,tow:.7,rise:1,chase:.9,shake:1}[b.state]??0)}
 set(vault.dreadGain,.62*v,.7)
}
