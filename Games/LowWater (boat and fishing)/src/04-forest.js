// Vegetation. Every crown is modelled once from bough cards, then baked into an
// impostor atlas. Near trees use the model and far stands use its picture, so the
// silhouette never changes as the player approaches.
const TILES=6,nearTrees=[],nearCap=[260,420,520,640],nearReach=[70,105,140,170];
let atlas,grassMesh,fernMesh,coverAt=vec(1e6),treeIndex=new Map(),rockIndex=new Map();
// Texture whose empty texels carry the average leaf colour, so mipmaps do not darken the edges.
function leafTexture(w,h,draw,[r,g,b]){
 const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});draw(x,w,h);
 const src=x.getImageData(0,0,w,h).data,out=new Uint8Array(w*h*4);
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const s=(j*w+i)*4,d=((h-1-j)*w+i)*4,a=src[s+3];
  out[d]=a>8?src[s]:r;out[d+1]=a>8?src[s+1]:g;out[d+2]=a>8?src[s+2]:b;out[d+3]=a
 }
 const t=new T.DataTexture(out,w,h);t.colorSpace=T.SRGBColorSpace;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=8;t.needsUpdate=true;return t
}
const ink=(c,x,y,u,v,color,b)=>{c.strokeStyle=color;c.lineWidth=b;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()};
// Foliage fills u 0–.7, hanging moss .73–.85 and bark .88–1.
function foliage(kind){
 return leafTexture(1024,512,c=>{
  c.lineCap='round';
  if(kind==='needle'){
   // A bough: twigs to both sides with air between them, each one a brush of single needles, paler toward the young tips.
   const needles=(x,y,u,v,long,young)=>{const L=hypot(u-x,v-y),a=atan2(v-y,u-x),n=L/2.7|0;for(let k=1;k<=n;k++){const q=k/n,px=lerp(x,u,q),py=lerp(y,v,q),l=long*(1-.45*q*q)*(.8+.4*rand());for(const d of [-1,1]){const b=a+d*(.62+.4*rand()),lit=13+rand()*11+young*8+q*9;ink(c,px,py,px+cos(b)*l,py+sin(b)*l,`hsl(${92+rand()*44} ${20+rand()*18}% ${lit}%)`,1.1+rand()*.9)}}};
   ink(c,0,256,380,256,'#3b3020',9);ink(c,300,256,680,256,'#4a3a24',5);ink(c,0,254,640,254,'#5d4a31',2.4);
   for(let i=0;i<46;i++){
    const t=(i+.3)/46,x=12+t*650,side=i%2?1:-1,L=(1-t)*176+40*sin(t*PI)+20,a=.72+.3*rand(),u=x+cos(a)*L,v=256+side*sin(a)*L;
    ink(c,x,256,u,v,'#43361f',3-t*1.7);needles(x,256,u,v,13+5*rand(),t);
    // The longer twigs fork.
    if(L>72)for(const q of L>120?[.38,.58,.76]:[.5,.72]){const px=lerp(x,u,q),py=lerp(256,v,q),l=L*(1-q)*.62+9,b=a*side+(rand()<.5?-1:1)*.62;ink(c,px,py,px+cos(b)*l,py+sin(b)*l,'#43361f',1.6);needles(px,py,px+cos(b)*l,py+sin(b)*l,10,t+.4)}
   }
   needles(20,256,690,256,15,.3);for(let k=0;k<46;k++){const b=(rand()-.5)*1.5;ink(c,646+rand()*36,256+(rand()-.5)*6,672+cos(b)*40,256+sin(b)*32,`hsl(${92+rand()*30} 34% ${25+rand()*13}%)`,1.6)}
  }else{
   for(let i=0;i<26;i++){const a=rand()*TAU,r=rand()*225;ink(c,358,256,358+cos(a)*r*1.3,256+sin(a)*r,'#4b3a26',2+rand()*3)}
   for(let i=0;i<430;i++){
    const a=rand()*TAU,r=sqrt(rand()),x=358+cos(a)*r*318,y=256+sin(a)*r*228,s=kind==='cypress'?8+rand()*9:13+rand()*14;
    c.save();c.translate(x,y);c.rotate(rand()*TAU);
    const l=17+rand()*17+(i/430)*9;
    c.fillStyle=`hsl(${68+rand()*38} ${30+rand()*22}% ${l}%)`;
    c.beginPath();c.moveTo(-s,0);c.quadraticCurveTo(-s*.1,-s*.72,s,0);c.quadraticCurveTo(-s*.1,s*.72,-s,0);c.fill();
    c.strokeStyle=`hsl(70 30% ${l+9}%)`;c.lineWidth=1;c.beginPath();c.moveTo(-s,0);c.lineTo(s*.9,0);c.stroke();c.restore()
   }
  }
  for(let i=0;i<150;i++){
   const x=752+rand()*110;let y=0,u=x;const len=130+rand()*370;
   c.strokeStyle=`hsl(${70+rand()*24} 13% ${30+rand()*24}%)`;c.lineWidth=1.4+rand()*2.2;c.beginPath();c.moveTo(u,y);
   while(y<len){y+=16;u+=(rand()-.5)*7;c.lineTo(clamp(u,744,872),y)}c.stroke()
  }
  c.fillStyle=kind==='needle'?'#3b2f25':'#5a5146';c.fillRect(896,0,128,512);
  for(let i=0;i<900;i++){const y=rand()*512,x=896+rand()*128;c.fillStyle=rand()<.55?'#17110c88':'#a08f7848';c.fillRect(x,y,1+rand()*4,8+rand()*40)}
 },kind==='needle'?[38,50,30]:[74,84,36])
}
// Accumulates bent cards and tapered limbs that share one foliage texture.
function treeBuilder(){
 const P=[],N=[],U=[],C=[],I=[],q=vec(),n=vec();
 const push=(p,nn,u,v,c)=>{P.push(p.x,p.y,p.z);N.push(nn.x,nn.y,nn.z);U.push(u,v);C.push(c,c,c)};
 return {
  card(o,dir,side,len,wide,bend,nf,shade,rows=2,u0=0,u1=.7){
   const base=P.length/3;
   for(let i=0;i<=rows;i++){
    const t=i/rows;
    for(const s of [-1,1]){
     q.copy(o).addScaledVector(dir,len*t).addScaledVector(side,s*wide*.5);q.y-=bend*t*t*len;
     push(q,nf(q,n),lerp(u0,u1,t),s<0?.02:.98,shade(t))
    }
    if(i)I.push(base+i*2-2,base+i*2-1,base+i*2,base+i*2-1,base+i*2+1,base+i*2)
   }
  },
  strip(o,side,len,wide,shade){
   const base=P.length/3;n.set(0,.6,0).addScaledVector(side,.2).normalize();
   for(const y of [0,1])for(const s of [-1,1]){q.copy(o).addScaledVector(side,s*wide*.5);q.y-=len*y;push(q,n,s<0?.73:.85,1-y,shade)}
   I.push(base,base+1,base+2,base+1,base+3,base+2)
  },
  limb(a,b,r,r2,sides=7,shade=.8,flare=0){
   const d=b.clone().sub(a),x=vec(d.y,-d.x,.01).normalize(),z=x.clone().cross(d).normalize(),base=P.length/3,rows=flare?6:1;
   for(let j=0;j<=rows;j++)for(let i=0;i<=sides;i++){
    const t=j/rows,k=i/sides*TAU,rr=lerp(r,r2,t)*(1+flare*exp(-t*9)*(1+.42*cos(k*5)));
    n.copy(x).multiplyScalar(cos(k)).addScaledVector(z,sin(k));q.copy(a).addScaledVector(d,t).addScaledVector(n,rr);push(q,n,.885+.11*(i/sides),t*2%1.001,shade)
   }
   for(let j=0;j<rows;j++)for(let i=0;i<sides;i++){const k=base+j*(sides+1)+i;I.push(k,k+1,k+sides+1,k+1,k+sides+2,k+sides+1)}
  },
  done(){
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));
   g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setIndex(I);return g
  }
 }
}
function conifer(R,low,ragged){
 const b=treeBuilder(),W=22;
 b.limb(vec(0,-.04,0),vec(0,.97,0),.0125,.0012,7,.62);
 const soft=(q,n)=>n.set(q.x*3.2,.42+q.y*.2,q.z*3.2).normalize();
 for(let i=0;i<W;i++){
  const t=i/(W-1),y=low+(.985-low)*pow(t,.9),L0=R*pow(1-t,.76)+.013,count=t>.8?5:7,spin=rand()*TAU;
  for(let j=0;j<count;j++){
   if(rand()<ragged*(1-t))continue;
   const a=spin+(j+rand()*.6)*TAU/count,L=L0*(.74+rand()*.42),rise=lerp(-.24,.72,t**2)+(rand()-.5)*.16;
   const dir=vec(cos(a),rise,sin(a)).normalize(),o=vec(0,y+(rand()-.5)*.018,0),flat=vec(-sin(a),0,cos(a)),up=flat.clone().cross(dir);
   // Two sprays to a bough, one hanging a little to each side; no two boughs are equally light.
   const tone=.82+.36*rand();for(const roll of [-.62,.66])b.card(o,dir,flat.clone().multiplyScalar(cos(roll)).addScaledVector(up,sin(roll)),L,L*.62+.012,.2*(1-t),soft,k=>(.27+.82*k)*tone)
  }
 }
 b.card(vec(0,.93,0),vec(0,1,0),vec(1,0,0),.08,.05,0,soft,()=>1,1);
 return b.done()
}
function broadleaf(spread,cypress){
 const b=treeBuilder(),core=vec(0,cypress?.78:.6,0),limbs=cypress?9:7,nodes=[];
 const soft=(q,n)=>n.copy(q).sub(core).multiplyScalar(2.2).add(vec(0,.44,0)).normalize();
 b.limb(vec(0,-.04,0),vec(.012,cypress?.7:.42,.006),cypress?.026:.025,cypress?.012:.017,11,.8,cypress?1.9:.55);
 for(let i=0;i<limbs;i++){
  const a=i/limbs*TAU+rand()*.6,y0=cypress?.5+rand()*.24:.27+rand()*.17,r=spread*(.42+rand()*.34),y1=cypress?.74+rand()*.18:.45+rand()*.32;
  const from=vec(.008,y0,.004),to=vec(cos(a)*r,y1,sin(a)*r);b.limb(from,to,.0115,.0035,6,.7);nodes.push(to);
  if(cypress)for(let k=0;k<4;k++){const p=from.clone().lerp(to,.35+rand()*.65);b.strip(p,vec(cos(a+k),0,sin(a+k)),.09+rand()*.17,.045+rand()*.03,.75)}
 }
 nodes.push(vec(0,cypress?.93:.83,0),vec(.05,cypress?.86:.7,-.05));
 for(const o of nodes){
  const size=spread*(cypress?.36:.44)*(.8+rand()*.4);
  for(let k=0;k<17;k++){
   const d=vec(rand()-.5,(rand()-.38)*.8,rand()-.5).normalize(),p=o.clone().addScaledVector(d,size*(.35+rand()*.65)*(cypress?.8:1));p.y=min(.985,p.y);
   const side=vec(rand()-.5,rand()-.5,rand()-.5).cross(d).normalize(),dir=side.clone().cross(d).addScaledVector(d,.35).normalize(),w=size*(.95+rand()*.5);
   const depth=clamp(p.distanceTo(core)/(spread*.85),0,1);
   b.card(p.clone().addScaledVector(dir,-w*.6),dir,side,w*1.2,w,.1,soft,()=>.36+.72*depth**1.4,1)
  }
 }
 return b.done()
}
// Photograph each model from the side into one tile of a mipmapped, linear atlas.
function bakeAtlas(models){
 atlas?.dispose();
 atlas=new T.WebGLRenderTarget(512*TILES,1024,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter});
 atlas.texture.keep=true;atlas.scissorTest=true;
 const studio=new T.Scene(),old=renderer.getClearColor(col(0)),alpha=renderer.getClearAlpha(),shadows=renderer.shadowMap.enabled;
 renderer.shadowMap.enabled=false;
 models.forEach(({geo,map,wide,tint},i)=>{
  const cam=new T.OrthographicCamera(-wide/2,wide/2,1.01,-.012,-3,3),mat=new T.MeshBasicMaterial({map,vertexColors:true,alphaTest:.28,side:T.DoubleSide}),m=new T.Mesh(geo,mat);
  studio.add(m);cam.updateMatrixWorld();atlas.viewport.set(i*512,0,512,1024);atlas.scissor.set(i*512,0,512,1024);
  renderer.setClearColor(col(tint),0);renderer.setRenderTarget(atlas);renderer.clear();renderer.render(studio,cam);studio.remove(m);mat.dispose()
 });
 renderer.setRenderTarget(null);renderer.setClearColor(old,alpha);renderer.shadowMap.enabled=shadows
}
function reedTexture(short){
 return leafTexture(512,512,(c,w,h)=>{
  for(let i=0;i<(short?210:120);i++){
   const s=rand()*2-1,x=w*(.5+s*.27),dx=s*(short?96:80)+(rand()-.5)*46,y=(short?70+abs(s)*150:20)+rand()*(short?230:330);
   c.fillStyle=short?`hsl(${66+rand()*36} ${32+rand()*20}% ${17+rand()*22}%)`:`hsl(${53+rand()*38} 33% ${18+rand()*40}%)`;
   c.beginPath();c.moveTo(x-4,h);c.quadraticCurveTo(x,h*.66,x+dx,y);c.quadraticCurveTo(x+8,h*.72,x+5,h);c.fill()
  }
 },[78,86,38])
}
function fernTexture(){
 return leafTexture(512,256,c=>{
  c.lineCap='round';ink(c,0,128,500,128,'#4c4a22',5);
  for(let i=0;i<46;i++){
   const t=i/46,x=26+t*470,L=pow(sin(PI*(.12+t*.88)),.8)*112+3;
   for(const s of [-1,1]){
    c.fillStyle=`hsl(${78+rand()*24} ${36+rand()*14}% ${18+rand()*13+t*6}%)`;
    c.beginPath();c.moveTo(x-6,128);c.quadraticCurveTo(x+L*.2,128+s*L*.55,x+L*.42,128+s*L);c.quadraticCurveTo(x+L*.36,128+s*L*.4,x+7,128);c.fill()
   }
  }
 },[64,82,34])
}
function instances(geo,mat,list,sh=false){
 const o=new T.InstancedMesh(geo,mat,list.length),dummy=new T.Object3D();
 list.forEach(([x,y,z,w,h,d,a,c,b=0],i)=>{
  dummy.position.set(x,y,z);dummy.rotation.set(b,a,0);dummy.scale.set(w,h,d);dummy.updateMatrix();
  o.setMatrixAt(i,dummy.matrix);if(c)o.setColorAt(i,c);
 });
 o.computeBoundingSphere();o.castShadow=sh;o.receiveShadow=true;world.add(o);return o
}
// Crossed cards. Normals lean outward and up so both halves of a crown take the same light.
function crossCards(planes,wide=1,rows=1,up=.75){
 const P=[],N=[],U=[],I=[];
 for(let k=0;k<planes;k++){
  const a=k*PI/planes,base=P.length/3;
  for(let j=0;j<=rows;j++)for(const s of [-1,1]){
   P.push(cos(a)*s*wide/2,j/rows,sin(a)*s*wide/2);const l=hypot(up,.8);N.push(cos(a)*s*.8/l,up/l,sin(a)*s*.8/l);U.push((s+1)/2,j/rows)
  }
  for(let j=0;j<rows;j++){const b=base+j*2;I.push(b,b+1,b+2,b+1,b+3,b+2)}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setIndex(I);return g
}
function boulder(){
 // Weld the icosahedron so noise-displaced stone shades smoothly instead of in facets.
 const src=new T.IcosahedronGeometry(1,3).attributes.position,seen=new Map(),P=[],I=[];
 for(let i=0;i<src.count;i++){
  const x=src.getX(i),y=src.getY(i),z=src.getZ(i),k=round(x*1e3)+','+round(y*1e3)+','+round(z*1e3);
  if(!seen.has(k)){
   seen.set(k,P.length/3);
   const r=.7+.44*n2(x*1.7+z+9,y*1.9+4)+.24*abs(n2(x*4+3,z*4+y*3+7)-.5)-.1*n2(x*9+31,y*9+z*7);
   P.push(clamp(x*r,-.8,.84),clamp(y*r,-.72,.72),clamp(z*r,-.86,.8))
  }
  I.push(seen.get(k))
 }
 return geometry(P,I)
}
const seasonal='if(uSeason==2.)diffuseColor.rgb*=vec3(2.7,.8,.3);if(uSeason==0.)diffuseColor.rgb*=vec3(1.1,1.16,.9);';
const frosted='if(uSeason==3.)gl_FragColor.rgb+=vec3(.2,.22,.23)*smoothstep(.45,.8,cf)*(1.-uNight)*(1.-uStorm*.6);';
function makeForest(){
 groves=[];props=[];nearTrees.length=0;treeIndex=new Map();rockIndex=new Map();coverAt.set(1e6,0,0);
 const wet=region===2,needle=foliage('needle'),leaf=foliage(wet?'cypress':'leaf');
 const models=wet?
  [0,1,2,3,4,5].map(i=>({geo:broadleaf(.27+i*.022,i<5),map:leaf,wide:i<5?.86:.92,tint:0x4a5424,leafy:true})):
  [[.2,.15,.05],[.155,.19,.12],[.23,.13,.03],[.18,.26,.24]].map(a=>({geo:conifer(...a),map:needle,wide:.56,tint:0x26321e})).concat([.34,.29].map(s=>({geo:broadleaf(s,false),map:leaf,wide:1.02,tint:0x4a5424,leafy:true})));
 bakeAtlas(models);
 const crownMat=decorate(new T.MeshLambertMaterial({map:atlas.texture,side:T.DoubleSide,alphaTest:.34,alphaToCoverage:true}),`
  vTile=aTile;vGone=smoothstep(uNear-16.,uNear,distance((modelMatrix*vec4(instanceMatrix[3].xyz,1.)).xz,uEye.xz));
  vMapUv=vec2((uv.x*.984+.008+aTile)/${TILES}.,uv.y);
  transformed.x+=.03*uv.y*uv.y*sin(instanceMatrix[3].x+uTime*(1.2+uWind))*uWind;
  if(vGone<=0.)transformed*=0.;`,`
  {vec2 tx=dFdx(vMapUv)*vec2(${512*TILES}.,1024.),ty=dFdy(vMapUv)*vec2(${512*TILES}.,1024.);
  diffuseColor.a*=1.+max(0.,.5*log2(max(dot(tx,tx),dot(ty,ty))))*.24;}
  if(vGone<=ign(gl_FragCoord.xy))discard;
  if(vTile>${wet?-1:3}.5){${seasonal}}`,frosted,'varying float vTile,vGone;',{vhead:'attribute float aTile;varying float vTile,vGone;',soft:true});
 models.forEach(({geo,map,leafy},i)=>{
  const m=decorate(new T.MeshLambertMaterial({map,vertexColors:true,side:T.DoubleSide,alphaTest:.3,alphaToCoverage:true}),`
   vGone=smoothstep(uNear-16.,uNear,distance(instanceMatrix[3].xz,uEye.xz));
   transformed.xz+=(.01+.02*uWind)*uWind*position.y*position.y*vec2(sin(uTime*1.3+instanceMatrix[3].x),cos(uTime*1.1+instanceMatrix[3].z));
   transformed.y+=.004*uWind*sin(uTime*4.+position.x*40.+instanceMatrix[3].z)*length(position.xz)*8.;`,
   `if(vGone>ign(gl_FragCoord.xy))discard;diffuseColor.rgb*=1.12;${leafy?seasonal:''}`,frosted,'varying float vGone;',{vhead:'varying float vGone;',soft:true});
  const o=new T.InstancedMesh(geo,m,640);o.setColorAt(0,col(1));o.count=0;o.frustumCulled=false;o.castShadow=o.receiveShadow=true;world.add(o);nearTrees.push(o)
 });
 const reedMat=decorate(new T.MeshLambertMaterial({map:reedTexture(false),side:T.DoubleSide,alphaTest:.36,alphaToCoverage:true}),`transformed.x+=.05*uv.y*uv.y*sin(instanceMatrix[3].x*3.+uTime*(1.2+uWind))*(.4+uWind);`,'',frosted,'',{soft:true});
 const rockMat=stoneMaterial(0xffffff),rockG=boulder(),reedG=crossCards(2,1,2),crownG=crossCards(2);
 const buckets=new Map(),canopy=new Uint8Array(HALF*HALF);
 function section(x,z){
  const a=floor(x/256),b=floor(z/256),id=a+b*90;
  if(!buckets.has(id))buckets.set(id,{x:(a+.5)*256,z:(b+.5)*256,trees:[],reeds:[],rocks:[]});
  return buckets.get(id)
 }
 const clear=(x,z)=>hypot(x+96,z+103)<10||abs(x)<8&&z<34&&z>0||hypot(x-falls.x,z-falls.z)<24||bases.some(b=>b.on!=='deep'&&abs(x-b.x)<40&&hypot(x-b.x,z-b.z)<b.r+(b.on==='rock'?14:7));
 function plant(x,z,h,size){
  if(clear(x,z)||h<.4||region===5||region===3&&rand()>.05)return;
  if(abs(terrain(x+3,z)-terrain(x-3,z))+abs(terrain(x,z+3)-terrain(x,z-3))>11)return;
  const leafy=wet||rand()<(region===1?.014:.075),v=wet?floor(rand()*6):leafy?4+floor(rand()*2):floor(rand()*4);
  if(region===3)size*=.42;else if(!leafy)size*=1.12;
  const tone=.62+rand()*.72,warm=.72+rand()*.32,tree=[x,h-.35,z,size*(.86+rand()*.3),size,rand()*PI,tone*1.02,tone,tone*warm,v];
  section(x,z).trees.push(tree);
  const cell=floor(x/32)+floor(z/32)*4096;if(!treeIndex.has(cell))treeIndex.set(cell,[]);treeIndex.get(cell).push(tree);
  const r=size*(leafy?.33:.17)/2+.6,u=(x-gridX)/2,w=(z-gridZ)/2;
  for(let j=max(0,floor(w-r));j<=min(HALF-1,w+r);j++)for(let i=max(0,floor(u-r));i<=min(HALF-1,u+r);i++){
   const k=i+j*HALF;canopy[k]=min(255,canopy[k]+max(0,1-hypot(i+.5-u,j+.5-w)/r)*210)
  }
 }
 const addRock=(x,y,z,s)=>{
  const c=col(region===3?0xc27a52:region===5?0x4f4c4d:0x7d776b).multiplyScalar(.6+rand()*.55);
  // Rocks near the waterline are remembered, so that animals do not stand inside them.
  if(s>.45&&y<3.5&&y>-1.5){const k=floor(x/32)+floor(z/32)*4096;if(!rockIndex.has(k))rockIndex.set(k,[]);rockIndex.get(k).push([x,z,s,y])}
  section(x,z).rocks.push([x,y,z,s,s*(.5+rand()*.58),s*(.76+rand()*.6),rand()*TAU,c,rand()*.48-.24])
 };
 for(let i=0;i<200000;i++){
  const x=(rand()*2-1)*(LAKE.r+400),z=LAKE.z+(rand()*2-1)*(LAKE.r+440),h=terrain(x,z);
  if(h<-3||h>210||abs(x)<10&&z>0&&z<38)continue;
  if(h>.56&&h<146&&n2(x*.011,z*.011)>.12)plant(x,z,h,(8+rand()*16)*(wet?.95:1));
  if(h<22&&rand()<.48&&!clear(x,z))addRock(x,h,z,.38+rand()*3.3)
 }
 for(let i=0;i<104000;i++){
  const x=(rand()*2-1)*(LAKE.r+260),z=LAKE.z+(rand()*2-1)*(LAKE.r+170),h=terrain(x,z);
  if(clear(x,z)||abs(h)>5)continue;
  addRock(x,h,z,.38+rand()**2*3.1);
  if(h<2&&h>-.75)for(let j=0;j<9;j++){
   const a=x+rand()*14-7,b=z+rand()*14-7,H=terrain(a,b),size=.3+rand()**2*1.6;if(abs(a)<9&&b>15&&b<32)continue;
   section(a,b).reeds.push([a,H-.06,b,size,size,size,rand()*PI,col(region===3?0xfda658:0xbbaa79)])
  }
 }
 for(let i=0;i<1700;i++){
  const x=(rand()<.5?1:-1)*(6.7+rand()*85),z=rand()*70-36,h=terrain(x,z);if(abs(x)<9&&z>15&&z<32)continue;
  if(h>.47&&i%5===0)plant(x,z,h,9+rand()*19);
  if(h>-3&&h<4)addRock(x,h,z,rand()**2*1.79+.08);
  if(h>-.75&&h<1.1)for(let k=0;k<6;k++)section(x,z).reeds.push([x+rand(),h-.07,z+rand(),.7,.2+rand()*1.6,.7,rand()*PI,col(0xfae6a0)]);
 }
 for(const {x,z,trees,reeds,rocks} of buckets.values()){
  const add=(o,range)=>groves.push({o,x,z,count:o.count,range});
  if(trees.length){
   const g=new T.BufferGeometry();for(const k of ['position','normal','uv'])g.setAttribute(k,crownG.attributes[k]);g.setIndex(crownG.index);
   g.setAttribute('aTile',new T.InstancedBufferAttribute(Float32Array.from(trees,t=>t[9]),1));
   add(instances(g,crownMat,trees.map(([x,y,z,w,h,a,r,gg,b,v])=>[x,y,z,w*models[v].wide,h,w*models[v].wide,a,col(0).setRGB(r,gg,b)])),0)
  }
  if(reeds.length)add(instances(reedG,reedMat,reeds),300);
  if(rocks.length)add(instances(rockG,rockMat,rocks),735)
 }
 shared.uCanopy.value.dispose();
 const t=shared.uCanopy.value=new T.DataTexture(canopy,HALF,HALF,T.RedFormat);t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.needsUpdate=true;
 // A submerged bed the lure camera can actually pass through.
 const weed=[],stone=[];
 for(let k=0;k<5200;k++){
  const x=rand()*183-82,z=rand()*156-140,h=terrain(x,z);if(h>-.42)continue;
  if(k%3)weed.push([x,h-.17,z,1.3,1.1+rand()*2.8,1.3,rand()*PI,col(0x77b199)]);
  else stone.push([x,h,z,.3+rand()*.5,.32,.3+rand()*.6,rand()*PI,col(0x687566)])
 }
 instances(reedG,reedMat,weed);instances(rockG,rockMat,stone);
 makeCover();makeLawn()
}
// Grass and ferns live only around the viewer. A hash of each cell fixes their places.
function makeCover(){
 const swayed=`float far=distance(instanceMatrix[3].xz,uEye.xz);transformed*=1.-smoothstep(46.,66.,far);transformed.xz+=(.05+.16*uWind)*uv.y*uv.y*vec2(sin(uTime*1.7+instanceMatrix[3].x*.7),cos(uTime*1.3+instanceMatrix[3].z*.6))*.5;`;
 const mat=(map,a)=>decorate(new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:a,alphaToCoverage:true}),swayed,'if(uSeason==2.)diffuseColor.rgb*=vec3(1.5,1.05,.6);',frosted,'',{soft:true});
 grassMesh=new T.InstancedMesh(crossCards(3,1,2,2.2),mat(reedTexture(true),.3),9000);
 const b=treeBuilder(),up=(q,n)=>n.set(q.x*.5,1,q.z*.5).normalize();
 for(let i=0;i<9;i++){const a=i/9*TAU+rand()*.4,rise=.55+rand()*.6;b.card(vec(0,.02,0),vec(cos(a),rise,sin(a)).normalize(),vec(-sin(a),0,cos(a)),.85+rand()*.3,.34,.62,up,t=>.5+.5*t,4,0,1)}
 fernMesh=new T.InstancedMesh(b.done(),mat(fernTexture(),.34),1100);
 for(const o of [grassMesh,fernMesh]){o.setColorAt(0,col(1));o.count=0;o.frustumCulled=false;o.receiveShadow=true;world.add(o)}
}
const _m=new T.Matrix4(),_q=new T.Quaternion(),_y=vec(0,1,0),_p=vec(),_s=vec(),_c=col(0);
function placeCover(eye){
 coverAt.copy(eye);const v=prefs.vegetation,reach=nearReach[v],cap=nearCap[v],used=nearTrees.map(()=>0);shared.uNear.value=reach;
 const put=(o,i,x,y,z,a,w,h,d,r,g,b)=>{o.setMatrixAt(i,_m.compose(_p.set(x,y,z),_q.setFromAxisAngle(_y,a),_s.set(w,h,d)));o.setColorAt(i,_c.setRGB(r,g,b))};
 const R=reach+14,found=[];
 for(let j=floor((eye.z-R)/32);j<=floor((eye.z+R)/32);j++)for(let i=floor((eye.x-R)/32);i<=floor((eye.x+R)/32);i++)for(const t of treeIndex.get(i+j*4096)||[]){
  const d=hypot(t[0]-eye.x,t[2]-eye.z);if(d<R)found.push([d,t])
 }
 if(found.length>cap){found.sort((a,b)=>a[0]-b[0]);shared.uNear.value=max(34,found[cap][0]-12);found.length=cap}
 for(const [,[x,y,z,w,h,a,r,g,b,k]]of found)put(nearTrees[k],used[k]++,x,y,z,a,w,h,w,r,g,b);
 nearTrees.forEach((o,i)=>{o.count=used[i];o.instanceMatrix.needsUpdate=true;o.instanceColor.needsUpdate=true;o.visible=used[i]>0});
 const S=[2.9,2,1.5,1.25][v],lim=[1400,3600,6800,9000][v],ex=floor(eye.x/S),ez=floor(eye.z/S),n=ceilTo(66/S);let gc=0,fc=0;
 if(region!==5&&eye.y<150)for(let j=-n;j<=n;j++)for(let i=-n;i<=n;i++){
  if(i*i+j*j>n*n)continue;
  const cx=ex+i,cz=ez+j,k=((cx*73856093)^(cz*19349663))&65535,h1=lut[k],h2=lut[(k+977)&65535],h3=lut[(k+4211)&65535],x=(cx+h1)*S,z=(cz+h2)*S;
  const y=terrain(x,z);if(y<.42||y>90)continue;
  const lush=n2(x*.031+5,z*.031);if(lush<(region===3?.66:.2)||lodges.some(l=>within({x,z},l,l.house?2.1:.5)))continue;
  if(abs(terrain(x+1.5,z)-y)+abs(terrain(x,z+1.5)-y)>2.6)continue;
  const tone=.66+h3*.55,dry=region===3?1.9:1.05+.5*n2(x*.05,z*.05+40);
  if(h3>.86&&region!==3&&region!==1&&fc<1100){const s=.6+h1*.75;put(fernMesh,fc++,x,y-.03,z,h2*TAU,s,s,s,tone,tone,tone)}
  else if(gc<lim&&(!v||h2>.55)){const s=.7+h1*.6,t=.28+h3*.5*(.5+lush);put(grassMesh,gc++,x,y-.05,z,h2*TAU,s,t,s,tone*dry*.72,tone*.86,tone*.62)}
 }
 for(const [o,c]of [[grassMesh,gc],[fernMesh,fc]]){o.count=c;o.visible=c>0;o.instanceMatrix.needsUpdate=true;o.instanceColor.needsUpdate=true}
}
const ceilTo=Math.ceil;
function cull(thumbnail=false){
 const pos=camera.position,reach=[1280,1740,2250,2830][prefs.distance]*farReach();shared.uEye.value.copy(pos);
 if(!thumbnail){
  tendLawn();if(dist(pos,coverAt)>7||coverAt.v!==prefs.vegetation){placeCover(pos);coverAt.v=prefs.vegetation}
 }
 // Far tiles are drawn with fewer triangles, and so is ground too deep to be seen from above.
 const plain=[420,560,700,900][prefs.distance]*farReach();
 for(const b of terrainChunks){const d=dist(pos,b);b.obj.visible=d<(b.far?reach*1.6+2100:reach*1.35);b.obj.geometry=d>plain*(b.far?1.6:1)||b.deep&&!under?b.coarse:b.fine}
 for(const b of groves){
  const r=dist(pos,b);
  b.o.visible=r<(b.range?b.range*farReach():reach);
  b.o.count=r<390?b.count:Math.ceil(b.count*[.31,.57,.84,1][prefs.vegetation])
 }
 for(const p of props)p.o.visible=dist(p,pos)<p.range*farReach()
}
