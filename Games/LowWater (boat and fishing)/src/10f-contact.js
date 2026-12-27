// The monster against the hull. Its skull and spine are a row of balls, and the hull is solid: nothing of it can get inside.
// Where they touch, the boat is pushed that same frame, with the speed the body is moving at that point.
const skull=[[-.1,.74],[.6,.9],[1.2,.84],[1.8,.64],[2.35,.5],[2.8,.38]],balls=Array.from({length:SPINE+skull.length},()=>({at:vec(),was:vec(),v:vec(),c:vec(),r:0,node:0}));
const _on=vec(),_wn=vec(),_inv=new T.Matrix4(),touching={n:0,x:0,z:0,below:false,speed:0};
// The hull seen as a solid in its own frame: outline, half-width along it, and the V of the bottom, deeper where a motor hangs.
function holdOf(b){
 const home=b.rings[0].home,ring=placeRing(makeRing(home.map(v=>v.clone()))),half=home.slice(0,home.length/2).map(v=>[v.z,v.x]),sy=b.deck/.45,legs=b.outboards.length,wide=z=>{let i=1;while(i<half.length-1&&half[i][0]<z)i++;const a=half[i-1],c=half[i];return max(.1,lerp(a[1],c[1],clamp((z-a[0])/(c[0]-a[0]||1),0,1)))};
 return {ring,wide,sy,
  low:(x,z)=>{const t=min(1,abs(x)/wide(z)),k=-z/b.len;let y=sy*(-.38+.36*t)+(b.id===3?0:sy*.95*max(0,(k-.43)/.07)**2);if(b.id===3)y=sy*-.38;if(legs&&z>.43*b.len&&abs(x)<(legs>1?1.05:.4)*sy)y=min(y,-.6*sy);return y},
  top:z=>edgeHeight(ring,outside(ring,{x:wide(z)+1,z})[1],wide(z),z)}
}
// How far a point in the boat's frame is from the hull. Negative is inside. _on is the way out.
function hullGap(b,c){
 const H=b.hold??=holdOf(b),[s,i]=outside(H.ring,c),n=H.ring.N[i],side=s+.16*H.wide(c.z)*(1-clamp((c.y+.1)/(.8*H.sy),0,1)),down=H.low(c.x,c.z)-c.y;
 if(side>0&&down>0){const l=hypot(side,down);_on.set(n.x*side/l,-down/l,n.z*side/l);return l}
 if(side>=down){_on.set(n.x,0,n.z);return side}_on.set(0,-1,0);return down
}
// Large boats give way less.
const giveOf=b=>clamp(1.06-.0085*b.len*b.beam,.58,1);
// Change the speed of one point of the hull, given in its own frame, by dv along the unit vector n (also in its frame).
function pushHull(b,x,z,n,dv){
 const flat=hypot(n.x,n.z);
 if(flat>.01){
  const c=cos(b.yaw),s=sin(b.yaw),wx=(n.x*c-n.z*s)/flat,wz=(n.x*s+n.z*c)/flat,ox=x*c-z*s,oz=x*s+z*c,lever=ox*wz-oz*wx,spin=12/(b.len*b.len+b.beam*b.beam),j=dv*flat/(1+lever*lever*spin);
  b.v.x+=j*wx;b.v.z+=j*wz;b.a+=j*lever*spin*.6
 }
 if(abs(n.y)>.01){const kx=(.34*b.beam)**2,kz=(.29*b.len)**2,j=dv*n.y/(1+x*x/kx+z*z/kz);b.vy=min(3.6,b.vy+j);b.vr=clamp(b.vr+j*x/kx,-3.4,3.4);b.vp=clamp(b.vp-j*z/kz,-2,2);b.toss=max(b.toss||0,.5)}
}
// How fast that point is moving along n already.
function hullSpeed(b,x,z,n){
 const c=cos(b.yaw),s=sin(b.yaw),wx=n.x*c-n.z*s,wz=n.x*s+n.z*c,ox=x*c-z*s,oz=x*s+z*c;
 return b.v.x*wx+b.v.z*wz+b.a*(ox*wz-oz*wx)+(b.vy+b.vr*x-b.vp*z)*n.y
}
// Once a frame, after the body has been laid out and before it is drawn. free leaves the head and neck out, for when they rear over the rail.
function touchHull(dt,free=0){
 const b=boat,m=beast,n=m.nodes,S=m.shape;touching.n=0;touching.below=false;touching.speed=0;
 let near=99;for(let i=0;i<SPINE;i+=2)near=min(near,dist(S[i],b.pos));
 const fresh=near<b.len*.6+5;if(!fresh){m.solid=false;m.flat.fill(0);m.side.fill(0);return}
 _inv.copy(b.root.matrixWorld).invert();
 for(let i=0;i<balls.length;i++){
  const q=balls[i],k=i-SPINE;q.was.copy(q.at);
  if(k<0){q.at.copy(S[i]);q.r=1.09*girthAt(i/(SPINE-1));q.node=i}else{q.at.copy(m.head).addScaledVector(_face,skull[k][0]);q.at.y+=.12;q.r=skull[k][1];q.node=0}
  if(m.solid&&dt>0)q.v.subVectors(q.at,q.was).divideScalar(dt).clampLength(0,15);else q.v.set(0,0,0)
 }
 m.solid=true;const give=giveOf(b);
 // The boat answers first. Every ball that presses on it passes on its own speed.
 for(let pass=0;pass<2;pass++)for(const q of balls){
  if(q.node<free)continue;q.c.copy(q.at).applyMatrix4(_inv);const g=hullGap(b,q.c)-q.r;if(g>.03||q.c.y-q.r>b.hold.top(q.c.z))continue;
  const x=q.c.x-_on.x*q.r,z=q.c.z-_on.z*q.r,cy=cos(b.yaw),sy=sin(b.yaw);_wn.copy(_on).negate();
  const come=q.v.x*(_wn.x*cy-_wn.z*sy)+q.v.z*(_wn.x*sy+_wn.z*cy)+q.v.y*_wn.y+min(3,max(0,-g-.02)*9),dv=come-hullSpeed(b,x,z,_wn);
  if(!pass){touching.n++;if(dv>touching.speed){touching.speed=dv;touching.x=x;touching.z=z;touching.below=_on.y<-.7;touching.skull=q.node===0}}
  if(dv>0)pushHull(b,x,z,_wn,dv*give)
 }
 // Running into it with the boat is felt as well.
 if(touching.speed>2.4&&m.state!=='charge'&&m.state!=='rear'&&!(m.sore>now)){const k=min(1,touching.speed/12);m.sore=now+1.2;b.toss=1.4;b.vy=max(b.vy,.8+1.6*k);shake=max(shake,.02+.03*k);sfx('thud',.6+.6*k);burst(b.point(touching.x,touching.z),.8+1.6*k,{crown:false,quiet:true})}
 // Whatever still overlaps is the monster's to clear.
 let head=0;for(let pass=0;pass<3;pass++)for(const q of balls){
  if(q.node<free)continue;q.c.copy(q.at).applyMatrix4(_inv);const g=hullGap(b,q.c)-q.r;if(g>=0||q.c.y-q.r>b.hold.top(q.c.z))continue;
  _wn.copy(_on).transformDirection(b.root.matrixWorld).multiplyScalar(-g);q.at.add(_wn);
  if(q.node){S[q.node].add(_wn);n[q.node].addScaledVector(_wn,.8)}else{head=1;S[1].addScaledVector(_wn,.7);S[2].addScaledVector(_wn,.4);m.head.add(_wn);m.mouth.add(_wn);S[0].add(_wn);n[0].add(_wn);for(let k=SPINE;k<balls.length;k++)if(balls[k]!==q)balls[k].at.add(_wn)}
 }
 touching.head=head;
 // What sticks out of the body gives way too: the crest and the old harpoons lie down under the keel, and flippers fold back beside it.
 for(let i=0;i<SPINE;i++){
  q0.copy(S[i]).applyMatrix4(_inv);const r=girthAt(i/(SPINE-1)),g=hullGap(b,q0)-r,out=outside(b.hold.ring,q0)[0];
  m.flat[i]=damp(m.flat[i],q0.y<.2?(1-smoothstep(b.hold.low(q0.x,q0.z)-q0.y-r,.6,2.2))*(1-smoothstep(out,.9,2.8)):0,26,dt);m.side[i]=damp(m.side[i],1-smoothstep(g,.5,2.4),9,dt)
 }
}
const q0=vec();
// ---- What it feels like on deck: the body stays behind while the boat jumps, then catches up.
const lurch={p:vec(),v:vec(),was:vec(),vy:0};
function stagger(dt){
 const b=boat,L=lurch;
 if(dt>0){
  // Only sudden changes count; ordinary driving never gets through.
  _wn.subVectors(b.v,L.was);const up=b.vy-L.vy,jolt=hypot(_wn.x,_wn.z);if((b.toss||0)>0){if(jolt>.5)L.v.addScaledVector(_wn,-.2);if(abs(up)>.9)L.v.y-=clamp(up,-3,3)*.2}
  L.v.clampLength(0,2.4);for(let t=min(dt,.05);t>0;t-=1/120){const h=min(t,1/120);L.v.addScaledVector(L.p,-78*h).multiplyScalar(exp(-8.5*h));L.p.addScaledVector(L.v,h)}
 }
 L.was.copy(b.v);L.vy=b.vy
}
