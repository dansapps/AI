import type { GameOptions, GameState, Input } from '../shared/types';
import type { ChatMessage, Endorsed, Link } from './direct';
import type { Look } from '../shared/cosmetics';
import { Smoother } from './smoothing';
export const serverAvailable=()=>location.protocol==='http:'||location.protocol==='https:';
type JoinOptions=Partial<GameOptions>&Pick<GameOptions,'mode'|'mapId'|'difficulty'>&{spectator?:boolean;look?:Look};
// Server rooms over WebSocket. If the connection drops mid-match the client retries for about 20 seconds and
// reclaims its hero (the server keeps the slot for a minute with a bot standing in).
export class Network implements Link {
  socket:WebSocket|null=null;playerId='';room='';ping=0;spectator=false;readonly hosting=false;private smooth=new Smoother();
  private params:{options:JoinOptions;heroId:string;name:string}|null=null;private closing=false;
  get state():GameState|null{return this.smooth.state;}
  onDisconnect=(reason:string)=>{};onHeroResult=(success:boolean)=>{};onChat=(_message:ChatMessage)=>{};onEndorsed=(_message:Endorsed)=>{};onReconnecting=(_attempt:number)=>{};
  async join(options:JoinOptions,heroId:string,name:string,room:string):Promise<void>{
    this.close();if(!serverAvailable())throw new Error('Server rooms need the page to be opened from a running Frontline server. Use Direct Connect instead.');
    this.params={options,heroId,name};this.closing=false;return this.connect(room);
  }
  private connect(room:string,rejoin?:string):Promise<void>{
    const url=new URL('/socket',location.href);url.protocol=location.protocol==='https:'?'wss:':'ws:';const {options,heroId,name}=this.params!;
    return new Promise((resolve,reject)=>{
      const ws=new WebSocket(url);this.socket=ws;let welcomed=false;
      const timeout=setTimeout(()=>{ws.close();reject(new Error('The LAN server did not respond. Start it with npm start.'));},8000);
      ws.onopen=()=>ws.send(JSON.stringify({type:'join',...options,heroId,name,room,rejoin}));
      ws.onmessage=event=>{const packet=JSON.parse(event.data);if(packet.type==='welcome'){clearTimeout(timeout);welcomed=true;this.playerId=packet.id;this.room=packet.room;this.spectator=!!packet.spectator;this.smooth.set(packet.state);resolve();}
        else if(packet.type==='state')this.smooth.set(packet.state);
        else if(packet.type==='error'){if(!welcomed){clearTimeout(timeout);reject(new Error(packet.message));ws.close();}else this.onDisconnect(packet.message);}
        else if(packet.type==='heroResult')this.onHeroResult(packet.success);
        else if(packet.type==='chat')this.onChat(packet);
        else if(packet.type==='endorsed')this.onEndorsed(packet);
        else if(packet.type==='pong')this.ping=Math.round(performance.now()-packet.sent);
      };
      ws.onerror=()=>{if(!welcomed){clearTimeout(timeout);reject(new Error('Cannot connect to the LAN server. Run npm start, then open port 3000.'));}};
      ws.onclose=()=>{clearTimeout(timeout);if(welcomed&&!this.closing)void this.reconnect();else if(!welcomed)reject(new Error('Connection closed before joining.'));};
    });
  }
  private async reconnect(){
    const room=this.room,id=this.playerId;
    for(let attempt=1;attempt<=7&&!this.closing;attempt++){
      this.onReconnecting(attempt);await new Promise(r=>setTimeout(r,attempt===1?500:3000));if(this.closing)return;
      try{await this.connect(room,id);return;}catch{/* Try again until the window closes. */}
    }
    if(!this.closing)this.onDisconnect('Lost connection to the match server.');
  }
  send(input:Input){if(this.socket?.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify({type:'input',input:{...input,viewTime:this.smooth.viewTime}}));}
  changeHero(heroId:string,look?:Look){if(this.params)this.params.options.look=look;this.socket?.send(JSON.stringify({type:'hero',heroId,look}));}
  cosmetic(kind:string,value:unknown){if(this.socket?.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify({type:'cosmetic',kind,value}));}
  endorse(target:string,kind:string){if(this.socket?.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify({type:'endorse',target,kind}));}
  chat(text:string,comms=false){if(this.socket?.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify({type:'chat',text,comms}));}
  update(){}
  measurePing(){if(this.socket?.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify({type:'ping',sent:performance.now()}));}
  close(){this.closing=true;if(this.socket){this.socket.onclose=null;this.socket.close();this.socket=null;}this.smooth.clear();}
}
