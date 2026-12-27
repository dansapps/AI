// How the boats handle, on open deep water at simulated speed: top speed, turning, lean, letting go of the wheel, rough water and the wake.
const {start}=require('./harness.cjs');(async()=>{const {read,check,delay,done}=await start(640,360);await read(`action('free');true`);await delay(300);
await read(`depthAt=()=>30;terrain=()=>-30;collision=()=>null;hullTouches=()=>{touches.length=0;return touches};true`).catch(e=>console.log(e.message));
await read(`window.sail=(id,wx=0)=>{keys.clear();setWeather(wx,true);prefs.rate=0;game.fuel=100;game.mods=[];launch(id);board();drive();boat.motor=id!==1;boat.anchor=false;boat.pos.set(0,0,-900);boat.old.copy(boat.pos);boat.yaw=0};window.runFor=s=>{for(let t=0;t<s;t+=STEP){simTime+=STEP;physics(boat,STEP)}};true`);
const rows=[];
for(let id=0,n=await read('craft.length');id<n;id++){
 const r=JSON.parse(await read(`(()=>{const o={name:craft[${id}][0],claim:craft[${id}][2]};sail(${id});keys.add('KeyW');let t=0;while(t<40&&boat.speed<boat.max*.8){runFor(.05);t+=.05}o.to80=t;runFor(25);o.top=boat.speed*2.237;o.trim=boat.pitch;
  // Hard over at full speed, each way.
  for(const [k,n]of [['KeyD','right'],['KeyA','left']]){sail(${id});keys.add('KeyW');runFor(25);const y0=boat.yaw;keys.add(k);runFor(3);const y=boat.yaw;runFor(1);o[n]={turned:y-y0,rate:boat.yaw-y,lean:boat.roll,radius:abs(boat.v.length()/(boat.yaw-y)),kept:boat.speed/boat.max};keys.delete(k);runFor(1);o[n].settled=abs(boat.a/(boat.yaw-y))}
  // Slow speed, and from a standstill.
  sail(${id});keys.add('KeyW');keys.add('KeyD');runFor(2);o.away=boat.yaw;
  // Backing up swings the stern toward the wheel.
  sail(${id});keys.add('KeyS');keys.add('KeyD');runFor(5);o.astern=boat.yaw;
  // Full throttle through a storm.
  sail(${id},3);keys.add('KeyW');let roll=0,high=0,low=9;for(let i=0;i<300;i++){runFor(.1);if(i===150)keys.add('KeyA');roll=max(roll,abs(boat.roll));high=max(high,boat.pos.y-wave(boat.pos.x,boat.pos.z));low=min(low,boat.pos.y-wave(boat.pos.x,boat.pos.z));if(i===149)o.straight=boat.speed/boat.max}o.storm=[roll,low,high,boat.speed/boat.max];keys.clear();setWeather(0,true);return JSON.stringify(o)})()`));
 rows.push(r);const n=r.name,R=r.right,L=r.left;
 console.log(`${n}: ${r.top.toFixed(1)} of ${r.claim} mph, 80% in ${r.to80.toFixed(1)} s, trim ${r.trim.toFixed(3)} | full speed turn ${(R.rate*57.3).toFixed(0)}°/s, radius ${R.radius.toFixed(0)} m, lean ${(R.lean*57.3).toFixed(1)}°, keeps ${(R.kept*100).toFixed(0)}% | first 2 s ${(r.away*57.3).toFixed(0)}° | storm: straight ${(r.straight*100).toFixed(0)}%, turning ${(r.storm[3]*100).toFixed(0)}%, roll ${(r.storm[0]*57.3).toFixed(0)}° height ${r.storm[1].toFixed(2)}..${r.storm[2].toFixed(2)}`);
 await check(`${Math.abs(r.top/r.claim-1)}<${id===1?.1:.04}`,n+' reaches its stated speed');
 await check(`${Math.abs(R.turned+L.turned)}<.09&&${Math.abs(R.lean+L.lean)}<.05`,n+' turns and leans the same both ways');
 await check(`${R.rate}>.2&&${R.settled}<.3`,n+' answers the wheel and straightens when it is let go');
 await check(id===3||id===1?`abs(${R.lean})<.1`:`${R.lean}<-.05`,n+(id===3||id===1?' stays level in a turn':' leans into the turn'));
 await check(`${r.away}>.35&&${r.astern}<-.1`,n+' swings at low speed and steers backwards in reverse');
 await check(`${r.storm[0]}<.42&&${r.storm[1]}>-.9&&${r.storm[2]}<3&&${r.straight}>.75&&${r.storm[3]}>${id===6?.3:.45}`,n+' holds together in a storm at full throttle');
}
// The wake is on the water behind the boat, on both sides, and fades after it stops.
await read(`sail(0);boat.v.set(0,0,-22);keys.add('KeyW');view=1;camSnap=true;window.painted=fishCache.size;true`);await delay(3000);
await check(`fishCache.size===window.painted`,'no fish are painted while the boat is moving fast');
await read(`window.track=(x,z)=>{const p=boat.point(x,z),c=water.centre.value,n=1024,u=q=>(q/(abs(q)+46)*.5+.5)*n,b=new Uint16Array(4);renderer.readRenderTargetPixels(water.track,floor(u(p.x-c.x)),floor(u(p.z-c.y)),1,1,b);return [...b].map(T.DataUtils.fromHalfFloat)};window.widest=s=>{let m=0;for(let x=.4;x<16;x+=.1)m=max(m,track(s*x,16)[0]);return m};true`);
console.log(await read(`JSON.stringify([track(0,6),widest(-1),widest(1),track(24,12),wash.length])`));
await check(`track(0,6)[0]>.3&&track(0,6)[1]>.3`,'white water behind the motor');
await check(`widest(-1)>.3&&widest(1)>.3`,'bow waves on both sides');await check(`track(24,12)[0]<.02`,'clear water beyond the wake');
await read(`keys.clear();keys.add('Space');true`);await delay(1500);await read(`boat.v.setScalar(0);boat.anchor=true;for(const r of wash)r.t-=12;true`);await delay(300);await check(`wash.length<2&&!water.ribbon.visible`,'the wake dies away');
await done()})().catch(e=>{console.error(e);process.exit(1)})
