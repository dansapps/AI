// Legendary fish: which rod each needs, what a lighter rod does, that every one can be landed, and who bites.
const {start}=require('./harness.cjs');(async()=>{const {read,check,delay,done}=await start(640,360);await read(`action('free');true`);await delay(300);
await check(`species.filter(s=>s.tier===4).length===2&&[MYTH,JAEGER].every(i=>species[i].tier===4)&&species[ANGLER].tier===5&&species[WHALE].tier===6&&species.filter(s=>s.tier>4).length===2`,'there are two Mythical creatures, one of the Storm class and one of the World class');
await check(`species.filter(s=>s.tier===3).every(s=>s.rod>=3&&s.rod<rods.length)&&species.filter(s=>s.tier<3).every(s=>s.rod<3)`,'every Legendary fish needs a big rod and nothing else does');
await check(`species[52].name==='Hammerhead Shark'&&species.filter(s=>s.type==='shark'&&s.tier===3).length>=8`,'hammerhead and the other sharks are Legendary');
await check(`[MYTH,JAEGER].every(i=>species[i].rod===6)&&species[ANGLER].rod===8&&rods.slice(0,6).every(r=>r.rank<rods[6].rank&&r.power<rods[6].power&&!r.needs)&&!rods[6].needs`,'two of them need the Titan rod, the strongest that anyone can buy, and the third a Storm class one');
await check(`rods.slice(7).length===3&&rods.slice(7).every((r,i)=>r.rank>rods[6+i].rank&&r.power>rods[6+i].power&&r.cost>rods[6+i].cost&&r.needs>=1)&&lines.slice(5).length===3&&lines.slice(5).every((l,i)=>l.breaking_strength>lines[4+i].breaking_strength&&l.cost>lines[4+i].cost&&l.needs>=1)`,'three rods and three lines lie beyond it, each dearer and stronger, and sold only after Mythical catches');
await check(`[0,1,2,3,4,5].every(r=>species.some(s=>s.tier===3&&s.regions.includes(String(r))&&!named(s)))`,'every region has Legendary fish besides its named one');
// The whole fight at simulated speed, with a steady hand.
await read(`prefs.assist=false;board();boat.pos.set(24,0,-60);boat.old.copy(boat.pos);boat.anchor=true;beast.wait=jaeger.wait=prowl.wait=1e9;true`);
await read(`renderer.setAnimationLoop(null);window.run=(id,rod)=>{game.mode='Free Exploration';Object.assign(game,{rod,reel:2,line:rod>4?4:3,count:5});angling.drag_setting=.6;player.local.set(0,boat.deck,-2.4);walk(STEP);$('toast').textContent='';lab.hook(lab.fish(id),vec(24,-.4,-86),{quality:.95});const r=lab.fight('steady',400);const o=[r.ok,r.t,$('toast').textContent];clearLine();return o};true`);
const ids=JSON.parse(await read(`JSON.stringify(species.filter(s=>s.tier===3).map(s=>[s.id,s.name,s.rod,s.regions[0]]))`));let light=[],right=[];
for(const [id,name,rod,home]of ids){
 await read(`region=${home};true`);const under=JSON.parse(await read(`JSON.stringify(run(${id},${rod-1}))`)),fits=[];for(let k=0;k<4&&!fits.some(f=>f[0]);k++)fits.push(JSON.parse(await read(`JSON.stringify(run(${id},${rod}))`)));const fit=fits.at(-1),said=await read(`rodName(${rod})`);
 if(under[0]||under[1]>15||!under[2].includes('needs the '+said))light.push(name+': '+under.join(' '));if(!fit[0])right.push(name+': '+fit.join(' '));
 console.log(name.padEnd(22),said.padEnd(20),'one size too light: gone in '+under[1]+' s','| right rod: '+(fit[0]?'ready to land in '+fit[1]+' s':'LOST '+fit[2]))
}
await read(`region=0;true`);
await check(light.length?'false':'true','a rod one size too light always loses the fish, and says which rod it needs '+light.join('; '));
await check(right.length?'false':'true','the lightest rod that fits can land every one '+right.join('; '));
await check(`(()=>{region=0;const a=run(60,4),b=run(0,1);region=0;return !a[0]&&b[0]})()`,'the great white is too much for the offshore rod, and an ordinary bass is not');
// Who takes the lure. Casts at simulated speed over deep water.
await read(`window.casts=(rod,n)=>{let big=0,all=0;Object.assign(game,{rod,reel:3,line:3,lure:rod>2?15:1,count:5});for(let i=0;i<n;i++){for(let k=0;k<8;k++){const j=random()*school.length|0;school[j].model?.removeFromParent();school[j]=spawnFish(j)}const q=vec(24+random()*50-25,-1.2,-88-random()*30),c=lab.soak(q);c.age=0;for(let t=0;t<24&&angling.inWater();t+=1/60){angling.press('reel',rod<3||t%2<1.3);update(STEP);update(STEP)}if(c.target){all++;if(c.target.def.tier===3)big++}lab.hands(false,false)}clearLine();return [big,all]};true`);
await read(`travel(4);true`);await delay(700);await read(`board();boat.pos.set(24,0,-60);boat.old.copy(boat.pos);boat.anchor=true;beast.wait=jaeger.wait=prowl.wait=1e9;true`);
const small=JSON.parse(await read(`JSON.stringify(casts(1,60))`)),offshore=JSON.parse(await read(`JSON.stringify(casts(5,40))`));console.log('Stormbreak: Legendary bites with the starter rod',small.join(' of '),'| with a big rod',offshore.join(' of '));
await check(`${small[0]}<=${Math.ceil(small[1]*.2)}&&${small[1]}>12`,'Legendary fish rarely bother with a small rod');await check(`${offshore[0]}>=3&&${offshore[0]}<${offshore[1]}*.85`,'a big rod brings them in, without crowding out everything else');
await done()})().catch(e=>{console.error(e);process.exit(1)})
