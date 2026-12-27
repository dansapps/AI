import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/shared/simulation';
import { GameRoom, roomOptions } from '../src/shared/room';
import { ITEMS, ITEM, SKINS, botSkin, cleanLook, voiceLines } from '../src/shared/cosmetics';
import { ROSTER } from '../src/shared/heroes';
import { Collection } from '../src/client/collection';
import { v } from '../src/shared/math';

test('every hero has the full cosmetics catalog, and looks are validated',()=>{
  for(const h of ROSTER){const mine=ITEMS.filter(i=>i.hero===h.id);assert.equal(mine.filter(i=>i.kind==='skin').length,Object.keys(SKINS).length);assert.equal(voiceLines(h.id).length,3);assert.ok(ITEM[`golden:${h.id}`]);}
  assert.deepEqual(cleanLook({skin:'oni',golden:true,endorsement:9}),{skin:'oni',golden:true,endorsement:5});
  assert.deepEqual(cleanLook({skin:'<script>',golden:'yes'}),{skin:undefined,golden:false,endorsement:undefined});
  assert.equal(botSkin('bot-0-1','ranger'),botSkin('bot-0-1','ranger'));assert.ok(SKINS[botSkin('bot-1-3','tempo')]);
});
test('emotes, sprays, and voice lines are cosmetic events that cancel, cool down, and validate',()=>{
  const sim=new Simulation({mode:'control',mapId:'helios',difficulty:'standard',preparation:0,seed:2});const a=sim.addPlayer('p','p','ranger',0);sim.state.match.phase='playing';a.status={};
  sim.emote('p','dance');assert.ok(a.status.emote>sim.time);assert.equal(a.status.emoteKind,2);
  sim.step(1/60,new Map([['p',{...a.lastInput,yaw:a.yaw,moveZ:1}]]));assert.ok(!(a.status.emote>sim.time),'moving cancels an emote');
  sim.emote('p','floss');assert.ok(!(a.status.emote>sim.time),'unknown emotes are ignored');
  a.pos=v(0,0,0);a.yaw=0;a.pitch=0;const wall=sim.map.boxes.find(b=>b.style==='cover')!;a.pos=v(wall.x,0,wall.z+wall.d/2+2);
  sim.spray('p','spray:ranger:tag');const spray=sim.state.events.find(e=>e.type==='spray');assert.ok(spray,'a spray lands on the wall ahead');assert.equal(spray!.text,'spray:ranger:tag');assert.ok(spray!.end);
  const count=sim.state.events.filter(e=>e.type==='spray').length;sim.spray('p','spray:ranger:icon');assert.equal(sim.state.events.filter(e=>e.type==='spray').length,count,'sprays have a cooldown');
  sim.voice('p','1');assert.equal(sim.state.events.find(e=>e.type==='voice')?.text,voiceLines('ranger')[1]);sim.voice('p','2');assert.equal(sim.state.events.filter(e=>e.type==='voice').length,1,'voice lines have a cooldown');
  sim.setLook('p',{skin:'gilded',golden:true});assert.equal(a.skin,'gilded');assert.equal(a.golden,true);
});
test('rooms route cosmetics and deliver at most three endorsements per player to other people',()=>{
  const room=new GameRoom('COSMO1',roomOptions({mode:'control',mapId:'helios'}));const inbox:Record<string,any[]>={a:[],b:[],c:[],d:[],e:[]};
  for(const id of Object.keys(inbox))room.join(id,{name:id.toUpperCase(),heroId:['ranger','tempo','bulwark','vesper','blink'][Object.keys(inbox).indexOf(id)],look:{skin:'paladin'}},m=>inbox[id].push(m));
  assert.equal(room.sim.state.actors.find(p=>p.id==='a')!.skin,'paladin');
  room.handle('a',{type:'cosmetic',kind:'look',value:{skin:'oni'}});assert.equal(room.sim.state.actors.find(p=>p.id==='a')!.skin,'oni');
  for(const t of ['b','c','d','e','a'])room.handle('a',{type:'endorse',target:t,kind:'teammate'});room.handle('a',{type:'endorse',target:'b',kind:'shotcaller'});
  const received=(id:string)=>inbox[id].filter(m=>m.type==='endorsed');
  assert.equal(received('b').length+received('c').length+received('d').length+received('e').length,3);assert.equal(received('a').length,0,'no self endorsement');assert.equal(received('b').length,1,'one endorsement per target');
  assert.deepEqual(received('b')[0],{type:'endorsed',from:'A',kind:'teammate'});
  room.handle('b',{type:'endorse',target:'a',kind:'bogus'});assert.equal(received('a').length,0);
});
test('loot boxes give four items with at least one rare, and duplicates convert to credits',()=>{
  const col=new Collection();col.state.boxes=40;let seed=7;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
  for(let i=0;i<40;i++){const box=col.openBox(random)!;assert.equal(box.length,4);assert.ok(box.some(x=>x.item&&x.item.rarity!=='common'));}
  assert.equal(col.openBox(random),null);assert.ok(col.state.owned.length>60);
  const before=col.state.credits;col.state.credits+=1000;assert.ok(col.buy('skin:tempo:oni')||col.owns('skin:tempo:oni'));assert.ok(col.equip('skin:tempo:oni'));assert.equal(col.look('tempo').skin,'oni');assert.ok(col.state.credits>=before);
  assert.equal(col.buy('golden:tempo'),false,'golden weapons need competitive points');col.addPoints(300);assert.equal(col.buy('golden:tempo'),true);col.equip('golden:tempo');assert.equal(col.look('tempo').golden,true);
  for(let i=0;i<15;i++)col.receiveEndorsement('teammate');assert.equal(col.endorsementLevel,5);for(let i=0;i<20;i++)col.decayEndorsements();assert.ok(col.endorsementLevel<5);
});
