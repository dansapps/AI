// Lures, and how a catch is held up.
// Swept tube with a radius per control point and rounded ends.
function limbTube(p,m,pts,radii,sides=12,steps=22){
 const c=new T.CatmullRomCurve3(pts.map(a=>vec(...a))),P=[],I=[],U=[],f=c.computeFrenetFrames(steps,false),o=vec(),n=vec();
 for(let i=0;i<=steps;i++){
  const t=lerp(i/steps,.5-.5*cos(i/steps*PI),.75),k=t*(radii.length-1),q=min(radii.length-2,floor(k)),cap=min(1,Math.sqrt(max(0,1-(1-min(t,1-t)/.07)**2*(min(t,1-t)<.07))));
  const r=lerp(radii[q],radii[q+1],smoothstep(k-q,0,1))*max(.05,cap);c.getPoint(t,o);
  for(let j=0;j<=sides;j++){const a=j/sides*TAU;n.copy(f.normals[i]).multiplyScalar(cos(a)).addScaledVector(f.binormals[i],sin(a));P.push(o.x+n.x*r,o.y+n.y*r,o.z+n.z*r);U.push(j/sides,t*3);if(i<steps&&j<sides){const k=i*(sides+1)+j;I.push(k,k+1,k+sides+1,k+1,k+sides+2,k+sides+1)}}
 }
 return mesh(p,geometry(P,I,U),m)
}
// ---- Lures. Nose points along +x and lengths are true to scale, then enlarged a little for the eye.
const hookMat=std(0xaab2b5,.25,.85);hookMat.keep=true;
function treble(p,x,y,s=1){for(let i=0;i<3;i++){const g=group(p,x,y,0);g.rotation.y=i*TAU/3;g.scale.setScalar(s);pipe(g,hookMat,[[0,0,0],[0,-.012,0],[.003,-.019,0],[.0085,-.017,0],[.0095,-.0095,0]],.0009,false,12)}}
function jhook(p,x,y,s=1){const g=group(p,x,y,0);g.scale.setScalar(s);pipe(g,hookMat,[[.012,.002,0],[-.012,0,0],[-.021,.004,0],[-.022,.013,0],[-.014,.0155,0]],.0011,false,16)}
function plug(p,len,deep,thick,back,belly,{lip=0,cup=false,joints=0,eye=0xf4d36a}={}){
 const P=[],C=[],I=[],n=26,m=18,a=col(back),b=col(belly),c=col(0);
 for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
  const t=i/n,k=j/m*TAU,r=pow(sin(PI*clamp(t*.93+.045,0,1)),.62)*(.62+.5*t)*(cup&&t>.97?.86:1),x=(t-.5)*len-(cup&&i===n?.12*len*(1-abs(cos(k))):0);
  P.push(x,cos(k)*deep*.5*r,sin(k)*thick*.5*r);const s=smoothstep(cos(k),-.3,.35);c.copy(b).lerp(a,s).multiplyScalar(.72+.28*n2(t*40,k*6)+(abs(cos(k))<.3?.14:0));C.push(c.r,c.g,c.b);
  if(i<n&&j<m){const q=i*(m+1)+j;I.push(q,q+1,q+m+1,q+1,q+m+2,q+m+1)}
 }
 const o=mesh(p,geometry(P,I,null,C),std(0xffffff,.2,.25,{vertexColors:true,side:T.DoubleSide}));
 for(const s of [-1,1]){ball(p,eye,len*.33,deep*.12,s*thick*.4,deep*.13);ball(p,rubber,len*.335,deep*.12,s*thick*.45,deep*.075)}
 if(lip){const l=box(p,std(0xcfe9ea,.1,0,{transparent:true,opacity:.55}),len*.5+lip*.3,-deep*.3,0,lip,.0015,thick*1.15);l.rotation.z=-.62}
 treble(p,len*.1,-deep*.46);treble(p,-len*.42,-deep*.12,.9);return o
}
const skirt=(p,x,color,n=24,len=.05)=>{for(let i=0;i<n;i++){const a=i/n*TAU,r=.004+.013*(i%3)/2;pipe(p,color,[[x,cos(a)*.004,sin(a)*.004],[x-len*.45,cos(a)*(r+.006),sin(a)*(r+.006)],[x-len*(.86+.2*(i%2)),cos(a)*r*1.2-.003,sin(a)*r*1.2]],.0008,false,7)}};
function lureModel(id){
 const p=group(null),spin=[];p.userData.spin=spin;
 const blade=(x,y,z,s,m)=>{const g=group(p,x,y,z),b=ball(g,m,-.013*s,.009*s,0,.016*s,.0098*s,.0022*s);b.rotation.z=.35;spin.push(g);return g};
 switch(id){
 case 0:jhook(p,.02,0);pipe(p,0x9a4f45,[[.035,.004,0],[.018,-.006,.004],[0,.004,-.005],[-.02,-.008,.004],[-.038,.004,-.004],[-.052,-.006,.003]],.0036,false,40);cyl(p,0xb46a5e,.01,-.001,0,.0043,.01).rotation.z=1.3;break;
 case 1:plug(p,.062,.016,.009,0x4d6670,0xe4ecee);for(const v of [-1,1])ball(p,0x9fb0b4,-.037,v*.0045,0,.0085,.0028,.0007).rotation.z=-v*.6;break;
 case 2:rod(p,alloy,[.03,0,0],[-.025,0,0],.0008);ball(p,0x9b5a2a,.0,0,0,.013,.0055,.0055);ball(p,brass,.015,0,0,.004);blade(.021,0,0,1.15,std(0xd07a3c,.18,.9));skirt(p,-.012,0x6c4426,16,.03);treble(p,-.026,0);break;
 case 3:for(let i=0;i<8;i++)ball(p,0xe59a80,.026-i*.0075,.006*sin(i*.42),0,.0066-i*.00045,.0068-i*.0005,.0052);for(const s of [-1,1]){pipe(p,0xcf7d66,[[.03,.003,s*.002],[.045,.01,s*.008],[.03,.018,s*.018]],.0005);for(let i=0;i<5;i++)rod(p,0xe8ac94,[.02-i*.008,-.003,0],[.014-i*.008,-.013,s*.005],.0007)}ball(p,rubber,.031,.004,.004,.0015);jhook(p,0,-.004);break;
 case 4:ball(p,0x4f7a2f,0,.002,0,.024,.012,.016);ball(p,0xd8d29a,0,-.004,0,.021,.008,.014);for(const s of [-1,1]){ball(p,0xe8c33c,.014,.012,s*.009,.0045);ball(p,rubber,.0155,.0125,s*.0105,.003);pipe(p,0x4f7a2f,[[-.016,0,s*.01],[-.034,.004,s*.024],[-.024,-.002,s*.034],[-.055,-.002,s*.03]],.0032);pipe(p,0x4f7a2f,[[.012,-.003,s*.012],[.02,-.006,s*.024]],.0025)}jhook(p,-.005,.008,1.2);break;
 case 5:for(let i=0;i<7;i++)ball(p,0x7c3d26,.016-i*.008,0,0,.0068,.0078-i*.0005,.0088-i*.0006);for(const s of [-1,1]){pipe(p,0x7c3d26,[[.016,0,s*.006],[.03,.002,s*.018],[.043,0,s*.013]],.0019);ball(p,0x9a4d2c,.047,0,s*.012,.0095,.0035,.0055);for(let i=0;i<4;i++)rod(p,0x7c3d26,[.01-i*.007,-.002,s*.007],[.004-i*.007,-.01,s*.019],.0007)}box(p,0x7c3d26,-.043,0,0,.009,.002,.02);jhook(p,0,-.005);break;
 case 6:plug(p,.062,.026,.016,0x7e9aa6,0xf6f2ea,{lip:.02});break;
 case 7:plug(p,.098,.019,.012,0x356047,0xe9e4c8,{lip:.012});break;
 case 8:{const s=ball(p,std(0xd7e4ea,.12,.92),0,0,0,.034,.0022,.0125);s.rotation.x=.3;ball(p,0x2f7ea3,.004,.0016,.001,.022,.0016,.006).rotation.x=.3;hoop(p,alloy,.036,0,0,.0035,.0007);treble(p,-.034,0);break}
 case 9:ball(p,std(0xe7f23c,.35,0,{emissive:0x9ac800,emissiveIntensity:.5}),.014,0,0,.0095);for(const s of [-1,1])ball(p,rubber,.018,.002,s*.0078,.0022);skirt(p,.006,0xd4e63a,26,.05);skirt(p,.004,0x2b8d5b,14,.044);jhook(p,-.006,.003,1.2);break;
 case 10:plug(p,.085,.026,.017,0x55707c,0xeeeee4);ball(p,0x7f949b,-.046,-.001,0,.013,.006,.004);ball(p,0x7f949b,-.06,-.004,0,.0045,.0115,.008).rotation.z=.35;break;
 case 11:rod(p,alloy,[.03,0,0],[-.012,0,0],.0009);pipe(p,alloy,[[.03,0,0],[.034,.014,0],[.01,.024,0],[-.026,.024,0]],.0009);{const g=group(p,-.012,.024,0);for(const s of [-1,1]){const b=box(g,std(0xdfe4e6,.18,.9),0,s*.009,0,.013,.018,.0012);b.rotation.y=s*.7}spin.push(g)}ball(p,0x23282b,.0,0,0,.009,.0065,.0065);skirt(p,-.004,0x2b2f33,28,.052);skirt(p,-.004,0xb5332a,10,.045);jhook(p,-.014,0,1.1);break;
 case 12:plug(p,.062,.021,.018,0xb93a2a,0xf6f1e2,{cup:true});skirt(p,-.03,0xf0ead6,12,.02);break;
 case 13:jhook(p,0,0,.7);ball(p,0x6f6a3a,.0,0,0,.013,.0025,.0025);for(const s of [-1,1]){const w=ball(p,std(0xe8e2c4,.5,0,{transparent:true,opacity:.7,side:T.DoubleSide}),-.002,.011,s*.005,.007,.013,.0008);w.rotation.x=s*.4;w.rotation.z=.35}for(let i=0;i<14;i++){const a=i/14*TAU;rod(p,0xb68d4d,[.007,0,0],[.008,cos(a)*.0085,sin(a)*.0085],.0003)}for(const s of [-1,0,1])rod(p,0x4a4128,[-.012,0,0],[-.034,.005,s*.007],.0004);break;
 case 14:plug(p,.105,.03,.021,0x1f3f74,0xf0cf52,{lip:.036});break;
 case 15:ball(p,std(0xf5a7c9,.35,0,{emissive:0xff4f9c,emissiveIntensity:1.3}),0,0,0,.034,.0115,.0115);for(const s of [-1,1]){ball(p,ivory,-.02,.002,s*.01,.0045);ball(p,rubber,-.02,.002,s*.013,.0026);const f=box(p,0xf3b4d0,.026,0,s*.011,.018,.0012,.014);f.rotation.y=s*.5}for(let i=0;i<10;i++){const a=i/10*TAU;pipe(p,std(0xf5c0d8,.4,0,{emissive:0xff4f9c,emissiveIntensity:.8}),[[-.03,cos(a)*.007,sin(a)*.007],[-.05,cos(a)*.012,sin(a)*.012],[-.076,cos(a)*.006,sin(a)*.006]],.0014,false,10)}jhook(p,-.03,-.004,1.3);break;
 case 16:jhook(p,.012,.003);limbTube(p,std(0x5b7d3b,.35),[[.034,0,0],[.012,0,0],[-.016,0,0],[-.036,0,0],[-.05,-.002,0]],[.0075,.0082,.0066,.0034,.003],14,24);ball(p,0x5b7d3b,-.055,-.007,0,.003,.0095,.0075);for(let i=0;i<4;i++)ball(p,0xc4d162,.02-i*.012,-.0055,0,.004,.0028,.0045);break;
 default:{const s=ball(p,std(0x0f2437,.15,.85,{emissive:0x1d6cff,emissiveIntensity:.35}),0,0,0,.042,.0026,.0155);s.rotation.x=.3;for(let i=0;i<7;i++)ball(p,std(0x9ff4ff,.3,0,{emissive:0x4fe8ff,emissiveIntensity:3.4}),.028-i*.0095,.0028,.002*sin(i*2),.0021);hoop(p,alloy,.044,0,0,.004,.0008);treble(p,-.042,0,1.15)}
 }
 // Everything but the turning blades becomes one draw per finish.
 for(const g of spin)g.removeFromParent();batch(p);for(const g of spin){batch(g);p.add(g)}
 p.scale.setScalar(1.55);return p
}
function fitLure(){
 const k=rodKit;if(k.lureId===game.lure)return;
 if(k.lure)dispose(k.lure);k.lureId=game.lure;k.lure=lureModel(game.lure);scene.add(k.lure)
}
// ---- Pose
const _d=vec(),_f=vec(),_up=vec(0,1,0),_e=vec(),_side=vec();
function poseLure(dt){
 const {lure,float}=rodKit,c=fishery,l=lures[game.lure],what=act(),out=!['idle','aiming','resolved'].includes(what)&&!throwing()&&!manning();
 lure.visible=out;float.visible=out&&['Worm','Live'].includes(l.action)&&['soaking','biting'].includes(what);if(!out)return;
 lure.position.copy(c.pos);if(what==='airborne'&&c.view.flick)lure.position.lerpVectors(c.view.flick,c.pos,smoothstep(c.flight,0,.16));
 const reel=reeling()&&what==='soaking'&&!c.snag?1:0,w=l.action,home=PI/2-angle(c.pos,player.pos)*1;
 const sway=w==='Wobble'||w==='Dive'?.42*sin(now*15)*reel:w==='Twitch'?(c.twitch>0?.9:.1)*sin(now*9):.14*sin(now*1.7);
 lure.rotation.set(w==='Spin'&&reel?now*3:.12*sin(now*2.3),home+sway,what==='airborne'?-.5:reel?-.05:l.sink_rate?c.on_bottom?-.1:-.42:0,'YXZ');
 for(const g of lure.userData.spin)g.rotation.x+=dt*(4+16*min(2.4,c.lure_speed)*reel);
 if(float.visible){
  const y=wave(c.pos.x,c.pos.z),t=c.view.touch,age=t?now-t.at:9,dip=what!=='biting'||!t?0:t.stage==='commit'?.24*smoothstep(age,0,.16):t.stage==='nibble'?.03+.03*sin(now*31)*sin(now*7):.075*exp(-age*9)*abs(cos(age*19));
  float.position.set(c.pos.x,y+.012-dip,c.pos.z);float.rotation.set(.12*sin(now*1.9),0,.12*cos(now*1.4)+(reel?.35:0))
 }
}
// ---- Presenting the catch. Fish a person could lift are held up; anything larger stays in the water alongside, at its true size.
// The farthest points of a model in a spread of directions. Whatever keeps these in view keeps all of the fish in view.
const outlines=new Map(),_o=vec(),_om=new T.Matrix4();
function outlineOf(m,key){
 if(outlines.has(key))return outlines.get(key);const ways=[];for(let i=0;i<30;i++){const y=1-2*(i+.5)/30,r=sqrt(1-y*y),a=i*2.39996;ways.push(vec(cos(a)*r,y,sin(a)*r))}for(const x of [-1,1])ways.push(vec(x,0,0),vec(x,.12,0),vec(x,-.12,0));
 const best=ways.map(()=>-1e9),pts=ways.map(()=>vec());m.updateMatrixWorld(true);const inv=m.matrixWorld.clone().invert();
 m.traverse(o=>{if(!o.isMesh)return;_om.multiplyMatrices(inv,o.matrixWorld);const a=o.geometry.attributes.position,skip=a.count>6000?3:1;for(let i=0;i<a.count;i+=skip){_o.fromBufferAttribute(a,i).applyMatrix4(_om);for(let k=0;k<ways.length;k++){const d=_o.dot(ways[k]);if(d>best[k]){best[k]=d;pts[k].copy(_o)}}}});
 outlines.set(key,pts);return pts
}
// The part of the picture that is free for the fish, from -1 to 1 each way: to the right of the caption, or below it in a tall window.
function openFrame(){
 const w=innerWidth,h=innerHeight,r=$('panel').querySelector('.catchInfo')?.getBoundingClientRect(),b=$('panel').querySelector('.actions')?.getBoundingClientRect(),low=b&&b.height?1-2*(b.top-8)/h:-.7;
 if(!r||!r.width)return {l:-.3,r:.92,b:-.66,t:.8};let wide=0;for(const e of r?$('panel').querySelectorAll('.catchInfo>*'):[]){const g=document.createRange();g.selectNodeContents(e);wide=max(wide,g.getBoundingClientRect().right)}
 return wide/w>.52||w<h?{l:-.92,r:.92,b:low,t:min(.8,1-2*(r.bottom+10)/h)}:{l:2*(wide+.022*w)/w-1,r:.93,b:max(-.7,low),t:.82}
}
function presentCatch(f,at){
 if(f.myth){
  // Its head stands beside the boat, high over the deck.
  const p=player.pos,side=s=>depthAt(p.clone().addScaledVector(forward(boat.yaw+s*PI/2),9)),to=boat.yaw+(side(1)>=side(-1)?PI/2:-PI/2),d=8.4,u=p.clone().addScaledVector(forward(to),d),k=.52,off=Math.atan(k*camera.aspect*.3);u.y=0;
  showcase=group(scene);showcase.userData={big:true,myth:true,cm:f.cm,at:u,yaw:0,fov:Math.atan(k)*360/PI,off};catchAngle=0;look=to-off;pitch=.16;camSnap=true;
  if(isJaeger(f)){showcase.userData.at.copy(p).addScaledVector(forward(to),d+10).setY(0);jaegerState('shown');return}
  const b=beast;mythState('shown');b.yaw=to+PI;b.mouth.set(u.x,.5,u.z);b.head.copy(u);for(let i=0;i<SPINE;i++){const a=to+.9*sin(i*.12);b.nodes[i].copy(i?b.nodes[i-1]:u).addScaledVector(forward(a),i?LINK:0);b.nodes[i].y=-1}return
 }
 if(fishery.stage?.beat==='crane')return presentCrane(f);
 const big=f.cm>112,fine=!sharkSpec[f.def.id],m=fine?trophyFor(f.def,f.variant):fishModel(f.def,f.variant);showcase=group(big?scene:camera);showcase.userData={big,fine,fish:m,cm:f.cm,at:at.clone(),yaw:0};showcase.add(m);m.position.set(0,0,0);m.quaternion.identity();m.scale.setScalar(1);m.visible=true;catchAngle=0;if(!fine){surroundings();glowFish(m,.3)}
 const u=showcase.userData;u.edge=outlineOf(m,f.def.id);
 if(big){
  // Turn to face the fish, on the side it is on and the angler is nearer to, unless that is too shallow.
  const len=f.cm/100;let to=angle(player.pos,at),d=clamp(len*.76,2.45,5.6);
  if(onDeck()){const side=s=>min(3,depthAt(player.pos.clone().addScaledVector(forward(boat.yaw+s*PI/2),d+1)))+(sin(to-boat.yaw)*s>0?1:0)+1.5*s*player.local.x/boat.beam,s=side(1)>=side(-1)?1:-1;to=boat.yaw+s*PI/2;d=max(d,boat.beam/2-s*player.local.x+.95+.14*len)}
  m.scale.setScalar(len);const spot=u.at,put=()=>spot.copy(player.pos).addScaledVector(forward(to),d);put();
  // Far enough out that the rail does not cut across it.
  if(onDeck())for(let i=0;i<16;i++){ringsNear(boat.pos,boat.pos);const eye=player.pos.clone();eye.y+=1.66;const r=right(to);if(![-.4,-.1,.2,.45].some(k=>blocked(boat.rings[0],eye,vec(spot.x+r.x*len*k,.05,spot.z+r.z*len*k))))break;d+=.18;put()}
  if(terrain(spot.x,spot.z)>-.25)spot.copy(at);
  Object.assign(u,{to,k:.5,off:0,fov:53,first:true});look=to;pitch=-atan2(player.pos.y+1.65,dist(player.pos,spot))*.9;camSnap=true;return
 }
 // How it is held depends on its size: across one open hand, on both palms, or by the root of the tail and under the chest.
 const size=clamp(f.cm/100,.2,1.12),D=clamp(.47+.34*size,.52,.86);m.scale.setScalar(size);
 const other=size>ONE_HAND?makeHand(showcase,-1):null,main=makeHand(showcase,1);for(const h of [other,main])h?.g.traverse(o=>{o.castShadow=o.receiveShadow=false});
 Object.assign(u,{size,D,k:.5,cx:0,cy:0,def:f.def,fov:53,in:0,left:other,right:main,turned:9,first:true,limit:clamp(1.3-.62*size,.55,1.1)});holdFish(u)
}
// Below this length, in metres, a fish lies in one hand.
const ONE_HAND=.33;
// The hands stay as they are while the fish turns in them, so the fingers are set again as it goes round.
function holdFish(u){
 const a=-u.yaw*.72,turn=(x,y,z)=>[x*cos(a)+z*sin(a),y,z*cos(a)-x*sin(a)],s=u.size,wide=x=>sampleForm(trophyRows(u.def)[2],clamp(bodyT(x/s),0,1))*s*1000;
 if(!u.left)cradle(u.right,u.def,s,.03*s,turn(-.82,.42,-.38),turn(-.04,.56,.83),{by:74,bx:-4,thumb:[.055,.93],press:1.6,from:[-20,2,1]});
 else{
  // The tail fin starts at about -.36 of the length. The hand stops short of it.
  const tail=max(-.285*s,-.365*s+.066),chest=max(.1*s+.012,tail+.098),lean=lerp(.62,.3,smoothstep(s,.34,.9)),rest=x=>clamp(46+wide(x),62,96);
  cradle(u.right,u.def,s,chest,turn(-.38,.12,-.92),turn(-.06,1,lean),{by:rest(chest),thumb:[.058+.02*s,.4]});
  cradle(u.left,u.def,s,tail,turn(.38,.12,-.92),turn(.06,1,lean),{by:rest(tail),thumb:[-.012,.05]})
 }u.turned=u.yaw
}
// A little bounced light keeps the flank readable when the sun is behind it.
function glowFish(m,k){m.traverse(o=>{if(o.isMesh&&o.material.emissiveMap&&o.material.emissiveMap===o.material.map)o.material.emissiveIntensity=k})}
const _cam=new T.Matrix4(),holdElbows={left:vec(-.3,-.56,-.06),right:vec(.38,-.52,-.04)};
// Where the outline falls in the picture for a given zoom: least and most, each way.
function spread(u,k,A,mat){let x0=9,x1=-9,y0=9,y1=-9;for(const p of u.edge){_o.copy(p).applyMatrix4(mat);const d=max(.05,-_o.z)*k,x=_o.x/(d*A),y=_o.y/d;x0=min(x0,x);x1=max(x1,x);y0=min(y0,y);y1=max(y1,y)}return [x0,x1,y0,y1]}
function poseCatch(dt){
 if(showcase?.userData.net)return poseNetCatch();if(!showcase||showcase.userData.myth)return;const u=showcase.userData,m=u.fish,X=trophyFlex;if(u.crane)return poseCrane2(m,u);
 // The light a photographer would add, and the last of the fight still in the fish.
 X.uKey.value.set(-.5,.62,.75);X.uKeyLight.value.copy(skyLight.color).lerp(col(0xfff0dc),.7).multiplyScalar(.95+.35*ambient);handLight.value.copy(X.uKeyLight.value).multiplyScalar(.8*(1-ambient));u.age=(u.age||0)+dt;X.uSoak.value=.35+.65*exp(-u.age*.05);
 if((u.kick=(u.kick??1.6)-dt)<0){u.kick=2.4+random()*4.5;u.wild=.75+random()*.5;if(!u.big)sfx('slap',.12)}
 u.wild=damp(u.wild||0,0,2.6,dt);const wag=u.wild*smoothstep(u.wild,.05,.4);u.beat=(u.beat||0)+dt*(4+26*wag);if(m.userData.jaw){const j=m.userData.jaw;j.rotation.z=-j.userData.rest*(.72+.28*sin(now*2.1)+.25*wag)}
 if(u.big){
  const len=u.cm/100,f=openFrame(),A=camera.aspect,most=Math.tan(76*PI/360),eye=vec(player.pos.x,player.pos.y+1.65,player.pos.z);X.uFlex.value.set(0,.35+.5*wag,-u.beat,0);
  const lay=turn=>{showcase.position.set(u.at.x,wave(u.at.x,u.at.z)+.012*len+.02*sin(now*1.3),u.at.z);m.rotation.set(0,-u.to+turn,.05*sin(now*1.1),'YXZ');m.rotateX(-.66+.05*sin(now*.9));showcase.updateMatrixWorld(true)};
  // Turn and zoom the view until the whole fish sits in the open part of the picture. Returns the zoom that takes, even if it is out of reach.
  const aim=(n,e)=>{let need=0;for(;n>0;n--){
   _cam.makeRotationFromEuler(new T.Euler(pitch,-look,0,'YXZ')).setPosition(eye).invert().multiply(m.matrixWorld);const [x0,x1,y0,y1]=spread(u,u.k,A,_cam);need=u.k*max((x1-x0)/(f.r-f.l),(y1-y0)/(f.t-f.b));
   look+=Math.atan(((x0+x1)/2-(f.l+f.r)/2)*u.k*A)*e;pitch=clamp(pitch+Math.atan(((y0+y1)/2-clamp((f.b+f.t)/2-.12,f.b,f.t))*u.k)*e,-1.3,.6);u.k=lerp(u.k,clamp(need,.16,most),e)
  }return need};
  if(u.first){
   // Step back from the very long and the very tall until they fit whichever way they are turned.
   const was=[look,pitch],way=forward(u.to),step=.07*dist(player.pos,u.at);
   for(let i=0;i<30;i++){let worst=0;for(const t of [0,.9,-.9,1.57,-1.57]){[look,pitch]=was;u.k=.5;lay(t);worst=max(worst,aim(9,1))}if(worst<most*.96||terrain(u.at.x+way.x*step,u.at.z+way.z*step)>-.25)break;u.at.addScaledVector(way,step)}
   [look,pitch]=was;u.k=.5
  }
  lay(catchAngle);if(u.first){aim(14,1);u.first=false;camSnap=true}else aim(1,1-exp(-dt*5));u.fov=Math.atan(u.k)*360/PI;return
 }
 // It swings down off the line and settles into the palms.
 u.in=min(1,u.in+dt*2.1);const e=(1-u.in)**2.6*cos(u.in*5.5),drip=exp(-u.age*.9);X.uFlex.value.set(.20-.1*u.in,.55*wag,-u.beat,.12*wag*sin(u.beat*.5));
 m.position.y=.3*e*u.size**.5+.006*wag*sin(u.beat*1.3);m.rotation.set(.05*wag*sin(u.beat*.9),.16*sin(now*17)*e+.03*wag*sin(u.beat),1.1*e);
 if(random()<dt*60*drip+dt*70*wag){m.updateWorldMatrix(true,false);_e.set((random()-.5)*.8,-.12,0).applyMatrix4(m.matrixWorld);drop(_e.x,_e.y,_e.z,(random()-.5)*wag,-.1+wag*random(),(random()-.5)*wag,.003+.004*random())}
 pitch=damp(pitch,-.1,3.4,dt);catchAngle=clamp(catchAngle,-u.limit,u.limit);u.yaw=damp(u.yaw,catchAngle-.06,10,dt);
 showcase.position.set(u.cx,u.cy+.004*sin(now*1.7)-.02*(1-u.in),-u.D);showcase.rotation.set(.1,u.yaw,.03+.01*sin(now*1.9));
 // Keep all of it, nose to tail, inside the open part of the picture however it is turned.
 {const f=openFrame(),A=camera.aspect,rest=m.position.y;m.position.y=0;for(let n=u.first?12:2;n>0;n--){showcase.position.x=u.cx;showcase.position.y=u.cy;showcase.updateMatrix();m.updateMatrix();_cam.multiplyMatrices(showcase.matrix,m.matrix);const [x0,x1,y0,y1]=spread(u,u.k,A,_cam),e=u.first?1:1-exp(-dt*8),want=clamp(u.k*max((x1-x0)/(f.r-f.l),(y1-y0)/(f.t-f.b-.2)),.24,1.2);u.cx-=((x0+x1)/2-(f.l+f.r)/2)*u.k*A*u.D*e;u.cy-=((y0+y1)/2-(lerp(f.b,f.t,.58)))*u.k*u.D*e;u.k=lerp(u.k,want,e)}u.first=false;m.position.y=rest;u.fov=Math.atan(u.k)*360/PI;showcase.position.set(u.cx,u.cy+.004*sin(now*1.7)-.02*(1-u.in),-u.D)}
 if(abs(u.yaw-u.turned)>.05)holdFish(u);
 showcase.updateMatrix();_cam.copy(showcase.matrix).invert();
 for(const k of ['left','right']){const h=u[k];if(!h)continue;aimArm(h,_e.copy(holdElbows[k]).applyMatrix4(_cam).sub(h.g.position).applyQuaternion(_hq.copy(h.g.quaternion).invert()));h.skin.position.y=-.3*(1-smoothstep(u.in,.12,.72))}
}
