// The aquarium in the lodge. Fish go round it at their own pace: they beat their tails harder when they hurry, bend into every turn and row with their fins
// while they idle. The four monsters are alive in there as well. The Undertow winds along behind its own head, Jäger drifts to and fro, his arms trailing
// after him, and keeps an eye on whoever stands at the glass, the Angler paddles after its own light, and the whale
// goes slowly round all of them.
// ---- How a fish moves, for the lake and the tank alike. uSwim: where the tail is in its beat, how hard it beats, how far the body is bent, beats by themselves.
const lakeSwim={value:new T.Vector4(0,1,0,5)};
function swimSkin(m,fin,own=lakeSwim){
 decorate(m,`{float beat=uSwim.x+uTime*uSwim.w+position.x*9.+modelMatrix[3].x*.31,back=max(.0,.34-position.x);
  transformed.z+=uSwim.y*(.092*sin(beat)*pow(back,1.8)-.007*sin(beat+.5)*smoothstep(.12,.5,position.x))+uSwim.z*.5*position.x*position.x;
  transformed.x-=uSwim.z*uSwim.z*.16*position.x*position.x*position.x;
  ${fin?`float tip=uv.y*uv.y,side=smoothstep(.03,.1,abs(position.z));transformed.y+=side*tip*abs(position.z)*.75*sin(beat*.62+position.x*5.);transformed.x+=side*tip*.03*cos(beat*.62);
  transformed.z+=(1.-side)*tip*.016*sin(beat*1.7+position.x*24.);`:''}}`,'','','',{vhead:'uniform vec4 uSwim;'});
 const base=m.onBeforeCompile;m.onBeforeCompile=s=>{base(s);s.uniforms.uSwim=own};return m
}
// ---- The tank. Inside the glass there are 1.3 by 1.7 by 4.2 m of water, x across, z along.
let tankLife=[],tankMyth=null,tankSquid=null,tankAngler=null,tankWhale=null;
const _tk=vec(),_tq=vec(),_tf=vec(),_tn=vec(),TANK_DEEP=300;
// A lane like a running track. A is the radius of its ends and H half the length of its straights.
function trackAt(s,A,H,out){
 const round=PI*A,L=4*H+2*round;s=((s%L)+L)%L;let a=0;
 if(s<2*H)out.set(A,0,s-H);else if((s-=2*H)<round){a=s/A;out.set(A*cos(a),0,H+A*sin(a))}else if((s-=round)<2*H){a=PI;out.set(-A,0,H-s)}else{a=PI+(s-2*H)/A;out.set(A*cos(a),0,-H+A*sin(a))}
 return out
}
function stockTank(){
 for(const s of tankLife)if(!s.big)dispose(s.m);tank.clear();
 const monster=id=>id===MYTH||id===JAEGER||id===ANGLER||id===WHALE,big=game.tank.filter(monster).length,levels=[[.52,-.3,.12,-.5,.32,-.1],[.56,-.5,.4,-.36,.62],[.62,-.54,.02,-.04],[.7,-.66,.72],[.74,-.72]][big];let k=0;
 // A copied material gets a copy of its userData, written out as text. The skin of a fish that also hangs on the wall has another material in there with all
 // its pictures, so that is left out.
 tankLife=game.tank.map((id,i)=>{
  const def=species[id],way=i%2?-1:1,s={def,way,at:i*2.3+1,t:i*7.7,big:monster(id)};
  if(id===MYTH){
   const M=tankMyth??=mythModel();s.k=2.3/MYTH_LEN;s.y=big>2?.43:big>1?.3:.02;s.nodes=Array.from({length:SPINE},()=>vec());M.root.scale.setScalar(s.k);M.root.visible=true;s.m=M.root;s.M=M
  }else if(id===JAEGER){
   const M=tankSquid??=jaegerModel(),J=s.J=squidState();s.k=.104/BIG;s.y=big>2?-.38:big>1?-.3:-.04;s.M=M;s.m=M.root;M.root.visible=true;M.root.scale.setScalar(s.k);M.root.position.set(0,TANK_DEEP*s.k,0);
   J.at.set(0,s.y/s.k-TANK_DEEP,0);J.last.copy(J.at);squidTurn(J,vec(0,0,1),_worldUp,1e3,1);for(const L of J.limbs){L.want=L.feeler?6.5*BIG:L.len;L.link=L.want/L.n;looseArm(J,L,DRIFT);L.pts.forEach((p,j)=>{p.copy(L.goal[j]);L.raw[j].copy(p)})}
  }else if(id===ANGLER){
   const M=tankAngler??=anglerModel(),A=s.angler=anglerState();A.small=true;s.k=.78/(33*ANG);s.y=big>2?.07:big>1?.02:-.12;s.lane=.2;s.long=1.2;s.M=M;s.m=M.root;M.root.visible=true;M.halo.visible=false;M.root.scale.setScalar(s.k);M.root.position.set(0,0,0);A.at.set(0,s.y/s.k,0);A.tip.set(9.5,6,0);squidTurn(A,vec(0,0,1),_worldUp,1e3,1)
  }else if(id===WHALE){
   const M=tankWhale??=whaleModel(),W=s.whale=whaleState();s.k=1.5/(WLONG*WH);s.y=big>3?-.16:big>2?-.1:big>1?-.2:.03;s.lane=.3;s.long=1.12;s.M=M;s.m=M.root;M.root.visible=true;M.root.scale.setScalar(s.k);M.root.position.set(0,0,0);W.at.set(0,s.y/s.k,0);squidTurn(W,vec(0,0,1),_worldUp,1e3,1)
  }else{
   const m=s.m=fishModel(def),size=s.size=clamp(def.cm/120,.27,.74);s.swim={value:new T.Vector4(i*2,1,0,0)};m.scale.setScalar(size);
   m.traverse(o=>{if(o.isMesh){const from=o.material,own=from.userData;from.userData={};const m=from.clone();from.userData=own;o.material=swimSkin(m,own.fin,s.swim)}});
   s.y=levels[k++%levels.length];s.A=.34-.07*((i*37)%10)/10;s.H=1.82-s.A-.3*size;s.pace=.13+.1*((i*53)%10)/10+.05*size;s.bend=0
  }
  tank.add(s.m);return s
 });
 swimTank(.02,true)
}
// Once a frame, while somebody is near enough to see it.
function swimTank(dt,all=false){
 if(!tank||!tankLife.length)return;if(!all&&tank.getWorldPosition(_tk).distanceToSquared(camera.position)>260)return;
 const h=min(dt,.05);
 for(const s of tankLife){
  const t=s.t+=h;
  if(s.nodes)serpentInTank(s,h,t);else if(s.J)squidInTank(s,h,t);else if(s.angler)anglerInTank(s,h,t);else if(s.whale)whaleInTank(s,h,t);
  else{
   // It glides, then kicks a few times and is quicker for a while.
   const rush=.5+.5*sin(t*.41+sin(t*.17)*2),v=s.pace*(.45+1.15*rush*rush),A=s.A,u=s.swim.value;s.at+=v*h*s.way;trackAt(s.at,A,s.H,_tq);trackAt(s.at+.03*s.way,A,s.H,_tf);
   const turning=abs(_tq.z)>s.H?s.way/A:0,y=s.y+.045*sin(t*.37+s.y*9)+.015*sin(t*1.3),rise=.017*cos(t*.37+s.y*9)/max(.06,v);
   s.bend=damp(s.bend,clamp(turning*s.size*.42,-1.1,1.1),3.2,h);s.m.position.set(_tq.x,y,_tq.z);const yaw=atan2(-(_tf.z-_tq.z),_tf.x-_tq.x);s.yaw=s.yaw===undefined?yaw:s.yaw+wrap(yaw-s.yaw)*(1-exp(-h*7));
   s.m.rotation.set(0,s.yaw,clamp(rise,-.3,.3),'YXZ');u.x+=h*(2.6+17*v);u.y=.5+2.3*v;u.z=s.bend
  }
 }
}
function serpentInTank(s,h,t){
 const k=s.k,v=.2+.13*sin(t*.31+sin(t*.13)*1.5);s.at+=v*h*s.way;s.beat=(s.beat||0)+h*(1.5+3.2*v);
 // Every part of it passes where the head has been, up and down as well as round, and a wave runs back through all of it.
 for(let i=0;i<SPINE;i++){
  const a=s.at-i*LINK*k*s.way,e=smoothstep(i,1,12);trackAt(a,.35,1.4,_tq);trackAt(a+.02,.35,1.4,_tf).sub(_tq).normalize();
  const side=.08*e*sin(s.beat-i*.34);s.nodes[i].set((_tq.x-_tf.z*side)/k,(s.y+.12*sin(a*1.31+.6)+.05*(.25+.75*e)*sin(s.beat*.8-i*.29)+.02*sin(t*.4))/k,(_tq.z+_tf.x*side)/k)
 }
 _tf.subVectors(s.nodes[0],s.nodes[2]).normalize();_tn.subVectors(camera.position,_tk);const near=1-smoothstep(_tn.length(),2,4.5);if(near>0){_tn.sub(s.nodes[0].clone().multiplyScalar(k)).normalize();if(_tn.dot(_tf)>.1)_tf.lerp(_tn,.3*near).normalize()}
 s.face??=_tf.clone();s.face.lerp(_tf,1-exp(-h*3)).normalize();
 poseMythModel(s.M,s.nodes,{face:s.face,jaw:.1+.08*sin(t*.9)+.3*pow(max(0,sin(t*.23)),18),flare:.28+.22*sin(t*.5)+.4*near,time:t})
}
// It is no swimmer. It hangs there with its mouth half open, paddles a few strokes after its light, and yawns.
function anglerInTank(s,h,t){
 const A=s.angler,k=s.k,rush=max(0,sin(t*.33+sin(t*.11)*2)),v=.035+.075*rush;s.at+=v*h*s.way;trackAt(s.at,s.lane,s.long,_tq);trackAt(s.at+.05*s.way,s.lane,s.long,_tf).sub(_tq).normalize();
 A.at.set(_tq.x/k,(s.y+.05*sin(t*.29)+.012*sin(A.beat))/k,_tq.z/k);_tf.y=.09*sin(t*.4);A.v.copy(_tf).multiplyScalar(v/k);squidTurn(A,_tf,_worldUp,1.3,max(h,1e-4));A.beat+=h*(1.3+3*rush);A.wag=damp(A.wag,.35+.9*rush,1.5,h);A.light=.62+.25*sin(t*.7);A.throat=.35;
 A.open=damp(A.open,.16+.05*sin(t*1.1)+.75*pow(max(0,sin(t*.21+1)),22),4,h);swingEsca(A,_tn.set(9.6+.6*sin(t*.5),6.2+.8*sin(t*.37),1.4*sin(t*.43)),h);poseAnglerModel(s.M,A)
}
// Slow, even beats, a long glide, and a roll to one side now and then to have a look at whoever is standing there.
function whaleInTank(s,h,t){
 const W=s.whale,k=s.k,v=.085+.03*sin(t*.23);s.at+=v*h*s.way;trackAt(s.at,s.lane,s.long,_tq);trackAt(s.at+.05*s.way,s.lane,s.long,_tf).sub(_tq).normalize();const y=(s.y+.07*sin(t*.21)+.02*sin(t*.57))/k,look2=pow(max(0,sin(t*.19)),12);
 W.at.set(_tq.x/k,y,_tq.z/k);_tf.y=.1*cos(t*.21);W.v.copy(_tf).multiplyScalar(v/k);const yaw=atan2(_tf.x,-_tf.z),w=s.yaw===undefined?0:wrap(yaw-s.yaw)/max(h,1e-4);s.yaw=yaw;squidTurn(W,_tf,_tn.set(0,cos(.7*look2),0).addScaledVector(right(yaw),sin(.7*look2)*s.way),1.6,max(h,1e-4));
 W.curl[1]=damp(W.curl[1],clamp(w/v*k*WH*.8,-.036,.036),1.2,h);W.curl[0]=damp(W.curl[0],-.006*sin(t*.21),1.2,h);W.beat+=h*1.35;W.wag=1.25+.3*sin(t*.23);W.fluke=.4*cos(W.beat-WLONG*.115+.7);W.jaw=.04+.4*pow(max(0,sin(t*.17+2)),26);W.flip[0]=.3+.15*sin(t*.6);W.flip[1]=.2*sin(t*.6+1);W.stare=.25+.5*look2;W.gaze=(s.look??=vec()).copy(camera.position).sub(_tk).divideScalar(k);poseWhaleModel(s.M,W)
}
const DRIFTING={flare:.34,curl:.3,tip:.6,wave:.3,beat:.9},TRAILING={flare:.15,curl:.08,tip:.2,wave:.24,beat:1.2};
function squidInTank(s,h,t){
 const J=s.J,k=s.k,w=t*.23,z=1.02*sin(w)*s.way,go=-cos(w)*s.way,lead=max(0,go);J.beat+=h*(.9+.8*abs(go));J.jet=damp(J.jet,.7*max(0,sin(J.beat))**2*(.3+.7*lead),5,h);J.wag=.9;J.rage=.12*sin(t*.4);J.jaw=.12+.1*sin(t*.8);
 J.at.set(.07*sin(t*.31)/k,(s.y+.1*sin(t*.29)+.02*sin(J.beat))/k-TANK_DEEP,(z-.1)/k);
 _tf.set(.3*sin(t*.19),.14*sin(t*.27+1)-.04,1).normalize();squidTurn(J,_tf,_worldUp,1.4,max(h,1e-4));
 // Mantle first his arms stream behind him. The other way round they open.
 const pose={};for(const n in DRIFTING)pose[n]=lerp(DRIFTING[n],TRAILING[n],smoothstep(go,-.2,.7));pose.limp=0;for(const L of J.limbs){L.stiff=1;L.want=L.feeler?6.5*BIG:L.len;looseArm(J,L,L.feeler?{...pose,flare:pose.flare*.5}:pose)}
 followArms(J,h,{carry:.75,bed:false,clear:p=>{p.x=clamp(p.x,-.56/k,.56/k);p.y=clamp(p.y,-.78/k-TANK_DEEP,.78/k-TANK_DEEP);p.z=clamp(p.z,-2/k,2/k)}});
 J.gaze=(J.look??=vec()).copy(camera.position).sub(_tk).divideScalar(k);J.gaze.y-=TANK_DEEP;skinJaeger(s.M,J)
}
