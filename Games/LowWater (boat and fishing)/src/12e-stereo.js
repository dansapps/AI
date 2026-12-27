// The radio aboard. Under a hardtop hangs a marine stereo with a speaker at each corner; the kayak and the airboat carry a rubber-clad portable.
// It plays the stations in 12d-radio.js or music files of your own, from where it hangs: quieter as you walk away, muffled under water,
// and full of static when something very large is near.
const stereo={at:-1,since:9,band:null,work:null,song:'',low:0,all:0,buzz:0,jam:0,bins:null,o:null,led:null,screen:null,cones:[],drawn:0,crew:null,waiting:null};
const ownDial=Radio.stations.length,dialName=i=>Radio.stations[i]?.name??(i===ownDial?'Your music':'Off'),dialNumber=i=>Radio.stations[i]?.dial.toFixed(1)??(i===ownDial?'AUX':'– –'),dialColour=i=>Radio.stations[i]?.colour??(i===ownDial?0xf4f0e2:0x3a4a4c);
const radioOn=()=>prefs.station>=0&&mode==='playing'&&!!boat;

// ---- What it looks like
const canMat=std(0x596a70,.34,.62);canMat.keep=true;
// still collects whatever does not move, for all the speakers together, so that it is drawn in one go.
function speakerCan(p,still,x,y,z,yaw,r,led){
 const s=group(p,x,y,z),shell=group(still,x,y,z);s.rotation.y=shell.rotation.y=yaw;const ring=o=>{o.rotation.x=PI/2;return o};
 limbTube(shell,canMat,[[0,0,-r*2],[0,0,-r*1.2],[0,0,-r*.2],[0,0,r*.72]],[r*.42,r*.9,r*1.06,r*1.04],28,20);hoop(shell,orange,0,0,-r*.62,r*1.045,r*.035);ball(shell,chrome,0,0,-r*1.98,r*.2);
 ring(cyl(shell,rubber,0,0,r*.7,r*1.02,.012,r*1.02,32));hoop(shell,chrome,0,0,r*.76,r*1.0,r*.085);for(const a of [0,PI/3,-PI/3]){const g=group(shell,0,0,r*.84);g.rotation.z=a;rod(g,chrome,[-r*.95,0,0],[r*.95,0,0],r*.022,r*.022,6)}
 rod(shell,chrome,[0,r*.9,-r*.3],[0,r*1.75,-r*.3],r*.16,r*.16,10);mesh(shell,new T.TorusGeometry(r*1.13,r*.05,8,40),led,0,0,r*.66,false);
 const cone=group(s,0,0,r*.72);ring(cyl(cone,0x2a3336,0,0,-r*.12,r*.3,r*.2,r*.9,32));ball(cone,alloy,0,0,-r*.08,r*.27,r*.27,r*.13);batch(cone);
 stereo.cones.push({o:cone,z:r*.72,r});return s
}
function dialScreen(p,w,h,x,y,z){
 let ctx;const t=mapTexture(512,round(512*h/w),c=>ctx=c);t.minFilter=T.LinearFilter;t.generateMipmaps=false;
 const o=mesh(p,new T.PlaneGeometry(w,h),flat(0xffffff,{map:t}),x,y,z,false);o.userData.ctx=ctx;return o
}
// Head unit in a splash-proof pod: screen, volume knob, presets.
function headUnit(g,led){
 const p=group(g);cushion(p,dark,0,0,0,.56,.178,.21);cushion(p,rubber,0,0,.082,.535,.158,.06);cushion(p,std(0x1c2427,.35,.5),.193,.004,.108,.108,.118,.03);
 cyl(p,chrome,.193,.012,.132,.033,.036,.036,36).rotation.x=PI/2;cyl(p,dark,.193,.012,.152,.027,.004,.027,36).rotation.x=PI/2;box(p,orange,.193,.034,.1545,.005,.014,.003);
 for(let i=0;i<6;i++)cushion(p,i?rubber:orange,-.238+i*.0605,-.058,.114,.05,.02,.014);
 for(const s of [-1,1]){rod(p,chrome,[s*.22,.07,-.03],[s*.22,.19,-.075],.011);rod(p,chrome,[s*.255,-.086,.09],[s*.255,.086,.09],.006)}
 batch(p);hoop(g,led,.193,.012,.128,.041,.0035);return dialScreen(g,.355,.098,-.0885,.012,.1135)
}
// Everything sits on the centreline or in pairs, so that a boat stays the same from side to side.
function fitStereo(b){
 const S=stereo;S.cones=[];S.drawn=0;const led=S.led=flat(0x3a4a4c),cs=b.cs,cab=group(b.root,0,.45*(b.scale.scale.y-cs),b.zc);cab.scale.setScalar(cs);const still=group(cab);
 if(b.roof){
  // Overhead, in the middle, with two speakers forward and two aft.
  const {w,z0,z1,y}=b.roof,g=S.o=group(cab,0,y-.185,-.2);g.rotation.x=.34;S.screen=headUnit(g,led);
  for(const s of [-1,1])for(const [z,yaw]of [[z0+.34,PI-s*.12],[z1-.42,s*.12]])speakerCan(cab,still,s*(w-.17),y-.165,z,yaw,.07,led)
 }else if(b.id!==1){
  // Without a roof it goes into the dash under the wheel, and the speakers beside the windscreen.
  const g=S.o=group(cab,0,.95,.27);g.rotation.x=-.3;g.scale.setScalar(.82);S.screen=headUnit(g,led);for(const s of [-1,1])speakerCan(cab,still,s*.5,1.69,-.29,-s*.1,.066,led)
 }else{
  // The kayak carries a portable one, strapped down in front of the seat.
  const g=S.o=group(b.root,0,.475,-.66);g.rotation.x=-.42;g.scale.setScalar(.86);const B=group(g);
  cushion(B,dark,0,0,0,.4,.21,.15);for(const x of [-1,1])for(const y of [-1,1])cushion(B,orange,x*.17,y*.083,0,.075,.055,.168);cushion(B,rubber,0,0,.058,.32,.15,.05);
  pipe(B,rubber,[[-.15,.1,0],[-.13,.165,0],[.13,.165,0],[.15,.1,0]],.011,false,24);rod(B,chrome,[.165,.09,-.05],[.3,.42,-.1],.0035,.002,6);
  for(const x of [-1,1])hoop(B,chrome,x*.105,-.012,.084,.054,.006);
  batch(B);for(const x of [-1,1]){const c=group(g,x*.105,-.012,.08);cyl(c,std(0x2a3336,.7),0,0,-.004,.016,.012,.05,28).rotation.x=PI/2;ball(c,alloy,0,0,0,.015,.015,.008);batch(c);S.cones.push({o:c,z:.08,r:.055});mesh(g,new T.TorusGeometry(.06,.0028,8,32),led,x*.105,-.012,.083,false)}
  S.screen=dialScreen(g,.15,.044,0,.068,.0855)
 }
 batch(still);S.screen.userData.small=b.id===1
}
// The dial, ten times a second, and only while someone is near enough to read it.
function drawDial(){
 const S=stereo,o=S.screen,c=o.userData.ctx,W=512,H=c.canvas.height,on=radioOn(),at=prefs.station,tint='#'+col(dialColour(at)).getHexString(),small=o.userData.small,mono='600 ';
 c.fillStyle='#04090b';c.fillRect(0,0,W,H);c.textBaseline='middle';c.textAlign='left';
 if(!on){c.fillStyle='#4d6a68';c.font='600 '+H*.34+'px monospace';c.fillText('TIDEMARK',24,H*.5);c.textAlign='right';c.fillText(hourText(game.hour),W-24,H*.5)}
 else{
  const jam=S.jam>.35&&(now*9|0)%3!==0,busy=S.at!==at||S.since<.6||S.work||S.waiting;c.fillStyle=tint;c.font='700 '+H*(small?.62:.5)+'px monospace';c.fillText(jam?String.fromCharCode(...Array.from({length:5},()=>33+Math.random()*60)):dialNumber(at),18,H*(small?.5:.36));
  c.textAlign='right';c.font='600 '+H*(small?.4:.2)+'px sans-serif';c.fillStyle='#e9f2ea';if(!small)c.fillText(jam?'NO SIGNAL':dialName(at).toUpperCase(),W-18,H*.24);
  if(!small){const t=jam?'':busy?'Tuning':S.song,lw=278;c.save();c.beginPath();c.rect(W-18-lw,H*.36,lw,H*.24);c.clip();c.textAlign='left';c.fillStyle='#9fb8b2';const tw=c.measureText(t).width;c.fillText(t,W-18-lw+(tw>lw?-((now*42)%(tw+60)):lw-tw),H*.48);if(tw>lw)c.fillText(t,W-18-lw-((now*42)%(tw+60))+tw+60,H*.48);c.restore()}
  // Spectrum along the foot of the screen.
  const n=small?14:40,x0=small?W*.6:18,w=(W-18-x0)/n;for(let i=0;i<n;i++){const v=S.bins?S.bins[1+floor(pow(i/n,1.7)*70)]/255:0,h=max(2,(jam?Math.random():v)*H*(small?.7:.3));c.fillStyle=tint;c.globalAlpha=.35+.65*v;c.fillRect(x0+i*w,H-(small?H*.14:9)-h,w*.68,h)}c.globalAlpha=1
 }
 o.material.map.needsUpdate=true
}
function poseStereo(dt){
 const S=stereo;if(!S.o||!boat)return;const on=radioOn(),e=1-exp(-dt*22);
 if(S.eye&&on){S.bins??=new Uint8Array(S.eye.frequencyBinCount);S.eye.getByteFrequencyData(S.bins);const lo=(S.bins[0]+S.bins[1])/510;S.low+=(max(0,lo-.45)*1.8-S.low)*e;let a=0;for(let i=0;i<60;i++)a+=S.bins[i];S.all+=(a/15300-S.all)*e}else{S.low*=1-e;S.all*=1-e}
 for(const c of S.cones)c.o.position.z=c.z+c.r*.16*S.low;
 S.led.color.set(on?dialColour(prefs.station):0x26343a);if(on){if(S.jam>.3)S.led.color.lerp(_red,S.jam*(.5+.5*sin(now*13)));S.led.color.multiplyScalar(.45+1.5*S.low+.25*S.all)}
 if(panel==='radio'){const t=songLine(),q=$('radioSong');if(q&&q.textContent!==t)q.textContent=t}
 if(now-S.drawn>.1&&!curtain){S.o.getWorldPosition(_so);if(camera.position.distanceTo(_so)<5){S.drawn=now;drawDial()}}
}
const _so=vec(),_red=col(0xff3a24);
// True while the middle of the view is on the stereo and it is within reach.
function atStereo(){
 if(!boat||player.state==='foot'||!stereo.o||tool>1||view&&helm()||!idle())return false;
 stereo.o.getWorldPosition(_so).sub(camera.position);const d=_so.length();if(d>2.6)return false;camera.getWorldDirection(_sd);return _so.angleTo(_sd)<max(.07,.24/d)
}
const _sd=vec();

// ---- What it plays
// Everything goes through one chain: the speakers' own sound, then how far away they are.
function wireStereo(){
 const S=stereo,c=audio;if(S.in)return;S.in=c.createGain();S.music=c.createGain();S.fuzz=c.createGain();S.fuzz.gain.value=0;const cut=c.createBiquadFilter();cut.type='highpass';cut.frequency.value=46;
 S.tone=c.createBiquadFilter();S.tone.type='lowpass';S.vol=c.createGain();S.vol.gain.value=0;S.place=c.createStereoPanner();S.eye=c.createAnalyser();S.eye.fftSize=256;S.eye.smoothingTimeConstant=.55;
 S.music.connect(S.in);S.fuzz.connect(S.in);S.in.connect(cut);cut.connect(S.eye);cut.connect(S.tone).connect(S.vol).connect(S.place).connect(mixer.background)
}
// Instruments are built in a background thread where the browser allows one, otherwise a little at a time between frames.
function hireBand(names){
 const S=stereo,want=names.filter(n=>!Radio.has(audio,[n]));if(!want.length){S.waiting=null;return}
 S.waiting=want;if(S.crew===null)try{
  S.crew=new Worker(URL.createObjectURL(new Blob([`const R=(${radioWorks})();onmessage=e=>{for(const n of e.data.names){const d=R.render(n,e.data.sr);postMessage([n,d],R.parts(d).map(v=>v.buffer))}}`],{type:'text/javascript'})));
  S.crew.onmessage=({data:[n,d]})=>Radio.stock(audio,n,d);S.crew.onerror=()=>{S.crew=false;if(S.waiting)S.work=Radio.craft(audio,S.waiting)}
 }catch{S.crew=false}
 if(S.crew)S.crew.postMessage({names:want,sr:audio.sampleRate});else S.work=Radio.craft(audio,want)
}
function quiet(){const S=stereo;S.band?.stop();S.band=null;S.work=null;S.waiting=null;S.song='';tape?.pause()}
function mixStereo(dt,set){
 const S=stereo;
 if(!radioOn()){if(S.at>=0){quiet();S.at=-1}if(S.vol)set(S.vol.gain,0,.04);return}
 wireStereo();S.since+=dt;
 if(S.at!==prefs.station){
  // Between stations there is nothing but hiss.
  quiet();S.at=prefs.station;S.since=0;if(S.at===ownDial)loadShelf();hireBand(S.at===ownDial?['static']:[...Radio.needs(S.at),'static'])
 }
 if(S.work){const t=performance.now();while(!(S.work.next().done&&(S.work=null,1))&&performance.now()-t<3);}
 if(S.waiting&&Radio.has(audio,S.waiting))S.waiting=null;
 if(!S.hiss&&Radio.has(audio,['static'])){const s=S.hiss=audio.createBufferSource();s.buffer=Radio.sample(audio,'static');s.loop=true;s.connect(S.fuzz);s.start()}
 if(S.since>.45&&!S.waiting){
  if(S.at===ownDial)spin();else{S.band??=Radio.band(audio,S.music,S.at,floor(Math.random()*1e9));S.band.tick(.4);const t=S.band.song?.title;if(t&&t!==S.song)S.song=t}
 }
 // Something very large in the water swallows the signal: the music sinks away as if under water, and a soft hiss comes up behind it.
 S.jam=damp(S.jam,uncanny(),1.1,dt);const busy=S.since<.5||S.waiting||S.work?1:0;
 set(S.fuzz.gain,.3*busy+.1*S.jam*(.75+.25*sin(now*.7)),.2);set(S.music.gain,(1-busy)*(1-.7*S.jam),.2);
 S.o.getWorldPosition(_so);const d=_so.distanceTo(camera.position),aboard=player.state!=='foot';
 set(S.vol.gain,prefs.radio*.62/(1+max(0,d-1.6)*(aboard?.09:.24)),.08);set(S.tone.frequency,under?420:max(900,17000/(1+max(0,d-3)*.09))*pow(.045,S.jam),.2);set(S.place.pan,clamp(sin(angle(player.pos,_so)-look)*min(1,d/3)*.6,-.7,.7),.1)
}
// Keep the music going while a new region is built and nothing else can run.
const radioAhead=s=>{if(audio&&radioOn())stereo.band?.tick(s)};
function tuneRadio(i){
 if(!boat)return;prefs.station=i;settingsSave();initSound();if(i===ownDial)loadShelf();
}
// The key on the keyboard: on, then through the stations, then off.
function nextStation(){
 if(player.state==='foot'&&dist(player.pos,boat.pos)>boat.len)return notify('The radio is on the boat');
 if(prefs.station<0)loadShelf();const last=shelf.list.length?ownDial:ownDial-1,i=prefs.station>=last?-1:prefs.station+1;tuneRadio(i);sfx('switch');
 notify(i<0?'Radio off':dialName(i)+'  '+dialNumber(i)+'   ·   '+(i===ownDial?shelf.list.length+' songs of your own':Radio.stations[i].style),2.6)
}

// ---- Music files of your own. They stay in this browser, on this computer.
const shelf={list:[],db:null,asked:false,at:-1,url:''};let tape=null;
const openShelf=()=>shelf.db??=new Promise((ok,no)=>{const q=indexedDB.open('lowwater-music',1);q.onupgradeneeded=()=>q.result.createObjectStore('songs',{keyPath:'id',autoIncrement:true});q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
const shelfDo=async(way,fn)=>{const db=await openShelf();return new Promise((ok,no)=>{const t=db.transaction('songs',way),q=fn(t.objectStore('songs'));t.oncomplete=()=>ok(q?.result);t.onerror=t.onabort=()=>no(t.error)})};
async function loadShelf(){
 if(shelf.asked)return;shelf.asked=true;
 try{const all=await shelfDo('readonly',s=>s.getAll());shelf.list.push(...all.filter(v=>v.blob&&v.name));if(panel==='radio')show('radio')}catch{}
}
async function addSongs(files){
 await loadShelf();let kept=true;const good=[...files].filter(f=>/^audio\//.test(f.type)||/\.(mp3|m4a|aac|ogg|oga|opus|flac|wav)$/i.test(f.name)).slice(0,200);
 for(const f of good){const v={name:f.name.replace(/\.[^.]+$/,'').slice(0,80),blob:f};try{if(FIXED_SEED)throw 0;v.id=await shelfDo('readwrite',s=>s.add({name:v.name,blob:f}))}catch{kept=false}shelf.list.push(v)}
 if(!good.length)return notify('Those are not music files this browser can play');
 tuneRadio(ownDial);notify(good.length+(good.length===1?' song':' songs')+' added'+(kept?'':'   ·   For this session only'),3);if(panel==='radio')show('radio')
}
async function clearSongs(){tape?.pause();shelf.list=[];shelf.at=-1;if(prefs.station===ownDial)tuneRadio(-1);try{await shelfDo('readwrite',s=>s.clear())}catch{}if(panel==='radio')show('radio')}
function spin(step=0){
 const S=stereo;if(!shelf.list.length){S.song='No songs yet';return}
 if(!tape){tape=new Audio();audio.createMediaElementSource(tape).connect(S.music);tape.onended=()=>spin(1);tape.onerror=()=>{if(shelf.url&&S.at===ownDial){shelf.bad=(shelf.bad||0)+1;if(shelf.bad<=shelf.list.length)spin(1);else S.song='Cannot play these files'}};tape.onplaying=()=>shelf.bad=0}
 if(step||shelf.at<0||!shelf.url){
  shelf.at=((shelf.at+(step||1))%shelf.list.length+shelf.list.length)%shelf.list.length;if(shelf.url)URL.revokeObjectURL(shelf.url);const v=shelf.list[shelf.at];tape.src=shelf.url=URL.createObjectURL(v.blob);S.song=v.name;tape.play().catch(()=>{})
 }else if(tape.paused&&!tape.ended&&(shelf.nudge||0)<now){shelf.nudge=now+1;S.song=shelf.list[shelf.at].name;tape.play().catch(()=>{})}
}
const songLine=()=>prefs.station<0?'Choose a station':stereo.at===prefs.station&&stereo.song||'Tuning';
const skipSong=()=>stereo.at===ownDial?spin(1):stereo.band?.skip();
function radioPanel(){
 loadShelf();const on=prefs.station,playing=i=>on===i?'<em>On</em>':btn('radio:'+i,'Listen');
 return boxPanel('Boat radio',`<div class="dial"><b>${dialNumber(on)}</b><div><h3>${dialName(on)}</h3><small id="radioSong">${esc(songLine())}</small></div></div><div class="actions" style="margin:.7em 0 .3em">${btn('radioSkip','Next song','',on<0?'disabled':'')+btn('radio:-1','Turn off','',on<0?'disabled':'')}</div>`+
  slider('radio','Volume',0,1,.05)+Radio.stations.map((v,i)=>row(`<span style="color:#${col(v.colour).getHexString()}">${v.dial.toFixed(1)}</span> &nbsp; ${v.name}`,v.style,playing(i))).join('')+
  row('AUX &nbsp; Your music',shelf.list.length?shelf.list.length+(shelf.list.length===1?' song':' songs')+' from this computer':'Play music files from this computer',(shelf.list.length?playing(ownDial)+btn('songsClear','Remove'):'')+btn('songs','Add files'))+
  `<p class="blurb" style="margin-top:1em">${kbd('KeyU')} switches stations from anywhere aboard. The stations make their songs up as they go, so no two evenings sound the same.</p>`,true,'Tidemark Marine')
}
// How badly a monster disturbs the signal, 0 to 1.
function uncanny(){
 const b=foe();if(b.state==='away')return 0;const near=1-smoothstep(dist(b.head,boat.pos),14,60);
 return near*({omen:.95,pass:.85,circle:.4+.35*smoothstep(b.t,b.stay-25,b.stay),lunge:1,strike:1,hooked:.45,leap:.8,cut:.9,gather:.8,charge:1,rear:1,raid:.95,sink:.6,lure:0,dive:1,maw:1,tow:.8,rise:1,chase:1,shake:1}[b.state]??.5)
}
