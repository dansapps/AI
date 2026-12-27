// Lightning. One bright channel with branches stands for a moment over the hills or the water, and lights the cloud it came out of. Every third or so stays hidden
// inside the clouds. Thunder needs three seconds for a kilometre.
const bolt={o:null,left:0,d:1000};
function makeBolt(){
 const g=new T.BufferGeometry(),n=1500;for(const [k,w]of [['position',3],['rim',2]])g.setAttribute(k,new T.BufferAttribute(new Float32Array(n*w),w).setUsage(T.DynamicDrawUsage));
 const o=bolt.o=mesh(scene,g,new T.ShaderMaterial({uniforms:shared,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
  vertexShader:`attribute vec2 rim;varying vec2 q;void main(){q=rim;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
  // A thin white core in a wide violet glow.
  fragmentShader:glCommon+`varying vec2 q;void main(){float x=abs(q.x),f=min(1.,uFlash*.55)*q.y;gl_FragColor=vec4((vec3(.86,.92,1.)*26.*smoothstep(.16,.05,x)+vec3(.34,.42,1.)*.55*exp(-x*x*9.)*(1.-x))*f,1.);}`}),0,0,0,false);
 o.frustumCulled=false;o.visible=false;o.renderOrder=3;return o
}
// Draw a jagged path from a to b, and let thinner ones split off.
function boltPath(P,Q,a,b,bright,wide,deep,eye){
 let pts=[a,b];const len=a.distanceTo(b);
 for(let k=0,q=len*.13;k<5-deep;k++,q*=.56){const next=[pts[0]];for(let i=1;i<pts.length;i++){const m=pts[i-1].clone().lerp(pts[i],.4+.2*random());m.x+=(random()-.5)*q*2;m.z+=(random()-.5)*q*2;m.y+=(random()-.5)*q*.7;next.push(m,pts[i])}pts=next}
 const n=pts.length,side=pts.map((p,i)=>{const d=pts[min(n-1,i+1)].clone().sub(pts[max(0,i-1)]);return d.cross(eye.clone().sub(p)).normalize().multiplyScalar(wide)});
 for(let i=1;i<n;i++){const u=pts[i-1],v=pts[i],s=side[i-1],e=side[i],fade=t=>bright*(deep?1-t*.85:1),f=fade((i-1)/(n-1)),h=fade(i/(n-1));
  for(const [p,w,x,c]of [[u,s,-1,f],[u,s,1,f],[v,e,-1,h],[u,s,1,f],[v,e,1,h],[v,e,-1,h]]){if(P.length>=4500)return;P.push(p.x+w.x*x,p.y+w.y*x,p.z+w.z*x);Q.push(x,c)}
  if(deep<2&&i>1&&i<n-3&&random()<(deep?.1:.17)){const l=len*(.1+.2*random())*(1-i/n*.5),t=v.clone().add(vec((random()-.5)*1.7*l,-l*(.5+.5*random()),(random()-.5)*1.7*l));if(t.y>4)boltPath(P,Q,v,t,bright*(.3+.25*random()),wide*.55,deep+1,eye)}
 }
}
function throwBolt(){
 const q=bolt,seen=random()<.68,a=look+(random()<.72?(random()-.5)*1.7:random()*TAU),d=q.d=seen?650+random()*1900:1800+random()*2600,b=camera.position,x=b.x+sin(a)*d,z=b.z-cos(a)*d,top=skies.u.uLayer.value.x*1.12;
 lightning=2.6;shared.uStrike.value.set(x-b.x,seen?top-b.y:900+random()*900,z-b.z).normalize();q.left=0;
 if(seen){
  const P=[],Q=[],foot=vec(x+(random()-.5)*260,max(0,terrain(x,z)),z+(random()-.5)*260),g=q.o.geometry;boltPath(P,Q,vec(x,top,z),foot,1,d*.011,0,b);
  g.attributes.position.array.set(P);g.attributes.rim.array.set(Q);g.attributes.position.needsUpdate=g.attributes.rim.needsUpdate=true;g.setDrawRange(0,P.length/3);q.left=.42
 }
 setTimeout(()=>{lightning=max(lightning,1.5)},96);setTimeout(()=>{lightning=max(lightning,.9)},190);if(random()<.4)setTimeout(()=>{lightning=max(lightning,1.9)},330);
 setTimeout(()=>sfx(d<1150&&seen?'thunder':'rumble',clamp(1700/d,.7,1.8),d),d/340*1000)
}
function tendBolt(dt){const q=bolt;if(q.left>0)q.left-=dt;if(q.o)q.o.visible=q.warm>0||q.left>0&&lightning>.12;if(q.warm>0)q.warm--}
