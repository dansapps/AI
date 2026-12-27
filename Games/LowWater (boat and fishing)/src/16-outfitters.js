// What each piece of tackle is good at and what it costs you elsewhere. Nothing here is simply better than the rest.
const actionWord=a=>a<.25?'Slow action':a<.5?'Moderate action':a<.75?'Fast action':'Very fast action',workedBest={steady:'reeled steadily',twitch:'twitched and paused',jig:'lifted and dropped',bottom:'dragged along the bottom',dead:'left lying still'};
const percent=v=>round(v*100)+'%',lureWants=['Panfish, carp, catfish','Bass, pike, big game','Trout, perch-eaters, salmon','Blue-water fish','Anything'];
const gearFacts={
 rod:o=>`${o.power} kg power   ·   ${actionWord(o.action)}   ·   Throws ${o.cast} m   ·   Suits lures of ${o.ideal_mass} g`,
 reel:o=>`Gears ${o.gear_ratio}:1   ·   Drag up to ×${o.max_drag} of the rod   ·   ${o.max_spool} m of line`,
 line:o=>`Strength ×${o.breaking_strength}   ·   Stretch ${percent(o.stretch)}   ·   Seen by fish ${percent(o.visibility)}   ·   Resists rock ${percent(o.abrasion_resistance)}`,
 lure:o=>`Best ${workedBest[o.preferred_cadence]}   ·   ${o.sink_rate?o.depth_band.join(' to ')+' m':'On top'}   ·   ${o.mass} g   ·   Noise ${percent(o.vibration)}   ·   Snags ${percent(o.snag_profile)}`
};
function inventory(){
 const cat=storeTab,titles={lure:'Lures',rod:'Rods',reel:'Reels',line:'Line',sets:'Loadouts',craft:'Boats',mods:'Workshop',region:'Travel'};
 let text=tabs(titles,cat,'store');
 const get=(i,cost)=>game.owned[cat]?.includes(i)||free()?'Equip':'$'+(cost<1e4?cost:cost.toLocaleString('en-US'));
 if(cat in gear||cat==='craft'){
  let list=cat==='craft'?craft:gear[cat],rec=recommendation();
  if(cat==='lure')text+=row('Local pick   ·   '+lures[rec].name,'Recommended for these waters',btn('recommend','Use pick','primary'));
  for(let [i,v] of list.entries()){
   const own=cat==='craft',detail=own?v[2]+' mph   ·   '+v[5]+' m   ·   '+(i===8?'Fish with the crane: heavy hook or basket':i===CATCHER?'Throws a net 104 m wide over what no rod can lift':'Draft '+v[7]+' m'):gearFacts[cat](v)+'</small><small class="note">'+v.note+(cat==='lure'?'  For: '+lureWants[v.target].toLowerCase()+'.':'');
   text+=row(own?v[0]:v.name,detail,i===game[cat]?'<em>Equipped</em>':locked(cat,i)?'<em>$'+v.cost.toLocaleString('en-US')+'   ·   After '+(v.needs===1?'your first Mythical catch':v.needs+' Mythical catches')+'</em>':btn('buy:'+cat+':'+i,get(i,own?v[1]:v.cost)))
  }
  if(cat==='craft')text+='<p class="blurb">Changing boats moves you to the marina.</p>'
 }else if(cat==='sets'){
  text+=row('Current setup',Object.keys(gear).map(k=>gear[k][game[k]].name).join(' / '),btn('addSet','Save setup'));
  for(let [i,o]of game.loadouts.entries())text+=row('Setup '+(i+1),Object.keys(gear).map(k=>gear[k][o[k]].name).join(' / '),btn('set:'+i,'Equip')+btn('removeSet:'+i,'Remove'))
 }else if(cat==='mods'){
  text+=heading3(craft[game.craft][0])+row('Hull finish','Changes are applied at the marina',`<select data-setting="paint">${['Graphite','Crimson','Pine','Sunburst','Cobalt','Pearl','Onyx','Moss'].map((s,i)=>`<option value="${i}" ${i===game.paint?'selected':''}>${s}</option>`).join('')}</select>`);
  text+=row('Transom name','14 characters',`<input id="boatName" maxlength="14" size="14" type="text" value="${esc(game.boatName)}">`+btn('paint','Apply'));
  text+=row('Fuel tank',round(game.fuel)+'%',btn('fuel','Refill'));
  text+=row('Hull condition',round(hullOf())+'%'+(hullOf()<100?'   ·   A damaged hull is slower':''),hullOf()<100?btn('mend',free()?'Repair':'Repair   $'+patchCost()):'<em>Sound</em>');
  upgrades.forEach(([name,cost,desc],i)=>text+=row(name,desc,game.mods.includes(i)?'<em>Fitted</em>':btn('buy:mods:'+i,free()?'Fit':'$'+cost)))
 }else text+=regionMenu();
 return boxPanel('Outfitters',text,false,credit()+'   /   Your line holds '+(rods[game.rod].power*lines[game.line].breaking_strength).toFixed(1)+' kg')
}
function collection(){
 let g=mode==='title'?latest()?.[1]||game:game;
 if(tab!=='photos')tab='fish';
 let text=tabs({fish:'Field guide',photos:'Photo album'},tab);
 if(tab==='photos'){
  text+=g.photos.length?'<div class="grid">'+g.photos.map((src,i)=>`<button class="cell" data-do="picture:${i}"><img class="photoThumb" src="${src}">Save photo ${g.photos.length-i}</button>`).join('')+'</div>':'<p>Use P to take a photograph. The last 10 are kept in your album.</p>';
 }else{
  text+=field('filterRegion','Waters',['All regions',...regionData.map(v=>v[0])],filterRegion+1);
  text+='<div class="grid">'+species.filter(s=>filterRegion<0||s.regions.includes(String(filterRegion))).map(s=>{
   let r=g.records[s.id];
   const squid=s.id===JAEGER,lamp=s.id===ANGLER,deepest=s.id===WHALE,seen=deepest?g.whaleSeen:lamp?g.anglerSeen:squid?g.jaegerSeen+g.hunts:g.mythSeen;
   if(s.tier>3&&!r)return `<div class="cell"><small>${s.id+1} &nbsp; / &nbsp; ${rarity(s.tier)}</small><h3>${seen?s.name:'Unknown'}</h3><p>${seen?'Seen '+times(seen)+', never caught':'Only rumours so far'}</p><small>${seen?(deepest?'Deep, open water':lamp?'Deep water, at night':'Any deep water')+'<br>Needs '+(deepest?'the Beast Catcher':squid?'the heaviest tackle':rodName(s.rod)+(lamp?', then the Beast Catcher':'')):deepest?'It sees you first':lamp?'Count the islands at night':squid?'Watch the horizon':'Listen for it over deep water'}</small></div>`;
   return `<div class="cell"><small>${String(s.id+1).padStart(2,'0')} &nbsp; / &nbsp; ${rarity(s.tier)}</small><h3>${s.name}</h3><p>${r?'<em>'+weigh(r.kg)+' &nbsp; · &nbsp; '+measure(r.cm)+'</em>':regionData[+s.regions[0]][0]}</p><small>${named(s)||s.tier>3?'Follow the field journal':fishHabits(s)}${s.id===WHALE?'<br>Needs the Beast Catcher':s.rod?'<br>Needs '+rodName(s.rod):''}</small>${r&&mode!=='title'?btn('tank:'+s.id,g.tank.includes(s.id)?'Remove from tank':'Add to tank'):''}</div>`
  }).join('')+'</div>'
 }
 return boxPanel('Fish collection',text,false,Object.keys(g.records).length+' / '+species.length+' species  ·  '+g.count+' caught')
}
// How to fool it: its temperament, the way of working a lure it likes best, and where it lies.
function fishHabits(s){
 const P=angling.profile(s),top=o=>Object.keys(o).reduce((a,b)=>o[b]>o[a]?b:a),lies={weed:'weeds',wood:'fallen timber',rock:'rocks',drop:'drop-offs',open:'open water'}[top(P.cover)],when=P.light[1]<.5?'at night and in dark weather':P.light[0]>=.3?'in good light':P.light[1]<.72?'at dawn and dusk':'at any hour';
 return `${P.label}<br>${lures[s.bait].name}, ${workedBest[top(P.cadence)]}<br>Near ${lies}, ${when}`
}
function regionMenu(){
 return regionData.map(([name],i)=>row(name,featureNames[i][1]+'   ·   '+regionData[i][3]+'°C',i===region?'<em>Here</em>':btn('buy:region:'+i,free()||game.owned.region.includes(i)?'Travel':'$'+regionsCost[i]))).join('')
}
function climateMenu(){
 return heading3('Time & conditions')+slider('hour','Time of day',0,23.99,.01,game.hour.toFixed(2))+field('season','Season',seasons,game.season)+
  (free()?field('weather','Weather',forecasts.map(v=>v[0]),weather)+check('autoWeather','Automatic weather',game.autoWeather):row('Forecast',forecasts[weather][0]))+
  `<div class="actions">${btn('hour:6.283333','06:17')+btn('hour:12','Noon')+btn('hour:17.1','Sunset')+btn('hour:23','Night')}</div>`
}
function worldMap(){
 let p=player.pos,l=nearest();
 let text=`<div class="mapwrap"><canvas id="map" width="720" height="720"></canvas><div><h3>${l.name}</h3><small>X ${round(p.x)} &nbsp; Z ${round(p.z)}</small><p>Click the chart to set a waypoint. The mouse wheel zooms in. North is up.</p>${
 [...landmarks].map((a,i)=>[a,i,game.discovered.includes(a.id)||i===1||i===2,dist(a,p)]).sort((a,b)=>a[3]-b[3]).slice(0,9).map(([a,i,known,d])=>btn('marker:'+i,(known?a.name:'Uncharted')+' · '+farAway(d))).join('')+btn('page:places','All landmarks')+btn('clearMark','Clear waypoint')+btn('return','Return to marina','primary')}</div></div>`+heading3('Other waters')+regionMenu();
 if(free()||dist(player.pos,landmarks[0])<45)text+=climateMenu();
 return boxPanel(regionData[region][0],text,false,regionData[region][6]+'  /  '+credit())
}
const times=n=>n===1?'once':n===2?'twice':n+' times';
// What is known about the monster, and the odds that it takes the lure on its next visit.
function mythPage(){
 const g=game,need=species[MYTH].rod;
 if(!g.mythSeen)return heading3('Mythical   /   Unknown')+'<p>Old crews talk about a shape that passes under boats lying still over deep water. Stay out there long enough and it may pass under yours.</p>';
 const {list,total}=mythLuck(),have=holds(species[MYTH]);
 return heading3('Mythical   /   '+species[MYTH].name)+`<p>It comes up under a boat that sits still over deep water, circles for a while and sinks away. Have your lure in the water while it circles. Every time you see it, and every time it breaks away, your luck improves.</p>`+
  row('Seen '+times(g.mythSeen),g.mythLost?'It broke your line '+times(g.mythLost):'It has never been on your line',g.records[MYTH]?'<em>Caught</em>':'')+
  row(g.mythKnocks?'It has lost patience with you':'It has not touched your boat yet',g.mythKnocks?'It circles for two minutes, then attacks for one   ·   Ride it out or drive away':'It will')+
  row('It steals from your line','About one small fish in ten that nibbles over deep water',g.eaten?'<em>'+g.eaten+' so far</em>':'')+
  row('Your luck right now',list.map(([t,n])=>t+' '+n).join('   ·   '),'<em>'+total+'%</em>')+
  row(rodName(need)+' rod','This rod or a bigger one can hold it',have?'<em>Equipped</em>':g.owned.rod.includes(need)?btn('buy:rod:'+need,'Equip'):'')+
  (g.craft===8?'':row('A bigger boat','A crane halves the lifting and adds 15 to your luck'))
}
// The same for Jäger, with the tackle it takes and who rules the lake at the moment.
function jaegerPage(){
 const g=game,known=g.jaegerSeen+g.hunts;if(!known)return heading3('Mythical   /   Unknown')+'<p>Every few minutes a shark goes missing far out on the water, and it does not go quietly. Something out there is hunting them.</p>';
 const {list,total}=jaegerLuck(),r=g.reign,tries=min(2,g.jaegerLost);
 return heading3('Mythical   /   '+species[JAEGER].name)+'<p>A squid as long as three buses in a row, and the only thing in the lake that hunts the great sharks. It comes up under a boat that sits still over deep water, as the Undertow does. It takes a lure only from the heaviest tackle, and whoever hooks it loses it twice before it can be landed.</p>'+
  row('At your boat '+(g.jaegerSeen?times(g.jaegerSeen):'not yet'),'Seen hunting '+(g.hunts?times(g.hunts):'not yet')+'   ·   About every eight minutes, somewhere in view',g.records[JAEGER]?'<em>Caught</em>':'')+
  row('Broke away '+(g.jaegerLost?times(g.jaegerLost):'not yet'),tries<2?'It gets away the first two times, whatever you do':'It has beaten you twice   ·   Now it can be landed','<em>'+tries+' / 2</em>')+
  jaegerGear().map(v=>row(v.name[0].toUpperCase()+v.name.slice(1),'Or a stronger one',v.have?'<em>Equipped</em>':g.owned[v.kind].includes(v.id)||free()?btn('buy:'+v.kind+':'+v.id,'Equip'):'$'+gear[v.kind][v.id].cost)).join('')+
  row('Your luck right now',list.map(([t,n])=>t+' '+n).join('   ·   '),'<em>'+total+'%</em>')+
  (g.jaegerLost?row('Six stages',jaegerStages.map(s=>s.name).join('   ·   ')):'')+
  row(g.jaegerKnocks?'It has felt its way along your rail':'It has not touched your boat yet',g.jaegerKnocks?'It circles for two minutes, then tries to drag the boat under   ·   Full throttle tears you free':'It will')+
  row('Who rules the lake',r>0?'Jäger   ·   It comes more often now, and the Undertow less':r<0?'The Undertow   ·   It comes more often now, and Jäger less':'Neither yet   ·   They fight over it now and then, out on open water')
}
function journal(){
 const page={places:placesPage,creatures:creaturesPage,challenges:challengesPage,logbook:logbookPage}[journalTab]||placesPage;
 return boxPanel('Field journal',tabs({places:'Landmarks',creatures:'Creatures',challenges:'Challenges',logbook:'Logbook'},journalTab,'page')+page(),false,credit())
}
function creaturesPage(){
 return heading3('Local legend   /   '+species[54+region].name)+`<p>${research[region]} Only the ${rodName(species[54+region].rod)} rod or bigger will hold it.</p>`+row('Recovered pages',game.discovered.includes(region*10+3)?clues[region]:'Search '+landmarks[3].name,btn('marker:3','Mark cabin'))+(region?'':trailRows())+mythPage()+jaegerPage()+anglerPage()+whalePage()
}
const challengesPage=()=>challenges.map(([name,desc,test,reward],i)=>row(name,desc,game.medals.includes(i)?'<em>Complete</em>':'$'+reward.toLocaleString('en-US'))).join('');
function logbookPage(){
 return row('Lifetime catch',game.count+' fish   ·   '+game.totalKg.toFixed(2)+' kg')+row('Discoveries',game.discovered.filter(knownId).length+' / '+allPlaces()+' landmarks',btn('page:places','Landmarks'))+(game.eaten?row('Taken by the monster',game.eaten+' fish'):'')+row('Time outdoors',round(game.time/60)+' minutes')+row('Experience',round(game.xp)+' XP   ·   Level '+level())+row('Next reward',free()?'Everything is unlocked in this mode':nextMilestone())+row('Salvage recovered',game.finds.length+' / 60')
}
function lodgeMenu(){
 return boxPanel('Lakeside lodge',`<p>${game.tank.length} of 6 aquarium spaces filled. Manage the tank in the field guide. Your heaviest eight species are mounted on the back wall.</p><div class="actions">${btn('collection','Field guide')+btn('album','Photo album')+btn('map','Map table')+btn('journal','Records')+btn('boats','Boat collection')}</div>`+climateMenu(),false,regionData[region][0])
}
