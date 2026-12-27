// Dock, travel, dock again, disembark, reboard; grounding; every hull drives, walks and docks.
const {start}=require('./harness.cjs');(async()=>{const g=await start(1280,720),{p,read,click,delay,shot,key,hold,check,wait,done}=g;
await click('free');await delay(500);await read(`prefs.rate=0;true`);await p.mouse.move(640,360);
await key('KeyE',400);await check(`player.state==='deck'`,'boarded from the dock');await key('KeyE',300);await check(`player.state==='drive'`,'took the helm');await key('KeyX',300);
const steer=async(tx,tz,ms,stop=9)=>{const t=Date.now();let down={};const set=async(k,v)=>{if(v!==!!down[k]){down[k]=v;await p.keyboard[v?'down':'up'](k)}};
 while(Date.now()-t<ms){const [d,e,s]=JSON.parse(await read(`(()=>{const q={x:${tx},z:${tz}};return JSON.stringify([dist(boat.pos,q),wrap(angle(boat.pos,q)-boat.yaw),boat.speed])})()`));if(d<stop)break;await set('KeyW',Math.abs(e)<1.1&&s<Math.min(11,1.2+d*.22));await set('Space',s>Math.min(13,2+d*.3));await set('KeyD',e>.07);await set('KeyA',e<-.07);await delay(45)}for(const k in down)if(down[k])await p.keyboard.up(k)};
await steer(14,-22,9000,5);await steer(16,-62,12000);const far=await read(`dist(boat.pos,{x:0,z:0})`);console.log('out to',far.toFixed(0),'m');await check(`dist(boat.pos,{x:0,z:0})>42`,'travelled away');
await steer(12,-20,14000,5);await steer(4,-5,12000,1.6);await hold('Space',1200);await key('KeyG',200);await wait(`abs(boat.speed)<1`,6000);await key('KeyE',500);console.log(await read(`JSON.stringify([boat.pos.x.toFixed(1),boat.pos.z.toFixed(1),player.state,!!shoreStep()])`));await shot('t_dock');
await check(`player.state==='deck'`,'stood up beside the dock');await key('KeyT',500);await check(`player.state==='foot'&&floorAt(player.pos)>0`,'stepped onto the dock');await delay(300);await key('KeyE',500);await check(`player.state==='deck'`,'reboarded');
await done()})().catch(e=>{console.error(e);process.exit(1)})
