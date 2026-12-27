// Every hull is even from side to side, drives, stops and can be walked round. Then grounding.
// argv: hull numbers, such as 0,1,2. All of them without one.
const {start}=require('./harness.cjs');const ids=(process.argv[2]||'0,1,2,3,4,5,6,7,8').split(',').map(Number);(async()=>{const g=await start(1280,720),{p,read,click,delay,shot,key,hold,check,wait,done}=g;
await click('free');await delay(500);await read(`prefs.rate=0;true`);await p.mouse.move(640,360);
await read('board();true');// Passenger stays on the deck while the boat rocks and turns
await read(`boat.anchor=false;boat.motor=true;boat.v.copy(forward(boat.yaw)).multiplyScalar(-4);boat.a=.6;true`);let worst=0;for(let i=0;i<20;i++){const l=JSON.parse(await read(`(()=>{const l=boat.local(player.pos);return JSON.stringify([abs(l.x)/(boat.beam*.5),abs(l.z)/(boat.len*.5)])})()`));worst=Math.max(worst,l[0],l[1]);await delay(80)}console.log('deck reach',worst.toFixed(2));await check(`${worst}<1.02`,'player stays inside the hull');
// Every hull
for(const id of ids){
 // Both sides match, and the skipper stands on the centreline. The crane's spare rig is left out: it is parked wherever
 // there is room. On its turret the seat and the oil tank are different things of the same size, so only their reach is compared.
 const even=JSON.parse(await read(`(()=>{resume();launch(${id});board();drive();const b=boat,v=new T.Vector3(),m=new T.Matrix4();b.root.updateMatrixWorld(true);const inv=b.root.matrixWorld.clone().invert(),e=[0,0],top=[0,0];let sum=0,n=0;b.root.traverse(o=>{if(!o.isMesh||o.isInstancedMesh)return;let turret=false;for(let q=o;q;q=q.parent){if(q===b.pilot||q===b.lever||b.crane&&(q===rigger.basket?.p||q===rigger.bait?.p))return;turret||=!!b.crane&&q===b.crane.turn}const a=o.geometry.attributes.position;m.multiplyMatrices(inv,o.matrixWorld);for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i).applyMatrix4(m);const side=v.x<0?0:1;if(turret){top[side]=max(top[side],abs(v.x));continue}e[side]=max(e[side],abs(v.x));sum+=v.x;n++}});return JSON.stringify({port:e[0],starboard:e[1],top,mean:sum/n,seat:player.local.x})})()`));
 console.log('sides',even.port.toFixed(3),even.starboard.toFixed(3),'mean',even.mean.toFixed(4));
 await check(`${Math.abs(even.top[0]-even.top[1])}<.06&&${Math.abs(even.port-even.starboard)}<.03&&${Math.abs(even.mean)}<.02&&${even.seat}===0`,'hull '+id+' is even from side to side with the helm in the middle');
 await read(`resume();launch(${id});board();drive();boat.pos.set(15,0,-60);boat.old.copy(boat.pos);boat.yaw=0;look=0;boat.motor=boat.id!==1;boat.anchor=false;true`);await delay(200);await p.keyboard.down('KeyW');await delay(2600);const s=await read(`boat.speed*2.237`);const pitch=await read('boat.pitch');await p.keyboard.down('KeyD');await delay(700);const roll=await read('boat.roll');await p.keyboard.up('KeyD');await p.keyboard.up('KeyW');
 await key('KeyE',150);await wait(`player.state==='deck'`,9000).catch(()=>{});const ok=await read(`player.state==='deck'&&Number.isFinite(boat.pos.x+boat.pos.y+boat.roll+boat.pitch)`);
 console.log((ok?'PASS  ':'FAIL  ')+await read(`boat.name`),s.toFixed(1)+' mph after 2.6 s of',await read(`craft[${id}][2]`),'pitch',pitch.toFixed(3),'roll in turn',roll.toFixed(3));if(!ok)process.exitCode=1;
 await p.keyboard.down('KeyW');await delay(900);await p.keyboard.up('KeyW');const inside=await read(`(()=>{const l=player.local;return abs(l.x)<=boat.beam*.5&&abs(l.z)<=boat.len*.52})()`);if(!inside)console.log('FAIL  walked off deck',id);
}
// Grounding
await read(`launch(0);board();drive();boat.motor=true;boat.anchor=false;true`);const shore=JSON.parse(await read(`(()=>{for(let a=0;a<6.28;a+=.1)for(let r=20;r<140;r+=2){const x=sin(a)*r+24,z=-60-cos(a)*r;if(terrain(x,z)>.3)return JSON.stringify([x,z,a])}})()`));
await read(`boat.pos.set(${shore[0]}-sin(${shore[2]})*18,0,${shore[1]}+cos(${shore[2]})*18);boat.old.copy(boat.pos);boat.yaw=${shore[2]};look=boat.yaw;true`);await p.keyboard.down('KeyW');await delay(5200);await p.keyboard.up('KeyW');console.log('grounded at depth',(await read('depthAt(boat.pos)')).toFixed(2),'speed',(await read('boat.speed')).toFixed(2));await check(`terrain(boat.pos.x,boat.pos.z)<.25`,'boat does not climb ashore');await shot('t_ground');
await done()})().catch(e=>{console.error(e);process.exit(1)})
