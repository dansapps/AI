import type { GameEvent, GameState } from '../shared/types';
import { HEROES } from '../shared/heroes';
import { dist } from '../shared/math';

// Synthesized sound: every effect is generated with Web Audio, so the game needs no audio files.
type Gun = { noise: number; cutoff: number; tone: number; type: OscillatorType; drop: number; level: number };
const GUNS: Record<string, Gun> = {
  rifle: { noise: .06, cutoff: 1900, tone: 140, type: 'sawtooth', drop: 45, level: 1 },
  pistol: { noise: .045, cutoff: 2600, tone: 220, type: 'square', drop: 90, level: .7 },
  shotgun: { noise: .16, cutoff: 1100, tone: 90, type: 'sawtooth', drop: 30, level: 1.4 },
  heavy: { noise: .12, cutoff: 800, tone: 70, type: 'sawtooth', drop: 25, level: 1.3 },
  sniper: { noise: .22, cutoff: 2400, tone: 160, type: 'sawtooth', drop: 35, level: 1.5 },
  launcher: { noise: .14, cutoff: 600, tone: 110, type: 'triangle', drop: 40, level: 1.1 },
  energy: { noise: .03, cutoff: 3600, tone: 620, type: 'sine', drop: 260, level: .6 },
  bow: { noise: .08, cutoff: 900, tone: 300, type: 'triangle', drop: 120, level: .8 },
};
const HERO_GUN: Record<string, keyof typeof GUNS> = {
  ranger: 'rifle', vesper: 'sniper', oracle: 'sniper', spur: 'sniper', marshal: 'pistol', blink: 'pistol', glitch: 'pistol', gyro: 'rifle', siege: 'heavy', relay: 'rifle',
  goliath: 'shotgun', wraith: 'shotgun', byte: 'shotgun', gauntlet: 'shotgun', kestrel: 'launcher', fuse: 'launcher', eclipse: 'launcher', bytepilot: 'energy',
  ronin: 'bow', quiver: 'bow', forge: 'heavy', tempo: 'energy', zenith: 'energy', mimic: 'energy', rime: 'energy', lattice: 'energy', sentinel: 'heavy', turret: 'rifle', bob: 'heavy',
};
const ANNOUNCE: Record<string, string> = { 'OBJECTIVE CAPTURED': 'Objective captured', 'CHECKPOINT REACHED': 'Checkpoint reached', 'MATCH COMPLETE': '', 'ROUND COMPLETE': 'Round complete', 'SWITCHING SIDES': 'Switching sides', 'CAPTURE THE OBJECTIVE': 'Capture the objective', 'ESCORT THE PAYLOAD': 'Escort the payload', 'ATTACK OBJECTIVE A': 'Attack the objective' };
export class GameAudio {
  private ctx:AudioContext|null=null;private gain:GainNode|null=null;private seen=0;volume=.35;voice=true;
  // Captions for every spoken line, shown even when speech is off or no system voice exists.
  onCaption=(_speaker:string,_text:string)=>{};
  private steps=new Map<string,number>();private lastLine=0;
  start(){if(!this.ctx){this.ctx=new AudioContext();this.gain=this.ctx.createGain();this.gain.connect(this.ctx.destination);}this.gain!.gain.value=this.volume;void this.ctx.resume();}
  setVolume(value:number){this.volume=value;if(this.gain)this.gain.gain.value=value;}
  private tone(freq:number,duration:number,type:OscillatorType,volume:number,endFreq=freq){
    if(!this.ctx||!this.gain)return;const o=this.ctx.createOscillator(),g=this.ctx.createGain(),t=this.ctx.currentTime;
    o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(10,endFreq),t+duration);
    g.gain.setValueAtTime(Math.max(.0001,volume),t);g.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(g);g.connect(this.gain);o.start(t);o.stop(t+duration);
    o.onended=()=>{o.disconnect();g.disconnect();};
  }
  private noise(duration:number,volume:number,lowpass:number){
    if(!this.ctx||!this.gain)return;const length=Math.floor(this.ctx.sampleRate*duration),b=this.ctx.createBuffer(1,length,this.ctx.sampleRate),d=b.getChannelData(0);
    for(let i=0;i<length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/length,2);
    const src=this.ctx.createBufferSource(),filter=this.ctx.createBiquadFilter(),gain=this.ctx.createGain();src.buffer=b;filter.type='lowpass';filter.frequency.value=lowpass;gain.gain.value=volume;src.connect(filter);filter.connect(gain);gain.connect(this.gain);src.start();src.onended=()=>{src.disconnect();filter.disconnect();gain.disconnect();};
  }
  // Spoken callouts use the browser's speech synthesis when available; they are rate-limited so they never pile up.
  // Each hero speaks with its own system voice where the browser offers several (chosen from the hero id, so it is
  // the same every match); the announcer always uses the first English voice.
  private voices:SpeechSynthesisVoice[]=[];
  private voiceFor(key:string){
    if(typeof speechSynthesis==='undefined')return undefined;
    if(!this.voices.length)this.voices=speechSynthesis.getVoices().filter(v=>v.lang.toLowerCase().startsWith('en'));
    if(!this.voices.length)return undefined;if(!key)return this.voices[0];
    let h=7;for(const c of key)h=(h*31+c.charCodeAt(0))>>>0;return this.voices[h%this.voices.length];
  }
  say(text:string,pitch=1,rate=1.05,speaker='ANNOUNCER',voiceKey=''){
    if(text)this.onCaption(speaker,text);
    if(!this.voice||!text||typeof speechSynthesis==='undefined'||performance.now()-this.lastLine<900)return;this.lastLine=performance.now();
    try{const line=new SpeechSynthesisUtterance(text);line.pitch=pitch;line.rate=rate;line.volume=Math.min(1,this.volume*2);const voice=this.voiceFor(voiceKey);if(voice)line.voice=voice;speechSynthesis.cancel();speechSynthesis.speak(line);}catch{/* Speech is optional. */}
  }
  private gun(kind:string,volume:number){const g=GUNS[HERO_GUN[kind]??'rifle'];this.noise(g.noise,.22*volume*g.level,g.cutoff);this.tone(g.tone,g.noise+.03,g.type,.06*volume*g.level,g.drop);}
  play(event:GameEvent,state:GameState,playerId:string){
    const player=state.actors.find(a=>a.id===playerId);const distance=player?dist(event.pos,player.pos):0;
    const volume=event.actor===playerId?1:Math.max(0,1-distance/45)*.35;
    if(event.type==='announce'){this.tone(440,.25,'triangle',.15);setTimeout(()=>this.tone(660,.45,'triangle',.12),150);this.say(ANNOUNCE[event.text??'']??'',.9);return;}
    if(event.type==='ultimate'){
      const hero=state.actors.find(a=>a.id===event.actor),line=hero&&HEROES[hero.heroId]?.title;
      const friendly=hero&&player&&hero.team===player.team;
      // Ultimate voice lines carry across the map; enemy lines are deeper so they read as a threat.
      if(line&&(event.actor===playerId||distance<35))this.say(line.toLowerCase(),friendly?1.15:.75,1.05,`${hero.name} (${friendly?'ALLY':'ENEMY'})`,hero.heroId);
    }
    // Voice lines from the cosmetics wheel are heard nearby; tanks speak lower and supports higher.
    if(event.type==='voice'){const who=state.actors.find(a=>a.id===event.actor),role=HEROES[event.kind??'']?.role;if(who&&(event.actor===playerId||distance<30))this.say((event.text??'').toLowerCase(),role==='tank'?.85:role==='support'?1.12:1,1,who.name,event.kind);return;}
    if(volume===0)return;
    if(event.type==='spray'){this.noise(.3,.3*volume,3500);return;}
    if(event.type==='shot'||event.type==='fire')this.gun(event.kind??'',volume);
    if(event.type==='beam'&&event.kind!=='hook'){this.tone(event.kind==='heal'?520:event.kind==='rime'?900:240,.09,'sine',.03*volume,event.kind==='heal'?560:200);}
    if(event.type==='explosion'){this.noise(.45,.6*volume,event.kind==='heal'?2000:600);this.tone(75,.3,'sine',.2*volume,25);}
    if(event.type==='hit'&&event.actor===playerId){this.tone(event.kind==='critical'?1400:950,.035,'sine',.09);}
    if(event.type==='hit'&&event.target===playerId){this.noise(.05,.12,700);}
    if(event.type==='elimination'&&event.actor===playerId){this.tone(700,.1,'sine',.18,1100);setTimeout(()=>this.tone(1400,.16,'sine',.14),60);}
    if(event.type==='elimination'&&event.target===playerId){this.tone(300,.6,'sawtooth',.08,90);}
    if(event.type==='ability'){this.tone(220,.22,'triangle',.12*volume,580);}
    if(event.type==='blink'||event.type==='transform'){this.tone(900,.12,'sine',.08*volume,300);}
    if(event.type==='freeze'||event.type==='hack'){this.tone(1600,.25,'square',.04*volume,400);}
    if(event.type==='reload'&&event.actor===playerId){this.noise(.09,.14,3500);setTimeout(()=>this.noise(.06,.1,2500),260);}
    if(event.type==='ultimate'){this.tone(110,.6,'sawtooth',.12*volume,440);this.tone(220,.8,'triangle',.12*volume,880);}
    if(event.type==='resurrect'){this.tone(523,.5,'sine',.12*volume,1046);}
  }
  // Footsteps: your own, plus enemies within earshot (an important cue for flankers).
  private footsteps(state:GameState,playerId:string){
    const me=state.actors.find(a=>a.id===playerId),now=state.match.time;if(!me)return;
    for(const a of state.actors){
      if(!a.alive||!a.grounded||Math.hypot(a.vel.x,a.vel.z)<2.2||(a.status.invisible??0)>now)continue;
      const d=dist(a.pos,me.pos);if(a.id!==playerId&&(a.team===me.team||d>18))continue;
      const next=this.steps.get(a.id)??0;if(now<next)continue;this.steps.set(a.id,now+Math.max(.26,1.9/Math.hypot(a.vel.x,a.vel.z)));
      this.noise(.05,a.id===playerId?.05:.09*(1-d/18),a.id===playerId?500:700);
    }
  }
  update(state:GameState,playerId:string){for(const e of state.events)if(e.id>this.seen){this.play(e,state,playerId);this.seen=e.id;}this.footsteps(state,playerId);}
  reset(){this.seen=0;this.steps.clear();}
  skip(id:number){this.seen=id;}
}
