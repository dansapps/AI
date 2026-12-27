// Wear on the hull. Every boat keeps its own condition, and each blow leaves a mark on its side until it is mended at the workshop.
const hullOf=(id=boat.id)=>game.hull[id]??100,patchCost=()=>Math.ceil((100-hullOf())*6);
let scarMat=null;
// kind 0 is long scrapes along the side, 1 a ring of tooth marks at the rail, 2 short scuffs near the waterline, 3 the round marks of suckers. z is in the hull's own units.
function hurt(n,kind,s,z){
 const id=boat.id;game.hull[id]=max(10,hullOf()-n);game.scars.push([id,kind,s,+clamp(z/(boat.len/6.4),-2.5,2.3).toFixed(2),random()*1e4|0]);
 const mine=game.scars.filter(v=>v[0]===id);if(mine.length>14)game.scars.splice(game.scars.indexOf(mine[0]),1);
 paintScars(boat)
}
function mendHull(){
 const id=boat.id,cost=free()?0:patchCost();if(hullOf()>=100)return;
 if(game.money<cost)return notify('Need $'+Math.ceil(cost-game.money)+' more');
 game.money-=cost;delete game.hull[id];game.scars=game.scars.filter(v=>v[0]!==id);paintScars(boat);sfx('anchor');notify('Hull repaired');save();show(panel)
}
function paintScars(b){
 if(b.marks){dispose(b.marks);b.marks=null}
 const mine=game.scars.filter(v=>v[0]===b.id);if(!mine.length||!b.shell)return;
 if(!scarMat){scarMat=std(0xffffff,.55,.12,{vertexColors:true,side:T.DoubleSide});scarMat.keep=true}
 const P=[],C=[],I=[],strip=(s,pts,w,lift,c)=>{const n=P.length/3;pts.forEach(([z,y],i)=>{const k=w*pow(sin(PI*(i+.35)/(pts.length-.3)),.6);for(const q of [-1,1]){const v=b.shell(s,z,y+q*k/2,lift);P.push(v.x,v.y,v.z);C.push(c,c*1.02,c*1.04)}if(i)I.push(n+i*2-2,n+i*2-1,n+i*2,n+i*2-1,n+i*2+1,n+i*2)})};
 // A groove is a dark strip with a thinner strip of bare metal inside it.
 const groove=(s,pts,w)=>{strip(s,pts,w*1.9,.0095,.008);strip(s,pts.map(([z,y])=>[z,y+w*.2]),w*.95,.0125,.6)};
 for(const [,kind,s,z,seed]of mine){
  const r=rng(seed+7);
  if(kind===0){const n=4+r()*3|0,L=.75+r()*.55,y0=.2+r()*.14,tip=(r()-.5)*.16;for(let i=0;i<n;i++){const a=z-L*(.5+.18*r()),l=L*(.75+.4*r()),y=y0+i*.075+r()*.03;groove(s,Array.from({length:9},(_,j)=>[a+l*j/8,y+tip*j/8+.012*sin(j*1.3+i)]),.016+.02*r())}}
  else if(kind===1){for(const row of [0,1])for(let i=0;i<7;i++){const u=(i/6-.5)*.86,a=z+u+(r()-.5)*.03,y=(row?.24:.6)+(row?-1:1)*(.07-.24*u*u)+(r()-.5)*.02,h=.05+.05*r();groove(s,Array.from({length:5},(_,j)=>[a+.012*j,y-h/2+h*j/4]),.03+.014*r())}for(let i=0;i<3;i++){const a=z-.25+i*.24+r()*.05;groove(s,Array.from({length:6},(_,j)=>[a+.03*j,.56-.05*j]),.014)}}
  else if(kind===3)for(let i=0;i<9;i++){const row=i%2,a=z+(row?.075:-.075)+(r()-.5)*.02,y=.62-.075*i+(r()-.5)*.02,q=.058-.0025*i;groove(s,Array.from({length:13},(_,j)=>[a+cos(j/12*TAU)*q,y+sin(j/12*TAU)*q]),.012)}
  else for(let i=0;i<5;i++){const a=z-.7+r()*1.2,y=-.02+r()*.2,l=.2+.35*r();groove(s,Array.from({length:6},(_,j)=>[a+l*j/5,y+.02*r()]),.012+.014*r())}
 }
 b.marks=group(b.scale);mesh(b.marks,geometry(P,I,null,C),scarMat,0,0,0,false)
}
