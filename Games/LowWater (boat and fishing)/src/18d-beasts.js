// Animals on the shore and in the water: deer, elk, alligators and dolphins.
// The deer is one skin grown round a skeleton, like the hands. x is forward, y up, z to the right. Metres.
const deerJoints={root:[-.12,.8,0],chest:[.1,.8,0],neck:[.4,.9,0],nape:[.6,1.12,0],head:[.77,1.3,0],tail:[-.58,.9,0]},legJoints=[[[.33,.72],[.3,.5],[.325,.28],[.315,.08],[.35,.0]],[[-.4,.78],[-.29,.54],[-.5,.35],[-.455,.08],[-.42,.0]]];
const beastNames=['root','chest','neck','nape','head','tail',...[0,1,2,3].flatMap(l=>[0,1,2].map(i=>'leg'+l+i))];
let deerKit=null;
function deerGeometry(antlers){
 const S=[-1,1],leg=(l,i)=>{const [x,y]=legJoints[l>>1][i],s=l&1?1:-1;return [x,y,s*(l>>1?[.075,.1,.092,.092,.095]:[.085,.1,.092,.092,.095])[i]]},J={...deerJoints};for(let l=0;l<4;l++)for(let i=0;i<3;i++)J['leg'+l+i]=leg(l,i);
 const part=[[roundCone([.34,.76,0],[.02,.75,0],.172,.176),.1],[roundCone([.02,.75,0],[-.36,.81,0],.176,.162),.1],[roundCone([.32,.9,0],[-.42,.92,0],.062,.062),.09],...S.map(s=>[roundCone([-.46,.83,s*.06],[-.36,.74,s*.075],.118,.125),.08]),...S.map(s=>[roundCone([.36,.8,s*.075],[.31,.66,s*.09],.1,.082),.08]),
  [roundCone([.4,.86,0],[.63,1.13,0],.115,.07),.09],[roundCone([.45,.8,0],[.66,1.09,0],.075,.046),.07],[roundCone([.63,1.13,0],[.76,1.285,0],.07,.062),.06],[roundCone([.76,1.3,0],[.86,1.275,0],.067,.055),.05],[roundCone([.84,1.268,0],[1.03,1.2,0],.05,.031),.05],[roundCone([.78,1.25,0],[.97,1.19,0],.042,.024),.04],[roundCone([-.57,.9,0],[-.66,.76,0],.03,.034),.04]];
 const limbs=[0,1,2,3].map(l=>{const r=l>>1?[.108,.062,.034,.022,.026]:[.07,.046,.03,.021,.026],p=[0,1,2,3,4].map(i=>leg(l,i));return [0,1,2,3].map(i=>roundCone(p[i],p[i+1],r[i],r[i+1]))});
 const field=(x,y,z)=>{let d=9;for(const [f,k]of part)d=d===9?f(x,y,z):blend(d,f(x,y,z),k);for(let l=0;l<4;l++){if((l&1?z:-z)<-.05)continue;let q=limbs[l][0](x,y,z);for(let i=1;i<4;i++)q=blend(q,limbs[l][i](x,y,z),.03);d=blend(d,q,.05)}return d};
 const {P,I}=grow(field,[-.74,-.04,-.24],[1.12,1.42,.24],.0165),n=P.length/3,N=[],C=[],SI=[],SW=[],e=.004,tone=col(0),mix=(a,b,t)=>tone.set(a).lerp(col(b),clamp(t,0,1)).clone();
 // Which bone a point follows: the nearest ones, more strongly the nearer they are.
 const line={root:[J.root,[-.45,.84,0]],chest:[[.0,.8,0],J.neck],neck:[J.neck,J.nape],nape:[J.nape,J.head],head:[J.head,[1.02,1.2,0]],tail:[J.tail,[-.66,.76,0]]};for(let l=0;l<4;l++){line['leg'+l+0]=[leg(l,0),leg(l,1)];line['leg'+l+1]=[leg(l,1),leg(l,2)];line['leg'+l+2]=[leg(l,2),leg(l,4)]}
 const bones=beastNames.map(k=>{const [a,b]=line[k],d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=d[0]*d[0]+d[1]*d[1]+d[2]*d[2];return {k,a,d,l,leg:k.startsWith('leg')?+k[3]:-1}});
 const thick={root:.15,chest:.16,neck:.09,nape:.065,head:.05,tail:.03};
 const skin=(x,y,z)=>{const w=bones.map(b=>{if(b.leg>=0&&((b.leg&1?z:-z)<-.02||y>.86))return 0;const t=clamp(((x-b.a[0])*b.d[0]+(y-b.a[1])*b.d[1]+(z-b.a[2])*b.d[2])/b.l,0,1),d=hypot(x-b.a[0]-b.d[0]*t,y-b.a[1]-b.d[1]*t,z-b.a[2]-b.d[2]*t),r=thick[b.k]??(b.k[4]==='0'?.075:.03);return 1/(max(.004,d-r*.8)+.012)**3}),top=[...w.keys()].sort((a,b)=>w[b]-w[a]).slice(0,4),all=top.reduce((s,k)=>s+w[k],0);for(const k of top){SI.push(k);SW.push(w[k]/all)}};
 const coat=(x,y,z,m)=>{
  // Warm brown above, pale below and inside the legs, a white throat and rump, a dark muzzle with a pale band.
  const back=smoothstep(m[1],-.35,.75);let c=mix(0x9a6f48,0x6b4a30,back);if(y<.36&&x<.6)c=mix(0x8d6a4a,0x5b4433,1-y/.36);const under=(1-smoothstep(m[1],-.85,-.35))*(x<.5&&y>.45&&y<.75?1:0),inner=y<.7&&x<.5?smoothstep(-m[2]*Math.sign(z||1),.45,.9)*.8:0;c.lerp(col(0xdccdb4),max(under,inner));
  if(x>.42&&x<.92&&y>.8)c.lerp(col(0xe6dcc8),(1-smoothstep(m[0]*-.5+m[1],-.75,-.45))*.9);if(x<-.5)c.lerp(col(0xf0e9da),smoothstep(-m[0]+(y<.86?.2:0),.75,1.05));
  if(x>.96&&y>1.1)c.lerp(col(0x1d1713),smoothstep(x,1.02,1.045));else if(x>.9&&y>1.1)c.lerp(col(0xd8cab0),smoothstep(x,.92,.97)*.75);if(y<.035)c.set(0x1c1815);const q=.88+.22*n2(x*24+7,y*24+z*17);return c.multiplyScalar(q)
 };
 for(let i=0;i<n;i++){let x=P[i*3],y=P[i*3+1],z=P[i*3+2];const m=unit3([field(x+e,y,z)-field(x-e,y,z),field(x,y+e,z)-field(x,y-e,z),field(x,y,z+e)-field(x,y,z-e)]),d=field(x,y,z);x-=m[0]*d;y-=m[1]*d;z-=m[2]*d;P[i*3]=x;P[i*3+1]=y;P[i*3+2]=z;N.push(...m);const c=coat(x,y,z,m);C.push(c.r,c.g,c.b);skin(x,y,z)}
 // Ears, eyes and antlers ride on the head.
 const H=beastNames.indexOf('head'),extra=(g,fn)=>{g.computeVertexNormals();const a=g.attributes.position,m=g.attributes.normal,base=P.length/3;for(let i=0;i<a.count;i++){P.push(a.getX(i),a.getY(i),a.getZ(i));N.push(m.getX(i),m.getY(i),m.getZ(i));const c=fn(i,a);C.push(c.r,c.g,c.b);SI.push(H,0,0,0);SW.push(1,0,0,0)}const q=g.index;for(let i=0;i<q.count;i++)I.push(q.getX(i)+base);g.dispose()};
 for(const s of S){
  {const p=[],q=[],W=6,L=8,root=[.735,1.345,s*.045],tip=[.665,1.475,s*.155];for(let i=0;i<=L;i++)for(let j=0;j<=W;j++){const t=i/L,a=(j/W-.5)*2,w=.034*sin(PI*min(1,t*.86+.14))**.8*(1-.15*t),cup=(1-a*a)*.018;p.push(lerp(root[0],tip[0],t)+a*w*.95-cup*.6,lerp(root[1],tip[1],t)+a*w*.15,lerp(root[2],tip[2],t)-s*a*w*.45+s*cup);if(i<L&&j<W){const k=i*(W+1)+j;q.push(k,k+1,k+W+1,k+1,k+W+2,k+W+1)}}const inner=col(0xcdb79c),outer=col(0x6f4e35);extra(geometry(p,q),i=>{const t=floor(i/(W+1))/L,a=abs((i%(W+1))/W-.5)*2;return outer.clone().lerp(inner,(1-a)*.65*(1-t))})}
  extra(new T.SphereGeometry(.0165,10,8).translate(.842,1.305,s*.05),()=>col(0x0b0807));
  if(antlers){
   const horn=col(0xb59d78),beam=(pts,rr)=>{const o=limbTube(null,0xffffff,pts,rr,7,16),g=o.geometry;extra(g,(i,a)=>horn.clone().multiplyScalar(.7+.5*clamp((a.getY(i)-1.35)/.5,0,1)))};
   beam([[.755,1.35,s*.032],[.69,1.45,s*.1],[.62,1.58,s*.2],[.68,1.72,s*.27],[.83,1.79,s*.24]],[.019,.017,.015,.011,.004]);
   for(const [a,b,c]of [[[.725,1.4,s*.065],[.78,1.45,s*.075],[.82,1.52,s*.07]],[[.635,1.55,s*.18],[.69,1.65,s*.18],[.72,1.75,s*.16]],[[.66,1.69,s*.262],[.66,1.8,s*.27],[.69,1.9,s*.26]]])beam([a,b,c],[.013,.01,.003])
  }
 }
 const g=new T.BufferGeometry();g.setIndex(I);for(const [k,a,w]of [['position',P,3],['normal',N,3],['color',C,3],['skinWeight',SW,4]])g.setAttribute(k,new T.Float32BufferAttribute(a,w));g.setAttribute('skinIndex',new T.Uint16BufferAttribute(SI,4));g.boundingSphere=new T.Sphere(vec(.1,.8,0),2.2);g.keep=true;g.userData.J=J;return g
}
function makeDeer(buck,kind){
 deerKit??={geo:[deerGeometry(false),deerGeometry(true)],mat:{}};const g=deerKit.geo[buck?1:0],tint={deer:0xffffff,elk:0xc9ab8c,mule:0xd9d2c8}[kind],m=deerKit.mat[kind]??=Object.assign(decorate(new T.MeshStandardMaterial({color:tint,vertexColors:true,roughness:.86,side:T.DoubleSide,bumpMap:noiseMap,bumpScale:.6}),'','','','',{}),{keep:true});
 m.bumpMap=null;const o=new T.SkinnedMesh(g,m),J=g.userData.J,B={},list=beastNames.map(k=>{const b=new T.Bone();B[k]=b;return b}),up={chest:'root',neck:'chest',nape:'neck',head:'nape',tail:'root'};
 beastNames.forEach(k=>{const from=k.startsWith('leg')?+k[4]?k.slice(0,4)+(k[4]-1):+k[3]<2?'chest':'root':up[k],p=J[k],q=from?J[from]:[0,0,0];B[k].position.set(p[0]-q[0],p[1]-q[1],p[2]-q[2]);(from?B[from]:o).add(B[k])});
 o.updateMatrixWorld(true);o.bind(new T.Skeleton(list));o.castShadow=o.receiveShadow=true;o.frustumCulled=false;o.scale.setScalar((kind==='elk'?1.42:1)*(buck?1.06:.96));o.visible=false;return {o,B}
}
let herd=null,herdWait=0;
function settleBeasts(){
 for(const d of herd?.list||[]){d.o.removeFromParent();d.o.skeleton.dispose()}herd=null;herdWait=0;swamp=pod=null;
 const kind=['deer','elk',null,'mule'][region];if(kind){herd={kind,list:[],state:'gone',t:0,at:vec(),from:vec()};for(let i=0;i<3;i++){const d={...makeDeer(i===0,kind),pos:vec(),yaw:0,v:0,neck:1,look:0,ph:rand()*TAU,t:rand()*6,mood:'graze',run:0,tail:0};world.add(d.o);herd.list.push(d)}placeHerd(true)}
 if(region===2)settleSwamp();if(region===4)settlePod()
}
const blockedAt=(x,z,r)=>{for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const k=floor(x/32)+i+(floor(z/32)+j)*4096;for(const t of treeIndex.get(k)||[])if(hypot(t[0]-x,t[2]-z)<r+.35)return true;for(const q of rockIndex.get(k)||[])if(hypot(q[0]-x,q[1]-z)<r+q[2]*.95)return true}return collision({x,z},r)};
// A quiet stretch of bank with room to stand, not too far off, and not appearing in plain view.
function placeHerd(first){
 const h=herd,o=player.pos;
 for(let i=0;i<60;i++){
  const a=random()*TAU,r=26+90*random(),q=shallows(o.x+cos(a)*r,o.z+sin(a)*r);if(!q)continue;const away=dist({x:q[0],z:q[1]},o);if(away<30||away>125||!first&&away<110&&abs(wrap(angle(o,{x:q[0],z:q[1]})-look))<.9)continue;
  // Which way is inland, and is it a gentle bank?
  let up=0,best=-9;for(let k=0;k<16;k++){const b=k*TAU/16,y=terrain(q[0]+sin(b)*5,q[1]-cos(b)*5);if(y>best){best=y;up=b}}if(best<.35||best>2.6||abs(q[0])<24&&q[1]>-8)continue;
  const spots=[];for(let k=0;k<26&&spots.length<3;k++){const s=(random()-.5)*9,n=1.1+random()*3.4,x=q[0]+sin(up)*n+cos(up)*s,z=q[1]-cos(up)*n+sin(up)*s,y=terrain(x,z);if(y<.03||y>1.6||blockedAt(x,z,.75)||spots.some(p=>hypot(p[0]-x,p[1]-z)<1.9))continue;spots.push([x,z])}if(spots.length<2)continue;
  h.at.set(q[0],0,q[1]);h.up=up;h.state='calm';h.t=0;h.list.forEach((d,k)=>{const p=spots[k];d.o.visible=!!p;d.here=!!p;if(!p)return;d.pos.set(p[0],terrain(...p),p[1]);d.yaw=up+(k?(random()-.5)*2.6:PI+(random()-.5)*.7);d.v=0;d.mood='graze';d.neck=1;d.t=2+random()*6;d.run=0;d.tail=0});return true
 }
 herdWait=6;return false
}
function mindHerd(dt){
 const h=herd,o=player.pos;h.t+=dt;if(h.state==='gone'){if((herdWait-=dt)<0)placeHerd(false);return}
 const gap=dist(h.at,o),boatGap=dist(boat.pos,h.at);
 if(h.state==='calm'){
  if(gap>190){h.state='gone';herdWait=2+random()*6;for(const d of h.list)d.o.visible=false;return}
  const loud=player.state!=='foot'&&boatGap<16+boat.len*.5+abs(boat.speed)*2.6&&(abs(boat.speed)>1||boatGap<15),close=player.state==='foot'&&gap<(held('ControlLeft')?12:player.v.length()>4?32:21);
  if(loud||close||startle&&dist(startle.at,h.at)<startle.r){h.state='alert';h.t=0;h.from.copy(startle&&!loud&&!close?startle.at:player.state==='foot'?o:boat.pos);h.hold=startle?.25:.5+random()*.8}
 }else if(h.state==='alert'){if(h.t>h.hold){h.state='flee';h.t=0;const a=angle(h.from,h.at);h.way=h.up+clamp(wrap(a-h.up),-1,1)*.6;if(gap<60&&audio&&!under)playTone(mixer.lake,1500,.16,.05,'noise',700,0,sin(angle(o,h.at)-look)*.6,.01)}}
 else if(h.state==='flee'&&(h.t>13||h.t>5&&h.list.every(d=>!d.here||dist(d.pos,o)>105))){h.state='gone';herdWait=35+random()*50;for(const d of h.list)d.o.visible=false}
}
function poseDeer(d,dt){
 const h=herd,B=d.B,u=d.pos;if(!d.here)return;d.t-=dt;let want=0,neck=1,face=0;const big=h.kind==='elk'?1.42:1;
 if(h.state==='calm'){
  if(d.t<0){const r=random();d.mood=r<.5?'graze':r<.8?'watch':'walk';d.t=d.mood==='graze'?4+random()*8:d.mood==='watch'?2+random()*4:2+random()*2.4;if(d.mood==='walk'){d.goal=null;for(let i=0;i<8;i++){const a=d.yaw+(random()-.5)*2.6,s=1.5+random()*2,x=u.x+sin(a)*s,z=u.z-cos(a)*s,y=terrain(x,z);if(y>.03&&y<1.8&&!blockedAt(x,z,.7)&&!h.list.some(q=>q!==d&&q.here&&hypot(q.pos.x-x,q.pos.z-z)<1.7)){d.goal=vec(x,0,z);break}}if(!d.goal)d.mood='graze'}}
  if(d.mood==='walk'){const s=dist(u,d.goal);want=s>.25?.75:0;d.yaw+=clamp(wrap(angle(u,d.goal)-d.yaw),-1.3*dt,1.3*dt);neck=.35;if(s<.25)d.t=min(d.t,0)}else if(d.mood==='watch'){neck=0;face=.7*sin(d.ph+now*.4)}
 }else if(h.state==='alert'){neck=0;face=clamp(wrap(angle(u,h.from)-d.yaw),-1.3,1.3)}
 else{const a=h.way+.25*sin(d.ph+h.t);let go=a;for(const off of [0,.45,-.45,.9,-.9])if(!blockedAt(u.x+sin(a+off)*2.6,u.z-cos(a+off)*2.6,.5)){go=a+off;break}d.yaw+=clamp(wrap(go-d.yaw),-3.4*dt,3.4*dt);want=9.2*big**.5;neck=.18}
 d.v=damp(d.v,want,want>2?2.6:5,dt);d.neck=damp(d.neck,neck,neck<d.neck?7:2.6,dt);d.look=damp(d.look,face,5,dt);d.tail=damp(d.tail,h.state==='flee'||h.state==='alert'?1:0,6,dt);u.x+=sin(d.yaw)*d.v*dt;u.z-=cos(d.yaw)*d.v*dt;
 // Walking is four beats; running is a bound, hind legs then fore legs, with the body rocking between them.
 const run=smoothstep(d.v,2,6),amp=smoothstep(d.v,.05,.7);d.ph+=dt*(d.v<2?d.v*TAU/(1.15*big):TAU*lerp(1.9,2.7,run)/big);const c=sin(d.ph),k=big,f=forward(d.yaw),y0=terrain(u.x+f.x*.38*k,u.z+f.z*.38*k),y1=terrain(u.x-f.x*.42*k,u.z-f.z*.42*k);
 u.y=damp(u.y,(y0+y1)/2,18,dt);d.lift=run*max(0,sin(d.ph+.5))*.34;d.o.position.set(u.x,u.y+d.lift*k,u.z);d.o.rotation.set(0,PI/2-d.yaw,atan2(y0-y1,.8*k)*.85+run*.17*sin(d.ph-.7),'YZX');
 const g=d.neck,breath=.012*sin(now*2.1+d.t);B.chest.rotation.z=-.13*g+breath;B.neck.rotation.z=-1.98*g+run*.12*c;B.nape.rotation.z=-.38*g+.05*sin(now*.9+d.ph)*(1-g);B.head.rotation.z=.72*g+.1*sin(now*3.1+d.ph)*g*(d.v<.1?1:0);B.neck.rotation.y=-d.look*.35;B.nape.rotation.y=-d.look*.35;B.head.rotation.y=-d.look*.4;B.tail.rotation.z=-1.9*d.tail+.12*sin(now*7+d.ph)*(sin(now*.7+d.ph)>.6?1:.1);
 for(let l=0;l<4;l++){
  const hind=l>>1,side=l&1,p=run>.5?d.ph+(hind?2.5:0)+side*.35:d.ph+[0,PI,PI*1.5,PI*.5][l],s=sin(p),lift=max(0,cos(p)),A=lerp(.36,.86,run)*amp,b=lerp(.55,1.25,run)*amp*lift,[u0,u1,u2]=[0,1,2].map(i=>B['leg'+l+i]);
  u0.rotation.z=A*s*(hind?.9:1)-(hind?0:.13*g*-1);if(hind){u1.rotation.z=-.62*b;u2.rotation.z=1.05*b}else{u1.rotation.z=.18*b;u2.rotation.z=-1.35*b;}
 }
}
// ---- Smooth swimmers, drawn from rings along the body. Rows run from tail to snout: x, height of the middle, half height, half width.
function swimmerGeometry(rows,paint,more){
 const P=[],C=[],I=[],N=44,M=16,n=rows.length-1,at=(k,c)=>{const i=min(n-1,floor(k)),q=k-i;return curveAt(rows.map(r=>r[c]),i,q)},add=(x,y,z,c)=>{const t=col(c);P.push(x,y,z);C.push(t.r,t.g,t.b);return P.length/3-1};
 for(let i=0;i<=N;i++){const t=lerp(i/N,.5-.5*cos(i/N*PI),.6),k=t*n,cap=min(1,min(t,1-t)/.03),e=sqrt(max(0,1-(1-cap)**2)),x=at(k,0),y=at(k,1),h=max(.002,at(k,2)*e),w=max(.002,at(k,3)*e);for(let j=0;j<=M;j++){const a=j/M*TAU,c=cos(a),s=sin(a);add(x,y+c*h,s*w,paint(t,c,s,x));if(i<N&&j<M){const q=i*(M+1)+j;I.push(q,q+1,q+M+1,q+1,q+M+2,q+M+1)}}}
 // A fin: an outline of points, thick at the root and sharp at the edge, both sides.
 const fin=(pts,thick,c)=>{const m=pts.length,mid=[0,1,2].map(k=>pts.reduce((s,p)=>s+p[k],0)/m),u=vec(pts[1][0]-pts[0][0],pts[1][1]-pts[0][1],pts[1][2]-pts[0][2]),v=vec(pts[m-1][0]-pts[0][0],pts[m-1][1]-pts[0][1],pts[m-1][2]-pts[0][2]),q=u.cross(v).normalize().multiplyScalar(thick);for(const s of [-1,1]){const o=add(mid[0]+q.x*s,mid[1]+q.y*s,mid[2]+q.z*s,c),b=P.length/3;for(const p of pts)add(...p,c);for(let i=0;i<m;i++)s>0?I.push(o,b+i,b+(i+1)%m):I.push(o,b+(i+1)%m,b+i)}};
 more?.({add,fin,P,C,I});const g=geometry(P,I,null,C);g.keep=true;return g
}
const swimmerHead='attribute vec4 iW;';
// iW: phase of the stroke, how strong it is, how far the body is arched, side to side (0) or up and down (1).
const swimmerBend=`{float q=smoothstep(.55,-1.4,position.x),b=iW.y*q*q*sin(iW.x+position.x*1.7);transformed.y+=b*iW.w-iW.z*(position.x-.1)*(position.x-.1);transformed.z+=b*(1.-iW.w);}`;
function swimmers(g,mat,most){const o=new T.InstancedMesh(g,mat,most);g.setAttribute('iW',new T.InstancedBufferAttribute(new Float32Array(most*4),4).setUsage(T.DynamicDrawUsage));o.instanceMatrix.setUsage(T.DynamicDrawUsage);o.frustumCulled=false;o.count=0;o.keep=mat.keep=true;o.receiveShadow=true;return o}
let swamp=null,pod=null,gatorMesh=null,dolphinMesh=null;
const setSwimmer=(o,i,u,yaw,pitch,roll,scale,phase,stroke,arch,upright)=>{const cp=cos(pitch),sp=sin(pitch),cb=cos(roll),sb=sin(roll);_bf.set(sin(yaw)*cp,sp,-cos(yaw)*cp);_br.set(cos(yaw),0,sin(yaw));_bu.crossVectors(_br,_bf);_bq.copy(_br).multiplyScalar(cb).addScaledVector(_bu,-sb);_bu.multiplyScalar(cb).addScaledVector(_br,sb);_bm.makeBasis(_bf,_bu,_bq).scale(_nv.setScalar(scale));_bm.setPosition(u.x,u.y,u.z);o.setMatrixAt(i,_bm);o.geometry.attributes.iW.array.set([phase,stroke,arch,upright],i*4)};
// Alligators lie in the water with only their eyes, nostrils and back showing, and sink when anyone comes near.
function settleSwamp(){
 gatorMesh??=swimmers(swimmerGeometry([[-1.78,0,.012,.01],[-1.4,0,.075,.04],[-1,0,.12,.085],[-.6,0,.15,.17],[-.2,0,.16,.25],[.2,0,.16,.27],[.55,0,.14,.215],[.76,.01,.125,.16],[.95,.03,.115,.17],[1.13,.025,.095,.15],[1.3,.005,.06,.112],[1.5,0,.046,.098],[1.64,0,.042,.09]],(t,c,s,x)=>{const k=.8+.4*n2(x*19+3,s*9+c*7);return col(c<-.45?0x8d8a66:0x2b3224).multiplyScalar(k).getHex()},({add,fin,I})=>{
  // Two ridges of scutes that join into one along the tail, raised eyes and nostrils, stubby legs.
  for(let i=0;i<30;i++){const x=.62-i*.077,one=x<-.9,h=x>-.6?.035:.055*(1-max(0,-x-1.2)/.75);for(const s of one?[0]:[-1,1]){const top=x>-.6?.155:lerp(.15,.03,clamp((-x-.6)/1.1,0,1)),z=s*lerp(.075,.02,clamp((.6-x)/1.5,0,1));fin([[x+.035,top-.02,z],[x-.012,top+h,z],[x-.045,top-.02,z]],.018,0x1f261b)}}
  for(const s of [-1,1]){for(const [x,y,z,r,c]of [[1.07,.12,.07,.042,0x2b3224],[1.09,.137,.088,.018,0xb79a35],[1.585,.045,.032,.024,0x232a1e]]){const g=new T.SphereGeometry(r,9,7),a=g.attributes.position,b=add(x,y,s*z,c)+1;for(let i=0;i<a.count;i++)add(x+a.getX(i),y+a.getY(i),s*z+a.getZ(i),c);const q=g.index;for(let i=0;i<q.count;i++)I.push(q.getX(i)+b);g.dispose()}for(const x of [.5,-.5])fin([[x+.07,-.05,s*.2],[x-.09,-.05,s*.2],[x-.16,-.13,s*.42],[x-.05,-.14,s*.5],[x+.08,-.13,s*.43]],.04,0x2b3224)}
 }),decorate(new T.MeshPhysicalMaterial({vertexColors:true,roughness:.55,clearcoat:.5,clearcoatRoughness:.3,side:T.DoubleSide}),swimmerBend,'','','',{vhead:swimmerHead}),6);
 world.add(gatorMesh);swamp=[];for(let i=0;i<4;i++){const g={pos:vec(),yaw:0,deep:0,ph:rand()*9,size:.8+rand()*.45,state:'gone',t:rand()*3};swamp.push(g);placeGator(g,true)}
}
function placeGator(g,first){const o=player.pos;for(let i=0;i<30;i++){const a=random()*TAU,r=(first?22:45)+random()*60,x=o.x+cos(a)*r,z=o.z+sin(a)*r,h=terrain(x,z);if(h>-.55||h<-3.5||collision({x,z},2)||swamp.some(q=>q!==g&&q.state!=='gone'&&dist(q.pos,{x,z})<14))continue;g.pos.set(x,0,z);g.yaw=random()*TAU;g.deep=first?0:1.4;g.state='float';g.t=0;return}g.state='gone';g.t=4+random()*4}
function mindGator(g,dt,i){
 g.t+=dt*(g.state==='gone'?-1:1);if(g.state==='gone'){if(g.t<0)placeGator(g,false);return false}
 const gap=min(dist(g.pos,player.pos),dist(g.pos,boat.pos)-boat.len*.4);if(gap>150){g.state='gone';g.t=1+random()*3;return false}
 if(g.state==='float'&&(gap<9+abs(boat.speed)*1.2||startle&&dist(startle.at,g.pos)<startle.r*.6)){g.state='sink';g.t=0;if(gap<30)patter(g.pos.x-sin(g.yaw)*1.4*g.size,g.pos.z+cos(g.yaw)*1.4*g.size,3)}
 g.deep=damp(g.deep,g.state==='sink'?1.7:0,g.state==='sink'?1.3:.6,dt);const v=g.state==='sink'?1.5:.16+.12*sin(g.t*.21+i),f=forward(g.yaw);if(terrain(g.pos.x+f.x*4,g.pos.z+f.z*4)>-.5||collision(vec(g.pos.x+f.x*3,0,g.pos.z+f.z*3),1))g.yaw+=dt*.9;else g.yaw+=.1*sin(g.t*.17+i*2)*dt;g.pos.addScaledVector(f,v*dt);g.ph+=dt*(1.1+2.4*v);
 g.pos.y=wave(g.pos.x,g.pos.z)-.095*g.size-g.deep;if(g.state==='sink'&&g.t>9){g.state='gone';g.t=3+random()*8;return false}
 if(g.state==='float'&&random()<dt*1.5&&gap<70)wake.push([g.pos.x+f.x*1.4,g.pos.z+f.z*1.4,now,f.x,f.z,.4,.05]);return true
}
// A pod of dolphins comes to run beside the boat, leaping, and goes on its way.
function settlePod(){
 dolphinMesh??=swimmers(swimmerGeometry([[-1.14,.02,.03,.022],[-.95,.02,.075,.042],[-.6,0,.155,.115],[-.2,-.01,.222,.195],[.2,-.01,.238,.215],[.55,0,.208,.19],[.8,.015,.165,.148],[.95,.03,.13,.115],[1.04,0,.068,.062],[1.11,-.02,.04,.044],[1.26,-.026,.02,.026]],(t,c,s,x)=>col(0x4a5865).lerp(col(0x95a3ad),smoothstep(-c+.25*sin(x*2.4+1),-.55,.1)).lerp(col(0xe6eaeb),smoothstep(-c,.35,.75)).getHex(),({add,fin,I})=>{
  fin([[.16,.21,0],[.02,.34,0],[-.13,.455,0],[-.235,.475,0],[-.2,.37,0],[-.2,.19,0]],.022,0x43505c);
  for(const s of [-1,1]){fin([[.56,-.1,s*.17],[.44,-.17,s*.34],[.3,-.23,s*.5],[.24,-.235,s*.5],[.29,-.18,s*.33],[.33,-.12,s*.18]],.016,0x4a5763);fin([[-1.06,.02,s*.01],[-1.14,.02,s*.16],[-1.27,.02,s*.34],[-1.33,.02,s*.38],[-1.27,.02,s*.2],[-1.22,.02,s*.015]],.012,0x43505c);const g=new T.SphereGeometry(.017,8,6),a=g.attributes.position,b=add(.9,.0,s*.12,0x0d1114)+1;for(let i=0;i<a.count;i++)add(.9+a.getX(i),.0+a.getY(i),s*.118+a.getZ(i),0x0d1114);const q=g.index;for(let i=0;i<q.count;i++)I.push(q.getX(i)+b);g.dispose()}
 }),decorate(new T.MeshPhysicalMaterial({vertexColors:true,roughness:.32,clearcoat:.8,clearcoatRoughness:.12,side:T.DoubleSide}),swimmerBend,'','','',{vhead:swimmerHead}),6);
 world.add(dolphinMesh);pod={on:false,wait:25+rand()*40,t:0,list:Array.from({length:5},(_,i)=>({i,pos:vec(),u:0,ph:rand()*TAU,leap:0,rest:1+rand()*4,side:i%2?1:-1,size:.86+rand()*.2,vy:0,air:false}))}
}
function mindPod(dt){
 const p=pod,o=boat.pos;if(!p.on){dolphinMesh.count=0;if((p.wait-=dt)>0||player.state==='foot'||depthAt(o)<5||lurking()||hooked()||race)return;p.on=true;p.t=0;p.way=abs(boat.speed)>2?boat.yaw:look+(random()<.5?1:-1)*(PI/2+.3);p.at=o.clone().addScaledVector(forward(p.way),-75);p.stay=26+random()*20;for(const d of p.list){d.rest=random()*3;d.air=false;d.pos.y=-1.4}cry('dolphin',p.at,1)}
 p.t+=dt;const moving=abs(boat.speed)>3,leave=p.t>p.stay;let speed=11;if(!leave){const f=forward(p.way),ahead=(p.at.x-o.x)*f.x+(p.at.z-o.z)*f.z;if(moving){p.way+=clamp(wrap(boat.yaw-p.way),-.7*dt,.7*dt);speed=clamp(abs(boat.speed)-ahead*.35,4,24)}else if(p.t<8&&ahead<-14)speed=11;else{p.way+=.42*dt*(p.list[0].side);speed=6.5}}
 const f=forward(p.way),r=right(p.way);if(terrain(p.at.x+f.x*22,p.at.z+f.z*22)>-2.5)p.way+=dt*1.4;p.at.addScaledVector(f,speed*dt);const wide=moving?boat.beam*.5+2.2:9;
 for(const d of p.list){
  // Each keeps its own place in the pod and comes up in a leap every few seconds.
  const side=d.side*(wide+1.5*(d.i>>1)+.6*sin(p.t*.6+d.i)),back=-1.6*d.i+1.5*sin(p.t*.4+d.i*2);d.pos.x=damp(d.pos.x,p.at.x+r.x*side+f.x*back,d.fresh?4:60,dt);d.pos.z=damp(d.pos.z,p.at.z+r.z*side+f.z*back,d.fresh?4:60,dt);d.fresh=true;const sea=wave(d.pos.x,d.pos.z);
  if(d.air){d.vy-=9.81*dt;d.pos.y+=d.vy*dt;if(d.vy<0&&d.pos.y<sea-.1){d.air=false;d.rest=1.6+random()*4.5;splash(vec(d.pos.x,0,d.pos.z),.9,false);if(dist(d.pos,player.pos)<45)sfx('slap',.7);for(let i=0;i<26;i++)drop(d.pos.x+(random()-.5)*.8,sea+.05,d.pos.z+(random()-.5)*.8,f.x*speed*.35+(random()-.5)*2.4,1.5+2.6*random(),f.z*speed*.35+(random()-.5)*2.4,.006+.012*random())}}
  else if((d.rest-=dt)<.45){d.vy=damp(d.vy,5.4,9,dt);d.pos.y+=d.vy*dt;if(d.pos.y>sea-.15){d.air=true;d.vy=random()<.35?6.2:4.3;splash(vec(d.pos.x,0,d.pos.z),.55,false);for(let i=0;i<14;i++)drop(d.pos.x,sea+.05,d.pos.z,f.x*speed*.5+(random()-.5)*1.5,1.6+2*random(),f.z*speed*.5+(random()-.5)*1.5,.005+.01*random());if(random()<.3)cry('dolphin',d.pos,.8)}}
  else{d.vy=damp(d.vy,(-.95-d.pos.y)*1.6,4,dt);d.pos.y+=d.vy*dt}
  d.pitch=damp(d.pitch||0,atan2(d.vy,max(4,speed)),d.air?12:6,dt);d.ph+=dt*(d.air?5:9);setSwimmer(dolphinMesh,d.i,d.pos,p.way,d.pitch,.12*d.side*sin(p.t+d.i),d.size,d.ph,d.air?.08:.17,d.air?.055:0,1)
 }
 dolphinMesh.count=5;dolphinMesh.instanceMatrix.needsUpdate=dolphinMesh.geometry.attributes.iW.needsUpdate=true;if(leave&&dist(p.at,player.pos)>130||p.t>p.stay+25){p.on=false;p.wait=70+random()*110;for(const d of p.list)d.fresh=false}
}
function tendBeasts(dt){
 if(dt<=0)return;
 if(herd){mindHerd(dt);if(herd.state!=='gone')for(const d of herd.list)poseDeer(d,dt)}
 if(swamp){let n=0;swamp.forEach((g,i)=>{if(mindGator(g,dt,i))setSwimmer(gatorMesh,n++,g.pos,g.yaw,.02*sin(g.ph*.3),.03*sin(g.ph*.23),g.size,-g.ph*1.4,g.state==='sink'?.3:.12,0,0)});gatorMesh.count=n;gatorMesh.instanceMatrix.needsUpdate=gatorMesh.geometry.attributes.iW.needsUpdate=true}
 if(pod)mindPod(dt)
}
