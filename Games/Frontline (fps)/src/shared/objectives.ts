import type { GameState, MapDef, Team } from './types';
import { clamp, flatDist, routeLength, routePoint } from './math';

// Objective rules run identically in the browser and on the authoritative LAN server.
export function advanceObjective(s:GameState,map:MapDef,dt:number):string|null {
  const m=s.match;
  // Co-op runs are decided by the wave director in the simulation.
  if(m.mode==='practice'||m.mode==='horde'||m.phase!=='playing')return null;
  const counts:[number,number]=[0,0];
  for(const a of s.actors)if(a.alive&&a.pos.y<4&&flatDist(a.pos,m.objective)<(m.mode==='control'||m.mode==='elimination'?7:5)){
    counts[a.team]++;a.stats.objective+=dt;
  }
  m.contested=counts[0]>0&&counts[1]>0;
  if(m.mode==='ffa'){
    // Free-for-all scores final blows (eliminations minus assists): first to 20, or the leader when time runs out.
    m.remaining=Math.max(0,m.remaining-dt);const blows=(a:{stats:{eliminations:number;assists:number}})=>a.stats.eliminations-a.stats.assists;
    const ranked=[...s.actors].sort((a,b)=>blows(b)-blows(a)),top=ranked[0];
    if(top&&(blows(top)>=20||m.remaining===0)){m.winner=m.remaining===0&&ranked[1]&&blows(ranked[1])===blows(top)?-1:top.team;m.phase='finished';return 'MATCH COMPLETE';}
    return null;
  }
  if(m.mode==='deathmatch'){
    m.remaining=Math.max(0,m.remaining-dt);m.progress=[m.score[0],m.score[1]];
    const leader:Team|-1=m.score[0]>=30?0:m.score[1]>=30?1:-1;
    if(leader!==-1||m.remaining===0){m.winner=leader!==-1?leader:m.score[0]===m.score[1]?-1:m.score[0]>m.score[1]?0:1;m.phase='finished';return 'MATCH COMPLETE';}
    return null;
  }
  if(m.mode==='ctf'){
    m.remaining=Math.max(0,m.remaining-dt);
    const at=(id:string)=>s.actors.find(a=>a.id===id),touching=(team:Team,pos:{x:number;y:number;z:number})=>s.actors.find(a=>a.alive&&a.team===team&&flatDist(a.pos,pos)<1.6&&Math.abs(a.pos.y-pos.y)<2.5);
    let news:string|null=null;
    for(const t of [0,1] as Team[]){
      const f=m.flags[t],carrier=f.carrier?at(f.carrier):undefined;
      if(f.carrier){
        // Carriers drop the flag when eliminated or when they teleport (more than 4 m in one tick).
        if(!carrier?.alive||flatDist(carrier.pos,f.pos)>4){f.carrier='';f.dropped=m.time;f.pos={x:f.pos.x,y:0,z:f.pos.z};news='FLAG DROPPED';}
        else f.pos={...carrier.pos};
        continue;
      }
      const home=flatDist(f.pos,f.home)<.5;
      if(!home&&(touching(t,f.pos)||m.time-f.dropped>12)){f.pos={...f.home};news='FLAG RETURNED';continue;}
      const thief=touching((1-t) as Team,f.pos);if(thief){f.carrier=thief.id;f.pos={...thief.pos};news='FLAG TAKEN';}
    }
    for(const t of [0,1] as Team[]){
      const mine=m.flags[t],theirs=m.flags[1-t],carrier=theirs.carrier?at(theirs.carrier):undefined;
      if(carrier&&carrier.team===t&&!mine.carrier&&flatDist(mine.pos,mine.home)<.5&&flatDist(carrier.pos,mine.home)<2.2){
        theirs.carrier='';theirs.pos={...theirs.home};m.score[t]++;carrier.stats.objective+=10;
        if(m.score[t]>=3){m.winner=t;m.phase='finished';return 'MATCH COMPLETE';}
        news='FLAG CAPTURED';
      }
    }
    m.progress=[m.score[0],m.score[1]];
    if(m.remaining===0){m.winner=m.score[0]===m.score[1]?-1:m.score[0]>m.score[1]?0:1;m.phase='finished';return 'MATCH COMPLETE';}
    return news;
  }
  if(m.mode==='elimination'){
    // No respawns: a round ends when one team is wiped out. After a minute the centre point unlocks to break stalemates.
    m.remaining=Math.max(0,m.remaining-dt);const alive=[0,1].map(t=>s.actors.some(a=>a.team===t&&a.alive));
    let roundWinner:Team|-1=!alive[0]&&alive[1]?1:!alive[1]&&alive[0]?0:-1;
    if(roundWinner===-1&&m.remaining<60){
      const t:Team|-1=counts[0]>0&&!counts[1]?0:counts[1]>0&&!counts[0]?1:-1;
      if(t!==-1){if(m.capturing!==t){m.capture=0;m.capturing=t;}m.capture+=dt*.12;if(m.capture>=1)roundWinner=t;}
    }
    if(roundWinner===-1&&m.remaining===0&&!alive[0]&&!alive[1])roundWinner=-1;
    if(roundWinner!==-1){m.score[roundWinner]++;m.winner=roundWinner;m.phase=m.score[roundWinner]>=3?'finished':'roundEnd';m.phaseTimer=6;return m.phase==='finished'?'MATCH COMPLETE':'ROUND COMPLETE';}
    if(m.remaining===0){m.phase='roundEnd';m.phaseTimer=6;m.winner=-1;return 'ROUND DRAW';}
    return null;
  }
  if(m.mode==='control'){
    const t:Team|-1=counts[0]>0?0:counts[1]>0?1:-1;
    if(!m.contested&&t!==-1&&t!==m.owner){
      if(m.capturing!==t){m.capture=Math.max(0,m.capture-dt*.25);if(m.capture===0)m.capturing=t;}
      else m.capture+=dt*.12*(1+Math.min(2,counts[t]-1)*.35);
      if(m.capture>=1){m.owner=t;m.capture=0;m.capturing=-1;m.overtimeActive=false;m.overtime=3;return 'OBJECTIVE CAPTURED';}
    }else if(!m.contested&&t===-1)m.capture=Math.max(0,m.capture-dt*.1);
    if(m.owner!==-1){
      m.progress[m.owner]=Math.min(100,m.progress[m.owner]+dt*1.18);
      if(m.progress[m.owner]>=100){
        const enemy=(1-m.owner) as Team;
        if(counts[enemy]>0){m.overtimeActive=true;m.overtime=3;}
        else if(m.overtimeActive)m.overtime=Math.max(0,m.overtime-dt);
        if(!m.overtimeActive||m.overtime===0){m.score[m.owner]++;m.winner=m.owner;m.phase=m.score[m.owner]>=2?'finished':'roundEnd';m.phaseTimer=7;return m.phase==='finished'?'MATCH COMPLETE':'ROUND COMPLETE';}
      }
    }
    return null;
  }
  m.remaining=Math.max(0,m.remaining-dt);
  const attack=m.attacker,defend=(1-attack) as Team;
  const capturing=m.mode==='assault'||m.mode==='hybrid'&&m.objectiveIndex===0;
  if(capturing){
    if(counts[attack]>0&&!counts[defend])m.capture+=dt*.055*(1+Math.min(2,counts[attack]-1)*.5);
    else if(counts[attack]===0)m.capture=Math.max(Math.floor((m.capture+1e-8)*3)/3,m.capture-dt*.075);
    m.progress[attack]=clamp(m.capture*100,0,100);
    if(m.capture>=1){
      m.score[attack]++;m.objectiveIndex++;m.capture=0;m.remaining+=180;
      if(m.mode==='assault'&&m.objectiveIndex>=2){m.winner=attack;m.phase='finished';return 'MATCH COMPLETE';}
      m.objective=m.mode==='hybrid'?routePoint(map.route,0):{...map.points[Math.min(m.objectiveIndex,map.points.length-1)]};
      m.overtimeActive=false;m.overtime=3;return 'OBJECTIVE CAPTURED';
    }
  }else{
    // The payload moves at a fixed speed in meters per second, so longer routes take longer to complete.
    const length=routeLength(map.route)||1,marks=map.checkpoints??(m.mode==='hybrid'?[.5]:[1/3,2/3]);
    if(counts[attack]>0&&counts[defend]===0){
      m.payload+=dt*[0,1.05,1.17,1.28][Math.min(3,counts[attack])]/length;m.payloadIdle=0;
    }else{
      m.payloadIdle+=dt;if(m.payloadIdle>10&&counts[attack]===0)m.payload=Math.max(marks[m.checkpoint-1]??0,m.payload-dt*.4/length);
    }
    m.payload=clamp(m.payload,0,1);m.objective=routePoint(map.route,m.payload);m.progress[attack]=m.payload*100;
    const reached=marks.filter(c=>m.payload>=c-1e-8).length+(m.payload>=1-1e-8?1:0);
    if(reached>m.checkpoint){m.score[attack]++;m.checkpoint=reached;m.remaining+=90;if(m.payload>=1-1e-8){m.winner=attack;m.phase='finished';return 'MATCH COMPLETE';}return 'CHECKPOINT REACHED';}
  }
  if(m.remaining===0){
    if(counts[attack]>0){m.overtimeActive=true;m.overtime=3;}
    else if(m.overtimeActive)m.overtime=Math.max(0,m.overtime-dt);
    if(!m.overtimeActive||m.overtime<=0){m.winner=defend;m.phase='finished';return 'MATCH COMPLETE';}
  }
  return null;
}
