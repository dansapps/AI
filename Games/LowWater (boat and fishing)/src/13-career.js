let slot=0,saveClock=0,manualSlot=0,importSlot=0,tourney=null,pendingRun='',loadId=0,modeBefore='title';
const careerModes=['Career','Free Exploration','Simulation','Arcade','Legend Hunter','Boat Challenges','Local Competition'];
const free=()=>['Free Exploration','Boat Challenges','Local Competition'].includes(game.mode);
function newGame(style='Career'){
 return {version:1,mode:style,money:150,xp:0,craft:0,region:0,paint:0,boatName:'LOWWATER',fuel:100,rod:1,line:0,reel:0,lure:1,
  owned:{rod:[0,1],line:[0],reel:[0],lure:[0,1,2],craft:[0],region:[0]},mods:[],records:{},discovered:[0],sightings:{},tank:[],photos:[],medals:[],count:0,totalKg:0,
  waypoint:null,hour:6.41,day:0,season:1,weather:1,autoWeather:true,races:{},loadouts:[],bestRun:0,nightCatch:false,time:0,
  location:null,date:Date.now(),rank:1,finds:[],clues:[],mythSeen:0,mythLost:0,mythKnocks:0,eaten:0,spared:0,hull:{},scars:[],jaegerSeen:0,jaegerLost:0,jaegerKnocks:0,hunts:0,reign:0,mythCaught:0,anglerSeen:0,anglerLost:0,afloat:null,whaleSeen:0,places:{},born:Date.now()*1e3+floor(random()*1e3)}
}
function validate(s){
 if(!s||s.version!==1||!careerModes.includes(s.mode))return null;
 let p=newGame(s.mode);
 for(let k of ['rank','finds','clues','mythSeen','mythLost','mythKnocks','eaten','spared','hull','scars','jaegerSeen','jaegerLost','jaegerKnocks','hunts','reign','anglerSeen','anglerLost','whaleSeen','places','born'])s[k]??=p[k];
 {const a=s.afloat??=null;if(a!==null&&!(typeof a==='object'&&regionData[a.region]&&[a.x,a.z,a.way,a.cm,a.left].every(Number.isFinite)&&abs(a.x)<6000&&abs(a.z)<6000&&a.cm>0&&a.cm<3e4&&a.left<=3600))return null}
 if(!Number.isSafeInteger(s.born)||typeof s.places!=='object'||Array.isArray(s.places)||!Object.entries(s.places).every(([k,v])=>knownId(+k)&&Array.isArray(v)&&v.length===2&&v[0]>=0&&v[0]<1e9&&v[1]>=0&&v[1]<24.01))return null;
 s.mythCaught??=[MYTH,JAEGER].filter(i=>s.records?.[i]).length;
 if(![s.whaleSeen,s.anglerSeen,s.anglerLost,s.mythCaught,s.mythSeen,s.mythLost,s.mythKnocks,s.eaten,s.spared,s.jaegerSeen,s.jaegerLost,s.jaegerKnocks,s.hunts].every(n=>Number.isInteger(n)&&n>=0&&n<1e6)||![-3,-2,-1,0,1,2,3].includes(s.reign))return null;
 if(typeof s.hull!=='object'||Array.isArray(s.hull)||!Object.entries(s.hull).every(([k,v])=>craft[k]&&Number.isFinite(v)&&v>=0&&v<=100))return null;
 if(!Array.isArray(s.scars)||s.scars.length>200||!s.scars.every(v=>Array.isArray(v)&&v.length===5&&v.every(Number.isFinite)&&craft[v[0]]&&[0,1,2,3].includes(v[1])&&abs(v[2])===1&&abs(v[3])<4&&v[4]>=0&&v[4]<1e5))return null;
 // Earlier builds could store the same place or lure twice.
 for(const k of ['discovered','mods','medals','finds','clues'])if(Array.isArray(s[k]))s[k]=[...new Set(s[k])];
 for(const k in s.owned)if(Array.isArray(s.owned[k]))s.owned[k]=[...new Set(s.owned[k])];
 if(!Number.isInteger(s.rank)||s.rank<1||s.rank>50||![s.finds,s.clues].every(a=>Array.isArray(a)&&a.length<100&&a.every(n=>Number.isInteger(n)&&n>=0&&n<60)))return null;
 for(let k of ['money','xp','day','count','time','date','totalKg','bestRun'])if(!Number.isFinite(s[k])||s[k]<0||s[k]>1e14)return null;
 if(!(s.hour>=0&&s.hour<24&&typeof s.hour==='number'&&s.fuel>=0&&s.fuel<=100&&typeof s.fuel==='number'))return null;
 for(let [k,opts] of Object.entries({...gear,craft,region:regionData,weather:forecasts,season:seasons})){
  let valid=n=>Number.isInteger(n)&&!!opts[n];
  if(!valid(s[k])||k in p.owned&&(!Array.isArray(s.owned?.[k])||!s.owned[k].every(valid)))return null
 }
 for(let k of Object.keys(p))if(Array.isArray(p[k])&&!Array.isArray(s[k]))return null;
 if(!s.tank.every(n=>Number.isInteger(n)&&species[n])||s.tank.length>6)return null;
 if(!s.photos.every(d=>typeof d==='string'&&/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(d)))return null;
 if(!s.records||!s.races||!s.sightings||typeof s.boatName!=='string'||!s.loadouts.every(v=>v&&Object.keys(gear).every(k=>Number.isInteger(v[k])&&gear[k][v[k]])))return null;
 for(let [n,r] of Object.entries(s.records))if(!species[n]||!Number.isInteger(r?.id)||r.id!==+n||!Number.isFinite(r.kg)||!Number.isFinite(r.cm))return null;
 if(s.location&&(![s.location.b,s.location.p].every(v=>Array.isArray(v)&&v.length===3&&v.every(x=>Number.isFinite(x)&&abs(x)<6000))||!['drive','foot','deck'].includes(s.location.state)))return null;
 if(s.waypoint&&(!Number.isFinite(s.waypoint.x)||!Number.isFinite(s.waypoint.z)||typeof(s.waypoint.name??'')!=='string'))return null;
 const ids=(a,n)=>a.length<=n&&a.every(v=>Number.isInteger(v)&&v>=0&&v<n);
 if(!ids(s.mods,upgrades.length)||!ids(s.medals,challenges.length)||s.discovered.length>200||!s.discovered.every(knownId)||!Number.isInteger(s.paint)||s.paint<0||s.paint>7)return null;
 if(!Object.entries(s.races).every(([k,v])=>tracks[k]&&Number.isFinite(v)&&v>0))return null;
 for(const r of Object.values(s.records))if(!['','Golden','Albino','Melanistic',undefined].includes(r.variant))return null;
 let result=Object.fromEntries(Object.keys(p).map(k=>[k,s[k]]));
 result.boatName=s.boatName.replace(/[^a-z0-9 .'-]/gi,'').slice(0,14);
 return result
}
function readSlot(i){try{return FIXED_SEED?null:validate(saved.get('slot'+i,null))}catch{return null}}
function latest(){return [1,2,3].map(i=>[i,readSlot(i)]).filter(a=>a[1]).sort((a,b)=>b[1].date-a[1].date)[0]}
function save(manual=false){
 if(mode!=='playing'||!slot||FIXED_SEED)return;
 game.date=Date.now();
 game.location={b:[boat.pos.x,boat.pos.z,boat.yaw%TAU],p:[player.pos.x,player.pos.z,look%TAU],state:player.state};
 if(!saved.set('slot'+slot,game))notify('Storage full  ·  Export your slot to keep progress',5);
 else if(manual)notify('Saved to slot '+slot)
}
function level(){return min(50,1+floor(pow(game.xp/99,.84)))}
function nearest(p=player.pos){
 return landmarks.reduce((a,b)=>dist(p,a)<dist(p,b)?a:b)
}
function mark(x,z,name='Waypoint'){
 game.waypoint={x,z,name};save();sfx('switch');notify(name+' marked')
}
const challenges=[
 ['First light','Land a fish',()=>game.count>=1,125],
 ['Naturalist','Catch five species',()=>Object.keys(game.records).length>=5,460],
 ['Surveyor','Discover five landmarks',()=>game.discovered.length>=5,410],
 ['Heavy water','Land a catch over 8 kg',()=>Object.values(game.records).some(r=>r.kg>8),275],
 ['Against the clock','Finish a buoy course',()=>Object.keys(game.races).length>0,430],
 ['Night shift','Land a catch at night',()=>game.nightCatch,245],
 ['The sixth hour','Find all nine Blackpine landmarks',()=>game.discovered.filter(x=>x<10).length===9,940],
 ['Legend hunter','Land a Legendary fish',()=>Object.values(game.records).some(r=>species[r.id].tier>2),1800],
 ['Around the world','Visit all six regions',()=>regionData.every((_,i)=>game.discovered.includes(i*10)),1800],
 ['Shark week','Land three kinds of shark',()=>Object.values(game.records).filter(r=>species[r.id].type==='shark').length>=3,2200],
 ['The named six','Land the named legend of every region',()=>regionData.every((_,i)=>game.records[54+i]),6000],
 ['What lies below','See the shape under the water',()=>game.mythSeen>0,350],
 ['Against all odds','Land the Mythical creature that knocks on hulls',()=>!!game.records[MYTH],9000],
 ['Bigger teeth','Watch something take a shark',()=>game.hunts>0,400],
 ['The hunter hunted','Land the Mythical creature that eats sharks',()=>!!game.records[JAEGER],14000],
 ['One island fewer','Bring in the Storm class creature that lures boats at night',()=>!!game.records[ANGLER],20000],
 ['Cartographer','Find every landmark in one of the six waters',()=>regionData.some((_,r)=>foundIn(r)===placeIds(r).length),6000],
 ['No blank spots','Find every landmark there is',()=>regionData.every((_,r)=>foundIn(r)===placeIds(r).length),40000],
 ['The watcher watched','Bring in the World class creature',()=>!!game.records[WHALE],60000]
];
const regionsCost=[0,345,525,775,1175,1980];
const research=[
 'The clock over the flooded town stopped at 06:17. Cast beside its base around that time or in dense fog. Look for a crescent scar.',
 'Moonlight reveals Ghostfin near the blue grotto. Try a Midnight spoon at night.',
 'Find the journal at Gator Creek first. Then cast a Midnight spoon beside the drowned shack.',
 'Drop a Midnight spoon in Ember Hole. Look for more than 19 m of water.',
 'Stormbreaker runs offshore from Cape Lantern during thunderstorms. Bring a Midnight spoon and heavy tackle.',
 'Survey the monolith, then track Leviathan into the caldera with reinforced gear and a Midnight spoon.'
];
const clues=[
 'A torn logbook. “We left the bell underwater. Still, I hear it when the valley fills with fog.”',
 'A board of old photographs shows a pale fin reflecting nothing except the moon.',
 '“The king sleeps by the shack, just under the roots.” A row of tooth marks cuts through the last line.',
 'An old survey chart points to the deepest trench beyond the canyon.',
 'A weathered radio crackles. “When lightning meets the cape, something huge surfaces.”',
 'A drawing of the monolith. Beneath it someone wrote “Don’t follow it down.”'
];
function career(dt){
 game.time+=dt;
 if((saveClock+=dt)>16){saveClock=0;save()}
 if((now-(career.last||0))>.52){
  career.last=now;survey();
  challenges.forEach(([title,desc,test,cash],id)=>{
   if(test()&&!game.medals.includes(id)){
    game.medals.push(id);game.money+=cash;game.xp+=cash*.3;save();
    if(id)announce('Challenge complete   ·   '+title+'  +$'+cash)
   }
  });
 }
 if(race)raceStep(dt);
 if(tourney){
  tourney.remaining-=dt;
  if(tourney.remaining<=0){clearLine();show('turn')}
 }
}
function purchase(cat,id){
 let list=cat==='region'?regionData:cat==='craft'?craft:cat==='mods'?upgrades:gear[cat];
 let cost=cat==='region'?regionsCost[id]:list[id].cost??list[id][1];
 const owned=cat==='mods'?game.mods:game.owned[cat];
 if(locked(cat,id))return notify('Sold only after '+(list[id].needs===1?'your first Mythical catch':list[id].needs+' Mythical catches')+'   ·   You have '+game.mythCaught,4);
 if(!free()&&!owned.includes(id)){
  if(game.money<cost)return notify('Need $'+Math.ceil(cost-game.money)+' more');
  game.money-=cost;owned.push(id);sfx('win')
 }else if(cat==='mods'&&!owned.includes(id))owned.push(id);
 if(cat==='region'){passage(regionData[id][0],()=>travel(id));return}
 if(cat==='craft'){launch(id);notify(craft[id][0]+' ready at the marina'+(id===8?'   ·   Look at the foot of the crane and press E to fish with it':''),id===8?6:2.6)}
 else if(cat==='mods'){if(id===3)fitLED()}
 else game[cat]=id;
 save();show(panel)
}
function fitLED(){
 if(!game.mods.includes(3)||boat.led)return;
 let l=boat.led=new T.PointLight(0x3affed,30,6);boat.root.add(l);l.position.set(0,-.19,boat.len*.39)
}
const tracks=[
 ['Marina sprint',[[3,-43],[38,-88],[9,-141],[9,-193],[-28,-234],[-65,-186],[-24,-82],[3,-18]],50],
 ['Bell slalom',[[-14,-33],[8,-63],[-28,-101],[6,-144],[-21,-184],[-58,-181],[-32,-148],[-55,-92],[-19,-44]],62],
 ['Docking drill',[[15,-46],[-8,-86],[-23,-43],[3,-12],[3,-1]],38]
];
function startRace(id){
 returnMarina();drive();boat.motor=boat.id!==1;boat.anchor=false;
 let gates=group(),r=tracks[id];
 race={id,gates,time:-3,index:0,points:r[1],limit:r[2]};
 for(let s of [-1,1]){
  let q=group(gates,s*7);cyl(q,orange,0,.8,0,.423,2.35,.22);cyl(q,ivory,0,1.44,0,.31,.41,.296);
  cyl(q,litGlass,0,2,0,.33,.38);box(q,orange,0,3,0,.05,2,.05);
  box(q,litGlass,.56,3.57,0,1.14,.77,.059)
 }
 raceStep(0);resume()
}
function stopRace(){if(race)dispose(race.gates);race=null}
function raceStep(dt){
 let r=race;r.time+=dt;
 let [x,z]=r.points[r.index],d=hypot(boat.pos.x-x,boat.pos.z-z);
 r.gates.position.set(x,0,z);
 const last=r.index===r.points.length-1;
 if(d<(last&&r.id===2?4:9)&&r.time>0&&(!last||r.id!==2||abs(boat.speed)<1.45)){
  sfx('bite');r.index++;
  if(last){
   const best=game.races[r.id]||1e5;game.races[r.id]=min(best,r.time);
   let prize=r.time<=r.limit?480:115;game.money+=prize;game.xp+=prize*.43;
   notify('Finish   ·   '+r.time.toFixed(2)+' s    +$'+prize+(r.time<best?'   Personal best':''),6);
   stopRace();save();sfx('win');
   if(tourney?.kind===5){tourney.scores[tourney.index].race=r.time;tourney.remaining=.01}
  }
 }
}
function startCompetition(kind,count,duration){
 tourney={kind,index:0,count,duration,scores:[],remaining:duration};nextTurn()
}
function nextTurn(){
 if(region!==0&&!passing)return passage(regionData[0][0],nextTurn);
 _seed=1734151;
 tourney.remaining=tourney.duration;tourney.scores.push({race:1e5,count:0,kg:0,cash:0,species:[],first:1e5});
 begin('Local Competition',0);game.autoWeather=false;game.hour=7;game.weather=1;
 if(tourney.kind===5)startRace(0)
}
function tourneyCatch(c){
 let s=tourney.scores[tourney.index];s.count++;s.kg=max(s.kg,c.kg);s.cash+=c.cash;
 s.first=min(s.first,tourney.duration-tourney.remaining);if(!s.species.includes(c.id))s.species.push(c.id)
}
