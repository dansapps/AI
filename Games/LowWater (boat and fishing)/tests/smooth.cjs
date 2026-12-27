// Everything that has to do with an even picture. argv: rod (the rod and both hands are always there), glide (what is seen moves evenly at any frame rate),
// shaders (nothing is compiled in the middle of play, or twice) or ease (it draws less when the computer cannot keep up, and more again when it can).
const {start}=require('./harness.cjs');(async()=>{const part=process.argv[2]||'rod',{read,delay,shot,check,done}=await start(700,394);
await read(`action('free');true`);await delay(500);
await read(`game.autoWeather=false;setWeather(1,true);game.hour=11;beast.wait=jaeger.wait=prowl.wait=1e9;game.count=5;prefs.rate=0;
 window.afloat=(id=0)=>{panel&&resume();clearLine();launch(id);board();boat.pos.set(24,0,-60);boat.old.copy(boat.pos);boat.v.set(0,0,0);boat.anchor=true;tool=1;look=.3;pitch=-.05};
 window.go=s=>{for(let i=0;i<s*60;i++){for(let k=0;k<2&&!panel;k++)update(STEP);draw(1/60,1)}};
 // Seen: every number of the rod is sound, and the reel and both hands lie inside the picture.
 window.rodSeen=()=>{const k=rodKit;if(!k.p.visible||![k.pose.x,k.pose.y,k.pose.z,k.p.position.x,k.tip.x].every(Number.isFinite))return false;camera.updateMatrixWorld();k.p.updateWorldMatrix(true,true);const v=vec();return [k.reel.g,k.right.g||k.right.p,k.left.g||k.left.p].every(o=>{o.getWorldPosition(v);v.project(camera);return v.z<1&&abs(v.x)<1.25&&v.y<1&&v.y>-1.9})};true`);
if(part==='rod'){
 await read(`renderer.setAnimationLoop(null);true`);
 for(const rod of [0,1,3,6,7,8,9])await check(`(()=>{afloat();game.rod=${rod};game.reel=${rod%4};go(.5);const idle=rodSeen();lab.soak(player.pos.clone().addScaledVector(forward(.3),12).setY(-1));go(.5);const out=rodSeen();lab.hook(lab.fish(8,60),player.pos.clone().addScaledVector(forward(.3),9).setY(-.6));let ok=0;for(let i=0;i<12&&hooked();i++){go(.2);ok+=rodSeen()?1:-99}clearLine();return idle&&out&&ok>3})()`,'rod '+rod+' and both hands are in view at rest, on the cast and in a fight');
 // Once the lid of the basket had been closed, the rod and both hands were gone until the game was loaded again.
 await check(`(()=>{afloat(8);manCrane();go(.6);rigger.kind='basket';fitTackle();go(.4);const q=craneFoot().addScaledVector(forward(craneHeading()),9);q.y=-3;lab.soak(q);tool=1;fishery.state='hookset';fishery.hook={t:0};go(.4);clearLine();rigger.kind='hook';fitTackle();leaveCrane();go(.5);tool=1;look=boat.yaw;pitch=0;go(1);return rodSeen()})()`,'they are still there after fishing with the basket');
 await check(`(()=>{afloat();go(.3);rodKit.pose.x=NaN;rodKit.rate.y=NaN;go(.6);return rodSeen()})()`,'and come back by themselves if a number ever goes bad');
 await check(`(()=>{afloat();go(.3);lab.hook(lab.fish(38,190),player.pos.clone().addScaledVector(forward(.3),20).setY(-.6));let n=0,ok=0,zoom=99;for(let i=0;i<40&&hooked();i++){fishery.jump=.5;fishery.slack_timer=0;fishery.break_timer=0;draw(1/60,1);for(let k=0;k<2;k++)update(STEP);zoom=min(zoom,camera.fov);n++;ok+=rodSeen()?1:0}clearLine();return n>20&&ok===n&&zoom<48})()`,'and stay in the hands while the camera zooms in on a jump')
}
if(part==='glide')for(const hz of [60,144,165]){
 // The real loop, fed with the times a screen of that rate would give, wobbling as they do.
 const r=JSON.parse(await read(`(()=>{renderer.setAnimationLoop(null);const real=render,R=rng(4);render=()=>{};let T=performance.now()+1e4;const run=(s,each)=>{for(let i=0;i<s*${hz};i++){T+=1000/${hz}*(1+(R()-.5)*.06);frame(T);each?.()}},even=a=>{const d=a.slice(1).map((v,i)=>v-a[i]),j=d.slice(1).map((v,i)=>abs(v-d[i])).sort((x,y)=>x-y),m=d.reduce((x,y)=>x+abs(y),0)/d.length;return round(100*j[floor(j.length*.95)]/m)};const o={};
  afloat();run(1);keys.add('KeyD');run(.5);let a=[];run(1,()=>a.push(camera.position.x*cos(look)+camera.position.z*sin(look)));o.walk=even(a);keys.clear();
  boat.anchor=false;drive();boat.motor=true;keys.add('KeyW');run(3);a=[];run(1.5,()=>a.push(camera.position.z));o.drive=even(a);keys.clear();
  const keep=()=>{fishery.slack_timer=fishery.break_timer=0;fishery.line_tension=.5;fishery.fish_stamina=.8};let e;Object.assign(game,{rod:6,reel:3,line:4});for(let i=0;i<8;i++){afloat();lab.hook(lab.fish(8,60),player.pos.clone().addScaledVector(forward(.3),14).setY(-.8));lastLook=-9;run(.5,keep);a=[];e=[];run(2,()=>{keep();a.push(-camera.rotation.y);e.push(rodKit.B.at(-1).x)});if(hooked()&&max(...a)-min(...a)>.03)break}o.fight=even(a);o.line=even(e);clearLine();render=real;return JSON.stringify(o)})()`));
 console.log(hz+' Hz, change of speed from picture to picture in % (95 of 100 pictures):',JSON.stringify(r));await check(`${r.walk}<30&&${r.drive}<8&&${r.fight||999}<${hz>60?40:70}&&${r.line||999}<40`,'at '+hz+' Hz walking, driving and a fight move evenly')
}
if(part==='shaders'){
 await read(`renderer.setAnimationLoop(null);window.go2=s=>{for(let i=0;i<s*20;i++){for(let k=0;k<6&&!panel;k++)update(STEP);draw(1/20,1);render();keepShaders()}};window.known=new Set(renderer.info.programs.map(q=>q.id));window.fresh=()=>{let n=0;for(const q of renderer.info.programs)if(!known.has(q.id)){known.add(q.id);if(!/Depth/i.test(q.type||q.name))n++}return n};true`);
 const step=async(name,code,most=0)=>{await read(code+';true');await check(`(()=>{const n=fresh();if(n)console.info(n);return n<=${most}})()`,name+': nothing left to compile')};
 await step('on deck with a rod','afloat();go2(.5)');for(const r of [0,2,4,6,9])await step('rod '+r,`game.rod=${r};game.reel=${r%4};go2(.3)`);
 await step('a cast and a big splash',"lab.soak(player.pos.clone().addScaledVector(forward(.3),12).setY(-1));burst(player.pos.clone().addScaledVector(forward(0),8),5);go2(.6)");await step('a fish on the line',"lab.hook(lab.fish(8,60),player.pos.clone().addScaledVector(forward(.3),9).setY(-.6));go2(.8)");
 await step('a caught pike in both hands',"lab.caught(lab.fish(8,60));go2(.6);resume();release(false);go2(.3)");await step('a shark',"lab.hook(lab.fish(60),player.pos.clone().addScaledVector(forward(.3),12).setY(-.6));go2(.6);clearLine()");await step('Jäger',"jaegerArrive();go2(6);jaeger.raid=20;jaegerRun('grip');go2(6);jaegerReset()");await step('the Angler',"game.hour=22.5;game.anglerSeen=1;go2(1);anglerReset();anglerArrive(boat.pos.clone().addScaledVector(forward(0),60));go2(1.5);anglerReset();game.anglerSeen=0;game.hour=11;go2(.5)");await step('the Undertow',"beast.wait=0;go2(6);mythReset();beast.wait=1e9");
 await step('back to the first rod',"game.rod=1;game.reel=0;go2(.3)");await check(`renderer.info.programs.every(q=>q.kept||q.type==='ShaderMaterial')&&renderer.info.programs.filter(q=>q.kept).length>30`,'and none of them is ever thrown away')
}
if(part==='ease'){
 await read(`action('free');Object.assign(prefs,{tuned:true,smooth:true,limit:0});window.load=()=>0;window._r=render;render=()=>{const t=performance.now(),n=window.load();while(performance.now()-t<n);window._r()};true`);
 const until=async(s,t)=>{for(let i=0;i<t*4;i++){if(await read(s))return true;await delay(250)}return false};
 await delay(3500);await check(`ease.res===1&&!ease.far`,'a computer that keeps up draws everything');
 await read(`window.load=()=>34*ease.res*ease.res;true`);await check(String(await until('ease.res<=.82',12)),'a slow graphics card gets fewer pixels within seconds');await check(`water.uniforms.uSize.value.y<${394}*.9*prefs.scale*min(2,devicePixelRatio)`,'and the picture really is drawn smaller');
 await read(`Object.assign(ease,{res:1,far:0,bad:0,good:0,skip:0,last:'',times:[],sum:0});resized();window.load=()=>16+18*farReach();true`);await check(String(await until('ease.far>0',22)),'if fewer pixels do not help, less of the distance is drawn');
 await read(`Object.assign(ease,{patience:3,good:0});window.load=()=>0;true`);await check(String(await until('ease.res===1&&!ease.far',40)),'and everything comes back once there is time for it');
 await read(`prefs.smooth=false;window.load=()=>40;true`);await delay(4500);await check(`ease.res===1&&!ease.far`,'switched off in the settings it changes nothing');await read(`show('settings');true`);await check(`/Keep it smooth/.test($('panel').textContent)`,'and the switch is there')
}
await done()})().catch(e=>{console.error(e);process.exit(1)})
