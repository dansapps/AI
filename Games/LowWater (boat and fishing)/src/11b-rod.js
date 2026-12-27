// Rods, reels and the line between them. The blank is one continuous skin over a chain of elastic joints:
// each joint carries the moment of the line's pull and of its own inertia, so it loads, whips and recovers like a real one.
const rodLooks=[
 {L:1.9,r0:.0050,r1:.0009,k:2.1,tip:2.5,base:'#46552f',weave:.1,wrap:'#c59b3a',trim:'#f4e6b8',grip:0,name:'CREEK',sub:"6'2\"  ULTRALIGHT"},
 {L:2.08,r0:.0058,r1:.0010,k:2.9,tip:2.4,base:'#23292c',weave:.24,wrap:'#b5612a',trim:'#ecc48c',grip:0,name:'PINE',sub:"6'10\"  MEDIUM"},
 {L:2.45,r0:.0050,r1:.0008,k:2.7,tip:2.1,base:'#9a6527',weave:0,wrap:'#1d5a4b',trim:'#e6c869',grip:0,name:'DRIFT',sub:"8'0\"  SIX WEIGHT"},
 {L:2.02,r0:.0068,r1:.0012,k:3.8,tip:2.5,base:'#651a1c',weave:.16,wrap:'#14171a',trim:'#cfd4d6',grip:1,name:'CANYON',sub:"6'8\"  HEAVY"},
 {L:1.95,r0:.0078,r1:.0014,k:4.6,tip:2.3,base:'#e3e6e0',weave:0,wrap:'#12406f',trim:'#d9ab4c',grip:1,name:'BREAKER',sub:"6'5\"  50 LB CLASS"},
 {L:1.92,r0:.0084,r1:.0015,k:5.2,tip:2.3,base:'#141517',weave:.3,wrap:'#e04e18',trim:'#ffb56e',grip:1,name:'CALDERA',sub:"6'4\"  80 LB CLASS"},
 {L:2.06,r0:.0116,r1:.0023,k:6.8,tip:2.2,base:'#0c1f26',weave:.26,wrap:'#0fa39a',trim:'#f3d58a',grip:1,name:'TITAN',sub:"6'9\"  200 LB CLASS"},
 {L:2.1,r0:.0124,r1:.0025,k:7.6,tip:2.2,base:'#1b1030',weave:.24,wrap:'#6a4fd0',trim:'#cfe9ff',grip:1,name:'LEVIATHAN',sub:"6'11\"  400 LB CLASS"},
 {L:2.14,r0:.0131,r1:.0026,k:8.3,tip:2.15,base:'#dfe5e8',weave:.1,wrap:'#16324a',trim:'#58c7e8',grip:1,name:'MAELSTROM',sub:"7'0\"  600 LB CLASS"},
 {L:2.18,r0:.014,r1:.0028,k:9.2,tip:2.1,base:'#0b0a0a',weave:.34,wrap:'#b3860f',trim:'#ff5a1c',grip:1,name:'RAGNAROK',sub:"7'2\"  1000 LB CLASS"}];
const NODES=72,RIB=14,shiny=[];
let studio;
// Soft boxes and a horizon, only for reflections on tackle.
function studioLight(){
 if(studio)return studio;
 const s=new T.Scene(),pm=new T.PMREMGenerator(renderer),panelOf=(c,k,x,y,z,w,h)=>{const o=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:col(c).multiplyScalar(k),side:T.DoubleSide}));o.position.set(x,y,z);o.lookAt(0,0,0);s.add(o)};
 const sky=new T.Mesh(new T.SphereGeometry(20,32,24),new T.ShaderMaterial({side:T.BackSide,vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 v;void main(){float y=normalize(v).y;vec3 c=mix(vec3(.09,.1,.1),vec3(.62,.6,.56),smoothstep(-.22,.02,y));gl_FragColor=vec4(mix(c,vec3(.3,.42,.55),smoothstep(.02,.7,y)),1.);}'}));s.add(sky);
 panelOf(0xfff2dd,7,-6,9,-3,3,9);panelOf(0xe4f1ff,4,9,6,2,2,10);panelOf(0xffffff,3,0,3,-12,16,.7);
 studio=pm.fromScene(s,.015).texture;studio.keep=true;pm.dispose();return studio
}
// A tackle finish: reflections follow the daylight.
function finish(color,rough,metal,k=1,props={}){
 const m=new (props.clearcoat?T.MeshPhysicalMaterial:T.MeshStandardMaterial)({color,roughness:rough,metalness:metal,envMap:studioLight(),...props});m.userData.shine=k;shiny.push(m);return m
}
// A turned part: profile is [radius, z] from back to front.
function turned(p,m,prof,n=36){const o=mesh(p,new T.LatheGeometry(prof.map(a=>new T.Vector2(a[0],a[1])),n),m);o.rotation.x=PI/2;return o}
function threadBand(c,w,y,h,wrap,trim){
 c.fillStyle=wrap;c.fillRect(0,y,w,h);
 for(let i=0;i<h;i+=2){c.fillStyle=i%4?'rgba(255,255,255,.1)':'rgba(0,0,0,.2)';c.fillRect(0,y+i,w,1)}
 c.fillStyle=trim;for(const q of [0,5,h-7,h-2])c.fillRect(0,y+q,w,2)
}
function blankMap(k,guides){
 return mapTexture(256,4096,(c,w,h)=>{
  const at=s=>h*(1-s),mm=h/k.L/1000;
  c.fillStyle=k.base;c.fillRect(0,0,w,h);
  if(k.weave)for(let y=0;y<h;y+=8)for(let x=0;x<w;x+=16){const t=(x/16+y/8)%4;c.fillStyle=t<2?`rgba(255,255,255,${k.weave*.32})`:`rgba(0,0,0,${k.weave})`;c.fillRect(x,y,16,8)}
  else for(let i=0;i<900;i++){c.fillStyle=k.grip?'rgba(40,60,70,.03)':`rgba(${rand()<.5?'60,30,8':'255,214,140'},.13)`;c.fillRect(rand()*w,rand()*h,1.5,60+rand()*420)}
  if(k.name==='DRIFT')for(let s=.12;s<1;s+=.12){c.fillStyle='rgba(60,32,10,.55)';c.fillRect(0,at(s),w,5)}
  const fade=c.createLinearGradient(0,at(.34),0,at(0));fade.addColorStop(0,'rgba(0,0,0,0)');fade.addColorStop(1,'rgba(0,0,0,.42)');if(!['BREAKER','MAELSTROM'].includes(k.name)){c.fillStyle=fade;c.fillRect(0,at(.34),w,h*.34)}
  threadBand(c,w,at(.012)-34*mm,34*mm,k.wrap,k.trim);
  for(const s of guides)threadBand(c,w,at(s)-(s<.5?17:10)*mm,(s<.5?34:20)*mm,k.wrap,k.trim);
  // Lettering runs along the blank and is repeated so one side always faces up.
  for(const u of [.2,.7]){
   c.save();c.translate(u*w,at(.045));c.rotate(-PI/2);c.fillStyle=k.trim;c.textBaseline='middle';
   c.font='700 46px barlow-condensed,sans-serif';c.fillText(k.name,0,0);const q=c.measureText(k.name).width;
   c.font='600 24px barlow-condensed,sans-serif';c.fillText(k.sub,q+22,3);c.fillRect(q+10,-16,2,34);c.restore()
  }
 })
}
function corkMap(){
 return mapTexture(256,512,(c,w,h)=>{
  c.fillStyle='#c39a68';c.fillRect(0,0,w,h);
  for(let i=0;i<2600;i++){const k=rand();c.fillStyle=k<.4?'rgba(110,72,40,.28)':k<.86?'rgba(232,200,154,.3)':'rgba(66,40,22,.6)';c.beginPath();c.ellipse(rand()*w,rand()*h,.6+rand()*(k<.86?4.5:3.4),.4+rand()*1.3,rand()*.5-.25,0,TAU);c.fill()}
  for(let y=0;y<h;y+=51){c.fillStyle='rgba(84,54,30,.5)';c.fillRect(0,y,w,1.6);c.fillStyle='rgba(240,214,170,.22)';c.fillRect(0,y+2,w,3)}
 })
}
const metals=()=>({steel:finish(0xc9d0d3,.16,1),gun:finish(0x3a4348,.3,.9),black:finish(0x14181a,.32,.35,.9),gold:finish(0xd8a748,.22,1),rubber:finish(0x16191b,.78,0,.4),line:std(0xcfe0b6,.55),red:finish(0x8f2320,.28,.7),screen:null});
// ---- Reels. The crank turns about x, everything that lays line turns about z (fixed spool) or x (revolving drum).
function reelModel(id,parent){
 const g=group(parent),M=metals(),crank=group(null),spin=group(null),out={g,crank,spin,id,below:id===0,grip:[11,9.4,12.6,13][id]};
 if(id===0){
  // Fixed spool, hung beneath the seat.
  limbTube(g,M.black,[[0,-.0125,-.03],[0,-.0135,-.058],[0,-.0125,-.09]],[.0034,.0062,.0034],12,14).scale.x=1.7;
  limbTube(g,M.gun,[[0,-.013,-.058],[0,-.03,-.054],[0,-.052,-.044]],[.0062,.0052,.0085],14,16);
  limbTube(g,M.gun,[[0,-.074,.004],[0,-.071,-.016],[0,-.071,-.036],[0,-.073,-.052]],[.011,.0205,.0225,.02],26,26).scale.x=.86;
  for(const s of [-1,1]){const d=turned(g,s<0?M.gold:M.gun,[[.0001,.0034],[.009,.0032],[.0148,.0016],[.0158,-.002]],30);d.position.set(s*.0158,-.071,-.026);d.rotation.set(0,s*PI/2,0);d.rotateX(PI/2)}
  spin.position.set(0,-.073,-.056);
  turned(spin,M.black,[[.0001,.004],[.019,.004],[.0232,-.001],[.0248,-.012],[.0246,-.02],[.0235,-.0205]]);
  turned(spin,M.gold,[[.0236,-.0012],[.0243,-.002],[.0243,-.0038],[.0238,-.0046]]);
  for(const s of [-1,1]){limbTube(spin,M.black,[[s*.0235,0,-.004],[s*.0285,0,-.018],[s*.0288,0,-.034],[s*.0262,0,-.043]],[.0052,.0046,.004,.0034],10,16);const c=cyl(spin,M.steel,s*.0302,0,-.036,.0036,.0024);c.rotation.z=PI/2}
  pipe(spin,M.steel,[[-.0285,0,-.04],[-.0305,.012,-.049],[-.021,.026,-.057],[0,.032,-.059],[.021,.026,-.057],[.0305,.012,-.049],[.0285,0,-.04]],.00115,false,46);
  const roll=cyl(spin,M.gold,-.0275,.0035,-.0435,.0031,.0056);roll.rotation.z=.5;
  const drum=out.drum=group(g,0,-.073,-.056);
  turned(drum,M.gun,[[.022,-.017],[.0226,-.018],[.0226,-.024],[.0182,-.0246]]);turned(drum,M.line,[[.0182,-.0246],[.0199,-.026],[.0201,-.034],[.0194,-.0388]]);
  turned(drum,M.gold,[[.0192,-.0388],[.0214,-.0396],[.0217,-.0408],[.0208,-.0418],[.0165,-.0422]]);
  turned(drum,M.black,[[.0165,-.0422],[.0135,-.043],[.0132,-.0475],[.0118,-.0492],[.0001,-.0494]]);for(let i=0;i<14;i++){const a=i/14*TAU;ball(drum,M.black,cos(a)*.0131,sin(a)*.0131,-.0455,.0013,.0013,.0026)}
  ball(drum,M.gold,0,0,-.0492,.0042,.0042,.0009);batch(drum);
  crank.position.set(-.0172,-.071,-.026);
  cyl(crank,M.steel,-.006,0,0,.0036,.014).rotation.z=PI/2;ball(crank,M.gun,-.0135,0,0,.0062);
  limbTube(crank,M.gun,[[-.0135,0,0],[-.0165,-.018,0],[-.0215,-.0345,0],[-.0225,-.043,0]],[.0052,.0036,.0036,.0046],12,20).scale.z=1.35;
  cyl(crank,M.steel,-.0285,-.043,0,.0021,.012).rotation.z=PI/2;const kn=turned(crank,M.rubber,[[.0001,.0125],[.0068,.0122],[.0104,.0082],[.0112,.001],[.0098,-.007],[.006,-.0115],[.0001,-.0118]],26);kn.position.set(-.0435,-.043,0);kn.rotation.set(0,PI/2,0);kn.rotateX(PI/2);
  const cap=turned(crank,M.gold,[[.0001,.001],[.0052,.0008],[.0062,-.0008]],22);cap.position.set(-.0562,-.043,0);cap.rotation.set(0,-PI/2,0);cap.rotateX(PI/2);
  out.knob=vec(-.0435,-.043,0);out.exit=vec(-.02,-.053,-.1)
 }else{
  // Revolving drum, mounted on top.
  const big=id===1?0:id===2?1:1.25,R=[0,.0185,.0275,.031][id],W=[0,.026,.043,.05][id],y=.0125+R+(id===1?.004:.006),z=-.074,x0=.001;
  limbTube(g,M.black,[[0,.0125,z+.034],[0,.0135,z],[0,.0125,z-.034]],[.0034,.0062,.0034],12,14).scale.x=1.8;
  const side=(s,m,trim)=>{const d=turned(g,m,[[.0001,.0105],[R*.42,.0102],[R*.5,.0082],[R*.86,.0068],[R*1.04,.003],[R*1.06,-.0015],[R*.98,-.003]],44);d.position.set(x0+s*W/2,y,z);d.rotation.set(0,s*PI/2,0);d.rotateX(PI/2);hoop(g,trim,x0+s*(W/2+.0022),y,z,R*1.05,.0011).rotation.y=PI/2;if(id===1)d.scale.set(1,1,1.22)};
  side(-1,id===3?M.gun:M.black,M.gold);side(1,id===2?M.gold:M.black,id===2?M.black:M.gold);
  if(id===1){limbTube(g,M.black,[[-W/2,y-.004,z+.018],[0,y-.001,z+.0215],[W/2,y-.004,z+.018]],[.0062,.0072,.0062],14,14);limbTube(g,M.black,[[-W/2,y-.007,z-.021],[0,y-.006,z-.024],[W/2,y-.007,z-.021]],[.0052,.0056,.0052],14,14);box(g,M.red,x0,y+.0062,z+.0175,W*.7,.0018,.008)}
  else for(const a of [.5,1.35,2.2,3.5,5.6])rod(g,a===1.35||a===2.2?M.gold:M.gun,[x0-W/2,y+sin(a)*R*.97,z+cos(a)*R*.97],[x0+W/2,y+sin(a)*R*.97,z+cos(a)*R*.97],.0021,.0021,12);
  const drum=out.drum=group(g,x0,y,z);
  {const t=turned(drum,M.gold,[[R*.9,W/2-.0012],[R*.9,W/2-.0028],[R*.4,W/2-.004],[R*.4,-W/2+.004],[R*.9,-W/2+.0028],[R*.9,-W/2+.0012]],34);t.rotation.set(0,PI/2,0);t.rotateX(PI/2);const l=turned(drum,M.line,[[R*.4,W/2-.004],[R*.7,W/2-.0045],[R*.74,0],[R*.7,-W/2+.0045],[R*.4,-W/2+.004]],34);l.rotation.set(0,PI/2,0);l.rotateX(PI/2);
  for(let i=0;i<7;i++){const a=i/7*TAU;for(const s of [-1,1])cyl(drum,M.black,s*(W/2-.0014),cos(a)*R*.8,sin(a)*R*.8,.0016,.0012).rotation.z=PI/2}}batch(drum);
  // Level wind: the eye travels as the drum turns.
  rod(g,M.steel,[x0-W/2,y-.004,z-R*1.12],[x0+W/2,y-.004,z-R*1.12],.0013,.0013,10);const eye=out.eye=group(g,x0,y,z-R*1.12);hoop(eye,M.steel,0,.0012,0,.0034,.0011);box(eye,M.gun,0,-.0045,0,.0052,.005,.004);batch(eye);
  crank.position.set(x0-W/2-.0095,y,z);cyl(crank,M.steel,-.003,0,0,.0042,.012).rotation.z=PI/2;
  for(let i=0;i<5;i++){const a=i/5*TAU+.3;limbTube(crank,M.gold,[[-.003,0,0],[-.0036,cos(a)*.0085,sin(a)*.0085],[-.0036,cos(a)*.016,sin(a)*.016]],[.0026,.002,.0027],8,10)}
  const A=[0,.034,.047,.05][id];limbTube(crank,M.gun,[[-.0095,A*.55,0],[-.0085,0,0],[-.0095,-A*.6,0],[-.0125,-A,0]],[.0034,.0048,.0036,.0044],12,22).scale.z=1.5;
  const knob=(q,k)=>{const kn=turned(crank,id===2?M.gold:M.rubber,[[.0001,.0125*k],[.007*k,.012*k],[.0108*k,.007*k],[.0114*k,0],[.0104*k,-.0065*k],[.0062*k,-.011*k],[.0001,-.0114*k]],26);kn.position.set(-.0145-.0125*k,q,0);kn.rotation.set(0,PI/2,0);kn.rotateX(PI/2)};knob(-A,[0,.82,1.12,1.15][id]);if(id===1)knob(A*.62,.82);
  if(id===3){
   // Motor pod and a small working display.
   limbTube(g,M.gun,[[x0+W/2+.006,y-.003,z+.02],[x0+W/2+.012,y-.002,z],[x0+W/2+.006,y-.003,z-.03]],[.011,.0155,.011],20,18);box(g,M.black,x0,y+R*.95,z+R*.42,W*.94,.009,.03).rotation.x=.42;
   const cv=mapTexture(256,128,c=>out.ctx=c);out.tex=cv;cv.anisotropy=2;const s=mesh(g,new T.PlaneGeometry(W*.8,.021),new T.MeshBasicMaterial({map:cv}),x0,y+R*.95+.0048,z+R*.42+.0019);s.rotation.x=-PI/2+.42;s.userData.own=true;out.face=s
  }
  out.knob=vec(-.0145-.0125*[0,.82,1.12,1.15][id],-A,0);out.exit=vec(x0,y-.002,z-R*1.12);out.R=R;out.W=W;out.x0=x0
 }
 // Fixed parts, crank and rotor each become one draw per finish.
 const loose=[out.drum,out.eye,out.face].filter(Boolean);for(const o of loose)o.removeFromParent();batch(g);for(const o of loose)g.add(o);
 batch(crank);g.add(crank);batch(spin);g.add(spin);return out
}
function guideModel(parent,R,stand,sign,look,gold){
 const g=group(parent),frame=gold?look.gold:look.steel,y=sign*(stand+R),dip=sign*look.at;
 hoop(g,look.ceramic,0,y,0,R,.00105+R*.045);hoop(g,frame,0,y,0,R+.0013+R*.05,.0008+R*.03);
 const top=[0,y-sign*(R+.0014),0],w=R*.55+.0012;
 for(const s of [-1,1])pipe(g,frame,[[s*w,y-sign*R*.72,0],[s*w*.6,sign*stand*.45+dip,-stand*.5-.003],[0,dip*1.04,-stand*.78-.007],[0,dip*.98,-stand*.78-.014]],.00082,false,18);
 pipe(g,frame,[top,[0,sign*stand*.4+dip,stand*.36+.002],[0,dip*1.04,stand*.6+.006],[0,dip*.98,stand*.6+.012]],.00082,false,16);
 batch(g);return g
}
function makeRig(){
 const p=group(camera),line=new T.Mesh(ribbonGeometry(85),new T.MeshBasicMaterial({color:0xe9f0dd,transparent:true,opacity:.85,side:T.DoubleSide}));line.frustumCulled=false;scene.add(line);
 const float=group();cyl(float,ivory,0,-.012,0,.021,.034,.027,20);cyl(float,orange,0,.02,0,.027,.03,.011,20);cyl(float,rubber,0,.05,0,.0035,.034);ball(float,litGlass,0,.07,0,.0062);batch(float);float.scale.setScalar(1.5);
 const n=29,A=Array.from({length:n},()=>vec());
 const arms=group(p),right=makeHand(arms,1),left=makeHand(arms,-1);
 rodKit={p,arms,right,left,grab:0,heft:0,lure:null,lureId:-1,rodId:-1,reelId:-1,float,line,A,B:A.map(()=>vec()),F:A.map(()=>vec()),reset:true,lift:0,tip:vec(),pose:vec(.15,.11,-.06),rate:vec(),sway:vec(),seen:null,turn:0,wind:0,
  hang:vec(),hangV:vec(),hung:false,rest:vec(),restV:vec(),push:vec(),known:false,P:new Float64Array((NODES+1)*3),D:new Float64Array((NODES+1)*3),K:new Float64Array(NODES*3),V:new Float64Array(NODES*3),W:new Float64Array(NODES*3),EI:new Float64Array(NODES),R:Array.from({length:12},()=>vec())}
}
// Build whatever rod and reel are equipped.
function fitRod(){
 const k=rodKit;if(k.rodId===game.rod&&k.reelId===game.reel)return;
 const p=k.p;for(const o of [...p.children])if(o!==k.arms)dispose(o);shiny.length=0;k.rodId=game.rod;k.reelId=game.reel;
 const look=k.look=rodLooks[game.rod],M=metals(),top=game.reel?1:-1,wrap=finish(look.wrap,.2,.1,1,{clearcoat:1,clearcoatRoughness:.05}),body=group(p);
 const grip=look.grip?finish(0x1b1e20,.88,0,.35,{bumpMap:noiseMap,bumpScale:.35}):finish(0xffffff,.84,0,.35,{map:corkMap(),bumpMap:noiseMap,bumpScale:.3}),seat=finish(look.grip?0x1c2124:0x2a2320,.26,.25,1,{clearcoat:.8,clearcoatRoughness:.12});
 // Handle, butt to foregrip.
 turned(body,M.rubber,[[.0001,.272],[.0105,.271],[.0138,.266],[.0142,.254],[.0136,.248]],30);turned(body,look.grip?M.steel:M.gold,[[.0136,.248],[.0141,.2465],[.0136,.245]],30);
 turned(body,grip,look.grip?[[.0132,.245],[.0142,.232],[.0137,.2],[.0141,.15],[.0132,.1],[.0124,.058],[.0121,.052]]:[[.0128,.245],[.0143,.236],[.0138,.21],[.0118,.17],[.0114,.13],[.0126,.085],[.0129,.062],[.0122,.052]],32);
 turned(body,look.grip?M.steel:M.gold,[[.0122,.052],[.0131,.0505],[.0131,.047],[.0122,.0455]],30);
 turned(body,seat,[[.0119,.0455],[.0121,.03],[.0116,.0],[.0118,-.024],[.0124,-.034]],30);
 // Hood, screw thread and knurled ring that lock the reel foot.
 turned(body,M.gun,[[.0124,-.028],[.0146,-.031],[.0148,-.042],[.0126,-.0445],[.0116,-.046]],30);for(let i=0;i<7;i++)turned(body,M.gun,[[.0108,-.082-i*.0024],[.0119,-.0832-i*.0024],[.0108,-.0844-i*.0024]],24);
 turned(body,M.gun,[[.0112,-.046],[.0112,-.112]],24);turned(body,look.grip?M.steel:M.gold,[[.0118,-.098],[.0143,-.0995],[.0146,-.11],[.0122,-.1118]],30);for(let i=0;i<18;i++){const a=i/18*TAU;box(body,M.gun,cos(a)*.0145,sin(a)*.0145,-.1047,.0011,.0011,.0085).rotation.z=a}
 turned(body,grip,look.grip?[[.0118,-.112],[.0134,-.117],[.0131,-.142],[.0104,-.161],[.0092,-.164]]:[[.0116,-.112],[.0129,-.119],[.0119,-.143],[.0098,-.161],[.009,-.164]],32);
 turned(body,look.grip?M.steel:M.gold,[[.0092,-.164],[.0096,-.1652],[.0088,-.169],[look.r0*1.12,-.176]],28);
 pipe(body,M.steel,[[0,look.r0,-.182],[0,look.r0+.0052,-.185],[0,look.r0+.0052,-.194],[0,look.r0,-.197]],.0007,false,14);
 if(top>0)limbTube(body,seat,[[0,-.011,-.034],[0,-.019,-.041],[0,-.0265,-.0355],[0,-.029,-.028]],[.0042,.0044,.0036,.0024],12,14);
 batch(body);
 // The blank.
 const spots=game.reel?[.235,.375,.5,.61,.705,.79,.865,.935]:[.265,.42,.55,.66,.755,.84,.915],gm=new T.BufferGeometry(),U=[],I=[];
 for(let i=0;i<=NODES;i++)for(let j=0;j<=RIB;j++){U.push(j/RIB,i/NODES);if(i<NODES&&j<RIB){const q=i*(RIB+1)+j;I.push(q,q+RIB+1,q+1,q+1,q+RIB+1,q+RIB+2)}}
 for(const n of ['position','normal'])gm.setAttribute(n,new T.BufferAttribute(new Float32Array((NODES+1)*(RIB+1)*3),3).setUsage(T.DynamicDrawUsage));gm.setAttribute('uv',new T.Float32BufferAttribute(U,2));gm.setIndex(I);
 k.blank=mesh(p,gm,finish(0xffffff,.5,0,.5,{map:blankMap(look,spots),clearcoat:.75,clearcoatRoughness:.1}));k.blank.frustumCulled=false;
 k.guides=spots.map((s,i)=>{
  const t=i/(spots.length-1),R=game.reel?lerp(.0072,.0027,pow(t,.6)):lerp(.0128,.0027,pow(t,.55)),stand=game.reel?lerp(.0068,.0034,t):lerp(.0165,.0034,pow(t,.55)),r=lerp(look.r0,look.r1,pow(s,.82));
  return {s,off:top*(stand+R),g:guideModel(p,R,stand,top,{at:r,steel:M.steel,gold:M.gold,ceramic:M.black},game.rod===2||game.rod>3)}
 });
 k.crown=group(p);hoop(k.crown,M.black,0,0,-.006,.0024,.0008);hoop(k.crown,M.steel,0,0,-.006,.0033,.0006);rod(k.crown,M.steel,[0,0,.012],[0,0,-.0025],look.r1+.0011,look.r1+.0007,12);batch(k.crown);
 k.reel=reelModel(game.reel,p);k.top=top;
 k.thread=new T.Mesh(ribbonGeometry(12),new T.MeshBasicMaterial({color:0xe9f0dd,transparent:true,opacity:.75,side:T.DoubleSide}));k.thread.frustumCulled=false;p.add(k.thread);
 gripRod(k);
 p.traverse(o=>{o.castShadow=o.receiveShadow=false});
 for(let i=0;i<NODES;i++){const s=i/NODES;k.EI[i]=look.k*1.7*max(.02,pow(1-.93*s,look.tip))}
 k.K.fill(0);k.V.fill(0);bendRod(0,vec(),vec(),.3)
}
// One step of the elastic chain. pull acts at the tip and load on every joint, both in the rod's own frame.
function bendRod(h,pull,load,zeta){
 const k=rodKit,{P,D,K,V,W,EI,look}=k,ds=look.L/NODES;
 let fx=pull.x,fy=pull.y,fz=pull.z,mx=0,my=0,mz=0;
 if(h){
  for(let i=NODES-1;i>=0;i--){
   const a=i*3,rx=P[a+3]-P[a],ry=P[a+4]-P[a+1],rz=P[a+5]-P[a+2],s=i/NODES,m=(1-.8*s)*s;
   mx+=ry*fz-rz*fy;my+=rz*fx-rx*fz;mz+=rx*fy-ry*fx;W[a]=mx/EI[i];W[a+1]=my/EI[i];W[a+2]=mz/EI[i];
   fx+=load.x*m;fy+=load.y*m;fz+=load.z*m
  }
  for(let i=0;i<NODES;i++){const w=13+30*i/NODES,w2=w*w*h,q=2*zeta*w*h;for(let j=0;j<3;j++){const a=i*3+j;V[a]+=(clamp(W[a],-5,5)-K[a])*w2-V[a]*q;K[a]=clamp(K[a]+V[a]*h,-5,5)}}
 }
 P[0]=P[1]=0;P[2]=-.172;D[0]=D[1]=0;D[2]=-1;
 for(let i=0;i<NODES;i++){
  const a=i*3,x=D[a],y=D[a+1],z=D[a+2],kx=K[a]*ds,ky=K[a+1]*ds,kz=K[a+2]*ds;
  let nx=x+ky*z-kz*y,ny=y+kz*x-kx*z,nz=z+kx*y-ky*x;const l=1/sqrt(nx*nx+ny*ny+nz*nz);nx*=l;ny*=l;nz*=l;
  D[a+3]=nx;D[a+4]=ny;D[a+5]=nz;P[a+3]=P[a]+nx*ds;P[a+4]=P[a+1]+ny*ds;P[a+5]=P[a+2]+nz*ds
 }
}
const _r=vec(),_u=vec(),_t=vec(),_w=vec();
function skinRod(px){
 const k=rodKit,{P,D,look}=k,pos=k.blank.geometry.attributes.position,nor=k.blank.geometry.attributes.normal;let v=0,g=0;
 _r.set(1,0,0);_u.set(0,1,0);const eye=k.eye;
 for(let i=0;i<=NODES;i++){
  const a=i*3,s=i/NODES;_t.set(D[a],D[a+1],D[a+2]);
  // Carry the frame along without letting it twist.
  _r.addScaledVector(_t,-_r.dot(_t)).normalize();_u.crossVectors(_r,_t).normalize();
  const x=P[a],y=P[a+1],z=P[a+2],r=max(lerp(look.r0,look.r1,pow(s,.82)),.8*px*hypot(x-eye.x,y-eye.y,z-eye.z));
  for(let j=0;j<=RIB;j++){const q=j/RIB*TAU,c=cos(q),d=sin(q),nx=_r.x*c+_u.x*d,ny=_r.y*c+_u.y*d,nz=_r.z*c+_u.z*d;pos.setXYZ(v,x+nx*r,y+ny*r,z+nz*r);nor.setXYZ(v++,nx,ny,nz)}
  while(g<k.guides.length&&k.guides[g].s<=s+.5/NODES){const e=k.guides[g++];e.g.position.set(x,y,z);e.g.quaternion.setFromRotationMatrix(_m.makeBasis(_r,_u,_w.copy(_t).negate()));k.R[g].copy(_u).multiplyScalar(e.off).add(e.g.position)}
  if(i===NODES){k.crown.position.set(x,y,z);k.crown.quaternion.setFromRotationMatrix(_m.makeBasis(_r,_u,_w.copy(_t).negate()));k.R[g+1].set(x,y,z).addScaledVector(_t,.006)}
 }
 k.points=g+2;pos.needsUpdate=nor.needsUpdate=true
}
function ribbonGeometry(M){const g=new T.BufferGeometry(),idx=[];g.setAttribute('position',new T.BufferAttribute(new Float32Array(M*6),3).setUsage(T.DynamicDrawUsage));for(let i=0;i<M-1;i++){const k=i*2;idx.push(k,k+1,k+2,k+1,k+3,k+2)}g.setIndex(idx);return g}
// Eye-facing strip a pixel or so wide at any distance. fine splits each span along a smooth curve.
function ribbon(o,pts,n,eye,px,fine=1,wide=1){
 const pos=o.geometry.attributes.position,M=(n-1)*fine+1;let v=0;
 for(let i=0;i<M;i++){
  const s=min(n-2,floor(i/fine)),t=i/fine-s,b=pts[s],d=pts[s+1];let x,y,z;
  if(fine>1){const a=pts[max(0,s-1)],e=pts[min(n-1,s+2)],t2=t*t,t3=t2*t,cr=(q,r,u,w)=>.5*(2*r+(u-q)*t+(2*q-5*r+4*u-w)*t2+(3*r-q-3*u+w)*t3);x=cr(a.x,b.x,d.x,e.x);y=cr(a.y,b.y,d.y,e.y);z=cr(a.z,b.z,d.z,e.z)}
  else{x=lerp(b.x,d.x,t);y=lerp(b.y,d.y,t);z=lerp(b.z,d.z,t)}
  _d.subVectors(d,b);_side.set(x,y,z).sub(eye);const w=max(.00022,px*_side.length()*.62*wide);_side.cross(_d).normalize().multiplyScalar(w);
  pos.setXYZ(v++,x+_side.x,y+_side.y,z+_side.z);pos.setXYZ(v++,x-_side.x,y-_side.y,z-_side.z)
 }
 o.geometry.setDrawRange(0,(M-1)*6);pos.needsUpdate=true
}
const _eye=vec(),_load=vec(),_pull=vec(),_goal=vec();
function poseRig(dt){
 const k=rodKit,{p,line,A,B,F}=k,c=fishery,g=c.stage,ph=act(),hurl=throwing(),out=!['idle','aiming','resolved'].includes(ph)&&!hurl;
 fitRod();fitLure();poseLure(dt);poseCatch(dt);
 // Shown once behind the loading card as well, so that nothing is left to prepare when it is first picked up.
 p.visible=!!curtain||tool===1&&!under&&!showcase&&!helm()&&!photo&&!manning();
 const dangle=p.visible&&(ph==='idle'||ph==='aiming'||hurl);line.visible=(out||dangle)&&!netting();
 if(!p.visible&&!out){k.known=k.hung=false;k.seen=null;return}
 const step=min(dt,.05),fighting=ph==='fighting',winding=reeling()&&(ph==='soaking'||fighting),day=.05+.95*ambient;
 for(const m of shiny)m.envMapIntensity=m.userData.shine*day*.9;
 // Near its limit the line warms in colour and shivers.
 {const hot=ph==='fighting'||c.snag?smoothstep(feel.stress,.68,1.04):0,q=(.16+.84*ambient)*(1+.3*hot*sin(now*71));for(const o of [line,k.thread])o.material.color.setRGB(lerp(.82,1.1,hot),lerp(.87,.5,hot),lerp(.72,.3,hot)).multiplyScalar(q)}
 // Where the angler wants the rod. The arm follows with weight, and lags behind a quick turn of the head.
 if(!k.seen)k.seen={look,pitch};
 if(step>0){const e=1-exp(-step*14);k.sway.x+=(clamp(wrap(look-k.seen.look)/step,-7,7)-k.sway.x)*e;k.sway.y+=(clamp((pitch-k.seen.pitch)/step,-6,6)-k.sway.y)*e;k.seen.look=look;k.seen.pitch=pitch}
 const jig=winding?sin(k.turn):0,good=ph==='lift'&&g.way!=='flop';let w=9,z=.85;
 // Drawn back over the right shoulder by as much as the meter shows, then brought through hard, tip down at the water, and up again.
 const back=ph==='aiming'?smoothstep(c.power,0,1.05):0;let lean=back;
 if(ph==='aiming'){_goal.set(.5+1.62*back,.1+.3*back,-.05-.26*back);w=10}
 else if(hurl){_goal.set(.28,.02,0);w=15+3*c.power;z=.72;lean=-.55}
 else if(ph==='airborne'){const s=smoothstep(c.flight,.1,.75);_goal.set(lerp(.06,.27,s),.04,-.03);w=lerp(17,9,s);z=.7;lean=-.55*(1-s)}
 // Waiting on a bite the rod is held low and still; the hookset sweeps it up and back.
 else if(ph==='biting'){if(c.state==='hookset'){_goal.set(.35+.95*(c.hook?.drive||0),.02,-.1);w=24;z=.7}else{_goal.set(c.bite?.stage==='commit'?.1:.26,.09,-.05);w=12}}
 // Pressure on the rod button lifts it, a run pulls it down again, and it leans against the way the fish is going.
 else if(fighting){const eased=c.jump>0&&!angling.input.rod&&!angling.input.reel;_goal.set(eased?.22:.56+.46*c.rod_lift+.012*jig-.16*min(1,feel.payout*.4)-.1*min(1,c.line_tension),.02+clamp(sin(c.fight_time*.7)*.09-wrap(angle(player.pos,c.pos)-look)*.42,-.42,.42)-.22*c.side*c.turning,-.1-.16*c.side*c.turning);w=eased?17:angling.input.rod?11:8}
 else if(ph==='brace'){_goal.set(.6-.3*g.meter+.008*sin(now*41)*g.meter,.07,-.04);w=11}
 else if(ph==='lift'){const e=g.way==='breach'?smoothstep(g.t,.35,.6):1;_goal.set(good?lerp(.52,g.t<.6||g.way!=='swing'?1.2:.95,e):.6-.4*min(1,g.t),.12,-.1);w=good?19:13;z=.62}
 // Working a lure: a lift raises the tip high, a twitch snaps it down and back.
 else{_goal.set((out?.28+.72*c.rod_lift-(c.twitch>0?.3:0):.35)+.01*jig,.1,-.05);if(c.twitch>0||c.rod_lift>.02)w=c.twitch>0?26:12}
 _goal.x-=clamp(k.sway.y*.035,-.16,.16);_goal.y+=clamp(k.sway.x*.045,-.24,.24);_goal.z+=clamp(k.sway.x*.02,-.1,.1);
 k.lean=k.lean||0;k.leanV=k.leanV||0;{const f=ph==='aiming'?9:hurl?21:8;for(let h=step;h>1e-6;h-=1/240){const q=min(h,1/240);k.leanV+=((lean-k.lean)*f*f-1.7*f*k.leanV)*q;k.lean+=k.leanV*q}}
 for(let h=step;h>1e-6;h-=1/240){const q=min(h,1/240);for(const a of ['x','y','z']){k.rate[a]+=((_goal[a]-k.pose[a])*w*w-2*z*w*k.rate[a])*q;k.pose[a]+=k.rate[a]*q}}
 // These springs carry over from frame to frame, so one bad number would hide the rod and both hands for good. Start again instead.
 if(!Number.isFinite(k.pose.x+k.pose.y+k.pose.z+k.rate.x+k.rate.y+k.rate.z+k.lean+k.leanV)){k.pose.set(.35,.1,-.05);k.rate.set(0,0,0);k.lean=k.leanV=0;k.sway.x=k.sway.y=0;k.seen=null;k.known=k.hung=false}
 const up=clamp(k.pose.x,-.4,1.4),stride=player.state==='drive'?0:min(1,player.v.length()/3);
 p.position.set(.158-.02*up+.004*sin(moveClock*TAU/3.54)*stride,-.176-.05*max(0,up)+.004*sin(now*1.96)+.008*sin(moveClock*TAU/1.77)*stride,-.47+.05*max(0,up-.5));
 // The hands go up beside the ear for the backcast and out in front for the throw.
 {const b=max(0,k.lean),f=max(0,-k.lean);p.position.x+=.075*b-.03*f;p.position.y+=.235*b+.05*f;p.position.z+=.115*b-.15*f}
 // While the camera zooms in on a jump the rod and the hands stay where they are in the picture, only a little closer in.
 {const z=min(1,Math.tan(camera.fov*PI/360)/Math.tan(52*PI/360));p.position.x*=z;p.position.y*=z}
 p.rotation.set(k.pose.x,k.pose.y,k.pose.z,'YXZ');
 camera.updateMatrixWorld();p.updateWorldMatrix(false,false);_m.copy(p.matrixWorld).invert();k.eye=_eye.copy(camera.position).applyMatrix4(_m);
 // Acceleration of an imaginary rigid tip stands in for the inertia of the blank.
 const L=k.look.L;_t.set(0,0,-L-.17);p.localToWorld(_t);
 if(!k.known||_t.distanceTo(k.rest)>2.5){k.rest.copy(_t);k.restV.set(0,0,0);k.push.set(0,0,0);k.known=true}
 else if(step>.001){_w.subVectors(_t,k.rest).divideScalar(step);k.rest.copy(_t);_u.subVectors(_w,k.restV).divideScalar(step);k.restV.copy(_w);k.push.lerp(_u.clampLength(0,130),1-exp(-step*45))}
 _load.copy(k.push).multiplyScalar(ph==='airborne'?hurl?-.0009:-.00042:-.00115);_load.y-=.0028;const weight=_load.length();_load.transformDirection(_m).multiplyScalar(weight);
 const thump=c.move?.name==='shake'?2.6:1,shakeHead=1+thump*(.09*sin(now*23)+.07*sin(now*37.3)),buzz=lures[game.lure].vibration,touch=c.view.touch,end=!out?k.hang:k.path?.length>2?k.path[1]:c.pos;
 k.nod=damp(k.nod||0,0,9,step);const force=fighting?(.16+1.75*min(1.15,feel.bend))*shakeHead:ph==='brace'?1.05+1.25*g.meter+.12*sin(now*19):ph==='lift'?(g.beat==='crane'?.5:g.way==='swing'?lerp(2.2,.7,min(1,g.t)):g.way==='breach'?(g.t<.46?1.2:g.fell?.5:1.1):1.7):
  // A tap knocks the tip once, a nibble makes it tremble, and when it commits the rod goes down and stays down.
  ph==='biting'?c.state==='hookset'?.5+1.5*(c.hook?.drive||0):touch?.stage==='commit'?.85+.25*sin(now*21):.06+k.nod+(touch?.stage==='nibble'?.16*max(0,sin(now*31))*touch.k:0):
  ph==='soaking'?c.snag?.12+1.5*c.line_tension:.05+k.nod+(winding?.07+.16*buzz+.11*buzz*sin(now*(buzz>.6?47:19)):0)+.5*c.rod_lift*(1-c.rod_lift):.035;
 _pull.copy(end).sub(k.tip);const span0=_pull.length();if(span0>1e-4)_pull.divideScalar(span0);_pull.transformDirection(_m).multiplyScalar(force);
 const zeta=force>.3?.42:.13;for(let h=step;h>1e-6;h-=1/240)bendRod(min(h,1/240),_pull,_load,zeta);
 const px=2*Math.tan(camera.fov*PI/360)/max(400,renderer.domElement.height);skinRod(px);
 turnReel(k,c,ph,step,winding);
 k.R[0].copy(k.reel.exit);if(k.reel.eye)k.R[0].x=k.reel.eye.position.x;ribbon(k.thread,k.R,k.points,k.eye,px,1,1.1);
 k.tip.copy(k.R[k.points-1]);p.localToWorld(k.tip);
 if(dangle)hangLure(k,step);else k.hung=false;
 const boom=manning(),tip=boom?boat.root.localToWorld(_e.copy(boat.crane.tip)):under?_e.copy(player.pos).addScaledVector(forward(look),1.6).setY(player.pos.y+2.4):k.tip,to=dangle?k.hang:c.target?.myth?foe().hook:ph==='airborne'&&!boom?k.lure.position:c.pos;
 threadLine(k,c,tip,to,dt,dangle);
 if(boom)line.material.color.setRGB(.2,.22,.24).multiplyScalar(.2+.8*ambient);ribbon(line,F,29,camera.position,px,3,boom?1.9:1)
}
function turnReel(k,c,ph,step,winding){
 // The handle turns as fast as line comes in, and the spool spins backwards as fast as it goes out.
 const r=k.reel,run=(ph==='fighting'?min(2.4,feel.payout*.5):0)+(ph==='airborne'?1.6:0);
 k.wind=damp(k.wind,winding?ph==='soaking'&&!c.snag?3.2+3.4*FISHING.retrieve.speeds[angling.retrieve]*(held('ShiftLeft')?1.5:1):2.5+10*min(1,c.lure_speed/3.2):0,9,step);k.turn+=k.wind*step;
 r.crank.rotation.x=-k.turn;
 if(r.below){r.spin.rotation.z=k.turn*2.7;r.drum.position.z=-.056+.0045*sin(k.turn*.31);r.drum.rotation.z+=(ph==='fighting'?run*13:0)*step}
 else{r.drum.rotation.x+=(k.wind*1.6-run*34)*step;r.eye.position.x=r.x0+r.W*.34*sin(k.turn*.42+(k.pay=(k.pay||0)+run*step*5))}
 if(r.ctx&&(k.clock=(k.clock||0)-step)<0){
  k.clock=.2;const x=r.ctx,out=!['idle','aiming'].includes(ph);x.fillStyle='#071a1c';x.fillRect(0,0,256,128);x.fillStyle='#7ff0d8';x.font='600 62px ibm-plex-mono,monospace';x.textAlign='right';x.fillText((out?c.line_out||0:0).toFixed(1),202,76);x.font='600 26px ibm-plex-mono,monospace';x.fillText('m',236,76);
  x.fillStyle='#23484a';x.fillRect(18,100,220,12);x.fillStyle=c.line_tension>.88?'#ff7150':'#f0b45a';x.fillRect(18,100,220*clamp(hooked()?c.line_tension:0,0,1),12);r.tex.needsUpdate=true
 }
 poseArms(k,c,ph,step)
}
// Where the elbows hang, in the camera's frame.
const elbows={left:vec(-.27,-.5,-.12),right:vec(.29,-.46,-.02)},_seat=[0,1,2].map(()=>({p:vec(),q:new T.Quaternion()})),_rig=new T.Matrix4(),_fore=vec(0,0,-1),_e2=vec(),_e3=vec();
// The right hand holds the seat: round the foot of a spinning reel, or behind a casting reel with the thumb on the spool.
function gripRod(k){
 const spin=k.reel.below,h=k.right,grip=barGrip(12.5,spin?{tilt:52,y:67,reach:58,roll:24}:{tilt:52,y:67,reach:46,roll:12});
 poseHand(h,grip.pose);seatBar(h,grip,vec(0,0,spin?-.058:.002),_fore,vec(-1,.17,0));
 k.hold={knob:knobGrip(k.reel.grip),fore:barGrip(12.2,{tilt:38,reach:50,roll:30}),butt:barGrip(13.8,{tilt:26,thumb:'over'})}
}
const toElbow=(h,q)=>aimArm(h,_e3.copy(q).applyMatrix4(_rig).sub(h.g.position).applyQuaternion(_hq.copy(h.g.quaternion).invert()));
// Hold the crank knob. Its axis runs into the palm, and the hand turns about it until the wrist is easy.
function seatKnob(h,K,at){
 const s=h.side,n=_h3.set(1,-.08,-.1).normalize(),e=_e2.copy(elbows.left).applyMatrix4(_rig).sub(at);e.addScaledVector(n,-e.dot(n)).normalize();
 const w=_h1.crossVectors(n,e),a=13*RAD,X=_h2.copy(e).multiplyScalar(-sin(a)).addScaledVector(w,s*cos(a)),Y=e.multiplyScalar(-cos(a)).addScaledVector(w,-s*sin(a));
 h.g.position.copy(at).addScaledVector(X,-K[0]*.001).addScaledVector(Y,-K[1]*.001).addScaledVector(n,-K[2]*.001);X.multiplyScalar(s);h.g.quaternion.setFromRotationMatrix(_hb.makeBasis(X,Y,n))
}
// The left hand turns the crank, moves to the foregrip when both arms are needed and to the butt for a cast. It opens on the way.
function poseArms(k,c,ph,step){
 const r=k.reel,h=k.left,q=r.knob,a=-k.turn,both=ph==='brace'||ph==='lift'||c.state==='hookset'||ph==='fighting'&&angling.input.rod&&!angling.input.reel?1:0,cast=ph==='aiming'||throwing()&&c.release_in>.07?1:0;
 k.grab=damp(k.grab,both,12,step);k.heft=damp(k.heft,cast,cast?13:15,step);const g=smoothstep(k.grab,0,1),w=smoothstep(k.heft,0,1),mid=min(1,sin(PI*g)+sin(PI*w));
 k.p.updateMatrix();_rig.copy(k.p.matrix).invert();
 const keep=i=>{_seat[i].p.copy(h.g.position);_seat[i].q.copy(h.g.quaternion)};
 seatKnob(h,k.hold.knob.K,_t.set(r.crank.position.x+q.x,r.crank.position.y+q.y*cos(a)-q.z*sin(a),r.crank.position.z+q.y*sin(a)+q.z*cos(a)));keep(0);
 if(g>.001){seatBar(h,k.hold.fore,_t.set(0,0,-.142),_fore,_w.set(.62,.78,0));keep(1)}
 if(w>.001){seatBar(h,k.hold.butt,_t.set(0,0,.2),_fore,_w.set(.9,.43,0));keep(2)}
 h.g.position.copy(_seat[0].p);h.g.quaternion.copy(_seat[0].q);let pose=k.hold.knob.pose;
 if(g>.001){h.g.position.lerp(_seat[1].p,g);h.g.quaternion.slerp(_seat[1].q,g);pose=mixPose(pose,k.hold.fore.pose,g)}
 if(w>.001){h.g.position.lerp(_seat[2].p,w);h.g.quaternion.slerp(_seat[2].q,w);pose=mixPose(pose,k.hold.butt.pose,w)}
 if(mid>.01){h.g.position.x-=.035*mid;h.g.position.y-=.03*mid;pose=mixPose(pose,openHand,.8*mid)}
 // After the throw it comes back to the reel low and out of the way, not across the view.
 if(!cast&&w>.001){const l=sin(PI*min(1,w*1.15));_t.set(-.1*l,-.3*l,.02*l).transformDirection(_rig);h.g.position.addScaledVector(_t,.32*l)}
 poseHand(h,pose);toElbow(h,elbows.left);toElbow(k.right,elbows.right)
}
// With nothing cast, the lure swings from the tip on a short drop of line.
function hangLure(k,step){
 const drop=.34,l=k.lure,a=k.hang,v=k.hangV,blow=angling.windNow();
 if(!k.hung||a.distanceTo(k.tip)>1.6){a.copy(k.tip);a.y-=drop;v.set(0,0,0);k.hung=true}
 for(let h=step;h>1e-6;h-=1/240){const q=min(h,1/240);v.y-=9.81*q;v.x+=blow.x*q*.042;v.z+=blow.z*q*.042;v.multiplyScalar(1-1.1*q);a.addScaledVector(v,q);_d.subVectors(a,k.tip);const n=_d.length();if(n>drop){_d.divideScalar(n);a.copy(k.tip).addScaledVector(_d,drop);const s=v.dot(_d);if(s>0)v.addScaledVector(_d,-s)}}
 l.visible=true;l.position.copy(a);l.quaternion.setFromUnitVectors(_e.set(1,0,0),_d.subVectors(k.tip,a).normalize());l.rotateX(now*.35+3*sin(now*.23));l.translateX(-.05)
}
