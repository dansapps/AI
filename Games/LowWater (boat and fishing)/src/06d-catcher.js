// The Beast Catcher: what a ship needs to bring in something longer than itself. On a platform in the bow stands a launcher that throws a net by its four corners, each
// on a harpoon of its own; over the stern stands a gantry with a drum full of net; and two booms are folded up beside it. All of it lies on the centreline or in
// pairs. Sizes are true, z runs aft.
const CATCHER=9,GUN={z:-7.5,up:1.25,pivot:1.18,stand:1.42,eye:2.95},GANTRY={z:8.3,high:9.4,wide:2.95,lean:.1};
let catcherMats=null;
function catcherFinish(){
 if(catcherMats)return catcherMats;const F=craneFinish();
 // Rope on a clear ground, square by square. One tile is one mesh of the net.
 const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),r=rng(311);x.clearRect(0,0,128,128);x.lineCap='round';
 for(const [w,k]of [[15,'#2f2a20'],[11,'#8d7c58'],[4,'#b9a87e']])for(const [a,b,d,e]of [[0,0,128,0],[0,128,128,128],[0,0,0,128],[128,0,128,128]]){x.strokeStyle=k;x.lineWidth=w;x.beginPath();x.moveTo(a,b);x.lineTo(d,e);x.stroke()}
 for(let i=0;i<150;i++){const on=r()<.5,p=r()*128,q=r()<.5?r()*6:128-r()*6;x.strokeStyle=r()<.5?'rgba(40,32,20,.5)':'rgba(210,196,150,.45)';x.lineWidth=1.4;x.beginPath();on?(x.moveTo(p,q),x.lineTo(p+5,q+(q<64?5:-5))):(x.moveTo(q,p),x.lineTo(q+(q<64?5:-5),p+5));x.stroke()}
 const twine=new T.CanvasTexture(c);twine.wrapS=twine.wrapT=T.RepeatWrapping;twine.colorSpace=T.SRGBColorSpace;twine.anisotropy=8;
 catcherMats={...F,twine,hull:std(0x20282c,.5,.35),buoy:std(0xe2571c,.55),rope:std(0x8d7c58,.95),dart:std(0xc9ced0,.28,.85),bundle:std(0xffffff,.96,0,{map:mapTexture(256,256,c=>{const r=rng(77);c.fillStyle='#3a3122';c.fillRect(0,0,256,256);c.lineCap='round';for(let i=0;i<520;i++){const x=r()*256,y=r()*256,a=(r()<.5?.7:-.75)+(r()-.5)*.7,l=14+34*r();for(const [w,k]of [[5.5,'#1f1a11'],[3.8,'#85744f'],[1.4,'#b5a47a']]){c.strokeStyle=k;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+cos(a)*l*.5+6*r(),y+sin(a)*l*.5-6*r(),x+cos(a)*l,y+sin(a)*l);c.stroke()}}}),bumpMap:noiseMap,bumpScale:2})};
 for(const m of Object.values(catcherMats)){m.keep=true;if(m.map)m.map.keep=true}twine.keep=true;return catcherMats
}
// A barbed head, three fins, and the shackle that takes a corner of the net. It points along -z.
function harpoon(p){
 const {steel,dart}=catcherFinish(),h=group(p);cyl(h,dart,0,0,-.42,.05,.9,.05,16).rotation.x=PI/2;cyl(h,dart,0,0,-1.03,.1,.36,.005,16).rotation.x=-PI/2;for(let i=0;i<3;i++){const f=group(h,0,0,-.78);f.rotation.z=i*TAU/3;box(f,dart,0,.12,.1,.018,.18,.24).rotation.x=.5}hoop(h,steel,0,0,-.02,.07,.02);return h
}
// Folded net: a lumpy cushion, full all round or only on top.
function heap(p,m,w,h,d,seed,whole=false){
 const P=[],U=[],I=[],n=34,k=16;for(let j=0;j<=k;j++)for(let i=0;i<=n;i++){const a=i/n*TAU,e=(whole?PI:PI*.5)*j/k,q=pow(sin(e),.6)*(1+.16*sin(a*7+seed+j*.7)*sin(e)+.08*sin(a*13+seed*2)),y=cos(e)*(1+.12*sin(a*5+j));P.push(cos(a)*q*w,y*h,sin(a)*q*d);U.push(i/n*5,j/k*(whole?3:1.6));if(i<n&&j<k){const c=j*(n+1)+i;I.push(c,c+1,c+n+1,c+1,c+n+2,c+n+1)}}return mesh(p,geometry(P,I,U),m)
}
const netCloth=(u,v)=>{const t=catcherFinish().twine.clone();t.repeat.set(u,v);t.needsUpdate=true;return std(0xffffff,.95,0,{map:t,alphaTest:.4,side:T.DoubleSide})};
// A length of net that hangs in folds between two lines of points.
function drape(p,a,b,n,m,folds,deep,rep){
 const P=[],U=[],I=[];for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){const u=i/n,v=j/m,q=a(u),e=b(u),w=sin(u*PI*folds)*deep*(.35+.65*v);P.push(lerp(q[0],e[0],v),lerp(q[1],e[1],v)-1.1*sin(v*PI)*.5,lerp(q[2],e[2],v)+w);U.push(u*rep[0],v*rep[1]);if(i<n&&j<m){const k=j*(n+1)+i;I.push(k,k+1,k+n+1,k+1,k+n+2,k+n+1)}}
 const o=mesh(p,geometry(P,I,U),netCloth(1,1));return o
}
function catcherGear(root,deck,d){
 const {paint,tape,steel,wire,hull,buoy,rope,dart,bundle,flood,lamp}=catcherFinish(),half=d[6]/2,F=group(root);
 const strut=(p,m,a,b,r,q=r)=>rod(p,m,a,b,r,q,16);
 // ---- Platform in the bow, two steps up, with a rail to lean against.
 {const y=deck+GUN.up,z=GUN.z;box(F,steel,0,y-.06,z+.35,3.5,.12,3.7);for(let i=0;i<13;i++)box(F,alloy,0,y+.008,z-1.38+i*.285,3.3,.012,.05);box(F,tape,0,y-.06,z+2.205,3.5,.13,.02);
  for(const s of [-1,1]){for(const q of [-1.3,.5,2])strut(F,steel,[s*1.6,deck,z+q],[s*1.6,y,z+q],.07);strut(F,steel,[s*1.6,deck+.1,z+.5],[s*1.6,y-.1,z+2],.045);
   pipe(F,chrome,[[s*1.68,y,z+2.1],[s*1.68,y+1,z+2.05],[s*1.68,y+1.04,z-.6],[s*1.2,y+1.04,z-1.42],[0,y+1.04,z-1.5]],.03,false,60);pipe(F,chrome,[[s*1.68,y+.52,z+2.05],[s*1.68,y+.54,z-.6],[s*1.2,y+.54,z-1.42],[0,y+.54,z-1.5]],.022,false,50);for(const [a,b]of [[1.68,.8],[1.68,-.55],[1.2,-1.42]])strut(F,chrome,[s*a,y,z+b],[s*a,y+1.04,z+b],.024);
   // Steps on both sides, so that neither is the wrong one.
   for(let i=0;i<4;i++)box(F,steel,s*1.12,deck+.16+i*.29,z+3.22-i*.27,.86,.05,.3);for(const q of [-.43,.43])strut(F,steel,[s*1.12+q,deck,z+3.45],[s*1.12+q,y,z+2.2],.035)}
  // The locker behind the gun, with a spare net packed into it and spilling over the edge.
  box(F,hull,0,deck+.55,z+2.75,1.1,1.1,.95);heap(F,bundle,.56,.3,.47,17).position.set(0,deck+1.02,z+2.75);for(let i=0;i<6;i++){const o=cushion(F,buoy,.34*cos(i*2.4+.4),deck+1.25+.05*sin(i*3),z+2.75+.26*sin(i*2.4+.4),.19,.16,.19);o.rotation.set(i,.3*i,.2)}}
 // ---- The launcher. It turns on its pedestal and tips in a fork: four barrels round a cage with the folded net.
 const base=group(F,0,deck+GUN.up,GUN.z);cyl(base,steel,0,.05,0,.62,.1,.58,32);cyl(base,paint,0,.42,0,.34,.72,.27,32);cyl(base,tape,0,.26,0,.345,.16,.33,32);for(let i=0;i<10;i++){const a=i/10*TAU;cyl(base,chrome,cos(a)*.52,.12,sin(a)*.52,.032,.04,.032,6)}
 const turret=group(root,0,deck+GUN.up+.8,GUN.z),t0=group(null);cyl(t0,steel,0,.04,0,.42,.1,.4,32);for(const s of [-1,1]){cushion(t0,paint,s*.62,.36,0,.12,.86,.46);box(t0,steel,s*.36,.06,0,.56,.12,.4);cyl(t0,chrome,s*.62,GUN.pivot-.8,0,.12,.2,.12,24).rotation.z=PI/2}
 const gun=group(turret,0,GUN.pivot-.8,0),g0=group(null),darts=group(gun),muzzles=[];
 box(g0,steel,0,0,.1,1.02,.14,.5);
 for(const s of [-1,1])for(const t of [-1,1]){
  const b=group(g0,s*.33,t*.3,0);b.rotation.set(t*.07,-s*.07,0);cyl(b,hull,0,0,-.35,.115,2.2,.115,24).rotation.x=PI/2;cyl(b,steel,0,0,-1.42,.145,.18,.145,24).rotation.x=PI/2;cyl(b,paint,0,0,.5,.14,.3,.125,24).rotation.x=PI/2;hoop(b,chrome,0,0,-.62,.122,.016);hoop(b,chrome,0,0,.1,.122,.016);
  // A harpoon in every barrel: a barbed head, three fins and the shackle that takes a corner of the net.
  const h=harpoon(darts);h.position.set(s*.33,t*.3,0);h.rotation.copy(b.rotation);h.translateZ(-1.5);muzzles.push(h)
 }
 // Cage and net between them, the breech, a ring sight and two grips.
 for(const q of [-.55,-.05,.4]){const o=mesh(g0,new T.TorusGeometry(.36,.022,8,28),chrome,0,0,q);o.scale.y=.78}const pack=group(gun);{heap(pack,bundle,.31,.24,.6,23,true).position.set(0,0,-.12);for(let i=0;i<9;i++)cushion(pack,buoy,.24*cos(i*2.4),.18*sin(i*2.4),-.55+i*.11,.13,.12,.13);batch(pack)}
 box(g0,hull,0,0,.86,.9,.8,.2);box(g0,tape,0,0,.965,.7,.16,.012);strut(g0,steel,[0,.4,.8],[0,.62,.8],.018);hoop(g0,steel,0,.72,.8,.1,.009);strut(g0,steel,[0,.42,-.6],[0,.7,-.6],.014);ball(g0,orange,0,.71,-.6,.022);
 const grips=[-1,1].map(s=>{pipe(g0,steel,[[s*.3,.36,.86],[s*.32,.46,.86],[s*.31,.485,.74]],.024,false,14);return vec(s*.305,.6,.7)});pipe(g0,steel,[[-.31,.485,.74],[-.2,.49,.78],[0,.5,.8],[.2,.49,.78],[.31,.485,.74]],.02,false,24);for(const s of [-1,1]){limbTube(g0,dark,[[s*.31,.48,.73],[s*.305,.6,.7],[s*.3,.72,.665]],[.021,.023,.021],16,16);cyl(g0,orange,s*.3,.728,.663,.014,.012)}
 batch(base);batch(t0);turret.add(t0);batch(g0);gun.add(g0);batch(darts);
 // ---- Gantry over the stern, and on it the name.
 const A=group(F),G=GANTRY,top=deck+G.high;for(const s of [-1,1]){const foot=[s*G.wide,deck,G.z+.5],head=[s*(G.wide-.75),top,G.z-.35],back=[s*G.wide,deck,G.z-2.4];
  {const o=beam(A,paint,hypot(head[0]-foot[0],head[1]-foot[1],head[2]-foot[2]),.42,.5,.3,.34);o.position.set(...foot);o.lookAt(...head.map((v,i)=>2*foot[i]-v));}strut(A,steel,back,[lerp(foot[0],head[0],.62),lerp(deck,top,.62),lerp(foot[2],head[2],.62)],.1);box(A,steel,foot[0],deck+.06,foot[2],.8,.12,.9);box(A,steel,back[0],deck+.05,back[2],.5,.1,.5);for(let i=0;i<9;i++){const k=.1+i*.085;strut(A,chrome,[lerp(foot[0],head[0],k)-s*.32,lerp(deck,top,k),lerp(foot[2],head[2],k)],[lerp(foot[0],head[0],k)-s*.02,lerp(deck,top,k),lerp(foot[2],head[2],k)],.02)}
  // Blocks at the top, each with its own runner, and a lamp.
  cyl(A,steel,s*1.3,top-.55,G.z-.35,.28,.12,.28,24).rotation.z=PI/2;box(A,steel,s*1.3,top-.36,G.z-.35,.18,.4,.16);cushion(A,dark,s*1.75,top+.42,G.z-.7,.5,.2,.22);mesh(A,unitBox,flood,s*1.75,top+.42,G.z-.815,false).scale.set(.4,.13,.01);cushion(A,dark,s*1.75,top+.42,G.z,.5,.2,.22);mesh(A,unitBox,flood,s*1.75,top+.42,G.z+.115,false).scale.set(.4,.13,.01)}
 cushion(A,paint,0,top+.05,G.z-.35,5.1,.5,.56);for(const s of [-1,1])plate(A,'BEAST  CATCHER',0,top+.05,G.z-.35+s*.29,4.3,.42,'#d8981a','#15181a',84).rotation.y=s>0?0:PI;cyl(A,steel,0,top+.7,G.z-.35,.05,.9);cyl(A,ivory,0,top+1.2,G.z-.35,.34,.2,.3,28);ball(A,lamp,0,top+1.45,G.z-.35,.07);
 // ---- The drum, wound full, and the end of its net led over the gantry.
 const drum=group(root,0,deck+1.62,G.z-.9);{const D=group(null);for(const s of [-1,1]){cyl(D,paint,s*1.98,0,0,1.32,.1,1.32,40).rotation.z=PI/2;for(let i=0;i<8;i++){const a=i/8*TAU,o=box(D,steel,s*2.05,cos(a)*.66,sin(a)*.66,.05,1.2,.1);o.rotation.x=a}cyl(D,steel,s*2.15,0,0,.16,.3,.16,20).rotation.z=PI/2}
  const roll=mesh(D,new T.CylinderGeometry(1.06,1.06,3.8,48,14,true),netCloth(9,16));roll.rotation.z=PI/2;const P=roll.geometry.attributes.position;for(let i=0;i<P.count;i++){const k=1+.045*sin(P.getY(i)*9+atan2(P.getZ(i),P.getX(i))*5);P.setX(i,P.getX(i)*k);P.setZ(i,P.getZ(i)*k)}roll.geometry.computeVertexNormals();cyl(D,std(0x4c4433,1),0,0,0,.99,3.8,.99,40).rotation.z=PI/2;for(let i=0;i<22;i++){const a=i*2.4;cushion(D,buoy,-1.7+i*.162,cos(a)*1.1,sin(a)*1.1,.2,.2,.2)}batch(D);drum.add(D)}
 for(const s of [-1,1]){strut(F,steel,[s*2.32,deck,G.z-1.7],[s*2.2,deck+1.62,G.z-.9],.09);strut(F,steel,[s*2.32,deck,G.z-.1],[s*2.2,deck+1.62,G.z-.9],.09);box(F,steel,s*2.28,deck+1.62,G.z-.9,.2,.34,.36)}
 const over=drape(F,u=>[lerp(-1.75,1.75,u),deck+2.7,G.z-.7],u=>[lerp(-2.1,2.1,u),top-.24,G.z-.32],26,12,7,.16,[8,11]),down=drape(F,u=>[lerp(-2.1,2.1,u),top-.24,G.z-.38],u=>[lerp(-1.85,1.85,u),deck+4.1,G.z+1.25],26,12,7,.24,[8,9]);
 for(let i=0;i<13;i++){const u=i/12;cushion(F,buoy,lerp(-1.85,1.85,u),deck+4.02-.1*sin(u*PI*7),G.z+1.27+.2*sin(u*PI*7),.24,.2,.24)}pipe(F,rope,Array.from({length:13},(_,i)=>{const u=i/12;return [lerp(-1.85,1.85,u),deck+4.1,G.z+1.25+.2*sin(u*PI*7)]}),.035,false,60);
 // ---- A boom on either side, folded up. They stay where they are; the runners from their heads carry the edge of a net that is being closed.
 for(const s of [-1,1]){const z=1.2,b=group(F,s*(half-.28),deck+.9,z);b.rotation.z=-s*.09;box(F,steel,s*(half-.3),deck+.5,z,.5,1,.7);lattice(b,paint,0,0,0,11.5,.46,.2,13,.028);cyl(b,steel,0,11.6,0,.2,.1,.2,20).rotation.z=PI/2;strut(b,wire,[0,11.4,0],[-s*(half-1.6),8.2,GANTRY.z-z-.35],.02);strut(b,wire,[0,11.5,.1],[0,.3,.35],.014);ball(b,lamp,0,11.85,0,.06)}
 // Winches amidships, tyres along the side, life rings, bollards.
 for(const s of [-1,1]){const w=group(F,s*2.45,deck+.42,4.4);box(w,steel,0,-.3,0,.9,.22,1.1);cyl(w,paint,-.4,.06,0,.4,.07,.4,28).rotation.z=PI/2;cyl(w,paint,.4,.06,0,.4,.07,.4,28).rotation.z=PI/2;cyl(w,rope,0,.06,0,.29,.72,.29,28).rotation.z=PI/2;for(let i=0;i<9;i++)hoop(w,rope,-.32+i*.08,.06,0,.3,.04).rotation.y=PI/2;cyl(w,dark,s*.62,.06,0,.17,.34,.17,20).rotation.z=PI/2;
  for(const z of [-6.3,-5,2.5,4.2,5.9,7.6]){const e=group(F,s*(half*(z<-4?.9:1)+.12),.75,z);e.rotation.y=PI/2-s*(z<-4?.13:0);mesh(e,new T.TorusGeometry(.42,.17,12,28),rubber);for(const k of [-1,1])strut(F,ropeMat,[s*(half*(z<-4?.9:1)+.1),1.05,z+k*.16],[s*half*(z<-4?.86:.96),1.75,z+k*.1],.02)}
  const ring=hoop(F,orange,s*(half-.42),deck+.98,6.2,.36,.1);ring.rotation.y=PI/2;for(const z of [-4.4,7.4]){cyl(F,steel,s*(half-.75),deck+.24,z,.13,.48,.13,20);cyl(F,steel,s*(half-.75),deck+.48,z,.19,.06,.19,20)}
  const P=group(F,s*(half*.985+.035),1.12,-1.35);P.rotation.y=s*PI/2;plate(P,'BEAST CATCHER',0,0,0,5.6,.72,'#141a1d','#e8b21e',92)}
 const loose=[over,down];for(const o of loose)o.removeFromParent();batch(F);for(const o of loose)F.add(o);
 return {turret,gun,pack,darts,grips,drum,yaw:0,tip:0,kick:0,spin:0}
}
