// Jäger, a giant squid 68 m from the tip of its mantle to the ends of its feelers. Its own frame has x toward the arms, y along its back and z to its right.
// The body is modelled at a third of its size and drawn BIG times larger; the arms are in the real size from the start.
// The body sways as one piece. The arms are chains of points that are led by a pose and lag behind it the more, the nearer the tip, as they would in water.
// Skin, webs and suckers are laid over those chains every frame. Everything is in metres.
const BIG=3,SQUID={mantle:7.4,arm:8.2*BIG,feeler:14.5*BIG,seg:22,fseg:36,rim:20,fold:3,ffold:2},SUCK=8*56+2*36;
const squidGirth=[1.0,1.12,1.2,1.21,1.15,1.03,.84,.6,.33,.05],girthOf=t=>{const k=clamp(t,0,1)*9,i=min(8,floor(k));return max(.02,curveAt(squidGirth,i,k-i))};
const limbGirth=(t,feeler)=>2.25*(feeler?(t<.8?lerp(.2,.115,smoothstep(t,0,.5)):t<.9?lerp(.115,.27,smoothstep(t,.8,.88)):lerp(.27,.03,pow((t-.9)/.1,1.5))):.025+.315*pow(1-t,.92)+.05*exp(-t*14));
const squidMood={uRage:{value:0},uPulse:{value:0}};
let squidLeather;
function squidHide(){
 if(squidLeather)return squidLeather;
 const r=rng(7411),W=1024,layer=(n,fill)=>{const c=document.createElement('canvas');c.width=c.height=n;const x=c.getContext('2d');x.fillStyle=fill;x.fillRect(0,0,n,n);return [c,x]},[bump,b]=layer(W,'#7c7c7c'),[glow,g]=layer(512,'#000');g.scale(.5,.5);
 const tiled=(x,y,m,fn)=>{for(const u of [0,-W,W])for(const v of [0,-W,W])if(x+u>-m&&x+u<W+m&&y+v>-m&&y+v<W+m)fn(x+u,y+v)},spot=(c,x,y,q,k0,k1)=>tiled(x,y,q,(x,y)=>{const s=c.createRadialGradient(x,y,0,x,y,q);s.addColorStop(0,k0);s.addColorStop(1,k1);c.fillStyle=s;c.fillRect(x-q,y-q,q*2,q*2)});
 const map=mapTexture(W,W,c=>{
  c.fillStyle='#7a4034';c.fillRect(0,0,W,W);
  for(let i=0;i<170;i++)spot(c,r()*W,r()*W,40+r()*150,r()<.62?'rgba(34,12,14,.36)':'rgba(186,104,78,.2)','rgba(0,0,0,0)');
  // Thousands of colour cells, some drawn tight and dark, some wide open.
  for(let i=0;i<5200;i++){const x=r()*W,y=r()*W,q=1.2+4.6*r()**2;tiled(x,y,8,(x,y)=>{c.fillStyle=r()<.7?`rgba(${50+r()*36|0},${14+r()*8|0},18,${.3+.36*r()})`:`rgba(226,${136+r()*50|0},104,${.12+.22*r()})`;c.beginPath();c.ellipse(x,y,q,q*(.6+.4*r()),r()*3,0,TAU);c.fill()})}
  // Leather: fine folds that run round the body, and old welts.
  for(let i=0;i<620;i++){const x=r()*W,y=r()*W,l=20+r()*80,a=PI/2+(r()-.5)*.7;tiled(x,y,110,(x,y)=>{b.strokeStyle=r()<.5?'rgba(20,20,20,.5)':'rgba(230,230,230,.34)';b.lineWidth=1.4+r()*2.4;b.beginPath();b.moveTo(x,y);b.quadraticCurveTo(x+l*.5*cos(a)+8*(r()-.5),y+l*.5*sin(a)+8*(r()-.5),x+l*cos(a),y+l*sin(a));b.stroke()})}
  for(let i=0;i<900;i++)spot(b,r()*W,r()*W,3+r()*11,r()<.6?'rgba(255,255,255,.5)':'rgba(0,0,0,.45)','rgba(127,127,127,0)');
  for(let i=0;i<15;i++){const x=r()*W,y=r()*W,l=70+r()*190,a=r()*3;tiled(x,y,280,(x,y)=>{for(const [q,k,w]of [[c,'rgba(226,186,164,.5)',5],[c,'rgba(70,14,16,.5)',1.6],[b,'#f4f4f4',7],[b,'#1a1a1a',2]]){q.strokeStyle=k;q.lineWidth=w;q.lineCap='round';q.beginPath();q.moveTo(x,y);q.quadraticCurveTo(x+l*.5*cos(a)+14,y+l*.5*sin(a)-18,x+l*cos(a),y+l*sin(a));q.stroke()}})}
  // Embers under the skin.
  for(let i=0;i<120;i++){const x=r()*W,y=(floor(r()*5)+.5)*W/5+(r()-.5)*44,q=1.6+3.4*r()**2;tiled(x,y,q*4,(x,y)=>{const s=g.createRadialGradient(x,y,0,x,y,q*3.4);s.addColorStop(0,'#fff');s.addColorStop(.25,'#ffc27a');s.addColorStop(.5,'#a83a10');s.addColorStop(1,'rgba(40,6,0,0)');g.fillStyle=s;g.fillRect(x-q*3.4,y-q*3.4,q*6.8,q*6.8);c.fillStyle='rgba(255,208,150,.6)';c.beginPath();c.arc(x,y,q,0,TAU);c.fill()})}
 });
 const tex=c=>{const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t};return squidLeather={map,bump:tex(bump),glow:tex(glow)}
}
// Skin that flushes: slow bands of dark move over it, and rage opens every colour cell at once.
function moody(m,fs,end=''){
 decorate(m,'',fs,end,'uniform float uRage,uPulse;');const base=m.onBeforeCompile;m.onBeforeCompile=s=>{base(s);Object.assign(s.uniforms,squidMood)};m.customProgramCacheKey=()=>'squid'+fs.length+end.length;return m
}
// The eye: a dome with a painted iris, looked at along its own z.
function squidEye(p,x,y,z,side,q){
 const g=group(p,x,y,z);g.rotation.set(-.12,side>0?.16:PI-.16,0,'YXZ');
 const face=mapTexture(256,256,c=>{const r=rng(88),k=c.createRadialGradient(128,128,10,128,128,128);k.addColorStop(0,'#ffd27a');k.addColorStop(.42,'#f08a1e');k.addColorStop(.7,'#a8200c');k.addColorStop(.86,'#2a0606');k.addColorStop(1,'#070203');c.fillStyle=k;c.fillRect(0,0,256,256);
  for(let i=0;i<150;i++){const a=r()*TAU,q0=30+r()*18,q1=70+r()*34;c.strokeStyle=r()<.5?'rgba(255,226,150,.34)':'rgba(96,12,4,.42)';c.lineWidth=.8+r()*1.8;c.beginPath();c.moveTo(128+cos(a)*q0,128+sin(a)*q0);c.lineTo(128+cos(a+.05)*q1,128+sin(a+.05)*q1);c.stroke()}
  // A pupil like a wide W, as cuttlefish have.
  c.fillStyle='#030102';c.beginPath();c.moveTo(58,112);c.quadraticCurveTo(92,150,128,126);c.quadraticCurveTo(164,150,198,112);c.quadraticCurveTo(170,176,128,152);c.quadraticCurveTo(86,176,58,112);c.fill();c.fillStyle='rgba(255,250,236,.92)';c.beginPath();c.ellipse(98,86,15,9,-.5,0,TAU);c.fill()});
 const P=[],U=[],I=[],n=10,m=28;for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){const h=i/n*PI*.44,a=j/m*TAU,s=sin(h);P.push(cos(a)*s*q,sin(a)*s*q,cos(h)*q*.72-q*.2);U.push(.5+.5*cos(a)*s/sin(PI*.44),.5+.5*sin(a)*s/sin(PI*.44));if(i<n&&j<m){const k=i*(m+1)+j;I.push(k,k+m+1,k+1,k+1,k+m+1,k+m+2)}}
 const o=mesh(g,geometry(P,I,U),decorate(new T.MeshPhysicalMaterial({color:0xffffff,map:face,roughness:.06,clearcoat:1,clearcoatRoughness:.03,emissive:0xffffff,emissiveMap:face,emissiveIntensity:.42})));return {g,o,side}
}
function jaegerModel(){
 const M={root:group(null),limbs:[],eyes:[],plates:[]},skin=squidHide(),body=M.body=group(M.root),fixed=group(body);body.scale.setScalar(BIG);
 const wetSkin=(props={})=>new T.MeshPhysicalMaterial({color:0xffffff,map:skin.map,bumpMap:skin.bump,bumpScale:2.2,roughness:.4,metalness:.03,clearcoat:.9,clearcoatRoughness:.2,vertexColors:true,side:T.DoubleSide,emissiveMap:skin.glow,emissive:0xff8a3a,emissiveIntensity:1.3,...props});
 const flush=`{float band=sin(vP.x*.7+vP.y*1.1-vP.z*.6+uTime*1.5+5.*texture(uNoise,vP.xz*.021+uTime*.01).r);diffuseColor.rgb*=1.-.34*smoothstep(.2,1.,band)*(1.-abs(uRage));
   diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.55,.72,.62)+vec3(.03,0.,0.),max(0.,uRage)*(.6+.4*band));diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.5,2.6,2.6)+vec3(.05,.035,.035),max(0.,-uRage)*(.75+.25*band));}`,shine='totalEmissiveRadiance*=(.16+1.1*uNight)*(.35+1.5*pow(.5+.5*sin(vMapUv.x*2.6-uTime*2.1+uPulse),3.))*max(.1,1.+2.2*uRage);';
 const hide=M.hide=moody(wetSkin(),flush,''),addShine=m=>{const base=m.onBeforeCompile;m.onBeforeCompile=s=>{base(s);s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+shine)};return m};addShine(hide);
 const film=addShine(moody(wetSkin({roughness:.32,bumpScale:.8,emissiveIntensity:.7}),flush,' ')),horn=decorate(std(0x2a1712,.34,.05,{side:T.DoubleSide})),gum=decorate(std(0x4a0f14,.3,0,{side:T.DoubleSide})),bone=decorate(std(0xb9a68a,.6)),pale=decorate(new T.MeshPhysicalMaterial({color:0xd9a996,roughness:.36,clearcoat:.8,clearcoatRoughness:.2}));
 const live=(p,n,uv,colour,index,m,ball=20)=>{const g=new T.BufferGeometry();for(const k of ['position','normal'])g.setAttribute(k,new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(colour,3));g.setIndex(index);g.boundingSphere=new T.Sphere(vec(),ball);const o=mesh(p,g,m);o.frustumCulled=false;return o};
 const shade=(y,k=1)=>{const v=smoothstep(y,-1,.35);return [lerp(2.5,1,v)*k,lerp(4.7,1,v)*k,lerp(4.6,1,v)*k]};
 // Mantle: rings from the collar to the tip, dark above and pale below. The rim is turned in, so the opening has a lip.
 {const n=44,m=30,U=[],C=[],I=[];M.mn=n;M.mm=m;for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){const t=i/n,a=j/m*TAU;U.push(t*SQUID.mantle/1.35,j/m*4);C.push(...shade(cos(a),.72+.5*fb(t*7+2,cos(a)*1.6+5,3)));if(i<n&&j<m){const k=i*(m+1)+j;I.push(k,k+m+1,k+1,k+1,k+m+1,k+m+2)}}M.mantle=live(body,(n+1)*(m+1),U,C,I,hide,10)}
 // Fins, one with a crescent bitten out of it by jaws that are known round here.
 {const n=22,m=7,U=[],C=[],I=[];M.fn=n;M.fm=m;for(let s=0;s<2;s++)for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){const b=s*(n+1)*(m+1);U.push(i/n*1.5,j/m);C.push(...shade(.4,.95-.35*j/m));if(i<n&&j<m){const k=b+i*(m+1)+j;s?I.push(k,k+m+1,k+1,k+1,k+m+1,k+m+2):I.push(k,k+1,k+m+1,k+1,k+m+2,k+m+1)}}M.fins=live(body,2*(n+1)*(m+1),U,C,I,film,12)}
 // Head, from inside the collar to the crown of arms, with a brow over each eye, the funnel below and the beak in front.
 {const prof=[[-1.25,.62],[-.8,.8],[-.45,.86],[-.1,.93],[.2,.9],[.45,.78],[.62,.66]],n=26,m=30,P=[],U=[],C=[],I=[];for(let i=0;i<=n;i++){const k=i/n*6,q=min(5,floor(k)),x=lerp(prof[q][0],prof[q+1][0],k-q),R=curveAt(prof.map(v=>v[1]),q,k-q);for(let j=0;j<=m;j++){const a=j/m*TAU,sa=sin(a),ca=cos(a),bulge=.13*exp(-(((x-.02)/.34)**2))*pow(abs(sa),5),brow=.1*exp(-(((x-.05)/.36)**2)-(((abs(sa)-.78)/.16)**2))*(ca>0?1:0);const w=R+bulge+brow;P.push(x,ca*w*.94,sa*w);U.push(x/2.6+.3,j/m*2);C.push(...shade(ca,.8+.35*fb(x*3+4,ca*2+3,3)));if(i<n&&j<m){const k=i*(m+1)+j;I.push(k,k+m+1,k+1,k+1,k+m+1,k+m+2)}}}
  mesh(fixed,geometry(P,I,U,C),hide);for(const s of [-1,1]){M.eyes.push(squidEye(body,.03,.1,s*.86,s,.4));const lid=group(fixed,.03,.1,s*.9);lid.rotation.y=s>0?.16:PI-.16;const ring=mesh(lid,new T.TorusGeometry(.385,.075,12,36),hide);ring.geometry.setAttribute('color',new T.Float32BufferAttribute(Array(ring.geometry.attributes.position.count*3).fill(.7),3));ring.scale.set(1,.84,1);
   for(let i=0;i<4;i++){const a=.5+i*.42;limbTube(fixed,horn,[[.05+cos(a)*.42,.1+sin(a)*.38,s*.98],[.03+cos(a)*.52,.12+sin(a)*.54,s*1.06],[-.08+cos(a)*.5,.16+sin(a)*.72,s*1.02]],[.055,.04,.006],8,10)}}
  const fun=limbTube(fixed,pale,[[-.95,-.7,0],[-.4,-.98,0],[.2,-1.08,0],[.55,-1.02,0]],[.3,.26,.2,.17],18,18);fun.castShadow=true;const hole=mesh(fixed,new T.CircleGeometry(.13,20),gum,.585,-1.02,0);hole.rotation.y=PI/2;
  const lip=mesh(fixed,new T.TorusGeometry(.4,.13,12,34),gum,.6,0,0);lip.rotation.y=PI/2;for(let i=0;i<18;i++){const a=i/18*TAU,k=i%2?.2:.13;limbTube(fixed,bone,[[.66,cos(a)*.42,sin(a)*.42],[.76,cos(a)*.34,sin(a)*.34],[.72+k*.3,cos(a)*.2,sin(a)*.2]],[.032,.022,.003],7,8)}
  M.beak=[1,-1].map(s=>{const g=group(body,.55,0,0);const o=limbTube(g,horn,[[0,s*.1,0],[.24,s*.24,0],[.52,s*.2,0],[.74,s*.02,0],[.78,-s*.1,0]],[.2,.22,.16,.07,.008],16,20);o.scale.z=1.25;return g});batch(fixed)}
 // Horn plates along the back. They ride on the mantle as it bends.
 for(let i=0;i<8;i++){const o=group(body),h=.62-.045*abs(i-2.5);limbTube(o,horn,[[.12,-.1,0],[-.02,h*.4,0],[-.2,h*.78,0],[-.46,h,0]],[.15,.11,.06,.006],10,14).scale.z=.62;M.plates.push({o,t:.06+i*.105})}
 // The arms and feelers share one mesh, the webs between them another, and the suckers are copies of one cup.
 {const R=SQUID.rim,U=[],C=[],I=[];let base=0;for(let i=0;i<10;i++){const fl=i>7,rows=fl?SQUID.fseg*SQUID.ffold:SQUID.seg*SQUID.fold;M.limbs.push({base,rows,feeler:fl});for(let a=0;a<=rows;a++)for(let j=0;j<=R;j++){const t=a/rows,q=cos(j/R*TAU),k=.7+.45*fb(t*9+i*3,q+5,2);U.push(t*(fl?SQUID.feeler:SQUID.arm)/2.4,j/R+i*.13);C.push(...shade(q*1.1+.1,k));if(a<rows&&j<R){const n=base+a*(R+1)+j;I.push(n,n+1,n+R+1,n+1,n+R+2,n+R+1)}}base+=(rows+1)*(R+1)}M.arms=live(M.root,base,U,C,I,hide,26)}
 {const n=9,m=5,U=[],C=[],I=[];M.wn=n;M.wm=m;for(let w=0;w<8;w++)for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){const b=w*(n+1)*(m+1)+i*(m+1)+j;U.push(i/n*1.1,j/m+w);C.push(...shade(-.1,.8-.3*i/n));if(i<n&&j<m)I.push(b,b+1,b+m+1,b+1,b+m+2,b+m+1)}M.webs=live(M.root,8*(n+1)*(m+1),U,C,I,film,14)}
 {const cup=new T.LatheGeometry([[.7,0],[.94,.2],[1,.4],[.86,.5],[.66,.36],[.34,.18],[0,.12]].map(v=>new T.Vector2(...v)),16),tone=[.5,.62,1.15,1.25,.7,.32,.16],C=[],A=cup.attributes.position;for(let i=0;i<A.count;i++){const k=tone[i%7];C.push(k,k*(i%7>3?.72:.94),k*(i%7>3?.66:.88))}cup.setAttribute('color',new T.Float32BufferAttribute(C,3));const o=M.cups=new T.InstancedMesh(cup,decorate(new T.MeshPhysicalMaterial({color:0xc08a78,vertexColors:true,roughness:.42,clearcoat:.55,clearcoatRoughness:.3,side:T.DoubleSide})),SUCK);o.frustumCulled=false;o.castShadow=false;o.receiveShadow=true;M.root.add(o)}
 M.root.traverse(o=>{if(o.isMesh){o.geometry.keep=o.material.keep=true;for(const t of Object.values(o.material))if(t?.isTexture)t.keep=true}});M.cups.keep=true;return M
}
// ---- The living thing: where it is, how it lies, and the chain of points in each arm.
function squidState(){
 const J={at:vec(0,-40,0),v:vec(),q:new T.Quaternion(),aim:new T.Quaternion(),f:vec(1,0,0),u:vec(0,1,0),r:vec(0,0,1),bend:[0,0],spin:vec(),jet:0,beat:0,jaw:0,rage:0,gaze:null,last:vec(0,-40,0),limbs:[]};
 for(let i=0;i<10;i++){const fl=i>7,n=fl?SQUID.fseg:SQUID.seg,phi=fl?(i===8?-1:1)*PI*.5:(i+.5)*TAU/8,len=fl?SQUID.feeler:SQUID.arm*(i===0||i===7?1.12:1);J.limbs.push({phi,n,len,link:len/n,feeler:fl,pts:Array.from({length:n+1},()=>vec(0,-40,0)),raw:Array.from({length:n+1},()=>vec(0,-40,0)),goal:Array.from({length:n+1},()=>vec(0,-40,0)),vel:Array.from({length:n+1},()=>vec()),stiff:1,want:fl?7*BIG:len,root:false})}
 return J
}
const _sa=vec(),_sb=vec(),_sc=vec(),_sd2=vec(),_se=vec(),_sm=new T.Matrix4(),_sq=new T.Quaternion();
// Turn toward a front and a back direction. It has to gather speed for a turn and lose it again, and there is a limit to how fast something this heavy comes round.
// It does not turn like a stick either: swimming, the tip of the mantle leads into the bend and the rest follows; held in one place, the tip drags behind.
function squidTurn(J,front,up,rate,dt){
 _sa.copy(front).normalize();_sb.copy(up).addScaledVector(_sa,-up.dot(_sa));if(_sb.lengthSq()<1e-4)_sb.set(0,1,0).addScaledVector(_sa,-_sa.y);_sb.normalize();_sc.crossVectors(_sa,_sb);J.aim.setFromRotationMatrix(_sm.makeBasis(_sa,_sb,_sc));
 if(rate>99){J.q.copy(J.aim);J.spin.set(0,0,0)}
 else if(dt>0){
  _sq.copy(J.q).invert().premultiply(J.aim);if(_sq.w<0)_sq.set(-_sq.x,-_sq.y,-_sq.z,-_sq.w);const a=2*atan2(hypot(_sq.x,_sq.y,_sq.z),_sq.w),n=hypot(_sq.x,_sq.y,_sq.z)||1,w=min(rate*.42,a*rate*.62);
  _sa.set(_sq.x/n*w,_sq.y/n*w,_sq.z/n*w);J.spin.lerp(_sa,1-exp(-dt*rate*2.2));const l=J.spin.length();if(l>1e-5)J.q.premultiply(_sq.setFromAxisAngle(_sb.copy(J.spin).divideScalar(l),l*dt)).normalize()
 }
 J.f.set(1,0,0).applyQuaternion(J.q);J.u.set(0,1,0).applyQuaternion(J.q);J.r.set(0,0,1).applyQuaternion(J.q);
 {const lead=smoothstep(-J.v.dot(J.f),1.2,4),k=lerp(-.17,.2,lead),wy=J.spin.dot(J.u),wz=J.spin.dot(J.r);J.bend[0]=damp(J.bend[0],clamp(-wz*k,-.15,.15),1.7,dt);J.bend[1]=damp(J.bend[1],clamp(wy*k,-.15,.15),1.7,dt)}
}
const crownAt=(J,L,out)=>out.copy(J.at).addScaledVector(J.f,BIG*(L.feeler?.5:.56)).addScaledVector(J.u,BIG*cos(L.phi)*(L.feeler?.3:.52)).addScaledVector(J.r,BIG*sin(L.phi)*(L.feeler?.42:.56));
// The mantle is an arc: bend holds how much it turns with every metre, up or down and to the side, and a slow wave runs back along it as it swims. For a point s
// metres behind the collar this gives the middle (c) and which way is up (y) and aside (z) there, all in the frame of the model.
const spine={c:vec(),y:vec(),z:vec()};
function spineOf(J,s,o=spine){
 const a=s>0?s:0,wy=(J.wag||0)*.0105*sin(now*1.1-a*.5),wz=(J.wag||0)*.0085*sin(now*.73-a*.42+1),by=J.bend[0]+wy*2,bz=J.bend[1]+wz*2,b=hypot(by,bz)+1e-6,p=b*a,dy=by/b,dz=bz/b,sp=sin(p),cp=cos(p),side=(1-cp)/b;
 o.c.set(-.62-(s>0?sp/b:s),side*dy,side*dz);o.y.set(dy*sp,cp+dz*dz*(1-cp),-dy*dz*(1-cp));o.z.set(dz*sp,-dy*dz*(1-cp),cp+dy*dy*(1-cp));return o
}
// A place on its axis: s metres of the model behind the collar, along the bend of the mantle. Negative is toward the arms.
const spineAt=(J,s,out)=>{const c=spineOf(J,s).c;return out.copy(J.at).addScaledVector(J.f,c.x*BIG).addScaledVector(J.u,c.y*BIG).addScaledVector(J.r,c.z*BIG)};
// A loose arm: flare is how far it stands off the axis, curl and tip bend it on, wave lets it swim, swirl winds it round.
function looseArm(J,L,{flare=.2,curl=0,tip=0,wave=.2,beat=1.4,swirl=0,limp=.3}={}){
 const G=L.goal,c=cos(L.phi),s=sin(L.phi),k=L.feeler?.6:1;let fall=0;crownAt(J,L,G[0]);
 for(let j=0;j<L.n;j++){
  const t=(j+.5)/L.n,a=flare*k+curl*k*t+tip*t*t+wave*sin(beat*now-t*4.6+L.phi*2.3)*(.15+t),b=swirl*t+wave*.7*sin(beat*.83*now-t*3.9+L.phi*3.1)*t,ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b),y=c*cb-s*sb,z=s*cb+c*sb;
  _sa.copy(J.f).multiplyScalar(ca).addScaledVector(J.u,sa*y).addScaledVector(J.r,sa*z);if(limp&&G[j].y>.1){fall=min(2.4,fall+limp*(.4+t)*15/L.n);_sa.y-=fall;_sa.normalize()}else fall*=.6;G[j+1].copy(G[j]).addScaledVector(_sa,L.link)
 }
}
// An arm laid along a line of points, starting at its root. Whatever is left over goes on curling at the end, and opens out again after so many turns. flat keeps that end level.
function laidArm(J,L,line,{curl=.5,round=null,turns=9,flat=false}={}){
 const G=L.goal;crownAt(J,L,G[0]);
 // Corners are cut twice, which leaves a smooth bend.
 for(let n=0;n<2;n++){const all=[G[0],...line],out=[];for(let i=0;i<all.length-1;i++){if(i)out.push(all[i].clone().lerp(all[i+1],.25));if(i<all.length-2)out.push(all[i].clone().lerp(all[i+1],.75))}out.push(all[all.length-1]);line=out}
 let i=0,a=G[0],b=line[0],d=a.distanceTo(b),at=0;const dir=_sd2.subVectors(b,a).normalize().clone(),axis=round||_se.crossVectors(dir,J.u).normalize().clone();
 for(let j=1;j<=L.n;j++){
  let need=L.link;while(b&&d-at<need){need-=d-at;a=b;b=line[++i];at=0;if(b){d=a.distanceTo(b);dir.subVectors(b,a).normalize()}}
  if(b){at+=need;G[j].copy(a).addScaledVector(dir,at)}else{if(flat){dir.y=0;dir.normalize();flat=false}dir.applyAxisAngle(axis,(turns-=abs(curl)/TAU)>0?curl:-curl*.35);G[j].copy(G[j-1]).addScaledVector(dir,L.link)}
 }
}
// The points follow the pose, the tips latest of all, and the arm keeps its length. Every point has momentum and a top speed, so that nothing snaps from
// one pose to the next. Most of the way they are carried along by the body and trail behind it without bunching up. Feelers stretch and shrink.
// clear, if given, keeps a point out of something solid: first the pose itself, then the arm on its way there.
function followArms(J,dt,{carry=.8,clear=null,bed:floor=true}={}){
 const h=min(dt,.05);if(h<=0)return;_sb.subVectors(J.at,J.last);if(_sb.lengthSq()>900)_sb.set(0,0,0);_sb.multiplyScalar(carry);J.last.copy(J.at);
 for(const L of J.limbs){
  const P=L.raw,G=L.goal,V=L.vel;L.link=damp(L.link,L.want/L.n,L.want/L.n>L.link?9:2.4,h);P[0].copy(G[0]);if(P[1].distanceTo(G[1])>75)for(let j=1;j<=L.n;j++){P[j].copy(G[j]);V[j].set(0,0,0)}if(clear)for(let j=2;j<=L.n;j++)clear(G[j],limbGirth(j/L.n,L.feeler)*.9,9);
  for(let j=1;j<=L.n;j++){
   // A spring without overshoot toward the pose.
   const t=j/L.n,o=P[j].add(_sb),v=V[j],g=G[j],k=lerp(20,L.feeler?4.6:4.8,sqrt(t))*L.stiff,q=exp(-k*h),brisk=.6+.4*L.stiff,most=(L.feeler?28:17)*brisk,push=(L.feeler?420:260)*brisk*h;
   _sc.copy(o);_se.copy(v);for(const c of ['x','y','z']){const x=o[c]-g[c],m=(v[c]+k*x)*h;v[c]=(v[c]-k*m)*q;o[c]=g[c]+(x+m)*q}
   // No faster than an arm of that weight can be thrown.
   const hard=v.distanceTo(_se);if(hard>push||v.lengthSq()>most*most){if(hard>push)v.sub(_se).multiplyScalar(push/hard).add(_se);v.clampLength(0,most);o.copy(_sc).addScaledVector(v,h)}
   _sa.subVectors(o,P[j-1]);if(_sa.lengthSq()<1e-8)_sa.set(0,-1,0);_sa.normalize();
   if(j>1){_sc.subVectors(P[j-1],P[j-2]).normalize();const k=_sa.dot(_sc);if(k<.86){_sa.addScaledVector(_sc,(.86-k)*1.7);if(_sa.lengthSq()<1e-4)_sa.copy(_sc);_sa.normalize()}}
   o.copy(P[j-1]).addScaledVector(_sa,L.link);if(floor){const bed=terrain(o.x,o.z)+.25;if(o.y<bed)o.y=bed}if(clear&&j>1)clear(o,limbGirth(t,L.feeler)*.9,h)
  }
  // What is seen follows that closely, but no point ever jumps: a tip that flips over takes a few pictures to get there.
  const S=L.pts,e=1-exp(-h*24),far=h*38;for(let j=0;j<=L.n;j++){_sc.subVectors(P[j],S[j]);const d=_sc.length();if(!j||d>13)S[j].copy(P[j]);else S[j].addScaledVector(_sc,min(e,far/max(d,1e-6)));if(clear&&j>1)clear(S[j],limbGirth(j/L.n,L.feeler)*.86,h)}
 }
}
// ---- Skin over bones.
const _fx=vec(),_fy=vec(),_fz=vec(),_fp=vec(),_ft=vec(),_fo=vec();
function skinJaeger(M,J){
 const time=now;M.body.position.copy(J.at);M.body.quaternion.copy(J.q);if(J===jaeger.body||jaeger.state==='away'){squidMood.uRage.value=J.rage;squidMood.uPulse.value=J.beat}const squeeze=1-.13*J.jet;
 // Mantle, squeezed a little with every jet.
 {const {mn:n,mm:m}=M,g=M.mantle.geometry,P=g.attributes.position.array,N=g.attributes.normal.array;let k=0;for(let i=0;i<=n;i++){
   const t=i/n,s=t*SQUID.mantle,e=.02,R=girthOf(t)*lerp(squeeze,1,t*t)*(i===0?.9:1),slope=(girthOf(min(1,t+e))-girthOf(max(0,t-e)))/(SQUID.mantle*2*e),{c,y:Y,z:Z}=spineOf(J,s),x=c.x+(i===0?-.16:0),bx=Y.y*Z.z-Y.z*Z.y,by=Y.z*Z.x-Y.x*Z.z,bz=Y.x*Z.y-Y.y*Z.x;
   for(let j=0;j<=m;j++){const a=j/m*TAU,ca=cos(a),sa=sin(a),keel=ca>0?.06*pow(ca,14)*sin(PI*min(1,t*1.1)):0;const h=ca*R*.93+keel,w=sa*R;P[k]=x+Y.x*h+Z.x*w;N[k++]=bx*slope+Y.x*ca+Z.x*sa;P[k]=c.y+Y.y*h+Z.y*w;N[k++]=by*slope+Y.y*ca+Z.y*sa;P[k]=c.z+Y.z*h+Z.z*w;N[k++]=bz*slope+Y.z*ca+Z.z*sa}}g.attributes.position.needsUpdate=g.attributes.normal.needsUpdate=true}
 // Fins: a slow wave runs along them, faster when it is in a hurry.
 {const {fn:n,fm:m}=M,g=M.fins.geometry,P=g.attributes.position.array;let k=0;for(const s of [-1,1])for(let i=0;i<=n;i++){
   const u=i/n,at=lerp(3.4,7.25,u),R=girthOf(at/SQUID.mantle);let span=2.7*pow(sin(PI*pow(u,.62)),.8)*(.55+.45*u)+.06;if(s<0)span-=1.25*sqrt(max(0,1-((u-.52)/.13)**2));
   for(let j=0;j<=m;j++){const v=j/m,y=R*.3*(1-v)+(.46+.26*J.jet)*v*v*sin(u*6.6-time*2-v*1.2+(s<0?.5:0)),z=s*(R*.9*(1-v*.02)+span*v);const {c,y:Y,z:Z}=spineOf(J,at-.9*v*span*.38*(u-.35));P[k++]=c.x+Y.x*y+Z.x*z;P[k++]=c.y+Y.y*y+Z.y*z;P[k++]=c.z+Y.z*y+Z.z*z}}g.attributes.position.needsUpdate=true;g.computeVertexNormals()}
 for(const {o,t}of M.plates){const s=t*SQUID.mantle;const {c,y:Y,z:Z}=spineOf(J,s);o.position.copy(c).addScaledVector(Y,girthOf(t)*.93*lerp(squeeze,1,t*t));o.quaternion.setFromRotationMatrix(_sm.makeBasis(_sa.crossVectors(Y,Z),Y,Z))}
 // Eyes follow whatever it is watching, as far as an eye can turn.
 for(const e of M.eyes){let a=0,b=0;if(J.gaze){_sa.copy(J.gaze).sub(J.at).applyQuaternion(_sq.copy(J.q).invert());const side=e.side;a=clamp(atan2(_sa.x,_sa.z*side)*side,-.5,.5);b=clamp(-atan2(_sa.y,hypot(_sa.x,_sa.z)),-.4,.4)}e.o.rotation.set(damp(e.o.rotation.x,b,5,.016),damp(e.o.rotation.y,a,5,.016),0)}
 M.beak[0].rotation.z=.08+.62*J.jaw;M.beak[1].rotation.z=-.08-.62*J.jaw;
 // Arms. y of each ring points away from the suckers.
 const R=SQUID.rim,g=M.arms.geometry,P=g.attributes.position.array,N=g.attributes.normal.array,edge=M.edge??=J.limbs.map(()=>Array.from({length:M.wn+1},()=>({p:vec(),o:vec(),z:vec(),r:0})));let cup=0;
 J.limbs.forEach((L,li)=>{
  const A=M.limbs[li],pts=L.pts,rows=A.rows;let k=A.base*3;_fy.copy(J.u).multiplyScalar(cos(L.phi)).addScaledVector(J.r,sin(L.phi));
  let nextCup=L.feeler?.8:.07;const cups=L.feeler?18:28,stepCup=t=>L.feeler?.0102:.018+.026*(1-t);let made=0;
  for(let a=0;a<=rows;a++){
   const t=a/rows,q=t*L.n,i=min(L.n-1,floor(q)),w=q-i,p0=pts[max(0,i-1)],p1=pts[i],p2=pts[i+1],p3=pts[min(L.n,i+2)],w2=w*w,w3=w2*w;
   for(const c of ['x','y','z']){_fp[c]=.5*(2*p1[c]+(p2[c]-p0[c])*w+(2*p0[c]-5*p1[c]+4*p2[c]-p3[c])*w2+(3*p1[c]-p0[c]-3*p2[c]+p3[c])*w3);_ft[c]=.5*((p2[c]-p0[c])+2*(2*p0[c]-5*p1[c]+4*p2[c]-p3[c])*w+3*(3*p1[c]-p0[c]-3*p2[c]+p3[c])*w2)}
   _ft.normalize();_fy.addScaledVector(_ft,-_fy.dot(_ft)).normalize();_fz.crossVectors(_ft,_fy);const r=limbGirth(t,L.feeler),wide=L.feeler&&t>.8?1.25:1.06;
   for(let j=0;j<=R;j++){const b=j/R*TAU,cb=cos(b),sb=sin(b),y=cb*r*(cb<0?.72:1),z=sb*r*wide;P[k]=_fp.x+_fy.x*y+_fz.x*z;N[k++]=_fy.x*cb+_fz.x*sb;P[k]=_fp.y+_fy.y*y+_fz.y*z;N[k++]=_fy.y*cb+_fz.y*sb;P[k]=_fp.z+_fy.z*y+_fz.z*z;N[k++]=_fy.z*cb+_fz.z*sb}
   if(!L.feeler&&t<=.36){const e=edge[li],n=min(M.wn,round(t/.34*M.wn));e[n].p.copy(_fp);e[n].z.copy(_fz);e[n].o.copy(_fy);e[n].r=r;e[n].set=true}
   // Two rows of suckers, smaller toward the tip.
   while(made<cups&&t>=nextCup){for(const s of [-1,1]){const q=r*(L.feeler?.4:.33)*(made%2?1:.84);_fo.copy(_fp).addScaledVector(_fy,-r*.6).addScaledVector(_fz,s*r*(made%2?.42:.47));_sa.copy(_fz);_sb.copy(_fy).negate();_sc.crossVectors(_sa,_sb);_sm.makeBasis(_sa.multiplyScalar(q),_sb.multiplyScalar(q),_sc.multiplyScalar(q)).setPosition(_fo);M.cups.setMatrixAt(cup++,_sm)}made++;nextCup+=stepCup(t)}
  }
  while(made<cups){for(const s of [-1,1]){_sm.makeScale(0,0,0);M.cups.setMatrixAt(cup++,_sm)}made++}
 });
 g.attributes.position.needsUpdate=g.attributes.normal.needsUpdate=true;M.cups.count=cup;M.cups.instanceMatrix.needsUpdate=true;
 // Webs hang between neighbours like the cloth of an umbrella.
 {const {wn:n,wm:m}=M,h=M.webs.geometry,Q=h.attributes.position.array;let k=0;for(let w=0;w<8;w++){const A=edge[w],B=edge[(w+1)%8];for(let i=0;i<=n;i++){const a=A[i],b=B[i],t=i/n;for(let j=0;j<=m;j++){const v=j/m,sag=sin(PI*v),x0=lerp(a.p.x,b.p.x,v),y0=lerp(a.p.y,b.p.y,v),z0=lerp(a.p.z,b.p.z,v),cut=t*(1-.62*sag*t);
   // The free edge is drawn back in a curve toward the head.
   const e=cut*n,i0=min(n-1,floor(e)),f=e-i0,ax=lerp(A[i0].p.x,A[i0+1].p.x,f),ay=lerp(A[i0].p.y,A[i0+1].p.y,f),az=lerp(A[i0].p.z,A[i0+1].p.z,f),bx=lerp(B[i0].p.x,B[i0+1].p.x,f),by=lerp(B[i0].p.y,B[i0+1].p.y,f),bz=lerp(B[i0].p.z,B[i0+1].p.z,f),d=hypot(ax-bx,ay-by,az-bz)*.1*sag;
   Q[k++]=lerp(ax,bx,v)-J.f.x*d;Q[k++]=lerp(ay,by,v)-J.f.y*d;Q[k++]=lerp(az,bz,v)-J.f.z*d}}}h.attributes.position.needsUpdate=true;h.computeVertexNormals()}
}
// A still copy for the lodge and the tank, about a metre long.
let jaegerCopy;
function jaegerReplica(){
 if(!jaegerCopy){
  const M=jaegerModel(),J=squidState(),keep=now;J.at.set(0,0,0);squidTurn(J,vec(1,0,0),vec(0,1,0),1e3,1);J.bend=[.012,.02];J.jaw=.3;now=1.7;for(const L of J.limbs){looseArm(J,L,L.feeler?{flare:.3,curl:.2,tip:.5,wave:.24}:{flare:.42,curl:.5,tip:.9,wave:.3});L.pts.forEach((p,i)=>p.copy(L.goal[i]))}skinJaeger(M,J);now=keep;
  const p=group(null);M.root.scale.setScalar(.058/BIG);M.root.updateMatrixWorld(true);p.add(M.root);jaegerCopy=p
 }
 return jaegerCopy
}
