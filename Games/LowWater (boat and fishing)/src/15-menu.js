const icons={
 play:'M6 4 20 12 6 20Z',arrow:'M3 12h17m-7-7 7 7-7 7',left:'M21 12H4m7-7-7 7 7 7',plus:'M4 12h16M12 4v16',close:'M5 5l14 14M5 19 19 5',
 fish:'M4 12Q12 1 22 12 12 23 4 12L1.5 8v8zM15 7.3q-4 4.7 0 9.4M17.5 11.6v.6M8 9l1-4 5 2',
 flag:'M5 22V4q4-4 8-1t8 0v10q-4 3-8 0t-8 1M5 7q3-2 5-1v5M15 4v5l5-1',
 compass:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M17 7l-3.5 6.5L7 17l3.5-6.5z',
 settings:'m9 4 1-2h4l1 2 2 1 2-.4 2 3.4-1.6 2v3.7l1.6 2.1-2 3.6-2.4-.6-2 1.1-.6 2h-4l-.9-2.2L7 18.6l-2.2.6L2.6 16l1.5-2v-4L2.6 8 5 4.6 7 5zM15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 0 1 6.8 0',
 controls:'M2 5h20v14H2zM5 9h.2m3.4 0h.2m3.4 0h.2m3 0h.2m3 0h.2M5 12h.2m3.4 0h.2m3.4 0h.2m3 0h.2m3 0h.2M8 15.5h8',
 sun:'M2 17h20M6 21h12M6 17a6 6 0 1 1 12 0M12 3v4M3 7l2.4 2.4M21 7l-2.4 2.4M1 13h2m18 0h2',
 pin:'M19.5 10Q19.5 15 12 22 4.5 15 4.5 10A7.5 7.5 0 0 1 19.5 10M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 book:'M12 21V5Q7 2 2 4v15q5-2 10 2 5-4 10-2V4q-6-2-10 1',
 bag:'M3 7h18v14H3zM8 7V3h8v4M3 13h18M12 11v4',
 camera:'M2 7h5l2-3h6l2 3h5v13H2zM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 water:'M2 8q2-3 5 0t5 0 5 0 5 0M2 14q2-3 5 0t5 0 5 0 5 0M2 20q2-3 5 0t5 0 5 0 5 0',
 sound:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14',
 mute:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m-6 0 6-6',
 save:'M3 3h14l4 4v14H3zM7 3v7h10V3M8 21v-7h8v7',
 rod:'M3 21 18 3l2 12m-3-1q0 5 3 1M6 14a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 1 1 0-4.8',
 radio:'M3 8h18v12H3zM7 8l10-5M10 14a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M14 12h4M14 16h4',
 sonar:'M9 12a3 3 0 1 1 6 0 3 3 0 0 1-6 0M7 7q-5 5 0 10m10-10q5 5 0 10M4 4q-7 8 0 16M20 4q7 8 0 16'
};
const icon=k=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[k]||icons.arrow}"/></svg>`;
const esc=s=>String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const btn=(cmd,title,kind='',attrs='')=>`<button type="button" class="${kind}" data-do="${cmd}" ${attrs}>${title}</button>`;
const menuBtn=(name,label,i,active=false)=>btn(name,icon(i)+label+(active?icon('arrow'):''),active?'primary':'');
const rarity=t=>`<b class="tier${t}">${rarities[t]}</b>`;
const row=(text,detail='',end='')=>`<div class="row"><div><b>${text}</b>${detail?'<small>'+detail+'</small>':''}</div>${end}</div>`;
const heading3=t=>`<h3 class="section">${t}</h3>`;
const credit=()=>free()?'Unrestricted':'$'+floor(game.money).toLocaleString()+'   /   Level '+level();
let stack=[],storeTab='lure',tab='fish',filterRegion=-1,saveAction='',bind='',clickChoice=0,volumeBackup=.55;
function notify(t,s=2.9){$('toast').textContent=controlText(t);toastTimer=s}
function titleMenu(){
 let recent=latest();
 $('title').classList.toggle('show',mode==='title');
 $('links').innerHTML=(recent?menuBtn('continue','Continue','play',true):'')+menuBtn('new','New Career',recent?'plus':'play',!recent)+
 menuBtn('free','Free Exploration','compass')+menuBtn('races','Boat Challenges','flag')+menuBtn('collection','Fish Collection','fish')+
 '<hr>'+menuBtn('settings','Settings','settings')+menuBtn('controls','Controls','controls');
 $('location').innerHTML=icon('pin')+`<div><h3>Blackpine Reservoir</h3><small>${regionData[0][6]}</small></div>`;
 $('conditions').innerHTML=icon('sun')+`<span>${hourText(game.hour)}</span> ${temperature()}°C`
}
function show(name,remember=true){
 if(name!==panel&&remember&&panel)stack.push(panel);
 if(name!==panel)bind='';
 if(!panel)notify('',0);document.body.classList.add('paneled');
 let prev=panel,scroll=$('panel').querySelector('.content')?.scrollTop||0;
 panel=name;clearInputs();if(fishery.state==='aiming')clearLine();letGo();
 if(document.pointerLockElement)document.exitPointerLock();
 $('panel').hidden=false;$('hud').hidden=true;$('panel').className='screen '+name;
 if(name==='journal'&&mode==='playing'&&!region&&game.discovered.includes(3))learnClue(2);
 let body=panelBody(name);
 $('panel').innerHTML=body;
 if(prev===name&&$('panel').querySelector('.content'))$('panel').querySelector('.content').scrollTop=scroll;
 if($('map')){if(prev!=='map')Object.assign(chartView,{span:CHART.span,x:CHART.x,z:CHART.z});paintMap()}
}
function closePanel(){
 if(panel==='catch')return release(false);
 if(panel==='turn')return;
 if(stack.length)return show(stack.pop(),false);
 resume()
}
function resume(){
 stack=[];panel='';bind='';document.body.classList.remove('paneled');$('panel').hidden=true;$('panel').innerHTML='';
 if(mode==='playing')lock();else titleMenu()
}
function boxPanel(title,content,narrow=false,tag='LOWWATER',close=true){
 return `<section class="window ${narrow?'narrow':''}"><header><div><div class="eyebrow">${tag}</div><h2>${title}</h2></div>${close?btn('back',icon('close'),'','aria-label="Close"'):''}</header><div class="content">${content}</div></section>`
}
const tabs=(values,which,cmd='tab')=>'<div class="tabs">'+Object.entries(values).map(([k,v])=>btn(cmd+':'+k,v,which===k?'chosen':'')).join('')+'</div>';
const field=(k,name,options,value=prefs[k])=>row(name,'',`<select data-setting="${k}" aria-label="${name}">${options.map((v,i)=>`<option value="${i}" ${i===value?'selected':''}>${v}</option>`).join('')}</select>`);
const slider=(k,name,a,b,s,value=prefs[k])=>row(name,`<span id="value-${k}">${value}</span>`,`<input aria-label="${name}" data-setting="${k}" type="range" min="${a}" max="${b}" step="${s}" value="${value}">`);
const check=(k,name,value=prefs[k])=>row(name,'',`<input aria-label="${name}" type="checkbox" data-setting="${k}" ${value?'checked':''}>`);
function panelBody(name){
 switch(name){
 case 'pause':return boxPanel('Paused',`<div class="stack">${
  menuBtn('resume','Resume','play',true)+menuBtn('inventory','Equipment & boats','bag')+menuBtn('map','World map','compass')+menuBtn('journal','Field journal','book')+
  menuBtn('collection','Fish collection','fish')+menuBtn('races','Boat challenges','flag')+menuBtn('radio','Boat radio','radio')+menuBtn('settings','Settings','settings')+menuBtn('controls','Controls','controls')+
  (slot?menuBtn('save','Save game','save'):'')+menuBtn('home','Main menu','left')}</div>`,true,game.mode+'   /   '+credit());
 case 'new':return boxPanel('New career',`<p class="blurb">Choose your fishing style. All careers start at Blackpine Marina.</p><div class="stack">${['Career','Arcade','Simulation','Legend Hunter'].map((s,i)=>btn('play:'+s,`<div style="text-align:left">${s}<small>${['Balanced fights and guided controls','Quicker bites, easier fights, higher rewards','Tighter hook timing and fewer assists','Track the six named legends, one in each region'][i]}</small></div>`+icon('arrow'))).join('')}</div><div class="actions">${btn('slots','Manage saves')+btn('competition','Local competition')}</div>`,true);
 case 'slots':case 'selectSlot':return boxPanel(name==='slots'?'Save slots':'Choose a slot',`<div class="stack">${[1,2,3].map(i=>{
  let g=readSlot(i),bad=!g&&!FIXED_SEED&&saved.get('slot'+i,null);
  return `<div class="cell" style="width:100%"><h3>${i} &nbsp; ${g?g.mode:bad?'Unreadable':'Empty slot'}</h3><small>${g?regionData[g.region][0]+'  ·  '+g.count+' fish  ·  '+new Date(g.date).toLocaleString():'Local save'}</small><div class="actions">${name==='selectSlot'?btn('slot:'+i,g||bad?'Replace':'Start','primary'):(g?btn('load:'+i,'Load','primary')+btn('export:'+i,'Export'):'')+btn('import:'+i,'Import')+(g||bad?btn('delete:'+i,'Delete'):'')}</div></div>`
 }).join('')}</div>`,true);
 case 'confirm':return boxPanel('Confirm change',`<p>${saveAction==='home'?'End this unsaved session and return to the main menu?':(saveAction==='delete'?'Delete':'Replace')+' the progress in slot '+manualSlot+'? This cannot be undone.'}</p><div class="actions">${btn('back','Cancel')+btn('yes','Confirm','primary')}</div>`,true);
 case 'settings':{
  const presets=['Low','Medium','High','Ultra'];
  return boxPanel('Settings',heading3('Play')+slider('sensitivity','Look sensitivity',.15,3,.05)+slider('fov','Field of view',50,100,1)+check('bob','Head movement')+check('assist','Driving & fishing assists')+
   slider('rate','Time progression',0,10,.25)+
   heading3('Sound')+slider('volume','Master volume',0,1,.05)+
   slider('engineVolume','Engines',0,1,.05)+slider('environmentVolume','Water, weather & wildlife',0,1,.05)+
   slider('fishingVolume','Fishing & reel cues',0,1,.05)+slider('radio','Boat radio',0,1,.05)+slider('music','Ambient score',0,.7,.02)+
   heading3('Rendering')+field('preset','Graphics preset',presets)+slider('scale','Resolution scale',.5,1.5,.05)+field('shadows','Shadows',['Off','Medium','High','Ultra'])+field('water','Water mesh',presets)+field('reflections','Reflections',presets)+field('vegetation','Vegetation',presets)+field('texture','Texture filtering',presets)+field('distance','Draw distance',presets)+check('aa','FXAA')+check('ao','Ambient occlusion')+check('bloom','Bloom')+check('blur','Motion blur')+check('smooth','Keep it smooth by itself')+field('limit','Frame rate limit',['Display','30 fps','60 fps','90 fps','120 fps','144 fps'])+
   heading3('Sonar')+slider('gain','Sensitivity',.4,2,.1)+field('palette','Palette',['Lagoon','Lava','Phosphor'])+`<div class="actions">${btn('slots','Save slots')+btn('back','Done','primary')}</div>`,true)
 }
 case 'controls':return boxPanel('Controls',`<p class="blurb">${bind?'Press a new key for '+esc(bindings[bind])+'. Escape cancels.':'Select a key to change it. Mouse movement looks around. Hold the left button to draw the rod back and let go to cast; the meter shows how far, and letting go in the gold is a perfect cast. Then hold it to reel, tap the right button to twitch the lure or hold it to lift the rod, and scroll to change speed. Fish tap and nibble first: wait until the line pulls away, then right-click. In the fight, let it run when it wants to, reel when it rests, and let go of both buttons when it jumps. Scroll to adjust the drag. When it is tired and alongside, hold the right button and let go in the gold to heave it out.'}</p>${
 Object.entries(bindings).map(([code,label])=>row(label,'',btn('bind:'+code,bind===code?'Press key…':esc(keyLabel(code))))).join('')}<div class="actions">${btn('resetKeys','Restore keys')+btn('back','Done','primary')}</div>`,true);
 case 'inventory':return inventory();
 case 'radio':return radioPanel();
 case 'collection':return collection();
 case 'map':return worldMap();
 case 'journal':return journal();
 case 'lodge':return lodgeMenu();
 case 'note':return notePanel();
 case 'races':return boxPanel('Boat challenges',`<p class="blurb">Run the course through the paired amber buoys. The timer starts after three seconds. Each attempt returns you to the marina.</p>${tracks.map(([name,a,t],i)=>row(name,a.length+' gates   ·   Target '+t+' s  ·  '+(game.races[i]?'Best '+Number(game.races[i]).toFixed(2)+' s':'No time'),btn('race:'+i,'Race','primary'))).join('')}<div class="actions">${btn('competition','Local competition')+(race?btn('abort','End race'):'')}</div>`,true);
 case 'competition':return boxPanel('Local competition',`<p class="blurb">Take turns at Blackpine with the same starting fish and conditions. This session is temporary.</p>${field('event','Scoring',['Biggest fish','Most fish','Catch value','Quickest catch','Species diversity','Boat sprint'],0)+field('players','Players',[2,3,4],0)+field('duration','Turn length',['2 minutes','4 minutes','8 minutes'],0)}<div class="actions">${btn('versus','Start competition','primary')}</div>`,true);
 case 'turn':{
  let t=tourney,over=t.index+1>=t.count;
  let ranks=t.scores.map((s,i)=>[i+1,[s.kg,s.count,s.cash,s.first,s.species.length,s.race][t.kind]]).sort((a,b)=>(a[1]-b[1])*(t.kind===3||t.kind===5?1:-1));
  return boxPanel(over?'Final standings':'Pass the controls',ranks.map(([i,n],j)=>row('Player '+i,j===0?'Leader':'',n===1e5?t.kind===5?'No time':'No catch':Number(n.toFixed(2))+[' kg',' fish',' credits',' seconds',' species',' seconds'][t.kind])).join('')+`<div class="actions">${btn(over?'menu':'turnNext',over?'Main menu':'Start player '+(t.index+2),'primary')}</div>`,true,'Local competition',false)
 }
 case 'wheel':return `<div class="radial"><h3>Equipment</h3>${[['tool:1','Rod','rod'],['tool:2','Binoculars','compass'],['tool:3','Sonar','sonar'],['tool:4','Camera','camera'],['lures','Lures','fish'],['inventory','Loadouts','bag']].map(([id,text,ic],i)=>btn(id,icon(ic)+text,'',`style="transform:translate(${sin(i*PI/3)*10.4}em,${-cos(i*PI/3)*10.4}em)"`)).join('')}</div>`;
 case 'catch':{
  let c=newCatch;
  if(c.haul)return `<div class="catchInfo haul"><div class="eyebrow">${c.fresh?c.fresh+(c.fresh===1?' new kind  /  ':' new kinds  /  '):''}Ironside crane</div><h2>${c.n===1?c.name:c.n+' fish'}</h2><h3>${weigh(c.all)}</h3><ul>${haulRows(c)}</ul><p>${c.place}${c.spilled?'<br>'+c.spilled+' got away on the way up':''}</p><h3 class="section"><em>+$${c.cash.toLocaleString('en-US')}</em> &nbsp; +${c.xp.toLocaleString('en-US')} XP</h3></div><div class="actions">${btn('release','Release all','primary')+btn('photo',icon('camera')+' Photograph')}<small>Drag to rotate</small></div>`;
  return `<div class="catchInfo"><div class="eyebrow">${c.best?'Personal record  /  ':''}${rarity(species[c.id].tier)}${c.clean?'  /  Clean lift':''}</div><h2>${c.variant} ${c.name}</h2><h3>${weigh(c.kg)} &nbsp; · &nbsp; ${measure(c.cm)}</h3><p>${c.place}<br>${c.gear||rodName(game.rod)+' &nbsp; / &nbsp; '+lures[game.lure].name}</p>${c.net?`<p class="fight">${c.net.spent?'Worn out in '+floor(c.net.spent/60)+':'+String(round(c.net.spent%60)).padStart(2,'0')+' &nbsp; · &nbsp; ':''}Net thrown ${c.net.range} m</p>`:c.fight?`<p class="fight">Fought ${round(c.fight.time)} s &nbsp; · &nbsp; Peak tension ${round(100*c.fight.peak)}%<br>${c.fight.breaches?(c.fight.breaches===1?'One jump':c.fight.breaches+' jumps')+' survived':'Never left the water'} &nbsp; · &nbsp; ${c.fight.hookset} hookset</p>`:''}<h3 class="section"><em>+$${c.cash.toLocaleString('en-US')}</em> &nbsp; +${c.xp.toLocaleString('en-US')} XP</h3></div><div class="actions">${btn('release','Release','primary')+btn('keep','Keep replica')+btn('photo',icon('camera')+' Photograph')}<small>Drag to rotate</small></div>`
 }
 }
}
