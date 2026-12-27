// The fishing line and what it lies against. It never passes through the boat: it bends over the rail, goes round the cabin or a motor, and lies over the edge of a dock.
// Anything solid is a ring of points seen from above, each with the height that clears it. A hull can only be crossed over its edge. A block also has an underside, and can be passed on either side.
const makeRing=(pts,low=null)=>({home:pts,pts:pts.map(p=>p.clone()),N:pts.map(()=>({x:0,z:0,d:0})),deep:low===null?null:pts[0].y-low,way:-1,used:-9,mid:vec()});
function placeRing(r,m){
 const {home,pts,N,mid}=r,n=pts.length;mid.set(0,0,0);for(let i=0;i<n;i++){pts[i].copy(home[i]);if(m)pts[i].applyMatrix4(m);mid.addScaledVector(pts[i],1/n)}
 for(let i=0;i<n;i++){const a=pts[i],b=pts[(i+1)%n],q=N[i];let x=b.z-a.z,z=a.x-b.x;const l=hypot(x,z)||1,s=x*(a.x-mid.x)+z*(a.z-mid.z)<0?-1:1;q.x=x*s/l;q.z=z*s/l;q.d=q.x*a.x+q.z*a.z}
 return r
}
// How far a point lies outside a ring, and the edge it is nearest. Negative is inside.
function outside(r,p){let best=-1e9,edge=0;for(let i=0;i<r.N.length;i++){const n=r.N[i],s=n.x*p.x+n.z*p.z-n.d;if(s>best){best=s;edge=i}}return [best,edge]}
// The part of a straight run that is over a ring, or within some distance of it: shares of the way along, and the edges it crosses.
function overRing(r,a,b,room=0){
 let t0=0,t1=1,e0=-1,e1=-1;const dx=b.x-a.x,dz=b.z-a.z;
 for(let i=0;i<r.N.length;i++){const n=r.N[i],q=n.d+room-n.x*a.x-n.z*a.z,v=n.x*dx+n.z*dz;if(abs(v)<1e-9){if(q<0)return null;continue}const t=q/v;if(v<0){if(t>t0){t0=t;e0=i}}else if(t<t1){t1=t;e1=i}if(t0>=t1)return null}
 return (t1-t0)*hypot(dx,dz)<.03?null:[t0,t1,e0,e1]
}
const edgeHeight=(r,i,x,z)=>{const a=r.pts[i],b=r.pts[(i+1)%r.pts.length],dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz;return lerp(a.y,b.y,l?clamp(((x-a.x)*dx+(z-a.z)*dz)/l,0,1):0)};
function blocked(r,a,b){
 const c=overRing(r,a,b);if(!c)return false;const [t0,t1,e0,e1]=c,y0=lerp(a.y,b.y,t0),y1=lerp(a.y,b.y,t1),low=(e,t,y)=>y<edgeHeight(r,e,lerp(a.x,b.x,t),lerp(a.z,b.z,t))-.012;
 if(r.deep!==null)return min(y0,y1)<r.mid.y-.012&&max(y0,y1)>r.mid.y-r.deep+.012;
 // An end that lies inside the hull must not be lower than the gunwale next to it. On a ship with a high bow that is not the same height everywhere.
 return e1>=0&&low(e1,t1,y1)||e0>=0&&low(e0,t0,y0)||e1<0&&b.y<edgeHeight(r,outside(r,b)[1],b.x,b.z)-.05
}
const _ra=vec(),_rb=vec();
// The best point on one edge for a line from a to b that has to touch it: where the pull on both sides balances.
function onEdge(r,i,a,b,dy=.012){
 const p=r.pts[i],q=r.pts[(i+1)%r.pts.length],m=r.N[i],L=p.distanceTo(q);if(L<1e-5)return null;_ra.subVectors(q,p).divideScalar(L);
 const ua=_rb.subVectors(a,p).dot(_ra),da=sqrt(max(0,_rb.lengthSq()-ua*ua)),ub=_rb.subVectors(b,p).dot(_ra),db=sqrt(max(0,_rb.lengthSq()-ub*ub)),s=clamp((ua*db+ub*da)/max(1e-6,da+db),0,L),v=vec(p.x+_ra.x*s+m.x*.014,p.y+_ra.y*s+dy,p.z+_ra.z*s+m.z*.014);
 v.ring=r;v.edge=i;v.dy=dy;return v
}
// The best point on the upright edge at one corner of a block.
function onCorner(r,i,a,b){
 const n=r.pts.length,c=r.pts[i],m=r.N[i],k=r.N[(i+n-1)%n],v=vec(c.x+(m.x+k.x)*.02,0,c.z+(m.z+k.z)*.02),d=dist(a,v),e=dist(v,b);v.y=clamp((a.y*e+b.y*d)/max(1e-6,d+e),r.mid.y-r.deep,r.mid.y);
 // Over the boat it can sink no lower than the rail.
 const hull=boat.rings[0],[s,j]=outside(hull,v);if(s<-.01)v.y=max(v.y,edgeHeight(hull,j,v.x,v.z)+.02);v.ring=r;v.corner=i;return v
}
// The shortest way from a to b by way of one ring.
function touchRing(r,a,b){
 const n=r.pts.length;let best=1e9,out=[];
 if(r.deep===null){
  const free=outside(r,b)[0]>0;
  for(let i=0;i<n;i++){const m=r.N[i];if(free&&m.x*b.x+m.z*b.z<m.d+.002)continue;const v=onEdge(r,i,a,b);if(!v)continue;const l=a.distanceTo(v)+v.distanceTo(b);if(l<best){best=l;out=[v]}}
  return out
 }
 // Round a corner, over the top, under it, or round two corners. It keeps to the way it went last unless another is clearly shorter.
 const keep=now-r.used<.6?r.way:-1,attempt=(list,id)=>{if(list.some(v=>!v))return;const all=[a,...list,b];let l=0;for(let i=0;i<all.length-1;i++){if(blocked(r,all[i],all[i+1]))return;l+=all[i].distanceTo(all[i+1])}if(id===keep)l*=.8;if(l<best){best=l;out=list;r.way=id}};
 for(let i=0;i<n;i++){attempt([onCorner(r,i,a,b)],i);attempt([onEdge(r,i,a,b)],n+i);if(r.mid.y-r.deep>boat.pos.y+1.2)attempt([onEdge(r,i,a,b,-r.deep-.012)],2*n+i)}
 for(let i=0;i<n;i++)for(const s of [1,n-1]){const j=(i+s)%n,u=onCorner(r,i,a,b),v=onCorner(r,j,u,b);u.y=onCorner(r,i,a,v).y;attempt([u,v],s===1?i:j)}
 r.used=now;return out
}
// A rod tip poked inside a block leaves that block out of it.
const within3=(r,p)=>r.deep!==null&&p.y<r.mid.y&&p.y>r.mid.y-r.deep&&outside(r,p)[0]<0;
// The way a tight line runs from a to b. The points between are where it touches something.
function routeLine(a,b,rings){
 const path=[a,b],bend=()=>{
  for(let n=0;n<20;n++){
   let more=false;
   for(let i=0;i<path.length-1&&!more;i++)for(const r of rings){
    const p=path[i],q=path[i+1];if(p.ring===r&&q.ring===r||within3(r,p)||!blocked(r,p,q))continue;
    const c=touchRing(r,p,q);if(c.length&&path.length<14&&!c.some(v=>v.distanceTo(p)<.03||v.distanceTo(q)<.03)){path.splice(i+1,0,...c);more=true;break}
   }
   if(!more)return
  }
 };
 bend();if(path.length<3)return path;
 // Let each contact slide to where the pull on both sides balances, and let go of any that is no longer needed. Then look again.
 for(let k=0;k<2;k++){
  for(let n=0;n<3;n++)for(let i=path.length-2;i>0;i--){
   const c=path[i],p=path[i-1],q=path[i+1],r=c.ring;if(!rings.some(o=>!within3(o,p)&&blocked(o,p,q))){path.splice(i,1);continue}
   if(r.deep===null){if(p.ring!==r&&q.ring!==r)path[i]=touchRing(r,p,q)[0]||c}else path[i]=c.corner===undefined?onEdge(r,c.edge,p,q,c.dy):onCorner(r,c.corner,p,q)
  }
  bend()
 }
 return path
}
// What is near enough to a line to matter. The boat's rings follow the hull as it rocks.
const _rings=[],_hullAt=new T.Matrix4(),_hullQ=new T.Quaternion(),_hullE=new T.Euler(0,0,0,'YXZ'),_one=vec(1,1,1);
function ringsNear(a,b,m){
 _rings.length=0;const o=boat,x0=min(a.x,b.x)-1,x1=max(a.x,b.x)+1,z0=min(a.z,b.z)-1,z1=max(a.z,b.z)+1,near=(x,z,r)=>x>x0-r&&x<x1+r&&z>z0-r&&z<z1+r;
 if(o?.rings&&near(o.pos.x,o.pos.z,o.len*.8)){
  m??=_hullAt.compose(_ra.set(o.pos.x,o.pos.y,o.pos.z),_hullQ.setFromEuler(_hullE.set(o.pitch,-o.yaw,o.roll)),_one);
  // What stands on the boat comes first: a line that has to go round a motor crosses the rail somewhere else.
  for(let i=o.rings.length-1;i>=0;i--)_rings.push(placeRing(o.rings[i],m))
 }
 for(const l of lodges)if(l.dock&&near(l.x,l.z,max(l.w,l.d))&&x0<l.x+l.w&&x1>l.x-l.w&&z0<l.z+l.d&&z1>l.z-l.d)_rings.push(l.ring??=Object.assign(placeRing(makeRing([[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>vec(l.x+i*(l.w+.04),l.y+.03,l.z+j*(l.d+.04))))),{dock:true}));
 return _rings
}
// For the fight and the retrieve: where the line last touches something on its way to a point in the water, and how much of it lies before that. Null when it runs straight.
const _tip=vec();
function lineVia(u){
 const p=player.pos;_tip.copy(p).addScaledVector(forward(look),1.45);_tip.y+=2.45;const path=routeLine(_tip,u,ringsNear(_tip,u));if(path.length<3)return null;
 const w=path[path.length-2];let run=dist(p,path[1]);for(let i=1;i<path.length-2;i++)run+=dist(path[i],path[i+1]);return {x:w.x,z:w.z,run}
}
// What a fish has to swim round: the hull and any dock.
const inWater=(a,b)=>[...ringsNear(a,b)].filter(r=>r.dock||r===boat.rings?.[0]);
// Keep something in the water clear of the hull, and out from under a dock. Caught between the two it takes the middle.
function keepOff(q,room){
 const rings=inWater(q,q);for(let n=0,moved=rings.length>0;moved&&n<8;n++){moved=false;for(const r of rings)moved=clearOf(r,q,room)||moved;if(n)room*=.72}
}
function clearOf(r,q,room){
 const [s,i]=outside(r,q);if(s>=room-1e-4)return false;
 if(s<=0){const n=r.N[i];q.x+=n.x*(room-s);q.z+=n.z*(room-s);return true}
 // Outside it the distance is measured to the nearest point, so that corners are rounded instead of catching.
 let best=1e9,x=0,z=0;for(let k=0,n=r.pts.length;k<n;k++){const a=r.pts[k],c=r.pts[(k+1)%n],dx=c.x-a.x,dz=c.z-a.z,t=clamp(((q.x-a.x)*dx+(q.z-a.z)*dz)/(dx*dx+dz*dz||1),0,1),u=q.x-a.x-dx*t,v=q.z-a.z-dz*t,d=hypot(u,v);if(d<best){best=d;x=u;z=v}}
 if(best>=room-1e-4)return false;const k=room/max(1e-6,best)-1;q.x+=x*k;q.z+=z*k;return true
}
// How much line it takes to reach a spot in the water, facing it.
function lineTo(v){const was=look;look=angle(player.pos,v);const w=lineVia(v);look=was;return w?w.run+dist(w,v):dist(player.pos,v)}
// The shortest swim from q, past the hull and any dock, to water where the angler can lift the fish, or failing that to where the line is shortest. Gives the first point to make for.
function plotCourse(q,room,reach){
 const p=player.pos,far=7,rings=inWater(vec(min(p.x,q.x)-far,0,min(p.z,q.z)-far),vec(max(p.x,q.x)+far,0,max(p.z,q.z)+far)),slim=room*.45,here=rings.map(r=>clamp(outside(r,q)[0]-.02,0,slim));
 const free=(v,by)=>rings.every(r=>outside(r,v)[0]>=by)&&terrain(v.x,v.z)<-.4&&!collision(v,.2),clear=(i,a,b)=>!rings.some((r,k)=>overRing(r,a,b,i?slim:here[k])),nodes=[q],goal=new Set();
 // The corners of everything in the way, far enough out for a fish this size.
 for(const r of rings)r.pts.forEach((v,i)=>{const m=r.N[i],k=r.N[(i+r.N.length-1)%r.N.length],f=(room+.03)/max(.35,1+m.x*k.x+m.z*k.z),n=vec(v.x+(m.x+k.x)*f,0,v.z+(m.z+k.z)*f);if(free(n,room*.6))nodes.push(n)});
 for(let i=0;i<16;i++)for(let d=.5;d<reach+3;d+=.2){const v=p.clone().addScaledVector(forward(i*TAU/16),d);v.y=0;if(free(v,room)){goal.add(nodes.length);nodes.push(v);break}}
 const n=nodes.length,cost=Array(n).fill(1e9),from=Array(n).fill(0),done=Array(n).fill(false);cost[0]=0;let next=0,least=lineTo(q)-.4;
 const first=i=>{const way=[];for(;i;i=from[i])way.unshift(nodes[i]);return way.find(v=>dist(v,q)>.2)||way[way.length-1]};
 for(;;){
  let i=-1;for(let k=0;k<n;k++)if(!done[k]&&cost[k]<1e9&&(i<0||cost[k]<cost[i]))i=k;if(i<0)return next?first(next):null;
  // The far side of a cabin can be close by and still take too much line.
  if(goal.has(i)){const l=lineTo(nodes[i]);if(l<reach-.1)return first(i);if(l<least){least=l;next=i}}
  done[i]=true;for(let k=1;k<n;k++){if(done[k])continue;const w=cost[i]+dist(nodes[i],nodes[k]);if(w<cost[k]&&clear(i,nodes[i],nodes[k])){cost[k]=w;from[k]=i}}
 }
}
// Lead a fish round to the angler's side. Used once it hangs right below where the line lies on an edge and can come no nearer that way.
function leadRound(c,q,step,room){
 const v=c.view;if(!v.course||simTime-v.course.at>.45)v.course={at:simTime,to:plotCourse(vec(q.x,0,q.z),room,reachOf(c.target))};const t=v.course.to;if(!t)return;
 const d=dist(q,t),k=min(step,d)/max(d,1e-6);q.x+=(t.x-q.x)*k;q.z+=(t.z-q.z)*k;if(d<.05)v.course=null
}
const overHull=q=>{const b=boat;if(!b?.rings||dist(q,b.pos)>b.len*.8)return false;ringsNear(q,q);return outside(b.rings[0],q)[0]<0};
// Share the 29 points of the drawn line out along a path: one on every contact, the rest over the stretches between by length, with the outermost close to the contacts so that bends stay sharp.
function sharePoints(k,path){
 const S=k.S??=new Float32Array(29),pin=k.pin??=new Int8Array(29),m=path.length-1,L=[];let span=0;for(let i=0;i<m;i++){L.push(max(1e-5,path[i].distanceTo(path[i+1])));span+=L[i]}
 const spare=28-m,n=L.map(l=>floor(spare*l/span));let left=spare-n.reduce((a,b)=>a+b,0);const order=L.map((l,i)=>[spare*l/span-n[i],i]).sort((a,b)=>b[0]-a[0]);for(let i=0;left>0;i=(i+1)%m,left--)n[order[i][1]]++;
 pin.fill(0);let i=0,s=0;S[0]=0;
 for(let g=0;g<m;g++){for(let j=1;j<=n[g];j++){let t=j/(n[g]+1);if(n[g]>2&&j===1&&g)t=min(t,.05/L[g]);if(n[g]>2&&j===n[g]&&g<m-1)t=max(t,1-.05/L[g]);S[i+j]=s+t*L[g]}i+=n[g]+1;s+=L[g];S[i]=s;if(g<m-1)pin[i]=g+1}
 return span
}
// Draw it. Line under load is tight, with a little belly and hum. Loose line is a chain that hangs, held where it lies on an edge.
function threadLine(k,c,tip,to,dt,straight){
 const {A,B,F}=k,what=act(),crane=c.stage?.beat==='crane',free=straight||under||crane||manning(),path=k.path=free?[tip,to]:routeLine(tip,to,ringsNear(tip,to,boat.root.matrixWorld)),span=sharePoints(k,path),{S,pin}=k;
 const tight=straight||what==='lift'&&!crane||what==='brace'||what==='fighting'&&c.slack_timer<.35||!!c.snag&&c.line_tension>.15;
 if(k.reset){A.forEach((v,i)=>B[i].copy(v.lerpVectors(tip,to,i/28)));k.reset=false}
 if(tight){
  const load=1-min(1,c.line_tension*1.5);let g=1,s0=0,s1=path[0].distanceTo(path[1]);
  for(let i=0;i<29;i++){
   while(g<path.length-1&&S[i]>s1+1e-5){g++;s0=s1;s1+=path[g-1].distanceTo(path[g])}const p=path[g-1],q=path[g],L=max(1e-5,s1-s0),t=clamp((S[i]-s0)/L,0,1),b=sin(PI*t);B[i].copy(A[i]);F[i].lerpVectors(p,q,t);
   if(!straight){_side.subVectors(q,p).normalize();_side.set(-_side.z,0,_side.x);F[i].y-=(load*.05+.004)*L*b*(path.length>2?.4:1);F[i].addScaledVector(_side,.0025*c.line_tension*min(1,L/6)*b*sin(now*170+t*9))}
   A[i].copy(F[i])
  }
  return
 }
 const h=clamp(dt,.001,.034),blow=angling.windNow(),slack=what==='airborne'?1.03:what==='fighting'?1.02:(reeling()?1.002:1.007)+.55*c.belly/max(4,c.line_out),held=i=>i===0||i===28||pin[i];
 for(let i=1;i<28;i++){
  const a=A[i];if(pin[i]){B[i].copy(a);a.copy(path[pin[i]]);continue}
  _d.subVectors(a,B[i]).multiplyScalar(a.y<.04?.5:.93);B[i].copy(a);a.add(_d);a.y-=h*h*(a.y<0?.5:8.4);if(a.y>0){a.x+=h*h*blow.x*.095;a.z+=h*h*blow.z*.095}
 }
 A[0].copy(tip);A[28].copy(to);
 for(let n=0;n<14;n++)for(let i=1;i<=28;i++){
  const a=A[i-1],b=A[i],p=held(i-1),q0=held(i);if(p&&q0)continue;_d.subVectors(b,a);const q=(1-(S[i]-S[i-1])*slack/max(1e-5,_d.length()))*(p||q0?1:.5);
  if(!p)a.addScaledVector(_d,q);if(!q0)b.addScaledVector(_d,-q)
 }
 // In the air it streams out after the lure in a long, low arc.
 if(what==='airborne')for(let i=1;i<28;i++)if(!pin[i]){const t=S[i]/span;_d.lerpVectors(tip,to,t);_d.y+=.035*span*sin(PI*t)*(1-t);A[i].lerp(_d,1-exp(-h*(t<.25?34:16)))}
 for(let i=1;i<28;i++)if(!pin[i])for(const [o,m]of [[A[0],S[i]],[A[28],span-S[i]]]){const r=slack*m;_d.subVectors(A[i],o);const d=_d.length();if(d>r)A[i].copy(o).addScaledVector(_d,r/d)}
 // Slack that hangs into the boat comes to rest at the rail.
 const hull=!free&&_rings.length&&boat.rings&&_rings.includes(boat.rings[0])?boat.rings[0]:null;
 if(hull)for(let i=1;i<28;i++)if(!pin[i]){const a=A[i];if(a.y<hull.mid.y+.4){const [s,e]=outside(hull,a);if(s<0){const y=edgeHeight(hull,e,a.x,a.z);if(a.y<y)s>-.12&&a.y<y-.2?(a.x-=hull.N[e].x*s,a.z-=hull.N[e].z*s):a.y=y}}}
 for(let i=0;i<29;i++)F[i].copy(A[i]);
 for(let n=0;n<4;n++)for(let i=1;i<28;i++)if(!pin[i])F[i].lerp(_d.addVectors(F[i-1],F[i+1]).multiplyScalar(.5),.5);
 for(let i=1;i<28;i++)if(!pin[i])F[i].y=max(F[i].y,terrain(F[i].x,F[i].z)+.03)
}
