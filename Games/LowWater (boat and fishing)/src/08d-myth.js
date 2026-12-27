// The Undertow, a 24 m sea serpent. Trunk, crest and tail are redrawn every frame along a spine of points. The head, frills,
// flippers and the harpoons of earlier hunters ride on that spine. Everything here is in metres, with x forward and y up.
const MYTH_LEN=24,SPINE=40,LINK=MYTH_LEN/(SPINE-1),RINGS=108,RIM=28,CREST=190;
const mythGirth=[.6,.64,.78,.96,1.06,1.02,.9,.73,.55,.38,.21,.045];
const girthAt=t=>{const k=clamp(t,0,1)*11,i=min(10,floor(k));return max(.03,curveAt(mythGirth,i,k-i))};
// One tile of hide covers 4.8 m of trunk and goes once round it. The back is at the edges and the belly in the middle.
let mythLeather;
function mythHide(){
 if(mythLeather)return mythLeather;
 const r=rng(6021),W=1024,layer=n=>{const c=document.createElement('canvas');c.width=c.height=n;return c},bump=layer(W),glow=layer(512),b=bump.getContext('2d'),g=glow.getContext('2d');
 b.fillStyle='#6a6a6a';b.fillRect(0,0,W,W);g.fillStyle='#000';g.fillRect(0,0,512,512);g.scale(.5,.5);
 // Draw again across an edge, so the tile repeats without a seam.
 const tiled=(x,y,m,fn)=>{for(const u of [0,-W,W])for(const v of [0,-W,W])if(x+u>-m&&x+u<W+m&&y+v>-m&&y+v<W+m)fn(x+u,y+v)};
 const map=mapTexture(W,W,c=>{
  const v=c.createLinearGradient(0,0,0,W),side=[[0,'#090f11'],[.09,'#0e1b1e'],[.2,'#182d30'],[.31,'#2b4642'],[.385,'#5d6858'],[.43,'#8f8a72'],[.5,'#a49d84']];
  for(const [t,k]of side){v.addColorStop(t,k);if(t<.5)v.addColorStop(1-t,k)}c.fillStyle=v;c.fillRect(0,0,W,W);
  for(let i=0;i<250;i++){const x=r()*W,y=r()*W,q=24+r()*92,k=r()<.66;tiled(x,y,q,(x,y)=>{const s=c.createRadialGradient(x,y,0,x,y,q);s.addColorStop(0,k?'rgba(3,8,8,.4)':'rgba(120,138,112,.15)');s.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=s;c.fillRect(x-q,y-q,q*2,q*2)})}
  // Overlapping scales, the largest along the back. Broad plates cross the belly.
  const rows=40,cols=26;
  for(let i=cols-1;i>=0;i--)for(let j=0;j<rows;j++){
   const y=(j+.5)*W/rows,f=abs(y/W-.5)*2,x=(i+(j%2)*.5)*W/cols;if(f<.17)continue;
   const w=lerp(35,54,f)*(.92+r()*.16),h=lerp(24,35,f),tone=r(),keel=f>.6;
   tiled(x,y,60,(x,y)=>{
    for(const q of [c,b]){q.beginPath();q.moveTo(x-w*.4,y-h*.46);q.quadraticCurveTo(x+w*.4,y-h*.6,x+w*.62,y);q.quadraticCurveTo(x+w*.4,y+h*.6,x-w*.4,y+h*.46);q.closePath()}
    let s=c.createLinearGradient(x-w*.4,0,x+w*.62,0);s.addColorStop(0,'rgba(0,5,6,.62)');s.addColorStop(.55,`rgba(${tone<.3?'120,176,150':'70,120,112'},${.05+.1*tone})`);s.addColorStop(.9,'rgba(176,214,190,.2)');s.addColorStop(1,'rgba(0,8,9,.4)');c.fillStyle=s;c.fill();c.strokeStyle='rgba(0,6,7,.62)';c.lineWidth=2.2;c.stroke();
    s=b.createLinearGradient(x-w*.4,0,x+w*.62,0);s.addColorStop(0,'#1c1c1c');s.addColorStop(.7,'#a8a8a8');s.addColorStop(.93,'#e4e4e4');s.addColorStop(1,'#3a3a3a');b.fillStyle=s;b.fill();b.strokeStyle='#0c0c0c';b.lineWidth=2.4;b.stroke();
    if(keel){c.strokeStyle='rgba(168,204,184,.2)';b.strokeStyle='#ffffff';for(const q of [c,b]){q.lineWidth=2.6;q.beginPath();q.moveTo(x-w*.1,y);q.lineTo(x+w*.52,y);q.stroke()}}
   })
  }
  for(let i=0;i<22;i++){const x=i*W/22,y0=W*.405,y1=W*.595;let s=c.createLinearGradient(x,0,x+W/22,0);s.addColorStop(0,'rgba(24,22,12,.62)');s.addColorStop(.2,'rgba(120,104,70,.16)');s.addColorStop(.85,'rgba(255,248,214,.22)');s.addColorStop(1,'rgba(30,26,14,.5)');c.fillStyle=s;c.fillRect(x,y0,W/22,y1-y0);s=b.createLinearGradient(x,0,x+W/22,0);s.addColorStop(0,'#101010');s.addColorStop(.25,'#8a8a8a');s.addColorStop(.9,'#d8d8d8');s.addColorStop(1,'#202020');b.fillStyle=s;b.fillRect(x,y0,W/22,y1-y0)}
  for(let i=0;i<150;i++){const x=r()*W,y=W*(.4+r()*.2),q=8+r()*34;tiled(x,y,q,(x,y)=>{const s=c.createRadialGradient(x,y,0,x,y,q);s.addColorStop(0,'rgba(26,30,22,.3)');s.addColorStop(1,'rgba(26,30,22,0)');c.fillStyle=s;c.fillRect(x-q,y-q,q*2,q*2)})}
  // Old wounds and barnacles.
  for(let i=0;i<13;i++){const x=r()*W,y=r()*W*.34+(r()<.5?0:W*.66),l=60+r()*150,a=(r()-.5)*1.1;tiled(x,y,240,(x,y)=>{for(const [q,k,w]of [[c,'rgba(196,206,186,.5)',5],[c,'rgba(70,26,24,.45)',1.8],[b,'#0a0a0a',7]]){q.strokeStyle=k;q.lineWidth=w;q.lineCap='round';q.beginPath();q.moveTo(x,y);q.quadraticCurveTo(x+l*.5*cos(a)+9,y+l*.5*sin(a)-12,x+l*cos(a),y+l*sin(a));q.stroke()}})}
  for(let k=0;k<7;k++){const x0=r()*W,y0=(r()*.26-.13)*W;for(let i=0;i<26;i++){const x=(x0+(r()+r()-1)*105+W)%W,y=(y0+(r()+r()-1)*64+W)%W,q=3.4+r()*8.5;tiled(x,y,20,(x,y)=>{c.fillStyle='#a49c84';c.beginPath();c.arc(x,y,q,0,TAU);c.fill();c.strokeStyle='#4e4a3a';c.lineWidth=1.5;c.stroke();c.fillStyle='#1c1a14';c.beginPath();c.arc(x+.5,y,q*.4,0,TAU);c.fill();b.fillStyle='#fff';b.beginPath();b.arc(x,y,q,0,TAU);b.fill();b.fillStyle='#000';b.beginPath();b.arc(x,y,q*.42,0,TAU);b.fill()})}}
  // Lights: a row of lamps on each flank with smaller ones scattered below it.
  const lamp=(x,y,q)=>tiled(x,y,q*4,(x,y)=>{const s=g.createRadialGradient(x,y,0,x,y,q*3.2);s.addColorStop(0,'#fff');s.addColorStop(.2,'#c6fcff');s.addColorStop(.36,'#2aa7bd');s.addColorStop(1,'rgba(0,30,40,0)');g.fillStyle=s;g.fillRect(x-q*3.2,y-q*3.2,q*6.4,q*6.4);c.fillStyle='rgba(188,250,255,.85)';c.beginPath();c.arc(x,y,q*.9,0,TAU);c.fill()});
  for(const m of [0,1]){const at=y=>m?W-y:y;for(let i=0;i<8;i++)lamp((i+.5)*128,at(268+12*sin(i*PI/2)),6.4);for(let i=0;i<34;i++)lamp(r()*W,at(306+r()*70),1.3+r()*2.1);for(let i=0;i<14;i++)lamp(r()*W,at(196+r()*50),1.1+r()*1.5)}
 });
 const tex=c=>{const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t};
 return mythLeather={map,bump:tex(bump),glow:tex(glow)}
}
// Rows give x, crown, half-width, lip and throat, from the nape to the tip of the snout.
const mythSkull=[[-.62,.62,.58,-.2,.58],[-.1,.72,.66,-.22,.62],[.42,.86,.82,-.24,.58],[.92,.93,.84,-.15,.48],[1.36,.82,.66,-.1,.4],[1.8,.6,.52,-.15,.32],[2.24,.48,.45,-.13,.28],[2.62,.47,.43,-.06,.24],[2.9,.38,.34,.02,.2],[3.06,.22,.17,.08,.1]];
function mythHead(M,hide,bone,web){
 const at=(c,k)=>{const i=min(8,floor(k));return curveAt(mythSkull.map(v=>v[c]),i,k-i)},kOf=x=>{let a=0,b=9;for(let i=0;i<22;i++){const m=(a+b)/2;at(0,m)<x?a=m:b=m}return a};
 const head=M.head=group(M.root),fixed=group(head),jaw=M.jaw=group(head,.44,-.3,0),mouth=decorate(std(0x4a1216,.36,0,{side:T.DoubleSide})),shadeAt=(x,y)=>(.72+.4*fb(x*1.7+9,y*2.2+4,3))*lerp(1,.62,exp(-(((x-1.42)/.3)**2)-(((y-.36)/.26)**2)));
 // Skull. Ahead of the jaw hinge the underside folds up into a dark palate.
 {
  const P=[],U=[],C=[],I=[],N=58,R=44;
  for(let i=0;i<=N;i++){
   const k=min(9,i/(N-1)*9),end=i===N,x=at(0,k)+(end?.05:0),top=at(1,k),w=at(2,k),lip=at(3,k),neck=at(4,k),open=smoothstep(x,.36,.62);
   for(let j=0;j<=R;j++){
    const a=j/R*2-1,s=a<0?-1:1,q=abs(a);let y,z,red=0;
    if(q<=.6){const h=q/.6*PI/2;y=lip+(top-lip)*pow(cos(h)+1e-6,.8);z=w*pow(sin(h),.82);const brow=exp(-(((x-1.36)/.42)**2)-(((q-.33)/.1)**2));y+=.11*brow;z+=.13*brow;z-=.1*exp(-(((x-1.62)/.3)**2)-(((q-.45)/.08)**2))}
    else{const h=(q-.6)/.4*PI/2,yn=lerp(lip,-neck,sin(h)),yp=lip+.16*sin(h)*(1-smoothstep(x,2.6,3.1)),in1=smoothstep(q,.6,.66);y=lerp(yn,yp,open);z=w*cos(h)*lerp(1,.94,open*in1);red=open*in1}
    if(end){y=lerp(top,lip,.55);z=0}
    const m=shadeAt(x,y);P.push(x,y,s*z);const fine=smoothstep(x,-.6,.5);U.push(-x/lerp(4.8,2.5,fine),red>.5?.5:lerp((a+1)/2+.5,1+a*.3,fine));C.push(lerp(m,.4,red),lerp(m*1.02,.07,red),lerp(m,.07,red));
    if(i<N&&j<R){const n=i*(R+1)+j;I.push(n,n+1,n+R+1,n+1,n+R+2,n+R+1)}
   }
  }
  mesh(fixed,geometry(P,I,U,C),hide)
 }
 const J=jaw.position,rim=x=>at(3,kOf(x))-.02,wide=x=>at(2,kOf(x));
 // Lower jaw: a deep keel outside, a red floor and tongue inside.
 {
  const P=[],U=[],C=[],I=[],N=34,R=30;
  for(let i=0;i<=N;i++){
   const t=i/N,x=lerp(.3,2.96,t),end=i===N,w=end?0:wide(x)*lerp(1.03,.9,t)*sqrt(max(0,1-pow(t,9))),lip=rim(x),deep=lerp(.44,.2,smoothstep(t,0,.7))+.09*exp(-(((t-.9)/.09)**2));
   for(let j=0;j<=R;j++){
    const q=j/R;let y,z,red=0;
    if(q<=.66){const h=(q/.66-.5)*PI;y=lip-deep*pow(cos(h)+1e-6,.72)*(end?.4:1);z=sin(h)*w}
    else{const h=((q-.66)/.34-.5)*PI;y=lip-.1*cos(h);z=-sin(h)*w*.92;red=1-smoothstep(abs(h),PI/2-.3,PI/2)}
    const m=shadeAt(x+3,y)*1.12;P.push(x-J.x,y-J.y,z);U.push(-x/2.5,q<=.66?.5+(q/.66-.5)*.62:.5);C.push(lerp(m,.36,red),lerp(m,.07,red),lerp(m,.07,red));
    if(i<N&&j<R){const n=i*(R+1)+j;I.push(n,n+1,n+R+1,n+1,n+R+2,n+R+1)}
   }
  }
  mesh(jaw,geometry(P,I,U,C),hide);
  limbTube(jaw,mouth,[[.35,-.05,0],[.9,.02,0],[1.5,.03,0],[2.0,.1,0]],[.2,.17,.12,.04],14,16);ball(fixed,mouth,.62,-.34,0,.34,.36,.62)
 }
 // Fangs lean back and lock together outside the lips.
 const P=[],I=[];for(let i=0;i<=6;i++)for(let j=0;j<=8;j++){const t=i/6,a=j/8*TAU,q=pow(1-t,.8);P.push(cos(a)*q-1.5*t*t,t,sin(a)*q);if(i<6&&j<8){const n=i*9+j;I.push(n,n+9,n+1,n+1,n+9,n+10)}}
 const cone=geometry(P,I),fang=(p,x,y,z,len,up,out)=>{const o=mesh(p,cone,M.tooth,x,y,z);o.scale.set(len*.145,len*1.08,len*.125);o.rotation.set(up?out:PI-out,0,0)};
 for(const s of [-1,1]){
  for(let i=0;i<13;i++){const x=.92+i*.166,k=[.16,.12,.2,.13,.24,.14,.17,.27,.15,.2,.36,.2,.26][i];fang(fixed,x,at(3,kOf(x))+.03,s*wide(x)*.95,k,false,s*-.1)}
  for(let i=0;i<12;i++){const x=1.0+i*.168,k=[.12,.2,.13,.22,.15,.26,.16,.21,.32,.18,.44,.3][i],w=wide(x)*lerp(1.03,.9,(x-.3)/2.66);fang(jaw,x-J.x,rim(x)-.04-J.y,s*w*.98,k,true,s*.16)}
  // Eye under a heavy brow, with a slit pupil.
  const ex=1.45,ey=.36,ez=s*.585;ball(fixed,M.socket,ex,ey-.005,ez-s*.045,.19,.13,.1);ball(fixed,M.iris,ex+.01,ey-.01,ez,.104,.092,.07);ball(fixed,M.pupil,ex+.018,ey-.01,ez+s*.048,.016,.08,.032);ball(fixed,ivory,ex+.045,ey+.03,ez+s*.064,.01);
  limbTube(fixed,bone,[[.85,.76,s*.6],[1.3,.6,s*.69],[1.68,.465,s*.63],[1.98,.4,s*.48]],[.06,.1,.085,.03],10,18);
  // Horns swept back from the brow, and smaller ones along the cheek.
  limbTube(fixed,bone,[[.72,.8,s*.42],[.2,1.16,s*.62],[-.62,1.42,s*.8],[-1.5,1.4,s*.86]],[.15,.125,.08,.016],14,34);
  for(const [x,y,z,l]of [[.5,.46,.78,.95],[.62,.12,.82,.74],[.74,-.14,.8,.5]])limbTube(fixed,bone,[[x,y,s*z],[x-l*.45,y+.1,s*(z+.2)],[x-l,y+.12,s*(z+.27)]],[.075,.055,.01],10,16);
  ball(fixed,M.pupil,2.86,.29,s*.2,.07,.035,.05);
  // Glowing gill slits.
  for(let i=0;i<4;i++)limbTube(fixed,M.lamp,[[.12-i*.19,.34,s*(.705-i*.012)],[.02-i*.19,.02,s*(.748-i*.018)],[.1-i*.19,-.3,s*(.625-i*.014)]],[.005,.016,.005],8,14);
  for(const [x,l]of [[2.5,1.5],[1.9,1.15]])limbTube(jaw,hide,[[x-J.x,rim(x)-.24-J.y,s*.12],[x-J.x-.12,rim(x)-.6-J.y,s*.26],[x-J.x-.5*l,rim(x)-.5-.32*l-J.y,s*.36],[x-J.x-l,rim(x)-.4-.42*l-J.y,s*.3]],[.045,.032,.02,.008],8,26);
  // A frill of spines and web on each side, which flares when it roars.
  const f=group(head,-.02,0,s*.6),n=6,F=[],G=[],K=[],B=14,V=10,rib=u=>{const a=lerp(.95,-.75,u/(n-1)),l=1.75-.16*abs(u-1.6)-.05*u;return [[.1*sin(u),.52-.19*u,0],[-cos(a)*l*.86,sin(a)*l,s*(.36+.1*sin(u*.6))*l]]};
  for(let i=0;i<n;i++){const [o,d]=rib(i);limbTube(f,bone,[o,[o[0]+d[0]*.5,o[1]+d[1]*.5+.04,o[2]+d[2]*.5+s*.06],[o[0]+d[0],o[1]+d[1],o[2]+d[2]]],[.045,.03,.006],8,14)}
  for(let i=0;i<=(n-1)*B;i++)for(let j=0;j<=V;j++){const u=i/B,v=j/V,q=u%1,[o,d]=rib(min(n-1,u)),l=v*.95*(1-(.34+.3*n2(u*2.3+s*9,3))*4*q*(1-q)*v),bow=s*.06*sin(v*PI)*(1-q*(1-q)*2);F.push(o[0]+d[0]*l,o[1]+d[1]*l+.04*sin(v*PI),o[2]+d[2]*l+bow);const e=v*v;K.push(.05+.09*e,.09+.27*e,.105+.31*e);if(i<(n-1)*B&&j<V){const k=i*(V+1)+j;G.push(k,k+1,k+V+1,k+1,k+V+2,k+V+1)}}
  mesh(f,geometry(F,G,null,K),web);batch(f);M.frills.push(f)
 }
 // Ridge of spines over the snout and barnacles on the crown.
 for(let i=0;i<9;i++){const x=2.5-i*.29,y=at(1,kOf(x)),h=.1+.034*i;limbTube(fixed,bone,[[x,y-.05,0],[x-h*.4,y+h*.6,0],[x-h*1.05,y+h,0]],[.034+.004*i,.022,.004],8,10)}
 const rr=rng(77);for(let i=0;i<46;i++){const x=.15+rr()*1.0,a=(rr()+rr()-1)*1.15,k=kOf(x),y=at(3,k)+(at(1,k)-at(3,k))*pow(cos(a),.8),z=at(2,k)*Math.sign(a)*pow(abs(sin(a)),.82),q=.02+rr()*.036;const o=cyl(fixed,M.shell,x,y,z,q,q*1.1,q*.55,8);o.rotation.set(a,0,(rr()-.5)*.5)}
 batch(fixed);batch(jaw)
}
// A flipper with a rounded leading edge. Root at the origin, span along z, leading edge toward +x.
function mythFlipper(p,span,chord,hide,side){
 const P=[],U=[],C=[],I=[],N=20,R=20;
 for(let i=0;i<=N;i++){const v=i/N,c=chord*(.62+.75*v-1.3*v**3)*sqrt(max(.002,1-v**6)),lead=chord*.42-.62*span*v**1.7*.6;for(let j=0;j<=R;j++){const a=j/R*TAU,u=(1-cos(a))/2,th=chord*.15*(1-.8*v)*sqrt(u+1e-4)*(1-u)*2.2,rib=1+.1*sin(u*26+v*3);P.push(lead-u*c,Math.sign(sin(a))*th*rib-.05*v*v*span,side*v*span);U.push(v*.45,.16+.1*u);const m=lerp(.95,.5,u);C.push(m,m,m);if(i<N&&j<R){const n=i*(R+1)+j;side>0?I.push(n,n+1,n+R+1,n+1,n+R+2,n+R+1):I.push(n,n+R+1,n+1,n+1,n+R+1,n+R+2)}}}
 return mesh(p,geometry(P,I,U,C),hide)
}
const _p0=vec(),_t0=vec(),_u0=vec(),_r0=vec(),_q0=vec(),_worldUp=vec(0,1,0);
function mythModel(){
 const M={root:group(null),frills:[],riders:[]},skin=mythHide();
 const hide=M.hide=decorate(new T.MeshPhysicalMaterial({color:0xffffff,map:skin.map,bumpMap:skin.bump,bumpScale:2.6,roughness:.46,metalness:.05,clearcoat:.75,clearcoatRoughness:.24,vertexColors:true,side:T.DoubleSide,emissiveMap:skin.glow,emissive:0x9ff4ff,emissiveIntensity:1.5}),'',
  // Pulses of light travel from head to tail.
  'totalEmissiveRadiance*=(.35+1.7*pow(.5+.5*sin(vMapUv.x*3.1-uTime*2.3),4.))*(.24+1.25*uNight);');
 const web=decorate(std(0xffffff,.5,0,{vertexColors:true,side:T.DoubleSide,emissive:0xffffff}),'','totalEmissiveRadiance=vColor.rgb*vColor.g*vec3(.2,1.7,2.)*(.12+1.5*uNight);'),horn=mapTexture(64,256,c=>{const r=rng(12);c.fillStyle='#75694f';c.fillRect(0,0,64,256);for(let i=0;i<90;i++){c.fillStyle=r()<.6?'rgba(24,20,14,.34)':'rgba(214,200,166,.2)';c.fillRect(0,r()*256,64,1+r()*4)}for(let i=0;i<70;i++){c.fillStyle='rgba(20,17,12,.28)';c.fillRect(r()*64,r()*256,1+r()*2,20+r()*80)}}),bone=decorate(std(0xffffff,.58,0,{map:horn,bumpMap:horn,bumpScale:1.4}));
 M.tooth=decorate(std(0xcabf98,.3));M.socket=decorate(std(0x07090a,.6));M.pupil=decorate(std(0x020303,.08));
 M.iris=decorate(std(0xd4861c,.16,0,{emissive:0xff7a0c,emissiveIntensity:.8}));M.lamp=decorate(std(0x8ff6ff,.4,0,{emissive:0x48e6ff,emissiveIntensity:1.9}));M.shell=decorate(std(0x9c947e,.85));
 // Trunk.
 {
  const n=(RINGS+1)*(RIM+1),U=new Float32Array(n*2),C=new Float32Array(n*3),I=[];
  for(let i=0;i<=RINGS;i++)for(let j=0;j<=RIM;j++){
   const k=i*(RIM+1)+j,s=i/RINGS*MYTH_LEN,a=j/RIM*TAU,m=.62+.66*fb(s*.55+3,cos(a)*1.3+7,3);U[k*2]=s/4.8;U[k*2+1]=j/RIM;C[k*3]=m;C[k*3+1]=m*1.02;C[k*3+2]=m;
   if(i<RINGS&&j<RIM)I.push(k,k+RIM+1,k+1,k+1,k+RIM+1,k+RIM+2)
  }
  const g=new T.BufferGeometry();for(const [name,a,w]of [['position',new Float32Array(n*3),3],['normal',new Float32Array(n*3),3],['uv',U,2],['color',C,3]])g.setAttribute(name,new T.BufferAttribute(a,w));
  g.setIndex(I);g.attributes.position.setUsage(T.DynamicDrawUsage);g.attributes.normal.setUsage(T.DynamicDrawUsage);g.boundingSphere=new T.Sphere(vec(),16);M.trunk=mesh(M.root,g,hide)
 }
 // Crest along the back, joined by a second fin under the tail. Three points across, so it can lean.
 {
  const C=[],I=[];M.fins=[];
  for(const under of [0,1])for(let i=0;i<=CREST;i++){
   const t=under?lerp(.8,.985,i/CREST):lerp(.045,.985,i/CREST),q=(t*MYTH_LEN/(under?.42:.62))%1,spike=(1-.5*q**.7)*(.72+.5*n2(floor(t*MYTH_LEN/(under?.42:.62))*1.7+.5,under*9+.5)),env=under?sin(PI*pow(clamp((t-.8)/.185,0,1),.8)):(.35+.65*smoothstep(t,.03,.2))*(1-.45*smoothstep(t,.5,.76))+1.1*sin(PI*pow(clamp((t-.8)/.185,0,1),.8));
   M.fins.push([t,(under?.95:.68)*env*spike,under]);const n=C.length/3;for(let j=0;j<3;j++){const e=j/2,l=(1-q*.55)*(.6+.4*e);C.push(.045+.07*e*l,.08+.27*e*e*l,.09+.31*e*e*l);if(i<CREST&&j<2)I.push(n+j,n+j+3,n+j+1,n+j+1,n+j+3,n+j+4)}
  }
  const n=C.length/3,g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage));g.setAttribute('normal',new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setIndex(I);g.boundingSphere=new T.Sphere(vec(),16);M.crest=mesh(M.root,g,web)
 }
 mythHead(M,hide,bone,web);
 for(const [t,span,chord]of [[.2,2.5,1.15],[.53,1.7,.8]])for(const s of [-1,1]){const o=group(M.root);mythFlipper(o,span,chord,hide,s);M.riders.push({o,t,s,flap:t<.3?1:.8})}
 // Harpoons left by earlier hunters, one still trailing its rope.
 const wood=decorate(std(0x4b3524,.85)),iron=decorate(std(0x6b4030,.7,.5)),hemp=decorate(std(0x8d7a56,.95));
 for(const [t,lean,roll,l]of [[.105,.75,.5,1.5],[.235,.9,-.55,1.2],[.36,.6,.35,1.7],[.41,1.05,-.2,.9]]){
  const o=group(M.root);rod(o,iron,[0,-.25,0],[-.2*lean,.32,0],.024,.02,8);rod(o,wood,[-.2*lean,.32,0],[-l*lean,.32+l*.72,0],.036,.03,9);
  if(l>1.4)pipe(o,hemp,[[-.26*lean,.42,0],[-.9,.5,.12],[-1.7,.12,.3],[-2.6,-.12,.34],[-3.4,-.3,.2]],.016,false,40);batch(o);M.riders.push({o,t,roll})
 }
 M.up=Array.from({length:SPINE},()=>vec(0,1,0));M.fwd=Array.from({length:SPINE},()=>vec(1,0,0));
 M.root.traverse(o=>{if(o.isMesh){o.geometry.keep=o.material.keep=true;for(const t of Object.values(o.material))if(t?.isTexture)t.keep=true}});
 return M
}
// Position, forward, up and right of the body a fraction t of the way from nape to tail.
function mythFrame(M,nodes,t){
 const k=clamp(t,0,1)*(SPINE-1),i=min(SPINE-2,floor(k)),q=k-i,a=nodes[max(0,i-1)],b=nodes[i],c=nodes[i+1],d=nodes[min(SPINE-1,i+2)],q2=q*q,q3=q2*q;
 for(const x of ['x','y','z']){_p0[x]=.5*(2*b[x]+(c[x]-a[x])*q+(2*a[x]-5*b[x]+4*c[x]-d[x])*q2+(3*b[x]-a[x]-3*c[x]+d[x])*q3);_t0[x]=-.5*((c[x]-a[x])+2*(2*a[x]-5*b[x]+4*c[x]-d[x])*q+3*(3*b[x]-a[x]-3*c[x]+d[x])*q2)}
 _t0.normalize();_u0.copy(M.up[i]).lerp(M.up[i+1],q);_u0.addScaledVector(_t0,-_u0.dot(_t0)).normalize();_r0.crossVectors(_t0,_u0)
}
// Wrap the hide round the spine. face is the way the head looks; jaw and flare run from 0 to 1.
function poseMythModel(M,nodes,{face=null,jaw=0,flare=0,time=now,roll=0,rear=0,close=null}={}){
 const press=(a,t)=>{if(!close)return 0;const k=clamp(t,0,1)*(SPINE-1),i=min(SPINE-2,floor(k));return lerp(a[i],a[i+1],k-i)};
 const n=SPINE-1;for(let i=0;i<=n;i++)M.fwd[i].subVectors(nodes[max(0,i-1)],nodes[min(n,i+1)]).normalize();
 // Carry the back direction from tail to head, leaning toward the sky wherever the body lies level, and righting it if it has rolled over.
 for(let i=n;i>=0;i--){const f=M.fwd[i],u=M.up[i];if(i<n)u.copy(M.up[i+1]);else u.copy(_worldUp);u.addScaledVector(f,-u.dot(f));if(u.lengthSq()<1e-4)u.set(1,0,0).addScaledVector(f,-f.x);u.normalize();_q0.copy(_worldUp).addScaledVector(f,-f.y);u.addScaledVector(_q0,(u.dot(_q0)<0?1.7:.35)*(1-abs(f.y))).normalize()}
 // A neck held out of the water has its back to where the head is not looking, however far it leans.
 if(rear>.01&&face){
  const l=hypot(face.x,face.z)||1,x=face.x/l,z=face.z/l;
  for(let i=0;i<18;i++){const f=M.fwd[i],c=f.x*x+f.z*z,q=hypot(c,f.y);if(q<.2)continue;_q0.set(-x*f.y/q,c/q,-z*f.y/q);_q0.addScaledVector(f,-_q0.dot(f)).normalize();M.up[i].lerp(_q0,rear*(1-smoothstep(i,9,17)));M.up[i].addScaledVector(f,-M.up[i].dot(f)).normalize()}
 }
 if(roll)for(let i=0;i<=n;i++)M.up[i].applyAxisAngle(M.fwd[i],roll*min(1,i/9));
 const g=M.trunk.geometry,P=g.attributes.position.array,N=g.attributes.normal.array;let k=0;
 for(let i=0;i<=RINGS;i++){
  const t=i/RINGS,r=girthAt(t);mythFrame(M,nodes,t);
  for(let j=0;j<=RIM;j++){const a=j/RIM*TAU,ca=cos(a),sa=sin(a),y=ca*r*(ca>0?1.06:.9),z=sa*r*.95,ny=ca,nz=sa*1.05;P[k]=_p0.x+_u0.x*y+_r0.x*z;N[k++]=_u0.x*ny+_r0.x*nz;P[k]=_p0.y+_u0.y*y+_r0.y*z;N[k++]=_u0.y*ny+_r0.y*nz;P[k]=_p0.z+_u0.z*y+_r0.z*z;N[k++]=_u0.z*ny+_r0.z*nz}
 }
 g.attributes.position.needsUpdate=g.attributes.normal.needsUpdate=true;g.boundingSphere.center.copy(nodes[SPINE>>1]);
 const h=M.crest.geometry,Q=h.attributes.position.array,S=h.attributes.normal.array;k=0;
 for(let [t,tall,under]of M.fins){
  mythFrame(M,nodes,t);if(close&&!under)tall*=1-.9*press(close.flat,t);const r=girthAt(t),dir=under?-1:1,sway=.22*sin(time*2.1-t*26)*tall;
  for(let j=0;j<3;j++){const e=j/2,y=dir*(r*(under?.86:1.02)+tall*e-.03),x=-tall*e*(.35+.5*e),z=sway*e*e;Q[k]=_p0.x+_u0.x*y+_t0.x*x+_r0.x*z;S[k++]=_r0.x;Q[k]=_p0.y+_u0.y*y+_t0.y*x+_r0.y*z;S[k++]=_r0.y;Q[k]=_p0.z+_u0.z*y+_t0.z*x+_r0.z*z;S[k++]=_r0.z}
 }
 h.attributes.position.needsUpdate=h.attributes.normal.needsUpdate=true;h.boundingSphere.center.copy(nodes[SPINE>>1]);
 for(const {o,t,s,flap,roll:lean}of M.riders){
  mythFrame(M,nodes,t);const r=girthAt(t),tuck=close?press(close.side,t):0,flat=close?press(close.flat,t):0;
  if(s){o.position.copy(_p0).addScaledVector(_r0,s*r*.8).addScaledVector(_u0,-r*.42);o.quaternion.setFromRotationMatrix(_m.makeBasis(_t0,_u0,_r0));o.rotateX(s*lerp(.42+.34*flap*sin(time*1.5-t*9),.85,tuck));o.rotateY(s*lerp(-.25,-1.2,tuck))}
  else{o.position.copy(_p0).addScaledVector(_u0,r*.98*cos(lean)).addScaledVector(_r0,r*.93*sin(lean));o.quaternion.setFromRotationMatrix(_m.makeBasis(_t0,_u0,_r0));o.rotateX(lean);o.visible=flat<.12;if(flat>.01)o.rotateZ(5*flat)}
 }
 // The head may look away from the line of the neck.
 _t0.copy(face||M.fwd[0]).normalize();_u0.copy(M.up[0]).addScaledVector(_t0,-M.up[0].dot(_t0)).normalize();_r0.crossVectors(_t0,_u0);
 M.head.quaternion.setFromRotationMatrix(_m.makeBasis(_t0,_u0,_r0));M.head.position.copy(nodes[0]);M.jaw.rotation.z=-.03-.62*jaw;
 const back=.5+(close?.4*close.side[1]:0);if(close)flare*=1-close.side[1];for(const [i,s]of [[0,-1],[1,1]]){const f=M.frills[i];f.rotation.y=s*(back-.95*flare);f.scale.set(1,1,close?1-.55*close.side[1]:1)}
}
// A still copy for the lodge and the tank, in a swimming curve one metre from end to end.
let mythCopy;
function mythReplica(){
 if(!mythCopy){
  const M=mythModel(),nodes=[];let x=0,y=0,a=.5;
  for(let i=0;i<SPINE;i++){nodes.push(vec(x,y,.5*sin(i*.36)));a=i<7?lerp(.9,-.25,i/7):.95*sin((i-7)*.36);x-=LINK*cos(a);y-=LINK*sin(a)*(i<7?1:.8)}
  poseMythModel(M,nodes,{face:vec(1,-.1,.18),jaw:.55,flare:.8,time:1});
  const p=group(null),k=1/(nodes[0].x-x+3);M.root.position.set((-nodes[0].x-3)*k+.5,1.1*k,0);M.root.scale.setScalar(k);M.root.updateMatrixWorld(true);p.add(M.root);mythCopy=p
 }
 return mythCopy
}
