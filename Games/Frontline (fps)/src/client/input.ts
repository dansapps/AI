import { emptyInput, type Input } from '../shared/types';

// Rebindable keyboard actions (mouse buttons stay on fire/secondary). Codes are KeyboardEvent.code values.
export const ACTIONS = {
  forward: ['Move forward', 'KeyW'], back: ['Move back', 'KeyS'], left: ['Strafe left', 'KeyA'], right: ['Strafe right', 'KeyD'],
  jump: ['Jump', 'Space'], crouch: ['Crouch', 'ControlLeft'], ability1: ['Ability 1 (movement)', 'ShiftLeft'], ability2: ['Ability 2 (utility)', 'KeyE'],
  ultimate: ['Ultimate', 'KeyQ'], reload: ['Reload', 'KeyR'], melee: ['Quick melee', 'KeyV'], hero: ['Change hero', 'KeyH'], scoreboard: ['Scoreboard', 'Tab'],
  weapon1: ['Weapon 1', 'Digit1'], weapon2: ['Weapon 2', 'Digit2'], comms: ['Communication wheel', 'KeyT'], cosmetics: ['Spray, voice line, and emote wheel', 'KeyG'], chat: ['Team chat', 'Enter'],
} as const;
export type Action = keyof typeof ACTIONS;
export type Wheel = 'comms' | 'cosmetics';
export const defaultBindings = () => Object.fromEntries(Object.entries(ACTIONS).map(([k, [, code]]) => [k, code])) as Record<Action, string>;
export const keyLabel = (code: string) => code.replace(/^Key|^Digit/, '').replace('Left', ' L').replace('Right', ' R').replace('Space', 'SPACE').toUpperCase();
// Secondary defaults that keep working alongside the bound key.
const ALSO: Partial<Record<Action, string>> = { crouch: 'KeyC', melee: 'KeyF' };
const DEAD = .18;
export class Controls {
  private keys=new Set<string>();
  private buttons=new Set<number>();
  // Presses are latched until the next sample so taps shorter than a frame still register.
  private tapped=new Set<string>();
  private padTime=performance.now();private padHeld=new Set<number>();
  yaw=0;pitch=0;sensitivity=.0022;invertY=false;padSensitivity=2.6;padActive=false;inMatch=false;
  // The browser's lock state is the source of truth; the change event can arrive after the lock is already active.
  get locked(){return document.pointerLockElement===this.canvas;}
  private wasLocked=false;
  bindings:Record<Action,string>=defaultBindings();
  onPause=()=>{};onHero=()=>{};onScore=(_held:boolean)=>{};onChat=()=>{};
  // Wheels: while the key is held, mouse movement picks a sector instead of turning the camera. The communication
  // wheel has eight callouts; the cosmetics wheel has four (spray, voice line, emote, hello).
  onWheel=(_open:boolean,_sector:number,_kind:Wheel)=>{};onComms=(_sector:number)=>{};onCosmetic=(_sector:number)=>{};private wheel:{x:number;y:number;kind:Wheel}|null=null;
  private sector(){if(!this.wheel||Math.hypot(this.wheel.x,this.wheel.y)<28)return -1;const n=this.wheel.kind==='comms'?8:4;return (Math.round(Math.atan2(this.wheel.x,-this.wheel.y)/(Math.PI*2/n))+n)%n;}
  constructor(private canvas:HTMLCanvasElement){
    window.addEventListener('keydown',e=>{
      if((e.target as HTMLElement)?.matches('input,select,textarea'))return;
      if(['Space','Tab','ArrowUp','ArrowDown'].includes(e.code)||e.code===this.bindings.scoreboard)e.preventDefault();
      this.keys.add(e.code);this.tapped.add(e.code);
      if(e.code===this.bindings.scoreboard)this.onScore(true);
      if(e.code===this.bindings.hero&&!e.repeat)this.onHero();
      for(const kind of ['comms','cosmetics'] as const)if(e.code===this.bindings[kind]&&!e.repeat&&this.inMatch&&!this.wheel){this.wheel={x:0,y:0,kind};this.onWheel(true,-1,kind);}
      if(e.code===this.bindings.chat&&!e.repeat&&this.inMatch){e.preventDefault();this.onChat();}
      // Escape always pauses; losing the lock some other way (alt-tab) pauses through the change event below.
      if(e.code==='Escape'){this.wasLocked=false;if(this.locked)this.unlock();this.onPause();}
    });
    window.addEventListener('keyup',e=>{this.keys.delete(e.code);if(e.code===this.bindings.scoreboard)this.onScore(false);if(this.wheel&&e.code===this.bindings[this.wheel.kind]){const s=this.sector(),kind=this.wheel.kind;this.wheel=null;this.onWheel(false,-1,kind);if(s>=0)(kind==='comms'?this.onComms:this.onCosmetic)(s);}});
    window.addEventListener('mousedown',e=>{if(this.locked){this.buttons.add(e.button);this.tapped.add('Mouse'+e.button);}});
    window.addEventListener('mouseup',e=>this.buttons.delete(e.button));
    window.addEventListener('mousemove',e=>{if(!this.locked)return;if(this.wheel){this.wheel.x=Math.max(-90,Math.min(90,this.wheel.x+e.movementX));this.wheel.y=Math.max(-90,Math.min(90,this.wheel.y+e.movementY));this.onWheel(true,this.sector(),this.wheel.kind);return;}this.yaw+=e.movementX*this.sensitivity;this.pitch=Math.max(-1.48,Math.min(1.48,this.pitch-e.movementY*this.sensitivity*(this.invertY?-1:1)));});
    window.addEventListener('contextmenu',e=>{if(this.locked||e.target===canvas)e.preventDefault();});
    document.addEventListener('pointerlockchange',()=>{const was=this.wasLocked;this.wasLocked=this.locked;if(was&&!this.locked){this.clear();this.onPause();}});
    window.addEventListener('blur',()=>this.clear());
  }
  async lock(){try{await this.canvas.requestPointerLock();}catch{/* The resume button stays available when browser focus is unavailable. */}}
  unlock(){if(document.pointerLockElement)document.exitPointerLock();this.clear();}
  clear(){this.keys.clear();this.buttons.clear();this.tapped.clear();this.onScore(false);}
  private down(code:string){return this.keys.has(code)||this.tapped.has(code);}
  private action(a:Action){return this.down(this.bindings[a])||!!ALSO[a]&&this.down(ALSO[a]!);}
  // Standard-mapping gamepad: sticks move/look, triggers fire, bumpers abilities, face buttons jump/crouch/reload/ultimate.
  private pad(input:Input){
    const now=performance.now(),dt=Math.min(.05,(now-this.padTime)/1000);this.padTime=now;
    const pad=[...(navigator.getGamepads?.()??[])].find(p=>p&&p.connected&&p.mapping==='standard');if(!pad){this.padActive=false;return false;}
    const axis=(i:number)=>{const v=pad.axes[i]??0;return Math.abs(v)<DEAD?0:(v-Math.sign(v)*DEAD)/(1-DEAD);},pressed=(i:number)=>!!pad.buttons[i]?.pressed||(pad.buttons[i]?.value??0)>.4;
    const used=pad.buttons.some(b=>b.pressed)||pad.axes.some(v=>Math.abs(v)>DEAD);if(used)this.padActive=true;if(!this.padActive||!this.inMatch)return false;
    const lx=axis(0),ly=axis(1),rx=axis(2),ry=axis(3),curve=(v:number)=>Math.sign(v)*v*v;
    this.yaw+=curve(rx)*this.padSensitivity*dt;this.pitch=Math.max(-1.48,Math.min(1.48,this.pitch-curve(ry)*this.padSensitivity*.7*dt*(this.invertY?-1:1)));
    input.yaw=this.yaw;input.pitch=this.pitch;input.moveX=Math.max(-1,Math.min(1,input.moveX+lx));input.moveZ=Math.max(-1,Math.min(1,input.moveZ-ly));
    input.fire||=pressed(7);input.alt||=pressed(6);input.ability||=pressed(5);input.shift||=pressed(4);input.jump||=pressed(0);input.crouch||=pressed(1);input.reload||=pressed(2);input.ultimate||=pressed(3);input.melee||=pressed(11);
    // Start pauses; Back holds the scoreboard; the D-pad up opens hero select.
    const edge=(i:number,fn:()=>void)=>{if(pressed(i)&&!this.padHeld.has(i)){this.padHeld.add(i);fn();}else if(!pressed(i))this.padHeld.delete(i);};
    edge(9,()=>this.onPause());edge(12,()=>this.onHero());if(pressed(8)!==this.padHeld.has(8)){if(pressed(8)){this.padHeld.add(8);this.onScore(true);}else{this.padHeld.delete(8);this.onScore(false);}}
    return true;
  }
  sample():Input{
    const input={...emptyInput(),yaw:this.yaw,pitch:this.pitch};
    if(this.locked){
      const k=(a:Action)=>this.action(a),b=(button:number)=>this.buttons.has(button)||this.tapped.has('Mouse'+button);
      Object.assign(input,{moveX:Number(k('right'))-Number(k('left')),moveZ:Number(k('forward'))-Number(k('back')),
        fire:b(0),alt:b(2),jump:k('jump'),crouch:k('crouch'),shift:k('ability1'),ability:k('ability2'),ultimate:k('ultimate'),reload:k('reload'),melee:k('melee'),weapon:k('weapon1')?1:k('weapon2')?2:0});
    }
    this.pad(input);
    this.tapped.clear();return input;
  }
}
