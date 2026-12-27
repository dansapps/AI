const T=THREE, {sin,cos,abs,pow,exp,min,max,atan2,sqrt,floor,hypot,PI,round}=Math, TAU=2*PI;
const {clamp,lerp,damp,smoothstep}=T.MathUtils, vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), col=c=>new T.Color(c);
const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z), angle=(a,b)=>atan2(b.x-a.x,a.z-b.z);
const wrap=a=>atan2(sin(a),cos(a)), forward=a=>vec(sin(a),0,-cos(a)), right=a=>vec(cos(a),0,sin(a));
const rng=s=>()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296);
let rand=rng(863);
const lut=Float32Array.from({length:65536},rand);
function n2(x,z,mask=255) {
 const ix=floor(x), iz=floor(z), ax=x-ix, az=z-iz, a=ax*ax*(3-2*ax), b=az*az*(3-2*az);
 const l=ix&mask, r=(ix+1)&mask, d=(iz&mask)<<8, u=((iz+1)&mask)<<8;
 return lerp(lerp(lut[l+d],lut[r+d],a),lerp(lut[l+u],lut[r+u],a),b);
}
function fb(x,y,n=5,gain=.52) {
 let a=1,s=0,h=0;
 for(let k=0;k<n;k++){h+=a*n2(x,y);s+=a;a*=gain;let v=x*1.66-y*1.17;y=y*1.66+x*1.17;x=v+34.3}
 return h/s;
}
function mapTexture(w,h,fn,repeat=1){
 const c=document.createElement('canvas'); c.width=w;c.height=h;fn(c.getContext('2d'),w,h);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;
 t.repeat.setScalar(repeat);t.anisotropy=8;return t;
}
function noiseTexture(){
 const N=512, data=new Uint8Array(N*N*4);
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const i=(x+y*N)*4;let f=0;
  for(let j=2;j<256;j*=2)f+=n2(x*j/N,y*j/N,j-1)*pow(2/j,.65);
  data[i]=clamp((f-1.31)*180+128,0,255);data[i+1]=n2(x*.25+51,y*.25,127)*255;
  data[i+2]=rand()*255;data[i+3]=n2(x/16,y/16,31)*255;
 }
 let t=new T.DataTexture(data,N,N);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.needsUpdate=true;return t;
}
// The first channel of the noise again, with its slope to the right and upward beside it. A surface that is to look rough can take its slant straight from here,
// which stays clean at any distance and angle.
const STEEP=2.4;
function reliefTexture(from){
 const {data,width:N}=from.image,out=new Uint8Array(N*N*4),at=(x,y)=>data[((y+N)%N*N+(x+N)%N)*4];
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=(y*N+x)*4;out[i]=data[i];out[i+1]=clamp(128+(at(x+1,y)-at(x-1,y))*.5*STEEP,0,255);out[i+2]=clamp(128+(at(x,y+1)-at(x,y-1))*.5*STEEP,0,255);out[i+3]=data[i+3]}
 const t=new T.DataTexture(out,N,N);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=8;t.keep=true;t.needsUpdate=true;return t
}
function blankTexture(){let t=new T.DataTexture(new Uint8Array([0]),1,1,T.RedFormat);t.keep=true;t.needsUpdate=true;return t}
function group(parent=scene,x=0,y=0,z=0){let g=new T.Group();parent?.add(g);g.position.set(x,y,z);return g}
// Whatever is smooth or made of metal mirrors its surroundings, see polished() in 01b-clouds.js.
const std=(color,roughness=.72,metalness=0,props={})=>{const m=new T.MeshStandardMaterial({color,roughness,metalness,...props});return props.envMap?m:roughness<.47||metalness>.24?polished(m):shaded(m)};
const flat=(color,props={})=>new T.MeshBasicMaterial({color,...props});
const unitBox=new T.BoxGeometry(), unitSphere=new T.SphereGeometry(1,24,16), sharedMat=new Map();
function material(m){
 if(m?.isMaterial)return m;
 if(!sharedMat.has(m))sharedMat.set(m,std(m));
 return sharedMat.get(m)
}
function mesh(p,g,m,x=0,y=0,z=0,sh=true){
 const o=new T.Mesh(g,material(m));p?.add(o);o.position.set(x,y,z);o.castShadow=sh;o.receiveShadow=true;return o;
}
function box(p,m,x,y,z,w,h,d){let o=mesh(p,unitBox,m,x,y,z);o.scale.set(w,h,d);return o}
function ball(p,m,x,y,z,w,h=w,d=w){let o=mesh(p,unitSphere,m,x,y,z);o.scale.set(w,h,d);return o}
function cyl(p,m,x,y,z,r,h,r2=r,s=16){return mesh(p,new T.CylinderGeometry(r2,r,h,s),m,x,y,z)}
function hoop(p,m,x,y,z,r,t=.015){return mesh(p,new T.TorusGeometry(r,t,9,48),m,x,y,z)}
function rod(p,m,a,b,r=.015,r2=r,n=10){
 const v=vec(...a),u=vec(...b).sub(v);let o=cyl(p,m,...v.addScaledVector(u,.5).toArray(),r,u.length(),r2,n);o.quaternion.setFromUnitVectors(vec(0,1,0),u.normalize());return o;
}
function pipe(p,m,pts,r=.019,closed=false,steps=24){
 const curve=new T.CatmullRomCurve3(pts.map(a=>vec(...a)),closed);
 return mesh(p,new T.TubeGeometry(curve,steps,r,8,closed),m)
}
function geometry(positions,indices,uv,colors){
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 if(indices)g.setIndex(indices);
 if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 if(colors)g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.computeVertexNormals();return g;
}
// Combine static fittings with identical finishes into one draw per material.
function batch(p){
 p.updateWorldMatrix(true,true);let inv=p.matrixWorld.clone().invert(), bunch=new Map();
 p.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||Array.isArray(o.material))return;
 let b=bunch.get(o.material);if(!b)bunch.set(o.material,b=[]);b.push(o)});
 for(let [m,arr] of bunch){
  if(arr.length<2)continue;
  let pos=[],idx=[],normal=[],uv=[],tint=arr.some(o=>o.geometry.attributes.color)?[]:null,v=vec();
  for(let o of arr){
   const g=o.geometry, a=g.attributes, base=pos.length/3, mat=inv.clone().multiply(o.matrixWorld), norm=new T.Matrix3().getNormalMatrix(mat);
   for(let j=0;j<a.position.count;j++){
    v.fromBufferAttribute(a.position,j).applyMatrix4(mat);pos.push(v.x,v.y,v.z);
    v.fromBufferAttribute(a.normal,j).applyNormalMatrix(norm);normal.push(v.x,v.y,v.z);
    uv.push(a.uv?.getX(j)||0,a.uv?.getY(j)||0);
    if(tint)a.color?tint.push(a.color.getX(j),a.color.getY(j),a.color.getZ(j)):tint.push(1,1,1);
   }
   if(g.index)for(const i of g.index.array)idx.push(i+base);else for(let j=0;j<a.position.count;j++)idx.push(j+base);
   o.removeFromParent();
  }
  let g=geometry(pos,idx,uv,tint);g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));mesh(p,g,m);
 }
}
function dispose(p){
 p?.removeFromParent();let res=new Set();
 p?.traverse(o=>{
  if(o.isInstancedMesh)res.add(o);if(o.isSkinnedMesh)res.add(o.skeleton);
  if(o.geometry)res.add(o.geometry);
  if(o.material){res.add(o.material);for(const t of Object.values(o.material))if(t?.isTexture)res.add(t)}
 });
 for(let o of res)if(!o.keep)o.dispose();
}
const canvas=renderer.domElement;
const camera=new T.PerspectiveCamera(63,innerWidth/innerHeight,.038,6500);
scene.add(camera);
const skyLight=new T.HemisphereLight(0xfffaff,0x696566,1.9),sun=new T.DirectionalLight(0xffdbab,3.6);
scene.add(skyLight,sun,sun.target);
// Shadows fade out toward the edge of the shadow map instead of stopping at a line.
T.ShaderChunk.shadowmap_pars_fragment=T.ShaderChunk.shadowmap_pars_fragment.replace('return mix( 1.0, shadow, shadowIntensity );','vec2 rim=abs(shadowCoord.xy-.5)*2.;return mix(1.,shadow,shadowIntensity*(1.-smoothstep(.78,.98,max(rim.x,rim.y))));');
sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.00014;sun.shadow.normalBias=.061;
Object.assign(sun.shadow.camera,{left:-46,right:46,top:46,bottom:-46,near:.2,far:230});
scene.fog=new T.FogExp2(0xb9c7c4,.001);
renderer.info.autoReset=false;
const prefs={preset:2,scale:1,water:2,reflections:2,shadows:2,vegetation:2,distance:2,texture:2,aa:true,ao:true,bloom:true,blur:false,fov:65,limit:0,bob:true,sensitivity:1,volume:.55,engineVolume:1,environmentVolume:1,fishingVolume:1,music:.16,radio:.6,station:-1,assist:true,rate:1,bindings:{},gain:1,palette:0,tuned:false,smooth:true,...saved.get('settings',{})};
// The picture got richer: whatever level was found before has to prove itself once more.
if(prefs.look!==2){prefs.look=2;prefs.tuned=false}
if(!Number.isInteger(prefs.station)||prefs.station<-1||prefs.station>9)prefs.station=-1;
let game,region,world,boat,player,fishery,rodKit,water,weather,landmarks,land,mode='title',panel='',tool=0,view=0,look=0,pitch=-.2;
let now=0,simTime=0,day=0,wind=.3,ambient=1,night=0,storm=0,haze=0,rain=0,snow=0,lightning=0,under=false,engineAudio;
let showStats=false,race=null,sonarOn=false,toastTimer=0,photo=false,prevCam=vec();
const sunDir=vec(), lightColor=col(0xffffff), skyBase=col(0xffdea9);
const settingsSave=()=>!FIXED_SEED&&saved.set('settings',prefs);
const regionData=[
 // name, water tint, extinction, temperature, relief, prevailing weather, coordinates
 ['Blackpine Reservoir',0x0e4745,.225,14,1,1,'47° 42′ N   121° 28′ W'],
 ['Glacier Peak Lake',0x116672,.09,5,1.4,8,'61° 22′ N   149° 13′ W'],
 ['Cypress Hollow',0x394322,.68,26,.15,6,'29° 48′ N   091° 04′ W'],
 ['Redstone Canyon',0x0a4063,.18,22,.83,0,'36° 54′ N   111° 29′ W'],
 ['Stormbreak Coast',0x063450,.175,17,.68,5,'44° 19′ N   124° 08′ W'],
 ['The Abyss',0x052533,.26,9,1.17,7,'56° 09′ N   169° 22′ W']
];
const forecasts=[['Clear',.13,0,0,0],['Scattered clouds',.22,.18,0,.09],['Overcast',.42,.82,0,.14],['Light rain',.38,.68,.38,.26],['Heavy rain',.72,.9,.78,.36],['Thunderstorm',1,1,1,.43],['Dense fog',.08,.44,0,.94],['High winds',.92,.42,0,.06],['Snow',.34,.64,.6,.46]];
const seasons=['Spring','Summer','Autumn','Winter'];
const hourText=h=>[floor(h)%24,floor(h*60)%60].map(n=>String(n).padStart(2,'0')).join(':');
const heading=()=>((round(look*180/PI)%360)+360)%360;
const noiseMap=noiseTexture();noiseMap.keep=true;unitBox.keep=unitSphere.keep=true;
const shared={uTime:{value:0},uNoise:{value:noiseMap},uRelief:{value:reliefTexture(noiseMap)},uSun:{value:sunDir},uLight:{value:lightColor},uFog:{value:skyBase},uWind:{value:.3},uRain:{value:0},uStorm:{value:0},uNight:{value:0},uHaze:{value:0},uAmp:{value:.4},uRegion:{value:0},uSeason:{value:0},uFlash:{value:0},uStrike:{value:vec(0,1,0)},uSea:{value:col(0)},uGround:{value:null},uReach:{value:36},uSkyA:{value:null},uSkyB:{value:null},uSkyMove:{value:new T.Vector4()},uSkyMix:{value:new T.Vector2(1,2000)},uEye:{value:vec()},uNear:{value:140},uCanopy:{value:blankTexture()},uFalls:{value:new T.Vector4(0,0,0,0)}};

