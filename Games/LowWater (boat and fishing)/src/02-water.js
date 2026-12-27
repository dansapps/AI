// x and z wave numbers (radians / m), angular speed, amplitude.
const spectrum=[[.41,.57,2.03,.048],[-.84,.39,2.6,.035],[1.63,-1.1,3.8,.016],[2.7,2.35,5.5,.009],[.09,-.24,1.46,.078]];
function wave(x,z,t=now){
 let h=0;
 for(let i=0;i<spectrum.length;i++){
  const w=spectrum[i];h+=sin(x*w[0]+z*w[1]+t*w[2])*w[3]*(i===4&&region===4?3.8:1);
 }
 return h*shared.uAmp.value*(region===4?.13+.87*smoothstep(hypot(x,z),15,165):1);
}
function waveNormal(){
 const W=256, data=new Uint8Array(W*W*4), lut=Float32Array.from({length:W},(_,i)=>cos(TAU*i/W));
 const terms=[];
 for(let i=0;i<128;i++){
  let a=rand()*PI, k=3+rand()**2*37;
  terms.push([round(k*cos(a)),round(k*sin(a)*1.4),cos(a)*.076,sin(a)*.076,floor(rand()*W)]);
 }
 for(let j=0;j<W;j++)for(let i=0;i<W;i++){
  let dx=0,dz=0;
  for(let k=0;k<128;k++){
   let w=terms[k],v=lut[(w[0]*i+w[1]*j+w[4])&255];
   dx+=w[2]*v;dz+=w[3]*v;
  }
  const n=(j*W+i)*4;
  data[n]=clamp(dx*110+127,0,255);data[n+1]=clamp(dz*110+127,0,255);data[n+3]=255;
 }
 let t=new T.DataTexture(data,W,W);t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;t.minFilter=T.LinearMipMapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;return t;
}
// Something large under the surface: up to 26 points of x, z, half-width and depth, of which deepCount are in use. A negative half-width starts a new line. lurk holds centre, reach and strength.
const DEEP=26,DEEP_FISH=14,deep=Array.from({length:DEEP},()=>new T.Vector4()),lurk=new T.Vector4();let deepCount=DEEP_FISH;
// Lights in the dark: an eye far down, a lure, a throat. glows holds place and strength, hues colour and radius, lids how far an eye is open (0 for a plain light, -1 for a glow without edges).
// The water swallows everything else long before it swallows these.
const glows=[0,1,2].map(()=>new T.Vector4()),hues=[0,1,2].map(()=>new T.Vector4(1,1,1,1)),lids=new T.Vector3();
function setGlow(i,at,k,colour,r,lid=0){glows[i].set(at.x,at.y,at.z,k);hues[i].set(colour[0],colour[1],colour[2],r);lids.setComponent(i,lid)}
const rippleEvents=[],wake=[],impact=Array.from({length:10},()=>new T.Vector4(0,0,99,0));
function splash(p,size=.5,audible=true){
 rippleEvents.unshift([p.x,p.z,now,size]);if(rippleEvents.length>10)rippleEvents.pop();
 if(audible)waterSound('splash',size,p);
 for(let i=0;i<18*size+5;i++)mistDrop(p.x,p.z,0,0,size);
}
function disturbances(dt){
 const w=water;
 for(let i=0;i<10;i++){
  let v=rippleEvents[i];
  if(v)impact[i].set(v[0],v[1],now-v[2],v[3]);else impact[i].w=0;
 }
 while(wake.length&&now-wake[0][2]>8)wake.shift();
 if(boat&&mode==='playing'){leaveTrail();hullSpray(dt)}
 drawWake();drawPeel();flushSpray(dt)
}
const glWave=spectrum.map(([x,z,s,a],i)=>`{
 vec2 k=vec2(${x},${z});float a=${a}*uAmp*shelter${i===4?'*(uRegion==4.?3.8:1.)':''};
 float ph=dot(p.xz,k)+uTime*${s};
 p.y+=a*sin(ph);p.xz+=normalize(k)*a*.37*cos(ph);
 slope+=a*k*cos(ph);
}`).join('\n');
function makeWater(){
 let w=water={};
 w.mirror=new T.PerspectiveCamera();
 makeWake(w);
 w.raw=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)});
 w.refl=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
 w.final=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
 w.uniforms={...shared,uMirror:{value:w.refl.texture},uSlope:{value:waveNormal()},uTrack:{value:w.track.texture},uWake:{value:0},
  uMP:{value:new T.Matrix4()},uRaw:{value:w.raw.texture},uDepth:{value:w.raw.depthTexture},uSize:{value:new T.Vector2()},
  uTint:{value:col(0)},uAbsorb:{value:0},uCenter:{value:new T.Vector2()},uImpact:{value:impact},uUnder:{value:0},uFine:{value:1},
  uFX:{value:new T.Vector4()},uBeast:{value:deep},uLurk:{value:lurk},uGlimmer:{value:new T.Vector2()},uDeepN:{value:DEEP_FISH},uEmber:{value:0},uGlow:{value:glows},uHue:{value:hues},uLid:{value:lids},uGloom:{value:0},uInk:{value:new T.Vector4(0,0,4,0)},uBlot:{value:0},uMove:{value:0},uLook:{value:0},uDeep:{value:0},uWet:{value:0},uSoft:{value:0},uFrame:{value:w.final.texture}};
 w.layer=new T.Scene();w.layer.background=w.raw.texture;
 // A dense centre follows the viewer, with gradually widening rings to the horizon.
 w.surface=mesh(w.layer,new T.PlaneGeometry(),new T.ShaderMaterial({
  uniforms:w.uniforms,depthTest:false,depthWrite:false,side:T.DoubleSide,
  vertexShader:glCommon+glTrack+`uniform mat4 uMP; varying vec3 vP;varying vec2 vSlope;varying vec4 vMirror;
  void main(){
   vec3 p=position;p.xz+=floor(cameraPosition.xz*.66)/.66;
   vec2 slope=vec2(0.);float shelter=uRegion==4.?.13+.87*smoothstep(15.,165.,length(p.xz)):1.;
   ${glWave}
   if(uWake>.0)p.y+=textureLod(uTrack,trackUV(p.xz),0.).a*(1.-smoothstep(70.,130.,distance(p.xz,uCenter)));
   vP=p;vSlope=slope;
   vMirror=uMP*vec4(p.x,0.,p.z,1.);
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  fragmentShader:glCommon+glClouds+glSunny+glTrack+`
  uniform sampler2D uMirror,uRaw,uDepth,uSlope;uniform vec4 uImpact[10];uniform vec2 uSize;
  uniform vec3 uTint;uniform float uAbsorb,uUnder,uFine,uPx;uniform vec4 uBeast[26],uLurk,uInk;uniform vec2 uGlimmer;uniform int uDeepN;uniform float uEmber;uniform vec4 uGlow[3],uHue[3];uniform vec3 uLid;
  varying vec3 vP;varying vec2 vSlope;varying vec4 vMirror;
  float depth(float z){return .038/(1.-z*(1.-.038/6500.));}
  vec3 pick(vec3 q){q=fract(q*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yxx)*q.zyx);}
  // Raindrops: slope of the ripples in xy, white water in z. The surface is split into cells and each holds one drop at a time.
  // Every drop gets a new place, size and moment, and many cells stay empty, so nothing lines up or comes back.
  vec3 drops(vec2 p,float size,float life,float much,float px,float seed){
   vec3 sum=vec3(0.);vec2 g=p/size,base=floor(g-.5);
   for(int i=0;i<4;i++){
    vec2 id=base+vec2(float(i&1),float(i>>1));
    vec3 a=pick(vec3(id,seed));float clock=uTime/(life*(.65+.7*a.x))+a.y*9.,n=floor(clock),age=clock-n;
    vec3 b=pick(vec3(id+a.z*57.,n+seed*3.7));if(b.z>much)continue;
    vec2 v=(g-id-b.xy)*size;float r=length(v),big=.45+.55*fract(b.z*91.7+a.z),R=size*.46*big*pow(age,.82),w=.006+.012*age*big+.018*size,wide=max(w,px);
    float x=(r-R)/wide,amp=(1.-age)*(1.-age)*smoothstep(0.,.05,age)*big*w/wide;
    // The leading ripple and a weaker one inside it.
    float y=(r-R*.56)/wide,ring=sin(x*2.3+.5)*exp(-x*x*.7)+.45*sin(y*2.3+.5)*exp(-y*y*.8);
    sum.xy+=v/(r+.003)*ring*amp;
    // A speck of white where it goes in.
    float dot=.004+.009*big;sum.z+=smoothstep(.13,.02,age)*smoothstep(dot+px*.6,dot*.3,r)*big*.6*min(1.,dot/px)+max(0.,ring)*amp*.2;
   }
   return sum;
  }
  void main(){
   vec2 uv=gl_FragCoord.xy/uSize;float dep=texture(uDepth,uv).x;
   if(dep<gl_FragCoord.z)discard;
   vec2 p=vP.xz;float t=uTime;
   vec3 view=normalize(cameraPosition-vP);
   float d=distance(cameraPosition,vP),zw=depth(gl_FragCoord.z),h=max(.0,depth(dep)-zw);
   vec2 q=p*.148, v=vec2(.051,.024)*t;
   vec2 bumps=texture(uSlope,q+v).rg-.5;
   bumps+=(texture(uSlope,p.yx*.24-v*.78).gr-.5)*.67;
   bumps+=(texture(uSlope,p*.043-v*.32).rg-.5)*1.18;
   if(uFine>.5)bumps+=(texture(uSlope,p*.77+v*1.86).rg-.5)*.31;
   float noise=texture(uNoise,p*.057+v*.106).a;
   // Gusts ruffle the lake in patches and leave others smooth as glass, more of the one or the other as the wind blows.
   float gusty=smoothstep(.04,.75,uWind),cat=smoothstep(.62-.5*gusty,.8-.35*gusty,texture(uNoise,p*.0021+vec2(.0019,.0007)*t).r*.72+texture(uNoise,p*.0093-vec2(.0011,.0023)*t).r*.28),ruffled=mix(.16+.3*gusty,.55+.45*gusty,cat);
   bumps*=.72+.45*ruffled;
   float rough=.0,foam=0.,froth=0.,lace=.5;vec2 slope=vec2(0.);
   if(uWake>.0&&d<420.){
    // The wake map holds froth, aerated water, flattened ripples and height.
    vec4 k=texture(uTrack,trackUV(p+bumps*.16));float e=.1+.011*d;
    slope=vec2(texture(uTrack,trackUV(p+vec2(e,0.))).a-texture(uTrack,trackUV(p-vec2(e,0.))).a,texture(uTrack,trackUV(p+vec2(0.,e))).a-texture(uTrack,trackUV(p-vec2(0.,e))).a)/(2.*e);
    rough=k.g;bumps*=1.+.5*k.g-.6*k.b;
    froth=k.r;
    lace=texture(uNoise,p*.13+bumps*.02).r*.42+texture(uNoise,p*.41+7.3).r*.36+texture(uNoise,p*1.27+bumps*.03).r*.3;
    froth=min(froth,1.15);foam=smoothstep(1.-froth*.66,1.4-froth*.62,lace+froth*.1)*smoothstep(.01,.12,froth);
   }
   slope*=.85/(.85+.5*length(slope));
   slope+=vSlope+bumps*(.106+.179*uWind);
   if(d<92.){
    for(int i=0;i<10;i++){
     vec4 r=uImpact[i];float b=r.z;
     if(r.w<.02||b>4.)continue;
     vec2 delta=p-r.xy;
     float a=length(delta)-b*(.91+r.w*.45);
     float force=r.w*exp(-b*.92-abs(a)*3.5);
     slope+=delta/(length(delta)+.01)*cos(a*22.)*force*.55;
     foam+=force*1.05*smoothstep(.3,.72,noise+bumps.x*.9);
    }
    if(uRain>.02){
     // px is how much water one pixel covers. Ripples too fine to see are left out, and gusts make the rain heavier in patches.
     float px=d*uPx/sqrt(max(view.y,.03)),gust=.45+1.1*texture(uNoise,p*.013+vec2(t*.021,-t*.013)).r,much=sat(uRain*1.3*gust);
     vec3 fall=drops(p,.47,.85,much,px,1.)*(1.-smoothstep(.05,.17,px));
     if(px<.1)fall+=drops(mat2(.8,.6,-.6,.8)*p+3.7,.29,.6,much,px,2.)*(1.-smoothstep(.03,.1,px));
     if(px<.05&&uFine>.5&&uRain>.3)fall+=.8*drops(mat2(.29,-.957,.957,.29)*p+9.1,.18,.42,much,px,3.)*(1.-smoothstep(.015,.05,px));
     slope+=fall.xy*.8;foam+=fall.z;
     // Farther off the same rain only dulls the shine.
     bumps*=1.+.6*uRain*smoothstep(.04,.2,px);
    }
   }
   if(uFalls.z>0.){
    vec2 fd=p-uFalls.xy;float fr=length(fd);
    if(fr<uFalls.z*3.4){
     float churn=texture(uNoise,p*.11-normalize(fd+.001)*t*.16).r*.6+texture(uNoise,p*.31+vec2(t*.09,-t*.13)).a*.55;
     float near=1.-smoothstep(uFalls.z*.25,uFalls.z*2.1,fr);
     foam+=near*smoothstep(.34,.8,churn+near*.42)*.95;
     slope+=fd/(fr+.2)*cos(fr*2.6-t*5.2)*.13*(1.-smoothstep(uFalls.z*.5,uFalls.z*3.4,fr));
    }
   }
   slope+=rough*bumps*.48;
   vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
   float ndv=sat(dot(N,view));
   vec3 ray=reflect(-view,N);
   float F=.034+.95*pow(1.-ndv,4.9);
   vec2 ref=vMirror.xy/vMirror.w*.5+.5;
   vec2 shift=vec2(slope.x,slope.y)*min(.55,1.4/(d*.067+1.))*vec2(.23,.34);
   // Ripples too small to be drawn tilt the surface every which way, so a reflection is smeared, mostly up and down, and the more so the closer it is and the
   // harder the wind blows. Four looks into the mirror along the slope, each a little less sharp than the last.
   float close=1./(1.+d*.045),smear=ruffled*(.25+.75*close);vec2 fineSlope=(bumps*(.106+.179*uWind))*ruffled*close*vec2(.5,.8);
   vec3 reflected=vec3(0.);
   for(int i=0;i<4;i++){float k=float(i);vec2 q=ref+shift*(.75+.45*k*ruffled)+fineSlope*(.25+.75*k)+vec2(0.,(k-1.5)*.0085*smear);reflected+=textureLod(uMirror,clamp(q,.002,.998),smear*(1.1+k*.95)).rgb*(.31-.04*k);}
   vec2 refrUV=uv+vec2(slope.x,slope.y)*.044*min(h,.95);
   float h2=depth(texture(uDepth,refrUV).x)-zw;
   if(h2<0.){refrUV=uv;h2=h;}
   vec3 trans=texture(uRaw,refrUV).rgb;
   // Clear for the first metre or so, then darker and darker the deeper a thing lies, whatever the angle it is seen at.
   float down=h2*max(view.y,0.),murky=.5+2.2*uAbsorb;
   vec3 extinction=exp(-h2*uAbsorb*1.35*vec3(1.68,.81,.74)-pow(max(0.,down-.5)/2.5,1.45)*murky*vec3(1.3,.95,.9));
   float sunHere=sunny(vP),lit=(1.-uStorm*.55)*(1.-uNight*.89)*(.62+.38*sunHere);
   float turb=texture(uNoise,p*.002).r;
   vec3 base=uTint*(.32+noise*.17+turb*.25)*lit*mix(vec3(1.32,1.26,1.16),vec3(.3,.37,.47),smoothstep(.4,13.,down));
   float caustic=pow(sat(1.-abs(bumps.x+bumps.y)*2.2),7.);
   vec3 waterCol=mix(base,trans*(.91+caustic*.39),extinction);
   waterCol=mix(waterCol,(uTint*1.5+vec3(.07,.2,.21))*lit,rough*.5);
   // Each pair of points is a capsule, measured square to the line of sight, so the shape lies exactly where the body would be seen.
   float hide=0.;
   if(uLurk.w>.01&&uUnder<.5){
    vec3 along=normalize(-view+vec3(bumps.x,0.,bumps.y)*.07),mid=vec3(uLurk.x,-uGlimmer.y,uLurk.y)-vP;
    if(length(mid-along*dot(mid,along))<uLurk.z){
     float aura=0.,lamp=0.;
     for(int i=0;i<25;i++){
      if(i>=uDeepN-1)break;vec4 a=uBeast[i],b=uBeast[i+1];if(b.z<0.)continue;
      vec3 s=vec3(a.x,-a.w,a.y)-vP,e=vec3(b.x,-b.w,b.y)-vP;float ta=dot(s,along),tb=dot(e,along);s-=along*ta;e-=along*tb;e-=s;
      float k=clamp(-dot(s,e)/max(dot(e,e),.0001),0.,1.),r=mix(abs(a.z),b.z,k),q=length(s+e*k),far=max(0.,mix(ta,tb,k)),low=mix(a.w,b.w,k);
      float soft=.05+.022*far,fade=exp(-low*.085-far*.02)*(1.-smoothstep(h2+1.6,h2+4.5,far));
      hide=max(hide,smoothstep(r+soft,r-soft,q)*fade);aura=max(aura,exp(-max(0.,q-r)*(1.1-.45*uNight))*fade);
      lamp=max(lamp,pow(.5+.5*cos((float(i)+k)*18.85),14.)*smoothstep(.12+.012*far,0.,abs(q-r*.45))*fade);
     }
     hide*=uLurk.w;aura*=uLurk.w*(1.-hide);
     waterCol+=(uTint*.5+vec3(.006,.03,.03))*aura*lit*(1.-min(1.,foam));waterCol+=mix(vec3(.01,.24,.28),vec3(.3,.07,.02),uEmber)*uNight*uGlimmer.x*aura*(.3+.8*noise)*.34;
     waterCol*=1.-.88*hide;waterCol+=mix(vec3(.05,.7,.85),vec3(.5,.13,.025),uEmber)*lamp*uGlimmer.x*uLurk.w*(.04+.3*uNight);
    }
   }
   vec3 shine=vec3(0.);
   if(uUnder<.5)for(int i=0;i<3;i++){
    vec4 g=uGlow[i];if(g.w<.005)continue;vec3 hue=uHue[i].rgb,o=g.xyz-vP;float r=uHue[i].w;
    if(g.y<0.){
     // Seen through the water, a little out of place with every ripple.
     vec3 along=normalize(-view+vec3(bumps.x,0.,bumps.y)*.075);float far=dot(o,along);if(far<0.)continue;
     vec3 e=along*far-o,side=normalize(cross(along,vec3(.001,1.,0.))),top=cross(side,along);vec2 s=vec2(dot(e,side),dot(e,top))/r;float l=length(s);
     float seen=g.w*exp(g.y*.028-far*.009)*(1.-smoothstep(h2+2.,h2+7.,far)),core=smoothstep(1.12,.72,l),lid=uLid[i];
     if(lid>0.){
      // An eye: a burning ring round a pupil like a wide W, and lids that close over it.
      float pupil=smoothstep(.34,.2,abs(s.y+.34*abs(abs(s.x)-.42)-.1)/(1.05-.5*abs(s.x)))*smoothstep(.86,.6,abs(s.x)),open=smoothstep(lid+.1,lid-.1,abs(s.y));
      core*=open*(1.-.94*pupil)*(.55+.75*smoothstep(.2,.95,l));
     }
     if(lid<0.)waterCol+=hue*seen*(.62*exp(-l*l*1.3)+.2*exp(-l*.8))*(.75+.5*noise);
     else waterCol+=hue*seen*(core+.3*exp(-l*1.15)*(.4+.6*min(1.,lid+step(lid,0.)))+.05*exp(-l*.33));
    }else{
     // Above it, its light lies on the water and draws a path toward whoever is looking.
     float q=dot(o,o);waterCol+=hue*g.w*(.05+.1*noise)*r*r*6./(1.+q*.16);
     shine+=hue*g.w*(pow(max(0.,dot(ray,normalize(o))),190.)*2.4+pow(max(0.,dot(ray,normalize(o))),24.)*.12)*r/(1.+sqrt(q)*.018);
    }
   }
   // Ink: a black cloud with ragged edges that turns slowly in the water.
   float murk=0.;
   if(uInk.w>.01){vec2 e=p-uInk.xy;float r=length(e)/uInk.z,n=texture(uNoise,p*.021+vec2(t*.006,-t*.004)).r*.62+texture(uNoise,p*.083-t*.011).r*.38;murk=uInk.w*smoothstep(1.,.35,r+(n-.45)*1.15);waterCol=mix(waterCol,vec3(.0045,.004,.006)*(.4+lit),murk*.97);foam*=1.-.5*murk;}
   float shore=smoothstep(.88,0.,h)*(1.-uUnder);
   foam+=.24*shore*smoothstep(.46,.92,noise+.19*sin(h*17.-t*3.));
   float sunSpec=max(0.,dot(ray,uSun));
   vec3 c=mix(waterCol,reflected*.91,clamp(.075+F*.93,.0,.99)*(1.-.62*hide));
   c+=uLight*sunHere*(pow(sunSpec,1400.)*8.+pow(sunSpec,138.)*.47+pow(sunSpec,15.)*.067);
   c+=shine;
   c=mix(c,mix(vec3(.8,.91,.93),vec3(.6,.78,.98),uNight)*(lit+uNight*.1)*(froth>.01?.5+.36*sat(dot(N,uSun))+.62*(lace-.35):1.),sat(foam));
   c=mix(c,horizon(-view),1.-exp(-d*(.00051+uHaze*.002)));
   if(uUnder>.5)c=mix(trans*.66,vec3(.013,.19,.22)*lit,smoothstep(.34,.83,1.+dot(N,view)));
   if(uRegion==5.)c+=vec3(0.,.5,.56)*rough*uNight;
   gl_FragColor=vec4(c,1.);
  }`
 }),0,0,0,false);w.surface.frustumCulled=false;
 makeLens(w);w.post=new T.Scene();w.quad=mesh(w.post,new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:w.uniforms,depthWrite:false,depthTest:false,
 vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:glCommon+`
 varying vec2 vUv;uniform sampler2D uFrame,uDepth,uGlowMap,uNook,uShaft;uniform float uRays;uniform vec4 uFX;uniform vec2 uSize;uniform float uMove,uUnder,uAbsorb,uLook,uDeep,uWet,uSoft,uBlot,uGloom;uniform vec4 uInk;
 uniform vec3 uTint;
 float luma(vec3 x){return dot(x,vec3(.299,.587,.114));}
 float zAt(vec2 q){return .038/(1.-texture(uDepth,q).x*(1.-.038/6500.));}
 vec3 tex(vec2 q){return texture(uFrame,q).rgb;}
 void main(){
  vec2 uv=vUv,px=1./uSize;
  float z=zAt(uv);
  if(uUnder>.5)uv+=.0018*sin(uv.yx*33.+uTime*2.);
  if(uRain>.47&&uUnder<.5){
   vec2 r=uv*vec2(2.,1.)+vec2(.0,uTime*.014);
   vec2 id=(floor(r*17.)+.5)/512.;vec3 e=vec3(textureLod(uNoise,id,0.).b,textureLod(uNoise,id+vec2(.0723,.0215),0.).b,textureLod(uNoise,id+vec2(.0107,.1387),0.).b);
   vec2 delta=fract(r*17.)-.5-(e.xy-.5)*.6;float big=.08+.12*fract(e.x*7.3+e.y*3.1);
   uv+=delta*.078*smoothstep(big,big*.4,length(delta))*step(.987-uRain*.039,e.z);
  }
  if(uWet>.01&&uUnder<.5){
   // Water thrown on the lens beads up and runs down.
   for(int i=0;i<2;i++){
    float s=i==0?8.:17.;vec2 g=uv*vec2(uSize.x/uSize.y,1.)*s+vec2(float(i)*3.7,(1.-uWet)*(i==0?1.5:.5)),id=floor(g);
    vec3 r=vec3(textureLod(uNoise,(id+.5)/512.,0.).b,textureLod(uNoise,(id+vec2(37.5,11.5))/512.,0.).b,textureLod(uNoise,(id+vec2(5.5,71.5))/512.,0.).b);
    vec2 f=fract(g)-.5-(r.xy-.5)*.5;f.y*=.8;float R=step(.66,r.x)*(.12+.2*r.z)*smoothstep(0.,.3,uWet-r.y*.4);
    uv-=f/s*smoothstep(R,R*.25,length(f))*step(.001,R)*.7;
   }
  }
  vec3 c=tex(uv);
  if(uFX.x>.5){
   float a=luma(tex(uv+px*vec2(-1.,-1.))),b=luma(tex(uv+px*vec2(1.,-1.)));
   float d=luma(tex(uv+px*vec2(-1.,1.))),e=luma(tex(uv+px));
   vec2 dir=vec2(d+e-a-b,a+d-b-e);
   if(length(dir)>.061){
    dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+.065),-5.,5.)*px*.32;
    c=mix(c,.5*(tex(uv-dir)+tex(uv+dir)),.58);
   }
  }
  if(uSoft>.01&&z>1.5){
   // A close portrait: whatever lies behind the catch falls out of focus. Points nearer than that are left out, so they keep a clean edge.
   float far=smoothstep(1.5,9.,z)*uSoft*uSize.y*.0105,sum=1.;vec3 all=c;
   for(int i=0;i<26;i++){float a=float(i)*2.39996+6.283*ign(gl_FragCoord.xy)*.5,r=sqrt((float(i)+.5)/26.);vec2 q=uv+px*vec2(cos(a),sin(a))*r*far;float zq=.038/(1.-textureLod(uDepth,q,0.).x*(1.-.038/6500.));float w=step(1.5,zq);vec3 s=textureLod(uFrame,q,0.).rgb;w*=1.+min(3.,dot(s,vec3(.3)))*.6;all+=s*w;sum+=w;}
   c=all/sum;
  }
  // The three effects of 02e-lens.js: shade in corners, shafts of sunlight, glow.
  if(uFX.y>.5&&z<150.){float a=textureLod(uNook,uv,0.).x;c*=mix(vec3(1.),vec3(a,a*.985+.015,a*.96+.04),.86);}
  if(uFX.z>.5){if(uRays>.01)c+=textureLod(uShaft,uv,0.).rgb*uRays*(.5+.5*uLight);c+=textureLod(uGlowMap,uv,0.).rgb*vec3(.028,.0285,.031);}
  if(uFX.w>.5)c=mix(c,tex(uv+(uv-.5)*.018*uMove),.32);
  if(uUnder>.5){
   if(uInk.w>.01){float d=distance(cameraPosition.xz,uInk.xy);c*=mix(1.,exp(-z*.9),uInk.w*smoothstep(uInk.z,uInk.z*.5,d));}
   float atten=1.-exp(-(uAbsorb*.42+.03)*z);
   vec2 plane=uv-vec2(.68,1.46);
   float drift=atan(plane.x,-plane.y);
   float ray=texture(uNoise,vec2(drift*.87+uTime*.014,uTime*.01)).r;
   float b2=texture(uNoise,vec2(drift*.24-uTime*.003,.38)).a;
   float facing=max(.06,uLook+(uv.y-.5)*.865);
   vec2 surf=vec2(uv.x-.5,1.)/facing;
   float wavelet=texture(uNoise,surf*.08+uTime*.011).a;
   float wisp=texture(uNoise,surf*.051-uTime*.009).a;
   float sunlit=smoothstep(.24,.67,ray*.64+.36*b2);
   float veil=smoothstep(.23,.72,facing)*exp(-uDeep*.083);
   float rim=pow(1.-abs(wavelet-wisp),7.);
   vec3 overhead=vec3(.16,.52,.49)*veil*(.66+wavelet*.36+rim*.68);
   vec3 streak=vec3(.26,.67,.59)*pow(uv.y,2.)*sunlit*(.23+ray*.24)*exp(-uDeep*.18);
   float light=(1.-uNight*.86)*(1.-uStorm*.45);
   float beam=texture(uNoise,vec2(uv.x*.4-uv.y*.17+uTime*.009,uv.y*.033)).a;
   c=mix(c*vec3(.68,1.13,1.12),(uTint*vec3(1.38,1.21,1.83)*(.36+uv.y*.77)+overhead)*light,atten)
    +beam*.047*vec3(.15,.7,.9)*uv.y+streak*light*atten;
  }
  // Ink on the lens, thickest toward the edges. It runs down and thins out.
  if(uBlot>.01){
   vec2 q=vUv*vec2(uSize.x/uSize.y,1.),e=vUv-.5;float run=(1.-uBlot)*.5,n=textureLod(uNoise,q*vec2(.31,.17)+vec2(.13,run*.2),0.).r*.6+textureLod(uNoise,q*vec2(.9,.37)+vec2(.57,run*.55),0.).r*.4;
   float k=smoothstep(.92-.36*uBlot,1.0-.36*uBlot,n+dot(e,e)*1.15);c=mix(c,vec3(.004,.0035,.006)+c*.05,k*smoothstep(0.,.12,uBlot));
  }
  vec2 v=uv-.5;
  // Something is near: colour drains away and the edges close in.
  c=mix(c,vec3(luma(c))*vec3(.8,.93,1.08),.42*uGloom)*(1.-.2*uGloom);
  c*=1.-(.45+.95*uGloom)*dot(v,v);
  // ACES filmic fit, then slight split toning.
  c=max(vec3(0.),c*.86);
  c=clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),.0,1.);
  c=mix(vec3(luma(c)),c,1.04)+vec3(.003,.008,.01)*(1.-c);
  c+=.002*(texture(uNoise,gl_FragCoord.xy/512.).b-.5);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
 }`
 }),0,0,0,false);w.quad.frustumCulled=false;makeSpray();makeGeyser();makeSheets(w);
}
function resized(){
 const w=water,scale=min(2,devicePixelRatio)*prefs.scale*ease.res;
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
 renderer.setPixelRatio(scale);renderer.setSize(innerWidth,innerHeight);
 const size=renderer.getDrawingBufferSize(w.uniforms.uSize.value);
 // Several samples to a pixel make thin things smooth: rails, rods, lines, branches.
 const fine=prefs.aa&&!w.plain?[0,0,4,4][prefs.preset]??4:0;if(w.raw.samples!==fine){w.raw.dispose();w.raw.samples=fine}
 w.raw.setSize(size.x,size.y);w.final.setSize(size.x,size.y);sizeLens();
 const q=[.28,.45,.7,1][prefs.reflections];
 w.refl.setSize(round(size.x*q),round(size.y*q));
 let N=[120,192,288,390][prefs.water];
 if(w.N!==N){
  let geo=new T.PlaneGeometry(2,2,N,N);geo.rotateX(-PI/2);
  let a=geo.attributes.position;
  const radial=x=>x*(18+70*x*x+3900*x**10);
  for(let i=0;i<a.count;i++)a.setXYZ(i,radial(a.getX(i)),0,radial(a.getZ(i)));
  w.surface.geometry.dispose();w.surface.geometry=geo;w.N=N;
 }
 let shadowSize=[512,1536,3072,4096][prefs.shadows];
 if(sun.shadow.mapSize.x!==shadowSize){sun.shadow.mapSize.setScalar(shadowSize);sun.shadow.normalBias=180/shadowSize;sun.shadow.map?.dispose();sun.shadow.map=null}
 w.uniforms.uFine.value=+(prefs.water>=1);
 w.uniforms.uFX.value.set(+prefs.aa,+prefs.ao,+prefs.bloom,+prefs.blur);
}
const clip=new T.Plane(),clip4=new T.Vector4(),q4=new T.Vector4();
function render(){
 const w=water,u=w.uniforms;
 renderer.info.reset();
 u.uDeepN.value=deepCount;u.uTint.value.set(regionData[region][1]);u.uAbsorb.value=regionData[region][2];u.uMove.value=abs(boat.speed)/36;
 const submerged=camera.position.y<-.04;
 u.uUnder.value=+submerged;u.uSoft.value=damp(u.uSoft.value,showcase&&!showcase.userData.big&&panel==='catch'?1:0,5,min(.05,1/max(30,stats.fps||60)));u.uLook.value=camera.getWorldDirection(vec()).y;u.uDeep.value=-camera.position.y;
 // While the boat lies still, shadows and reflections are redrawn in turn, each in every second picture.
 w.eye??={p:vec(),q:new T.Quaternion()};const moved=w.eye.p.distanceTo(camera.position)+w.eye.q.angleTo(camera.quaternion);w.eye.p.copy(camera.position);w.eye.q.copy(camera.quaternion);w.odd=!w.odd;const alternate=mode==='playing'&&!panel&&!curtain&&prefs.preset<3&&boat.v.length()<1.2&&moved<.02&&!photoRequested;
 renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=!alternate||w.odd;
 camera.updateMatrixWorld();
 renderSky();renderWake();
 renderLake(w,!submerged&&(!alternate||!w.odd));
 renderLens();renderer.setRenderTarget(null);renderer.render(w.post,camera)
}
// Journal pictures reuse these passes without advancing the sky, wake or frame cadence.
function renderLake(targets,mirror){
 const w=water,u=w.uniforms,m=w.mirror;
 renderer.setRenderTarget(targets.raw);renderer.render(scene,camera);
 if(mirror){
  const look=camera.getWorldDirection(vec());look.y*=-1;
  m.position.copy(camera.position);m.position.y*=-1;
  m.up.set(0,1,0).applyQuaternion(camera.quaternion);m.up.y*=-1;
  m.lookAt(look.add(m.position));m.updateMatrixWorld();
  m.projectionMatrix.copy(camera.projectionMatrix);
  // Overscan, so rippled lookups near the frame edge still land on rendered scenery.
  m.projectionMatrix.elements[0]/=1.3;m.projectionMatrix.elements[5]/=1.24;
  u.uMP.value.multiplyMatrices(m.projectionMatrix,m.matrixWorldInverse);
  // Oblique near plane excludes submerged geometry from the reflection.
  clip.setComponents(0,1,0,.025).applyMatrix4(m.matrixWorldInverse);
  clip4.set(...clip.normal.toArray(),clip.constant);
  const p=m.projectionMatrix.elements;
  q4.set(Math.sign(clip4.x)/p[0],Math.sign(clip4.y)/p[5],-1,(1+p[10])/p[14]);
  clip4.multiplyScalar(2/clip4.dot(q4));
  p[2]=clip4.x;p[6]=clip4.y;p[10]=clip4.z+1;p[14]=clip4.w;
  const visible=camera.visible;camera.visible=false;const meadow=lawnMesh?.visible;if(meadow)lawnMesh.visible=false;const thread=rodKit.line.visible;rodKit.line.visible=false;
  try{renderer.setRenderTarget(targets.refl);renderer.render(scene,m)}
  finally{camera.visible=visible;rodKit.line.visible=thread;if(meadow)lawnMesh.visible=true}
 }
 renderer.setRenderTarget(targets.final);renderer.render(w.layer,camera)
}
