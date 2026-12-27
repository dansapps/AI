// What a lens and the eye do with light: contact shadows in corners and folds, a soft glow round everything bright, and shafts of sunlight between the clouds and
// trees. Each works on a smaller copy of the picture; the last pass in 02-water.js puts them together.
const GLOW=6;
function lensPass(uniforms,frag,add=false){
 const s=new T.Scene(),m=mesh(s,new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,blending:add?T.CustomBlending:T.NoBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendEquation:T.AddEquation,transparent:add,
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:frag}),0,0,0,false);m.frustumCulled=false;return {s,u:uniforms}
}
function makeLens(w){
 const half=()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false,generateMipmaps:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter}),L=w.lens={glow:Array.from({length:GLOW},half),nook:half(),nook2:half(),ray:half(),ray2:half(),warm:3,shaft:0};
 const u=w.uniforms;Object.assign(u,{uGlowMap:{value:L.glow[0].texture},uNook:{value:L.nook2.texture},uShaft:{value:L.ray.texture},uRays:{value:0},uTan:{value:new T.Vector2()},uUp:{value:new T.Vector4()},uSunAt:{value:new T.Vector3()}});
 const zAt='float zAt(vec2 q){return .038/(1.-textureLod(uDepth,q,0.).x*(1.-.038/6500.));}';
 // How much of the open surroundings each point sees, from sixteen places round it. Points under the water are left alone, the surface covers them.
 L.shade=lensPass({uDepth:u.uDepth,uSize:u.uSize,uTan:u.uTan,uUp:u.uUp,uUnder:u.uUnder},`varying vec2 vUv;uniform sampler2D uDepth;uniform vec2 uSize,uTan;uniform vec4 uUp;uniform float uUnder;${zAt}
  // Always exactly in the middle of a pixel, where the depth was measured. Half a pixel beside it a flat floor would look ribbed.
  vec3 at(vec2 q){q=(floor(q*uSize)+.5)/uSize;float z=zAt(q);return vec3((q*2.-1.)*uTan*z,-z);}
  void main(){
   // A little off the corner where four pixels meet, so that rounding always goes the same way.
   vec2 px=1./uSize,u=vUv-.3*px;vec3 p=at(u);float z=-p.z;gl_FragColor=vec4(1.,z,0.,1.);
   if(z>150.||uUnder<.5&&uUp.w+dot(p,uUp.xyz)<.0)return;
   vec3 a=at(u+vec2(px.x,0.))-p,b=p-at(u-vec2(px.x,0.)),c=at(u+vec2(0.,px.y))-p,e=p-at(u-vec2(0.,px.y));
   vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e));
   float R=.18+min(1.1,z*.09),wide=clamp(R/(z*uTan.y)*.5*uSize.y,5.,130.),R2=R*R,o=0.,low=.1+z*.0009;
   vec2 cell=mod(gl_FragCoord.xy,4.);float turn=(cell.x+cell.y*4.)*.392699+mod(cell.x*7.+cell.y*13.,16.)*.0245;
   for(int i=0;i<16;i++){
    float k=(float(i)+.5)/16.,g=turn+float(i)*2.39996;vec3 v=at(u+vec2(cos(g),sin(g))*(k*wide+1.5)*px)-p;float d=dot(v,v),f=max(0.,1.-d/R2);
    // Shallow angles do not count: they come from the flat pieces a round thing is made of.
    o+=f*max(0.,dot(v,n)*inversesqrt(d+1e-7)-low);
   }
   gl_FragColor.x=mix(clamp(1.-o*.0625*2.5,.12,1.),1.,smoothstep(80.,150.,z));
  }`);
 L.smooth=lensPass({uNook:{value:L.nook.texture},uPx:{value:new T.Vector2()}},`varying vec2 vUv;uniform sampler2D uNook;uniform vec2 uPx;
  void main(){vec2 m=textureLod(uNook,vUv,0.).xy;float s=0.,n=0.,far=m.y*.02+.02+2.5*(abs(dFdx(m.y))+abs(dFdy(m.y)));for(int i=0;i<16;i++){vec2 q=textureLod(uNook,vUv+(vec2(float(i&3),float(i>>2))-1.5)*uPx,0.).xy;float w=max(.001,1.-abs(q.y-m.y)/far);s+=q.x*w;n+=w;}gl_FragColor=vec4(s/n,m.y,0.,1.);}`);
 // The glow: the picture is halved again and again, then added up again from the smallest.
 L.down=lensPass({uFrom:{value:null},uPx:{value:new T.Vector2()},uFirst:{value:0}},`varying vec2 vUv;uniform sampler2D uFrom;uniform vec2 uPx;uniform float uFirst;
  vec3 g(float x,float y){return clamp(textureLod(uFrom,vUv+vec2(x,y)*uPx,0.).rgb,vec3(0.),vec3(40.));}
  vec3 mean(vec3 a,vec3 b,vec3 c,vec3 d){
   if(uFirst<.5)return (a+b+c+d)*.25;
   // Single glittering points must not flicker, so the brighter a sample is the less it counts.
   vec4 w=1./(1.+vec4(dot(a,vec3(.3)),dot(b,vec3(.3)),dot(c,vec3(.3)),dot(d,vec3(.3))));return (a*w.x+b*w.y+c*w.z+d*w.w)/dot(w,vec4(1.));
  }
  void main(){
   vec3 a=g(-2.,2.),b=g(0.,2.),c=g(2.,2.),d=g(-2.,0.),e=g(0.,0.),f=g(2.,0.),h=g(-2.,-2.),i=g(0.,-2.),j=g(2.,-2.),k=g(-1.,1.),l=g(1.,1.),m=g(-1.,-1.),n=g(1.,-1.);
   vec3 o=mean(k,l,m,n)*.5+(mean(a,b,d,e)+mean(b,c,e,f)+mean(d,e,h,i)+mean(e,f,i,j))*.125;
   if(uFirst>.5){float y=dot(o,vec3(.3,.59,.11));o*=.05+.95*smoothstep(.7,2.4,y);}
   gl_FragColor=vec4(max(o,vec3(0.)),1.);
  }`);
 L.rise=lensPass({uFrom:{value:null},uPx:{value:new T.Vector2()},uShare:{value:1}},`varying vec2 vUv;uniform sampler2D uFrom;uniform vec2 uPx;uniform float uShare;
  vec3 g(float x,float y){return textureLod(uFrom,vUv+vec2(x,y)*uPx,0.).rgb;}
  void main(){gl_FragColor=vec4((g(0.,0.)*4.+(g(-1.,0.)+g(1.,0.)+g(0.,-1.)+g(0.,1.))*2.+g(-1.,-1.)+g(1.,-1.)+g(-1.,1.)+g(1.,1.))*.0625*uShare,1.);}`,true);
 // Shafts of light: only the sky near the sun shines, and that light is drawn out away from the sun, twice.
 L.sky=lensPass({uFrame:u.uFrame,uDepth:u.uDepth,uSunAt:u.uSunAt,uSize:u.uSize},`varying vec2 vUv;uniform sampler2D uFrame,uDepth;uniform vec3 uSunAt;uniform vec2 uSize;
  void main(){vec3 s=vec3(0.);for(int i=0;i<4;i++){vec2 q=vUv+(vec2(float(i&1),float(i>>1))-.5)*4./uSize;s+=clamp(textureLod(uFrame,q,0.).rgb,vec3(0.),vec3(3.))*step(.99999,textureLod(uDepth,q,0.).x);}
   vec2 e=(vUv-uSunAt.xy)*vec2(uSize.x/uSize.y,1.);float near=exp(-dot(e,e)*5.);gl_FragColor=vec4(max(vec3(0.),s*.25-.35)*near,1.);}`);
 L.draw=lensPass({uFrom:{value:null},uSunAt:u.uSunAt,uReach:{value:1}},`varying vec2 vUv;uniform sampler2D uFrom;uniform vec3 uSunAt;uniform float uReach;
  void main(){vec2 v=(uSunAt.xy-vUv)*uReach;vec3 s=vec3(0.);for(int i=0;i<18;i++){float k=float(i)/18.;s+=textureLod(uFrom,vUv+v*k,0.).rgb*(1.-k*.55);}gl_FragColor=vec4(s/18.*1.35,1.);}`)
}
function sizeLens(){
 const w=water,L=w.lens,{x,y}=w.uniforms.uSize.value,h=k=>[max(1,round(x/k)),max(1,round(y/k))];
 L.glow.forEach((t,i)=>t.setSize(...h(2<<i)));for(const t of [L.nook,L.nook2])t.setSize(...h(2));for(const t of [L.ray,L.ray2])t.setSize(...h(4))
}
const _sunAt=new T.Vector4();
// After the water has been drawn, and before the last pass.
function renderLens(){
 const w=water,L=w.lens,u=w.uniforms,go=(p,to)=>{renderer.setRenderTarget(to);renderer.render(p.s,camera)},m=camera.matrixWorld.elements,warm=L.warm>0;if(warm)L.warm--;
 u.uTan.value.y=Math.tan(camera.fov*PI/360);u.uTan.value.x=u.uTan.value.y*camera.aspect;u.uUp.value.set(m[1],m[5],m[9],camera.position.y);
 if(prefs.ao||warm){go(L.shade,L.nook);L.smooth.u.uPx.value.set(1/L.nook.width,1/L.nook.height);go(L.smooth,L.nook2)}
 // Shafts need the sun in front, not too far outside the picture, and no thick weather.
 _sunAt.set(sunDir.x,sunDir.y,sunDir.z,0).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);const X=_sunAt.x/_sunAt.w*.5+.5,Y=_sunAt.y/_sunAt.w*.5+.5,off=max(0,-X,X-1,-Y,Y-1);
 const some=prefs.bloom&&u.uUnder.value<.5&&_sunAt.w>0?(1-smoothstep(off,.15,.7))*(1-night)*(1-smoothstep(storm,.35,.8))*(.45+.55*(1-smoothstep(sunDir.y,.15,.6)))*(1-haze*.5):0;u.uRays.value=some;
 if(some>.01||warm){u.uSunAt.value.set(X,Y,0);go(L.sky,L.ray);L.draw.u.uFrom.value=L.ray.texture;L.draw.u.uReach.value=.62;go(L.draw,L.ray2);L.draw.u.uFrom.value=L.ray2.texture;L.draw.u.uReach.value=.62/18*1.6;go(L.draw,L.ray)}
 if(prefs.bloom||warm){
  for(let i=0;i<GLOW;i++){const a=i?L.glow[i-1]:w.final,d=L.down.u;d.uFrom.value=a.texture;d.uPx.value.set(1/a.width,1/a.height);d.uFirst.value=+!i;go(L.down,L.glow[i])}
  const clear=renderer.autoClear;renderer.autoClear=false;for(let i=GLOW-1;i>0;i--){const a=L.glow[i],d=L.rise.u;d.uFrom.value=a.texture;d.uPx.value.set(1/a.width,1/a.height);d.uShare.value=.92;go(L.rise,L.glow[i-1])}renderer.autoClear=clear
 }
}
// ---- Two things here ask more of a graphics driver than the rest of the game: depth from a picture with several samples to a pixel, and the map of the sky. Both are
// looked at once, behind the loading card. If one of them does not work on this computer, the game does without it.
let gearProved=false;
function proveGear(){
 if(gearProved)return;const w=water,q=skies;if(!q.fresh)return;gearProved=true;const N=16,t=new T.WebGLRenderTarget(N,N,{depthBuffer:false}),out=new Uint8Array(N*N*4);
 const look=(tex,sum)=>{const p=lensPass({uFrom:{value:tex}},`varying vec2 vUv;uniform sampler2D uFrom;void main(){vec4 c=textureLod(uFrom,vUv,0.);${sum}}`);renderer.setRenderTarget(t);renderer.render(p.s,camera);renderer.readRenderTargetPixels(t,0,0,N,N,out);renderer.setRenderTarget(null);p.s.children[0].geometry.dispose();p.s.children[0].material.dispose()};
 try{
  // The depth has to differ from place to place: here is a boat, there the sky.
  if(w.raw.samples){look(w.raw.depthTexture,'float z=.038/(1.-c.x*(1.-.038/6500.));gl_FragColor=vec4(fract(z*.37),clamp(z*.01,0.,1.),step(.99999,c.x),1.);');let lo=255,hi=0;for(let i=0;i<out.length;i+=4){lo=min(lo,out[i+1]);hi=max(hi,out[i+1])}if(hi-lo<3){console.warn('Edge smoothing is off: this graphics card gives no depth with it');w.plain=true;resized()}}
  // The sky has to hold numbers between nothing and all.
  look(q.maps[q.now].texture,'bool good=c.a>=0.&&c.a<=1.&&c.r>=0.&&c.r<60.;gl_FragColor=vec4(good?1.:0.,c.a,0.,1.);');let good=0;for(let i=0;i<out.length;i+=4)if(out[i]>128)good++;if(good<N*N*.97){console.warn('Clouds are off: this graphics card does not work them out');q.off=true;q.maps.forEach(m=>m.dispose());shared.uSkyA.value=shared.uSkyB.value=q.blank}
 }catch(e){console.warn('The graphics card could not be checked',e)}t.dispose()
}
