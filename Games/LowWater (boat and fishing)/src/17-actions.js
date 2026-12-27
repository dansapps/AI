let pendingImport=null,photoRequested=false;
function fileSave(data,name){
 let a=document.createElement('a');a.download=name;a.href=data;document.body.append(a);a.click();a.remove()
}
function photograph(){
 let picture=document.createElement('canvas');picture.width=min(920,canvas.width);picture.height=round(picture.width*canvas.height/canvas.width);
 picture.getContext('2d').drawImage(canvas,0,0,picture.width,picture.height);
 const src=picture.toDataURL('image/jpeg',.78);
 game.photos.unshift(src);game.photos=game.photos.slice(0,10);
 save();sfx('switch');notify('Photograph saved   ·   Collection / Photo album')
}
function action(cmd){
 const [a,b,c]=cmd.split(':'),i=+b;
 initSound();sfx('switch');
 const paid=['buy','paint','recommend','set','return','race','versus','boats','lures','tool'];
 if(paid.includes(a)&&!idle())return notify('Retrieve your line before changing activities');if(paid.includes(a)&&netBusy())return notify('Bring in what is in the net first');
 switch(a){
 case 'back':closePanel();break;
 case 'resume':resume();break;
 case 'save':save(true);break;
 case 'home':if(slot){save();mainMenu()}else{saveAction='home';show('confirm')}break;
 case 'menu':mainMenu();break;
 case 'continue':case 'load':{
  let n=i||latest()?.[0],s=readSlot(n);if(s)begin(s.mode,n,s);else notify('Save unavailable');break
 }
 case 'play':{
  pendingRun=b;
  let n=[1,2,3].find(i=>!saved.get('slot'+i,null));
  if(n)begin(b,n);else show('selectSlot');break
 }
 case 'slot':manualSlot=i;saveAction='slot';if(saved.get('slot'+i,null))show('confirm');else begin(pendingRun,i);break;
 case 'delete':manualSlot=i;saveAction='delete';show('confirm');break;
 case 'yes':
  if(saveAction==='slot')begin(pendingRun,manualSlot);
  else if(saveAction==='home')mainMenu();
  else{
   if(!FIXED_SEED){
    if(saveAction==='delete')saved.remove('slot'+manualSlot);
    else if(!saved.set('slot'+manualSlot,pendingImport))return notify('Insufficient storage')
   }
   if(slot===manualSlot)slot=0;stack=[];show('slots',false);titleMenu()
  }break;
 case 'export':fileSave('data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(readSlot(i))),'Lowwater-slot-'+i+'.json');break;
 case 'import':manualSlot=i;$('file').value='';$('file').click();break;
 case 'free':begin('Free Exploration',0);break;
 case 'race':if(mode==='title')begin('Boat Challenges',0);startRace(i);break;
 case 'abort':stopRace();resume();break;
 case 'versus':{
  let val=k=>+$('panel').querySelector('[data-setting="'+k+'"]').value;
  if(slot)save();startCompetition(val('event'),val('players')+2,[120,240,480][val('duration')]);break
 }
 case 'turnNext':tourney.index++;nextTurn();break;
 case 'tool':equip(i);resume();break;
 case 'lures':storeTab='lure';show('inventory');break;
 case 'boats':storeTab='craft';show('inventory');break;
 case 'store':storeTab=b;show(panel);break;
 case 'buy':purchase(b,+c);break;
 case 'recommend':game.lure=recommendation();save();resume();break;
 case 'paint':game.paint=+$('panel').querySelector('[data-setting=paint]').value;game.boatName=$('boatName').value.toUpperCase().replace(/[^A-Z0-9 .'-]/g,'').slice(0,14)||'LOWWATER';returnMarina();show(panel);break;
 case 'fuel':game.fuel=100;save();show(panel);break;
 case 'mend':mendHull();break;
 case 'addSet':game.loadouts.unshift(Object.fromEntries(Object.keys(gear).map(k=>[k,game[k]])));game.loadouts=game.loadouts.slice(0,8);save();show(panel);break;
 case 'removeSet':game.loadouts.splice(i,1);save();show(panel);break;
 case 'set':for(let k of Object.keys(gear))game[k]=game.loadouts[i][k];save();resume();break;
 case 'album':tab='photos';show('collection');break;
 case 'tab':tab=b;show(panel);break;
 case 'page':journalTab=b;show('journal');$('panel').querySelector('.content').scrollTop=0;break;
 case 'waters':placeBook.view=i;journalTab='places';show('journal');$('panel').querySelector('.content').scrollTop=0;break;
 case 'tank':{
  let t=game.tank;if(t.includes(i))t.splice(t.indexOf(i),1);else{t.unshift(i);t.length=min(6,t.length)}
  refreshTank();save();show(panel);break
 }
 case 'picture':fileSave((mode==='title'?latest()?.[1]||game:game).photos[i],'Lowwater-'+i+'.jpg');break;
 case 'marker':{const l=landmarks[i];mark(l.x,l.z,l.name);resume();break}
 case 'clearMark':game.waypoint=null;save();show(panel);break;
 case 'return':returnMarina();resume();break;
 case 'hour':game.hour=+b;save();show(panel);break;
 case 'release':release(false);break;
 case 'keep':release(true);break;
 case 'photo':photoRequested=true;break;
 case 'radioSkip':skipSong();break;
 case 'songs':$('songs').value='';$('songs').click();break;
 case 'songsClear':clearSongs();break;
 case 'bind':bind=b;show(panel);break;
 case 'resetKeys':prefs.bindings={};bind='';settingsSave();show(panel);break;
 case 'radio':if(b!==undefined)tuneRadio(i);show('radio');break;
 default:if(a==='collection')tab='fish';show(a)
 }
}
$('file').onchange=async e=>{
 try{
  const file=e.target.files[0];if(!file)return;
  if(file.size>4900000)throw new Error();
  pendingImport=validate(JSON.parse(await file.text()));
  if(!pendingImport)throw new Error();
  saveAction='import';show('confirm')
 }catch{notify('Invalid or unsupported LOWWATER save')}
};
$('songs').onchange=e=>addSongs(e.target.files);
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-do]');
 if(b){action(b.dataset.do);return}
 if(e.target.id==='map'){
  const q=chartPoint(e);mark(q.x,q.z);show('map')
 }
});
document.addEventListener('input',e=>{
 let o=e.target,k=o.dataset.setting;if(!k)return;
 let v=o.type==='checkbox'?o.checked:+o.value;
 if($( 'value-'+k))$('value-'+k).textContent=k==='hour'?hourText(v):v;
 if(['players','event','duration','paint'].includes(k))return;
 if(k==='filterRegion'){filterRegion=v-1;show(panel);return}
 if(['hour','weather','season','autoWeather'].includes(k)){
  game[k]=v;if(k==='weather'){setWeather(v);game.autoWeather=false;show(panel)}
  if(k==='hour')$('value-hour').textContent=hourText(v);
  save();return
 }
 prefs[k]=v;
 if(k==='preset'){
  applyPreset(v);show(panel)
 }
 if(heavySettings.includes(k))prefs.tuned=true;
 if(k==='texture'||k==='preset')setAnisotropy();
 settingsSave();if(heavySettings.includes(k)||['aa','ao','blur','bloom','smooth'].includes(k))resized()
});
const heavySettings=['preset','scale','shadows','water','reflections','vegetation','distance'];
function applyPreset(v){
 prefs.preset=v;for(const name of ['shadows','water','reflections','vegetation','texture','distance'])prefs[name]=v;
 prefs.scale=[.74,.86,1,1][v];prefs.aa=true;prefs.ao=v>=2;prefs.bloom=v>=1
}
// First run only: if the picture is not smooth, step the graphics preset down until it is. A choice in Settings ends this.
const tuning={skip:100,times:[],before:0,start:-1};
function tuneGraphics(ms){
 const q=tuning;if(prefs.tuned||FIXED_SEED||prefs.limit||panel||passing||curtain||document.hidden||ms>400)return;
 if(q.skip>0){q.skip--;return}
 if(q.times.push(ms)<90)return;
 const middle=q.times.sort((a,b)=>a-b)[45],was=prefs.preset;q.times=[];q.skip=45;if(q.start<0)q.start=was;
 let done=middle<=24||was===0;
 // No gain from the last step means the graphics card is not what is holding it back.
 if(q.before&&middle>q.before*.93){applyPreset(was+1);done=true}
 else if(!done){q.before=middle;applyPreset(was-1)}
 if(done){prefs.tuned=true;if(prefs.preset<q.start)newsQueue.push(['Graphics set to '+['Low','Medium','High'][prefs.preset]+' for a smooth picture   ·   Change it in Settings',5])}
 setAnisotropy();settingsSave();resized()
}
function setAnisotropy(){
 let n=[1,2,4,8][prefs.texture];
 for(let b of groves){let t=b.o.material.map;if(t&&!t.isRenderTargetTexture&&t.anisotropy!==n){t.anisotropy=n;t.needsUpdate=true}}
 oak.anisotropy=n;oak.needsUpdate=true
}
const bindings={
 KeyW:'Forward / throttle',KeyS:'Back / brake / reverse',KeyA:'Left',KeyD:'Right',ShiftLeft:'Sprint / reel fast',ControlLeft:'Crouch',Space:'Jump / idle throttle',KeyE:'Interact / board / helm',Tab:'Equipment wheel',
 KeyI:'Outfitters & inventory',KeyM:'World map',KeyJ:'Journal',KeyP:'Photo mode',F1:'Help',F3:'Performance overlay',F4:'Fishing telemetry',Escape:'Pause / back',
 KeyN:'Sonar view',KeyC:'Boat camera',KeyX:'Engine',KeyG:'Anchor',KeyL:'Navigation & spot lights',KeyH:'Horn',KeyF:'Sonar / heave fish',KeyB:'Trolling motor',KeyR:'Mark GPS / retrieve cast',
 Digit1:'Rod',Digit2:'Binoculars',Digit3:'Handheld sonar',Digit4:'Camera',KeyQ:'Select lure',KeyV:'Underwater view',KeyK:'Mute sound',KeyU:'Boat radio',KeyT:'Step ashore',KeyO:'Collection',
 Mouse0:'Draw back / cast / reel / shutter',Mouse2:'Twitch or lift the lure / set hook / rod pressure / brace',WheelUp:'Faster retrieve / more drag',WheelDown:'Slower retrieve / less drag'
};
const phys=k=>prefs.bindings[k]||k;
const keyLabel=k=>phys(k).replace('Digit','').replace(/^Key/,'').replace('Left','').replace('Mouse0','LMB').replace('Mouse2','RMB').replace('Control','Ctrl');
let usingPad=false;
const padLabels={Mouse0:'RT',Mouse2:'LT',KeyF:'D-pad ↑',KeyE:'A',KeyX:'X',KeyG:'D-pad ↓',KeyV:'Y',Digit1:'X',KeyQ:'D-pad ←',KeyP:'D-pad →',ShiftLeft:'LS',KeyC:'Y',KeyM:'Back',KeyW:'RT'};
function actionLabel(code){return usingPad&&padLabels[code]||keyLabel(code)}
function controlText(text,html=false){
 return text.replace(/\b(?:LMB|RMB)\b/g,button=>{
  const label=actionLabel(button==='LMB'?'Mouse0':'Mouse2');
  return html?esc(label):label
 })
}
const resolveCode=k=>Object.keys(bindings).find(a=>phys(a)===k)||({ArrowUp:'KeyW',ArrowLeft:'KeyA',ArrowRight:'KeyD',ArrowDown:'KeyS',ShiftRight:'ShiftLeft',ControlRight:'ControlLeft'})[k];
function rebind(code){
 if(code!=='Escape'){
  let clash=resolveCode(code);
  if(clash&&clash!==bind)prefs.bindings[clash]=phys(bind);
  prefs.bindings[bind]=code;settingsSave()
 }
 bind='';show('controls')
}
let lockTime=0,wasLocked=false,fallback=false;
function lock(){
 if(document.pointerLockElement||panel||mode!=='playing')return;
 try{canvas.requestPointerLock()?.catch(()=>{fallback=true})}catch{fallback=true}
}
document.addEventListener('pointerlockchange',()=>{
 const have=document.pointerLockElement===canvas;
 // Capture is granted late. If a menu opened in the meantime, give the pointer straight back.
 if(have&&(panel||mode!=='playing')){wasLocked=false;document.exitPointerLock();return}
 if(wasLocked&&!have&&!panel&&mode==='playing'){
  lockTime=performance.now();show('pause')
 }
 wasLocked=have;if(have)fallback=false
});
function press(code,source=keys){
 if(code==='F3'){showStats=!showStats;$('stats').hidden=!showStats;return}
 if(code==='F4'){showTele=!showTele;$('tele').hidden=!showTele;return}
 if(code==='KeyK'){
  if(prefs.volume){volumeBackup=prefs.volume;prefs.volume=0}else prefs.volume=volumeBackup;
  settingsSave();notify(prefs.volume?'Audio on':'Muted');return
 }
 if(panel){
  if(code==='Escape'&&performance.now()-lockTime>210||panel==='wheel'&&code==='Tab'||panel==='map'&&code==='KeyM'||panel==='inventory'&&['KeyI','KeyQ'].includes(code)||panel==='controls'&&code==='F1'||panel==='journal'&&code==='KeyJ'||panel==='collection'&&code==='KeyO')closePanel();
  else if(panel==='radio'&&code==='KeyU'){nextStation();show('radio')}
  else if(panel==='radio'&&code==='KeyE')closePanel();
  else if(panel==='wheel'&&code.startsWith('Digit'))action('tool:'+code.slice(5));
  else if(panel==='catch'&&code==='KeyF')release(false);
  else if(panel==='catch'&&code==='KeyP')photoRequested=true;
  else if(panel==='pause'&&code==='KeyQ'&&history.length>1){save();history.back()}
  return
 }
 if(mode==='title'){
  let links=Array.from($('links').querySelectorAll('button'));
  if(code==='KeyW'||code==='KeyS'){clickChoice=(clickChoice+(code==='KeyW'?-1:1)+links.length)%links.length;links[clickChoice].focus()}
  if(code==='Space'||code==='Enter')links[clickChoice].click();
  if(code==='F1')show('controls');
  if(code==='Escape'&&history.length>1)history.back();
  return
 }
 let c=fishery,b=boat;
 source.add(code);
 if(code==='Escape'){if(photo){if(tool===4)tool=0;photo=false}else show('pause');return}
 if(code==='F1')return show('controls');
 if(code==='KeyI')return show('inventory');
 if(code==='KeyM')return show('map');
 if(code==='KeyJ')return show('journal');
 if(code==='KeyO')return show('collection');
 if(code==='KeyU')return nextStation();
 if(code==='KeyE')return interact();
 if(code==='KeyP'){if(helm()||!idle()||manning()||gunning())photo=!photo;else equip(4);return}
 if(code==='KeyF'){
  if(hooked())angling.canLand()?fishingInput(2,true):!c.stage&&notify('Bring the fish in close and tire it out');
  else if(idle())sonarOn=!sonarOn;
  return
 }
 if(code==='KeyN'){if(!advancedSonar())return notify('Side scan needs a wide-beam sonar');sonarMode=1-sonarMode;prevEcho=0;sfx('switch');return}
 if(code==='KeyG'&&player.state!=='foot'){
  b.anchor=!b.anchor;sfx('anchor');notify(b.anchor?'Anchor down':'Anchor raised');return
 }
 if(code==='KeyR'){
  if(idle())mark(player.pos.x,player.pos.z);
  else if(!hooked())clearLine('Line retrieved');
  return
 }
 if(helm()){
  switch(code){
  case 'KeyC':view=(view+1)%5;orbit=-.64;orbitPitch=.32;pitch=-.17;look=b.yaw;camSnap=true;break;
  case 'KeyX':toggleMotor();break;
  case 'KeyB':b.motor=false;b.trolling=!b.trolling;if(b.trolling)b.anchor=false;sfx('switch');break;
  case 'KeyL':b.lights=!b.lights;sfx('switch');break;
  case 'KeyH':alarmBirds(boat.pos,95);sfx('horn');break;
  case 'KeyW':if(b.id===1)b.anchor=false;break
  }return
 }
 if(manning()&&code!=='KeyV'){if(code==='KeyQ')swapRig();return}if(gunning())return;
 if(code==='Space'&&!onDeck()&&player.jump===0)player.vy=4.24;
 if(code==='KeyT'&&onDeck()&&idle()){let q=shoreStep();if(q)disembark(q);else notify('Approach a dock or beach first')}
 if(code==='KeyV'&&['soaking','biting','fighting'].includes(act())){under=!under;camSnap=!under;return}
 if(idle()){
  if(code.startsWith('Digit'))equip(+code.slice(5));
  if(code==='KeyQ')action('lures');
  if(code==='Tab')show('wheel')
 }
}
// Keep physical controls separate so a lost pad cannot leave the throttle open
// or release a key the player still holds on the keyboard.
function dispatch(code,down,source=keys){
 if(!code)return;
 if(down)usingPad=source===padHeld;
 if(down&&photo&&code==='Mouse0'){photoRequested=true;return}
 const owned=down||source.delete(code);
 if(code==='Mouse0'||code==='Mouse2'||code==='KeyF'){
  if(!owned)return;
  if(down)source.add(code);
  if((source===keys?padHeld:keys).has(code))return
 }
 if(!down&&code==='KeyF'&&act()==='brace')fishingInput(2,false);
 if(code==='Mouse0'||code==='Mouse2'){
  if(!panel&&mode==='playing')fishingInput(code==='Mouse0'?0:2,down)
 }else if(code.startsWith('Wheel')){
  if(down&&mode==='playing'&&!panel)turnWheel(code==='WheelUp'?1:-1)
 }else if(down)press(code,source)
}
addEventListener('keydown',e=>{
 if(e.target.tagName==='INPUT'&&e.target.type==='text'&&e.code!=='Escape')return;
 if(e.metaKey||e.altKey)return;
 if(bind){e.preventDefault();if(!e.repeat)rebind(e.code);return}
 if(e.code==='Enter'&&panel)return;
 let code=resolveCode(e.code)||((e.code==='Enter'||e.code==='Escape')?e.code:null);
 if(!code)return;
 if(mode==='title'&&e.code==='Tab')return;
 e.preventDefault();if(e.repeat)return;
 initSound();dispatch(code,true)
});
addEventListener('keyup',e=>dispatch(resolveCode(e.code),false));
addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('mousedown',e=>{
 if(bind){e.preventDefault();rebind('Mouse'+e.button);return}
 if(panel||mode!=='playing'||e.target!==canvas)return;
 if(!document.pointerLockElement)lock();
 dispatch(resolveCode('Mouse'+e.button),true)
});
addEventListener('mouseup',e=>dispatch(resolveCode('Mouse'+e.button),false));
addEventListener('mousemove',e=>{
 if(panel==='catch'&&e.buttons===1){catchAngle+=e.movementX*.013;return}
 if(panel||mode!=='playing'||(!document.pointerLockElement&&!fallback&&!e.buttons))return;
 lastLook=now;
 let k=.00224*prefs.sensitivity*(tool===2?.31:1);
 if(helm()&&view===3){orbit+=e.movementX*k;orbitPitch=clamp(orbitPitch+e.movementY*k,.14,1.45)}
 else{look+=e.movementX*k;pitch=clamp(pitch-e.movementY*k,-1.37,1.36)}
});
addEventListener('wheel',e=>{
 let code=e.deltaY>0?'WheelDown':'WheelUp';
 if(bind)return rebind(code);
 if(e.target.id==='map'){e.preventDefault();return zoomMap(e)}
 if(!panel){let k=resolveCode(code);dispatch(k,true);dispatch(k,false)}
},{passive:false});
addEventListener('blur',()=>{clearInputs();if(!panel&&mode==='playing')show('pause')});
addEventListener('pagehide',()=>save());
addEventListener('resize',resized);
