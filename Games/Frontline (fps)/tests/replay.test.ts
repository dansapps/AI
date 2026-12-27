import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/shared/simulation';
import { Recorder, Playback } from '../src/client/replay';
import { emptyInput } from '../src/shared/types';

test('replays reproduce a recorded match exactly, including hero swaps and comms',()=>{
  const options={mode:'control' as const,mapId:'aurora',difficulty:'standard' as const,seed:987,preparation:2,roleLock:true};
  const live=new Simulation(options),rec=new Recorder();live.addPlayer('player','P','ranger',0);live.fillBots();rec.start(options,{id:'player',name:'P',heroId:'ranger'});
  for(let i=0;i<60*40;i++){
    if(i===60){assert.ok(live.switchHero('player','blink'));rec.action('hero','blink');}
    if(i===900){live.comms('player','GROUP UP');rec.action('comms','GROUP UP');}
    const input={...emptyInput(),moveZ:Math.sin(i/50)>0?1:0,moveX:Math.cos(i/70),yaw:Math.sin(i/90)*.8,pitch:-.05,fire:i%40<20,shift:i%300===0,ability:i%500===1};
    rec.input(input);live.step(1/60,new Map([['player',input]]));
  }
  const replay=new Playback(rec.stop()!);while(!replay.done)replay.step();
  const digest=(s:Simulation)=>JSON.stringify({actors:s.state.actors.map(a=>[a.id,a.heroId,a.hp.toFixed(3),a.pos.x.toFixed(3),a.pos.z.toFixed(3),a.stats.eliminations,a.stats.deaths]),time:s.state.match.time.toFixed(3),progress:s.state.match.progress.map(p=>p.toFixed(3))});
  assert.equal(replay.sim.state.actors.find(a=>a.id==='player')!.heroId,'blink');assert.equal(digest(replay.sim),digest(live));
});
