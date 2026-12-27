// The Angler, a deep-sea angler fish almost ninety metres long. Its own frame has x toward the mouth, y up and z to its right, with the hinge of the jaws at the
// origin, and it is drawn ANG times larger than it is modelled. Head and trunk are sheets of skin, sculpted once: brows over sunken eyes, hollow cheeks, gills, ribs. The
// graphics card opens the jaws and bends the trunk (angFlex); angBent() does the same sum here, for whoever has to know where a point of the skin is. A stalk over the
// mouth carries the esca, the blue light it lures with. On its back, where the sun has reached it for a hundred years, lies a small island.
const ANG=2.5,ANG_LONG=19;
const angRows={up:[6.6,7.2,7.3,6.9,6,4.8,3.5,2.3,1.5,1.05],down:[6.2,7,7.2,6.8,5.8,4.4,3.1,2,1.3,.95],wide:[7.3,7.9,8,7.5,6.5,5.1,3.7,2.4,1.4,.75]};
const angAt=(row,s)=>{const k=clamp(s/ANG_LONG,0,1)*9,i=min(8,floor(k));return max(.3,curveAt(angRows[row],i,k-i))};
// aFlex: how far a point swings with the jaw (up is positive), whether it belongs to the trunk, and how loosely it hangs.
const angFlex=`attribute vec3 aFlex;uniform float uJaw;uniform vec2 uBend,uWag;
// Where the body is almost straight sin(q)/b would lose all its digits on the graphics card and the skin would break into steps, so the first terms of the series stand in for it.
void flexIt(inout vec3 p,inout vec3 n){
 if(aFlex.x!=0.){float a=uJaw*aFlex.x,c=cos(a),s=sin(a);mat2 R=mat2(c,s,-s,c);p.xy=R*p.xy;n.xy=R*n.xy;}
 if(aFlex.y>0.){float s=-p.x,b=length(uBend)+1e-6,q=b*max(0.,s),sp=sin(q),cp=cos(q),dy=uBend.x/b,dz=uBend.y/b,run=q<.03?max(0.,s)*(1.-q*q/6.):sp/b,side=q<.03?max(0.,s)*q*.5:(1.-cp)/b;
  vec3 C=vec3(s>0.?-run:-s,side*dy,side*dz+uWag.x*.0085*s*s*sin(uWag.y-s*.21)),Y=vec3(dy*sp,cp+dz*dz*(1.-cp),-dy*dz*(1.-cp)),Z=vec3(dz*sp,-dy*dz*(1.-cp),cp+dy*dy*(1.-cp)),X=cross(Y,Z);
  p=C+Y*p.y+Z*p.z;n=normalize(X*n.x+Y*n.y+Z*n.z);}
 if(aFlex.z>0.){float q=aFlex.z*aFlex.z;p.z+=q*.55*sin(uTime*1.45+p.x*.8);p.x+=q*.4*sin(uTime*1.1+p.z*.7);p.y+=q*.12*sin(uTime*1.9+p.z);}
}`;
// Where vertex i of a sheet of skin is at this moment, in the frame of the body.
function angBent(M,g,i,out){
 const P=g.attributes.position,F=g.attributes.aFlex,U=M.uni;out.fromBufferAttribute(P,i);if(!F)return out;const j=F.getX(i);
 if(j){const a=U.uJaw.value*j,c=cos(a),s=sin(a),x=out.x;out.x=c*x-s*out.y;out.y=s*x+c*out.y}
 if(F.getY(i)>0){const s=-out.x,y=out.y,z=out.z,o=spineOf({bend:[U.uBend.value.x,U.uBend.value.y],wag:0},s,_as);out.copy(o.c);out.x+=.62;out.z+=U.uWag.value.x*.0085*s*s*sin(U.uWag.value.y-s*.21);out.addScaledVector(o.y,y).addScaledVector(o.z,z)}
 return out
}
const _as={c:vec(),y:vec(),z:vec()};
// Long gouges over head and flank, each a line between two places given as a share of the way round and of the way back.
const angScars=[[.18,.35,.4,.72,.022],[.22,.3,.46,.62,.016],[.74,.5,.62,.95,.024],[.79,.46,.68,.86,.014],[.55,.2,.52,.5,.014]];
const scarAt=(list,u,v)=>{let k=0;for(const [a,b,c,d,w]of list){const x=c-a,y=d-b,t=clamp(((u-a)*x+(v-b)*y)/(x*x+y*y),0,1);k=max(k,exp(-((hypot(u-a-x*t,v-b-y*t)/(w*(1-.6*abs(2*t-1))))**2)))}return k};
const angCache=new Map(),eyeCap=new T.SphereGeometry(1,32,16,0,TAU,0,1.5).rotateX(PI/2);eyeCap.keep=true;
function anglerModel(){
 const M={root:group(null),jaws:[],flaps:[]},body=M.body=group(M.root),r=rng(415);body.scale.setScalar(ANG);
 const uni=M.uni={uJaw:{value:0},uBend:{value:new T.Vector2()},uWag:{value:new T.Vector2()},uEsca:{value:0},uThroat:{value:0},uStare:{value:1}};
 const uses='uniform float uEsca,uThroat,uStare;\n',with2=(m,fs)=>{const base=m.onBeforeCompile,key=m.customProgramCacheKey();m.onBeforeCompile=s=>{base(s);Object.assign(s.uniforms,uni);s.fragmentShader=uses+s.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+fs)};m.customProgramCacheKey=()=>key+fs;return m};
 // Black and brown, blotched like old wood under water, pale where something has scarred it. Rows of small lights run along its flanks and breathe from head to tail; the
 // gills are lit from inside.
 const hide=M.hide=with2(beastHide({flex:angFlex,uni,deep:1.25,rough:.6,coat:.42,tone:`
  float am=hA*.8+hB*.45;diffuseColor.rgb=mix(vec3(.036,.032,.031),vec3(.15,.12,.088),smoothstep(.42,.86,am));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.062,.034),smoothstep(.52,.8,tri(vR+21.,hideW,.06))*.55);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.29,.22),smoothstep(.6,.86,hC)*smoothstep(.48,.72,hB)*.42);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.24,.19,.145),vTone.w*.6);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.33,.27)*(.7+.6*hC),vTone.z*.8);`}),`{
  float ss=-vR.x,ph=abs(atan(vR.z,vR.y)),rr=length(vR.yz),spots=0.;if(ss>1.2&&ss<18.)for(int i=0;i<3;i++){float row=float(i),line=1.36+.42*row+.05*sin(ss*.9+row*2.),u=fract(ss/.92+row*.37)-.5,w=(ph-line)*rr,q=.1+.045*sin(floor(ss/.92+row*.37)*7.3+row*5.);spots+=smoothstep(q,q*.35,length(vec2(u*.92,w)))+.16*smoothstep(q*4.,0.,length(vec2(u*.92,w)));}
  totalEmissiveRadiance+=vec3(.045,.42,1.05)*spots*uEsca*(.45+.55*sin(uTime*2.1-ss*.62));float gill=vTone.y*vTone.y;totalEmissiveRadiance+=mix(vec3(.3,.008,.004),vec3(1.1,.16,.05),gill*gill)*gill*(.03*uEsca+.75*uThroat)*(.55+.45*sin(uTime*1.6-ss*1.4))*(.25+.75*smoothstep(.2,.8,.5+.5*sin(vR.y*9.+hB*7.+vR.x*2.)));}`);
 const flesh=with2(beastHide({flex:angFlex,uni,deep:.42,rough:.5,coat:.6,tone:`diffuseColor.rgb=mix(vec3(.12,.02,.022),vec3(.36,.1,.09),hB)*(.6+.6*hC);`}),
  `{float vein=pow(1.-abs(sin(vR.x*1.1+vR.z*.35+3.4*hA)),10.)+.7*pow(1.-abs(sin(vR.z*1.3-vR.y*.6+4.*hB)),14.);totalEmissiveRadiance+=vec3(.5,.035,.045)*(vTone.r+.12)*uThroat*(.05+.8*vein)*(.7+.3*sin(uTime*1.7));}`);
 const stain=mapTexture(32,128,c=>{const g=c.createLinearGradient(0,128,0,0);g.addColorStop(0,'#2e1a10');g.addColorStop(.1,'#5e4228');g.addColorStop(.3,'#a99266');g.addColorStop(.7,'#d9d3ba');g.addColorStop(1,'#f1f0e4');c.fillStyle=g;c.fillRect(0,0,32,128);const q=rng(5);for(let i=0;i<110;i++){c.fillStyle='rgba(50,30,16,'+.2*q()+')';c.fillRect(q()*32,30+q()*98,.6+q()*1.6,8+q()*44)}});
 const tooth=with2(decorate(new T.MeshPhysicalMaterial({color:0xffffff,roughness:.24,clearcoat:.7,clearcoatRoughness:.2,map:stain,side:T.DoubleSide})),'totalEmissiveRadiance+=diffuseColor.rgb*(vec3(.10,.17,.2)*(.1+.5*uNight)*(.25+uEsca)+vec3(.10,.012,.008)*uThroat);'),horn=decorate(std(0x15120f,.42)),iron=decorate(std(0x4a3427,.8,.35));
 const gum=decorate(new T.MeshPhysicalMaterial({color:0x35120f,roughness:.62,clearcoat:.35,clearcoatRoughness:.4}));
 const barb=beastHide({flex:angFlex,uni,deep:.4,rough:.5,coat:.5,tone:'diffuseColor.rgb=vec3(.05,.042,.038);'});
 const lampMat=M.lamp=std(0x9fdcff,.3,0,{emissive:0x2f9dff,emissiveIntensity:5}),core=M.core=flat(0xd6f2ff),strand=M.strand=std(0x1b3a52,.5,0,{emissive:0x1f7fe0,emissiveIntensity:1.5});
 // Every sheet is worked out once, however many of them swim about.
 const sheet=(name,m,make)=>{const known=angCache.get(name);if(known){const o=mesh(body,known,m);o.frustumCulled=false;flexShadow(o,angFlex,uni);return o}const o=make(m);angCache.set(name,o.geometry);flexShadow(o,angFlex,uni);return o};
 // ---- Trunk: from under the edge of the skull to the root of the tail.
 const side=q=>span(q,.62,2.5,.3),trunk=(u,v)=>{const s=lerp(-.4,ANG_LONG,v),a=PI+u*TAU,c=cos(a),n=sin(a);return [-s,c*(c>0?angAt('up',s):angAt('down',s)),n*angAt('wide',s)]},round2=u=>{const q=abs(wrap(PI+u*TAU));return q};
 const slit=(s,q)=>{let k=0;for(const c of [2.5,3.45,4.35])k=max(k,hill(s,c+.5*(q-1.5)**2,.17));return k*span(q,.95,2.25,.22)};
 M.trunk=sheet('trunk',hide,m=>hideSheet(body,m,112,92,trunk,(u,v)=>{
  const s=lerp(-.4,ANG_LONG,v),q=round2(u),x=cos(q),z=sin(q);let d=(fb(s*.42+5,q*2.1,4)-.5)*1.5+(fb(s*1.3+2,q*5+3,3)-.5)*.5;
  d+=.55*(1-smoothstep(s,1.5,1.95))*side(q);d-=1.25*slit(s,q);d+=.34*hill(s,2.98,.3)*side(q)+.3*hill(s,3.92,.3)*side(q);
  // Ribs show through the flank, a ridge runs along it, and knuckles down the back.
  d+=.42*max(0,sin(s*2.5))**2*span(s,5.6,14.5,1.6)*span(q,.8,2.35,.4)-.22*span(s,5.6,14.5,1.6)*span(q,.8,2.35,.4);d+=.34*hill(q,1.62,.1)*span(s,4.8,17.5,1);d+=(.32+.3*max(0,sin(s*4.4)))*hill(q,0,.12)*span(s,8.6,18.6,.8);d-=.4*scarAt([[.3,.5,.42,.72,.012],[.33,.47,.45,.69,.01],[.62,.35,.7,.6,.014]],u,v);
  return d*(1-.5*smoothstep(s,13,19))
 },()=>[0,1,0],{ring:true,tint:(u,v)=>{const s=lerp(-.4,ANG_LONG,v),q=round2(u);return [slit(s,q),scarAt([[.3,.5,.42,.72,.012],[.33,.47,.45,.69,.01],[.62,.35,.7,.6,.014]],u,v),smoothstep(q,2,2.9)]}}));
 // ---- Jaws. u runs round the lip from corner to corner, v from the lip back over the skull, whose edge lies over the trunk like a plate.
 const W=t=>1-smoothstep(t,.2,1);
 for(const top of [true,false]){
  const reach=top?6.8:8.3,s=top?1:-1,turn=top?.86:-1.08,J={top,shells:[],turn},name=top?'upper':'lower',mid=u=>abs(1-2*u);
  const outer=(u,v)=>{const a=u*PI,sa=max(1e-4,sin(a)),ca=cos(a),t=v*1.1,q=min(1,t),b=sin(PI*pow(q,.8))*sa,rear=max(0,t-1);const lx=reach*pow(sa,.72);
   return [lerp(lx,0,q)+b*(top?1.15:1.9)-rear*15,lerp(top?.42*sa:-.25*sa,s*angAt(top?'up':'down',0)*sa,pow(q,top?.92:.8))+s*b*(top?.62:.8)+s*rear*4*sa,7.3*ca*(1+.06*sin(PI*q)+rear*.5)]};
  const relief=top?(u,v)=>{
   const k=mid(u),t=v*1.1,edge=smoothstep(sin(u*PI),0,.35);let d=(fb(u*9+3,t*3.2,4)-.5)*1.1+(fb(u*25,t*9+7,3)-.5)*.3;
   // A keel down the middle; brows that run down toward it, sharp on their lower side; sunken sockets under them; cheekbones, and hollows in front.
   d+=(.5+.28*sin(t*34))*hill(k,0,.05)*span(t,.14,1,.12);const c=lerp(.2,.55,pow(t,.8)),w=k>c?.05:.15;d+=1.5*hill(k,c,w)*span(t,.2,1.02,.22);d-=1.75*hill(k,.665,.095)*hill(t,.56,.17);d+=.85*hill(k,.84,.06)*span(t,.2,.95,.2);d-=.55*hill(k,.79,.1)*hill(t,.2,.12);
   d-=.7*hill(k,.13,.032)*hill(t,.2,.05);d+=.32*hill(k,.13,.075)*hill(t,.2,.1);d+=.16*sin(t*62)*exp(-((t/.24)**2));d-=.42*scarAt(angScars,u,v);d+=.4*smoothstep(v,.86,.95);return d*edge
  }:(u,v)=>{
   const k=mid(u),t=v*1.1,edge=smoothstep(sin(u*PI),0,.35);let d=(fb(u*9+13,t*3+2,4)-.5)*1.2+(fb(u*24+4,t*9,3)-.5)*.3;
   d+=.95*hill(k,0,.07)*span(t,0,.5,.1);d+=1.15*hill(t,.17,.075);d-=.6*hill(t,.33,.08);d+=.34*sin(u*PI*22)*span(t,.28,.95,.15);d-=.35*scarAt([[.3,.05,.36,.5,.016],[.68,.1,.6,.42,.014]],u,v);d+=.4*smoothstep(v,.86,.95);return d*edge
  };
  J.shells.push({o:sheet(name,hide,m=>hideSheet(body,m,84,38,outer,relief,(u,v)=>[turn*W(v*1.1),0,0],{flip:top,tint:(u,v)=>[0,top?scarAt(angScars,u,v):scarAt([[.3,.05,.36,.5,.016],[.68,.1,.6,.42,.014]],u,v),top?0:.35+.5*smoothstep(v,.2,.7)]}))});
  const lining=(u,v)=>{const a=u*PI,sa=max(1e-4,sin(a)),ca=cos(a),q=v*v*(3-2*v),lx=reach*pow(sa,.72);return [lerp(lx-.5*sa,-5.4,v),lerp(top?.42*sa:-.25*sa,s*2.7*sa,q)+s*sin(PI*v)*2.1*sa,lerp(7.3*ca*.95,2.9*ca,q)]};
  J.shells.push({o:sheet(name+'In',flesh,m=>{const o=hideSheet(body,m,56,24,lining,(u,v)=>((fb(u*7+3,v*5,4)-.5)*.8+.17*sin(v*46+2*sin(u*9))*span(v,.1,.8,.2)+(top?.4:.55)*hill(u,.5,.05)*span(v,.12,.9,.2))*smoothstep(sin(u*PI),0,.3),(u,v)=>[turn*W(v),0,0],{flip:!top}),A=o.geometry.attributes.aTone;for(let j=0;j<=24;j++)for(let i=0;i<=56;i++){const k=(i+j*57)*4;A.array[k]*=lerp(1,.1,pow(j/24,.8))}return o})});
  // What stands on them turns with them as one piece: lips, gums, two rows of teeth like broken glass, and below, bony thorns.
  const g=J.g=group(body),at=(a,k=1)=>{const sa=sin(a);return [reach*k*pow(sa,.72),top?.42*sa:-.25*sa,7.3*k*cos(a)]},dn=top?-1:1,loose=[];
  const lipTube=limbTube(g,hide,Array.from({length:23},(_,i)=>{const p=at(.02+i/22*(PI-.04));return [p[0]+.05,p[1]-dn*.12+.06*sin(i*2.7),p[2]]}),[.3,.5,.66,.58,.7,.6,.68,.56,.5,.3],12,90);loose.push(hideFlex(lipTube,[0,0,0],[.8,0,0,.25]));
  for(const row of [0,1]){
   const count=(top?25:29)-(row?8:0);for(let i=0;i<count;i++){
    const a=lerp(row?.34:.2,PI-(row?.34:.2),(i+.5+(r()-.5)*.55)/count),p=at(a,row?.86:1),k=abs(a/PI-.5)*2,fang=row?0:hill(k,.16,.06)+.8*hill(k,.5,.05),l=row?.5+1.1*r():(.8+2.4*pow(r(),1.8)+1.5*fang*(.5+.5*r()))*(.55+.45*sin(a))*(top?.9:1.06),w=.085+.075*l,cx=-sin(a)*.9,cz=-cos(a),lean=(r()-.5)*.3; r();
    const pts=[[p[0]-.15,p[1]-dn*.25,p[2]*.985],[p[0]-.1+cx*.05*l,p[1]+dn*l*.36,p[2]*.985+cz*.05*l+lean*.3],[p[0]-.1+cx*.17*l,p[1]+dn*l*.72,p[2]*.985+cz*.15*l+lean*.7],[p[0]-.1+cx*.36*l,p[1]+dn*l,p[2]*.985+cz*.32*l+lean]];
    limbTube(g,tooth,pts,[w,w*.8,w*.5,.01],9,12).geometry.attributes.uv.array.forEach((v,i,a)=>{if(i&1)a[i]=v/3});
    if(!row){const q=ball(g,gum,p[0]-.12,p[1]-dn*.02,p[2]*.985,w*1.25,w*.95,w*1.3);q.rotation.z=dn*.2}
   }
  }
  if(!top){
   for(let i=0;i<46;i++){const a=lerp(.3,PI-.3,r()),p=at(a),l=.35+1.9*r()**2.2,t=.2+.55*r();limbTube(g,horn,[[p[0]*(1-t*.3)+.5,p[1]-1.1*t-.5,p[2]*(1-t*.05)],[p[0]*(1-t*.3)+.85,p[1]-1.1*t-.5-l*.5,p[2]*(1-t*.05)+(r()-.5)*.4],[p[0]*(1-t*.3)+.6+(r()-.5)*.5,p[1]-1.1*t-.5-l,p[2]*(1-t*.05)+(r()-.5)*.6]],[.1,.06,.01],6,8)}
   // Lights under the lip, and a ship's anchor that it has carried for a long time.
   for(let i=0;i<26;i++){const a=lerp(.3,PI-.3,i/25),p=at(a);ball(g,strand,p[0]+.42,p[1]-.62-.12*(i%2),p[2]*1.01,.07+.05*(i%3===0))}
   const y0=-.9,z0=4.9,x0=5.9;limbTube(g,iron,[[x0,y0+.3,z0],[x0+.5,y0-1.2,z0+.2],[x0+.6,y0-3.1,z0+.2]],[.13,.14,.16],8,14);for(const q of [-1,1])limbTube(g,iron,[[x0+.6,y0-3,z0+.2],[x0+.62,y0-2.9,z0+.2+q*.9],[x0+.6,y0-2.1,z0+.2+q*1.35]],[.17,.15,.05],8,14);rod(g,iron,[x0+.35,y0-.7,z0-.7],[x0+.45,y0-.7,z0+1],.08);for(let i=0;i<9;i++){const h=hoop(g,iron,x0-.2-i*.42,y0+.25+.5*sin(i*.35),z0+i*.13,.2,.055);h.rotation.set(i%2*PI/2,.5,.4)}
  }
  for(const o of loose)o.removeFromParent();batch(g);for(const o of loose)g.add(o);
  if(!top){// Beards of loose skin, each with a spark at its end.
   for(let i=0;i<13;i++){const a=lerp(.5,PI-.5,i/12),p=at(a),l=2.2+3.4*r(),q=limbTube(body,barb,[[p[0]*.86,p[1]-1.5,p[2]*.9],[p[0]*.9,p[1]-1.5-l*.5,p[2]*.94],[p[0]*.84,p[1]-1.5-l,p[2]*.9]],[.13,.075,.03],7,14),n=q.geometry.attributes.position.count,F=[];for(let k=0;k<n;k++)F.push(turn*.93,0,floor(k/8)/14*1.5);hideFlex(q,[0,0,0]);q.geometry.setAttribute('aFlex',new T.Float32BufferAttribute(F,3))}
  }
  M.jaws.push(J)
 }
 // Throat: a tunnel that goes on into the dark.
 {const o=hideSheet(body,flesh,30,12,(u,v)=>{const a=u*TAU,q=lerp(1,.24,pow(v,.7));return [-5.3-v*8,sin(a)*2.72*q-v*1.2,cos(a)*2.92*q]},(u,v)=>.22*sin(v*40)+(fb(u*8,v*6,3)-.5)*.4,()=>[0,0,0],{ring:true}),A=o.geometry.attributes.aTone.array;for(let k=0;k<A.length;k+=4)A[k]*=.16*(1-floor(k/4/31)/12)**1.4;ball(body,flat(0),-12.6,-1.1,0,.9)}
 // ---- Eyes: blind white once, now lit from somewhere behind, under heavy lids. They follow whoever is near.
 const orb=with2(decorate(new T.MeshPhysicalMaterial({color:0xffffff,roughness:.07,clearcoat:1,clearcoatRoughness:.04}),'vEN=objectNormal;',`vec3 en=normalize(vEN);float er=acos(clamp(en.z,-1.,1.)),ea=atan(en.y,en.x),ev=texture(uNoise,vec2(ea*.32,er*.5)).r,es=texture(uNoise,vec2(ea*1.9,er*.13)).a;
  float iris=smoothstep(.86,.78,er),slit=smoothstep(.115,.07,abs(en.x)*(1.+1.6*abs(en.y)))*smoothstep(.7,.62,abs(en.y));vec3 ec=mix(mix(vec3(.05,.022,.02),vec3(.24,.1,.07),ev),vec3(.42,.56,.55)*(.45+.8*es),iris);ec*=1.-.75*smoothstep(.62,.84,er)*iris;diffuseColor.rgb=mix(ec,vec3(.004),slit*iris);`,'','varying vec3 vEN;',{vhead:'varying vec3 vEN;'}),'totalEmissiveRadiance+=vec3(.34,.78,.92)*(.35+.8*es)*iris*(1.-slit)*(1.-.7*smoothstep(.45,.82,er))*uStare;');
 M.eyes=[-1,1].map(s=>{
  const u=.5+s*.665/2,v=.56/1.1,a=u*PI,sa=sin(a),lx=6.8*pow(sa,.72),b=sin(PI*pow(.56,.8))*sa,at=vec(lerp(lx,0,.56)+b*1.15,lerp(.42*sa,6.6*sa,pow(.56,.92))+b*.62,7.3*cos(a)*1.06),out=vec(.52,.42,-s*.74).normalize();
  const g=group(body);at.addScaledVector(out,-1.05);g.userData={at,w:W(.56)*.86,s};g.rotation.order='YXZ';const face=group(g);face.quaternion.setFromUnitVectors(vec(0,0,1),out);
  const eye=mesh(face,eyeCap,orb,0,0,0);eye.scale.setScalar(1.02);const lid=(geo,rx,rz)=>{const o=mesh(face,geo,hide);hideFlex(o,[0,0,0],[.55,0,0,0]);o.rotation.set(rx,0,rz);return o};
  const upper=lid(new T.SphereGeometry(1.17,30,12,0,TAU,0,1.12),.88,-s*.42),lower=lid(new T.SphereGeometry(1.13,30,10,0,TAU,0,.92),PI-.62,-s*.2);return {g,face,eye,upper,lower,out,s,rest:upper.rotation.x}
 });
 // ---- Horns behind the brows, swept back. They stay low, or they would stick out of the water beside the island.
 for(const s of [-1,1])for(const [k,l,y]of [[.62,3.6,.7],[.76,3,.25],[.9,2.4,-.1]]){const a=(1-k)*PI/2,b=vec(.4,sin(a)*6.4,s*cos(a)*7.6);limbTube(body,horn,[[b.x,b.y,b.z],[b.x-l*.5,b.y+y,b.z+s*l*.28],[b.x-l,b.y+y*.6,b.z+s*l*.3]],[.52,.36,.02],10,18)}
 // Harpoons that never got through, their lines long rotted off.
 for(const [x,y,z,a,b]of [[-7.2,4.6,3.9,.9,.4],[-9.4,2.6,-5.2,-.8,.2],[2.2,4.9,-3.4,-.5,.7]]){const q=vec(x,y,z),e=q.clone().add(vec(-.6*b,2.3*b+.5,a*2));rod(body,iron,q.toArray(),e.toArray(),.05,.05,6);pipe(body,ropeMat,[e.toArray(),[e.x-.5,e.y-.4,e.z+a*.3],[e.x-1.1,e.y-1.5,e.z+a*.2]],.035,false,10)}
 // ---- Spines down the back with skin between them, fins like hands, and the tail.
 const web=beastHide({flex:angFlex,uni,deep:.55,rough:.5,coat:.3,tone:`float wr=vTone.z;diffuseColor.rgb=mix(vec3(.05,.036,.034),vec3(.17,.1,.08),hB)*(.55+.7*wr);`}),fan=(p,rays,root,long,spread,lean,torn=.2)=>{
  const o=hideSheet(p,web,rays*6,16,(u,v)=>{const a=lerp(-spread,spread,u)+lean,rib=abs(sin(u*rays*PI)),l=long*(1-.24*abs(u*2-1))*(1-torn*(1-rib)*v*1.2*(.5+n2(u*rays*1.7,3)))*v;return [-cos(a)*l,lerp(root*(u*2-1),sin(a)*l+root*(u*2-1)*.6,min(1,v*1.4)),.12*(1-rib)*sin(v*PI)]},(u,v)=>.2*(1-abs(sin(u*rays*PI)))**3*(1-v),()=>[0,0,0],{tint:(u)=>[0,(1-abs(sin(u*rays*PI)))**2,0]});return o};
 M.tail=group(body);fan(M.tail,10,1,7.6,.92,0,.3);M.hands=[-1,1].map(s=>{const g=group(body);hideFlex(limbTube(g,hide,[[.6,0,0],[-.6,-.1,s*.5],[-1.9,-.3,s*.9]],[1.15,.98,.6],14,14),[0,0,0],[.8,0,0,0]);const f=group(g,-1.5,-.3,s*.8);fan(f,7,.7,4.6,.78,-.12,.25);f.rotation.y=-s*.35;return {g,f,s}});
 M.spines=[10.3,11.5,12.7,13.8,14.8,15.7].map((s,i)=>{const g=group(body),h=2.9-.28*i;limbTube(g,horn,[[0,-.5,0],[-.4,h*.5,0],[-1.5,h,0]],[.27,.16,.012],9,12);if(i<5)hideSheet(g,web,8,8,(u,v)=>[-u*1.2-v*1.35*(1-u*.12),lerp(-.3-u*.5,h*(.9-.24*sin(u*PI))-u*.55,v),0],()=>0,()=>[0,0,0],{tint:u=>[0,.4,0]});return {g,s}});
 // ---- The stalk, and the esca at its end.
 {const n=M.sn=36,m=8,U=[],I=[];for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){U.push(i/n*5,j/m);if(i<n&&j<m){const q=i*(m+1)+j;I.push(q,q+1,q+m+1,q+1,q+m+2,q+m+1)}}const g=new T.BufferGeometry(),N=(n+1)*(m+1);g.setAttribute('position',new T.BufferAttribute(new Float32Array(N*3),3).setUsage(T.DynamicDrawUsage));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setIndex(I);M.stalk=mesh(body,g,decorate(new T.MeshPhysicalMaterial({color:0x2a2320,roughness:.5,clearcoat:.5,clearcoatRoughness:.4,bumpMap:noiseMap,bumpScale:3}),'','','gl_FragColor.rgb+=vec3(.02,.045,.07)*uNight*pow(max(0.,1.-abs(dot(normalize(normal),normalize(vViewPosition)))),3.);'));M.stalk.frustumCulled=false}
 const E=M.esca=group(body);
 limbTube(E,lampMat,[[0,.95,0],[.05,.45,0],[0,-.15,0],[0,-.85,0]],[.16,.62,.78,.2],22,26);ball(E,core,0,.02,0,.3,.42,.3);for(let i=0;i<7;i++){const a=i/7*TAU;pipe(E,strand,[[cos(a)*.18,.85,sin(a)*.18],[cos(a)*.74,.15,sin(a)*.74],[cos(a)*.5,-.62,sin(a)*.5]],.03,false,12)}
 for(let i=0;i<17;i++){const a=i/17*TAU+.2,l=1+2.2*r(),k=.3+.5*r();limbTube(E,strand,[[cos(a)*.3,.35,sin(a)*.3],[cos(a)*(.75+k),.3-l*.25,sin(a)*(.75+k)],[cos(a)*(.7+k*1.2),-.2-l*.8,sin(a)*(.7+k*1.2)]],[.06,.038,.01],6,14);ball(E,lampMat,cos(a)*(.7+k*1.2),-.25-l*.8,sin(a)*(.7+k*1.2),.05+.05*r())}
 batch(E);
 {const c=mapTexture(128,128,x=>{const g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(190,232,255,1)');g.addColorStop(.12,'rgba(96,180,255,.55)');g.addColorStop(.4,'rgba(30,96,220,.14)');g.addColorStop(1,'rgba(0,20,80,0)');x.clearRect(0,0,128,128);x.fillStyle=g;x.fillRect(0,0,128,128)});M.halo=mesh(M.root,new T.PlaneGeometry(1,1),flat(0xffffff,{map:c,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false}),0,0,0,false);M.halo.renderOrder=4;M.halo.frustumCulled=false}
 M.isle=anglerIsle(body,r);
 M.root.traverse(o=>{if(o.isMesh){o.geometry.keep=o.material.keep=true;for(const t of Object.values(o.material))if(t?.isTexture)t.keep=true}});return M
}
// What grows on its back: moss and grass on a hump of old mud, pebbles along the shore, a dead tree, pale mushrooms, and what is left of somebody's boat.
function anglerIsle(parent,r){
 const moon='gl_FragColor.rgb+=(.35+diffuseColor.rgb)*vec3(.05,.085,.12)*uNight*(1.-uStorm*.6);';
 const p=group(parent),R=4.7,P=[],C=[],U=[],I=[],n=16,m=46,high=(q,a)=>1.5*pow(max(0,1-(q/R)**2),1.15)+.5*(fb(q*cos(a)*.7+4,q*sin(a)*.7+4,3)-.45)*(1-smoothstep(q,R*.6,R))-1.7*smoothstep(q,R*.86,R*1.18);
 for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){const q=i/n*R*1.18*(1+.09*sin(j/m*TAU*3+1)+.06*sin(j/m*TAU*5)),a=j/m*TAU,y=high(q,a),k=.7+.6*fb(q*cos(a)*2+9,q*sin(a)*2+9,3),g=smoothstep(y,.28,.75);P.push(q*cos(a),y,q*sin(a));U.push(q*cos(a)*.4,q*sin(a)*.4);const w=smoothstep(y,-.5,.16),mud=fb(q*cos(a)*1.1+3,q*sin(a)*1.1+8,4);C.push(lerp(lerp(.05,.3,w)*(.6+.8*mud),.055+.05*mud,g)*k,lerp(lerp(.052,.25,w)*(.6+.8*mud),.085+.06*mud,g)*k,lerp(lerp(.045,.17,w)*(.6+.8*mud),.03,g)*k);if(i<n&&j<m){const b=i*(m+1)+j;I.push(b,b+1,b+m+1,b+1,b+m+2,b+m+1)}}
 const soil=decorate(std(0xffffff,.95,0,{vertexColors:true,bumpMap:noiseMap,bumpScale:1.6,side:T.DoubleSide}),'','',moon),stone=decorate(std(0x5c5a52,.9,0,{bumpMap:noiseMap,bumpScale:1.4}),'','',moon),wood=decorate(std(0x5a4d3e,.92,0,{bumpMap:noiseMap,bumpScale:1.2}),'','',moon),plank=decorate(std(0x6d3b2c,.85));
 mesh(p,geometry(P,I,U,C),soil);const put=(q,a,up=0)=>[q*cos(a),high(q,a)+up,q*sin(a)];
 const pebble=new T.IcosahedronGeometry(1,1);for(let i=0;i<150;i++){const a=r()*TAU,q=i<130?R*(.74+.36*r()):R*.6*r(),s=.05+.4*r()**2.6,o=mesh(p,pebble,stone,...put(q,a,-s*.2));o.scale.set(s*1.3,s*.8,s);o.rotation.set(r(),r()*6,r())}
 const t0=put(1.1,.7,-.15);limbTube(p,wood,[t0,[t0[0]+.12,t0[1]+1.4,t0[2]-.1],[t0[0]-.18,t0[1]+2.7,t0[2]+.12],[t0[0]+.25,t0[1]+3.9,t0[2]+.32]],[.3,.19,.13,.03],10,22);
 for(const [h,a,l]of [[1.5,.4,1.5],[2.1,2.9,1.7],[2.7,4.6,1.2],[3.1,1.4,.95],[3.4,5.7,.7]])limbTube(p,wood,[[t0[0],t0[1]+h,t0[2]+.05],[t0[0]+cos(a)*l*.55,t0[1]+h+.25*l,t0[2]+sin(a)*l*.55],[t0[0]+cos(a)*l,t0[1]+h+.55*l,t0[2]+sin(a)*l]],[.085,.05,.01],6,10);
 // Ribs of a rowing boat, one oar still standing.
 for(let i=0;i<4;i++){const x=-2.2+i*.55,z=1.5+.1*i,y=high(hypot(x,z),atan2(z,x));limbTube(p,plank,[[x,y-.15,z-.75],[x,y+.55-.09*i,z-.62],[x,y+.95-.16*i,z-.38]],[.05,.05,.03],6,8);limbTube(p,plank,[[x,y-.15,z+.75],[x,y+.42-.05*i,z+.62],[x,y+.7-.2*i,z+.42]],[.05,.05,.03],6,8)}
 {const q=put(2.7,2.35,-.2);limbTube(p,plank,[q,[q[0]+.25,q[1]+1.1,q[2]+.1],[q[0]+.55,q[1]+2.3,q[2]+.22]],[.045,.04,.04],8,8);const o=ball(p,plank,q[0]+.62,q[1]+2.6,q[2]+.25,.15,.36,.03);o.rotation.z=-.24}
 {const cap=std(0x7fd8c8,.5,0,{emissive:0x2fd9c0,emissiveIntensity:1.1});decorate(cap,'','totalEmissiveRadiance*=.08+uNight*(.75+.25*sin(uTime*.9+vP.x));'.replace('totalEmissiveRadiance','diffuseColor.rgb')+'');for(let i=0;i<64;i++){const a=i<38?2.6+(r()-.5)*2.4:r()*TAU,q=1+2.7*r(),s=.03+.085*r()**1.5,b=put(q,a,.02);cyl(p,stone,b[0],b[1]+s,b[2],s*.25,s*2.2);ball(p,cap,b[0],b[1]+s*2.1,b[2],s,s*.6,s)}}
 {const G=[],K=[],J=[];for(let i=0;i<1700;i++){const a=r()*TAU,q=R*.74*sqrt(r()),b=put(q,a,-.03),w=.012+.012*r(),h=.12+.34*r()*(1-q/R*.6),d=r()*TAU,lx=(r()-.5)*.3,lz=(r()-.5)*.3,k=G.length/3;G.push(b[0]-cos(d)*w,b[1],b[2]-sin(d)*w,b[0]+cos(d)*w,b[1],b[2]+sin(d)*w,b[0]+lx,b[1]+h,b[2]+lz);const s=.6+.7*r();K.push(.045*s,.08*s,.025*s,.045*s,.08*s,.025*s,.15*s,.2*s,.06*s);J.push(k,k+1,k+2)}
  mesh(p,geometry(G,J,null,K),decorate(std(0xffffff,.8,0,{vertexColors:true,side:T.DoubleSide}),'transformed.x+=.05*sin(uTime*1.7+position.x*3.+position.z*2.)*smoothstep(.2,1.6,position.y);'))}
 {const G=[],K=[],J=[];for(let i=0;i<150;i++){const a=r()*TAU,q=R*(.86+.2*r()),b=put(q,a,.02),l=.6+2.2*r()**1.6,w=.05+.05*r();for(let k=0;k<=4;k++){const t=k/4,x=b[0]+cos(a)*(.3+.5*t),z=b[2]+sin(a)*(.3+.5*t),y=b[1]-l*t;G.push(x-sin(a)*w*(1-t*.6),y,z+cos(a)*w*(1-t*.6),x+sin(a)*w*(1-t*.6),y,z-cos(a)*w*(1-t*.6));const c=.5+.5*r();for(let n=0;n<2;n++)K.push(.07*c,.12*c,.05*c);if(k){const n=G.length/3;J.push(n-4,n-3,n-2,n-3,n-1,n-2)}}}
  mesh(p,geometry(G,J,null,K),decorate(std(0xffffff,.5,0,{vertexColors:true,side:T.DoubleSide}),'transformed.x+=.12*sin(uTime*1.1+position.y*2.+position.z)*max(0.,-position.y);'))}
 batch(p);return p
}
// ---- The living thing. turn and bend work as they do for the squid; open is how wide the mouth is, tip where the esca hangs, light how bright it burns, stare how
// brightly its eyes are lit and gaze what they are turned to.
function anglerState(){return {at:vec(0,-60,0),v:vec(),q:new T.Quaternion(),aim:new T.Quaternion(),spin:vec(),f:vec(1,0,0),u:vec(0,1,0),r:vec(0,0,1),bend:[0,0],wag:.6,beat:0,open:.12,tip:vec(9,9,0),tv:vec(),light:0,throat:0,stare:.5,gaze:null}}
const _ag=vec(),_ah=vec(),_ai=vec(),_aj=vec(),_ak=vec(),_eq=new T.Quaternion();
// The way the body bends s metres behind the hinge, and the beat of its tail.
function anglerSpine(A,s,o=spine){return spineOf({bend:A.bend,wag:0},s,o),o.c.x+=.62,o.c.z+=A.wag*.0085*s*s*sin(A.beat-s*.21),o}
// A point of its own frame, out in the world.
const anglerPoint=(A,x,y,z,out)=>out.copy(A.at).addScaledVector(A.f,x*ANG).addScaledVector(A.u,y*ANG).addScaledVector(A.r,z*ANG);
// How the stalk hangs: the esca swings after every movement of the head.
function swingEsca(A,to,dt){for(const c of ['x','y','z']){A.tv[c]+=((to[c]-A.tip[c])*7-A.tv[c]*2.1)*dt;A.tip[c]+=A.tv[c]*dt}}
function poseAnglerModel(M,A){
 const B=M.body,U=M.uni;B.position.copy(A.at);B.quaternion.copy(A.q);U.uEsca.value=A.light;U.uThroat.value=A.throat;U.uJaw.value=A.open;U.uBend.value.set(A.bend[0],A.bend[1]);U.uWag.value.set(A.wag,A.beat);U.uStare.value=A.stare;
 const deepDown=!A.small&&!under&&A.at.y+A.f.y*7*ANG<-11.7*ANG;for(const o of M.bulk??=B.children.filter(o=>o!==M.esca&&o!==M.stalk))o.visible=!deepDown;
 if(!deepDown){
  // The upper jaw lifts, the lower one drops farther.
  for(const J of M.jaws)J.g.rotation.z=J.turn*A.open;
  for(const e of M.eyes){
   const a=e.g.userData.w*A.open,c=cos(a),s=sin(a),q=e.g.userData.at;e.g.position.set(c*q.x-s*q.y,s*q.x+c*q.y,q.z);e.g.rotation.set(0,0,a);
   // Each eye turns to what it is looking at as far as it can, and the lids open when it is angry.
   _ag.copy(e.out).applyAxisAngle(_ah.set(0,0,1),a);let tx=0,ty=0;if(A.gaze){_ai.subVectors(A.gaze,A.at);_aj.set(_ai.dot(A.f),_ai.dot(A.u),_ai.dot(A.r)).divideScalar(ANG).sub(e.g.position).normalize().applyAxisAngle(_ah,-a).applyQuaternion(_eq.copy(e.face.quaternion).invert());if(_aj.z>.15){tx=clamp(-atan2(_aj.y,_aj.z),-.55,.55);ty=clamp(atan2(_aj.x,_aj.z),-.6,.6)}}
   e.eye.rotation.x+=(tx-e.eye.rotation.x)*.12;e.eye.rotation.y+=(ty-e.eye.rotation.y)*.12;e.upper.rotation.x=e.rest+.2-.42*min(1,A.stare)
  }
  const ride=(o,s,up,side=0)=>{const {c,y:Y,z:Z}=anglerSpine(A,s);o.position.copy(c).addScaledVector(Y,up).addScaledVector(Z,side);o.quaternion.setFromRotationMatrix(_sm.makeBasis(_ag.crossVectors(Y,Z),Y,Z))};
  ride(M.isle,4.5,angAt('up',4.5)-.42);for(const {g,s}of M.spines)ride(g,s,angAt('up',s));ride(M.tail,ANG_LONG-.4,0);M.tail.rotateY(.5*A.wag*sin(A.beat-ANG_LONG*.21-.9));
  for(const {g,f,s}of M.hands){ride(g,6.4,-2.6,s*7);g.rotateX(s*(.35+.3*sin(A.beat*.8)));f.rotation.x=s*.25*sin(A.beat*.8-.8)}
 }
 // Stalk: up from the forehead, over the mouth and down to the light.
 const t=A.tip,p0=_ag.set(-.5,6.9,0),down=A.flat||0,p1=_ah.set(.2+t.x*.1,lerp(7+max(3.6,(t.y-5)*.75),6.1,down),t.z*.15),p2=_ai.set(t.x*.86,lerp(max(t.y+4.4,p1.y*.98),4.6,down),t.z*.8),p3=_aj.set(t.x,t.y+1.05,t.z),n=M.sn,G=M.stalk.geometry,P=G.attributes.position.array;let k=0;
 for(let i=0;i<=n;i++){const w=i/n,v=1-w,a=v*v*v,b=3*v*v*w,c=3*v*w*w,d=w*w*w,x=a*p0.x+b*p1.x+c*p2.x+d*p3.x,y=a*p0.y+b*p1.y+c*p2.y+d*p3.y,z=a*p0.z+b*p1.z+c*p2.z+d*p3.z;_ak.set(3*v*v*(p1.x-p0.x)+6*v*w*(p2.x-p1.x)+3*w*w*(p3.x-p2.x),3*v*v*(p1.y-p0.y)+6*v*w*(p2.y-p1.y)+3*w*w*(p3.y-p2.y),3*v*v*(p1.z-p0.z)+6*v*w*(p2.z-p1.z)+3*w*w*(p3.z-p2.z)).normalize();
  const rad=lerp(.42,.1,pow(w,.6))*(1+.12*sin(w*46)),nx=-_ak.y,ny=_ak.x,l=hypot(nx,ny)||1;for(let j=0;j<=8;j++){const e=j/8*TAU,ce=cos(e)*rad,se=sin(e)*rad;P[k++]=x+nx/l*ce-ny/l*_ak.z*se;P[k++]=y+ny/l*ce+nx/l*_ak.z*se;P[k++]=z+(ny/l*_ak.x-nx/l*_ak.y)*se}}
 G.attributes.position.needsUpdate=true;G.computeVertexNormals();
 M.esca.position.copy(t);M.esca.rotation.set(-A.tv.z*.05,now*.13,A.tv.x*.05);const L=A.light,beat=L*(.88+.12*sin(now*2.3)+.05*sin(now*7.1));M.lamp.emissiveIntensity=6*beat;M.lamp.color.setRGB(.012+.35*L,.02+.62*L,.026+L);M.core.color.setRGB(.01+2.6*beat,.016+4.4*beat,.02+5.4*beat);M.strand.emissiveIntensity=2*beat;
 const h=M.halo,e=anglerPoint(A,t.x,t.y,t.z,_ag),far=e.distanceTo(camera.position);h.visible=L>.02&&!A.small;if(h.visible){h.position.copy(e);h.quaternion.copy(camera.quaternion);h.scale.setScalar((5+far*.075)*(.8+.4*beat));h.material.opacity=min(1,.85*beat)*smoothstep(far,2.5,11)}
}
let anglerCopy;
function anglerReplica(){
 if(!anglerCopy){const M=anglerModel(),A=anglerState();A.small=true;A.at.set(0,0,0);A.open=.5;A.light=.7;A.wag=.3;A.tip.set(8.6,5.4,.6);poseAnglerModel(M,A);const p=group(null);M.root.scale.setScalar(1/(33*ANG));M.root.position.set(.16,-.02,0);M.root.updateMatrixWorld(true);M.halo.visible=false;p.add(M.root);anglerCopy=p}
 return anglerCopy
}
