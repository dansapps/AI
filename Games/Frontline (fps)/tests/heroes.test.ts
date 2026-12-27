import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/shared/simulation';
import { HEROES } from '../src/shared/heroes';
import { emptyInput, type Input, type Team } from '../src/shared/types';
import { v, dist } from '../src/shared/math';

// Behavioral checks for the signature mechanics of each hero added for the full 32-hero roster.
function arena(){
  const sim=new Simulation({mode:'practice',mapId:'helios',difficulty:'standard',preparation:0,seed:7});
  sim.map={...sim.map,boxes:[],ramps:[],packs:[]};sim.state.packs=[];sim.state.match.phase='playing';
  return sim;
}
function add(sim:Simulation,id:string,hero:string,team:Team,z:number,x=0){const a=sim.addPlayer(id,id,hero,team);a.pos=v(x,0,z);a.status={...a.status,invulnerable:0};a.yaw=team?Math.PI:0;return a;}
type Inputs=Record<string,Partial<Input>>;
function run(sim:Simulation,seconds:number,inputs:Inputs={}){for(let i=0;i<Math.round(seconds*60);i++)sim.step(1/60,new Map(Object.entries(inputs).map(([id,p])=>{const a=sim.state.actors.find(x=>x.id===id)!;return [id,{...emptyInput(),yaw:a.yaw,pitch:a.pitch,...p}];})));}
const press=(sim:Simulation,inputs:Inputs)=>{run(sim,1/60,inputs);run(sim,1/60,Object.fromEntries(Object.keys(inputs).map(id=>[id,{}])));};
const wall=(sim:Simulation,z:number,x=0)=>{sim.map={...sim.map,boxes:[...sim.map.boxes,{x,y:3,z,w:12,h:6,d:1,style:'building'}]};};

test('byte: matrix eats projectiles, the mech ejects a pilot, and self-destruct detonates',()=>{
  const sim=arena(),d=add(sim,'d','byte',0,10),k=add(sim,'k','kestrel',1,0);
  sim.projectile(k,'kestrel',120,32,3);run(sim,.6,{d:{alt:true}});assert.equal(d.hp,550);assert.ok(d.energy<100);
  sim.damage(d,2000,k);assert.equal(d.alive,true);assert.equal(d.heroId,'bytepilot');assert.equal(d.hp,150);assert.equal(k.stats.eliminations,0);
  d.ult=100;assert.equal(sim.ultimate(d),true);assert.equal(d.heroId,'byte');assert.equal(d.hp,550);
  const victim=add(sim,'v','ranger',1,4),hidden=add(sim,'h','ranger',1,-14);wall(sim,-10);
  d.ult=100;sim.ultimate(d);assert.equal(d.heroId,'bytepilot');run(sim,3.1);
  assert.equal(victim.alive,false,'self-destruct eliminates targets in line of sight');assert.equal(hidden.alive,true,'walls block self-destruct');
  sim.damage(d,500,k);assert.equal(d.alive,false);run(sim,9);assert.equal(d.heroId,'byte');
});
test('sentinel: fortify halves damage and ignores stuns; barrier, halt, and supercharger work',()=>{
  const sim=arena(),s=add(sim,'s','sentinel',0,10),e=add(sim,'e','ranger',1,-20),ally=add(sim,'a','ranger',0,9,2);
  sim.ability(s,1,emptyInput());s.status.stunned=sim.time+2;assert.equal(sim.incapacitated(s),false);
  sim.damage(s,100,e);assert.ok(s.hp>=400-50&&s.hp<400-40,`fortified hp ${s.hp}`);
  sim.ability(s,2,emptyInput());run(sim,1.5);const barrier=sim.state.barriers.find(b=>b.kind==='protector');assert.ok(barrier,'barrier deployed');
  const before=barrier!.hp;sim.shot(e,50,65);assert.equal(barrier!.hp,before-50);
  const target=add(sim,'t','ranger',1,2,4);sim.ability(s,0,emptyInput());run(sim,.3);press(sim,{s:{alt:true}});assert.ok(target.vel.x<0,'halt pulls toward the implosion');
  s.ult=100;sim.ultimate(s);run(sim,.1);assert.ok(sim.active(ally,'supercharged'));
  const victim=add(sim,'victim','ranger',1,0,3);sim.damage(victim,100,ally);assert.equal(victim.hp,50);
});
test('eclipse: barrier travels, stops, and recalls; grasp converts projectiles; flux slams for half health',()=>{
  const sim=arena(),e=add(sim,'e','eclipse',0,10),k=add(sim,'k','kestrel',1,-10);
  sim.ability(e,0,emptyInput());const b=sim.state.barriers.find(x=>x.kind==='experimental')!;assert.ok(b.vel);
  run(sim,.5);const z=b.pos.z;assert.ok(z<4,'barrier floats forward');sim.ability(e,0,emptyInput());run(sim,.5);assert.equal(b.pos.z,z,'second press stops it');
  b.hp=400;press(sim,{e:{reload:true}});assert.equal(sim.state.barriers.length,0);assert.ok(Math.abs(e.barrier-400)<2);
  sim.ability(e,1,emptyInput());sim.projectile(k,'kestrel',120,32,3);run(sim,.8,{e:{}});assert.equal(e.hp,400);assert.ok(Math.abs(e.overhealth-72)<1,`grasp shields ${e.overhealth}`);
  const r=add(sim,'r','ranger',1,4);e.pitch=-.33;e.ult=100;assert.equal(sim.ultimate(e),true);run(sim,2.4);assert.ok(Math.abs(r.hp-100)<1,`flux leaves half health, got ${r.hp}`);
});
test('gyro: rolling is faster, adaptive shield scales, piledriver launches, and mines detonate',()=>{
  const sim=arena(),g=add(sim,'g','gyro',0,20),e1=add(sim,'e1','ranger',1,14,3),e2=add(sim,'e2','ranger',1,14,-3);
  sim.ability(g,1,emptyInput());run(sim,2,{g:{moveZ:1}});assert.ok(Math.hypot(g.vel.x,g.vel.z)>8,'ball speed');
  g.pos=v(0,0,10);g.vel=v();sim.ability(g,2,emptyInput());assert.equal(g.overhealth,300);
  g.pos=v(0,6,14);g.grounded=false;g.vel=v();e1.pos=v(3,0,14);press(sim,{g:{crouch:true}});run(sim,1);assert.ok(e1.hp<200,'piledriver damage');
  g.ult=100;sim.ultimate(g);const mines=sim.state.fields.filter(f=>f.kind==='mine');assert.ok(mines.length>=8);
  run(sim,1);e2.pos={...mines[0].pos};const before=e2.hp;run(sim,.1);assert.ok(e2.hp<=before-120||!e2.alive,'mine damage');
});
test('marshal: fan the hammer empties the cylinder, roll reloads, flashbang stuns, deadeye executes',()=>{
  const sim=arena(),m=add(sim,'m','marshal',0,10),e=add(sim,'e','gyro',1,4);
  run(sim,1,{m:{alt:true}});assert.equal(m.ammo,0);assert.ok(e.hp<700);
  sim.ability(m,1,emptyInput());assert.equal(m.ammo,6);m.pos=v(0,0,10);
  const close=add(sim,'c','ranger',1,8);sim.ability(m,2,emptyInput());run(sim,.3);assert.ok(sim.active(close,'stunned'));
  const r=add(sim,'r','ranger',1,-5,1);m.ult=100;sim.ultimate(m);run(sim,1.6,{m:{}});press(sim,{m:{fire:true}});assert.equal(r.alive,false,'deadeye kills a charged target');
});
test('spur: aimed shots hit harder, dynamite burns, and the robot partner fights',()=>{
  const sim=arena(),s=add(sim,'s','spur',0,10),e=add(sim,'e','gyro',1,0);
  const before=e.hp;run(sim,1/60,{s:{fire:true,alt:true}});assert.equal(before-e.hp,70,'75 minus armor');
  const r=add(sim,'r','ranger',1,4,1.5);sim.ability(s,2,emptyInput());run(sim,1.6);assert.ok(sim.active(r,'burn')||!r.alive,'dynamite ignites');
  const hp=r.hp;run(sim,1);assert.ok(r.hp<hp||!r.alive);
  const t=add(sim,'t','gyro',1,-6);s.ult=100;sim.ultimate(s);run(sim,3);assert.ok(t.hp<700,'robot partner damages enemies');
});
test('siege: sentry roots, has 300 rounds and ironclad; self-repair heals; tank fires shells',()=>{
  const sim=arena(),s=add(sim,'s','siege',0,10),e=add(sim,'e','ranger',1,-10);
  sim.ability(s,1,emptyInput());assert.equal(s.ammo,300);run(sim,1,{s:{moveZ:1}});assert.ok(dist(s.pos,v(0,0,10))<.01,'sentry cannot move');
  sim.damage(s,100,e);assert.equal(s.hp,215);
  run(sim,1,{s:{ability:true}});assert.ok(s.hp>280,'self-repair');
  run(sim,.3);s.ult=100;sim.ultimate(s);run(sim,1/60,{s:{fire:true}});assert.ok(sim.state.projectiles.some(p=>p.kind==='shell'));
});
test('gauntlet: rocket punch slams into walls, uppercut launches, abilities grant shields, ammo regenerates',()=>{
  const sim=arena(),g=add(sim,'g','gauntlet',0,10),e=add(sim,'e','gyro',1,6);wall(sim,3.4);
  run(sim,1,{g:{alt:true}});run(sim,.5,{g:{}});assert.ok(e.hp<=600,`punch damage ${e.hp}`);assert.ok(g.overhealth>0,'best defense shields');
  const u=add(sim,'u','ranger',1,-8,10);g.pos=v(10,0,-5);g.vel=v();sim.state.walls=[];sim.ability(g,2,emptyInput());run(sim,.05);assert.ok(u.vel.y>4,'uppercut launches');
  g.ammo=0;g.status.fired=sim.time-1;run(sim,2);assert.equal(g.ammo,4);
});
test('mimic: duplicate copies an enemy hero and reverts on lethal damage; focus beam executes low targets',()=>{
  const sim=arena(),m=add(sim,'m','mimic',0,10),b=add(sim,'b','bulwark',1,0);
  m.hp=120;m.ult=100;assert.equal(sim.ultimate(m),true);assert.equal(m.heroId,'bulwark');assert.equal(m.baseHero,'mimic');assert.equal(m.hp,500);
  sim.damage(m,2000,b);assert.equal(m.alive,true);assert.equal(m.heroId,'mimic');assert.equal(m.hp,120);assert.equal(m.stats.deaths,0);
  const low=add(sim,'low','ranger',1,4),full=add(sim,'full','ranger',1,4,8);low.hp=80;
  sim.ability(m,2,emptyInput());run(sim,1,{m:{}});const lowDamage=80-low.hp;m.pos=v(8,0,10);m.cooldowns=[0,0,0];sim.ability(m,2,emptyInput());run(sim,1,{m:{}});
  assert.ok(lowDamage>=60||!low.alive,`low target damage ${lowDamage}`);assert.ok(200-full.hp<=60,`full target damage ${200-full.hp}`);
  const s=add(sim,'s','ranger',1,2,-6);m.pos=v(-6,0,10);sim.ability(m,0,emptyInput());run(sim,.3);assert.ok(sim.state.projectiles.some(p=>p.kind==='sticky'&&p.target==='s'));run(sim,1.2);assert.ok(s.hp<200);
});
test('quiver: full draw outdamages a tap, storm arrows fire rapidly, sonic reveals, dragon passes walls',()=>{
  const sim=arena(),q=add(sim,'q','quiver',0,10),e=add(sim,'e','gyro',1,0);
  run(sim,.8,{q:{fire:true}});run(sim,.4,{q:{}});const full=600-e.hp;assert.ok(full>=115,`full draw ${full}`);
  e.hp=600;run(sim,.6);run(sim,.05,{q:{fire:true}});run(sim,.4,{q:{}});assert.ok(600-e.hp<80,`tap ${600-e.hp}`);
  e.hp=600;sim.ability(q,2,emptyInput());run(sim,1.6,{q:{fire:true}});assert.ok((q.status.storm??0)<=1);assert.ok(600-e.hp>=200);
  const hidden=add(sim,'h','ranger',1,-20);wall(sim,-15);q.cooldowns=[0,0,0];sim.ability(q,1,emptyInput());run(sim,.5);assert.ok(sim.state.fields.some(f=>f.kind==='sonic'));
  q.ult=100;sim.ultimate(q);run(sim,3);assert.ok(hidden.hp<200||!hidden.alive,'dragon passes through walls');
});
test('fuse: mine jumps without self-damage, trap roots, tire detonates, and total mayhem drops grenades',()=>{
  const sim=arena(),f=add(sim,'f','fuse',0,10),e=add(sim,'e','gyro',1,0);
  f.pitch=-1.2;sim.ability(f,1,emptyInput());run(sim,.6);press(sim,{f:{alt:true}});assert.ok(f.vel.y>4||!f.grounded,'mine launches Fuse');assert.equal(f.hp,200);
  f.pos=v(0,0,10);f.vel=v();f.pitch=-.5;sim.ability(f,2,emptyInput());run(sim,1.2);const trap=sim.state.fields.find(x=>x.kind==='trap');assert.ok(trap);
  run(sim,.5);e.pos={...trap!.pos};run(sim,.1);assert.ok(sim.active(e,'rooted'));
  e.status.rooted=0;e.pos=v(0,0,0);e.hp=700;f.pitch=0;f.ult=100;sim.ultimate(f);run(sim,.8,{f:{}});assert.ok(e.hp<500||!e.alive,`tire damage ${e.hp}`);
  sim.damage(f,500,e);assert.equal(f.alive,false);assert.equal(sim.state.projectiles.filter(p=>p.kind==='frag').length,6);
});
test('rime: the stream freezes, ice wall blocks shots, cryo-freeze is invulnerable and heals',()=>{
  const sim=arena(),r=add(sim,'r','rime',0,10),e=add(sim,'e','ranger',1,5);
  run(sim,1.6,{r:{fire:true}});assert.ok(sim.active(e,'frozen'),'stream freezes');
  const far=add(sim,'far','ranger',1,-10,6);r.pos=v(6,0,10);r.pitch=-.12;sim.ability(r,2,emptyInput());assert.ok(sim.state.walls.length>=3);
  const hp=far.hp;far.yaw=Math.PI;sim.shot(r,50,65);r.yaw=0;assert.equal(far.hp,hp,'wall blocks');
  r.hp=100;sim.ability(r,1,emptyInput());sim.damage(r,100,e);assert.equal(r.hp,100);run(sim,4);assert.ok(r.hp>=240);
});
test('glitch: hack disables abilities, stealth breaks on damage, translocator teleports, EMP cripples',()=>{
  const sim=arena(),g=add(sim,'g','glitch',0,10),e=add(sim,'e','ranger',1,2);
  run(sim,.8,{g:{alt:true}});assert.ok(sim.active(e,'hacked'));assert.equal(sim.ability(e,2,emptyInput()),false);
  sim.ability(g,1,emptyInput());assert.ok(sim.active(g,'invisible'));sim.damage(g,10,e);assert.equal(sim.active(g,'invisible'),false);
  g.pitch=-.3;sim.ability(g,2,emptyInput());run(sim,1);const beacon=sim.state.fields.find(f=>f.kind==='beacon');assert.ok(beacon);
  g.pos=v(10,0,20);press(sim,{g:{ability:true}});assert.ok(dist(g.pos,beacon!.pos)<.1);
  const b=add(sim,'b','bulwark',1,0,12);g.pos=v(10,0,5);run(sim,1/60,{b:{alt:true}});assert.equal(sim.state.barriers.length,1);
  const r=add(sim,'r','ranger',1,8,10);g.ult=100;sim.ultimate(g);assert.ok(Math.abs(r.hp-120)<1);assert.equal(sim.state.barriers[0]?.hp??0,0);assert.ok(sim.active(b,'hacked'));
});
test('lattice: beam ramps up, sentries slow, teleporter moves allies, photon barrier blocks',()=>{
  const sim=arena(),l=add(sim,'l','lattice',0,10),e=add(sim,'e','grav',1,4);
  run(sim,1,{l:{fire:true}});const first=400-e.hp;e.hp=400;run(sim,1,{l:{fire:true}});const second=400-e.hp;assert.ok(second>first*1.4,`ramp ${first} -> ${second}`);
  const r=add(sim,'r','ranger',1,2,6);l.pos=v(6,0,8);l.pitch=-.6;sim.ability(l,1,emptyInput());run(sim,1);assert.ok(r.hp<200);assert.ok(sim.active(r,'slow'));
  const ally=add(sim,'ally','ranger',0,12,-10);l.pos=v(-10,0,14);l.pitch=-.25;l.yaw=0;sim.ability(l,2,emptyInput());const exit=sim.state.fields.find(f=>f.kind==='tpexit')!;
  ally.pos={...sim.state.fields.find(f=>f.kind==='tpentry')!.pos};run(sim,.1);assert.ok(dist(ally.pos,exit.pos)<2,'teleported');
  l.ult=100;l.pitch=0;sim.ultimate(l);const shooter=add(sim,'sh','ranger',1,-20,-10);const hp=l.hp;sim.shot(shooter,50,65);assert.equal(l.hp,hp);
});
test('relay: healing grenades heal, immortality prevents death, matrix doubles damage, exo boots leap',()=>{
  const sim=arena(),r=add(sim,'r','relay',0,10),ally=add(sim,'a','ranger',0,4),e=add(sim,'e','gyro',1,-6);ally.hp=50;
  r.pitch=-.2;sim.ability(r,0,emptyInput());run(sim,1);assert.ok(ally.hp>=100,`grenade healing ${ally.hp}`);
  r.pitch=-.6;sim.ability(r,2,emptyInput());run(sim,1.2);assert.ok(sim.state.fields.some(f=>f.kind==='immortal'));
  ally.pos={...sim.state.fields.find(f=>f.kind==='immortal')!.pos};run(sim,.1);sim.damage(ally,1000,e);assert.equal(ally.alive,true);assert.ok(ally.hp>=19);
  r.pitch=0;r.ult=100;sim.ultimate(r);const s=add(sim,'s','ranger',0,12,-2);s.pos=v(0,0,12);const before=e.hp;sim.shot(s,20,65,0,0,1,false,false);assert.equal(before-e.hp,35,'20 doubled minus armor');
  r.pos=v(6,0,10);run(sim,.3,{r:{crouch:true}});run(sim,1/60,{r:{crouch:true,jump:true}});assert.ok(r.vel.y>12);
});
test('aegis: flail hits inspire healing, repair packs heal, shield blocks, whip knocks back, rally armors',()=>{
  const sim=arena(),b=add(sim,'b','aegis',0,10),ally=add(sim,'a','ranger',0,12,3),e=add(sim,'e','gyro',1,6);ally.hp=100;
  run(sim,1/60,{b:{fire:true}});assert.ok(e.hp<700);assert.ok(sim.active(b,'inspire'));run(sim,2,{b:{}});assert.ok(ally.hp>120,`inspire ${ally.hp}`);
  b.yaw=Math.atan2(3,-2);sim.ability(b,2,emptyInput());assert.ok(ally.hp>=180||ally.overhealth>0);b.yaw=0;
  run(sim,1/60,{b:{alt:true}});const shield=sim.state.barriers.find(x=>x.owner==='b');assert.ok(shield);const hp=b.hp;e.yaw=0;e.pos=v(0,0,1);e.yaw=Math.PI;sim.shot(e,40,65);assert.equal(b.hp,hp);
  e.pos=v(0,0,4);e.vel=v();sim.ability(b,1,emptyInput());assert.ok(e.vel.z<-5,'whip pushes away');
  b.ult=100;sim.ultimate(b);run(sim,2,{b:{}});assert.ok(ally.overhealth>30);
});
test('volt arcs to several enemies in a cone; bulwark pins and slams; goliath hook travels before pulling',()=>{
  const sim=arena(),w=add(sim,'w','volt',0,10),e1=add(sim,'e1','ranger',1,4,-1),e2=add(sim,'e2','ranger',1,4,1.5),far=add(sim,'far','ranger',1,-8);
  run(sim,.5,{w:{fire:true}});assert.ok(e1.hp<200&&e2.hp<200,'both targets in the cone take damage');assert.equal(far.hp,200,'out-of-range target untouched');
  const b=add(sim,'b','bulwark',0,20,20),p=add(sim,'p','ranger',1,14,20);wall(sim,4,20);sim.ability(b,1,emptyInput());run(sim,1.2,{b:{}});
  assert.ok(!p.alive||p.hp<=200-300+1,'pinned target is slammed');
  const g=add(sim,'g','goliath',0,30,-20),t=add(sim,'t','ranger',1,14,-20);g.pitch=-.06;sim.ability(g,1,emptyInput());run(sim,1/60);assert.equal(t.hp,200,'hook is not instant');
  run(sim,.5);assert.ok(t.hp<200);assert.ok(Math.abs(t.pos.z-28)<.6,`pulled to the hooker, z=${t.pos.z.toFixed(1)}`);
});
