// The sperm whale, the only creature of the World class: a hundred and thirty-six metres, twice as long as Jäger. Its own frame has x toward the nose, y up and z to its right,
// with the nose at the origin, drawn WH times larger than it is modelled. One sheet of skin makes the body; jaw, flippers and flukes are sheets of their own. The
// graphics card bends them (whaleFlex): an arc for a turn or a dive, the slow beat that runs down to the tail, the jaw, the flukes and the flippers. whaleSpine() does the
// same sum for whoever has to know where a part of the body is. Its skin tells what it has been through: rings from Jäger's suckers, rakes from other bulls, harpoons.
const WH=3.2,WLONG=42.5,WPIV=17;
// Half-heights and half-widths at tenths of the length, in the units of the model. Between them runs a smooth curve.
const whaleRows={at:[0,.03,.09,.18,.27,.35,.43,.52,.6,.68,.76,.84,.9,.95,1],up:[2.9,3.62,3.92,3.95,3.78,3.72,3.72,3.5,3.12,2.55,1.92,1.34,.98,.72,.5],down:[1.9,2.45,2.62,2.72,3.05,3.72,3.98,3.72,3.12,2.38,1.7,1.12,.8,.6,.42],wide:[1.62,2.12,2.42,2.56,2.78,3.2,3.45,3.3,2.85,2.2,1.5,.92,.6,.44,.34]};
function whaleRow(row,t){const A=whaleRows.at,R=whaleRows[row];let i=0;while(i<A.length-2&&A[i+1]<t)i++;const h=A[i+1]-A[i],k=clamp((t-A[i])/h,0,1),m=j=>j<=0?(R[1]-R[0])/(A[1]-A[0]):j>=A.length-1?(R[j]-R[j-1])/(A[j]-A[j-1]):(R[j+1]-R[j-1])/(A[j+1]-A[j-1]),k2=k*k,k3=k2*k;return (2*k3-3*k2+1)*R[i]+(k3-2*k2+k)*h*m(i)+(3*k2-2*k3)*R[i+1]+(k3-k2)*h*m(i+1)}
const WJAW={x:-.262*WLONG,y:-2.35},WFLUKE=-.952*WLONG,WFIN={x:-.345*WLONG,y:-2.35,z:2.55};
// aFlex: how far a point swings with the jaw, with the flukes and with the flippers (positive on the right side, negative on the left).
const whaleFlex=`attribute vec3 aFlex;uniform float uJaw,uFluke;uniform vec2 uBend,uFlip;uniform vec3 uBeat;
void flexIt(inout vec3 p,inout vec3 n){
 if(aFlex.x!=0.){float a=uJaw*aFlex.x,c=cos(a),s=sin(a);mat2 R=mat2(c,s,-s,c);vec2 h=vec2(${WJAW.x.toFixed(3)},${WJAW.y.toFixed(3)});p.xy=h+R*(p.xy-h);n.xy=R*n.xy;}
 if(aFlex.y!=0.){float a=uFluke*aFlex.y,c=cos(a),s=sin(a);mat2 R=mat2(c,s,-s,c);vec2 h=vec2(${WFLUKE.toFixed(3)},0.);p.xy=h+R*(p.xy-h);n.xy=R*n.xy;}
 if(aFlex.z!=0.){float e=sign(aFlex.z),k=abs(aFlex.z),a=uFlip.x*k,b=uFlip.y*k*e,c=cos(a),s=sin(a);vec3 h=vec3(${WFIN.x.toFixed(3)},${WFIN.y.toFixed(3)},${WFIN.z.toFixed(3)}*e);p-=h;p.z*=e;n.z*=e;mat2 R=mat2(c,s,-s,c);p.zy=R*p.zy;n.zy=R*n.zy;p.z*=e;n.z*=e;c=cos(b);s=sin(b);R=mat2(c,s,-s,c);p.xz=R*p.xz;n.xz=R*n.xz;p+=h;}
 float s=-p.x-${WPIV.toFixed(1)},b=length(uBend)+1e-6,q=b*s,sp=sin(q),cp=cos(q),dy=uBend.x/b,dz=uBend.y/b,run=abs(q)<.03?s*(1.-q*q/6.):sp/b,sd=abs(q)<.03?s*q*.5:(1.-cp)/b;
 vec3 C=vec3(-run-${WPIV.toFixed(1)},sd*dy,sd*dz),Y=vec3(dy*sp,cp+dz*dz*(1.-cp),-dy*dz*(1.-cp)),Z=vec3(dz*sp,-dy*dz*(1.-cp),cp+dy*dy*(1.-cp)),X=cross(Y,Z);
 float t=max(0.,(-p.x-uBeat.z)/(${WLONG.toFixed(1)}-uBeat.z)),w=uBeat.x*t*t,dw=uBeat.x*2.*t/(${WLONG.toFixed(1)}-uBeat.z),f=uBeat.y+p.x*.115,m=dw*sin(f)-w*.115*cos(f),l=inversesqrt(1.+m*m);
 C+=Y*w*sin(f);vec3 Y2=(Y+X*m)*l,X2=(X-Y*m)*l;p=C+Y2*p.y+Z*p.z;n=normalize(X2*n.x+Y2*n.y+Z*n.z);
}`;
function whaleState(){return {at:vec(0,-90,0),v:vec(),q:new T.Quaternion(),aim:new T.Quaternion(),spin:vec(),f:vec(1,0,0),u:vec(0,1,0),r:vec(0,0,1),bend:[0,0],curl:[0,0],wag:1,beat:0,from:9,jaw:.04,fluke:0,flip:[.25,0],stare:.2,gaze:null}}
// Section s of the body, in units behind the nose: its middle and the two axes, in the frame of the body, whose origin is the point WPIV behind the nose.
function whaleSpine(W,s,o){
 const u=s-WPIV,[by,bz]=W.curl,b=hypot(by,bz)+1e-6,q=b*u,sp=sin(q),cp=cos(q),dy=by/b,dz=bz/b,sd=(1-cp)/b,c=o.c.set(-sp/b,sd*dy,sd*dz),Y=o.y.set(dy*sp,cp+dz*dz*(1-cp),-dy*dz*(1-cp)),Z=o.z.set(dz*sp,-dy*dz*(1-cp),cp+dy*dy*(1-cp)),X=_wx.crossVectors(Y,Z);
 const t=max(0,(s-W.from)/(WLONG-W.from)),w=W.wag*t*t,dw=W.wag*2*t/(WLONG-W.from),f=W.beat-s*.115,m=dw*sin(f)-w*.115*cos(f),l=1/sqrt(1+m*m);c.addScaledVector(Y,w*sin(f));Y.addScaledVector(X,m).multiplyScalar(l);return o
}
const _wx=vec(),_wo={c:vec(),y:vec(),z:vec()},_wp=vec(),_wq=vec();
// A place on or in the body, out in the world: s units behind the nose, y over the middle and z to the right of it.
function whalePoint(W,s,y,z,out){const {c,y:Y,z:Z}=whaleSpine(W,s,_wo);const a=c.x+Y.x*y+Z.x*z,b=c.y+Y.y*y+Z.y*z,d=c.z+Y.z*y+Z.z*z;return out.copy(W.at).addScaledVector(W.f,a*WH).addScaledVector(W.u,b*WH).addScaledVector(W.r,d*WH)}
// Long gashes that healed badly, each from one place to another as a share of the way round and of the way back, and how wide.
const whaleGashes=[[.60,.06,.70,.17,.0125],[.635,.055,.74,.165,.0105],[.67,.05,.775,.16,.0095],[.33,.10,.20,.27,.0145],[.30,.33,.43,.47,.016],[.62,.36,.74,.55,.014],[.665,.35,.78,.53,.0105],[.42,.60,.53,.71,.013],[.22,.52,.33,.66,.0115],[.80,.12,.70,.30,.0115],[.10,.42,.22,.58,.013],[.88,.44,.79,.60,.012]];
const whaleCache=new Map();
function whaleModel(){
 const M={root:group(null)},body=M.body=group(M.root);body.scale.setScalar(WH);const skin=M.skin=group(body,WPIV,0,0),r=rng(733);
 const uni=M.uni={uJaw:{value:0},uFluke:{value:0},uBend:{value:new T.Vector2()},uFlip:{value:new T.Vector2()},uBeat:{value:new T.Vector3(0,0,9)},uStare:{value:0},uSoak:{value:1}};
 // Slate and brown under a film of water, folded like a dried plum behind the head. What cut or gripped it left pale lines.
 const marks=`ws=-vR.x;wq=atan(vR.z,vR.y);wr=max(1.,length(vR.yz));pale=0.;rosy=0.;float px=.45*(fwidth(vR.x)+fwidth(vR.y)+fwidth(vR.z))+.008,worn=texture(uNoise,vec2(vR.x*.043,wq*.19)).r;
  // Rings left by the suckers of an arm: two rows along a line that winds round the body. a is where it starts, b its slope, c how it sways, d where it ends.
  #define ARM(s0,s1,q0,sl,sw,R,D) {float i0=floor((ws-s0)/D+.5);for(float k=-1.;k<2.;k+=1.){float i=i0+k,cs=s0+i*D;if(cs<s0||cs>s1)continue;float h=fract(sin(i*12.9898+q0*7.)*43758.5),t=(cs-s0)/(s1-s0),cq=q0+sl*(cs-s0)+sw*sin((cs-s0)*.55),rr=R*(1.-.55*t)*(.8+.4*h);for(float j=-1.;j<2.;j+=2.){float dq=wq-cq-j*rr*1.35/wr;dq=atan(sin(dq),cos(dq));float d=length(vec2(ws-cs-j*D*.24,dq*wr));float ro=rr*(1.+.07*sin(wq*wr*3.1+h*9.)),an=atan(dq*wr,ws-cs-j*D*.24),gone=smoothstep(.1,.75,sin(an*1.5+h*40.)*.5+.5+(worn-.5)*1.4);pale=max(pale,(1.-smoothstep(rr*.07,rr*.07+px,abs(d-ro)))*(.25+.6*h)*(.15+.85*gone)*step(.12,h));rosy=max(rosy,(1.-smoothstep(rr*.5,rr*.97,d))*.4*h);}}}
  ARM(1.2,13.,.55,.16,.5,.52,1.02) ARM(2.,15.5,-1.1,-.09,.7,.46,.92) ARM(6.,21.,2.05,-.13,.42,.4,.84) ARM(17.,31.,-.35,-.075,.5,.42,.88) ARM(4.5,12.,-2.35,.14,.4,.36,.76)
  // Rakes: the teeth of other bulls, four and five lines side by side.
  #define RAKE(s0,q0,an,len,gap,num) {vec2 p=vec2(ws-s0,atan(sin(wq-q0),cos(wq-q0))*wr);float c=cos(an),s=sin(an);p=mat2(c,-s,s,c)*p;p.y+=.05*p.x*p.x/len+.09*sin(p.x*1.3);p.y+=.16*gap*sin(p.x*.8+q0*5.)*sin(floor(p.y/gap+.5)*2.4);float n=clamp(floor(p.y/gap+.5),0.,num),d=abs(p.y-n*gap*(1.+.1*sin(n*4.))),w=(.014+.034*fract(n*.37+q0))*(.5+1.1*texture(uNoise,vec2(p.x*.05+n*.3,q0)).r);pale=max(pale,(1.-smoothstep(w,w+px,d))*smoothstep(len*.5,len*(.4-.27*fract(n*.61+q0)),abs(p.x+len*.14*sin(n*2.1+q0)))*(.3+.55*fract(n*.73+.2))*smoothstep(.22,.5,worn+.25*fract(n*.37)));}
  RAKE(3.4,1.55,.5,5.2,.33,4.) RAKE(7.6,-1.5,-.75,6.,.36,5.) RAKE(9.,.5,.2,6.5,.4,3.) RAKE(19.,1.4,.34,8.,.42,4.) RAKE(24.5,-1.25,-.42,7.5,.38,5.) RAKE(30.,1.1,.25,6.,.34,3.) RAKE(14.5,-.7,.6,5.5,.36,4.) RAKE(1.6,-.5,1.1,3.6,.3,4.) RAKE(27.,2.2,-.3,7.,.4,3.) RAKE(12.,2.4,.2,6.,.38,3.)
  // Hundreds of small scratches, most of them on the head.
  {vec2 g=vec2(ws*.9+wq*2.2,wq*wr*.55-ws*.5);float n=texture(uNoise,vec2(g.x*.035,g.y*.42)).a,k=texture(uNoise,vec2(ws*.02,wq*.11)).r;pale=max(pale,smoothstep(.84,.89,n)*smoothstep(.42,.6,k)*(.42-.24*smoothstep(10.,20.,ws)));g=vec2(ws*.9-wq*2.6,wq*wr*.55+ws*.62);n=texture(uNoise,vec2(g.x*.031+.4,g.y*.37)).a;pale=max(pale,smoothstep(.85,.9,n)*smoothstep(.45,.62,1.-k)*.32);}`;
 const hide=M.hide=beastHide({flex:whaleFlex,uni,unit:WH,scale:1.5,deep:.8,rough:.5,coat:.42,grain:.3,relief:'hA*.42+hC*.05+hD*.016+hWr*.3*hBack-pale*.035',tone:marks+`
  hBack=smoothstep(10.5,15.,ws)*(1.-smoothstep(33.,39.,ws))*smoothstep(.25,.7,abs(wq));{vec3 wp=vR*vec3(.34,1.,1.);float a=tri(wp+3.,hideW,.26),b=tri(wp+11.,hideW,.57);hWr=(1.-abs(2.*a-1.)*1.5)*.7+(1.-abs(2.*b-1.)*1.5)*.3;}
  float wm=hA*.75+hB*.5;diffuseColor.rgb=mix(vec3(.072,.077,.084),vec3(.172,.172,.168),smoothstep(.34,.88,wm));diffuseColor.rgb*=.78+.34*hWr*hBack+.22*(1.-hBack);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.145,.125),smoothstep(.55,.9,hC)*.22);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.33,.30),vTone.y*(.55+.5*hB));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.17,.145),rosy*.5);
  pale*=(.45+.7*hC)*(.6+.6*hD);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.50,.49,.46),clamp(pale,0.,1.)*.8);diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.50,.36,.32),vec3(.68,.62,.56),hC),vTone.z*.85);diffuseColor.rgb*=1.-.93*vTone.w;`,
  glow:`totalEmissiveRadiance+=diffuseColor.rgb*vec3(.05,.07,.085)*uNight;`});
 {const base=hide.onBeforeCompile;hide.onBeforeCompile=q=>{base(q);q.fragmentShader='float ws,wq,wr,pale,rosy,hWr,hBack;\n'+q.fragmentShader}}
 const pink=beastHide({flex:whaleFlex,uni,unit:WH,scale:1.5,deep:.3,rough:.45,coat:.7,tone:'diffuseColor.rgb=mix(vec3(.30,.19,.18),vec3(.56,.44,.40),hB)*(.65+.5*hC);diffuseColor.rgb*=1.-.9*vTone.w;'});
 const sheet=(name,make)=>{const known=whaleCache.get(name),o=known?mesh(skin,known.geometry,known.material===0?hide:pink):make();if(!known)whaleCache.set(name,{geometry:o.geometry,material:o.material===hide?0:1});o.frustumCulled=false;flexShadow(o,whaleFlex,uni);return o};
 // ---- The body. The nose is almost flat: the first rows of the sheet go up its face and round the edge of it.
 const FACE=.13,shape=v=>{if(v<FACE){const a=v/FACE*PI/2;return [.032*(1-pow(cos(a),.72)),pow(sin(a),.72)]}return [lerp(.032,1,pow((v-FACE)/(1-FACE),1.06)),1]},ringAt=u=>PI+u*TAU,off=u=>abs(wrap(ringAt(u)));
 const trunk=(u,v)=>{
  const [t,k]=shape(v),a=ringAt(u),c=cos(a),n=sin(a),e=lerp(2.7,2.05,smoothstep(t,.24,.42)),w=whaleRow('wide',t),h=c>0?whaleRow('up',t):whaleRow('down',t),g=pow(pow(abs(c),e)+pow(abs(n),e),-1/e);
  // Behind the hump the back is a ridge, and the stock of the tail is deep and thin.
  const thin=smoothstep(t,.6,.86),y=c*g*h*k,z=n*g*w*k*(1-.42*thin*c*c);return [-t*WLONG+(1-smoothstep(t,.0,.13))*.16*(y+1),y,z]
 };
 const eyeT=.292,eyeQ=2.02;
 M.trunk=sheet('trunk',()=>hideSheet(skin,hide,150,232,trunk,(u,v)=>{
  const [t,k]=shape(v),s=t*WLONG,q=off(u),face=smoothstep(k,.55,1),back=smoothstep(t,.27,.36)*(1-smoothstep(t,.86,.95)),sd=wrap(ringAt(u));
  const ra=ringAt(u);let d=(fb(s*.2+4+1.3*cos(ra),1.3*sin(ra)+8+s*.04,3)-.5)*.42;
  // Folds along the flank, long and wandering, as in wet cloth.
  const fold=fb(s*.24+3,q*4.2+sd*.15,3);d+=back*.3*(1-abs(2*fold-1)*2.4)*span(q,.35,2.75,.5);
  // The hump, and the knuckles between it and the tail.
  d+=.62*hill(t,.635,.026)*hill(q,0,.42);for(let i=0;i<8;i++)d+=(.34-.03*i)*hill(t,.69+i*.03,.0085)*hill(q,0,.36);
  // Brow, eye socket, the corner of the mouth, and the groove under the head that the lower jaw lies in.
  d+=.42*hill(t,eyeT-.004,.028)*hill(q,eyeQ-.13,.17);d-=.5*hill(t,eyeT,.013)*hill(q,eyeQ,.075);d-=.62*span(t,.035,.262,.02)*smoothstep(q,2.82,2.98);d-=.24*hill(q,2.7,.075)*span(t,.05,.285,.02);
  for(const c of [.272,.292,.312])d-=.15*hill(t,c,.0062)*span(q,2.3,3.1,.25);
  // The blowhole: a slit on the left of the nose, on top.
  d-=.55*hill(sd,-.3,.075)*hill(t,.021,.0105)-.2*hill(sd,-.3,.17)*hill(t,.021,.021);
  d-=.34*scarAt(whaleGashes,u,t);d+=.12*scarAt(whaleGashes.map(([a,b,c,e,w])=>[a,b,c,e,w*1.9]),u,t);return d*(1-.55*smoothstep(t,.88,1))*lerp(.35,1,face)
 },()=>[0,0,0],{ring:true,spread:3,tint:(u,v)=>{const [t]=shape(v),q=off(u),sd=wrap(ringAt(u));return [max(span(t,.03,.275,.03)*smoothstep(q,2.5,2.8)*.9,.4*smoothstep(q,2.35,3)*span(t,.34,.7,.1)*fb(t*30,q*4,3)),min(1,scarAt(whaleGashes,u,t)),max(hill(sd,-.3,.05)*hill(t,.021,.0075),0)]}}));
 // ---- The lower jaw: a long narrow beam that forks at the hinge, pale, with a row of teeth on each side that fit into sockets in the upper one.
 const JL=9.3,jawAt=(q)=>[WJAW.x+q*JL,lerp(-1.9,-2.98,smoothstep(q,-.02,.2))+.34*q*q-.1*sin(q*PI),lerp(1.35,.36,smoothstep(q,0,.42))*(1-.25*smoothstep(q,.8,1))];
 sheet('jaw',()=>{const o=hideSheet(skin,hide,26,46,(u,v)=>{const [x,y,w]=jawAt(v*.999),a=u*TAU,c=cos(a),n=sin(a),e=sqrt(max(0,1-smoothstep(v,.93,1)**2))*.98+.02,h=lerp(.62,.33,smoothstep(v,0,.4));return [x,y+c*h*e,n*w*e]},(u,v)=>(fb(u*5+2,v*14,3)-.5)*.13,()=>[1,0,0],{ring:true,flip:true,tint:(u,v)=>[.9,0,.0]});return o});
 {const known=whaleCache.get('teeth');let o;const bone=M.bone=beastHide({flex:whaleFlex,uni,unit:WH,scale:1.5,deep:.12,rough:.34,coat:.5,grain:.25,tone:'diffuseColor.rgb=mix(vec3(.62,.54,.40),vec3(.86,.81,.70),hB*.6+hC*.4);'});if(known)o=mesh(skin,known.geometry,bone);else{
  const g=group(skin);for(const s of [-1,1])for(let i=0;i<23;i++){const q=lerp(.24,.965,i/22),[x,y,w]=jawAt(q),l=(.5+.16*r())*(1-.35*abs(i/22-.45)*2*.6);limbTube(g,bone,[[x,y+.1,s*w*.74],[x,y+.24,s*w*.8],[x-.03,y+.24+l*.5,s*w*.92],[x-.13,y+.24+l,s*w*1.0]],[.17,.165,.115,.012],10,16)}
  batch(g);o=g.children[0];skin.add(o);g.removeFromParent();hideFlex(o,[1,0,0],[1,0,0,0]);whaleCache.set('teeth',{geometry:o.geometry,material:1})}o.frustumCulled=false;flexShadow(o,whaleFlex,uni)}
 // ---- Flippers, short and broad, and the flukes: two lobes with a notch between them.
 for(const e of [-1,1])sheet('fin'+e,()=>hideSheet(skin,hide,26,26,(u,v)=>{const a=u*TAU,l=4.7,c=lerp(1.02,1.24,sin(min(1,v*1.5)*PI*.5))*sqrt(max(.0009,1-pow(v,3.4))),h=.34*(1-.72*v)*sqrt(max(.002,1-pow(v,4)));const x=cos(a)*c*(1-.1*sin(a)),y=sin(a)*h;return [WFIN.x+x-.55*v-.35*v*v*2,WFIN.y+y-.55*v*l*.42,e*(WFIN.z-.5+v*l*.92)]},(u,v)=>(fb(u*6,v*7+e,3)-.5)*.11+.05*max(0,sin(cos(u*TAU)*9))*smoothstep(v,.4,.8),(u,v)=>[0,0,e*smoothstep(v,.02,.2)],{ring:true,flip:e<0,tint:(u,v)=>[.25*smoothstep(v,.7,1),0,0]}));
 sheet('flukes',()=>hideSheet(skin,hide,28,72,(u,v)=>{
  const a=u*TAU,z=(v*2-1),m=abs(z),e=Math.sign(z)||1,half=5.9,lead=-3.5*pow(m,1.55)-.4*pow(m,6),chord=max(.05,4.25*(1-pow(m,1.12))+.55*m*(1-m)+.2)*sqrt(max(.0009,1-pow(m,10)))-1.15*hill(m,0,.05),h=lerp(.44,.045,pow(m,.7)),x=cos(a),b=sin(a);
  // Thick near the front edge, sharp at the back one.
  const q=.5-.5*x;return [WFLUKE+.75+lead-q*chord-.3*pow(q,2)*sin(m*PI),b*h*pow(max(0,1-q),.42)*1.25*(q<.12?sqrt(q/.12)*.5+.5:1)+.55*m*m,e*m*half]
 },(u,v)=>(fb(u*4,v*16,3)-.5)*.09*(1-abs(v*2-1)),()=>[0,1,0],{ring:true,flip:true,tint:(u,v)=>{const m=abs(v*2-1);return [.18*m,0,0]}}));
 // ---- Eyes: small for the size of it, and as wide as a man is tall all the same. The iris is a dull gold.
 const orb=decorate(new T.MeshPhysicalMaterial({color:0xffffff,roughness:.06,clearcoat:1,clearcoatRoughness:.03}),'vEN=objectNormal;',`vec3 en=normalize(vEN);float er=acos(clamp(en.z,-1.,1.)),ea=atan(en.y,en.x),es=texture(uNoise,vec2(ea*1.7,er*.16)).a,ev=texture(uNoise,vec2(ea*.4,er*.6)).r;float ir=smoothstep(.80,.72,er),pu=smoothstep(.36,.31,length(vec2(en.x*.72,en.y*1.35)));vec3 ec=mix(mix(vec3(.05,.035,.03),vec3(.16,.11,.09),ev),mix(vec3(.20,.12,.035),vec3(.52,.36,.12),es)*(1.15-.6*smoothstep(.45,.76,er)),ir);diffuseColor.rgb=mix(ec,vec3(.004),pu);`,'','varying vec3 vEN;uniform float uStare;',{vhead:'varying vec3 vEN;'});
 {const base=orb.onBeforeCompile;orb.onBeforeCompile=s=>{base(s);Object.assign(s.uniforms,uni);s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.95,.62,.20)*(.3+.8*es)*ir*(1.-pu)*(1.-.6*smoothstep(.4,.76,er))*uStare;')};orb.customProgramCacheKey=()=>'whale eye'}
 M.eyes=[-1,1].map(e=>{const g=group(body),t=eyeT,[x,y,z]=trunk(((e*eyeQ-PI)/TAU+2)%1,(pow((t-.032)/.968,1/1.06))*(1-FACE)+FACE),out=vec(.16,-.16,e).normalize(),face=group(g);g.userData={s:t*WLONG,y:y+.02,z:z-e*.06,e};face.quaternion.setFromUnitVectors(vec(0,0,1),out);const eye=mesh(face,eyeCap,orb);eye.scale.setScalar(.36);
  const lid=(geo,rx)=>{const o=mesh(face,geo,M.lidskin??=decorate(new T.MeshPhysicalMaterial({color:0x4d5054,roughness:.5,clearcoat:.5,clearcoatRoughness:.3,bumpMap:noiseMap,bumpScale:2,side:T.DoubleSide})));o.rotation.x=rx;return o};const upper=lid(new T.SphereGeometry(.415,30,14,0,TAU,0,1.06),.1),lower=lid(new T.SphereGeometry(.40,30,12,0,TAU,0,.86),PI-.16);return {g,face,eye,upper,lower,out,e}});
 // ---- Iron that stayed in it: harpoons with their lines still trailing, and a hawser that has grown into the skin behind the head.
 const iron=decorate(std(0x4b362a,.8,.35)),old=decorate(std(0x5f543c,.95));M.iron=[];
 for(const [t,q,l,lean,line]of [[.44,.42,2.3,.5,3.6],[.475,-.3,1.8,-.4,0],[.39,.95,2,.7,2.6],[.55,-.62,2.4,.2,4.4],[.2,-.5,1.5,-.6,0],[.585,.2,1.7,.3,2.2],[.33,-.95,2.1,.4,3]]){const g=group(body);rod(g,iron,[0,-.4,0],[-.5*l*lean,l,.12*l],.05,.045,7);cyl(g,iron,-.5*l*lean,l+.02,.12*l,.08,.16,.08,8);if(line)limbTube(g,old,[[-.5*l*lean,l*.96,.12*l],[-.5*l*lean-.5,l*.45,.4],[-.5*l*lean-line*.55,.1,.75],[-line-.4,-.25,1.05]],[.045,.045,.04,.02],6,22);batch(g);const w=whaleRow('wide',t),h=whaleRow('up',t);M.iron.push({g,s:t*WLONG,y:cos(q)*h*.97,z:sin(q)*w*.99,q})}
 sheet('hawser',()=>{const n=84,m=7,P=[],I=[],U=[];for(let i=0;i<=n;i++){const a=i/n*TAU,t=.327+.012*sin(a*2+1),c=cos(a),k=sin(a),e=2.4,g=pow(pow(abs(c),e)+pow(abs(k),e),-1/e),y=c*g*(c>0?whaleRow('up',t):whaleRow('down',t))*1.035,z=k*g*whaleRow('wide',t)*1.045,l=hypot(y,z);for(let j=0;j<=m;j++){const b=j/m*TAU,q=.17+.03*sin(i*2.1);P.push(-t*WLONG+sin(b)*q,y+y/l*cos(b)*q,z+z/l*cos(b)*q);U.push(i/n*30,j/m);if(i<n&&j<m){const d=i*(m+1)+j;I.push(d,d+1,d+m+1,d+1,d+m+2,d+m+1)}}}const o=mesh(skin,geometry(P,I,U),pink);hideFlex(o,[0,0,0],[.5,0,0,.35]);return o});
 // Barnacles on the brow, the jaw's edge and the front of the flippers.
 {const G=new T.CylinderGeometry(.35,1,.8,8,1,true),lime=decorate(std(0x77735f,.95,0,{bumpMap:noiseMap,bumpScale:2,side:T.DoubleSide}));const N=210;M.shells=new T.InstancedMesh(G,lime,N);M.shells.frustumCulled=false;body.add(M.shells);M.shellAt=[];const groups=[[.03,.5,.018,.3],[.05,-.9,.02,.25],[.29,1.75,.012,.1],[.29,-1.75,.012,.1],[.16,.1,.03,.3],[.64,0,.02,.5],[.25,2.6,.03,.12],[.25,-2.6,.03,.12],[.36,.3,.03,.3]];for(let i=0;i<N;i++){const [t0,q0,dt,dq]=groups[i%groups.length],t=clamp(t0+(r()+r()-1)*dt,.02,.9),q=q0+(r()+r()-1)*dq,c=cos(q),k=sin(q),e=lerp(2.7,2.05,smoothstep(t,.24,.42)),g=pow(pow(abs(c),e)+pow(abs(k),e),-1/e);M.shellAt.push({s:t*WLONG-(1-smoothstep(t,0,.13))*.16*(c*g*whaleRow('up',t)+1),y:c*g*(c>0?whaleRow('up',t):whaleRow('down',t)),z:k*g*whaleRow('wide',t),k:.04+.09*r()**2,q,a:r()*6})}}
 M.root.traverse(o=>{if(o.isMesh){o.geometry.keep=o.material.keep=true;for(const t of Object.values(o.material))if(t?.isTexture)t.keep=true}});return M
}
const _wm=new T.Matrix4(),_wm2=new T.Matrix4(),_wa=vec(),_wb=vec(),_wc=vec(),_wqq=new T.Quaternion();
function poseWhaleModel(M,W){
 const B=M.body,U=M.uni;B.position.copy(W.at);B.quaternion.copy(W.q);U.uJaw.value=-W.jaw;U.uFluke.value=W.fluke;U.uBend.value.set(W.curl[0],W.curl[1]);U.uFlip.value.set(-W.flip[0],W.flip[1]);U.uBeat.value.set(W.wag,W.beat,W.from);U.uStare.value=W.stare;
 const seat=(o,s,y,z)=>{const {c,y:Y,z:Z}=whaleSpine(W,s,_wo);o.position.copy(c).addScaledVector(Y,y).addScaledVector(Z,z);o.quaternion.setFromRotationMatrix(_wm.makeBasis(_wa.crossVectors(Y,Z),Y,Z));return o};
 for(const e of M.eyes){const d=e.g.userData;seat(e.g,d.s,d.y,d.z);let tx=0,ty=0;if(W.gaze){_wb.subVectors(W.gaze,W.at);_wc.set(_wb.dot(W.f),_wb.dot(W.u),_wb.dot(W.r)).divideScalar(WH).sub(e.g.position).normalize().applyQuaternion(_wqq.copy(e.g.quaternion).multiply(e.face.quaternion).invert());if(_wc.z>.1){tx=clamp(-atan2(_wc.y,_wc.z),-.5,.5);ty=clamp(atan2(_wc.x,_wc.z),-.55,.55)}}e.eye.rotation.x+=(tx-e.eye.rotation.x)*.1;e.eye.rotation.y+=(ty-e.eye.rotation.y)*.1;const shut=smoothstep(sin(now*.31+e.e),.985,1);e.upper.rotation.x=.16-.2*min(1,W.stare)+.95*shut}
 for(const h of M.iron){seat(h.g,h.s,h.y,h.z);h.g.rotateX(h.q);if(h.flat)h.g.rotateZ(1.5*h.flat)}
 M.shellAt.forEach((h,i)=>{const {c,y:Y,z:Z}=whaleSpine(W,h.s,_wo),n=_wa.copy(Y).multiplyScalar(cos(h.q)).addScaledVector(Z,sin(h.q));_wm.makeRotationFromQuaternion(_wqq.setFromUnitVectors(_cu,n)).multiply(_wm2.makeScale(h.k,h.k*.9,h.k)).setPosition(_wb.copy(c).addScaledVector(Y,h.y).addScaledVector(Z,h.z));M.shells.setMatrixAt(i,_wm)});M.shells.instanceMatrix.needsUpdate=true
}
let whaleCopy;
function whaleReplica(){
 if(!whaleCopy){const M=whaleModel(),W=whaleState();W.at.set(0,0,0);W.curl=[.006,.012];W.wag=1.1;W.beat=.6;W.jaw=.35;W.flip=[.35,.1];poseWhaleModel(M,W);const p=group(null);M.root.scale.setScalar(1/(WLONG*WH));M.root.position.set(.08,0,0);p.add(M.root);whaleCopy=p}
 return whaleCopy
}
