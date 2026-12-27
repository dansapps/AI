import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HEROES } from '../shared/heroes';
import { MAPS } from '../shared/maps';
import { dist, rayBox, routePoint } from '../shared/math';
import type { Actor, Box, Field, GameEvent, GameState, Hero, Input, MapDef, Projectile, V3 } from '../shared/types';
import { EMOTES, SKINS, botSkin, type Look } from '../shared/cosmetics';

// forms holds alternate bodies (a rolling ball, a sentry gun) that the renderer toggles from replicated status.
// knees are the lower-leg groups of the two standard legs; phase is the walk cycle, advanced by distance travelled.
type Model = { group: THREE.Group; torso: THREE.Group; arms: THREE.Group[]; legs: THREE.Group[]; knees: THREE.Group[]; heroId: string; forms: Record<string, THREE.Object3D>; look: string; flash?: THREE.Object3D; phase?: number; air?: boolean; landed?: number; cast?: { kind: string; time: number } };
// Heroes whose free hand supports a long gun rather than swinging at their side.
const TWO_HANDED=new Set(['ranger','vesper','spur','relay','siege','sentinel','forge','kestrel','fuse','quiver','oracle','rime','goliath','grav']);
type Effect = { mesh: THREE.Object3D; life: number; max: number; kind: string };
import { color, mat, cube, cylinder, sphere, glow, labelTexture, plaque, rcube } from './meshes';
import { buildPayload, dressBuilding, dressLandmarks, dressRoute, dressSkyline, type DressTheme } from './dressing';

// Ally/enemy colours are relative to the viewer (your team is always the ally colour); the enemy colour is configurable.
export const PALETTE={ally:'#65e8f5',enemy:'#ff7267'};
const tint=(relation:number,ally:string,enemy:string)=>relation===0?ally:PALETTE.enemy===PALETTE_DEFAULT_ENEMY?enemy:PALETTE.enemy;
const PALETTE_DEFAULT_ENEMY='#ff7267';
type Theme={sky:string;fog:[number,number];hemi:[string,string,number];sun:[string,number];ground:string;lines:string;building:string;trim:string;roof:string;window:string;cover:string;wall:string;crate:string;ramp:string;accent:string;horizon:string;prop:'palm'|'pine'|'blossom'|'cactus'|'lamp';dark?:boolean;round?:boolean};
const THEMES:Record<string,Theme>={
  coast:{sky:'#93c9de',fog:[90,240],hemi:['#ddf4ff','#b8a78d',2.2],sun:['#fff0d3',3.2],ground:'#b5b9b4',lines:'#ced0c5',building:'#ebdfcd',trim:'#c4b39a',roof:'#3d6676',window:'#648b9d',cover:'#657c87',wall:'#e3d6c1',crate:'#9b7b56',ramp:'#c9c4b5',accent:'#f1c572',horizon:'#a4b4b2',prop:'palm',round:true},
  night:{sky:'#16233f',fog:[70,200],hemi:['#a3b8ea','#4d5670',3.3],sun:['#9dbbff',2.6],ground:'#435266',lines:'#5d6d84',building:'#405170',trim:'#1f3352',roof:'#2e4262',window:'#83a8c8',cover:'#4e6577',wall:'#3a4b63',crate:'#5d5547',ramp:'#536780',accent:'#64dbed',horizon:'#24344e',prop:'lamp',dark:true},
  desert:{sky:'#ebcdb1',fog:[90,240],hemi:['#fff2df','#b89a78',2.3],sun:['#fff0d3',3.3],ground:'#c6b396',lines:'#d8c7a8',building:'#cfb18a',trim:'#a47c55',roof:'#8a5a3c',window:'#5f7c86',cover:'#8d7a62',wall:'#c4a47c',crate:'#8f6c48',ramp:'#c2a780',accent:'#e8b04e',horizon:'#c9ad92',prop:'palm',round:true},
  snow:{sky:'#c9d6e3',fog:[60,200],hemi:['#eef6ff','#9aa7b5',2.4],sun:['#ffffff',2.8],ground:'#e6edf2',lines:'#cdd8e2',building:'#8a5e48',trim:'#c9a35c',roof:'#5b2f2a',window:'#e8c67a',cover:'#6f7d86',wall:'#9c6b52',crate:'#7a5a40',ramp:'#d5dde4',accent:'#ffd27a',horizon:'#aab8c6',prop:'pine'},
  garden:{sky:'#f2c7a5',fog:[80,220],hemi:['#ffe9d8','#8f7a6a',2.2],sun:['#ffd7b0',3],ground:'#9b8f7d',lines:'#b3a690',building:'#e9dcc7',trim:'#4a2f2a',roof:'#3a3f4b',window:'#c45b45',cover:'#6b5a4d',wall:'#d9cbb4',crate:'#7b5a3c',ramp:'#a8987f',accent:'#ff8a6b',horizon:'#b79a8f',prop:'blossom'},
  castle:{sky:'#2a3347',fog:[60,190],hemi:['#c4cfea','#857a6c',3.6],sun:['#c9d4ff',2.6],ground:'#5c5a55',lines:'#6f6b64',building:'#7d776d',trim:'#4a4540',roof:'#46505f',window:'#f0b860',cover:'#5f5952',wall:'#7a746a',crate:'#5e4a36',ramp:'#6a675f',accent:'#ffb35c',horizon:'#262d3c',prop:'pine',dark:true,round:true},
  urban:{sky:'#a9d3f0',fog:[90,240],hemi:['#e8f6ff','#8a9099',2.3],sun:['#fff6e6',3.1],ground:'#8c949c',lines:'#a7aeb5',building:'#c9d2db',trim:'#58636e',roof:'#4a5662',window:'#5aa4d6',cover:'#5f6d78',wall:'#b7c1ca',crate:'#7d6a52',ramp:'#9aa2aa',accent:'#5ae0ff',horizon:'#9db0bf',prop:'lamp'},
  canyon:{sky:'#f0b483',fog:[90,240],hemi:['#ffe3c8','#9c6a4a',2.3],sun:['#ffe0b8',3.2],ground:'#b9865f',lines:'#c99a72',building:'#a8714f',trim:'#6c4a36',roof:'#7a3e2b',window:'#4d6f7a',cover:'#7c6655',wall:'#9c6a4a',crate:'#7d5a3a',ramp:'#b48a66',accent:'#ffcf6b',horizon:'#b97a55',prop:'cactus'},
};
function segmentDistance(x:number,z:number,a:V3,b:V3){const dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/l));return Math.hypot(x-a.x-dx*t,z-a.z-dz*t);}
// Bakes every mesh's transform into its geometry and merges meshes that share a material.
function mergeStatic(group:THREE.Group):THREE.Group{
  group.updateMatrixWorld(true);const buckets=new Map<THREE.Material,{shadow:THREE.BufferGeometry[];plain:THREE.BufferGeometry[]}>();
  group.traverse(o=>{if(!(o instanceof THREE.Mesh))return;const geometry=(o.geometry as THREE.BufferGeometry).clone();geometry.applyMatrix4(o.matrixWorld);const g=geometry.index?geometry.toNonIndexed():geometry;for(const key of Object.keys(g.attributes))if(!['position','normal','uv'].includes(key))g.deleteAttribute(key);if(!g.attributes.uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count*2),2));if(!g.attributes.normal)g.computeVertexNormals();const bucket=buckets.get(o.material as THREE.Material)??{shadow:[],plain:[]};(o.castShadow?bucket.shadow:bucket.plain).push(g);buckets.set(o.material as THREE.Material,bucket);});
  const out=new THREE.Group();
  for(const [material,{shadow,plain}] of buckets)for(const [list,cast] of [[shadow,true],[plain,false]] as const){if(!list.length)continue;const merged=mergeGeometries(list as THREE.BufferGeometry[]);if(!merged)continue;const mesh=new THREE.Mesh(merged,material);mesh.castShadow=cast;mesh.receiveShadow=true;out.add(mesh);for(const g of list)g.dispose();}
  group.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});
  return out;
}

// Pooled additive particles (sparks, flashes, smoke, heal motes) drawn in a single draw call.
class Particles{
  readonly points:THREE.Points;private max=2400;private next=0;
  private pos=new Float32Array(this.max*3);private vel=new Float32Array(this.max*3);private col=new Float32Array(this.max*3);private size=new Float32Array(this.max);private alpha=new Float32Array(this.max);private life=new Float32Array(this.max);private span=new Float32Array(this.max);private gravity=new Float32Array(this.max);private base=new Float32Array(this.max);
  constructor(){
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(this.pos,3));g.setAttribute('color',new THREE.BufferAttribute(this.col,3));g.setAttribute('size',new THREE.BufferAttribute(this.size,1));g.setAttribute('alpha',new THREE.BufferAttribute(this.alpha,1));
    const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:'attribute float size;attribute float alpha;attribute vec3 color;varying vec3 vColor;varying float vAlpha;void main(){vColor=color;vAlpha=alpha;vec4 mv=modelViewMatrix*vec4(position,1.0);gl_PointSize=size*(320.0/max(.1,-mv.z));gl_Position=projectionMatrix*mv;}',fragmentShader:'varying vec3 vColor;varying float vAlpha;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(vColor,vAlpha*(1.0-d*2.0));}'});
    this.points=new THREE.Points(g,material);this.points.frustumCulled=false;
  }
  emit(at:V3,count:number,hex:string,speed:number,life:number,size:number,gravity=0,spread=1,up=0){
    const c=new THREE.Color(hex);
    for(let n=0;n<count;n++){const i=this.next;this.next=(this.next+1)%this.max;
      this.pos[i*3]=at.x;this.pos[i*3+1]=at.y;this.pos[i*3+2]=at.z;
      const u=Math.random()*2-1,a=Math.random()*Math.PI*2,r=Math.sqrt(1-u*u),s=speed*(.35+Math.random()*.65);
      this.vel[i*3]=Math.cos(a)*r*s*spread;this.vel[i*3+1]=u*s*spread+up;this.vel[i*3+2]=Math.sin(a)*r*s*spread;
      this.col[i*3]=c.r;this.col[i*3+1]=c.g;this.col[i*3+2]=c.b;this.base[i]=size*(.6+Math.random()*.6);this.size[i]=this.base[i];this.life[i]=this.span[i]=life*(.6+Math.random()*.5);this.alpha[i]=1;this.gravity[i]=gravity;}
  }
  update(dt:number){
    for(let i=0;i<this.max;i++){if(this.life[i]<=0){if(this.alpha[i]){this.alpha[i]=0;}continue;}
      this.life[i]-=dt;const k=Math.max(0,this.life[i]/this.span[i]);this.alpha[i]=k;
      this.vel[i*3+1]-=this.gravity[i]*dt;const drag=1-Math.min(1,dt*2.5);this.vel[i*3]*=drag;this.vel[i*3+2]*=drag;
      this.pos[i*3]+=this.vel[i*3]*dt;this.pos[i*3+1]+=this.vel[i*3+1]*dt;this.pos[i*3+2]+=this.vel[i*3+2]*dt;this.size[i]=this.base[i]*(this.gravity[i]<0?1+(1-k)*2:1);}
    const g=this.points.geometry;for(const name of ['position','alpha','size','color'])g.getAttribute(name).needsUpdate=true;
  }
  clear(){this.life.fill(0);this.alpha.fill(0);}
}

// The skin a replicated hero is drawn with: the player's choice, a stable pick for bots, classic for co-op attackers.
export function lookOf(a:Actor):Look{return a.toughness||a.heroId==='husk'?{}:{skin:a.skin??(a.bot?botSkin(a.id,a.heroId):undefined),golden:a.golden};}
const lookKey=(look:Look={})=>`${look.skin??'classic'}|${look.golden?1:0}`;
const GOLD=()=>mat('#e8b84a',.9,.25),GOLD_DARK=()=>mat('#a77a26',.85,.3);
export function createHeroModel(hero:Hero,team:number,look:Look={}):Model {
  const group=new THREE.Group(),torso=new THREE.Group();group.add(torso);let flash:THREE.Object3D|undefined;
  // Skins recolour armour, undersuit, and light panels; the team-coloured light strips always stay.
  const skin=SKINS[look.skin??'classic']??SKINS.classic;
  const armor=mat(skin.primary??hero.color,skin.metal??.45,skin.metal&&skin.metal>.7?.28:.4),dark=mat(skin.secondary??'#25313d',.5,.45),white=mat(skin.white??'#e3e6df',.15,.45),light=glow(team===0?PALETTE.ally:PALETTE.enemy);
  const scale=hero.height/1.9,width=hero.role==='tank'?.78:.5;
  torso.position.y=.9;
  rcube(torso,0,.32,0,width,.6,.36,armor);rcube(torso,0,.37,-.195,width*.75,.28,.06,dark);
  rcube(torso,0,.4,-.235,width*.5,.055,.02,light);
  rcube(torso,0,-.06,.02,width*.8,.18,.32,dark);
  sphere(torso,0,.82,0,.23,dark);rcube(torso,0,.86,.02,.43,.26,.37,armor);
  rcube(torso,0,.81,-.21,.34,.085,.04,light);rcube(torso,0,.68,-.17,.22,.12,.15,dark);
  rcube(torso,0,.3,.27,width*.7,.42,.22,dark);cylinder(torso,-.14,.35,.4,.055,.3,light);cylinder(torso,.14,.35,.4,.055,.3,light);
  const legs:THREE.Group[]=[],arms:THREE.Group[]=[],knees:THREE.Group[]=[];
  for(const side of [-1,1]){
    const leg=new THREE.Group();leg.position.set(side*width*.27,.85,0);group.add(leg);legs.push(leg);
    cylinder(leg,0,-.21,0,.115,.4,dark);rcube(leg,0,-.23,-.04,.22,.31,.23,armor);sphere(leg,0,-.42,0,.12,dark);
    // The lower leg hangs from the knee so walking and landing can bend it.
    const knee=new THREE.Group();knee.position.set(0,-.42,0);leg.add(knee);knees.push(knee);
    rcube(knee,0,-.17,.01,.2,.32,.22,white);rcube(knee,0,-.35,-.08,.24,.15,.38,dark);
    const arm=new THREE.Group();arm.position.set(side*(width/2+.12),.53,0);torso.add(arm);arms.push(arm);
    sphere(arm,0,-.03,0,hero.role==='tank'?.22:.15,armor);cylinder(arm,0,-.24,0,.105,.34,dark);rcube(arm,0,-.4,-.04,.19,.28,.25,armor);sphere(arm,0,-.58,-.06,.105,dark);
  }
  if(hero.id==='bulwark'){
    for(const s of [-1,1])rcube(torso,s*.53,.6,0,.42,.3,.6,armor);
    const hammer=new THREE.Group();hammer.position.set(.75,-.2,-.25);torso.add(hammer);cylinder(hammer,0,-.05,0,.055,1.5,dark);rcube(hammer,0,.6,0,.75,.42,.42,armor);rcube(hammer,.4,.6,0,.08,.25,.28,light);
  }else if(hero.id==='volt'){
    torso.scale.set(1.3,1.15,1.1);arms.forEach(a=>a.scale.set(1.6,1.2,1.4));sphere(torso,0,.3,.2,.42,dark);
  }else if(hero.id==='goliath'){
    sphere(torso,0,.15,-.08,.47,armor);rcube(torso,0,.2,-.48,.3,.27,.06,dark);rcube(torso,0,.2,-.52,.2,.055,.03,light);
  }else if(hero.id==='solace'){
    for(const s of [-1,1])for(let i=0;i<3;i++){const wing=rcube(torso,s*(.4+i*.18),.6-i*.18,.25,.12,.65,.08,white);wing.rotation.z=s*(.3+i*.15);}
    const staff=cylinder(torso,.43,-.15,-.25,.035,1.4,dark);staff.rotation.z=-.2;sphere(torso,.58,.56,-.25,.13,glow('#ffe89c'));
  }else if(hero.id==='kestrel'){
    for(const s of [-1,1]){cylinder(torso,s*.36,.3,.35,.16,.6,armor);const wing=rcube(torso,s*.52,.5,.2,.5,.1,.45,armor);wing.rotation.z=s*.3;}
  }else if(hero.id==='blink'){
    sphere(torso,0,.32,-.25,.15,dark);sphere(torso,0,.32,-.34,.09,glow('#78eaff'));legs.forEach(l=>l.scale.y=1.08);
  }else if(hero.id==='ronin'){
    const sword=rcube(torso,.05,.4,.35,.06,1.3,.1,white);sword.rotation.z=-.5;rcube(torso,0,.85,-.23,.35,.04,.03,glow('#b7f57c'));
  }else if(hero.id==='zenith'){
    for(let i=0;i<7;i++){const angle=i/7*Math.PI*2;sphere(torso,Math.cos(angle)*.38,.35+Math.sin(angle)*.3,-.24,.07,mat('#e2c16c',.75,.25));}
  }else if(hero.id==='wraith'){
    rcube(torso,0,-.2,.16,.63,.7,.1,dark);rcube(torso,0,.77,-.22,.25,.23,.07,white);
  }
  const forms:Record<string,THREE.Object3D>={};
  const ring=(parent:THREE.Object3D,x:number,y:number,z:number,r:number,tube:number,material:THREE.Material)=>{const m=new THREE.Mesh(new THREE.TorusGeometry(r,tube,8,28),material);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;};
  const hat=(brim:string)=>{cylinder(torso,0,1.02,0,.36,.04,mat(brim,.1,.8),18);cylinder(torso,0,1.12,0,.2,.2,mat(brim,.1,.8),14);};
  if(hero.id==='byte'){
    // Mech hull: a wide armored body with a cockpit canopy and fusion cannons in place of arms.
    torso.children.forEach(c=>c.visible=false);arms.forEach(a=>a.visible=false);
    rcube(torso,0,.35,0,1.2,.7,.95,armor);rcube(torso,0,.35,-.49,.9,.42,.04,white);rcube(torso,0,.82,.05,.75,.28,.7,armor);
    const canopy=sphere(torso,0,.9,-.12,.26,new THREE.MeshStandardMaterial({color:'#2b3442',metalness:.6,roughness:.15}));canopy.scale.set(1.3,.75,1);
    rcube(torso,0,.1,-.46,.5,.06,.04,light);for(const s of [-1,1]){rcube(torso,s*.68,.45,0,.3,.45,.6,dark);const gun=cylinder(torso,s*.72,.4,-.45,.12,.75,dark);gun.rotation.x=Math.PI/2;cylinder(torso,s*.72,.4,-.84,.09,.06,light).rotation.x=Math.PI/2;rcube(torso,s*.3,1.08,.25,.06,.3,.06,white);}
  }else if(hero.id==='bytepilot'){
    for(const s of [-1,1])rcube(torso,s*.16,1.06,0,.06,.2,.06,mat('#f08bb5'));rcube(torso,0,.84,-.21,.3,.05,.02,glow('#ff9fd0'));
  }else if(hero.id==='sentinel'){
    torso.scale.set(1.25,1,1.2);for(const s of [-1,1]){const leg=new THREE.Group();leg.position.set(s*width*.3,.85,.45);group.add(leg);legs.push(leg);cylinder(leg,0,-.3,0,.12,.6,dark);rcube(leg,0,-.72,0,.24,.2,.3,armor);}
    ring(torso,0,1.05,.05,.32,.03,glow('#bdf3a8'));cylinder(arms[1],0,-.55,-.3,.15,.5,armor).rotation.x=Math.PI/2;
  }else if(hero.id==='eclipse'){
    rcube(torso,0,-.25,.05,width*.9,.75,.4,mat('#2d3a52',.3,.6));for(const s of [-1,1])sphere(torso,s*.55,.2,-.25,.13,glow('#b9c8ff'));legs.forEach(l=>l.scale.set(.8,.8,.8));
  }else if(hero.id==='gyro'){
    sphere(torso,0,.95,0,.3,new THREE.MeshStandardMaterial({color:'#bfe4ff',transparent:true,opacity:.55,metalness:.2,roughness:.1}));rcube(torso,0,.2,0,width*1.1,.6,.55,armor);
    const ball=new THREE.Group();ball.position.y=1;sphere(ball,0,0,0,1,armor);for(let i=0;i<3;i++){const band=ring(ball,0,0,0,1.01,.05,dark);band.rotation.set(i*1.05,i*.7,0);}ring(ball,0,0,0,1.02,.025,light).rotation.x=Math.PI/2;group.add(ball);ball.visible=false;forms.ball=ball;
  }else if(hero.id==='marshal'){
    hat('#6e4a33');rcube(torso,0,.55,0,width*1.25,.12,.42,mat('#b8573a',.1,.8));
  }else if(hero.id==='spur'){
    hat('#2e2a33');rcube(torso,0,.1,.02,width*.95,.3,.34,mat('#e8e3dc'));
  }else if(hero.id==='siege'){
    torso.scale.set(1.15,1,1.15);rcube(torso,0,.86,-.02,.36,.26,.36,mat('#c3cc9c'));rcube(torso,0,.86,-.21,.12,.12,.02,glow('#9cf7ff'));
    const gun=new THREE.Group();gun.position.set(0,.95,-.2);cylinder(gun,0,0,-.5,.22,1,dark).rotation.x=Math.PI/2;for(let i=0;i<6;i++){const b=cylinder(gun,Math.cos(i)*.12,Math.sin(i)*.12,-1.1,.04,.5,mat('#55605a',.7,.3));b.rotation.x=Math.PI/2;}rcube(gun,0,.2,-.2,.9,.12,.5,armor);group.add(gun);gun.visible=false;forms.sentry=gun;
    const cannon=new THREE.Group();cannon.position.set(0,1.5,-.1);cylinder(cannon,0,0,-.6,.18,1.3,mat('#4c5a46',.6,.4)).rotation.x=Math.PI/2;rcube(cannon,0,0,0,.8,.5,.8,armor);group.add(cannon);cannon.visible=false;forms.tank=cannon;
  }else if(hero.id==='gauntlet'){
    rcube(arms[0],0,-.48,-.08,.42,.45,.45,mat('#e3b25c',.7,.3));for(let i=0;i<4;i++)rcube(arms[0],-.12+i*.08,-.7,-.2,.06,.08,.14,light);sphere(arms[0],0,-.05,0,.3,armor);
  }else if(hero.id==='mimic'){
    for(const s of [-1,1]){const wing=rcube(torso,s*.42,.55,.3,.08,.8,.5,glow('#bff2ff',.75));wing.rotation.z=s*.35;}ring(torso,0,.83,0,.25,.025,glow('#a9e8ff'));
  }else if(hero.id==='quiver'){
    const bow=ring(arms[0],0,-.5,-.25,.55,.025,mat('#3b2f2a',.2,.6));bow.rotation.y=Math.PI/2;bow.scale.set(1,1.4,1);rcube(torso,0,.3,.3,.12,.6,.12,mat('#6b4d34'));sphere(torso,0,1.06,.08,.08,dark);
  }else if(hero.id==='fuse'){
    legs[1].scale.set(.45,1,.45);ring(torso,0,.35,.38,.32,.12,mat('#323334',.2,.8)).rotation.y=Math.PI/2;rcube(torso,0,.95,0,.38,.12,.3,mat('#f0c34a'));
  }else if(hero.id==='rime'){
    sphere(torso,0,.25,0,.42,mat('#5d91c4',.1,.8));sphere(torso,0,1.02,.05,.13,dark);sphere(torso,0,.55,.35,.16,glow('#bfefff'));
  }else if(hero.id==='glitch'){
    for(let i=0;i<3;i++)rcube(torso,0,.25+i*.18,-.19,width*.7,.02,.02,glow('#c78bff'));rcube(torso,0,.9,.1,.42,.3,.32,mat('#3e2e5c'));
  }else if(hero.id==='lattice'){
    const skirt=new THREE.Mesh(new THREE.ConeGeometry(.42,.6,12,1,true),mat('#4ab6c2',.3,.5));skirt.position.y=-.1;torso.add(skirt);rcube(torso,0,.82,-.21,.36,.06,.03,glow('#9ffcff'));sphere(arms[1],0,-.62,-.15,.12,glow('#6af2ff'));
  }else if(hero.id==='relay'){
    for(const k of knees)rcube(k,0,-.33,-.02,.3,.25,.42,mat('#3e5c4c',.5,.4));rcube(torso,0,.35,.3,.4,.45,.25,mat('#2f4a3d'));rcube(torso,.22,.4,.3,.08,.08,.08,glow('#a6ffbf'));
  }else if(hero.id==='husk'){
    // A scrap automaton: rusted plates, an exposed rib cage, a cluster of eyes, and hooked claws instead of a gun.
    const rust=mat('#8a5a3a',.3,.85),eye=glow('#ffb15c');
    for(let i=0;i<3;i++)rcube(torso,0,.12+i*.13,-.2,width*.85,.04,.04,dark);rcube(torso,.12,.5,-.19,.16,.14,.03,rust);rcube(torso,-.1,.28,.19,.2,.2,.03,rust);
    for(const [x,y] of [[-.07,.86],[.07,.86],[0,.92]])sphere(torso,x,y,-.2,.035,eye);cylinder(torso,.12,1.1,0,.012,.3,dark).rotation.z=.4;
    for(const arm of arms)for(const s of [-1,0,1]){const claw=rcube(arm,s*.06,-.72,-.1,.03,.2,.03,mat('#c9c2b5',.7,.3));claw.rotation.x=-.4;}
  }else if(hero.id==='aegis'){
    const shield=cylinder(arms[0],-.05,-.4,-.25,.42,.06,armor,20);shield.rotation.x=Math.PI/2;sphere(shield,0,-.04,0,.1,light);
    const flail=new THREE.Group();flail.position.set(0,-.55,-.2);arms[1].add(flail);cylinder(flail,0,0,-.25,.03,.5,dark).rotation.x=Math.PI/2;sphere(flail,0,0,-.6,.16,mat('#4a4f55',.8,.3));
  }
  // Legendary skins add a piece of costume to the helmet.
  if(skin.extra==='crest'){rcube(torso,0,1.08,.04,.05,.2,.46,white);rcube(torso,0,1.0,.3,.05,.12,.12,white);}
  if(skin.extra==='horns')for(const s of [-1,1]){const horn=new THREE.Mesh(new THREE.ConeGeometry(.055,.3,8),white);horn.position.set(s*.17,1.06,0);horn.rotation.z=-s*.5;horn.castShadow=true;torso.add(horn);}
  if(skin.extra==='halo'){const halo=new THREE.Mesh(new THREE.TorusGeometry(.2,.022,8,28),glow('#ffe7a0'));halo.position.set(0,1.22,0);halo.rotation.x=Math.PI/2;torso.add(halo);}
  if(!['bulwark','solace','byte','gauntlet','aegis','husk'].includes(hero.id)){
    const gunMat=look.golden?GOLD():dark;const gun=rcube(arms[1],0,-.52,-.32,.16,.2,['vesper','spur','relay'].includes(hero.id)?.9:.5,gunMat);rcube(gun,0,.08,-.2,.12,.05,.25,look.golden?GOLD_DARK():armor);
    const barrel=cylinder(gun,0,0,-.35,.055,.26,light);barrel.rotation.x=Math.PI/2;
    // Muzzle flash: a bright star at the barrel tip, shown for a few frames after each shot.
    const long=['vesper','spur','relay'].includes(hero.id);flash=new THREE.Group();flash.position.set(0,0,long?-.6:-.52);gun.add(flash);flash.visible=false;
    const flashMat=glow(hero.weapon.type==='beam'?hero.color:'#ffd77a',.9);sphere(flash,0,0,0,.09,flashMat);for(const r of [0,Math.PI/2])cube(flash,0,0,-.08,.04,.04,.3,flashMat).rotation.z=r;cube(flash,0,0,-.04,.32,.03,.03,flashMat);
    arms[1].rotation.x=-.55;
  }
  const ice=new THREE.Mesh(new THREE.BoxGeometry(width*2+.3,2.05,width*1.6+.4),new THREE.MeshStandardMaterial({color:'#bfeaff',transparent:true,opacity:.45,roughness:.1,metalness:.1,depthWrite:false}));ice.position.y=1;ice.visible=false;group.add(ice);forms.ice=ice;
  group.scale.setScalar(scale);return {group,torso,legs,arms,knees,heroId:hero.id,forms,look:lookKey(look),flash};
}
// Victory poses and emotes move the limbs; t is seconds since the pose began (0 for a still portrait).
export function applyPose(model:Pick<Model,'torso'|'arms'|'legs'|'group'>&{knees?:THREE.Group[]},pose:string,t=0){
  const [left,right]=model.arms,[l1,l2]=model.legs,wave=Math.sin(t*9);
  const set=(g:THREE.Object3D|undefined,x:number,z=0)=>{if(g){g.rotation.x=x;g.rotation.z=z;}};
  if(pose==='heroic'){set(right,-2.7,-.15);set(left,.25,.35);model.torso.rotation.z=0;}
  else if(pose==='salute'){set(right,-2.3,.85);set(left,0,.1);}
  else if(pose==='victory'){set(left,-2.8,.35);set(right,-2.8,-.35);}
  else if(pose==='wave'){set(right,-2.6,-.35+wave*.35);set(left,0,.08);}
  else if(pose==='cheer'){const up=Math.abs(Math.sin(t*5));set(left,-2.4-up*.4,.3);set(right,-2.4-up*.4,-.3);model.torso.position.y=.9+up*.08;}
  else if(pose==='dance'){const k=Math.sin(t*6);model.torso.rotation.z=k*.18;model.torso.rotation.y=Math.sin(t*3)*.4;set(left,-1.4+k*.9,.5);set(right,-1.4-k*.9,-.5);set(l1,k*.35);set(l2,-k*.35);model.torso.position.y=.9+Math.abs(Math.cos(t*6))*.06;}
}

export class GameRenderer {
  readonly renderer:THREE.WebGLRenderer;
  readonly scene=new THREE.Scene();readonly camera=new THREE.PerspectiveCamera(85,1,.06,250);
  private world=new THREE.Group();private actors=new Map<string,Model>();private projectiles=new Map<number,THREE.Mesh>();private fields=new Map<number,THREE.Object3D>();private shields=new Map<number,THREE.Mesh>();private walls=new Map<number,THREE.Mesh>();
  private packs:THREE.Group[]=[];private spawnMarkers:THREE.Group[]=[];private flags:THREE.Group[]=[];private effects:Effect[]=[];private eventId=0;private mapId='';
  // The co-op gate's face; it smokes and sheds embers as it takes damage.
  private gate:V3|null=null;
  private objective=new THREE.Group();private payload=new THREE.Group();private viewScene=new THREE.Scene();private viewCamera=new THREE.PerspectiveCamera(70,1,.01,10);private weapon=new THREE.Group();private weaponHero='';private weaponBase=new THREE.Vector3(.35,-.3,-.62);
  private preview:Model|null=null;private previewId='';private firstPerson=true;spectate='';private particles=new Particles();private time=0;private recoil=0;private bob=0;private lastAim={yaw:0,pitch:0};private sway={x:0,y:0};fov=85;quality=1;
  private floorMat:THREE.MeshStandardMaterial|null=null;
  constructor(canvas:HTMLCanvasElement){
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.6));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.15;
    this.scene.add(this.world,this.objective,this.payload,this.particles.points);this.camera.rotation.order='YXZ';
    this.viewScene.add(new THREE.HemisphereLight('#e9f6ff','#39475c',2.4));const vl=new THREE.DirectionalLight('#ffeed7',3);vl.position.set(-2,5,3);this.viewScene.add(vl,this.weapon);
    this.resize();window.addEventListener('resize',()=>this.resize());
  }
  resize(){const w=window.innerWidth,h=window.innerHeight;this.renderer.setSize(w,h);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.viewCamera.aspect=w/h;this.viewCamera.updateProjectionMatrix();}
  setQuality(value:number){this.quality=value;this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,value===0?1:value===1?1.5:2));this.renderer.shadowMap.enabled=value>0;this.resize();}
  private clear(group:THREE.Group){for(const c of [...group.children]){c.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});group.remove(c);}}
  loadMap(map:MapDef){
    if(this.mapId===map.id)return;this.mapId=map.id;this.gate=null;this.clear(this.world);this.clear(this.objective);this.clear(this.payload);this.packs=[];this.spawnMarkers=[];
    const t=THEMES[map.theme]??THEMES.coast,dark=t.dark;
    this.scene.background=color(t.sky);this.scene.fog=new THREE.Fog(t.sky,t.fog[0],t.fog[1]);
    this.world.add(new THREE.HemisphereLight(t.hemi[0],t.hemi[1],t.hemi[2]));
    const extent=Math.max(map.width,map.depth)/2+8;
    const sun=new THREE.DirectionalLight(t.sun[0],t.sun[1]);sun.position.set(-30,60,25);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:1,far:180});sun.shadow.bias=-.0003;sun.shadow.normalBias=.025;this.world.add(sun);
    // Static geometry is built into a staging group and merged by material, keeping draw calls low on large maps.
    const stage=new THREE.Group();
    const paving=document.createElement('canvas');paving.width=512;paving.height=512;const ctx=paving.getContext('2d')!;ctx.fillStyle=t.ground;ctx.fillRect(0,0,512,512);ctx.strokeStyle=t.lines;ctx.lineWidth=3;
    for(let i=0;i<=4;i++){ctx.beginPath();ctx.moveTo(0,i*128);ctx.lineTo(512,i*128);ctx.stroke();ctx.beginPath();ctx.moveTo(i*128,0);ctx.lineTo(i*128,512);ctx.stroke();}
    const texture=new THREE.CanvasTexture(paving);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(.25,.25);texture.colorSpace=THREE.SRGBColorSpace;this.floorMat=new THREE.MeshStandardMaterial({map:texture,roughness:.86});
    // The floor is a single shape with the map's pits cut out of it.
    const W=map.width/2+2,D=map.depth/2+2,shape=new THREE.Shape([new THREE.Vector2(-W,-D),new THREE.Vector2(W,-D),new THREE.Vector2(W,D),new THREE.Vector2(-W,D)]);
    for(const h of map.holes??[])shape.holes.push(new THREE.Path([new THREE.Vector2(h.x-h.w/2,-(h.z-h.d/2)),new THREE.Vector2(h.x-h.w/2,-(h.z+h.d/2)),new THREE.Vector2(h.x+h.w/2,-(h.z+h.d/2)),new THREE.Vector2(h.x+h.w/2,-(h.z-h.d/2))]));
    const floor=new THREE.Mesh(new THREE.ShapeGeometry(shape),this.floorMat);floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;this.world.add(floor);
    const pitWall=mat(t.trim,.1,.9),abyss=new THREE.MeshBasicMaterial({color:'#05070a'});
    for(const h of map.holes??[]){for(const [x,z,w,d] of [[h.x,h.z-h.d/2,h.w,.2],[h.x,h.z+h.d/2,h.w,.2],[h.x-h.w/2,h.z,.2,h.d],[h.x+h.w/2,h.z,.2,h.d]])cube(stage,x,-4,z,w,8,d,pitWall);const bottom=new THREE.Mesh(new THREE.PlaneGeometry(h.w,h.d),abyss);bottom.rotation.x=-Math.PI/2;bottom.position.set(h.x,-7.5,h.z);stage.add(bottom);}
    const buildingMat=mat(t.building,.05,.85),trim=mat(t.trim,.05,.8),roof=mat(t.roof,.25,.65),windowMat=mat(t.window,.7,.2),coverMat=mat(t.cover,.55,.5),wallMat=mat(t.wall,.05,.9),accent=glow(t.accent);
    const outer=(b:Box)=>Math.abs(b.x)>map.width/2-.5||Math.abs(b.z)>map.depth/2-.5;
    const litWindow=new THREE.MeshStandardMaterial({color:'#ffd28a',emissive:'#ffc46b',emissiveIntensity:1.2,roughness:.4}),dressTheme:DressTheme={...t,theme:map.theme};
    // Ground clear of walls, cover, pits, and ramps (decorations may stand beside the payload road).
    const clear=(x:number,z:number,r:number)=>!map.boxes.some(b=>b.y-b.h/2<4&&Math.abs(x-b.x)<b.w/2+r&&Math.abs(z-b.z)<b.d/2+r)&&!(map.holes??[]).some(h=>Math.abs(x-h.x)<h.w/2+r&&Math.abs(z-h.z)<h.d/2+r)&&!map.ramps.some(q=>Math.abs(x-q.x)<q.w/2+r&&Math.abs(z-q.z)<q.d/2+r)&&Math.abs(x)<map.width/2-r&&Math.abs(z)<map.depth/2-r;
    for(const b of map.boxes){
      const top=b.y+b.h/2;
      if(b.style==='cover'){cube(stage,b.x,b.y,b.z,b.w,b.h,b.d,coverMat);cube(stage,b.x,top-.08,b.z,b.w+.12,.16,b.d+.12,mat('#a3b5b8',.5,.35));if(b.w>b.d)cube(stage,b.x,b.y+b.h*.1,b.z+b.d/2+.01,b.w*.8,.07,.03,accent);else cube(stage,b.x+b.w/2+.01,b.y+b.h*.1,b.z,.03,.07,b.d*.8,accent);continue;}
      if(b.style==='crate'){cube(stage,b.x,b.y,b.z,b.w,b.h,b.d,mat(t.crate,.05,.9));for(const s of [-1,1])cube(stage,b.x,b.y,b.z+s*(b.d/2+.01),b.w*.92,.12,.02,trim);continue;}
      if(b.style==='pillar'){if(t.round)cylinder(stage,b.x,b.y,b.z,b.w/2,b.h,buildingMat,14);else cube(stage,b.x,b.y,b.z,b.w,b.h,b.d,buildingMat);cube(stage,b.x,top-.15,b.z,b.w+.3,.3,b.d+.3,trim);cube(stage,b.x,b.y-b.h/2+.15,b.z,b.w+.3,.3,b.d+.3,trim);continue;}
      if(b.style==='gate'){const iron=mat('#3a3d42',.8,.35),face=b.z-b.d/2-.04;cube(stage,b.x,b.y,b.z,b.w,b.h,b.d,mat('#5b4330',.05,.9));for(let y=1;y<b.h;y+=1.7)cube(stage,b.x,y,face,b.w+.1,.24,.08,iron);for(let x=-b.w/2+.9;x<b.w/2;x+=1.8)cube(stage,b.x+x,b.y,face,.12,b.h,.07,iron);this.gate={x:b.x,y:b.h*.6,z:face};continue;}
      if(b.style==='slab'){cube(stage,b.x,b.y,b.z,b.w,b.h,b.d,roof);cube(stage,b.x,top+.05,b.z,b.w+.2,.1,b.d+.2,trim);continue;}
      if(b.style==='wall'||outer(b)){cube(stage,b.x,b.y,b.z,b.w,b.h,b.d,outer(b)?mat(t.trim,0,1):wallMat);if(!outer(b))cube(stage,b.x,top+.1,b.z,b.w+.2,.2,b.d+.2,trim);continue;}
      if(b.style==='platform'){cube(stage,b.x,b.y,b.z,b.w,b.h,b.d,buildingMat);cube(stage,b.x,top+.06,b.z,b.w+.15,.12,b.d+.15,trim);for(let x=-b.w/2+.4;x<=b.w/2-.3;x+=1.6)for(const s of [-1,1])cube(stage,b.x+x,b.y,b.z+s*(b.d/2+.03),.5,b.h*.9,.06,trim);continue;}
      cube(stage,b.x,b.y,b.z,b.w,b.h,b.d,buildingMat);cube(stage,b.x,top+.12,b.z,b.w+.35,.25,b.d+.35,trim);
      cube(stage,b.x,top+.36,b.z,b.w*.9,.26,b.d*.9,roof);if(b.w>4&&b.d>4)cube(stage,b.x+b.w*.2,top+.85,b.z,.95,.7,1.5,mat('#7f9199'));
      // Windows on the long faces, a door and awning on the front.
      const faces:[number,number][]=b.w>=b.d?[[0,1],[0,-1]]:[[1,0],[-1,0]],span=Math.max(b.w,b.d);
      for(const [fx,fz] of faces)for(let level=2;level<b.h-1;level+=2.6)for(let u=-span/2+1.1;u<span/2-.5;u+=2.3){
        const x=b.x+(fx?fx*(b.w/2+.04):u),z=b.z+(fz?fz*(b.d/2+.04):u),sw=fx?.08:1.05,sd=fx?1.05:.08;
        // On dark maps about half of the windows are lit from inside.
        const lit=dark&&Math.abs(Math.sin(x*12.9898+z*78.233+level*3.1)*43758.5)%1<.5;
        cube(stage,x,level,z,sw,1.35,sd,roof);cube(stage,x+fx*.05,level,z+fz*.05,fx?.025:.85,1.13,fz?.025:.85,lit?litWindow:windowMat);
      }
      const [fx,fz]=faces[0];cube(stage,b.x+fx*(b.w/2+.05),1.35,b.z+fz*(b.d/2+.05),fx?.12:1.9,2.7,fz?.12:1.9,roof);
      if(dark)cube(stage,b.x+fx*(b.w/2+.1),top-1,b.z+fz*(b.d/2+.1),fx?.05:b.w*.85,.1,fz?.05:b.d*.85,accent);
      dressBuilding(stage,b,dressTheme,[fx,fz]);
    }
    for(const r of map.ramps){
      const x0=r.x-r.w/2,x1=r.x+r.w/2,z0=r.z-r.d/2,z1=r.z+r.d/2,base=r.base??0,lo=base,hi=base+r.height,geom=new THREE.BufferGeometry();
      // Corner heights: ramps rise toward +axis when direction is 1.
      const h=(x:number,z:number)=>{const along=r.axis==='x'?(x-r.x)/r.w:(z-r.z)/r.d,tt=r.direction===1?along+.5:.5-along;return lo+(hi-lo)*tt;};
      const corners=[[x0,z0],[x1,z0],[x1,z1],[x0,z1]].map(([x,z])=>[x,h(x,z),z]);
      geom.setAttribute('position',new THREE.Float32BufferAttribute([...corners[0],...corners[2],...corners[1],...corners[0],...corners[3],...corners[2]],3));geom.computeVertexNormals();
      const ramp=new THREE.Mesh(geom,new THREE.MeshStandardMaterial({color:t.ramp,side:THREE.DoubleSide,roughness:.8}));ramp.receiveShadow=true;stage.add(ramp);
      for(const side of [-1,1]){const sx=r.axis==='x'?r.x:r.x+side*(r.w/2+.05),sz=r.axis==='x'?r.z+side*(r.d/2+.05):r.z;cube(stage,sx,base+r.height*.25,sz,r.axis==='x'?r.w:.1,r.height*.5,r.axis==='x'?.1:r.d,trim);}
    }
    // Escort routes: rails and sleepers trace the payload's path.
    if(map.route.length>2)for(let i=0;i<map.route.length-1;i++){
      const a=map.route[i],b=map.route[i+1],dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz);
      for(const side of [-1,1]){const rail=cube(stage,(a.x+b.x)/2+Math.cos(yaw)*side*.85,.04,(a.z+b.z)/2-Math.sin(yaw)*side*.85,.12,.08,length+.2,mat('#6b6f74',.8,.3));rail.rotation.y=yaw;rail.castShadow=false;}
      for(let d=0;d<length;d+=1.6){const sl=cube(stage,a.x+dx*d/length,.02,a.z+dz*d/length,2.2,.05,.3,mat(t.trim,.1,.9));sl.rotation.y=yaw;sl.castShadow=false;}
    }
    dressRoute(stage,this.world,map,dressTheme,clear);
    this.scenery(stage,map,t);
    this.world.add(mergeStatic(stage));
    // Distant silhouettes give the playable space a wider context.
    dressSkyline(this.world,map,dressTheme);dressLandmarks(this.world,map);
    if(!dark){for(let i=0;i<8;i++){const cloud=new THREE.Group();cloud.position.set(-100+i*28,40+(i%3)*6,-extent-40);for(let j=0;j<4;j++){const c=sphere(cloud,j*4,Math.sin(j)*1.5,0,4,mat('#f0f1e9',0,1));c.scale.set(2,.5,1);c.castShadow=false;}this.world.add(cloud);}}
    for(const team of [0,1]){const marker=new THREE.Group(),teamColor='#ffffff';const ring=new THREE.Mesh(new THREE.RingGeometry(5.7,5.9,48),glow(teamColor,.6));ring.rotation.x=-Math.PI/2;ring.position.y=.035;marker.add(ring);const disc=new THREE.Mesh(new THREE.CircleGeometry(5.7,48),glow(teamColor,.05));disc.rotation.x=-Math.PI/2;disc.position.y=.03;marker.add(disc);this.world.add(marker);this.spawnMarkers.push(marker);}
    for(const p of map.packs){const g=new THREE.Group();g.position.set(p.pos.x,p.pos.y,p.pos.z);cylinder(g,0,.08,0,p.amount>100?.85:.7,.16,mat('#394e5b'));const pack=cube(g,0,.6,0,p.amount>100?.7:.55,p.amount>100?.8:.65,.45,mat('#edf7ed'));cube(pack,0,0,.235,.32,.1,.02,glow('#4cdfd2'));cube(pack,0,0,.245,.1,.35,.02,glow('#4cdfd2'));this.world.add(g);this.packs.push(g);}
    const ring=new THREE.Mesh(new THREE.RingGeometry(6.7,7,64),glow('#fff0ad',.85));ring.rotation.x=-Math.PI/2;ring.position.y=.04;this.objective.add(ring);
    const disc=new THREE.Mesh(new THREE.CircleGeometry(6.7,64),glow('#ffe59d',.06));disc.rotation.x=-Math.PI/2;disc.position.y=.03;this.objective.add(disc);
    for(let i=0;i<4;i++){const angle=i*Math.PI/2;cylinder(this.objective,Math.sin(angle)*7,.55,Math.cos(angle)*7,.18,1.1,mat('#4e6672'));cylinder(this.objective,Math.sin(angle)*7,1.13,Math.cos(angle)*7,.12,.12,glow('#ffdb8a'));}
    buildPayload(this.payload,dressTheme);
  }
  // Theme props (trees, lamps, rocks) placed in open ground away from objectives, routes, and spawns.
  private scenery(stage:THREE.Group,map:MapDef,t:Theme){
    const open=(x:number,z:number,r:number)=>!map.boxes.some(b=>b.y-b.h/2<4&&Math.abs(x-b.x)<b.w/2+r&&Math.abs(z-b.z)<b.d/2+r)&&!(map.holes??[]).some(h=>Math.abs(x-h.x)<h.w/2+r&&Math.abs(z-h.z)<h.d/2+r)
      &&!map.ramps.some(q=>Math.abs(x-q.x)<q.w/2+r&&Math.abs(z-q.z)<q.d/2+r)&&![...map.spawns,...(map.spawnStages??[]).flat(),...map.points].some(p=>Math.hypot(p.x-x,p.z-z)<9)&&!map.packs.some(p=>Math.hypot(p.pos.x-x,p.pos.z-z)<2.5)
      &&!(map.route.length>2&&map.route.some((p,i)=>i>0&&segmentDistance(x,z,map.route[i-1],p)<3.5));
    let placed=0;
    for(let i=0;i<220&&placed<14;i++){
      const x=(((i*37)%97)/97-.5)*(map.width-6),z=(((i*61)%89)/89-.5)*(map.depth-6);
      if(!open(x,z,1.6))continue;placed++;
      const g=new THREE.Group();g.position.set(x,0,z);
      if(t.prop==='palm'){cylinder(g,0,.2,0,1.05,.4,mat('#d9c8ad'));cylinder(g,0,2.5,0,.18,5,mat('#89735b'));for(let k=0;k<7;k++){const a=k/7*Math.PI*2,leaf=new THREE.Mesh(new THREE.ConeGeometry(.75,4,4),mat('#6b946c',0,.9));leaf.position.set(Math.sin(a)*1.1,5,Math.cos(a)*1.1);leaf.rotation.z=Math.cos(a)*1.15;leaf.rotation.x=Math.sin(a)*1.15;g.add(leaf);}}
      else if(t.prop==='pine'){cylinder(g,0,1,0,.22,2,mat('#5a4636'));for(let k=0;k<3;k++){const c=new THREE.Mesh(new THREE.ConeGeometry(1.6-k*.4,2.2,8),mat(map.theme==='snow'?'#3f5f55':'#2f4a3c',0,.9));c.position.y=2.2+k*1.2;g.add(c);if(map.theme==='snow'){const cap=new THREE.Mesh(new THREE.ConeGeometry(1.1-k*.3,.8,8),mat('#f4f8fb',0,.8));cap.position.y=2.9+k*1.2;g.add(cap);}}}
      else if(t.prop==='blossom'){cylinder(g,0,1.4,0,.2,2.8,mat('#4b3328'));for(let k=0;k<5;k++)sphere(g,Math.cos(k)*1,3+Math.sin(k*2)*.4,Math.sin(k)*1,1.1,mat('#f4a6c0',0,.9));}
      else if(t.prop==='cactus'){cylinder(g,0,1.4,0,.3,2.8,mat('#4f7a4a'));cylinder(g,.5,1.8,0,.18,1,mat('#4f7a4a')).rotation.z=.6;sphere(g,-1.2,.4,.6,.7,mat('#8c6a50',0,1));}
      else{cylinder(g,0,2.2,0,.08,4.4,mat('#2f3640',.7,.3));cube(g,.4,4.3,0,.9,.12,.25,mat('#2f3640',.7,.3));cube(g,.75,4.2,0,.3,.06,.2,glow(t.accent));}
      stage.add(g);
    }
  }
  private fieldMesh(f:Field):THREE.Object3D{
    const team=tint(this.rel(f.team),'#69f7d4','#ff9c87'),g=new THREE.Group();
    const floorRing=(radius:number,hex:string,opacity=.35)=>{const r=new THREE.Mesh(new THREE.RingGeometry(radius*.92,radius,48),glow(hex,opacity));r.rotation.x=-Math.PI/2;g.add(r);return r;};
    switch(f.kind){
      case 'turret':cylinder(g,0,.2,0,.5,.4,mat('#394e5b'));cube(g,0,.75,0,.65,.6,.5,mat('#d2a36c'));cube(g,0,.8,-.4,.13,.15,.6,mat('#344653'));break;
      case 'selfdestruct':{const mech=createHeroModel(HEROES.byte,f.team);mech.group.scale.setScalar(1.2);g.add(mech.group);sphere(g,0,1.4,-.5,.25,glow('#ff5f7a'));break;}
      case 'supercharger':cylinder(g,0,.3,0,.45,.6,mat('#4d6a55',.5,.4));{const core=new THREE.Group();core.position.y=1.3;sphere(core,0,0,0,.28,glow('#ffe48a'));for(let i=0;i<3;i++){const r=new THREE.Mesh(new THREE.TorusGeometry(.45,.03,6,24),glow('#ffd66b'));r.rotation.set(i,i*.6,0);core.add(r);}g.add(core);}floorRing(f.radius,'#ffd66b',.08);break;
      case 'immortal':cylinder(g,0,.35,0,.12,.7,mat('#3c5c4a',.5,.4));{const top=new THREE.Group();top.position.y=.85;const r=new THREE.Mesh(new THREE.TorusGeometry(.3,.05,6,24),glow('#9dffc8'));r.rotation.x=Math.PI/2;top.add(r);g.add(top);}floorRing(f.radius,'#9dffc8',.25);break;
      case 'mine':sphere(g,0,.15,0,.22,mat('#3a3d42',.6,.3));sphere(g,0,.33,0,.06,glow('#ff5a4a'));break;
      case 'trap':for(const s of [-1,1]){const jaw=new THREE.Mesh(new THREE.TorusGeometry(.42,.05,6,16,Math.PI),mat('#7b7f86',.8,.3));jaw.rotation.set(Math.PI/2,0,s>0?0:Math.PI);jaw.position.y=.08;g.add(jaw);}break;
      case 'tire':{const wheel=new THREE.Group();wheel.position.y=.65;const t=new THREE.Mesh(new THREE.TorusGeometry(.5,.2,10,24),mat('#26272a',.2,.9));t.rotation.y=Math.PI/2;wheel.add(t);for(let i=0;i<6;i++)cube(wheel,0,Math.cos(i)*.3,Math.sin(i)*.3,.12,.12,.12,glow('#ffb347'));g.add(wheel);break;}
      case 'bob':cube(g,0,1.3,0,1.3,1.6,.9,mat('#5b5f68',.6,.4));cube(g,0,2.3,-.1,.6,.5,.5,mat('#6f747d',.6,.4));cube(g,0,2.35,-.36,.4,.12,.02,glow('#ffd36b'));for(const s of [-1,1]){cube(g,s*.85,1.3,0,.35,1.2,.35,mat('#4a4e56'));cube(g,s*.4,.35,0,.4,.7,.45,mat('#4a4e56'));}cylinder(g,.85,.8,-.45,.12,.7,mat('#2c2f35')).rotation.x=Math.PI/2;break;
      case 'beacon':cylinder(g,0,.12,0,.18,.24,mat('#3b2c55'));sphere(g,0,.3,0,.08,glow('#c78bff'));break;
      case 'sentry':sphere(g,0,.2,0,.2,mat('#d7f6f8',.4,.3));sphere(g,0,.2,-.15,.08,glow('#6af2ff'));break;
      case 'tpentry':case 'tpexit':cylinder(g,0,.06,0,.9,.12,mat('#c9f4f6',.3,.4),24);{const r=new THREE.Mesh(new THREE.TorusGeometry(.8,.05,8,32),glow('#6af2ff'));r.position.y=1.2;g.add(r);}break;
      case 'flux':floorRing(f.radius,'#b48cff',.55);break;
      case 'blizzard':floorRing(f.radius,'#d8f6ff',.5);sphere(g,0,2.6,0,.3,mat('#d0e8f2',.4,.3));break;
      case 'sonic':floorRing(f.radius,'#76d7ff',.18);break;
      default:floorRing(f.radius,f.kind==='molten'?'#ff8c47':f.kind==='gravity'?'#d790ff':team);
    }
    return g;
  }
  private projectileMesh(p:Projectile):THREE.Mesh{
    const team=tint(this.rel(p.team),'#90eeff','#ff9f72');
    const looks:Record<string,[string,number,boolean?]>={sphere:['#b6a2ff',.28],accretion:['#8b7356',.35],missile:[team,.06],arrow:['#e8e2cf',.05,true],sonic:['#76d7ff',.07,true],dragon:['#7fe6ff',1.1],frag:['#3b3e45',.16],cmine:['#d9a742',.2],dynamite:['#d9443a',.12,true],icicle:['#cff4ff',.06,true],blizzard:['#e3f4ff',.28],beacon:['#c78bff',.14],photonorb:['#7ff7ff',p.radius],healnade:['#c6ff7a',.14],immortalthrow:['#9dffc8',.18],protector:['#bdf3a8',.2],halt:['#bf9bff',.4],flashbang:['#fff3c2',.12],shell:['#ffb35c',.3],sticky:['#ffbf6b',.08],trapthrow:['#8f949b',.2]};
    const [hex,size,long]=looks[p.kind]??[team,p.splash?.15:.085];
    const geometry=long?new THREE.CylinderGeometry(size*.5,size*.5,size*12,6).rotateX(Math.PI/2):new THREE.SphereGeometry(size,p.kind==='dragon'?16:8,p.kind==='dragon'?12:6);
    return new THREE.Mesh(geometry,p.kind==='frag'||p.kind==='accretion'||p.kind==='trapthrow'?new THREE.MeshStandardMaterial({color:hex,roughness:.6}):glow(hex,p.kind==='dragon'?.55:1));
  }
  // Third-person and death cameras stop short of walls between the hero and the camera, so they never see from inside geometry.
  // Set when a wall pulls the third-person camera right up to the hero; the hero's own model is then hidden.
  private cameraTight=false;
  private unblocked(pivot:V3,to:V3,state:GameState):THREE.Vector3{
    const d=new THREE.Vector3(to.x-pivot.x,to.y-pivot.y,to.z-pivot.z),length=d.length();if(length<1e-3)return new THREE.Vector3(to.x,to.y,to.z);d.divideScalar(length);
    let reach=length;const dir={x:d.x,y:d.y,z:d.z};for(const b of [...(MAPS[state.match.mapId]?.boxes??[]),...state.walls]){const t=rayBox(pivot,dir,b);if(t!==null&&t<reach)reach=t;}
    reach=Math.max(.4,reach-.35);this.cameraTight=reach<1.6;return new THREE.Vector3(pivot.x+d.x*reach,Math.max(.4,pivot.y+d.y*reach),pivot.z+d.z*reach);
  }
  // Heroes that the game shows from behind: a rolling ball, cryo-freeze, meteor strike, and while steering a tire.
  chase=false;
  thirdPerson(a:Actor,state:GameState){const now=state.match.time;return this.chase||(a.status.ball??0)>now||(a.status.cryo??0)>now||(a.status.meteor??0)>now||(a.status.emote??0)>now;}
  private buildWeapon(hero:Hero,look:Look={}){
    // Golden weapons replace the gun's metal and armour plates with gold; skins tint the armour plates.
    this.clear(this.weapon);this.weaponHero=`${hero.id}|${lookKey(look)}`;const skin=SKINS[look.skin??'classic']??SKINS.classic;
    const dark=look.golden?GOLD_DARK():mat('#263542',.65,.35),armor=look.golden?GOLD():mat(skin.primary??hero.color,.55,.4),white=mat('#d1d7d6',.45,.4),light=glow(hero.color);
    this.weapon.position.set(.35,-.3,-.62);this.weapon.scale.setScalar(.65);
    if(hero.id==='bulwark'){
      const shaft=cylinder(this.weapon,.08,-.25,-.1,.035,1.2,dark);shaft.rotation.z=-.15;rcube(this.weapon,0,.3,-.1,.65,.3,.35,armor);rcube(this.weapon,.34,.3,-.1,.05,.2,.2,light);
    }else if(hero.id==='byte'){
      // Twin fusion cannons sit low at both edges of the view, leaving the crosshair clear.
      this.weapon.position.set(-.35,-.42,-.85);for(const side of [-1,1]){const x=.35+side*.62;const c=cylinder(this.weapon,x,0,-.15,.1,.8,dark);c.rotation.x=Math.PI/2;cylinder(this.weapon,x,0,-.56,.085,.06,light).rotation.x=Math.PI/2;rcube(this.weapon,x,-.02,.3,.26,.24,.4,armor);}
    }else if(hero.id==='gauntlet'){
      rcube(this.weapon,0,0,-.05,.38,.34,.42,mat('#e3b25c',.7,.3));for(let i=0;i<4;i++)rcube(this.weapon,-.12+i*.08,.08,-.3,.06,.08,.12,armor);rcube(this.weapon,0,-.1,.25,.3,.26,.3,dark);rcube(this.weapon,.2,.02,-.1,.02,.2,.3,light);
    }else if(hero.id==='aegis'){
      const shaft=cylinder(this.weapon,.05,-.1,-.15,.025,.6,dark);shaft.rotation.x=-.9;sphere(this.weapon,.05,.15,-.45,.12,mat('#4a4f55',.8,.3));const shield=cylinder(this.weapon,-1.25,-.32,-.05,.3,.05,armor,20);shield.rotation.x=Math.PI/2;shield.rotation.z=.35;sphere(shield,0,-.04,0,.07,light);
    }else if(hero.id==='quiver'){
      this.weapon.position.set(-.1,-.25,-.75);const bow=new THREE.Mesh(new THREE.TorusGeometry(.45,.018,6,32,Math.PI*.9),mat('#3b2f2a',.2,.6));bow.rotation.z=Math.PI/2+.15;bow.position.x=.15;this.weapon.add(bow);const string=cylinder(this.weapon,.05,0,0,.004,.85,mat('#e8e2cf'));string.rotation.z=.04;cylinder(this.weapon,.08,0,-.2,.008,.7,mat('#d8cfb4')).rotation.x=Math.PI/2;
    }else if(['mimic','lattice'].includes(hero.id)){
      rcube(this.weapon,0,-.05,0,.2,.16,.3,dark);sphere(this.weapon,0,0,-.25,.09,light);if(hero.id==='lattice'){const r=new THREE.Mesh(new THREE.TorusGeometry(.12,.015,6,20),light);r.position.set(0,0,-.3);this.weapon.add(r);}
    }else if(['solace','zenith','prism'].includes(hero.id)){
      if(hero.id==='solace'){const staff=cylinder(this.weapon,0,-.1,-.2,.025,1,dark);staff.rotation.x=-.6;const ring=new THREE.Mesh(new THREE.TorusGeometry(.11,.02,8,20),light);ring.position.set(0,.3,-.45);this.weapon.add(ring);sphere(this.weapon,0,.3,-.45,.045,glow('#fff4ca'));}
      else{for(const side of [-1,1]){rcube(this.weapon,side*.25-.25,-.08,-.1,.13,.13,.25,dark);for(let i=0;i<3;i++)sphere(this.weapon,side*.25-.25+i*.04,-.03,-.25,.025,armor);}sphere(this.weapon,0,.03,-.6,.08,light);}
    }else{
      const size=hero.role==='tank'?.8:.65;this.weapon.scale.setScalar(size);
      rcube(this.weapon,0,0,0,.18,.22,.52,dark);rcube(this.weapon,0,.1,-.1,.2,.08,.48,armor);rcube(this.weapon,0,-.08,.1,.14,.25,.15,dark);
      rcube(this.weapon,0,-.08,-.16,.13,.25,.18,armor);rcube(this.weapon,0,.03,.3,.19,.17,.25,white);
      const barrel=cylinder(this.weapon,0,.03,-.42,hero.id==='kestrel'?.1:.045,.36,dark);barrel.rotation.x=Math.PI/2;
      const muzzle=cylinder(this.weapon,0,.03,-.61,hero.id==='kestrel'?.11:.055,.025,light);muzzle.rotation.x=Math.PI/2;
      for(let i=0;i<4;i++)rcube(this.weapon,.105,.04,-.18+i*.07,.025,.03,.025,light);
      rcube(this.weapon,0,.17,-.08,.055,.06,.18,dark);rcube(this.weapon,0,.2,-.08,.03,.02,.06,light);
      if(hero.id==='vesper'){const scope=cylinder(this.weapon,0,.23,-.12,.06,.25,dark);scope.rotation.x=Math.PI/2;}
      if(hero.id==='spur'||hero.id==='relay'){const long=cylinder(this.weapon,0,.03,-.75,.035,.6,dark);long.rotation.x=Math.PI/2;if(hero.id==='spur')rcube(this.weapon,0,-.16,-.05,.04,.08,.2,mat('#a28b5c'));}
      if(hero.id==='marshal'){const drum=cylinder(this.weapon,0,.03,-.12,.09,.16,mat('#6b6f74',.8,.3),8);drum.rotation.x=Math.PI/2;}
      if(hero.id==='fuse'){const drum=cylinder(this.weapon,0,-.02,-.05,.16,.22,mat('#55524a',.6,.4),10);drum.rotation.z=Math.PI/2;}
      if(hero.id==='rime'){cylinder(this.weapon,0,.2,.05,.07,.3,glow('#bfefff')).rotation.x=Math.PI/2;}
      if(hero.id==='siege'||hero.id==='sentinel'){this.weapon.scale.multiplyScalar(1.15);rcube(this.weapon,0,-.02,-.3,.24,.2,.3,armor);}
      if(['blink','wraith','gyro'].includes(hero.id)){const copy=this.weapon.clone();copy.position.set(-1.08,0,0);copy.scale.setScalar(1);this.weapon.add(copy);}
    }
    rcube(this.weapon,0,-.18,.2,.13,.14,.28,mat('#293b4b'));rcube(this.weapon,-.08,-.1,-.18,.13,.12,.23,mat('#293b4b'));
    this.weaponBase.copy(this.weapon.position);
  }
  private spawnEffect(e:GameEvent,playerId:string){
    if(e.type==='spray'){this.placeSpray(e);return;}
    if((e.type==='ability'||e.type==='ultimate'||e.type==='melee')&&e.actor){const m=this.actors.get(e.actor);if(m)m.cast={kind:e.type,time:this.time};}
    const P=this.particles,teamHex=tint(this.rel(e.team),'#9ff3ff','#ffb08c');
    if(e.type==='shot'||e.type==='beam'){if(e.end&&e.type==='shot')P.emit(e.end,3,'#ffe2a8',3,.18,.12,4);if(e.actor!==playerId&&e.type==='shot')P.emit(e.pos,2,'#fff1c4',1,.06,.35);}
    if(e.type==='fire'&&e.actor!==playerId)P.emit(e.pos,3,'#fff1c4',1.5,.08,.3);
    if(e.type==='hit')P.emit(e.pos,e.kind==='critical'?8:4,e.kind==='critical'?'#ffd36b':'#ff8a6b',4,.25,.14,6);
    if(e.type==='shieldHit')P.emit(e.pos,5,'#9fefff',3,.25,.14,2);
    if(e.type==='explosion'){const r=Math.min(e.value??2,8);P.emit(e.pos,Math.round(12+r*5),e.kind==='heal'||e.kind==='biotic'?'#9dffc8':e.kind==='emp'||e.kind==='flux'||e.kind==='halt'?'#c79bff':e.kind==='blizzard'||e.kind==='freeze'?'#e3f6ff':'#ffae5c',r*2.2,.5,.6,2);if(!['heal','biotic','emp','flux','halt','sonic','blizzard'].includes(e.kind??''))P.emit(e.pos,Math.round(6+r*2),'#4a4440',r*.8,1.4,1.2,-1.2,.6,1);}
    if(e.type==='heal')P.emit(e.pos,8,'#8dffb8',1,.9,.18,-2,.6,.5);
    if(e.type==='freeze')P.emit(e.pos,16,'#dff6ff',3,.6,.2,3);
    if(e.type==='elimination')P.emit({...e.pos,y:e.pos.y+1},24,teamHex,5,.7,.22,5);
    if(e.type==='ultimate')P.emit({...e.pos,y:e.pos.y+1},30,'#fff0b0',5,.8,.2,-1,1,1);
    if(e.type==='blink'||e.type==='transform')P.emit({...e.pos,y:e.pos.y+1},14,e.type==='blink'?'#8ff0ff':'#e9f6ff',2.5,.4,.2);
    if(e.type==='resurrect')P.emit(e.pos,26,'#fff3c4',2,1.2,.22,-2,.5,1.5);
    if(['shot','beam','dash'].includes(e.type)&&e.end){
      const start=e.actor===playerId?new THREE.Vector3(.3,-.15,-.8).applyMatrix4(this.camera.matrixWorld):new THREE.Vector3(e.pos.x,e.pos.y,e.pos.z);
      const end=new THREE.Vector3(e.end.x,e.end.y,e.end.z),delta=end.clone().sub(start),length=delta.length();
      const beamColors:Record<string,string>={heal:'#ffe78a',boost:'#81c6ff',drain:'#cb8bff',focus:'#e9fbff',hack:'#c78bff',sentry:'#6af2ff',rime:'#dff6ff',lattice:'#7ff7ff',hook:'#c9c2b5',deadeye:'#ffd36b'},thick=['rime','focus','lattice'].includes(e.kind??'')?.06:e.type==='beam'?.025:.012;
      const mesh=new THREE.Mesh(new THREE.CylinderGeometry(thick,thick,length,5),glow(beamColors[e.kind??'']??tint(this.rel(e.team),'#aff9ff','#ffa58b'),.8));mesh.position.copy(start).add(end).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());this.scene.add(mesh);this.effects.push({mesh,life:e.type==='beam'?.13:.07,max:.15,kind:'line'});
      if(e.actor===playerId){this.recoil=Math.min(.12,this.recoil+.035);}
    }
    if(['explosion','blink','recall','ultimate','shieldHit','heal','resurrect','transform','freeze','hack','absorb'].includes(e.type)){
      const kinds:Record<string,string>={emp:'#b48cff',selfdestruct:'#ff7aa8',flux:'#9b7bff',halt:'#bf9bff',sonic:'#76d7ff',blizzard:'#e3f4ff',freeze:'#bfefff',mine:'#ff8a5c',tire:'#ffb347',cmine:'#ffd36b',flashbang:'#fff8d8',wallbreak:'#cdefff',heal:'#7bf9d2'};
      const hue=e.type==='freeze'?'#bfefff':e.type==='hack'?'#c78bff':e.type==='absorb'?'#ffc0e0':e.type==='transform'?'#e9f6ff':kinds[e.kind??'']??(e.type==='heal'||e.type==='resurrect'?'#7bf9d2':e.type==='shieldHit'?'#91edff':e.type==='ultimate'?'#fff4b5':'#ffc373');
      const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),new THREE.MeshBasicMaterial({color:hue,transparent:true,opacity:.45,depthWrite:false,wireframe:e.type==='ultimate'||e.type==='recall'}));mesh.position.set(e.pos.x,e.pos.y,e.pos.z);mesh.scale.setScalar(e.type==='shieldHit'||e.type==='absorb'?.2:e.type==='transform'||e.type==='freeze'||e.type==='hack'?1.2:Math.min(e.value??1,e.kind==='selfdestruct'?6:12));this.scene.add(mesh);this.effects.push({mesh,life:.45,max:.45,kind:'burst'});
    }
    if(e.type==='fire'&&e.actor===playerId)this.recoil=.1;
  }
  render(state:GameState,playerId:string,dt:number,input:Input,menu:boolean,selectedHero='ranger',previewLook:Look={}){
    this.time+=dt;this.loadMap(MAPS[state.match.mapId]);const local=state.actors.find(a=>a.id===playerId);
    if(local&&local.team!==this.localTeam){this.localTeam=local.team;this.repaint();this.loadMap(MAPS[state.match.mapId]);}
    this.objective.position.set(state.match.objective.x,0,state.match.objective.z);this.objective.visible=state.match.mode!=='practice'&&state.match.mode!=='deathmatch'&&state.match.mode!=='ffa'&&state.match.mode!=='ctf'&&!(state.match.mode==='elimination'&&state.match.remaining>=60);this.objective.scale.setScalar(state.match.mode==='control'?1:5/7);
    // Capture the Flag: a stand at each home and a flag that follows its carrier.
    if(state.match.flags.length&&!this.flags.length)for(let t=0;t<2;t++){const g=new THREE.Group(),stand=new THREE.Group();cylinder(g,0,1.4,0,.05,2.8,mat('#d8dde0',.6,.3));const cloth=cube(g,.45,2.45,0,.9,.55,.04,glow('#ffffff'));cloth.name='cloth';stand.add(new THREE.Mesh(new THREE.RingGeometry(1.4,1.6,32),glow('#ffffff',.6)).rotateX(-Math.PI/2));stand.name='stand';this.scene.add(g,stand);this.flags.push(g,stand);}
    if(!state.match.flags.length&&this.flags.length){for(const f of this.flags)this.scene.remove(f);this.flags=[];}
    state.match.flags.forEach((f,t)=>{const flag=this.flags[t*2],stand=this.flags[t*2+1],hex=this.rel(t)===0?'#5edce9':PALETTE.enemy,carrier=f.carrier&&state.actors.find(a=>a.id===f.carrier);
      flag.position.set(f.pos.x,carrier?carrier.pos.y+1.2:f.pos.y,f.pos.z);flag.visible=!(carrier&&carrier.id===playerId&&this.firstPerson);flag.getObjectByName('cloth')!.rotation.y=Math.sin(this.time*3+t)*.3;((flag.getObjectByName('cloth') as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(hex);
      stand.position.set(f.home.x,.05,f.home.z);(((stand.children[0] as THREE.Mesh).material) as THREE.MeshBasicMaterial).color.set(hex);});
    this.spawnMarkers.forEach((marker,i)=>{const p=state.match.spawns[i];marker.position.set(p.x,p.y,p.z);marker.visible=state.match.mode!=='ffa'&&(state.match.mode!=='practice'||i===0);const hex=this.rel(i)===0?'#5edce9':PALETTE.enemy;for(const c of marker.children)((c as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(hex);});
    this.payload.visible=state.match.mode==='escort'||state.match.mode==='hybrid'&&state.match.objectiveIndex>0;if(this.payload.visible)this.objective.visible=false;this.payload.position.set(state.match.objective.x,0,state.match.objective.z);
    // The payload faces along its route; a part of it turns while it moves.
    if(this.payload.visible){const route=MAPS[state.match.mapId].route,k=state.match.payload,ahead=routePoint(route,Math.min(1,k+.004)),behind=routePoint(route,Math.max(0,k-.004));if(Math.hypot(ahead.x-behind.x,ahead.z-behind.z)>.01)this.payload.rotation.y=Math.atan2(ahead.x-behind.x,ahead.z-behind.z);const m=state.match,moving=m.phase==='playing'&&m.payloadIdle===0,hex=m.contested?'#ffb347':moving?(this.rel(m.attacker)===0?PALETTE.ally:PALETTE.enemy):'#d8dde0';
      for(const name of ['pushRing','beacon']){const o=this.payload.getObjectByName(name) as THREE.Mesh|undefined;if(o)(o.material as THREE.MeshBasicMaterial).color.set(hex);}
      const spin=this.payload.getObjectByName('spin');if(spin&&moving)spin.rotation.y+=dt*1.5;const beacon=this.payload.getObjectByName('beacon');if(beacon)beacon.scale.setScalar(moving||m.contested?1+Math.sin(this.time*8)*.25:1);}
    const ring=this.objective.children[0] as THREE.Mesh;(ring.material as THREE.MeshBasicMaterial).color.set(state.match.owner===0?'#65e0f5':state.match.owner===1?'#ff7a70':'#ffe5a6');
    for(const a of state.actors){
      const look=lookOf(a);let model=this.actors.get(a.id);if(model&&(model.heroId!==a.heroId||model.look!==lookKey(look))){this.scene.remove(model.group);this.actors.delete(a.id);model=undefined;}
      if(!model){model=createHeroModel(HEROES[a.heroId],this.rel(a.team),look);this.actors.set(a.id,model);this.scene.add(model.group);model.group.position.set(a.pos.x,a.pos.y,a.pos.z);}
      const now=state.match.time,me=state.actors.find(p=>p.id===playerId),hiddenEnemy=(a.status.invisible??0)>now&&me&&me.team!==a.team&&dist(me.pos,a.pos)>4;
      const fallen=!a.alive&&now-(a.status.diedAt??-9)<1.6;
      model.group.visible=(a.alive||fallen)&&(a.id!==playerId||this.thirdPerson(a,state)&&!this.cameraTight||!a.alive)&&!menu&&!hiddenEnemy;
      const ball=(a.status.ball??0)>now;if(model.forms.ball){model.forms.ball.visible=ball;model.torso.visible=!ball;model.legs.forEach(l=>l.visible=!ball);if(ball)model.forms.ball.rotation.x-=Math.hypot(a.vel.x,a.vel.z)*dt;}
      if(model.forms.sentry){const sentry=(a.status.sentry??0)>now,tank=(a.status.tankform??0)>now;model.forms.sentry.visible=sentry;model.forms.tank.visible=tank;model.torso.rotation.x=sentry?.25:0;model.forms.sentry.rotation.x=sentry?a.pitch*.6:0;}
      model.forms.ice.visible=(a.status.frozen??0)>now||(a.status.cryo??0)>now;
      model.group.position.lerp(new THREE.Vector3(a.pos.x,a.pos.y,a.pos.z),Math.min(1,dt*22));model.group.rotation.y=-a.yaw;
      // Walk cycle: stride length is fixed, so the legs cycle faster the faster the hero moves; knees bend as each
      // leg swings forward, and the body bobs once per step.
      const speed=Math.hypot(a.vel.x,a.vel.z),moving=speed>.2&&a.grounded;model.phase=(model.phase??a.pos.x)+dt*speed*2.1;
      const walk=moving?Math.sin(model.phase):0,stride=Math.min(.65,.22+speed*.055),swing=Math.cos(model.phase);
      model.legs.forEach((l,i)=>l.rotation.x=walk*stride*(i===0?1:-1));
      if(!a.grounded)model.air=true;else if(model.air){model.air=false;model.landed=this.time;}
      const landing=Math.max(0,1-(this.time-(model.landed??-9))/.22);
      model.knees.forEach((k,i)=>k.rotation.x=-(moving?Math.max(0,i===0?swing:-swing)*stride*1.5+.06:0)-landing*.7);
      // Upper body follows the aim so you can read where a hero is looking; the free arm swings and the body leans into strafes.
      const strafe=Math.cos(a.yaw)*a.vel.x+Math.sin(a.yaw)*a.vel.z;
      if(!model.forms.sentry?.visible)model.torso.rotation.x=-a.pitch*.3;model.torso.rotation.z=(moving?walk*.025:0)-Math.max(-.12,Math.min(.12,strafe*.015));
      if(model.arms[0]&&!['aegis','gauntlet'].includes(a.heroId)){if(TWO_HANDED.has(a.heroId)){model.arms[0].rotation.x=-.8+walk*stride*.15;model.arms[0].rotation.z=.45;}else model.arms[0].rotation.x=-walk*stride*.9;}
      model.torso.position.y=.9+(a.heroId==='zenith'?.15+Math.sin(this.time*2)*.05:0)+(moving?Math.abs(Math.sin(model.phase))*.035:Math.sin(this.time*2.2+a.pos.x)*.006)-landing*.05;
      // A hit rocks the upper body back for a moment.
      const hurt=state.match.time-a.lastDamage;if(a.alive&&hurt>=0&&hurt<.15)model.torso.rotation.x+=.14*(1-hurt/.15);
      if(!a.alive){const k=Math.min(1,(now-(a.status.diedAt??now))/.45);model.group.rotation.z=0;model.group.rotation.x=-1.45*k*k;model.torso.rotation.x=0;}
      else{model.group.rotation.x=0;if(a.status.sleep>state.match.time||a.status.stunned>state.match.time)model.group.rotation.z=.65;else model.group.rotation.z=0;}
      // Airborne heroes tuck their legs; the firing arm kicks back with each shot.
      if(a.alive&&!a.grounded&&!model.forms.ball?.visible){model.legs.forEach((l,i)=>l.rotation.x=i?.6:-.35);model.knees.forEach((k,i)=>k.rotation.x=i?-.9:-.4);}
      if(model.flash){const since=now-(a.status.fired??-9);model.flash.visible=a.alive&&since>=0&&since<.06;if(model.flash.visible)model.flash.rotation.z=Math.random()*Math.PI;}
      if(model.arms[1])model.arms[1].rotation.x=(['bulwark','solace','byte','gauntlet','aegis'].includes(a.heroId)?0:-.55)+(now-(a.status.fired??-9)<.08?-.25:0);
      model.torso.rotation.y=0;if(model.arms[0]&&!TWO_HANDED.has(a.heroId))model.arms[0].rotation.z=0;if(model.arms[1])model.arms[1].rotation.z=0;
      // Abilities throw with the free arm, ultimates raise both arms, quick melee swings the weapon arm.
      const cast=model.cast,since=cast?this.time-cast.time:9;
      if(cast&&a.alive){if(cast.kind==='ability'&&since<.35&&model.arms[0]){model.arms[0].rotation.x=-2.4+since/.35*2.8;model.arms[0].rotation.z=0;}else if(cast.kind==='ultimate'&&since<.7){const k=Math.sin(since/.7*Math.PI);for(const arm of model.arms)arm.rotation.x=-2.6*k;}else if(cast.kind==='melee'&&since<.3&&model.arms[1])model.arms[1].rotation.x=-1.8+since/.3*2.2;}
      if(a.alive&&(a.status.emote??0)>now)applyPose(model,Object.keys(EMOTES)[a.status.emoteKind??0]??'wave',now-(a.status.emote-3.2));
    }
    for(const [id,model] of this.actors)if(!state.actors.some(a=>a.id===id)){this.scene.remove(model.group);this.actors.delete(id);}
    this.packs.forEach((g,i)=>{g.children[1].visible=state.packs[i]<=0;g.children[1].rotation.y=this.time;g.children[1].position.y=.6+Math.sin(this.time*2)*.08;});
    for(const p of state.projectiles){let mesh=this.projectiles.get(p.id);if(!mesh){mesh=this.projectileMesh(p);this.scene.add(mesh);this.projectiles.set(p.id,mesh);}mesh.position.set(p.pos.x,p.pos.y,p.pos.z);if(Math.hypot(p.vel.x,p.vel.y,p.vel.z)>.5)mesh.lookAt(p.pos.x+p.vel.x,p.pos.y+p.vel.y,p.pos.z+p.vel.z);}
    for(const [id,m] of this.projectiles)if(!state.projectiles.some(p=>p.id===id)){this.scene.remove(m);m.geometry.dispose();(m.material as THREE.Material).dispose();this.projectiles.delete(id);}
    for(const b of state.barriers){let mesh=this.shields.get(b.id);if(!mesh){const matrix=b.kind==='matrix',shade=matrix?'#ffd36b':tint(this.rel(b.team),'#5ed9f1','#ff716e');mesh=new THREE.Mesh(b.radius?new THREE.SphereGeometry(b.radius,24,16):new THREE.PlaneGeometry(b.width,b.height,matrix?8:1,matrix?4:1),new THREE.MeshBasicMaterial({color:shade,transparent:true,opacity:.17,side:THREE.DoubleSide,depthWrite:false,wireframe:matrix}));const edges=new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry),new THREE.LineBasicMaterial({color:matrix?'#fff0b8':tint(this.rel(b.team),'#a1f4ff','#ffb2a6'),transparent:true,opacity:.6}));mesh.add(edges);this.scene.add(mesh);this.shields.set(b.id,mesh);}mesh.position.set(b.pos.x,b.pos.y,b.pos.z);mesh.rotation.y=-b.yaw;(mesh.material as THREE.MeshBasicMaterial).opacity=b.kind==='matrix'?.35:.08+.12*b.hp/b.maxHp;}
    for(const [id,m] of this.shields)if(!state.barriers.some(b=>b.id===id)){this.scene.remove(m);m.geometry.dispose();(m.material as THREE.Material).dispose();this.shields.delete(id);}
    for(const w of state.walls){let mesh=this.walls.get(w.id);if(!mesh){mesh=new THREE.Mesh(new THREE.BoxGeometry(w.w,w.h,w.d),new THREE.MeshStandardMaterial({color:'#c9efff',roughness:.15,metalness:.05,transparent:true,opacity:.82,emissive:'#5fb7e6',emissiveIntensity:.25}));mesh.castShadow=true;mesh.receiveShadow=true;this.scene.add(mesh);this.walls.set(w.id,mesh);}mesh.position.set(w.x,w.y,w.z);}
    for(const [id,m] of this.walls)if(!state.walls.some(w=>w.id===id)){this.scene.remove(m);m.geometry.dispose();(m.material as THREE.Material).dispose();this.walls.delete(id);}
    for(const f of state.fields){let mesh=this.fields.get(f.id);if(!mesh){mesh=this.fieldMesh(f);this.scene.add(mesh);this.fields.set(f.id,mesh);}
      mesh.position.set(f.pos.x,Math.max(.06,f.pos.y+.03),f.pos.z);if(f.yaw!==undefined&&!['station','molten','gravity','venom','flux','blizzard','sonic'].includes(f.kind))mesh.rotation.y=-f.yaw;
      if(f.kind==='selfdestruct'){const pulse=1+Math.sin(this.time*(8+(3-f.life)*10))*.04;mesh.scale.setScalar(pulse);}
      if(f.kind==='tire')mesh.children[0].rotation.x-=dt*14;
      if(f.kind==='supercharger'||f.kind==='immortal')mesh.children[1].rotation.y+=dt*2;
    }
    for(const [id,m] of this.fields)if(!state.fields.some(f=>f.id===id)){this.scene.remove(m);this.fields.delete(id);}
    if(menu){
      if(!this.preview||this.previewId!==selectedHero||this.preview.look!==lookKey(previewLook)){if(this.preview)this.scene.remove(this.preview.group);this.preview=createHeroModel(HEROES[selectedHero],0,previewLook);this.previewId=selectedHero;this.scene.add(this.preview.group);}
      // The preview stands just outside team 1's spawn room, framed against the map.
      const s=state.match.spawns[0],front=s.z-6.6;
      this.preview.group.visible=true;this.preview.group.position.set(s.x+2.8,0,front-8.4);this.preview.group.rotation.y=Math.PI+.25+Math.sin(this.time*.18)*.12;this.preview.group.scale.setScalar(HEROES[selectedHero].height/1.9*1.6);
      this.camera.position.set(s.x+6,3.1,front-.4);this.camera.lookAt(s.x+.5,1.9,front-8.9);this.camera.fov=55;
    }else if(local){
      if(this.preview)this.preview.group.visible=false;
      const eye=HEROES[local.heroId].height*.9-(input.crouch?.45:0);
      const tire=local.alive&&state.fields.find(f=>f.owner===local.id&&f.kind==='tire'),behind=(x:number,y:number,z:number,back:number,up:number)=>{const f=new THREE.Vector3(Math.sin(input.yaw)*Math.cos(input.pitch),Math.sin(input.pitch),-Math.cos(input.yaw)*Math.cos(input.pitch));this.camera.position.copy(this.unblocked({x,y:y+up,z},{x:x-f.x*back,y:y+up-f.y*back,z:z-f.z*back},state));this.camera.rotation.set(input.pitch,-input.yaw,0,'YXZ');};
      this.firstPerson=local.alive&&!tire&&!this.thirdPerson(local,state);
      if(tire)behind(tire.pos.x,tire.pos.y,tire.pos.z,3.6,1.8);
      else if(local.alive&&!this.firstPerson)behind(local.pos.x,local.pos.y,local.pos.z,4.8,eye);
      else if(local.alive){this.cameraTight=false;this.bob+=dt*Math.hypot(local.vel.x,local.vel.z)*1.8;this.camera.position.set(local.pos.x,local.pos.y+eye+(local.grounded?Math.sin(this.bob*2)*.018:0),local.pos.z);this.camera.rotation.set(input.pitch,-input.yaw,0,'YXZ');}
      else{
        // Death cam: follow the hero who made the elimination from behind, otherwise look back at where you fell.
        const killer=state.actors.find(p=>p.id===this.spectate&&p.alive),focus=killer??local;
        const back=killer?new THREE.Vector3(-Math.sin(killer.yaw)*5,3,Math.cos(killer.yaw)*5):new THREE.Vector3(5,4,6),desired=this.unblocked({x:focus.pos.x,y:focus.pos.y+1.5,z:focus.pos.z},{x:focus.pos.x+back.x,y:focus.pos.y+back.y,z:focus.pos.z+back.z},state);
        this.camera.position.lerp(desired,Math.min(1,dt*(killer?4:2)));this.camera.lookAt(focus.pos.x,focus.pos.y+(killer?HEROES[killer.heroId].height*.8:1),focus.pos.z);
      }
      const scope=input.alt&&['vesper','oracle'].includes(local.heroId)&&local.alive,aiming=input.alt&&local.heroId==='spur'&&local.alive;this.camera.fov+=((scope?local.heroId==='vesper'?30:45:aiming?Math.min(this.fov,62):this.fov)-this.camera.fov)*Math.min(1,dt*14);
    }
    this.camera.updateProjectionMatrix();this.camera.updateMatrixWorld();
    for(const e of state.events)if(e.id>this.eventId){if(!menu)this.spawnEffect(e,playerId);this.eventId=e.id;}
    for(const e of this.effects){e.life-=dt;if(e.kind==='burst'){e.mesh.scale.multiplyScalar(1+dt*3);((e.mesh as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity=Math.max(0,e.life/e.max*.45);}if(e.life<=0){this.scene.remove(e.mesh);if(e.mesh instanceof THREE.Mesh){e.mesh.geometry.dispose();(e.mesh.material as THREE.Material).dispose();}}}
    this.effects=this.effects.filter(e=>e.life>0);
    const horde=state.match.horde;if(this.gate&&horde){const wear=1-horde.gate/horde.gateMax;if(Math.random()<wear*dt*24){const at={x:this.gate.x+(Math.random()-.5)*10,y:this.gate.y*(Math.random()*1.2),z:this.gate.z-.3};this.particles.emit(at,1,wear>.6?'#ff9b4a':'#6d6a66',.6,1.6,wear>.6?.25:.9,-1.5,.4,1);}}
    this.particles.update(dt);
    this.renderer.autoClear=true;this.renderer.render(this.scene,this.camera);
    if(!menu&&local?.alive&&this.firstPerson){
      const look=lookOf(local);if(this.weaponHero!==`${local.heroId}|${lookKey(look)}`){this.weapon.scale.setScalar(1);this.buildWeapon(HEROES[local.heroId],look);}
      const scoped=input.alt&&['vesper','oracle'].includes(local.heroId);this.weapon.visible=!scoped;
      // The weapon dips and rolls through a reload, and lags slightly behind fast turns.
      const total=HEROES[local.heroId].weapon.reload||1,dip=local.reload>0?Math.sin(Math.min(1,1-local.reload/total)*Math.PI):0;
      const turn=Math.max(-.08,Math.min(.08,-(input.yaw-this.lastAim.yaw)*1.5)),tilt=Math.max(-.06,Math.min(.06,(input.pitch-this.lastAim.pitch)*1.5));this.lastAim={yaw:input.yaw,pitch:input.pitch};
      this.sway.x+=(turn-this.sway.x)*Math.min(1,dt*9);this.sway.y+=(tilt-this.sway.y)*Math.min(1,dt*9);
      this.recoil=Math.max(0,this.recoil-dt*.4);this.weapon.position.x=this.weaponBase.x+Math.sin(this.bob)*.012+this.sway.x*.35;this.weapon.position.y=this.weaponBase.y+Math.cos(this.bob*2)*.012-dip*.24+this.sway.y*.3;this.weapon.position.z=this.weaponBase.z+this.recoil;
      this.weapon.rotation.x=-this.recoil*.6-dip*.5+this.sway.y;this.weapon.rotation.y=this.sway.x*1.4;this.weapon.rotation.z=-dip*.6;
      this.renderer.autoClear=false;this.renderer.clearDepth();this.renderer.render(this.viewScene,this.viewCamera);
    }
  }
  private localTeam=0;
  rel(team:number|undefined){return team===this.localTeam?0:1;}
  // Rebuilds models and markers after the enemy colour changes.
  repaint(){for(const [,m] of this.actors)this.scene.remove(m.group);this.actors.clear();this.mapId='';}
  project(point:V3){const p=new THREE.Vector3(point.x,point.y,point.z).project(this.camera);return {x:(p.x*.5+.5)*window.innerWidth,y:(-.5*p.y+.5)*window.innerHeight,visible:p.z<1&&p.z>0&&Math.abs(p.x)<1.2&&Math.abs(p.y)<1.2};}
  // Replays start mid-match: effects only play for events after the replay's first frame.
  skipEvents(id:number){this.eventId=id;}
  reset(){this.particles.clear();this.eventId=0;for(const {mesh} of this.effects)this.scene.remove(mesh);this.effects=[];for(const m of this.sprays.values())this.scene.remove(m);this.sprays.clear();}
  // Spray art comes from the client (it draws portraits); each player has one spray on the walls at a time.
  sprayArt:(id:string)=>HTMLCanvasElement|null=()=>null;private sprays=new Map<string,THREE.Mesh>();
  private placeSpray(e:GameEvent){
    const art=e.text?this.sprayArt(e.text):null,n=e.end;if(!art||!n||!e.actor)return;
    const old=this.sprays.get(e.actor);if(old){this.scene.remove(old);(old.material as THREE.MeshBasicMaterial).map?.dispose();(old.material as THREE.Material).dispose();old.geometry.dispose();}
    const texture=new THREE.CanvasTexture(art);texture.colorSpace=THREE.SRGBColorSpace;art.addEventListener('drawn',()=>{texture.needsUpdate=true;});
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1.5,1.5),new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
    mesh.position.set(e.pos.x+n.x*.02,e.pos.y+n.y*.02,e.pos.z+n.z*.02);mesh.lookAt(e.pos.x+n.x,e.pos.y+n.y,e.pos.z+n.z);if(Math.abs(n.y)>.9)mesh.rotateZ(Math.PI);
    this.scene.add(mesh);this.sprays.set(e.actor,mesh);
  }
}

export function createPortraits():Record<string,string>{
  const canvas=document.createElement('canvas'),renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true});renderer.setSize(160,180);renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(30,160/180,.1,20);camera.position.set(.8,1.65,2.6);camera.lookAt(0,1.35,0);
  scene.add(new THREE.HemisphereLight('#edf7ff','#35485f',3));const light=new THREE.DirectionalLight('#fff3d4',4);light.position.set(-3,5,4);scene.add(light);const result:Record<string,string>={};
  for(const hero of Object.values(HEROES)){const model=createHeroModel(hero,0);model.group.scale.setScalar(1);model.group.rotation.y=Math.PI+.1;scene.add(model.group);renderer.render(scene,camera);result[hero.id]=canvas.toDataURL('image/png');scene.remove(model.group);model.group.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});}
  renderer.dispose();return result;
}
// Renders any hero in any skin and pose to an image for the hero gallery, loot boxes, and the results screen.
export class Studio {
  private renderer:THREE.WebGLRenderer|null=null;private scene=new THREE.Scene();private camera=new THREE.PerspectiveCamera(30,1,.1,30);private cache=new Map<string,string>();
  constructor(){this.scene.add(new THREE.HemisphereLight('#edf7ff','#35485f',3));const light=new THREE.DirectionalLight('#fff3d4',4);light.position.set(-3,5,4);this.scene.add(light);}
  portrait(heroId:string,look:Look={},pose='stand',full=false):string{
    const key=`${heroId}|${lookKey(look)}|${pose}|${full}`,hit=this.cache.get(key);if(hit)return hit;
    if(!this.renderer){this.renderer=new THREE.WebGLRenderer({canvas:document.createElement('canvas'),alpha:true,antialias:true,preserveDrawingBuffer:true});this.renderer.setPixelRatio(1);this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;}
    const [w,h]=full?[240,320]:[160,180];this.renderer.setSize(w,h,false);this.camera.aspect=w/h;
    if(full){this.camera.position.set(1.2,1.5,5.4);this.camera.lookAt(0,1.2,0);}else{this.camera.position.set(.8,1.65,2.6);this.camera.lookAt(0,1.35,0);}
    this.camera.updateProjectionMatrix();
    const model=createHeroModel(HEROES[heroId],0,look);model.group.scale.setScalar(1);model.group.rotation.y=Math.PI+.1;applyPose(model,pose,.3);this.scene.add(model.group);
    this.renderer.render(this.scene,this.camera);const url=this.renderer.domElement.toDataURL('image/png');
    this.scene.remove(model.group);model.group.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});
    if(this.cache.size>300)this.cache.clear();this.cache.set(key,url);return url;
  }
}
