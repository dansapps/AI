// The boat radio: five stations that never run out of songs. There are no recordings in the game, so each station has a band.
// Its instruments are worked out sample by sample the first time it is tuned in, and every song is written as it is played:
// key, tempo, chords, a tune with a shape to it, verses, breaks and an ending. The same seed always gives the same song.
// Nothing in here knows about the game. What it looks like, where it hangs and who turns it on is in 12e-stereo.js.
// It is all one function, so that a copy of it can run in a background thread and build the instruments there.
const radioWorks=()=>{
 const {sin,abs,exp,min,max,pow,floor,sqrt,tanh,round,PI}=Math,TAU=2*PI,hz=m=>440*pow(2,(m-69)/12);
 const dice=seed=>{let s=seed>>>0;return ()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}};
 const pick=(r,a)=>a[floor(r()*a.length)],mod=(a,n)=>((a%n)+n)%n;

 // ------------------------------------------------------------------ Instruments
 const SR=32000,noise=()=>Math.random()*2-1;
 // One filter section over a whole array, in place. low, high, band and peak.
 function eq(D,type,f,q=.707,db=0,sr=SR){
  const w=TAU*min(f,sr*.45)/sr,c=Math.cos(w),a=sin(w)/(2*q),A=pow(10,db/40);let b0,b1,b2,a0,a1,a2;
  if(type==='low'){b0=b2=(1-c)/2;b1=1-c;a0=1+a;a1=-2*c;a2=1-a}else if(type==='high'){b0=b2=(1+c)/2;b1=-1-c;a0=1+a;a1=-2*c;a2=1-a}
  else if(type==='band'){b0=a;b1=0;b2=-a;a0=1+a;a1=-2*c;a2=1-a}else{b0=1+a*A;b1=-2*c;b2=1-a*A;a0=1+a/A;a1=-2*c;a2=1-a/A}
  let x1=0,x2=0,y1=0,y2=0;b0/=a0;b1/=a0;b2/=a0;a1/=a0;a2/=a0;
  for(let i=0;i<D.length;i++){const x=D[i],y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2;x2=x1;x1=x;y2=y1;y1=y;D[i]=y}return D
 }
 const level=(D,to=.9)=>{let p=1e-9;for(const v of D)p=max(p,abs(v));for(let i=0;i<D.length;i++)D[i]*=to/p;return D};
 const fill=(sec,fn,sr=SR)=>{const D=new Float32Array(sec*sr|0);for(let i=0;i<D.length;i++)D[i]=fn(i/sr,i);return D};
 const fade=(D,sec,sr=SR)=>{const n=min(D.length,sec*sr|0);for(let i=0;i<n;i++)D[D.length-1-i]*=i/n;return D};
 // A plucked string: a burst of noise going round a loop one period long, losing its treble as it goes.
 function string(m,sec,{bright=.6,ring=2.5,damp=.45,at=.16}={}){
  const f=hz(m),P=SR/f,L=max(2,floor(P-damp-.1)),q=P-damp-L,C=(1-q)/(1+q),g=pow(10,-3/(f*ring)),line=new Float32Array(L),D=new Float32Array(sec*SR|0);let lp=0,sum=0;
  for(let i=0;i<L;i++){lp+=(noise()-lp)*bright;line[i]=lp;sum+=lp}
  const raw=line.slice(),k=max(1,floor(L*at));for(let i=0;i<L;i++)line[i]=(raw[i]-sum/L)-(raw[mod(i-k,L)]-sum/L)*.9;
  let p=0,was=0,x1=0,y1=0;for(let i=0;i<D.length;i++){const y=line[p],v=(1-damp)*y+damp*was,a=C*v+x1-C*y1;was=y;x1=v;y1=a;line[p]=a*g;D[i]=y;if(++p===L)p=0}
  return D
 }
 const pitched=(lo,hi,step,make)=>({lo,hi,step,make});
 // Six square waves that share no harmonics are what a cymbal is made of.
 const metal=(t,k=1)=>{let s=0;for(const f of [205.3,304.4,369.6,522.7,540,800])s+=(t*f*k*1.9)%1<.5?1:-1;return s/6};
 const recipes={
  kick_soft:()=>level(fill(.42,t=>tanh(1.7*(sin(TAU*(46*t+2.35*(1-exp(-t*34))))*exp(-t*9.5)+.1*noise()*exp(-t*260))))),
  kick_rock:()=>level(eq(fill(.4,t=>tanh(2.1*(sin(TAU*(52*t+2*(1-exp(-t*48))))*exp(-t*12)+.34*noise()*exp(-t*230)+.2*sin(TAU*2600*t)*exp(-t*320)))),'peak',340,1,-7)),
  kick_big:()=>level(fill(.55,t=>tanh(2.4*(sin(TAU*(45*t+3.1*(1-exp(-t*30))))*exp(-t*7.5)+.18*noise()*exp(-t*300))))),
  snare_soft:()=>level(eq(fill(.3,t=>.5*sin(TAU*186*t)*exp(-t*26)+.34*sin(TAU*331*t)*exp(-t*38)+.62*noise()*exp(-t*21)+.4*sin(TAU*1720*t)*exp(-t*150)),'low',5200)),
  snare_rock:()=>level(eq(fill(.36,t=>tanh(1.6*(.62*sin(TAU*(188*t+.25*(1-exp(-t*60))))*exp(-t*20)+.3*sin(TAU*334*t)*exp(-t*28)+.85*noise()*exp(-t*17)))),'peak',4200,.8,5)),
  snare_gate:()=>level(eq(fill(.42,t=>tanh(1.8*(.7*sin(TAU*(176*t+.4*(1-exp(-t*50))))*exp(-t*15)+noise()*(exp(-t*24)+.42*(t<.29?1:exp(-(t-.29)*70))*min(1,t*30))))),'peak',2600,.7,4)),
  brush:()=>level(eq(eq(fill(.16,t=>noise()*min(1,t*220)*exp(-t*32)),'high',900),'low',7000)),
  rim:()=>level(fill(.09,t=>sin(TAU*1710*t)*exp(-t*75)+.7*sin(TAU*830*t)*exp(-t*60)+.3*noise()*exp(-t*220))),
  clap:()=>level(eq(eq(fill(.34,t=>{let e=.75*exp(-max(0,t-.031)*17)*(t>.031?1:0);for(const a of [0,.011,.021])if(t>=a)e+=exp(-(t-a)*190);return noise()*e}),'band',1500,.8),'peak',2500,1,5)),
  hat:()=>level(eq(eq(fill(.11,t=>(metal(t)*.8+noise()*.55)*exp(-t*52)),'high',6800,.8),'high',5200)),
  hat_open:()=>level(eq(fade(fill(.5,t=>(metal(t)*.8+noise()*.55)*exp(-t*8)),.05),'high',6400,.8)),
  ride:()=>level(eq(fade(fill(1.3,t=>metal(t,1.37)*(exp(-t*3.4)+.8*exp(-t*40))+.35*sin(TAU*3280*t)*exp(-t*9)+.2*noise()*exp(-t*11)),.2),'high',3300,.7)),
  crash:()=>level(eq(fade(fill(2.2,t=>(metal(t,1.13)*.6+noise()*.8)*(exp(-t*2.3)+.5*exp(-t*14))*min(1,t*400)),.4),'high',3000,.7)),
  shaker:()=>level(eq(fill(.12,t=>noise()*min(1,t*42)*exp(-t*38)),'high',4600,.8)),
  tom:()=>level(fill(.55,t=>tanh(1.5*(sin(TAU*(100*t+1.25*(1-exp(-t*18))))*exp(-t*8)+.16*noise()*exp(-t*70))))),
  bass_up:pitched(28,52,4,m=>level(eq(eq(string(m,1.6,{bright:.16,ring:1.5,damp:.5,at:.24}),'peak',98,1.2,6),'low',1700))),
  bass_el:pitched(28,52,4,m=>{const D=string(m,1.9,{bright:.34,ring:2.4,damp:.42,at:.12});level(D);for(let i=0;i<D.length;i++)D[i]=tanh(D[i]*1.9);return level(eq(D,'low',2600))}),
  guitar:pitched(40,76,4,m=>level(eq(eq(eq(string(m,2.4,{bright:.82,ring:2.6-.02*(m-40),damp:.34,at:.14}),'peak',118,1.4,5),'peak',235,1.6,4),'high',75))),
  twang:pitched(50,86,4,m=>{const D=level(eq(string(m,2,{bright:.95,ring:3-.022*(m-50),damp:.26,at:.07}),'peak',2700,.9,7));for(let i=0;i<D.length;i++)D[i]=tanh(D[i]*1.7);return level(eq(D,'low',6500))}),
  nylon:pitched(50,84,4,m=>level(eq(eq(string(m,1.7,{bright:.3,ring:1.5,damp:.5,at:.3}),'peak',210,1.3,5),'low',3400))),
  banjo:pitched(48,84,3,m=>level(eq(eq(eq(string(m,1.1,{bright:.97,ring:.8-.006*(m-48),damp:.2,at:.06}),'peak',640,1.1,8),'peak',2300,.9,5),'high',170))),
  // Root, fifth and octave through an amplifier turned up too far.
  power:pitched(38,52,2,m=>{const D=string(m,2.6,{bright:.7,ring:4,damp:.4,at:.1}),a=string(m+7,2.6,{bright:.7,ring:4,damp:.4,at:.1}),b=string(m+12,2.6,{bright:.7,ring:3.5,damp:.4,at:.1});
   for(let i=0;i<D.length;i++)D[i]+=a[i]*.8+b[i]*.6;level(eq(D,'high',110));for(let i=0;i<D.length;i++)D[i]=tanh(D[i]*7);return level(eq(eq(eq(D,'low',3400,.8),'low',4600),'peak',900,.8,3))}),
  mute:pitched(38,52,2,m=>{const D=string(m,.42,{bright:.5,ring:.42,damp:.5,at:.1}),a=string(m+7,.42,{bright:.5,ring:.36,damp:.5,at:.1});
   for(let i=0;i<D.length;i++)D[i]+=a[i]*.7;level(eq(D,'high',90));for(let i=0;i<D.length;i++)D[i]=tanh(D[i]*5)*exp(-i/SR*7);return level(eq(D,'low',2600,.8))}),
  // A tine electric piano: a sine bent by itself, with a bell in the attack that is gone in a moment.
  tines:pitched(45,81,4,m=>{const f=hz(m);return level(fade(fill(3,t=>(sin(TAU*f*t+(1.5*exp(-t*2.4)+.34)*sin(TAU*f*t))+.24*exp(-t*10)*sin(TAU*f*14*t+.5*sin(TAU*f*t))+.2*sin(TAU*f*1.0035*t))*exp(-t*(.85+.012*(m-45)))*min(1,t*420)),.4))}),
  bell:pitched(60,96,4,m=>{const f=hz(m);return level(fade(fill(2.2,t=>(sin(TAU*f*t+2*exp(-t*5)*sin(TAU*f*3.5*t))+.3*sin(TAU*f*2.76*t)*exp(-t*6))*exp(-t*2.6)*min(1,t*600)),.3))}),
  crackle:()=>{const D=fill(6.3,()=>noise()*.012);for(let k=0;k<150;k++){const at=Math.random()*(D.length-300)|0,a=.1+.7*pow(Math.random(),5),w=.05+.3*Math.random();for(let i=0;i<260;i++)D[at+i]+=a*sin(i*w)*exp(-i/22)}return eq(D,'high',300)},
  static:()=>{let a=0;return level(eq(fill(4.7,t=>{a+=(noise()-a)*.0012;return noise()*(.35+9*abs(a))+(Math.random()<.0009?noise()*3:0)}),'band',1900,.35),.8)}
 };
 // The rooms the bands play in.
 const rooms={
  room:[.5,3400,0],plate:[1.7,5200,0],hall:[2.7,4200,0],spring:[1.9,3900,1]
 };
 function roomTail(sr,[sec,dark,spring]){
  const n=sec*sr|0,b=[new Float32Array(n),new Float32Array(n)];
  for(let c=0;c<2;c++){
   const D=b[c];for(let i=0;i<n;i++){const t=i/sr;D[i]=noise()*exp(-t*6.2/sec)*min(1,t*180)}
   // A spring tank answers in chirps, the low notes arriving after the high ones.
   if(spring)for(let k=0;k<9;k++){const at=(.034+.041*k+.003*c)*sr|0,a=1.5*pow(.72,k);for(let i=0;i<sr*.05&&at+i<n;i++){const u=i/(sr*.05);D[at+i]+=a*sin(TAU*(3900*u-1700*u*u)*.05)*(1-u)*(k%2?-1:1)}}
   eq(D,'low',dark,.6,0,sr);eq(D,'high',190,.7,0,sr)
  }
  let e=0;for(const v of b[0])e+=v*v;const g=.9/sqrt(e);for(const D of b)for(let i=0;i<n;i++)D[i]*=g;return b
 }
 // One instrument as plain numbers: a room is two ears, a pitched one a list of notes, anything else a single sound.
 const render=(name,sr)=>{const q=recipes[name];if(rooms[name])return {room:roomTail(sr,rooms[name])};if(!q.make)return {one:q()};const many=[];for(let m=q.lo;m<=q.hi;m+=q.step)many.push([m,q.make(m)]);return {many}};
 const parts=d=>d.room||(d.one?[d.one]:d.many.map(v=>v[1]));
 // Finished instruments are kept for as long as the game runs.
 const kits=new WeakMap(),kitOf=ctx=>{let k=kits.get(ctx);if(!k)kits.set(ctx,k={});return k};
 function stock(ctx,name,d){
  const wrap=(sr,...D)=>{const b=ctx.createBuffer(D.length,D[0].length,sr);D.forEach((v,i)=>b.copyToChannel(v,i));return b};
  kitOf(ctx)[name]=d.room?wrap(ctx.sampleRate,...d.room):d.one?wrap(SR,d.one):d.many.map(([m,D])=>[m,wrap(SR,D)])
 }
 // Built one after another right here, for a browser that allows no background thread, and for tests.
 function* craft(ctx,names){for(const n of names)if(!kitOf(ctx)[n]){stock(ctx,n,render(n,ctx.sampleRate));yield}}

 // ------------------------------------------------------------------ Writing songs
 const scales={major:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10],harmonic:[0,2,3,5,7,8,11],dorian:[0,2,3,5,7,9,10],mixo:[0,2,4,5,7,9,10],five:[0,2,4,7,9],blue:[0,3,5,7,10]};
 const shapes={M:[0,4,7],m:[0,3,7],M9:[4,7,11,14],m9:[3,7,10,14],m7:[3,7,10,12],d13:[4,10,14,21],d7:[4,7,10,12],b9:[4,10,13,19],s2:[0,2,7],p5:[0,7,12]};
 // Every note of a chord as close as possible to one pitch, so that one chord flows into the next.
 const close=(root,shape,centre)=>[...new Set(shapes[shape].map(i=>{const pc=mod(root+i,12);let m=centre-6+mod(pc-(centre-6),12);return m}))].sort((a,b)=>a-b);
 const low=(root,floorAt)=>floorAt+mod(root-floorAt,12);
 // A tune over a run of chords. Each letter of the form is a two-bar idea with its own rhythm and shape; the same letter comes back the same,
 // bent to fit the chords underneath. Notes on the beat belong to the chord, and the last one comes home.
 function tune(r,{form,rhythms,scale,key,centre,span=8,chords,leap=.22}){
  const idea={},S=scales[scale],bars=[];let deg=round((centre-key)/12*S.length)+floor(r()*3);
  const note=d=>key+12*floor(d/S.length)+S[mod(d,S.length)],mid=round((centre-key)/12*S.length);
  for(const [k,c]of [...form].entries()){
   const it=idea[c]??=[0,1].map(()=>pick(r,rhythms).map(([s,l])=>({s,l,go:r()<leap?(r()<.5?-1:1)*(2+floor(r()*2)):[-1,-1,0,1,1,1][floor(r()*6)],v:.78+.22*r()})));
   for(let b=0;b<2;b++){
    const out=[],[root,shape]=chords[(k*2+b)%chords.length],pcs=shapes[shape].map(i=>mod(root+i,12)),last=k===form.length-1&&b===1;if(!b&&k)deg=round((deg+mid)/2);
    it[b].forEach((n,i)=>{
     deg+=abs(deg+n.go-mid)>span?-n.go:n.go;
     let m=note(deg);const strong=n.s%8===0||n.l>=6||i===0;
     if(strong){let best=99;for(let d=-6;d<=6;d++)if(pcs.includes(mod(m+d,12))&&abs(d)<abs(best))best=d;m+=best===99?0:best;let near=0,off=99;for(let d=-9;d<=9;d++){const e=abs(note(deg+d)-m)+abs(d)*.01;if(e<off){off=e;near=d}}deg+=near}
     if(last&&i===it[b].length-1){let best=99;for(let d=-6;d<=6;d++)if(mod(m+d-key,12)===0&&abs(d)<abs(best))best=d;m+=best}
     out.push({s:n.s,l:n.l,m,v:n.v*(n.s%4===0?1:.86)})
    });bars.push(out)
   }
  }
  return bars
 }
 // Lays sections end to end. Each names its length, its chords and which parts play.
 function layout(sections){
  const bars=[];for(const s of sections)for(let b=0;b<s.n;b++)bars.push({...s,b,left:s.n-1-b,first:b===0,chord:s.chords[floor(b/(s.hold||1))%s.chords.length],next:s.chords[floor((b+1)/(s.hold||1))%s.chords.length],tune:s.tune?.[b%s.tune.length]});
  return bars
 }
 const has=(b,k)=>b.on.includes(k);

 const write={
  // Slow beats, soft keys, a thumb piano. For sitting still.
  tide(r){
   const key=48+pick(r,[0,2,3,5,7,-2,-3]),bpm=72+floor(r()*13),A=pick(r,[[[2,'m9'],[7,'d13'],[0,'M9'],[9,'m9']],[[0,'M9'],[9,'m9'],[2,'m9'],[7,'d13']],[[5,'M9'],[4,'m7'],[2,'m9'],[0,'M9']],[[9,'m9'],[2,'m9'],[7,'d13'],[0,'M9']]]),
    B=pick(r,[[[5,'M9'],[7,'d13'],[4,'m7'],[9,'m9']],[[0,'M9'],[4,'b9'],[9,'m9'],[5,'M9']],[[5,'M9'],[5,'m9'],[0,'M9'],[9,'m9']],[[2,'m9'],[4,'m7'],[5,'M9'],[7,'d13']]]);
   const rhythms=[[[0,3],[3,3],[6,6]],[[2,2],[4,3],[7,5]],[[0,6],[8,3],[11,5]],[[4,2],[6,2],[8,6]],[[0,2],[3,2],[6,4],[12,4]],[[2,4],[8,8]]],say=(form,ch,c=72)=>tune(r,{form,rhythms,scale:'five',key,centre:c,span:4,chords:ch.map(([a,s])=>[a+key,s])}),
    tA=say('ABAC',A,69),tB=say('ABAC',B,73),keys=pick(r,['nylon','bell','nylon']);
   const song={bpm,swing:.57+.05*r(),bars:layout([{n:4,chords:A,on:'k'},{n:8,chords:A,on:'kdb'},{n:8,chords:A,on:'kdbt',tune:tA},{n:8,chords:B,on:'kdbt',tune:tB},{n:4,chords:A,on:'kt',tune:tA},{n:8,chords:B,on:'kdbt',tune:tB},{n:8,chords:A,on:'kdbt',tune:tA},{n:4,chords:A,on:'kb'}])};
   const beat=pick(r,[[0,7,10],[0,10],[0,3,10],[0,6,9]]),comp=pick(r,[[[0,6],[7,8]],[[0,9],[10,5]],[[0,4],[6,3],[11,5]]]);let turn=0;
   song.play=(b,E)=>{
    const [c,s]=b.chord,root=key+c,v=close(root,s,61),end=b.left===0;
    if(has(b,'k'))for(const [at,len]of comp)v.forEach((m,i)=>E.pluck('keys','tines',at+i*.05,m,len+1,(at?.34:.46)+.06*r()));
    if(has(b,'b')){const f=low(root,31);E.pluck('bass','bass_up',0,f,6,.9);E.pluck('bass','bass_up',pick(r,[7,8,10]),pick(r,[f+7,f+12,f]),4,.66);if(r()<.6)E.pluck('bass','bass_up',14,low(key+b.next[0],31)+(r()<.5?-1:2),2,.55)}
    if(has(b,'d')){for(const k of beat)if(k<8||r()<.85)E.hit('drums','kick_soft',k,.95);for(const k of [4,12])E.hit('drums','snare_soft',k+.12,.62);if(r()<.4)E.hit('drums','snare_soft',pick(r,[7,9,15]),.12);for(let k=0;k<16;k+=2)if(r()<.94)E.hit('tops','hat',k,(k%4?.32:.2)*(.8+.4*r()));if(r()<.35)E.hit('tops','hat',pick(r,[3,11,15]),.1);if(end)E.hit('tops','hat_open',14,.2)}
    if(b.tune)for(const n of b.tune)if(!(turn%2&&r()<.12))E.pluck('lead',keys,n.s,n.m+(keys==='bell'?0:0),n.l+2,.5*n.v);if(end)turn++;
    if(b.first)E.loop('dust','crackle',.5)
   };return song
  },
  // Wet guitars and a drummer in a hurry. For the open lake.
  breaker(r){
   const key=pick(r,[52,57,50,55]),bpm=150+floor(r()*20),A=pick(r,[[[0,'m'],[0,'m'],[10,'M'],[10,'M'],[8,'M'],[8,'M'],[7,'M'],[7,'M']],[[0,'m'],[0,'m'],[5,'m'],[5,'m'],[0,'m'],[0,'m'],[7,'M'],[0,'m']],[[0,'m'],[0,'m'],[3,'M'],[3,'M'],[5,'m'],[5,'m'],[7,'M'],[7,'M']]]),
    B=pick(r,[[[8,'M'],[8,'M'],[10,'M'],[10,'M'],[0,'m'],[0,'m'],[7,'M'],[7,'M']],[[5,'m'],[5,'m'],[0,'m'],[0,'m'],[8,'M'],[10,'M'],[7,'M'],[7,'M']],[[3,'M'],[10,'M'],[8,'M'],[7,'M'],[3,'M'],[10,'M'],[5,'m'],[7,'M']]]);
   const rhythms=[[[0,2],[2,2],[4,4],[8,2],[10,2],[12,4]],[[0,4],[4,4],[8,8]],[[0,3],[3,3],[6,2],[8,8]],[[0,2],[2,2],[4,2],[6,2],[8,4],[12,4]],[[0,6],[6,2],[8,6],[14,2]]],say=(form,ch,c)=>tune(r,{form,rhythms,scale:'harmonic',key,centre:c,span:6,chords:ch.map(([a,s])=>[a+key,s]),leap:.14}),tA=say('ABAC',A,69),tB=say('ABAB',B,72);
   const song={bpm,swing:.5,bars:layout([{n:4,chords:A,on:'brdf'},{n:8,chords:A,on:'brdt',tune:tA},{n:8,chords:A,on:'brdto',tune:tA},{n:8,chords:B,on:'brdto',tune:tB},{n:8,chords:A,on:'brdt',tune:tA},{n:4,chords:A,on:'f'},{n:8,chords:B,on:'brdto',tune:tB},{n:8,chords:A,on:'brdto',tune:tA},{n:8,chords:A,on:'brdto',tune:tA},{n:1,chords:[[0,'m']],on:'e'}])};
   const walk=pick(r,[[0,0,0,0,7,7,12,7],[0,0,7,7,12,12,7,7],[0,0,0,0,0,0,0,0],[0,12,7,12,0,12,7,12]]);
   song.play=(b,E)=>{
    const [c,s]=b.chord,root=key+c,f=low(root,31),end=b.left===0;
    if(b.on==='e'){E.pluck('rhythm','power',0,low(root,40),30,.9);E.pluck('bass','bass_el',0,f,28,1);E.hit('drums','kick_rock',0,1);E.hit('tops','crash',0,.8);close(root,s,66).forEach((m,i)=>E.pluck('lead','twang',i*.35,m,28,.6));return}
    if(has(b,'b'))for(let k=0;k<8;k++)E.pluck('bass','bass_el',k*2,f+walk[k],1.7,k%2?.7:.86);
    if(has(b,'r')){for(let k=0;k<16;k+=2)E.pluck('rhythm','mute',k,low(root,40),1.5,(k%4===0?.62:.46)*(.92+.16*r()));if(b.first||b.b%4===3)E.pluck('rhythm','power',b.first?0:12,low(root,40),b.first?6:4,.5)}
    if(has(b,'o')){const v=close(root,s,64);for(const k of [2,6,10,14])for(const m of v)E.tone('organ','organ',k,m,1.2,.13)}
    if(has(b,'d')){
     E.hit('drums','kick_rock',0,1);E.hit('drums','kick_rock',8,.9);if(r()<.7)E.hit('drums','kick_rock',10,.7);E.hit('drums','snare_rock',4,.86);E.hit('drums','snare_rock',12,.9);if(!end)E.hit('drums','snare_rock',6,.42);
     for(let k=0;k<16;k+=2)E.hit('tops',b.on.includes('o')?'ride':'hat',k,(k%4?.34:.5)*(.85+.3*r()));if(b.first)E.hit('tops','crash',0,.62);
     if(end)for(const [k,q]of [[8,1.5],[9,1.5],[10,1.2],[11,1.2],[12,1],[13,1],[14,.8],[15,.8]])E.hit('toms','tom',k,.62,q)
    }
    if(b.on.includes('f')&&!has(b,'t')){for(let k=0;k<16;k++)E.hit('toms','tom',k,(k%4===0?.74:.42)*(.9+.2*r()),[1,1,1.5,1,1.25,1,1.5,1][k%8]);if(b.first)E.hit('tops','crash',0,.6);if(b.on==='f'&&end)E.hit('drums','snare_rock',12,.9)}
    if(b.tune)for(const n of b.tune){
     // Long notes are picked over and over, as fast as the hand will go.
     if(n.l>=4)for(let k=0;k<n.l;k++)E.pluck('lead','twang',n.s+k,n.m,1.1,(k%2?.44:.58)*n.v);else E.pluck('lead','twang',n.s,n.m,n.l,.68*n.v)
    }
   };return song
  },
  // Banjo, flat-top, a tub bass and a mouth harp. For the back of the boat.
  holler(r){
   const key=pick(r,[55,50,57,48]),bpm=100+floor(r()*20),A=pick(r,[[0,0,5,5,0,0,7,7],[0,0,5,5,0,7,0,0],[0,0,0,7,0,0,7,0],[0,5,0,7,0,5,7,0]]).map(c=>[c,'M']),B=pick(r,[[5,5,0,0,5,5,7,7],[7,7,0,0,7,7,0,0],[5,0,5,0,5,0,7,7]]).map(c=>[c,'M']),C=[[9,'m'],[5,'M'],[0,'M'],[7,'M'],[9,'m'],[5,'M'],[7,'M'],[0,'M']],bridge=r()<.5?B:C;
   const rhythms=[[[0,4],[4,2],[6,2],[8,4],[12,4]],[[0,6],[6,2],[8,8]],[[0,2],[2,2],[4,4],[8,8]],[[0,4],[4,4],[8,4],[12,2],[14,2]],[[2,2],[4,4],[8,6],[14,2]]],say=(form,ch,c)=>tune(r,{form,rhythms,scale:'five',key,centre:c,span:5,chords:ch.map(([a,s])=>[a+key,s]),leap:.12}),tA=say('ABAC',A,71),tB=say('ABAC',bridge,74);
   const rolls=[[2,1,4,0,2,1,4,0],[2,1,0,4,2,0,4,1],[1,0,4,1,0,4,1,0],[2,0,4,1,2,4,0,1]],song={bpm,swing:.53,bars:layout([{n:2,chords:A,on:'j'},{n:8,chords:A,on:'jgbd'},{n:8,chords:A,on:'jgbdt',tune:tA},{n:8,chords:bridge,on:'gbdt',tune:tB},{n:8,chords:A,on:'jgbds',tune:tA},{n:8,chords:bridge,on:'jgbdt',tune:tB},{n:4,chords:A,on:'jg'},{n:8,chords:A,on:'jgbdt',tune:tA},{n:2,chords:[[7,'M'],[0,'M']],on:'e'}])};
   song.play=(b,E)=>{
    const [c,s]=b.chord,root=key+c,v=close(root,s,62),strings=[v[2],v[1],v[0],v[0]-12+7,key+12+(key+12<66?12:0)],end=b.left===0,f=low(root,31);
    // The last string rings through every chord, as it does on the real thing.
    if(b.on==='e'){for(let k=0;k<(end?1:16);k++)E.pluck('banjo','banjo',k,strings[rolls[0][k%8]],2.4,.6);if(end){v.forEach((m,i)=>E.pluck('strum','guitar',i*.12,m,14,.7));E.pluck('bass','bass_up',0,f,12,1);E.pluck('banjo','banjo',4,v[2],2,.6);E.pluck('banjo','banjo',6,v[2]+(v[2]%12===key%12?0:0),6,.7)}else for(const [i,m]of [f,f+2,f+4,f+5].entries())E.pluck('bass','bass_up',i*4,m,3.4,.9);return}
    if(has(b,'j')){const roll=pick(r,rolls),lead=has(b,'s')&&b.tune;for(let k=0;k<16;k++){const n=lead&&b.tune.find(n=>n.s===k);E.pluck('banjo','banjo',k,n?n.m:strings[roll[k%8]],2.2,(n?.95:k%4===0?.62:.42)*(.9+.2*r()))}}
    if(has(b,'g')){const a=low(root,43);E.pluck('strum','guitar',0,a,3,.6);E.pluck('strum','guitar',8,a+(b.b%2?7:-5),3,.55);for(const k of [4,12])[...v,v[0]+12].forEach((m,i)=>E.pluck('strum','guitar',k+i*.07,m,2.6,.36));for(const k of [6,14])if(r()<.75)[...v].reverse().forEach((m,i)=>E.pluck('strum','guitar',k+i*.06,m+(m<62?12:0),1.6,.17))}
    if(has(b,'b')){E.pluck('bass','bass_up',0,f,5,1);if(end||b.next[0]!==c){const to=low(key+b.next[0],31);E.pluck('bass','bass_up',8,f+(to>f?2:-1),3,.8);E.pluck('bass','bass_up',12,to+(to>f?-1:2),3,.8)}else E.pluck('bass','bass_up',8,f+7>45?f-5:f+7,5,.86)}
    if(has(b,'d'))for(let k=0;k<16;k++)E.hit('drums','brush',k,(k%8===4?.86:k%4===2?.4:k%2?.16:.26)*(.85+.3*r()));if(has(b,'d')){E.hit('kick','kick_soft',0,.6);E.hit('kick','kick_soft',8,.5)}
    if(has(b,'t')&&b.tune)for(const n of b.tune)E.tone('harp','harp',n.s,n.m,n.l*.94,.3*n.v)
   };return song
  },
  // Machines, neon and an empty road. For night runs.
  neon(r){
   const key=pick(r,[45,48,50,53,43]),bpm=94+floor(r()*18),sets=[[[0,'m'],[8,'M'],[3,'M'],[10,'M']],[[0,'m'],[10,'M'],[8,'M'],[10,'M']],[[8,'M'],[10,'M'],[0,'m'],[0,'m']],[[0,'m'],[5,'m'],[8,'M'],[10,'M']],[[0,'m'],[3,'M'],[10,'M'],[5,'m']]],A=pick(r,sets),B=pick(r,sets.filter(s=>s!==A));
   const rhythms=[[[0,6],[6,6],[12,4]],[[0,4],[4,2],[6,10]],[[0,12],[12,4]],[[2,2],[4,4],[8,8]],[[0,3],[3,3],[6,10]],[[0,8],[8,3],[11,5]]],say=(form,ch,c)=>tune(r,{form,rhythms,scale:'minor',key,centre:c,span:6,chords:ch.map(([a,s])=>[a+key,s]),leap:.2}),tA=say('ABAC',A,69),tB=say('ABAC',B,73),
    arp=pick(r,[[0,1,2,3,2,1,2,1],[0,2,1,3,0,2,1,2],[0,1,2,1,3,1,2,1],[0,3,2,1,0,3,1,2]]),low8=pick(r,[[0,0,0,0,0,0,0,0],[0,0,12,0,0,0,12,0],[0,12,0,12,0,12,0,12]]);
   const song={bpm,swing:.5,bars:layout([{n:4,chords:A,on:'pa'},{n:4,chords:A,on:'pab'},{n:8,chords:A,on:'pabd'},{n:8,chords:B,on:'pabdt',tune:tB},{n:8,chords:A,on:'abd'},{n:8,chords:B,on:'pabdt',tune:tB},{n:8,chords:A,on:'pt',tune:tA},{n:8,chords:B,on:'pabdt',tune:tB},{n:4,chords:A,on:'pa'}])};
   song.play=(b,E)=>{
    const [c,s]=b.chord,root=key+c,v=close(root,s,60),end=b.left===0,run=[...v,v[0]+12],f=low(root,33),drums=has(b,'d');
    if(has(b,'p'))for(const m of v)E.tone('pad','pad',0,m,16.5,.16);
    if(has(b,'a'))for(let k=0;k<16;k++)E.tone('arp','arp',k,run[arp[k%8]]+(b.b%4>1&&k>7?12:0),.9,(k%4===0?.17:.12));
    if(has(b,'b'))for(let k=0;k<8;k++)for(const q of drums?[0,1]:[0])if(!q||k%2)E.tone('bass','synthbass',k*2+q,f+low8[k],q?.8:1.5,q?.3:.42);
    if(drums){for(let k=0;k<16;k+=4){E.hit('kick','kick_big',k,.95);E.duck(k)}for(const k of [4,12])E.hit('snare','snare_gate',k,.74);for(let k=0;k<16;k++)if(k%4===2)E.hit('tops','hat_open',k,.24);else if(k%2===0||r()<.4)E.hit('tops','hat',k,.22);if(b.first)E.hit('tops','crash',0,.55);if(end)for(const [k,q]of [[8,1.7],[10,1.4],[11,1.4],[12,1.1],[14,.85]])E.hit('toms','tom',k,.7,q)}
    if(b.tune)for(const n of b.tune)E.tone('lead','lead',n.s,n.m,n.l*.96,.2*n.v)
   };return song
  },
  // All bass. For scaring gulls.
  bass(r){
   const key=pick(r,[36,38,40,41,43]),bpm=134+floor(r()*14),A=pick(r,[[0,0,8,7],[0,0,5,3],[0,0,1,0],[0,8,3,10],[0,0,8,10]]).map(c=>[c,'m']);
   const rhythms=[[[0,2],[2,2],[4,4],[10,2],[12,4]],[[0,3],[3,3],[6,2],[8,3],[11,5]],[[0,4],[6,2],[8,2],[10,6]],[[2,2],[4,2],[6,4],[12,4]],[[0,6],[6,6],[12,4]]],loop=tune(r,{form:'AB',rhythms,scale:pick(r,['minor','harmonic','minor']),key:key+36,centre:key+34+pick(r,[0,3,5]),span:5,chords:[[key,'m'],[key,'m'],[key,'m'],[key+A[3][0],'p5']],leap:.3}),
    kicks=pick(r,[[[0,6],[10,4]],[[0,3],[3,5],[10,5]],[[0,7],[7,3],[10,6]],[[0,10],[11,4]]]),kicks2=pick(r,[[[0,6],[6,4],[10,3],[13,3]],[[0,4],[4,3],[10,6]],[[0,10],[14,2]]]);
   const song={bpm,swing:.5,bars:layout([{n:4,chords:A,hold:2,on:'m',tune:loop},{n:4,chords:A,hold:2,on:'mp',tune:loop},{n:16,chords:A,hold:2,on:'mpdb',tune:loop},{n:8,chords:A,hold:2,on:'mbc',tune:loop},{n:16,chords:A,hold:2,on:'mpdbx',tune:loop},{n:4,chords:A,hold:2,on:'mp',tune:loop}])};
   song.play=(b,E)=>{
    const [c]=b.chord,root=key+c,f=low(root,29),end=b.left===0,set=b.b%2?kicks2:kicks;
    if(b.tune)for(const n of b.tune){E.pluck('bell','bell',n.s,n.m+(c===1||c===8?0:0),n.l+4,.46*n.v);if(has(b,'x')&&n.m<82&&r()<.8)E.pluck('bell','bell',n.s,n.m+12,n.l+2,.16*n.v)}
    if(has(b,'p'))for(const m of close(root,'m',55))E.tone('pad','pad',0,m,16.4,.1);
    if(has(b,'b'))set.forEach(([k,l],i)=>{const slide=i===set.length-1&&b.b%4===3;E.tone('sub','sub',k,f,l,.8,slide?f+pick(r,[5,7,12]):null)});
    if(has(b,'d')||has(b,'c')){
     E.hit('snare','clap',8,.8);if(b.b%4===3&&r()<.6)E.hit('snare','clap',15,.4);if(has(b,'d'))for(const [k]of set){E.hit('kick','kick_rock',k,.8);E.duck(k)}
     // Hats, with rolls that speed up out of nowhere.
     for(let k=0;k<16;k+=2){const roll=r();if(has(b,'d')&&roll<.11)for(let i=0;i<6;i++)E.hit('tops','hat',k+i/3,.2+.03*i,1+.05*i);else if(has(b,'d')&&roll<.2)for(let i=0;i<4;i++)E.hit('tops','hat',k+i/2,.32-.04*i);else E.hit('tops','hat',k,(k%8===0?.4:.28)*(.85+.3*r()))}
     if(r()<.25)E.hit('tops','hat_open',14,.24);if(b.first)E.hit('tops','crash',0,.42)
    }
    if(end&&has(b,'d'))for(let k=12;k<16;k++)E.hit('snare','snare_rock',k,.2+.1*(k-12))
   };return song
  }
 };
 // What each station needs, how its band is set up on stage, and how loud it has to be to match the others.
 const stations=[
  {id:'tide',name:'Low Tide',dial:88.7,style:'Slow beats for still water',room:'plate',trim:.91,echo:.42,needs:['tines','bass_up','kick_soft','snare_soft','hat','hat_open','nylon','bell','crackle'],colour:0x7fe0c8,
   mix:{keys:[.42,-.2,.26,.1,1],bass:[.66,0,.03],drums:[.72,0,.1],tops:[1.3,.24,.1],lead:[.8,.24,.34,.34],dust:[.6,0,0]},
   titles:['Fog on the Dam','Half Past Low Water','Cork and Thermos','Slack Line Sunday','The Quiet Cove','Two Sugars, No Wind','Lanterns Out','Rain on the Hardtop','Old Map, New Water','Nowhere to Moor']},
  {id:'breaker',name:'The Breaker',dial:101.3,style:'Loud guitars, open throttle',room:'spring',trim:.51,echo:.12,needs:['bass_el','mute','power','twang','kick_rock','snare_rock','hat','ride','crash','tom'],colour:0xff7a4a,
   mix:{lead:[.92,.12,.44,.12],rhythm:[.5,-.34,.08],bass:[.66,0,.03],drums:[.86,0,.09],toms:[.8,.1,.14],tops:[.5,.26,.06],organ:[.6,.34,.2]},
   titles:['Full Throttle at Cape Lantern','Hull Slapper','Six Seventeen','Rooster Tail','No Wake Zone','Shark Week Every Week','Dead Man’s Buoy','Chop','Ram It Home','The Anchor Tore Loose']},
  {id:'holler',name:'Dock & Holler',dial:94.5,style:'Banjo, harp and tall stories',room:'room',trim:.84,echo:0,needs:['banjo','guitar','bass_up','brush','kick_soft'],colour:0xffc65c,
   mix:{banjo:[.72,.26,.14],strum:[.6,-.3,.12],bass:[.86,0,.04],drums:[.42,.06,.1],kick:[.5,0,.04],harp:[.72,-.06,.24]},
   titles:['Cooler Full of Nothing','My Other Boat Is a Dock','Catfish on a Monday','It Was This Big','Worms Ain’t Cheap','She Took the Trolling Motor','Eleven Pounds and Lying','Mud on the Transom','Grandpa’s Tackle Box','Bait Shop Waltz in Four']},
  {id:'neon',name:'Neon 107',dial:107.9,style:'Synthesizers after dark',room:'hall',trim:.5,echo:.4,needs:['kick_big','snare_gate','hat','hat_open','crash','tom'],colour:0xd77bff,
   mix:{pad:[.8,0,.3,0,1],arp:[.95,.24,.2,.42,1],bass:[.6,0,.02,0,1],kick:[.74,0,.03],snare:[.7,0,.22],toms:[.72,.06,.2],tops:[1.1,.18,.06],lead:[.78,-.06,.34,.34]},
   titles:['Chrome Wake','Sodium Lights','Midnight Spoon','Ghostfin','Radar Love Letter','Phosphor','The Last Ferry','Undertow 1986','Dashboard Moon','Signal Lost at Sea']},
  {id:'bass',name:'BASS 99.9',dial:99.9,style:'All bass, all day',room:'plate',trim:.54,echo:.24,needs:['bell','kick_rock','clap','snare_rock','hat','hat_open','crash'],colour:0x5aa8ff,
   mix:{bell:[.95,.1,.34,.26,1],pad:[.95,0,.3,0,1],sub:[.58,0,0],kick:[.66,0,.02],snare:[.95,0,.2],tops:[1.1,.2,.05]},
   titles:['Big Bite','Eight-O-Sturgeon','Drag Set to Ninety','Largemouth','Bottom Feeder','Live Well','Thumper Rig','Count the Teeth','Weigh-In','Lunker']}
 ];

 // ------------------------------------------------------------------ Playing them
 const drive=k=>{const c=new Float32Array(1024);for(let i=0;i<1024;i++){const x=i/511.5-1;c[i]=tanh(x*k)/tanh(k)}return c};
 // A band on stage: it plays into `out` until it is told to stop. tick(ahead) must be called often enough to keep `ahead` seconds written.
 function band(ctx,out,at,seed){
  const S=stations[at],kit=kitOf(ctx),bus=ctx.createGain(),glue=ctx.createDynamicsCompressor(),strips={},live=new Set();let song=null,bar=0,when=ctx.currentTime+.08,queue=[],n=0,over=false;
  glue.threshold.value=-15;glue.ratio.value=3.2;glue.attack.value=.006;glue.release.value=.16;glue.knee.value=8;const post=ctx.createGain();post.gain.value=S.trim;bus.connect(glue).connect(post).connect(out);
  const room=ctx.createConvolver(),wet=ctx.createGain();room.normalize=false;room.buffer=kit[S.room];wet.gain.value=.5;room.connect(wet).connect(bus);
  const echo=ctx.createDelay(1.5),back=ctx.createGain(),soft=ctx.createBiquadFilter();back.gain.value=S.echo;soft.type='lowpass';soft.frequency.value=2600;echo.connect(soft).connect(back).connect(echo);soft.connect(bus);soft.connect(room);
  const pump=ctx.createGain();pump.connect(bus);
  for(const [k,[gain,pan,rev=0,rep=0,ducked=0]]of Object.entries(S.mix)){
   const g=ctx.createGain(),p=ctx.createStereoPanner(),a=ctx.createGain(),b=ctx.createGain();g.gain.value=gain;p.pan.value=pan;a.gain.value=rev;b.gain.value=rep;g.connect(p).connect(ducked?pump:bus);p.connect(a).connect(room);p.connect(b).connect(echo);strips[k]=g
  }
  const run=(src,t,end)=>{src.start(t);src.stop(end);live.add(src);src.onended=()=>live.delete(src)},env=(t,a,v,hold,rel)=>{const g=ctx.createGain(),p=g.gain;p.setValueAtTime(0,t);p.linearRampToValueAtTime(v,t+a);p.setValueAtTime(v,max(t+a,t+hold));p.setTargetAtTime(0,max(t+a,t+hold),rel/4);return g};
  const wave=(type,f,t,end,cents=0)=>{const o=ctx.createOscillator();o.type=type;o.frequency.setValueAtTime(f,t);o.detune.value=cents;run(o,t,end);return o};
  const pass=(f,q=.7)=>{const b=ctx.createBiquadFilter();b.type='lowpass';b.frequency.value=f;b.Q.value=q;return b};
  let organWave=null,clip=null;
  const voices={
   organ(o,t,m,d,v){organWave??=ctx.createPeriodicWave(new Float32Array(9),new Float32Array([0,1,.7,.55,.34,0,.22,0,.18]));const w=wave('sine',hz(m),t,t+d+.1);w.setPeriodicWave(organWave);w.connect(env(t,.006,v,d,.05)).connect(o)},
   // A reed that is bent into each note and shakes when it is held.
   harp(o,t,m,d,v){const w=wave('sawtooth',hz(m),t,t+d+.2),lfo=wave('sine',5.6,t,t+d+.2),deep=ctx.createGain(),a=ctx.createBiquadFilter(),b=ctx.createBiquadFilter(),g=env(t,.05,v,d,.12),q=ctx.createGain();w.detune.setValueAtTime(-70,t);w.detune.linearRampToValueAtTime(0,t+.09);deep.gain.setValueAtTime(0,t);deep.gain.linearRampToValueAtTime(d>.35?16:4,t+min(d,.5));lfo.connect(deep).connect(w.detune);a.type=b.type='bandpass';a.frequency.value=960;a.Q.value=.8;b.frequency.value=2350;b.Q.value=1.3;q.gain.value=.7;w.connect(a).connect(g);w.connect(b).connect(q).connect(g);g.connect(o)},
   pad(o,t,m,d,v){const f=pass(520,.6),g=env(t,min(.5,d*.3),v,d,.9);f.frequency.setValueAtTime(480,t);f.frequency.linearRampToValueAtTime(2700,t+d*.55);f.frequency.linearRampToValueAtTime(620,t+d+.3);for(const c of [-8,7])wave('sawtooth',hz(m),t,t+d+1,c).connect(f);f.connect(g).connect(o)},
   arp(o,t,m,d,v){const f=pass(900,3),g=env(t,.004,v,d*.6,.12);f.frequency.setValueAtTime(5200,t);f.frequency.exponentialRampToValueAtTime(800,t+.19);wave('sawtooth',hz(m),t,t+d+.2).connect(f);wave('square',hz(m),t,t+d+.2,5).connect(f);f.connect(g).connect(o)},
   synthbass(o,t,m,d,v){const f=pass(300,2.4),g=env(t,.004,v,d*.82,.05);f.frequency.setValueAtTime(1500,t);f.frequency.exponentialRampToValueAtTime(240,t+.16);wave('sawtooth',hz(m),t,t+d+.1).connect(f);wave('square',hz(m),t,t+d+.1,6).connect(f);f.connect(g).connect(o)},
   lead(o,t,m,d,v){const f=pass(2500,1.1),g=env(t,.014,v,d,.16),lfo=wave('sine',5.3,t,t+d+.3),deep=ctx.createGain();deep.gain.setValueAtTime(0,t);deep.gain.linearRampToValueAtTime(d>.4?13:0,t+min(d,.7));lfo.connect(deep);for(const [type,c]of [['sawtooth',-7],['sawtooth',8],['square',0]]){const w=wave(type,hz(m)*(type==='square'?.5:1),t,t+d+.3,c),last=voices.from;if(last&&t-last.t<.03&&abs(last.m-m)<8){w.frequency.setValueAtTime(hz(last.m)*(type==='square'?.5:1),t);w.frequency.exponentialRampToValueAtTime(hz(m)*(type==='square'?.5:1),t+.055)}deep.connect(w.detune);w.connect(f)}voices.from={m,t:t+d};f.connect(g).connect(o)},
   // The low note everything on this station is built around, clipped a little so that small speakers can play it at all.
   sub(o,t,m,d,v,to){clip??=drive(4.2);const w=wave('sine',hz(m),t,t+d+.2),x=ctx.createWaveShaper(),g=env(t,.004,v,d*.86,.12);w.frequency.setValueAtTime(hz(m)*2.4,t);w.frequency.exponentialRampToValueAtTime(hz(m),t+.045);if(to){w.frequency.setValueAtTime(hz(m),t+d*.55);w.frequency.exponentialRampToValueAtTime(hz(to),t+d*.9)}x.curve=clip;const pre=ctx.createGain();pre.gain.setValueAtTime(1,t);pre.gain.exponentialRampToValueAtTime(.35,t+d);w.connect(pre).connect(x).connect(g).connect(o)}
  };
  const play={
   hit([part,name,,v,rate=1],t){const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=kit[name];s.playbackRate.value=rate;g.gain.value=v;s.connect(g).connect(strips[part]);run(s,t,t+s.buffer.duration/rate)},
   pluck([part,name,,m,l,v],t,step){const list=kit[name];let best=list[0];for(const q of list)if(abs(q[0]-m)<abs(best[0]-m))best=q;const s=ctx.createBufferSource(),rate=pow(2,(m-best[0])/12),d=min(l*step,best[1].duration/rate-.05),g=env(t,.001,v,d,.14);s.buffer=best[1];s.playbackRate.value=rate;
    // Played softly, a string or a key is not only quieter but duller.
    if(v<.5){const f=pass(1100+7000*v);s.connect(f).connect(g)}else s.connect(g);g.connect(strips[part]);run(s,t,t+d+.16)},
   tone([part,name,,m,l,v,to],t,step){voices[name](strips[part],t,m,l*step,v,to)},
   duck(_,t){const p=pump.gain;p.setValueAtTime(1,t);p.linearRampToValueAtTime(.38,t+.012);p.linearRampToValueAtTime(1,t+.27)},
   loop([part,name,v],t){if(play.on)return;const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=kit[name];s.loop=true;g.gain.value=v;s.connect(g).connect(strips[part]);s.start(t);live.add(s);play.on=s}
  };
  function next(){
   const id=(seed+n++*7919)>>>0,r=dice(id);song=write[S.id](r);song.r=r;song.title=S.titles[id%S.titles.length];song.step=60/song.bpm/4;song.length=song.bars.length*16*song.step;bar=0;echo.delayTime.setValueAtTime(min(1.4,song.step*(S.id==='tide'?6:3)),when);me.song=song
  }
  const me={song:null,station:S,
   tick(ahead=.35){
    if(over)return;const until=ctx.currentTime+ahead;
    // Bars are written one at a time and their notes handed over shortly before they sound.
    while(when<until+.1){
     if(!song||bar>=song.bars.length){when+=song?1.1:0;next()}
     const t0=when,step=song.step,at=k=>{const e=floor(k/2)*2,odd=k-e;return t0+step*(e+(odd<=1?odd*2*song.swing:2*song.swing+(odd-1)*2*(1-song.swing)))},E={};
     for(const kind in play)if(kind!=='on')E[kind]=(...a)=>{const k=kind==='duck'?a[0]:kind==='loop'?0:a[2],late=kind==='duck'||kind==='loop'?0:(song.r()-.5)*.008;queue.push([max(t0,at(k)+late),kind,a])};
     song.play(song.bars[bar],E);bar++;when=t0+16*step;queue.sort((a,b)=>a[0]-b[0])
    }
    while(queue.length&&queue[0][0]<until){const [t,kind,a]=queue.shift();play[kind](a,max(t,ctx.currentTime+.003),song.step)}
   },
   // How far into the song it is, 0 to 1.
   get at(){return song?1-(when-ctx.currentTime+(song.bars.length-bar)*16*song.step)/song.length:0},
   skip(){queue=[];bar=1e9;when=ctx.currentTime+.05;for(const s of live)if(s!==play.on)try{s.stop(ctx.currentTime+.12)}catch{}},
   stop(){over=true;queue=[];bus.gain.setTargetAtTime(0,ctx.currentTime,.05);const all=[...live];setTimeout(()=>{for(const s of all)try{s.stop()}catch{}bus.disconnect();glue.disconnect();post.disconnect();room.disconnect();echo.disconnect();back.disconnect();soft.disconnect();wet.disconnect();pump.disconnect()},400)}
  };
  return me
 }
 const needs=i=>[...stations[i].needs,stations[i].room];
 return {stations,craft,band,needs,write,dice,tune,scales,shapes,has:(ctx,names)=>names.every(n=>kitOf(ctx)[n]),sample:(ctx,n)=>kitOf(ctx)[n],render,parts,stock}
};
const Radio=radioWorks();
