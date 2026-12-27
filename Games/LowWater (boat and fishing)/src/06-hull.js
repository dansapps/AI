// model, cost, mph, acceleration, turn, length, beam, draft, stability, lateral grip
const craft=[
 ['Aluminum 640',0,62,8.6,1.07,6.4,2.82,.43,1,3.2],
 ['Fishing kayak',290,9,2.4,1.59,4.7,1.02,.14,.76,3.9],
 ['Largemouth Pro',1250,86,11.5,1.31,6.9,2.92,.4,1.11,3.6],
 ['Pontoon',1590,50,6.2,.71,8.1,3.38,.57,1.9,4.6],
 ['Riptide 95',2750,120,15,1.02,8.3,2.98,.59,.89,2.7],
 ['Offshore 32',3600,76,9.5,.65,10.3,3.56,.95,1.42,4.32],
 ['Delta airboat',2030,70,10.5,1.54,6.91,2.79,.16,.94,1.5],
 ['Volt hydrofoil',5450,105,13,.9,7.43,2.98,.55,1.61,2.6],
 ['Ironside crane boat',4600,64,8,.6,12.8,4.3,1.05,1.75,4.6],
 ['Beast Catcher',100000,56,6.6,.44,22,7.2,1.42,2.4,5]
];
const paints=[0x29434a,0x83352c,0x285751,0xcd8033,0x314f85,0xd8dad5,0x1a2026,0x76886a];
function instrument(p){
 let ctx,t=mapTexture(768,320,c=>ctx=c);
 t.minFilter=T.LinearFilter;t.generateMipmaps=false;
 const screen=mesh(p,new T.PlaneGeometry(.68,.286),flat(0xffffff,{map:t}),0,.014,.082,false);
 screen.userData.ctx=ctx;return screen
}
function display(b){
 let s=b.screen;
 if(!s||now-b.disp<.1||dist(camera.position,b.pos)>14)return;
 b.disp=now;
 let c=s.userData.ctx; c.fillStyle='#071215';c.fillRect(0,0,768,320);
 c.strokeStyle='#3b686a';c.lineWidth=7;c.font='bold 27px monospace';c.textAlign='center';
 const label=(v,x,y,color,size)=>{c.fillStyle=color;c.font='bold '+size+'px monospace';c.fillText(v,x,y)};
 for(let i=0;i<2;i++){
  let x=129+i*244,alpha=i?b.rpm/6600:abs(b.speed)/b.max;
  for(let j=0;j<36;j++){
   c.beginPath();c.strokeStyle=j/36<alpha?(j>31?'#ff9a48':'#6cdbca'):'#344d4b';
   c.arc(x,162,96,2.34+j*.132,2.424+j*.132);c.stroke();
  }
  label(i?'RPM':'MPH',x,194,'#9dc6bf',29);label(i?round(b.rpm):round(abs(b.speed)*2.237),x,155,'#f8f0dc',i?44:64)
 }
 label('N   '+String(round((360+b.yaw*180/PI)%360)).padStart(3,'0')+'°',135,34,'#ecba56',29);
 label('FUEL  '+round(game.fuel)+'%',366,34,'#e8c075',27);
 label('DEPTH   '+depthAt(b.pos).toFixed(1)+' m',240,296,'#dbffef',33);
 if(hullOf(b.id)<100)label('HULL  '+round(hullOf(b.id))+'%',251,255,hullOf(b.id)<50?'#ff7a50':'#f0b45a',23);
 if(sonarOn&&$('echo'))c.drawImage($('echo'),500,20,248,278);
 else drawMap(c,500,12,256,287,220,b.pos);
 s.material.map.needsUpdate=true
}
function hullModel(id){
 let root=group(),p=group(root),d=craft[id],scale=group(root),outboards=[],helm,lever,screen,navs=[],spot;
 const kay=id===1,pont=id===3,sport=id===4,off=id===5,work=id===8,ship=id===CATCHER;
 p.removeFromParent();scale.add(p);scale.scale.set(d[6]/2.36,kay?.57:ship?1.85:work?1.38:off?1.29:1,d[5]/6.4);
 const paint=std(paints[game.paint],.34,.29,{side:T.DoubleSide}),trim=std(0xc0c7c7,.39,.42,{side:T.DoubleSide}),stripe=std(0xdb8746,.35,.13,{side:T.DoubleSide});
 const deck=std(0x707371,.91,0,{bumpMap:noiseMap,bumpScale:.011,side:T.DoubleSide});
 const seat=std(0xa37d57,.75),pad=std(0x303739,.76);
 // Half-width and gunwale height along the hull, from the stem aft. The first station is on the centreline, so both sides meet there.
 const stations=kay?Array.from({length:21},(_,i)=>{const z=-3.36+i*.336,k=abs(z)/3.36;return [z,1.18*pow(max(0,1-pow(k,2.1)),.85),.74+.2*k*k*k]}):
  pont?[-3.3,-2.6,-1.55,-.76,1.74,2.86].map(z=>[z,1.13,.74+.06*smoothstep(-z,1.5,3.3)]):
  // A ship's bow is full at the rail and rises toward the stem.
  ship?[[-3.36,0,1.4],[-3.345,.14,1.395],[-3.3,.29,1.375],[-3.23,.44,1.34],[-3.14,.585,1.295],[-3.04,.71,1.245],[-2.88,.85,1.17],[-2.72,.95,1.1],[-2.48,1.05,1.01],[-2.24,1.115,.945],[-1.9,1.16,.88],[-1.55,1.18,.85],[-.76,1.18,.83],[1.74,1.17,.83],[2.76,1.13,.85],[2.86,1.07,.85]]:
  [[-3.36,0,.975],[-3.345,.1,.973],[-3.3,.212,.963],[-3.23,.335,.945],[-3.14,.46,.918],[-3.04,.572,.89],[-2.88,.7,.862],[-2.72,.8,.84],[-2.48,.912,.822],[-2.24,1,.81],[-1.9,1.084,.783],[-1.55,1.139,.76],[-.76,1.18,.74],[1.74,1.16,.71],[2.76,1.091,.717],[2.86,1.013,.717]];
 // The stem leans back below the gunwale. LOCK is the bulkhead where the foredeck ends and the open deck begins.
 const LOCK=kay||pont?0:6,rake=(z,y,H)=>pont?0:(kay?.42:.5)*(pow(max(0,(-1.55-z)/1.81),1.6)-(kay?pow(max(0,(z-1.55)/1.81),1.6):0))*(1-clamp((y+.38)/(H+.38),0,1));
 // How wide the outer skin is at a given height, and which way it faces in plan.
 const skin=(y,H)=>.83+.17*(y+.09)/(H+.09),out=stations.map((v,i)=>{if(!v[1])return [0,Math.sign(v[0])];const a=stations[max(0,i-1)],b=stations[min(stations.length-1,i+1)],x=b[0]-a[0],z=a[1]-b[1],l=hypot(x,z);return [x/l,z/l]});
 function band(a,h,bb,j,m,from=0,lift=0){
  let pos=[],idx=[],uv=[];
  for(let s of [-1,1]){
   for(let i=from;i<stations.length;i++){
    let [z,w,H]=stations[i],n=pos.length/3,y0=h(H,z),y1=j(H,z);
    const k0=lift?skin(y0,H):a,k1=lift?skin(y1,H):bb,[ox,oz]=out[i];pos.push(s*(w*k0+ox*lift),y0,z+rake(z,y0,H)+oz*lift,s*(w*k1+ox*lift),y1,z+rake(z,y1,H)+oz*lift);uv.push(0,z,1,z);
    // Each side is wound its own way, so that every face points outward and takes light and shadow alike.
    if(i>from)s>0?idx.push(n-2,n-1,n,n-1,n+1,n):idx.push(n-2,n,n-1,n-1,n,n+1)
   }
  }
  mesh(p,geometry(pos,idx,uv),m)
 }
 const yy=h=>()=>h;
 band(0,yy(-.38),.83,yy(-.09),trim);
 band(.83,yy(-.09),1,H=>H,paint);
 band(1,H=>H*.646,1,H=>H*.727,stripe,0,.007);
 band(1,H=>H-.1,1,H=>H-.048,trim,0,.007);
 band(1,H=>H,.85,H=>H-.014,trim);
 band(.85,H=>H-.014,.81,yy(.45),trim,LOCK);
 band(.81,yy(.45),0,yy(.45),deck,LOCK);
 if(LOCK){
  // Foredeck over the anchor locker, and the bulkhead that closes it.
  const P=[],I=[],U=[];for(let i=0;i<=LOCK;i++){const [z,w,H]=stations[i],n=i*2;P.push(-w*.85,H-.014,z,w*.85,H-.014,z);U.push(0,z,1,z);if(i)I.push(n-2,n,n-1,n-1,n,n+1)}
  mesh(p,geometry(P,I,U),deck);
  const [z,w,H]=stations[LOCK],zb=z+rake(z,.45,H);mesh(p,geometry([-w*.85,H-.014,z,w*.85,H-.014,z,-w*.81,.45,zb,w*.81,.45,zb],[0,2,1,1,2,3],[0,1,1,1,0,0,1,0]),trim);
  const door=group(p,0,.655,(z+zb)/2+.012);door.rotation.x=-atan2(zb-z,H-.464);cushion(door,deck,0,0,0,.62,.25,.03);box(door,chrome,0,.075,.02,.1,.016,.02);for(const s of [-1,1])box(door,chrome,s*.2,-.11,.017,.07,.03,.012);
  if(id!==2){cleat(p,0,.935,-3.06);box(p,chrome,0,.973,-3.3,.13,.014,.24);for(const s of [-1,1])box(p,chrome,s*.058,1.0,-3.36,.012,.05,.13);cyl(p,rubber,0,1.0,-3.37,.026,.1).rotation.z=PI/2}
 }
 if(!kay)box(p,paint,0,.32,2.841,2.01,.78,.108);
 if(pont){
  // A straight front with a closed gate.
  box(p,paint,0,.45,-3.3,2.26,.72,.05);box(p,stripe,0,.61,-3.33,2.2,.07,.012);box(p,trim,0,.815,-3.3,2.3,.03,.09);box(p,trim,0,.45,-3.332,.86,.6,.014);for(const s of [-1,1]){box(p,chrome,s*.4,.45,-3.345,.018,.56,.012);box(p,chrome,.36,.45+s*.17,-3.35,.09,.03,.012)}
 }
 // A point on the outer skin, for marks and for anything that takes hold of the rail.
 const shell=(s,z,y,lift=.01)=>{let i=1;while(i<stations.length-1&&stations[i][0]<z)i++;const a=stations[i-1],b=stations[i],t=clamp((z-a[0])/(b[0]-a[0]),0,1),w=lerp(a[1],b[1],t),H=lerp(a[2],b[2],t);if(y==='rail')y=H;return vec(s*(w*skin(y,H)+lerp(out[i-1][0],out[i][0],t)*lift),y,z+rake(z,y,H)+lerp(out[i-1][1],out[i][1],t)*lift)};
 // Rub rail and hand rail in one length, round the bow from quarter to quarter.
 const run=k=>[...stations].reverse().map(([z,w,h])=>[w,h,z]).concat(stations.slice(stations[0][1]?0:1).map(([z,w,h])=>[-w,h,z])).map(k),half=k=>s=>stations.map(([z,w,h])=>[s*w,h,z]).map(k);
 for(const [m,r,k]of [[rubber,.048,v=>v],[chrome,.021,([x,y,z])=>[x*.963,y+.029,z]]])pont?[-1,1].forEach(s=>pipe(p,m,half(k)(s),r,false,40)):pipe(p,m,run(k),r,false,150);
 if(!kay&&!pont){
  const front=stations.filter(v=>v[0]<-1.5&&(v[0]<-3.33?v[1]===0:v[1]>.4)).map(([z,w,h])=>[w*.947,h+.247,z+(w?0:.07)]),side=s=>front.slice(1).map(([x,y,z])=>[s*x,y,z]);
  const foot=s=>[[s*1.105,.795,-1.2],[s*1.1,.93,-1.27]];pipe(p,chrome,[...foot(1),...side(1).reverse(),front[0],...side(-1),...foot(-1).reverse()],.019,false,110);
  for(const s of [-1,1])for(const k of [1,4,7]){const [x,y,z]=front[k];cyl(p,chrome,s*x,y-.125,z,.014,.25)}cyl(p,chrome,0,front[0][1]-.125,front[0][2],.014,.25)
 }
 if(pont){pipe(p,chrome,[[-1.09,.8,-1.4],[-1.09,1.05,-1.5],[-1.09,1.09,-3.0],[-1.0,1.09,-3.27],[0,1.09,-3.28],[1.0,1.09,-3.27],[1.09,1.09,-3.0],[1.09,1.05,-1.5],[1.09,.8,-1.4]],.019,false,90);for(const s of [-1,1])for(const [x,z]of [[1.09,-2.2],[1.05,-3.18],[.42,-3.28]])cyl(p,chrome,s*x,.95,z,.014,.28)}
 for(let s of [-1,1]){
  if(!kay)for(let i=0;i<31;i++)ball(p,alloy,s*(1.14-abs(i-13)*.005),.591,-1.49+i*.137,.012,.012,.013);
  if(!kay){
   for(let i of [-1.32,2.39])cleat(p,s*1.006,.766,i);
   box(p,trim,s*.883,.535,1.35,.177,.26,2.32);
   for(let k=0;k<3;k++)cyl(p,rubber,s*.892,.684,1.56+k*.291,.064,.041);
   let side=group(p,s*1.146,.358,.24);side.rotation.y=s*1.57;
   if(!ship)plate(side,game.boatName||'LOWWATER',0,0,0,1.54,.207,'#15252b','#dfd9c4',77)
  }
  const lamp=flat(0x272929);ball(p,lamp,s*(kay?.2:pont?1.09:.578),kay?.87:pont?.84:.916,-3.01,.046,.035,.09);
  navs.push(lamp)
 }
 // The console, posts and hardtop share one frame on the centreline at true scale, whatever the hull. Heights assume a deck at .45.
 const cs=[1,1,1,1.05,1,1.2,1,1,1.2,1.32][id],zc=[0,0,.12,.1,.2,.45,.2,.12,-1.6,.6][id];
 const cab=group(root,0,.45*(scale.scale.y-cs),zc);cab.scale.setScalar(cs);
 const con=group(cab),up=.24,roof=kay||id===6?null:{w:[1.02,0,1.04,1.22,1.05,1.08,0,1.05,1.16,1.5][id],z0:id===3?-1:-.68,z1:id===3?2.3:1.86,y:2.62};
 if(!kay){
  for(let z of [-1.94,2.26]){
   box(p,rubber,0,.451,z,1.51,.057,.813);box(p,deck,0,.49,z,1.47,.046,.78);
   box(p,chrome,0,.518,z+.27,.18,.018,.038)
  }
  // Moulded centre console: painted shell, soft dash, sloped switch panel and flush electronics.
  const dash=group(con,0,up,-.16),soft=std(0x4b5556,.86,0,{bumpMap:noiseMap,bumpScale:.35}),shell=std(0x8d989a,.42,.3),thread=std(0xc58a45,.7);dash.scale.x=.9;
  cushion(con,dark,0,.55,-.18,.68,.24,.54);cushion(dash,paint,0,.8,-.02,.86,.86,.66);cushion(dash,soft,0,1.232,-.03,.94,.12,.74);
  for(const s of [-1,1])pipe(dash,thread,[[s*.4,1.294,.28],[s*.41,1.297,0],[s*.38,1.292,-.33]],.0022,false,16);
  cushion(dash,soft,0,.62,.31,.7,.34,.09);
  const face=group(dash,0,1.12,.325);face.rotation.x=-.34;cushion(face,shell,0,0,-.012,.84,.2,.05);
  const legend=mapTexture(1024,232,c=>{
   c.fillStyle='#141b1d';c.fillRect(0,0,1024,232);for(let i=0;i<5000;i++){c.fillStyle='rgba(255,255,255,.018)';c.fillRect(rand()*1024,rand()*232,rand()*26,1)}
   ['NAV','ANCHOR','LIVEWELL','BILGE','HORN','AUX'].forEach((t,i)=>{const x=54+i*96;c.fillStyle='#050708';c.beginPath();c.roundRect(x-36,44,72,112,9);c.fill();c.strokeStyle='#536064';c.lineWidth=2;c.stroke();const g=c.createLinearGradient(0,48,0,152);g.addColorStop(0,'#3b4548');g.addColorStop(.48,'#20282a');g.addColorStop(.52,'#0f1416');g.addColorStop(1,'#262f31');c.fillStyle=g;c.beginPath();c.roundRect(x-29,50,58,100,7);c.fill();c.fillStyle=i%5===0?'#ffb04a':'#7a5a30';c.fillRect(x-12,62,24,6);c.fillStyle='#d8e2df';c.font='600 17px sans-serif';c.textAlign='center';c.fillText(t,x,186)});
   for(const [x,t]of [[712,'TRIM'],[826,'VOLTS']]){c.fillStyle='#070a0b';c.beginPath();c.arc(x,98,52,0,TAU);c.fill();c.strokeStyle='#8d9a9b';c.lineWidth=5;c.stroke();for(let k=0;k<9;k++){const a=2.4+k*.57;c.strokeStyle=k>7?'#ff7a3c':'#dfe9e4';c.lineWidth=3;c.beginPath();c.moveTo(x+cos(a)*34,98+sin(a)*34);c.lineTo(x+cos(a)*44,98+sin(a)*44);c.stroke()}c.strokeStyle='#ffab4a';c.lineWidth=4;c.beginPath();c.moveTo(x,98);c.lineTo(x+cos(4.4)*33,98+sin(4.4)*33);c.stroke();c.fillStyle='#d8e2df';c.font='600 15px sans-serif';c.fillText(t,x,186)}
   c.fillStyle='#d8e2df';c.fillText('IGNITION',944,186)
  });
  mesh(face,new T.PlaneGeometry(.78,.177),std(0xffffff,.5,.1,{map:legend,emissive:0xffffff,emissiveMap:legend,emissiveIntensity:.22}),0,.004,.0155,false);
  cyl(face,chrome,.332,.026,.02,.021,.014,.021,24).rotation.x=PI/2;box(face,chrome,.332,.026,.034,.007,.03,.018);box(face,orange,.332,-.02,.034,.012,.05,.005);
  const gps=group(cab,0,1.4+up,-.243);gps.rotation.x=-.21;gps.scale.x=.92;
  cushion(gps,rubber,0,0,-.02,.79,.375,.17);screen=instrument(gps);
  for(const y of [-.156,.156])box(gps,alloy,0,y,.066,.7,.004,.004);for(let i=0;i<4;i++)cyl(gps,dark,.366,.085-i*.056,.069,.011,.012,.011,16).rotation.x=PI/2;
  // Liquid compass to port, a mug to starboard.
  const pod=group(dash,-.38,1.305,.12);cyl(pod,rubber,0,.004,0,.058,.034,.05,24);ball(pod,ivory,0,.03,0,.04,.028,.04);for(let i=0;i<12;i++)box(pod,i%3?dark:orange,sin(i*PI/6)*.0405,.03,cos(i*PI/6)*.0405,.003,.016,.003).rotation.y=i*PI/6;ball(pod,std(0xcfe6e4,.03,.1,{transparent:true,opacity:.24,depthWrite:false}),0,.03,0,.054,.048,.054);
  cyl(dash,rubber,.38,1.29,.12,.052,.03,.052,24);cyl(dash,std(0x2f5a55,.45),.38,1.335,.12,.041,.095,.044,24);cyl(dash,0x1b110b,.38,1.38,.12,.039,.006,.039,24);
  // Low wraparound screen. Its edge stays under the horizon from the wheel.
  const glass=std(0xa9d4d4,.06,.2,{transparent:true,opacity:.15,side:T.DoubleSide,depthWrite:false}),foot=[[-.47,1.25,-.02],[-.44,1.25,-.3],[-.3,1.25,-.41],[.3,1.25,-.41],[.44,1.25,-.3],[.47,1.25,-.02]],lip=[[-.47,1.42,.06],[-.45,1.53,-.2],[-.3,1.575,-.29],[.3,1.575,-.29],[.45,1.53,-.2],[.47,1.42,.06]];
  {const P=[],I=[];foot.forEach((a,i)=>{P.push(...a,...lip[i]);if(i)I.push(i*2-2,i*2-1,i*2,i*2-1,i*2+1,i*2)});mesh(dash,geometry(P,I),glass,0,0,0,false)}
  pipe(dash,chrome,lip,.0075,false,40);
  cyl(dash,shell,0,1.04,.42,.058,.2,.07,24).rotation.x=PI/2-.53;
  // Seat built into the front of the console.
  cushion(con,paint,0,.68,-.8,.66,.46,.5);cushion(con,pad,0,.93,-.8,.62,.1,.47);cushion(con,pad,0,1.2,-.575,.58,.38,.09);
  const pivot=group(cab,0,1.084+up,.387);pivot.rotation.x=-.53;
  helm=group(pivot);hoop(helm,soft,0,0,0,.208,.0185);hoop(helm,alloy,0,0,.004,.188,.0045);
  for(let i=0;i<12;i++){const a=i*PI/6;ball(helm,thread,cos(a)*.19,sin(a)*.19,.006,.003,.003,.002)}
  for(let i=0;i<3;i++){const s=group(helm);s.rotation.z=i*TAU/3;limbTube(s,alloy,[[0,-.03,.012],[0,-.1,.006],[0,-.186,0]],[.02,.0125,.0145],12,12);for(const x of [-1,1])ball(s,dark,x*.012,-.062,.017,.004,.004,.003)}
  cyl(helm,dark,0,0,.01,.056,.03,.047,32).rotation.x=PI/2;cyl(helm,brass,0,0,.028,.03,.006,.03,32).rotation.x=PI/2;
  // Matching side pods: throttle to starboard, radio handset to port.
  for(const s of [-1,1]){cushion(con,soft,s*.445,.93+up,.3,.13,.26,.34);box(con,dark,s*.445,1.062+up,.32,.04,.006,.2)}
  const mic=group(con,-.445,1.1+up,.31);cushion(mic,rubber,0,0,0,.055,.05,.13);box(mic,orange,0,.026,.03,.02,.006,.02);
  pipe(con,rubber,Array.from({length:26},(_,i)=>[-.475+.014*cos(i*1.6),1.08+up-.2*sin(i/25*PI),.24-.1*i/25+.014*sin(i*1.6)]),.0045,false,110);
  lever=group(cab,.445,1.05+up,.34);
  limbTube(lever,alloy,[[0,0,0],[0,.1,0],[0,.175,0]],[.017,.012,.014],12,10);limbTube(lever,soft,[[-.055,.187,0],[0,.187,0],[.055,.187,0]],[.019,.0205,.019],16,12);box(lever,orange,-.056,.187,.012,.006,.012,.012);
  // Leaning post behind the skipper, with the cooler under it.
  const lean=1.68;
  cushion(con,ivory,0,.66,lean,.66,.4,.4);cushion(con,trim,0,.87,lean,.69,.06,.43);box(con,dark,0,.84,lean-.205,.12,.03,.02);
  cushion(con,pad,0,1.19,lean,.88,.13,.34);cushion(con,seat,0,1.245,lean-.01,.8,.05,.28);cushion(con,pad,0,1.5,lean+.2,.86,.26,.08);cushion(con,seat,0,1.5,lean+.165,.76,.18,.04);
  for(const s of [-1,1]){pipe(con,chrome,[[s*.4,.46,lean-.14],[s*.42,.85,lean-.1],[s*.42,1.14,lean-.02]],.02);pipe(con,chrome,[[s*.4,.46,lean+.2],[s*.43,.9,lean+.2],[s*.43,1.5,lean+.22]],.02)}
  pipe(con,chrome,[[-.43,1.5,lean+.235],[-.4,1.645,lean+.25],[0,1.655,lean+.25],[.4,1.645,lean+.25],[.43,1.5,lean+.235]],.017,false,40);
  if(roof)hardtop(con,roof,{paint,trim,id,lean});
  for(let i=0;i<5;i++)hoop(p,ropeMat,0,.482+i*.021,pont?-2.72:-2.56,.155+i*.009,.014).rotation.x=1.571;
  for(const s of [-1,1]){
   cyl(p,rubber,s*.892,.69,2.36,.05,.05);
   if(id!==6){box(p,trim,s*.72,.12,3.06,.52,.05,.36);box(p,rubber,s*.72,.148,3.06,.46,.008,.3);rod(p,alloy,[s*.72,-.12,2.9],[s*.72,.1,3.16],.018)}
   if(!roof){cyl(p,alloy,s*.982,1.193,2.592,.014,1.046);cyl(p,s<0?ivory:orange,s*.982,1.741,2.592,.032,.06)}
  }
  if(id===2){rod(p,dark,[0,.98,-2.7],[0,1.03,-3.42],.05);cyl(p,dark,0,.7,-3.46,.045,.86);ball(p,dark,0,1.12,-3.46,.09,.07,.14)}
  if(pont)for(let x of [-.86,.86]){cyl(p,trim,x,.064,-.26,.289,6.3).rotation.x=PI/2;ball(p,trim,x,.064,-3.41,.289,.289,.42)}
  if(id===7)for(let z of [-1.69,1.86]){
   box(p,metalFoil(),0,-.59,z,.091,1.04,.23);box(p,paint,0,-1.074,z,2.41,.06,.36)
  }
  for(let x of ship?[]:off||sport||work?[-.435,.435]:[0]){
   const motor=group(scale,x,0,3.025);outboards.push(motor);if(work)motor.scale.set(.8,1,.72);else if([0,2,4,7].includes(id))motor.scale.x=d[5]/6.4/(d[6]/2.36);
   if(id===6){
    hoop(motor,dark,0,1.58,-.64,1.16,.053);
    for(let i=0;i<18;i++){let s=group(motor,0,1.58,-.57);s.rotation.z=i*PI/9;box(s,alloy,0,.558,0,.012,1.12,.015)}
    const blade=group(motor,0,1.58,-.64);for(let i=0;i<3;i++)box(blade,dark,0,0,0,.11,2.14,.061).rotation.z=i*PI/3;
    motor.userData.blade=blade;break
   }
   cyl(motor,dark,0,.11,0,.092,1.34,.191);
   ball(motor,dark,0,.841,.045,.346,.408,.431);
   cyl(motor,rubber,0,.813,.05,.337,.432,.341,32).scale.z=1.26;
   cyl(motor,alloy,0,.757,.05,.343,.045,.343,32).scale.z=1.26;
   plate(motor,String(craftPower[id]),0,.939,.485,.298,.124,'#10171c','#e9ece6',86);
   ball(motor,alloy,0,-.463,0,.096,.096,.31);box(motor,dark,0,-.293,0,.38,.041,.456);
   for(let i=0;i<3;i++){let blade=group(motor,0,-.469,.231);blade.rotation.z=i*TAU/3;ball(blade,chrome,0,.117,0,.067,.127,.031).rotation.y=.58}
  }
 }else{
  const bench=group(p);{
   const y=.789,z=1,ww=1.24;cyl(bench,alloy,0,.59,z,.059,.319);cyl(bench,alloy,0,.465,z,.194,.035);box(bench,pad,0,y-.067,z,ww,.137,.53);
   for(let j=0;j<6;j++)box(bench,seat,-ww*.409+j*ww*.164,y+.014,z,ww*.161,.083,.482);
   box(bench,pad,0,y+.165,z+.226,ww,.405,.114).rotation.x=.17;box(bench,seat,0,y+.184,z+.151,ww*.87,.301,.061).rotation.x=.17
  }
  lever=group(scale,0,1.46,.4);rod(lever,rubber,[-2.49,0,0],[2.49,0,0],.042);
  for(let s of [-1,1])ball(lever,orange,s*2.56,0,0,.67,.196,.043);
  cyl(p,rubber,0,.62,-1.62,.3,.04,.27,30);cyl(p,dark,0,.645,-1.62,.24,.02,.23,30);
  for(const z of [-1.0,-.72])for(const s of [-1,1])pipe(p,rubber,[[s*.62,.62,z],[0,.68,z+.14],[-s*.62,.62,z+.28]],.012);
  for(const s of [-1,1])rod(p,dark,[s*.72,.55,1.75],[s*.9,1.15,1.95],.05,.055,14)
 }
 // Skipper's hands, in true scale whatever the hull size.
 const pilot=group(root),grips=[-1,1].map(s=>makeHand(pilot,s));pilot.visible=false;
 const crane=work?craneModel(root,.45*scale.scale.y):null;if(work)workDeck(root,.45*scale.scale.y,d);const net=ship?catcherGear(root,.45*scale.scale.y,d):null;
 // What a fishing line can touch, in the boat's own frame: the rail all the way round, then the things standing inside it, each with its top and underside.
 const [sx,sy,sz]=scale.scale.toArray(),mark=(x0,x1,z0,z1,low,high)=>makeRing([[x0,z0],[x1,z0],[x1,z1],[x0,z1]].map(([x,z])=>vec(x,high,z)),low),rail=pont?-1.46:-1.27,edge=[],motorW=(off||sport||work?.84:.4)*(work?.86:1);
 {
  // Seen from above the outline has to bulge everywhere, so it is stretched tight over the stations. Heights follow the gunwale, and step up where the hand rail begins.
  const raw=[...(pont?[[-3.87,1.18]]:[[stations[0][0]-.09,.075]]),...stations.map(([z,w])=>[z,w+(work?.17:.075)]),...(kay?[]:id===6?[[2.93,stations.at(-1)[1]+.075]]:[[3.27,1.02],[3.66,motorW]])],hull=[];
  for(const q of raw){while(hull.length>1){const [a,b]=hull.slice(-2);if((b[1]-a[1])*(q[0]-a[0])>(q[1]-a[1])*(b[0]-a[0]))break;hull.pop()}hull.push(q)}
  const across=z=>{let i=1;while(i<hull.length-1&&hull[i][0]<z)i++;const a=hull[i-1],b=hull[i];return lerp(a[1],b[1],clamp((z-a[0])/(b[0]-a[0]),0,1))},top=z=>{if(pont&&z<-3.42)return .4;let i=1;while(i<stations.length-1&&stations[i][0]<z)i++;const a=stations[i-1],b=stations[i];return lerp(a[2],b[2],clamp((z-a[0])/(b[0]-a[0]),0,1))+(!kay&&z<=rail?pont?.36:.285:.075)+(id!==6&&z>3?z>3.5||off||sport||work?.5:.08:0)+(ship?.03:0)};
  for(const z of [...new Set([...hull.map(v=>v[0]),...(kay?[]:[rail,rail+.12]),...(pont?[-3.46,-3.4]:[])])].sort((a,b)=>a-b))edge.push([across(z)*sx,top(z)*sy,z*sz])
 }
 const rings=[makeRing([...edge.map(([x,y,z])=>vec(x,y,z)),...[...edge].reverse().map(([x,y,z])=>vec(-x,y,z))])],lift=.45*(sy-cs),cabin=(x,z0,z1,low,high,x0=-x)=>rings.push(mark(x0*cs,x*cs,zc+z0*cs,zc+z1*cs,lift+low*cs,lift+high*cs));
 if(!kay){
  // Blocks must not reach into one another: a line that lies on one of them inside the next would be led through that. On the ship the posts are part of the console.
  const mid=ship?.6:.5;cabin(mid,-1.06,.5,.3,ship?1.9:1.84);cabin(mid,1.42,1.98,.3,ship?1.9:1.72);
  if(roof){cabin(roof.w+.03,roof.z0-.03,roof.z1+.03,roof.y-.06,roof.y+.11);for(const s of [-1,1])for(const z of [-.45,1.69]){const post=(x0,x1,z0,z1,low,high)=>rings.push(mark(min(s*x0,s*x1)*cs,max(s*x0,s*x1)*cs,zc+z0*cs,zc+z1*cs,lift+low*cs,lift+high*cs));if(!ship)post(.45,.55,z-.06,z+.08,0,1.86);post(.48,roof.w-.12,z-.15,z+.13,1.8,roof.y-.02)}}
  if(id===6)rings.push(mark(-1.22*sx,1.22*sx,2.14*sz,3.22*sz,.2,2.8*sy));
 }
 if(pont)rings.push(mark(-1.2*sx,1.2*sx,-3.4*sz,-3.2*sz,.3*sy,1.16*sy));
 if(work)rings.push(mark(-.62,.62,CRANE.z-1.1,CRANE.z+.7,.3,4.4));
 if(ship){const y=.45*sy;const both=(x0,x1,z0,z1,high)=>{for(const s of [-1,1])rings.push(mark(min(s*x0,s*x1),max(s*x0,s*x1),z0,z1,y,y+high))};
  // Platform with its rail, the locker behind it, drum and struts, and in pairs the booms, the winches and the legs of the gantry.
  rings.push(mark(-1.86,1.86,GUN.z-1.68,GUN.z+3.6,y,y+2.42),mark(-3.36,3.36,GANTRY.z-2.7,GANTRY.z+.95,y,y+3.1));both(2.94,3.66,.72,1.72,12);both(1.8,3.3,3.75,5.1,1)}
 batch(p);batch(con);if(helm)batch(helm);batch(lever);
 spot=new T.SpotLight(0xffedc2,0,93,.53,.55,1.46);spot.position.set(0,1.36,-3.32);spot.target.position.set(0,-1,-18);scale.add(spot,spot.target);
 return {root,scale,shell,rings,marks:null,pilot,grips,helm,lever,screen,navs,spot,outboards,crane,net,load:0,disp:-1,deck:.45*scale.scale.y,
  // Where the skipper stands, eye height above the deck, and the floor space the console and leaning post take up.
  seatZ:kay?d[5]*.187:zc+1.17*cs,eye:kay?1.11:1.58*cs,roof,cs,zc,
  block:kay?null:{w:.5*cs,spans:[[zc-1.06*cs,zc+.5*cs],[zc+1.44*cs,zc+1.96*cs],...(work?[[CRANE.z-.62,CRANE.z+.62]]:[])]},
  // How far forward and aft one can walk. On the ship the platform and the drum are in the way.
  walk:ship?[GUN.z+4.35,GANTRY.z-4.3]:null}
}
function metalFoil(){return alloy}
const craftPower=[115,0,250,90,450,350,0,300,600,1800];
// Hardtop on four posts. Rounded, slightly crowned, with rod holders along the back.
function hardtop(p,{w,z0,z1,y},{paint,trim,id,lean}){
 const zm=(z0+z1)/2,hl=(z1-z0)/2,A=64,rings=[0,.45,.8,.93,.985,1],plan=(r,j)=>{const a=j/A*TAU,c=cos(a),s=sin(a),k=r/pow(pow(abs(c),5)+pow(abs(s),5),.2);return [w*c*k,zm+hl*s*k]};
 const skin=(m,h,up)=>{const P=[],I=[];rings.forEach((r,i)=>{for(let j=0;j<=A;j++){const [x,z]=plan(r,j);P.push(x,h(r),z);if(i&&j<A){const n=i*(A+1)+j,q=n-A-1;up?I.push(q,q+1,n,n,q+1,n+1):I.push(q,n,q+1,n,n+1,q+1)}}});return mesh(p,geometry(P,I),m)};
 skin(ivory,r=>y+.075-.03*r*r-.045*smoothstep(r,.9,1),true);
 skin(std(0xdfe0d8,.85,0,{emissive:0x8fa3a8,emissiveIntensity:.16,side:T.DoubleSide}),r=>y-.018+.018*smoothstep(r,.9,1));
 pipe(p,paint,Array.from({length:A},(_,j)=>{const [x,z]=plan(1,j);return [x,y+.012,z]}),.021,true,A*2);
 for(const s of [-1,1]){
  pipe(p,chrome,[[s*.47,.46,-.42],[s*.485,1.2,-.43],[s*.5,1.75,-.5],[s*(w-.2),y-.12,-.5],[s*(w-.17),y-.02,-.52]],.021,false,40);
  pipe(p,chrome,[[s*.47,.46,lean+.02],[s*.49,1.3,lean+.04],[s*.51,1.85,lean+.02],[s*(w-.2),y-.12,lean-.1],[s*(w-.17),y-.02,lean-.14]],.021,false,40);
  pipe(p,chrome,[[s*(w-.17),y-.035,z0+.2],[s*(w-.17),y-.035,z1-.2]],.016,false,2);
  // Whip antennas and a pair of small deck lights.
  rod(p,ivory,[s*(w-.1),y+.02,z1-.35],[s*(w-.02),y+(id===5?2.1:1.35),z1+.12],.011,.004);cyl(p,dark,s*(w-.1),y+.05,z1-.35,.022,.09);
  cushion(p,dark,s*(w-.34),y+.09,z0+.1,.16,.05,.07);mesh(p,unitBox,litGlass,s*(w-.34),y+.09,z0+.062,false).scale.set(.12,.026,.006)
 }
 for(const z of [-.52,lean-.14])pipe(p,chrome,[[-(w-.17),y-.035,z],[w-.17,y-.035,z]],.016,false,2);
 // Four rods stowed in the holders.
 for(const [i,x]of [-.6,-.22,.22,.6].entries()){const h=x*w,z=z1-.03,look=[0x9c4a2c,0x2c5e63,0x2c5e63,0x9c4a2c][i];rod(p,alloy,[h,y-.12,z-.05],[h,y+.19,z+.06],.026);rod(p,dark,[h,y-.05,z-.026],[h,y+.42,z+.14],.013);rod(p,look,[h,y+.42,z+.14],[h*1.04,y+1.9,z+.62],.007,.0025);cyl(p,brass,h,y+.27,z+.02,.036,.05).rotation.z=PI/2}
 cyl(p,alloy,0,y+.16,.5,.011,.22);cyl(p,ivory,0,y+.29,.5,.028,.06);
 if(id===8||id===CATCHER)for(const s of [-1,1])for(let i=0;i<3;i++){cushion(p,dark,s*(.2+i*.25),y+.12,z0+.12,.2,.1,.1);mesh(p,unitBox,craneFinish().flood,s*(.2+i*.25),y+.12,z0+.066,false).scale.set(.15,.06,.008)}
 if(id===5||id===4||id===8||id===CATCHER){cyl(p,ivory,0,y+.17,.05,.25,.17,.23,32);cyl(p,dark,0,y+.09,.05,.12,.06)}
}

// Keep both hands on whatever steers this boat: wheel and throttle, or the paddle shaft.
function poseHands(b){
 if(handsOnLevers(b)||handsOnGun(b)){b.pilot.visible=true;return}
 b.pilot.visible=helm()&&view===0&&!photo;if(!b.pilot.visible)return;
 b.root.updateMatrixWorld(true);const eye=vec(0,b.deck+b.eye,b.seatZ);
 // o is what is held, p a point on it, f the way the thumb points along it and n the way the palm faces, all in its own frame.
 const hold=(h,grip,o,p,f,n,elbow)=>{seatBar(h,grip,b.root.worldToLocal(o.localToWorld(p)),f.normalize().applyQuaternion(o.quaternion),n.applyQuaternion(o.quaternion));if(h.pose!==grip.pose)poseHand(h,grip.pose);aimArm(h,elbow.add(eye).sub(h.g.position).applyQuaternion(h.g.quaternion.clone().invert()))};
 if(b.id===1){
  for(const s of [-1,1])hold(b.grips[s<0?0:1],barGrip(24,{tilt:16,thumb:'over'}),b.lever,vec(s*.36/b.scale.scale.x,0,0),vec(-s,0,0),vec(0,-.78,-.62),vec(s*.36,-.5,.1))
 }else{
  const pivot=b.helm.parent,turn=b.helm.rotation.z,a=2.72+(turn<0?-.3:.5)*(1-exp(-abs(turn)*1.6)),c=cos(a),s=sin(a);
  hold(b.grips[0],barGrip(19.5*b.cs,{tilt:18,thumb:'over'}),pivot,vec(c*.208,s*.208,0),vec(s,-c,0),vec(-.66*c,-.66*s,-.75),vec(-.34,-.62,.02));
  hold(b.grips[1],barGrip(20.5*b.cs,{tilt:14,thumb:'over'}),b.lever,vec(0,.187,0),vec(-1,0,0),vec(0,-.86,-.5),vec(.44,-.56,.06))
 }
}
