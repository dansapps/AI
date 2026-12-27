// Salvage, clue trail, level rewards, side scan, toasts in menus, loading card, gamepad.
const {start}=require('./harness.cjs');(async()=>{const {p,read,click,delay,shot,key,check,wait,done}=await start(1600,900);
await check(`!document.getElementById('loading').classList.contains('show')`,'loading card lifts after startup');
await click('new');await delay(150);await click('play:Career');await delay(200);await delay(500);
await check(`mode==='playing'&&game.mode==='Career'`,'career starts');
await check(`salvage.length>=6`,'salvage scattered');console.log(await read(`JSON.stringify(salvage.map(s=>[s.id,s.kind,Math.round(s.x),Math.round(s.z),+depthAt({x:s.x,z:s.z}).toFixed(1)]))`));
// Views of each kind from the boat
await read(`board();true`);
for(const k of [0,1,2]){await read(`(()=>{const s=salvage.find(s=>s.kind===${k});if(!s)return 0;boat.pos.set(s.x+5.5,0,s.z+5);boat.v.set(0,0,0);boat.yaw=-.8;player.pos.copy(boat.pos);look=Math.atan2(s.x-boat.pos.x,-(s.z-boat.pos.z));pitch=-.22;camSnap=true;toastTimer=0;return 1})()`);await delay(1100);
 await read(`(()=>{const s=salvage.find(s=>s.kind===${k});look=Math.atan2(s.x-camera.position.x,-(s.z-camera.position.z));pitch=Math.atan2(s.p.position.y-camera.position.y,Math.hypot(s.x-camera.position.x,s.z-camera.position.z));return 1})()`);await delay(250);await shot('sal'+k)}
const before=await read(`JSON.stringify([game.money,game.xp,game.finds.length,salvage.length])`);
await read(`(()=>{const s=salvage.find(s=>s.kind===0);boat.pos.set(s.x+1,0,s.z);boat.v.set(0,0,0);return 1})()`);await wait(`game.finds.length>0`,6000).catch(()=>{});
console.log(before,await read(`JSON.stringify([game.money,game.xp,game.finds.length,salvage.length])`));await check(`game.finds.length===1&&game.money>150`,'crate recovered by coming alongside');await shot('sal_got');
// Clue trail on foot
await read(`newsQueue.length=0;toastTimer=0;player.state='foot';player.pos.set(-88.1,1.4,-102.4);player.pos.y=floorAt(player.pos);player.old.copy(player.pos);look=0;pitch=-.75;camSnap=true;true`);await delay(900);await shot('clue_rod');
console.log('floor',await read(`[floorAt({x:-88.6,z:-103.2}),floorAt({x:-98.1,z:-102.6}),player.pos.y].join()`));
await key('KeyE',500);await check(`panel==='note'&&game.clues.includes(0)`,'rod examined with E');await shot('clue_note0');await key('Escape',400);
await read(`player.pos.set(-98.1,3,-101);player.pos.y=floorAt(player.pos);player.old.copy(player.pos);look=0;pitch=-.35;camSnap=true;true`);await delay(700);await shot('clue_photo');
await key('KeyE',600);await check(`panel==='note'&&game.clues.includes(1)`,'photograph examined');await shot('clue_note1');await key('Escape',400);
await key('KeyJ',700);await check(`panel==='journal'&&game.clues.includes(2)`,'journal page learned');await shot('clue_journal');await key('Escape',400);
await read(`board();boat.pos.set(landmarks[2].x+14,0,landmarks[2].z+8);boat.v.set(0,0,0);game.hour=12;true`);await delay(900);await check(`game.clues.includes(4)`,'stopped clock seen');
await key('KeyF',900);await check(`game.clues.includes(3)`,'sonar recording');
await read(`game.hour=6.28;true`);await wait(`game.clues.includes(5)`,9000).catch(()=>{});await check(`game.clues.includes(5)&&game.owned.lure.includes(17)`,'wake seen at 6:17, spoon awarded');await shot('clue_wake');
await done()})().catch(e=>{console.error(e);process.exit(1)})
