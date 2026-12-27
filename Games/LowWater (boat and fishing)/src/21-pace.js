// Everything that keeps the picture even: a steady clock, gliding between two steps of the simulation, holding on to compiled shaders, and easing off
// by itself when the computer cannot keep up.
// ---- The clock. Screens show pictures at a steady beat, but the time between two calls wobbles. Small wobbles are spread out; real delays pass through.
const beat={last:-1,mean:1/60,debt:0,odd:0};
function evenTime(stamp){
 const q=beat,raw=q.last<0?1/60:clamp((stamp-q.last)/1000,0,.5);q.last=stamp;
 if(abs(raw-q.mean)<q.mean*.3){q.odd=0;q.mean+=(raw-q.mean)*.05;q.debt+=raw-q.mean;const pay=clamp(q.debt,-.1*q.mean,.1*q.mean);q.debt-=pay;return [raw,q.mean+pay]}
 // A different rate that stays is the new beat.
 if(++q.odd>5){q.mean=raw;q.odd=0}q.debt=0;return [raw,raw]
}
// ---- The simulation takes 120 steps a second, and no screen shows exactly that many pictures. Without this some pictures would show one step and others none
// or two, and everything would judder however high the frame rate. So each step notes how far it moved whatever the picture follows, and drawing sets that
// back by the part of the step that has not passed yet. Afterwards it is put forward again, so the simulation never notices.
const glide={k:0,who:null,ship:null,v:new Float64Array(13)};
const _was=new Float64Array(13);
function glideRead(o){const p=player,c=fishery.pos,b=boat;o[0]=look;o[1]=pitch;o[2]=p.local.x;o[3]=p.local.z;o[4]=p.eye;o[5]=p.jump;o[6]=p.pos.x;o[7]=p.pos.y;o[8]=p.pos.z;o[9]=c.x;o[10]=c.y;o[11]=c.z;o[12]=b.roll;glide.nose=b.pitch}
function glideStep(){
 const G=glide,p=player,b=boat;glideRead(_was);const nose=b.pitch;for(const f of school){const q=f.pos;f.gx=q.x;f.gy=q.y;f.gz=q.z;f.gd=f.dir}
 update(STEP);
 if(player!==p||boat!==b){G.who=null;return}G.who=p;G.ship=b;glideRead(G.v);
 for(let i=0;i<13;i++){const d=G.v[i]-_was[i];G.v[i]=abs(d)<(i<2?.25:.9)?d:0}G.tilt=b.pitch-nose;
}
// k is the share of the last step still to come: 1 right after a step, 0 just before the next.
function glideShift(k){
 const G=glide,p=player,b=boat,V=G.v,c=fishery.pos;if(!k||G.who!==p||G.ship!==b)return;
 look+=V[0]*k;pitch+=V[1]*k;p.local.x+=V[2]*k;p.local.z+=V[3]*k;p.eye+=V[4]*k;p.jump+=V[5]*k;c.x+=V[9]*k;c.y+=V[10]*k;c.z+=V[11]*k;b.roll+=V[12]*k;b.pitch+=G.tilt*k;
 // On foot the camera does this for itself.
 if(p.state!=='foot'){p.pos.x+=V[6]*k;p.pos.y+=V[7]*k;p.pos.z+=V[8]*k}
}
function glideFish(k){
 if(k>0)for(const f of school){const q=f.pos;if(f.gx===undefined||!(k>0))continue;const x=q.x-f.gx,y=q.y-f.gy,z=q.z-f.gz;f.gone=abs(x)+abs(y)+abs(z)<1.5?k:0;f.vx=x;f.vy=y;f.vz=z;f.vd=wrap(f.dir-f.gd);if(!f.gone)continue;q.x-=x*k;q.y-=y*k;q.z-=z*k;f.dir-=f.vd*k}
 else for(const f of school)if(f.gone){const q=f.pos,g=f.gone;f.gone=0;q.x+=f.vx*g;q.y+=f.vy*g;q.z+=f.vz*g;f.dir+=f.vd*g}
}
// Draw one picture alpha of the way through the current step.
function drawBetween(dt,alpha){const k=1-alpha;if(k<=0||glide.who!==player)return draw(dt,alpha);glideShift(-k);glideFish(k);try{draw(dt,alpha)}finally{glideFish(0);glideShift(k)}}
// ---- Compiled shaders. The library throws one away as soon as nothing uses it, so changing rods meant compiling the same four again each time.
// Not the hand-written ones: the library numbers their source anew each time, so an old one is never found again and would only pile up.
const keepShaders=()=>{for(const q of renderer.info.programs)if(!q.kept&&q.type!=='ShaderMaterial'){q.kept=true;q.usedTimes++}};
// Everything in the region, and what may come out later, is compiled behind the loading card. A shader first needed in the middle of play can stop the picture,
// on Windows for a good part of a second.
let readied=0,extras=null;
function readyShaders(){
 const w=water,set=t=>renderer.setRenderTarget(t);
 if(!readied){
  // Every rod in the hand, and the things that otherwise first appear in the middle of a trip. Those are really drawn for a moment, shadows and all.
  // Allocate the journal targets and warm up its output shader behind the load screen.
  const atlas=atlasTargets??=makeAtlasTargets();
  for(const target of Object.values(atlas))set(target);
  set(atlas.output);renderer.render(w.post,camera);set(null);
  readied=1;const kept=[game.rod,game.reel],d=camera.getWorldDirection(vec()),p=extras=group(scene);set(w.raw);
  for(const [i,j]of [[0,0],[2,1],[3,2],[6,3]]){game.rod=i;game.reel=j;fitRod();renderer.compile(rodKit.p,camera,scene);keepShaders()}[game.rod,game.reel]=kept;rodKit.rodId=-1;fitRod();
  for(const o of [fishModel(species[8]),fishModel(species[60]),basketModel(),baitModel()])p.add(o.p||o);{const tooth=std(0xeae4d0,.25);tooth.envMap=surroundings();const o=mesh(p,new T.SphereGeometry(.1,8,6),tooth);o.castShadow=o.receiveShadow=false;
   // Scratches in the paint, which may come at any moment.
   const g=new T.SphereGeometry(.1,8,6);g.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(1),3));mesh(p,g,std(0xffffff,.55,.12,{vertexColors:true,side:T.DoubleSide}),0,0,0,false)}p.traverse(o=>{if(o.isMesh)o.frustumCulled=false});p.position.copy(camera.position).addScaledVector(d,9)
 }
 set(w.raw);renderer.compile(scene,camera);set(w.final);renderer.compile(w.layer,camera);if(w.wakeScene)renderer.compile(w.wakeScene,camera);set(null);renderer.compile(w.post,camera);keepShaders()
}
function clearExtras(){if(extras&&!curtain){extras.removeFromParent();dispose(extras);extras=null}}
// ---- Easing off. If pictures come too slowly for a while the game first draws fewer pixels. If that does not help, the graphics card is not what holds it
// back, and it draws less of what is far away instead. After a calm half minute it tries to go back up, and waits longer each time that turns out too much.
const ease={res:1,far:0,times:[],skip:1.5,bad:0,good:0,patience:30,before:0,last:'',tried:0},farReach=()=>[1,.72,.5][ease.far];
function easeOff(ms){
 const q=ease,T=q.times;if(!prefs.smooth||(!prefs.tuned&&!prefs.limit)||FIXED_SEED||panel||passing||curtain||document.hidden||mode!=='playing'||ms>400)return;
 if(q.skip>0){q.skip-=ms/1000;return}T.push(ms);q.sum=(q.sum||0)+ms;if(q.sum<900||T.length<12)return;
 const goal=max(16.7,prefs.limit?[0,33.4,16.7,16.7,16.7,16.7][prefs.limit]:0),mid=prefs.limit?q.sum/T.length:T.sort((a,b)=>a-b)[T.length>>1],over=mid/goal;T.length=q.sum=0;
 const change=(res,far,what)=>{q.before=mid;q.last=what;q.bad=q.good=0;q.skip=.7;const same=res===q.res;q.res=res;q.far=far;if(!same)resized()};
 if(over>1.22){
  q.good=0;if(++q.bad<2)return;if(q.tried){q.tried=0;q.patience=min(300,q.patience*2)}
  if(q.last==='res'&&mid>q.before*.94&&q.far<2)return change(min(1,q.res+.12),q.far+1,'far');
  if(q.res>.62)return change(max(.6,q.res-(over>1.7?.2:.1)),q.far,'res');if(q.far<2)change(q.res,q.far+1,'far')
 }else{q.bad=0;if(++q.good<q.patience||q.res===1&&!q.far)return;q.tried=1;q.res<1?change(min(1,q.res+.1),q.far,'up'):change(1,q.far-1,'up')}
}
