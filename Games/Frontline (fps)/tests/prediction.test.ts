import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/shared/simulation';
import { Predictor } from '../src/client/prediction';
import { emptyInput } from '../src/shared/types';
import { v } from '../src/shared/math';

test('client prediction moves the local hero immediately and reconciles with the server',()=>{
  const server=new Simulation({mode:'control',mapId:'helios',difficulty:'standard',preparation:0,seed:1});server.state.match.phase='playing';
  const me=server.addPlayer('me','me','ranger',0);me.pos=v(10,0,10);me.status={};
  const snapshot=structuredClone(server.snapshot()),predictor=new Predictor(),forward={...emptyInput(),moveZ:1,yaw:0};
  let view=snapshot;for(let i=0;i<30;i++)view=predictor.apply(snapshot,'me',forward,1/60);
  const moved=10-view.actors.find(a=>a.id==='me')!.pos.z;assert.ok(moved>.5,`predicted ${moved.toFixed(2)} m before the server moved`);
  assert.equal(snapshot.actors.find(a=>a.id==='me')!.pos.z,10,'the snapshot itself is never modified');
  // Small disagreements ease back; large ones (a knockback the client could not predict) snap.
  const far=structuredClone(snapshot);far.actors.find(a=>a.id==='me')!.pos=v(-10,0,-10);
  view=predictor.apply(far,'me',{...emptyInput(),yaw:0},1/60);const p=view.actors.find(a=>a.id==='me')!.pos;assert.ok(Math.hypot(p.x+10,p.z+10)<.2,'snaps on large error');
});
