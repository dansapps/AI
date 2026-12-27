const glCommon=`
uniform float uTime,uNight,uWind,uRain,uHaze,uStorm,uAmp,uRegion,uSeason,uFlash;
uniform vec3 uSun,uLight,uFog,uEye,uStrike;
uniform vec4 uFalls;
uniform float uNear;
uniform sampler2D uNoise,uCanopy;
float sat(float x){return clamp(x,0.,1.);}
float cloud(vec2 p){
 vec2 q=vec2(uTime*.002,0.);
 return texture(uNoise,p+q).r*.54+texture(uNoise,p*3.2-q).r*.28+texture(uNoise,p*7.8).r*.12+texture(uNoise,p*19.+q).r*.06;
}
vec3 horizon(vec3 v){
 float toward=pow(max(0.,dot(v,uSun)),5.);
 return uFog+uLight*(toward*.33);
}
// Gradient beneath the clouds. The dome and distant haze share it, so far ridges dissolve into the sky behind them.
vec3 skyTone(vec3 v){
 float warm=1.-smoothstep(.08,.59,uSun.y);
 vec3 high=mix(vec3(.046,.205,.48),vec3(.018,.127,.268),warm);
 vec3 top=mix(mix(high,vec3(.104,.152,.205),uStorm),vec3(.0016,.004,.016),uNight);
 return mix(horizon(v),top,1.-exp(-max(v.y,0.)*5.6));
}
vec3 cloudShade(){
 float warm=1.-smoothstep(.08,.59,uSun.y);
 return mix(vec3(.26,.325,.41),vec3(.36,.235,.2),warm)*(.96-.8*uStorm)*(1.-.96*uNight);
}
vec3 haze(vec3 v){
 vec3 c=mix(skyTone(v),vec3(.2,.218,.236)*(1.-.62*smoothstep(.7,1.,uStorm))*(1.-.96*uNight),smoothstep(.25,.9,uStorm)*smoothstep(.0,.16,v.y));
 return mix(c,uFog,uHaze*.75);
}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;
function atmosphere(){
 makeSky();makeBolt();
 const dome=mesh(scene,new T.SphereGeometry(5000,48,32),new T.ShaderMaterial({
  uniforms:shared,side:T.BackSide,depthWrite:false,
  vertexShader:`varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w;}`,
  fragmentShader:glCommon+glClouds+`
  varying vec3 vD;
  void main(){
    vec3 d=normalize(vD);
    float y=max(d.y,.0),s=max(0.,dot(uSun,d)),l=length(d-uSun),warm=1.-smoothstep(.08,.59,uSun.y);
    vec3 c=skyTone(d);
    c+=uLight*(pow(s,12.)*.18+pow(s,52.)*.35);
    vec4 k=clouds(d);float solid=1.-k.a;
    // Ice clouds far above the others: thin, drawn out along the wind.
    vec2 p=d.xz/(max(y,0.)+.16);
    float veil=texture(uNoise,p*vec2(.055,.17)+vec2(uTime*.0004,.3)).r*.6+texture(uNoise,p*vec2(.19,.61)+texture(uNoise,p*.09).a*.09).r*.4;
    veil=smoothstep(.52,.95,veil)*smoothstep(.02,.3,d.y)*(1.-uStorm)*.62;
    c=mix(c,(uLight*mix(vec3(1.05,1.02,.98),vec3(1.35,.78,.52),warm)+uFog*.3)*(1.+pow(s,8.)*.6),veil);
    c+=uLight*(.003/(l*l+.001)+17.*(1.-smoothstep(.014,.016,l)))*mix(1.,k.a,.985);
    if(uNight>0.){
      vec2 uv=vec2(atan(d.z,d.x),asin(clamp(y,0.,1.)))*170.;
      float star=texture(uNoise,(floor(uv)+.5)/512.).b;
      c+=vec3(.76,.89,1.)*uNight*smoothstep(.984,1.,star)*(1.-smoothstep(.03,.32,length(fract(uv)-.5)))*smoothstep(.0,.19,y);
      vec3 moon=normalize(vec3(.42,.33+.17*cos(uTime*.001),-.85));
      float r=length(d-moon);
      c+=vec3(.56,.79,1.)*uNight*(1.-uStorm)*(.0013/(.004+r*r)+(1.-smoothstep(.018,.019,r))*1.7);
      if(uRegion==1.)c+=vec3(.013,.23,.19)*uNight*pow(texture(uNoise,vec2(d.x*.47+d.z*.16,y*.038)+uTime*.001).r,3.)*exp(-abs(y-.38-.12*sin(d.x*5.+uTime*.08))*6.);
    }
    // The clouds themselves. Their light and shade are stored apart from its colour, which changes with the hour.
    vec3 ray,dim;cloudLight(ray,dim);vec3 body=ray*k.r+dim*k.g;
    // A thunderstorm is dark overhead and paler toward the horizon.
    float heavy=smoothstep(.7,1.,uStorm);body*=1.-.42*heavy;body=mix(body,body*body*4.4,heavy*.7);
    // Lightning lights the cloud from within, most of all where it is.
    body+=vec3(.5,.62,.86)*k.g*uFlash*(.14+2.1*exp((dot(d,uStrike)-1.)*22.));
    c=c*k.a+mix(horizon(d)*solid,body,k.b/max(solid,.001));
    c=mix(c,uFog*(1.-.15*smoothstep(.5,.9,uHaze)*y),uHaze*(.75+.16*smoothstep(.5,.9,uHaze))*(1.-.75*uStorm*smoothstep(.02,.4,y)*(1.-smoothstep(.5,.9,uHaze))));
    gl_FragColor=vec4(c+uFlash*vec3(.73,.88,1.)*.05,1.);
  }`
 }),0,0,0,false);
 // Drawn after everything solid, so that no work goes into sky that is hidden.
 dome.frustumCulled=false;dome.renderOrder=100;
 // Low clouds of evaporating water. Each wisp is a separate wind-blown volume proxy.
 const g=new T.PlaneGeometry(1,1), a=[];
 for(let i=0;i<170;i++)a.push(rand()*1600-800,rand()*600,rand()*1600-800,rand());
 const geom=new T.InstancedBufferGeometry();geom.index=g.index;geom.attributes={...g.attributes,offset:new T.InstancedBufferAttribute(new Float32Array(a),4)};geom.instanceCount=a.length/4;
 const mist=mesh(scene,geom,new T.ShaderMaterial({uniforms:shared,depthWrite:false,transparent:true,side:T.DoubleSide,
 vertexShader:glCommon+`attribute vec4 offset;varying vec2 vUv,vPlain;varying float vA;
 void main(){vec2 p=mod(offset.xz-cameraPosition.xz+vec2(uTime*(.5+uWind),0.),1600.)-800.;
 vec4 v=viewMatrix*vec4(cameraPosition.x+p.x,offset.w*5.+2.,cameraPosition.z+p.y,1.);
 v.xy+=position.xy*vec2(250.+offset.w*200.,14.+offset.w*18.);
 vPlain=uv;vUv=uv+vec2(offset.y,0.);
 vA=smoothstep(50.,155.,length(p))*(1.-smoothstep(640.,800.,length(p)))*(.23+uHaze*.28)*(1.-smoothstep(.17,.59,uSun.y)*.85);
 gl_Position=projectionMatrix*v;}`,
 fragmentShader:glCommon+`varying vec2 vUv,vPlain;varying float vA;void main(){
 float a=pow(max(0.,1.-length(vPlain*2.-1.)),1.6)*vA*texture(uNoise,vUv*vec2(1.,.5)).r;
 gl_FragColor=vec4(uFog*1.28+uLight*.14,a);
 }`
 }),0,0,0,false);mist.frustumCulled=false;
}
function setWeather(id,instant=false){
 weather=id;game.weather=id;coming=null;
 if(instant){readBarometer(0,true);const f=forecasts[id];wind=f[1];storm=f[2];rain=id===8?0:f[3];snow=id===8?f[3]:0;haze=f[4]}
}
let weatherTimer=218,thunderTimer=4,coming=null;
function climate(dt,advance){
 const f=forecasts[weather];
 wind=damp(wind,f[1],.23,dt);storm=damp(storm,f[2],.26,dt);haze=damp(haze,f[4],.19,dt);
 rain=damp(rain,weather===8?0:f[3],.33,dt);snow=damp(snow,weather===8?f[3]:0,.34,dt);
 if(advance){
  game.hour+=dt*prefs.rate/125;
  if(game.hour>=24){game.hour-=24;game.day++;if(game.day%5===0)game.season=(game.season+1)%4}
  readBarometer(dt);
  // What comes next is settled a while before it arrives, so that the barometer can move first.
  if(game.autoWeather&&(weatherTimer-=dt)<85&&coming===null)coming=random()<.46?regionData[region][5]:floor(random()*(region===1||game.season===3?9:8));
  if(game.autoWeather&&weatherTimer<0){
   weatherTimer=140+random()*250;setWeather(coming);
   notify('Forecast  ·  '+forecasts[weather][0]);
  }
 }
 lightning*=exp(-dt*12);tendBolt(dt);
 if(weather===5&&rain>.45&&(thunderTimer-=dt)<0){
  thunderTimer=5+random()*12;throwBolt()
 }
 const a=(game.hour-6)/24*TAU+.044, sy=sin(a), dusk=1-smoothstep(abs(sy),.08,.57);
 night=1-smoothstep(sy,-.18,.095);
 sunDir.set(cos(a)*.225,sy,-cos(a)*.904-.16*sy).normalize();
 const dayLight=(1-night)*(1-storm*.84)*(1-haze*.66);
 lightColor.setRGB(1,1-dusk*.537,1-dusk*.844).multiplyScalar(dayLight);
 ambient=(1-.93*night)*(1-.62*storm);
 skyBase.setRGB(.44,.68,.87).lerp(col(0xffbf83),dusk*.41).lerp(col(0x909da6),storm).lerp(col(0x263956),night).multiplyScalar(1-storm*.32);
 scene.fog.color.copy(skyBase).multiplyScalar(.81+lightning*.3);
 scene.fog.density=(.00034+haze**2*.006+rain*.00082+(region===2?.0008:0))*[1.37,1.11,1,.86][prefs.distance];
 skyLight.color.setRGB(.56,.735,1).lerp(col(0x8dbbff),night);
 skyLight.intensity=ambient*(1.92-.45*dusk)+lightning*1.5+.22+.3*night*(1-.4*storm);
 let dir=night>.88?vec(.42,.56,-.85).normalize():sunDir;
 sun.color.copy(night>.88?col(0x8bb5ff):lightColor);
 sun.intensity=night>.88?1.15*(1-.6*storm):4.2+1.25*dusk;
 let center=camera.position;
 sun.target.position.set(round(center.x),min(80,max(0,round(center.y)-2)),round(center.z));
 sun.position.copy(sun.target.position).addScaledVector(dir,110);
 sun.castShadow=!!prefs.shadows;
 Object.assign(shared.uTime,{value:now});
 shared.uStorm.value=storm;shared.uRain.value=rain;{const w=mode==='playing'?angling.windNow():windVector();shared.uWind.value=damp(shared.uWind.value,min(1.25,hypot(w.x,w.z)/12),2.2,max(dt,.001))}shared.uHaze.value=haze;
 shared.uNight.value=night;shared.uSeason.value=game.season;shared.uRegion.value=region;shared.uFlash.value=lightning;
 shared.uAmp.value=(.31+wind*1.83)*(region===4?2.55:region===2?.57:1);
}
// nrm edits the view-space normal; vhead and head add declarations to each stage.
function decorate(mat,vs='',fs='',code='',head='',{vhead='',nrm='',soft=false}={}){
 mat.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,shared);
  shader.vertexShader=glCommon+'varying vec3 vP;\n'+vhead+'\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+vs)
   .replace('#include <project_vertex>',`#include <project_vertex>
     vec4 vLocal=vec4(transformed,1.);
     #ifdef USE_INSTANCING
      vLocal=instanceMatrix*vLocal;
     #endif
     vP=(modelMatrix*vLocal).xyz;`);
  shader.fragmentShader=glCommon+glClouds+glSunny+'varying vec3 vP;\n'+head+'\n'+underClouds(shader.fragmentShader).replace('#include <color_fragment>','#include <color_fragment>\nfloat sunThere=sunny(vP);\n'+fs)
  .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n'+(soft?'normal=normalize(vNormal);':''))
  .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+nrm)
  .replace('#include <fog_fragment>',`
   float d=distance(vP,cameraPosition);
   vec3 ray=normalize(vP-cameraPosition);
   float fogD=d*fogDensity;
   float f=1.-exp(-fogD*(.64+fogD*.66)*(.19+.66*exp(-max(vP.y,0.)*.0062)));
   float cf=texture(uNoise,vP.xz*.00083+uTime*.0008).r;
   gl_FragColor.rgb*=.95+.08*cf;
   gl_FragColor.rgb=mix(gl_FragColor.rgb,haze(ray)*(.86+uFlash*.22),f*.97);
   `+code);
 };
 mat.customProgramCacheKey=()=>vs+fs+code+head+vhead+nrm+soft;return mat
}
