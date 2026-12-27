// Landmarks out on the big water: fifteen kinds of place, of which every region has nine, with a name and a story of its own. The table says what stands where; the
// builders below put it up, on a rock, a shoal, the shore or straight out of deep water.
const placeSpots={a:[-420,-800],b:[560,-860],c:[-1010,-1480],d:[1060,-1400],e:[-620,-2560],f:[700,-2480],g:[-1330,-2250],h:[1340,-2200],i:[200,-3000]};
// kind, where (a letter for a spot on the water, a number for a bearing from the middle of the lake to the shore), name, what the journal says about it
const placeTable=[[
 ['chapel','a','The Drowned Chapel','Only the steeple and the ridge of the roof are left above the water. On still nights the bell rings, and there is no rope.'],
 ['bridge','g','The Broken Span','The valley road crossed here before the water came. The middle went first. Divers never found the pieces.'],
 ['wreck','b','The Maribel','A timber freighter, forty metres long. Her plates are bent outward from below, as if she had been bitten.'],
 ['rig','f','Survey Platform 3','Built to measure how deep it is. The last entry in the log says that the bottom moved.'],
 ['pens','e','The Trout Pens','A fish farm once. All six nets were torn open in one night, from the inside of the lake.'],
 ['mast','h','Relay Mast','The red lamp still works. Nobody knows who pays for the power.'],
 ['henge',112,'The Ring Stones','Older than the town. The widest gap points at the deepest part of the lake.'],
 ['beacon','i','North Light','The keeper wrote down every boat that passed. On the last page there is only one word: under.'],
 ['bones',297,'The Ribs','Ribs as high as a house, on a beach far from any sea. The grooves in them were made by suckers.']
],[
 ['plane','a','Flight 417','A mail plane that came down in fog. The letters were delivered. The crew was not found.'],
 ['beacon','b','Frozen Light','It burns whale oil, or did. The barrels in the cellar are still full.'],
 ['statue','c','The Watcher','Nobody knows who cut it. It looks at one place on the water, and the ice never closes there.'],
 ['stacks','d','The Ice Gate','Boats pass between the pillars without a word. It is bad luck to be loud here.'],
 ['wreck','e','The Nordlys','She was frozen in for a winter. In spring she was lying on her side, a mile from where they had left her.'],
 ['rig','f','Drill Camp Zero','They drilled through ice, then water, then ice again. Then something pushed the drill back up.'],
 ['mast','h','Station K2','A weather station. Its needle jumps at the same hour every night, and there is no wind.'],
 ['chapel','i','Saint Olav’s','A boatmen’s church. The names on the wall end in the year when the water rose.'],
 ['bones',297,'The Frozen Giant','The glacier let go of it a few summers ago. There is still skin on the jaw, and a harpoon behind the eye.']
],[
 ['stilts','a','Stilt Town','Eleven families lived here. They left the lamps burning, so that something would keep looking the other way.'],
 ['plane','b','The Crop Duster','The pilot walked home. He never told anyone why he had been flying so low over the water.'],
 ['statue','c','Mother of Roots','The swamp folk leave bread at her feet. In the morning it is gone, and the mud is wet.'],
 ['wreck','d','The Delta Queen','A river steamer with forty cabins. The band played on until she touched the bottom.'],
 ['pens','e','The Gator Farm','The fence was meant to keep them in. It was bent from outside.'],
 ['chapel','f','Mission Church','The pews float against the ceiling. You can hear them knock.'],
 ['bridge','g','The Railroad Trestle','The night freight is still listed as late.'],
 ['mast','h','Radio Bayou','It sent dance music all night. Now and then an old set in the swamp still picks it up.'],
 ['crane',22,'Dredger Nine','It dug the channel until its bucket came up empty, with half of its teeth gone.']
],[
 ['plane','a','The Silver Arrow','A racing seaplane, still shining. The clock on the panel stopped at the record.'],
 ['statue','c','The Sleeping Face','From the east it is a rock. From the west it is a face, and some evenings its eyes are open.'],
 ['stacks','d','The Twins','The gap is wide enough for any boat ever built. The scratches on both sides are higher than a mast.'],
 ['rig','f','The Dry Well','They were looking for oil and found salt water, four hundred miles from the sea.'],
 ['bridge','g','Santa Rosa Bridge','Blown up by mistake, the company said. Nobody asked what they had been aiming at.'],
 ['mast','h','Canyon Relay','The guard kept a list of echoes. One of them was not his.'],
 ['henge',250,'The Painted Stones','Every stone shows the same fish. On each one it is a little nearer to the boat.'],
 ['bones',297,'The Fossil','A sea monster, turned to stone. It has a second set of teeth in its stomach, and they are not its own.'],
 ['crane',112,'The Ore Loader','It filled a barge every hour. The last barge is still on the chain, far down.']
],[
 ['wreck','a','The Ivory Tern','A trawler. Her net was still out when they found her, and it had been pulled, not dragged.'],
 ['beacon','b','Skerry Light','Two short, one long. That is not in any list of signals.'],
 ['buoys','c','The Buoy Graveyard','The current brings them here from up and down the coast. Some have been bitten.'],
 ['stacks','d','The Needles','Seabirds nest on every ledge but the lowest ones.'],
 ['pens','e','The Salmon Rings','Sixty thousand fish were gone in a minute and a half. The camera shows one eye.'],
 ['rig','f','Platform Kestrel','Shut down after the crew asked to be taken off. All of them, on the same day.'],
 ['chapel','i','Sailors’ Chapel','A light is lit here for every boat that is late. Three are still burning.'],
 ['bones',250,'Whalefall Beach','It washed ashore dead, and it was the smaller one.'],
 ['crane',112,'The Whaling Station','They took nine in a season. In the tenth year something took the boats.']
],[
 ['wreck','a','The Cassandra','A research ship. She sent the same position for six days while she sank straight down.'],
 ['statue','b','The Drowned King','The crown was added later, by other hands. The stairs behind him go down.'],
 ['buoys','c','The Listening Line','Microphones, one every hundred metres down. The last one was switched off by order.'],
 ['stacks','d','Black Gate','The rock is warm. The water between the pillars is not.'],
 ['rig','f','Deep Station Omega','The lift goes to four hundred metres. It comes back up on its own.'],
 ['mast','h','The Antenna Field','It was built to talk to submarines. Something else answered.'],
 ['henge',112,'The Teeth','They are not stones.'],
 ['crane',250,'The Hoist','It could lift a submarine. The hook has been pulled straight.'],
 ['bones',297,'The Cradle','A mother and her calf, side by side. The calf is longer than the boat that you came in.']
]];
// What the journal says about the places that have always been there.
const oldPlaces=[[
 'Where every trip begins. The lodge was built from the last timber cut before the valley was flooded.','A quiet bay with weeds along the bank. The first fish of most careers comes from here.','It stopped at 06:17 when the water reached the works. It has been wound since, but it will not go.','Nobody has lived in the cabin for years. The journal on the table is still being written.','The river falls straight out of the rock. Behind the water there is a sound that is not water.','The great dam. Eight of its nine gates can be opened. The ninth is welded shut.','A narrow passage between dead trees. Hooks hang from them like fruit.','The sawmill boat went down with its load. The logs still come up, one every spring.','The old quarry. Its floor is a hundred metres down, and it is not flat.'
],[
 'A warm stove and strong coffee, and the only bed for a day’s travel.','The ice breaks off here in slabs as big as houses. Fish wait underneath for what falls in.','The water glows from below on moonlit nights. Something pale turns in it.','The cabin of two brothers who fished here. Only one set of boots stands by the door.','The falls freeze from the outside in. You can hear them run behind the ice.','Drift ice, packed so tight that a boat has to push. It opens again behind you.','The glacier left its stones here ten thousand years ago. It is coming back for them.','The last trees. Above this line nothing grows, and below it nothing makes a sound.','So clear and so deep that the first divers thought they were falling.'
],[
 'Mind the third plank.','Water lilies from bank to bank. The frogs stop when a boat comes, and start again too soon.','Half of it is under water. The rocking chair on the porch is dry.','The gators have learned what an engine means. It means dinner.','Green from top to bottom. The moss is older than the state.','A road that goes on under the water for another mile.','The roots stand up like people waiting for a ferry.','Everything that floats in this swamp ends up here.','There is no bottom here. The swamp folk say that it is not a hole but a throat.'
],[
 'The last petrol for ninety miles, and the first shade.','The rock is green where the copper runs out of it. Fish taste of pennies here.','A single finger of stone, with a nest on top that no bird built.','The miner left his tools in a row, smallest to largest. One is missing.','It runs for a week each year. The fish know which week.','The arch has stood for a million years. It hums in the evening.','Named for the snakes. They swim, too.','They stopped when the drill broke through into nothing.','The water is warm down there, and it breathes.'
],[
 'Built to stop the waves. It stops most of them.','The seals are always on the rocks, never in the water. They know why.','The lamp turns once in eleven seconds. In a storm it seems to turn more slowly.','Harpoons on the wall, and one gap where the longest hung.','So many gulls that the rock is white. On some mornings there are none.','She was carrying bells. In a swell you can hear the cargo.','The reef has a gap one boat wide. The chart shows it in a different place every year.','Every rock here has a name, and every name is a ship’s.','The bank rises from the deep like a wall. Big things follow it.'
],[
 'The expedition’s first camp. The signal fire is kept burning in case the second one comes back.','The water boils in places. The eggs that they cook here are green.','It was here before the lake. It was here before the rock.','A cabin buried to the windows in ash. The table is laid for four.','The falls come down hot and go up again as steam.','The steps lead down between the pillars, and they are too high for people.','A crack in the bed that has never been measured. The line always comes back cut.','Black sand that squeaks when you walk on it. Your footprints are gone by evening.','The mouth of the old volcano. Leviathan is only what lives in the shallow part.'
]];
const placeText=id=>id<100?oldPlaces[floor(id/10)][id%10]:placeTable[floor((id-100)/20)][(id-100)%20][3];
// Which kinds need solid ground, and how high above the water it lies.
const placeGround={chapel:['shoal',-4.6,16],bridge:['deep',0,42],wreck:['shoal',-3.4,17],rig:['deep',0,30],pens:['deep',0,34],mast:['rock',3.4,15],henge:['shore',1.7,17],beacon:['rock',3,14],bones:['shore',.6,27],plane:['shoal',-3.8,13],stacks:['deep',0,26],statue:['rock',1.2,13],stilts:['shoal',-2.2,26],crane:['shore',2,15],buoys:['deep',0,40]};
// Before the land is made: where everything goes and what has to be under it.
function settlePlaces(){
 bases=[];placeTable[region].forEach(([kind,where,name],k)=>{
  let [x,z]=placeSpots[where]||[0,0],turn=((k*2.399+region)%TAU);const [on,y,r]=placeGround[kind];
  if(typeof where==='number'){
   // Out from the middle until there is land, and a little back. If one bearing only leads out to sea, the next one is tried.
   for(let t=0,found=false;t<14&&!found;t++){const a=(where+(t%2?1:-1)*ceilTo(t/2)*7)*PI/180;for(let d=LAKE.r*.55;d<LAKE.r*1.14;d+=8){x=sin(a)*d;z=LAKE.z-cos(a)*d;if(abs(x)>EDGE.x-60||z<EDGE.north+60)break;if(elevation(x,z)>.6){found=true;turn=a;break}}}
  }
  const mark={x,z,id:100+region*20+k,name,kind,radius:kind==='bridge'?92:72};landmarks.push(mark);bases.push({x,z,r,y,on,kind,turn,mark,reach2:(on==='rock'?r+46:on==='shoal'?r*2.2+110:on==='shore'?r*1.8:r+80)**2})
 })
}
// ---- What they are made of. Everything out here has stood in the weather for decades: rust runs down from every edge, weed grows up to the waterline, and snow or
// moss lies on whatever faces the sky.
function weathered(color,{rough=.86,metal=0,rust=.5,moss=.4,band=0}={}){
 return decorate(std(color,rough,metal,{side:T.DoubleSide}),'vWN=mat3(modelMatrix)*objectNormal;',`
 vec3 wn=normalize(vWN);float ru=texture(uNoise,vec2(vP.x+vP.z*.8,vP.y*.11)*.13).r,rk=texture(uNoise,vP.xz*.083+vP.y*.041).r,rq=texture(uNoise,vP.xz*.47+vP.yy*.39).g,rf=texture(uNoise,vec2(vP.x-vP.z,vP.y)*1.3).g;
 diffuseColor.rgb*=.5+.52*rk+.26*rq+.16*rf;
 ${band?`{float row=fract(vP.y*${band.toFixed(2)});diffuseColor.rgb*=.62+.38*smoothstep(.0,.09,row)*smoothstep(1.,.93,row);}`:''}
 diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.17,.055,.018),vec3(.36,.15,.05),rq),smoothstep(.5,.74,ru+rk*.16)*${rust.toFixed(2)});
 float slime=smoothstep(1.3,-.15,vP.y+(rk-.5)*1.1);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018,.04,.016)*(.6+rq),slime*.82);
 float up=smoothstep(.42,.86,wn.y+(rk-.5)*.7);
 if(uRegion==1.||uSeason==3.)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.87,.94),up*.86*smoothstep(.4,1.4,vP.y));
 else if(uRegion!=3.&&uRegion!=5.)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.07,.018)*(.6+rf),up*${moss.toFixed(2)});`,'','varying vec3 vWN;',{vhead:'varying vec3 vWN;'})
}
// A lamp that only shows after dark. blink is how often a minute.
const nightLamp=(color,blink=0)=>decorate(flat(color),'',`diffuseColor.rgb*=.12+uNight*(1.4+${blink?`2.6*step(.72,fract(uTime*${(blink/60).toFixed(3)}))`:'1.6'});`);
let placeLamps=[];
function placeStyle(){
 const cold=region===1,red=region===3,black=region===5;
 return {stone:stoneMaterial(red?0xc27a4c:black?0x4a4644:cold?0x9aa6ad:0x918a7e,{strata:.55,moss:.5}),brick:weathered(red?0xb5714a:black?0x57504d:0x8d8478,{rust:.12,moss:.45,band:2.4}),
  pale:weathered(0xd8d2c2,{rust:.42,moss:.2}),paint:weathered([0x8f2f22,0xb4442c,0x4d6b4a,0xa2562c,0x9c3526,0x3b4a50][region],{rust:.55,metal:.2,rough:.62,moss:.2}),hull:weathered([0x2f4a56,0x35505e,0xb9b09a,0x7a4a35,0x3d5a49,0x2b3136][region],{rust:.85,metal:.3,rough:.58,moss:.15}),
  iron:weathered(0x4c4f50,{rust:.95,metal:.45,rough:.6,moss:.1}),steel:weathered(0x8b9396,{rust:.7,metal:.5,rough:.5,moss:.1}),timber:weathered(cold?0x7d7468:0x6d5a45,{rust:.06,moss:.4,band:3.1}),plank:weathered(0x8a7a62,{rust:.05,moss:.35}),roof:weathered([0x3d4a4c,0x4a5a62,0x5d4a33,0x7a4a32,0x44504f,0x2d2b2d][region],{rust:.3,moss:.7,band:2.9}),
  bone:decorate(std(0xe4dbc3,.72),'vWN=mat3(modelMatrix)*objectNormal;',`float bk=texture(uNoise,vP.xz*.21+vP.y*.17).r,bq=texture(uNoise,vP.xy*.9+vP.z*.7).g,bl=smoothstep(.05,.0,abs(bk+bq*.35-.62));vec3 bn=normalize(vWN);
   diffuseColor.rgb*=.5+.5*bk+.28*bq;diffuseColor.rgb*=1.-.45*bl;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.085,.035),(1.-smoothstep(.1,1.9,vP.y))*.75);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.06,.09,.025),smoothstep(.4,.9,bn.y+(bk-.5)*.8)*.35);`,'','varying vec3 vWN;',{vhead:'varying vec3 vWN;'}),
  hole:flat(0x050607),glass:std(0x1b2a30,.12,.4),rope:ropeMat,red:nightLamp(0xff3a22,24),warm:nightLamp(0xffb25a),white:nightLamp(0xfff0cf)}
}
// ---- Parts that several of them share.
// An upright lattice of four legs, from y0 to y1, narrowing from w0 to w1, in n panels.
function lattice(p,m,x,z,y0,y1,w0,w1,n,r=.13){
 const at=(k,i)=>{const w=lerp(w0,w1,k/n)/2;return [x+[1,1,-1,-1][i&3]*w,lerp(y0,y1,k/n),z+[1,-1,-1,1][i&3]*w]};
 for(let i=0;i<4;i++)rod(p,m,at(0,i),at(n,i),r*1.5,r*1.15,6);
 for(let k=0;k<=n;k++)for(let i=0;i<4;i++){rod(p,m,at(k,i),at(k,i+1),r*.8,r*.8,5);if(k<n)rod(p,m,at(k,(k+i)&1?i:i+1),at(k+1,(k+i)&1?i+1:i),r*.7,r*.7,5)}
}
// A flat truss between two points at the same height: two chords, posts and diagonals.
function truss(p,m,a,b,h,n,r=.14){
 const at=(k,y)=>[lerp(a[0],b[0],k/n),lerp(a[1],b[1],k/n)+y,lerp(a[2],b[2],k/n)];rod(p,m,at(0,0),at(n,0),r*1.3,r*1.3,6);rod(p,m,at(0,h),at(n,h),r*1.3,r*1.3,6);
 for(let k=0;k<=n;k++){rod(p,m,at(k,0),at(k,h),r,r,5);if(k<n)rod(p,m,at(k,k&1?h:0),at(k+1,k&1?0:h),r*.85,r*.85,5)}
}
function railing(p,m,pts,h=1.05){for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],n=max(1,round(hypot(b[0]-a[0],b[2]-a[2])/2.2));for(const y of [h,h*.52])rod(p,m,[a[0],a[1]+y,a[2]],[b[0],b[1]+y,b[2]],.035,.035,5);for(let k=0;k<=n;k++){const x=lerp(a[0],b[0],k/n),y=lerp(a[1],b[1],k/n),z=lerp(a[2],b[2],k/n);rod(p,m,[x,y,z],[x,y+h,z],.04,.04,5)}}}
// A small house with a pitched roof along z, its floor at y. Windows that have lost their glass, and a door.
function hutOn(p,S,x,y,z,w,h,d,{wall=S.timber,roof=S.roof,lit=false}={}){
 const g=group(p,x,y,z);box(g,wall,0,h/2,0,w,h,d);for(const s of [-1,1]){const q=box(g,roof,s*w*.29,h+w*.17,0,w*.7,.14,d+.7);q.rotation.z=-s*.55;mesh(g,geometry([-w/2,h,s*d/2,w/2,h,s*d/2,0,h+w*.31,s*d/2],[0,1,2],[0,0,1,0,.5,1]),wall);for(const u of [-.28,.28])box(g,lit?S.warm:S.hole,u*w,h*.58,s*(d/2+.012),w*.2,h*.3,.03);box(g,S.plank,s*(w/2+.02),h*.42,0,.07,h*.82,.95)}
 return g
}
// Something solid at a place in the frame of the group, for boats and people to run into.
function blockAt(p,x,z,w,d=w){const k=p.scale.x;x*=k;z*=k;w*=k;d*=k;const c=cos(p.rotation.y),s=sin(p.rotation.y),W=abs(c)*w+abs(s)*d,D=abs(s)*w+abs(c)*d;solids.push({x:p.position.x+x*c+z*s,z:p.position.z-x*s+z*c,w:W,d:D})}
// A pillar of rock that bulges and leans, all of one skin.
function crag(p,m,x,z,h,r,seed,{lean=0,base=-9,top=.35}={}){
 const P=[],I=[],n=26,k=34;for(let j=0;j<=k;j++){const t=j/k,y=lerp(base,h,t),taper=lerp(1.25,top,pow(t,1.25))*(1-smoothstep(t,.94,1)*.55);for(let i=0;i<=n;i++){const a=(i%n)/n*TAU,c=cos(a),s=sin(a),bed=floor(y*.42+n2(c*1.4+seed,s*1.4+y*.05)*2.2),q=r*taper*(.72+.5*fb(c*1.3+seed*3,s*1.3+y*.09,4)+.16*(n2(bed*3.1+seed,c*1.7+s)-.5));P.push(x+c*q+lean*t*h*.2,y+(n2(c*3+seed,s*3+t*9)-.5)*.6,z+s*q)}}
 for(let j=0;j<k;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i;I.push(a,a+n+1,a+1,a+1,a+n+1,a+n+2)}const c=P.length/3;P.push(x+lean*h*.2,h+.2,z);for(let i=0;i<n;i++)I.push(k*(n+1)+i,c,k*(n+1)+i+1);
 return mesh(p,geometry(P,I),m)
}
// A turning beam of light, as on Cape Lantern.
let beamMat;
function lightBeam(p,long=110){
 beamMat=new T.ShaderMaterial({uniforms:shared,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,vertexShader:'varying vec2 vB;varying vec3 vN,vV;void main(){vB=uv;vN=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);vV=-p.xyz;gl_Position=projectionMatrix*p;}',
  fragmentShader:glCommon+'varying vec2 vB;varying vec3 vN,vV;void main(){float edge=pow(abs(dot(normalize(vN),normalize(vV))),1.7);gl_FragColor=vec4(vec3(1.,.82,.55),edge*pow(max(vB.y,0.),2.6)*(.02+.34*uNight+.14*max(uStorm,uHaze)));}'});
 for(const s of [-1,1])mesh(p,new T.CylinderGeometry(.6,long*.075,long,32,1,true),beamMat,0,0,s*long/2,false).rotation.x=-s*PI/2
}
// ---- The fifteen kinds.
const placeKinds={
 // A tower with a lantern on a bare rock, the keeper's house beside it and steps down to the water.
 beacon(p,S,r){
  cyl(p,S.stone,0,2.6,0,5.4,2.4,4.9,14);for(let i=0;i<10;i++){const a=3.2-i*.14;cyl(p,i%4===1||i%4===2?S.paint:S.pale,0,4.6+i*1.7,0,a,1.72,a-.14,28)}
  for(const [y,a]of [[7,1.1],[11.4,2.6],[15.6,4.4]]){box(p,S.hole,cos(a)*2.75,y,sin(a)*2.75,.5,1.2,.9).rotation.y=-a}box(p,S.hole,0,4.9,3.15,1.2,2.2,.3);
  cyl(p,S.iron,0,21.8,0,2.9,.35,2.7,28);railing(p,S.iron,Array.from({length:15},(_,i)=>[cos(i/14*TAU)*2.6,21.95,sin(i/14*TAU)*2.6]));cyl(p,S.glass,0,23.3,0,1.35,2.5,1.35,10);cyl(p,S.white,0,23.2,0,.55,1.4,.55,12);for(let i=0;i<10;i++){const a=i/10*TAU;cyl(p,S.iron,cos(a)*1.38,23.3,sin(a)*1.38,.06,2.6)}cyl(p,S.paint,0,25.1,0,1.9,1.3,.25,20);ball(p,S.iron,0,25.9,0,.28);rod(p,S.iron,[0,25.9,0],[0,27.6,0],.04,.02);
  hutOn(p,S,-7.4,2.6,1.6,4.6,2.9,6,{wall:S.pale,lit:r()<.5});for(let i=0;i<9;i++)box(p,S.stone,5.4+i*.85,2.3-i*.32,2.2+i*.2,.95,.5,2);
  const turn=group(p,0,23.2,0);turn.userData.keep=true;lightBeam(turn);placeLamps.push({o:turn,speed:.42});blockAt(p,0,0,5,5);blockAt(p,-7.4,1.6,2.5,3.2)
 },
 // Roof and steeple of a church that stands on the bottom.
 chapel(p,S,r){
  box(p,S.brick,0,-2.6,1,8.6,7.6,20);for(const s of [-1,1]){
   for(let i=0;i<9;i++)for(let k=0;k<10;k++){if(s>0&&k>6&&i<7&&r()<.8||r()<.04)continue;const t=box(p,S.roof,s*(5-i*.56),.62+i*.36+.04*r(),-8+k*2+.98,.74,.09,2.04);t.rotation.z=-s*.57;t.rotation.y=(r()-.5)*.03}
   for(let k=0;k<=10;k++)rod(p,S.timber,[s*5,.4,-8+k*2],[0,3.95,-8+k*2],.11,.11,6)
  }
  rod(p,S.timber,[0,3.95,-8.4],[0,3.95,12.4],.16,.16,6);mesh(p,geometry([-4.3,.9,11,4.3,.9,11,0,3.8,11],[0,1,2]),S.brick);hoop(p,S.pale,0,2.1,11.05,.75,.12);
  // The tower, its belfry open on four sides.
  box(p,S.brick,0,2,-11.4,5.2,17,5.2);for(const y of [3.2,10.5])box(p,S.pale,0,y,-11.4,5.6,.34,5.6);for(const s of [-1,1])for(const t of [-1,1])box(p,S.brick,s*2.1,12.6,-11.4+t*2.1,1,4.2,1);box(p,S.pale,0,14.8,-11.4,5.8,.4,5.8);
  cyl(p,S.roof,0,19.6,-11.4,4.05,9.2,.12,4).rotation.y=PI/4;cyl(p,S.iron,0,12.3,-11.4,.35,1.1,.85,18);cyl(p,S.iron,0,11.7,-11.4,.9,.16,.86,18);rod(p,S.timber,[-2,13.3,-11.4],[2,13.3,-11.4],.12,.12,6);
  rod(p,S.iron,[0,24,-11.4],[.12,27.4,-11.4],.08);rod(p,S.iron,[-.85,26.3,-11.4],[1,26.4,-11.4],.07);for(let i=0;i<4;i++){const a=i*PI/2;box(p,S.hole,sin(a)*2.62,7,-11.4+cos(a)*2.62,i%2?.08:.9,2.4,i%2?.9:.08)}
  if(region===4)for(let i=0;i<3;i++)ball(p,S.warm,-1+i,13.1,-13.3,.13);
  blockAt(p,0,-11.4,3.2,3.2);blockAt(p,0,2,5.2,10.5);ruins.push({x:p.position.x,z:p.position.z,y:-1,name:'Drowned church'})
 },
 // Two spans of a steel bridge, and between them what is left of the third.
 bridge(p,S,r){
  for(const x of [-46,-16,16,46]){cyl(p,S.stone,x,-4,0,4.4,28,3.4,10).scale.z=1.5;box(p,S.pale,x,10.4,0,5.6,.9,11.6);blockAt(p,x,0,4.2,6)}
  const span=(g,x0,x1)=>{const n=6;for(const s of [-1,1])truss(g,S.iron,[x0,11,s*4.4],[x1,11,s*4.4],5.6,n,.2);for(let k=0;k<=n;k++){const x=lerp(x0,x1,k/n);rod(g,S.iron,[x,11,-4.4],[x,11,4.4],.17,.17,6);if(k&&k<n)rod(g,S.iron,[x,16.6,-4.4],[x,16.6,4.4],.13,.13,6)}for(let i=0;i<14;i++){if(r()<.13)continue;const x=lerp(x0,x1,(i+.5)/14);box(g,S.plank,x,11.35,(r()-.5)*.2,(x1-x0)/14*.94,.22,8.2)}};
  span(p,-46,-16);span(p,16,46);
  // The middle: one half hangs from its pier with its end in the water, the other has kept only its rails.
  const hang=group(p,-15.4,11,0);hang.rotation.z=-.62;for(const s of [-1,1])truss(hang,S.iron,[0,0,s*4.4],[19,0,s*4.4],5.2,4,.19);for(let i=0;i<8;i++)if(r()<.7)box(hang,S.plank,1+i*2.3,.35,(r()-.5)*1.2,2,.2,8*(.5+.5*r()));for(let k=0;k<=4;k++)rod(hang,S.iron,[k*4.75,0,-4.4],[k*4.75,0,4.4],.15,.15,6);
  for(const s of [-1,1])pipe(p,S.iron,[[15.6,11.2,s*2],[12,11,s*2.05],[8.6,9.2,s*2.2],[6.4,5.4,s*2.3],[5.6,1.6,s*2.1]],.13,false,18);for(let i=0;i<7;i++){const q=box(p,S.iron,-4+r()*14,.1+r()*.5,(r()-.5)*12,3+r()*4,.3,.3);q.rotation.set(r(),r()*6,(r()-.5)*.8)}
  for(const s of [-1,1])for(const x of [-46,46])lattice(p,S.iron,x+s*0,s*4.4,16.6,20,1.4,.5,2,.09);blockAt(p,3,0,5,4)
 },
 // A freighter on her side. In the swamp she is a paddle steamer.
 wreck(p,S,r){
  const steam=region===2,L=steam?46:42,B=9.6,H=6.4,g=group(p,0,steam?-.2:-1.4,0);g.rotation.set(steam?.02:.05,0,steam?.13:.36);
  const P=[],I=[],U=[],n=36,m=11,W=t=>B/2*pow(max(0,1-pow(abs(2*t-1),steam?5:2.6)),.62)*(t<.5?1:lerp(1,.9,(t-.5)*2)),deckY=t=>H+2.1*pow(max(0,1-t*2.4),2)+.9*pow(max(0,t*2.6-1.6),2);
  for(const s of [-1,1])for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){const t=i/n,v=j/m,w=W(t),y=lerp(-1.2,deckY(t),v),belly=pow(v,.42),tear=s>0&&abs(t-.36)<.085&&v<.72&&v>.12;P.push(s*(w*belly+(tear?.9*(r()-.3):.05*(n2(i*.7,j*.7)-.5)*4)),y,(t-.5)*L-(1-v)*(t<.12?-3.4*(1-t/.12):0));U.push(t*8,v*2);if(i<n&&j<m&&!(tear&&abs(t-.36)<.06&&v<.6)){const a=(s<0?0:(n+1)*(m+1))+i*(m+1)+j;s<0?I.push(a,a+1,a+m+1,a+1,a+m+2,a+m+1):I.push(a,a+m+1,a+1,a+1,a+m+1,a+m+2)}}
  mesh(g,geometry(P,I,U),S.hull);{const D=[],J=[];for(let i=0;i<=n;i++){const t=i/n,w=W(t);D.push(-w,deckY(t)-.9,(t-.5)*L,w,deckY(t)-.9,(t-.5)*L);if(i)J.push(i*2-2,i*2,i*2-1,i*2-1,i*2,i*2+1)}mesh(g,geometry(D,J),S.plank)}
  box(g,S.hole,4,2.2,-L*.14,1.4,3.4,5.4);for(let i=0;i<9;i++){const q=box(g,S.hull,4.7+r()*.7,.8+r()*3,-L*.14+(r()-.5)*7,.08,1+r()*1.7,.7+r());q.rotation.set(r()-.5,r()-.5,.6+r()*.7)}
  if(steam){
   for(const [y,w,l]of [[H-.8,8.4,32],[H+2.1,7.6,28],[H+5,5.4,18]]){box(g,S.pale,0,y+1.3,1,w-1.6,2.6,l-3);box(g,S.plank,0,y+2.8,1,w+.6,.18,l);for(const s of [-1,1]){for(let i=0;i<=8;i++)cyl(g,S.pale,s*w/2,y+1.4,1-l/2+i*l/8,.09,2.8,.09,6);for(let i=0;i<7;i++)box(g,S.hole,s*((w-1.6)/2+.02),y+1.4,1-l/2+2.6+i*(l-5.6)/6,.05,1.2,1);railing(g,S.pale,[[s*w/2,y,1-l/2],[s*w/2,y,1+l/2]],.95)}}
   for(const s of [-1,1]){cyl(g,S.iron,s*1.5,H+12,-7,.42,8.4,.4,16);cyl(g,S.iron,s*1.5,H+16.3,-7,.75,.6,.5,16)}const wheel=group(g,0,3.4,L/2+2.6);for(const s of [-1,1]){hoop(wheel,S.paint,s*3.2,0,0,3.5,.14).rotation.y=PI/2;for(let i=0;i<10;i++)rod(wheel,S.paint,[s*3.2,0,0],[s*3.2,cos(i/10*TAU)*3.5,sin(i/10*TAU)*3.5],.09,.09,5)}for(let i=0;i<10;i++)if(i%4!==2){const q=box(wheel,S.plank,0,cos(i/10*TAU)*3.3,sin(i/10*TAU)*3.3,6.6,.9,.1);q.rotation.x=i/10*TAU+PI/2}
  }else{
   // Bridge house aft, two hatches, derricks forward.
   const h=group(g,0,H-.9,L*.27);box(h,S.pale,0,1.5,0,7,3,8.4);box(h,S.pale,0,4.2,-.4,6.2,2.6,6);box(h,S.pale,0,6.7,-1.2,7.8,2.3,3.4);for(let i=0;i<7;i++)box(h,S.hole,-3+i,6.9,-2.92,.72,.95,.06);for(const s of [-1,1]){for(let i=0;i<5;i++)cyl(h,S.hole,s*3.52,1.7,-3+i*1.5,.24,.06,.24,14).rotation.z=PI/2;railing(h,S.steel,[[s*3.7,3,-4],[s*3.7,3,4]])}cyl(h,S.paint,0,8.1,2,1.15,5.4,1,20);cyl(h,S.iron,0,10.5,2,1.02,.8,1.02,20);rod(h,S.steel,[0,7.8,-1],[0,13.4,-.6],.1,.05);rod(h,S.steel,[-1.6,11.4,-.8],[1.6,11.4,-.8],.05);
   for(const z of [-L*.05,-L*.27]){box(g,S.iron,0,deckY(.5)-.5,z,4.6,.8,5.2);rod(g,S.steel,[0,H-.8,z-4],[0,H+9.4,z-4],.22,.13);for(const s of [-1,1]){rod(g,S.steel,[0,H+.6,z-4],[s*3.4,H+7,z+1.6],.1,.07);rod(g,S.rope,[0,H+9.2,z-4],[s*3.4,H+7,z+1.6],.025);rod(g,S.rope,[0,H+9.2,z-4],[s*4,H-.6,z-7],.025)}}
   railing(g,S.steel,Array.from({length:8},(_,i)=>{const t=.02+i*.05;return [-W(t),deckY(t),(t-.5)*L]}));railing(g,S.steel,Array.from({length:8},(_,i)=>{const t=.02+i*.05;return [W(t),deckY(t),(t-.5)*L]}))
  }
  for(let i=0;i<5;i++)blockAt(p,0,-L*.4+i*L*.2,4.4,L*.1);ruins.push({x:p.position.x,z:p.position.z,y:-1,name:'Wreck'})
 },
 // Steel decks on four legs, with a drilling tower, a crane and huts.
 rig(p,S,r){
  for(const s of [-1,1])for(const t of [-1,1]){cyl(p,S.paint,s*9,2,t*8,1.05,40,1.05,18);for(let i=0;i<5;i++)hoop(p,S.iron,s*9,1+i*2,t*8,1.08,.09).rotation.x=PI/2;blockAt(p,s*9,t*8,1.4)}
  for(const t of [-1,1]){truss(p,S.iron,[-9,3.4,t*8],[9,3.4,t*8],5.4,4,.2);truss(p,S.iron,[t*9,3.4,-8],[t*9,3.4,8],5.4,4,.2)}
  box(p,S.steel,0,11.2,0,24,.9,21);box(p,S.iron,0,10.3,0,22,.9,19);railing(p,S.steel,[[-12,11.6,-10.5],[12,11.6,-10.5],[12,11.6,10.5],[-12,11.6,10.5],[-12,11.6,-10.5]]);
  lattice(p,S.paint,3.4,-2,11.6,37,6.4,1.9,8,.15);box(p,S.steel,3.4,37.2,-2,2.8,.4,2.8);cyl(p,S.iron,3.4,4,-2,.35,64,.35,10);box(p,S.iron,3.4,13,-2,3.4,2.4,3.4);
  for(const [x,z,w,h,d]of [[-7,-6,7,3.4,6.4],[-7,-6.4,5,6.2,4.4],[-7.4,2,6,3,5],[8,6.4,6,3.2,5]]){box(p,S.pale,x,11.6+h/2,z,w,h,d);for(let i=0;i<4;i++)box(p,i===1&&region===5?S.warm:S.hole,x-w/2+w*(i+.5)/4,11.6+h*.62,z+d/2+.02,w*.13,h*.26,.05)}
  cyl(p,S.steel,-7.4,15.6,2,1.5,1.4,1.5,24);cyl(p,S.steel,8,14.2,.4,1.3,5,1.3,22);cyl(p,S.steel,10.6,13.6,.4,.9,4,.9,18);for(let i=0;i<6;i++)pipe(p,S.steel,[[-3,12+i*.28,9-i*.5],[2,12+i*.28,9.2-i*.5],[3.4,12.4+i*.3,6],[3.4,13,1]],.09,false,14);
  // Crane, flare boom, the ladder to the water and a lifeboat.
  cyl(p,S.paint,-10.4,14,8.6,.9,5,.9,16);box(p,S.paint,-10.4,17.4,8.6,2.6,2,2.4);const jib=group(p,-10.4,17.6,8.6);jib.rotation.set(0,.7,.5);truss(jib,S.paint,[0,0,-.5],[17,0,-.5],1.1,9,.08);truss(jib,S.paint,[0,0,.5],[17,0,.5],1.1,9,.08);rod(p,S.rope,[.8,25.8,-.8],[.8,6,-.8],.04);ball(p,S.iron,.8,5.8,-.8,.35);
  {const f=group(p,12,11.8,-6);f.rotation.z=.42;truss(f,S.steel,[0,0,-.6],[15,0,-.6],1,8,.07);truss(f,S.steel,[0,0,.6],[15,0,.6],1,8,.07);ball(f,S.red,15.2,1,0,.34)}ball(p,S.red,3.4,37.8,-2,.34);
  for(const s of [-1,1])rod(p,S.steel,[-3+s*.35,11,10.7],[-3+s*.35,-1,10.7],.06);for(let i=0;i<26;i++)rod(p,S.steel,[-3.35,-.6+i*.45,10.7],[-2.65,-.6+i*.45,10.7],.03,.03,5);const boatHull=ball(p,orange,12.9,10.6,3,1,1.1,3);boatHull.scale.set(1.1,1,3);for(const z of [1.2,4.8])rod(p,S.steel,[12,11.6,z],[13,13.2,z],.09)
 },
 // Rings of floating pipe with torn nets, and the feed barge between them.
 pens(p,S,r){
  const mesh2=new T.LineBasicMaterial({color:0x56635c,transparent:true,opacity:.55});
  for(let k=0;k<6;k++){
   const x=(k%3-1)*23,z=(k<3?-1:1)*13.5,torn=k===1||k===4,g=group(p,x,.12,z),from=torn?.9:0,arc=torn?TAU-1.9:TAU;g.rotation.y=k*1.1;
   for(const [R,y,t]of [[9.4,.05,.32],[10.1,.05,.3],[9.7,1.15,.07]]){const o=mesh(g,new T.TorusGeometry(R,t,10,64,arc),R===9.7?S.steel:rubber,0,y,0);o.rotation.set(PI/2,0,from)}
   for(let i=0;i<20;i++){const a=from+arc*i/20;rod(g,S.steel,[cos(a)*9.7,.1,sin(a)*9.7],[cos(a)*9.7,1.2,sin(a)*9.7],.06,.06,6);if(i%4===0)rod(g,S.steel,[cos(a)*9.7,1.2,sin(a)*9.7],[cos(a)*8.6,4.6,sin(a)*8.6],.05,.03,6)}
   const Q=[];for(let i=0;i<48;i++){const a=from+arc*i/48,b=from+arc*(i+1)/48;for(let j=0;j<7;j++){const h=q=>1.15-q*.32-(torn?.5*r():0);Q.push(cos(a)*9.4,h(j),sin(a)*9.4,cos(b)*9.4,h(j),sin(b)*9.4,cos(a)*9.4,h(j),sin(a)*9.4,cos(a)*9.4,h(j+1),sin(a)*9.4)}}
   const l=new T.LineSegments(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(Q,3)),mesh2);g.add(l);if(torn)for(let i=0;i<7;i++)pipe(g,S.rope,[[cos(from+i*.12)*9.4,1,sin(from+i*.12)*9.4],[cos(from-.2)*8,.1,sin(from-.2)*8+i*.4],[cos(from-.5)*7,-.7,sin(from-.5)*7]],.03,false,10);
   for(let i=0;i<8;i++)blockAt(p,x+cos(i/8*TAU)*9.7,z+sin(i/8*TAU)*9.7,1.7)
  }
  box(p,S.hull,0,.2,0,58,.9,2.4);box(p,S.plank,0,.7,0,58,.12,2.2);for(const s of [-1,1])railing(p,S.steel,[[-29,.75,s*1.1],[-6,.75,s*1.1]]);box(p,S.hull,7,.5,0,15,1.9,7);const h=hutOn(p,S,9,1.4,0,5,2.7,6,{wall:S.pale});cyl(p,S.steel,3,3.6,0,1.5,4.4,1.5,24);cyl(p,S.steel,3,6.2,0,1.5,.9,.4,24);rod(p,S.steel,[12,1.4,2],[12,7,2],.07);ball(p,S.warm,12,7.1,2,.18);for(let i=0;i<4;i++)blockAt(p,-20+i*13,0,6.4,1.8)
 },
 // A lattice mast with stays, dishes and a hut on a rock.
 mast(p,S,r){
  box(p,S.pale,0,3.6,0,3.2,.7,3.2);lattice(p,S.paint,0,0,3.8,52,1.7,.8,19,.075);rod(p,S.steel,[0,52,0],[0,59,0],.07,.03);ball(p,S.red,0,52.4,0,.32);ball(p,S.red,.6,28,.6,.24);
  for(let i=0;i<3;i++){const a=i*TAU/3+.4;for(const y of [18,34,50])rod(p,S.steel,[cos(a)*.6,y,sin(a)*.6],[cos(a)*14.5,2.4,sin(a)*14.5],.028,.028,5);box(p,S.pale,cos(a)*14.5,2.4,sin(a)*14.5,1.1,1.4,1.1)}
  for(const [y,a,q]of [[24,.4,1.5],[31,2.6,1.2],[39,4.2,1.6],[43,1.5,1]]){const g=group(p,cos(a)*1.1,y,sin(a)*1.1);g.rotation.y=-a;const d=mesh(g,new T.SphereGeometry(q,24,10,0,TAU,0,1.02),S.pale,.5,0,0);d.rotation.z=PI/2;d.scale.y=.7;rod(g,S.steel,[-.9,0,0],[q*.9,0,0],.05)}
  hutOn(p,S,5.2,3,-2.6,4,2.6,5,{wall:S.pale,lit:true});cyl(p,S.steel,-4.4,4,2.4,.95,2.6,.95,20).rotation.z=PI/2;for(let i=0;i<4;i++)pipe(p,rubber,[[3.4,3.4+i*.12,-2.2],[1.6,3.2,-1-i*.2],[.7,3.8,-.6]],.04,false,8);
  if(region===5)for(let i=0;i<7;i++){const a=i*.897,R=9+i%3*2.4;lattice(p,S.steel,cos(a)*R,sin(a)*R,1.6,13+i%4*4,.9,.4,6,.05);ball(p,S.red,cos(a)*R,13.2+i%4*4,sin(a)*R,.14)}
  blockAt(p,0,0,1.8);blockAt(p,5.2,-2.6,2.2,2.7)
 },
 // A ring of standing stones. In the Abyss they are something else.
 henge(p,S,r){
  const n=11,R=11.5,teeth=region===5;for(let i=0;i<n;i++){
   const a=i/n*TAU+.14,h=4.6+r()*2.4,x=cos(a)*R,z=sin(a)*R;if(i===3)continue;
   if(teeth){limbTube(p,S.bone,[[x,-1.4,z],[x*.97,h*.6,z*.97],[x*.8,h*1.5,z*.8]],[1.35,1.05,.08],14,18);blockAt(p,x,z,1);continue}
   const o=crag(p,S.stone,x,z,h+1.4,1.25,i*7.3+region,{base:-1.2,top:.82,lean:(r()-.5)*.12});o.scale.set(1,1,1);blockAt(p,x,z,1.2)
  }
  if(!teeth){for(const i of [0,6]){const a=(i+.5)/n*TAU+.14,q=box(p,S.stone,cos(a)*R*.97,7.7,sin(a)*R*.97,7.4,1.3,2);q.rotation.set((r()-.5)*.06,-a+PI/2,(r()-.5)*.1)}const f=box(p,S.stone,8,1.9,7,6.6,1.2,1.9);f.rotation.set(.1,.8,.12)}
  const slab=box(p,S.stone,0,1.9,0,4.4,.9,2.4);slab.rotation.y=.4;for(let i=0;i<6;i++)ball(p,S.warm,-1.5+i*.6,2.42,(i%2-.5)*1.3,.06,.1,.06);
  if(region===3)for(let i=0;i<n;i++){if(i===3)continue;const a=i/n*TAU+.14,k=.5+i*.06,t=mapTexture(128,128,c=>{c.clearRect(0,0,128,128);c.strokeStyle=c.fillStyle='#e8d3b0';c.lineWidth=7;c.translate(64,64);c.scale(k,k);c.beginPath();c.moveTo(-50,0);c.quadraticCurveTo(0,-44,44,0);c.quadraticCurveTo(0,44,-50,0);c.moveTo(-50,0);c.lineTo(-68,-22);c.moveTo(-50,0);c.lineTo(-68,22);c.stroke();c.beginPath();c.arc(22,-6,5,0,TAU);c.fill();for(let j=0;j<4;j++){c.beginPath();c.moveTo(26+j*6,4);c.lineTo(29+j*6,12);c.stroke()}});const q=mesh(p,new T.PlaneGeometry(1.7,1.7),std(0xffffff,.95,0,{map:t,transparent:true,depthWrite:false}),cos(a)*(R-1.42),3.4,sin(a)*(R-1.42),false);q.rotation.y=-a-PI/2}
 },
 // The skeleton of something very large, half in the sand: skull, spine, ribs and a jaw that has fallen off. The sea lies at +z of the shore's own frame.
 bones(p,S,r){
  p.scale.setScalar(1.3);const line=t=>[lerp(-26,17,t),2.3+1.5*sin(t*PI)+.3*sin(t*9),2.6*sin(t*2.4)],N=34;
  for(let i=0;i<N;i++){const t=i/(N-1),[x,y,z]=line(t),q=lerp(.34,1.05,smoothstep(t,0,.7));if(i%9===4&&t<.4)continue;const v=cyl(p,S.bone,x,y,z,q*.8,.95,q*.8,12);v.rotation.set(0,-.2+t*.3,PI/2);limbTube(p,S.bone,[[x,y,z],[x-.4,y+q*1.5,z],[x-.9,y+q*2.6,z]],[.26*q+.1,.18*q+.06,.05],7,6);for(const s of [-1,1])limbTube(p,S.bone,[[x,y,z],[x-.1,y+.1,z+s*q*1.3],[x-.3,y-.2,z+s*q*2.1]],[.22*q+.08,.16*q,.05],7,6)}
  for(let i=0;i<13;i++){const t=.42+i*.042,[x,y,z]=line(t),h=lerp(4.6,7.4,sin((i+2)/15*PI));for(const s of [-1,1]){if(s>0&&(i===4||i===9)||s<0&&i===7)continue;const fall=s>0&&i>10?.6:0;limbTube(p,S.bone,[[x,y,z],[x-.5,y+h*.2,z+s*h*.42],[x-1.1,y+.2-fall,z+s*h*.78],[x-1.7,y-h*.42,z+s*h*.74],[x-2,y-h*.62,z+s*h*.5]],[.3,.33,.3,.24,.1],9,20)}}
  // Skull: a long wedge with a high crown and deep sockets.
  {const g=group(p,18,2.2,2.6);g.rotation.set(.06,-.24,-.08);const P=[],I=[],n=22,m=18;for(let j=0;j<=m;j++){const t=j/m,w=lerp(3.7,.9,pow(t,.75))*(1-.55*exp(-(((t-.02)/.06)**2))),h=lerp(4.2,.75,pow(t,.55));for(let i=0;i<=n;i++){const a=i/n*TAU,c=cos(a),s=sin(a),socket=exp(-(((t-.2)/.07)**2))*pow(max(0,abs(c)-.35),1.2)*(s>-.35&&s<.55?1.9:0);P.push(t*15,s>0?s*h*(1-.3*exp(-((c/.2)**2))*smoothstep(t,.1,.3)):s*h*.32,c*(w-socket)*(1+.07*(n2(j*.9,i*.9)-.5)))}}for(let j=0;j<m;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i;I.push(a,a+1,a+n+1,a+1,a+n+2,a+n+1)}mesh(g,geometry(P,I),S.bone);for(const s of [-1,1])ball(g,S.hole,3,1.1,s*2.15,.8,.62,.5)}
  for(const s of [-1,1])limbTube(p,S.bone,[[13+s,.9,10-s*3.2],[21,.75,11.4-s*2.1],[28,.8,12.6-s*.8],[33,1.1,13.2]],[.62,.6,.42,.2],10,26);for(let i=0;i<20;i++){const t=i/20,x=lerp(18,32,t);for(const s of [-1,1])cyl(p,S.bone,x,1.5,lerp(11,13.1,t)-s*lerp(2.5,.25,t),.17,1,.03,7).rotation.x=s*.2}
  if(region===5)for(let i=0;i<9;i++)for(const s of [-1,1])limbTube(p,S.bone,[[-12+i*1.7,1.4,-11],[-12.2+i*1.7,2.6,-11+s*1.7],[-12.6+i*1.7,.3,-11+s*2.3]],[.13,.13,.04],7,12);
  blockAt(p,24,1.8,8,3);for(let i=0;i<5;i++)blockAt(p,-18+i*8,line(i/5)[2],3,2.2)
 },
 // A flying boat, nose down, with one wing gone.
 plane(p,S,r){
  const g=group(p,0,1.6,0);g.rotation.set(-.4,0,.2);const P=[],I=[],n=20,m=24,body=t=>[1.75*pow(max(0,sin(PI*pow(clamp(t*.955,0,1),.62))),.6),lerp(-.6,2.1,pow(t,2.2))];
  for(let j=0;j<=m;j++){const t=j/m,[q,y]=body(t);for(let i=0;i<=n;i++){const a=i/n*TAU;P.push(cos(a)*q*.86,y+sin(a)*q*(sin(a)<0?1.12:1),lerp(-11.5,12.5,t))}}for(let j=0;j<m;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i;I.push(a,a+1,a+n+1,a+1,a+n+2,a+n+1)}mesh(g,geometry(P,I),S.steel);
  for(let i=0;i<8;i++)for(const s of [-1,1])cyl(g,S.hole,s*1.42,.62+i*.05,-5+i*1.5,.26,.12,.26,14).rotation.z=PI/2;for(let i=0;i<6;i++)box(g,S.glass,-1+i*.4,1.35,-8.1,.34,.6,.1).rotation.x=.5;
  const wing=(s,span)=>{const Q=[],J=[],k=10;for(let i=0;i<=k;i++){const t=i/k,c=lerp(4.4,2.2,t),x=s*(1+t*span),y=2+t*1.2;for(const [z,h]of [[-c*.5,0],[-c*.32,.26*(1-t*.5)],[c*.5,.03],[-c*.32,-.2*(1-t*.5)]])Q.push(x,y+h,z-.6)}for(let i=0;i<k;i++)for(let j=0;j<4;j++){const a=i*4+j,b=i*4+(j+1)%4;J.push(a,b,a+4,b,b+4,a+4)}mesh(g,geometry(Q,J),S.steel)};
  wing(-1,13);wing(1,4.2);for(let i=0;i<7;i++){const q=box(g,S.steel,5.3+r()*.8,2.5+r()*.5,-2+i*.55,.9+r(),.04,.4);q.rotation.set(r()-.5,r()-.5,r()-.5)}
  for(const x of [-5.4,4.3]){const e=group(g,x,2.7,-2.6);cyl(e,S.paint,0,0,.4,.78,3.4,.6,20).rotation.x=PI/2;cyl(e,S.iron,0,0,-1.4,.72,.3,.8,20).rotation.x=PI/2;for(let i=0;i<3;i++){const b=group(e,0,0,-1.65);b.rotation.z=i*TAU/3+.4;const q=limbTube(b,S.iron,[[0,.2,0],[0,1.1,.05],[.1,1.9,i===1?.7:.2]],[.12,.15,.05],6,10);q.scale.z=.5}}
  {const f=group(g,0,2,11);const fin=(pts,t)=>{const Q=[];for(const z of [-t,t])for(const [a,b]of pts)Q.push(z,b,a);mesh(f,geometry(Q,[0,1,2,0,2,3,4,6,5,4,7,6,0,4,1,1,4,5,1,5,2,2,5,6,2,6,3,3,6,7]),S.paint)};fin([[-2.2,.2],[-.3,4.7],[1.4,4.9],[1.5,.2]],.12);const h=group(f,0,1.2,0);h.rotation.z=PI/2;for(const s of [-1,1]){const Q=[];for(const z of [-.08,.08])Q.push(z,s*.2,-1.5,z,s*4.6,-.4,z,s*4.6,.8,z,s*.2,1.1);mesh(h,geometry(Q,[0,1,2,0,2,3,4,6,5,4,7,6,0,4,1,1,4,5,1,5,2,2,5,6]),S.steel)}}
  plate(g,region===1?'417':region===3?'SA 1':'NC 22',1.73,.8,6.4,3,1,'#8b9396','#7a1f16',84).rotation.y=PI/2;const strut=(x)=>{rod(g,S.steel,[x,2.6,-1],[x,.6,-1.4],.07);cyl(g,S.steel,x,.4,-1.4,.42,2.6,.2,12).rotation.x=PI/2};strut(-11.4);
  blockAt(p,0,0,3,9);blockAt(p,-6,2,5,3);ruins.push({x:p.position.x,z:p.position.z,y:-1,name:'Aircraft'})
 },
 // Pillars of rock, two of them joined by an arch.
 stacks(p,S,r){
  const m=region===1?iceMat():S.stone,h=region===3?46:region===5?40:34;crag(p,m,-13,0,h,8.4,3.1+region,{base:-30,lean:.16});crag(p,m,14,2,h*.92,7.6,8.7+region,{base:-30,lean:-.18});blockAt(p,-13,0,9);blockAt(p,14,2,8.6);
  {const shape=boulder();for(let i=0;i<=11;i++){const t=i/11,o=mesh(p,shape,m,lerp(-10,10.6,t),h*.74+5.4*sin(t*PI)+(n2(i*.9,region)-.5),lerp(0,2,t));const q=3.4+1.3*abs(t-.5)*2;o.scale.set(q*1.25,q*.95,q);o.rotation.set(r()*.7,r()*6,r()*.7)}}
  for(const [x,z,q,w]of [[-31,9,.55,5],[30,-13,.62,5.4],[4,27,.3,4.4],[-9,-26,.38,4.8]]){crag(p,m,x,z,h*q,w,x+region*3,{base:-30,lean:(r()-.5)*.4});blockAt(p,x,z,w+.8)}
 },
 // A giant head of stone, tilted and half sunk, green up to the lip.
 statue(p,S,r){
  const g=group(p,0,4.6,0),king=region===5,root=region===2;g.rotation.set(-.2,0,.1);g.scale.setScalar(1.22);
  const src=new T.IcosahedronGeometry(1,24).attributes.position,seen=new Map(),P=[],I=[],b=(x,y,cx,cy,sx,sy)=>exp(-(((x-cx)/sx)**2)-(((y-cy)/sy)**2));
  for(let i=0;i<src.count;i++){
   const x=src.getX(i),y=src.getY(i),z=src.getZ(i),k=round(x*2e3)+','+round(y*2e3)+','+round(z*2e3);if(!seen.has(k)){
    seen.set(k,P.length/3);const f=smoothstep(z,.05,.5),ax=abs(x);let q=1;
    // Brow, sockets, lids, nose, cheeks, lips and chin, all only on the side that faces forward.
    q+=f*(.13*b(ax,y,.3,.3,.3,.085)-.24*b(ax,y,.34,.13,.17,.1)+.12*b(ax,y,.34,.1,.12,.055)+.4*b(x,y,0,-.08,.085,.19)*smoothstep(y,-.42,-.12)+.12*b(x,y,0,.12,.07,.16)+.16*b(ax,y,.12,-.2,.07,.06)+.09*b(ax,y,.46,-.2,.17,.2)-.12*b(x,y,0,-.47,.36,.028)+.1*b(x,y,0,-.4,.3,.05)+.11*b(x,y,0,-.55,.26,.06)+.16*b(x,y,0,-.78,.22,.13));
    q+=.05*b(ax,y,.95,.02,.12,.3)+.028*(fb(x*4+9,y*4+z*3,4)-.5)*2-.05*smoothstep(n2(x*7+3,y*7+z*5),.74,.86);const cap=smoothstep(y,.48,.56);q+=cap*(.1+.03*sin(atan2(x,z)*24));P.push(x*q*4.7,(y*q*1.34)*5.6,z*q*4.9)
   }I.push(seen.get(k))
  }
  mesh(g,geometry(P,I),S.stone);if(king)for(let i=0;i<9;i++){const a=i/9*TAU;crag(g,S.stone,cos(a)*3.7,sin(a)*3.7,9.4+i%2*1.4,.9,i*3.3,{base:5.4,top:.18})}
  if(root)for(let i=0;i<22;i++){const a=i/22*TAU+r()*.2;pipe(g,S.timber,[[cos(a)*2,7.2,sin(a)*2],[cos(a)*4.6,5.6,sin(a)*4.8],[cos(a+.1)*(5.6+r()),1+r()*2,sin(a+.1)*(5.8+r())],[cos(a+.15)*(6.6+r()*3),-5,sin(a+.15)*(6.8+r()*3)]],.16+.2*r(),false,22)}
  for(let i=0;i<8;i++){const a=r()*TAU,q=7+r()*6;mesh(p,boulder(),S.stone,cos(a)*q,.8,sin(a)*q).scale.setScalar(1+r()*1.7)}
  if(root)for(let i=0;i<5;i++)ball(p,S.warm,-2+i,1.6,8+.3*sin(i*2),.1,.16,.1);blockAt(p,0,0,6,6)
 },
 // Huts on poles, joined by walkways. A few planks are missing.
 stilts(p,S,r){
  const at=[[0,0,6.4,7.4],[-13,-6,5.4,5.6],[12,-8,5.2,6],[-10,11,5,5.2],[13,9,5.8,5],[1,-17,4.8,5]];
  at.forEach(([x,z,w,d],i)=>{for(const s of [-1,0,1])for(const t of [-1,1])cyl(p,S.timber,x+s*w*.48,-.4,z+t*d*.46,.17,7.4,.13,8);box(p,S.plank,x,2.45,z,w+1.6,.2,d+1.6);const g=hutOn(p,S,x,2.55,z,w-.6,2.5,d-1.2,{lit:i===0||i===3,roof:i%2?S.steel:S.roof});g.rotation.y=(i%3-1)*.05;railing(p,S.timber,[[x-w/2-.7,2.55,z-d/2-.7],[x-w/2-.7,2.55,z+d/2+.7],[x+w/2+.7,2.55,z+d/2+.7]],.95);blockAt(p,x,z,w/2+.9,d/2+.9);lantern(p,x+w/2+.5,2.55,z+d/2+.4);
   if(i){const n=round(hypot(x,z)/.62);for(let k=4;k<n-3;k++){if(r()<.1)continue;const q=box(p,S.plank,x*k/n,2.4+.03*r()-(i===2&&k>n*.5?(k-n*.5)*.06:0),z*k/n,.52,.1,1.5);q.rotation.y=atan2(-z,x)}for(let k=1;k<5;k++)for(const s of [-1,1])cyl(p,S.timber,x*k/5+s*.6*z/hypot(x,z),-.6,z*k/5-s*.6*x/hypot(x,z),.1,6.6,.08,7)}});
  for(let i=0;i<9;i++)rod(p,S.timber,[-3.4+i*.02,2.5,4.7],[-3.4+i*.9,4.6,5.6],.035,.03,5);pipe(p,S.rope,[[-3.2,4.4,5.5],[0,3.9,5.7],[4,4.5,5.6]],.02,false,14);for(let i=0;i<8;i++)ball(p,S.bone,-2.6+i*.8,3.65,5.65,.07,.3,.12);const canoe=limbTube(p,S.timber,[[6,.1,14],[8.4,-.1,15],[11,.1,16]],[.1,.55,.1],10,18);canoe.scale.y=.7
 },
 // A derrick at the end of a loading pier, with its winch house on the bank. The water lies toward -z.
 crane(p,S,r){
  for(let i=0;i<10;i++){for(const s of [-1,1])cyl(p,S.timber,s*3.1,-1.4,-8-i*2.7,.24,9.6,.2,8);box(p,S.timber,0,2.5,-8-i*2.7,7,.32,.36)}for(let i=0;i<34;i++)if(r()>.07)box(p,S.plank,(r()-.5)*.1,2.75,-7.4-i*.8,6.6,.16,.72);lodges.push({x:p.position.x-sin(p.rotation.y)*20,z:p.position.z-cos(p.rotation.y)*20,w:2.4,d:2.4,y:2.83,dock:true});
  lattice(p,S.paint,0,-29,2.8,20,5,2.2,6,.17);box(p,S.paint,0,21,-29,5.4,2.6,5.4);for(let i=0;i<4;i++)box(p,S.hole,-1.8+i*1.2,21.2,-31.75,.8,1.1,.08);box(p,S.iron,0,20.6,-23.6,3.4,2,3.2);
  const j=group(p,0,22.6,-30);j.rotation.x=.5;for(const s of [-1,1])truss(j,S.paint,[s*.95,0,0],[s*.95,0,-27],1.7,13,.11);for(let k=0;k<=13;k++)rod(j,S.paint,[-.95,0,-k*27/13],[.95,0,-k*27/13],.08,.08,5);
  lattice(p,S.paint,0,-29,22.3,29,2,.6,3,.1);for(const s of [-1,1]){rod(p,S.rope,[s*.3,29,-29],[s*.7,35.4,-53.6],.045);rod(p,S.rope,[s*.3,29,-29],[s*1.4,21.4,-23.4],.045)}rod(p,S.rope,[0,35.4,-53.6],[0,7.4,-53.6],.045);
  // What hangs from it: a grab with some of its teeth gone, or a hook that has been pulled straight.
  if(region===5||region===4){limbTube(p,S.iron,[[0,7.6,-53.6],[0,5.6,-53.6],[.2,3.6,-53.6],[.5,1.6,-53.4]],[.2,.34,.34,.12],12,20)}else for(const s of [-1,1]){const q=mesh(p,new T.CylinderGeometry(1.7,1.7,2.6,18,1,true,s>0?0:PI,PI*.62),S.iron,0,5.6,-53.6);q.rotation.set(0,PI/2,PI/2);for(let i=0;i<4;i++)if(!(s>0&&i%2))cyl(p,S.iron,s*.5,3.8,-54.6+i*.68,.13,.8,.02,6)}
  hutOn(p,S,7.4,1.6,3,6,3.2,8,{wall:region===4?S.pale:S.timber});cyl(p,S.iron,-5,2.7,1,1.2,3.4,1.2,20).rotation.z=PI/2;for(let i=0;i<6;i++)hoop(p,S.rope,-5.9+i*.36,2.7,1,1.28,.08).rotation.y=PI/2;if(region===4)for(let i=0;i<5;i++){rod(p,S.iron,[-2.4+i*.5,2.2,6],[-2.2+i*.5,5.4,6.5],.045,.02);cyl(p,S.iron,-2.18+i*.5,5.5,6.53,.12,.5,.01,6)}
  blockAt(p,0,-29,3.4);blockAt(p,7.4,3,3.2,4.2);for(let i=0;i<7;i++)blockAt(p,0,-8-i*4,3.3,2)
 },
 // Buoys of every sort, brought together by the current. They ride up and down with the waves.
 buoys(p,S,r){
  const c=cos(p.rotation.y),s=sin(p.rotation.y),line=region===5,n=line?11:20;
  for(let i=0;i<n;i++){
   const a=i*2.4,q=line?0:5+5.6*sqrt(i),x=line?(i-5)*9:cos(a)*q,z=line?2*sin(i):sin(a)*q,g=group(world,p.position.x+x*c+z*s,0,p.position.z-x*s+z*c),kind=line?3:i%4,k=.9+r()*.7,h=group(g);h.rotation.set((r()-.5)*.36,r()*6,(r()-.5)*.36);h.scale.setScalar(k);
   if(kind===0){cyl(h,S.paint,0,.5,0,1.1,2,1.1,18);cyl(h,S.paint,0,2.3,0,.9,1.7,.2,18);hoop(h,S.iron,0,3.3,0,.22,.05)}
   else if(kind===1){cyl(h,S.paint,0,.2,0,1.6,.9,1.5,20);lattice(h,S.iron,0,0,.6,4,1.8,.7,3,.05);cyl(h,S.iron,0,2.2,0,.42,.7,.2,14);ball(h,S.warm,0,4.2,0,.17)}
   else if(kind===2){ball(h,S.hull,0,.5,0,1.25);for(let j=0;j<9;j++){const e=j*2.4,y=.9-j*.2,w=sqrt(max(0,1-y*y));rod(h,S.iron,[cos(e)*w*1.2,.5+y*1.2,sin(e)*w*1.2],[cos(e)*w*1.6,.5+y*1.6,sin(e)*w*1.6],.09,.05,6)}}
   else{cyl(h,S.pale,0,.7,0,.6,3.4,.6,16);cyl(h,S.paint,0,1.9,0,.63,.5,.63,16);rod(h,S.steel,[0,2.4,0],[0,5,0],.05);box(h,S.glass,.3,3.4,0,.05,.8,.9);ball(h,S.red,0,5.1,0,.14)}
   for(let j=0;j<5;j++)hoop(h,S.iron,1.1+j*.05,-.2-j*.35,0,.17,.05).rotation.set(j%2*PI/2,0,0);batch(h);floats.push(g);g.userData.steady=true;solids.push({x:g.position.x,z:g.position.z,w:.9,d:.9})
  }
 }
};
// After the land is there: put everything up. What stands on the shore looks out over the water.
function buildPlaces(){
 placeLamps=[];const S=placeStyle();
 for(const b of bases){
  const p=group(world,b.x,0,b.z),r=rng(8111+b.mark.id*37);p.rotation.y=b.kind==='statue'?atan2(-b.x,LAKE.z-b.z):b.on==='shore'?-b.turn+(b.kind==='crane'?PI:b.kind==='bones'?PI:0):b.turn;
  placeKinds[b.kind](p,S,r);const loose=[];p.traverse(o=>{if(o.userData.keep)loose.push(o)});for(const o of loose)p.remove(o);batch(p);for(const o of loose)p.add(o);
  p.traverse(o=>{if(o.isMesh)o.castShadow=true});props.push({x:b.x,z:b.z,o:p,range:2600})
 }
}
