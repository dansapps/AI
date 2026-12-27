// Bird models. Every feather of the wings and tail is its own strip, laid out as on a real wing: primaries from the hand, secondaries from the forearm, coverts over their roots.
// Each model holds two poses, spread for flight and folded for standing or swimming, and the graphics card blends between them. x is forward, y up, z to the right. Metres.
// body rows: x and y in flight, x and y at rest, half height, half width, from the tail to the brow. wing: shoulder, arm and hand length, sweep, longest primary and secondary, how much the fingers part.
const birdKinds={
 gull:{len:.6,body:[[-.2,.0,-.195,-.045,.018,.03],[-.13,-.002,-.128,-.03,.045,.054],[-.02,-.012,-.02,-.002,.068,.073],[.07,-.008,.058,.032,.062,.066],[.13,.004,.092,.074,.043,.045],[.18,.012,.108,.118,.034,.034],[.222,.016,.135,.152,.035,.033],[.252,.012,.166,.154,.026,.024]],beak:[.056,.0125,.0085,.35],eye:[.226,.026,.143,.162,.0052],
  wing:{at:[.066,.032,.05],arm:.27,hand:.13,bow:.05,P:.31,S:.155,point:1,slot:0,n:[10,13]},tail:[.13,.5,.028],legs:{at:[-.02,-.05,.026],up:.05,down:.06,foot:.05,web:1,c:0xd9a08e},
  beat:2.9,speed:10.5,glide:.72,lift:.11,c:{beak:0xe2b23a,body:(t,up)=>up>.25&&t<.62?0x9aa6b0:0xf4f5f3,arm:0x9aa6b0,under:0xf1f2f0,P:(i,t)=>t>.52-.3*i?(t>.94?0xf2f2f0:0x17191b):0xa4aeb7,S:(i,t)=>t>.86?0xf4f4f2:0xa0abb4,tail:()=>0xf6f6f4}},
 eagle:{len:.9,body:[[-.27,0,-.19,-.185,.034,.05],[-.18,-.004,-.135,-.13,.07,.08],[-.03,-.016,-.035,-.01,.104,.112],[.1,-.01,.035,.1,.09,.1],[.17,.004,.06,.168,.062,.068],[.23,.014,.078,.222,.052,.052],[.278,.02,.108,.262,.048,.045],[.312,.016,.142,.266,.036,.03]],beak:[.062,.026,.016,1.1],eye:[.284,.032,.116,.276,.0085],
  wing:{at:[.1,.045,.07],arm:.42,hand:.17,bow:.06,P:.47,S:.4,point:.12,slot:1,n:[10,14]},tail:[.27,.72,.05],legs:{at:[-.03,-.07,.045],up:.08,down:.07,foot:.085,web:0,c:0xe3ad2e},
  beat:2.3,speed:12.5,glide:.93,lift:.07,c:{beak:0xeab02c,body:t=>t>.66?0xf3efe6:0x2f2219,arm:0x382819,under:0x2a1e15,P:(i,t)=>t>.4?0x15110e:0x2c2018,S:(i,t)=>t>.5?0x211811:0x30231a,tail:()=>0xf1ede3}},
 vulture:{len:.72,body:[[-.22,0,-.16,-.145,.028,.04],[-.14,-.004,-.108,-.1,.062,.072],[-.02,-.014,-.025,-.005,.094,.102],[.08,-.008,.035,.075,.084,.094],[.14,0,.068,.13,.056,.062],[.18,-.004,.1,.152,.03,.032],[.21,-.004,.134,.158,.026,.024],[.232,-.006,.157,.154,.02,.017]],beak:[.036,.013,.009,1.1],eye:[.212,.002,.14,.163,.0042],
  wing:{at:[.08,.045,.065],arm:.4,hand:.16,bow:.05,P:.43,S:.34,point:.1,slot:1,n:[10,14]},tail:[.27,.42,.045],legs:{at:[-.03,-.06,.04],up:.07,down:.07,foot:.06,web:0,c:0xb9a89c},
  beat:2.2,speed:10.5,glide:.97,lift:.27,c:{beak:0xe7ddc4,body:t=>t>.72?0x9c3328:0x1e1916,arm:0x221c18,under:0x191512,P:()=>0x5e5852,S:()=>0x57514b,tail:()=>0x2a2420}},
 goose:{len:.95,body:[[-.32,.014,-.32,.03,.018,.03],[-.2,.002,-.2,.006,.075,.083],[-.02,-.016,-.02,-.005,.118,.12],[.12,-.01,.115,.012,.092,.092],[.21,.004,.175,.07,.05,.05],[.29,.014,.185,.155,.031,.031],[.37,.02,.182,.245,.027,.027],[.43,.022,.205,.298,.034,.031],[.468,.018,.24,.3,.026,.022]],beak:[.052,.017,.0135,.12],eye:[.44,.034,.215,.312,.0055],
  wing:{at:[.12,.05,.075],arm:.31,hand:.13,bow:.05,P:.35,S:.22,point:.8,slot:.25,n:[10,13]},tail:[.13,.62,.05],legs:{at:[-.03,-.09,.045],up:.05,down:.08,foot:.08,web:1,c:0x22211f},
  beat:4.1,speed:15,glide:.12,lift:.05,c:{beak:0x151514,body:(t,up,a)=>t>.86&&t<.93&&up<.25&&up>-.75?0xefeee9:t>.56?0x161615:t<.12?0xeceae4:up<-.45?0xb9ab97:t>.42?0xa59681:0x6f6151,arm:0x64584b,under:0x8b8073,P:()=>0x2e2823,S:(i,t)=>t>.9?0xa39786:0x4e443a,tail:()=>0x1c1a18}},
 duck:{len:.56,body:[[-.215,.014,-.21,.026,.012,.022],[-.128,.004,-.13,.006,.047,.055],[0,-.008,0,-.002,.078,.082],[.085,-.004,.08,.01,.064,.066],[.135,.006,.112,.045,.039,.04],[.178,.014,.12,.092,.028,.028],[.214,.018,.138,.13,.034,.031],[.244,.014,.166,.134,.025,.022]],beak:[.05,.0105,.0145,.06],eye:[.222,.028,.146,.142,.0046],
  wing:{at:[.07,.03,.05],arm:.17,hand:.075,bow:.03,P:.21,S:.115,point:.95,slot:0,n:[10,11]},tail:[.075,.7,.03],legs:{at:[-.02,-.055,.03],up:.02,down:.04,foot:.05,web:1,c:0xd97a26},
  beat:8.2,speed:17,glide:.05,lift:.08,c:{beak:0xc9b23c,body:(t,up)=>t>.72?0x0f4a34:t>.665?0xecebe4:t>.44?0x4a2a1c:t<.14?0x16191a:up>.55?0x7d766c:0xa9a59d,arm:0x6f675d,under:0xd8d5cc,P:()=>0x5a5148,S:(i,t)=>i>.15&&i<.85?(t>.93?0xf2f2f0:t>.82?0x111318:t>.5?0x22439a:0xf0f0ee):0x675e54,tail:()=>0xdddad2}},
 loon:{len:.78,body:[[-.3,-.01,-.3,-.008,.014,.026],[-.18,-.008,-.18,-.01,.058,.082],[-.02,-.014,-.02,-.012,.078,.108],[.12,-.01,.12,-.006,.066,.082],[.2,0,.18,.032,.044,.046],[.27,.006,.198,.085,.034,.034],[.322,.008,.222,.124,.04,.035],[.362,.004,.258,.126,.028,.024]],beak:[.082,.0125,.0075,.1],eye:[.332,.02,.232,.138,.0058],
  wing:{at:[.11,.03,.06],arm:.22,hand:.1,bow:.04,P:.25,S:.12,point:1,slot:0,n:[10,12]},tail:[.05,.6,.03],legs:{at:[-.2,-.04,.03],up:.02,down:.04,foot:.07,web:1,c:0x1b1c1c},
  beat:4.6,speed:19,glide:.03,lift:.04,c:{beak:0x101112,body:(t,up,a)=>t>.7?0x0b1614:t>.6?(sin(a*34)>.1?0xe9e9e6:0x0f1312):up>-.12?(sin(t*190)*sin(a*26)>.42?0xe9e9e4:0x121414):0xf1f1ee,arm:0x141616,under:0xe4e4e0,P:()=>0x15181a,S:(i,t)=>t>.4?0x17191a:0x212425,tail:()=>0x101213}},
 heron:{len:1.1,body:[[-.24,.0,-.21,-.075,.024,.034],[-.15,-.004,-.14,-.055,.056,.064],[-.01,-.014,-.01,-.012,.082,.082],[.1,-.006,.085,.05,.066,.062],[.17,.012,.125,.14,.04,.036],[.2,.052,.098,.26,.026,.024],[.17,.088,.108,.375,.023,.022],[.215,.094,.148,.452,.026,.024],[.272,.08,.198,.466,.031,.026],[.312,.07,.24,.462,.022,.017]],beak:[.14,.0135,.0085,.05],eye:[.29,.086,.216,.474,.0055],
  wing:{at:[.085,.045,.055],arm:.38,hand:.15,bow:.05,P:.38,S:.33,point:.25,slot:.55,n:[10,14]},tail:[.16,.42,.04],legs:{at:[-.04,-.055,.032],up:.24,down:.24,foot:.1,web:0,c:0x5c5a45},
  beat:2.15,speed:8.6,glide:.2,lift:.06,c:{beak:0xc99a35,body:(t,up,a)=>t>.86?(up>.45?0x15181d:0xf0f0ec):t>.5?(up<-.5?0xd7d6d0:0x8e8f96):up<-.5?0x55585f:0x77828f,arm:0x76828f,under:0x59626d,P:()=>0x23282f,S:(i,t)=>t>.4?0x343b44:0x5c6773,tail:()=>0x6f7b88}},
 crow:{len:.48,body:[[-.16,0,-.135,-.085,.02,.03],[-.1,-.002,-.09,-.055,.044,.05],[-.01,-.008,-.012,-.004,.062,.064],[.06,-.004,.04,.045,.056,.058],[.105,.004,.066,.083,.042,.044],[.14,.01,.09,.112,.034,.034],[.166,.01,.118,.121,.026,.024]],beak:[.054,.017,.011,.5],eye:[.15,.018,.102,.121,.0045],
  wing:{at:[.055,.027,.042],arm:.19,hand:.085,bow:.035,P:.25,S:.19,point:.25,slot:.7,n:[10,11]},tail:[.18,.36,.035],legs:{at:[-.01,-.042,.024],up:.045,down:.05,foot:.045,web:0,c:0x1a1a1b},
  beat:4,speed:11,glide:.3,lift:.1,c:{beak:0x17171a,body:()=>0x15161b,arm:0x17181e,under:0x121317,P:()=>0x0f1014,S:()=>0x14151b,tail:()=>0x101116}},
 swallow:{len:.18,body:[[-.078,0,-.074,-.016,.004,.006],[-.044,-.001,-.043,-.009,.0125,.0145],[0,-.003,0,0,.021,.021],[.026,-.001,.024,.01,.019,.019],[.044,.002,.036,.022,.016,.016],[.058,.003,.049,.029,.012,.0125]],beak:[.0095,.004,.006,.2],eye:[.052,.006,.045,.032,.0022],
  wing:{at:[.024,.01,.014],arm:.044,hand:.026,bow:.016,P:.108,S:.04,point:1.35,slot:0,n:[9,8]},tail:[.078,.55,.012,1],legs:{at:[-.004,-.014,.008],up:.008,down:.008,foot:.01,web:0,c:0x2a2320},
  beat:8.6,speed:10.5,glide:.45,lift:.1,c:{beak:0x141416,body:(t,up)=>up>0?0x1a2c52:t>.72?0x9a4a26:0xe6d2b8,arm:0x1c2d50,under:0xb9a890,P:()=>0x1a1d26,S:()=>0x1c2638,tail:()=>0x19202e}},
 pelican:{len:1.2,body:[[-.3,0,-.29,-.05,.034,.046],[-.2,-.004,-.19,-.04,.09,.098],[-.02,-.02,-.02,-.012,.128,.128],[.12,-.008,.11,.05,.1,.1],[.18,.05,.15,.15,.054,.052],[.15,.112,.13,.28,.037,.036],[.2,.142,.158,.365,.042,.038],[.258,.13,.212,.374,.034,.03]],beak:[.33,.026,.019,.16],eye:[.224,.15,.18,.385,.0065],
  wing:{at:[.12,.055,.085],arm:.52,hand:.2,bow:.07,P:.42,S:.27,point:.45,slot:.45,n:[10,18]},tail:[.14,.7,.05],legs:{at:[-.03,-.09,.05],up:.06,down:.08,foot:.1,web:1,c:0x3a3b3e},
  beat:2.2,speed:10.5,glide:.62,lift:.05,c:{beak:0xc9a06a,body:(t,up)=>t>.66?0xefe7cf:t>.5?0x5b3a28:0x77695a,arm:0x7c6f61,under:0x9a8f82,P:()=>0x231f1c,S:(i,t)=>t>.5?0x4a4139:0x6b5f53,tail:()=>0x5d5248}}
};
// Other plumages of the same build.
birdKinds.egret={...birdKinds.heron,c:{beak:0xe8ae2a,body:()=>0xf6f6f3,arm:0xf5f5f2,under:0xf2f2ef,P:()=>0xf4f4f1,S:()=>0xf5f5f3,tail:()=>0xf5f5f3},legs:{...birdKinds.heron.legs,c:0x1d1e1e}};
birdKinds.hen={...birdKinds.duck,c:{beak:0xb5793a,body:(t,up,a)=>{const k=.5+.5*sin(t*120+a*9);return up<-.5?0xb39a78:t>.72?0x8a7356:k>.6?0x5a4531:0x957a59},arm:0x6e5941,under:0xcdbfa6,P:()=>0x54473a,S:(i,t)=>i>.15&&i<.85?(t>.93?0xf2f2f0:t>.82?0x111318:t>.5?0x22439a:0xf0f0ee):0x6a5844,tail:()=>0xa58e6d}};
birdKinds.raven={...birdKinds.crow,beat:3.2,glide:.55};
let featherMap=null;
// Left half: one flight feather. Right half: a tile of small overlapping body feathers.
function feathers(){
 if(featherMap)return featherMap;const r=rng(311);
 featherMap=mapTexture(256,256,c=>{
  c.clearRect(0,0,256,256);c.save();c.beginPath();c.moveTo(20,0);c.bezierCurveTo(8,90,8,190,30,232);c.quadraticCurveTo(58,262,88,236);c.bezierCurveTo(118,190,118,90,106,0);c.closePath();c.clip();
  c.fillStyle='#e9e9e9';c.fillRect(0,0,128,256);for(let i=0;i<150;i++){const y=i*2-30,k=r();c.strokeStyle=k<.5?'rgba(0,0,0,.13)':'rgba(255,255,255,.3)';c.lineWidth=.8+r();c.beginPath();c.moveTo(64,y);c.quadraticCurveTo(30,y+10,2,y+36);c.stroke();c.beginPath();c.moveTo(64,y);c.quadraticCurveTo(98,y+10,126,y+36);c.stroke()}
  const s=c.createLinearGradient(0,0,128,0);s.addColorStop(0,'rgba(0,0,0,.34)');s.addColorStop(.3,'rgba(0,0,0,0)');s.addColorStop(.75,'rgba(0,0,0,0)');s.addColorStop(1,'rgba(0,0,0,.3)');c.fillStyle=s;c.fillRect(0,0,128,256);c.fillStyle='rgba(30,24,18,.6)';c.fillRect(62.6,0,2.8,244);c.restore();
  c.save();c.beginPath();c.rect(128,0,128,256);c.clip();c.fillStyle='#dcdcdc';c.fillRect(128,0,128,256);
  for(let j=-1;j<17;j++)for(let i=-1;i<9;i++){const x=128+(i+(j&1)*.5)*16,y=j*16,q=.9+.1*n2(((i+8)%8)*7.3+((j+16)%16)*3.1,3);for(const X of [x,x+128,x-128]){if(X<112||X>272)continue;c.beginPath();c.moveTo(X-9,y-6);c.quadraticCurveTo(X-9,y+15,X,y+18);c.quadraticCurveTo(X+9,y+15,X+9,y-6);c.closePath();const g=c.createLinearGradient(0,y-6,0,y+18),v=round(238*q);g.addColorStop(0,`rgb(${v*.93|0},${v*.93|0},${v*.93|0})`);g.addColorStop(.75,`rgb(${v},${v},${v})`);g.addColorStop(1,`rgb(${min(255,v+14)},${min(255,v+14)},${min(255,v+14)})`);c.fillStyle=g;c.fill();c.strokeStyle='rgba(0,0,0,.1)';c.lineWidth=.7;c.stroke()}}
  c.restore()
 });featherMap.wrapS=T.ClampToEdgeWrapping;featherMap.keep=true;return featherMap
}
// One model: positions and normals in both poses, colours, and for each vertex which joint moves it.
// aW is side, share of the shoulder, share of the wrist, and how far it trails. aB marks neck, legs and head.
function birdGeometry(id){
 const K=birdKinds[id],P=[],Q=[],U=[],C=[],W=[],B=[],I=[],shade=col(0),add=(p,q,u,v,c,w=[0,0,0,0],b=[0,0,0])=>{P.push(...p);Q.push(...q);U.push(u,v);shade.set(c);C.push(shade.r,shade.g,shade.b);W.push(...w);B.push(...b);return P.length/3-1};
 const row=(k,c)=>{const i=min(K.body.length-2,floor(k)),q=k-i,a=K.body[max(0,i-1)][c],b=K.body[i][c],d=K.body[i+1][c],e=K.body[min(K.body.length-1,i+2)][c];return .5*(2*b+(d-a)*q+(2*a-5*b+4*d-e)*q*q+(3*b-a-3*d+e)*q*q*q)};
 // Body, neck and head in one skin.
 const N=30,M=14,n=K.body.length-1,neckFrom=id==='heron'||id==='egret'||id==='pelican'||id==='goose'||id==='loon'?.42:.45;
 for(let i=0;i<=N;i++){
  const t=lerp(i/N,.5-.5*cos(i/N*PI),.72),k=t*n,cap=t<.5?t/.04:(1-t)/.085,ends=cap<1?sqrt(max(0,1-(1-cap)**2)):1,ry=row(k,4)*ends,rz=row(k,5)*ends,e=.62;
  const ring=(cx,cy)=>{const x=row(k,cx),y=row(k,cy),dx=row(min(n,k+e),cx)-row(max(0,k-e),cx),dy=row(min(n,k+e),cy)-row(max(0,k-e),cy),l=hypot(dx,dy)||1;return [x,y,-dy/l,dx/l]},f=ring(0,1),r=ring(2,3);
  for(let j=0;j<=M;j++){
   const a=j/M*TAU,c=cos(a),s=sin(a),h=c>0?c:c*.94;
   add([f[0]+f[2]*h*ry,f[1]+f[3]*h*ry,s*rz],[r[0]+r[2]*h*ry,r[1]+r[3]*h*ry,s*rz],.505+.49*(1-abs(j/M*2-1)),1-t*2.6,K.c.body(t,c,a),[0,0,0,0],[smoothstep(t,neckFrom-.08,neckFrom+.08),0,smoothstep(t,.8,.88)]);
   if(i<N&&j<M){const q=i*(M+1)+j;I.push(q,q+1,q+M+1,q+1,q+M+2,q+M+1)}
  }
 }
 // Bill: an upper half that hooks as much as the kind calls for, and a lower half.
 const last=K.body[n],[bl,bh,bw,hook]=K.beak,headB=[1,0,1];
 for(const low of [0,1]){
  const base=P.length/3,R=8,L=7;
  for(let i=0;i<=L;i++){
   const t=i/L,flat=K.beak[3]<.13&&bw>bh?.35*t:0,ry=bh*(low?id==='pelican'?1.15*sin(PI*min(1,t*.9+.12)):.5:.8)*(1-t**1.7*(1-flat*.6)),rz=bw*(1-t**(flat?5:1.6))*(1+flat),drop=-hook*bh*t*t*1.3*(low?.35:1)-(low?bh*.42*(1-t*.7):0),x=bl*(low?.86:1)*t-.012*K.len/.6*(1-t);
   for(let j=0;j<=R;j++){const a=j/R*TAU,y=cos(a)*ry+drop,z=sin(a)*rz;const tone=low?.86:1,c=col(K.c.beak).multiplyScalar(tone*(1-.25*t*(id==='gull'?0:1)));add([last[0]+x,last[1]+y,z],[last[2]+x,last[3]+y,z],.75,.5,c.getHex(),[0,0,0,0],headB);if(i<L&&j<R){const q=base+i*(R+1)+j;I.push(q,q+1,q+R+1,q+1,q+R+2,q+R+1)}}
  }
 }
 // Eyes.
 {
  const [fx,fy,rx,ry,r]=K.eye,out=(cx,x,y)=>{let k=n*.7;while(k<n&&row(k,cx)<x)k+=.02;const d=(y-row(k,cx+1))/row(k,4);return row(k,5)*sqrt(max(.1,1-d*d))-r*.3},zf=out(0,fx,fy),zr=out(2,rx,ry),iris={eagle:0xe6bd3c,loon:0xa3160f,gull:0xe0cf74,heron:0xe2c23c,egret:0xe2c23c,vulture:0x6b2c22}[id]??0x1c1512;
  for(const s of [-1,1]){
   const base=P.length/3;for(let i=0;i<=4;i++)for(let j=0;j<=9;j++){const v=i/4*PI/2,a=j/9*TAU,x=sin(v)*cos(a)*r,y=sin(v)*sin(a)*r,z=cos(v)*r*.75;add([fx+x,fy+y,s*(zf+z)],[rx+x,ry+y,s*(zr+z)],.75,.5,i<2?0x050506:i===2?iris:i===3?iris:0x15110f,[0,0,0,0],headB);if(i<4&&j<9){const q=base+i*10+j;I.push(q,q+1,q+10,q+1,q+11,q+10)}}
  }
 }
 const w=K.wing,[sx,sy,sz]=w.at,span=w.arm+w.hand,wrist=[sx+w.bow,sy,sz+w.arm],bone=u=>{const z=u*span;return z<w.arm?[sx+w.bow*sin(z/w.arm*PI/2)-.35*w.bow*sin(z/w.arm*PI),sy,sz+z]:[sx+w.bow-(z-w.arm)*.32,sy,sz+z]};
 const jw=u=>[smoothstep(u,-.02,.12),smoothstep(u*span,w.arm*.86,w.arm*1.1)];
 // Folded, the wing lies along the flank: roots at the shoulder, tips crossing over the tail.
 const flank=(along,down,out)=>{
  // along runs from the shoulder back; past the tail end it keeps going the same way.
  const k=lerp(3.05,-1.1-.5*w.point,along),t=max(0,k),e=.05,x=row(t,2),y=row(t,3),dx=row(t+e,2)-row(max(0,t-e),2),dy=row(t+e,3)-row(max(0,t-e),3),l=hypot(dx,dy)||1,fx=dx/l,fy=dy/l,past=min(0,k)*abs(K.body[1][2]-K.body[0][2])*1.15;
  const h=max(row(t,4),.35*K.body[2][4]*(k<0?1:0)),b=max(row(t,5),.42*K.body[2][5]*(k<0?1:0)),c=lerp(.52,1.72,down)*(1-.2*along),r=cos(c)*h*1.04+out*.5;return [x+fx*past-fy*r,y+fy*past*(fy<0?.25:1)+fx*r,sin(c)*b*1.03+out]
 };
 const strip=(root,dir,len,wide,rest,colour,joints,up,order)=>{
  // A feather: five cross-sections, bent slightly down at the end and leaning on its neighbour.
  for(const s of [-1,1]){
   const base=P.length/3,side=[-dir[2],0,dir[0]];
   for(let i=0;i<=4;i++){
    const t=i/4,y=root[1]-.0016*order*K.len-.05*len*t*t*(1-up)+up*len*.16*t*t;
    for(const e of [-1,1]){const x=root[0]+dir[0]*len*t+side[0]*wide*e*.5,z=root[2]+dir[2]*len*t+side[2]*wide*e*.5,q=rest(t,e);add([x,y+e*wide*.05,s*z],[q[0],q[1],s*q[2]],e<0?.03:.47,1-t*.985,colour(t),[s,joints[0],joints[1],t*len])}
    if(i<4){const q=base+i*2;s>0?I.push(q,q+1,q+2,q+1,q+3,q+2):I.push(q,q+2,q+1,q+1,q+2,q+3)}
   }
  }
 };
 const [np,ns]=w.n;
 for(let i=0;i<np;i++){
  // Primaries fan from pointing back at the wrist to pointing out at the tip.
  const k=i/(np-1),u=(w.arm+w.hand*(.12+.88*k))/span,root=bone(u),a=lerp(1.36,.2+.1*(1-w.point),k**.9),len=w.P*(w.point>.7?lerp(.62,1,k**.8):lerp(.86,1,sin(k*2.3)))*(i===np-1&&w.slot>.4?.86:1),wide=(w.slot?lerp(.155,.1,k):lerp(.17,.12,k))*w.P*(w.slot>.4?.86:1);
  strip(root,[-sin(a),0,cos(a)],len,wide,(t,e)=>flank(.34+.12*k*(1-t)+t*(.5+.2*k),.62-.42*k+.16*e*(1-t*.6),.004+.0012*(np-i)*K.len),t=>K.c.P(k,t),[1,1],w.slot*.9*smoothstep(k,.2,1),i*.5)
 }
 for(let i=0;i<ns;i++){
  const k=i/(ns-1),u=(w.arm*(-.12+1.1*k))/span,root=bone(max(0,u));if(u<0)root[2]+=u*span;const len=w.S*lerp(1,w.P*.62/w.S*.92,k**2.6)*(i<2?.86+.07*i:1),a=lerp(1.62,1.38,k);
  strip(root,[-sin(a),0,cos(a)],len,w.arm/ns*2.05,(t,e)=>flank(.06+.3*k+t*(.42+.1*k),.95-.62*k*.4-.1*t+.11*e,.006+.0008*i*K.len),t=>K.c.S(k,t),jw(max(0,u)),0,-1-i*.25)
 }
 // Coverts: a skin over the arm and the roots of the feathers, thicker at the front.
 for(const s of [-1,1])for(const low of [0,1]){
  const base=P.length/3,A=13,D=5;
  for(let i=0;i<=A;i++){
   const u=i/A,b=bone(u*.985),deep=(w.S*lerp(.5,.42,u)*(u>.72?lerp(1,.4,(u-.72)/.28):1)+.02*K.len)*(u<.06?.9:1),thick=.028*K.len*(1-.72*u);
   for(let j=0;j<=D;j++){
    const v=j/D,round=sqrt(max(0,1-(1-v*2.2)**2*(v<.45?1:0)))*(v<.45?1:1-(v-.45)/.55*.92),x=b[0]+.012*K.len*(1-u)-v*deep,y=b[1]+(low?-.36:.62)*thick*round-(low?.0032:-.0012)*K.len*(v>.5?1:0),q=flank(.015+.5*u*(.4+.6*v)+.12*v,.12+.8*v*(1-.35*u)+.04,low?-.02*K.len:.018*(1-.6*u)*K.len);
    add([x,y,s*b[2]],[q[0],q[1],s*q[2]],.504+.49*((u*2.3)%1),1-(v*.62+.02),low?K.c.under:v>.93?K.c.S(u,.1):K.c.arm,[s,...jw(u*.985),0]);
    if(i<A&&j<D){const q=base+i*(D+1)+j;(s>0)!==!!low?I.push(q,q+1,q+D+1,q+1,q+D+2,q+D+1):I.push(q,q+D+1,q+1,q+1,q+D+1,q+D+2)}
   }
  }
 }
 // Tail: a fan that closes when the bird settles.
 {const [tl,fan,tw,fork]=K.tail,T0=13,dirOf=(cx,cy)=>{const x=K.body[0][cx]-K.body[1][cx],y=K.body[0][cy]-K.body[1][cy],l=hypot(x,y);return [K.body[0][cx],K.body[0][cy],x/l,y/l]},poses=[[dirOf(0,1),1],[dirOf(2,3),.24]],inside=.5*abs(K.body[1][0]-K.body[0][0]);
  for(let i=0;i<T0;i++){
   const k=i/(T0-1)*2-1,len=tl*(fork?.52+.62*abs(k)**3:1-.1*k*k),base=P.length/3;
   for(let j=0;j<=3;j++){const t=j/3;for(const e of [-1,1]){const [p,q]=poses.map(([[x,y,dx,dy],open])=>{const a=k*fan*open,go=(len+inside)*t-inside,back=cos(a)*go-sin(a)*tw*e*.5,out=sin(a)*(go+inside)+cos(a)*tw*e*.5+k*K.body[0][5]*.85,lift=K.body[0][4]*.35*(1-t)-.006*abs(k)*K.len-.02*tl*t*t;return [x+dx*back+dy*lift,y+dy*back-dx*lift,out]});add(p,q,e<0?.03:.47,1-t*.985,K.c.tail(k,t))}if(j<3){const q=base+j*2;I.push(q,q+1,q+2,q+1,q+3,q+2)}}
  }
 }
 // Legs and feet. In flight they are tucked away, or trail behind on the long-legged kinds.
 {const L=K.legs,[lx,ly,lz]=L.at,r=.0075*K.len/.7*(L.up>.15?1.05:1),long=L.up>.15,hip=[lx,ly+K.body[2][3]],tube=(a,b,ra,rb,s,ca,cb)=>{const base=P.length/3;for(const [p,q,rr]of [[a,ca,ra],[b,cb,rb]])for(let j=0;j<=6;j++){const n=j/6*TAU;add([p[0]+cos(n)*rr*.7,p[1]+cos(n)*rr*.7,s*p[2]+sin(n)*rr],[q[0]+cos(n)*rr,q[1],s*q[2]+sin(n)*rr],.75,.5,L.c,[0,0,0,0],[0,1,0])}for(let j=0;j<6;j++){const q=base+j;I.push(q,q+1,q+7,q+1,q+8,q+7)}};
  for(const s of [-1,1]){
   const h=[hip[0],hip[1],lz],knee=[h[0]-.02,h[1]-L.up,lz],toe=[knee[0]+.012,knee[1]-L.down,lz],fh=long?[-.18,-.02,lz*.8]:[lx,ly*.6,lz],fk=long?[-.36,-.014,lz*.6]:[lx-.03,ly*.7,lz],ft=long?[-.6,-.02,lz*.5]:[lx-.07,ly*.72,lz];
   tube(fh,fk,r*1.25,r,s,h,knee);tube(fk,ft,r*.95,r*.85,s,knee,toe);
   const base=P.length/3,f=L.foot,toes=[[.0,0],[.95,-.62],[1,-.5],[1.06,0],[1,.5],[.95,.62]];for(const [a,b]of toes)add([ft[0]-f*a*(long?1:.4),ft[1]-.002,s*(ft[2]+b*f*.3)],[toe[0]+f*a,toe[1]+.002,s*(toe[2]+b*f)],.75,.5,L.c,[0,0,0,0],[0,1,0]);
   if(L.web)I.push(base,base+1,base+3,base,base+3,base+5);else for(const m of [1,3,5]){const v=P.length/3,[a,b]=toes[m];for(const o of [-1,1])add([ft[0],ft[1],s*(ft[2]+o*r)],[toe[0],toe[1]+.003,s*(toe[2]+o*r)],.75,.5,L.c,[0,0,0,0],[0,1,0]);add([ft[0]-f*.8,ft[1],s*ft[2]],[toe[0]+f*a,toe[1]+.003,s*(toe[2]+b*f)],.75,.5,L.c,[0,0,0,0],[0,1,0]);I.push(v,v+1,v+2)}
   if(!L.web){const v=P.length/3;for(const o of [-1,1])add([ft[0],ft[1],s*(ft[2]+o*r)],[toe[0],toe[1]+.003,s*(toe[2]+o*r)],.75,.5,L.c,[0,0,0,0],[0,1,0]);add([ft[0]+f*.2,ft[1],s*ft[2]],[toe[0]-f*.5,toe[1]+.003,s*toe[2]],.75,.5,L.c,[0,0,0,0],[0,1,0]);I.push(v,v+1,v+2)}
  }
 }
 const g=new T.BufferGeometry(),normals=X=>{const h=geometry(X,I);const a=h.attributes.normal.array;h.dispose();return a};
 g.setIndex(I);for(const [name,a,k]of [['position',P,3],['aRest',Q,3],['uv',U,2],['color',C,3],['aW',W,4],['aB',B,3]])g.setAttribute(name,new T.Float32BufferAttribute(a,k));g.setAttribute('normal',new T.BufferAttribute(normals(P),3));g.setAttribute('aRestN',new T.BufferAttribute(normals(Q),3));
 g.userData={shoulder:vec(sx,sy,sz),wrist:vec(...wrist),neck:vec(K.body[n-2][0],K.body[n-2][1],0),neckRest:vec(K.body[n-2][2],K.body[n-2][3],0)};return g
}

const birdHead='attribute vec3 aRest,aRestN,aB;attribute vec4 aW,iA,iB;uniform vec3 uShoulder,uWrist,uNeck,uNeckR;';
// iA: raise at the shoulder, raise at the wrist, how far folded, hand swept back. iB: legs down, neck at rest, head turned, tips trailing.
const birdPose=`vec3 bP=position,bN=normal;float bK=mix(iA.z,iB.y,aB.x);if(aB.y>.5)bK=iB.x;
 if(aW.x!=0.){
  bP.z*=aW.x;bN.z*=aW.x;bP.y-=iB.w*aW.w;
  vec3 q=bP-uWrist;float a=iA.y*aW.z,b=iA.w*aW.z,c=cos(a),s=sin(a);q.yz=vec2(q.y*c+q.z*s,q.z*c-q.y*s);bN.yz=vec2(bN.y*c+bN.z*s,bN.z*c-bN.y*s);c=cos(b);s=sin(b);q.xz=vec2(q.x*c-q.z*s,q.z*c+q.x*s);bP=q+uWrist;
  q=bP-uShoulder;a=iA.x*aW.y;c=cos(a);s=sin(a);q.yz=vec2(q.y*c+q.z*s,q.z*c-q.y*s);bN.yz=vec2(bN.y*c+bN.z*s,bN.z*c-bN.y*s);bP=q+uShoulder;bP.z*=aW.x;bN.z*=aW.x;bK=iA.z;
 }
 bP=mix(bP,aRest,bK);bN=normalize(mix(bN,aRestN,bK)+vec3(0.,1e-4,0.));
 if(aB.z>0.){vec3 o=mix(uNeck,uNeckR,iB.y),q=bP-o;float a=iB.z*aB.z,c=cos(a),s=sin(a);q.xz=vec2(q.x*c-q.z*s,q.z*c+q.x*s);bN.xz=vec2(bN.x*c-bN.z*s,bN.z*c+bN.x*s);bP=q+o;}`;
function birdMaterial(g){
 const m=decorate(new T.MeshStandardMaterial({map:feathers(),vertexColors:true,side:T.DoubleSide,alphaTest:.42,roughness:.72}),'transformed=bP;',`
  // Feathers keep their outline when they are only a few pixels wide.
  {vec2 tx=dFdx(vMapUv)*256.,ty=dFdy(vMapUv)*256.;diffuseColor.a*=1.+max(0.,.5*log2(max(dot(tx,tx),dot(ty,ty))))*.3;}`,'','',{vhead:birdHead}),wrapped=m.onBeforeCompile;
 m.onBeforeCompile=shader=>{wrapped(shader);const u=g.userData;Object.assign(shader.uniforms,{uShoulder:{value:u.shoulder},uWrist:{value:u.wrist},uNeck:{value:u.neck},uNeckR:{value:u.neckRest}});shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',birdPose+'\nvec3 objectNormal=bN;')};
 const key=m.customProgramCacheKey();m.customProgramCacheKey=()=>'bird'+key;return m
}
// All the birds of one kind in a region are drawn together.
function birdFlockOf(id,most){
 const g=birdGeometry(id),o=new T.InstancedMesh(g,birdMaterial(g),most);for(const n of ['iA','iB'])g.setAttribute(n,new T.InstancedBufferAttribute(new Float32Array(most*4),4).setUsage(T.DynamicDrawUsage));
 o.instanceMatrix.setUsage(T.DynamicDrawUsage);o.frustumCulled=false;o.count=0;o.receiveShadow=true;o.keep=g.keep=o.material.keep=true;return o
}
