// Skin for the giants. They are modelled once, finely, in one pose, and bent on the graphics card. Everything on their skin is worked out from where a point lay in
// that pose, so that no wart slides about when the body moves. Relief comes in four sizes, from folds as long as a boat to pores; hollows are dark, ridges catch
// the light, and a film of water lies over it all.
const hideHead=reliefHead+`
varying vec3 vR,vRN;varying vec4 vTone;
vec3 hideW;float hA,hB,hC,hD,hCrease,hFold,hRelief;
void hideAt(vec3 p,vec3 n){
 hideW=pow(abs(n),vec3(3.));hideW/=hideW.x+hideW.y+hideW.z;
 hA=tri(p,hideW,.047);hB=tri(p+5.1,hideW,.19);hC=tri(p+1.7,hideW,.71);hD=tri(p+9.3,hideW,2.3);
 hFold=1.-smoothstep(.0,.07,abs(tri(p*vec3(.55,1.,1.)+3.,hideW,.083)-.5));hCrease=1.-smoothstep(.0,.055,abs(tri(p+7.7,hideW,.33)-.5+(hC-.5)*.16));
}`;
// flex is GLSL that defines void flexIt(inout vec3 p,inout vec3 n); it moves a point from the pose it was modelled in to the pose of the moment. uni are the numbers
// it needs, one set for every animal. The shadow has to be cast by the bent body too, so it gets the same.
function flexible(m,flex,uni,scale=1){
 const base=m.onBeforeCompile,key=m.customProgramCacheKey();
 m.onBeforeCompile=s=>{base(s);Object.assign(s.uniforms,uni);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vR,vRN;varying vec4 vTone;attribute vec4 aTone;\n'+flex)
   .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nvR=position;vRN=objectNormal;vTone=aTone;vec3 flexP=position;flexIt(flexP,objectNormal);')
   .replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed=flexP;')};
 m.customProgramCacheKey=()=>key+flex;return m
}
function flexShadow(o,flex,uni){
 const m=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
 m.onBeforeCompile=s=>{Object.assign(s.uniforms,shared,uni);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float uTime;\n'+flex).replace('#include <begin_vertex>','#include <begin_vertex>\nvec3 flexN=vec3(0.,1.,0.);flexIt(transformed,flexN);')};
 m.customProgramCacheKey=()=>'shade'+flex;m.keep=true;o.customDepthMaterial=m;return o
}
// tone is GLSL for the colour; after it come the reliefs. scale makes the grain of the skin finer, for an animal that is drawn
// larger than the others; relief replaces the usual mixture of the four sizes, and grain is how much of them shows in the colour. unit is how many
// metres one unit of the model is long: a small copy of the animal gets shallow relief to match, or its skin would look like fur. glow is GLSL that adds to totalEmissiveRadiance. deep is how strong the relief is, coat how wet it looks.
function beastHide({flex,uni,tone='',glow='',late='',deep=1,rough=.62,coat=.4,metal=0,scale=1,relief='hA*1.5+hB*.62+hC*.26+hD*.085-hFold*.42-hCrease*.16',grain=1,unit=2.5}){
 const m=decorate(new T.MeshPhysicalMaterial({color:0xffffff,roughness:rough,metalness:metal,clearcoat:coat,clearcoatRoughness:.34,side:T.DoubleSide}),'',`
  hideAt(vR*${scale.toFixed(2)},normalize(vRN));${tone}
  diffuseColor.rgb*=vTone.r*${grain===1?'(1.-.5*hFold)*(1.-.42*hCrease)*(.5+.5*hB+.36*hC)*(.72+.5*hD)':`mix(1.,(1.-.5*hFold)*(1.-.42*hCrease)*(.5+.5*hB+.36*hC)*(.72+.5*hD),${grain.toFixed(2)})`};`,
  `gl_FragColor.rgb+=vec3(.016,.036,.056)*uNight*pow(max(0.,1.-abs(dot(normalize(normal),normalize(vViewPosition)))),3.)*vTone.r;${late}`,hideHead,
  {nrm:`hRelief=(${relief})*min(1.15,length(vec2(length(dFdx(vViewPosition)),length(dFdy(vViewPosition))))/max(1e-7,length(vec2(length(dFdx(vR)),length(dFdy(vR))))*${unit.toFixed(2)}));normal=bump(normal,vViewPosition,hRelief,${deep.toFixed(2)});roughnessFactor=clamp(roughnessFactor*mix(1.,.62+.7*hC,${grain.toFixed(2)})-.2*hFold*${grain.toFixed(2)},.16,1.);`});
 if(glow){const base=m.onBeforeCompile,key=m.customProgramCacheKey();m.onBeforeCompile=s=>{base(s);s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+glow)};m.customProgramCacheKey=()=>key+glow}
 return flexible(m,flex,uni)
}
// A sheet of skin: at(i,j) gives a point, push(i,j) how far it is then moved out along its own normal, and that also says where the hollows are. extra gives the
// numbers flexIt() needs at each point. ring joins the first and the last column.
function hideSheet(p,m,nu,nv,at,push,extra,{ring=false,flip=false,tint=null,spread=3}={}){
 const w=nu+1,h=nv+1,N=w*h,base=new Float32Array(N*3),D=new Float32Array(N),I=[],id=(i,j)=>i+j*w,v=vec();
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){const q=at(i/nu,j/nv);base.set(q,id(i,j)*3);D[id(i,j)]=push(i/nu,j/nv)}
 for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=id(i,j);flip?I.push(a,a+1,a+w,a+1,a+w+1,a+w):I.push(a,a+w,a+1,a+1,a+w,a+w+1)}
 const g=geometry(base,I),n=g.attributes.normal,P=g.attributes.position,tone=new Float32Array(N*4),E=[];
 if(ring)for(let j=0;j<h;j++){const a=id(0,j),b=id(nu,j);v.set(n.getX(a)+n.getX(b),n.getY(a)+n.getY(b),n.getZ(a)+n.getZ(b)).normalize();n.setXYZ(a,v.x,v.y,v.z);n.setXYZ(b,v.x,v.y,v.z)}
 const rough=(i,j)=>D[id(ring?(i+nu*4)%nu:clamp(i,0,nu),clamp(j,0,nv))];
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const k=id(i,j),d=D[k];P.setXYZ(k,P.getX(k)+n.getX(k)*d,P.getY(k)+n.getY(k)*d,P.getZ(k)+n.getZ(k)*d);
  let mean=0;for(const q of [spread,spread*2])mean+=(rough(i-q,j)+rough(i+q,j)+rough(i,j-q)+rough(i,j+q))/8;const hollow=mean-d;
  tone[k*4]=clamp(1-hollow*1.1,.16,1.22);const t=tint?tint(i/nu,j/nv):[0,0,0];tone[k*4+1]=t[0];tone[k*4+2]=t[1];tone[k*4+3]=t[2];E.push(...extra(i/nu,j/nv))
 }
 g.computeVertexNormals();if(ring)for(let j=0;j<h;j++){const a=id(0,j),b=id(nu,j);v.set(n.getX(a)+n.getX(b),n.getY(a)+n.getY(b),n.getZ(a)+n.getZ(b)).normalize();n.setXYZ(a,v.x,v.y,v.z);n.setXYZ(b,v.x,v.y,v.z)}
 g.setAttribute('aTone',new T.BufferAttribute(tone,4));g.setAttribute('aFlex',new T.Float32BufferAttribute(E,E.length/N));const o=mesh(p,g,m);o.frustumCulled=false;return o
}
// Anything else that wears the same skin, tubes and balls for example, needs those two attributes as well.
function hideFlex(o,flex,tone=[1,0,0,0]){const n=o.geometry.attributes.position.count,k=flex.length;o.geometry.setAttribute('aTone',new T.Float32BufferAttribute(Array.from({length:n*4},(_,i)=>tone[i%4]),4));o.geometry.setAttribute('aFlex',new T.Float32BufferAttribute(Array.from({length:n*k},(_,i)=>flex[i%k]),k));o.frustumCulled=false;return o}
const hill=(x,c,w)=>exp(-(((x-c)/w)**2)),span=(x,a,b,e=.08)=>smoothstep(x,a,a+e)*(1-smoothstep(x,b-e,b));
