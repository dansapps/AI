// The landmark pages of the journal. Every place that is found is written down with the day and the hour, and a photograph is taken of it at that moment. The pictures
// are kept in the browser's database, apart from the saves, which would soon be too large with them.
const placeBook={queue:new Map(),pending:new Map(),shots:new Map(),born:0,db:null,view:-1,clock:0},SHOT={w:448,h:252};let journalTab='places';
const shotStore=()=>placeBook.db??=new Promise((ok,no)=>{const q=indexedDB.open('lowwater-places',1);q.onupgradeneeded=()=>q.result.createObjectStore('shots',{keyPath:'key'});q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
const shotDo=async(way,fn)=>{const db=await shotStore();return new Promise((ok,no)=>{const t=db.transaction('shots',way),q=fn(t.objectStore('shots'));t.oncomplete=()=>ok(q?.result);t.onerror=t.onabort=()=>no(t.error)})};
const kept=()=>slot>0&&!FIXED_SEED;
// The pictures of this career, and nothing else: those of careers that no longer exist are thrown away here.
async function openAtlas(){
 if(placeBook.born===game.born)return;const born=placeBook.born=game.born;placeBook.queue.clear();placeBook.shots.clear();placeBook.view=-1;if(!kept())return;
 try{
  const alive=[1,2,3].map(i=>readSlot(i)?.born),all=await shotDo('readonly',s=>s.getAll());if(game.born!==born||placeBook.born!==born)return;for(const v of all)if(v.born===game.born)placeBook.shots.set(v.id,v.src);
  const dead=all.filter(v=>v.born!==game.born&&!alive.includes(v.born));if(dead.length)await shotDo('readwrite',s=>{for(const v of dead)s.delete(v.key)});if(panel==='journal')show('journal')
 }catch{}
}
const placeIds=r=>[...Array.from({length:9},(_,i)=>r*10+i),...placeTable[r].map((_,k)=>100+r*20+k)],knownId=v=>Number.isInteger(v)&&(v>=0&&v<60&&v%10<9||v>=100&&v<220&&v%20<9),regionOf=id=>id<100?floor(id/10):floor((id-100)/20);
const placeTitle=id=>id<100?featureNames[regionOf(id)][id%10]:placeTable[regionOf(id)][(id-100)%20][2],allPlaces=()=>placeTable.length*9+54;
const foundIn=r=>placeIds(r).filter(i=>game.discovered.includes(i)).length;
function foundPlace(l){
 const far=l.id>=100,cash=far?240:89,xp=far?130:68;game.discovered.push(l.id);game.places[l.id]=[game.day,+game.hour.toFixed(2)];game.money+=cash;game.xp+=xp;placeBook.queue.set(l.id,l);
 announce(l.name+'   ·   Written in your journal   ·   +$'+cash+'  +'+xp+' XP',4);sfx('win');
 if(l.id%10===3&&!far){if(!game.owned.lure.includes(8))game.owned.lure.push(8);announce('Found a Glacier spoon and a journal entry  ·  J',5)}
 const n=foundIn(region),all=placeIds(region).length;if(n===all){const prize=4000+region*1000;game.money+=prize;announce('Every landmark in these waters is on your chart   ·   +$'+prize.toLocaleString('en-US'),6);sfx('rare')}
 if(game.waypoint?.name===l.name)game.waypoint=null;save()
}
// Twice a second: is there anything new here, or a place without a picture?
function survey(){
 openAtlas();const l=nearest(),d=dist(l,player.pos);if(d>=l.radius)return;
 if(!game.discovered.includes(l.id))return foundPlace(l);if(!placeBook.shots.has(l.id)&&!placeBook.pending.has(game.born+':'+l.id)&&d<l.radius*.8)placeBook.queue.set(l.id,l)
}
// How far back to stand and how high to look, by kind and for the nine old places of every region.
const vantage=l=>({rig:[66,17],bridge:[92,8],mast:[66,24],stacks:[84,16],wreck:[46,5],crane:[66,13],pens:[56,3],bones:[50,4],buoys:[34,2.5],beacon:[46,12],chapel:[44,8],statue:[34,5],plane:[38,4],stilts:[42,4],henge:[34,4]}[l.kind]||[[44,5],[52,4],[52,14],[26,4],[58,14],[150,14],[54,4],[40,4],[60,4]][l.id%10]);
// One small set of render targets for all landmarks. The player's framebuffer
// and its reflection stay intact while the GPU copies out the photograph.
let atlasTargets;
function makeAtlasTargets(){
 const {w,h}=SHOT;
 return {
  raw:new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(w,h,T.UnsignedIntType)}),
  refl:new T.WebGLRenderTarget(w/2,h/2,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}),
  final:new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false}),
  output:new T.WebGLRenderTarget(w,h,{depthBuffer:false,colorSpace:T.SRGBColorSpace})
 }
}
function surveyShot(){
 const {queue,pending}=placeBook;
 if(!queue.size||panel||mode!=='playing'||under||passing||curtain||showcase||!idle()||tempo<.98||lurking())return;
 const l=queue.values().next().value,id=l.id,born=game.born,key=born+':'+id,store=kept();
 queue.delete(id);
 if(!landmarks.includes(l)||pending.has(key)||placeBook.shots.has(id))return;
 const job=capturePlace(l).then(src=>{
  if(game.born===born&&placeBook.born===born){
   placeBook.shots.set(id,src);
   if(panel==='journal'&&journalTab==='places')show('journal')
  }
  if(store)return shotDo('readwrite',s=>s.put({key,born,id,src})).catch(()=>{})
 }).catch(e=>console.warn('Journal picture unavailable',e)).finally(()=>pending.delete(key));
 pending.set(key,job)
}
async function capturePlace(l){
 const [far,y]=vantage(l),eye={p:camera.position.clone(),q:camera.quaternion.clone(),f:camera.fov},from=l.id<100&&l.id%10===0?.25:angle(l,player.pos);let best=-1e9,at=vec();
 // From the side the boat came from, as long as nothing stands in the way.
 for(let i=0;i<13;i++){const a=from+(i%2?1:-1)*ceilTo(i/2)*.3,q=vec(l.x+sin(a)*far,0,l.z-cos(a)*far);let block=0;for(let t=.12;t<.8;t+=.08)block=max(block,terrain(lerp(q.x,l.x,t),lerp(q.z,l.z,t))-4);const g=terrain(q.x,q.z),s=-ceilTo(i/2)*.6-max(0,block)*1.4-max(0,g)*.5;if(s>best){best=s;at.copy(q).setY(max(2.4+far*.05,g+3.4))}}
 const w=water,u=w.uniforms,A=atlasTargets??=makeAtlasTargets(),{w:width,h:height}=SHOT;
 const aspect=camera.aspect,visible=camera.visible,previous=renderer.getRenderTarget(),mp=u.uMP.value.clone();
 const values={uRaw:A.raw.texture,uDepth:A.raw.depthTexture,uMirror:A.refl.texture,uFrame:A.final.texture,
  uFX:new T.Vector4(1,0,0,0),uSize:new T.Vector2(width,height),uPx:2*Math.tan(52*PI/360)/height,uWet:0,uSoft:0,uUnder:0,uLook:0,uDeep:0};
 const saved={},pixels=new Uint8Array(width*height*4),dark=night>.4;
 try{
  for(const k in values){saved[k]=u[k].value;u[k].value=values[k]}
  w.layer.background=A.raw.texture;
  camera.visible=false;camera.position.copy(at);camera.lookAt(l.x,y,l.z);camera.fov=52;camera.aspect=width/height;
  camera.updateProjectionMatrix();camera.updateMatrixWorld();cull(true);
  u.uLook.value=camera.getWorldDirection(vec()).y;u.uDeep.value=-at.y;
  renderLake(A,true);renderer.setRenderTarget(A.output);renderer.render(w.post,camera)
 }finally{
  renderer.setRenderTarget(previous);w.layer.background=w.raw.texture;u.uMP.value.copy(mp);
  for(const k in saved)u[k].value=saved[k];
  camera.visible=visible;camera.position.copy(eye.p);camera.quaternion.copy(eye.q);camera.aspect=aspect;camera.fov=eye.f;
  camera.updateProjectionMatrix();camera.updateMatrixWorld();cull(true)
 }
 if(renderer.readRenderTargetPixelsAsync)await renderer.readRenderTargetPixelsAsync(A.output,0,0,width,height,pixels);
 else renderer.readRenderTargetPixels(A.output,0,0,width,height,pixels);
 // WebGL rows begin at the bottom. Flip them and brighten night photos.
 const c=document.createElement('canvas');c.width=width;c.height=height;
 const x=c.getContext('2d'),img=x.createImageData(width,height),stride=width*4;
 for(let j=0;j<height;j++)img.data.set(pixels.subarray(j*stride,(j+1)*stride),(height-j-1)*stride);
 if(dark)for(let i=0;i<img.data.length;i++)if(i%4!==3)img.data[i]=img.data[i]*1.84-6;
 x.putImageData(img,0,0);
 return new Promise((resolve,reject)=>c.toBlob(blob=>{
  if(!blob)return reject(Error('JPEG encoding failed'));
  const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(blob)
 },'image/jpeg',.74))
}
// ---- The pages.
const farAway=d=>d<950?round(d/10)*10+' m':(d/1000).toFixed(1)+' km',whenFound=id=>{const v=game.places[id];return v?'Day '+(v[0]+1)+', '+hourText(v[1]):'Before this journal was kept'};
function placeCard(id){
 const here=regionOf(id)===region,l=here&&landmarks.find(l=>l.id===id),known=game.discovered.includes(id),shot=placeBook.shots.get(id);
 if(!known){
  const from=l&&landmarks[0],hint=l?l===landmarks[1]||l===landmarks[2]?'On every chart of these waters':'Somewhere to the '+compassWay(angle(from,l))+', '+farAway(dist(from,l))+' from the marina':'Not found yet';
  return `<div class="cell place blank"><div class="shot"><span>?</span></div><div class="tale"><h3>Uncharted</h3><p>${hint}</p></div>${l?btn('marker:'+landmarks.indexOf(l),'Mark on the map'):''}</div>`
 }
 return `<div class="cell place"><div class="shot">${shot?`<img alt="${esc(placeTitle(id))}" src="${shot}">`:'<span class="soon">No picture yet. Go back there and one is taken.</span>'}</div><div class="tale"><small>${whenFound(id)}${l?'   ·   '+farAway(dist(player.pos,l))+' away':''}</small><h3>${placeTitle(id)}</h3><p>${placeText(id)}</p></div>${l?btn('marker:'+landmarks.indexOf(l),'Mark on the map'):''}</div>`
}
function placesPage(){
 openAtlas();const r=placeBook.view<0?region:placeBook.view,ids=placeIds(r),n=foundIn(r),total=game.discovered.filter(knownId).length;
 return `<div class="tabs waters">${regionData.map((v,i)=>btn('waters:'+i,v[0]+'<small>'+foundIn(i)+' / '+placeIds(i).length+'</small>',i===r?'chosen':'')).join('')}</div>`+
  `<p class="blurb">${n===ids.length?'You have found every landmark in these waters.':n?'Found '+n+' of '+ids.length+' in these waters, '+total+' of '+allPlaces()+' altogether.':'Nothing found in these waters yet.'} Come near one and it is written down here, with a photograph. Finding all of them in one water pays extra.</p>`+
  `<div class="grid places">${[...ids].sort((a,b)=>game.discovered.includes(b)-game.discovered.includes(a)).map(placeCard).join('')}</div>`
}
// ---- The chart can be looked at more closely: the wheel zooms in on the place under the pointer.
const chartView={span:CHART.span,x:CHART.x,z:CHART.z};
function paintMap(){const c=$('map')?.getContext('2d');if(!c)return;c.clearRect(0,0,720,720);drawMap(c,0,0,720,720,chartView.span,chartView)}
function chartPoint(e){const r=e.target.getBoundingClientRect(),V=chartView;return {x:V.x+((e.clientX-r.left)/r.width-.5)*V.span,z:V.z+((e.clientY-r.top)/r.height-.5)*V.span}}
function zoomMap(e){
 const V=chartView,q=chartPoint(e),s=clamp(V.span*(e.deltaY>0?1.28:.78),420,CHART.span),k=s/V.span,edge=(CHART.span-s)/2;V.x=clamp(q.x+(V.x-q.x)*k,CHART.x-edge,CHART.x+edge);V.z=clamp(q.z+(V.z-q.z)*k,CHART.z-edge,CHART.z+edge);V.span=s;paintMap()
}
