// The catch, close up. A fish that has been lifted out is drawn with this model: the same body plan as the one that swims, at several times the detail.
// Its skin is painted once on the graphics card: overlapping scales that each carry their own pigment, gill plates, pores and wear. Jaws open, fins let light through, and the wet surface reflects the sky.
// gill: rearmost point of the gill cover and how far its upper and lower ends curve forward. mouth: height at the tip, corner of the jaw, resting gape in degrees. rows: scale rows down one side.
const closeUp={
 bass:{gill:[.268,-.006,.075,.15],mouth:[-.002,.368,-.047,15],rows:31,lip:.0036,silver:.12,edge:.42},
 pan:{gill:[.262,.0,.09,.16],mouth:[.002,.432,-.026,13],rows:27,lip:.0034,silver:.1,edge:.42},
 trout:{gill:[.292,-.004,.05,.11],mouth:[-.006,.398,-.033,12],rows:46,lip:.003,silver:.32,edge:.3},
 salmon:{gill:[.286,-.004,.055,.12],mouth:[-.006,.386,-.038,12],rows:44,lip:.0032,silver:.55,edge:.32},
 pike:{gill:[.236,-.004,.04,.09],mouth:[-.006,.372,-.022,9],rows:40,lip:.003,silver:.1,edge:.35},
 cat:{gill:[.282,-.006,.07,.1],mouth:[-.012,.446,-.022,11],rows:0,lip:.0056,silver:0,edge:0},
 carp:{gill:[.262,-.004,.075,.15],mouth:[-.012,.462,-.034,9],rows:15,lip:.0046,silver:.16,edge:.8},
 tuna:{gill:[.262,-.004,.075,.14],mouth:[-.004,.418,-.036,10],rows:58,lip:.0028,silver:.6,edge:.18},
 dorado:{gill:[.302,-.004,.06,.12],mouth:[.0,.432,-.03,12],rows:54,lip:.003,silver:.35,edge:.2},
 bill:{gill:[.262,-.004,.05,.1],mouth:[-.008,.41,-.024,7],rows:60,lip:.003,silver:.4,edge:.15},
 abyss:{gill:[.236,-.004,.05,.12],mouth:[.004,.352,-.05,26],rows:0,lip:.0055,silver:0,edge:0},
 gar:{gill:[.196,-.002,.03,.06],mouth:null,rows:17,lip:0,silver:.05,edge:.7},
 sturgeon:{gill:[.248,-.002,.045,.07],mouth:null,rows:0,lip:0,silver:0,edge:0},
 mola:{gill:null,mouth:null,rows:0,lip:0,silver:.1,edge:0},
 oar:{gill:[.41,0,.012,.02],mouth:null,rows:0,lip:0,silver:.7,edge:0}
};
closeUp.sail=closeUp.bill;
const trophyFlex={uFlex:{value:new T.Vector4()},uKey:{value:vec(0,0,1)},uKeyLight:{value:col(0)},uSoak:{value:1}};
// Light from the surroundings, for reflections on wet skin: sky, a dark line of shore, and water below. The texture stays the same object, so every wet thing can hold on to it.
let around;
function surroundings(){
 around??=(()=>{const s=new T.Scene(),o=new T.Mesh(new T.SphereGeometry(20,48,32),new T.ShaderMaterial({uniforms:{...shared,uSea:{value:col(0)}},side:T.BackSide,vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:glCommon+`varying vec3 vD;uniform vec3 uSea;void main(){
   vec3 d=normalize(vD);float a=atan(d.z,d.x),n=texture(uNoise,vec2(a*.35,.3)).r*.6+texture(uNoise,vec2(a*1.7,.7)).r*.4,rim=.05+.13*n;
   vec3 sky=haze(vec3(d.x,abs(d.y),d.z));float cover=smoothstep(.5,.72,cloud(d.xz/(abs(d.y)+.16)*.2));sky=mix(sky,cloudShade()*2.1+uLight*.35,cover*.7);sky+=uLight*pow(max(0.,dot(d,uSun)),24.)*1.6;
   float day=(1.-.9*uNight)*(1.-.5*uStorm);vec3 shore=vec3(.018,.034,.02)*day+uFog*.08,sea=uSea*day+sky*(.05+.7*pow(1.-min(1.,abs(d.y)),5.));
   vec3 c=d.y>0.?mix(shore,sky,smoothstep(rim-.012,rim+.012,d.y)):mix(mix(shore,sea,smoothstep(-.02,-.1,d.y)),vec3(.13,.135,.13)*day,smoothstep(-.55,-.85,d.y));
   gl_FragColor=vec4(c,1.);}`}));s.add(o);const cube=new T.WebGLCubeRenderTarget(128,{type:T.HalfFloatType,generateMipmaps:false});return {s,o,cube,cam:new T.CubeCamera(.1,60,cube),pm:new T.PMREMGenerator(renderer),rt:null}})();
 around.o.material.uniforms.uSea.value.set(regionData[region||0][1]);const target=renderer.getRenderTarget();around.cam.update(renderer,around.s);around.rt=around.pm.fromCubemap(around.cube.texture,around.rt);renderer.setRenderTarget(target);around.rt.texture.keep=true;return around.rt.texture
}
// Shape of the body in cross-sections. Points down each side are evenly spaced over the skin, so scales keep their proportions; one column of points follows the lip.
const SLICES=150,SIDE=44,LIP=31;
// The snout ends in a rounded lip here, not in a point, so its last station is fuller than on the swimming fish.
const snout={bass:[1.75,1.3,1.7],pan:[1.5,1.35,1.5],trout:[1.35,1.2,1.3],salmon:[1.3,1.15,1.3],pike:[1.15,1.1,1.05],cat:[1.25,1.2,1.1],carp:[1.3,1.3,1.2],tuna:[1.3,1.3,1.3],dorado:[1.25,1.2,1.4]};
const trophyRows=def=>fishForm(def).map((r,i)=>r.map((v,k)=>k===7?v*(snout[def.type]?.[i]??1):v));
function trophyBody(def){
 const type=def.type,C=closeUp[type],[top,bot,wid]=trophyRows(def),keel={pan:1.22,bass:1.1,carp:1.08,dorado:1.2,mola:1.5,cat:.84,sturgeon:.9,gar:.92,oar:1.1}[type]||1.03,M=C.mouth,y0=M?M[0]:null,eye=eyeOf(def),G=C.gill;
 const gillX=y=>{const k=y-G[1];return G[0]+(k>0?G[2]*(k/sampleForm(top,.75))**2:G[3]*(k/sampleForm(bot,.75))**2)},lipY=x=>M[2]+(M[0]-M[2])*pow(clamp((x-M[1])/(.5-M[1]),0,1),.72);
 // One cross-section: a table of [height, half-width, cosine] at even steps over the skin.
 function ring(t){
  const x=bodyX(t),u=sampleForm(top,t),d=sampleForm(bot,t);let w=sampleForm(wid,t);const mid=y0??(u-d)/2,q=t>.945?sqrt(max(0,1-((t-.945)/.055)**2)):1,n=96,Y=[],Z=[],A=[],S=[0];
  for(let i=0;i<=n;i++){
   const a=i/n*PI,c=cos(a),s=sin(a);let y=c>0?u*pow(c,.92):-d*pow(-c,.92),z=w*pow(max(0,s),keel);
   if(G){const g=x-gillX(y);z+=s*(.0085*smoothstep(g,-.001,.009)*exp(-max(0,g)/.05)-.003*exp(-(((g+.007)/.006)**2)))}
   {const r=hypot(x-eye.x,y-eye.y)/eye.r;z+=s*eye.r*(.16*exp(-(((r-1.25)/.42)**2))-.2*exp(-((r/.95)**4)))}
   y=mid+(y-mid)*q;z*=q;Y.push(y);Z.push(max(0,z));A.push(c);if(i)S.push(S[i-1]+hypot(y-Y[i-1],z-Z[i-1]))
  }
  const girth=S[n]||1e-6,at=v=>{const s=clamp(v,0,1)*girth;let lo=0,hi=n;while(hi-lo>1){const m=lo+hi>>1;S[m]<=s?lo=m:hi=m}const k=(s-S[lo])/max(1e-9,S[hi]-S[lo]);return [lerp(Y[lo],Y[hi],k),lerp(Z[lo],Z[hi],k),lerp(A[lo],A[hi],k)]};
  // Where the skin crosses the mouth line, as a share of the way down.
  let cut=null;if(M&&x>=M[1]-1e-6){const m=lipY(x);let i=0;while(i<n&&Y[i+1]>m)i++;const k=clamp((Y[i]-m)/max(1e-9,Y[i]-Y[min(n,i+1)]),0,1);cut=(S[i]+k*((S[i+1]??S[i])-S[i]))/girth;if(q<.02)cut=.5}
  return {t,x,girth,at,cut,u,d}
 }
 return {C,M,G,ring,gillX,lipY,eye,def}
}
const eyeSpot={gar:[.262,.022],pike:[.352,.03],cat:[.405,.022],shark:[.41,.012],sturgeon:[.375,.012],abyss:[.4,.05],oar:[.452,.008],mola:[.395,.05],bill:[.385,.024],sail:[.385,.024],dorado:[.42,.034],pan:[.402,.03],tuna:[.405,.022]},eyeSize={pan:.0265,oar:.0095,mola:.0145,cat:.0105,sturgeon:.0085,abyss:.0165,tuna:.0195,bill:.018,sail:.018,trout:.0172,salmon:.0158,gar:.0135,pike:.0158,carp:.0145};
const eyeOf=def=>{const [x,y]=eyeSpot[def.type]||[.395,.032];return {x,y,r:eyeSize[def.type]||.0182}};
function trophyShell(F){
 const {M,C,ring}=F,rows=[],P=[],U=[],K=[],L=[],I=[],N=SLICES,R=SIDE,ts=Array.from({length:N+1},(_,i)=>1-pow(1-i/N,1.5));
 // A ring exactly at the corner of the mouth.
 if(M){const c=bodyT(M[1]);let b=0;ts.forEach((t,i)=>{if(abs(t-c)<abs(ts[b]-c))b=i});ts[b]=c}
 const cornerCut=M?ring(bodyT(M[1])).cut:LIP/R;let along=0;
 ts.forEach((t,i)=>{const r=ring(t);rows.push(r);if(i){const g=(r.girth+rows[i-1].girth)/2;along+=(t-ts[i-1])*.866/max(.012,g)}r.along=along;
  r.edge=!M?LIP/R:r.x>=M[1]-1e-6?r.cut:lerp(LIP/R,cornerCut,smoothstep(r.x,M[1]-.16,M[1]))});
 // The trunk. Ahead of the corner of the mouth, everything below the lip is folded up to make the roof of the mouth.
 for(const s of [1,-1]){
  const base=P.length/3;rows.forEach((r,i)=>{const root=1-smoothstep(r.t,0,.05);
   const open=M&&r.x>M[1]+1e-6,[ly,lz]=open?r.at(r.edge):[0,0],rise=open?(r.at(0)[0]-ly)*.4*smoothstep(r.x,M[1],M[1]+.02):0;
   for(let j=0;j<=R;j++){
    const k=j/LIP,v=j<=LIP?r.edge*k:lerp(r.edge,1,(j-LIP)/(R-LIP));let [y,z,c]=r.at(v),shade=[1,1,1];
    if(open&&j>LIP){const q=(j-LIP)/(R-LIP),deep=1-smoothstep(r.x,M[1]+.01,.5);z=lz*(1-q)*.985;y=ly+rise*(1-(1-q)**2);const m=smoothstep(q,0,.22);shade=[lerp(1,lerp(.62,.13,deep),m),lerp(1,lerp(.34,.035,deep),m),lerp(1,lerp(.3,.035,deep),m)]}
    P.push(r.x-root*root*.030*(1-(abs(y)/max(.004,y>0?r.u:r.d))**2*.75),y,s*z*(1-.86*root**2.2));U.push(r.t,1-v);K.push(...shade);L.push(r.along,v,c,r.girth);
    if(i<N&&j<R){const q=base+i*(R+1)+j;s>0?I.push(q,q+1,q+R+1,q+R+1,q+1,q+R+2):I.push(q,q+R+1,q+1,q+R+1,q+R+2,q+1)}
   }
  })
 }
 const skin=s=>{const out=[];for(const r of rows)for(let j=0;j<=R;j++){const v=j/R,[y,z,c]=r.at(v);out.push([r,v,y,z,c])}return out};
 return {rows,P,U,K,L,I,skin:skin(1)}
}
// Unwraps one side of the skin and paints colour and relief into two maps, in strips from tail to head so that no one frame has to do it all.
let skinPainter;
const STRIPS=5;
function* paintTrophy(F,shell,skin,def,variant){
 const size=[1024,1536,2048,3072][prefs.texture]||2048,W=min(size,renderer.capabilities.maxTextureSize),H=W/2,{C,M,G,eye}=F,type=def.type,id=def.id;
 const rt=new T.WebGLRenderTarget(W,H,{count:2,depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,anisotropy:8,type:T.HalfFloatType});rt.textures[1].type=T.UnsignedByteType;
 skinPainter??=(()=>{const cam=new T.Camera(),scene=new T.Scene(),u={uPattern:{value:null},uGlowMap:{value:null},uNoise:shared.uNoise,uGill:{value:new T.Vector4()},uGill2:{value:new T.Vector2()},uEye:{value:vec()},uMouth:{value:new T.Vector4()},uScale:{value:new T.Vector4()},uLook:{value:new T.Vector4()},uKind:{value:new T.Vector4()},uSheen:{value:col(0)}};
  const m=new T.ShaderMaterial({glslVersion:T.GLSL3,uniforms:u,depthTest:false,depthWrite:false,side:T.DoubleSide,
   vertexShader:`in vec4 aLat;out vec2 vS;out vec3 vP;out vec4 vL;void main(){vS=uv;vP=position;vL=aLat;gl_Position=vec4(uv*2.-1.,0.,1.);}`,
   fragmentShader:`precision highp float;in vec2 vS;in vec3 vP;in vec4 vL;layout(location=0) out vec4 oColor;layout(location=1) out vec4 oRelief;
   uniform sampler2D uPattern,uGlowMap,uNoise;uniform vec4 uGill,uMouth,uScale,uLook,uKind;uniform vec2 uGill2;uniform vec3 uEye,uSheen;
   vec4 rnd(vec2 c){return vec4(textureLod(uNoise,(c+.5)/512.,0.).b,textureLod(uNoise,(c+vec2(91.5,37.5))/512.,0.).b,textureLod(uNoise,(c+vec2(17.5,203.5))/512.,0.).b,textureLod(uNoise,(c+vec2(151.5,79.5))/512.,0.).b);}
   float gillAt(vec2 p){float k=p.y-uGill.y;return p.x-uGill.x-(k>0.?uGill.z*pow(k/uGill2.x,2.):uGill.w*pow(k/uGill2.y,2.));}
   // The scale on top at a point: height, shadow of the one before it, and its centre. x runs toward the head in steps, y down the side in rows.
   vec4 scaleAt(vec2 p,out vec2 home,out vec2 off){
    float bx=-1e9,h=0.,sh=0.;home=floor(p);off=vec2(0.);float shape=uKind.x;
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
     float row=floor(p.y+.5)+float(j),lag=.5*mod(abs(row),2.),c=floor(p.x-lag+.5)+float(i)+lag;vec2 d=vec2((p.x-c)*uScale.z,p.y-row);
     float r=shape>.5?(abs(d.x)*.86+abs(d.y)*.9)*1.06:length(d*vec2(1.,.92));float R=1.2;
     if(r<R){if(c>bx){bx=c;home=vec2(c,row);off=d;h=r/R;}}
    }
    for(int j=-1;j<=1;j++)for(int i=-1;i<=2;i++){
     float row=floor(p.y+.5)+float(j),lag=.5*mod(abs(row),2.),c=floor(p.x-lag+.5)+float(i)+lag;if(c<=bx)continue;vec2 d=vec2((p.x-c)*uScale.z,p.y-row);
     float r=shape>.5?(abs(d.x)*.86+abs(d.y)*.9)*1.06:length(d*vec2(1.,.92));if(r>=1.2)sh=max(sh,exp(-(r-1.2)*7.));
    }
    return vec4(h,sh,bx,0.);
   }
   float scaled(vec2 p){float g=uGill.x>-.5?gillAt(p):-1.;float body=1.-smoothstep(-.016,-.002,g);return max(body,uKind.y*smoothstep(.0,.02,g)*(1.-smoothstep(uEye.x-.01,uEye.x+.03,p.x))*smoothstep(.02,-.01,p.y-uEye.y+.02));}
   // Height of the skin in body lengths.
   float relief(vec4 L,vec3 P){
    vec2 p=P.xy;float h=0.,g=uGill.x>-.5?gillAt(p):-1.;
    if(uScale.x>0.){vec2 home,off;vec4 s=scaleAt(vec2(L.x*uScale.x/uScale.z,L.y*uScale.x),home,off);float unit=L.w/uScale.x,m=scaled(p)*smoothstep(-.375,-.34,p.x);vec4 r=rnd(home);
     float dome=(-off.x*.24+(r.x-.5)*off.y*.22+(r.y-.5)*off.x*.16)-.09*off.y*off.y-.2*pow(s.x,10.);
     float lines=.018*sin(atan(off.y,.5-off.x)*34.)*smoothstep(.35,.9,s.x)+.012*sin(s.x*46.);
     h+=unit*m*uLook.y*(dome+lines*step(uScale.x,34.)-.12*s.y);}
    if(uGill.x>-.5){
     float plate=.0052*smoothstep(-.0012,.0012,g)*exp(-max(g,0.)/.035)-.0042*exp(-pow((g+.0024)/.0026,2.));
     // A second plate in front of it, its corner turned toward the jaw.
     vec2 q=p-vec2(uGill.x+.062,uGill.y);float g2=q.x-(q.y>-.01?.10*pow(max(q.y,0.)/uGill2.x,2.)*.6:.34*pow((q.y+.01)/uGill2.y,2.));float on=smoothstep(uGill2.x*.75,uGill2.x*.45,abs(p.y+.01));
     plate+=on*(.0024*smoothstep(-.001,.001,g2)*exp(-max(g2,0.)/.016)-.0016*exp(-pow((g2+.0018)/.002,2.)));
     // Fine rays spread over the gill cover.
     vec2 o=p-vec2(uGill.x+.05,uGill.y+uGill2.x*.42);plate+=.00012*sin(atan(o.y,o.x)*46.)*smoothstep(.0,.01,g)*smoothstep(.05,.015,g)*smoothstep(.012,.035,length(o));
     h+=plate*uLook.z;
    }
    // Rim of the eye and the pair of nostrils.
    float e=length((p-uEye.xy)*vec2(1.,1.04))/uEye.z;h+=uEye.z*(.09*exp(-pow((e-1.22)/.12,2.))-.12*exp(-pow((e-1.02)/.09,2.)));
    for(int i=0;i<2;i++){vec2 n=p-uEye.xy-vec2(uEye.z*(2.05+.75*float(i)),uEye.z*(.35-.08*float(i)));float r=length(n*vec2(1.,1.35))/(uEye.z*.2);h+=uEye.z*(.07*exp(-pow((r-1.35)/.45,2.))-.16*exp(-r*r));}
    if(uMouth.y>-.5){
     // The upper jaw bone lies along the lip and widens toward its end.
     vec2 a=vec2(.488,uMouth.x+.007),b=vec2(uMouth.y-.004,uMouth.z+.006),ab=b-a;float k=clamp(dot(p-a,ab)/dot(ab,ab),0.,1.),w=mix(.0042,.0125,k*k)*uMouth.w,r=length(p-a-ab*k)/w;
     h+=.0024*uMouth.w*(smoothstep(1.06,.86,r)-.55*exp(-pow((r-1.12)/.12,2.)))*smoothstep(.0,.12,k);
     // Folds under the jaw.
     float under=smoothstep(.0,-.02,p.y-mix(uMouth.z,uMouth.x,clamp((p.x-uMouth.y)/(.5-uMouth.y),0.,1.))+.012);h+=.0005*sin((p.y*.9+p.x*.35)*520.)*under*smoothstep(uGill.x+.05,uGill.x+.1,p.x)*(1.-smoothstep(.44,.47,p.x));
    }
    // Row of pores along the side.
    float line=.045+.09*smoothstep(-.1,.25,p.x)*uGill2.x*4.;
    // Skin without scales is finely wrinkled.
    float n=texture(uNoise,vec2(P.x*3.1,L.y*L.w*3.1)).r,n2=texture(uNoise,vec2(P.x*11.,L.y*L.w*11.)).r;h+=(n-.5)*.0014*uLook.w+(n2-.5)*.0006*(uLook.w+.25);
    if(uKind.z>.5){float gr=texture(uNoise,vec2(P.x*26.,L.y*L.w*26.)).b;h+=(gr-.5)*.00035;}
    return h;
   }
   void main(){
    vec4 Lx=dFdx(vL),Ly=dFdy(vL);vec3 Px=dFdx(vP),Py=dFdy(vP);float su=max(length(Px),1e-6),sv=max(length(Py),1e-6);
    float hx=relief(vL+Lx,vP+Px)-relief(vL-Lx,vP-Px),hy=relief(vL+Ly,vP+Py)-relief(vL-Ly,vP-Py);vec2 slope=vec2(hx/(2.*su),hy/(2.*sv));
    vec3 n=normalize(vec3(-slope*uLook.x,1.));
    vec2 p=vP.xy;float g=uGill.x>-.5?gillAt(p):-1.,skinny=uScale.x>0.?scaled(p)*smoothstep(-.375,-.34,p.x):0.;
    // Colour comes from the pattern, read at the middle of each scale so that marks break up along scale edges.
    vec2 at=vec2(vS.x,(vL.z+1.)*.5),wob=(vec2(texture(uNoise,vec2(p.x*5.,vL.y*2.)).r,texture(uNoise,vec2(p.x*5.+.4,vL.y*2.+.7)).r)-.5)*vec2(.012,.03)+(vec2(texture(uNoise,vec2(p.x*1.1+uKind.w,vL.y*.3)).g,texture(uNoise,vec2(p.x*1.3+uKind.w,vL.y*.35+.5)).g)-.5)*vec2(.0,.05);
    vec3 fine=textureLod(uPattern,at+wob,0.).rgb,c=fine;float rim=0.,shade=0.,spark=0.;
    if(uScale.x>0.){vec2 home,off;vec4 s=scaleAt(vec2(vL.x*uScale.x/uScale.z,vL.y*uScale.x),home,off);vec4 r=rnd(home+31.);float unit=vL.w/uScale.x;
     float dv=vL.z-Ly.z/max(abs(Ly.y),1e-6)*sign(Ly.y)*(off.y/uScale.x);vec2 mid=vec2(vS.x-off.x*unit/.866,(clamp(dv,-1.,1.)+1.)*.5);
     vec3 own=textureLod(uPattern,mid+wob*.6,.5).rgb;c=mix(fine,own,(uScale.x>34.?.3:.62)*skinny);rim=smoothstep(.72,.96,s.x);shade=s.y;spark=r.z;
     float back=smoothstep(-.15,.75,vL.z);
     // Pale silver at the free edge low on the side, dark pigment along it on the back.
     c*=mix(1.,(.8+.4*r.x)*(1.+.16*sin(atan(off.y,.5-off.x)*22.)*smoothstep(.3,.8,s.x)*.5),skinny*.8);
     c=mix(c,mix(c*1.45+.03*uSheen,c*.42,back),rim*skinny*uScale.w);c*=1.-.42*shade*skinny*(.5+uScale.w*.6);
     // Pores along the side.
     float seam=smoothstep(.62,.3,abs(vL.y*uScale.x-floor(uScale.y*uScale.x+.5)-.0))*skinny;c*=1.-.5*seam*smoothstep(.42,.12,length(off*vec2(.55,1.6)));
    }else c*=.86+.3*texture(uNoise,vec2(p.x*7.,vL.y*vL.w*7.)).r;
    // Mottling that varies from fish to fish.
    float m1=texture(uNoise,vec2(p.x*1.7+uKind.w,vL.y*.6)).r,m2=texture(uNoise,vec2(p.x*6.,vL.y*2.2+uKind.w)).r;c*=.74+.34*m1+.2*m2;
    if(uGill.x>-.5){
     float slit=exp(-pow((g+.0022)/.0026,2.)),head=smoothstep(.0,.012,g);c=mix(c,vec3(.075,.012,.01),slit*.86);c*=1.+.22*exp(-pow((g-.003)/.0022,2.));
     vec2 q=p-vec2(uGill.x+.062,uGill.y);float g2=q.x-(q.y>-.01?.10*pow(max(q.y,0.)/uGill2.x,2.)*.6:.34*pow((q.y+.01)/uGill2.y,2.)),on=smoothstep(uGill2.x*.75,uGill2.x*.45,abs(p.y+.01));c*=1.-.5*on*exp(-pow((g2+.0016)/.002,2.));
     c*=mix(1.,.82+.36*texture(uNoise,p*9.).r,head);
    }
    float e=length((p-uEye.xy)*vec2(1.,1.04))/uEye.z;c*=1.-.62*exp(-pow((e-1.04)/.13,2.));
    for(int i=0;i<2;i++){vec2 k=p-uEye.xy-vec2(uEye.z*(2.05+.75*float(i)),uEye.z*(.35-.08*float(i)));c*=1.-.85*exp(-pow(length(k*vec2(1.,1.35))/(uEye.z*.2),2.));}
    if(uMouth.y>-.5){vec2 a=vec2(.488,uMouth.x+.007),b=vec2(uMouth.y-.004,uMouth.z+.006),ab=b-a;float k=clamp(dot(p-a,ab)/dot(ab,ab),0.,1.),w=mix(.0042,.0125,k*k)*uMouth.w,r=length(p-a-ab*k)/w;c*=1.-.42*exp(-pow((r-1.1)/.13,2.))*smoothstep(.0,.15,k);}
    // Silver sides turn into small mirrors, one to a scale.
    float side=smoothstep(.62,.1,vL.z)*smoothstep(-1.05,-.5,vL.z),metal=uSheen.r*side*(uScale.x>0.?mix(.55,1.,spark)*mix(.6,1.,skinny):.8)*(1.-.5*rim);
    c=mix(c,c*.8+uSheen.g*vec3(.42,.46,.47),metal*.5);
    float rough=mix(mix(.4,.52,texture(uNoise,p*13.).r),.3,skinny*.6)+.16*shade-.08*metal;
    vec3 glow=texture(uGlowMap,at).rgb;
    oColor=vec4(max(c,0.),max(glow.r,max(glow.g,glow.b)));oRelief=vec4(n.xy*.5+.5,clamp(rough,.08,1.),clamp(metal,0.,1.));
   }`});
  const quad=new T.Mesh(new T.BufferGeometry(),m);quad.frustumCulled=false;scene.add(quad);return {cam,scene,quad,u}})();
 const {cam,scene:stage,quad,u}=skinPainter,g=new T.BufferGeometry(),pos=[],uv=[],lat=[],idx=[],R=SIDE,Gt=F.ring(.75);
 shell.skin.forEach(([r,v,y,z,c])=>{pos.push(r.x,y,z);uv.push(r.t,1-v);lat.push(r.along,v,c,r.girth)});for(let i=0;i<SLICES;i++)for(let j=0;j<R;j++){const q=i*(R+1)+j;idx.push(q,q+1,q+R+1,q+R+1,q+1,q+R+2)}
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('aLat',new T.Float32BufferAttribute(lat,4));g.setIndex(idx);quad.geometry=g;
 u.uPattern.value=skin.map;u.uGlowMap.value=skin.glow||(paintTrophy.none??=Object.assign(new T.DataTexture(new Uint8Array(4),1,1),{needsUpdate:true}));
 G?u.uGill.value.set(...G):u.uGill.value.set(-1,0,0,0);u.uGill2.value.set(max(.01,Gt.u),max(.01,Gt.d));u.uEye.value.set(eye.x,eye.y,eye.r);
 M?u.uMouth.value.set(M[0],M[1],M[2],{bass:1.15,pan:.62,trout:.9,salmon:.95,pike:.8,cat:.4,carp:.5,tuna:.8,dorado:.8,bill:.5,sail:.5,abyss:1.2}[type]??.8):u.uMouth.value.set(0,-1,0,0);
 const rows={46:13,30:17,36:15,35:24,39:22}[id]??C.rows;
 u.uScale.value.set(rows,.40,1.08,C.edge);u.uLook.value.set(1,id===29?1.15:rows>34?.62:.78,1,C.rows?.3:1);u.uKind.value.set(type==='gar'?1:0,{bass:.75,pan:.75,pike:.8,carp:0}[type]||0,0,(id*.37+(variant?.5:0))%1);
 const silver=variant==='Melanistic'?0:({3:.5,4:.55,12:.35,24:.08,46:.85,47:.5,48:.7,50:.45}[id]??C.silver)*(variant==='Golden'?1.6:1);u.uSheen.value.setRGB(min(.9,silver),1,0);
 const state=u=>Object.fromEntries(Object.entries(u).map(([k,v])=>[k,v.value?.clone&&!v.value.isTexture?v.value.clone():v.value])),mine=state(u);
 for(let n=0;n<STRIPS;n++){
  // Another fish may have been painted in between.
  for(const k in mine)u[k].value=mine[k];quad.geometry=g;
  const was=renderer.getRenderTarget(),auto=renderer.autoClear;renderer.autoClear=!n;rt.scissorTest=true;rt.scissor.set(floor(W*n/STRIPS),0,Math.ceil(W/STRIPS)+1,H);
  // The smaller copies used at a distance are made once, with the last strip.
  for(const t of rt.textures)t.generateMipmaps=n===STRIPS-1;renderer.setRenderTarget(rt);renderer.render(stage,cam);renderer.setRenderTarget(was);renderer.autoClear=auto;if(n<STRIPS-1)yield
 }
 g.dispose();quad.geometry=new T.BufferGeometry();return rt
}
// What every wet part shares: a soft light from beside the viewer, sag and struggle, and beads of water.
const wetVertex=`uniform vec4 uFlex;vec3 flex(vec3 p){float a=max(0.,.06-p.x),b=max(0.,p.x-.2);p.y-=uFlex.x*(a*a*1.25+b*b*.9);p.z+=(uFlex.y*sin(p.x*7.+uFlex.z)+uFlex.w)*pow(a,1.6);return p;}
`;
const wetFragment=`uniform sampler2D uNoise;uniform vec3 uKey,uKeyLight;uniform float uSoak;
 vec3 beads(vec2 p){vec2 g=floor(p);vec2 r=vec2(textureLod(uNoise,(g+.5)/512.,0.).b,textureLod(uNoise,(g+vec2(41.5,7.5))/512.,0.).b),s=vec2(textureLod(uNoise,(g+vec2(5.5,99.5))/512.,0.).b,textureLod(uNoise,(g+vec2(77.5,55.5))/512.,0.).b);
  float R=(.05+.2*s.x*s.x*s.x)*step(s.y,uSoak*.62);vec2 d=fract(p)-.5-(r-.5)*.5;float q=length(d)/max(R,.0001);return q<1.?vec3(d/max(R,.0001),1.-q*q):vec3(0.);}
`;
const wetLight=`iblIrradiance*=.3;irradiance=mix(irradiance,vec3(dot(irradiance,vec3(.36,.4,.24)))*vec3(1.04,1.,.93),.62);
 #include <lights_fragment_end>
 {vec3 L=normalize(uKey);float n=max(0.,dot(geometryNormal,L)*.8+.2);reflectedLight.directDiffuse+=BRDF_Lambert(material.diffuseColor)*uKeyLight*n;vec3 hv=normalize(L+geometryViewDir);reflectedLight.directSpecular+=uKeyLight*(pow(max(0.,dot(geometryNormal,hv)),42.)*.14*(material.specularColor+.35)+pow(max(0.,dot(clearcoatNormal,hv)),420.)*.5);}`;
function trophySkin(rt,glow){
 const m=new T.MeshPhysicalMaterial({color:0xffffff,map:rt.textures[0],normalMap:rt.textures[1],normalScale:new T.Vector2(1,1),roughness:1,metalness:1,clearcoat:1,clearcoatRoughness:.09,vertexColors:true,side:T.DoubleSide});m.userData.glow={value:glow||col(0)};
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,trophyFlex,{uNoise:shared.uNoise,uGlow:m.userData.glow});
  s.vertexShader='varying vec3 vBody;\n'+wetVertex+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBody=position;transformed=flex(transformed);');
  s.fragmentShader='varying vec3 vBody;uniform vec3 uGlow;\n'+wetFragment+s.fragmentShader.replace('#include <map_fragment>','vec4 skinColor=texture2D(map,vMapUv);diffuseColor.rgb*=skinColor.rgb;').replace('#include <roughnessmap_fragment>',`vec4 skinRelief=texture2D(normalMap,vNormalMapUv);float inside=smoothstep(.9,.5,vColor.g);float roughnessFactor=mix(skinRelief.b,.32,inside);
   vec3 bead=beads(vec2(vBody.x*30.,vNormalMapUv.y*13.))*(1.-inside);if(bead.z<=0.)bead=beads(vec2(vBody.x*62.+9.,vNormalMapUv.y*27.+4.))*(1.-inside);diffuseColor.rgb*=1.-.22*bead.z+.3*smoothstep(.0,.35,bead.z)*smoothstep(-.2,.9,-bead.y)*.6;`).replace('#include <metalnessmap_fragment>','float metalnessFactor=skinRelief.a*(1.-inside);').replace('#include <normal_fragment_maps>',`{vec3 n=vec3(skinRelief.xy*2.-1.,0.);n.xy*=normalScale*(1.-inside);n.z=sqrt(max(.04,1.-dot(n.xy,n.xy)));normal=normalize(tbn*n);}
   // Silver scales shift in colour as they turn.
   {float turn=dot(normal,normalize(vViewPosition));vec3 tint=.5+.5*cos(6.283*(turn*1.35+vNormalMapUv.y*.9+vec3(0.,.33,.67)));diffuseColor.rgb*=mix(vec3(1.),.72+.56*tint,metalnessFactor*.42);}`).replace('#include <clearcoat_normal_fragment_maps>',`clearcoatNormal=normalize(mix(nonPerturbedNormal,normal,.45)+tbn*vec3(bead.xy*vec2(1.,-1.)*.75,0.)*step(.0001,bead.z));`).replace('#include <lights_fragment_end>',wetLight).replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=uGlow*skinColor.a;')
 };
 m.customProgramCacheKey=()=>'trophy-skin';return m
}
// Fins: rays that divide toward the edge, thin skin between them, and light coming through from behind.
function trophyFin(emissive){
 const m=new T.MeshPhysicalMaterial({color:0xffffff,roughness:.42,metalness:0,clearcoat:.9,clearcoatRoughness:.16,vertexColors:true,side:T.DoubleSide});m.userData.glow={value:emissive||col(0)};
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,trophyFlex,{uNoise:shared.uNoise,uGlow:m.userData.glow});
  s.vertexShader='attribute vec4 aFin;varying vec4 vFin;varying vec3 vBody;\n'+wetVertex+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvFin=aFin;vBody=position;transformed=flex(transformed);');
  s.fragmentShader='varying vec4 vFin;varying vec3 vBody;uniform vec3 uGlow;float finRay,finHigh;\n'+wetFragment+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   {
    // x counts rays, y runs from root to edge, z is 1 for hard spines, w is how blotched the skin is.
    float s=vFin.y,hard=vFin.z,soft=1.-hard,f=fract(vFin.x)-.5,id=floor(vFin.x),r1=textureLod(uNoise,(vec2(id,3.)+.5)/512.,0.).b;
    float px=fwidth(vFin.x),near=smoothstep(.16,.05,px),clear=smoothstep(.62,.2,px);float a=abs(abs(f)-soft*smoothstep(.28,1.,s)*.25);a=mix(a,abs(a-soft*smoothstep(.55,1.05,s)*.12),near);float w=mix(mix(.2,.09,s),mix(.24,.05,s),hard);w=max(w,px*.75);
    finRay=mix(.42,1.-smoothstep(w*.4,w,a),clear);float joint=near*soft*smoothstep(.22,.4,s)*finRay*smoothstep(.35,.5,abs(fract(s*24.+r1)-.5));
    float wear=texture(uNoise,vec2(vFin.x*.11,s*.2)).r,web=texture(uNoise,vec2(vFin.x*.05,s*.9)).r;
    // The edge is worn between the rays, and spines stand clear of the skin.
    float reach=1.-mix(.045,.0,finRay)*(.4+wear)-hard*(1.-finRay)*.16*(1.-cos(f*6.283))*.5-.05*smoothstep(.62,.8,textureLod(uNoise,(vec2(id*.5,9.)+.5)/512.,0.).b)*(1.-finRay);if(s>reach)diffuseColor.a=0.;
    vec3 base=diffuseColor.rgb;float blot=smoothstep(.50,.62,texture(uNoise,vec2(vFin.x*.041+.3,s*.33)).r*.7+texture(uNoise,vec2(vFin.x*.12,s*.8)).r*.3)*vFin.w;
    vec3 skinTone=base*(.46+.42*web)*mix(vec3(1.),vec3(.94,.98,1.06),s),rayTone=base*mix(.98,1.12,s)+vec3(.014,.011,.006);diffuseColor.rgb=mix(skinTone,rayTone,finRay*.8)*(1.-.3*joint)*mix(1.,.72,smoothstep(.78,1.,s));diffuseColor.rgb*=1.-.72*blot;
    diffuseColor.rgb*=mix(.5,1.,smoothstep(0.,.3,s));finHigh=(finRay*mix(.0017,.0007,s)-.0003*joint)*clear*mix(.45,1.,near);
   }`).replace('#include <normal_fragment_maps>',`{vec3 at=-vViewPosition,sx=dFdx(at),sy=dFdy(at),r1=cross(sy,normal),r2=cross(normal,sx);float det=dot(sx,r1);vec2 dh=vec2(dFdx(finHigh),dFdy(finHigh))*.42;normal=normalize(abs(det)*normal-sign(det)*(dh.x*r1+dh.y*r2));}`).replace('#include <lights_fragment_end>',wetLight+`
   #if NUM_DIR_LIGHTS>0
    {float b=max(0.,-dot(nonPerturbedNormal,directionalLights[0].direction));reflectedLight.directDiffuse+=diffuseColor.rgb*(diffuseColor.rgb+.25)*directionalLights[0].color*(.05+b)*(1.-.66*finRay)*.30;reflectedLight.indirectDiffuse+=diffuseColor.rgb*ambientLightColor*.0;}
   #endif`).replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=uGlow*(.3+.7*finRay)*smoothstep(1.,.2,vFin.y);').replace('#include <alphatest_fragment>','').replace('#include <opaque_fragment>','if(diffuseColor.a<.5)discard;\n#include <opaque_fragment>')
 };
 m.customProgramCacheKey=()=>'trophy-fin';return m
}
// The iris: fibres running out from the pupil, a bright ring round it and a dark rim.
const irisMaps=new Map();
function iris(kind){
 if(irisMaps.has(kind))return irisMaps.get(kind);
 const [a,b,c]={gold:['#d9a93f','#7c5420','#2a1c10'],bronze:['#b98a45','#5c4424','#1c1710'],red:['#d8452c','#7e1f16','#240c0a'],pale:['#cfc9a8','#8c8a6e','#30332c'],dark:['#8a7a50','#3b3524','#0c0c0b'],silver:['#d4d2bf','#7d8380','#1a2024'],ice:['#c8fbff','#4fc3dc','#0b2c38'],fire:['#ffc25a','#e8641c','#38120a'],brown:['#a9793b','#5b3a1d','#1c130b']}[kind];
 const t=mapTexture(256,256,(x,w)=>{
  const g=x.createRadialGradient(128,128,30,128,128,127);g.addColorStop(0,a);g.addColorStop(.42,a);g.addColorStop(.72,b);g.addColorStop(.93,c);g.addColorStop(1,'#050505');x.fillStyle=g;x.fillRect(0,0,w,w);
  for(let i=0;i<620;i++){const k=random()*TAU,r0=48+random()*26,r1=r0+14+random()*46;x.strokeStyle=random()<.5?`rgba(255,244,205,${.05+.16*random()})`:`rgba(24,14,4,${.06+.2*random()})`;x.lineWidth=.6+random()*1.5;x.beginPath();x.moveTo(128+cos(k)*r0,128+sin(k)*r0);x.lineTo(128+cos(k+.05)*r1,128+sin(k+.05)*r1);x.stroke()}
  // Darker across the top, as in most fish.
  const d=x.createLinearGradient(0,20,0,150);d.addColorStop(0,'rgba(12,9,6,.72)');d.addColorStop(1,'rgba(12,9,6,0)');x.fillStyle=d;x.fillRect(0,0,w,w);
  x.save();x.translate(131,128);x.beginPath();x.moveTo(62,0);x.bezierCurveTo(48,34,22,50,-6,50);x.bezierCurveTo(-34,50,-52,28,-52,0);x.bezierCurveTo(-52,-28,-34,-50,-6,-50);x.bezierCurveTo(22,-50,48,-34,62,0);x.closePath();x.lineWidth=7;x.strokeStyle=kind==='dark'?'rgba(214,190,120,.55)':'rgba(255,236,170,.85)';x.stroke();x.fillStyle='#020304';x.fill();x.restore()
 });t.keep=true;t.wrapS=t.wrapT=T.ClampToEdgeWrapping;irisMaps.set(kind,t);return t
}
const irisOf=def=>({1:'red',15:'red',8:'pale',9:'pale',16:'gold',17:'brown',18:'brown',13:'dark',14:'red',45:'silver',46:'dark',50:'dark',5:'gold',6:'gold',7:'gold',55:'ice',56:'fire',57:'fire',58:'ice',59:'ice'}[def.id]||{bass:'gold',pan:'dark',trout:'brown',salmon:'silver',pike:'gold',cat:'dark',carp:'gold',tuna:'silver',dorado:'silver',bill:'dark',sail:'dark',gar:'gold',sturgeon:'dark',mola:'dark',oar:'silver',abyss:'ice'}[def.type]||'gold');
// Fin colours seen with light through them, where the swimming fish makes do with one dark tone. The second value is how blotched they are.
const finTones={0:[0x8f8c55,.12],1:[0x9a7c48,.2],2:[0x8b8a58,.3],3:[0x7f8a8c,0],4:[0x9aa29c,0],5:[0x9a7044,.8],6:[0x966443,.65],7:[0x988655,.25],8:[0xa39358,.5],9:[0x958055,.8],10:[0xc07240,.05],11:[0x77807a,.95],12:[0x8d958c,.8],13:[0x66705a,.15],14:[0x9a9a52,.35],15:[0x86774e,.6],16:[0x93947a,.55],17:[0xa9905c,.6],18:[0xc26a34,.5],19:[0x7f8a7c,.45],20:[0xb08c56,.5],21:[0xc26444,.1],22:[0x7d868a,.45],23:[0x808a92,.2],24:[0xa8392c,0],25:[0x76858c,.3],26:[0x6f695c,.2],27:[0x66717a,0],28:[0x857050,.4],29:[0xa3754c,0],30:[0x8a8764,0],31:[0x7a7048,.8],32:[0x85795a,.85],35:[0x7a6b48,.7],36:[0x9a5046,.35],37:[0xc89a40,.3],38:[0xc4602e,.1],39:[0x5b5a4c,.5],41:[0xc7b04a,0],42:[0x2f8790,.1],46:[0x8d9aa0,0],47:[0x7e8f96,.4],48:[0x75868c,0],49:[0x7d6248,.6],50:[0x5a7f96,0],67:[0xb04634,.1]};
// Made in steps, so that it can be spread over a few frames of the fight.
const PATTERN=1.25;
function* trophySteps(def,variant=''){
 const F=trophyBody(def),{M,C,ring,eye}=F,shell=trophyShell(F),{type,id}=def;yield;
 const skin=fishSkin(def,variant,{bare:true,k:PATTERN});yield;renderer.initTexture(skin.map);yield;
 const rt=yield* paintTrophy(F,shell,skin,def,variant),p=group(null),R=SIDE;skin.map.dispose();skin.glow?.dispose();yield;
 const lamp=skin.glow?col(id===57?0xff7a1c:0x5fefff).multiplyScalar(1.7):null,body=trophySkin(rt,lamp),fins=trophyFin(lamp?lamp.clone().multiplyScalar(.12):null),shade=skin.shade;
 // Join the two sides where they meet, so the seam does not show.
 const weld=(g,pairs)=>{const n=g.attributes.normal,a=vec(),b=vec();for(const [i,j]of pairs){a.fromBufferAttribute(n,i).add(b.fromBufferAttribute(n,j)).normalize();n.setXYZ(i,a.x,a.y,a.z);n.setXYZ(j,a.x,a.y,a.z)}return g};
 {const half=(SLICES+1)*(R+1),pairs=[];for(let i=0;i<=SLICES;i++)for(const j of [0,R]){const q=i*(R+1)+j;pairs.push([q,q+half])}mesh(p,weld(geometry(shell.P,shell.I,shell.U,shell.K),pairs),body)}
 // A rounded lip run along the edge of a jaw.
 const lip=(o,rows,drop,thick)=>{
  const path=[...rows.map(r=>[r,1]),...[...rows].reverse().slice(1).map(r=>[r,-1])].map(([r,s])=>{const [y,z]=r.at(r.edge);return {q:vec(r.x,y,s*z),r}}),P=[],U=[],K=[],I=[],m=9,n=path.length;
  path.forEach(({q,r},i)=>{const a=path[max(0,i-1)].q,b=path[min(n-1,i+1)].q,t=b.clone().sub(a).normalize(),u=vec(0,1,0).addScaledVector(t,-t.y).normalize(),w=vec().crossVectors(t,u),k=thick*(.3+.7*smoothstep(r.x,M[1],M[1]+.05));
   for(let j=0;j<=m;j++){const c=j/m*TAU,d=q.clone().addScaledVector(u,k*(cos(c)*.95+drop)).addScaledVector(w,k*sin(c)*.8);P.push(d.x-o.position.x,d.y-o.position.y,d.z);U.push(min(r.t,.985),1-clamp(r.edge-drop*.16,.05,.95));K.push(.96,.9,.85);if(i<n-1&&j<m){const e=i*(m+1)+j;I.push(e,e+m+1,e+1,e+1,e+m+1,e+m+2)}}});
  mesh(o,geometry(P,I,U,K),body)
 };
 let jaw=null;
 if(M){
  const front=shell.rows.filter(r=>r.x>=M[1]-1e-6),rows=shell.rows.filter(r=>r.x>=M[1]-.024),n=rows.length,m=18,P=[],U=[],K=[],I=[],pairs=[],corner=front[0];jaw=group(p,M[1],M[2],0);
  // The outside of the lower jaw is the skin below the mouth line; inside it is a floor and a tongue.
  for(const s of [1,-1]){const base=P.length/3;rows.forEach((r,i)=>{const early=r.x<M[1]-1e-6,v0=early?corner.edge:r.edge;for(let j=0;j<=m;j++){const v=lerp(v0,1,j/m),[y,z]=r.at(v),k=early?.0022:0;P.push(r.x-M[1],y-M[2]+k*j/m,s*max(0,z-k));U.push(r.t,1-v);K.push(1,1,1);if(i<n-1&&j<m){const q=base+i*(m+1)+j;s>0?I.push(q,q+1,q+m+1,q+m+1,q+1,q+m+2):I.push(q,q+m+1,q+1,q+m+1,q+m+2,q+1)}}})}
  for(let i=0;i<n;i++)pairs.push([i*(m+1)+m,n*(m+1)+i*(m+1)+m]);
  {const base=P.length/3,w=10;rows.forEach((r,i)=>{const [y,z]=r.at(r.x<M[1]-1e-6?corner.edge:r.edge),deep=max(.0004,(y-r.at(1)[0])*.66);for(let j=0;j<=w;j++){const q=j/w*2-1,t=smoothstep(1-abs(q),0,.24),b=smoothstep(r.x,M[1]-.01,.49),ridge=exp(-((q/.34)**2))*.35*smoothstep(r.x,M[1],M[1]+.03)*(1-smoothstep(r.x,.455,.485));P.push(r.x-M[1],y-M[2]-deep*(1-q*q)*(1-ridge),q*z*.985);U.push(r.t,.1);K.push(lerp(1,lerp(.4,.85,b),t),lerp(1,lerp(.12,.44,b),t),lerp(1,lerp(.11,.38,b),t));if(i<n-1&&j<w){const e=base+i*(w+1)+j;I.push(e,e+1,e+w+1,e+1,e+w+2,e+w+1)}}})}
  mesh(jaw,weld(geometry(P,I,U,K),pairs),body);lip(jaw,front,-.35,C.lip);lip(p,front,.3,C.lip*.92);
  if(['pike','abyss'].includes(type)||[8,9,49].includes(id)){const ivoryTooth=std(0xeae4d0,.25);for(const s of [-1,1])front.forEach((r,i)=>{if(i%3||r.x>.494)return;const [y,z]=r.at(r.edge),h=(type==='abyss'?.022:type==='pike'?.0085:.0055)*(.6+.8*((i*7)%5)/5);rod(jaw,ivoryTooth,[r.x-M[1],y-M[2]-.001,s*z*.9],[r.x-M[1]-.001,y-M[2]+h,s*z*.86],h*.17,.0002,6);if(i%2)rod(p,ivoryTooth,[r.x,y+.001,s*z*.88],[r.x-.001,y-h*.8,s*z*.84],h*.15,.0002,6)})}
  jaw.rotation.z=-M[3]*RAD;jaw.userData.rest=M[3]*RAD
 }
 // Fins, each ray with its own points so that the sheet can curl.
 const [tone,blot]=finTones[id]||[null,.1],base=variant?skin.fin.clone().multiplyScalar(1.35):tone===null?skin.fin.clone().multiplyScalar(1.5):col(tone),FP=[],FC=[],FA=[],FI=[],each=4;
 const sheet=(roots,tips,rays,hard,{t=base,m=12,curl=()=>[0,0,0],spot=blot}={})=>{const from=FP.length/3,n=roots.length;for(let i=0;i<n;i++)for(let j=0;j<=m;j++){const s=j/m,a=roots[i],b=tips[i],[cx,cy,cz]=curl(i/(n-1),s);FP.push(lerp(a[0],b[0],s)+cx,lerp(a[1],b[1],s)+cy,lerp(a[2],b[2],s)+cz);FC.push(t.r,t.g,t.b);FA.push(i/(n-1)*rays+.5,s,hard,spot);if(i<n-1&&j<m){const k=from+i*(m+1)+j;FI.push(k,k+m+1,k+1,k+1,k+m+1,k+m+2)}}};
 const [top,bot,wid]=trophyRows(def),up=x=>sampleForm(top,clamp(bodyT(x),0,1)),down=x=>-sampleForm(bot,clamp(bodyT(x),0,1)),half=x=>sampleForm(wid,clamp(bodyT(x),0,1));
 function ridge(x0,x1,heights,{belly=false,sweep=.5,spiny=0,tone}={}){
  const hard=spiny>.05&&type!=='oar'?1:0,rays=max(3,round((x0-x1)/(hard?.021:type==='oar'?.006:.0125))),n=rays*each,a=[],b=[],side=belly?-1:1;
  for(let i=0;i<=n;i++){const t=i/n,x=lerp(x0,x1,t),k=t*(heights.length-1),q=min(heights.length-2,floor(k)),h=max(.002,curveAt(heights,q,k-q))*(hard?1.06:1),y=belly?down(x)+.005:up(x)-.005;a.push([x,y,0]);b.push([x-h*sweep,y+side*h,0])}
  sheet(a,b,rays,hard,{t:tone||base,curl:(u,s)=>[0,0,(.0035*sin(u*rays*1.3)+.006*sin(u*5+1))*s*s+.0012*sin(u*rays*TAU)*s]})
 }
 function tail(hi,low,len,fork,round=0){
  const a=[],b=[],rays=22,n=rays*each,h=up(-.366)*.96,g=-down(-.366)*.96;
  for(let i=0;i<=n;i++){const s=i/n*2-1,k=abs(s);a.push([-.338+.02*k*k,s*(s>0?h:g),0]);b.push([-.366-len*(round?1-.2*k**3:1-fork*(1-k**1.25)),s*(s>0?hi:low)*(round?pow(1-.12*k**4,1):1),0])}
  sheet(a,b,rays,0,{m:16,curl:(u,s)=>{const k=u*2-1;return [0,k*(1-abs(k))*.03*sin(PI*s),(.012*sin(u*4.2+.6)+.004*sin(u*17))*s*s]}})
 }
 function paired(x,y,len,wide,angle,drop,{point=.35,tone}={}){
  for(const s of [-1,1]){const z=half(x)*(abs(y)>.07?.62:.9),a=[],b=[],rays=13,n=rays*each;
   for(let i=0;i<=n;i++){const t=i/n,l=len*(1-t*(1-point))*(1-.45*max(0,.14-t)*7),f=drop-.32+t*(.5+wide*6);a.push([x-t*wide*.2,y-t*wide*.24,s*z]);b.push([x-t*wide*.2-cos(angle)*cos(f)*l,y-t*wide*.24-sin(f)*l,s*(z+sin(angle)*cos(f)*l)])}
   sheet(a,b,rays,0,{t:tone||base,curl:(u,q)=>[0,-.006*q*q,s*(sin(q*PI)*.006*(1-u*.5)-.016*q*q*u+.0016*sin(u*rays*TAU)*q)]})}
 }
 finPlan(def,{p,up,down,half,ridge,tail,paired,shade});
 {const g=geometry(FP,FI,null,FC);g.setAttribute('aFin',new T.Float32BufferAttribute(FA,4));mesh(p,g,fins)}
 // Eyes: the iris is painted on a wet, glassy ball set into its socket.
 const wet=new T.MeshPhysicalMaterial({color:0xffffff,map:iris(irisOf(def)),roughness:.35,metalness:0,clearcoat:1,clearcoatRoughness:.02});if(skin.glow){wet.emissive=lamp.clone().multiplyScalar(.35);wet.emissiveMap=wet.map}
 {const r=eye.r,g=new T.SphereGeometry(r,30,20),q=g.attributes.position,uv=g.attributes.uv;for(let i=0;i<q.count;i++)uv.setXY(i,.5+q.getX(i)/r*.5,.5+q.getY(i)/r*.5);
  const row=ring(bodyT(eye.x));let v=0;while(v<1&&row.at(v)[0]>eye.y)v+=.004;const z=row.at(v)[1]+r*.2;
  for(const s of [-1,1]){const o=mesh(p,g,wet,eye.x,eye.y,s*(z-r*.6));o.rotation.y=s*.16;o.rotation.x=-s*.1}}
 // Whiskers, a bill and the like.
 const horn=std(shade.clone().multiplyScalar(.6),.5);
 if(type==='cat')for(const s of [-1,1])for(const [x0,y0,x1,y1,z1,l]of [[.452,-.018,id===66?.12:.31,-.085,id===66?.24:.165,1.5],[.45,-.046,.395,-.125,.05,1],[.436,-.05,.37,-.112,.092,1.1],[.462,.016,.432,.06,.05,.9]])limbTube(p,horn,[[x0,y0,s*half(x0)*.8],[lerp(x0,x1,.35),lerp(y0,y1,.12),s*lerp(half(x0),z1,.55)],[lerp(x0,x1,.72),lerp(y0,y1,.55),s*lerp(half(x0),z1,.9)],[x1,y1,s*z1]],[.0036*l,.0028*l,.0017*l,.0007],10,26);
 if(type==='sturgeon'||id===29)for(const s of [-1,1])for(const [x0,y0,x1,y1,z1]of type==='sturgeon'?[[.44,-.02,.435,-.062,.012],[.43,-.022,.42,-.064,.028]]:[[.468,-.03,.452,-.06,.03]])limbTube(p,horn,[[x0,y0,s*half(x0)*.8],[lerp(x0,x1,.5),lerp(y0,y1,.4),s*lerp(half(x0),z1,.7)],[x1,y1,s*z1]],[.0028,.002,.0008],9,16);
 if(type==='bill'||type==='sail')rod(p,std(shade.clone().multiplyScalar(.75),.35),[.47,.004,0],[id===45?.88:.8,.012,0],id===45?.02:.015,.0015,16).scale.z=id===45?1.6:1;
 if(type==='gar')rod(p,std(shade.clone().lerp(col(0xb8b094),.35),.42),[.36,0,0],[.52,-.002,0],.0165,.0125,18);
 if(id===68)ball(p,std(shade,.45),.55,-.006,0,.19,.012,.034).rotation.z=-.03;
 if(type==='sturgeon'&&id!==68)for(let i=0;i<13;i++){const x=.24-i*.036,c=mesh(p,new T.ConeGeometry(.013,.022,7),0xb9ac8c,x,up(x)+.004,0);c.rotation.z=.5;for(const s of [-1,1]){const d=mesh(p,new T.ConeGeometry(.009,.015,7),0xb9ac8c,x,.002,s*half(x)*.98);d.rotation.x=s*PI/2}}
 if(type==='abyss'){for(let i=0;i<9;i++)ball(p,std(0x9ffcff,.3,0,{emissive:0x57f0ff,emissiveIntensity:3}),.26-i*.066,up(.26-i*.066)+.006,0,.0062);pipe(p,horn,[[.35,up(.35)-.01,0],[.39,.21,0],[.5,.235,0],[.575,.17,0]],.0036,false,20);ball(p,std(0xd9ffff,.3,0,{emissive:0x7df4ff,emissiveIntensity:6}),.58,.158,0,.0125)}
 const light=surroundings();p.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=false;if(o.material.isMeshStandardMaterial&&!o.material.keep){o.material.envMap=light;o.material.envMapIntensity=.85}}});
 Object.assign(p.userData,{jaw,rt,wet:[body,fins,wet]});return p
}
function trophyModel(def,variant){const g=trophySteps(def,variant);let r;while(!(r=g.next()).done);return r.value}
// One detailed fish is kept: the one on the line, or in the hands. It is made during the fight, a step to a frame.
let trophy=null,trophyJob=null;
const trophyKey=(def,variant)=>def.id+(variant||'');
function finishTrophy(){const {key,work}=trophyJob;trophyJob=null;let r;while(!(r=work.next()).done);trophy={key,p:r.value}}
// One that is half made is finished first, so that its textures can be handed back.
function dropTrophy(){if(trophyJob)finishTrophy();if(!trophy)return;trophy.p.userData.rt.dispose();dispose(trophy.p);trophy=null}
function readyTrophy(f){
 if(f.myth||sharkSpec[f.def.id])return;const key=trophyKey(f.def,f.variant);if(trophy?.key===key)return;
 if(trophyJob?.key!==key){dropTrophy();trophyJob={key,work:trophySteps(f.def,f.variant)};return}
 const r=trophyJob.work.next();if(r.done){trophy={key,p:r.value};trophyJob=null}
}
function trophyFor(def,variant){
 const key=trophyKey(def,variant);if(trophy?.key===key)return trophy.p;
 if(trophyJob?.key===key){finishTrophy();return trophy.p}
 dropTrophy();trophy={key,p:trophyModel(def,variant)};return trophy.p
}
// Draw one behind the loading card. Its materials are kept, so nothing has to be compiled when the first fish comes out.
let trophyKept=null;
function trophyWarm(){
 if(!curtain){const p=trophyKept?.p;if(p){p.removeFromParent();p.userData.rt.dispose();p.traverse(o=>{if(o.isMesh)o.geometry.dispose()});trophyKept.p=null}return}if(trophyKept)return;
 const p=trophyModel(species[0],''),d=camera.getWorldDirection(vec());p.scale.setScalar(.2);p.position.copy(camera.position).addScaledVector(d,1.4);scene.add(p);trophyKept={p,wet:p.userData.wet}
}
