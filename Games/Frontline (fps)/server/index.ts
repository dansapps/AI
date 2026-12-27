import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { GameRoom, encode, roomOptions } from '../src/shared/room';

type Client = { ws: WebSocket; id: string; room: string };
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../dist');
const MIME:Record<string,string>={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.ico':'image/x-icon'};
export function createGameServer(){
  const rooms=new Map<string,GameRoom>(),clients=new Set<Client>();
  const server=http.createServer(async(req,res)=>{
    try{
      if(req.url?.split('?')[0]==='/health'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:true,rooms:rooms.size,players:clients.size}));return;}
      const requestPath=decodeURIComponent(new URL(req.url??'/', 'http://localhost').pathname);
      const filename=path.resolve(ROOT,requestPath==='/'?'index.html':'.'+requestPath);
      if(!filename.startsWith(ROOT+path.sep)){res.writeHead(403);res.end('Forbidden');return;}
      if(!(await stat(filename)).isFile())throw new Error('Not a file');
      res.writeHead(200,{'Content-Type':MIME[path.extname(filename)]??'application/octet-stream','X-Content-Type-Options':'nosniff','Cache-Control':requestPath.startsWith('/assets/')?'public, max-age=31536000, immutable':'no-cache'});res.end(await readFile(filename));
    }catch{res.writeHead(404,{'Content-Type':'text/plain'});res.end('File not found. Run npm run build before starting the server.');}
  });
  const wss=new WebSocketServer({server,path:'/socket',maxPayload:8192,perMessageDeflate:false});
  function send(ws:WebSocket,data:unknown){if(ws.readyState===WebSocket.OPEN&&ws.bufferedAmount<512*1024)ws.send(encode(data));}
  wss.on('connection',ws=>{
    let client:Client|null=null,rate=0,rateTime=Date.now();
    ws.on('message',raw=>{
      if(Date.now()-rateTime>1000){rate=0;rateTime=Date.now();}if(++rate>100){ws.close(1008,'Message rate exceeded');return;}
      try{
        const packet=JSON.parse(raw.toString());
        if(packet.type==='join'&&!client){
          const code=String(packet.room??'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,12)||Math.random().toString(36).slice(2,8).toUpperCase();
          let room=rooms.get(code);
          if(!room){
            if(rooms.size>=16){send(ws,{type:'error',message:'All server rooms are occupied.'});return;}
            room=new GameRoom(code,roomOptions(packet));rooms.set(code,room);
          }
          const id=room.canRejoin(packet.rejoin)?String(packet.rejoin):randomUUID(),error=room.join(id,packet,data=>send(ws,data));
          if(error){send(ws,{type:'error',message:error});return;}
          client={ws,id,room:code};clients.add(client);
        }else if(packet.type==='ping')send(ws,{type:'pong',sent:packet.sent});
        else if(client)rooms.get(client.room)?.handle(client.id,packet);
      }catch{send(ws,{type:'error',message:'Invalid message.'});}
    });
    ws.on('close',()=>{if(!client)return;clients.delete(client);rooms.get(client.room)?.leave(client.id);});
    ws.on('error',()=>{});
  });
  const timer=setInterval(()=>{
    for(const [id,room] of rooms){
      if(room.members.size===0){if(Date.now()-room.idleSince>60000)rooms.delete(id);continue;}
      room.tick();
    }
  },1000/60);
  return {server,wss,rooms,close:async()=>{clearInterval(timer);for(const client of clients)client.ws.close();await new Promise<void>(r=>wss.close(()=>r()));await new Promise<void>(r=>server.close(()=>r()));}};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const game=createGameServer(),port=Number(process.env.FRONTLINE_PORT??3000);
  game.server.listen(port,'0.0.0.0',()=>console.log(`Frontline Protocol is ready at http://localhost:${port}\nLAN: open this machine's IP on port ${port}. Share a room code to join the same 6v6 match.`));
  for(const signal of ['SIGINT','SIGTERM'] as const)process.on(signal,()=>void game.close().then(()=>process.exit(0)));
}
