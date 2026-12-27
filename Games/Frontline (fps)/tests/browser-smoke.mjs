import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
// Defaults to the self-contained frontline.html. Set FRONTLINE_TEST_URL to test the Vite dev server instead.
const executable=process.env.FRONTLINE_CHROME??'/home/dan/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome';
const target=process.env.FRONTLINE_TEST_URL??`${pathToFileURL(path.resolve('frontline.html')).href}?debug`;
const shots=process.env.FRONTLINE_SCREENSHOTS??'docs';
const browser=await chromium.launch({headless:true,...(existsSync(executable)?{executablePath:executable}:{}),args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-features=WebRtcHideLocalIpsWithMdns']});
const errors=[];
// Software rendering runs the game slower than real time, so waits are expressed as game state, not wall-clock time.
const until=(page,fn,arg)=>page.waitForFunction(fn,arg,{timeout:30000});
const local=page=>page.evaluate(()=>{const a=window.__frontline.state.actors.find(a=>!a.bot&&a.id===window.__frontline.playerId)??window.__frontline.state.actors[0];return {id:a.id,heroId:a.heroId,ammo:a.ammo,damage:a.stats.damage,charges:a.charges,pos:a.pos,team:a.team};});
const aim=(page,yaw=0,pitch=0)=>page.evaluate(([y,p])=>{const c=window.__frontline.controls;c.yaw=y;c.pitch=p;},[yaw,pitch]);
async function open(){const page=await browser.newPage({viewport:{width:1280,height:720}});
  // Software WebGL is slow; every page starts on the performance preset (no shadows, 1x resolution).
  await page.addInitScript(()=>{try{if(!localStorage.getItem('frontline-settings'))localStorage.setItem('frontline-settings',JSON.stringify({quality:0}));}catch{}});page.on('pageerror',e=>errors.push(e.message));await page.goto(target);await page.waitForSelector('#play');return page;}
try{
  const page=await open();
  // Every menu control must be reachable (not covered) on common desktop and laptop screen sizes.
  // Includes typical browser viewports, which are shorter than the screen because of toolbars.
  for(const [width,height] of [[960,540],[1024,768],[1280,600],[1280,720],[1280,800],[1366,650],[1366,768],[1440,780],[1440,900],[1536,730],[1536,864],[1600,900],[1920,950],[1920,1080],[2560,1440]]){
    await page.setViewportSize({width,height});await page.waitForTimeout(50);
    const blocked=await page.evaluate(()=>['#play','#practice','#lan-button','#mode-select','#difficulty-select','#hero-detail','#settings-button','#help-button','.hero-card'].filter(sel=>{const el=document.querySelector(sel),r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return !hit||!(el===hit||el.contains(hit));}));
    assert.deepEqual(blocked,[],`Menu controls covered at ${width}x${height}`);
  }
  await page.setViewportSize({width:1280,height:720});
  assert.equal(await page.locator('.hero-card').count(),await page.evaluate(()=>window.__frontline.heroCount));
  await page.click('#settings-button');await page.selectOption('#quality','0');await page.click('#close-settings');
  await page.click('[data-filter="support"]');assert.ok(await page.locator('.hero-card').count()>=5);await page.click('[data-filter="all"]');
  await page.click('[data-hero="ranger"]');await page.click('#hero-detail');await page.click('#close-heroes');
  await page.click('#help-button');assert.ok(await page.locator('.controls-grid>div').count()>=14);await page.click('#close-help');
  await page.screenshot({path:`${shots}/menu-720p.png`});
  await page.click('#practice');await page.waitForFunction(()=>!!document.pointerLockElement);
  const start=await local(page);
  await page.keyboard.down('KeyW');await until(page,z=>window.__frontline.state.actors[0].pos.z<z-1,start.pos.z);await page.keyboard.up('KeyW');
  // Synthetic mouse buttons can carry a large pointer-lock movement delta, so aim after pressing.
  await page.mouse.down();await aim(page);await until(page,()=>window.__frontline.state.actors[0].stats.damage>0);await page.mouse.up();
  const combat=await local(page);assert.ok(combat.ammo<30,'Primary fire must consume ammo');assert.equal(await page.evaluate(()=>window.__frontline.state.actors.length),7);
  await page.keyboard.press('KeyR');await until(page,()=>window.__frontline.state.actors[0].ammo===30);
  await page.keyboard.down('Tab');await page.waitForSelector('#scoreboard:not(.hidden)');assert.equal(await page.locator('#scoreboard tbody tr').count(),7);await page.keyboard.up('Tab');
  await page.keyboard.press('KeyH');await page.click('[data-pick="blink"]');await page.click('#confirm-hero');await until(page,()=>window.__frontline.state.actors[0].heroId==='blink');await page.waitForFunction(()=>!!document.pointerLockElement);
  await page.keyboard.press('ShiftLeft');await until(page,()=>window.__frontline.state.actors[0].charges===2);
  await page.keyboard.press('Escape');await page.waitForSelector('#resume');const time=await page.evaluate(()=>window.__frontline.state.match.time);await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>window.__frontline.state.match.time),time);
  await page.click('#resume');await page.waitForFunction(()=>!!document.pointerLockElement);await aim(page);await page.waitForTimeout(400);await page.screenshot({path:`${shots}/gameplay-720p.png`});
  await page.keyboard.press('Escape');await page.click('#leave');await page.selectOption('#mode-select','nightfall');await page.click('#play');
  await until(page,()=>window.__frontline.state.actors.length===12);assert.equal(await page.evaluate(()=>window.__frontline.state.match.mode),'escort');
  await page.evaluate(()=>{const g=window.__frontline;g.simulation.state.match.phase='finished';g.simulation.state.match.winner=0;});await page.waitForSelector('#results:not(.hidden)');assert.match(await page.locator('#results').innerText(),/VICTORY/);await page.click('#main-menu');

  // Direct connect: one page hosts, a second joins through the copy-paste code exchange, with no server.
  const guest=await open();
  await page.click('#lan-button');await page.click('#host-direct');await page.waitForSelector('[data-assemble]');assert.equal(await page.locator('[data-assemble]').count(),32);await page.click('[data-assemble="relay"]');await until(page,()=>window.__frontline.state.actors.find(a=>a.id===window.__frontline.playerId).heroId==='relay');await page.click('#assemble-ready');await page.waitForFunction(()=>!!document.pointerLockElement);
  await guest.click('[data-hero="oracle"]');await guest.click('#lan-button');await guest.click('#join-direct');await guest.waitForFunction(()=>document.querySelector('#join-code').value.startsWith('FP1.'));
  const joinCode=await guest.inputValue('#join-code');
  await page.keyboard.press('Escape');await page.waitForSelector('#invite-code');await page.fill('#invite-code',joinCode);await page.click('#make-reply');await page.waitForFunction(()=>document.querySelector('#reply-out').value.startsWith('FP1.'));
  await guest.fill('#reply-code',await page.inputValue('#reply-out'));await guest.click('#connect-direct');await guest.waitForSelector('#hud:not(.hidden)');
  await until(page,()=>window.__frontline.state.actors.filter(a=>!a.bot).length===2);
  const guestActor=await guest.evaluate(()=>{const s=window.__frontline.state,me=s.actors.find(a=>a.id===window.__frontline.playerId);return {heroId:me.heroId,team:me.team,humans:s.actors.filter(a=>!a.bot).length,count:s.actors.length};});
  assert.equal(guestActor.heroId,'oracle');assert.equal(guestActor.humans,2);assert.equal(guestActor.count,12);
  const hostTeam=await page.evaluate(()=>window.__frontline.state.actors.find(a=>a.id===window.__frontline.playerId).team);assert.notEqual(hostTeam,guestActor.team);
  await page.click('#resume');
  const before=await guest.evaluate(()=>window.__frontline.state.match.time);await until(guest,t=>window.__frontline.state.match.time>t+.5,before);
  await page.keyboard.press('Escape');await page.click('#leave');await guest.waitForSelector('#menu:not(.hidden)');
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,target,combat:{ammo:combat.ammo,damage:combat.damage},checks:['hero menu','settings','role filters','hero detail','help','pointer lock','keyboard movement','mouse fire hits target','reload','scoreboard','hero swap','blink','pause/resume','escort match','victory/results','assemble your team','direct connect host/join','host leaving returns guest to menu'],pageErrors:errors},null,2));
}catch(error){for(const [i,p] of browser.contexts().flatMap(c=>c.pages()).entries()){await p.screenshot({path:`${shots}/failure-${i}.png`}).catch(()=>{});console.error(`page ${i} diagnostics`,await p.evaluate(()=>{const l=window.__frontline?.link;if(!l)return null;const peers=l.peers?[...l.peers.values()].map(x=>({state:x.pc.connectionState,ice:x.pc.iceConnectionState,channels:Object.fromEntries(Object.entries(x.channels).map(([k,c])=>[k,{state:c.readyState,buffered:c.bufferedAmount}]))})):null;return {kind:l.constructor.name,time:window.__frontline.state?.match.time,phase:window.__frontline.state?.match.phase,peers,client:l.pc?{state:l.pc.connectionState,channels:Object.fromEntries(Object.entries(l.channels).map(([k,c])=>[k,{state:c.readyState,buffered:c.bufferedAmount}]))}:null};}).catch(e=>String(e)));}console.error('Page errors:',errors);throw error;}finally{await browser.close();}
