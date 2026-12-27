const rubber=std(0x151d21,.54),alloy=std(0xb7c2c4,.32,.55),chrome=std(0xd0d8de,.23,.64),ropeMat=std(0xad9262),dark=std(0x222a2c,.42,.12),orange=std(0xe05820),ivory=std(0xe1dac8,.39,.06),brass=std(0xd9a759,.36,.5),litGlass=flat(0xffb34f);
for(let m of [rubber,alloy,chrome,ropeMat,dark,orange,ivory,brass,litGlass])m.keep=true;
function grain(){
 let t=mapTexture(1024,256,(c,w,h)=>{
  const image=c.createImageData(w,h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   let j=(x+y*w)*4, v=y+14*n2(x*.003,y*.007)+9*sin(x*.007);
   let a=n2(.009*x,v*.21),b=n2(x*.03,v*.7),d=(a+b+rand()-.98)*52+119+36*n2(x*.007,y*.017);
   d-=pow(abs(sin(v*.53+3*a)),24)*26;
   image.data.set([d,d*.868,d*.716,255],j)
  }c.putImageData(image,0,0);
  for(let j=0;j<680;j++){
   c.fillStyle=rand()>.5?'#36271848':'#dfdfce33';
   c.fillRect(rand()*w,rand()*h,rand()**3*147,rand()*2);
  }
  for(let j=0;j<6;j++){
   let x=rand()*w,y=rand()*h;
   for(let k=0;k<7;k++){c.strokeStyle='#241a1352';c.beginPath();c.ellipse(x,y,8+6*k,2+k*1.5,.052,0,TAU);c.stroke()}
  }
 });t.keep=true;return t;
}
const oak=grain(),wood=std(0xa69481,.87,0,{map:oak,bumpMap:oak,bumpScale:.015}),cedar=std(0x79543a,.9,0,{map:oak}),grayWood=std(0xe8dfcc,.91,0,{map:oak,bumpMap:oak,bumpScale:.009});
for(let m of [wood,cedar,grayWood])m.keep=true;
function plate(p,text,x,y,z,w,h,bg='#1c2a2d',fg='#ffdfae',size=72){
 let t=mapTexture(512,112,c=>{
  c.fillStyle=bg;c.fillRect(0,0,512,112);c.strokeStyle=fg;c.lineWidth=2;c.strokeRect(6,6,500,100);
  c.fillStyle=fg;c.textAlign='center';c.font='bold '+size+'px sans-serif';c.fillText(text,256,56+size*.34,484)
 });
 return mesh(p,new T.PlaneGeometry(w,h),std(0xffffff,.5,0,{map:t}),x,y,z,false)
}
let dockLight;
function cleat(p,x,y,z){
 box(p,alloy,x,y,z,.11,.025,.24);
 for(let d of [-1,1])rod(p,chrome,[x,y,z+d*.062],[x,y+.075,z+d*.093],.022);
 rod(p,alloy,[x,y+.073,z-.173],[x,y+.073,z+.173],.022,.022,12)
}
function lantern(p,x,y,z){
 cyl(p,dark,x,y,z,.115,.065);cyl(p,litGlass,x,y+.137,z,.089,.235);
 cyl(p,dark,x,y+.276,z,.145,.1,.042);ball(p,brass,x,y+.355,z,.032);
 for(let i=0;i<4;i++)cyl(p,dark,x+cos(i*1.57)*.079,y+.14,z+sin(i*1.57)*.079,.012,.228)
}
function jetty(x,z,len=22,width=2.64,main=false){
 let p=group(world,x,0,z);
 lodges.push({x,z:z+len/2,w:width/2,d:len/2,y:.72,dock:true});
 for(let s of [-1,1]){
  box(p,cedar,s*(width/2-.21),.46,len/2,.21,.34,len);
  for(let i=0;i<=len;i+=3.6){
   if(s===1&&main&&i>0&&i<7)continue;
   const a=s*(width/2-.02),y=1.1+rand()*.16;
   cyl(p,cedar,a,y-1.8,i,.136,3.6,.122);
   cyl(p,wood,a,y,i,.115,.012);cyl(p,dark,a,y-.08,i,.134,.11);
   for(let j=0;j<4;j++)hoop(p,ropeMat,a,y-.185-j*.036,i,.137,.022).rotation.x=PI/2;
   if((s===-1&&i===0)||i>len-3.6&&s===1)lantern(p,a,y,i);
   if(s<0&&i>0)pipe(p,ropeMat,[[a,y-.17,i],[a,.8,i-1.9],[a,1.02,i-3.6]],.031);
   if(s===1&&i!==0){let ring=hoop(p,rubber,a+.104,.53,i,.28,.095);ring.rotation.y=PI/2}
  }
 }
 let n=round(len/.29);
 for(let i=0;i<n;i++){
  let m=[wood,grayWood,grayWood,wood,grayWood][floor(rand()*5)],b=(i+.5)*len/n;
  let o=box(p,m,(rand()-.5)*.044,.651,b,width,.135,len/n-.012-rand()*.009);
  o.rotation.y=(rand()-.5)*.008;if(rand()<.5)o.rotation.y+=PI;
  for(let s of [-1,1])cyl(p,dark,s*(width/2-.21),.721,b,.016,.007,.016,6)
 }
 if(main){
  cleat(p,1.054,.72,2.25);cleat(p,1.06,.72,6.62);
  for(let j=0;j<7;j++)hoop(p,ropeMat,-.94,.742+j*.023,4.26,.19+.026*sin(j*1.7),.021).rotation.x=PI/2;
  pipe(p,ropeMat,[[-.98,.746,4.45],[-.51,.746,4.39],[-.67,.746,5.1],[-1.23,.75,5.48],[-1.39,.67,5.58],[-1.46,.12,5.6]],.023);
  let x=-1.28,b=13.96;
  cyl(p,alloy,x,2.2,b,.046,2.2);rod(p,dark,[x,3.3,b],[x+.46,3.3,b],.05);
  cyl(p,dark,x+.45,3.244,b,.164,.14,.08);cyl(p,litGlass,x+.45,3.16,b,.141,.042);
  let halo=new T.PointLight(0xffad54,12,5);halo.position.set(x+.45,3,b);p.add(halo);
  dockLight=new T.PointLight(0xffa850,0,11,1.6);dockLight.position.set(-width/2+.3,1.75,.35);p.add(dockLight);
  let life=hoop(p,orange,x+.105,1.64,b,.331,.086);life.rotation.y=PI/2;
  for(let i=0;i<4;i++)mesh(life,new T.TorusGeometry(.331,.089,8,7,.27),ivory).rotation.z=i*PI/2+.62;
  plate(p,'PIER   01',x,2.43,b+.07,.77,.19);
  for(let s of [-1,1]){let x=s*1.05;box(p,wood,x,1.014,13,.48,.61,.73);box(p,grayWood,x,1.34,13,.53,.084,.78)}
 }
 batch(p);
}
function clockTower(){
 const {x,z}=landmarks[2],p=group(world,x,0,z);
 solids.push({x,z,w:4,d:4});ruins.push({x,z,y:0,name:'Bell tower'});
 const stone=decorate(std(0x978575),'',`vec2 q=vec2(vP.x+vP.z,vP.y)*vec2(.93,2.2);
 q.x+=floor(q.y)*.5;
 diffuseColor.rgb*=.54+.41*texture(uNoise,vP.xy*.11).g+.32*texture(uNoise,floor(q)*.012).b;
 if(fract(q.x)<.024||fract(q.y)<.05)diffuseColor.rgb*=.61;`);
 const roof=std(0x264341,.69,.16);
 box(p,stone,0,1,0,7.6,26,7.6);
 for(let y of [1,8.4,14,20.9,21.5])box(p,stone,0,y,0,8.7,.5,8.7);
 box(p,stone,0,17.2,0,7.88,6.3,7.88);
 const face=mapTexture(512,512,c=>{
  c.translate(256,256);c.fillStyle='#ffe2ab';c.fillRect(-256,-256,512,512);
  c.strokeStyle='#302821';c.lineWidth=8;c.beginPath();c.arc(0,0,238,0,TAU);c.stroke();
  for(let i=0;i<60;i++){
   c.fillStyle='#28211a';c.fillRect(-3,-232,6,16);
   if(i%5===0){c.font='bold 48px serif';c.textAlign='center';c.fillText(''+(i/5||12),0,-165)}
   c.rotate(PI/30)
  }
  for(let [a,l] of [[(6+17/60)/12,128],[17/60,176]]){
   c.save();c.rotate(TAU*a);c.fillRect(-9,-l,18,l+26);c.restore()
  }
 });
 for(let i=0;i<4;i++){
  let side=group(p);side.rotation.y=i*PI/2;
  box(side,stone,-3.56,7,3.76,.81,27,.79);
  for(let d of [-1,1]){
   box(side,dark,d*1.08,11.16,3.821,1.24,3.83,.16);
   for(let k=0;k<10;k++)box(side,roof,d*1.08,9.51+.36*k,3.978,1.2,.13,.11);
  }
  box(side,dark,0,4.7,3.84,.73,2.83,.17);
  hoop(side,brass,0,17.29,4,2.47,.16);
  mesh(side,new T.CircleGeometry(2.45,48),flat(0xffeed1,{map:face}),0,17.29,4.07)
 }
 cyl(p,roof,0,23.36,0,6.93,3.4,3.16,4).rotation.y=PI*.25;
 for(let i of [-1,1])for(let j of [-1,1])cyl(p,stone,1.34*i,26.62,1.34*j,.26,3.5);
 cyl(p,roof,0,31.53,0,3.26,6.9,.24,8);ball(p,brass,0,35,0,.47);cyl(p,dark,0,36.2,0,.075,2.7);
 for(let i=0;i<13;i++){
  let a=(i-6)*13;
  box(p,0x454747,a,-5,15,13,.33,6);box(p,0xb9ac7f,a,-4.819,15,7,.04,.12);
  if(i%2){box(p,stone,a,-6,31,10,9,8);cyl(p,roof,a,-.74,31,7,2.7,.5,4).rotation.y=PI/4;ruins.push({x:x+a,z:z+31,y:-1,name:'Flooded roofs'})}
 }
 batch(p)
}
function marker(x,z,s=1){
 let p=group(world,x,0,z);p.scale.setScalar(s);
 cyl(p,orange,0,.17,0,.36,.55,.28);cyl(p,ivory,0,.51,0,.19,.23,.19);cyl(p,orange,0,.74,0,.19,.29,.14);cyl(p,dark,0,.99,0,.039,.24);ball(p,litGlass,0,1.12,0,.064);batch(p);
 floats.push(p)
}
function marina(){
 solids=[];floats=[];lodges=[];ruins=[];
 jetty(0,-4.6,22,2.57,true);jetty(-16,-.4,17,3);
 jetty(-8,8,10,2);lodge();
 if(region===0)clockTower();
 for(let [x,z] of [[14,-33],[-11,-34],[64,-92],[-72,-157],[94,-331],[133,-629]])marker(x,z);
 const p=group(world,-16,0,5.4);
 for(let s of [-1,1]){for(let i=0;i<4;i++)box(p,cedar,3.52*s,1.4,-4+i*3.43,.23,6.54,.23);
 box(p,0x8a4731,1.94*s,4.31,1,4.41,.17,12.74).rotation.z=-s*.32;
 box(p,wood,3.52*s,2.21,.86,.14,2.7,10.2)}
 for(let i=0;i<7;i++)box(p,cedar,0,3.73+i*.16,-4.13,7.74-i*.97,.16,.17);
 batch(p);
}
