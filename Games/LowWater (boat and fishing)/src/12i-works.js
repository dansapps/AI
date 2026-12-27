// The workshop where the engines, the lake, splashes and thunder are made. Not a recording anywhere: every sample is computed. That takes a second of hard work and a lot
// of memory for a moment, so it happens in a background thread, and the game never waits for it. Like the radio's, it is all one function, so that a copy can run there;
// it must not use anything from outside.
const soundWorks=()=>{
 const {sin,cos,abs,exp,min,max,pow,floor,sqrt,round,PI}=Math,TAU=2*PI,rnd=Math.random;
 // fire: when each cylinder goes off within two turns of the shaft. body: what the exhaust and the hull make of it, [Hz, sharpness, share].
 // crack: how much of the bang is a sharp knock. breath: air rushing in and out. whine: gears, as [teeth, share]. rough: how uneven one stroke is to the next.
 const book={
  four:{turns:[820,2500,5000],scale:1,fire:[0,.25,.5,.75],power:[1,.82,.95,.88],body:[[98,1.6,1.1],[215,2.4,.8],[520,2.2,.45],[1350,1.6,.2]],thump:78,ring:.011,crack:.16,breath:.34,whine:[[27,.012],[41,.006]],rough:.16,grit:1.7,cut:3600},
  six:{turns:[760,2400,4900],scale:1,fire:[0,.14,.3333,.4733,.6667,.8067],power:[1,.84,.96,.8,.93,.88],body:[[82,1.5,1.2],[176,2.2,.95],[430,2,.55],[1150,1.5,.22]],thump:64,ring:.013,crack:.14,breath:.32,whine:[[29,.01],[43,.005]],rough:.15,grit:2.1,cut:3400},
  eight:{turns:[720,2300,4800],scale:1,fire:[0,.11,.25,.36,.5,.64,.75,.86],power:[1,.72,.95,.8,.9,.7,1,.78],body:[[74,1.4,1.3],[158,2,1],[370,1.8,.7],[980,1.4,.34],[2300,1.2,.12]],thump:58,ring:.012,crack:.22,breath:.3,whine:[[31,.008]],rough:.2,grit:2.9,cut:4800},
  plane:{turns:[700,1600,2700],scale:.45,fire:[0,.1667,.3333,.5,.6667,.8333],power:[1,.8,.92,.86,.97,.83],body:[[88,1.3,1],[196,1.8,.9],[460,1.6,.7],[1250,1.3,.4],[2700,1,.18]],thump:70,ring:.01,crack:.3,breath:.42,whine:[],rough:.17,grit:2.6,cut:6200,blades:3},
  diesel:{turns:[620,1150,1900],scale:.32,fire:[0,.1667,.3333,.5,.6667,.8333],power:[1,.86,.94,.82,.97,.9],body:[[58,1.6,1.3],[121,2.2,1],[290,2,.55],[820,2.2,.34],[1900,2.4,.26]],thump:47,ring:.018,crack:.62,breath:.24,whine:[[38,.012]],rough:.1,grit:1.9,cut:3800},
  ship:{turns:[480,900,1500],scale:.25,fire:[0,.125,.25,.375,.5,.625,.75,.875],power:[1,.9,.96,.86,.98,.88,.94,.9],body:[[42,1.6,1.5],[88,2.2,1.1],[205,2,.6],[610,2.2,.3],[1500,2.4,.2]],thump:36,ring:.026,crack:.5,breath:.26,whine:[[46,.014],[23,.01]],rough:.08,grit:1.8,cut:3000},
  volt:{turns:[1500,4200],scale:1,fire:[],power:[],body:[],whine:[[6,.3],[12,.14],[18,.05],[36,.022]],rough:0,grit:1,cut:5200,breath:.05}
 };
 // A filter that is worked out by hand: a hump at f, or everything below or above it.
 function sieve(type,f,q,sr){
  const w=TAU*min(f,sr*.45)/sr,a=sin(w)/(2*q),c=cos(w),n=1+a;let b0,b1,b2;if(type==='hump'){b0=a/n;b1=0;b2=-a/n}else if(type==='low'){b1=(1-c)/n;b0=b2=b1/2}else{b1=-(1+c)/n;b0=b2=-b1/2}
  const a1=-2*c/n,a2=(1-a)/n;let x1=0,x2=0,y1=0,y2=0;return x=>{const y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2;x2=x1;x1=x;y2=y1;y1=y;return y}
 }
 function engine(kind,sr){
  const S=book[kind],out=[];
  for(let l=0;l<S.turns.length;l++){
   const rpm=S.turns[l],cycle=120/rpm,M=max(6,round((l?1.7:2.6)/cycle)),n=round(M*cycle*sr),B=new Float32Array(n),A=[new Float32Array(n),new Float32Array(n)],R=[new Float32Array(n),new Float32Array(n)];
   // The bangs. One is a push of pressure that rings on in the pipe, with a rush of gas behind it, and for a diesel a hard knock on top.
   const N=S.fire.length,gap=cycle/max(1,N),tail=min(.12,max(S.ring*6,gap*1.2)),easy=l?1:1.5;
   for(let m=0;m<M;m++)for(let c=0;c<N;c++){
    const p=S.power[c]*(1+S.rough*easy*(rnd()*2-1)),at=round(((m+S.fire[c])*cycle+(rnd()-.5)*S.rough*.012*cycle)*sr),len=tail*sr|0,w=TAU*S.thump*(1+.35*l)/sr,k=exp(-1/(S.ring*(1-.18*l)*sr)),kb=exp(-1/(S.ring*.55*sr)),kc=exp(-1/(.0011*sr));let e=p,eb=p*S.breath,ec=p*S.crack,s1=0,s2=0;
    for(let j=0;j<len;j++){const i=(at+j+n)%n,up=min(1,j/(sr*.0007));B[i]+=e*sin(w*j)*up;const a=rnd()*2-1,b=rnd()*2-1;s1+=(a-s1)*.42;s2+=(b-s2)*.42;A[0][i]+=eb*s1*up;A[1][i]+=eb*s2*up;if(ec>.0004){const y=ec*(rnd()*2-1);R[0][i]+=y;R[1][i]+=y;ec*=kc}e*=k;eb*=kb}
   }
   // An airscrew chops the air as many times a turn as it has blades.
   if(S.blades){const chops=M*2*S.blades,step=n/chops;for(let c=0;c<chops;c++){const at=c*step|0,len=step*.8|0;let s1=0,s2=0;for(let j=0;j<len;j++){const e=sin(PI*j/len)**3*.5,i=(at+j)%n;s1+=(rnd()*2-1-s1)*.3;s2+=(rnd()*2-1-s2)*.3;A[0][i]+=e*s1;A[1][i]+=e*s2;B[i]+=e*.32*sin(PI*j/len*2)}}}
   const L=[new Float32Array(n),new Float32Array(n)];let top=0;
   for(let side=0;side<2;side++){
    const D=L[side],pipe=S.body.map(([f,q,g])=>[sieve('hump',f*(1+.06*l),q,sr),g]),lid=sieve('low',S.cut,.7,sr),floor0=sieve('high',26,.7,sr),knock=sieve('hump',S.cut*.55,1.6,sr);
    // Twice round, so that the filters are already in swing where the loop begins.
    for(let i=-min(n,sr*.4|0);i<n;i++){const j=(i+n)%n,x=B[j]+A[side][j];let y=0;for(const [f,g]of pipe)y+=f(x)*g;y=Math.tanh((y*1.5+x*.12)*S.grit)/S.grit+knock(R[side][j])*1.6+A[side][j]*.05;y=floor0(lid(y));if(i>=0)D[i]=y}
    // Gears and windings: whole numbers of waves, a little unsteady.
    for(const [teeth,g]of S.whine){const waves=round(teeth*M*2),ph=rnd()*TAU+side*.6;for(let i=0;i<n;i++){const t=i/n;D[i]+=g*sin(TAU*waves*t+ph+.5*sin(TAU*3*t))*(1+.3*sin(TAU*5*t+ph))}}
    for(let i=0;i<n;i++){const v=abs(D[i]);if(v>top||v!==v)top=v}
   }
   if(!Number.isFinite(top)||!top)throw Error('an engine is broken');for(const D of L)for(let i=0;i<n;i++)D[i]*=.85/top;
   // How strong it is on the whole, so that the three can be made equally loud.
   let sum=0;for(let i=0;i<n;i+=3)sum+=L[0][i]**2;out.push({D:L,sr,rpm,level:.2/sqrt(sum/(n/3))})
  }
  return out
 }
 // Each sound is given away as soon as it is done: give({what, name, k}, sheet).
 function lake(fine,give){
  // Long, soft sounds need only half the detail of the short, sharp ones: half the memory and half the work.
  const soft=fine/(fine>64000?4:2);let sr=fine;const sheet=sec=>{const n=round(sr*sec);return {n,sr,D:[new Float32Array(n),new Float32Array(n)]}};
  const loud=function(o,top){let m=0;for(const D of o.D)for(let i=0;i<D.length;i++){const v=abs(D[i]);if(v>m||v!==v)m=v}if(!Number.isFinite(m)||!m)throw Error('a lake sound is broken');for(const D of o.D)for(let i=0;i<D.length;i++)D[i]*=top/m;return o};
  // Noise shaped by a few filters whose pitch and strength wander. Its end is laid over its beginning.
  function flow(sec,bands,top){
   const o=sheet(sec),fade=sr*.7|0;
   for(let c=0;c<2;c++){
    const m=o.n+fade,out=new Float32Array(m);
    for(const {f,q,g,sway=.2,swell=.4,pace=1,type='hump'}of bands){
     const ph=[rnd()*TAU,rnd()*TAU,rnd()*TAU].map((v,i)=>v*.3+i+c*.8),turns=[2,3,5].map(v=>v*pace*TAU/sec);let F=null,gain=0,step=0;const at=i=>{const t=i/sr;return g*max(.04,1+swell*(.6*sin(turns[0]*t+ph[0])+.45*sin(turns[1]*t+ph[1])+.3*sin(turns[2]*t+ph[2])))};
     // The filter is moved in small steps, and two are mixed across each step.
     let G=null;const len=1024;for(let i=0;i<m;i+=len){const t=i/sr,hz=f*(1+sway*sin(turns[1]*t+ph[2])*.6+sway*sin(turns[2]*t+ph[0])*.4);G=F||sieve(type,hz,q,sr);F=sieve(type,hz,q,sr);const a0=at(i),a1=at(i+len);for(let j=0;j<len&&i+j<m;j++){const x=rnd()*2-1,k=j/len;out[i+j]+=(G(x)*(1-k)+F(x)*k)*(a0+(a1-a0)*k)}}
    }
    const D=o.D[c];for(let i=0;i<o.n;i++)D[i]=i<fade?out[i]*sqrt(i/fade)+out[o.n+i]*sqrt(1-i/fade):out[i];
   }
   return loud(o,top)
  }
  // One bubble or drop: a short note that slides, laid into a sheet from place i on.
  const blip=(o,at,pan,f,ring,v,slide=0)=>{const l=cos((pan+1)*PI/4),r=sin((pan+1)*PI/4),n=o.n,len=min(sr*.3,ring*6*sr)|0,k=exp(-1/(ring*sr));let p=0,w=TAU*f/sr,e=v;const up=1+slide/len;for(let j=0;j<len;j++){p+=w;w*=up;const y=sin(p)*e*min(1,j/22),q=(at*sr+j|0)%n;e*=k;o.D[0][q]+=y*l;o.D[1][q]+=y*r}};
  // A breath of noise round one pitch, swelling for a and dying away over d. Written out in full, because there are a hundred million of these samples.
  const puff=(o,at,pan,f,q,a,d,v)=>{
   const w=TAU*min(f,sr*.45)/sr,al=sin(w)/(2*q),n=1+al,b0=al/n,a1=-2*cos(w)/n,a2=(1-al)/n,l=cos((pan+1)*PI/4),r=sin((pan+1)*PI/4),A=o.D[0],B=o.D[1],N=o.n,rise=max(1,a*sr|0),len=(a+d*5)*sr|0,k=exp(-1/(d*sr)),up=v/rise;let x1=0,x2=0,y1=0,y2=0,e=0,i=(at*sr|0)%N;
   for(let j=0;j<len;j++){const x=rnd()*2-1,y=b0*(x-x2)-a1*y1-a2*y2;x2=x1;x1=x;y2=y1;y1=y;if(j<rise)e+=up;else e*=k;const z=y*e;A[i]+=z*l;B[i]+=z*r;if(++i===N)i=0}
  };
  // A small wave under the hull: a hollow knock, a swallow of air, a few bubbles running up the side.
  for(let i=0;i<9;i++){const o=sheet(1.5),p=rnd()*.8-.4;puff(o,.01,p,170+130*rnd(),1.4,.03+.03*rnd(),.07,.9);blip(o,.02,p,95+60*rnd(),.045,.5,.25);const n=2+rnd()*5|0;for(let k=0;k<n;k++)blip(o,.07+rnd()*.75,p+(rnd()-.5)*.5,240+620*rnd()**1.6,.02+.035*rnd(),.12+.26*rnd(),.35+.7*rnd());puff(o,.1+.1*rnd(),p,900+900*rnd(),.8,.12,.13,.16);give({what:'lap'},loud(o,.5))}
  // The same at speed: flat, hard and short, with spray after it.
  for(let i=0;i<6;i++){const o=sheet(1.3),p=rnd()*.6-.3;puff(o,.002,p,420+300*rnd(),.9,.002,.022,1.5);blip(o,.001,p,72+26*rnd(),.07,1,-.35);for(const f of [183,317,524])blip(o,.002,p,f*(.93+.14*rnd()),.028,.22);puff(o,.03,p,2600+1400*rnd(),.7,.05,.16,.32);for(let k=0;k<14;k++)blip(o,.12+rnd()*.7,rnd()*1.6-.8,1700+4200*rnd(),.0025,.05*rnd());give({what:'knock'},loud(o,.7))}
  sr=soft;
  // Water tearing along the planks. Thousands of tiny spills on a rushing ground.
  {const o=sheet(6.7);for(let i=0;i<6.7*170;i++){const f=700*pow(9,rnd());puff(o,rnd()*6.7,rnd()*1.7-.85,f,1.2,.004+.01*rnd(),.006+.016*rnd(),.3*rnd()*pow(700/f,.35))}const g=flow(6.7,[{f:260,q:.7,g:1.5,swell:.5,pace:3},{f:820,q:.8,g:.7,swell:.45,pace:4},{f:2900,q:.6,g:.24,swell:.4,pace:5}],.5);for(let c=0;c<2;c++){const D=g.D[c];for(let i=0;i<o.n;i++)o.D[c][i]=o.D[c][i]*.5+D[i]*1.3}give({what:'loop',name:'rush'},loud(o,.6))}
  give({what:'loop',name:'wind'},flow(17.3,[{f:150,q:.6,g:1.5,sway:.25,swell:.75},{f:420,q:1.6,g:.75,sway:.5,swell:.95},{f:930,q:3.4,g:.2,sway:.42,swell:1.05,pace:2}],.6));
  // Leaves and needles: a dry whisper made of short, separate strokes.
  {const o=sheet(11.9);for(let i=0;i<11.9*150;i++){const t=rnd()*11.9,gust=.35+.65*(.5+.5*sin(t*TAU*2/11.9+1))*(.6+.4*sin(t*TAU*5/11.9));if(rnd()>gust)continue;puff(o,t,rnd()*1.9-.95,2300*pow(3.2,rnd()),.9,.012+.03*rnd(),.02+.05*rnd(),.4*rnd()+.05)}const g=flow(11.9,[{f:3300,q:.5,g:.5,swell:.7}],.2);for(let c=0;c<2;c++){const D=g.D[c];for(let i=0;i<o.n;i++)o.D[c][i]+=D[i]}give({what:'loop',name:'leaves'},loud(o,.6))}
  // Little waves running up a beach, each with a hiss that sinks into the sand.
  {const o=sheet(19.6);for(let w=0;w<8;w++){const t0=w*2.45+rnd()*.9,p=rnd()*1.2-.6,v=.5+.5*rnd();for(let k=0;k<26;k++){const u=k/26;puff(o,t0+u*1.9,p+(rnd()-.5)*.6,(u<.35?420+1500*u:2400-1500*u)*(.8+.4*rnd()),.7,.07,.1,v*sin(PI*min(1,u*1.05))**1.4)}for(let k=0;k<10;k++)blip(o,t0+1+rnd()*1.6,rnd()*1.6-.8,900+2600*rnd(),.004+.008*rnd(),.06*v,.2)}give({what:'loop',name:'surf'},loud(o,.6))}
  give({what:'loop',name:'falls'},flow(9.7,[{f:90,q:.7,g:1.7,swell:.25,pace:3},{f:360,q:.6,g:1.1,swell:.25,pace:4},{f:1300,q:.5,g:.55,swell:.2,pace:5},{f:4200,q:.5,g:.2,swell:.2,pace:3}],.7));
  // Night. Crickets near and far, each with its own pitch, place and pace.
  {const L=11.3,o=sheet(L);for(const [f,rate,pulses,pan,v]of [[4350,2.21,3,-.75,1],[4720,1.95,4,.6,.75],[4080,2.48,3,.1,.35],[5150,1.77,4,-.3,.3]]){const n=round(L*rate);for(let i=0;i<n;i++){if(rnd()<.06)continue;const t=(i+(rnd()-.5)*.08)*L/n+.02,g=v*(.75+.25*rnd());for(let k=0;k<pulses;k++){const len=.017*sr|0,at=(t+k*.031)*sr|0,l=cos((pan+1)*PI/4),r=sin((pan+1)*PI/4),w=TAU*f*(1-.006*k)/sr;for(let j=0;j<len;j++){const y=g*sin(PI*j/len)**1.3*(sin(w*j)+.12*sin(2*w*j)),q=(at+j)%o.n;o.D[0][q]+=y*l;o.D[1][q]+=y*r}}}}
   // A whole meadow of them behind, too many to tell apart.
   for(let c=0;c<2;c++){const D=o.D[c],waves=round(3060*L),beats=round(41*L);for(let i=0;i<o.n;i++){const u=i/o.n;D[i]+=.1*sin(TAU*waves*u+c+1.4*sin(TAU*7*u))*(.5+.5*sin(TAU*beats*u+c*2))**2*(.65+.35*sin(TAU*2*u+c))}}give({what:'loop',name:'crickets'},loud(o,.5))}
  // Frogs: tree frogs that answer each other, and a deep one now and then.
  {const L=14.9,o=sheet(L),croak=function(t,d,beat,f1,f2,pan,v){const len=d*sr|0,A=sieve('hump',f1,5,sr),B=sieve('hump',f2,7,sr),l=cos((pan+1)*PI/4),r=sin((pan+1)*PI/4);let ph=0;for(let j=0;j<len;j++){const u=j/len;ph+=beat*(1+.1*u)/sr;const x=exp(-(ph%1)*7)*(rnd()*.3+.85),y=(A(x)*1.2+B(x)*.7)*v*min(1,u*14)*min(1,(1-u)*6),q=(t*sr+j|0)%o.n;o.D[0][q]+=y*l;o.D[1][q]+=y*r}};
   for(const [pan,f,beat,v]of [[-.6,1,88,1],[.55,1.13,97,.8],[.1,.92,80,.4]]){let t=rnd()*1.2;while(t<L-.6){croak(t,.13,beat,1050*f,2350*f,pan,v);croak(t+.17,.2,beat*1.12,1180*f,2600*f,pan,v);t+=.62+.5*rnd()+(rnd()<.18?1.6:0)}}
   for(const t of [1.7,6.1,11.2])for(let k=0;k<3;k++){croak(t+k*.5,.34,62+4*k,210,430,-.2,2.6)}
   for(let i=0;i<34;i++){const t=rnd()*L;blip(o,t,.8*(rnd()*2-1),2650+300*rnd(),.03,.12,.12)}give({what:'loop',name:'frogs'},loud(o,.55))}
  // From here on: splashes. Something goes in with a smack, the hole it leaves closes with a gulp, a sheet of water goes up, and its drops come down again one by one.
  sr=fine;const splashOf=function(k){
   const u=sqrt(k),v=pow(k,.3),o=sheet(1+.75*u),p=0;puff(o,.002,p,1500/v,.6,.002,.016+.012*u,1.3);puff(o,.004,p,420/v,.8,.004,.05*u,1.1);blip(o,.003,p,205/v,.036*u,.5,-.4);blip(o,.07+.07*u,p,150/v,.04*u,.42,.7);
   puff(o,.03,-.25,900/v,.5,.05*u,.11*u,.62);puff(o,.03,.25,1300/v,.5,.05*u,.12*u,.5);puff(o,.05,p,4200,.5,.07*u,.13*u,.24);
   // The drops: many, small, bright, thinning out. Then what is left of the air comes up.
   for(let i=0,n=70*u*v;i<n;i++){const t=.12+.05*u+(.28+.62*u)*rnd()**.75;blip(o,t,rnd()*1.7-.85,1500*pow(5,rnd()),.0016+.004*rnd(),(.03+.12*rnd()**3)*(1-t/(1+.8*u)),.1);if(rnd()<.4)puff(o,t,rnd()*1.6-.8,2000+3500*rnd(),1,.001,.004+.006*rnd(),.12*rnd());}
   for(let i=0,n=5+4*u;i<n;i++)blip(o,.18*u+rnd()*.6*u,rnd()-.5,(300+700*rnd())/v,.014+.03*rnd(),.09+.16*rnd(),.5+.6*rnd());return loud(o,.62)};
  for(const k of [.35,.35,1,1,1,2.2,2.2])give({what:'take',name:'splash',k},splashOf(k));for(const k of [1.2,1.2,3,3,6.5])give({what:'take',name:'burst',k},splashOf(k));
  for(let i=0;i<4;i++){const o=sheet(.8);puff(o,.001,0,1700+900*rnd(),.7,.0015,.011,1.4);puff(o,.002,0,520,.8,.002,.03,.8);blip(o,.002,0,150+60*rnd(),.03,.8,-.3);for(let j=0;j<16;j++)blip(o,.06+rnd()*.45,rnd()*1.6-.8,1800+5200*rnd(),.002+.003*rnd(),.07*rnd(),.1);give({what:'take',name:'slap',k:1},loud(o,.6))}
  // Thunder. Close by, the bolt is a string of cracks that arrive one after another; farther off only the rolling is left.
  sr=soft;for(const [id,near]of [['thunder',1],['rumble',0]])for(let i=0;i<2;i++){const o=sheet(9.5);
   if(near){for(let j=0;j<9;j++)puff(o,.01+j*.013*rnd()*2,rnd()-.5,1900+3600*rnd(),.6,.0008,.006+.014*rnd(),1.2-.09*j);for(let j=0;j<34;j++){const t=.03+1.9*rnd()**2;puff(o,t,rnd()*1.4-.7,(230+1300*rnd())/(1+1.1*t),.7,.002+.01*t,.03+.13*rnd()+.07*t,1.7/(1+1.3*t))}}
   for(let j=0;j<20;j++){const t=(near?.06:.2)+6.2*rnd()**(near?1.3:1);puff(o,t,rnd()*1.2-.6,46+(near?120:80)*rnd(),.75,.08+.3*rnd(),.2+.5*rnd(),1.6*exp(-t/2.7)*(.5+.6*rnd()))}
   // Pressed together a little: a crack is so short that otherwise nothing would be left for the roll behind it.
   let m=0;for(const D of o.D)for(let i=0;i<D.length;i++){const v=abs(D[i]);if(v>m)m=v}for(const D of o.D)for(let i=0;i<D.length;i++)D[i]=Math.tanh(D[i]/m*(near?13:4));give({what:'take',name:id,k:1},loud(o,near?.85:.7))}
 }
 return {book,engine,lake}
};
const Works=soundWorks();
let crew=null;const crewAsked=new Set(),delivered=[];
// Order something. Without a background thread the plain sounds of 12-sound.js simply go on.
function askCrew(id,q){
 if(crewAsked.has(id)||crew===false)return;crewAsked.add(id);
 try{
  crew??=new Worker(URL.createObjectURL(new Blob([`const W=(${soundWorks})();onmessage=e=>{const q=e.data,give=(m,o)=>postMessage({...m,sr:o.sr,D:o.D},o.D.map(d=>d.buffer));if(q.want==='engine')W.engine(q.kind,q.sr).forEach((l,i,a)=>give({what:'engine',name:q.kind,i,of:a.length,rpm:l.rpm,level:l.level},l));else{W.lake(q.sr,give);postMessage({what:'done'})}}`],{type:'text/javascript'})));
  crew.onmessage=e=>delivered.push(e.data);crew.onerror=e=>{console.warn('Sounds cannot be prepared',e.message);crew=false};crew.postMessage({...q,sr:audio.sampleRate})
 }catch(e){console.warn('Sounds cannot be prepared',e);crew=false}
}
// Take in what has been delivered, one piece a picture.
function unpackSounds(){
 const m=delivered.shift();if(!m)return;let b=null;if(m.D){b=audio.createBuffer(2,m.D[0].length,m.sr);b.copyToChannel(m.D[0],0);b.copyToChannel(m.D[1],1)}
 if(m.what==='engine'){const k=motorHalf[m.name]??=[];k[m.i]={b,rpm:m.rpm,level:m.level};if(k.filter(Boolean).length===m.of)motorKits[m.name]={kind:m.name,layers:k,S:Works.book[m.name]}}
 else if(m.what==='loop')lakeLoop(m.name,b);else if(m.what==='lap')lakeKit.laps.push(b);else if(m.what==='knock')lakeKit.knocks.push(b);
 else if(m.what==='take'){balanceImpact(m.name,b);if(!freshTakes.has(m.name)){freshTakes.add(m.name);vault[m.name]={takes:[],at:-9,k:0}}vault[m.name].takes.push({k:m.k,b})}
 else if(m.what==='done')lakeKit.over=true
}
