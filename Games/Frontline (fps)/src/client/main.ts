import './style.css';
import { HEROES, ROSTER, baseHeroId } from '../shared/heroes';
import { KITS } from '../shared/kit';
import { MAPS, MAP_SETS, mapForMode, mapsForMode } from '../shared/maps';
import { Simulation } from '../shared/simulation';
import { ARCADE, COMMS, emptyInput, type GameOptions, type GameState, type Input, type Mode, type Team } from '../shared/types';
import { flatDist, sub, norm, len, rayBox } from '../shared/math';
import { ACTIONS, Controls, defaultBindings, keyLabel, type Action } from './input';
import { GameRenderer, PALETTE, Studio, createPortraits, lookOf } from './render';
import { Collection } from './collection';
import { openGallery, sprayCanvas, type GalleryContext } from './gallery';
import { ENDORSEMENTS, type Endorsement } from '../shared/cosmetics';
import { GameAudio } from './audio';
import { Network, serverAvailable } from './network';
import { DirectClient, DirectHost, network as directNetwork, type Link } from './direct';
import { Highlights, blend, type Highlight } from './highlights';
import { Predictor } from './prediction';
import { Playback, Recorder, type Recording } from './replay';

const app=document.querySelector<HTMLDivElement>('#app')!,canvas=document.querySelector<HTMLCanvasElement>('#game')!;
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
function read<T>(key:string,fallback:T):T{try{return JSON.parse(localStorage.getItem(key)??'null')??fallback;}catch{return fallback;}}
function save(key:string,value:unknown){try{localStorage.setItem(key,JSON.stringify(value));}catch{}}
const prefs={sensitivity:1,fov:85,volume:35,quality:1,name:'PLAYER',voice:true,subtitles:true,invertY:false,pad:2.6,crosshair:'cross',crosshairColor:'#ffffff',enemyColor:'#ff7267',bindings:defaultBindings(),...read('frontline-settings',{})};
prefs.bindings={...defaultBindings(),...prefs.bindings};
// Career profile: totals, experience/level, and per-hero records, stored in this browser.
type HeroRecord={matches:number;wins:number;time:number;eliminations:number;deaths:number;damage:number;healing:number};
const career={matches:0,wins:0,eliminations:0,damage:0,healing:0,xp:0,heroes:{} as Record<string,HeroRecord>,sr:0,placements:0,placementWins:0,...read('frontline-career',{})};career.heroes??={};
// Competitive skill rating: five placement matches, then about ±25 per match adjusted by performance. Bots in
// Competitive play at the difficulty that matches your rating, so climbing makes opponents harder.
const TIERS:[number,string,string][]=[[0,'BRONZE','#c98b5a'],[1500,'SILVER','#c9d1d6'],[2000,'GOLD','#f1bd69'],[2500,'PLATINUM','#9fe7e4'],[3000,'DIAMOND','#8ec5ff'],[3500,'MASTER','#f0a65a'],[4000,'GRANDMASTER','#fff3b0']];
const tier=(sr:number)=>[...TIERS].reverse().find(([floor])=>sr>=floor)!;
const placed=()=>career.placements>=5;
const rankedDifficulty=():GameOptions['difficulty']=>!placed()?'standard':career.sr<2000?'casual':career.sr<3000?'standard':'veteran';
const level=(xp:number)=>Math.floor(Math.sqrt(xp/400))+1,levelXp=(n:number)=>(n-1)*(n-1)*400;
function careerLine(){const lv=level(career.xp),into=career.xp-levelXp(lv),span=levelXp(lv+1)-levelXp(lv),[,name,hex]=tier(career.sr);$('career-line').innerHTML=`<button id="career-button" class="text-button">LEVEL ${lv} <i style="--p:${Math.round(into/span*100)}%"></i></button> <b class="endorse-badge" title="Endorsement level">◆ ${collection.endorsementLevel}</b> ${placed()?`<b class="rank" style="color:${hex}">${name} ${career.sr}</b> · `:''}${career.matches} MATCHES · ${career.wins} WINS`;$('career-button').onclick=showCareer;}
function showCareer(){const rows=Object.entries(career.heroes).sort((x,y)=>y[1].time-x[1].time);const lv=level(career.xp);
  modal(`<button class="close" id="close-career" aria-label="Close career">×</button><span class="eyebrow">CAREER PROFILE · ${esc(prefs.name)}</span><h2>LEVEL ${lv}</h2><p class="rank-line">${placed()?`<b style="color:${tier(career.sr)[2]}">${tier(career.sr)[1]}</b> · ${career.sr} SKILL RATING`:`COMPETITIVE PLACEMENTS · ${career.placements} / 5 PLAYED`} <small>(Competitive rules; bots scale with your rating)</small></p><div class="career-xp"><i style="width:${Math.round((career.xp-levelXp(lv))/(levelXp(lv+1)-levelXp(lv))*100)}%"></i></div><p class="muted">${Math.round(career.xp).toLocaleString()} XP · ${Math.round(levelXp(lv+1)-career.xp).toLocaleString()} to level ${lv+1}</p>
  <div class="hero-stats">${[['MATCHES',career.matches],['WINS',career.wins],['WIN RATE',career.matches?Math.round(career.wins/career.matches*100)+'%':'—'],['ELIMINATIONS',career.eliminations],['DAMAGE',Math.round(career.damage).toLocaleString()],['HEALING',Math.round(career.healing).toLocaleString()]].map(([l,v])=>`<b>${v}<small>${l}</small></b>`).join('')}</div>
  <p class="endorse-line">ENDORSEMENT LEVEL <b>◆ ${collection.endorsementLevel}</b> · ${Object.entries(ENDORSEMENTS).map(([k,label])=>`${label.toUpperCase()} ${collection.state.endorsements[k as Endorsement]}`).join(' · ')}</p>
  <table class="career-table"><thead><tr><th>HERO</th><th>TIME</th><th>MATCHES</th><th>WIN %</th><th>ELIMS / 10 MIN</th><th>DEATHS / 10 MIN</th></tr></thead><tbody>${rows.length?rows.slice(0,12).map(([id,r])=>`<tr><td><img src="${portraits[id]}" alt="">${HEROES[id]?.name??id}</td><td>${Math.floor(r.time/60)}m</td><td>${r.matches}</td><td>${r.matches?Math.round(r.wins/r.matches*100):0}%</td><td>${r.time?(r.eliminations/r.time*600).toFixed(1):'—'}</td><td>${r.time?(r.deaths/r.time*600).toFixed(1):'—'}</td></tr>`).join(''):'<tr><td colspan="6">Play a match to start your record.</td></tr>'}</tbody></table>`);$('close-career').onclick=hideModal;}
let selectedHero=read('frontline-hero','ranger');if(!HEROES[selectedHero])selectedHero='ranger';
// Escort is the featured mode: the menu opens on it.
let mode:Mode='escort',mapId='nightfall',difficulty:GameOptions['difficulty']='standard',rules='quick';
// Options for a new match from the menu's rules choice.
const ruleOptions=()=>({competitive:rules==='competitive',mystery:rules==='mystery',noLimits:rules==='nolimits',roleLock:rules!=='mystery'&&rules!=='nolimits',...custom});
// Custom game settings, saved in this browser and applied to every new match.
const CUSTOM_DEFAULT={teamSize:6,bots:true,respawnScale:1,ultScale:1,damageScale:1,healScale:1,cooldownScale:1};
// Arcade presets built from custom settings.
const PRESETS:Record<string,Partial<typeof CUSTOM_DEFAULT>>={'TOTAL MAYHEM':{cooldownScale:.25,ultScale:2,respawnScale:.5},'ULTIMATE SHOWDOWN':{ultScale:3,cooldownScale:2},'2V2 SKIRMISH':{teamSize:2,respawnScale:.5}};
const custom={...CUSTOM_DEFAULT,...read('frontline-custom',{})};
const customised=()=>Object.entries(CUSTOM_DEFAULT).some(([k,v])=>custom[k as keyof typeof custom]!==v);
let menu=true,paused=false,heroOpen=false,settingsOpen=false,helpOpen=false,assembleOpen=false,online=false,ended=false,scoreboard=false;
let playerId='player',accumulator=0,netTimer=0,pingTimer=0,uiTimer=0,lastTime=performance.now(),lastEvent=0,toastUntil=0,announceUntil=0,hitUntil=0,damageUntil=0;
let simulation=new Simulation({mode,mapId,difficulty});
let state:GameState=simulation.state;
let renderer:GameRenderer;
try{renderer=new GameRenderer(canvas);}catch(error){app.innerHTML=`<div class="fatal"><h1>WebGL is unavailable</h1><p>Frontline needs a browser with hardware accelerated WebGL. Enable hardware acceleration, then reload.</p><pre>${esc(String(error))}</pre></div>`;throw error;}
const portraits=createPortraits();
// Cosmetics: the player's collection, a studio that renders heroes in any skin or pose, and the gallery's helpers.
const collection=new Collection(),studio=new Studio();
const gallery:GalleryContext={modal,close:()=>hideModal(),toast,esc,portraits,studio,collection,say:(text,hero)=>audio.say(text.toLowerCase(),voicePitch(hero),1,HEROES[hero].name,hero),changed:()=>{boxBadge();careerLine();}};
const voicePitch=(hero:string)=>({tank:.85,damage:1,support:1.12}[HEROES[hero]?.role??'damage']);
// A hero's portrait in the skin they are wearing (bots included).
const face=(p:GameState['actors'][number])=>HEROES[p.heroId]?.hidden?portraits[p.heroId]:studio.portrait(p.heroId,lookOf(p));
function boxBadge(){const b=document.getElementById('gallery-button');if(b)b.innerHTML=`HERO GALLERY${collection.state.boxes?` <b class="box-count">${collection.state.boxes}</b>`:''} <span>↗</span>`;}
const controls=new Controls(canvas),audio=new GameAudio();
let link:Link=new Network();
// Applies every preference to the controls, renderer, audio, and HUD styling.
function applyPrefs(){controls.sensitivity=prefs.sensitivity*.0022;controls.invertY=prefs.invertY;controls.padSensitivity=prefs.pad;controls.bindings={...prefs.bindings};renderer.fov=prefs.fov;audio.setVolume(prefs.volume/100);audio.voice=prefs.voice;
  if(PALETTE.enemy!==prefs.enemyColor){PALETTE.enemy=prefs.enemyColor;renderer.repaint();}
  document.documentElement.style.setProperty('--enemy',prefs.enemyColor);document.documentElement.style.setProperty('--crosshair',prefs.crosshairColor);
  const ch=document.getElementById('crosshair');if(ch)ch.className=`crosshair style-${prefs.crosshair}`;}
renderer.setQuality(prefs.quality);applyPrefs();
// Inline SVG keeps role icons independent of the fonts installed on the player's machine.
const rolePaths:Record<string,string>={tank:'M8 1.5 14 4v5c0 3.2-2.6 5.2-6 5.5C4.6 14.2 2 12.2 2 9V4Z',damage:'M8 1v14M1 8h14M8 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7',support:'M6 2h4v4h4v4h-4v4H6v-4H2V6h4Z'};
const roleIcon=(role:string)=>`<svg class="role-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="${rolePaths[role]}"/></svg>`;
const iconPaths:Record<string,string>={
  barrier:'M5 4h22v13L16 29 5 17Z',dome:'M3 23a13 13 0 0 1 26 0ZM16 4v19',bubble:'M16 3a13 13 0 1 0 0 26 13 13 0 0 0 0-26M9 16h14',allybubble:'M16 3a13 13 0 1 0 0 26 13 13 0 0 0 0-26M16 10v12M10 16h12',
  blink:'m5 6 10 10L5 26m12-20 10 10-10 10',dash:'M3 24 22 5l-4 10 11-2L10 29',sprint:'m12 4 7 6-3 8 8 8M5 14l8-4m2 8-6 10',station:'M16 4v24M4 16h24',biotic:'M16 4v24M4 16h24',guardian:'m16 20-12-9 3 14 9-5 9 5 3-14Z',resurrect:'M4 12A12 12 0 1 1 4 23M3 3v10h10',
  shatter:'m3 24 9-8 4 8 4-8 9 8M16 2v12',scope:'M16 3a13 13 0 1 0 0 26 13 13 0 0 0 0-26M16 8v16M8 16h16',deflect:'m5 6 22 20M5 26 27 6M16 3v26',
  kill:'M4 16h7M21 16h7M16 4v7M16 21v7M16 11a5 5 0 1 0 0 10 5 5 0 0 0 0-10',helix:'m5 27 18-18 4 4L9 31M22 5l5-3 3 5',leap:'M5 27V14Q16-3 27 14M20 14h7V7',jet:'m7 28 4-24h10l4 24-9-7Z',harmony:'M16 5a11 11 0 1 0 0 22 11 11 0 0 0 0-22M16 10v12M10 16h12',
  matrix:'M4 8h24M4 16h24M4 24h24M8 4v24M16 4v24M24 4v24',boosters:'M9 28 16 4l7 24-7-5ZM12 29h8',missiles:'M6 26 16 6M12 28l14-16M4 18l8-12M22 8l4-4',halt:'M16 6a10 10 0 1 0 0 20 10 10 0 0 0 0-20M16 12a4 4 0 1 0 0 8 4 4 0 0 0 0-8',fortify:'M16 3 27 8v8c0 7-5 11-11 13C10 27 5 23 5 16V8ZM11 16l4 4 7-8',protect:'M4 10q12-8 24 0v12q-12 8-24 0Z',
  expbarrier:'M6 6h20v20H6ZM6 16h20M16 6v20',grasp:'M6 20c0-8 4-14 10-14s10 6 10 14M10 20v6M16 20v8M22 20v6',accretion:'m8 10 6-4 8 2 4 8-3 9-9 2-7-6Z',claw:'M16 28V12M10 6l6 6 6-6M8 14l8-2 8 2',roll:'M16 4a12 12 0 1 0 0 24 12 12 0 0 0 0-24M4 16h24',adaptive:'M16 4 27 9v8c0 6-5 10-11 12C10 27 5 23 5 17V9ZM16 10v12M10 16h12',
  fanhammer:'M4 18h16l6-4M4 22h14M8 14l4-6h6',flashbang:'M16 4v6M16 22v6M4 16h6M22 16h6M8 8l4 4M20 20l4 4M24 8l-4 4M8 24l4-4',ads:'M16 4a12 12 0 1 0 0 24 12 12 0 0 0 0-24M16 10v12M10 16h12',coach:'M3 18h18l8-6M3 22h16M24 20l5 2M24 16l5-1',dynamite:'M10 10h8v18h-8ZM14 10V6q4-3 8 0',reconfigure:'M6 12a10 10 0 0 1 18-2M26 20a10 10 0 0 1-18 2M24 4v6h-6M8 28v-6h6',repair:'M14 4h4v10h10v4H18v10h-4V18H4v-4h10Z',
  punch:'M6 12h14l6 4-6 4H6ZM20 12v8M3 16h3',slam:'M16 4v14M8 12l8 8 8-8M4 28h24',uppercut:'M16 28V8M8 14l8-8 8 8M10 24h12',sticky:'M8 8a3 3 0 1 0 0 6 3 3 0 0 0 0-6M20 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6M14 20a3 3 0 1 0 0 6 3 3 0 0 0 0-6',flight:'M4 18 16 8l12 10M8 24l8-6 8 6',focus:'M4 16h18M22 10l6 6-6 6M4 12v8',
  sonic:'M4 16h20M18 10l6 6-6 6M8 8a12 12 0 0 1 0 16',storm:'M4 10h18M4 16h22M4 22h18M22 6l6 4-6 4',mine:'M16 8a8 8 0 1 0 0 16 8 8 0 0 0 0-16M16 4v4M16 24v4M4 16h4M24 16h4',detonate:'m16 4 3 8 9 1-7 6 2 9-7-5-7 5 2-9-7-6 9-1Z',trap:'M4 22q12-16 24 0M4 22l4-6 4 6 4-6 4 6 4-6 4 6',icicle:'M16 28 12 6h8ZM16 6V2',cryo:'M16 3v26M5 9.5l22 13M27 9.5l-22 13M12 5l4 3 4-3M12 27l4-3 4 3',icewall:'M4 28V10l4-6 4 6v18M12 28V8l4-5 4 5v20M20 28V10l4-6 4 6v18',
  hack:'M6 8h20v14H6ZM12 26h8M10 13l3 3-3 3M15 19h6',stealth:'M3 16q13-12 26 0q-13 12-26 0M16 12a4 4 0 1 0 0 8M4 28 28 4',translocator:'M16 28V16M10 22l6 6 6-6M16 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10',photonorb:'M16 6a10 10 0 1 0 0 20 10 10 0 0 0 0-20M16 11a5 5 0 1 0 0 10',sentry:'M8 24h16M16 24V14M10 14h12l-6-8Z',teleporter:'M6 24h20M10 24V10a6 6 0 0 1 12 0v14',
  healnade:'M16 6a10 10 0 1 0 0 20 10 10 0 0 0 0-20M16 11v10M11 16h10',burst:'M16 4v24M4 16h24M8 8l16 16M24 8 8 24',immortal:'M16 4v20M8 28h16M10 10q6-6 12 0',shield:'M16 3 27 8v8c0 7-5 11-11 13C10 27 5 23 5 16V8Z',whip:'M4 26q8-20 24-18M26 8l2 2',
};
function abilityIcon(id:string){return `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${iconPaths[id]??'m16 3 4 9 9 4-9 4-4 9-4-9-9-4 9-4Z'}"/></svg>`;}
app.innerHTML=`
<div id="menu" class="menu">
  <header class="masthead"><div class="brand"><span class="brand-mark">F<svg viewBox="0 0 30 40" aria-hidden="true"><path d="M26 2 4 38" stroke="currentColor" stroke-width="2.2"/></svg></span><div>FRONTLINE<span>PROTOCOL</span></div></div><div class="top-actions"><span class="build-label">6V6 · HERO SHOOTER</span><button class="text-button" id="gallery-button">HERO GALLERY <span>↗</span></button><button class="text-button" id="custom-button">CUSTOM GAME <span>↗</span></button><button class="text-button" id="help-button">HOW TO PLAY <span>↗</span></button><button class="icon-button" id="settings-button" aria-label="Settings">⚙</button></div></header>
  <div class="menu-copy"><div class="eyebrow"><span class="live-dot"></span> YOUR TEAM. YOUR MOMENT.</div><h1>MAKE YOUR<br><em>STAND.</em></h1><p class="tagline">Six heroes. One objective.<br>Find your role. Change the fight.</p>
    <div class="mode-controls"><label>MODE · MAP<select id="mode-select">${(["escort","control","assault","hybrid"] as const).map(m=>`<optgroup label="${({control:"CONTROL · CAPTURE THE POINT",escort:"ESCORT · MOVE THE PAYLOAD",assault:"ASSAULT · CAPTURE TWO POINTS",hybrid:"HYBRID · CAPTURE & ESCORT"})[m]}">${mapsForMode(m).map(set=>`<option value="${set.id}">${m[0].toUpperCase()+m.slice(1)} · ${set.name[0]+set.name.slice(1).toLowerCase()}</option>`).join("")}</optgroup>`).join("")}<optgroup label="ARCADE">${(["deathmatch","ffa","elimination","ctf","horde"] as const).flatMap(m=>mapsForMode(m).map(set=>`<option value="${m}:${set.id}">${({deathmatch:"Team deathmatch",ffa:"Deathmatch (free-for-all)",elimination:"Elimination",ctf:"Capture the flag",horde:"Co-op wave defense"})[m]} · ${set.name[0]+set.name.slice(1).toLowerCase()}</option>`)).join("")}</optgroup></select></label><label>RULES<select id="rules-select"><option value="quick">Quick play</option><option value="competitive">Competitive</option><option value="mystery">Mystery heroes</option><option value="nolimits">No limits</option></select></label><label>BOTS<select id="difficulty-select"><option value="casual">Casual</option><option value="standard" selected>Standard</option><option value="veteran">Veteran</option></select></label></div>
    <div class="play-actions"><button id="play" class="primary">PLAY <span>→</span></button><button id="practice" class="secondary">PRACTICE RANGE</button><button id="lan-button" class="subtle">LAN MATCH <span>↗</span></button></div>
    <div class="session-note">SOLO WITH BOTS <span>•</span> INSTANT MATCH <span>•</span> MOUSE + KEYBOARD</div>
  </div>
  <div class="hero-feature"><div class="eyebrow" id="feature-role"></div><h2 id="feature-name"></h2><div class="hero-rule"></div><p id="feature-title"></p><p id="feature-description"></p></div>
  <div class="map-chip"><span>DEPLOYMENT LOCATION</span><div class="map-picker"><button id="map-prev" aria-label="Previous map">‹</button><strong id="map-name">HELIOS</strong><button id="map-next" aria-label="Next map">›</button></div><small id="map-location">AEGEAN COAST</small><small id="map-stages" class="map-stages"></small></div>
  <section class="roster"><div class="roster-heading"><span>CHOOSE YOUR HERO <b>${ROSTER.length}</b></span><div class="filters"><button data-filter="all" class="active">ALL HEROES</button><button data-filter="tank">${roleIcon('tank')} TANK</button><button data-filter="damage">${roleIcon('damage')} DAMAGE</button><button data-filter="support">${roleIcon('support')} SUPPORT</button></div><button id="hero-detail" class="text-button">HERO DETAILS ↗</button></div><div id="hero-cards" class="hero-cards"></div></section>
  <footer><span>FRONTLINE / EARLY DEVELOPMENT BUILD</span><span id="career-line"></span><span>LOCAL PLAY · NO ACCOUNT REQUIRED</span></footer>
</div>
<div id="hud" class="hud hidden">
  <div class="objective-panel"><div class="round-label" id="round-label"></div><div class="objective-scores"><div class="team-score blue"><span id="blue-rounds">● ○</span><strong id="blue-progress">0%</strong></div><div class="objective-icon" id="objective-icon">A</div><div class="team-score red"><strong id="red-progress">0%</strong><span id="red-rounds">○ ○</span></div></div><div class="objective-track"><div id="objective-fill"></div><div id="track-marks"></div></div><div id="objective-status"></div></div><div id="boss-bar" class="boss-bar hidden"></div>
  <div id="team-list" class="team-list"></div><div id="kill-feed" class="kill-feed"></div><div id="nameplates"></div><div id="objective-marker" class="world-marker"><span>◇</span><strong>ATTACK</strong><small>0m</small></div>
  <div id="crosshair" class="crosshair"><i></i><i></i><i></i><i></i><b></b></div><div id="hitmarker" class="hitmarker">×</div><div id="damage-overlay"></div><div id="scope" class="scope hidden"><div></div></div>
  <div id="announcement" class="announcement"></div><div id="status-effects" class="status-effects"></div>
  <div class="player-panel"><img id="hud-portrait" alt=""><div class="player-health"><div><strong id="health-number">200</strong><span id="max-health">/ 200</span><small id="hud-hero">RANGER</small></div><div class="health-track" id="health-track"></div><div id="extra-resource"></div><small id="hud-name"></small></div></div>
  <div class="ultimate-panel"><div id="ultimate-ring"><span id="ultimate-percent">0</span><small id="ultimate-key">Q</small></div><label id="ultimate-label">TACTICAL VISOR</label></div>
  <div class="weapon-panel"><div class="ammo"><strong id="ammo">30</strong><span id="ammo-max">/ 30</span><small id="weapon-name">PULSE RIFLE</small></div><div class="ability-bar" id="ability-bar"></div></div>
  <div class="hud-bottom"><span><kbd>H</kbd> CHANGE HERO</span><span><kbd>TAB</kbd> SCOREBOARD</span><span><kbd>R</kbd> RELOAD</span><span><kbd>V</kbd> MELEE</span><span><kbd>T</kbd> COMMS</span><span><kbd>ENTER</kbd> CHAT</span><span id="connection-label">LOCAL</span></div>
  <div id="death-screen" class="death-screen hidden"><span id="killed-by">ELIMINATED</span><h2>BACK IN <b id="respawn-time">8</b></h2><p><kbd>H</kbd> Change hero while you wait</p></div>
</div>
<div id="toast" class="toast hidden" role="status"></div>
<div id="captions" class="captions"></div>
<div id="spectator" class="spectator hidden"><span id="spectator-label">SPECTATING</span><strong id="spectating-name"></strong><small id="spectator-help">LEFT / RIGHT CLICK: SWITCH PLAYER · SPACE: CHASE CAMERA</small></div>
<div id="center-feed" class="center-feed"></div><div id="damage-dir" class="damage-dir"></div>
<div id="comms-wheel" class="comms-wheel hidden">${COMMS.map((c,i)=>`<span data-sector="${i}" style="--a:${i*45}deg">${c}</span>`).join('')}<b>T</b></div>
<div id="cosmetic-wheel" class="comms-wheel hidden">${['SPRAY','VOICE LINE','EMOTE','HELLO'].map((c,i)=>`<span data-sector="${i}" style="--a:${i*90}deg">${c}</span>`).join('')}<b>G</b></div>
<div id="chat" class="chat"><div id="chat-log"></div><input id="chat-input" class="hidden" maxlength="120" placeholder="Team chat · Enter to send · Esc to cancel"></div>
<div id="modal-layer" class="modal-layer hidden"></div>
<div id="scoreboard" class="scoreboard hidden"></div>
<div id="results" class="results hidden"></div>
<div id="potg" class="potg hidden"><span>PLAY OF THE GAME</span><strong id="potg-name"></strong><small id="potg-hero"></small><p>CLICK OR PRESS SPACE TO SKIP</p></div>
`;
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
applyPrefs();
function toast(message:string){$('toast').textContent=message;$('toast').classList.remove('hidden');toastUntil=performance.now()+4500;}
let filter='all';
function heroCards(){return ROSTER.filter(h=>filter==='all'||h.role===filter).map(h=>`<button class="hero-card ${h.id===selectedHero?'selected':''}" data-hero="${h.id}" style="--hero-color:${h.color}" aria-label="Choose ${h.name}, ${h.role}" aria-pressed="${h.id===selectedHero}"><span class="card-role">${roleIcon(h.role)}</span><img src="${portraits[h.id]}" alt=""><strong>${h.name}</strong><i></i></button>`).join('');}
function updateHero(){const h=HEROES[selectedHero];$('hero-cards').innerHTML=heroCards();$('feature-role').innerHTML=`${roleIcon(h.role)} ${h.role.toUpperCase()} <span> / ${h.health} HP</span>`;$('feature-name').textContent=h.name;$('feature-title').textContent=h.title;$('feature-description').textContent=h.description;save('frontline-hero',selectedHero);}
function updateMap(){const set=MAP_SETS[mapId],choices=mapsForMode(mode);$('map-name').textContent=set.name;$('map-location').textContent=set.location;$('map-stages').textContent=set.stages.length>1?set.stages.map(id=>MAPS[id].stage).join(' · '):`${choices.indexOf(set)+1} OF ${choices.length}`;}
// Arcade options are encoded as "mode:map" because they reuse the Control maps.
function chooseMap(value:string){const [arcade,id]=value.includes(':')?value.split(':'):['',value];mapId=id;mode=(arcade||MAP_SETS[id].mode) as Mode;$<HTMLSelectElement>('mode-select').value=value;simulation=new Simulation({mode,mapId,difficulty});state=simulation.state;updateMap();}
function pickMap(step:number){const choices=mapsForMode(mode),i=choices.findIndex(m=>m.id===mapId),next=choices[(i+step+choices.length)%choices.length].id;chooseMap(ARCADE.includes(mode)?`${mode}:${next}`:next);}
updateHero();careerLine();
$('hero-cards').addEventListener('click',e=>{const button=(e.target as HTMLElement).closest<HTMLButtonElement>('[data-hero]');if(button){selectedHero=button.dataset.hero!;updateHero();}});
document.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter!;document.querySelectorAll('[data-filter]').forEach(el=>el.classList.toggle('active',(el as HTMLElement).dataset.filter===filter));updateHero();});
$('mode-select').addEventListener('change',e=>chooseMap((e.target as HTMLSelectElement).value));
$('map-prev').onclick=()=>pickMap(-1);$('map-next').onclick=()=>pickMap(1);$<HTMLSelectElement>('mode-select').value=mapId;updateMap();
$('difficulty-select').addEventListener('change',e=>difficulty=(e.target as HTMLSelectElement).value as GameOptions['difficulty']);
$('rules-select').addEventListener('change',e=>rules=(e.target as HTMLSelectElement).value);
function hideModal(){$('modal-layer').classList.add('hidden');heroOpen=false;settingsOpen=false;helpOpen=false;assembleOpen=false;}
function modal(content:string){$('modal-layer').innerHTML=`<div class="modal">${content}</div>`;$('modal-layer').classList.remove('hidden');}
function syncHudHero(){const a=state.actors.find(a=>a.id===playerId);if(!a)return;const h=HEROES[a.heroId];$('hud-portrait').setAttribute('src',h.hidden?portraits[h.id]:studio.portrait(h.id,{skin:a.skin,golden:a.golden}));$('hud-hero').textContent=h.name;$('hud-name').textContent=a.name;$('weapon-name').textContent=h.weapon.name.toUpperCase();$('ultimate-label').textContent=h.ultimate.name.toUpperCase();$('ability-bar').innerHTML=[h.alt,h.shift,h.e].map((ab,i)=>`<div class="ability-box" id="ability-${i}" title="${esc(ab.name+': '+ab.description)}">${abilityIcon(ab.id)}<strong></strong><small>${['M2','SHIFT','E'][i]}</small><label>${ab.name}</label></div>`).join('');}
let callouts=0;
function enterGame(){callouts=0;fire=0;fireStats={damage:0,healing:0,eliminations:0,objective:0,deaths:0};controls.inMatch=true;predictor.reset();menu=false;paused=false;ended=false;highlights.reset();replay=null;hideModal();$('menu').classList.add('hidden');$('hud').classList.remove('hidden');$('results').classList.add('hidden');$('scoreboard').classList.add('hidden');audio.start();audio.reset();renderer.reset();lastEvent=0;accumulator=0;const p=state.actors.find(a=>a.id===playerId)!;controls.yaw=p.yaw;controls.pitch=p.pitch;syncHudHero();renderer.spectate='';$('killed-by').textContent='ELIMINATED';if(state.match.phase==='prepare'&&state.match.mode!=='practice'&&!spectating)assemble();else void controls.lock();}
function disconnect(){link.close();link=new Network();online=false;spectating=false;renderer.chase=false;$('spectator').classList.add('hidden');}
function startLocal(practice=false){disconnect();playerId='player';const options:GameOptions={mode:practice?'practice':mode,mapId:practice?'range':mapId,difficulty:rules==='competitive'&&!practice?rankedDifficulty():difficulty,seed:Math.floor(Math.random()*1e9),...ruleOptions()};
  const look=collection.look(selectedHero);simulation=new Simulation(options);simulation.addPlayer(playerId,prefs.name,selectedHero,0);simulation.setLook(playerId,look);simulation.fillBots();state=simulation.state;recorder.start(options,{id:playerId,name:prefs.name,heroId:selectedHero,look});enterGame();}
$('play').onclick=()=>startLocal();$('practice').onclick=()=>startLocal(true);
function returnMenu(){replayView=null;controls.inMatch=false;menu=true;paused=false;ended=false;disconnect();controls.unlock();hideModal();$('hud').classList.add('hidden');$('results').classList.add('hidden');$('menu').classList.remove('hidden');$('scoreboard').classList.add('hidden');simulation=new Simulation({mode,mapId,difficulty});state=simulation.state;renderer.reset();updateHero();careerLine();}
function resume(){paused=false;hideModal();void controls.lock();}
function inviteMarkup(){return link instanceof DirectHost?`<div class="invite"><h3>INVITE A PLAYER <span>${link.players} / 12 PLAYERS</span></h3><label class="setting">PASTE THEIR JOIN CODE<textarea id="invite-code" rows="3" spellcheck="false" placeholder="FP1.…"></textarea></label><button id="make-reply" class="secondary">CREATE REPLY CODE</button><label class="setting hidden" id="reply-wrap">SEND THIS REPLY CODE BACK<textarea id="reply-out" rows="3" readonly></textarea></label><button id="copy-reply" class="text-button hidden">COPY REPLY CODE</button><div id="invite-error" class="form-error" role="alert"></div></div>`:link.room&&!(link instanceof DirectClient)?`<div class="room-code">ROOM <b>${link.room}</b><button id="copy-room" class="text-button">COPY INVITE</button></div>`:'';}
function copyText(text:string,done:string){navigator.clipboard?.writeText(text).then(()=>toast(done)).catch(()=>toast('Select the code and copy it manually.'));}
function pause(){if(menu||ended||heroOpen||settingsOpen||helpOpen)return;assembleOpen=false;paused=true;modal(`<span class="eyebrow">${link.hosting?'HOSTING A DIRECT MATCH':online?'LIVE MULTIPLAYER MATCH':'MATCH PAUSED'}</span><h2>TAKE A BREATHER.</h2><p>${online?'The match continues while this menu is open.':'Your match will continue when you return.'}</p><button id="resume" class="primary">RETURN TO MATCH →</button><button id="pause-settings" class="secondary">SETTINGS</button><button id="leave" class="subtle">${link.hosting?'END MATCH FOR EVERYONE':'LEAVE MATCH'}</button>${online?inviteMarkup():''}`);$('resume').onclick=resume;$('pause-settings').onclick=openSettings;$('leave').onclick=returnMenu;
  if(online&&document.getElementById('copy-room'))$('copy-room').onclick=()=>{const invite=new URL(location.href);invite.searchParams.set('room',link.room);copyText(invite.href,'Invite link copied.');};
  if(link instanceof DirectHost){const host=link;$('make-reply').onclick=async()=>{const button=$<HTMLButtonElement>('make-reply');button.disabled=true;$('invite-error').textContent='';try{const reply=await host.accept($<HTMLTextAreaElement>('invite-code').value);$<HTMLTextAreaElement>('reply-out').value=reply;$('reply-wrap').classList.remove('hidden');$('copy-reply').classList.remove('hidden');$<HTMLTextAreaElement>('reply-out').select();copyText(reply,'Reply code copied. Send it to the joining player.');}catch(error){$('invite-error').textContent=String((error as Error).message);}button.disabled=false;};$('copy-reply').onclick=()=>copyText($<HTMLTextAreaElement>('reply-out').value,'Reply code copied.');}
}
controls.onPause=pause;
controls.onWheel=(open,sector,kind)=>{const wheel=kind==='comms'?'comms-wheel':'cosmetic-wheel';$(wheel).classList.toggle('hidden',!open||menu||ended);document.querySelectorAll<HTMLElement>(`#${wheel} [data-sector]`).forEach(el=>el.classList.toggle('active',Number(el.dataset.sector)===sector));};
controls.onComms=sendComms;controls.onCosmetic=sendCosmetic;controls.onChat=openChat;
audio.onCaption=(speaker,text)=>{if(!prefs.subtitles||menu)return;const box=$('captions'),line=document.createElement('div');line.innerHTML=`<b>${esc(speaker)}:</b> ${esc(text[0].toUpperCase()+text.slice(1))}`;box.append(line);while(box.children.length>2)box.firstElementChild!.remove();setTimeout(()=>line.remove(),3200);};
$<HTMLInputElement>('chat-input').addEventListener('keydown',e=>{const input=e.target as HTMLInputElement;if(e.key==='Enter'){const text=input.value.trim();if(text){const me=state.actors.find(a=>a.id===playerId);if(online)link.chat(text);else chatLine(me?.name??prefs.name,text,false,me?.heroId);}input.blur();input.classList.add('hidden');}else if(e.key==='Escape'){input.blur();input.classList.add('hidden');}e.stopPropagation();});
canvas.addEventListener('click',()=>{if(!menu&&!ended&&!paused&&!assembleOpen&&!heroOpen&&!settingsOpen&&!document.pointerLockElement)void controls.lock();});
controls.onScore=held=>{scoreboard=held;$('scoreboard').classList.toggle('hidden',!held||menu||ended);if(held&&!menu)renderScoreboard();};
function showHeroDetails(inMatch=false){heroOpen=true;if(inMatch){paused=true;controls.unlock();}const current=state.actors.find(a=>a.id===playerId);const h=HEROES[selectedHero];
  modal(`<button class="close" id="close-heroes" aria-label="Close hero selection">×</button><span class="eyebrow">${inMatch?'CHANGE HERO · IN SPAWN OR WHILE ELIMINATED':'MEET YOUR HERO'}</span><div class="hero-detail-top"><img src="${portraits[h.id]}" alt="${h.name}"><div><span class="role-tag">${roleIcon(h.role)} ${h.role.toUpperCase()}</span><h2>${h.name}</h2><p>${h.description}</p><div class="hero-stats"><b>${h.health}<small>HEALTH</small></b><b>${h.armor}<small>ARMOR</small></b><b>${h.shields}<small>SHIELDS</small></b></div></div></div><div class="kit"><div><kbd>M1</kbd><strong>${h.weapon.name}</strong><p>${h.weapon.type==='heal'?'Restore an ally’s health with primary fire.':`${h.weapon.damage} damage · ${h.weapon.ammo<0?'Unlimited ammo':h.weapon.ammo+' ammo'}`}</p></div>${[h.alt,h.shift,h.e,h.ultimate].map((ab,i)=>`<div><kbd>${['M2','SHIFT','E','Q'][i]}</kbd><strong>${ab.name}</strong><p>${ab.description}</p></div>`).join('')}</div><p class="passive">${h.passive}</p><div class="modal-roster">${ROSTER.map(hh=>`<button data-pick="${hh.id}" class="${hh.id===selectedHero?'active':''}" style="--hero-color:${hh.color}">${roleIcon(hh.role)} ${hh.name}</button>`).join('')}</div>${inMatch?`<button class="primary" id="confirm-hero">${current&&baseHeroId(current)===h.id?'RETURN TO MATCH':'DEPLOY AS '+h.name} →</button>`:''}`);
  $('close-heroes').onclick=()=>{hideModal();if(inMatch)resume();};document.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach(b=>b.onclick=()=>{selectedHero=b.dataset.pick!;updateHero();showHeroDetails(inMatch);});
  if(inMatch)$('confirm-hero').onclick=()=>{if(current&&baseHeroId(current)!==selectedHero){if(!switchTo(selectedHero)){toast('Return to your spawn room or wait until eliminated to change heroes.');return;}syncHudHero();}resume();};
}
$('hero-detail').onclick=()=>showHeroDetails();controls.onHero=()=>{if(!menu&&!ended&&!spectating){if(heroOpen)resume();else{const me=state.actors.find(a=>a.id===playerId);selectedHero=me?baseHeroId(me):selectedHero;showHeroDetails(true);}}};
// Team chat and the communication wheel. Solo matches show messages locally; bots react to comms in the simulation.
function chatLine(from:string,text:string,comms:boolean,hero?:string){const log=$('chat-log'),line=document.createElement('div');line.className=comms?'comms':'';line.innerHTML=`${hero&&HEROES[hero]?`<img src="${portraits[baseHeroId({heroId:hero})]}" alt="">`:''}<b>${esc(from)}</b> ${esc(text)}`;log.append(line);while(log.children.length>6)log.firstElementChild!.remove();setTimeout(()=>line.classList.add('faded'),8000);}
// Changes hero in a match and applies the look equipped for that hero; local changes are recorded for replays.
function switchTo(id:string){const look=collection.look(id);if(online){link.changeHero(id,look);return true;}if(!simulation.switchHero(playerId,id))return false;recorder.action('hero',id);simulation.setLook(playerId,look);recorder.action('look',JSON.stringify(look));return true;}
// Cosmetics wheel: spray (up), voice line (right), emote (down), hello (left), using what this hero has equipped.
function sendCosmetic(sector:number){
  const me=state.actors.find(a=>a.id===playerId);if(!me||spectating)return;if(sector===3){sendComms(COMMS.indexOf('HELLO'));return;}
  const hero=baseHeroId(me),e=collection.equipped(hero),[kind,value]=([['spray',`spray:${hero}:${e.spray}`],['voice',e.voice],['emote',e.emote]] as const)[sector];
  if(online){link.cosmetic(kind,value);return;}
  if(kind==='spray')simulation.spray(playerId,value);else if(kind==='voice')simulation.voice(playerId,value);else simulation.emote(playerId,value);recorder.action(kind,value);
}
function sendComms(sector:number){const call=COMMS[sector],me=state.actors.find(a=>a.id===playerId);if(!call||!me)return;callouts++;const text=call==='ULTIMATE STATUS'?(me.ult>=100?'MY ULTIMATE IS READY':`ULTIMATE CHARGING: ${Math.floor(me.ult)}%`):call;
  if(online)link.chat(call==='ULTIMATE STATUS'?text:call,call!=='ULTIMATE STATUS');else{simulation.comms(playerId,call);recorder.action('comms',call);chatLine(me.name,text,true,me.heroId);audio.say(text.toLowerCase(),1.1,1.05,me.name,me.heroId);}}
function openChat(){if(menu||ended)return;const input=$<HTMLInputElement>('chat-input');input.classList.remove('hidden');input.value='';input.focus();}
// Assemble your team: pick a hero during the preparation countdown while seeing your team's composition.
function assembleTeam(){const me=state.actors.find(a=>a.id===playerId);if(!me)return '';return state.actors.filter(a=>a.team===me.team).map(a=>{const h=HEROES[baseHeroId(a)];return `<div class="${a.id===playerId?'self':''}"><img src="${portraits[h.id]}" alt=""><span>${roleIcon(h.role)} ${h.name}</span><small>${esc(a.name)}${a.bot?' · BOT':''}</small></div>`;}).join('');}
function assemble(){
  assembleOpen=true;const me=state.actors.find(a=>a.id===playerId)!;const taken=new Set(state.actors.filter(a=>a.team===me.team&&!a.bot&&a.id!==playerId).map(a=>baseHeroId(a)));
  modal(`<span class="eyebrow">ASSEMBLE YOUR TEAM · <b id="assemble-timer">${Math.ceil(state.match.phaseTimer)}</b></span><h2>${state.match.mode==='horde'?'HOLD THE GATE':state.match.mode==='control'?'TAKE THE OBJECTIVE':me.team===state.match.attacker?'ATTACK':'DEFEND'}</h2><div class="assemble"><div class="assemble-team" id="assemble-team">${assembleTeam()}</div><div class="assemble-roles">${(['tank','damage','support'] as const).map(role=>`<div><h3>${roleIcon(role)} ${role.toUpperCase()}</h3><div class="assemble-heroes">${ROSTER.filter(h=>h.role===role).map(h=>`<button data-assemble="${h.id}" class="${baseHeroId(me)===h.id?'active':''}" ${taken.has(h.id)?'disabled':''} style="--hero-color:${h.color}" title="${h.name}"><img src="${portraits[h.id]}" alt=""><span>${h.name}</span></button>`).join('')}</div></div>`).join('')}</div></div><button id="assemble-ready" class="primary">READY →</button>`);
  document.querySelectorAll<HTMLButtonElement>('[data-assemble]').forEach(b=>b.onclick=()=>{const id=b.dataset.assemble!;selectedHero=id;save('frontline-hero',id);switchTo(id);syncHudHero();assemble();});
  $('assemble-ready').onclick=()=>{hideModal();void controls.lock();};
}
function openSettings(){settingsOpen=true;modal(`<button id="close-settings" class="close" aria-label="Close settings">×</button><span class="eyebrow">MAKE IT YOURS</span><h2>SETTINGS</h2><label class="setting">PLAYER NAME<input id="player-name" maxlength="20" value="${esc(prefs.name)}"></label><label class="setting">MOUSE SENSITIVITY <output id="sensitivity-value">${prefs.sensitivity.toFixed(2)}</output><input id="sensitivity" type="range" min="0.2" max="3" step="0.05" value="${prefs.sensitivity}"></label><label class="setting">FIELD OF VIEW <output id="fov-value">${prefs.fov}°</output><input id="fov" type="range" min="65" max="110" value="${prefs.fov}"></label><label class="setting">MASTER VOLUME <output id="volume-value">${prefs.volume}%</output><input id="volume" type="range" min="0" max="100" value="${prefs.volume}"></label><label class="setting">GRAPHICS<select id="quality"><option value="0">Performance · no shadows</option><option value="1">Balanced</option><option value="2">High quality</option></select></label>
  <div class="setting-grid"><label class="setting">VOICE CALLOUTS<select id="voice"><option value="1">On</option><option value="0">Off</option></select></label><label class="setting">SUBTITLES<select id="subtitles"><option value="1">On</option><option value="0">Off</option></select></label><label class="setting">INVERT LOOK<select id="invertY"><option value="0">Off</option><option value="1">On</option></select></label>
  <label class="setting">CROSSHAIR<select id="crosshair-style"><option value="cross">Cross</option><option value="dot">Dot</option><option value="circle">Circle</option><option value="crossdot">Cross + dot</option></select></label><label class="setting">CROSSHAIR COLOUR<select id="crosshair-color"><option value="#ffffff">White</option><option value="#7dff8a">Green</option><option value="#ffe25e">Yellow</option><option value="#5ef0ff">Cyan</option><option value="#ff6bf2">Magenta</option></select></label>
  <label class="setting">ENEMY COLOUR<select id="enemy-color"><option value="#ff7267">Red (default)</option><option value="#ff4fd8">Magenta</option><option value="#ff9f1c">Orange</option><option value="#f5e14b">Yellow</option></select></label><label class="setting">CONTROLLER LOOK <output id="pad-value">${prefs.pad.toFixed(1)}</output><input id="pad" type="range" min="1" max="6" step="0.1" value="${prefs.pad}"></label></div>
  <h3 class="settings-heading">KEY BINDINGS <button id="reset-bindings" class="text-button">RESET</button></h3><div class="bindings">${(Object.keys(ACTIONS) as Action[]).map(k=>`<div><span>${ACTIONS[k][0]}</span><button data-bind="${k}">${keyLabel(prefs.bindings[k])}</button></div>`).join('')}</div>
  <p class="muted">Settings are saved on this browser. Controllers: left stick moves, right stick aims, triggers fire, bumpers use abilities, face buttons jump · crouch · reload · ultimate.</p>`);
  $('quality').setAttribute('value',String(prefs.quality));($('quality') as HTMLSelectElement).value=String(prefs.quality);
  for(const key of ['sensitivity','fov','volume'] as const)$<HTMLInputElement>(key).oninput=e=>{prefs[key]=Number((e.target as HTMLInputElement).value);$(key+'-value').textContent=key==='sensitivity'?prefs[key].toFixed(2):`${prefs[key]}${key==='fov'?'°':'%'}`;applyPrefs();save('frontline-settings',prefs);};
  $<HTMLSelectElement>('quality').onchange=e=>{prefs.quality=Number((e.target as HTMLSelectElement).value);renderer.setQuality(prefs.quality);save('frontline-settings',prefs);};
  $<HTMLInputElement>('player-name').onchange=e=>{prefs.name=(e.target as HTMLInputElement).value.trim().slice(0,20)||'PLAYER';save('frontline-settings',prefs);};
  const choose=(id:string,value:string,apply:(v:string)=>void)=>{const el=$<HTMLSelectElement>(id);el.value=value;el.onchange=()=>{apply(el.value);save('frontline-settings',prefs);applyPrefs();};};
  choose('voice',prefs.voice?'1':'0',v=>prefs.voice=v==='1');choose('subtitles',prefs.subtitles?'1':'0',v=>prefs.subtitles=v==='1');choose('invertY',prefs.invertY?'1':'0',v=>prefs.invertY=v==='1');choose('crosshair-style',prefs.crosshair,v=>prefs.crosshair=v);choose('crosshair-color',prefs.crosshairColor,v=>prefs.crosshairColor=v);choose('enemy-color',prefs.enemyColor,v=>prefs.enemyColor=v);
  $<HTMLInputElement>('pad').oninput=e=>{prefs.pad=Number((e.target as HTMLInputElement).value);$('pad-value').textContent=prefs.pad.toFixed(1);save('frontline-settings',prefs);applyPrefs();};
  // Rebinding: click an action, then press the new key (Escape cancels).
  document.querySelectorAll<HTMLButtonElement>('[data-bind]').forEach(b=>b.onclick=()=>{b.textContent='PRESS A KEY';const listen=(e:KeyboardEvent)=>{e.preventDefault();e.stopPropagation();window.removeEventListener('keydown',listen,true);if(e.code!=='Escape'){prefs.bindings[b.dataset.bind as Action]=e.code;save('frontline-settings',prefs);applyPrefs();}b.textContent=keyLabel(prefs.bindings[b.dataset.bind as Action]);};window.addEventListener('keydown',listen,true);});
  $('reset-bindings').onclick=()=>{prefs.bindings=defaultBindings();save('frontline-settings',prefs);applyPrefs();openSettings();};
  $('close-settings').onclick=()=>{settingsOpen=false;hideModal();if(!menu)pause();};
}
$('settings-button').onclick=openSettings;
function customLabel(){$('custom-button').innerHTML=`CUSTOM GAME${customised()?' <b class="custom-on">ON</b>':''} <span>↗</span>`;}
function openCustom(){
  const pick=(id:string,label:string,options:[string,string][],value:unknown)=>`<label class="setting">${label}<select id="${id}">${options.map(([v,t])=>`<option value="${v}" ${String(value)===v?'selected':''}>${t}</option>`).join('')}</select></label>`;
  const scale=(id:string,label:string,value:number,steps:number[])=>pick(id,label,steps.map(n=>[String(n),`${Math.round(n*100)}%`]),value);
  modal(`<button class="close" id="close-custom" aria-label="Close custom game">×</button><span class="eyebrow">YOUR RULES</span><h2>CUSTOM GAME</h2><p>Applies to solo matches, matches you host, and new server rooms you create.</p><div class="setting-grid">
    ${pick('c-team','PLAYERS PER TEAM',[1,2,3,4,5,6].map(n=>[String(n),`${n}v${n}`]),custom.teamSize)}${pick('c-bots','FILL EMPTY SLOTS WITH BOTS',[['true','Yes'],['false','No']],custom.bots)}
    ${scale('c-respawn','RESPAWN TIME',custom.respawnScale,[.25,.5,1,1.5,2,3])}${scale('c-ult','ULTIMATE CHARGE',custom.ultScale,[.5,1,1.5,2,3,5])}
    ${scale('c-damage','DAMAGE',custom.damageScale,[.5,.75,1,1.5,2,3])}${scale('c-heal','HEALING',custom.healScale,[.5,.75,1,1.5,2,3])}${scale('c-cooldown','ABILITY COOLDOWNS',custom.cooldownScale,[.25,.5,.75,1,1.5,2])}</div>
    <div class="lan-buttons">${Object.keys(PRESETS).map(name=>`<button class="secondary" data-preset="${name}">${name}</button>`).join('')}</div>
    <button id="custom-reset" class="secondary">RESET TO STANDARD</button><button id="custom-done" class="primary">DONE →</button>`);
  const apply=()=>{custom.teamSize=Number($<HTMLSelectElement>('c-team').value);custom.bots=$<HTMLSelectElement>('c-bots').value==='true';custom.respawnScale=Number($<HTMLSelectElement>('c-respawn').value);custom.ultScale=Number($<HTMLSelectElement>('c-ult').value);custom.damageScale=Number($<HTMLSelectElement>('c-damage').value);custom.healScale=Number($<HTMLSelectElement>('c-heal').value);custom.cooldownScale=Number($<HTMLSelectElement>('c-cooldown').value);save('frontline-custom',custom);customLabel();};
  for(const id of ['c-team','c-bots','c-respawn','c-ult','c-damage','c-heal','c-cooldown'])$(id).onchange=apply;
  document.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach(b=>b.onclick=()=>{Object.assign(custom,CUSTOM_DEFAULT,PRESETS[b.dataset.preset!]);save('frontline-custom',custom);customLabel();openCustom();toast(`${b.dataset.preset} rules set.`);});
  $('custom-reset').onclick=()=>{Object.assign(custom,CUSTOM_DEFAULT);save('frontline-custom',custom);customLabel();openCustom();};
  $('custom-done').onclick=hideModal;$('close-custom').onclick=hideModal;
}
$('custom-button').onclick=openCustom;customLabel();
$('gallery-button').onclick=()=>openGallery(gallery,selectedHero);boxBadge();renderer.sprayArt=id=>sprayCanvas(id,portraits);
$('help-button').onclick=()=>{helpOpen=true;modal(`<button class="close" id="close-help" aria-label="Close instructions">×</button><span class="eyebrow">WELCOME TO FRONTLINE</span><h2>PLAY YOUR PART.</h2><p>Two tanks create space. Two damage heroes secure eliminations. Two supports keep the team alive. Stay together and play the objective.</p><div class="controls-grid">${[['W A S D','Move'],['MOUSE','Aim'],['M1 / M2','Primary / secondary'],['SPACE','Jump'],['SHIFT','Movement ability'],['E','Utility ability'],['Q','Ultimate'],['R','Reload'],['V / F','Quick melee'],['CTRL','Crouch'],['H','Change hero'],['TAB','Scoreboard'],['ESC','Pause / release mouse'],['1 / 2','Solace staff / blaster'],['T (HOLD)','Communication wheel'],['ENTER','Team chat']].map(([key,label])=>`<div><kbd>${key}</kbd><span>${label}</span></div>`).join('')}</div><p class="muted">Abilities charge during combat. Health packs are scattered across the map. Change heroes in your spawn room or after being eliminated.</p>`);$('close-help').onclick=()=>hideModal();};
function attach(next:Link){link=next;link.onChat=m=>{chatLine(m.from,m.text,m.comms,m.hero);if(m.comms)audio.say(m.text.toLowerCase(),1.05,1.05,m.from,m.hero);};link.onDisconnect=reason=>{if(!menu)returnMenu();toast(reason);};link.onHeroResult=success=>{if(!success)toast('Hero unavailable. Change in your spawn room or while eliminated.');else syncHudHero();};link.onEndorsed=m=>{collection.receiveEndorsement(m.kind);careerLine();toast(`${m.from} ENDORSED YOU · ${(ENDORSEMENTS[m.kind as Endorsement]??'').toUpperCase()}`);};}
// Spectators follow a player: their view, HUD, and death cam stand in for your own.
let spectating=false,followIndex=0,lastSpectateInput={fire:false,alt:false,jump:false};
function joinOnline(next:Link,message:string){attach(next);online=true;spectating=!!link.spectator;playerId=spectating?(link.state?.actors[0]?.id??''):link.playerId;state=link.state!;$('spectator').classList.toggle('hidden',!spectating);$('spectator-label').textContent='SPECTATING';$('spectator-help').textContent='LEFT / RIGHT CLICK: SWITCH PLAYER · SPACE: CHASE CAMERA';enterGame();toast(spectating?'Spectating. Click to switch players.':message);}
function lanName(){prefs.name=$<HTMLInputElement>('lan-name').value.trim().slice(0,20)||'PLAYER';save('frontline-settings',prefs);return prefs.name;}
function lanModal(){
  const server=serverAvailable();
  modal(`<button class="close" id="close-lan" aria-label="Close multiplayer">×</button><span class="eyebrow">SQUAD UP</span><h2>PLAY TOGETHER</h2><p>Up to 12 players. Empty slots are filled with bots, and new matches use your selected mode and difficulty.</p><label class="setting">YOUR NAME<input id="lan-name" maxlength="20" value="${esc(prefs.name)}"></label><label class="check"><input type="checkbox" id="lan-spectate"> JOIN AS A SPECTATOR <small>Watch without taking a hero slot</small></label><label class="check"><input type="checkbox" id="lan-internet" ${directNetwork.internet?'checked':''}> ALLOW INTERNET CONNECTIONS <small>Direct Connect only. Uses a public STUN server (Google) to find each player’s public address; both players must enable it.</small></label>
  <section class="lan-option"><h3>DIRECT CONNECT <small>NO SERVER NEEDED</small></h3><p class="muted">One player hosts from their browser. Each joining player sends the host a join code and pastes the host’s reply. Works on the same network; enable internet connections below to try across networks.</p><div class="lan-buttons"><button id="host-direct" class="primary">HOST A MATCH →</button><button id="join-direct" class="secondary">JOIN A MATCH</button></div>
  <div id="direct-join" class="hidden"><label class="setting">1 · SEND THIS JOIN CODE TO THE HOST<textarea id="join-code" rows="3" readonly spellcheck="false"></textarea></label><button id="copy-join" class="text-button">COPY JOIN CODE</button><label class="setting">2 · PASTE THE HOST’S REPLY CODE<textarea id="reply-code" rows="3" spellcheck="false" placeholder="FP1.…"></textarea></label><button id="connect-direct" class="primary">CONNECT →</button></div></section>
  ${server?`<section class="lan-option"><h3>SERVER ROOM <small>FRONTLINE SERVER</small></h3><label class="setting">ROOM CODE <small>Leave blank to create a room</small><input id="room-input" maxlength="12" placeholder="E.G. ALPHA6" value="${esc(new URLSearchParams(location.search).get('room')??'')}"></label><button id="join-lan" class="secondary">JOIN SERVER ROOM →</button></section>`:''}
  <div id="lan-error" class="form-error" role="alert"></div>`);
  $<HTMLInputElement>('lan-internet').onchange=e=>{directNetwork.internet=(e.target as HTMLInputElement).checked;};
  $('close-lan').onclick=()=>{if(link instanceof DirectClient&&!online)link.close();hideModal();};
  const fail=(error:unknown)=>{$('lan-error').textContent=String((error as Error).message);};
  $('host-direct').onclick=()=>{try{const host=new DirectHost({mode,mapId,difficulty,...ruleOptions()},selectedHero,lanName(),collection.look(selectedHero));host.onPeers=count=>toast(`${count} of 12 players connected.`);joinOnline(host,'Hosting. Press Esc to invite players.');}catch(error){fail(error);}};
  $('join-direct').onclick=async()=>{const button=$<HTMLButtonElement>('join-direct');button.disabled=true;$('lan-error').textContent='';try{const client=new DirectClient();attach(client);const code=await client.invite();$<HTMLTextAreaElement>('join-code').value=code;$('direct-join').classList.remove('hidden');$<HTMLTextAreaElement>('join-code').select();copyText(code,'Join code copied. Send it to the host.');}catch(error){fail(error);}button.disabled=false;};
  $('copy-join').onclick=()=>copyText($<HTMLTextAreaElement>('join-code').value,'Join code copied.');
  $('connect-direct').onclick=async()=>{const button=$<HTMLButtonElement>('connect-direct');if(!(link instanceof DirectClient))return;button.disabled=true;button.textContent='CONNECTING…';$('lan-error').textContent='';try{await link.connect($<HTMLTextAreaElement>('reply-code').value,{mode,mapId,difficulty,...ruleOptions(),heroId:selectedHero,name:lanName(),spectator:$<HTMLInputElement>('lan-spectate').checked,look:collection.look(selectedHero)});joinOnline(link,'Connected to the host.');}catch(error){fail(error);button.disabled=false;button.textContent='CONNECT →';}};
  if(server)$('join-lan').onclick=async()=>{const btn=$<HTMLButtonElement>('join-lan'),network=new Network();network.onReconnecting=attempt=>toast(`Connection lost. Reconnecting (attempt ${attempt})…`);btn.disabled=true;btn.textContent='CONNECTING…';try{await network.join({mode,mapId,difficulty,...ruleOptions(),spectator:$<HTMLInputElement>('lan-spectate').checked,look:collection.look(selectedHero)},selectedHero,lanName(),$<HTMLInputElement>('room-input').value);joinOnline(network,`Joined room ${network.room}. Share this code with your team.`);}catch(error){fail(error);btn.disabled=false;btn.textContent='JOIN SERVER ROOM →';}};
}
$('lan-button').onclick=lanModal;
$('potg').onclick=()=>{if(replay)showResults();};window.addEventListener('keydown',e=>{if(replay&&(e.code==='Space'||e.code==='Escape')){e.preventDefault();showResults();}});
// Feed lines keep names and heroes: co-op attackers leave the arena before their line expires.
type FeedLine=GameState['events'][number]&{killer?:{name:string;hero:string;team:number};victim?:{name:string;hero:string;team:number}};
let feed:FeedLine[]=[],lastHudHero='';
const highlights=new Highlights(),predictor=new Predictor(),recorder=new Recorder();
// Replays of the last local match: playback re-simulates from the recorded inputs.
let lastRecording:Recording|null=null,replayView:{playback:Playback;speed:number;follow:number;acc:number;last:{fire:boolean;alt:boolean;jump:boolean;shift:boolean}}|null=null;let replay:{reel:Highlight;t:number}|null=null;
function renderScoreboard(){
  const local=state.actors.find(a=>a.id===playerId),team=local?.team??0;
  $('scoreboard').innerHTML=`<div class="scoreboard-title"><div><span class="eyebrow">${MAPS[state.match.mapId].name} / ${state.match.mode.toUpperCase()}</span><h2>TEAM OVERVIEW</h2></div><span><kbd>TAB</kbd> TO CLOSE</span></div>${(state.match.mode==='ffa'?[-1]:state.match.mode==='horde'?[team]:[team,1-team]).map(t=>`<section class="score-team ${t===team||t===-1?'friendly':'enemy'}"><h3>${t===-1?'ALL PLAYERS':t===team?'YOUR TEAM':'OPPONENTS'} <span>${t===-1?state.actors.length:state.actors.filter(a=>a.team===t).length} PLAYERS</span></h3><table><thead><tr><th>HERO / PLAYER</th><th>E</th><th>A</th><th>D</th><th>DAMAGE</th><th>HEALING</th><th>MITIGATED</th><th>ULT</th></tr></thead><tbody>${(t===-1?[...state.actors].sort((x,y)=>y.stats.eliminations-x.stats.eliminations):state.actors.filter(a=>a.team===t)).map(a=>`<tr class="${a.id===playerId?'self':''} ${!a.alive?'is-dead':''}"><td><img src="${portraits[a.heroId]}" alt=""><div><b>${esc(a.name)}${a.endorsement?` <i class="endorse-badge">◆ ${a.endorsement}</i>`:''}</b><small>${HEROES[a.heroId].name}${a.bot?' · BOT':''}</small></div></td><td>${a.stats.eliminations}</td><td>${a.stats.assists}</td><td>${a.stats.deaths}</td><td>${Math.round(a.stats.damage).toLocaleString()}</td><td>${Math.round(a.stats.healing).toLocaleString()}</td><td>${Math.round(a.stats.blocked).toLocaleString()}</td><td>${t===team||a.id===playerId?Math.floor(a.ult)+'%':'—'}</td></tr>`).join('')}</tbody></table></section>`).join('')}`;
}
// Medals rank the player against their own team for each stat, as in the original game.
type StatKey='eliminations'|'damage'|'healing'|'objective'|'blocked'|'assists'|'deaths';
function medal(a:GameState['actors'][number],key:StatKey){const values=state.actors.filter(p=>p.team===a.team).map(p=>p.stats[key]).sort((x,y)=>y-x),rank=values.indexOf(a.stats[key]);return a.stats[key]>0&&rank<3?['gold','silver','bronze'][rank]:'';}
function resultStats(a:GameState['actors'][number]){const rows:[string,StatKey,string][]=[['ELIMINATIONS','eliminations',String(a.stats.eliminations)],['ASSISTS','assists',String(a.stats.assists)],['DEATHS','deaths',String(a.stats.deaths)],['DAMAGE','damage',Math.round(a.stats.damage).toLocaleString()],['HEALING','healing',Math.round(a.stats.healing).toLocaleString()],['MITIGATED','blocked',Math.round(a.stats.blocked).toLocaleString()],['OBJECTIVE TIME','objective',Math.round(a.stats.objective)+'s']];
  return rows.map(([label,key,value])=>{const m=['deaths','assists'].includes(key)?'':medal(a,key);return `<div class="${m}"><b>${value}</b><span>${m?`<i class="medal ${m}"></i>`:''}${label}</span></div>`;}).join('');}
// End-of-match cards: the best performance in each category across both teams.
function topCards(team:number){const picks:[string,StatKey,(n:number)=>string][]=[['MOST ELIMINATIONS','eliminations',n=>String(n)],['MOST DAMAGE','damage',n=>Math.round(n).toLocaleString()],['MOST HEALING','healing',n=>Math.round(n).toLocaleString()],['MOST OBJECTIVE TIME','objective',n=>`${Math.round(n)}s`]];
  return picks.map(([title,key,format])=>{const best=state.actors.filter(p=>state.match.mode!=='horde'||p.team===team).sort((x,y)=>y.stats[key]-x.stats[key])[0];if(!best||best.stats[key]<=0)return '';const hero=HEROES[baseHeroId(best)];return `<div class="top-card ${best.team===team?'ally':'enemy'}" style="--hero-color:${hero.color}"><img src="${portraits[hero.id]}" alt=""><span>${title}</span><b>${format(best.stats[key])}</b><small>${esc(best.name)} · ${hero.name}</small></div>`;}).join('');}
function finish(){if(replayView){exitReplay();return;}if(ended)return;if(!online)lastRecording=recorder.stop();ended=true;paused=false;controls.unlock();hideModal();$('hud').classList.add('hidden');$('scoreboard').classList.add('hidden');
  const reel=highlights.finish();if(reel){replay={reel,t:0};const hero=reel.frames[reel.frames.length-1].actors.find(p=>p.id===reel.actor);$('potg-name').textContent=hero?.name??'';$('potg-hero').textContent=hero?HEROES[baseHeroId(hero)].name:'';$('potg').classList.remove('hidden');renderer.reset();const first=Math.max(0,...reel.frames[0].events.map(e=>e.id));renderer.skipEvents(first);audio.reset();audio.skip(first);return;}
  showResults();
}
function startReplay(){
  if(!lastRecording)return;replayView={playback:new Playback(lastRecording),speed:1,follow:0,acc:0,last:{fire:false,alt:false,jump:false,shift:false}};
  ended=false;menu=false;paused=false;$('results').classList.add('hidden');$('hud').classList.remove('hidden');$('spectator').classList.remove('hidden');$('spectator-label').textContent='MATCH REPLAY';$('spectator-help').textContent='CLICK: SWITCH PLAYER · SHIFT: SPEED · SPACE: CHASE CAMERA · ESC: EXIT';
  renderer.reset();audio.reset();lastEvent=0;feed=[];state=replayView.playback.sim.state;playerId=lastRecording.player.id;void controls.lock();
}
function exitReplay(){replayView=null;renderer.chase=false;playerId='player';ended=true;controls.unlock();$('spectator').classList.add('hidden');$('hud').classList.add('hidden');$('results').classList.remove('hidden');}
// Replay controls reuse the spectator banner: click to switch player, Shift for speed, Space for the chase camera.
function driveReplay(dt:number,input:Input){
  const r=replayView!;r.acc+=dt*r.speed;let steps=0;while(r.acc>=1/60&&steps<12){r.playback.step();r.acc-=1/60;steps++;}
  state=r.playback.sim.state;const people=state.actors;
  r.follow=(r.follow+(input.fire&&!r.last.fire?1:0)-(input.alt&&!r.last.alt?1:0)+people.length)%people.length;
  if(input.shift&&!r.last.shift)r.speed=r.speed>=4?1:r.speed*2;if(input.jump&&!r.last.jump)renderer.chase=!renderer.chase;
  r.last={fire:input.fire,alt:input.alt,jump:input.jump,shift:input.shift};
  const f=people[r.follow];playerId=f.id;$('spectating-name').textContent=`${f.name} · ${HEROES[f.heroId].name} · ${r.speed}× · ${Math.round(r.playback.progress*100)}%`;
  if(r.playback.done)exitReplay();
}
function showResults(){replay=null;$('potg').classList.add('hidden');const a=state.actors.find(a=>a.id===playerId)!;const won=state.match.winner===a.team,draw=state.match.winner===-1;
  if(!spectating){career.matches++;career.wins+=Number(won&&!draw);career.eliminations+=a.stats.eliminations;career.damage+=Math.round(a.stats.damage);career.healing+=Math.round(a.stats.healing);
  // Experience: a base award plus performance, scaled up for a win; the hero you finished on gets the match record.
  const before=level(career.xp),earned=Math.round((400+a.stats.eliminations*40+a.stats.assists*15+(a.stats.damage+a.stats.healing)*.15+a.stats.objective*4)*(won?1.5:draw?1.2:1));career.xp+=earned;
  const hero=baseHeroId(a),r=career.heroes[hero]??={matches:0,wins:0,time:0,eliminations:0,deaths:0,damage:0,healing:0};r.matches++;r.wins+=Number(won&&!draw);r.time+=state.match.time;r.eliminations+=a.stats.eliminations;r.deaths+=a.stats.deaths;r.damage+=Math.round(a.stats.damage);r.healing+=Math.round(a.stats.healing);
  let srNote='';
  if(rules==='competitive'&&state.match.mode!=='practice'&&state.match.mode!=='horde'){
    const team=state.actors.filter(p=>p.team===a.team),median=(k:'eliminations'|'damage'|'healing')=>[...team.map(p=>p.stats[k])].sort((x,y)=>x-y)[Math.floor(team.length/2)]||1;
    const performance=Math.max(-1,Math.min(1,((a.stats.eliminations/median('eliminations'))+(a.stats.damage+a.stats.healing)/(median('damage')+median('healing')))/2-1));
    if(!placed()){career.placements++;career.placementWins+=Number(won&&!draw);if(placed()){career.sr=Math.round(1700+career.placementWins*180+performance*150);srNote=`PLACED: ${tier(career.sr)[1]} · ${career.sr} SR`;}else srNote=`PLACEMENT ${career.placements} / 5`;}
    else{const change=draw?0:Math.round((won?25:-25)+performance*6);career.sr=Math.max(1,Math.min(5000,career.sr+change));srNote=`${change>=0?'+':''}${change} SR · ${tier(career.sr)[1]} ${career.sr}`;}
  }
  // Rewards: a loot box per level gained, competitive points for Competitive results, and endorsements from bots.
  const boxes=level(career.xp)-before;collection.grantBoxes(boxes);
  const points=rules==='competitive'&&state.match.mode!=='practice'&&state.match.mode!=='horde'?(draw?3:won?10:0):0;collection.addPoints(points);
  collection.decayEndorsements();const endorsedBy=botEndorsements(a,won&&!draw);
  setTimeout(()=>toast(`${level(career.xp)>before?`LEVEL UP · LEVEL ${level(career.xp)} · `:''}+${earned} XP${boxes?` · +${boxes} LOOT BOX${boxes>1?'ES':''}`:''}${points?` · +${points} ✦`:''}${srNote?` · ${srNote}`:''}`),300);
  if(endorsedBy.length)setTimeout(()=>toast(`ENDORSED BY ${endorsedBy.join(', ')}`),5200);}save('frontline-career',career);
  $('results').innerHTML=`<span class="eyebrow">${MAPS[state.match.mapId].name} · ${state.match.mode.toUpperCase()}</span><h1 class="${draw?'draw':won?'win':'loss'}">${draw?'DRAW':won?'VICTORY':'DEFEAT'}</h1><p>${state.match.horde?(won?`The gate held through all ${state.match.horde.waves} waves.`:`The gate fell during wave ${state.match.horde.wave} of ${state.match.horde.waves}.`):draw?'Neither team could break the deadlock.':won?'A team effort. A decisive finish.':'Regroup. Adapt. Come back stronger.'}</p>${state.match.competitive?`<p class="attempts">${[a.team,1-a.team].map(t=>{const at=state.match.attempts[t];return `${t===a.team?'YOUR ATTACK':'ENEMY ATTACK'}: ${at?`${at.score} ${at.complete?`· COMPLETE · ${Math.floor(at.bank/60)}:${String(Math.floor(at.bank%60)).padStart(2,'0')} BANKED`:`· ${Math.round(at.progress%1*100)}%`}`:'—'}`;}).join(' &nbsp; / &nbsp; ')}</p>`:''}<div class="result-hero"><img src="${studio.portrait(baseHeroId(a),collection.look(baseHeroId(a)),won&&!draw?collection.equipped(baseHeroId(a)).pose:'stand',true)}" alt=""><div><span>${HEROES[a.heroId].role.toUpperCase()}</span><h2>${HEROES[a.heroId].name}</h2><p>${esc(a.name)}</p></div></div><div class="result-stats">${resultStats(a)}</div><div class="top-cards">${topCards(a.team)}</div><div class="result-buttons"><button id="again" class="primary">PLAY AGAIN →</button>${lastRecording&&!online?'<button id="watch-replay" class="secondary">WATCH REPLAY</button>':''}${spectating?'':'<button id="endorse-button" class="secondary">ENDORSE</button>'}<button id="main-menu" class="secondary">MAIN MENU</button></div>`;given.clear();if(document.getElementById('endorse-button'))$('endorse-button').onclick=endorseModal;$('results').classList.remove('hidden');$('again').onclick=()=>{if(online){returnMenu();lanModal();}else startLocal();};$('main-menu').onclick=returnMenu;if(document.getElementById('watch-replay'))$('watch-replay').onclick=startReplay;
}
// Endorsements: up to three per match. Teammates can be endorsed in any category, opponents for sportsmanship.
// Endorsing another person sends it to them; endorsing earns 50 XP either way.
const given=new Map<string,Endorsement>();
function endorseModal(){
  const me=state.actors.find(p=>p.id===playerId);if(!me)return;const others=state.actors.filter(p=>p.id!==playerId&&p.heroId!=='husk'&&!p.toughness).sort((x,y)=>Number(x.team!==me.team)-Number(y.team!==me.team)||Number(x.bot)-Number(y.bot));
  modal(`<button class="close" id="close-endorse" aria-label="Close endorsements">×</button><span class="eyebrow">ENDORSE · ${given.size} / 3 GIVEN</span><h2>WHO STOOD OUT?</h2><div class="endorse-list">${others.map(p=>{const mine=given.get(p.id),kinds=(p.team===me.team?Object.keys(ENDORSEMENTS):['sportsmanship']) as Endorsement[];return `<div class="${p.team===me.team?'ally':'enemy'}"><img src="${portraits[baseHeroId(p)]}" alt=""><span>${esc(p.name)}<small>${HEROES[baseHeroId(p)].name}${p.bot?' · BOT':''}${p.endorsement?` · ◆ ${p.endorsement}`:''}</small></span>${kinds.map(k=>`<button data-endorse="${p.id}" data-kind="${k}" class="${mine===k?'active':''}" ${mine||given.size>=3?'disabled':''}>${ENDORSEMENTS[k].toUpperCase()}</button>`).join('')}</div>`;}).join('')}</div>`);
  $('close-endorse').onclick=hideModal;
  document.querySelectorAll<HTMLButtonElement>('[data-endorse]').forEach(b=>b.onclick=()=>{const p=state.actors.find(q=>q.id===b.dataset.endorse),kind=b.dataset.kind as Endorsement;if(!p||given.has(p.id)||given.size>=3)return;given.set(p.id,kind);if(!p.bot&&online)link.endorse(p.id,kind);career.xp+=50;save('frontline-career',career);careerLine();toast(`ENDORSED ${p.name} · ${ENDORSEMENTS[kind].toUpperCase()} · +50 XP`);endorseModal();});
}
// Bot teammates endorse a standout performance: gold medals, a win, and the play of the game raise the chance.
function botEndorsements(a:GameState['actors'][number],won:boolean){
  const golds=(['eliminations','damage','healing','objective','blocked'] as StatKey[]).filter(k=>medal(a,k)==='gold').length,potg=highlights.best?.actor===a.id;
  const chance=Math.min(.6,.08+golds*.07+(won?.08:0)+(potg?.15:0)),kind:Endorsement=callouts>=2?'shotcaller':a.stats.healing>a.stats.damage*.5||a.stats.objective>60?'teammate':'sportsmanship';
  const from=state.actors.filter(p=>p.bot&&p.team===a.team&&p.id!==a.id&&p.heroId!=='husk').filter(()=>Math.random()<chance).slice(0,3);
  for(const _ of from)collection.receiveEndorsement(kind);return from.map(p=>p.name);
}
// Centre-screen elimination and assist callouts.
function centerFeed(text:string,assist:boolean){const box=$('center-feed'),line=document.createElement('div');line.className=assist?'assist':'';line.textContent=text;box.append(line);while(box.children.length>3)box.firstElementChild!.remove();setTimeout(()=>line.remove(),2600);}
// Red arcs around the crosshair point toward whoever is damaging you.
function damageArc(e:GameState['events'][number]){const me=state.actors.find(p=>p.id===playerId),from=state.actors.find(p=>p.id===e.actor);if(!me||!from||from.id===me.id)return;const angle=Math.atan2(from.pos.x-me.pos.x,-(from.pos.z-me.pos.z))-me.yaw,arc=document.createElement('i');arc.style.setProperty('--angle',`${angle}rad`);$('damage-dir').append(arc);setTimeout(()=>arc.remove(),900);while($('damage-dir').children.length>6)$('damage-dir').firstElementChild!.remove();}
let ultWasReady=false,healthKey='';
// "On fire": recent damage, healing, eliminations, and objective time fill a meter that decays; dying halves it.
let fire=0,fireStats={damage:0,healing:0,eliminations:0,objective:0,deaths:0},onFire=false;
function updateFire(a:GameState['actors'][number],dt:number){
  const st=a.stats,gain=Math.max(0,st.damage-fireStats.damage)+Math.max(0,st.healing-fireStats.healing)+Math.max(0,st.eliminations-fireStats.eliminations)*150+Math.max(0,st.objective-fireStats.objective)*6;
  if(st.deaths>fireStats.deaths)fire*=.5;fire=Math.min(1600,Math.max(0,fire+gain-dt*28));fireStats={damage:st.damage,healing:st.healing,eliminations:st.eliminations,objective:st.objective,deaths:st.deaths};
  const now=fire>1000;if(now&&!onFire)audio.say("you're on fire",1.1);onFire=now;
  $('hud-portrait').classList.toggle('on-fire',onFire);$('hud-portrait').style.setProperty('--fire',`${Math.round(fire/16)}%`);
}
// Segmented health bar: 25-point blocks, health (white) then armor (yellow) then shields (blue), plus temporary health.
function renderHealth(a:GameState['actors'][number],h:typeof HEROES[string]){
  const base=h.health-h.armor-h.shields,key=`${h.id}|${Math.ceil(a.hp)}|${Math.ceil(a.overhealth)}`;if(key===healthKey)return;healthKey=key;
  const layers:[string,number,number][]=[['health',base,Math.min(a.hp,base)],['armor',h.armor,Math.max(0,Math.min(a.hp-base,h.armor))],['shield',h.shields,Math.max(0,a.hp-base-h.armor)],['temp',a.overhealth,a.overhealth]];
  const low=a.hp/h.health<.3;$('health-track').innerHTML=layers.filter(([,max])=>max>0).map(([kind,max,value])=>Array.from({length:Math.ceil(max/25)},(_,i)=>{const fill=Math.max(0,Math.min(1,(value-i*25)/Math.min(25,max-i*25)));return `<i class="${kind}${low&&kind==='health'?' low':''}" style="--fill:${fill*100}%;flex:${Math.min(25,max-i*25)}"></i>`;}).join('')).join('');
}
// Capture the Flag HUD: each side shows where its flag is; the status line says what to do next.
function flagState(f:GameState['match']['flags'][number],team:number){return f.carrier?'TAKEN':Math.hypot(f.pos.x-f.home.x,f.pos.z-f.home.z)<.5?'SAFE':'DROPPED';}
function ctfStatus(m:GameState['match'],a:GameState['actors'][number]){const mine=m.flags[a.team],theirs=m.flags[1-a.team];return theirs.carrier===a.id?(mine.carrier||Math.hypot(mine.pos.x-mine.home.x,mine.pos.z-mine.home.z)>.5?'RECOVER YOUR FLAG TO SCORE':'BRING THE FLAG HOME'):mine.carrier?'YOUR FLAG IS TAKEN':Math.hypot(mine.pos.x-mine.home.x,mine.pos.z-mine.home.z)>.5?'RETURN YOUR FLAG':theirs.carrier?'ESCORT YOUR CARRIER':'CAPTURE THE ENEMY FLAG';}
// Where the objective marker points: the enemy flag, or home while carrying it.
function markerTarget(m:GameState['match'],a:GameState['actors'][number]){if(m.mode!=='ctf')return m.objective;const mine=m.flags[a.team],theirs=m.flags[1-a.team];return theirs.carrier===a.id?mine.home:mine.carrier||Math.hypot(mine.pos.x-mine.home.x,mine.pos.z-mine.home.z)>.5?mine.pos:theirs.pos;}
function updateHud(now:number){
  const a=state.actors.find(p=>p.id===playerId);if(!a)return;updateFire(a,.075);const h=HEROES[a.heroId],m=state.match;
  const hudKey=`${h.id}|${a.skin}|${a.golden}`;if(lastHudHero!==hudKey){syncHudHero();lastHudHero=hudKey;}
  $('health-number').textContent=String(Math.ceil(a.hp+a.overhealth));$('max-health').textContent=`/ ${h.health}`;renderHealth(a,h);

  const kit=KITS[a.heroId],magazine=kit?.ammo?.(a,m.time)??h.weapon.ammo;
  $('ammo').textContent=a.reload>0?'↻':magazine<0?'∞':String(Math.ceil(a.ammo));$('ammo-max').textContent=magazine<0?'':`/ ${magazine}`;
  $('extra-resource').textContent=kit?.hud?kit.hud(a,m.time)||(a.reload>0?'RELOADING':''):a.heroId==='bulwark'?`⬡ BARRIER ${Math.ceil(a.barrier)} / 1600`:a.heroId==='blink'?`BLINK ${'◆'.repeat(a.charges)}${'◇'.repeat(3-a.charges)}`:a.heroId==='grav'?`ENERGY ${Math.round(a.energy)}%`:a.heroId==='kestrel'?`FUEL ${Math.round(a.status.fuel??100)}%`:a.heroId==='tempo'?a.status.speedAura?'♫ SPEED AURA':'✚ HEALING AURA':a.heroId==='solace'?'1 STAFF · 2 BLASTER':a.reload>0?'RELOADING':'';
  if(a.ult>=100&&!ultWasReady&&a.alive)audio.say('ultimate ready',1.1);ultWasReady=a.ult>=100;
  $('ultimate-percent').textContent=a.ult>=100?'✓':String(Math.floor(a.ult));$('ultimate-ring').style.setProperty('--charge',`${a.ult*3.6}deg`);$('ultimate-ring').classList.toggle('ready',a.ult>=100);
  for(let i=0;i<3;i++){const box=$('ability-'+i),ability=[h.alt,h.shift,h.e][i],cd=a.cooldowns[i];box.classList.toggle('cooldown',cd>0);box.classList.toggle('unavailable',ability.id==='none');box.querySelector('strong')!.textContent=cd>0?String(Math.ceil(cd)):'';box.style.setProperty('--cooldown',`${ability.cooldown?cd/ability.cooldown*100:0}%`);}
  const effects=[['antiheal','HEALING BLOCKED'],['nano','NANO BOOSTED'],['discord','DISCORD'],['bubble','BARRIER ACTIVE'],['boosted','DAMAGE BOOSTED'],['sleep','ASLEEP'],['stunned','STUNNED'],['wraith','SPECTRAL FORM'],['fade','FADING'],['overload','OVERLOAD'],['valkyrie','VALKYRIE'],['transcendence','TRANSCENDENCE'],['recon','INFRA SIGHT'],['deflect','DEFLECTING'],['visor','TACTICAL VISOR'],['hacked','HACKED'],['frozen','FROZEN'],['chilled','CHILLED'],['burn','BURNING'],['poison','POISONED'],['rooted','IMMOBILIZED'],['slow','SLOWED'],['revealed','REVEALED'],['flux','LIFTED'],['immortal','IMMORTAL'],['supercharged','SUPERCHARGED'],['fortify','FORTIFIED'],['invisible','STEALTHED'],['regen','REGENERATING'],['cryo','CRYO-FREEZE'],['rally','RALLY'],['duplicate','DUPLICATE'],['inspire','INSPIRE']].filter(([key])=>(a.status[key]??0)>m.time);
  $('status-effects').innerHTML=effects.slice(0,5).map(([key,label])=>`<span class="${['antiheal','discord','sleep','stunned','hacked','frozen','chilled','burn','poison','rooted','slow','revealed','flux'].includes(key)?'negative':''}">${label}${key==='duplicate'?` · ${Math.ceil(a.status.duplicate-m.time)}`:''}</span>`).join('');
  $('death-screen').classList.toggle('hidden',a.alive);document.querySelector('#death-screen p')!.classList.toggle('hidden',spectating);$('respawn-time').textContent=m.mode==='elimination'?'NEXT ROUND':String(Math.ceil(a.respawn));$('crosshair').classList.toggle('hidden',!a.alive);$('crosshair').style.setProperty('--bloom',`${Math.round((a.status.bloom??0)*260)}px`);
  const ffa=m.mode==='ffa',blows=(p:typeof a)=>p.stats.eliminations-p.stats.assists,leader=ffa?Math.max(0,...state.actors.filter(p=>p.id!==a.id).map(blows)):0;
  const ctf=m.mode==='ctf',mControl=m.mode==='control'||m.mode==='elimination'||ctf,deathmatch=m.mode==='deathmatch'||ffa,clock=`${Math.floor(Math.ceil(m.remaining)/60)}:${String(Math.ceil(m.remaining)%60).padStart(2,'0')}`;$('round-label').textContent=m.mode==='practice'?'PRACTICE RANGE':ffa?`DEATHMATCH · ${MAPS[m.mapId].name} · ${clock}`:ctf?`CAPTURE THE FLAG · ${MAPS[m.mapId].name} · ${clock}`:deathmatch?`TEAM DEATHMATCH · ${MAPS[m.mapId].name} · ${clock}`:m.mode==='elimination'?`ELIMINATION · ${MAPS[m.mapId].stage} · ROUND ${m.round} · ${clock}`:mControl?`${MAPS[m.mapId].name}: ${MAPS[m.mapId].stage} · ROUND ${m.round}`:`${MAPS[m.mapId].name} · ${m.competitive?`ROUND ${m.half} · `:''}${a.team===m.attacker?'ATTACK':'DEFEND'}`;
  $('blue-progress').textContent=m.mode==='practice'?'∞':ffa?String(blows(a)):ctf?flagState(m.flags[a.team],a.team):deathmatch?String(m.score[a.team]):m.mode==='elimination'?String(state.actors.filter(p=>p.team===a.team&&p.alive).length):mControl?`${Math.floor(m.progress[a.team])}%`:`${Math.floor(Math.ceil(m.remaining)/60)}:${String(Math.ceil(m.remaining)%60).padStart(2,'0')}`;
  $('red-progress').textContent=m.mode==='practice'?'6':ffa?String(leader):ctf?flagState(m.flags[1-a.team],1-a.team):deathmatch?String(m.score[1-a.team]):m.mode==='elimination'?String(state.actors.filter(p=>p.team!==a.team&&p.alive).length):mControl?`${Math.floor(m.progress[1-a.team])}%`:`${Math.floor(m.mode==='assault'||m.mode==='hybrid'&&m.objectiveIndex===0?m.capture*100:m.payload*100)}%`;
  const wins=m.mode==='elimination'||ctf?3:2;$('blue-rounds').textContent=ffa?'YOU':deathmatch?'KILLS':mControl?'●'.repeat(m.score[a.team])+'○'.repeat(Math.max(0,wins-m.score[a.team])):m.mode==='practice'?'TRAINING':'TIME';$('red-rounds').textContent=ffa?'LEADER':deathmatch?'/ 30':mControl?'●'.repeat(m.score[1-a.team])+'○'.repeat(Math.max(0,wins-m.score[1-a.team])):m.mode==='practice'?'TARGETS':`${m.score[m.attacker]} / ${m.mode==='assault'?2:3}`;
  $('objective-icon').textContent=ctf?'⚑':deathmatch?'✕':m.mode==='elimination'?String(m.round):m.mode==='escort'||m.mode==='hybrid'&&m.objectiveIndex>0?'◆':String.fromCharCode(65+(m.mode==='control'?m.round-1:m.objectiveIndex));
  $('objective-fill').style.width=`${mControl?m.capture*100:m.mode==='assault'||m.mode==='hybrid'&&m.objectiveIndex===0?m.capture*100:m.payload*100}%`;
  $('objective-fill').style.background=m.capturing!==-1&&m.capturing!==a.team||m.mode!=='control'&&a.team!==m.attacker?'var(--enemy)':'#74dfef';
  $('objective-status').textContent=m.phase==='prepare'?`PREPARE TO ${m.mode==='control'||a.team===m.attacker?'ATTACK':'DEFEND'} · ${Math.ceil(m.phaseTimer)}`:m.phase==='roundEnd'?`ROUND COMPLETE · NEXT ROUND IN ${Math.ceil(m.phaseTimer)}`:ctf?ctfStatus(m,a):ffa?'FIRST TO 20 FINAL BLOWS':deathmatch?'FIRST TO 30 ELIMINATIONS':m.mode==='elimination'?(m.remaining<60?(m.capturing===-1?'POINT UNLOCKED':`CAPTURING · ${Math.floor(m.capture*100)}%`):'ELIMINATE THE ENEMY TEAM'):m.overtimeActive?'OVERTIME':m.contested?'CONTESTED':m.competitive&&m.half===2&&m.attempts[1-m.attacker]?`${a.team===m.attacker?'BEAT':'HOLD THEM UNDER'} ${m.attempts[1-m.attacker]!.score} · ${Math.round(m.attempts[1-m.attacker]!.progress%1*100)}%`:m.mode==='practice'?'TEST YOUR HERO · H TO SWITCH':mControl?(m.owner===a.team?'DEFEND THE OBJECTIVE':m.owner===-1?'CAPTURE THE OBJECTIVE':'ATTACK THE OBJECTIVE'):a.team===m.attacker?'ADVANCE THE OBJECTIVE':'DEFEND THE OBJECTIVE';
  $('objective-status').classList.toggle('overtime',m.overtimeActive);
  // Payload modes mark each checkpoint on the progress bar and show the payload's place along it.
  const payloadBar=m.mode==='escort'||m.mode==='hybrid'&&m.objectiveIndex>0,marks=payloadBar?MAPS[m.mapId].checkpoints??(m.mode==='hybrid'?[.5]:[1/3,2/3]):[],markKey=payloadBar?`${m.mapId}|${Math.round(m.payload*200)}`:'';
  if($('track-marks').dataset.key!==markKey){$('track-marks').dataset.key=markKey;$('track-marks').innerHTML=payloadBar?marks.map(k=>`<i class="${m.payload>=k-1e-6?'passed':''}" style="left:${k*100}%"></i>`).join('')+`<b style="left:${m.payload*100}%">◆</b>`:'';}
  // Co-op: the gate's health, the attackers left in this wave, and a bar for every champion on the field.
  const horde=m.mode==='horde'?m.horde:undefined,champions=horde?state.actors.filter(p=>p.team!==a.team&&p.alive&&p.heroId!=='husk'):[];
  if(horde){
    $('round-label').textContent=`${MAPS[m.mapId].name} · WAVE ${Math.max(1,horde.wave)} / ${horde.waves}`;$('blue-progress').textContent=`${Math.ceil(horde.gate/horde.gateMax*100)}%`;$('blue-rounds').textContent='GATE';
    $('red-progress').textContent=String(horde.left);$('red-rounds').textContent='ATTACKERS';$('objective-icon').textContent=String(Math.max(1,horde.wave));
    $('objective-fill').style.width=`${horde.total?(1-horde.left/horde.total)*100:0}%`;$('objective-fill').style.background='#74dfef';
    $('objective-status').textContent=m.phase==='prepare'?`PREPARE TO DEFEND · ${Math.ceil(m.phaseTimer)}`:horde.pause>0?`WAVE CLEARED · NEXT WAVE IN ${Math.ceil(horde.pause)}`:'DEFEND THE GATE';
  }
  $('boss-bar').classList.toggle('hidden',!champions.length);if(champions.length)$('boss-bar').innerHTML=champions.slice(0,3).map(p=>`<div><span>${esc(p.name)}</span><i style="--hp:${p.hp/HEROES[p.heroId].health*100}%"></i></div>`).join('');
  $('team-list').innerHTML=state.actors.filter(p=>p.team===a.team&&p.id!==a.id).map(p=>`<div class="teammate ${p.alive?'':'dead'}"><img src="${face(p)}" alt=""><div><span>${esc(p.name)}</span><i style="--hp:${p.hp/HEROES[p.heroId].health*100}%"></i></div><small>${p.alive?`${Math.floor(p.ult)}%`:`${Math.ceil(p.respawn)}s`}</small></div>`).join('');
  feed=feed.filter(e=>m.time-e.time<8);$('kill-feed').innerHTML=feed.slice(-5).map(e=>{const killer=e.killer,victim=e.victim,icon=(p?:{hero:string})=>p?`<img src="${portraits[p.hero]}" alt="">`:'';return `<div class="${e.actor===playerId||e.target===playerId?'mine':''}">${killer&&e.actor!==e.target?`${icon(killer)}<b class="${killer.team===a.team?'ally':'enemy'}">${esc(killer.name)}</b>`:''}<span class="feed-kind">${e.kind==='environment'?'⤓':abilityIcon(e.kind&&iconPaths[e.kind]?e.kind:'kill')}</span>${icon(victim)}<b class="${victim?.team===a.team?'ally':'enemy'}">${esc(victim?.name??'')}</b></div>`;}).join('');
  $('connection-label').textContent=link instanceof DirectHost?`HOSTING · ${link.players} / 12 PLAYERS`:link instanceof DirectClient?`DIRECT · ${link.ping} MS`:online?`ROOM ${link.room} · ${link.ping} MS`:m.mode==='horde'?'LOCAL · CO-OP':'LOCAL · 6V6';
  if(scoreboard)renderScoreboard();
  if(m.phase==='finished')finish();
}
function updateWorldHud(){const a=state.actors.find(p=>p.id===playerId);if(!a)return;const map=MAPS[state.match.mapId];
  const now=state.match.time,opportunist=a.heroId==='glitch';
  $('nameplates').innerHTML=state.actors.filter(p=>p.alive&&p.id!==a.id&&(p.team===a.team||flatDist(a.pos,p.pos)<35||a.status.recon>now||p.status.revealed>now)).map(p=>{
    const ally=p.team===a.team,revealed=a.status.recon>now||p.status.revealed>now||opportunist&&p.hp<HEROES[p.heroId].health*.5;
    if(!ally&&p.status.invisible>now&&!revealed&&flatDist(a.pos,p.pos)>4)return '';
    const from={...a.pos,y:a.pos.y+HEROES[a.heroId].height*.9},to={...p.pos,y:p.pos.y+HEROES[p.heroId].height*.53},delta=sub(to,from),dir=norm(delta);
    if(!ally&&!revealed&&map.boxes.some(b=>{const hit=rayBox(from,dir,b);return hit!==null&&hit<len(delta)-.05;}))return '';
    const projected=renderer.project({x:p.pos.x,y:p.pos.y+HEROES[p.heroId].height+.3,z:p.pos.z});if(!projected.visible)return '';
    return `<div class="nameplate ${ally?'ally':'enemy'}" style="transform:translate(${projected.x}px,${projected.y}px)"><span>${esc(p.name)}</span><i><b style="width:${p.hp/HEROES[p.heroId].health*100}%"></b></i></div>`;
  }).join('');
  // Deadeye lock-on: each target's marker fills as damage builds and becomes a skull once the shot is lethal.
  if((a.status.deadeye??0)>now)$('nameplates').innerHTML+=state.actors.map((p,i)=>{const charge=a.status[`de${i}`]??0;if(!charge||!p.alive||p.team===a.team)return '';const at=renderer.project({x:p.pos.x,y:p.pos.y+HEROES[p.heroId].height*.55,z:p.pos.z});if(!at.visible)return '';const fill=Math.min(1,charge/(p.hp+p.overhealth));return `<div class="deadeye ${fill>=1?'lethal':''}" style="transform:translate(${at.x}px,${at.y}px);--fill:${Math.round(fill*360)}deg">${fill>=1?'☠':''}</div>`;}).join('');
  const goal=markerTarget(state.match,a),marker=renderer.project({...goal,y:goal.y+3.4});const el=$('objective-marker');el.classList.toggle('hidden',!marker.visible||state.match.mode==='practice'||state.match.mode==='deathmatch'||state.match.mode==='ffa'||state.match.mode==='elimination'&&state.match.remaining>=60);el.style.transform=`translate(${marker.x}px,${marker.y}px)`;el.querySelector('small')!.textContent=`${Math.round(flatDist(a.pos,goal))}m`;el.querySelector('strong')!.textContent=state.match.mode==='ctf'?'FLAG':state.match.mode==='horde'?'GATE':state.match.mode==='control'?state.match.owner===a.team?'DEFEND':'ATTACK':state.match.attacker===a.team?'ATTACK':'DEFEND';
}
// Buttons stay pressed until a simulation step or network send consumes them, so short taps are never dropped.
let queued:Input|null=null;
const mergeInput=(a:Input,b:Input):Input=>({...b,fire:a.fire||b.fire,alt:a.alt||b.alt,jump:a.jump||b.jump,crouch:a.crouch||b.crouch,shift:a.shift||b.shift,ability:a.ability||b.ability,ultimate:a.ultimate||b.ultimate,reload:a.reload||b.reload,melee:a.melee||b.melee,weapon:b.weapon||a.weapon});
function frame(now:number){
  const dt=Math.min((now-lastTime)/1000,.1);lastTime=now;const input=controls.sample();queued=queued?mergeInput(queued,input):input;
  if(replayView&&!paused){driveReplay(dt,input);}
  else if(!menu&&!ended&&!paused||online&&!menu&&!ended)highlights.record(state);
  if(replay){
    replay.t+=dt;const frames=replay.reel.frames,span=frames[frames.length-1].match.time-frames[0].match.time,at=frames[0].match.time+replay.t;
    let i=frames.findIndex(f=>f.match.time>at);if(i<1)i=i===0?1:frames.length-1;
    const view=blend(frames[i-1],frames[i],Math.min(1,Math.max(0,(at-frames[i-1].match.time)/(frames[i].match.time-frames[i-1].match.time||1)))),hero=view.actors.find(p=>p.id===replay!.reel.actor);
    renderer.render(view,replay.reel.actor,dt,{...emptyInput(),yaw:hero?.yaw??0,pitch:hero?.pitch??0,fire:!!hero&&hero.status.fired>view.match.time-.15},false,selectedHero);audio.update(view,replay.reel.actor);
    if(replay.t>span+.5)showResults();
    requestAnimationFrame(frame);return;
  }
  if(!menu&&!ended){
    if(online&&spectating){link.update(dt);if(link.state)state=link.state;const people=state.actors;if(people.length){const step=(input.fire&&!lastSpectateInput.fire?1:0)-(input.alt&&!lastSpectateInput.alt?1:0);followIndex=(followIndex+step+people.length)%people.length;playerId=people[followIndex].id;if(input.jump&&!lastSpectateInput.jump)renderer.chase=!renderer.chase;const f=people[followIndex];$('spectating-name').textContent=`${f.name} · ${HEROES[f.heroId].name}`;controls.yaw=f.yaw;controls.pitch=f.pitch;}lastSpectateInput={fire:input.fire,alt:input.alt,jump:input.jump};if(pingTimer+=dt,pingTimer>=2){link.measurePing();pingTimer=0;}}
    else if(online){netTimer+=dt;pingTimer+=dt;if(link.hosting||netTimer>=1/30){link.send(queued);queued=null;netTimer=0;}link.update(dt);if(link.state)state=link.hosting?link.state:predictor.apply(link.state,playerId,input,dt);if(pingTimer>=2){link.measurePing();pingTimer=0;}}
    else if(replayView){}
    else if(!paused){accumulator+=dt;while(accumulator>=1/60){recorder.input(queued??input);simulation.step(1/60,new Map([[playerId,{...(queued??input)}]]));queued=null;accumulator-=1/60;}state=simulation.state;}
    audio.update(state,playerId);
    for(const e of state.events)if(e.id>lastEvent){lastEvent=e.id;if(e.type==='elimination'){const who=(id?:string)=>{const p=state.actors.find(q=>q.id===id);return p?{name:p.name,hero:baseHeroId(p),team:p.team}:undefined;},victim=who(e.target);if(victim&&victim.hero!=='husk')feed.push({...e,killer:who(e.actor),victim});if(e.target===playerId){const killer=state.actors.find(p=>p.id===e.actor);renderer.spectate=killer&&killer.id!==playerId?killer.id:'';$('killed-by').textContent=killer&&killer.id!==playerId?`ELIMINATED BY ${killer.name} · ${HEROES[killer.heroId].name}`:e.kind==='environment'?'ELIMINATED · ENVIRONMENT':'ELIMINATED';}}if(e.type==='hit'&&e.actor===playerId){hitUntil=now+120;$('hitmarker').style.color=e.kind==='critical'?'#ffc66e':'#fff';}if(e.type==='hit'&&e.target===playerId){damageUntil=now+220;damageArc(e);}if((e.type==='elimination'||e.type==='assist')&&e.actor===playerId&&e.target!==playerId){const v=state.actors.find(p=>p.id===e.target);if(v)centerFeed(`${e.type==='assist'?'ASSIST':'ELIMINATED'} ${v.name}`,e.type==='assist');}if(e.type==='announce'||e.type==='ultimate'&&e.actor===playerId){$('announcement').textContent=e.text??'';announceUntil=now+2400;}}
    $('hitmarker').style.opacity=now<hitUntil?'1':'0';$('damage-overlay').style.opacity=now<damageUntil?'.65':'0';$('announcement').style.opacity=now<announceUntil?'1':'0';
    const a=state.actors.find(p=>p.id===playerId);$('scope').classList.toggle('hidden',!a?.alive||!input.alt||!['vesper','oracle'].includes(a.heroId));
    uiTimer+=dt;if(uiTimer>.075){updateHud(now);uiTimer=0;if(assembleOpen){if(state.match.phase!=='prepare'){hideModal();toast('Click to take control.');}else{$('assemble-timer').textContent=String(Math.ceil(state.match.phaseTimer));$('assemble-team').innerHTML=assembleTeam();}}}
  }
  const followed=spectating?state.actors.find(p=>p.id===playerId):undefined;
  renderer.render(state,playerId,dt,followed?{...emptyInput(),yaw:followed.yaw,pitch:followed.pitch,crouch:followed.lastInput?.crouch??false}:input,menu,selectedHero,collection.look(selectedHero));
  if(!menu&&!ended)updateWorldHud();
  if(now>toastUntil)$('toast').classList.add('hidden');
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
if(new URLSearchParams(location.search).has('room'))lanModal();
// Only exposed when explicitly requested for local development and browser regression checks.
if(new URLSearchParams(location.search).has('debug'))Object.assign(window,{__frontline:{get state(){return state;},get playerId(){return playerId;},heroCount:ROSTER.length,highlights,get link(){return link;},view(id:string){playerId=id;},get replaying(){return !!replay;},get simulation(){return simulation;},get renderer(){return renderer;},get controls(){return controls;},startLocal,returnMenu,finish}});
