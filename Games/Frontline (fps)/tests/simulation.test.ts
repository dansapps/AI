import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/shared/simulation';
import { HEROES, HERO_LIST, ROSTER } from '../src/shared/heroes';
import { emptyInput, type Team, type Mode } from '../src/shared/types';
import { v, dist } from '../src/shared/math';

function arena(mode:Mode='practice'){
  const mapId=mode==='escort'?'nightfall':mode==='assault'?'sanctum':mode==='hybrid'?'eastbrook':'helios';
  const sim=new Simulation({mode,mapId,difficulty:'standard',preparation:0,seed:42});
  sim.map={...sim.map,boxes:[],ramps:[],packs:[]};sim.state.packs=[];sim.state.match.phase='playing';
  return sim;
}
function add(sim:Simulation,id:string,hero:string,team:Team,z:number,x=0){const a=sim.addPlayer(id,id,hero,team);a.pos=v(x,0,z);a.status={};return a;}
function seconds(sim:Simulation,n:number){for(let i=0;i<n*60;i++)sim.step();}

test('6v6 bots fill two tanks, two damage, two supports without duplicates',()=>{
  const sim=new Simulation({mode:'control',mapId:'helios',difficulty:'standard'});sim.addPlayer('human','Human','oracle',0);sim.fillBots();
  assert.equal(sim.state.actors.length,12);
  for(const t of [0,1]){const team=sim.state.actors.filter(a=>a.team===t);assert.equal(new Set(team.map(a=>a.heroId)).size,6);for(const role of ['tank','damage','support'])assert.equal(team.filter(a=>HEROES[a.heroId].role===role).length,2);}
});
test('hitscan headshots, armor, friendly fire, damage credit, and elimination credit',()=>{
  const sim=arena(),a=add(sim,'a','ranger',0,10),b=add(sim,'b','ranger',1,0),ally=add(sim,'c','ranger',0,0,8);
  sim.shot(a,19,65);assert.equal(b.hp,162);assert.equal(a.stats.damage,38);
  sim.damage(ally,80,a);assert.equal(ally.hp,200);
  sim.damage(b,1000,a);assert.equal(b.alive,false);assert.equal(a.stats.eliminations,1);assert.equal(b.stats.deaths,1);
  const tank=add(sim,'t','bulwark',1,-4);sim.damage(tank,100,a);assert.equal(tank.hp,405);
});
test('world geometry blocks hitscan and swept movement',()=>{
  const sim=arena(),a=add(sim,'a','ranger',0,10),b=add(sim,'b','ranger',1,0);
  sim.map.boxes=[{x:0,y:2,z:5,w:8,h:4,d:1,style:'building'}];
  sim.shot(a,100,65);assert.equal(b.hp,200);sim.moveTo(a,v(0,0,-10));assert.ok(a.pos.z>=5.9);
});
test('barriers intercept bullets and blocked damage does not generate ultimate charge',()=>{
  const sim=arena(),tank=add(sim,'tank','bulwark',1,0),a=add(sim,'a','ranger',0,10);tank.yaw=Math.PI;
  sim.step(1/60,new Map([[tank.id,{...emptyInput(),yaw:Math.PI,alt:true}]]));
  assert.equal(sim.state.barriers.length,1);const old=a.ult;sim.shot(a,100,65);assert.equal(tank.hp,500);assert.equal(tank.barrier,1500);assert.equal(a.ult,old);assert.equal(tank.stats.blocked,100);
});
test('particle barriers absorb damage, create energy, and expire',()=>{
  const sim=arena(),a=add(sim,'a','grav',0,10),b=add(sim,'b','ranger',1,0);sim.ability(a,1,emptyInput());sim.damage(a,100,b);assert.equal(a.hp,400);assert.equal(a.energy,40);assert.equal(a.status.bubbleHp,100);seconds(sim,2.1);sim.damage(a,100,b);assert.equal(a.hp,300);
});
test('healing respects antiheal, health cap, and support ultimate charge',()=>{
  const sim=arena(),healer=add(sim,'h','oracle',0,10),a=add(sim,'a','ranger',0,0);a.hp=50;
  assert.equal(sim.heal(a,70,healer),70);assert.equal(a.hp,120);assert.ok(healer.ult>0);a.status.antiheal=sim.time+4;assert.equal(sim.heal(a,70,healer),0);a.status.antiheal=0;assert.equal(sim.heal(a,200,healer),80);assert.equal(a.hp,200);
});
test('blink has three charges, respects walls, and regenerates charges',()=>{
  const sim=arena(),a=add(sim,'a','blink',0,10);for(let i=0;i<3;i++)assert.equal(sim.ability(a,1,emptyInput()),true);assert.equal(a.charges,0);assert.equal(sim.ability(a,1,emptyInput()),false);seconds(sim,3.1);assert.equal(a.charges,1);
});
test('recall restores past position and lost health without exceeding hero health',()=>{
  const sim=arena(),a=add(sim,'a','blink',0,10);seconds(sim,3.2);a.hp=20;a.pos=v(4,0,2);sim.ability(a,2,emptyInput());assert.equal(a.hp,150);assert.ok(dist(a.pos,v(0,0,10))<.1);assert.ok(sim.active(a,'invulnerable'));
});
test('hero switching outside spawn is rejected and role composition survives a switch',()=>{
  const sim=new Simulation({mode:'control',mapId:'helios',difficulty:'standard'}),a=sim.addPlayer('a','a','ranger',0);sim.fillBots();sim.state.match.phase='playing';a.pos=v(0,0,0);assert.equal(sim.switchHero(a.id,'oracle'),false);a.pos={...sim.map.spawns[0]};assert.equal(sim.switchHero(a.id,'oracle'),true);
  for(const role of ['tank','damage','support'])assert.equal(sim.state.actors.filter(p=>p.team===0&&HEROES[p.heroId].role===role).length,2);
});
test('dead players keep their respawn delay when changing hero',()=>{
  const sim=arena('control'),a=add(sim,'a','ranger',0,10),b=add(sim,'b','ranger',1,0);sim.damage(a,1000,b);assert.ok(a.respawn>0);const delay=a.respawn;assert.equal(sim.switchHero(a.id,'blink'),true);assert.equal(a.alive,false);assert.equal(a.respawn,delay);seconds(sim,delay+.1);assert.equal(a.alive,true);assert.equal(a.hp,150);
});
test('control takes uncontested capture, contests overtime, and ends after two rounds',()=>{
  const sim=arena('control'),a=add(sim,'a','ranger',0,0);sim.state.match.objective=v();seconds(sim,10);assert.equal(sim.state.match.owner,0);
  sim.state.match.progress[0]=99.99;const b=add(sim,'b','ranger',1,0,2);seconds(sim,1);assert.equal(sim.state.match.overtimeActive,true);assert.equal(sim.state.match.phase,'playing');b.pos=v(20,0,20);seconds(sim,3.2);assert.equal(sim.state.match.score[0],1);assert.equal(sim.state.match.phase,'roundEnd');
  seconds(sim,8);assert.equal(sim.state.match.round,2);sim.state.match.phase='playing';sim.state.match.owner=0;sim.state.match.progress[0]=99.99;a.pos={...sim.state.match.objective};seconds(sim,.1);assert.equal(sim.state.match.phase,'finished');assert.equal(sim.state.match.winner,0);
});
test('escort needs attackers, stops when contested, advances checkpoints, and finishes',()=>{
  const sim=arena('escort'),a=add(sim,'a','ranger',0,sim.map.route[0].z,sim.map.route[0].x);sim.state.match.objective={...sim.map.route[0]};seconds(sim,1);assert.ok(sim.state.match.payload>0);const before=sim.state.match.payload;const b=add(sim,'b','ranger',1,a.pos.z,1);seconds(sim,1);assert.equal(sim.state.match.payload,before);b.pos=v(25,0,-40);sim.state.match.payload=.9999;a.pos={...sim.state.match.objective};seconds(sim,.1);assert.equal(sim.state.match.winner,0);assert.equal(sim.state.match.phase,'finished');
});
test('assault preserves earned capture ticks and advances to second objective',()=>{
  const sim=arena('assault'),a=add(sim,'a','ranger',0,0);sim.state.match.objective=v();seconds(sim,7);assert.ok(sim.state.match.capture>1/3);a.pos=v(20,0,20);seconds(sim,3);assert.ok(Math.abs(sim.state.match.capture-1/3)<.001);a.pos=v();sim.state.match.capture=.9999;seconds(sim,.1);assert.equal(sim.state.match.objectiveIndex,1);assert.equal(sim.state.match.score[0],1);assert.deepEqual(sim.state.match.objective,sim.map.points[1]);
});
test('hybrid unlocks escort only after capture',()=>{
  const sim=arena('hybrid'),a=add(sim,'a','ranger',0,0);sim.state.match.objective=v();sim.state.match.capture=.9999;seconds(sim,.1);assert.equal(sim.state.match.objectiveIndex,1);assert.equal(sim.state.match.payload,0);a.pos={...sim.state.match.objective};seconds(sim,1);assert.ok(sim.state.match.payload>0);
});
test('defense wins when timer and overtime expire',()=>{
  const sim=arena('escort');add(sim,'d','ranger',1,0);sim.state.match.remaining=.1;seconds(sim,.2);assert.equal(sim.state.match.phase,'finished');assert.equal(sim.state.match.winner,1);
});
test('every hero runs movement, weapon, abilities, and ultimates without invalid state',()=>{
  assert.equal(ROSTER.length,32);
  for(const hero of HERO_LIST){const sim=arena(),a=add(sim,'hero',hero.id,0,10),enemy=add(sim,'enemy','bulwark',1,0),ally=add(sim,'ally','bulwark',0,2,1);ally.hp=200;
    a.ult=100;sim.ultimate(a);sim.ability(a,1,emptyInput());sim.ability(a,2,emptyInput());
    for(let i=0;i<360;i++)sim.step(1/60,new Map([[a.id,{...emptyInput(),fire:i%40<30,alt:i>90&&i%50<35,moveX:.3,moveZ:i%120<60?1:-.5,jump:i%45===0,crouch:i%70>60,shift:i%90<3,ability:i%80<3,reload:i===200,ultimate:i===250,yaw:i*.01,pitch:Math.sin(i*.05)*.3}]]));
    const finite=(...n:number[])=>n.every(Number.isFinite);
    for(const p of sim.state.actors)assert.ok(finite(p.hp,p.pos.x,p.pos.y,p.pos.z,p.ult,p.overhealth,p.shieldHp,p.ammo),`${hero.id} produced invalid actor state`);
    for(const p of sim.state.projectiles)assert.ok(finite(p.pos.x,p.pos.y,p.pos.z,p.vel.x,p.vel.y,p.vel.z),`${hero.id} produced an invalid projectile`);
    for(const f of [...sim.state.fields,...sim.state.barriers])assert.ok(finite(f.pos.x,f.pos.y,f.pos.z),`${hero.id} produced an invalid deployable`);
    assert.ok(a.hp>=0&&a.hp<=HEROES[a.heroId].health+500);assert.ok(enemy.hp>=0);
  }
});
test('bots navigate into an actual objective fight rather than remaining in spawn',()=>{
  const sim=new Simulation({mode:'control',mapId:'helios',difficulty:'standard',preparation:0,seed:1});sim.fillBots();seconds(sim,45);
  const damage=sim.state.actors.reduce((sum,a)=>sum+a.stats.damage,0);assert.ok(damage>500,`Expected combat, got ${damage} damage`);assert.ok(sim.state.match.owner!==-1||sim.state.match.capture>0,'Bots must engage the objective');
});

test('shield regeneration restores shields without regenerating missing base health',()=>{
  const sim=arena(),a=add(sim,'a','grav',0,10),b=add(sim,'b','ranger',1,0);sim.damage(a,350,b);assert.equal(a.hp,50);assert.equal(a.shieldHp,0);seconds(sim,12);assert.equal(a.shieldHp,200);assert.equal(a.hp,250);sim.heal(a,100);assert.equal(a.hp,350);assert.equal(a.shieldHp,200);
});
test('phased heroes cannot deal quick-melee damage',()=>{
  const sim=arena(),a=add(sim,'a','wraith',0,2),b=add(sim,'b','ranger',1,0);sim.ability(a,1,emptyInput());sim.step(1/60,new Map([[a.id,{...emptyInput(),fire:true,melee:true}]]));assert.equal(b.hp,200);
});
test('direct rocket impacts deal full damage and cannot splash through a wall',()=>{
  const sim=arena(),a=add(sim,'a','kestrel',0,10),b=add(sim,'b','ranger',1,0);a.pitch=-.04;sim.projectile(a,'kestrel',120,32,3);seconds(sim,.5);assert.equal(b.hp,80);
  const sim2=arena(),c=add(sim2,'c','kestrel',0,10),d=add(sim2,'d','ranger',1,3.5);sim2.map.boxes=[{x:0,y:2,z:5,w:8,h:4,d:.5,style:'building'}];sim2.projectile(c,'kestrel',120,32,3);seconds(sim2,.4);assert.equal(d.hp,200);
});
test('non-explosive projectiles can score headshots',()=>{
  const sim=arena(),a=add(sim,'a','zenith',0,10),b=add(sim,'b','ranger',1,0);sim.projectile(a,'zenith',48,70);seconds(sim,.3);assert.equal(b.hp,104);
});
test('lag compensation: hitscan resolves against where the shooter saw the target',()=>{
  const sim=arena('control'),s=add(sim,'s','vesper',0,10),t=add(sim,'t','ranger',1,-10);sim.state.match.objective=v(0,0,40);
  const strafe=(x:number)=>new Map([['t',{...emptyInput(),yaw:Math.PI,moveX:x}],['s',{...emptyInput(),yaw:0}]]);
  for(let i=0;i<20;i++)sim.step(1/60,strafe(0));const seen=sim.time;for(let i=0;i<12;i++)sim.step(1/60,strafe(1));
  assert.ok(Math.abs(t.pos.x)>.6,'target has moved off the line of fire');
  const fire=(viewTime?:number)=>{s.fireTimer=0;const before=t.hp;sim.step(1/60,new Map([['s',{...emptyInput(),yaw:0,pitch:-.02,fire:true,viewTime}],['t',{...emptyInput(),yaw:Math.PI}]]));return before-t.hp;};
  assert.equal(fire(),0,'without compensation the shot misses');assert.ok(fire(seen)>0,'with the shooter’s view time the shot hits');
});
test('armor reduces each hit by up to 5 but beams ignore it',()=>{
  const sim=arena(),a=add(sim,'a','grav',0,10),t=add(sim,'t','byte',1,0);
  sim.damage(t,8,a,'weapon');assert.equal(t.hp,550-4);sim.damage(t,8,a,'beam');assert.equal(t.hp,550-4-8);sim.damage(t,20,a,'weapon');assert.equal(t.hp,550-4-8-15);
});
test('lag compensation advances a network player’s projectiles by their view lag',()=>{
  const sim=arena('control'),k=add(sim,'k','kestrel',0,10);sim.state.match.objective=v(0,0,40);
  for(let i=0;i<30;i++)sim.step(1/60,new Map([['k',{...emptyInput(),yaw:0}]]));
  sim.step(1/60,new Map([['k',{...emptyInput(),yaw:0,fire:true,viewTime:sim.time-.1}]]));const late=sim.state.projectiles.find(p=>p.owner==='k')!;
  assert.ok(late.pos.z<10-3,`advanced to z=${late.pos.z.toFixed(2)}`);
});
