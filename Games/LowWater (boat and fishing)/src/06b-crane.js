// The crane on the Ironside: a knuckle boom on a pedestal, on the centreline at true scale. Angles are in the boat's frame, slew 0 toward the bow.
const CRANE={z:2.9,up:1.9,boom:6,jib:5};
let craneMats=null;
function craneFinish(){
 if(craneMats)return craneMats;
 const grime=mapTexture(512,256,c=>{
  c.fillStyle='#d8981a';c.fillRect(0,0,512,256);
  for(let i=0;i<900;i++){c.fillStyle=`rgba(${rand()<.5?'255,214,120':'74,42,12'},${.03+.06*rand()})`;c.fillRect(rand()*512,rand()*256,6+rand()*90,1+rand()*2)}
  for(let i=0;i<26;i++){const x=rand()*512,y=rand()*256,r=2+rand()*7,g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba(74,34,14,.75)');g.addColorStop(1,'rgba(74,34,14,0)');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);c.fillStyle='rgba(74,34,14,.16)';c.fillRect(x-1,y,2,20+rand()*40)}
 });
 const tape=mapTexture(256,64,c=>{c.fillStyle='#e8b21e';c.fillRect(0,0,256,64);c.fillStyle='#15181a';for(let x=-64;x<256;x+=64){c.beginPath();c.moveTo(x,64);c.lineTo(x+32,64);c.lineTo(x+96,0);c.lineTo(x+64,0);c.fill()}});
 tape.wrapS=T.RepeatWrapping;
 craneMats={paint:std(0xffffff,.46,.22,{map:grime,bumpMap:noiseMap,bumpScale:.12}),tape:std(0xffffff,.5,.1,{map:tape}),steel:std(0x39424a,.45,.7),wire:std(0x8d979c,.4,.75),lamp:flat(0xff4a2a),flood:std(0xfaf6e8,.18,.1,{emissive:0xffecc2,emissiveIntensity:.5})};
 for(const m of Object.values(craneMats)){m.keep=true;if(m.map)m.map.keep=true}return craneMats
}
// A tapered beam with soft edges, running forward from the origin.
function beam(p,m,L,w0,h0,w1,h1,z=0,rep=1){
 const P=[],U=[],I=[],n=20,q=v=>Math.sign(v)*pow(abs(v),.34);
 for(const [k,w,h]of [[0,w0,h0],[1,w1,h1]])for(let j=0;j<=n;j++){const a=(j+.5)/n*TAU;P.push(q(cos(a))*w/2,q(sin(a))*h/2,z-k*L);U.push(k*rep,j/n)}
 for(let j=0;j<n;j++)I.push(j,j+1,j+n+1,j+1,j+n+2,j+n+1);
 for(const k of [0,1]){const c=P.length/3;P.push(0,0,z-k*L);U.push(k,.5);const o=c+1;for(let j=0;j<=n;j++){const i=k*(n+1)+j;P.push(P[i*3],P[i*3+1],P[i*3+2]);U.push(k,j/n);if(j<n)k?I.push(c,o+j,o+j+1):I.push(c,o+j+1,o+j)}}
 return mesh(p,geometry(P,I,U),m)
}
function craneModel(root,deck){
 const {paint,tape,steel,wire,lamp,flood}=craneFinish(),pin=(p,m,y,z,r,w)=>{const o=cyl(p,m,0,y,z,r,w,r,24);o.rotation.z=PI/2;return o};
 const base=group(root,0,deck,CRANE.z),turn=group(root,0,deck+1.26,CRANE.z),boom=group(turn,0,CRANE.up-1.26,0),jib=group(boom,0,0,-CRANE.boom);
 // Pedestal, bolted through the deck, with the operator's levers on its forward side.
 cyl(base,steel,0,.03,0,.68,.06,.66,36);cyl(base,paint,0,.6,0,.46,1.12,.37,36);cyl(base,tape,0,.34,0,.448,.24,.432,36);cyl(base,steel,0,1.19,0,.5,.12,.5,36);hoop(base,chrome,0,1.12,0,.47,.012).rotation.x=PI/2;
 for(let i=0;i<12;i++){const a=i*TAU/12;cyl(base,chrome,cos(a)*.59,.07,sin(a)*.59,.028,.035,.028,6)}
 for(let i=0;i<6;i++){const g=group(base);g.rotation.y=i*TAU/6+.2;box(g,paint,.53,.2,0,.17,.3,.035)}
 cushion(base,steel,0,.98,-.5,.5,.16,.22);for(let i=0;i<4;i++){const x=-.17+i*.113;rod(base,chrome,[x,1.05,-.52],[x,1.24,-.56],.009);ball(base,i%2?orange:dark,x,1.25,-.562,.024)}
 // Turret, winch and counterweight.
 const T0=group(null);cyl(T0,paint,0,.05,0,.52,.1,.5,36);
 for(const s of [-1,1]){cushion(T0,paint,s*.285,.4,-.02,.09,.78,.6);cushion(T0,paint,s*.285,.24,.4,.09,.42,.56);cyl(T0,steel,s*.2,.34,.45,.24,.03,.24,28).rotation.z=PI/2;ball(T0,steel,s*.34,.64,0,.05,.115,.115)}
 pin(T0,chrome,.64,0,.075,.74);pin(T0,steel,.34,.45,.12,.44);for(let i=0;i<13;i++)hoop(T0,wire,-.162+i*.027,.34,.45,.155,.0165).rotation.y=PI/2;
 cushion(T0,steel,0,.34,.86,.98,.56,.34);box(T0,tape,0,.34,1.03,.72,.25,.01);cyl(T0,dark,.46,.34,.45,.12,.24,.12,24).rotation.z=PI/2;box(T0,steel,0,.14,-.42,.22,.16,.2);
 // Top seat on the port side, with a rail round it, a foot platform and a lever console. High enough to walk under.
 {const x=SEAT.x,pad=std(0x303739,.76),web=std(0xa37d57,.75);
  cushion(T0,steel,x,.66,-.13,.66,.05,.98);for(let i=0;i<7;i++)box(T0,alloy,x,.69,-.54+i*.135,.56,.008,.03);for(const z of [-.38,.12])rod(T0,steel,[-.28,.46,z],[x-.1,.64,z],.034);cyl(T0,steel,x,.83,.14,.06,.3,.075,20);
  cushion(T0,pad,x,1.0,.1,.48,.11,.46);cushion(T0,web,x,1.045,.09,.4,.05,.39);const back=cushion(T0,pad,x,1.3,.35,.46,.52,.09);back.rotation.x=.14;const inlay=cushion(T0,web,x,1.3,.315,.36,.42,.05);inlay.rotation.x=.14;for(const s of [-1,1]){cushion(T0,pad,x+s*.27,1.2,.12,.055,.05,.3);rod(T0,steel,[x+s*.24,1.0,.16],[x+s*.27,1.18,.14],.012)}
  pipe(T0,chrome,[[x+.28,.68,-.6],[x+.28,1.02,-.63],[x,1.05,-.65],[x-.33,1.05,-.6],[x-.37,1.08,-.1],[x-.37,1.1,.35],[x-.3,1.1,.5],[x+.1,1.1,.54]],.017,false,60);for(const [u,z]of [[-.33,-.6],[-.37,-.1],[-.33,.45]])rod(T0,chrome,[x+u,.67,z],[x+u,1.07,z],.014);
  cushion(T0,paint,x,.94,-.5,.46,.56,.14);cushion(T0,dark,x,1.235,-.47,.54,.06,.22);box(T0,tape,x,.8,-.572,.4,.06,.004);
 }
 // Its counterpart to starboard, on a platform of the same size: the oil tank and the pump that work the crane.
 {const x=-SEAT.x;cushion(T0,steel,x,.66,-.13,.66,.05,.98);for(let i=0;i<7;i++)box(T0,alloy,x,.69,-.54+i*.135,.56,.008,.03);for(const z of [-.38,.12])rod(T0,steel,[.28,.46,z],[x+.1,.64,z],.034);
  cushion(T0,paint,x,1.03,.13,.5,.62,.56);cushion(T0,dark,x,1.355,.13,.44,.04,.5);cyl(T0,chrome,x-.12,1.4,.0,.045,.06,.045,20);cyl(T0,steel,x+.09,1.44,.24,.07,.15,.07,24);cyl(T0,orange,x+.09,1.525,.24,.055,.02,.055,24);box(T0,tape,x,.84,-.152,.42,.08,.004);
  cushion(T0,steel,x,.86,-.42,.4,.3,.3);cyl(T0,dark,x,.9,-.42,.13,.44,.13,26).rotation.z=PI/2;for(const s of [-1,1]){cyl(T0,chrome,x+s*.225,.9,-.42,.1,.012,.1,24).rotation.z=PI/2;pipe(T0,rubber,[[x+s*.1,1.0,-.42],[x+s*.12,1.2,-.36],[x+s*.12,1.22,-.2],[x+s*.12,1.14,-.13]],.018,false,20)}
  for(const z of [-.1,.05])pipe(T0,rubber,[[x-.24,.8,z],[.66,.78,z],[.5,.62,z*.6],[.34,.6,z*.5]],.02,false,22);
  pipe(T0,chrome,[[x-.28,.68,-.6],[x-.28,1.02,-.63],[x,1.05,-.65],[x+.33,1.05,-.6],[x+.37,1.08,-.1],[x+.37,1.1,.35],[x+.3,1.1,.5],[x-.1,1.1,.54]],.017,false,60);for(const [u,z]of [[.33,-.6],[.37,-.1],[.33,.45]])rod(T0,chrome,[x+u,.67,z],[x+u,1.07,z],.014);
 }
 // Main boom.
 const B=group(null);beam(B,paint,CRANE.boom+.16,.36,.52,.27,.36,.26);beam(B,tape,.62,.29,.385,.282,.372,-4.95,3);
 for(const s of [-1,1]){
  cushion(B,steel,s*.16,0,-CRANE.boom+.02,.06,.46,.5);const t=group(B,s*.171,.0,-2.75);t.rotation.y=s*PI/2;plate(t,'IRONSIDE   30 T',0,0,0,2.3,.25,'#d8981a','#1b1d1c',92);
  pipe(B,rubber,[[s*.07,.33,.1],[s*.08,.29,-1.8],[s*.07,.235,-4.2],[s*.09,.24,-5.7]],.016,false,30);
  cushion(B,dark,s*.23,-.16,-3.9,.13,.17,.2);mesh(B,unitBox,flood,s*.23,-.25,-3.9,false).scale.set(.1,.012,.16)
 }
 rod(B,wire,[0,.37,.42],[0,.3,-CRANE.boom+.05],.012);pin(B,steel,.24,-CRANE.boom+.02,.11,.07);pin(B,chrome,0,-CRANE.boom,.07,.46);box(B,steel,0,-.29,-2.02,.16,.16,.24);box(B,steel,0,.3,-3.86,.15,.14,.24);
 cyl(B,dark,0,.4,-CRANE.boom+.3,.045,.06);ball(B,lamp,0,.45,-CRANE.boom+.3,.045,.05,.045);
 // Jib, with the sheave the cable runs over.
 const J=group(null);beam(J,paint,CRANE.jib+.1,.26,.33,.17,.2,.12);beam(J,tape,.5,.2,.232,.192,.222,-4.2,3);
 for(const s of [-1,1]){cushion(J,steel,s*.1,0,-CRANE.jib,.035,.3,.38);box(J,steel,s*.07,.3,.13,.035,.36,.2);pipe(J,rubber,[[s*.05,.2,-.2],[s*.05,.17,-2],[s*.045,.13,-4]],.013,false,20)}
 pin(J,wire,.02,-CRANE.jib,.145,.07);pin(J,chrome,.02,-CRANE.jib,.03,.27);rod(J,wire,[0,.24,-.05],[0,.165,-CRANE.jib],.012);ball(J,lamp,0,.18,-CRANE.jib+.32,.035);
 // Hook block. Its origin is the bowl of the hook.
 const hook=group(root),K=group(null);cushion(K,paint,0,.66,0,.27,.4,.17);for(const s of [-1,1])box(K,tape,0,.66,s*.087,.22,.3,.004);pin(K,steel,.8,0,.13,.06);cyl(K,chrome,0,.41,0,.04,.14,.04,20);
 limbTube(K,steel,[[0,.36,0],[0,.24,0],[.045,.15,0],[.125,.05,0],[.1,-.06,0],[0,-.1,0],[-.11,-.04,0],[-.135,.07,0]],[.042,.05,.056,.058,.056,.05,.038,.02],14,34);rod(K,wire,[-.12,.05,0],[.03,.2,0],.012);
 const bar=(p,m)=>mesh(p,craneBar,m);
 const rams=[bar(turn,steel),bar(turn,chrome),bar(boom,steel),bar(boom,chrome)],cable=bar(root,wire);
 for(const [p,g]of [[base,null],[turn,T0],[boom,B],[jib,J],[hook,K]]){batch(g||p);if(g)p.add(g)}
 const levers=[-.17,.17].map(x=>{const g=group(turn,SEAT.x+x*1.25,1.26,-.45);cyl(g,rubber,0,.02,0,.034,.05,.022,18);rod(g,chrome,[0,.02,0],[0,.13,0],.008);limbTube(g,dark,[[0,.1,0],[0,.155,0],[0,.215,0]],[.015,.019,.02],16,14);cyl(g,orange,0,.222,0,.012,.008);batch(g);return g});
 const screen=dialScreen(turn,.2,.12,SEAT.x,1.375,-.53);screen.rotation.x=-.42;{const g=group(turn,SEAT.x,1.375,-.545);g.rotation.x=-.42;cushion(g,rubber,0,0,-.004,.235,.15,.03);rod(g,steel,[0,-.05,-.01],[0,-.12,.03],.012);batch(g)}
 return {levers,screen,base,turn,boom,jib,hook,cable,rams,slew:PI,a:1.18,j:-1.05,drop:.62,tip:vec(),sway:vec(),sv:vec(),pv:vec(),pt:vec()}
}
// Working gear along the hull and on the after deck, true to scale.
function workDeck(root,deck,d){
 const {tape,steel}=craneFinish(),g=group(root),hb=d[6]/2;
 for(const s of [-1,1])for(const z of [-3.6,-2,2.7,4.3]){
  const t=group(g,s*(hb*(z<-3?.94:.995)+.12),.63,z);t.rotation.y=PI/2-s*(z<-3?.12:0);mesh(t,new T.TorusGeometry(.27,.11,12,30),rubber);hoop(t,dark,0,0,0,.18,.03);
  for(const k of [-1,1])rod(g,ropeMat,[s*(hb*(z<-3?.94:.995)+.1),.84,z+k*.12],[s*hb*(z<-3?.9:.955),1.05,z+k*.09],.014)
 }
 // Fish hold between the leaning post and the crane, and a painted warning ring round the pedestal.
 box(g,steel,0,deck+.02,1.5,1.7,.05,1.02);box(g,dark,0,deck+.05,1.5,1.56,.02,.88);for(const s of [-1,1]){box(g,alloy,s*.4,deck+.068,1.5,.72,.018,.8);box(g,chrome,s*.4,deck+.085,1.82,.2,.02,.03)}
 {const P=[],I=[],U=[];for(let i=0;i<=72;i++){const a=i/72*TAU;for(const r of [.76,.95]){P.push(cos(a)*r,deck+.012,CRANE.z+sin(a)*r);U.push(i/72*9,r>.8?1:0)}if(i<72){const k=i*2;I.push(k,k+2,k+1,k+1,k+2,k+3)}}mesh(g,geometry(P,I,U),tape,0,0,0,false)}
 for(const s of [-1,1]){box(g,tape,s*(hb-.2),1.06,4.4,.2,.012,1.9);cyl(g,steel,s*(hb-.42),deck+.17,4.55,.09,.34,.09,20);cyl(g,steel,s*(hb-.42),deck+.34,4.55,.13,.04,.13,20)}
 batch(g)
}
const craneBar=new T.CylinderGeometry(1,1,1,14);craneBar.keep=true;
const _ca=vec(),_cb=vec(),_cd=vec(),_cp=vec(),_cu=vec(0,1,0),_ce=new T.Quaternion();
function stretch(m,a,b,r){_cd.subVectors(b,a);const l=max(.001,_cd.length());m.position.copy(a).addScaledVector(_cd,.5);m.scale.set(r,l,r);m.quaternion.setFromUnitVectors(_cu,_cd.divideScalar(l))}
// Only fish too big to swing aboard by hand, and only from the deck of the crane boat.
const craned=f=>!!f&&boat?.id===8&&onDeck()&&(f.cm>112||manning())&&!f.myth;
function poseCrane(b,dt){
 const k=b.crane;if(!k)return;
 const c=fishery,f=c?.target,show=showcase?.userData.crane?showcase.userData:null,deck=b.deck+CRANE.up,{boom:L1,jib:L2}=CRANE;
 let slew=PI,a=1.18,j=-1.05,drop=.62,aim=null,high=0,grip=false,quick=1,pose=null;
 if(show){aim=show.at;high=show.high;grip=true;quick=3}
 else if(c?.stage?.beat==='crane'){aim=c.stage.hook;high=c.stage.high;grip=true;quick=3}
 else if(manning()){pose=boomPose(k);({aim=null,high=0,grip=false,quick=1}=pose);if(!aim)({slew,a,j,drop}=pose)}
 else if(f&&hooked()&&(craned(f)||f.myth&&onDeck()&&c.stage?.way!=='leap')){
  // It follows the fish round while it is fought. On the monster it takes part of the weight.
  aim=c.pos;high=5.9;grip=f.myth&&!!c.stage&&dist(b.point(0,CRANE.z),c.pos)<9;if(grip)high=max(7,c.pos.y+3)
 }
 else if(k.stow=helm()&&abs(b.speed)>(k.stow?3.5:6)){
  // Under way it folds forward over the hardtop, clear of the view ahead.
  const round=abs(wrap(k.slew));slew=0;a=round>.5?1.18:.5;j=round>.5?-1.05:3.42;drop=.3;quick=.9
 }
 if(aim){
  const q=b.root.worldToLocal(_cp.set(aim.x,high,aim.z)),x=q.x,z=q.z-CRANE.z,H=q.y-deck,R=grip||pose?max(1.6,hypot(x,z)):clamp(hypot(x,z)-.4,4.2,7.6),d=clamp(hypot(R,H),1.4,L1+L2-.06);
  slew=pose?.slew??atan2(x,-z);a=min(rigger.swap?1.95:1.66,atan2(H,R)+Math.acos(clamp((L1*L1+d*d-L2*L2)/(2*L1*d),-1,1)));j=atan2(H-L1*sin(a),R-L1*cos(a));drop=pose?high-aim.y-.8:high-2.7
 }
 const w=1.5*quick*dt;k.slew=wrap(k.slew+clamp(wrap(slew-k.slew)*(1-exp(-dt*5)),-w,w));k.a+=clamp((a-k.a)*(1-exp(-dt*3.4)),-w*.6,w*.6);k.j+=clamp((j-k.j)*(1-exp(-dt*3.4)),-w*1.5,w*1.5);k.drop=damp(k.drop,drop,2.2,dt);
 k.turn.rotation.y=-k.slew;k.boom.rotation.x=k.a;k.jib.rotation.x=k.j-k.a;
 // Rams, worked out from where each end is pinned.
 const pinned=(o,y,z,r,y0,z0)=>o.set(0,y0+y*cos(r)-z*sin(r),z0+y*sin(r)+z*cos(r)),ram=(m0,m1,A,B,L)=>{_cp.subVectors(B,A).normalize().multiplyScalar(L).add(A);stretch(m0,A,_cp,.1);stretch(m1,_cp,B,.056)};
 ram(k.rams[0],k.rams[1],_ca.set(0,.16,-.42),pinned(_cb,-.29,-2.02,k.a,CRANE.up-1.26,0),1.45);
 ram(k.rams[2],k.rams[3],_ca.set(0,.36,-3.86),pinned(_cb,.44,.13,k.j-k.a,0,-L1),1.5);
 const r=L1*cos(k.a)+L2*cos(k.j);k.tip.set(sin(k.slew)*r,deck+L1*sin(k.a)+L2*sin(k.j),CRANE.z-cos(k.slew)*r);
 // The hook swings when the boat or the boom changes speed.
 if(dt>0){
  const f2=forward(b.yaw),r2=right(b.yaw),dx=b.v.x-k.pv.x,dz=b.v.z-k.pv.z;k.pv.copy(b.v);
  k.sv.x-=clamp((dx*r2.x+dz*r2.z)*.55,-1,1)+clamp(k.tip.x-k.pt.x,-.1,.1)*1.4;k.sv.z-=clamp(-(dx*f2.x+dz*f2.z)*.55,-1,1)+clamp(k.tip.z-k.pt.z,-.1,.1)*1.4;k.pt.copy(k.tip);
  k.sv.x+=(-k.sway.x*9.8/(k.drop+.8)-k.sv.x*1.1)*dt;k.sv.z+=(-k.sway.z*9.8/(k.drop+.8)-k.sv.z*1.1)*dt;k.sway.addScaledVector(k.sv,dt);const lim=.55*(k.drop+.4),l=k.sway.length();if(l>lim)k.sway.multiplyScalar(lim/l)
 }
 const h=k.hook.position,to=grip?b.root.worldToLocal(_cp.copy(aim)):_cp.set(k.tip.x+k.sway.x,k.tip.y-k.drop-.8,k.tip.z+k.sway.z);
 k.hold=damp(k.hold||0,grip?1:0,grip?40:3,dt);h.copy(grip?to:_ca.copy(h).lerp(to,1-k.hold*.9));
 k.hook.quaternion.copy(_ce.copy(b.root.quaternion).invert()).multiply(_ce.setFromAxisAngle(_cu,-k.slew));
 stretch(k.cable,k.tip,_cb.copy(h).addScaledVector(_cu,.82),.016)
}
