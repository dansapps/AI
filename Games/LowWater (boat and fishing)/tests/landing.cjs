// Getting fish out of the water, through real mouse, keyboard and pad input. argv: timing, big, tackle or hulls
const {start}=require('./harness.cjs');(async()=>{const g=await start(1000,560),{p,read,delay,shot,check,wait,key,land,done}=g,part=process.argv[2]||'timing';
await read(`action('free');true`);await delay(400);await p.mouse.move(500,280);
await read(`prefs.rate=0;game.autoWeather=false;setWeather(0,true);game.hour=12;game.count=3;game.owned.craft=craft.map((_,i)=>i);window.afloat=()=>{board();boat.pos.set(24,0,-60);boat.old.copy(boat.pos);boat.v.set(0,0,0);boat.anchor=true;look=0;pitch=-.05;tool=1};afloat();true`);
// The player reaches the boat on the next step, so wait for that before measuring from them.
const aboard=()=>wait(`dist(player.pos,boat.pos)<8`,5000);await aboard();
// A beaten fish on the line, a little way out.
const hook=async(id,cm,[rod,reel]=[5,3])=>{await read(`(()=>{panel&&resume();Object.assign(game,{rod:${rod},reel:${reel},line:4});const f=lab.fish(${id},${cm}),q=player.pos.clone().addScaledVector(forward(look),reachOf(f)*.8);q.y=-.3;lab.hook(f,q);lab.beat();angling.press('reel',true);return 1})()`);await wait('angling.canLand()&&dist(fishery.pos,player.pos)<8',9000);await read(`angling.press('reel',false);true`)};
// Lets go at a chosen part of the gauge.
const letGo=async when=>{await wait('angling.canLand()',9000);await p.keyboard.down('KeyF');await wait(when,8000);await p.keyboard.up('KeyF');await delay(60)};
const total=()=>read('game.count');
if(part==='timing'){
 await hook(16,62);const n=await total();
 await key('KeyR',150);await check(`act()==='fighting'`,'a hooked fish cannot be thrown away by accident');
 await p.keyboard.press('KeyF');await delay(80);await check(`act()==='fighting'&&game.count===${n}`,'a tap does not land it');
 await letGo(`fishery.stage?.meter>.3`);await check(`fishery.stage.way==='flop'&&fishery.stage.weak`,'letting go early flops');await wait(`act()==='fighting'`,5000);await check(`/Too soft/.test(document.getElementById('toast').textContent)&&fishery.fish_stamina>.2`,'too soft, and the fish gets a second wind');
 await read(`lab.beat();true`);await letGo(`fishery.stage?.meter>fishery.stage?.gold[1]+.005`);await check(`fishery.stage.way==='flop'&&!fishery.stage.weak`,'letting go late flops');await wait(`act()==='fighting'`,5000);
 await read(`lab.beat();true`);await wait('angling.canLand()',9000);await p.keyboard.down('KeyF');await delay(500);await check(`!document.getElementById('heave').hidden`,'gauge shows while braced');await key('Escape',300);await p.keyboard.up('KeyF');await check(`panel==='pause'&&act()==='fighting'`,'pausing drops the brace without penalty');await key('Escape',300);await check(`!panel&&act()==='fighting'`,'back in the fight');
 await land('right');await check(`panel==='catch'&&game.count===${n+1}`,'swung aboard with the right button');await delay(900);await check(`tempo>.97`,'time runs normally again');
 // Nobody lets go: the rod is thrown back rather than waiting for ever.
 await hook(16,62);await p.keyboard.down('KeyF');await wait(`act()==='lift'`,14000);await check(`fishery.stage?.way==='flop'`,'holding too long flops');await p.keyboard.up('KeyF');await wait(`act()==='fighting'`,5000);
}else if(part==='big'){
 // The fish has to clear the water, with water flying.
 const height=async()=>{const r=JSON.parse(await p.evaluate(()=>new Promise(ok=>{let top=-9,slow=1;const f=()=>{top=Math.max(top,read(`act()==='lift'?fishery.pos.y:-9`));slow=Math.min(slow,read('tempo'));read('panel')||read('act()')==='fighting'?ok(JSON.stringify([top,slow])):requestAnimationFrame(f)};f()})));return r};
 await hook(43,290);const m=await total();await letGo(`fishery.stage?.meter>.74`);let r=await height();console.log('first heave of a marlin lifts its head to',r[0].toFixed(1),'m');await check(`act()==='fighting'&&fishery.lifts===1&&game.count===${m}`,'a big fish needs more than one heave');
 await wait('angling.canLand()',9000);await letGo(`fishery.stage?.meter>.74`);await check(`fishery.stage?.way==='breach'`,'second heave sends it into the air');r=await height();console.log('it leaps to',r[0].toFixed(1),'m, slowest time',r[1].toFixed(2));await check(`${r[0]}>2.2&&${r[1]}<.5`,'clear of the water in slow motion');
 await check(`panel==='catch'&&newCatch.id===43&&game.count===${m+1}`,'marlin landed');await delay(600);await shot('l_marlin');
 // Gamepad: A braces and heaves while a fish is on.
 await hook(0,38);await p.evaluate(()=>{window.gp={axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0})),connected:true,mapping:'standard',vibrationActuator:{playEffect:async()=>{window.buzz=(window.buzz||0)+1}}};navigator.getGamepads=()=>[window.gp]});
 const pad=v=>p.evaluate(v=>{window.gp.buttons[0]={pressed:v,value:+v}},v);await pad(true);await wait(`act()==='brace'&&fishery.stage?.meter>.72`,8000);await pad(false);await delay(120);await check(`act()==='lift'&&fishery.stage?.way==='swing'`,'heave from the gamepad');await wait(`panel==='catch'`,9000);await p.evaluate(()=>{navigator.getGamepads=()=>[]});
}else if(part==='tackle'){
 // Every rod with every reel builds, bends and lands a fish.
 let made=0;const n=await read('rods.length');for(let rod=0;rod<n;rod++)for(let reel=0;reel<4;reel++){await read(`Object.assign(game,{rod:${rod},reel:${reel}});tool=1;true`);await delay(90);made+=await read(`rodKit.tip.toArray().every(Number.isFinite)&&rodKit.tip.distanceTo(player.pos)>1.4&&rodKit.tip.distanceTo(player.pos)<6`)?1:0}
 await check(`${made}===${n*4}`,n*4+' rod and reel pairings build with a sound tip');
 for(const [rod,reel,id,cm] of [[0,1,8,24],[2,0,16,48],[3,1,5,95],[4,2,43,230]]){await hook(id,cm,[rod,reel]);await land();await check(`panel==='catch'&&newCatch.id===${id}`,await read(`rods[${rod}].name+' lands '+species[${id}].name`))}
}else{
 // From every hull, the fish comes up in open water and not through the boat.
 for(let b=0;b<await read('craft.length');b++){await read(`panel&&resume();game.craft=${b};returnMarina();afloat();true`);await aboard();await delay(150);await hook(16,62);await p.keyboard.down('KeyF');await wait(`fishery.stage?.meter>.74`,8000);const clear=await read(`!overBoat(fishery.pos,0)&&depthAt(fishery.pos)>.4`);await p.keyboard.up('KeyF');await wait(`panel==='catch'||act()==='fighting'`,9000);await check(`${clear}&&panel==='catch'`,await read(`'landed clear of the '+craft[${b}][0]`))}
 await read(`panel&&resume();clearLine();player.state='foot';player.pos.set(0,0,2);player.pos.y=floorAt(player.pos);player.old.copy(player.pos);look=0;tool=1;true`);await delay(300);await hook(16,48);await p.keyboard.down('KeyF');await wait(`fishery.stage?.meter>.74`,8000);const off=await read(`!lodges.some(l=>l.dock&&within(fishery.pos,l,.3))`);await p.keyboard.up('KeyF');await wait(`panel==='catch'||act()==='fighting'`,9000);await check(`${off}&&panel==='catch'`,'landed beside the dock, not through it');
}
await done()})().catch(e=>{console.error(e);process.exit(1)})
