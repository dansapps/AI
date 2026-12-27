// Fish bodies. A form lists dorsal height, ventral depth and half-width at eight
// stations from the tail root to the snout; every family has its own silhouette.
const stationsT=[0,.12,.28,.45,.62,.78,.9,1];
const forms={
 bass:[[.036,.056,.106,.136,.14,.116,.074,.02],[.036,.05,.1,.13,.134,.112,.078,.034],[.012,.025,.05,.067,.073,.069,.048,.02]],
 pan:[[.04,.078,.176,.222,.21,.148,.082,.022],[.04,.078,.168,.198,.18,.13,.074,.022],[.01,.022,.044,.058,.062,.055,.037,.014]],
 trout:[[.038,.05,.084,.107,.109,.092,.062,.02],[.036,.048,.085,.107,.107,.085,.058,.024],[.013,.026,.046,.057,.061,.056,.041,.018]],
 salmon:[[.036,.052,.096,.124,.131,.105,.063,.017],[.034,.05,.096,.123,.12,.092,.06,.026],[.013,.027,.05,.063,.067,.06,.042,.017]],
 pike:[[.029,.046,.075,.084,.083,.072,.043,.017],[.029,.046,.078,.086,.082,.068,.046,.024],[.01,.02,.036,.042,.043,.041,.036,.027]],
 cat:[[.04,.055,.08,.1,.112,.1,.064,.026],[.035,.055,.09,.11,.105,.083,.058,.034],[.01,.025,.05,.072,.088,.1,.09,.05]],
 gar:[[.027,.041,.062,.07,.07,.058,.021,.009],[.027,.041,.062,.07,.068,.05,.02,.012],[.01,.022,.036,.042,.042,.036,.016,.011]],
 carp:[[.04,.06,.126,.166,.165,.125,.075,.024],[.038,.055,.11,.14,.135,.105,.066,.028],[.014,.03,.062,.08,.084,.072,.048,.02]],
 sturgeon:[[.02,.035,.066,.086,.09,.075,.045,.013],[.018,.03,.055,.07,.07,.055,.032,.008],[.01,.02,.042,.055,.06,.055,.036,.013]],
 tuna:[[.012,.035,.1,.146,.155,.125,.075,.018],[.012,.035,.105,.15,.15,.115,.066,.016],[.012,.025,.068,.1,.108,.09,.056,.016]],
 dorado:[[.022,.04,.072,.1,.125,.141,.127,.038],[.022,.036,.065,.09,.1,.095,.076,.038],[.007,.014,.028,.038,.043,.042,.034,.015]],
 shark:[[.022,.032,.07,.1,.108,.085,.052,.014],[.018,.028,.06,.085,.088,.07,.04,.01],[.012,.024,.055,.08,.088,.078,.056,.022]],
 bill:[[.016,.03,.066,.096,.111,.1,.063,.02],[.016,.03,.06,.085,.09,.075,.046,.014],[.012,.02,.038,.05,.056,.052,.037,.012]],
 abyss:[[.02,.036,.062,.088,.108,.124,.094,.034],[.018,.032,.055,.076,.092,.117,.104,.056],[.014,.028,.048,.064,.079,.092,.08,.04]],
 oar:[[.005,.012,.02,.0255,.029,.031,.029,.012],[.005,.012,.02,.0255,.028,.03,.026,.013],[.002,.004,.0075,.0095,.011,.0125,.012,.006]],
 mola:[[.17,.285,.325,.33,.31,.25,.165,.04],[.17,.285,.325,.33,.31,.25,.16,.045],[.012,.032,.06,.08,.09,.085,.06,.022]]
};
forms.sail=forms.bill;
function curveAt(row,i,k){
 const n=row.length-1,p=row[max(0,i-1)],q=row[i],r=row[min(n,i+1)],s=row[min(n,i+2)];
 return .5*(2*q+(r-p)*k+(2*p-5*q+4*r-s)*k*k+(3*q-p-3*r+s)*k*k*k)
}
function sampleForm(row,t){
 let i=0;while(i<6&&t>stationsT[i+1])i++;
 return max(.004,curveAt(row,i,(t-stationsT[i])/(stationsT[i+1]-stationsT[i])))
}
// Species that are leaner or deeper than their family.
const girth={3:.88,4:1.1,5:1.04,7:.94,8:.8,9:.75,10:.66,11:.95,18:1.06,20:.96,21:.95,23:.93,30:.74,35:1.12,36:.7,37:1.08,46:.82,47:.92,48:1.1,49:1.12,50:.96,52:.94,55:.92,60:1.2,61:1.06,62:1.2,63:.95,64:.98,65:1.14,66:.86,67:.93,68:.9,69:.74};
function fishForm(def){const g=girth[def.id]||1;return forms[def.type].map((row,i)=>row.map((v,k)=>v*(i===2?(1+g)/2:k<1?1:g)))}
const bodyX=t=>t*.866-.366, bodyT=x=>(x+.366)/.866;
// bare leaves out the scales and gill lines, for a surface that adds them in relief; k is how many times larger to paint it.
function fishSkin(def,variant,{bare=false,k=1}={}){
 const r=rng(def.id*127+23),{pattern,type,id}=def,W=1024,H=512,legend=named(def);
 const base=col(variant==='Golden'?'#d99a2b':variant==='Albino'?'#e8cdbb':variant==='Melanistic'?'#23282c':def.color);
 const hsl=base.getHSL({}),tone=(dh,ds,l)=>'#'+col(0).setHSL((hsl.h+dh+1)%1,clamp(hsl.s*ds,0,1),clamp(l,0,1)).getHexString(),dark=variant==='Melanistic';
 const flank=variant?tone(0,1,min(.78,hsl.l*1.25+.05)):{pan:'#b59a55',carp:id===29?'#b98f4a':id===46?'#b7c1c2':tone(.01,.6,.52),tuna:'#aebac0',salmon:'#b6bcbb',shark:tone(0,.6,.5),bill:'#8fa3b3',sail:'#8ea2b8',dorado:'#e2c437',oar:'#cfd8dc',mola:tone(0,.5,.6),cat:tone(.02,.45,.5),pike:tone(.01,.5,.5)}[type]||'#a9ad94';
 const side=id===24?'#c23c31':id===21?'#cf5a3f':pattern==='ember'?'#4b2f2b':pattern==='ghost'?tone(0,.8,.42):flank;
 const belly=dark?'#3b4145':variant==='Albino'?'#f5e6dc':id===24?'#b04a3c':legend?tone(0,.35,.62):type==='pan'&&pattern==='gill'?'#d98a34':'#ece6d4';
 const warm={1:0x7a6f45,10:0xd8692b,6:0xa8572e,5:0x9a6a38,24:0x8c2f28,18:0xc0562f,21:0xc4522f,36:0x84403a,29:0x9a6238,38:0xc05a2c,67:0xa8392a,70:0xd2333a}[id],shade=base.clone();
 const fin=col(variant?shade:warm??shade.clone().lerp(col(0x8a8468),.35)).multiplyScalar(variant==='Albino'?1.05:.92);
 const glow=document.createElement('canvas');glow.width=W/2;glow.height=H/2;const g=glow.getContext('2d');g.scale(.5,.5);g.fillStyle='#000';g.fillRect(0,0,W,H);
 const map=mapTexture(W*k,H*k,c=>{
  c.scale(k,k);let v=c.createLinearGradient(0,0,0,H);
  for(const [t,k]of type==='shark'?[[0,tone(0,1,hsl.l*.5)],[.16,tone(0,1,hsl.l*.72)],[.36,tone(0,1,hsl.l*1)],[.5,tone(0,.9,min(.7,hsl.l*1.25))],[.6,dark?side:tone(0,.5,min(.85,hsl.l*1.75))],[.69,belly],[1,belly]]:[[0,tone(0,1,hsl.l*.36)],[.14,tone(0,1.05,hsl.l*.66)],[.3,tone(0,1.1,hsl.l*.98)],[.46,side],[.62,side],[.8,belly],[1,belly]])v.addColorStop(t,k);
  c.fillStyle=v;c.fillRect(0,0,W,H);
  // Uneven pigment keeps the flank from looking airbrushed.
  for(let i=0;i<900;i++){const y=r()*H;c.fillStyle=r()<.5?'rgba(10,14,12,.055)':'rgba(255,250,225,.05)';c.beginPath();c.ellipse(r()*W,y,8+r()*36,3+r()*9,(r()-.5)*.5,0,TAU);c.fill()}
  const blob=(x,y,w,h,fill,n=9)=>{c.fillStyle=fill;c.beginPath();for(let k=0;k<=n;k++){const a=k/n*TAU,q=.72+r()*.5,u=x+cos(a)*w*q,p=y+sin(a)*h*q;k?c.lineTo(u,p):c.moveTo(u,p)}c.fill()};
  const light=(x,y,w,h,k)=>{g.fillStyle=k;g.beginPath();g.ellipse(x,y,w,h,0,0,TAU);g.fill()};
  const ink=dark?'rgba(4,6,8,.6)':variant==='Albino'?'rgba(205,140,120,.3)':type==='cat'?'rgba(30,32,28,.42)':'rgba(22,26,20,.66)',soft=ink.replace(/[\d.]+\)$/,'.32)');
  if(['stripe','lines'].includes(pattern)){
   if(pattern==='lines')for(let j=0;j<8;j++){const y=112+j*27;c.strokeStyle=ink;c.lineWidth=5.5-abs(j-3)*.5;c.beginPath();for(let x=0;x<790;x+=22){const q=y+sin(x*.011+j)*4+(r()-.5)*3;(x&&r()>.05)?c.lineTo(x,q):c.moveTo(x,q)}c.stroke()}
   else for(let i=0;i<54;i++)blob(20+i*15,238+sin(i*.5)*7,14+r()*13,15+r()*23,ink)
  }
  if(['bars','gill','patch'].includes(pattern)){
   const n=pattern==='patch'?0:type==='bill'||type==='sail'?15:pattern==='gill'?7:10;
   for(let i=0;i<n;i++){const x=45+i*(740/n)+r()*14,w=type==='bill'||type==='sail'?6:15+r()*10,len=type==='bill'||type==='sail'?250:pattern==='gill'?280:210+r()*110;for(let k=0;k<15;k++)blob(x+(k/15)*22+(r()-.5)*9,38+k/15*len,w*(1.1-k/19),20,pattern==='gill'?soft.replace('.32','.13'):k<8?soft:soft.replace('.32','.2'))}
   if(pattern==='patch')for(let i=0;i<92;i++)blob(r()*820,30+r()*300,14+r()*34,9+r()*25,soft)
  }
  if(pattern==='rose'){v=c.createLinearGradient(0,170,0,330);v.addColorStop(0,'rgba(214,74,104,0)');v.addColorStop(.5,'rgba(219,72,98,.62)');v.addColorStop(1,'rgba(214,74,104,0)');c.fillStyle=v;c.fillRect(0,170,W,160)}
  if(['spots','rose'].includes(pattern)){
   const small=type==='trout'||type==='salmon',n=small?330:type==='gar'?80:190;
   for(let i=0;i<n;i++){const x=20+pow(r(),.86)*840,y=26+r()*(small?215:300),s=small?3+r()*4.4:type==='gar'||type==='tuna'?8+r()*10:4+r()*8;blob(x,y,s,s*(.7+r()*.5),ink,7)}
   if(id===17)for(let i=0;i<38;i++){const x=60+r()*720,y=170+r()*130;c.fillStyle='rgba(240,226,190,.75)';c.beginPath();c.arc(x,y,9,0,TAU);c.fill();blob(x,y,5.5,5.5,'#b8372a',8)}
  }
  if(pattern==='dashes'){
   const small=type==='trout';
   for(let i=0;i<(small?190:300);i++){const x=20+r()*840,y=52+r()*270;blob(x,y,small?6+r()*4:9+r()*11,small?6+r()*3:3.6+r()*3.4,small?'rgba(238,224,170,.72)':'rgba(231,226,158,.66)',8)}
   if(id===18)for(let i=0;i<26;i++){const x=60+r()*700,y=190+r()*110;c.fillStyle='#5f86a8';c.beginPath();c.arc(x,y,9,0,TAU);c.fill();blob(x,y,5,5,'#c4402f',8)}
  }
  if(pattern==='gold'){for(let i=0;i<240;i++)blob(r()*900,70+r()*300,3+r()*4,3+r()*4,type==='dorado'?'rgba(18,104,150,.75)':'rgba(249,214,80,.4)',7);c.strokeStyle='rgba(250,205,70,.7)';c.lineWidth=type==='tuna'?19:8;c.beginPath();c.moveTo(20,240);c.quadraticCurveTo(500,212,830,246);c.stroke()}
  if(pattern==='plates'||id===56)for(let row=0;row<(type==='gar'?6:3);row++)for(let j=0;j<27;j++){const x=12+j*30+(row%2)*15,y=(type==='gar'?70:44)+row*(type==='gar'?42:108);c.fillStyle='rgba(222,206,160,.5)';c.beginPath();c.moveTo(x,y);c.lineTo(x+15,y-15);c.lineTo(x+31,y);c.lineTo(x+15,y+15);c.fill();c.strokeStyle='rgba(28,22,12,.5)';c.lineWidth=2.4;c.stroke()}
  if(pattern==='ghost')for(let i=0;i<(type==='abyss'?300:170);i++){const x=20+r()*930,y=type==='abyss'?(i%3?236+sin(x*.012)*48+(r()-.5)*24:60+r()*360):214+sin(x*.013)*24+(r()-.5)*(i%4?18:190),s=2+r()*(i%5?3:7);light(x,y,s*1.4,s,type==='shark'?'#7fb8ff':'#63f5ff');c.fillStyle='rgba(150,240,255,.75)';c.beginPath();c.arc(x,y,s,0,TAU);c.fill()}
  if(pattern==='ember'){
   for(let i=0;i<26;i++){let x=r()*860,y=60+r()*330;for(const [q,k,w]of [[c,'rgba(255,133,38,.85)',3],[g,'#ff7a1c',4]]){q.strokeStyle=k;q.lineWidth=w;q.beginPath();q.moveTo(x,y);let u=x,p=y;for(let n=0;n<5;n++){u+=16+n*5;p+=[14,-19,9,-12,17][(n+i)%5];q.lineTo(u,p)}q.stroke()}}
  }
  // Overlapping scales, omitted on smooth-skinned families and the head.
  if(!bare&&!['cat','shark','bill','sail','sturgeon','abyss','oar','mola'].includes(type)){
   const s=type==='carp'||type==='gar'?17:type==='trout'||type==='salmon'||type==='tuna'?7.5:11;
   for(let j=0;j*s*.62<H-40;j++)for(let i=0;i*s<775;i++){const x=6+i*s+(j%2)*s*.5,y=20+j*s*.62;c.strokeStyle=`rgba(12,18,18,${.1+r()*.16})`;c.lineWidth=1.3;c.beginPath();c.arc(x,y,s*.6,1.9,4.4);c.stroke();c.strokeStyle=`rgba(255,252,226,${.06+r()*.2})`;c.beginPath();c.arc(x+1.5,y,s*.5,2.1,4.1);c.stroke()}
  }
  // Sharks and the sunfish have rough skin; the great white has a hard edge between slate and white, and old bites.
  if(type==='shark'||type==='mola')for(let i=0;i<2600;i++){c.fillStyle=r()<.5?'rgba(0,0,0,.07)':'rgba(255,255,255,.06)';c.fillRect(r()*W,r()*H,2+r()*5,1+r()*2)}
  if(id===60&&!variant){c.fillStyle='#e9ebe6';c.beginPath();c.moveTo(0,300);for(let x=0;x<=W;x+=16)c.lineTo(x,(x<760?292:lerp(292,250,(x-760)/264))+(r()-.5)*15+9*sin(x*.021));c.lineTo(W,H);c.lineTo(0,H);c.fill()}
  if([60,61,64].includes(id))for(let i=0;i<11;i++){const x=90+r()*760,y=70+r()*170,l=16+r()*52;c.strokeStyle='rgba(228,232,228,.34)';c.lineWidth=1.4+r()*2;for(let k=0;k<3;k++){c.beginPath();c.moveTo(x+k*7,y+k*3);c.quadraticCurveTo(x+k*7+l*.5,y+k*3-9,x+k*7+l,y+k*3+(r()-.5)*16);c.stroke()}}
  if(id===65)for(let i=0;i<260;i++)blob(20+r()*960,20+r()*330,2.5+r()*4,2.5+r()*4,'rgba(20,18,12,.6)',7);
  if(!bare){c.strokeStyle='rgba(20,24,22,.3)';c.lineWidth=2.6;c.beginPath();c.moveTo(5,242);c.bezierCurveTo(300,236,560,196,790,186);c.stroke()}
  // Head: smooth cheek, layered gill cover and a dark ear on sunfish.
  if(type==='mola'){c.fillStyle='rgba(14,18,20,.7)';c.beginPath();c.ellipse(740,252,9,20,0,0,TAU);c.fill()}
  else if(type!=='shark'){
   v=c.createLinearGradient(770,0,1024,0);v.addColorStop(0,'rgba(20,24,18,0)');v.addColorStop(.12,'rgba(24,28,20,.2)');v.addColorStop(1,'rgba(14,18,16,.4)');c.fillStyle=v;c.fillRect(770,0,254,330);
   if(!bare)for(const [x,w,k]of [[786,8,'rgba(8,10,9,.62)'],[795,5,'rgba(255,240,205,.26)'],[862,4,'rgba(10,12,10,.4)']]){c.strokeStyle=k;c.lineWidth=w;c.beginPath();c.moveTo(x+46,112);c.quadraticCurveTo(x-18,238,x+66,384);c.stroke()}
   if(pattern==='gill'){for(let k=0;k<5;k++){c.strokeStyle=id===14?'rgba(74,190,220,.85)':'rgba(66,158,190,.5)';c.lineWidth=4.5;c.beginPath();c.moveTo(986,236+k*19);c.bezierCurveTo(930,226+k*20,880,268+k*14,826,228+k*17);c.stroke()}blob(787,202,20,25,'#0b1114',14);if(id===14)blob(778,213,7,12,'#d8401f',10)}
  }else for(let k=0;k<5;k++){c.strokeStyle='rgba(8,12,14,.75)';c.lineWidth=5;c.beginPath();c.moveTo(752+k*15,176);c.quadraticCurveTo(742+k*15,232,756+k*15,292);c.stroke()}
  // Pigment runs out of the tail rays into the body.
 {const k=fin.clone();v=c.createLinearGradient(0,0,95,0);v.addColorStop(0,'#'+k.getHexString());v.addColorStop(.25,`rgba(${k.getStyle().match(/\d+/g).join()},.75)`);v.addColorStop(1,`rgba(${k.getStyle().match(/\d+/g).join()},0)`);c.fillStyle=v;c.fillRect(0,0,95,H)}
 if(pattern==='scar'){c.fillStyle='rgba(232,240,244,.34)';c.fillRect(0,60,W,250);c.strokeStyle='#fff5df';c.lineWidth=17;c.beginPath();c.arc(560,196,92,1.7,4.25);c.stroke();c.strokeStyle='rgba(120,54,48,.6)';c.lineWidth=5;c.stroke();for(let i=0;i<150;i++)blob(r()*820,70+r()*200,7+r()*9,3,'rgba(247,252,255,.55)',7)}
  if(variant==='Golden')for(let i=0;i<260;i++)blob(r()*W,r()*360,3,2,'rgba(255,238,160,.5)',6);
 });
 map.anisotropy=8;map.wrapS=map.wrapT=T.ClampToEdgeWrapping;return {map,fin,glow:legend&&['ghost','ember'].includes(pattern)?new T.CanvasTexture(glow):null,shade:base,belly:col(belly)}
}
let rayMap;
function finRays(){
 if(!rayMap){
  rayMap=mapTexture(256,128,c=>{
   c.fillStyle='#d6d6d0';c.fillRect(0,0,256,128);
   for(let x=0;x<256;x+=16){const g=c.createLinearGradient(x,0,x+16,0);g.addColorStop(0,'#4c4a45');g.addColorStop(.16,'#8d8a82');g.addColorStop(.3,'#e6e5de');g.addColorStop(.85,'#c5c3bb');g.addColorStop(1,'#4c4a45');c.fillStyle=g;c.fillRect(x,0,16,128)}
   for(let i=0;i<260;i++){c.fillStyle='rgba(40,38,32,.16)';c.fillRect(rand()*256,rand()*128,2,1+rand()*3)}
  });rayMap.keep=true
 }
 return rayMap
}
// Which fins each family carries, and where. The caller says how a fin along the back or belly, a tail and a pair of side fins are drawn.
function finPlan(def,{p,up,down,half,ridge,tail,paired,shade}){
 const {id,type}=def;
 switch(type){
 case 'bass':ridge(.17,-.06,[.02,.062,.07,.062,.045,.034],{spiny:.22,sweep:.35});ridge(-.055,-.22,[.05,.082,.084,.06,.02],{sweep:.55});ridge(-.09,-.2,[.03,.068,.064,.026],{belly:true,sweep:.6});tail(.1,.1,.15,.2);paired(.2,-.02,.13,.06,.62,.35);paired(.17,down(.17)+.02,.11,.05,.3,.8);break;
 case 'pan':ridge(.17,-.04,[.03,.08,.09,.085,.075],{spiny:.2,sweep:.3});ridge(-.04,-.24,[.078,.115,.115,.075,.02],{sweep:.55});ridge(-.03,-.23,[.05,.1,.1,.06,.02],{belly:true,spiny:.1,sweep:.55});tail(.12,.12,.15,.2);paired(.2,-.03,.17,.06,.55,.2,{point:.2});paired(.17,down(.17)+.02,.14,.05,.25,.95);break;
 case 'trout':case 'salmon':ridge(.07,-.07,[.03,.088,.08,.062,.03],{sweep:.6});if(id!==69)ridge(-.235,-.262,[.012,.032,.02],{sweep:1,n:6});ridge(-.15,-.235,[.03,.07,.05,.02],{belly:true,sweep:.7});id===55?0:tail(.112,.112,.135,type==='salmon'?.24:.13);paired(.23,down(.23)+.045,.13,.05,.55,.45);paired(-.03,down(-.03)+.02,.085,.045,.4,.55);break;
 case 'pike':ridge(-.12,-.26,[.03,.082,.088,.05,.015],{sweep:.6});ridge(-.13,-.25,[.028,.078,.076,.02],{belly:true,sweep:.65});tail(.112,.112,.14,.36);paired(.24,down(.24)+.03,.1,.05,.5,.6);paired(-.0,down(0)+.015,.09,.05,.4,.6);break;
 case 'gar':ridge(-.23,-.32,[.025,.075,.07,.02],{sweep:.7});ridge(-.22,-.31,[.025,.072,.066,.02],{belly:true,sweep:.7});tail(.078,.074,.145,0,1);paired(.18,down(.18)+.025,.08,.04,.5,.55);paired(-.03,down(-.03)+.012,.075,.04,.4,.6);break;
 case 'cat':ridge(.11,.035,[.03,.115,.09,.03],{sweep:.55});ridge(-.2,-.262,[.012,.034,.018],{sweep:.9,n:6});ridge(-.06,-.28,[.03,.062,.066,.055,.02],{belly:true,sweep:.5,n:30});[28,38,66].includes(id)?tail(.095,.095,.13,.07):tail(.12,.12,.155,.44);paired(.21,down(.21)+.05,.13,.055,.7,.35);paired(-.02,down(-.02)+.02,.08,.045,.4,.5);break;
 case 'carp':id===36||id===46?ridge(id===46?.0:-.1,id===46?-.09:-.29,[.03,id===46?.12:.07,.07,.02],{sweep:.6}):ridge(.1,-.17,[.05,.105,.085,.075,.07,.03],{sweep:.4,n:30});ridge(-.13,id===36?-.29:-.22,[.035,.078,.06,.02],{belly:true,sweep:.6});id===36?tail(.075,.075,.09,0,1):tail(.14,.14,.17,id===46?.55:.36);paired(.22,down(.22)+.04,.13,.055,.6,.4);paired(.03,down(.03)+.02,.1,.05,.35,.6);break;
 case 'sturgeon':ridge(-.19,-.285,[.02,.07,.05,.02],{sweep:.7});ridge(-.22,-.29,[.02,.058,.03],{belly:true,sweep:.75});tail(.165,.07,.15,.3);paired(.23,down(.23)+.025,.12,.05,.8,.3);paired(-.13,down(-.13)+.012,.07,.04,.5,.5);break;
 case 'tuna':ridge(.15,-.0,[.03,.092,.06,.035,.018],{sweep:.8,spiny:.1});ridge(-.03,-.1,[.03,.13,.04,.015],{sweep:1.15});ridge(-.06,-.125,[.03,.122,.035,.012],{belly:true,sweep:1.2});if(id!==48)for(let i=0;i<7;i++)for(const b of [false,true])ridge(-.15-i*.028,-.164-i*.028,[.004,.02],{belly:b,sweep:1.1,n:2,tone:col(0xe6b526)});tail(.175,.175,.13,.72);paired(.19,-.01,.2,.045,.3,.18,{point:.08});break;
 case 'dorado':ridge(.36,-.3,[.03,.095,.1,.09,.078,.066,.055,.04,.02],{sweep:.45,n:44,tone:col(0x1c6f86)});ridge(-.02,-.29,[.03,.05,.04,.032,.02],{belly:true,sweep:.5,tone:col(0xd9c044)});tail(.165,.165,.18,.74);paired(.24,-.02,.12,.05,.5,.3);paired(.2,down(.2)+.02,.1,.04,.3,.7);break;
 case 'oar':{
  const red=col(0xd0303a);ridge(.44,-.355,[.03,.026,.022,.022,.021,.02,.018,.012,.004],{sweep:.35,n:150,spiny:.12,tone:red});tail(.012,.012,.03,.1);paired(.36,-.004,.035,.018,.8,.4,{tone:red});
  const m=std(red,.45);for(let i=0;i<6;i++){const x=.452-i*.009,h=.17-.018*i;pipe(p,m,[[x,up(x)-.003,0],[x-.02-i*.004,up(x)+h*.6,(i%2-.5)*.014],[x-.075-i*.012,up(x)+h,(i%2-.5)*.03]],.0017,false,16);ball(p,m,x-.078-i*.012,up(x)+h,(i%2-.5)*.03,.009,.006,.002)}
  for(const s of [-1,1]){pipe(p,m,[[.35,down(.35)+.004,s*.006],[.3,-.09,s*.03],[.17,-.15,s*.04]],.0016,false,18);ball(p,m,.163,-.153,s*.04,.013,.005,.002)}break}
 case 'mola':ridge(-.19,-.33,[.13,.4,.41,.2],{sweep:.3,n:18,tone:shade.clone().multiplyScalar(.75)});ridge(-.19,-.33,[.13,.39,.4,.2],{belly:true,sweep:.3,n:18,tone:shade.clone().multiplyScalar(.75)});tail(.27,.27,.07,0,1);paired(.14,.0,.11,.07,.5,-.2);break;
 case 'bill':ridge(.2,-.2,[.06,.17,.11,.06,.045,.04,.034,.02],{sweep:.55,n:34});ridge(-.13,-.2,[.03,.08,.03],{belly:true,sweep:.9});tail(.2,.2,.13,.76);paired(.2,down(.2)+.05,.2,.045,.42,.25,{point:.1});break;
 case 'sail':ridge(.22,-.2,[.08,.2,.27,.3,.3,.27,.2,.09],{sweep:.24,n:42,spiny:.06,tone:col(0x26479b)});ridge(-.13,-.2,[.03,.075,.03],{belly:true,sweep:.9});tail(.2,.2,.13,.76);paired(.2,down(.2)+.05,.17,.04,.42,.25,{point:.1});paired(.17,down(.17)+.01,.22,.012,.2,.45,{n:3,point:.8});break;
 case 'abyss':ridge(.24,-.33,[.03,.11,.075,.11,.07,.1,.06,.08,.05,.03],{sweep:.7,spiny:.55,n:54});ridge(-.05,-.33,[.02,.05,.05,.04,.02],{belly:true,sweep:.7,spiny:.3,n:30});tail(.11,.13,.16,.1);paired(.2,-.045,.19,.07,.85,.4,{point:.2});paired(.02,down(.02)+.02,.1,.05,.6,.5);break
 }
 // The legends break the pattern of their families.
 if(id===66)ridge(-.0,-.35,[.03,.055,.058,.055,.05,.045,.03],{belly:true,sweep:.5,n:46});
 if(id===54)ridge(.2,-.1,[.012,.04,.046,.03],{spiny:.45,sweep:.9,n:28});
 if(id===55){ridge(.02,-.3,[.03,.16,.2,.15,.1,.05],{sweep:1.15,n:30});tail(.2,.2,.34,.42);paired(.2,down(.2)+.04,.27,.07,.5,.5,{n:15,point:.2})}
 if(id===56)for(let i=0;i<3;i++)ridge(.14-i*.12,.05-i*.12,[.01,.055-.01*i,.012],{sweep:1.1,n:6});
 if(id===57)ridge(.27,-.24,[.05,.13,.085,.12,.08,.1,.07,.05],{spiny:.52,sweep:.75,n:44});
 if(id===58)ridge(-.07,-.23,[.02,.06,.05,.055,.03],{spiny:.6,sweep:.9,n:20});
}
const fishCache=new Map();
function fishModel(def,variant=''){
 const key=def.id+variant;
 if(fishCache.has(key))return fishCache.get(key).clone(true);
 if(['myth','squid','angler','whale'].includes(def.type)){const p=def.type==='myth'?mythReplica():def.type==='squid'?jaegerReplica():def.type==='whale'?whaleReplica():anglerReplica();fishCache.set(key,p);return p.clone(true)}
 if(sharkSpec[def.id])return swimming(sharkModel(def,variant),key);
 const p=group(null),type=def.type,[top,bot,wid]=fishForm(def),id=def.id,skin=fishSkin(def,variant),finCol=skin.fin,shade=skin.shade;
 const up=x=>sampleForm(top,clamp(bodyT(x),0,1)),down=x=>-sampleForm(bot,clamp(bodyT(x),0,1)),half=x=>sampleForm(wid,clamp(bodyT(x),0,1));
 const body=new T.MeshPhysicalMaterial({color:0xffffff,map:skin.map,roughness:.46,metalness:type==='tuna'||type==='salmon'||def.pattern==='scar'?.3:.1,clearcoat:.55,clearcoatRoughness:.22,vertexColors:true,side:T.DoubleSide,
  emissiveMap:skin.glow||skin.map,emissive:0xffffff,emissiveIntensity:skin.glow?(def.id===59?2.4:1.7):.045});
 // Rings from tail root to snout. The front rings fold inward at the lips to form an open mouth.
 const P=[],U=[],C=[],I=[],N=64,R=36,gape={gar:.02,pike:.045,sturgeon:0,abyss:.1,cat:.04,oar:.012,mola:.014}[type]??.036,mouth={sturgeon:-.8,abyss:.02}[type]??-.1;
 for(let i=0;i<=N;i++)for(let j=0;j<=R;j++){
  const t=pow(i/N,.94),a=j/R*TAU,ca=cos(a),sa=sin(a),x=bodyX(t),u=sampleForm(top,t),d=sampleForm(bot,t);
  let w=sampleForm(wid,t);w*=1+(type==='shark'?0:.075)*exp(-(((t-.815)/.04)**2))-(type==='shark'?0:.06)*exp(-(((t-.752)/.011)**2));
  let y=ca>0?u*pow(ca,.92):-d*pow(-ca,.92),z=Math.sign(sa)*pow(abs(sa),type==='shark'||type==='cat'?.86:.94)*w,dx=0,shade=1;
  const front=smoothstep(t,.86,1),lip=exp(-(((ca-mouth)/.27)**2));
  dx-=front*lip*gape*1.5;shade-=.93*lip*smoothstep(t,.945,1);
  if(ca<mouth){y-=front*gape*.34*(1-lip);dx-=front*gape*(type==='shark'?1.1:.24)}
  if(i===N){const q=.12+.6*(1-lip);y*=q+.1;z*=.35;dx-=.012;shade*=.28}
  P.push(x+dx,y+(type==='salmon'?.05:0)*max(0,t-.75)**2,z);U.push(t,(ca+1)*.5);C.push(shade,shade,shade);
  if(j<R&&i<N){const k=i*(R+1)+j;I.push(k,k+1,k+R+1,k+R+1,k+1,k+R+2)}
 }
 const g=geometry(P,I,U,C);// Close the shading seam along the back.
 {const n=g.attributes.normal,v=vec(),w=vec();for(let i=0;i<=N;i++){const a=i*(R+1),b=a+R;v.fromBufferAttribute(n,a).add(w.fromBufferAttribute(n,b)).normalize();n.setXYZ(a,v.x,v.y,v.z);n.setXYZ(b,v.x,v.y,v.z)}}
 mesh(p,g,body);
 const fin=std(0xffffff,.5,.02,{side:T.DoubleSide,map:finRays(),vertexColors:true,emissive:skin.glow?col(id===57?0x4a1c06:0x0c3c48):col(0)}),FP=[],FU=[],FC=[],FI=[];
 // Membrane between a root line and a tip line, one strip per ray.
 function membrane(roots,tips,{bow=0,edge=.55,light=1.05,tone=finCol,m=5}={}){
  const base=FP.length/3,n=roots.length;
  for(let i=0;i<n;i++)for(let j=0;j<=m;j++){
   const s=j/m,a=roots[i],b=tips[i],q=sin(s*PI)*bow;FP.push(lerp(a[0],b[0],s)+q*.4,lerp(a[1],b[1],s)+q*.2,lerp(a[2],b[2],s)+q);FU.push(i/16+.001,s);
   const k=lerp(light,edge,s*s);FC.push(tone.r*k,tone.g*k,tone.b*k);
   if(i<n-1&&j<m){const k=base+i*(m+1)+j;FI.push(k,k+m+1,k+1,k+1,k+m+1,k+m+2)}
  }
 }
 // Fins that ride the back or belly. Heights are sampled along the root; sweep leans the rays aft.
 function ridge(x0,x1,heights,{belly=false,sweep=.5,spiny=0,n=22,tone,light}={}){
  const a=[],b=[];
  for(let i=0;i<=n;i++){
   const t=i/n,x=lerp(x0,x1,t),k=t*(heights.length-1),q=min(heights.length-2,floor(k)),h=max(.002,curveAt(heights,q,k-q))*(spiny&&i%2?1-spiny:1);
   const y=belly?down(x)+.006:up(x)-.006,s=belly?-1:1;a.push([x,y,0]);b.push([x-h*sweep,y+s*h,0])
  }
  membrane(a,b,{tone,light})
 }
 function tail(top,low,len,fork,round=0){
  const a=[],b=[],n=30,h=up(-.366)*.94;
  for(let i=0;i<=n;i++){
   const s=i/n*2-1,k=abs(s);a.push([-.345+.018*k*k,s*h,0]);
   b.push([-.366-len*(round?1-.2*k**3:1-fork*(1-k**1.25)),s*(s>0?top:low)*(round?pow(1-.12*k**4,1):1),0])
  }
  membrane(a,b,{edge:.5})
 }
 function paired(x,y,len,wide,angle,drop,{n=11,point=.35,tone}={}){
  for(const s of [-1,1]){
   const z=half(x)*(abs(y)>.07?.62:.9),a=[],b=[];
   for(let i=0;i<=n;i++){const t=i/n,l=len*(1-t*(1-point))*(1-.45*max(0,.14-t)*7),f=drop-.32+t*(.5+wide*6);a.push([x-t*wide*.2,y-t*wide*.24,s*z]);b.push([x-t*wide*.2-cos(angle)*cos(f)*l,y-t*wide*.24-sin(f)*l,s*(z+sin(angle)*cos(f)*l)])}
   membrane(a,b,{bow:s*.004,tone})
  }
 }
 fin.userData.fin=true;finPlan(def,{p,up,down,half,ridge,tail,paired,shade});
 mesh(p,geometry(FP,FI,FU,FC),fin);
 // Eyes sit in the skull rather than on top of it.
 const [ex,ey]=eyeSpot[type]||[.395,.032];
 const size={pan:.0255,oar:.0095,mola:.0145,shark:.0088,cat:.0105,sturgeon:.0085,abyss:.0165,tuna:.0165,bill:.017,sail:.017}[type]||.0165,iris=std(type==='abyss'||id===55||id===58?0x9ff8ff:id===56||id===57?0xff9a3a:id===15?0xc0392b:type==='shark'?0x12171a:0xc9a24c,.25,.2,skin.glow?{emissive:id===57?0xff7a20:0x66eaff,emissiveIntensity:1.2}:{}),pupil=std(0x050709,.08,.1);
 for(const s of [-1,1]){
  const wide=half(ex)*Math.sqrt(max(.1,1-(ey/up(ex))**2)),z=s*(wide-size*.22),x=ex;
  ball(p,iris,x,ey,z,size,size,size*.6);ball(p,pupil,x+.0012,ey,z+s*size*.34,size*.56,size*.56,size*.36);ball(p,ivory,x+size*.3,ey+size*.34,z+s*size*.62,size*.13);
  if(type==='cat'||type==='sturgeon'||id===29)for(const [x0,y0,x1,y1,z1]of type==='cat'?[[.44,-.02,id===66?.12:.32,-.075,id===66?.24:.17],[.45,-.045,.385,-.12,.06],[.43,-.048,.36,-.11,.1],[.46,.02,.43,.055,.05]]:type==='sturgeon'?[[.44,-.02,.435,-.062,.012],[.43,-.022,.42,-.064,.028]]:[[.47,-.03,.455,-.062,.03]]){
   pipe(p,std(shade.clone().multiplyScalar(.6),.6),[[x0,y0,s*half(x0)*.8],[lerp(x0,x1,.45),lerp(y0,y1,.25),s*lerp(half(x0),z1,.65)],[x1,y1,s*z1]],.0024,false,9)
  }
 }
 const teeth=std(0xeae4d0,.3);
 if(['abyss','pike'].includes(type)||id===56)for(const s of [-1,1])for(let i=0;i<(type==='abyss'?11:type==='pike'?5:8);i++){
  const t=i/11,x=.482-t*.075,q=type==='abyss'?.026-.012*(i%2):.007,y=-.004;
  for(const v of [1,-1])cyl(p,teeth,x-(v<0?.012:0),y-v*q*.4-(v<0?(type==='abyss'?.034:.012):0),s*(half(x)*.72),v>0?.0004:q*.16,q,v>0?q*.16:.0004,5)
 }
 if(type==='bill'||type==='sail')rod(p,std(shade.clone().multiplyScalar(.75),.4),[.47,.004,0],[id===45?.88:.8,.012,0],id===45?.02:.015,.0015,10).scale.z=id===45?1.6:1;
 if(type==='gar')rod(p,body,[.36,0,0],[.52,-.002,0],.016,.012,10);
 if(id===68){const m=std(shade,.5);const b=ball(p,m,.55,-.006,0,.19,.012,.034);b.rotation.z=-.03}
 if(type==='sturgeon'&&id!==68)for(let i=0;i<13;i++){const x=.24-i*.036;const c=mesh(p,new T.ConeGeometry(.013,.022,5),0xb9ac8c,x,up(x)+.004,0);c.rotation.z=.5;for(const s of [-1,1]){const d=mesh(p,new T.ConeGeometry(.009,.015,5),0xb9ac8c,x,.002,s*half(x)*.98);d.rotation.x=s*PI/2}}
 if(type==='abyss')for(let i=0;i<9;i++)ball(p,std(0x9ffcff,.3,0,{emissive:0x57f0ff,emissiveIntensity:3}),.26-i*.066,up(.26-i*.066)+.006,0,.0062);
 if(type==='abyss'){const stalk=std(shade,.5);pipe(p,stalk,[[.35,up(.35)-.01,0],[.39,.21,0],[.5,.235,0],[.575,.17,0]],.0036,false,20);ball(p,std(0xd9ffff,.3,0,{emissive:0x7df4ff,emissiveIntensity:6}),.58,.158,0,.0125)}
 batch(p);return swimming({p,skin},key)
}
// One travelling wave passes through body, rays and fins. The finished model is kept for good.
function swimming({p,skin},key){
 p.traverse(o=>{if(o.isMesh){
  if(!o.material.userData.swim){
   o.material=o.material.clone();o.material.userData.swim=true;swimSkin(o.material,o.material.userData.fin)
  }
  o.geometry.keep=o.material.keep=true
 }});
 skin.map.keep=true;if(skin.glow)skin.glow.keep=true;fishCache.set(key,p);return p.clone(true)
}
