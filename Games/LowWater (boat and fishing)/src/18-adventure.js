let atmosphereDrops,rainfall,spindrift,dust,lighthouse,fireflies,signal=false;
function adventure(){
 props=[{x:0,z:24,o:lodgeInside,range:190}];lighthouse=null;signal=false;
 const granite=stoneMaterial(region===3?0xc9784a:region===5?0x46413f:0x9b958a,{strata:.5});
 const red=std(0xa23e29);
 // Searchable cabin, with a timber walkway over the eroded east bank.
 function shack(x,z,abandoned=true){
  let p=group(world,x,0,z);
  for(let s of [-1,1])for(let a of [-1,1])cyl(p,cedar,s*3,-.6,a*2.24,.22,6);
  box(p,wood,0,1.28,0,7.7,.28,5.67);
  for(let i=0;i<14;i++){
   let y=1.49+i*.235;
   box(p,cedar,-3.54,y,0,.23,.216,5.24);
   for(let s of [-1,1]){
    if(i<5||i>10)box(p,wood,0,y,s*2.5,7.23,.223,.23);
    else for(let d of [-1,1])box(p,wood,d*2.42,y,s*2.5,2.32,.223,.25);
    box(p,wood,3.54,y,s*1.79,.24,.233,1.62)
   }
  }
  for(let s of [-1,1]){
   box(p,0x41433d,0,5.21,s*1.64,8.64,.19,3.66).rotation.x=s*.42;
   box(p,cedar,s*3.48,4.66,0,.29,.25,6.25)
  }
  box(p,grayWood,-2.37,1.91,.04,1.41,.931,2.8);
  box(p,ivory,-2.37,2.414,0,.48,.024,.76).rotation.y=.17;
  rod(p,brass,[-2.47,2.45,-.99],[-2.28,3.05,-1.18],.033,.012);
  lantern(p,-2.37,2.39,.88);
  solids.push({x:x-3.54,z,w:.16,d:2.58},{x,z:z-2.45,w:3.48,d:.15},{x,z:z+2.45,w:3.48,d:.15});
  lodges.push({x,z,w:3.88,d:2.84,y:1.42});
  if(abandoned){
   for(let i=0;i<54;i++)box(p,wood,3.8+i*.259,1.32-i*.012,0,.245,.17,1.93);
   for(let i=0;i<7;i++){
    for(let d of [-1,1])cyl(p,cedar,4.21+i*2,.25,d*.991,.114,3);
    lodges.push({x:x+4.45+2*i,z,w:1.24,d:1.014,y:1.37-i*.09,dock:true})
   }
  }
  batch(p)
 }
 shack(-96,-103);
 if(region===2)shack(-43,-161,false);
 if(region===4){
  let p=group(world,-43,0,-161);
  solids.push({x:-43,z:-161,w:5,d:5});
  cyl(p,granite,0,0,0,8,7,6,9);
  for(let i=0;i<6;i++)cyl(p,i%2?red:ivory,0,5.94+i*4.8,0,4.83-i*.43,4.83,4.4-i*.43,28);
  cyl(p,dark,0,32.2,0,3.68,.77,3.71,32);
  cyl(p,litGlass,0,34.1,0,2.21,3.35);cyl(p,red,0,36.72,0,3.16,2.29,.14,16);
  for(let i=0;i<16;i++)cyl(p,dark,2.26*cos(i*PI/8),34.12,2.26*sin(i*PI/8),.103,3.6);
  batch(p);lighthouse=group(p,0,34.12,0);
  const beam=new T.ShaderMaterial({uniforms:shared,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
   vertexShader:'varying vec2 vB;varying vec3 vN,vV;void main(){vB=uv;vN=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);vV=-p.xyz;gl_Position=projectionMatrix*p;}',
   fragmentShader:glCommon+'varying vec2 vB;varying vec3 vN,vV;void main(){float edge=pow(abs(dot(normalize(vN),normalize(vV))),1.7);gl_FragColor=vec4(vec3(1.,.8,.5),edge*pow(max(vB.y,0.),2.6)*(.05+.3*uNight+.16*max(uStorm,uHaze)));}'});
  for(const s of [-1,1])mesh(lighthouse,new T.CylinderGeometry(.9,11,136,40,1,true),beam,0,0,s*69,false).rotation.x=-s*PI/2;
 }
 function arch(x,z,h,m){
  let p=group(world,x,0,z);const shape=boulder();
  for(let i=0;i<=24;i++){
   let a=PI*i/24,r=h*.231+rand()*h*.113;
   let o=mesh(p,shape,m,h*cos(a),h*1.13*sin(a)-2,sin(i*.87)*1.12);
   o.scale.set(r*1.36,r*(1.5+rand()*.5),r*1.6);o.rotation.set(rand(),rand(),rand())
  }
  for(let d of [-1,1])solids.push({x:x+d*h,z,w:h*.27,d:h*.28});
  batch(p)
 }
 if(region===3||region===1)arch(-43,-161,region===1?13:23,region===1?iceMat():granite);
 if(region===3)arch(landmarks[5].x,landmarks[5].z,33,granite);
 if(region===5){
  let p=group(world,-43,0,-161);
  for(let i=0;i<8;i++){
   let a=i*PI/4,h=5+rand()*12;
   cyl(p,granite,8*cos(a),h/2-3,8*sin(a),2.19,h,1.41,6);
   cyl(p,flat(0x39dcc2),8*cos(a),h-3,8*sin(a),1.43,.19,1.43,6)
  }
  cyl(p,granite,0,12,0,5.6,37,2.4,6);batch(p);
  solids.push({x:-43,z:-161,w:8,d:8})
 }
 if(region===0){
  const {x:dx,z:dz}=landmarks[5];let p=group(world,dx,0,dz),concrete=std(0x8b8982);
  for(let i=-8;i<=8;i++){
   let q=group(p,i*12,0,-i*i*.31);q.rotation.y=i*.051;
   box(q,concrete,0,4,0,12.6,49,11);
   box(q,0x655e59,0,13,5.58,8.1,27,.43);
   box(q,concrete,0,28.41,0,12.6,2.6,14.6);
   if(i%2===0){box(q,red,-5,30.46,0,1.2,2.36,7);cyl(q,dark,4.4,32.33,3,.11,5);ball(q,litGlass,4.4,34.86,3,.35)}
   solids.push({x:dx+i*12,z:dz-i*i*.31,w:6.4,d:6.01})
  }
  batch(p)
 }
 northfall();puffs(Array.from({length:7},(_,i)=>[-5.25,7.7+i*.1,25.7,1.5+i*.34,3.6]),0xb9bdc0,.34);
 // Survey points have tangible submerged returns.
 const {x:wx,z:wz}=landmarks[7],{x:rx,z:rz}=landmarks[5],{x:qx,z:qz}=landmarks[8];let wreck=group(world,wx,-2.8,wz);wreck.rotation.set(.19,.56,.39);
 box(wreck,0x593f33,0,0,0,5,2,15);box(wreck,0x857566,0,2,1,3.6,2.85,6);
 cyl(wreck,dark,0,4.89,1,.18,8);rod(wreck,dark,[-3,7.74,1],[3,7.74,1],.117);batch(wreck);
 ruins.push({x:wx,z:wz,y:-1,name:'Wreck'});
 let ruin=group(world,rx,-5,rz);
 for(let i=0;i<12;i++)cyl(ruin,granite,18*sin(i*PI/6),0,18*cos(i*PI/6),1.65,rand()*17+6,1.31,8);
 batch(ruin);
 for(let i=0;i<8;i++)ruins.push({x:rx+18*sin(i*PI/4),z:rz+18*cos(i*PI/4),y:-3,name:'Ruins'});
 for(let j=0;j<3;j++){
  let p=group(world,-24+j*18,-5.19,-146);p.rotation.y=.64+j*.48;
  box(p,red,0,.61,0,1.86,.73,4);box(p,0x213139,0,1.16,0,1.7,.85,2.31);box(p,red,0,1.61,0,1.73,.15,2.32);
  for(let x of [-.94,.94])for(let z of [-1.33,1.33])cyl(p,rubber,x,.4,z,.36,.22).rotation.z=PI/2;
  batch(p);ruins.push({x:p.position.x,z:p.position.z,y:-3.58,name:'Vehicle'})
 }
 plantClues();buildPlaces();
 let woodlot=group(world);
 for(let i=0;i<70;i++){
  let x=87+rand()*117-58,z=-362+rand()*88-44;
  if(region===1){
   if(i%4===0){let p=mesh(woodlot,new T.IcosahedronGeometry(1,1),ivory,x,.04,z);p.scale.set(4+rand()*4,1.16,4);solids.push({x,z,w:4,d:3})}
  }else{
   let h=rand()*8+2;
   cyl(woodlot,cedar,x,-1,z,.42,h+5,.123,8).rotation.x=rand()*.19;
   rod(woodlot,wood,[x,.38,z],[x+rand()*3-1.5,h*.52,z+1.11],.19,.03);
   ruins.push({x,z,y:-1,name:'Submerged timber'})
  }
 }
 batch(woodlot);
 const pads=[];
 for(let i=0;i<(region===2?3500:360);i++){
  let x=72+rand()*18,z=-94+rand()*27;
  if(region===2){x=rand()*195-95;z=-rand()*135}
  if(terrain(x,z)<0)pads.push([x,.065,z,.097+rand()*.24,.019,.15+rand()*.13,rand()*PI,col(0x577835)])
 }
 if(region===0||region===2)instances(new T.SphereGeometry(1,8,5,0,5.87),std(0xffffff),pads);
 let boulders=[];
 for(let i=0;i<520;i++){
  let x=qx+rand()*109-54,z=qz+rand()*88-44;
  let h=rand()*8;
  if(i%7===0)boulders.push([x,h*.32,z,1.29,h,1.41,rand()*PI,col(0x87908a)])
 }
 instances(new T.DodecahedronGeometry(1),granite,boulders);
 // Rain, dust and other local particles remain bounded.
 function points(count,type){
  let a=new Float32Array(count*3);
  for(let i=0;i<a.length;i++)a[i]=rand();
  let g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(a,3));
  const v=type===1?'vec3 p=position*vec3(18.,12.,18.)-vec3(9.,6.,9.);p.y=mod(p.y+uTime*.16,12.)-6.;':type===2?'vec3 p=position*vec3(120.,8.,120.)-vec3(60.,2.,60.);p.y+=sin(position.x*19.+uTime);':'vec3 p=mod(position*40.+vec3(uTime*uWind*4.,-uTime*mix(1.8,17.,uRain),0.),40.)-20.;';
  const material=new T.ShaderMaterial({uniforms:shared,transparent:true,depthWrite:false,
   vertexShader:glCommon+`varying float fog;void main(){${v}vec4 loc=viewMatrix*vec4(cameraPosition+p,1.);
    gl_Position=projectionMatrix*loc;gl_PointSize=clamp(${type===1?'7.':type===2?'36.':'mix(39.,174.,uRain)'}/max(1.,-loc.z),1.5,36.);
    fog=${type===2?'(.5+.5*sin(uTime*2.+p.x))':type===1?'(.21+.32*position.x)':'(.17+.62*uRain)'};}`,
   fragmentShader:glCommon+`varying float fog;void main(){vec2 v=gl_PointCoord-.5;${type===0?'v.x=(v.x+v.y*.25*uWind)*mix(1.,5.,uRain);':''}
     float a=smoothstep(.5,.04,length(v))*fog;gl_FragColor=vec4(${type===2?'vec3(2.4,1.69,.23)':'vec3(.73,.87,1.)'},a);}`
  });
  let o=new T.Points(g,material);o.frustumCulled=false;world.add(o);return o
 }
 // Rain is drawn as thin streaks along each drop's path, anchored to the world so it slides past a moving boat.
 function streaks(count){
  const g=new T.InstancedBufferGeometry(),a=new Float32Array(count*3);for(let i=0;i<a.length;i++)a[i]=rand();
  g.setAttribute('position',new T.BufferAttribute(new Float32Array([-1,0,0,1,0,0,1,1,0,-1,1,0]),3));g.setIndex([0,1,2,0,2,3]);g.setAttribute('seed',new T.InstancedBufferAttribute(a,3));
  const o=new T.Mesh(g,new T.ShaderMaterial({uniforms:shared,transparent:true,depthWrite:false,side:T.DoubleSide,vertexShader:glCommon+`attribute vec3 seed;varying vec3 q;
   void main(){q=vec3(0.);vec3 fall=vec3(uWind*4.,-15.-4.*seed.x,uWind*.7),room=vec3(34.,24.,34.),p=mod(seed*room+fall*uTime-cameraPosition,room)-room*.5;
    vec4 a=viewMatrix*vec4(cameraPosition+p,1.),b=viewMatrix*vec4(cameraPosition+p-fall*.021,1.);
    if(max(a.z,b.z)>-.7){gl_Position=vec4(2.,2.,2.,1.);return;}
    vec4 A=projectionMatrix*a,B=projectionMatrix*b,P=mix(A,B,position.y);float aspect=projectionMatrix[1][1]/projectionMatrix[0][0];
    vec2 s=(B.xy/B.w-A.xy/A.w)*vec2(aspect,1.),n=normalize(vec2(-s.y,s.x)+1e-6);float w=.0021*projectionMatrix[1][1]/-a.z;
    P.xy+=n*position.x*max(w,.00092)/vec2(aspect,1.)*P.w;gl_Position=P;q=vec3(position.xy,clamp(w/.00092,.3,1.)*smoothstep(17.,7.,-a.z));}`,
   fragmentShader:glCommon+`varying vec3 q;void main(){float a=(1.-q.x*q.x)*smoothstep(0.,.25,q.y)*smoothstep(1.,.35,q.y)*q.z*.5*uRain;gl_FragColor=vec4(vec3(.7,.8,.88)*mix(1.,.34,uNight),a);}`}));
  o.frustumCulled=false;o.renderOrder=8;world.add(o);return o
 }
 rainfall=streaks(9000);atmosphereDrops=points(6600,0);dust=points(1840,1);fireflies=points(640,2);
}
// Blue, fissured glacier ice: rough snow above, clear and dark in the folds.
function iceMat(){
 return decorate(std(0xffffff,.24,.05),'vWN=mat3(modelMatrix)*objectNormal;',`
 vec3 wn=normalize(vWN),tw=pow(abs(wn),vec3(3.));tw/=tw.x+tw.y+tw.z;float ra=tri(vP,tw,.05),rb=tri(vP*vec3(1.,.35,1.)+3.,tw,.21),vein=smoothstep(.05,.0,abs(ra+rb*.4-.7));
 diffuseColor.rgb=mix(vec3(.05,.22,.3),vec3(.42,.66,.74),smoothstep(.3,.75,ra*.6+rb*.5));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.92,.95),vein*.6);
 float snowy=smoothstep(.35,.7,wn.y+(rb-.5)*.7);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.91,.96),snowy);`,'gl_FragColor.rgb+=vec3(.01,.06,.075)*(1.-uNight)*(1.-snowy)*pow(max(0.,1.-abs(dot(normalize(vNormal),normalize(vViewPosition)))),2.);','varying vec3 vWN;'+reliefHead,{vhead:'varying vec3 vWN;',nrm:'roughnessFactor=mix(.22,.9,snowy);normal=bump(normal,vViewPosition,ra*.7+rb*.3,.8);'})
}
let fallTime=0;
// Camera-facing clouds of spray, smoke or steam. Each entry is x, y, z, size, rise.
function puffs(list,color,alpha=.5){
 const base=new T.PlaneGeometry(1,1),g=new T.InstancedBufferGeometry();g.index=base.index;g.attributes={...base.attributes};
 g.setAttribute('spot',new T.InstancedBufferAttribute(Float32Array.from(list.flatMap(a=>a.slice(0,4))),4));
 g.setAttribute('life',new T.InstancedBufferAttribute(Float32Array.from(list.flatMap((a,i)=>[a[4],(i*.618)%1])),2));g.instanceCount=list.length;
 const o=mesh(world,g,new T.ShaderMaterial({uniforms:{...shared,uTone:{value:col(color)},uAlpha:{value:alpha}},transparent:true,depthWrite:false,
  vertexShader:glCommon+`attribute vec4 spot;attribute vec2 life;varying vec2 vU;varying float vA,vS;void main(){
   float t=fract(uTime*(.09+.05*life.y)+life.y),big=spot.w*(.5+t);vec3 c=spot.xyz+vec3(uWind*t*3.,life.x*t,0.);
   vec4 v=viewMatrix*modelMatrix*vec4(c,1.);v.xy+=position.xy*big;vU=uv;vS=life.y*9.;vA=smoothstep(0.,.18,t)*smoothstep(1.,.35,t)*smoothstep(1.5,7.,-v.z);gl_Position=projectionMatrix*v;}`,
  fragmentShader:glCommon+`uniform vec3 uTone;uniform float uAlpha;varying vec2 vU;varying float vA,vS;void main(){
   float r=length(vU-.5)*2.,n=texture(uNoise,vU*.33+vS+uTime*.013).r*.8+texture(uNoise,vU*.9-vS).a*.35;
   float a=smoothstep(1.,.1,r)*smoothstep(.3,.86,n+.25*(1.-r))*vA*uAlpha;if(a<.004)discard;
   gl_FragColor=vec4(uTone*(uFog*.8+uLight*.38+.02),a);}`
 }),0,0,0,false);o.frustumCulled=false;return o
}
// The rock amphitheatre around the plunge pool, its hanging river and the spray at its foot.
function northfall(){
 const F=falls,U=170,V=56,pos=[],idx=[],back=F.a+PI,rimAt=a=>F.r+(n2((F.x+cos(a)*17)*.06+9,(F.z+sin(a)*17)*.06)-.5)*5;
 for(let j=0;j<=V;j++)for(let i=0;i<=U;i++){
  const s=i/U,a=F.a+.72+s*(TAU-1.44),v=j/V,c=cos(a),d=sin(a),rim=rimAt(a),ends=smoothstep(min(s,1-s),0,.13);
  const sink=smoothstep(min(s,1-s),.015,.15),top=lerp(-5,max(1.5,terrain(F.x+c*(rim+12),F.z+d*(rim+12))),sink),chute=exp(-(((s-.5)/.036)**2));
  let y=-7+(top+7.6)*min(1,v/.9),r=rim+.6+2.9*v+(1-ends)*2;
  const along=s*62,bed=floor(y/2.35+fb(along*.21,y*.06,3)*2.1),block=floor(along*.62+bed*.37);
  r-=(n2(block*3.7+bed*1.3,bed*5.1)-.42)*2.5*ends+(fb(along*.33+3,y*.13,4)-.5)*5.4*ends+abs(n2(along*.9,y*.05)-.5)*1.7;
  r+=chute*2.2;y+=(n2(block*2.1,bed*3.3)-.5)*.6*(v>.05&&v<.88?1:0);
  if(v>.9){const k=(v-.9)/.1;r=lerp(r,rim+16,k);y=lerp(y,min(y+4,terrain(F.x+c*r,F.z+d*r)-.7),k*k)}
  pos.push(F.x+c*r,y,F.z+d*r);
  if(i<U&&j<V){const k=j*(U+1)+i;idx.push(k,k+1,k+U+1,k+1,k+U+2,k+U+1)}
 }
 const wall=mesh(world,geometry(pos,idx),stoneMaterial(region===3?0xc9784a:region===5?0x413c3b:region===2?0x82806a:0x99948b,{strata:.72,moss:.8}));wall.material.side=T.DoubleSide;
 // Water leaves the lip with some speed and falls clear of the stone.
 const c=cos(back),d=sin(back),rim=rimAt(back),lip=terrain(F.x+c*(rim+12),F.z+d*(rim+12))+.35,sheets=[];
 for(let k=0;k<3;k++){
  const P=[],I=[],Q=[],W=14,H=64;
  for(let j=0;j<=H;j++)for(let i=0;i<=W;i++){
   const t=j/H,u=i/W-.5,run=t<.12?1-t/.12:0,f=t<.12?0:(t-.12)/.88,y=lerp(lip,-.35,f**1.75)+run*.5;
   const r=rim+2.6+run*7-f*(3.5+k*.55)+k*.16+(n2(u*9+k*7,f*5)-.5)*.6*f,w=(4.6+f*2.9-k*.5)*(1+.2*(n2(k*9,f*7)-.5));
   P.push(F.x+c*r-d*u*w,y,F.z+d*r+c*u*w);Q.push(i/W,t);
   if(i<W&&j<H){const n=j*(W+1)+i;I.push(n,n+1,n+W+1,n+1,n+W+2,n+W+1)}
  }
  const g=geometry(P,I,Q);sheets.push(g);
  const m=mesh(world,g,new T.ShaderMaterial({uniforms:{...shared,uLayer:{value:k}},transparent:true,depthWrite:false,side:T.DoubleSide,
   vertexShader:'varying vec2 vU;varying vec3 vP;void main(){vU=uv;vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}',
   fragmentShader:glCommon+`uniform float uLayer;varying vec2 vU;varying vec3 vP;void main(){
    float len=${(lip/9).toFixed(2)},speed=uTime*(.42+uLayer*.07),y=pow(max(vU.y,0.),.62)*len;
    float a=texture(uNoise,vec2(vU.x*.55+uLayer*.31,y*.09-speed*.23)).r,b=texture(uNoise,vec2(vU.x*1.7-uLayer*.2,y*.21-speed*.5)).a,e=texture(uNoise,vec2(vU.x*3.1+.4*uLayer,y*.05-speed*.16)).g;
    float rope=a*.55+b*.34+e*.3,edge=smoothstep(0.,.17,vU.x+(a-.5)*.24)*smoothstep(1.,.83,vU.x+(b-.5)*.24);
    float body=smoothstep(.36,.78,rope+.2*vU.y+.1*(1.-uLayer));
    vec3 c=mix(vec3(.17,.27,.28),vec3(.86,.93,.95),smoothstep(.42,.86,rope+vU.y*.22));
    float lit=(1.-uNight*.9)*(1.-uStorm*.5);c*=lit*(.34+.66*dot(uLight,vec3(.34)))*(.72+.42*rope);
    float f=1.-exp(-distance(vP,cameraPosition)*(.0009+uHaze*.004));
    gl_FragColor=vec4(mix(c,haze(normalize(vP-cameraPosition)),f),edge*body*(.94-uLayer*.2)*smoothstep(0.,.05,vU.y));}`}),0,0,0,false);m.renderOrder=2+k
 }
 const spray=[];for(let i=0;i<26;i++){const a=random()*TAU,r=sqrt(random())*6;spray.push([shared.uFalls.value.x+cos(a)*r,.4+random()*1.5,shared.uFalls.value.y+sin(a)*r,6+random()*7,2+random()*4])}
 puffs(spray,0xeaf3f6,.42).renderOrder=6;
 spindrift=wall
}
function wildlife(dt){
 tendWildlife(dt);
 if(lighthouse)lighthouse.rotation.y=now*.57;for(const l of placeLamps)l.o.rotation.y=now*l.speed;
 if(dockLight)dockLight.intensity=9*max(night,storm*.6)*(1+.05*sin(now*8.3)+.03*sin(now*13.7));
 hearthLight.intensity=25+3.4*sin(now*7.1)+2.6*sin(now*11.9+1)+1.6*sin(now*19.3);
 atmosphereDrops.visible=!under&&snow>.06;rainfall.visible=!under&&rain>.04;rainfall.geometry.instanceCount=round(rain*[2200,4200,7000,9000][prefs.water]);
 atmosphereDrops.geometry.setDrawRange(0,round(snow*[1880,3000,4800,6500][prefs.water]));
 rainHops(dt);
 dust.visible=under;fireflies.visible=(region===2||region===5)&&night>.39;
 if(dist(player.pos,falls)<110&&now-fallTime>.03){
  fallTime=now;const F=shared.uFalls.value,c=cos(falls.a),d=sin(falls.a);
  for(let i=0;i<14;i++){const s=(random()-.5)*7.4;mistDrop(F.x-d*s-c*1.6,F.y+c*s-d*1.6,c*1.9,d*1.9,.8)}
 }
 if(!region&&abs(game.hour-6.28333)<.023){
  if(!signal){signal=true;sfx('rare');splash(vec(-42,0,-154),3.81,false)}
 }else signal=false
}
