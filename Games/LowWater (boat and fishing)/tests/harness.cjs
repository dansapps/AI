// Drives the built game in real Chromium. Needs `npm i --no-save playwright-core` in this folder or above it.
// LW_OUT sets the screenshot folder, LW_FAST=1 lifts the 60 Hz cap for benchmarks.
const fs=require('fs'),os=require('os'),path=require('path'),{chromium}=require('playwright-core');
const root=process.env.LW_ROOT||path.join(__dirname,'..'),out=process.env.LW_OUT||path.join(os.tmpdir(),'lowwater-tests');
fs.mkdirSync(out,{recursive:true});
async function start(w=1440,h=810,{raw=false,seed=false,tune=false}={}){
 const args=['--enable-gpu','--ignore-gpu-blocklist','--use-angle=gl','--enable-precise-memory-info','--js-flags=--expose-gc'];
 if(process.env.LW_FAST)args.push('--disable-frame-rate-limit','--disable-gpu-vsync');
 const b=await chromium.launch({executablePath:process.env.BROWSER_BIN||'/usr/bin/chromium',headless:true,args});
 const ctx=await b.newContext({viewport:{width:w,height:h},acceptDownloads:true}),p=await ctx.newPage(),errors=[];
 // Keep the first-run quality step out of the way unless a suite is about it.
 if(!tune)await ctx.addInitScript(()=>{try{const k='omarchy-game:lowwater:settings';if(!localStorage.getItem(k))localStorage.setItem(k,'{"tuned":true}')}catch{}});
 p.on('pageerror',e=>{if(errors.length<5)console.log('PAGE ERROR',e.stack);errors.push(e.message)});
 p.on('console',m=>{if(['error','warning'].includes(m.type())){if(!/program not valid/.test(m.text())&&errors.length<5)console.log(m.type(),(m.text().match(/ERROR: .*/g)||[m.text().slice(0,300)]).slice(0,4).join(' | '));if(m.type()==='error')errors.push(m.text())}});
 const file=path.join(out,'scratch-'+process.pid+'.html');
 if(!raw)fs.writeFileSync(file,fs.readFileSync(root+'/index.html','utf8').replace('renderer.setAnimationLoop(frame);','renderer.setAnimationLoop(frame); window.read=x=>eval(x);'));
 const t=Date.now();
 await p.goto('file://'+(raw?root+'/index.html':file)+(seed?'#seed=1':''));
 if(!raw)await p.waitForFunction(()=>window.read&&window.read('mode')==='title',null,{timeout:60000});
 await p.waitForTimeout(600);console.log('startup ms',Date.now()-t);
 const read=s=>p.evaluate(x=>window.read(x),s),delay=t=>p.waitForTimeout(t);
 const key=async(k,t=170)=>{await p.keyboard.press(k);await delay(t)};
 const hold=async(k,t)=>{await p.keyboard.down(k);await delay(t);await p.keyboard.up(k)};
 const shot=async(n,q=92)=>{await delay(110);await p.screenshot({path:path.join(out,n+'.jpg'),quality:q,type:'jpeg'})};
 const wait=(s,t=20000)=>p.waitForFunction(x=>window.read(x),s,{timeout:t});
 const click=a=>p.locator('[data-do="'+a+'"]').last().click({timeout:4000});
 const info=async()=>console.log(await read(`JSON.stringify({state:player.state,phase:fishery.state,at:[player.pos.x,player.pos.z].map(round),panel})`));
 // Shortcuts inside the page. They set up a situation; the game's own rules take it from there.
 if(!raw)await read(`window.lab={
  fish(id,cm){const f=spawnFish(20);f.def=species[id];f.cm=cm||f.def.cm;f.kg=weightOf(f.def,f.cm);f.energy=1;f.variant='';f.legend=named(f.def);f.big=f.def.tier===3&&!f.legend;f.i=20;school[20]?.model?.removeFromParent();school[20]=f;return f},
  soak(q){clearLine();tool=1;fitTackle();const c=fishery;c.state='drifting';c.pos.copy(q);c.age=2;c.line_out=dist(q,player.pos);return c},
  hook(f,q,{stamina=1,quality=.9}={}){clearLine();tool=1;fitTackle();const c=fishery;c.pos.copy(q);f.pos.copy(q);c.line_out=dist(q,player.pos);c.hookset_quality=quality;c.state='hookset';angling.startFight(f);c.fish_stamina=stamina;return c},
  // Worn out, quiet and past its last trick, so that it only has to be lifted.
  beat(){const c=fishery;c.fish_stamina=.08;c.tired=true;c.round=9;c.jump=0;c.dived=true;c.dive_in=null;angling.begin('rest',99);return c},
  hands(reel,rod){angling.press('reel',reel);angling.press('rod',rod)},
  // Runs a fight faster than real time: steady gives when the line gets tight, greedy never lets go.
  fight(style,limit=240,step=stepFishing){const c=fishery,r={t:0,peak:0,far:0};let n=0;while(hooked()&&!angling.canLand()&&r.t<limit){if((n-=STEP)<0){n=.3;const k=c.line_tension,jump=c.jump>0||c.move?.name==='breach';style==='greedy'?this.hands(true,true):this.hands(k<.86&&!jump,k<.6&&!jump);look=angle(player.pos,c.pos)}simTime+=STEP;now+=STEP;step(STEP);r.peak=max(r.peak,c.line_tension);r.far=max(r.far,c.line_out);r.t+=STEP}r.ok=angling.canLand();if(!c.stage)this.hands(false,false);r.t=+r.t.toFixed(1);r.why=angling.tele.log.filter(q=>q.kind==='lost').at(-1)?.text||'';return r},
  caught(f){const c=fishery;clearLine();c.target=f;c.pos.copy(f.pos);c.state='resolved';landFish({outcome:'landed',fight_time:31,peak_tension:.8,breaches:1,hookset_quality:.8,hookset:'Solid',line_paid_out:12})}};true`);
 // The serpent leaves the fish alone unless a suite is about that: one stolen at the wrong moment would spoil a test about something else.
 if(!raw)await read(`if(typeof APPETITE==='object'){window.appetite={...APPETITE};APPETITE.least=APPETITE.grows=0}true`);
 let failed=0;
 const check=async(expr,name)=>{const v=await read(expr);console.log((v?'PASS  ':'FAIL  ')+name);if(!v){failed++;console.log('      ',expr)}return v};
 // The robot angler from sim/bot.js, playing through the same calls as the buttons. It takes over from whatever state the game is in.
 const bot=async(skill='steady',plan={})=>{await p.evaluate(src=>{window.makeBot=new Function(src+';return AnglerBot')()},fs.readFileSync(root+'/sim/bot.js','utf8'));
  await read(`(()=>{const view={get look(){return look},set look(v){look=v},bearing:()=>angle(player.pos,fishery.pos)},b=window.makeBot.create(angling,view,'${skill}',{random,plan:${JSON.stringify(plan)}});window.robot=b;if(!angling.plain){angling.plain=angling.step;angling.step=dt=>{window.robot?.step(dt);angling.plain(dt)}}return 1})()`)};
 const sack=()=>read(`window.robot=null;angling.press('reel',false);if(!fishery.stage)angling.press('rod',false);true`);
 // Heaves a beaten fish out through real input. Watches the gauge and lets go inside the gold, as many times as the fish needs.
 const land=async(by='KeyF')=>{
  const press=()=>by==='right'?p.mouse.down({button:'right'}):p.keyboard.down(by),lift=()=>by==='right'?p.mouse.up({button:'right'}):p.keyboard.up(by);
  for(let i=0;i<14&&!(await read(`panel==='catch'`));i++){
   // Keep the line tight until it can be lifted, as anyone would.
   await wait(`!fishery.stage||panel==='catch'`,12000);await read(`act()==='fighting'&&angling.press('reel',true)`);await wait(`angling.canLand()||panel==='catch'`,40000);if(await read(`panel==='catch'`))return;await press();
   if(!await wait(`fishery.stage?.beat==='brace'||act()!=='fighting'`,1500).then(()=>true,()=>false)){await lift();continue}
   await wait(`!fishery.stage||(()=>{const {gold:[a,b],meter:m}=fishery.stage;return m>a+(b-a)*.15&&m<a+(b-a)*.6})()`,8000);await lift();
   await wait(`panel==='catch'||act()==='fighting'`,20000)
  }
 };
 const done=async()=>{console.log('browser errors',errors.length,'  failed checks',failed);await b.close();try{fs.unlinkSync(file)}catch{};process.exitCode=errors.length||failed?1:0};
 return {b,ctx,p,info,read,delay,key,hold,shot,wait,click,check,land,bot,sack,done,errors}
}
module.exports={start,out};
