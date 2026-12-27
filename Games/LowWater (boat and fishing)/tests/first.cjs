// A complete first catch through real mouse and keyboard input.
const {start}=require('./harness.cjs');(async()=>{const s=await start(1600,900),{p,read,delay,key,hold,shot,wait,click,check,land,done}=s;
await shot('01-title');await click('new');await click('play:Career');await delay(900);await shot('02-dock');
await key('e');await key('e',600);await check("player.state==='drive'",'boarded and at the helm');await shot('03-cockpit');
await key('x');await hold('w',3200);await key('c',500);await shot('04-chase');await check('boat.speed>2','boat under way');
await key('g',1400);await key('e',500);await hold('w',1040);await key('1',500);await check("tool===1&&player.state==='deck'",'rod in hand on deck');await shot('05-rod');
await p.mouse.move(800,450);await p.mouse.down();await delay(530);await shot('06-charge');await p.mouse.up();await delay(420);await shot('07-flight');
await wait("angling.inWater()");await p.mouse.down();await delay(500);await shot('08-soak');await key('v');await delay(1500);await shot('09-underwater');
// Reel, wait for the pull, and strike. A newcomer who strikes at once still has time.
await wait("fishery.bite?.stage==='commit'",60000);await shot('10-bite');await p.mouse.up();await p.mouse.down({button:'right'});await delay(420);await p.mouse.up({button:'right'});await wait('hooked()',2000).catch(()=>{});await check("fishery.state==='fighting'",'hook set');
await key('v',200);await p.mouse.down();await delay(900);await read("angling.begin('breach');true");await p.mouse.up();await wait('fishery.jump>.42&&fishery.jump<.62',6000);await shot('11-jump');await wait('fishery.jump===0');await check("fishery.breaches===1&&fishery.state==='fighting'",'letting go through the jump keeps it on');await p.mouse.down();await delay(500);await shot('12-fight');
await wait('angling.canLand()',90000);await p.mouse.up();await shot('13-beside-boat');await land('right');await delay(400);await check("panel==='catch'&&game.count===1",'fish landed');await shot('14-catch');
await p.mouse.move(1100,450);await p.mouse.down();await p.mouse.move(1300,450,{steps:8});await p.mouse.up();await delay(400);await shot('15-catch-turned');
await click('keep');await delay(500);await check("!panel&&idle()&&game.tank.length===1",'fish kept and rod ready');await key('Escape',400);await shot('16-pause');await done()
})().catch(e=>{console.error(e);process.exit(1)})
