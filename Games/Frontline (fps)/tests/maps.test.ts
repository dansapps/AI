import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS, MAP_SETS } from '../src/shared/maps';
import { Navigation } from '../src/shared/navigation';
import { Simulation } from '../src/shared/simulation';
import { routeLength, routePoint, v, flatDist } from '../src/shared/math';
import type { MapDef, V3 } from '../src/shared/types';

// Layout invariants for every arena: places heroes must stand are open, objectives are reachable, and the payload has a clear road.
const solidAt=(map:MapDef,p:V3,margin:number)=>map.boxes.some(b=>b.y-b.h/2<2.2&&b.y+b.h/2>.2&&Math.abs(p.x-b.x)<b.w/2+margin&&Math.abs(p.z-b.z)<b.d/2+margin);
const pitAt=(map:MapDef,p:V3,margin=0)=>(map.holes??[]).some(h=>Math.abs(p.x-h.x)<h.w/2+margin&&Math.abs(p.z-h.z)<h.d/2+margin);
const objectives=(map:MapDef,mode:string)=>mode==='horde'?[...map.points,...map.doors!]:mode==='control'?map.points:mode==='assault'?map.points:mode==='hybrid'?[map.points[0],map.route[map.route.length-1]]:[map.route[0],map.route[map.route.length-1]];
for(const set of Object.values(MAP_SETS))for(const id of set.stages){
  const map=MAPS[id];
  test(`${set.name} / ${map.stage??id}: spawns, objectives, and packs are open and reachable`,()=>{
    const nav=new Navigation(map),spawns=[...map.spawns,...(map.spawnStages??[]).flat()];
    for(const s of spawns){assert.ok(!solidAt(map,s,.5),`${id} spawn ${JSON.stringify(s)} is inside geometry`);assert.ok(!pitAt(map,s,1),`${id} spawn over a pit`);assert.ok(nav.walkable(s),`${id} spawn not walkable`);}
    for(const p of map.packs){assert.ok(!solidAt(map,p.pos,.3),`${id} pack ${JSON.stringify(p.pos)} inside geometry`);assert.ok(!pitAt(map,p.pos,.5),`${id} pack over a pit`);}
    for(const goal of objectives(map,set.mode)){
      if(set.mode!=='control')assert.ok(!pitAt(map,goal,1),`${id} objective over a pit`);
      for(const s of spawns){const path=nav.path(s,goal);assert.ok(path.length>0,`${id}: no path from ${JSON.stringify(s)} to ${JSON.stringify(goal)}`);assert.ok(flatDist(path[path.length-1],goal)<4,`${id}: path ends ${flatDist(path[path.length-1],goal).toFixed(1)}m from objective`);}
    }
  });
  if(set.mode==='escort'||set.mode==='hybrid')test(`${set.name}: payload route is clear of walls and pits`,()=>{
    const length=routeLength(map.route);assert.ok(length>(set.mode==='hybrid'?70:100),`${id} route is only ${length.toFixed(0)}m`);
    for(let d=0;d<=length;d+=1){const p=routePoint(map.route,d/length);assert.ok(!solidAt(map,p,1.2),`${id} route blocked at ${d}m (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);assert.ok(!pitAt(map,p,1.5),`${id} route crosses a pit at ${d}m`);}
  });
}
test('control arenas are point-symmetric so neither team is favoured',()=>{
  for(const set of Object.values(MAP_SETS).filter(s=>s.mode==='control'))for(const id of set.stages){
    const map=MAPS[id];assert.equal(flatDist(map.points[0],v()),0);assert.equal(flatDist(map.spawns[1],v(-map.spawns[0].x,0,-map.spawns[0].z)),0);
    for(const b of map.boxes)assert.ok(map.boxes.some(o=>Math.abs(o.x+b.x)<1e-6&&Math.abs(o.z+b.z)<1e-6&&o.w===b.w&&o.d===b.d&&o.h===b.h),`${id}: box at (${b.x}, ${b.z}) has no mirror`);
  }
});
test('control rounds rotate through the three stages and respawn everyone in the new arena',()=>{
  const sim=new Simulation({mode:'control',mapId:'aurora',difficulty:'standard',preparation:0,seed:3});sim.fillBots();
  assert.equal(sim.state.match.mapId,'aurora');const m=sim.state.match;m.phase='playing';
  m.owner=0;m.progress[0]=99.99;for(let i=0;i<120&&m.phase==='playing';i++)sim.step(1/60);for(const a of sim.state.actors)a.pos={...m.spawns[1-a.team]};
  for(let i=0;i<60*8&&m.round<2;i++)sim.step(1/60);
  assert.equal(m.round,2);assert.equal(m.mapId,'aurora-village');assert.ok(sim.state.actors.every(a=>flatDist(a.pos,m.spawns[a.team])<8));
});
test('falling into a pit eliminates and credits the last attacker',()=>{
  const sim=new Simulation({mode:'control',mapId:'helios',difficulty:'standard',preparation:0,seed:3});const m=sim.state.match;m.phase='playing';
  const a=sim.addPlayer('a','a','ranger',0),b=sim.addPlayer('b','b','tempo',1);a.status={};b.status={};
  const pit=MAPS.helios.holes![0];a.pos=v(pit.x-pit.w/2-.6,0,pit.z);b.pos=v(a.pos.x-4,0,a.pos.z);sim.damage(a,10,b);a.vel=v(9,4,0);a.status.knockback=sim.time+.5;
  for(let i=0;i<120;i++)sim.step(1/60);assert.equal(a.alive,false);assert.equal(b.stats.eliminations,1);
});
test('attack spawns move forward as objectives fall',()=>{
  const sim=new Simulation({mode:'assault',mapId:'sanctum',difficulty:'standard',preparation:0,seed:3});const m=sim.state.match;
  assert.deepEqual(m.spawns[0],MAPS.sanctum.spawns[0]);m.objectiveIndex=1;sim.updateSpawns();assert.deepEqual(m.spawns[0],MAPS.sanctum.spawnStages![0][0]);assert.deepEqual(m.spawns[1],MAPS.sanctum.spawnStages![0][1]);
});
