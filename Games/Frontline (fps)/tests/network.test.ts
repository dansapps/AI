import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { createGameServer } from '../server/index';
import { GameRoom, roomOptions } from '../src/shared/room';
import { emptyInput } from '../src/shared/types';

function message(ws:WebSocket,type:string):Promise<any>{return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{ws.off('message',handler);reject(new Error(`No ${type} message`));},4000);const handler=(raw:Buffer)=>{const data=JSON.parse(raw.toString());if(data.type===type){clearTimeout(timer);ws.off('message',handler);resolve(data);}};ws.on('message',handler);});}
async function connect(url:string,name:string){const ws=new WebSocket(url);await new Promise<void>((r,e)=>{ws.once('open',r);ws.once('error',e);});const ready=message(ws,'welcome');ws.send(JSON.stringify({type:'join',name,room:'TEST42',heroId:'ranger',mode:'control',mapId:'helios',difficulty:'standard'}));return {ws,welcome:await ready};}

test('LAN clients share one authoritative 6v6 state and disconnects backfill bots',async()=>{
  const game=createGameServer();await new Promise<void>(r=>game.server.listen(0,'127.0.0.1',r));const address=game.server.address() as {port:number};
  const sockets:WebSocket[]=[];
  try{
    const first=await connect(`ws://127.0.0.1:${address.port}/socket`,'Alice');sockets.push(first.ws);
    const second=await connect(`ws://127.0.0.1:${address.port}/socket`,'Bob');sockets.push(second.ws);
    assert.equal(first.welcome.room,second.welcome.room);assert.notEqual(first.welcome.id,second.welcome.id);
    const update=await message(first.ws,'state');assert.equal(update.state.actors.length,12);assert.equal(update.state.actors.filter((a:any)=>!a.bot).length,2);
    const a=update.state.actors.find((a:any)=>a.id===first.welcome.id),b=update.state.actors.find((a:any)=>a.id===second.welcome.id);assert.notEqual(a.team,b.team);
    first.ws.send(JSON.stringify({type:'input',input:{...emptyInput(),moveX:1,yaw:0}}));await new Promise(r=>setTimeout(r,180));
    const next=await message(first.ws,'state');assert.ok(next.state.actors.find((p:any)=>p.id===a.id).pos.x>a.pos.x);
    const safeX=next.state.actors.find((p:any)=>p.id===a.id).pos.x;
    first.ws.send(JSON.stringify({type:'input',input:{...emptyInput(),yaw:'NaN',moveX:'hack',hp:9999,pos:{x:99999,y:99999,z:99999}}}));
    const valid=await message(first.ws,'state');assert.ok(valid.state.actors.every((p:any)=>[p.hp,p.pos.x,p.pos.y,p.pos.z].every(Number.isFinite)));
    assert.ok(valid.state.actors.find((p:any)=>p.id===a.id).hp<=200);assert.ok(Math.abs(safeX)<30);
    // Team chat reaches teammates only; comms callouts are validated and flagged.
    const heard=message(first.ws,'chat');let leaked=false;const spy=(raw:Buffer)=>{if(JSON.parse(raw.toString()).type==='chat')leaked=true;};second.ws.on('message',spy);
    first.ws.send(JSON.stringify({type:'chat',text:'<b>push</b> now',comms:false}));const line=await heard;assert.equal(line.text,'bpush/b now');assert.equal(line.from,'Alice');
    await new Promise(r=>setTimeout(r,150));second.ws.off('message',spy);assert.equal(leaked,false,'chat must not reach the other team');
    second.ws.close();await new Promise<void>(r=>second.ws.once('close',()=>r()));await new Promise(r=>setTimeout(r,80));
    const backfill=await message(first.ws,'state');assert.equal(backfill.state.actors.length,12);assert.equal(backfill.state.actors.filter((p:any)=>!p.bot).length,1);
    const health=await fetch(`http://127.0.0.1:${address.port}/health`).then(r=>r.json()) as any;assert.equal(health.ok,true);assert.equal(health.players,1);
  }finally{for(const ws of sockets)ws.close();await game.close();}
});
test('a dropped player can reconnect within a minute and reclaim their hero',async()=>{
  const game=createGameServer();await new Promise<void>(r=>game.server.listen(0,'127.0.0.1',r));const address=game.server.address() as {port:number};const url=`ws://127.0.0.1:${address.port}/socket`;
  try{
    const first=await connect(url,'Casey');const id=first.welcome.id,hero=first.welcome.state.actors.find((a:any)=>a.id===id);
    first.ws.close();await new Promise(r=>setTimeout(r,120));
    const ws=new WebSocket(url);await new Promise<void>((r,e)=>{ws.once('open',r);ws.once('error',e);});const back=message(ws,'welcome');
    ws.send(JSON.stringify({type:'join',name:'Casey',room:'TEST42',heroId:'tempo',rejoin:id}));const welcome=await back;
    assert.equal(welcome.id,id);assert.equal(welcome.rejoined,true);const me=welcome.state.actors.find((a:any)=>a.id===id);assert.equal(me.bot,false);assert.equal(me.name,'Casey');assert.equal(me.heroId,hero.heroId);assert.equal(me.team,hero.team);
    ws.close();
  }finally{await game.close();}
});
test('co-op rooms seat every player as a defender, up to four',()=>{
  const room=new GameRoom('COOP01',roomOptions({mode:'horde',mapId:'ravencrest'}));const sent:unknown[]=[];
  for(let i=0;i<4;i++)assert.equal(room.join(`p${i}`,{name:`P${i}`,heroId:['ranger','tempo','bulwark','vesper'][i]},m=>sent.push(m)),null);
  assert.ok([0,1,2,3].every(i=>room.sim.state.actors.find(a=>a.id===`p${i}`)?.team===0));
  assert.match(room.join('p4',{name:'P4',heroId:'blink'},()=>{})??'',/full/);
});
