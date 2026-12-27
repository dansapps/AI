// The lakeside lodge: timber shell, hearth, chart table, aquarium, rod rack and trophy wall.
let lodgeInside,hearthLight;
const cabin=std(0xffffff,.82,0,{map:oak,bumpMap:oak,bumpScale:.5,vertexColors:true}),stoneMat=std(0xffffff,.93,0,{bumpMap:noiseMap,bumpScale:1.4,vertexColors:true}),leather=std(0x5a3322,.52,0,{bumpMap:noiseMap,bumpScale:.35});
for(const m of [cabin,stoneMat,leather])m.keep=true;
// A board whose grain follows its longest side, each one cut from a different part of the log.
function timber(p,x,y,z,w,h,d,tone=0xb39674,m=cabin){
 const g=new T.BoxGeometry(w,h,d),a=g.attributes,ax=w>=h&&w>=d?0:h>=d?1:2,off=rand()*9,o2=rand(),c=col(tone).multiplyScalar(.8+rand()*.36),C=[];
 for(let i=0;i<a.position.count;i++){
  const q=[a.position.getX(i),a.position.getY(i),a.position.getZ(i)],n=[abs(a.normal.getX(i)),abs(a.normal.getY(i)),abs(a.normal.getZ(i))].findIndex(v=>v>.5),r=[0,1,2].filter(k=>k!==n);
  const u=r.includes(ax)?ax:r[0],v=r.find(k=>k!==u);a.uv.setXY(i,q[u]/2.6+off,q[v]/.62+o2);C.push(c.r,c.g,c.b)
 }
 g.setAttribute('color',new T.Float32BufferAttribute(C,3));return mesh(p,g,m,x,y,z)
}
// Boards of random length laid end to end along one axis.
function course(p,axis,from,to,make,len=3.2){
 let a=from;while(a<to-.05){let b=a+len*(.62+rand()*.7);if(to-b<.8)b=to;make((a+b)/2,b-a-.006);a=b}
}
let pillowGeo;
function cushion(p,m,x,y,z,w,h,d){
 if(!pillowGeo){pillowGeo=new T.SphereGeometry(1,28,20);const a=pillowGeo.attributes.position,k=v=>Math.sign(v)*pow(abs(v),.42);for(let i=0;i<a.count;i++)a.setXYZ(i,k(a.getX(i))*.5,k(a.getY(i))*.5,k(a.getZ(i))*.5);pillowGeo.computeVertexNormals();pillowGeo.keep=true}
 const o=mesh(p,pillowGeo,m,x,y,z);o.scale.set(w,h,d);return o
}
function framed(p,x,y,z,yaw,w,h,draw){
 const g=group(p,x,y,z);g.rotation.y=yaw;
 for(const s of [-1,1]){timber(g,0,s*(h/2+.03),0,w+.12,.06,.05,0x6d5440);timber(g,s*(w/2+.03),0,0,.06,h,.05,0x6d5440)}
 const t=mapTexture(512,round(512*h/w),draw);mesh(g,new T.PlaneGeometry(w,h),std(0xffffff,.42,0,{map:t}),0,0,.012,false);return t
}
// Period pictures of the valley before the reservoir was filled.
function valleyPhoto(k){
 return (c,w,h)=>{
  const r=rng(431+k*97),g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#d9c9a4');g.addColorStop(1,'#b59a6c');c.fillStyle=g;c.fillRect(0,0,w,h);
  for(let l=0;l<3;l++){c.fillStyle=['#a58f68','#7d6a4a','#584934'][l];c.beginPath();c.moveTo(0,h);for(let x=0;x<=w;x+=8)c.lineTo(x,h*(.34+l*.13)-fb(x*.012+l*9+k*5,l,4)*h*(.26-l*.06)+h*.1);c.lineTo(w,h);c.fill()}
  c.fillStyle='#40342a';
  if(k===0){c.fillRect(w*.46,h*.22,w*.07,h*.52);c.beginPath();c.moveTo(w*.45,h*.23);c.lineTo(w*.495,h*.06);c.lineTo(w*.54,h*.23);c.fill();c.fillStyle='#e8d8b0';c.beginPath();c.arc(w*.495,h*.31,w*.024,0,TAU);c.fill();c.fillStyle='#40342a'}
  for(let i=0;i<(k===2?0:16);i++){const x=r()*w,y=h*(.68+r()*.12),s=w*(.03+r()*.03);c.fillRect(x,y,s,s*.8);c.beginPath();c.moveTo(x-3,y);c.lineTo(x+s/2,y-s*.6);c.lineTo(x+s+3,y);c.fill()}
  if(k===1)for(let i=0;i<7;i++){const x=w*(.2+i*.09),y=h*.95;c.fillRect(x-7,y-h*.23,14,h*.23);c.beginPath();c.arc(x,y-h*.27,9,0,TAU);c.fill();c.fillRect(x-14,y-h*.305,28,5)}
  if(k===2){c.fillRect(0,h*.56,w,h*.07);for(let i=0;i<11;i++)c.fillRect(i*w/10,h*.56,9,h*.32);c.fillStyle='#8f7a55';c.fillRect(0,h*.86,w,h*.14)}
  for(let i=0;i<2600;i++){c.fillStyle=r()<.5?'#fff2':'#2a1a0a22';c.fillRect(r()*w,r()*h,1.5,1.5)}
  c.fillStyle='#efe3c4';c.fillRect(0,h*.9,w,h*.1);c.fillStyle='#3b2f22';c.font='italic 24px serif';c.textAlign='center';c.fillText(['Blackpine, market day, 1931','The survey crew, 1933','Dam road, the last winter'][k%3],w/2,h*.965)
 }
}
function lodge(){
 const p=group(world,0,1.28,24.2),q=lodgeInside=group(p),log=0xb39674,pale=0xcfb18a,deep=0x86694f;
 lodges.push({x:0,z:24.2,w:6,d:5,y:1.38,house:true},{x:0,z:18.1,w:6,d:1.1,y:1.38});
 for(let i=0;i<5;i++){timber(p,0,-.61+i*.144,-7.95+.31*i,3.8,.36,.33,pale);lodges.push({x:0,z:16.25+.31*i,w:1.9,d:.18,y:.85+.144*i})}
 // Floor and porch planks.
 box(p,dark,0,-.22,-.98,11.9,.5,12.3);
 for(let i=0;i<50;i++)course(p,'z',-7.18,5.2,(z,d)=>timber(p,-5.88+i*.24,.045,z,.234,.11,d,i%7===3?0x9a8166:0xb1977a));
 // Log walls. The lake front keeps wide windows on both sides of the door.
 for(let j=0;j<21;j++){
  const y=.2+j*.206;
  for(const s of [-1,1]){
   course(p,'z',-5.13,5.13,(z,d)=>timber(p,s*(5.92+.018*(j%2)),y,z,.2,.2,d,log),4.4);
   if(j<6||j>14)course(p,'x',1.19,6.05,(x,w)=>timber(p,s*x,y,-4.97,w,.2,.2,log),4)
  }
  course(p,'x',-6,6,(x,w)=>timber(p,x,y,4.98+.018*(j%2),w,.2,.18,log),4.6)
 }
 solids.push({x:0,z:29.14,w:6,d:.15});
 const pane=std(0xa9d0d2,.06,.1,{transparent:true,opacity:.13,side:T.DoubleSide,depthWrite:false});
 for(const s of [-1,1]){
  solids.push({x:s*5.9,z:24.2,w:.15,d:5},{x:s*3.67,z:19.21,w:2.46,d:.14});
  // Roof slab outside, boards on battens inside.
  box(p,0x333e3f,3.4*s,5.2,0,7.85,.24,14.6).rotation.z=-s*.33;
  for(let i=0;i<26;i++)course(q,'z',-7.1,7.1,(z,d)=>{const t=.15+i*.3,o=timber(q,s*(t*cos(.33)),6.17-t*sin(.33),z,.292,.05,d,0xa1866a);o.rotation.z=-s*.33},5);
  for(let k=0;k<5;k++)timber(p,s*(1.22+k*1.17),2.16,-4.97,.12,4.38,.2,deep);
  for(const y of [1.34,2.2,3.2])timber(p,s*3.62,y,-4.97,4.76,.1,.2,deep);
  box(p,pane,s*3.62,2.27,-4.97,4.7,1.9,.012).castShadow=false;
  for(const a of [1.38,5.74]){timber(p,a*s,2.24,-6.58,.18,4.44,.18,deep);lantern(p,a*s,1.93,-6.78)}
  timber(p,3.07*s,5.21,-6.56,6.66,.25,.3,deep).rotation.z=-s*.33;
  for(let k=-2;k<=2;k++)timber(q,3.05*s,5.0,k*2.2,6.3,.2,.14,deep).rotation.z=-s*.33;
 }
 for(let k=0;k<10;k++)for(const z of [-4.97,4.98])timber(p,0,4.49+k*.194,z,12-k*1.21,.192,.2,log);
 timber(q,0,6.0,0,.2,.26,10,deep);
 for(let k=-2;k<=2;k++){timber(q,0,4.2,k*2.2,11.7,.24,.2,deep);timber(q,0,5.1,k*2.2,.18,1.7,.16,deep)}
 plate(p,'LOWWATER  •  LODGE',0,3.42,-5.13,3.5,.69,'#1c3535').rotation.y=PI;
 // Chart table.
 solids.push({x:0,z:24.2,w:1.5,d:.86});
 for(let i=0;i<5;i++)timber(q,0,.99,-.68+i*.34,3,.07,.334,pale);
 for(const s of [-1,1]){for(const d of [-1,1])timber(q,s*1.32,.53,d*.62,.13,.86,.13,deep);timber(q,s*1.32,.36,0,.09,.1,1.15,deep);timber(q,0,.88,s*.66,2.55,.13,.05,deep)}timber(q,0,.36,0,2.6,.1,.09,deep);
 for(const [x,z,a,l]of [[-1.12,.62,.1,.74],[-1.2,.7,.05,.68]]){const o=rod(q,ivory,[x-l/2*cos(a),1.066,z+l/2*sin(a)],[x+l/2*cos(a),1.066,z-l/2*sin(a)],.034,.034,18);o.castShadow=true}
 cyl(q,brass,1.24,1.04,-.42,.085,.035,.085,32);cyl(q,ivory,1.24,1.06,-.42,.074,.006,.074,32);const needle=box(q,orange,1.24,1.067,-.42,.012,.004,.12);needle.rotation.y=.02;
 cyl(q,std(0x39595a,.5),1.2,1.085,.44,.048,.115,.05,22);cyl(q,0x24160d,1.2,1.137,.44,.043,.014,.043,18);const ear=hoop(q,std(0x39595a,.5),1.26,1.085,.44,.032,.009);ear.rotation.y=.4;
 rod(q,0xc99434,[.72,1.034,.55],[.9,1.034,.47],.006);
 // Woven rug.
 const rug=mapTexture(512,360,c=>{
  c.fillStyle='#5b2a22';c.fillRect(0,0,512,360);for(const [i,k]of [[12,'#d5b98a'],[20,'#21393b'],[44,'#b0763a'],[52,'#5b2a22']]){c.fillStyle=k;c.fillRect(i,i,512-2*i,360-2*i)}
  for(let j=0;j<5;j++)for(let i=0;i<9;i++){const x=256+(i-4)*48,y=180+(j-2)*48;for(const [s,k]of [[22,'#d5b98a'],[16,'#21393b'],[9,'#b0763a']]){c.fillStyle=k;c.beginPath();c.moveTo(x,y-s);c.lineTo(x+s,y);c.lineTo(x,y+s);c.lineTo(x-s,y);c.fill()}}
  for(let y=0;y<360;y+=3){c.fillStyle='rgba(0,0,0,.13)';c.fillRect(0,y,512,1)}for(let i=0;i<9000;i++){c.fillStyle=rand()<.5?'rgba(255,240,210,.07)':'rgba(0,0,0,.09)';c.fillRect(rand()*512,rand()*360,2,2)}
 });
 const carpet=mesh(q,new T.PlaneGeometry(5.4,3.6),std(0xffffff,.97,0,{map:rug}),0,.106,.05,false);carpet.rotation.x=-PI/2;
 // Fieldstone chimney and hearth on the west wall.
 solids.push({x:-5.3,z:25.6,w:.68,d:1.4});
 const rocks=[0,1,2].map(()=>{const g=boulder(),n=g.attributes.position.count;return {g,n}}),stone=(x,y,z,w,h,d)=>{
  const {g,n}=rocks[floor(rand()*3)],o=g.clone(),c=col([0x8f8577,0x77716a,0xa29380,0x6b6660,0x8c7a66][floor(rand()*5)]).multiplyScalar(.75+rand()*.4);
  o.setAttribute('color',new T.Float32BufferAttribute(Array.from({length:n*3},(_,i)=>[c.r,c.g,c.b][i%3]),3));o.setAttribute('uv',new T.Float32BufferAttribute(Array.from({length:n*2},(_,i)=>o.attributes.position.array[floor(i/2)*3+(i%2?1:2)]*.4),2));
  const m=mesh(q,o,stoneMat,x,y,z);m.scale.set(d/1.5,h/1.34,w/1.5);m.rotation.set((rand()-.5)*.16,(rand()-.5)*.2,(rand()-.5)*.1)
 };
 box(q,0x3b3733,-5.52,2.6,1.4,.62,5.1,2.5);box(q,0x100d0b,-5.2,.62,1.4,.08,.98,1.2);
 for(let y=.22,j=0;y<5;j++){
  const h=.25+rand()*.09,wide=y<2?1.35:1.08;let z=1.4-wide;
  while(z<1.4+wide-.08){const w=min(.3+rand()*.26,1.4+wide-z);if(!(y<1.12&&z+w>.86&&z<1.94))stone(-5.17+(y<2?0:.06),y+h/2-.12,z+w/2,w*1.06,h*1.1,.42);z+=w}y+=h*.95
 }
 for(let i=0;i<8;i++)stone(-4.62,.14,.2+i*.345,.38,.17,.74);
 timber(q,-4.95,1.74,1.4,.52,.16,3,deep);for(const s of [-1,1])timber(q,-5.02,1.56,1.4+s*1.1,.3,.24,.14,deep);
 for(const [a,b,r]of [[[-5.0,.27,1.0],[-5.05,.29,1.82],.062],[[-4.86,.28,1.72],[-5.12,.3,1.06],.055],[[-5.0,.4,1.12],[-5.08,.38,1.74],.05]]){rod(q,0x2a1a11,a,b,r,r*.9,10);ball(q,flat(0xff5a14),(a[0]+b[0])/2+.02,(a[1]+b[1])/2-.03,(a[2]+b[2])/2,.05,.02,.2)}
 const flame=new T.ShaderMaterial({uniforms:shared,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
  vertexShader:'varying vec2 vU;varying float vK;void main(){vU=uv;vK=modelMatrix[3].z+modelMatrix[0].x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:glCommon+`varying vec2 vU;varying float vK;void main(){float n=texture(uNoise,vec2(vU.x*.42+vK,vU.y*.24-uTime*.42)).r,m=texture(uNoise,vec2(vU.x*.9-vK,vU.y*.5-uTime*.71)).a;
   float s=(1.-vU.y*1.08)-pow(abs(vU.x-.5)*2.,2.)*.85+(n-.5)*1.15+(m-.5)*.4,a=smoothstep(.1,.62,s)*smoothstep(0.,.08,vU.y);gl_FragColor=vec4(mix(vec3(2.6,.42,.03),vec3(4.2,2.3,.55),smoothstep(.3,1.,s)),a*.8);}`});
 for(let i=0;i<3;i++){const f=mesh(q,new T.PlaneGeometry(.86,.84),flame,-5.02+i*.05,.74,1.4+(i-1)*.12,false);f.rotation.y=PI/2+(i-1)*.5}
 // Mantel clock, stopped with the valley's.
 const face=mapTexture(128,128,c=>{c.fillStyle='#efe0bd';c.fillRect(0,0,128,128);c.translate(64,64);c.fillStyle='#2b2018';for(let i=0;i<12;i++){c.fillRect(-2,-58,4,i%3?7:12);c.rotate(PI/6)}for(const [a,l,w]of [[(6+17/60)/12,30,6],[17/60,46,4]]){c.save();c.rotate(TAU*a);c.fillRect(-w/2,-l,w,l+7);c.restore()}});
 timber(q,-4.93,2.0,1.4,.2,.36,.4,0x8d4f2c);cyl(q,brass,-4.82,2.02,1.4,.142,.02,.142,32).rotation.z=PI/2;const dial=mesh(q,new T.CircleGeometry(.13,32),std(0xffffff,.4,0,{map:face}),-4.806,2.02,1.4,false);dial.rotation.y=PI/2;
 lantern(q,-4.95,1.85,2.5);cyl(q,std(0x3d5a52,.3),-4.95,1.93,.42,.07,.22,.045,18);
 for(let i=0;i<9;i++)rod(q,cedar,[-4.7+rand()*.12,.2+(i%3)*.13,3.0+floor(i/3)*.14],[-5.55,.2+(i%3)*.13,3.0+floor(i/3)*.14],.062,.06,9);
 // Two worn leather chairs face the fire.
 for(const [x,z,a]of [[-3.0,.35,-1.95],[-3.05,2.5,-1.18]]){
  const c=group(q,x,.1,z);c.rotation.y=a;solids.push({x,z:24.2+z,w:.36,d:.36});
  cushion(c,leather,0,.33,0,.78,.24,.72);cushion(c,leather,0,.47,-.03,.6,.18,.62);const b=cushion(c,leather,0,.78,.34,.78,.86,.22);b.rotation.x=.2;for(const s of [-1,1]){cushion(c,leather,s*.4,.5,0,.18,.42,.76);for(const d of [-1,1])timber(c,s*.31,.11,d*.27,.07,.22,.07,deep)}
 }
 timber(q,-3.35,.56,1.44,.5,.05,.5,pale);for(const s of [-1,1])for(const d of [-1,1])timber(q,-3.35+s*.19,.32,1.44+d*.19,.05,.46,.05,deep);
 box(q,0x274347,-3.36,.605,1.42,.24,.045,.17).rotation.y=.4;box(q,0x7c3527,-3.35,.645,1.43,.22,.035,.16).rotation.y=.15;
 // Hanging lamp over the table.
 rod(q,dark,[0,4.1,0],[0,3.26,0],.012);cyl(q,std(0x2c4a45,.4,.3,{side:T.DoubleSide}),0,3.12,0,.44,.26,.1,32);ball(q,litGlass,0,3.02,0,.085);
 // Aquarium: planted, with driftwood, gravel, moving light and a stream of air.
 solids.push({x:4.95,z:25.7,w:.81,d:2.2});
 timber(q,4.95,.98,1.5,1.5,.1,4.5,deep);timber(q,4.95,3.02,1.5,1.5,.16,4.5,deep);
 for(let i=0;i<6;i++){timber(q,4.25,.52,-.34+i*.735,.05,.8,.7,0x9b7d60);ball(q,brass,4.21,.6,-.34+i*.735+(i%2?-.24:.24),.022)}box(q,dark,5.0,.52,1.5,1.36,.84,4.36);
 const deepTone=mapTexture(8,256,c=>{const g=c.createLinearGradient(0,0,0,256);g.addColorStop(0,'#4fb3ac');g.addColorStop(.4,'#1d6a70');g.addColorStop(1,'#082a33');c.fillStyle=g;c.fillRect(0,0,8,256)});
 const back=mesh(q,new T.PlaneGeometry(4.34,1.94),decorate(std(0xffffff,.9,0,{map:deepTone,emissive:0xffffff,emissiveMap:deepTone,emissiveIntensity:.62}),'','','gl_FragColor.rgb+=vec3(.1,.34,.33)*pow(texture(uNoise,vec2(vP.z*.21+uTime*.021,vP.y*.13-uTime*.013)).r,3.);'),5.6,1.99,1.5,false);back.rotation.y=-PI/2;
 for(let i=0;i<330;i++){const s=.03+rand()*.035;ball(q,[0x8c8069,0x6d6a60,0xa7977a,0x4f5650][i%4],4.32+rand()*1.24,1.04+rand()*.035,-.6+rand()*4.2,s,s*.7,s)}
 for(const [z,s]of [[.1,.34],[2.7,.42],[3.2,.22],[1.3,.2]]){const m=mesh(q,rocks[1].g,std(0x6d6f69,.9),5.05,1.1,z);m.scale.set(s,s*.8,s);m.rotation.y=z*3}
 for(const b of [[[5.2,1.04,2.0],[5.0,1.42,1.75],[4.9,1.7,1.2],[4.8,1.98,.92]],[[5.0,1.42,1.75],[5.15,1.75,1.95],[5.0,2.13,2.25]],[[4.95,1.6,1.4],[4.7,1.85,1.5],[4.62,2.03,1.72]]])limbTube(q,std(0x4a3325,.95,0,{bumpMap:noiseMap,bumpScale:1.2}),b,[.085,.06,.045,.018],9,22);
 const weed=decorate(std(0xffffff,.6,0,{side:T.DoubleSide,vertexColors:true}),'transformed.x+=.045*sin(uTime*1.25+position.z*5.+position.y*3.2)*max(0.,position.y-1.05);transformed.z+=.07*sin(uTime*.93+position.x*6.+position.y*2.4)*max(0.,position.y-1.05);'),P=[],I=[],C=[];
 for(let k=0;k<30;k++){
  const x=4.5+rand()*1.0,z=-.5+pow(rand(),.8)*4,tall=rand()<.55?.75+rand()*.75:.22+rand()*.25,n=tall>.6?9:16,c0=col(k%5===2?0x8a3c34:k%3?0x4f8a35:0x7fae4a);
  for(let i=0;i<n;i++){
   const a=rand()*TAU,w=tall>.6?.014:.011,h=tall*(.6+rand()*.5),lean=.05+rand()*.16;let last=-1;
   for(let j=0;j<=6;j++){const t=j/6,b=P.length/3,r=lean*t*t+.02,tw=w*(1-t**3)*(1+sin(t*PI));P.push(x+cos(a)*r-sin(a)*tw,1.05+h*t,z+sin(a)*r+cos(a)*tw,x+cos(a)*r+sin(a)*tw,1.05+h*t,z+sin(a)*r-cos(a)*tw);for(let m=0;m<2;m++)C.push(c0.r*(.45+.7*t),c0.g*(.45+.7*t),c0.b*(.45+.7*t));if(j)I.push(b-2,b-1,b,b-1,b+1,b)}
  }
 }
 const weeds=mesh(q,geometry(P,I,null,C),weed);
 box(q,std(0x9fd9d2,.04,.1,{transparent:true,opacity:.1,depthWrite:false}),4.95,2,1.5,1.38,1.84,4.33).castShadow=false;
 const air=new T.BufferGeometry();air.setAttribute('position',new T.Float32BufferAttribute(Array.from({length:70*3},()=>rand()),3));
 const bubbles=new T.Points(air,new T.ShaderMaterial({uniforms:shared,transparent:true,depthWrite:false,vertexShader:'uniform float uTime;void main(){float t=fract(position.x*7.+uTime*(.1+.06*position.y));vec4 v=viewMatrix*modelMatrix*vec4(5.15+sin(t*19.+position.z*9.)*.025,1.1+t*1.72,3.05+(position.z-.5)*.13+cos(t*15.)*.02,1.);gl_Position=projectionMatrix*v;gl_PointSize=min(14.,(7.+13.*position.y)/max(.5,-v.z));}',fragmentShader:'void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;gl_FragColor=vec4(.8,1.,.97,.2+.65*smoothstep(.5,.95,r));}'}));bubbles.frustumCulled=false;q.add(bubbles);
 // Coat hooks, creel and boots by the door.
 for(let i=0;i<4;i++)cyl(q,brass,5.76,2.0,-4.6+i*.24,.014,.09).rotation.z=PI/2;
 for(const z of [-4.62,-4.4]){cushion(q,std(0x47543a,.8),5.55,.25,z,.13,.32,.12);cushion(q,std(0x47543a,.8),5.45,.15,z,.29,.1,.115)}
 batch(p);const keepOut=[weeds,back,bubbles];batch(q);for(const o of keepOut)if(!o.parent)q.add(o);
 tank=group(q,4.92,1.96,1.5);interior=group(q);
 hearthLight=new T.PointLight(0xffa15c,25,10.5,1.7);hearthLight.position.set(-1.7,2.55,.7);p.add(hearthLight);
 const glow=lodgeLamp=new T.PointLight(0xa8f0e0,7,4.6);glow.position.set(4.7,2.7,1.5);p.add(glow)
}
// A mount keeps the skin of its fish without the swimming motion.
function mountOf(id){
 const m=fishModel(species[id]);
 m.traverse(o=>{if(o.isMesh&&o.material.userData.swim){const s=o.material;if(!s.userData.still){s.userData.still=s.clone();s.userData.still.userData={};s.userData.still.keep=true}o.material=s.userData.still}});return m
}
function rackRod(p,z,k){
 const tones=[0x35534d,0x7d4a2a,0xb08d4f,0x7a2f27,0x22426b,0x23262a,0x0f6d6b,0x4a37a0,0xd5dde2,0xa67c12],r=std(tones[k],.3,.2),x=-5.58;
 limbTube(p,std(0xc79a62,.85),[[x+.16,.3,z],[x+.13,.62,z],[x+.1,.92,z]],[.021,.018,.015],12,10);rod(p,dark,[x+.13,.62,z],[x+.12,.74,z],.021,.021,14);rod(p,r,[x+.1,.92,z],[x-.12,3.35,z],.0105,.0028,9);
 const c=[x+.215,.66,z];rod(p,dark,[x+.13,.68,z],c,.008);rod(p,alloy,[c[0]-.035,c[1],z],[c[0]+.045,c[1],z],.034,.034,20);rod(p,brass,[c[0]+.045,c[1],z],[c[0]+.056,c[1],z],.024,.02,18);rod(p,alloy,[c[0],c[1],z],[c[0],c[1]-.01,z+.08],.005);ball(p,rubber,c[0],c[1]-.01,z+.09,.012,.012,.02);
 for(let i=0;i<5;i++){const t=.16+i*.19,h=hoop(p,chrome,lerp(x+.1,x-.12,t)+.017-i*.0025,lerp(.92,3.35,t),z,.013-i*.002,.0014);h.rotation.x=PI/2}
}
function refreshTank(){
 if(!tank)return;
 stockTank();dispose(interior);interior=group(tank.parent);
 // Heaviest eight species, mounted at a scale that respects their real sizes.
 const sorted=Object.values(game.records).sort((a,b)=>b.kg-a.kg);
 for(let i=0;i<8;i++){
  const x=4.35-2.9*(i%4),y=i<4?3.02:1.62,r=sorted[i],g=group(interior,x,y,4.86);cushion(g,cedar,0,0,0,2.5,1.02,.12);cushion(g,std(0x8a5a36,.7,0,{map:oak}),0,0,-.03,2.36,.9,.11);
  if(!r)continue;const def=species[r.id],m=mountOf(r.id);m.position.set(def.type==='bill'||def.type==='sail'?-.12:0,.05,-.2);m.rotation.y=PI;m.scale.setScalar(clamp(r.cm/100*1.3,.62,{bill:1.6,sail:1.6,mola:.92,angler:1.45}[def.type]||2.15));g.add(m);
  plate(g,def.name+'   '+weigh(r.kg),0,-.38,-.098,1.15,.13,'#231a12','#f2cf92',46).rotation.y=PI
 }
 timber(interior,-5.74,1.35,-2.75,.08,.12,3.1,0x86694f);timber(interior,-5.74,2.5,-2.75,.08,.12,3.1,0x86694f);timber(interior,-5.55,.2,-2.75,.42,.16,3.1,0x86694f);
 for(const k of game.owned.rod)rackRod(interior,-4.17+k*.315,k);
 // Your photographs, then pictures left by the last keeper.
 for(let i=0;i<4;i++){
  const src=game.photos[i],t=framed(interior,5.76,i<2?2.62:1.72,-1.62-(i%2)*1.36,-PI/2,1.14,.7,src?c=>{c.fillStyle='#17282b';c.fillRect(0,0,512,512)}:valleyPhoto(i));
  if(src){const im=new Image();im.onload=()=>{const c=t.image;c.getContext('2d').drawImage(im,0,0,c.width,c.height);t.needsUpdate=true};im.src=src}
 }
 // The paper chart follows what you have found.
 const paper=mapTexture(1024,592,(c,w,h)=>{
  c.fillStyle='#d8c69c';c.fillRect(0,0,w,h);if(chart){// Ink the survey in pale washes: cream land, blue-green water, darker with depth.
   const tmp=document.createElement('canvas');tmp.width=720;tmp.height=398;const ink=tmp.getContext('2d',{willReadFrequently:true});ink.drawImage(chart,0,-128);const src=ink.getImageData(0,0,720,398),d=src.data;
   for(let i=0;i<d.length;i+=4){const land=d[i]>40,v=(d[i+1]-42)/70,n=(d[i]*7+i)%5;const k=land?[222-26*(d[i]-66)/74,205-34*(d[i]-66)/74,160-44*(d[i]-66)/74]:[116+84*v,146+58*v,142+42*v];d[i]=k[0]+n;d[i+1]=k[1]+n;d[i+2]=k[2]+n}
   ink.putImageData(src,0,0);c.drawImage(tmp,34,34,w-68,h-68)
  }
  c.strokeStyle='#4a3820';c.lineWidth=3;c.strokeRect(34,34,w-68,h-68);c.lineWidth=1;c.strokeRect(27,27,w-54,h-54);
  c.strokeStyle='#4a382044';for(let i=1;i<12;i++){c.beginPath();c.moveTo(34+i*(w-68)/12,34);c.lineTo(34+i*(w-68)/12,h-34);c.stroke()}
  c.textAlign='center';for(const l of landmarks||[]){const u=34+((l.x-CHART.x)/CHART.span+.5)*(w-68),v=34+(((l.z-CHART.z)/CHART.span+.5)*720-161)*(h-68)/398;if(v<40||v>h-40)continue;const seen=game.discovered.includes(l.id);c.strokeStyle='#8c2f1f';c.lineWidth=3;c.beginPath();if(seen){c.moveTo(u-6,v-6);c.lineTo(u+6,v+6);c.moveTo(u+6,v-6);c.lineTo(u-6,v+6)}else c.arc(u,v,4,0,TAU);c.stroke();if(seen){c.fillStyle='#2e2214';c.font='italic 19px serif';c.fillText(l.name,u,v-12)}}
  c.fillStyle='#2e2214';c.font='600 30px serif';c.textAlign='left';c.fillText(regionData[region][0].toUpperCase(),58,82);c.font='15px serif';c.fillText('Soundings in metres. '+regionData[region][6],58,104);
  c.strokeStyle='#5a3a1a55';c.lineWidth=5;c.beginPath();c.arc(w-180,h-150,44,.3,5.9);c.stroke();c.fillStyle='#0001';c.fillRect(w/2-1,0,2,h);c.fillRect(0,h/2-1,w,2)
 });
 const sheet=mesh(interior,new T.PlaneGeometry(2.16,1.25),std(0xffffff,.88,0,{map:paper}),.12,1.031,-.02,false);sheet.rotation.set(-PI/2,0,.035);
 batch(interior)
}
