let chart,echoCtx,echoAge=0,prevEcho=0;
function buildChart(){
 const c=chart=document.createElement('canvas');c.width=c.height=720;
 const ctx=c.getContext('2d'),data=ctx.createImageData(720,720);
 for(let k=0;k<720*720;k++){
  let x=CHART.x+(k%720/720-.5)*CHART.span,z=CHART.z+(floor(k/720)/720-.5)*CHART.span,y=terrain(x,z);
  let noise=n2(x*.04,z*.04)*9;
  let rgb=y>0?[66+min(74,y*.7),92+min(51,y*.49),76+min(53,y*.52)]:[10,42+54*exp(y*.047),54+57*exp(y*.052)];
  if(abs(y)<.9)rgb=[191,190,143];
  if(y>1&&y%14<1.42||y<0&&abs(y)%10<.74)noise+=14;
  data.data.set([...rgb.map(v=>v+noise),255],k*4)
 }
 ctx.putImageData(data,0,0);
 ctx.strokeStyle='#9fd6c222';ctx.lineWidth=1;
 for(let i=0;i<721;i+=60){ctx.beginPath();ctx.moveTo(0,i);ctx.lineTo(720,i);ctx.moveTo(i,0);ctx.lineTo(i,720);ctx.stroke()}
 echoCtx=$('echo').getContext('2d');echoAge=0;echoCtx.clearRect(0,0,452,214);prevEcho=0
}
function drawMap(c,x,y,w,h,span=CHART.span,center=CHART){
 if(!chart)return;
 c.save();c.beginPath();c.rect(x,y,w,h);c.clip();c.translate(x+w*.5,y+h*.5);
 c.drawImage(chart,(CHART.x-center.x-CHART.span/2)*w/span,(CHART.z-center.z-CHART.span/2)*h/span,CHART.span*w/span,CHART.span*h/span);
 function xy(o){return [(o.x-center.x)*w/span,(o.z-center.z)*h/span]}
 // Every landmark has its dot. Names are written where there is room for them, those already found first; closer up there is room for more.
 const taken=[],fits=(a,b,p,q)=>a>4-w/2&&b>4-h/2&&a+p<w/2-4&&b+q<h/2-4&&!taken.some(t=>a<t[0]+t[2]&&a+p>t[0]&&b<t[1]+t[3]&&b+q>t[1]),big=w>400;
 if(big)for(const l of landmarks){const [u,v]=xy(l);taken.push([u-7,v-7,14,14])}
 for(const l of [...landmarks].sort((a,b)=>game.discovered.includes(b.id)-game.discovered.includes(a.id)||(b===landmarks[0])-(a===landmarks[0]))){
  const [u,v]=xy(l),known=game.discovered.includes(l.id);c.fillStyle=known?'#9ef6cd':'#bcdad5';
  c.strokeStyle='#0c292e';c.lineWidth=2.6;c.beginPath();if(known&&l.id>=100){c.moveTo(u,v-8);c.lineTo(u+8,v);c.lineTo(u,v+8);c.lineTo(u-8,v);c.closePath()}else c.arc(u,v,6,0,TAU);c.fill();c.stroke();
  if(!big||abs(u)>w/2||abs(v)>h/2)continue;
  c.textAlign='left';c.font='600 17px barlow';const label=known||l===landmarks[1]||l===landmarks[2]?l.name:'?',L=c.measureText(label).width;
  const spot=[[u-L/2,v-29],[u-L/2,v+10],[u+12,v-10],[u-L-12,v-10],[u+9,v-28],[u-L-9,v-28],[u+9,v+9],[u-L-9,v+9]].find(([a,b])=>fits(a,b,L,20));if(!spot)continue;
  taken.push([spot[0],spot[1],L,20]);c.strokeText(label,spot[0],spot[1]+16);c.fillText(label,spot[0],spot[1]+16)
 }
 if(game.waypoint){
  let [u,v]=xy(game.waypoint);c.fillStyle='#ffc268';c.beginPath();c.moveTo(u,v-14);c.lineTo(u+10,v);c.lineTo(u,v+14);c.lineTo(u-10,v);c.fill()
 }
 let [u,v]=xy(player.pos);c.translate(u,v);c.rotate(look);
 c.fillStyle='white';c.strokeStyle='#092528';c.lineWidth=2;c.beginPath();c.moveTo(0,-13);c.lineTo(8,9);c.lineTo(0,5);c.lineTo(-8,9);c.closePath();c.fill();c.stroke();
 c.restore()
}
function temperature(){return round(regionData[region][3]+[1,5,-1,-7][game.season]+sin((game.hour-10)*PI/12)*2)}
// Everything the sonar can hear. A monster comes back as a row of very large returns.
function echoes(){return [...school,...(beast.state==='away'?[]:[2,9,16,23,30].map(i=>({i,pos:beast.shape[i],cm:260,legend:true}))),...(jaeger.state==='away'?[]:jaegerEchoes()),...(angler.state==='away'?[]:anglerEchoes()),...(whaleNear()?whaleEchoes():[])]}
function sonar(dt){
 if(!sonarOn&&echoAlert<=0)return;
 const p=player.pos;
 if((sonarClock-=dt)>0)return;sonarClock=.109;
 if(sonarMode&&advancedSonar())return sideScan(p);
 let c=echoCtx,depth=depthAt(p),range=max(10,Math.ceil((depth+3)/10)*10),h=214,w=452;
 let colors=[['#031923','#10434c','#4ccebf','#ffc270'],['#0d1221','#282651','#f57655','#ffdb94'],['#142822','#1b4226','#60be79','#caffa3']][prefs.palette];
 if(prevEcho!==range){
  prevEcho=range;echoAge=0;c.fillStyle=colors[0];c.fillRect(0,0,w,h)
 }
 let width=4;c.drawImage(c.canvas,-width,0);c.fillStyle=colors[0];c.fillRect(w-width,0,width,h);
 c.fillStyle=colors[1];
 let x=w-width;
 for(let j=0;j<12;j++)c.fillRect(x,j*h/11,width,1);
 let y=depth/range*h;
 c.fillRect(x,y,width,h-y);
 c.fillStyle=colors[2];c.fillRect(x,y,width,3);
 c.fillStyle=colors[3];c.fillRect(x,y+3,width,1+((echoAge*19)%5));
 const beam=(game.mods.includes(2)||[2,5,7,8,9].includes(boat.id)?26:13)*prefs.gain;
 for(let o of ruins)if(dist(o,p)<beam){c.fillStyle=colors[2];c.fillRect(x,max(0,-o.y*h/range),width,6)}
 let count=0;
 for(let f of echoes()){
  let d=dist(p,f.pos);
  if(d>beam||-f.pos.y>range)continue;
  const peak=clamp(-f.pos.y*h/range,8,202);
  c.strokeStyle=f.legend?'#fff':f.cm>85?colors[3]:colors[2];c.lineWidth=f.legend?4:f.cm>65?2:1.38;
  let v=6+min(15,f.cm*.052);
  if((echoAge+f.i*4)%11===0){
   c.beginPath();c.moveTo(w-2*v,peak+5);c.quadraticCurveTo(w-v,peak-6,w,peak+5);c.stroke();
   if(f.cm>80&&count===0)note(976,.18,.039,'sine',992)
  }count++
 }
 c.fillStyle=colors[0];c.fillRect(0,0,40,h);c.fillStyle='#b7eae8';c.font='16px monospace';
 for(let i=0;i<=4;i++)c.fillText((range*i/4).toFixed(range<11?1:0),3,15+i*48);
 echoAge++;
 $('echoTitle').innerHTML=`<b>${depth.toFixed(1)} m</b> ${count} RETURNS <span>${temperature()}°C</span>`;
 $('echoInfo').innerHTML=`X ${round(p.x)} &nbsp; Z ${round(p.z)} <span>GAIN ${prefs.gain.toFixed(1)}×</span>`
}
// Side scan: a waterfall of the bed to port and starboard, with structure casting acoustic shadows.
let sonarMode=0;
function advancedSonar(){return game.mods.includes(2)||[2,5,7,8,9].includes(boat.id)&&player.state!=='foot'||free()}
function sideScan(p){
 const c=echoCtx,W=452,H=214,reach=38*prefs.gain,dir=player.state==='foot'?look:boat.yaw,rx=cos(dir),rz=sin(dir),fx=sin(dir),fz=-cos(dir),depth=depthAt(p);
 const pal=[['#02141b','#1f8f8d','#ffe0a4'],['#12091c','#d0503f','#ffe3a0'],['#04130c','#3da45f','#dcffc9']][prefs.palette].map(col);
 if(prevEcho!==-1){prevEcho=-1;c.fillStyle='#02141b';c.fillRect(0,0,W,H)}
 c.drawImage(c.canvas,0,2);const im=c.createImageData(W,2),out=col(0);
 const near=ruins.map(o=>({u:(o.x-p.x)*rx+(o.z-p.z)*rz,v:(o.x-p.x)*fx+(o.z-p.z)*fz,r:o.name==='Vehicle'?2:o.name==='Submerged timber'?.7:3.4})).filter(o=>abs(o.v)<o.r&&abs(o.u)<reach+5);
 const fish=echoes().map(f=>({u:(f.pos.x-p.x)*rx+(f.pos.z-p.z)*rz,v:(f.pos.x-p.x)*fx+(f.pos.z-p.z)*fz,r:.25+f.cm*.004,f})).filter(o=>abs(o.v)<.9&&abs(o.u)<reach);let targets=0;
 for(let i=0;i<W;i++){
  const s=(i-W/2)/(W/2)*reach,g=Math.sign(s)||1,x=p.x+rx*s,z=p.z+rz*s,y=terrain(x,z),rise=terrain(x+rx*g*1.6,z+rz*g*1.6)-y;let v=y>0?.04:.13+.27*n2(x*1.3,z*1.3)+.13*n2(x*5,z*5)+clamp(rise*.2,-.14,.24);
  if(abs(s)<depth*.42)v=.035+.05*random();
  for(const o of near){const k=(s-o.u)*g;if(abs(k)<o.r*.55)v=.82+.18*random();else if(k>0&&k<o.r*2.4)v*=.16}
  for(const o of fish)if(abs(s-o.u)<o.r){v=.95;targets++}
  out.copy(pal[0]).lerp(pal[1],min(1,v*1.7));if(v>.58)out.lerp(pal[2],(v-.58)/.42);
  for(let k=0;k<2;k++){const q=(i+k*W)*4;im.data[q]=pow(out.r,.4545)*255;im.data[q+1]=pow(out.g,.4545)*255;im.data[q+2]=pow(out.b,.4545)*255;im.data[q+3]=255}
 }
 c.putImageData(im,0,0);
 $('echoTitle').innerHTML=`<b>${depth.toFixed(1)} m</b> SIDE SCAN <span>${round(reach)} m each side</span>`;
 $('echoInfo').innerHTML=`X ${round(p.x)} &nbsp; Z ${round(p.z)} <span>${near.length?'STRUCTURE':fish.length?fish.length+' RETURNS':'CLEAR'}</span>`
}
function kbd(code){return '<kbd>'+esc(actionLabel(code))+'</kbd>'}
function bar(n,s='#81ddcc'){return `<div class="track"><i style="width:${round(100*clamp(n,0,1))}%;background:${s}"></i></div>`}
// A bar with the part to aim for marked on it, and a tick where the drag starts to slip.
function gauge(n,a,b,s,slip=0){return `<div class="track aim"><i style="width:${round(100*clamp(n,0,1))}%;background:${s}"></i><b style="left:${round(a*100)}%;width:${round((b-a)*100)}%"></b>${slip?`<u style="left:${round(clamp(slip,0,1)*100)}%"></u>`:''}</div>`}
function html(id,str){let e=$(id);if(e._html!==str){e.innerHTML=str;e._html=str}}
let hudClock=0;
// The casting meter stands beside the aiming point. It fills as the rod goes back, with the best place to let go marked at the top and the distance beside it, and stays a moment after the throw.
function castGauge(){
 const e=$('cast'),c=fishery,live=c.state==='aiming',shown=live||c.state==='airborne'&&now-c.view.let<.75;e.hidden=!shown||!!panel||mode!=='playing'||under;if(e.hidden)return;
 const p=c.power,g=e.children,top=angling.sweetSpot(),good=p>=top;g[0].style.height=(1-top)*100+'%';g[1].style.height=p*100+'%';g[2].style.bottom=p*100+'%';g[3].style.bottom=p*100+'%';
 html('castRange',round(castReach)+'<small>m</small>'+(prefs.assist&&castSpot?'<em>'+castSpot+'</em>':''));e.classList.toggle('ready',good);e.classList.toggle('let',!live)
}
// ---- Everything on screen while the rod is out: what the water is like, what the lure is doing, how the fight stands.
const compassWord=a=>['N','NE','E','SE','S','SW','W','NW'][((round(a/(PI/4))%8)+8)%8];
function waterWords(){
 const w=angling.windNow(),v=hypot(w.x,w.z)*2.237,c=waterClarity(),t=barometer.trend;
 return `Wind ${round(v)} mph ${v>1?'to '+compassWord(atan2(w.x,-w.z)):''}  ·  ${c>.75?'Clear':c>.5?'Lightly stained':c>.3?'Stained':'Muddy'} water${t<-.4?'  ·  <em>Glass falling</em>':t>.8?'  ·  Glass rising':''}`
}
const cadenceName={steady:'Steady',twitch:'Twitch and pause',jig:'Lift and drop',bottom:'Along the bottom',dead:'Lying still'},heft=kg=>kg<1?'Something small':kg<6?'A good fish':kg<30?'A heavy fish':kg<150?'Something very heavy':'Something enormous';
// What the most interested fish objects to, in words a person can act on.
function coaching(){
 const a=angling.advice();if(!a)return 'LMB reel   ·   RMB twitch or lift   ·   Scroll for speed';const near=a.fish.state==='investigate'?'It is looking hard':'A fish is following';
 return near+'   ·   '+({clean:'Shake the weed off: tap RMB',memory:'They have seen enough of this lure here',speed:a.fast?'Slow down':'Speed up',cadence:'Try it '+{steady:'steady',twitch:'with twitches',jig:'lifted and dropped',bottom:'slow, along the bottom',dead:'left still'}[a.likes],lure:'Not its favourite lure',water:'It does not like this light or depth',nervous:'It is nervous'}[a.why]||'Keep doing that')
}
// The same, from the seat of the crane.
function craneHud(help){
 const c=fishery,A=angling,what=act(),key=kbd,net=netting(),small=t=>`<small>${t}</small>`,depth=max(0,-c.pos.y),bed=max(0,-terrain(c.pos.x,c.pos.z)),deep=depth.toFixed(1)+' of '+bed.toFixed(1)+' m deep',n=c.inside.length;let txt='',meter=small(net?'Ironside crane':'Ironside crane  ·  '+round(A.drag_setting*100)+'% drag')+`<h3>${net?'Basket':A.rig.lure.name}</h3>`;
 if(rigger.swap)txt=rigger.swap.to==='basket'?'Changing to the basket':'Changing to the heavy hook';
 else if(what==='idle'){txt='<kbd>LMB</kbd> '+(net?'Hold to swing it out, let go to lower   ':'Hold to swing back, let go to cast   ')+key('KeyQ')+(net?' Heavy hook':' Basket')+'  '+key('KeyE')+' Climb down';meter+=small(net?'Many small fish at once':'One big fish at a time')+small(waterWords())}
 else if(what==='aiming')txt=net?'Let go to lower it here   <kbd>RMB</kbd> Cancel':'Let go to cast  ·  In the gold for a perfect throw   <kbd>RMB</kbd> Cancel';
 else if(what==='airborne')txt=net?'Lowering':'Casting';
 else if(net&&what==='soaking'){
  meter+=small('Fish inside  '+n+' / '+A.rig.basket.room)+bar(n/A.rig.basket.room,'#ffc06a')+small('Bait left')+bar(c.bait,'#efba6f')+small(deep);
  txt=(c.full?'<kbd>RMB</kbd> A big one has pushed in   ·   Shut the lid':n>4?'<kbd>RMB</kbd> Shut the lid now':n?'<kbd>RMB</kbd> Shut the lid, or wait for more':'Waiting for fish   ·   Scroll to change the depth')+'   '+key('KeyV')+(under?' Surface':' Look inside')+'  '+key('KeyR')+' Bring it up'
 }else if(net&&what==='fighting'){
  const hot=c.line_tension>.88;meter+=small('Strain on the lid  '+round(100*c.line_tension)+'%')+gauge(c.line_tension,.35,.88,hot?'#ff7150':'#81ddcc')+small(n+' fish   ·   '+depth.toFixed(1)+' m to go')+small(`<span class="pips">${paces.map((_,i)=>`<i class="${i<=A.retrieve?'on':''}"></i>`).join('')}</span> Winch ${paces[A.retrieve].toLowerCase()}`);
  txt=hot?'Too fast   ·   Let go for a moment':'Hold LMB to winch up   ·   RMB steadies it   ·   Scroll for speed'
 }else if(net)txt=what==='biting'?'Shutting the lid':'';
 else if(what==='soaking'){meter+=small(c.line_out.toFixed(0)+' m out   ·   '+deep);const a=help&&A.advice();txt=(a?'Something big is following':'Let it lie on the bottom   ·   LMB winds it in')+'   '+key('KeyV')+(under?' Surface':' Follow bait')+'  '+key('KeyR')+' Retrieve'}
 else return null;
 return [txt,meter]
}
function anglerHud(help){
 if(manning()){const h=craneHud(help);if(h)return h}
 const c=fishery,f=c.target,what=act(),key=kbd,A=angling,small=t=>`<small>${t}</small>`,drag=round(A.drag_setting*100);let txt='',meter=small((manning()?A.rig.rod.name:rods[game.rod].name)+'  ·  '+drag+'% drag')+`<h3>${manning()?A.rig.lure.name:lures[game.lure].name}</h3>`;
 if(what==='idle'){txt='<kbd>LMB</kbd> Hold to draw back, let go to cast   '+key('KeyQ')+' Lure  '+key('Digit1')+' Stow';meter+=small(waterWords())}
 else if(what==='aiming')txt='Let go to cast  ·  In the gold for a perfect throw   <kbd>RMB</kbd> Cancel';
 else if(what==='airborne')txt='Casting';
 else if(what==='soaking'){
  meter+=small(c.line_out.toFixed(1)+' m out   ·   '+max(0,-c.pos.y).toFixed(1)+' of '+max(0,-terrain(c.pos.x,c.pos.z)).toFixed(1)+' m deep')+small(`<span class="pips">${paces.map((_,i)=>`<i class="${i<=A.retrieve?'on':''}"></i>`).join('')}</span> ${paces[A.retrieve]}   ·   ${cadenceName[c.cadence]}`);
  txt=(c.snag?'Snagged   ·   Let go of everything, then tap RMB to flick it free':c.fouled?'Weed on the lure   ·   Tap RMB to shake it off':help?coaching():'LMB reel   ·   RMB twitch or lift')+'   '+key('KeyV')+' '+(under?'Surface':'Follow lure')+'  '+key('KeyR')+' Retrieve';
  if(c.snag||c.line_tension>.1)meter+=gauge(c.line_tension,.45,.95,c.line_tension>.9?'#ff7150':'#81ddcc')
 }else if(what==='biting'){
  const b=c.bite,s=b?.stage;txt=c.state==='hookset'?'Hold it':s==='commit'?'<kbd>RMB</kbd> Set the hook':help&&b?.slow&&b.signalled?'Stop reeling   ·   Wait for the pull':s==='nibble'?'Nibbling   ·   Wait for the pull':s==='tap'?'A tap   ·   Wait':help?'It has found it   ·   Wait for the pull':'';
  if(s==='commit'&&c.state!=='hookset')meter+=bar(1-b.t/b.script[b.at].time,'#ffc06a')
 }else if(what==='brace')txt='Let go in the gold';
 else if(what==='fighting'&&isAngler(f))return deepAnglerHud();
 else if(what==='fighting'&&isJaeger(f))return jaegerHud(help);
 else if(what==='fighting'){
  if(under||c.line_out<6&&c.pos.y>-1.2||f.special)c.view.known=true;
  const m=c.move?.name,left=A.rig.reel.max_spool-c.line_out,limit=A.line_limit(),low=f.special?mythStrain.to*(tug.zone||1)*.9:clamp(.42*c.pull/limit,.15,.62),slip=A.drag_force()/limit,rounds=f.special?mythRounds.length:f.def.rounds?.length||0,gaining=c.gain>.0015&&c.fight_time>1.6&&c.fish_stamina<.995,hot=c.line_tension>.88;
  meter=small((c.view.known?manning()?A.rig.rod.name:rodName(game.rod):'Unknown fish')+'  ·  '+drag+'% drag')+`<h3>${c.view.known?f.def.name:heft(f.kg)}</h3>`+small('Line tension  '+round(100*c.line_tension)+'%')+gauge(c.line_tension,low,.88,hot?'#ff7150':c.line_tension<low?'#8fb7d6':'#81ddcc',f.special?0:slip);
  if(help)meter+=small('Fish stamina'+(rounds?'   ·   Round '+(c.round+1)+' / '+(rounds+1):'')+(gaining?'   ·   Recovering':''))+bar(c.fish_stamina,gaining?'#8fc6ff':'#efba6f');
  meter+=small(c.line_out.toFixed(0)+' m out'+(f.special?'':'   ·   '+(left<25?'<em>':'')+max(0,left).toFixed(0)+' m left on the reel'+(left<25?'</em>':'')))+(c.line_wear>.2?small('<em>Line frayed '+round(100*c.line_wear)+'%</em>'):'');
  txt=c.outgunned?'It is far too big for this rod':A.canLand()?'<kbd>RMB</kbd> or '+key('KeyF')+(craned(f)?' Lift it out with the crane':' Hold to brace, then heave it out'):
   !f.special&&(m==='breach'||c.jump>0)?'It is jumping   ·   Let go of both buttons':hot?'Ease off   ·   Let go, or scroll down for less drag':feel.slack>.2||m==='charge'?'It is running at you   ·   Reel fast  '+key('ShiftLeft'):
   left<18&&!f.special?'Running out of line   ·   Scroll up for more drag':c.buried>.6?'It has buried itself   ·   Steady pressure works it loose':gaining&&c.fight_time>4?'Pull harder   ·   It is getting its strength back':
   c.side&&!c.turning&&help?'Running '+(c.side>0?'left   ·   Lean right to turn it':'right   ·   Lean left to turn it'):m==='shake'?'Shaking its head   ·   Keep it steady':feel.payout>1?'Running   ·   Let it take line':manning()?'Hold LMB to winch   ·   RMB to raise the boom':'Hold LMB to reel   ·   RMB to lift the rod';
 }
 return [txt,meter]
}
function hud(dt){
 $('hud').hidden=mode!=='playing'||!!panel;
 heaveGauge();castGauge();if($('hud').hidden)return;
 const b=boat,driveMode=helm(),free=idle();
 const help=prefs.assist&&game.mode!=='Simulation';
 const d=heading(),key=kbd;
 $('scope').hidden=tool!==2;$('reticle').hidden=driveMode||under||photo;
 $('radar').hidden=!(sonarOn||echoAlert>0)&&!under||under&&!sonarOn;
 if((hudClock-=dt)>0)return;hudClock=.055;
 let txt='',meter='',target='',objective='';
 if(photo){
  txt='Click to photograph   ·   '+key('KeyP')+' Back';
 }else if(driveMode){
  meter=`<small>${b.name} &nbsp; · &nbsp; ${cameraNames[view]}</small><h2>${abs(b.speed*2.237).toFixed(1)}<span>MPH</span></h2>${bar(b.rpm/6400,'#e7b468')}<div class="between"><small>${round(b.rpm)} RPM</small><small>${depthAt(b.pos).toFixed(1)} m</small></div><div class="between"><small>${b.id===1?'Paddles':b.trolling?'Trolling':b.motor?'Running':'Engine off'}</small><small>${b.anchor?'Anchored':'Fuel '+round(game.fuel)+'%'}</small></div>${hullOf()<100?`<div class="between"><small>Hull</small><small>${round(hullOf())}%</small></div>`:''}${radioOn()?`<div class="between"><small>♪ ${esc(stereo.song||'Tuning')}</small><small>${dialNumber(prefs.station)}</small></div>`:''}`;
  if(b.stopping)txt='Slowing down';
  else if(b.id!==1&&!b.motor&&!b.trolling)txt=key('KeyX')+' Start engine';
  else if(help&&b.anchor&&b.motor&&abs(b.speed)<1.6)txt=key('KeyX')+' Cut engine for quieter fishing  '+key('KeyE')+' Stand';
  else if(b.anchor)txt=key('KeyG')+' Raise anchor  ·  '+key('KeyE')+' Leave helm';
  else if(abs(b.speed)<1.6)txt=key('KeyW')+' Ahead  '+key('KeyG')+' Anchor  '+key('KeyE')+' Stand';
  else if(help&&game.time<120)txt=key('KeyC')+' Camera  '+key('KeyF')+' Sonar  '+key('Space')+' Slow down'
 }else if(tool===1){
  [txt,meter]=anglerHud(help);
 }else if(onDeck()){
  txt=nearWheel()?key('KeyE')+' Take helm':shoreStep()?key('KeyE')+' Step ashore':key('KeyG')+(b.anchor?' Raise anchor':' Anchor');
  txt+='   '+key('Digit1')+' Fish'
 }else if(nearRelic())txt=key('KeyE')+' '+nearRelic().verb;
 else if(nearBoat())txt=key('KeyE')+' Board '+b.name+'   '+key('Digit1')+' Fish';
 else if(inLodge())txt=key('KeyE')+' Lodge';
 else if(pier(player.pos))txt=key('KeyE')+' Outfitters  '+key('Digit1')+' Fish';
 else if(dist(player.pos,landmarks[3])<26)txt=key('KeyE')+' Read journal';
 else if(help&&game.time<100)txt=key('Digit1')+' Fish  '+key('KeyM')+' Map  '+key('KeyI')+' Inventory';
 if(under&&act()!=='soaking')txt+='   '+key('KeyV')+' Surface';
 if(photo){meter='';$('radar').hidden=true}
 if(gunning()&&!photo)[txt,meter]=netHud(help);else if(atLauncher())txt=key('KeyE')+' Take the net launcher   '+key('Digit1')+' Fish';
 if(atCrane())txt=key('KeyE')+' Work the crane'+(tool===1?'':'   '+key('Digit1')+' Fish');
 if(!photo&&!under&&atStereo())txt=key('KeyE')+' Radio  '+key('KeyU')+(radioOn()?' Next station':' Turn on');
 html('hint',controlText(txt,true));html('activity',meter);html('weather',!photo&&driveMode?hourText(game.hour)+'  ·  '+forecasts[weather][0]:'');
 if(race){
  let a=race.points[race.index];target={x:a[0],z:a[1],name:'Gate '+(race.index+1)+' / '+race.points.length};
  objective=race.time<0?'Start in '+Math.ceil(-race.time):race.time.toFixed(1)+' s  /  '+race.limit+' s';
  if(race.id===2&&race.index===race.points.length-1)objective+='   ·   Stop between the buoys'
 }else if(angler.state==='float'&&!netBusy()&&!hooked())objective='The Angler is afloat   ·   '+floor(angler.left/60)+':'+String(floor(angler.left%60)).padStart(2,'0')+(boat.net?'':'   ·   Fetch the Beast Catcher');
 else if(angler.state==='chase')objective='It is '+max(1,round(angler.gap||0))+' m behind you';
 else if(['charge','push','under','tail'].includes(whale.state)&&hullOf()<100)objective='Hull '+round(hullOf())+'%   ·   Under attack';
 else if(foe().raid>0)objective='Hull '+round(hullOf())+'%   ·   Under attack';
 else if(tourney)objective='Player '+(tourney.index+1)+'  ·  '+Math.ceil(tourney.remaining)+' s    ·    '+game.count+' fish';
 else if(echoAlert>0)objective='Unknown return   ·   '+landmarks[2].name;
 else if(help&&free&&!photo&&!under){const s=salvage.find(s=>dist(s,player.pos)<46);if(s)objective='Salvage adrift   ·   '+round(dist(s,player.pos))+' m'}
 if(!target&&free&&!photo&&!under)target=game.waypoint||(help&&driveMode&&!game.count&&!game.discovered.includes(region*10+1)?landmarks[1]:null);
 if(!target&&['hunt','clash'].includes(jaeger.state)&&help&&!photo&&!under&&!hooked())target={x:prowl.at.x,z:prowl.at.z,name:jaeger.state==='hunt'?'Hunt':'Clash'};
 if(!target&&angler.state==='lure'&&help&&!photo&&!under&&!hooked())target={x:angler.home.x,z:angler.home.z,name:angler.n===1?'Uncharted island':'Blue light'};
 if(!target&&angler.state==='float'&&!photo&&!under&&!netBusy())target={x:angler.body.at.x,z:angler.body.at.z,name:'The Angler, afloat'};
 if(target&&!photo&&!under){
  let err=wrap(angle(player.pos,target)-look),m=dist(player.pos,target);
  let sx=clamp(err/(camera.fov*PI/360*camera.aspect),-.85,.85);
  $('destination').style.left=50+sx*47+'%';
  html('destination',esc(target.name)+'   '+round(m)+' m'+icon(abs(sx)>.798?sx<0?'left':'arrow':'pin'))
 }else html('destination','');
 html('objective',objective);
 html('compass',photo||under?'':`<span>${['N','NE','E','SE','S','SW','W','NW'][round(d/45)%8]}</span>${('00'+d).slice(-3)}°`)
}
