// Salvage, clue trail, level rewards, side scan, toasts in menus, loading card, gamepad.
const {start}=require('./harness.cjs');(async()=>{const {p,read,click,delay,shot,key,check,wait,done}=await start(1600,900);
await check(`!document.getElementById('loading').classList.contains('show')`,'loading card lifts after startup');
await click('new');await delay(150);await click('play:Career');await delay(200);await delay(500);
await check(`mode==='playing'&&game.mode==='Career'`,'career starts');
// Toast behaviour with panels
await read(`notify('Test message for a panel',4);true`);await delay(120);await key('Escape',350);await check(`panel==='pause'&&document.getElementById('toast').textContent===''`,'toast cleared when pausing');
await shot('pause');await key('Escape',400);
// Side scan
await key('KeyN',300);await check(`sonarMode===0`,'side scan locked without upgrade');
await read(`if(!game.mods.includes(2))game.mods.push(2);true`);await key('KeyN',200);await check(`sonarMode===1`,'side scan on');
await read(`(()=>{const o=ruins.find(o=>o.name==='Vehicle')||ruins[0];boat.pos.set(o.x+7,0,o.z+26);boat.yaw=0;look=0;return 1})()`);
for(let i=0;i<34;i++){await read(`boat.pos.z-=1.25;true`);await delay(90)}await shot('sidescan');
// Levels
await read(`game.xp=2600;true`);await delay(700);await check(`game.rank===level()&&game.owned.reel.includes(1)&&game.owned.rod.includes(2)`,'level rewards granted');console.log(await read(`JSON.stringify([level(),game.rank,game.money])`));
// Landing ring
await read(`boat.v.set(0,0,0);tool===1||equip(1);look=0;pitch=-.05;camSnap=true;true`);await delay(500);await p.mouse.move(800,450);await p.mouse.down();await delay(900);await check(`castRing.visible`,'landing ring while charging');await shot('ring');
const aim=JSON.parse(await read(`JSON.stringify([castRing.position.x,castRing.position.z])`));await p.mouse.up();await wait(`angling.inWater()`,9000).catch(()=>{});
const at=JSON.parse(await read(`JSON.stringify([fishery.pos.x,fishery.pos.z,fishery.state])`));console.log('aim error m',Math.hypot(aim[0]-at[0],aim[1]-at[1]).toFixed(2),at[2]);
// Save round trip keeps the new fields; travel shows the loading card
await key('KeyR',300);await read(`save();true`);await check(`(()=>{const s=readSlot(1);return s&&s.finds.length===game.finds.length&&s.clues.length===game.clues.length&&s.rank===game.rank&&s.rank>10})()`,'new progress saved and valid');
await read(`passage('Glacier Peak Lake',()=>travel(1));true`);await delay(30);await check(`document.getElementById('loading').classList.contains('show')`,'loading card on travel');await wait(`region===1&&!document.getElementById('loading').classList.contains('show')`,15000);await delay(800);await check(`salvage.length>=5`,'salvage in Glacier');await shot('gl');
await done()})().catch(e=>{console.error(e);process.exit(1)})
