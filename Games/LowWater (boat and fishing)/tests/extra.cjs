const {start}=require('./harness.cjs'),assert=require('node:assert/strict');
(async()=>{
let {b,p,read,info,key,hold,shot,wait,click,done,delay,errors}=await start(1440,810);
async function check(test,name){let ok=await read(test);console.log(name,ok);if(!ok){await info();await shot('fault');throw Error(test)}}
await click('new');await click('play:Career');await delay(620);
await p.mouse.move(824,453);await p.mouse.move(910,451);await delay(130);
console.log('look',await read('[look,pitch]'));
await check('look!==.25','pointer look');
await read('look=0');await hold('s',4100);await info();
await check('player.pos.z>16.1','dock to shore');
await hold('s',950);await check('inLodge()','lodge');await read('look=3.14;pitch=-.18');await shot('lodge');await key('e');await check("panel==='lodge'",'lodge menu');await click('map');await shot('map');
await click('return');await key('i');await click('store:sets');await click('addSet');await check('game.loadouts.length===1','inventory');
await click('store:lure');await click('buy:lure:3');await check('game.lure===3&&game.money===86','purchase');await click('back');
await key('p');await p.mouse.click(500,310);await delay(420);await key('p');await check('game.photos.length===1','photo');
await key('e');await key('t');await check("player.state==='foot'",'step ashore');await key('e');await key('e');await key('x');
await hold('s',1230);await check('boat.speed<-1','reverse');
await hold('w',1850);await p.keyboard.down('w');await hold('d',710);await p.keyboard.up('w');await check('Math.abs(boat.yaw)>.05','steering');await key('f',2500);await shot('sonar');
await key('e',2400);await check('onDeck()','safe exit');
await key('e');await key('g');await key('Escape',550);await info();await click('save');let expected=await read('[game.xp,game.money,game.lure,game.photos.length,game.craft,game.location.b]');
await p.reload();await p.waitForFunction(()=>window.read&&window.read('mode')==='title',null,{timeout:60000});await delay(600);await click('continue');await delay(320);
let loaded=await read('[game.xp,game.money,game.lure,game.photos.length,game.craft,game.location.b]');console.log('save reload',expected,loaded);assert.deepEqual(expected,loaded);
await key('Escape',350);await click('home');await click('free');await key('i');await click('store:craft');await click('buy:craft:4');await click('back');await key('e');await key('e');await key('x');await key('c');
await hold('w',4500);await info();await shot('fast');await key('g',1800);await key('e');await key('m');await click('return');
for(let [name,h,w,yaw]of [['sunset',17.09,0,3.45],['night',23,0,.13],['storm',13,5,.16]]){
 await read('game.hour='+h+';setWeather('+w+',true);look='+yaw+';pitch=-.08');await delay(470);await shot(name)}
await read('game.hour=6.42;look=.2;setWeather(1,true)');await key('Escape',300);await click('settings');await p.locator('[data-setting=preset]').selectOption('0');
await delay(650);await check("water.raw.width===Math.floor(1440*.74)&&!sun.castShadow",'presets');await click('back');await click('controls');
await click('bind:KeyE');await key('y');await click('back');await click('resume');await key('y');await check('onDeck()','custom bindings');
console.log('final errors',errors.length);await done();
})().catch(e=>{console.error(e);process.exit(1)})
