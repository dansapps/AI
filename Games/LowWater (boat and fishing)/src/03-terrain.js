// Metres. North is -Z. Physics interpolates the same triangles as rendering.
let islands=[],bases=[],bankGrid,terrainChunks=[],groves=[],props=[],solids=[],floats=[],lodges=[],ruins=[],tank,interior,falls,lodgeLamp=null;
// The lake is a rough circle of this radius, its southern shore just beyond the marina. The land is one square of this many cells round it, and the chart shows
// all of it. Everything that has to know how big the world is asks here.
const LAKE={r:1700,z:-1717,side:.92},step=4,gridN=1152,HALF=gridN*step/2,gridX=-HALF,gridZ=-4020,CHART={x:0,z:gridZ+HALF,span:4320};
const EDGE={x:2080,north:-3860,south:495};
// How far out of the middle a place is: 0 in the centre of the lake, 1 at its shore.
const outward=(x,z)=>hypot(x*LAKE.side,z-LAKE.z)/LAKE.r;
// Three islands make the coves in front of the marina. All others keep to the rim, so that the middle is two kilometres of open, deep water.
const baseIsles=[
 [-138,-114,61,86,22],[121,-90,46,63,17],[186,-201,72,66,30],
 [-480,-470,150,84,60],[610,-560,118,170,84],[-1160,-1090,112,240,88],[-1190,-1890,90,120,70],
 [1240,-1730,150,120,104],[-820,-2880,190,96,92],[800,-2880,220,96,96],[-110,-3250,150,58,44]
];
const featureNames=[
 ['Blackpine Marina','Bellmouth Cove','Old Town Clock','Widow’s Jetty','Northfall','Floodgate 9','The Cut','Sawmill Reach','Quarry Deep'],
 ['Frostline Lodge','Ice Shelf','Blue Grotto','Whitecap Cabin','Cirque Falls','Icefield','The Moraine','Timberline','Mirror Deep'],
 ['Cypress Landing','Lily Bend','The Drowned Shack','Gator Creek','Moss Falls','Old Causeway','Cypress Knees','Stump Alley','The Hollow'],
 ['Mesa Harbor','Copper Flats','The Needle','Miner’s Rest','Dry Falls','Red Arch','Rattler Pass','Old Quarry','Ember Hole'],
 ['Breakwater','Seal Bay','Cape Lantern','Whaler’s Hut','Gull Falls','The Freighter','Reef Pass','Rockery','West Bank'],
 ['Base Station','Sulfur Springs','The Monolith','Ash Cabin','Steamfall','Sunken Temple','The Fissure','Basalt Beach','The Caldera']
];
function layout(){
 islands=baseIsles.map((a,i)=>{
  if(!region||i<3)return a;
  return [a[0]+(rand()-.5)*120,a[1]+(rand()-.5)*110,a[2]*(.64+rand()*.5),a[3]*(.7+rand()*.4),a[4]]
 });
 const locs=[[0,0],[65,-97],[-43,-161],[-96,-103],[142,-224],[-1010,-1930],[87,-362],[-760,-1000],[330,-2700]];
 // A rock-walled cove. Its mouth opens south-west, toward the marina.
 falls={x:142,z:-224,a:atan2(.65,-.76),r:15,h:[36,47,14,40,28,31][region]};
 shared.uFalls.value.set(falls.x-cos(falls.a)*11,falls.z-sin(falls.a)*11,8,1);
 landmarks=locs.map(([x,z],i)=>({x,z,id:region*10+i,name:featureNames[region][i],radius:[24,38,39,38,54,85,58,55,93][i]}));
 settlePlaces();
 // A few islets more, none of them in the open middle, near the marina or on top of anything.
 for(let i=0,n=0;i<400&&n<(region===2?15:region===3?8:4);i++){
  const a=rand()*TAU,t=LAKE.r*(.68+.26*rand()),x=sin(a)*t/LAKE.side,z=LAKE.z-cos(a)*t,far=region===2||region===3,[w,d,e]=far?[26+rand()*50,60+rand()*90,20+rand()*45]:[25+rand()*36,18+rand()*29,11+rand()*12];
  if(hypot(x,z)<520||landmarks.some(l=>hypot(l.x-x,l.z-z)<130+max(w,d)))continue;islands.push([x,z,w,d,e]);n++
 }
}
function carveFalls(x,z,h){
 const F=falls,dx=x-F.x,dz=z-F.z,r=hypot(dx,dz);
 if(r>100)return h;
 const u=cos(F.a),v=sin(F.a),n=n2(x*.06+9,z*.06)-.5,rim=F.r+n*5;
 const mouth=1-smoothstep(abs(wrap(atan2(dz,dx)-F.a)),.5,.86);
 h=lerp(h,max(h,F.h*(.9+n*.5)*(1-smoothstep(r,34,86))),smoothstep(r,rim+1,rim+9)*(1-mouth));
 h=min(h,lerp(-5.5,F.h*1.7,smoothstep(r,rim+2,rim+11)*(1-mouth)+mouth*smoothstep(r,60,90)));
 const along=dx*u+dz*v,across=abs(dz*u-dx*v);
 if(along>0&&along<92){// Broken, ledged banks either side of the channel into the pool.
  const w=max(0,across-9+(fb(x*.05+3,z*.05,3)-.5)*15),k=min(1,w/12),run=w*.56+(fb(x*.11+31,z*.11,3)-.5)*11*k,ledge=floor(run/3.4)*3.4+3.4*smoothstep(run/3.4-floor(run/3.4),.15,.7);
  h=min(h,-4+lerp(run,ledge,.6*k)+smoothstep(along,74,92)*9)
 }
 return h
}
function elevation(x,z){
 const r=regionData[region][4],D=hypot(x,z),t=hypot(x*LAKE.side,z-LAKE.z),far=smoothstep(D,56,240),deep=1-smoothstep(t,LAKE.r*.3,LAKE.r*.82);
 let f=n2(x*.021+7,z*.021)-.5,g=n2(x*.092,z*.092)-.5,q=fb(x*.005+67,z*.005,4);
 // Bays and headlands, away from the marina. They reach farther in than out.
 let shore=t-LAKE.r-(fb(x*.00125+3.7,z*.00125+9.2,3)-.6)*760*smoothstep(D,420,1150)+(q-.5)*430*far+f*31+g*5;
 shore=lerp(z-14+abs(x)*.078,shore,far);
 if(region===4)shore-=smoothstep(-z,1500,2150)*900;
 let h=shore*(shore>0?.3+(q-.5)*.46:.55);
 h=lerp(h,(z-13)*.118+g*.17,1-smoothstep(D,23,66));
 if(z>14&&abs(x)<17)h=lerp(h,min(1.2,(z-13)*.135),1-smoothstep(max(abs(x),abs(z-22)),7,16));
 if(z>8&&abs(x)<3)h=min(h,.66+max(0,z-18)*.14);
 if(D<55&&z<9)h-=4.8*smoothstep(9-z,0,24)*(1-smoothstep(D,26,55));
 h=max(h,-14-48*q+f*6-80*deep);
 for(let i=0;i<islands.length;i++){
  const [cx,cz,a,b,e]=islands[i],dx=(x-cx)/a,dz=(z-cz)/b;
  if(abs(dx)>3.6||abs(dz)>3.6)continue;
  let side=(1-sqrt(dx*dx+dz*dz))*min(a,b)+f*min(a,45)*.56+g*3.9+(q-.5)*23;
  h=max(h,side>0?side*(e/min(a,b))*(.48+q*1.05)*(region===3?1.5:1):side*.6);
 }
 if(region===3&&h>1.5)h=1.5+pow(h-1.5,.6)*9+floor(h/9)*1.7;
 if(region===5&&h<0)h-=smoothstep(-h,3,32)*120;
 if(region===2&&h<0)h*=lerp(.29,.62,deep);
 if(h>0)h*=lerp(1,r,smoothstep(D,33,95));
 for(let i of [2,5,6,8]){
  let p=landmarks[i],d=(p.x-x)**2+(p.z-z)**2;
  if(d<6400)h=min(h,-8+(sqrt(d)-24)*.94)
 }
 // What the other landmarks stand on: a rock, a shoal, a level place on the shore, or water that is deep enough.
 for(const b of bases){
  const d2=(b.x-x)**2+(b.z-z)**2;if(d2>b.reach2)continue;const d=sqrt(d2);
  if(b.on==='rock')h=max(h,b.y+f*3+g*2.6-max(0,d-b.r)*(b.y>0?.95:.6));
  else if(b.on==='shoal'){h=max(h,b.y+g*.8-max(0,d-b.r)*.42);h=min(h,lerp(b.y+.6,40,smoothstep(d,b.r,b.r*2.2)))}
  else if(b.on==='shore')h=lerp(h,b.y+g*.25,1-smoothstep(d,b.r,b.r*1.8));
  else h=min(h,-b.r*.5+max(0,d-b.r)*.94)
 }
 if(region!==3)h=lerp(h,1.09,1-smoothstep(hypot(x+96,z+103),8,24));
 if(region===3)h=lerp(h,1.09,1-smoothstep(hypot(x+96,z+103),8,15));
 h=lerp(h,-3.5,1-smoothstep(hypot(x+79,z+103),7,15));
 h=carveFalls(x,z,h);
 if(abs(x)<15&&z<12&&z>-36)h=min(h,(z-13)*.199);
 return h;
}
function terrain(x,z){
 let u=clamp((x-gridX)/step,0,gridN-.001),v=clamp((z-gridZ)/step,0,gridN-.001);
 let idx=floor(u)+floor(v)*(gridN+1),fx=u%1,fz=v%1;
 let a=bankGrid[idx],b=bankGrid[idx+1],c=bankGrid[idx+gridN+1],d=bankGrid[idx+gridN+2];
 return fx+fz<1?a+(b-a)*fx+(c-a)*fz:d+(c-d)*(1-fx)+(b-d)*(1-fz)
}
// Triplanar noise and a bump normal from any height field, for stone and soil.
const reliefHead=`
float tri(vec3 p,vec3 w,float s){return texture(uNoise,p.zy*s).r*w.x+texture(uNoise,p.xz*s).r*w.y+texture(uNoise,p.xy*s).r*w.z;}
vec3 bump(vec3 n,vec3 vp,float h,float k){
 vec3 dx=dFdx(-vp),dy=dFdy(-vp),r1=cross(dy,n),r2=cross(n,dx);float det=dot(dx,r1);
 vec3 b=abs(det)*n-sign(det)*(dFdx(h)*r1+dFdy(h)*r2)*k;
 return dot(b,b)>1e-20?normalize(b):n;
}
uniform sampler2D uRelief;
// The same noise with its slope, per metre, in the world. xyz is the slope, w the height.
vec4 rel(vec2 p,float s){vec3 t=texture(uRelief,p*s).rgb;return vec4((t.gb-.50196)*(s*512./${STEEP.toFixed(2)}),0.,t.r);}
vec4 trig(vec3 p,vec3 w,float s){vec4 a=rel(p.zy,s),b=rel(p.xz,s),c=rel(p.xy,s);return vec4(vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(c.x,c.y,0.)*w.z,a.w*w.x+b.w*w.y+c.w*w.z);}
// A normal leaned over by the slope g of a height field that lies on the surface.
vec3 slant(vec3 n,vec3 g){g-=n*dot(g,n);return normalize(n-g*min(1.,1.7/(length(g)+1e-6)));}
`;
function stoneMaterial(color,{strata=0,moss=.62}={}){
 return decorate(std(color,.95),`
 mat3 turn=mat3(modelMatrix);
 #ifdef USE_INSTANCING
  turn=turn*mat3(instanceMatrix);
 #endif
 vWN=turn*objectNormal;`,`
 vec3 wn=normalize(vWN),tw=pow(abs(wn),vec3(3.));tw/=tw.x+tw.y+tw.z;
 vec4 sa=trig(vP,tw,.043),sb=trig(vP+7.3,tw,.17),sc=trig(vP,tw,.71);float ra=sa.w,rb=sb.w,rc=sc.w;
 float crack=smoothstep(.0,.055,abs(tri(vP*vec3(1.,.4,1.)+3.,tw,.061)-.5));
 float bed=texture(uNoise,vec2(vP.y*.052+ra*.05,.37+vP.y*.013)).r;
 diffuseColor.rgb*=(.24+.62*ra+.62*rb+.36*rc)*mix(.55,1.,crack)*mix(1.,.45+1.12*bed,${strata.toFixed(2)});
 float up=smoothstep(.5,.92,wn.y*.8+(ra-.5)*.9+(rb-.5)*.5);
 if(uRegion!=3.&&uRegion!=5.)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.056,.082,.018)*(.6+rc),up*${moss.toFixed(2)});
 if(uSeason==3.||uRegion==1.)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.87,.95),up*(uSeason==3.?.9:.42));
 diffuseColor.rgb*=mix(.42,1.,smoothstep(.05,.75,vP.y+ra*.3));`,'','varying vec3 vWN;'+reliefHead,
 {vhead:'varying vec3 vWN;',nrm:'normal=normalize((viewMatrix*vec4(slant(wn,sa.xyz*.5+sb.xyz*.2+sc.xyz*.055),0.)).xyz);'})
}
// Slopes too far away for single stones: rock in beds, snow where it can lie, forest below. n comes back with ridges and gullies as fine as the eye can still make
// out at that distance, so that every hill takes light and shade.
const glHills=`
// The red canyon: beds of sandstone, some pale, some nearly black, each a little higher or lower than the next.
vec4 beds(vec3 P,float A,float grit){
 float t=P.y+(A-.5)*14.+dot(P.xz,vec2(.02,.01)),b1=texture(uNoise,vec2(t*.0068,.21)).r,b2=texture(uNoise,vec2(t*.031,0.)).r,b3=texture(uNoise,vec2(t*.13,.11)).r;
 vec3 c=mix(vec3(.3,.085,.035),vec3(.72,.4,.2),sat(b1*1.5-.3));c=mix(c,vec3(.82,.62,.42),smoothstep(.58,.7,b2)*.6);c=mix(c,vec3(.2,.05,.025),smoothstep(.42,.3,b2)*.55);
 return vec4(c*(.62+.55*grit+.25*(b3-.5)),b2*.7+b3*.3);
}
// woods: whether the forest has to be painted on, because no trees stand there.
vec3 hillside(vec3 P,vec3 wn,float woods,out vec3 n){
 float h=P.y;vec2 p=P.xz;vec3 tw=pow(abs(wn),vec3(4.));tw/=tw.x+tw.y+tw.z;
 vec2 w=vec2(texture(uNoise,p*.00023+.3).a,texture(uNoise,p.yx*.00019+.7).a)-.5;vec3 q=(P+vec3(w.x*90.,(w.x+w.y)*30.,w.y*90.))*vec3(1.,.5,1.);// Drawn out downhill, the way water and ice cut.
 vec4 gA=trig(q,tw,.0041),gB=trig(q*vec3(.8,.9,-1.1)+31.,tw,.0147),gC=trig((P+7.)*vec3(1.,.7,1.),tw,.053);gA.y*=.5;gB.xyz*=vec3(.8,.45,-1.1);gC.y*=.7;
 float A=gA.w,B=gB.w,C=gC.w;
 bool dry=uRegion==3.,dead=uRegion==5.;float winter=uSeason==3.&&uRegion!=3.?1.:0.;
 float trees=uRegion==1.?105.:uRegion==2.?900.:uRegion==4.?250.:235.,line=uRegion==1.?150.:uRegion==4.?470.:dry||dead||uRegion==2.?4000.:375.;
 // Forest: rows of crowns, light on top and dark between.
 vec2 side=tw.xz/(tw.x+tw.z+.001);float crown=texture(uNoise,vec2(P.z,h*.62)*.00147).g*side.x+texture(uNoise,vec2(P.x,h*.62)*.00147).g*side.y,comb=texture(uNoise,vec2(P.z+P.x,h*.4)*.0051).g;
 float wood=dry||dead?0.:woods*smoothstep(trees+45.,trees-55.,h+(A-.5)*210.+(B-.5)*90.)*smoothstep(.5,.64,wn.y+(B-.5)*.34)*smoothstep(1.5,5.,h);
 vec4 lay=vec4(0.);vec3 big=gA.xyz*62.*(1.-.5*wood),small=(gB.xyz*11.+gC.xyz*3.2)*(1.-.35*wood)+gC.xyz*wood*3.;
 if(dry){lay=beds(P,A,C);big=gA.xyz*20.;small=gB.xyz*7.+gC.xyz*2.6;small.y+=(rel(vec2(P.y+(A-.5)*14.+dot(P.xz,vec2(.02,.01)),0.),.031).x)*3.4;}
 vec3 soft=slant(wn,big);n=slant(wn,big+small);
 float lie=n.y+(B-.5)*.16;
 // Rock, in beds that tilt a little.
 float bed=texture(uNoise,vec2((h+dot(p,vec2(.12,.05)))*.0052+(A-.5)*.12,.37)).r,crack=smoothstep(.0,.07,abs(B+C*.4-.68));
 vec3 rock=mix(vec3(.06,.066,.076),vec3(.27,.25,.225),sat(A*.75+bed*.75-.3))*(.5+.75*C+.2*B)*mix(.6,1.,crack);
 vec3 grass=mix(vec3(.052,.068,.026),vec3(.16,.145,.066),sat(B*1.2-.1+(A-.5)));
 if(dry){
  rock=lay.rgb*(.75+.4*B)*mix(.75,1.,crack);
  grass=vec3(.5,.27,.12)*(.6+.6*B);
 }
 if(dead){rock*=.42;grass=rock*1.15+vec3(.012,.009,.008);}
 vec3 c=mix(rock,grass,smoothstep(.7,.86,lie)*(dry?.7:1.)*(1.-smoothstep(line*.72,line,h)));
 vec3 green=mix(vec3(.012,.026,.014),vec3(.04,.064,.024),A);if(uRegion==2.)green=mix(vec3(.025,.04,.014),vec3(.075,.085,.03),A);if(uSeason==2.)green=mix(green,vec3(.2,.085,.02),smoothstep(.5,.75,B)*.7);
 c=mix(c,green*(.35+1.5*crown*crown+.5*comb),wood*.94);
 // Snow lies on what is flat enough, reaches lower in the hollows, and dusts the forest.
 float deep=smoothstep(line-70.,line+60.,h+(A-.5)*150.),snow=max(deep*smoothstep(.5,.62,lie+.16*smoothstep(line,line+330.,h)),smoothstep(line-190.,line-40.,h)*smoothstep(.5,.36,A)*smoothstep(.66,.76,lie)*.9);
 if(uRegion==1.)snow=max(snow,deep*smoothstep(.36,.5,lie));
 snow=max(snow,winter*smoothstep(1.,4.,h)*smoothstep(.55,.72,lie)*(1.-.55*wood*crown));
 n=normalize(mix(n,soft,snow*.62));
 return mix(c,vec3(.8,.86,.94)*(.86+.2*C),snow);
}`;
const groundShader=`
 vec2 p=vP.xz;
 float h=vP.y;
 vec2 uv=p+vec2(h*.44,h*.74);
 vec4 detail=texture(uNoise,uv*.08);
 float dirt=texture(uNoise,p*.0033).r;
 float ridges=texture(uNoise,uv*vec2(.007,.002)).r;
 float coarse=texture(uNoise,uv*.014).a;
 float fine=texture(uNoise,uv*.37).g;
 // Low-frequency warping hides the repeat of the noise tile on long slopes.
 vec3 wn=normalize(vWN),tw=pow(abs(wn),vec3(3.)),wp=vP+vec3(texture(uNoise,p*.0021).a,0.,texture(uNoise,p.yx*.0023+.4).a)*9.;tw/=tw.x+tw.y+tw.z;
 vec4 sa=trig(wp,tw,.043),sb=trig(wp+7.3,tw,.17),sc=trig(vP,tw,.61);float ra=sa.w,rb=sb.w,rc=sc.w,crack=smoothstep(.0,.05,abs(ra+rb*.35-.68));
 float fleck=.36+.43*detail.r+.24*coarse+.23*detail.g+.18*detail.b+.33*fine;
 float slope=wn.y;
 float frost=uSeason==3.?1.:0.;
 float crowns=texture(uCanopy,(p+vec2(${HALF}.,${-gridZ}.))/${HALF*2}.).r,far=smoothstep(26.,62.,distance(p,uEye.xz));
 float shade=crowns*.55;
 // Beyond the shadow map, march toward the sun through the baked canopy.
 if(far>0.&&h>0.){
  vec2 dir=uSun.xz/max(.24,uSun.y);
  for(int i=1;i<5;i++)shade+=textureLod(uCanopy,(p+dir*float(i)*2.7+vec2(${HALF}.,${-gridZ}.))/${HALF*2}.,1.).r*.34*far*(1.-uNight)*(1.-uStorm*.8);
 }
 float band=.5+.5*sin(h*.53+detail.r*.72+ridges*4.);
 vec3 rock=mix(vec3(.062,.072,.083),vec3(.31,.266,.206),ridges*.73+band*.13);
 vec3 loam=mix(vec3(.023,.056,.017),vec3(.188,.174,.06),dirt*.68+coarse*.28);
 // Green where the meadow grows.
 float lush=lushAt(p)*smoothstep(.5,1.6,h);if(uRegion!=5.)loam=mix(loam,(uRegion==3.?vec3(.3,.2,.08):mix(vec3(.02,.034,.01),vec3(.07,.09,.024),fine))*1.25,lush*.85);
 vec3 sand=mix(vec3(.205,.133,.076),vec3(.42,.358,.228),coarse);
 if(uRegion==3.){
  rock=beds(vP,ra,rc).rgb*1.25;
  loam=mix(vec3(.5,.27,.12),vec3(.62,.38,.2),coarse)*(.7+.5*rc);
 }
 if(uRegion==5.){rock*=.28;loam=rock*.44;sand*=.22;}
 float steep=smoothstep(.93,.72,slope+(rb-.5)*.16);
 rock*=mix(1.,(.2+.62*ra+.66*rb+.42*rc)*mix(.78,1.,crack)*1.16,steep);
 if(uRegion!=3.&&uRegion!=5.)rock=mix(rock,vec3(.05,.076,.02)*(.6+rb),steep*smoothstep(.5,.85,slope+(ra-.5)*.8)*.75);
 float gravel=clamp((.86-slope)*4.+.64*coarse-.35,0.,1.);
 vec3 ground=mix(sand,loam,smoothstep(.13,2.7,h+coarse*2.-dirt));
 ground=mix(ground,rock,max(gravel,smoothstep(65.,190.,h)));
 float snowLine=(uRegion==1.?76.:285.)+ridges*184.-coarse*88.-detail.r*21.;
 if(uRegion==3.||uRegion==2.||uRegion==5.)snowLine=2200.;
 ground=mix(ground,vec3(.86,.91,.98),max(frost*smoothstep(.6,2.,h),smoothstep(snowLine-30.,snowLine+10.,h)*smoothstep(.27,.72,slope+ridges*.24-.11)));
 ground=mix(ground,vec3(.052,.037,.021)*(.7+coarse),crowns*.62*step(uRegion,2.5));
 ground*=1.-.74*min(1.,shade);
 ground*=fleck*(.64+.63*dirt)*mix(.57,1.,smoothstep(.03,1.1,h));
 if(h<0.){
  // Light focused by the waves above: a net of bright lines, wide and slow with a finer one inside it, weaker the deeper the ground lies.
  float a=texture(uNoise,p*.098+uTime*.015).a,b=texture(uNoise,p*.127-uTime*.012).a,c=texture(uNoise,p.yx*.263+uTime*.017).a,e=texture(uNoise,p*.219-uTime*.013).a;
  ground+=vec3(.27,.37,.32)*(pow(1.-abs(a-b),15.)*.72+pow(1.-abs(c-e),13.)*.42)*exp(h*.11)*(1.-.8*uNight)*(1.-.7*uStorm);
  ground=mix(ground,vec3(.01,.077,.068),smoothstep(1.,22.,-h));
 }
 // Farther off single stones and tufts no longer count.
 vec3 bn=slant(wn,mix((trig(vP,tw,.08).xyz*.16+sc.xyz*.02)*(1.-.5*lush),sa.xyz*.55+sb.xyz*.26+sc.xyz*.09,steep)*.9*step(0.,h+.3));float remote=smoothstep(14.,60.,distance(vP,cameraPosition))*smoothstep(.5,3.,h);
 if(remote>0.){vec3 far_n;vec3 hill=hillside(vP,wn,0.,far_n);bn=normalize(mix(bn,far_n,remote));hill=mix(hill,vec3(.022,.034,.016),min(1.,crowns*1.5)*step(uRegion,2.5))*(1.-.6*min(1.,shade));ground=mix(ground,hill,remote);}
 diffuseColor.rgb=ground;
`;
function mountain(x,z){
 // Nothing in a range of mountains is round or straight, so everything is bent a little first.
 const wx=(fb(x*.0012+3,z*.0012+7,4)-.5)*560,wz=(fb(x*.0012+31,z*.0012+17,4)-.5)*560,q=fb((x+wx*.5)*.0015+4,(z+wz*.5)*.0015+8,5,.5);
 // Crests. Each finer set of them stands out only where the coarser one has a crest too: sharp edges above, smooth hollows below.
 let u=(x+wx)*.0017,v=(z+wz)*.0017,a=1,w=1,ridge=0;
 for(let i=0;i<6;i++){let r=1-abs(n2(u,v)*2-1);r*=r*w;ridge+=r*a;w=min(1,r*2.1+.22);a*=.55;const s=u*1.77-v*1.2;v=u*1.2+v*1.77;u=s+32}
 // The ranges stand round the lake at some distance from the water, highest behind it, with a gap in the north that the valley runs out through.
 const R=hypot(x,z-LAKE.z),out=LAKE.r-1023;
 let h=(q*.5+ridge*.4)*(340+smoothstep(R,1300+out,2220+out)*560);
 for(const [a,b,c,d] of peaks){const t=c-hypot(x+wx*.55-a,z+wz*.55-b)*d;if(t>0)h+=t*(.36+.27*ridge)}
 h*=smoothstep(R,1040+out,1680+out);
 if(region===4)h*=smoothstep(z,-3500,-2150);
 if(region===3){const t=h*.6/34,k=floor(t),f=t-k;h=(k+smoothstep(f,.08,.42)*.86+f*.14)*34+q*40}
 return (h*(.84-.46*exp(-((x+(z-LAKE.z)*.24)**2)/240000)*smoothstep(-z,1250,2350))-55)*regionData[region][4];
}
const peaks=[[-650,-1770,820,1.07],[110,-2400,820,1.21],[-1450,-1120,804,1.02],[1510,-2030,950,1.03],[935,-1260,534,1.01],[-1240,-2240,760,1.05]].map(([a,b,c,d])=>{const l=hypot(a,b+1000),k=(l+LAKE.r-1023)/l;return [a*k,LAKE.z+(b+1000)*k,c,d]});
// Every tile of the same size shares two lists of triangles: the full one, and a coarse one for far away. The rim of the coarse one keeps every point, so that no
// gap opens where the two meet.
const tileLists=new Map();
function tileIndex(n){
 if(tileLists.has(n))return tileLists.get(n);
 const at=(i,j)=>i+(n+1)*j,fine=[],coarse=[],k=8,m=n/k;
 for(let j=0;j<n;j++)for(let i=0;i<n;i++)fine.push(at(i,j),at(i,j+1),at(i+1,j),at(i,j+1),at(i+1,j+1),at(i+1,j));
 for(let j=0;j<m;j++)for(let i=0;i<m;i++){
  const x=i*k,z=j*k;if(i&&j&&i<m-1&&j<m-1){coarse.push(at(x,z),at(x,z+k),at(x+k,z),at(x,z+k),at(x+k,z+k),at(x+k,z));continue}
  // Round the middle of the cell, along whichever of its sides lie on the rim in small steps.
  const ring=[],side=(x0,z0,dx,dz,rim)=>{for(let s=0;s<k;s+=rim?1:k)ring.push(at(x0+dx*s,z0+dz*s))};side(x,z,0,1,!i);side(x,z+k,1,0,j===m-1);side(x+k,z+k,0,-1,i===m-1);side(x+k,z,-1,0,!j);
  const c=at(x+k/2,z+k/2);ring.forEach((v,q)=>coarse.push(c,v,ring[(q+1)%ring.length]))
 }
 const lists=[fine,coarse].map(a=>new T.BufferAttribute(new Uint16Array(a),1));tileLists.set(n,lists);return lists
}
function makeLand(){
 layout();
 const N=gridN+1;bankGrid=new Float32Array(N*N);
 for(let j=0;j<N;j++)for(let i=0;i<N;i++)bankGrid[i+j*N]=elevation(i*step+gridX,j*step+gridZ);
 const hills=decorate(std(0xffffff,.95),'vWN=objectNormal;','vec3 bn;diffuseColor.rgb=hillside(vP,normalize(vWN),1.,bn);','','varying vec3 vWN;'+reliefHead+glHills,{vhead:'varying vec3 vWN;',nrm:'normal=normalize((viewMatrix*vec4(bn,0.)).xyz);'});
 land=decorate(std(0xffffff,.93),'vWN=objectNormal;',groundShader,'','varying vec3 vWN;'+reliefHead+glHills+glLush,{vhead:'varying vec3 vWN;',nrm:'normal=normalize((viewMatrix*vec4(bn,0.)).xyz);'});
 terrainChunks=[];
 // The slope at every point comes from its neighbours, those of the next tile included, so that no seam shows between two of them.
 function tile(x,z,len,n,at,far){
  const s=len/n,P=new Float32Array((n+1)**2*3),Q=new Float32Array((n+1)**2*3),w=n+3,H=new Float32Array(w*w);let lo=1e9,hi=-1e9;
  for(let j=0;j<w;j++)for(let i=0;i<w;i++)H[i+j*w]=at(x-len/2+(i-1)*s,z-len/2+(j-1)*s);
  for(let j=0,k=0;j<=n;j++)for(let i=0;i<=n;i++,k+=3){
   const c=i+1+(j+1)*w,y=H[c],nx=H[c-1]-H[c+1],nz=H[c-w]-H[c+w],l=1/hypot(nx,2*s,nz);P[k]=i*s-len/2;P[k+1]=y;P[k+2]=j*s-len/2;Q[k]=nx*l;Q[k+1]=2*s*l;Q[k+2]=nz*l;if(y<lo)lo=y;if(y>hi)hi=y
  }
  const position=new T.BufferAttribute(P,3),normal=new T.BufferAttribute(Q,3),ball=new T.Sphere(vec(0,(lo+hi)/2,0),hypot(len*.7072,(hi-lo)/2)),[g,coarse]=tileIndex(n).map(list=>{const g=new T.BufferGeometry();g.setAttribute('position',position);g.setAttribute('normal',normal);g.setIndex(list);g.boundingSphere=ball;return g});
  const obj=mesh(world,g,far?hills:land,x,0,z,false);terrainChunks.push({obj,x,z,far,fine:g,coarse,deep:hi<-24})
 }
 const tiles=gridN/64;for(let j=0;j<tiles;j++)for(let i=0;i<tiles;i++)tile(gridX+i*256+128,gridZ+j*256+128,256,64,terrain,false);
 for(let j=-6;j<6;j++)for(let i=-6;i<6;i++){
  const x=i*800+400,z=j*800+400+LAKE.z;
  if(hypot(x,z-LAKE.z)<LAKE.r-620)continue;
  tile(x,z,800,64,mountain,true)
 }
}
