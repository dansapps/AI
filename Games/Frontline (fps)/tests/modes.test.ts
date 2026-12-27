import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/shared/simulation';
import { MAPS } from '../src/shared/maps';
import { HEROES } from '../src/shared/heroes';
import { v, flatDist } from '../src/shared/math';
import { emptyInput } from '../src/shared/types';

// Competitive attack/defense: each team attacks once; the better attack wins, ties fall to progress, then time bank.
function competitive(mode:'assault'|'escort'|'hybrid'='assault',mapId='sanctum'){
  const sim=new Simulation({mode,mapId,difficulty:'standard',preparation:0,seed:5,competitive:true});
  sim.map={...sim.map,boxes:[],ramps:[],packs:[],holes:[]};sim.state.packs=[];sim.state.match.phase='playing';
  const a=sim.addPlayer('a','a','ranger',0),b=sim.addPlayer('b','b','ranger',1);a.status={};b.status={};return {sim,a,b,m:sim.state.match};
}
const tick=(sim:Simulation,s=.1)=>{for(let i=0;i<Math.round(s*60);i++)sim.step(1/60);};
function capturePoint(sim:Simulation,attacker:{pos:{x:number;y:number;z:number}}){const m=sim.state.match;attacker.pos={...m.objective};m.capture=.9999;tick(sim);}
test('competitive assault swaps sides after the first attack and moves attackers to the other spawn',()=>{
  const {sim,a,b,m}=competitive();b.pos=v(30,0,-60);
  m.remaining=100;capturePoint(sim,a);capturePoint(sim,a);
  assert.equal(m.phase,'roundEnd');assert.equal(m.half,2);assert.deepEqual(m.attempts[0],{score:2,progress:2,bank:m.attempts[0]!.bank,complete:true});assert.ok(m.attempts[0]!.bank>200);
  tick(sim,8.2);assert.equal(m.phase,'prepare');assert.equal(m.attacker,1);assert.deepEqual(m.score,[0,0]);assert.equal(flatDist(m.spawns[1],MAPS.sanctum.spawns[0]),0);assert.ok(flatDist(b.pos,m.spawns[1])<8);
});
test('the second attack wins immediately once it out-scores the first',()=>{
  const {sim,a,b,m}=competitive();b.pos=v(30,0,-60);
  a.pos={...m.objective};tick(sim,8);m.remaining=0;a.pos=v(30,0,60);tick(sim,4);assert.equal(m.half,2);assert.equal(m.attempts[0]!.score,0);assert.ok(m.attempts[0]!.progress>0);
  tick(sim,8.2);m.phase='playing';a.pos=v(30,0,60);capturePoint(sim,b);assert.equal(m.phase,'finished');assert.equal(m.winner,1);
});
test('equal scores fall to attack progress, then to banked time, otherwise a draw',()=>{
  const first=competitive();first.b.pos=v(30,0,-60);first.a.pos={...first.m.objective};tick(first.sim,9);first.m.remaining=0;first.a.pos=v(30,0,60);tick(first.sim,4);
  tick(first.sim,8.2);first.m.phase='playing';first.a.pos=v(30,0,60);first.b.pos={...first.m.objective};tick(first.sim,3);first.m.remaining=0;first.b.pos=v(-30,0,60);tick(first.sim,4);
  assert.equal(first.m.phase,'finished');assert.equal(first.m.winner,0,'more capture progress wins a tied score');
  const both=competitive();both.b.pos=v(30,0,-60);both.m.remaining=150;capturePoint(both.sim,both.a);capturePoint(both.sim,both.a);tick(both.sim,8.2);both.m.phase='playing';both.a.pos=v(30,0,60);
  both.m.remaining=90;capturePoint(both.sim,both.b);both.m.remaining=60;capturePoint(both.sim,both.b);assert.equal(both.m.phase,'finished');assert.equal(both.m.winner,0,'the faster completion banks more time');
  const none=competitive();none.b.pos=v(30,0,-60);none.m.remaining=0;none.a.pos=v(30,0,60);tick(none.sim,4);tick(none.sim,8.2);none.m.phase='playing';none.m.remaining=0;none.b.pos=v(-30,0,60);tick(none.sim,4);
  assert.equal(none.m.phase,'finished');assert.equal(none.m.winner,-1);
});
test('quick play attack modes still end after one attack',()=>{
  const sim=new Simulation({mode:'assault',mapId:'sanctum',difficulty:'standard',preparation:0,seed:5});sim.state.match.phase='playing';sim.state.match.remaining=0;tick(sim,4);assert.equal(sim.state.match.phase,'finished');assert.equal(sim.state.match.winner,1);
});
test('team deathmatch scores eliminations and ends at 30',()=>{
  const sim=new Simulation({mode:'deathmatch',mapId:'helios',difficulty:'standard',preparation:0,seed:2});sim.state.match.phase='playing';
  const a=sim.addPlayer('a','a','ranger',0),b=sim.addPlayer('b','b','ranger',1);a.status={};b.status={};a.pos=v(0,0,10);b.pos=v(0,0,-10);
  sim.damage(b,500,a);assert.equal(sim.state.match.score[0],1);sim.state.match.score[0]=29;b.pos=v(0,0,-10);tick(sim,9);b.status={};b.pos=v(0,0,-10);sim.damage(b,500,a);tick(sim);
  assert.equal(sim.state.match.phase,'finished');assert.equal(sim.state.match.winner,0);
});
test('elimination: no respawns, a wiped team loses the round, first to three rounds',()=>{
  const sim=new Simulation({mode:'elimination',mapId:'aurora',difficulty:'standard',preparation:0,seed:2});sim.state.match.phase='playing';
  const a=sim.addPlayer('a','a','ranger',0),b=sim.addPlayer('b','b','ranger',1);a.status={};b.status={};a.pos=v(0,0,10);b.pos=v(0,0,-10);
  sim.damage(b,500,a);tick(sim,.2);assert.equal(sim.state.match.score[0],1);assert.equal(sim.state.match.phase,'roundEnd');assert.equal(b.alive,false);
  tick(sim,6.3);assert.equal(sim.state.match.round,2);assert.equal(b.alive,true);assert.equal(sim.state.match.mapId,'aurora-village');
  sim.state.match.score[0]=2;sim.state.match.phase='playing';b.status={};a.status={};b.pos=v(0,0,-10);a.pos=v(0,0,10);sim.damage(b,500,a);tick(sim,.2);assert.equal(sim.state.match.phase,'finished');assert.equal(sim.state.match.winner,0);
});
// Moves a carrier in short steps; jumping more than 4 m in one tick counts as teleporting and drops the flag.
function walk(sim:Simulation,a:{pos:{x:number;y:number;z:number}},to:{x:number;y:number;z:number}){const from={...a.pos},n=Math.ceil(flatDist(from,to)/2);for(let i=1;i<=n;i++){a.pos={x:from.x+(to.x-from.x)*i/n,y:0,z:from.z+(to.z-from.z)*i/n};sim.step(1/60);}}
test('capture the flag: take, carry, capture, drop on death, return, and scoring needs your own flag home',()=>{
  const sim=new Simulation({mode:'ctf',mapId:'helios',difficulty:'standard',preparation:0,seed:3});const m=sim.state.match;m.phase='playing';
  const a=sim.addPlayer('a','a','ranger',0),b=sim.addPlayer('b','b','ranger',1);a.status={};b.status={};
  const [blue,red]=m.flags;assert.ok(blue.home.z>0&&red.home.z<0,'flags sit on each team’s side');
  a.pos={...red.home};b.pos=v(10,0,6);tick(sim);assert.equal(red.carrier,'a');
  walk(sim,a,blue.home);tick(sim);assert.equal(m.score[0],1);assert.equal(red.carrier,'');assert.ok(flatDist(red.pos,red.home)<.1);
  a.pos={...red.home};tick(sim);assert.equal(red.carrier,'a');walk(sim,a,v(5,0,0));tick(sim);sim.damage(a,500,b);tick(sim);assert.equal(red.carrier,'');assert.ok(flatDist(red.pos,red.home)>3,'dropped where the carrier fell');
  b.pos={...red.pos};tick(sim);assert.ok(flatDist(red.pos,red.home)<.1,'touching your dropped flag returns it');
  // Your own flag must be home to score.
  tick(sim,9);a.status={};a.pos={...red.home};b.pos=v(10,0,6);tick(sim);b.pos={...blue.home};tick(sim);assert.equal(blue.carrier,'b');
  walk(sim,a,blue.home);walk(sim,b,v(blue.home.x-10,0,blue.home.z-6));tick(sim);assert.equal(m.score[0],1,'no capture while your flag is taken');
  sim.damage(b,500,a);tick(sim);b.pos=v(30,0,30);tick(sim,12.5);assert.ok(flatDist(blue.pos,blue.home)<.1,'dropped flags return after 12 seconds');
});
test('mystery heroes rerolls on respawn and blocks swaps; no limits allows duplicates',()=>{
  const sim=new Simulation({mode:'control',mapId:'helios',difficulty:'standard',preparation:0,seed:9,mystery:true});sim.state.match.phase='playing';
  const a=sim.addPlayer('a','a','ranger',0),b=sim.addPlayer('b','b','ranger',1);a.status={};b.status={};a.pos=v(5,0,5);
  assert.equal(sim.switchHero('a','blink'),false);const heroes=new Set<string>();
  for(let i=0;i<8;i++){a.pos=v(5,0,5);sim.damage(a,999,b);tick(sim,8.2);heroes.add(a.heroId);a.status={};}
  assert.ok(heroes.size>=3,`respawned as ${[...heroes].join(', ')}`);
  const free=new Simulation({mode:'control',mapId:'helios',difficulty:'standard',preparation:0,seed:9,noLimits:true,roleLock:false});
  const p=free.addPlayer('p','p','ranger',0);free.fillBots();const bot=free.state.actors.find(x=>x.team===0&&x.bot)!;bot.heroId='ranger';
  assert.equal(free.switchHero('p','tempo'),true);assert.equal(free.switchHero('p','ranger'),true,'duplicates allowed');void p;
});
test('custom games: team size, no bots with open seats, and damage/respawn scaling',async()=>{
  const small=new Simulation({mode:'control',mapId:'helios',difficulty:'standard',teamSize:3});small.fillBots();
  assert.equal(small.state.actors.length,6);for(const t of [0,1])assert.deepEqual(small.state.actors.filter(a=>a.team===t).map(a=>HEROES[a.heroId].role).sort(),['damage','support','tank']);
  const { GameRoom, roomOptions } = await import('../src/shared/room');
  const room=new GameRoom('X',roomOptions({mode:'control',bots:false,teamSize:2}));assert.equal(room.sim.state.actors.length,0);
  for(const id of ['p1','p2','p3','p4'])assert.equal(room.join(id,{heroId:'ranger',name:id},()=>{}),null);
  assert.notEqual(room.join('p5',{heroId:'ranger',name:'p5'},()=>{}),null,'teams of two are full');room.leave('p1');assert.equal(room.sim.state.actors.length,3);
  const scaled=new Simulation({mode:'control',mapId:'helios',difficulty:'standard',damageScale:2,respawnScale:.5});scaled.state.match.phase='playing';
  const a=scaled.addPlayer('a','a','ranger',0),b=scaled.addPlayer('b','b','ranger',1);a.status={};b.status={};a.pos=v(0,0,5);b.pos=v(0,0,-5);
  scaled.damage(b,50,a);assert.equal(b.hp,100);scaled.damage(b,500,a);assert.equal(b.respawn,4);
});
test('spectators watch a room without taking a hero slot or receiving team-only comms',async()=>{
  const { GameRoom, roomOptions } = await import('../src/shared/room');
  const room=new GameRoom('S',roomOptions({mode:'control'}));const seen:string[]=[];
  assert.equal(room.join('watcher',{spectator:true,name:'W'},d=>seen.push((d as {type:string}).type)),null);
  assert.equal(room.sim.state.actors.length,12);assert.ok(!room.sim.state.actors.some(a=>a.id==='watcher'));
  assert.equal(room.join('p',{heroId:'ranger',name:'P'},()=>{}),null);for(let i=0;i<3;i++)room.tick();
  room.chat('p','go go',false);room.chat('p','GROUP UP',true);assert.ok(seen.includes('welcome')&&seen.includes('state'));assert.equal(seen.filter(t=>t==='chat').length,1);
});
test('free-for-all: everyone is an opponent, heals stay personal, and the first to 20 wins',async()=>{
  const sim=new Simulation({mode:'ffa',mapId:'helios',difficulty:'standard',preparation:0,seed:4});const me=sim.addPlayer('me','me','oracle',0);sim.fillBots();
  assert.equal(sim.state.actors.length,8);assert.equal(new Set(sim.state.actors.map(a=>a.team)).size,8,'every player is their own team');
  sim.state.match.phase='playing';const [x,y]=sim.state.actors.filter(a=>a.bot);x.status={};y.status={};x.pos=v(-5,0,0);y.pos=v(5,0,0);
  assert.ok(sim.damage(y,50,x)>0,'bots damage each other');me.status={};assert.equal(sim.aimTarget(me,true,60,false,-1),null,'nobody counts as an ally for heals');
  me.stats.eliminations=19;me.stats.assists=0;me.status={};me.pos=v(0,0,8);x.pos=v(0,0,-8);x.status={};sim.damage(x,999,me);tick(sim);assert.equal(sim.state.match.phase,'finished');assert.equal(sim.state.match.winner,me.team);
  const { GameRoom, roomOptions } = await import('../src/shared/room');const room=new GameRoom('F',roomOptions({mode:'ffa'}));
  assert.equal(room.join('p',{heroId:'blink',name:'P'},()=>{}),null);const p=room.sim.state.actors.find(a=>a.id==='p')!;assert.equal(p.bot,false);assert.ok(room.sim.state.actors.filter(a=>a.team===p.team).length===1);
});
test('custom cooldown scaling shortens ability cooldowns (total mayhem)',()=>{
  const sim=new Simulation({mode:'control',mapId:'helios',difficulty:'standard',preparation:0,cooldownScale:.25});sim.state.match.phase='playing';
  const a=sim.addPlayer('a','a','ranger',0);a.status={};a.pos=v(0,0,10);assert.equal(sim.ability(a,0,emptyInput()),true);assert.equal(a.cooldowns[0],1.5,'helix rockets: 6 s × 25%');
});
// Co-op wave defense: four defenders, scripted attackers that never respawn, a gate that ends the run when it falls.
function coop(difficulty:'casual'|'standard'|'veteran'='standard'){
  const sim=new Simulation({mode:'horde',mapId:'ravencrest',difficulty,preparation:0,seed:9});sim.addPlayer('p','p','ranger',0);sim.fillBots();return {sim,m:sim.state.match,h:sim.state.match.horde!};
}
test('co-op fills four defenders and sends the first wave through the doors',()=>{
  const {sim,m,h}=coop();
  assert.equal(sim.state.actors.length,4);assert.ok(sim.state.actors.every(a=>a.team===0));
  const seen=new Set<string>();
  for(let i=0;i<40;i++){tick(sim,.1);for(const a of sim.state.actors.filter(p=>p.team===1&&!seen.has(p.id))){seen.add(a.id);assert.ok(MAPS.ravencrest.doors!.some(d=>flatDist(d,a.pos)<4),`attacker spawned away from the doors at ${a.pos.x.toFixed(1)}, ${a.pos.z.toFixed(1)}`);}}
  assert.equal(m.phase,'playing');assert.equal(h.wave,1);assert.ok(h.total>=8);assert.ok(seen.size>=2);assert.ok(sim.state.actors.filter(a=>a.team===1).every(a=>a.heroId==='husk'&&a.bot));
});
test('husks that reach the gate detonate against it, and the gate falling is a defeat',()=>{
  const {sim,m,h}=coop();for(const a of sim.state.actors.filter(p=>p.team===0)){a.pos=v(-28,0,44);a.status.rooted=1e9;}
  tick(sim,4);const husk=sim.state.actors.find(a=>a.team===1)!;husk.pos={...m.objective,z:m.objective.z-3};const before=h.gate;tick(sim,.1);
  assert.equal(husk.alive,false);assert.ok(h.gate<before);assert.equal(h.gate,before-150);
  h.gate=100;husk.alive=true;const next=sim.state.actors.find(a=>a.team===1&&a.alive&&a!==husk)!;next.pos={...m.objective};tick(sim,.1);
  assert.equal(m.phase,'finished');assert.equal(m.winner,1);
});
test('attackers never respawn and leave the arena; clearing every wave wins the run',()=>{
  const {sim,m,h}=coop();tick(sim,4);
  const first=sim.state.actors.find(a=>a.team===1)!;sim.kill(first);tick(sim,5);assert.ok(!sim.state.actors.includes(first),'fallen attackers are removed');
  for(let guard=0;guard<4000&&m.phase!=='finished';guard++){for(const a of sim.state.actors)if(a.team===1&&a.alive)sim.kill(a);tick(sim,.5);}
  assert.equal(m.phase,'finished');assert.equal(m.winner,0);assert.equal(h.wave,h.waves);assert.equal(m.score[0],h.waves);
});
test('champions shrug off part of the damage they take, scaled by difficulty',()=>{
  const {sim}=coop('veteran');const champion=sim.addPlayer('c','THE BRUTE','goliath',1,true);champion.toughness=2.7;champion.status={};champion.pos=v(0,0,0);
  const p=sim.state.actors.find(a=>a.id==='p')!;sim.state.match.phase='playing';const before=champion.hp;sim.damage(champion,270,p);assert.ok(Math.abs(before-champion.hp-100)<1e-6);
});
test('the payload heals attackers escorting it, but not defenders',()=>{
  const sim=new Simulation({mode:'escort',mapId:'nightfall',difficulty:'standard',preparation:0,seed:4});const m=sim.state.match;m.phase='playing';
  const a=sim.addPlayer('a','a','ranger',m.attacker),d=sim.addPlayer('d','d','ranger',(1-m.attacker) as 0|1);a.status={};d.status={};
  a.pos={...m.objective,x:m.objective.x+2};d.pos={...m.objective,x:m.objective.x-2};a.hp=100;d.hp=100;tick(sim,1);
  assert.ok(a.hp>=109&&a.hp<=111,`attacker healed to ${a.hp}`);assert.equal(d.hp,100);
});
