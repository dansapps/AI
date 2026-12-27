const {start}=require('./harness.cjs'); (async()=>{
let {p,read,shot,wait,click,done,delay,key}=await start(1280,720);
await click('free');
for(let i of [0,1,2,3,4,5,0]){
 let start=Date.now();
 if(i!==await read('region'))await read('travel('+i+');true');
 await delay(650);
 console.log(i,Date.now()-start,await read('[landmarks.map(l=>terrain(l.x,l.z).toFixed(0)),terrain(0,16),terrain(0,19),terrain(-96,-103),terrain(160,-230),renderer.info.memory,stats.fps,tracks.map(([t,a])=>a.map(([x,z])=>Math.round(terrain(x,z))))]'));
 await shot('region'+i);
}
await done()
})().catch(e=>{console.error(e);process.exit(1)})
