// Sharks. Solid blade fins, an underslung jaw that opens, rows of triangular teeth, and a head shape for each species.
// Rows give height above and depth below the axis, then half-width, from tail root to the base of the snout.
const sharkAt=[0,.1,.25,.42,.58,.72,.84,.93],sharkRows={
 body:[[.015,.026,.062,.098,.108,.098,.075,.05],[.014,.024,.058,.088,.095,.083,.06,.038],[.024,.024,.052,.08,.09,.083,.064,.043]],
 blunt:[[.02,.03,.064,.097,.108,.104,.088,.064],[.018,.028,.06,.088,.096,.088,.07,.046],[.016,.024,.053,.083,.096,.095,.084,.066]],
 hammer:[[.02,.03,.066,.1,.108,.09,.055,.024],[.018,.028,.06,.087,.092,.074,.044,.02],[.015,.024,.052,.079,.088,.076,.054,.04]]
};
// girth, row, snout power (1 is a cone, .5 is round), snout length, mouth front, mouth corner, mouth half-width, gape, dorsal [span, chord], tail [up, down], pectoral span, tooth size
const sharkSpec={
 51:{g:.92,row:'body',nose:.86,front:.437,corner:.372,mw:.04,gape:.36,fin:[.125,.115],tail:[.185,.155],pec:.18,tooth:.0165},
 52:{g:.94,row:'hammer',nose:.6,front:.395,corner:.35,mw:.033,gape:.32,fin:[.215,.12],tail:[.235,.1],pec:.16,tooth:.0105,hammer:.152},
 53:{g:.93,row:'body',nose:.8,front:.432,corner:.376,mw:.038,gape:.3,fin:[.15,.115],tail:[.21,.1],pec:.19,tooth:.0105,tips:true},
 58:{g:1.14,row:'body',nose:.68,front:.442,corner:.36,mw:.052,gape:.44,fin:[.18,.145],tail:[.22,.165],pec:.24,tooth:.0205,spikes:true},
 60:{g:1.17,row:'body',nose:.66,front:.443,corner:.362,mw:.052,gape:.42,fin:[.165,.15],tail:[.2,.17],pec:.225,tooth:.021,palms:true},
 61:{g:1.03,row:'blunt',nose:.5,front:.458,corner:.368,mw:.062,gape:.36,fin:[.13,.12],tail:[.235,.1],pec:.18,tooth:.0155},
 62:{g:1.16,row:'blunt',nose:.5,front:.452,corner:.37,mw:.058,gape:.34,fin:[.165,.15],tail:[.21,.1],pec:.205,tooth:.015},
 63:{g:1.0,row:'body',nose:.7,front:.44,corner:.388,mw:.034,gape:.28,fin:[.13,.12],tail:[.5,.075],pec:.225,tooth:.0085},
 64:{g:.98,row:'blunt',nose:.55,front:.44,corner:.37,mw:.045,gape:.26,fin:[.052,.085],tail:[.14,.1],pec:.115,tooth:.009}
};
function sharkModel(def,variant){
 const id=def.id,S=sharkSpec[id],p=group(null),skin=fishSkin(def,variant),rows=sharkRows[S.row],dark=skin.fin;
 const at=(row,t)=>{let i=0;while(i<6&&t>sharkAt[i+1])i++;const q=clamp((t-sharkAt[i])/(sharkAt[i+1]-sharkAt[i]),0,1),n=t>.9?pow(max(0,1-pow((t-.9)/.1,1.6)),S.nose):1;return max(.0006,curveAt(rows[row],i,q))*n*(row===2?(1+S.g)/2:S.g)};
 const up=x=>at(0,clamp(bodyT(x),0,1)),down=x=>-at(1,clamp(bodyT(x),0,1)),half=x=>at(2,clamp(bodyT(x),0,1));
 const body=new T.MeshPhysicalMaterial({color:0xffffff,map:skin.map,roughness:.44,metalness:.04,clearcoat:.85,clearcoatRoughness:.16,envMap:surroundings(),envMapIntensity:.5,vertexColors:true,side:T.DoubleSide,emissiveMap:skin.glow||skin.map,emissive:0xffffff,emissiveIntensity:skin.glow?1.7:.045});
 const {front:xf,corner:xc,mw}=S,xh=xc-.03,lipZ=z=>xf-(xf-xc)*(z/mw)**2,lipX=x=>mw*sqrt(clamp((xf-x)/(xf-xc),0,1.25));
 // Trunk. Under the head the skin is folded up into a dark palate, which leaves a rounded upper lip in front of it.
 {
  const P=[],U=[],C=[],I=[],N=112,R=48;
  for(let i=0;i<=N;i++)for(let j=0;j<=R;j++){
   const t=i?1-pow(1-(i-1)/(N-1),1.38):0,a=j/R*TAU,ca=cos(a),sa=sin(a),x=bodyX(t),k=i?1:0;
   let y=(ca>0?at(0,t)*pow(ca,.94):-at(1,t)*pow(-ca,.92))*k,z=Math.sign(sa)*pow(abs(sa),.88)*at(2,t)*k,r=1,g=1,b=1;
   if(ca<-.05&&x>xh&&x<xf){
    const edge=lipZ(z)-x;if(edge>0&&abs(z)<mw*1.12){const e=smoothstep(edge,0,.011),roof=-at(1,t)*.3;y=lerp(y,max(y,roof),e);r=lerp(1,.42,e);g=lerp(1,.1,e);b=lerp(1,.1,e)}
   }
   P.push(x-(i?0:.03),y,z);U.push(t,(ca+1)*.5);C.push(r,g,b);if(j<R&&i<N){const n=i*(R+1)+j;I.push(n,n+1,n+R+1,n+R+1,n+1,n+R+2)}
  }
  const g=geometry(P,I,U,C),n=g.attributes.normal,v=vec(),w=vec();for(let i=0;i<=N;i++){const a=i*(R+1),b=a+R;v.fromBufferAttribute(n,a).add(w.fromBufferAttribute(n,b)).normalize();n.setXYZ(a,v.x,v.y,v.z);n.setXYZ(b,v.x,v.y,v.z)}
  mesh(p,g,body)
 }
 // Lower jaw: a scoop hinged behind the corners of the mouth, with a red floor and a tongue.
 const ivoryTooth=std(0xf3efe2,.22,0,{side:T.DoubleSide}),gum=std(0x7d2f33,.4),jaw=group(p,xh,down(xh)*.62,0);jaw.rotation.z=-S.gape;
 {
  const P=[],U=[],C=[],I=[],n=26,m=22,x1=xf-.012,put=(x,y,z,t,v,c)=>{P.push(x-jaw.position.x,y-jaw.position.y,z);U.push(t,v);C.push(...c)};
  for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
   const s=1-(1-i/n)**1.5,x=lerp(xh,x1,s),w=min(half(x)*.93,mw*1.1*sqrt(max(0,(x1-x)/(x1-xc))))*(i===n?0:1),a=(j/m-.5)*PI,rim=down(x)*.46,deep=down(x)*.99-rim;
   put(x,rim+deep*pow(max(0,cos(a)),.8)*(.35+.65*sqrt(max(0,1-s**3))),sin(a)*w,bodyT(x),.08,[1,1,1]);if(i<n&&j<m){const q=i*(m+1)+j;I.push(q,q+1,q+m+1,q+m+1,q+1,q+m+2)}
  }
  const base=P.length/3;for(let i=0;i<=n;i++)for(let j=0;j<=8;j++){const s=1-(1-i/n)**1.5,x=lerp(xh,x1,s),w=min(half(x)*.93,mw*1.1*sqrt(max(0,(x1-x)/(x1-xc))))*(i===n?0:.97),q=j/8*2-1;put(x,down(x)*(.5+.24*(1-q*q)),q*w,bodyT(x),.08,[.5,.13,.13]);if(i<n&&j<8){const k=base+i*9+j;I.push(k,k+9,k+1,k+1,k+9,k+10)}}
  mesh(jaw,geometry(P,I,U,C),body);ball(jaw,gum,lerp(xh,x1,.45)-jaw.position.x,down(xc)*.58-jaw.position.y,0,(x1-xh)*.3,.0045,mw*.45)
 }
 // Two staggered rows of flat triangular teeth along each jaw.
 const tooth=(o,x,y,z,h,dirY,yaw,lean)=>{const w=h*.44,k=mesh(o,geometry([-w,0,0,w,0,0,0,h*dirY,-lean,0,0,h*.2],[0,1,2,0,2,3,1,3,2]),ivoryTooth,x,y,z);k.rotation.y=yaw};
 for(let row=0;row<2;row++)for(let i=0;i<(row?17:20);i++){
  const n=row?16:19,q=(i/n*2-1)*.97,z=q*mw,big=S.tooth*(1-.5*abs(q)**2)*(row?.72:1),turn=atan2(q*2*(xf-xc)/mw,1),xu=lipZ(z)-.003-row*.007;
  tooth(p,xu,down(xu)*(row?.6:.88)*pow(max(0,1-(z/half(xu))**2),.44)-.001,z,big,-1,PI/2-turn,.18*big);
  const x1=xf-.014,xl=x1-(x1-xc)*q*q-row*.007;tooth(jaw,xl-jaw.position.x,down(xl)*.47-jaw.position.y,z*.96,big*.84,1,PI/2-turn,.2*big)
 }
 // A fin with an aerofoil section. dir is the span, sweep leans it aft, under paints the lower face like the belly.
 const FP=[],FU=[],FC=[],FI=[];
 function blade([x0,y0,z0],[dy,dz],span,chord,{tip=.2,sweep=.6,thick=.1,rear=.12,hook=.12,under=0,black=0,n=16,m=9}={}){
  const base=FP.length/3,L=2*m+1;
  for(let i=0;i<=n;i++){
   const v=i/n,c=chord*lerp(1,tip,pow(v,.85))*sqrt(max(.0004,1-max(0,(v-.86)/.14)**2)),lead=x0-sweep*span*(v+hook*v*v)-(v>.86?(chord*tip*.5)*(1-sqrt(max(0,1-((v-.86)/.14)**2))):0),bay=1+rear*exp(-v*9)-.1*sin(PI*min(1,v*1.25));
   for(let j=0;j<L;j++){
    const top=j<=m,u=top?1-j/m:(j-m)/m,h=thick*c*1.9*sqrt(u)*(1-u)*(top?1:-1),X=lead-u*c*bay,nY=dz,nZ=-dy;
    FP.push(X,y0+dy*span*v+nY*h,z0+dz*span*v+nZ*h);const low=under&&(nY*(top?1:-1)<0);FU.push(.3+.4*u,low?.12:.8+.17*v);
    const k=low?1:lerp(1.02,.62,u*u),b=black&&v>1-black?lerp(1,low?.12:.16,smoothstep(v,1-black,1-black*.45)):1;FC.push(k*b,k*b,k*b);
    if(i<n&&j<L-1){const q=base+i*L+j;FI.push(q,q+L,q+1,q+1,q+L,q+L+1)}
   }
  }
 }
 const [fs,fc]=S.fin,tips=S.tips?.3:0;
 blade([.098,up(.05)-.014,0],[1,0],fs,fc,{sweep:.58,tip:.16,black:tips});
 blade([-.232,up(-.24)-.004,0],[1,0],id===53?.05:.034,.05,{sweep:.75,tip:.3,rear:.7,n:8,black:tips});blade([-.225,down(-.24)+.004,0],[-1,0],.036,.045,{sweep:.8,tip:.3,rear:.6,n:8,black:tips});
 const [tu,td]=S.tail;
 if(id===63)blade([-.325,-.01,0],[.62,0],.8,.1,{sweep:.78,tip:.18,hook:-.2,thick:.05,rear:0,n:34});else blade([-.325,-.012,0],[1,0],tu+.012,.115,{sweep:.82,tip:.26,thick:.07,rear:0,hook:.1,n:20,black:tips*.6});
 blade([-.33,.012,0],[-1,0],td+.012,.095,{sweep:.6,tip:.25,thick:.07,rear:0,black:tips});
 for(const s of [-1,1]){
  const l=hypot(.46,.89);blade([.215,down(.17)*.62,s*half(.17)*.72],[-.46/l,s*.89/l],S.pec,.1,{sweep:.56,tip:.17,thick:.085,rear:.1,under:1,black:S.palms?.13:tips});
  blade([-.1,down(-.13)*.8,s*half(-.13)*.5],[-.62,s*.78],.06,.062,{sweep:.6,tip:.3,rear:.4,n:9,under:1,black:tips})
 }
 if(S.spikes)for(let i=0;i<7;i++)blade([-.03-i*.032,up(-.045-i*.032)-.004,0],[1,0],.034-.002*i,.034,{sweep:.9,tip:.1,n:7});
 if(S.hammer){
  // The hammer is a wing laid across the snout, scalloped in front, with an eye at each end.
  const P=[],U=[],C=[],I=[],n=48,m=20,W=S.hammer;
  for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
   const q=i/n*2-1,z=q*W,e=abs(q),end=sqrt(max(.0006,1-max(0,(e-.86)/.14)**2)),c=lerp(.12,.07,smoothstep(e,.05,.5))*lerp(1,1.16,smoothstep(e,.7,1))*end,mid=.497-.036*e*e-.0035*cos(q*PI*3),th=lerp(.028,.0155,smoothstep(e,0,.55))*lerp(1,1.4,smoothstep(e,.75,.95))*end,a=j/m*TAU,ca=cos(a),sa=sin(a);
   P.push(mid-c*.42+c*.5*sa,.002+th*ca*(sa>0?1:.8+.2*abs(ca)),z);U.push(clamp(.86+.1*sa,0,1),(ca+1)*.5);C.push(1,1,1);if(i<n&&j<m){const k=i*(m+1)+j;I.push(k,k+1,k+m+1,k+m+1,k+1,k+m+2)}
  }
  mesh(p,geometry(P,I,U,C),body)
 }
 mesh(p,geometry(FP,FI,FU,FC),body);
 // Eyes, nostrils.
 const ghost=!!skin.glow,ex={52:.444,61:.418,62:.414,64:.42}[id]||.41,ey=id===52?.002:.018*S.g,er={52:.0092,60:.0098,58:.0105,63:.0125}[id]||.0086,iris=std(ghost?0x9ff8ff:id===61?0x6f6d58:0x0d1113,.12,.1,ghost?{emissive:0x66eaff,emissiveIntensity:1.6}:{}),pupil=std(0x030405,.05,.1),rim=std(skin.shade.clone().multiplyScalar(.55),.6);
 for(const s of [-1,1]){
  const z=S.hammer?S.hammer*.985:half(ex)*Math.sqrt(max(.1,1-(ey/up(ex))**2))*.985;
  if(!S.hammer)ball(p,rim,ex,ey,s*(z-er*.42),er*1.3,er*1.18,er*.62);ball(p,iris,ex,ey,s*(z-er*.22),er,er,er*.66);if(ghost||id===61)ball(p,pupil,ex+.0012,ey,s*(z+er*.2),er*.3,er*.62,er*.36);ball(p,ivory,ex+er*.32,ey+er*.36,s*(z+er*.36),er*.13);
  const nx=S.hammer?.484:.468,nz=S.hammer?.1:half(nx)*.6;ball(p,pupil,nx,S.hammer?-.009:down(nx)*.7,s*nz,.0055,.0022,.0026)
 }
 batch(p);// The thresher's tail is half its length, so the whole fish is drawn smaller to keep its stated size.
 if(id===63){const q=group(null,.15);for(const o of [...p.children])q.add(o);q.scale.setScalar(.66);p.add(q)}
 return {p,skin}
}
