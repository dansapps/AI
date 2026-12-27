// A meadow of single blades round the viewer. The graphics card places them all by itself: every half metre of ground has its own tuft, whose place, height and
// colour follow from where it stands, on the same triangles the land is made of. Nothing has to be moved when the viewer does.
const LAWN={cell:.4,wide:.82,near:20,far:58,many:[0,9000,20000,30000]};let lawnMesh=null,lawnAt=vec(1e6);
const glMeadow=`
uniform highp sampler2D uGround;
// Height of the land, how steep it is, and whether nothing may grow there.
vec3 landAt(vec2 p){
 vec2 g=clamp((p-vec2(${gridX}.,${gridZ}.))/${step}.,vec2(0.),vec2(${gridN}.-.01));ivec2 i=ivec2(floor(g));vec2 f=g-vec2(i);
 float a=texelFetch(uGround,i,0).r,b=texelFetch(uGround,i+ivec2(1,0),0).r,c=texelFetch(uGround,i+ivec2(0,1),0).r,d=texelFetch(uGround,i+ivec2(1,1),0).r;
 float y=f.x+f.y<1.?a+(b-a)*f.x+(c-a)*f.y:d+(c-d)*(1.-f.x)+(b-d)*(1.-f.y);
 return vec3(y,(abs(b-a)+abs(c-a)+abs(d-c)+abs(d-b))*.125,step(2000.,max(max(a,b),max(c,d))));
}`;
// How green the ground is at a place. The land itself is coloured with the same rule.
const glLush=`float lushAt(vec2 p){float n=texture(uNoise,p*.0037+.13).r*.65+texture(uNoise,p*.021).r*.35;return smoothstep(uRegion==1.?.4:uRegion==3.?.56:.17,uRegion==1.?.62:uRegion==3.?.76:.46,n);}`;
function tuftGeometry(){
 const R=rng(97),P=[],M=[],N=[],U=[],B=[],I=[],blades=8;
 for(let b=0;b<blades;b++){
  const a=R()*TAU,r=sqrt(R())*.27,x=cos(a)*r,z=sin(a)*r,turn=R()*TAU,h=b===blades-1?1.25:.55+.45*R(),lean=(.16+.42*R())*h,wide=.5+.5*R(),tone=R(),base=P.length/3,cx=cos(turn),sz=sin(turn);
  // The last one is a stalk with a head: a flower, or seeds.
  (b<blades-1?[[0,1],[.36,.9],[.72,.56],[1,0]]:[[0,.5],[.83,.32],[.93,1.1],[1,0]]).forEach(([t,w],i)=>{for(const s of i<3?[-1,1]:[0]){P.push(x+cx*lean*t*t,h*t*(1-.1*t),z+sz*lean*t*t);M.push(cx*(.35+.5*t),1,sz*(.35+.5*t));N.push(-sz*s*w*wide,0,cx*s*w*wide);U.push(t,b/blades);B.push(tone)}});
  I.push(base,base+1,base+2,base+1,base+3,base+2,base+2,base+3,base+4,base+3,base+5,base+4,base+4,base+5,base+6)
 }
 const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(M,3));g.setAttribute('across',new T.Float32BufferAttribute(N,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setAttribute('shade',new T.Float32BufferAttribute(B,1));g.setIndex(I);
 // Close by the tufts stand thick, farther out wider ones stand farther apart. Shuffled, so that drawing fewer of them thins the whole meadow.
 const C=[],ring=(cell,a,b,k)=>{const n=Math.ceil(b/cell);for(let j=-n;j<=n;j++)for(let i=-n;i<=n;i++){const d=hypot(i,j)*cell;if(d>=a-1.5&&d<=b+.5)C.push([i,j,k])}};ring(LAWN.cell,0,LAWN.near,0);ring(LAWN.wide,LAWN.near-5,LAWN.far,1);
 for(let i=C.length-1;i>0;i--){const j=R()*(i+1)|0;[C[i],C[j]]=[C[j],C[i]]}g.setAttribute('place',new T.InstancedBufferAttribute(new Float32Array(C.flat()),3));LAWN.all=C.length;return g
}
function makeLawn(){
 const N=gridN+1,D=new Float32Array(bankGrid);
 const block=(x,z,r,test)=>{for(let j=max(0,floor((z-r-gridZ)/step));j<=min(gridN,Math.ceil((z+r-gridZ)/step));j++)for(let i=max(0,floor((x-r-gridX)/step));i<=min(gridN,Math.ceil((x+r-gridX)/step));i++)if(test(gridX+i*step,gridZ+j*step))D[i+j*N]=5000};
 for(const l of lodges)block(l.x,l.z,24,(x,z)=>within({x,z},l,l.house?3:1.5));block(0,16,30,(x,z)=>abs(x)<9&&z>-2&&z<36);
 shared.uGround.value?.dispose();const t=shared.uGround.value=new T.DataTexture(D,N,N,T.RedFormat,T.FloatType);t.minFilter=t.magFilter=T.NearestFilter;t.generateMipmaps=false;t.needsUpdate=true;
 lawnAt.set(1e6,0,0);lawnMesh=null;if(region===5)return;
 const m=decorate(new T.MeshLambertMaterial({color:0xffffff,side:T.DoubleSide}),`
  {float cell=place.z<.5?${LAWN.cell}:${LAWN.wide};vec2 id=floor(uEye.xz/cell)+place.xy,k=mod(id+place.z*711.,3571.);vec3 r=fract(vec3(k.xyx)*vec3(.1031,.1030,.0973));r+=dot(r,r.yxz+33.33);r=fract((r.xxy+r.yzz)*r.zyx);
  vec2 at=(id+r.xy)*cell;vec3 land=landAt(at);float away=distance(at,uEye.xz),lush=lushAt(at);
  float up=smoothstep(.42,1.5,land.x)*smoothstep(95.,60.,land.x)*smoothstep(.95,.5,land.y)*(place.z<.5?smoothstep(${LAWN.near}.,${LAWN.near-5}.,away):smoothstep(${LAWN.near-5}.,${LAWN.near}.,away)*smoothstep(uReach,uReach*.7,away))*(1.-land.z)*step(r.z,.06+1.1*lush)*(.45+.55*lush);
  if(uSeason==3.)up*=.35;up*=uRegion==2.?1.35:uRegion==1.?.55:uRegion==3.?.8:1.;
  float a=r.z*47.,c=cos(a),s=sin(a),t=uv.x,size=.75+.6*fract(r.z*31.7);
  // One tuft in twelve carries a flower on its tallest stalk.
  float last=step(.8,uv.y),bloom=last*step(fract(r.x*91.7+r.y*13.),uSeason<1.5?.13:.0)*lush;vBloom=bloom*smoothstep(.84,.9,t);vHue=fract(r.y*57.3);
  vec3 q=position*vec3(1.+place.z,.42*size*up,1.+place.z);q.xz=mat2(c,s,-s,c)*q.xz;vec3 o=across*(.0098+.0012*away)*(1.+bloom*1.9*step(.9,t));o.xz=mat2(c,s,-s,c)*o.xz;
  // Gusts run through it.
  float gust=texture(uNoise,at*.011-uTime*vec2(.03,.011)*(.6+uWind)).a;vec2 bend=vec2(.9,.32)*(.02+.2*uWind)*(gust*1.6-.3)+.012*vec2(sin(uTime*2.3+at.x*3.),cos(uTime*1.9+at.y*3.));
  q.xz+=bend*t*t*up*size;q.y-=dot(bend,bend)*t*t*.5*up;
  transformed=vec3(at.x,land.x-.04,at.y)+q+o;if(up<.06)transformed=vec3(0.,-9e3,0.);vLawn=vec4(t,shade,lush,r.z);
  // Blades that lean away from the sun are darker than the others.
  vec3 lie=normal;lie.xz=mat2(c,s,-s,c)*lie.xz;vNormal=normalize(normalMatrix*lie);}`,
  `{float t=vLawn.x;vec3 low=vec3(.014,.026,.007),tip=mix(vec3(.13,.21,.045),vec3(.34,.31,.11),vLawn.y*vLawn.y);
  if(uRegion==3.){low=vec3(.13,.085,.035);tip=vec3(.52,.42,.2);}if(uRegion==4.)tip=mix(tip,vec3(.3,.32,.17),.5);if(uRegion==2.)tip*=vec3(.95,1.05,.8);
  if(uSeason==2.)tip=mix(tip,vec3(.36,.22,.06),.65);if(uSeason==3.)tip=mix(tip,vec3(.62,.64,.62),.6);
  diffuseColor.rgb=mix(low,tip,t*(.55+.45*t))*(.72+.5*fract(vLawn.w*13.7));
  if(vBloom>.5)diffuseColor.rgb=vHue<.4?vec3(.85,.82,.74):vHue<.7?vec3(.8,.52,.05):vHue<.88?vec3(.34,.2,.62):vec3(.66,.12,.1);}`,'','varying vec4 vLawn;varying float vBloom,vHue;',{vhead:'attribute vec3 place;attribute vec3 across;attribute float shade;varying vec4 vLawn;varying float vBloom,vHue;uniform float uReach;'+glMeadow+glLush,soft:true});
 lawnMesh=mesh(world,tuftGeometry(),m,0,0,0,false);lawnMesh.frustumCulled=false;lawnMesh.visible=false
}
// Only where there is ground close enough to see it on.
function tendLawn(){
 if(!lawnMesh)return;const p=camera.position,v=prefs.vegetation,R=v?LAWN.far:0;
 if(dist(p,lawnAt)>3||lawnAt.v!==v){lawnAt.copy(p);lawnAt.v=v;let some=false;if(R&&p.y<70&&!under)for(let i=0;i<60&&!some;i++){const a=i*2.4,r=R*sqrt((i+.5)/60),h=terrain(p.x+sin(a)*r,p.z+cos(a)*r);some=h>.45&&h<95}lawnMesh.some=some;lawnMesh.geometry.instanceCount=min(LAWN.all,LAWN.many[v])}
 shared.uReach.value=R*(ease.far?.75:1);lawnMesh.visible=lawnMesh.some&&!under
}
