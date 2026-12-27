// Hands. One continuous glove and skin is grown around a set of bones at start-up, then a skeleton of 17 joints poses it.
// Everything is worked out for a right hand: x toward the thumb, y along the fingers, z out of the palm, origin at the wrist. A left hand is its mirror image.
// Shapes and grips are in millimetres and degrees; the finished surface is in metres.
const RAD=PI/180,GLOVE=1.1,add3=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],dot3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit3=a=>{const l=1/hypot(...a);return [a[0]*l,a[1]*l,a[2]*l]};
const chains=[// knuckle, sideways angle at rest, bone lengths, radii at the knuckle, both joints and the tip, resting bend, where the glove is cut
 {at:[26,88,0],swing:-7,L:[43,25,17],r:[10.4,9.2,8.1,7],bend:[35,48,24],cut:58},
 {at:[4.5,92,-2.5],swing:-1,L:[47,29,18],r:[10.6,9.4,8.3,7.2],bend:[35,48,24],cut:65},
 {at:[-16,86.5,-1],swing:6,L:[43,27.5,18],r:[10,8.9,7.9,6.9],bend:[35,48,24]},
 {at:[-33.5,77,3],swing:13,L:[33,20,16.5],r:[9,7.8,7,6.1],bend:[35,48,24]},
 {at:[21.5,20,8.5],swing:0,L:[46,33,20],r:[14.6,11.6,10.3,8.7],bend:[8,14,18],cut:71}];
// The thumb leaves the palm at an angle, and its pad faces the fingers.
{const y=unit3([.62,.66,.42]),p=[-.7,.45,-.1],z=unit3(add3(p,y,-dot3(p,y)));chains[4].frame=[cross3(y,z),y,z]}
// Axes of a chain. Fingers spread about the palm's normal; the thumb swings across the palm about the length of the hand.
function chainFrame(f,swing){
 const a=swing*RAD,c=cos(a),s=sin(a);if(f<4)return [[c,s,0],[-s,c,0],[0,0,1]];
 return chains[4].frame.map(([x,y,z])=>[x*c-z*s,y,z*c+x*s])
}
// Joint positions, bone directions and the way each bone's pad faces, for [swing, first, second, third bend].
function chainPoints(f,a){
 const {at,L}=chains[f],[x,y,z]=chainFrame(f,a[0]),P=[at],D=[],N=[];let t=0;
 for(let i=0;i<3;i++){t+=a[i+1]*RAD;const c=cos(t),s=sin(t);D.push([y[0]*c+z[0]*s,y[1]*c+z[1]*s,y[2]*c+z[2]*s]);N.push([z[0]*c-y[0]*s,z[1]*c-y[1]*s,z[2]*c-y[2]*s]);P.push(add3(P[i],D[i],L[i]))}
 return {P,D,N,x}
}
const restPose=chains.map(c=>[c.swing,...c.bend]),rest=restPose.map((a,f)=>chainPoints(f,a));
function roundCone(a,b,r1,r2){
 const [ax,ay,az]=a,bx=b[0]-ax,by=b[1]-ay,bz=b[2]-az,l2=bx*bx+by*by+bz*bz,rr=r1-r2,a2=l2-rr*rr,il=1/l2;
 return (x,y,z)=>{
  const px=x-ax,py=y-ay,pz=z-az,m=px*bx+py*by+pz*bz,n=m-l2,qx=px*l2-bx*m,qy=py*l2-by*m,qz=pz*l2-bz*m,x2=qx*qx+qy*qy+qz*qz,y2=m*m*l2,z2=n*n*l2,k=Math.sign(rr)*rr*rr*x2;
  if(Math.sign(n)*a2*z2>k)return sqrt(x2+z2)*il-r2;if(Math.sign(m)*a2*y2<k)return sqrt(x2+y2)*il-r1;return (sqrt(x2*a2*il)+m*rr)*il-r1
 }
}
const blend=(a,b,k)=>{const h=max(k-abs(a-b),0)/k;return min(a,b)-h*h*k*.25};
// How far along a finger a point lies, and how far from its bones.
function along(f,x,y,z){
 const {P,D}=rest[f],{L}=chains[f];let best=1e9,s=0,sum=0,seg=0;
 for(let i=0;i<3;i++){const p=P[i],d=D[i],t=(x-p[0])*d[0]+(y-p[1])*d[1]+(z-p[2])*d[2],c=clamp(t,0,L[i]),q=(x-p[0]-d[0]*c)**2+(y-p[1]-d[1]*c)**2+(z-p[2]-d[2]*c)**2;if(q<best){best=q;s=sum+(i===2?max(t,0):i===0?min(t,L[0]):c);seg=i}sum+=L[i]}
 return [s,sqrt(best),seg]
}
// Distance to the resting hand.
function handField(){
 const heads=[[12,14,-2],[4,14,-3],[-5,14,-2.5],[-14,14,-1]],palm=heads.map((a,f)=>roundCone(a,chains[f].at,[12.5,13,13,12.5][f],[11.4,11.7,11,9.9][f]));
 const extra=[[roundCone([-20,12,5],[-30,60,6],14,10.5),12],[roundCone([22,24,9],[35,45,17],14.5,12.5),13],[roundCone([20,58,4],[36,55,18],8.5,8.5),14],[roundCone([14,74,6],[-26,66,7],9.5,8.5),12]];
 for(let f=0;f<3;f++){const a=rest[f].P,b=rest[f+1].P;extra.push([roundCone(add3([0,1,2].map(i=>(a[0][i]+b[0][i])/2),[0,-6,0]),add3([0,1,2].map(i=>lerp(a[0][i],a[1][i],.2)*.5+lerp(b[0][i],b[1][i],.2)*.5),[0,0,0]),8.5,6.5),8])}
 const fingers=chains.map(({r},f)=>{
  const {P,N}=rest[f],parts=[0,1,2].map(i=>roundCone(P[i],P[i+1],r[i],r[i+1])),pads=[0,1,2].map(i=>roundCone(add3(P[i].map((v,k)=>lerp(v,P[i+1][k],i===2?.35:.3)),N[i],i===2?1.7:1.5),add3(P[i].map((v,k)=>lerp(v,P[i+1][k],i===2?.95:.72)),N[i],i===2?1.3:1.5),lerp(r[i],r[i+1],.4)-.5,lerp(r[i],r[i+1],.8)-.4));
  const first=f===4?1:0,mid=[0,1,2].map(k=>(P[first][k]+P[2][k]+P[3][k])/3),reach=max(...P.slice(first).map(p=>hypot(p[0]-mid[0],p[1]-mid[1],p[2]-mid[2])))+r[first]+16;
  return (x,y,z)=>{if((x-mid[0])**2+(y-mid[1])**2+(z-mid[2])**2>reach*reach)return 99;let d=min(parts[first](x,y,z),pads[first](x,y,z));for(let i=first+1;i<3;i++)d=blend(d,min(parts[i](x,y,z),pads[i](x,y,z)),5);return d}
 });
 const thumb=roundCone(rest[4].P[0],rest[4].P[1],14.6,11.6);
 return (x,y,z)=>{
  let d=palm[0](x,y,z);for(let i=1;i<4;i++)d=blend(d,palm[i](x,y,z),13);
  for(const [q,k]of extra)d=blend(d,q(x,y,z),k);
  d=blend(d,thumb(x,y,z),14);
  // The wrist is wider than it is deep.
  const t=clamp((y+70)/85,0,1),a=lerp(31,28,t),b=lerp(24,19,t),q=sqrt((x/a)**2+((z-1)/b)**2+(max(0,y+6)/34)**2);d=blend(d,max((q-1)*b*.92,-64-y),20);
  let out=d-GLOVE;
  for(let f=0;f<5;f++){const q=fingers[f](x,y,z);if(q>16)continue;const cut=chains[f].cut,skin=cut?GLOVE*smoothstep(cut-along(f,x,y,z)[0],-2.2,2.2):GLOVE;out=min(out,blend(d,q,f===4?6:7)-skin)}
  return out
 }
}
// Surface nets over the few cells the surface passes through.
function grow(field,lo,hi,h){
 const [nx,ny,nz]=lo.map((v,i)=>Math.ceil((hi[i]-v)/h/4)*4+1),V=new Float32Array(nx*ny*nz).fill(NaN),id=new Int32Array(nx*ny*nz).fill(-1),P=[],I=[],cells=[],sx=1,sy=nx,sz=nx*ny;
 const val=(i,j,k)=>{const q=i+j*sy+k*sz;let v=V[q];if(v!==v)V[q]=v=field(lo[0]+i*h,lo[1]+j*h,lo[2]+k*h);return v};
 for(let k=0;k<nz-1;k+=4)for(let j=0;j<ny-1;j+=4)for(let i=0;i<nx-1;i+=4){
  if(abs(val(i+2,j+2,k+2))>4*h)continue;
  for(let c=k;c<k+4;c++)for(let b=j;b<j+4;b++)for(let a=i;a<i+4;a++){
   let mask=0,n=0,x=0,y=0,z=0;const e=[];for(let q=0;q<8;q++){const v=val(a+(q&1),b+(q>>1&1),c+(q>>2));e.push(v);if(v<0)mask|=1<<q}
   if(!mask||mask===255)continue;
   for(let q=0;q<8;q++)for(const bit of [1,2,4]){if(q&bit)continue;const r=q|bit;if((e[q]<0)===(e[r]<0))continue;const t=e[q]/(e[q]-e[r]);x+=(q&1)+(bit===1?t:0);y+=(q>>1&1)+(bit===2?t:0);z+=(q>>2)+(bit===4?t:0);n++}
   id[a+b*sy+c*sz]=P.length/3;P.push(lo[0]+(a+x/n)*h,lo[1]+(b+y/n)*h,lo[2]+(c+z/n)*h);cells.push(a,b,c)
  }
 }
 for(let m=0;m<cells.length;m+=3){
  const a=cells[m],b=cells[m+1],c=cells[m+2],q=a+b*sy+c*sz,v0=val(a,b,c)<0;
  const face=(s,t,flip)=>{const A=id[q],B=id[q-s],C=id[q-s-t],D=id[q-t];if(min(B,C,D)<0)return;flip?I.push(A,B,C,A,C,D):I.push(A,C,B,A,D,C)};
  if(b&&c&&v0!==val(a+1,b,c)<0)face(sy,sz,v0);if(a&&c&&v0!==val(a,b+1,c)<0)face(sz,sx,v0);if(a&&b&&v0!==val(a,b,c+1)<0)face(sx,sy,v0)
 }
 return {P,I}
}
// Bones: 0 forearm, 1 palm, then three for each chain.
const boneOf=(f,i)=>2+f*3+i;
function handSurface(){
 const field=handField(),{P,I}=grow(field,[-54,-58,-32],[70,150,82],2.5),n=P.length/3,N=[],SI=[],SW=[],A=[],e=.7;
 const slope=(x,y,z)=>unit3([field(x+e,y,z)-field(x-e,y,z),field(x,y+e,z)-field(x,y-e,z),field(x,y,z+e)-field(x,y,z-e)]);
 const joints=rest.map(({P,D},f)=>[0,1,2].map(i=>{const back=i?D[i-1]:f<4?[0,1,0]:D[0],u=unit3(add3(back,D[i])),p=P[i];return (x,y,z)=>(x-p[0])*u[0]+(y-p[1])*u[1]+(z-p[2])*u[2]}));
 const ease=(v,w)=>smoothstep(v,-w,w);
 for(let i=0;i<n;i++){
  let x=P[i*3],y=P[i*3+1],z=P[i*3+2];const m=slope(x,y,z),d=field(x,y,z);x-=m[0]*d;y-=m[1]*d;z-=m[2]*d;P[i*3]=x;P[i*3+1]=y;P[i*3+2]=z;N.push(...m);
  // Weights: which finger, then how far along it. Neighbours share the skin between them.
  const w=new Float32Array(17),far=rest.map((_,f)=>{const [,q,seg]=along(f,x,y,z),{r}=chains[f];return q-lerp(r[seg],r[seg+1],.5)}),near=min(...far.slice(0,4));let sum=0,mine=0;
  const own=far.map((q,f)=>f<4?exp(-(q-near)/2.4):0);for(const v of own)sum+=v;
  const thumb=smoothstep(near-far[4],-9,9)*(far[4]<near+9?1:0);
  own.forEach((v,f)=>{if(f>3||v/sum<.02)return;v/=sum;if(v>.5)mine=f;const [a,b,c]=joints[f],t1=ease(a(x,y,z),9),t2=ease(b(x,y,z),6),t3=ease(c(x,y,z),5);w[1]+=v*(1-t1);w[boneOf(f,0)]+=v*t1*(1-t2);w[boneOf(f,1)]+=v*t1*t2*(1-t3);w[boneOf(f,2)]+=v*t1*t2*t3});
  if(thumb>0){const [a,b,c]=joints[4],t1=ease(a(x,y,z)-6,15),t2=ease(b(x,y,z),7),t3=ease(c(x,y,z),5.5);for(let k=1;k<14;k++)w[k]*=1-thumb;w[1]+=thumb*(1-t1);w[14]+=thumb*t1*(1-t2);w[15]+=thumb*t1*t2*(1-t3);w[16]+=thumb*t1*t2*t3;if(thumb>.5)mine=4}
  const arm=1-smoothstep(y,-17,13);if(arm>0){for(let k=1;k<17;k++)w[k]*=1-arm;w[0]=arm}
  const top=[...w.keys()].sort((a,b)=>w[b]-w[a]).slice(0,4),all=top.reduce((s,k)=>s+w[k],0);for(const k of top){SI.push(k);SW.push(w[k]/all)}
  // For the shader: distance to the glove's edge, distance to the nearest joint, back or palm side, and how enclosed the spot is.
  const {L,cut}=chains[mine],[s,,seg]=along(mine,x,y,z),on=far[mine]<GLOVE+5&&(mine<4?joints[mine][0](x,y,z)>0:true);
  A.push(on&&cut?cut-s:40,on?min(abs(s-L[0]),abs(s-L[0]-L[1]),20):20,-dot3(m,on?rest[mine].N[seg]:[0,0,1]),clamp((field(x+m[0]*7,y+m[1]*7,z+m[2]*7)+1)/7.4,.25,1))
 }
 // Nails on the bare fingertips.
 for(const f of [0,1,4]){
  const {P:J,D,N:pad,x}=rest[f],{L,r}=chains[f],base=P.length/3,U=8,W=10,s0=L[2]*.42,s1=L[2]+r[3]*.62,wide=f===4?62:58;
  for(let i=0;i<=U;i++)for(let j=0;j<=W;j++){
   const u=i/U,q=j/W*2-1,s=lerp(s0,s1,u)-(1-u)*2.2*q*q*-1-(u>.8?(u-.8)*7*q*q:0),a=q*wide*RAD*(.86+.14*sin(u*PI)),R=lerp(r[2],r[3],clamp(s/L[2],0,1))+.45-.5*q*q*q*q-(i===0?.7:0)-max(0,s-L[2])*.16,dir=add3(add3([0,0,0],pad[2],-cos(a)),x,sin(a)),p=add3(add3(J[2],D[2],s),dir,R);
   P.push(...p);N.push(...dir);SI.push(boneOf(f,2),0,0,0);SW.push(1,0,0,0);A.push(-100-u,20,q,1);if(i<U&&j<W){const k=base+i*(W+1)+j;I.push(k,k+W+1,k+1,k+1,k+W+1,k+W+2)}
  }
 }
 const make=side=>{
  const g=new T.BufferGeometry(),flip=(a,k)=>{const o=new Float32Array(a.length);for(let i=0;i<a.length;i++)o[i]=a[i]*k*(i%3||side>0?1:-1);return o},idx=side>0?I:I.map((v,i)=>I[i%3===1?i+1:i%3===2?i-1:i]);
  g.setAttribute('position',new T.BufferAttribute(flip(P,.001),3));g.setAttribute('normal',new T.BufferAttribute(flip(N,1),3));g.setAttribute('skinIndex',new T.Uint16BufferAttribute(SI,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(SW,4));g.setAttribute('aHand',new T.Float32BufferAttribute(A,4));g.setIndex(idx);g.keep=true;return g
 };
 return {[1]:make(1),[-1]:make(-1),field}
}
let handGeo,handMat={},clothMat,sleeveGeo;
// A headlamp's worth of light on the hands while a catch is held up in the dark. Off otherwise.
const handLight={value:col(0)},byLamp='uniform vec3 uLamp;\n',lampLight='#include <lights_fragment_end>\nreflectedLight.directDiffuse+=BRDF_Lambert(material.diffuseColor)*uLamp*(.25+.75*max(0.,dot(geometryNormal,normalize(vec3(-.5,.62,.75)))));';
// Glove, skin and nails share one material, told apart by the numbers stored with each point.
function handSkin(side){
 if(handMat[side])return handMat[side];const m=handMat[side]=std(0xffffff,.8,0,{envMap:studioLight(),envMapIntensity:.25});m.keep=true;m.customProgramCacheKey=()=>'hand';
 m.onBeforeCompile=s=>{
  s.uniforms.uNoise=shared.uNoise;s.uniforms.uLamp=handLight;s.uniforms.uSide={value:side};
  s.vertexShader='attribute vec4 aHand;varying vec4 vHand;varying vec3 vRest,vRestN;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvHand=aHand;vRest=position*1000.;vRestN=normal;');
  s.fragmentShader=byLamp+`varying vec4 vHand;varying vec3 vRest,vRestN;uniform sampler2D uNoise;uniform float uSide;float handRough,handHigh;
  vec4 around(float k){vec3 w=pow(abs(vRestN),vec3(4.));w/=w.x+w.y+w.z;return texture(uNoise,vRest.yz*k)*w.x+texture(uNoise,vRest.xz*k)*w.y+texture(uNoise,vRest.xy*k)*w.z;}
  `+s.fragmentShader.replace('#include <lights_fragment_end>',lampLight).replace('#include <color_fragment>',`#include <color_fragment>
  {
   float cut=vHand.x,joint=vHand.y,back=vHand.z,shut=vHand.w;vec4 fine=around(.0131),wide=around(.0027);
   if(cut<-50.){
    // Nail: pale at the root and the free edge.
    float u=-cut-100.;vec3 c=mix(vec3(.60,.33,.26),vec3(.72,.47,.39),smoothstep(.2,.0,u-.1*back*back));c=mix(c,vec3(.74,.62,.5),smoothstep(.86,.93,u));c*=1.-.35*smoothstep(.82,1.,abs(back));
    diffuseColor.rgb=c;handRough=.3;handHigh=0.;
   }else{
    float top=smoothstep(-.1,.45,back),low=smoothstep(-.1,.45,-back),cover=smoothstep(-.12,.12,cut);
    // Skin: warmer over the joints and at the tips, with creases where it folds.
    float fold=(smoothstep(.35,1.,cos(joint*3.4))*exp(-joint*.42)*top+(1.-smoothstep(.2,.9,joint))*low),flush=exp(-joint*.22)*top*.6+smoothstep(-15.,-32.,cut)*.55;
    vec3 skin=mix(vec3(.50,.268,.172),vec3(.575,.33,.222),wide.r)*(.9+.2*fine.r);skin=mix(skin,vec3(.56,.225,.155),flush*.55);skin*=1.-.42*fold;
    // Glove: knit on the back, ribbed where it bends, suede on the palm, a stitched seam down each side and a rolled hem.
    float bend=smoothstep(9.,4.,joint)*top,rib=.5+.5*cos(joint*2.3),knuckle=smoothstep(66.,70.,vRest.y)*smoothstep(86.,82.,vRest.y)*top*step(19.,joint),bar=.5+.5*cos(vRest.y*1.35);
    float seam=smoothstep(.085,.03,abs(back))*step(.42,fract((vRest.y+vRest.z)*.27)),hem=smoothstep(3.1,2.5,cut),stitch=smoothstep(.45,.2,abs(cut-4.1))*step(.4,fract(atan(vRestN.x,vRestN.z)*4.4));
    vec3 knit=vec3(.034,.048,.053)*(.72+.56*fine.r),suede=vec3(.088,.088,.079)*(.7+.6*fine.g*.5+.3*wide.r),g=mix(knit,suede,smoothstep(.15,.5,-back));
    g*=1.-.45*bend*(1.-rib)-.4*knuckle*(1.-bar);
    // Working gloves: raised, dotted pads on the palm and the undersides of the fingers, each with a sewn edge, and a strap round the wrist.
    vec2 m=vec2(vRest.x*uSide,vRest.y),q=m-vec2(21.,35.);q=vec2(q.x*.92+q.y*.39,q.y*.92-q.x*.39);
    float palm=smoothstep(.1,.4,-back),d1=pow(pow(abs(q.x/14.),2.6)+pow(abs(q.y/24.),2.6),.385),d2=pow(pow(abs((m.x+17.)/13.),2.6)+pow(abs((m.y-35.)/27.),2.6),.385),d3=pow(pow(abs((m.x+3.)/34.),4.)+pow(abs((m.y-75.-.05*m.x)/8.5),3.),.3),d=min(d1,min(d2,d3)),onFinger=step(94.,m.y)*step(19.,joint+13.);
    float pad=max(smoothstep(1.03,.97,d)*step(m.y,92.),smoothstep(5.,6.5,joint)*onFinger)*palm,sew=smoothstep(.075,.03,abs(d-1.13))*step(m.y,92.)*palm*step(.38,fract((m.x+m.y)*.24)),dots=smoothstep(.36,.2,length(fract(vec2(m.x+floor(m.y*.42)*1.2,m.y)*vec2(.42,.42))-.5));
    g=mix(g,vec3(.021,.024,.026)*(1.+.9*dots),pad);g=mix(g,vec3(.33,.2,.07),sew*.8);
    float strap=smoothstep(-9.5,-8.5,vRest.y)*smoothstep(8.5,7.5,vRest.y),weave=.5+.5*sin(vRest.y*3.1)*sin((vRest.x+vRest.z)*2.2),tab=strap*smoothstep(8.,7.,abs(m.x-6.))*smoothstep(.2,.5,back);g=mix(g,vec3(.028,.033,.034)*(.8+.5*weave),strap);g=mix(g,vec3(.44,.24,.055),max(tab,strap*smoothstep(1.1,.6,abs(abs(vRest.y+.5)-6.6))*.7));
    g=mix(g,vec3(.02,.028,.031),hem);g=mix(g,vec3(.30,.19,.075),max(seam*.55,stitch*.8)*(1.-hem));
    diffuseColor.rgb=mix(skin,g,cover);handRough=mix(.56-.08*flush,mix(.88,.78,pad),cover);
    handHigh=mix(-.28*fold+.05*fine.r,.16*fine.r+bend*rib*.5+knuckle*bar*.45+hem*.55-seam*.2+pad*(.5+.16*dots)-sew*.2+strap*(.7+.12*weave),cover);
   }
   diffuseColor.rgb*=mix(.4,1.,shut);
  }`).replace('#include <roughnessmap_fragment>','float roughnessFactor=handRough;').replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
  {vec3 at=-vViewPosition,sx=dFdx(at),sy=dFdy(at),r1=cross(sy,normal),r2=cross(normal,sx);float det=dot(sx,r1);vec2 dh=vec2(dFdx(handHigh),dFdy(handHigh))*.001;normal=normalize(abs(det)*normal-sign(det)*(dh.x*r1+dh.y*r2));}`)
 };
 return m
}
// The jacket sleeve: gathered at the cuff, with loose folds that lengthen toward the elbow.
function sleeveShape(){
 const P=[],U=[],C=[],I=[],n=104,m=64,len=440;
 for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
  const t=pow(i/n,1.35),s=t*len,u=j/m,a=u*TAU,k=s/len,wide=lerp(37,47,smoothstep(k,0,.3))+14*smoothstep(k,.25,1),deep=lerp(30.5,42,smoothstep(k,0,.3))+15*smoothstep(k,.25,1);
  const ridge=(x,z,q)=>1-abs(2*n2(x,z,q)-1),gather=ridge(u*4,s*.105+40,3)*exp(-s/60)*4.6*smoothstep(s,3,13),loose=(pow(ridge(u*4+s*.012,s*.034+9,3),1.6)-.42)*9*smoothstep(s,18,90)+(pow(ridge(u*8-s*.03+3,s*.052+31,7),2)-.33)*4.5*smoothstep(s,10,60),small=(n2(u*32,s*.16+70,31)-.5)*1.5*smoothstep(s,8,40);
  const puff=gather+loose+small,r=1+puff/42,edge=i===0?.9:1;
  P.push(sin(a)*wide*r*edge*.001,(-22-s-(i===0?-1.5:0))*.001,(cos(a)*deep*r*edge+1)*.001);U.push(u*3,s*.012);const shade=clamp(.72+.058*puff,.38,1.12);C.push(shade,shade,shade);
  if(i<n&&j<m){const q=i*(m+1)+j;I.push(q,q+m+1,q+1,q+1,q+m+1,q+m+2)}
 }
 const g=geometry(P,I,U,C),v=g.attributes.normal;for(let i=0;i<=n;i++){const a=i*(m+1),b=a+m,x=v.getX(a)+v.getX(b),y=v.getY(a)+v.getY(b),z=v.getZ(a)+v.getZ(b),l=1/hypot(x,y,z);v.setXYZ(a,x*l,y*l,z*l);v.setXYZ(b,x*l,y*l,z*l)}
 // The bound edge of the cuff.
 const T0=[],T1=[],TI=[];for(let i=0;i<=8;i++)for(let j=0;j<=m;j++){const a=j/m*TAU,b=i/8*TAU,r=1+cos(b)*.045;T0.push(sin(a)*37.2*r*.001,(-25.5+sin(b)*4.4)*.001,(cos(a)*30.8*r+1)*.001);T1.push(j/m*8,i/8);if(i<8&&j<m){const q=i*(m+1)+j;TI.push(q,q+1,q+m+1,q+1,q+m+2,q+m+1)}}
 const cuff=geometry(T0,TI,T1);g.keep=cuff.keep=true;return [g,cuff]
}
const trimMat=std(0xc98a3c,.7);trimMat.keep=true;
function makeHand(parent,side=1){
 const g=group(parent);handGeo??=handSurface();sleeveGeo??=sleeveShape();clothMat??=Object.assign(std(0x525d43,.95,0,{bumpMap:noiseMap,bumpScale:.7,vertexColors:true,side:T.DoubleSide}),{keep:true,onBeforeCompile(s){s.uniforms.uLamp=handLight;s.fragmentShader=byLamp+s.fragmentShader.replace('#include <lights_fragment_end>',lampLight)},customProgramCacheKey:()=>'sleeve'});
 const skin=new T.SkinnedMesh(handGeo[side],handSkin(side)),bones=Array.from({length:17},()=>new T.Bone()),h={g,skin,bones,side,pose:null,over:0};
 skin.add(bones[1]);bones[1].add(bones[0]);for(let f=0;f<5;f++){bones[1].add(bones[boneOf(f,0)]);bones[boneOf(f,0)].add(bones[boneOf(f,1)]);bones[boneOf(f,1)].add(bones[boneOf(f,2)])}
 poseHand(h,restPose);g.add(skin);skin.updateMatrixWorld(true);skin.bind(new T.Skeleton(bones));skin.frustumCulled=false;
 for(const [k,m]of [[0,clothMat],[1,trimMat]]){const o=mesh(bones[0],sleeveGeo[k],m);o.frustumCulled=false}
 return h
}
const _hb=new T.Matrix4(),_hq=new T.Quaternion(),_h1=vec(),_h2=vec(),_h3=vec();
// Bend the fingers. A pose is [swing, first, second, third] for each finger and then the thumb.
function poseHand(h,pose){
 h.pose=pose;const s=h.side;
 for(let f=0;f<5;f++){
  const a=pose[f],{at,L}=chains[f],[x,y,z]=chainFrame(f,a[0]),c=cos(a[1]*RAD),d=sin(a[1]*RAD),b=h.bones[boneOf(f,0)];
  b.quaternion.setFromRotationMatrix(_hb.makeBasis(_h1.set(...x),_h2.set(y[0]*c+z[0]*d,y[1]*c+z[1]*d,y[2]*c+z[2]*d),_h3.set(z[0]*c-y[0]*d,z[1]*c-y[1]*d,z[2]*c-y[2]*d)));b.quaternion.y*=s;b.quaternion.z*=s;
  b.position.set(at[0]*s*.001,at[1]*.001,at[2]*.001);
  for(const i of [1,2]){const q=h.bones[boneOf(f,i)],t=a[i+1]*RAD*.5;q.position.set(0,L[i-1]*.001,0);q.quaternion.set(sin(t),0,0,cos(t))}
 }
}
const mixPose=(a,b,t)=>a.map((r,f)=>r.map((v,i)=>lerp(v,b[f][i],t)));
// Point the forearm toward the elbow, but only as far as a wrist bends in comfort. e is the way to the elbow in the hand's own frame.
function aimArm(h,e){
 const s=h.side,l=e.length()||1,x=e.x*s/l,y=max(.04,-e.y/l),z=e.z/l;let a=atan2(-x,y),b=atan2(-z,hypot(x,y));
 const k=hypot(a/((a>0?35:18)*RAD),b/((b>0?46:40)*RAD));h.over=k;if(k>1){a/=k;b/=k}h.bent=[a/RAD,b/RAD];
 h.bones[0].quaternion.setFromUnitVectors(_h1.set(0,-1,0),_h2.set(-sin(a)*cos(b)*s,-cos(a)*cos(b),-sin(b)))
}
// Try small changes to one finger for as long as they bring it closer to what is asked.
function settle(f,a,cost){
 const lim=f<4?[[-16,18],[-14,88],[2,108],[1,70]]:[[-40,62],[-28,42],[-8,58],[-12,74]];let step=12,best=cost(chainPoints(f,a),a);a=[...a];
 for(let n=0;n<90&&step>.25;n++){
  let better=false;for(let j=0;j<4;j++)for(const s of [-step,step]){const b=[...a];b[j]=clamp(b[j]+s,...lim[j]);const c=cost(chainPoints(f,b),b);if(c<best-1e-6){best=c;a=b;better=true}}
  if(!better)step*=.55
 }
 return a
}
const far3=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
// Bend each finger until it meets the thing it is closing on. gap(p) is the distance from a point to that thing. Long steps first, then short ones.
function closeFingers(gap,{from=[6,8,4],swing=[-4,-1,3,7],most=[84,104,64],rate=[1,1.15,.7]}={}){
 return chains.slice(0,4).map(({r},f)=>{
  let a=[swing[f],...from];const held=[0,0,0],hit=b=>{const {P}=chainPoints(f,b);for(let i=2;i>=0;i--)for(const k of [.35,.7,1])if(gap([0,1,2].map(q=>lerp(P[i][q],P[i+1][q],k)))<lerp(r[i],r[i+1],k)+GLOVE-.5)return i;return -1};
  for(let n=0,step=6;n<90&&!held.every(Boolean);n++){
   const b=a.map((v,j)=>j&&!held[j-1]?min(most[j-1],v+rate[j-1]*step):v),i=hit(b);
   if(i>=0&&step>.8){step*=.4;continue}
   if(i>=0){for(let j=0;j<=i;j++)held[j]=1;step=3;continue}
   a=b;for(let j=0;j<3;j++)if(a[j+1]>=most[j])held[j]=1
  }
  return a
 })
}
// Height of the palm above the bones at a point.
const palmMap=new Map();
function palmAt(x,y){const key=x+','+y;if(palmMap.has(key))return palmMap.get(key);handGeo??=handSurface();let z=44;while(z>0){const d=handGeo.field(x,y,z);if(d<=0)break;z-=max(.25,d*.8)}palmMap.set(key,z);return z}
// A hand closed round a bar of radius R. The bar crosses the palm at a slant, with the thumb lying along it or wrapped over it.
const grips=new Map();
function barGrip(R,{tilt=34,x=0,y=70,thumb='along',reach=56,roll=38}={}){
 const key=[R,tilt,x,y,thumb,reach,roll].join();if(grips.has(key))return grips.get(key);
 const t=tilt*RAD,A=[cos(t),sin(t),0],B=[x,y,palmAt(x,y)+R-.8];
 // Lift it until no part of the palm sticks into it.
 for(let n=0;n<40;n++){let sunk=0;for(let q=-52;q<=10;q+=4)for(let j=-3;j<=3;j++){const b=j*.42,o=add3(add3(add3(B,A,q),[sin(t),-cos(t),0],sin(b)*R),[0,0,1],-cos(b)*R);sunk=max(sunk,-handGeo.field(...o))}if(sunk<1.6)break;B[2]+=.5}
 const gap=p=>hypot(...cross3(add3(p,B,-1),A))-R,pose=closeFingers(gap);
 const up=[sin(t),-cos(t),0],b=(thumb==='along'?roll:112)*RAD,out=[up[0]*cos(b),up[1]*cos(b),sin(b)],goal=add3(add3(B,A,thumb==='along'?reach:16),out,R+chains[4].r[3]+(thumb==='along'?-1:13)),way=thumb==='along'?A:cross3(A,out).map(v=>-v);
 pose.push(settle(4,[6,4,14,16],({P,D,N},a)=>far3(P[3],goal)+90*(1-dot3(D[2],way))+60*(1+dot3(N[2],out))+[1,2].reduce((s,i)=>s+max(0,chains[4].r[i]-.5-gap(P[i]))**2*6,0)+.012*((a[2]-14)**2+(a[3]-16)**2)+.006*a[0]**2));
 const grip={pose,B,R,tilt:t};grips.set(key,grip);return grip
}
// Put a hand on a bar. at is a point on it, f runs along it toward the thumb, n points out of the palm into it; all in the parent's frame.
function seatBar(h,grip,at,f,n){
 const s=h.side,c=cos(grip.tilt),d=sin(grip.tilt);n=_h3.copy(n).addScaledVector(f,-n.dot(f)).normalize();const g=s>0?_h1.crossVectors(n,f):_h1.crossVectors(f,n),X=_h2.copy(f).multiplyScalar(c).addScaledVector(g,-d),Y=g.multiplyScalar(c).addScaledVector(f,d);
 h.g.position.copy(at).addScaledVector(X,-grip.B[0]*.001).addScaledVector(Y,-grip.B[1]*.001).addScaledVector(n,-grip.B[2]*.001);X.multiplyScalar(s);
 h.g.quaternion.setFromRotationMatrix(_hb.makeBasis(X,Y,n))
}
// Thumb and two fingers on a round knob whose free end points into the palm.
function knobGrip(R){
 const key='knob'+R;if(grips.has(key))return grips.get(key);
 const K=[15,91,57],at=(deg,r)=>[K[0]+cos(deg*RAD)*(R+r-.6),K[1]+sin(deg*RAD)*(R+r-.6),K[2]],gap=p=>hypot(p[0]-K[0],p[1]-K[1])-R;
 const pinch=(f,deg)=>settle(f,[0,46,48,24],({P,N},a)=>{const u=at(deg,chains[f].r[3]);return far3(P[3],u)+25*(1+dot3(N[2],unit3(add3(u,K,-1))))+max(0,chains[f].r[2]+1-gap(P[2]))**2*4+.02*(a[3]-.5*a[2])**2});
 const pose=[pinch(0,62),pinch(1,112),[5,60,66,34],[9,64,68,36]];
 pose.push(settle(4,[20,6,12,14],({P,D,N},a)=>{const u=at(-88,chains[4].r[3]);return far3(P[3],u)+30*(1+dot3(N[2],[0,-1,0]))+max(0,chains[4].r[2]+.5-gap(P[2]))**2*4+.01*((a[2]-14)**2+(a[3]-16)**2)}));
 const grip={pose,K,R};grips.set(key,grip);return grip
}
const openHand=[[-6,14,20,9],[-1,13,20,9],[5,15,22,10],[11,18,24,11],[-4,-4,6,8]]
// ---- Holding a fish. Its real cross-section is what the fingers close on.
// Distance from a point to the body, both in the fish's own frame, in metres.
function fishGap(def,size){
 const n=80,[top,bot,wid]=trophyRows(def).map(r=>Float32Array.from({length:n+2},(_,i)=>sampleForm(r,min(1,i/n))*size));
 return (x,y,z)=>{const q=clamp(bodyT(x/size),0,1)*n,i=q|0,t=q-i,u=lerp(top[i],top[i+1],t),d=lerp(bot[i],bot[i+1],t),w=lerp(wid[i],wid[i+1],t),c=(u-d)/2,r=(u+d)/2,a=(y-c)/r,b=z/w,k=hypot(a,b);return k<1e-4?-min(r,w):k*(k-1)/hypot(a/r,b/w)}
}
// Put a hand against the fish at x. Y is the way the fingers point and n the way the palm faces, in the fish's frame; by is where along the hand the fish rests.
// thumb is where its tip should lie: how far toward the thumb's side, how high up the near flank (0 belly, 1 back).
function cradle(h,def,size,x,Y,n,{by=62,bx=0,thumb=[.045,.3],most,swing=[-5,-1,4,9],from=[-26,2,1],press=2.2}={}){
 const s=h.side,gap=fishGap(def,size),t=clamp(bodyT(x/size),0,1),rows=trophyRows(def),belly=-sampleForm(rows[1],t)*size,back=sampleForm(rows[0],t)*size;handGeo??=handSurface();
 n=vec(...n).normalize();const Yv=vec(...Y).addScaledVector(n,-vec(...Y).dot(n)).normalize(),X=(s>0?vec().crossVectors(Yv,n):vec().crossVectors(n,Yv)),B=[bx,by,palmAt(bx,by)-1],o=vec(x,(belly+back)/2,0);
 // Out from the middle of the body to the skin on the side the palm is on.
 for(let i=0;i<60;i++){const d=-gap(o.x,o.y,o.z);if(d<.0002)break;o.addScaledVector(n,-d*.9)}
 const place=()=>h.g.position.copy(o).addScaledVector(X,-B[0]*.001).addScaledVector(Yv,-B[1]*.001).addScaledVector(n,-B[2]*.001);place();
 const at=p=>vec().copy(h.g.position).addScaledVector(X,p[0]*.001).addScaledVector(Yv,p[1]*.001).addScaledVector(n,p[2]*.001),near=p=>{const q=at(p);return gap(q.x,q.y,q.z)*1000};
 // Ease it away until the palm only just presses in.
 for(let i=0;i<70;i++){let sunk=0;for(let a=-34;a<=30;a+=8)for(let b=14;b<=84;b+=7){const z=palmAt(a,b);if(z>1)sunk=max(sunk,-near([a,b,z]))}if(sunk<press)break;o.addScaledVector(n,-.0008);place()}
 const pose=closeFingers(near,{from,swing,most:most||[86,86,60]}),tx=x+thumb[0],tt=clamp(bodyT(tx/size),0,1),lo=-sampleForm(rows[1],tt)*size,hi=sampleForm(rows[0],tt)*size,ty=lerp(lo,hi,thumb[1]),mid=(lo+hi)/2,half=(hi-lo)/2,goal=vec(tx,ty,sampleForm(rows[2],tt)*size*sqrt(max(0,1-((ty-mid)/half)**2))),d=goal.clone().sub(h.g.position),g=[d.dot(X)*1000,d.dot(Yv)*1000,d.dot(n)*1000];
 // The thumb wraps up the near side: its pad on the skin, none of it inside the fish.
 const reach=start=>settle(4,start,({P,D,N},a)=>{const r=chains[4].r;return far3(P[3],g)*.5+(near(P[3])-r[3])**2*2.5+[1,2].reduce((q,i)=>q+max(0,r[i]-near(P[i]))**2*5+max(0,(r[i]+r[i+1])/2-near([0,1,2].map(k=>(P[i][k]+P[i+1][k])/2)))**2*5,0)+.015*((a[2]-12)**2+(a[3]-14)**2)}),score=a=>{const {P}=chainPoints(4,a);return far3(P[3],g)};
 const tries=[[6,0,12,14],[48,-10,10,14],[30,20,20,20]].map(reach);pose.push(tries.sort((a,b)=>score(a)-score(b))[0]);
 poseHand(h,pose);X.multiplyScalar(s);h.g.quaternion.setFromRotationMatrix(_hb.makeBasis(X,Yv,n))
}
