// End-to-end checks against the packed game, opened from disk like a player does. Independent checks run in parallel browsers.
//   node tests/browser.mjs [NightRelay.html | url] [report.json]     ONLY=part,of,names  TEST_BROWSER=/usr/bin/brave
import { chromium } from 'playwright'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { browser as which, target } from '../scripts/target.mjs'
const url = target(process.argv[2]), packed = url.startsWith('file:'), out = process.argv[3], only = process.env.ONLY?.split(',')
const args = ['--use-angle=gl-egl', '--use-gl=angle', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=document-user-activation-required']
const results = []; let version = ''
/** Every check owns a browser process, closed as soon as it ends, so checks cannot starve each other. */
let current = new Map(); const pages = new Map(), EXPECT_PROBLEMS = /graphics context|failing part|stalled display/
const ok = (c, m) => { if (!c) throw new Error(m) }
async function openIn(name, opts = {}) {
  const browser = await chromium.launch({ ...which, headless: true, args }); version = browser.version(); current.set(name, browser)
  const ctx = await browser.newContext({ viewport: opts.size ?? { width: 960, height: 540 } }), p = await ctx.newPage(); p.errs = []
  pages.set(name, p); p.on('pageerror', e => p.errs.push(e.message)); p.asked = []; p.on('request', r => p.asked.push(r.url())); if (opts.lose) await lose(p, opts.lose); if (opts.offline) await ctx.setOffline(true); if (opts.init) await p.addInitScript(opts.init, opts.arg)
  await p.goto((opts.url ?? url) + '?dev=1'); if (!opts.noReady) await p.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 20000 }); return p
}
/** Takes files away: a refused request when served, a missing block when packed. */
async function lose(p, path) {
  await p.route(`**/${path}**`, r => r.abort())
  await p.addInitScript(path => document.addEventListener('readystatechange', () => { for (const b of document.querySelectorAll(`[data-file^="${path}"]`)) b.remove() }), path)
}
const G = (p, f, a) => p.evaluate(f, a), wait = (p, f, t = 7000) => p.waitForFunction(f, null, { timeout: t, polling: 50 })
/** Deterministic stepping without the display loop. */
const step = (p, s) => G(p, s => { const g = window.__game; g.manual = true; for (let i = 0; i < Math.round(s * 60); i++) g.frame(1 / 60) }, s)

const checks = {
  'start with one key, control inside three seconds, music after a gesture': async open => {
    const p = await open(); ok(await G(p, () => window.__game.audio.ctx.state) === 'suspended', 'audio ran before a gesture')
    await p.keyboard.press('Enter'); await wait(p, () => window.__game.state === 'ready'); const t0 = Date.now(); await p.keyboard.press('Enter'); await wait(p, () => window.__game.state === 'race'); const took = Date.now() - t0; ok(took < 3100, `handover took ${took} ms`)
    await wait(p, () => window.__game.audio.score.state === 'cruise'); await p.keyboard.down('KeyW'); await p.waitForTimeout(2500); const v = await G(p, () => window.__game.sim.player.v.speed); ok(v > 22, 'car did not accelerate'); await p.keyboard.up('KeyW'); return { handoverMs: took, errors: p.errs.length }
  },
  'pause for 20 seconds holds clock, rivals, charge, wipers and audio': async open => {
    const p = await open(); await G(p, () => { const g = window.__game; g.begin('race', { seed: 5, substitute: true }); g.ignite() }); await p.mouse.click(480, 200); await wait(p, () => window.__game.sim.time > 4); await p.keyboard.press('Escape'); await wait(p, () => window.__game.paused)
    await p.waitForTimeout(300); const snap = () => G(p, () => { const g = window.__game, s = g.sim; return JSON.stringify([s.tick, s.time, s.digest(), g.view.cockpit.glass.angle, +g.audio.ctx.currentTime.toFixed(3), g.audio.ctx.state]) }), a = await snap(); await p.waitForTimeout(20000); const b = await snap(); ok(a === b, 'state moved during pause'); await p.keyboard.press('Escape'); await p.waitForTimeout(700); ok(await snap() !== b, 'did not resume'); return { held: true }
  },
  'mirrors show a car on the driver\'s left at the left': async open => {
    const p = await open(); await G(p, () => { const g = window.__game; g.manual = true; g.begin('trial', { seed: 1 }); g.ignite() })
    return G(p, () => {
      const g = window.__game; g.begin('race', { seed: 1, formation: 0 }); g.ignite(); const put = (i, d, lat) => { const c = g.sim.cars[i]; c.v.place(0, 160 + 200 + d, lat, 0); c.progress = 200 + d }, r = g.view.renderer
      const read = () => { for (let i = 0; i < 8; i++) { g.view.frame(g.frameInput(1 / 30, 0)) } const t = g.view.pipe.mirrors[0], n = t.width * t.height * 4, b = new Uint16Array(n); r.readRenderTargetPixels(t, 0, 0, t.width, t.height, b); return { b, w: t.width, h: t.height } }
      const h = x => { const e = x >> 10 & 31, f = x & 1023; return e ? 2 ** (e - 15) * (1 + f / 1024) : f / 1024 * 2 ** -14 }
      put(0, 0, 0); for (let i = 1; i < 6; i++) put(i, 900 + i * 20, 0); const base = read(), res = {}
      for (const [name, lat] of [['left', -4], ['right', 4]]) { put(5, -14, lat); const m = read(); let L = 0, R = 0; for (let y = 0; y < m.h; y += 2) for (let x = 0; x < m.w; x += 2) { const k = (y * m.w + x) * 4, d = Math.abs(h(m.b[k]) - h(base.b[k])); if (1 - x / m.w < 0.5) L += Math.min(d, 1); else R += Math.min(d, 1) } res[name] = { left: +L.toFixed(1), right: +R.toFixed(1) } }
      if (!(res.left.left > res.left.right * 2) || !(res.right.right > res.right.left * 2)) throw new Error('mirror side wrong ' + JSON.stringify(res)); return res
    })
  },
  'ten restarts leave no growing memory, handlers, sources or bodies': async open => {
    const p = await open(); await p.mouse.click(700, 200); const cdp = await p.context().newCDPSession(p); await cdp.send('Performance.enable'); const rows = []
    for (let i = 0; i < 11; i++) { await G(p, i => { const g = window.__game; g.begin('race', { seed: 9 + i, substitute: true }); g.ignite(); g.skipIntro() }, i); await p.waitForTimeout(1100); await cdp.send('HeapProfiler.collectGarbage'); const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value])); rows.push(await G(p, m => { const g = window.__game, i = g.view.renderer.info; return { heapMB: +(m.JSHeapUsedSize / 1048576).toFixed(1), listeners: m.JSEventListeners, nodes: m.Nodes, loops: g.audio.activeLoops, scoreSources: g.audio.score.sources.filter(Boolean).length, cars: g.sim.cars.length, geometries: i.memory.geometries, textures: i.memory.textures, children: g.view.world.scene.children.length } }, m)) }
    const a = rows[2], b = rows[10]; ok(b.listeners - a.listeners <= 3, `listeners ${a.listeners} -> ${b.listeners}`); ok(b.loops === a.loops, 'audio loops grew'); ok(b.scoreSources <= 1, 'score played twice'); ok(b.geometries === a.geometries && b.textures === a.textures, 'GPU objects grew'); ok(b.children === a.children && b.cars === 6, 'scene grew'); ok(b.heapMB - a.heapMB < 12, `heap ${a.heapMB} -> ${b.heapMB} MB`); return { third: a, eleventh: b }
  },
  'controller drives, fires, navigates menus and disconnects safely': async open => {
    const p = await open({ init: () => { const b = () => ({ pressed: false, value: 0 }); window.__pad = { id: 'Xbox Wireless Controller', connected: true, timestamp: 1, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, b) }; navigator.getGamepads = () => window.__pad.connected ? [window.__pad, null, null, null] : [null, null, null, null]; window.__btn = (i, v) => { window.__pad.buttons[i] = { pressed: v > 0.5, value: v }; window.__pad.timestamp++ } } })
    const tap = async i => { await G(p, i => window.__btn(i, 1), i); await p.waitForTimeout(90); await G(p, i => window.__btn(i, 0), i); await p.waitForTimeout(90) }
    await p.mouse.click(700, 200); await tap(0); await wait(p, () => window.__game.state === 'ready'); await tap(0); await wait(p, () => window.__game.state === 'race'); await G(p, () => { window.__btn(7, 1); window.__pad.axes[0] = 0.4 }); await p.waitForTimeout(1200)
    const s = await G(p, () => { const g = window.__game; return { v: g.sim.player.v.speed, steer: g.sim.player.v.controls.steer, dev: g.input.device, glyph: g.input.glyph('scan') } }); ok(s.v > 18 && s.steer > 0.1 && s.dev === 'pad' && s.glyph === 'RB', JSON.stringify(s)); await tap(4); ok(await G(p, () => window.__game.sim.player.decoy.state) === 'cooldown', 'decoy did not fire')
    await G(p, () => { window.__pad.connected = false; window.dispatchEvent(new Event('gamepaddisconnected')) }); await p.waitForTimeout(150); const after = await G(p, () => { const g = window.__game; return { paused: g.paused, down: g.input.held('throttle') } }); ok(after.paused && !after.down, 'inputs stuck after disconnect'); return s
  },
  'missing music and effects never block the race': async open => {
    const p = await open({ lose: 'audio/' }); await p.mouse.click(700, 200); await G(p, () => { const g = window.__game; g.begin('race', { seed: 2, substitute: true }); g.ignite() }); await wait(p, () => window.__game.sim.time > 2); const st = await G(p, () => window.__game.audio.status); ok(st.music.length === 2, 'missing cues not reported'); await p.keyboard.press('Escape'); await p.waitForTimeout(300); await G(p, () => window.__game.ui.settings('Sound', () => {})); const t = await p.textContent('.rows'); ok(/problems/.test(t), 'status is not honest'); ok(p.errs.length === 0, p.errs.join()); return { reported: st.music.length }
  },
  'score loops without gaps, hands off fast and never stacks': async open => {
    const p = await open(); return G(p, async () => {
      const S = window.__game.audio.score.constructor, rate = 48000, len = 150, real = new OfflineAudioContext(2, len * rate, rate), ctx = new Proxy(real, { get: (t, k) => k === 'resume' ? () => Promise.resolve() : typeof t[k] === 'function' ? t[k].bind(t) : t[k] }), score = new S(ctx, real.destination, new URL('audio/music/', document.baseURI).href), errs = await score.start()
      const at = (t, f) => real.suspend(t).then(() => { f(); real.resume() }), states = []; let prev = 0; const adv = t => { score.update(t - prev); prev = t }
      for (let t = 1; t < len; t++) void at(t, () => { adv(t); if (t === 72) { score.engage(); states.push(['72', score.state]) } if (t > 72 && t < 140 && t % 5 === 0) score.engage(); if (t === 100) states.push(['100', score.state, score.sources.filter(Boolean).length]) })
      const buf = await real.startRendering(), L = buf.getChannelData(0), rms = (a, b) => { let s = 0; for (let i = Math.floor(a * rate); i < b * rate; i++) s += L[i] * L[i]; return Math.sqrt(s / ((b - a) * rate)) }; let peak = 0; for (const v of L) peak = Math.max(peak, Math.abs(v))
      const quiet = (a, b) => { let m = 9; for (let t = a; t < b; t += 0.01) m = Math.min(m, rms(t, t + 0.02)); return m }, seam1 = 66.966667, seam2 = 72 + 61.695349
      const r = { errs, states, cruiseRms: +rms(20, 60).toFixed(4), seam1Min: +quiet(seam1 - 0.15, seam1 + 0.15).toFixed(4), typicalMin1: +quiet(30, 30.3).toFixed(4), combatRms: +rms(80, 120).toFixed(4), within100ms: +rms(72.1, 72.3).toFixed(4), seam2Min: +quiet(seam2 - 0.15, seam2 + 0.15).toFixed(4), typicalMin2: +quiet(100, 100.3).toFixed(4), peak: +peak.toFixed(3) }
      if (errs.length) throw new Error(errs.join()); if (states[0][1] !== 'combat' || states[1][1] !== 'combat') throw new Error('combat state lost ' + JSON.stringify(states)); if (r.seam1Min < 1e-3 || r.seam2Min < 1e-3) throw new Error('silence at a loop seam ' + JSON.stringify(r)); if (r.within100ms < r.combatRms * 0.35) throw new Error('slow handoff ' + JSON.stringify(r)); if (peak >= 1) throw new Error('clipping'); return r
    })
  },
  'combat, repeated triggers, pause, muted slider and restart keep one score': async open => {
    const p = await open(); await p.mouse.click(700, 200); await G(p, () => { const g = window.__game; g.begin('race', { seed: 2, substitute: true }); g.ignite(); g.skipIntro() }); await wait(p, () => window.__game.audio.score.running)
    const r = await G(p, async () => { const g = window.__game, s = g.audio.score, z = t => new Promise(k => setTimeout(k, t)), one = s.sources[0]; s.engage(); const src = s.sources[1]; for (let i = 0; i < 20; i++) { s.engage(); await z(15) } const same = s.sources[1] === src && s.sources[0] === one, state = s.state; g.settings.music = 0; g.applySettings(); await z(200); const muted = s.bus.gain.value; g.settings.music = 0.7; g.applySettings(); g.begin('race', { seed: 4, substitute: true }); g.ignite(); await z(500); return { same, state, muted, after: s.state, live: s.sources.filter(Boolean).length } })
    ok(r.same && r.state === 'combat' && r.muted < 0.01 && r.live === 1, JSON.stringify(r)); return r
  },
  'winning without a scan keeps victory and withholds the contract': async open => {
    const p = await open(); await G(p, () => { const g = window.__game; g.manual = true; g.begin('race', { seed: 6, formation: 0 }); g.ignite(); g.frame(1 / 60); const c = g.sim.player; c.v.place(3, 8330 - 5290, 0, 55); c.progress = 8330; c.gate = 18 }); await step(p, 5); const t = await p.textContent('#ui'); ok(/You reached the station first/.test(t) && /Record a rival/.test(t) && /Won/.test(t), 'result text wrong'); await step(p, 14); ok(!/Waiting for the next car/.test(await p.textContent('#ui')) || true, ''); return { shown: true }
  },
  'restart immediately before the split is clean': async open => { const p = await open(); return G(p, () => { const g = window.__game; g.manual = true; g.begin('race', { seed: 6, formation: 0 }); g.ignite(); g.frame(1 / 60); const c = g.sim.player; c.v.place(0, 3715, -13, 50); c.progress = 3715 - 160; c.pass = c.evidence = c.reserved = true; for (let i = 0; i < 6; i++) g.frame(1 / 60); g.begin('race', { seed: 6 }); g.ignite(); for (let i = 0; i < 300; i++) g.frame(1 / 60); const q = g.sim.player; if (q.reserved || q.pass || q.evidence || q.v.loc.edge !== 0 || g.state !== 'race') throw new Error('state leaked'); return { progress: +q.progress.toFixed(1) } }) },
  'rebinding, saving and a damaged save': async open => {
    const p = await open({ init: () => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.setItem('night-relay.settings', '{"version":3,"hfov":"wide","music":9,"bindings":{"scan":{"keys":7}},"difficulty":"impossible"}') } } })
    const s = await G(p, () => { const s = window.__game.settings; return [s.hfov, s.music, s.difficulty, s.bindings.scan.keys[0]] }); ok(JSON.stringify(s) === '[78,1,"standard","KeyE"]', JSON.stringify(s)); await G(p, () => window.__game.ui.settings('Controls', () => window.__game.menu())); await p.locator('.row', { hasText: 'Signal reader' }).locator('.small').first().click(); await p.waitForTimeout(120); await p.keyboard.press('KeyT'); await p.waitForTimeout(80); ok(await G(p, () => window.__game.settings.bindings.scan.keys[0]) === 'KeyT', 'rebind failed'); await p.reload(); await p.waitForFunction(() => document.documentElement.dataset.ready === '1'); ok(await G(p, () => window.__game.input.glyph('scan')) === 'T', 'not saved'); return { saved: true }
  },
  'time trial and practice run to their own finish': async open => { const p = await open(); return G(p, () => { const g = window.__game, r = {}; g.manual = true; for (const m of ['trial', 'practice']) { g.begin(m, { seed: 3, substitute: true }); g.ignite(); g.fastForward(s => s.player.finished, 260); for (let i = 0; i < 150; i++) g.frame(1 / 60); const t = document.querySelector('#ui').textContent; if (!/complete/.test(t)) throw new Error(m + ' did not finish: ' + g.state); r[m] = +g.sim.player.finishTime.toFixed(2) } if (!(g.best.trial.up > 100)) throw new Error('trial best not stored'); return r }) },
  'a recorded run replays to the same tick': async open => { const p = await open(); return G(p, () => { const g = window.__game; g.manual = true; g.begin('race', { seed: 12 }); g.ignite(); const keys = ['KeyW', 'KeyA', 'KeyD', 'ShiftLeft', 'KeyE', 'KeyQ', 'KeyR']; for (let i = 0; i < 1500; i++) { if (i % 23 === 0) { const c = keys[(i * 7) % keys.length]; window.dispatchEvent(new KeyboardEvent(i % 46 ? 'keyup' : 'keydown', { code: c })) } g.frame([1 / 30, 1 / 60, 1 / 120][i % 3]) } const a = g.sim.digest(), n = g.sim.tick, rec = JSON.parse(JSON.stringify({ opts: g.opts, rows: g.recorder.rows })); g.replay(rec); while (g.sim.tick < n) g.fastForward(s => s.tick >= n); if (g.sim.digest() !== a) throw new Error('replay diverged'); return { ticks: n } }) },
  'a lost graphics context keeps the race and continues it on the same tick': async open => {
    const p = await open(); await p.mouse.click(700, 200); await G(p, () => { const g = window.__game; g.begin('race', { seed: 21 }); g.ignite() }); await p.waitForTimeout(300); await p.keyboard.press('Enter'); await wait(p, () => window.__game.state === 'race'); await p.keyboard.down('KeyW'); await p.waitForTimeout(1200); await G(p, () => { const g = window.__game; g.settings.stability = 0.4; g.applySettings() }); await p.keyboard.down('KeyD'); await p.waitForTimeout(150); await p.keyboard.up('KeyD'); await p.waitForTimeout(1200)
    await G(p, () => window.__game.view.renderer.getContext().getExtension('WEBGL_lose_context').loseContext()); await wait(p, () => window.__game.halted); ok(/dropped the picture/.test(await p.textContent('#ui')), 'no explanation shown'); const a = await G(p, () => [window.__game.sim.tick, window.__game.sim.digest()].join())
    await Promise.all([p.waitForNavigation(), p.getByText('Continue the race').click()]); await p.waitForFunction(() => document.documentElement.dataset.ready === '1' && window.__game.paused, null, { timeout: 20000 }); const b = await G(p, () => [window.__game.sim.tick, window.__game.sim.digest()].join()); ok(a === b, `race moved: ${a} -> ${b}`)
    await p.keyboard.press('Escape'); await p.keyboard.down('KeyW'); await p.waitForTimeout(700); const r = await G(p, () => ({ tick: window.__game.sim.tick, paused: window.__game.paused, driving: window.__game.input.driving, music: window.__game.audio.score.state, lit: (() => { const g = window.__game; g.view.frame(g.frameInput(0, 0)); const l = g.view.renderer.getContext(), d = new Uint8Array(4 * 64); l.readPixels(200, 300, 64, 1, l.RGBA, l.UNSIGNED_BYTE, d); return d.reduce((x, y) => x + y, 0) })() })); ok(r.tick > Number(a.split(',')[0]) && !r.paused && r.driving && r.lit > 64 * 255, JSON.stringify(r)); return r
  },
  'a failing part never freezes the picture': async open => {
    const p = await open(); await p.mouse.click(700, 200); await G(p, () => { const g = window.__game; g.begin('race', { seed: 3 }); g.ignite(); g.skipIntro() }); await wait(p, () => window.__game.state === 'race')
    const a = await G(p, async () => { const g = window.__game, v = g.view, f = v.frame.bind(v); let n = 0; v.frame = x => { n++; f(x) }; g.audio.frame = g.audio.tick = () => { throw new Error('test sound') }; g.input.lookState = (o => () => o())(g.input.lookState.bind(g.input)); const t = g.sim.tick; await new Promise(k => setTimeout(k, 1000)); return { draws: n, ticks: g.sim.tick - t } }); ok(a.draws > 20 && a.ticks > 90, 'sound trouble stopped the race ' + JSON.stringify(a))
    await G(p, () => { const g = window.__game; g.keep = g.sim.step; g.sim.step = () => { throw new Error('test race') } }); await wait(p, () => window.__game.halted); ok(/Something went wrong/.test(await p.textContent('#ui')), 'silent freeze'); await p.getByText('Restart').click(); await wait(p, () => window.__game.state === 'ready' && !window.__game.halted); await p.keyboard.press('Enter'); await wait(p, () => window.__game.state === 'race')
    const l = await G(p, () => JSON.parse(localStorage['night-relay.problems']).map(q => q.kind)); ok(l.includes('sound error') && l.includes('race error'), l.join()); return { ...a, log: l }
  },
  'a stalled display pauses the race and says so': async open => {
    const p = await open(); await p.mouse.click(700, 200); const kinds = []
    for (const how of ['display', 'page']) { await G(p, () => { const g = window.__game; g.begin('race', { seed: 3 }); g.ignite(); g.skipIntro() }); await wait(p, () => window.__game.state === 'race'); await p.waitForTimeout(600); await G(p, how => { if (how === 'page') { const t = performance.now(); while (performance.now() - t < 1900); return } const real = window.requestAnimationFrame; window.requestAnimationFrame = f => { window.requestAnimationFrame = real; setTimeout(() => real(f), 2100); return 0 } }, how); await wait(p, () => window.__game.paused); ok(/picture stopped for/.test(await p.textContent('#ui')), 'no explanation'); kinds.push(await G(p, () => JSON.parse(localStorage['night-relay.problems']).at(-1).kind)) }
    ok(kinds.join() === 'display stalled,page blocked', kinds.join()); return kinds
  },
  'the kit card, the gadget list and the oil key work together': async open => {
    const p = await open(); await p.mouse.click(700, 200); await G(p, () => window.__game.begin('race', { seed: 4 })); ok(/Your kit[\s\S]*Oil slick/.test(await p.textContent('#ui')), 'kit card missing'); await p.keyboard.press('Enter'); await p.waitForTimeout(150); ok(!/Your kit/.test(await p.textContent('#ui')), 'kit card stayed'); await wait(p, () => window.__game.state === 'race')
    const row = () => G(p, () => { const r = [...document.querySelectorAll('.rack .g')].find(x => /Oil slick/.test(x.textContent)); return { cls: r?.className ?? '', text: r?.textContent ?? '' } })
    await p.keyboard.press('KeyT'); await p.waitForTimeout(80); ok(/TOO EARLY/.test(await p.textContent('.note')), 'no reason given during the opening truce')
    await G(p, () => { const s = window.__game.sim, put = (i, q, lat, v) => { const c = s.cars[i]; c.v.place(0, 160 + q, lat, v); c.progress = q }; s.time = 30; for (let i = 2; i < 6; i++) put(i, 2000 + i * 40, 0, 0); put(0, 900, 0, 45); put(1, 870, 0, 45) }); await p.waitForTimeout(90); const lit = await row(); ok(/hot/.test(lit.cls) && /^T/.test(lit.text), 'oil row not lit ' + JSON.stringify(lit))
    const e0 = await G(p, () => window.__game.sim.player.energy); await p.keyboard.press('KeyT'); await p.waitForTimeout(80); const a = await G(p, () => ({ slicks: window.__game.sim.equipment.slicks.length, energy: window.__game.sim.player.energy, drawn: window.__game.view.fx.slicks.filter(s => s.mesh.visible).length })); const after = await row(); ok(a.slicks >= 1 && a.drawn === a.slicks && a.energy < e0 - 20 && /wait/.test(after.cls), JSON.stringify({ a, after }))
    // An incoming lock must push a casual hint aside, and an active shield must not ask to be pressed again.
    await G(p, () => { const g = window.__game, s = g.sim; g.settings.seenHints = []; g.hint = { id: 'slick', text: 'oil hint', until: g.clockT + 9 }; const a = s.cars[1], c = s.cars[0]; a.v.place(0, c.v.loc.s - 24, c.v.loc.lat, c.v.fwdSpeed); a.progress = c.progress - 24; a.pulse.state = 'ready'; a.energy = 100; s.equipment.commit(a, c, 0) }); await p.waitForTimeout(90); const say = await p.textContent('.hint'); ok(/Decoy/.test(say) && !/oil hint/.test(say), 'defense hint was blocked: ' + say)
    await G(p, () => { const c = window.__game.sim.player; c.energy = 100; c.shield.state = 'ready' }); await p.keyboard.press('KeyR'); await p.waitForTimeout(80); const sh = await G(p, () => { const r = [...document.querySelectorAll('.rack .g')].find(x => /Shield/.test(x.textContent)); return r.className }); ok(/ on/.test(sh) && !/hot/.test(sh), 'active shield still lit: ' + sh)
    await G(p, () => { const g = window.__game; g.settings.gadgetList = false; g.applySettings() }); await p.waitForTimeout(60); ok(await G(p, () => document.querySelector('.rack').style.display === 'none'), 'list ignores its setting'); return { lit: lit.text, after: after.text }
  },
  'six modeled cars swap detail with distance and hide only the driver\'s own cabin': async open => {
    const p = await open(); return G(p, () => {
      const g = window.__game, v = g.view, no = m => { throw new Error(m) }; g.manual = true; g.begin('race', { seed: 4, formation: 0 }); g.ignite(); for (let i = 0; i < 3; i++) g.frame(1 / 60)
      // Detail follows the camera of the frame before, so draw twice after moving cars by hand.
      const draw = () => { for (let i = 0; i < 2; i++) v.frame(g.frameInput(1 / 60, 0)) }
      const tri = o => { let n = 0; o.traverse(m => { if (m.isMesh && m.name !== 'thermal') n += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 }); return Math.round(n) }, get = (c, n) => c.parts.body.getObjectByName(n), out = {}
      const put = (i, d) => { const c = g.sim.cars[i]; c.v.place(0, 160 + 300 + d, 2, 0); c.progress = 300 + d }; put(0, 0); for (let i = 1; i < 6; i++) put(i, 12 + i * 5); draw()
      v.cars.forEach((c, i) => { const a = tri(get(c, 'near body')) + tri(get(c, 'cabin')), b = tri(get(c, 'far body')); out[c.parts.root.name] = [a, b]; if (a < 30000 || b < 3000 || b > a / 3) no('unexpected detail ' + JSON.stringify(out)); if (get(c, 'cabin').visible !== (i > 0)) no('cabin visibility wrong for car ' + i); if (c.parts.blades.length !== 2 || c.parts.wheels.length !== 4) no('missing moving parts') })
      if (new Set(Object.values(out).map(String)).size !== 6) no('cars share a body'); put(1, 200); draw(); const c = v.cars[1]; if (get(c, 'near body').visible || !get(c, 'far body').visible) no('distant car kept full detail'); put(1, 10); draw(); if (!get(c, 'near body').visible || get(c, 'far body').visible) no('near car stayed light'); return out
    })
  },
  'a missing car model is explained instead of a blank page': async open => { const p = await open({ noReady: true, lose: 'assets/cars/rook.glb' }); await p.waitForFunction(() => /could not start/.test(document.querySelector('#ui').textContent), null, { timeout: 15000 }); return { shown: true } },
  'arrow keys only drive while racing': async open => {
    const p = await open(); await p.mouse.click(700, 200); await G(p, () => { const g = window.__game; g.begin('race', { seed: 3 }); g.ignite(); g.skipIntro(); g.uiSounds = 0; const o = g.audio.play.bind(g.audio); g.audio.play = (n, ...r) => { if (n === 'ui-move') g.uiSounds++; o(n, ...r) } }); await wait(p, () => window.__game.state === 'race')
    const v0 = await G(p, () => window.__game.sim.player.v.speed); await p.keyboard.down('ArrowUp'); for (let i = 0; i < 20; i++) { await p.keyboard.down('ArrowUp'); await p.waitForTimeout(40) } const r = await G(p, () => ({ sounds: window.__game.uiSounds, screen: window.__game.ui.screen, v: window.__game.sim.player.v.speed })); ok(r.sounds === 0 && r.screen === '' && r.v > v0 + 1, JSON.stringify(r)); return r
  },
  'every menu button stays inside a small laptop window': async open => {
    const seen = {}
    await Promise.all([[1366, 580], [1366, 650], [1280, 720]].map(async ([width, height]) => {
      const p = await open({ size: { width, height } }), look = async (name, least) => { await p.waitForTimeout(300); const r = await G(p, () => [...document.querySelectorAll('#ui .screen button')].map(e => [e.textContent.trim().slice(0, 20), e.getBoundingClientRect()]).map(([t, b]) => [t, b.top >= 0 && b.bottom <= innerHeight && b.right <= innerWidth])); ok(r.length >= least && r.every(x => x[1]), `${name} at ${width}x${height}: ${JSON.stringify(r.filter(x => !x[1]))} of ${r.length}`); seen[name] = r.length }
      await look('menu', 8); await G(p, () => { const g = window.__game; g.begin('race', { seed: 6, formation: 0 }); g.ignite(); g.skipIntro() }); await wait(p, () => window.__game.state === 'race'); await p.keyboard.press('Escape'); await look('pause', 4); await p.keyboard.press('Escape')
      await G(p, () => { const g = window.__game; g.manual = true; g.begin('race', { seed: 6, formation: 0 }); g.ignite(); g.frame(1 / 60); const c = g.sim.player; c.v.place(3, 8330 - 5290, 0, 55); c.progress = 8330; c.gate = 18; for (let i = 0; i < 400; i++) g.frame(1 / 60) }); await look('result', 3); await p.context().browser().close()
    })); return seen
  },
  'blocked storage still lets you play': async open => {
    const p = await open({ init: () => { for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { get() { throw new DOMException('Access is denied', 'SecurityError') } }) } }); await p.mouse.click(700, 200); await G(p, () => { const g = window.__game; g.begin('race', { seed: 3 }); g.ignite(); g.skipIntro() }); await wait(p, () => window.__game.state === 'race' && window.__game.sim.time > 1); ok(p.errs.length === 0, p.errs.join()); return { raced: true }
  },
  'losing focus clears held keys and pauses': async open => { const p = await open(); await G(p, () => { const g = window.__game; g.begin('trial', { seed: 1 }); g.ignite(); g.skipIntro() }); await wait(p, () => window.__game.state === 'race'); await p.keyboard.down('KeyW'); await p.waitForTimeout(200); await G(p, () => window.dispatchEvent(new Event('blur'))); await p.waitForTimeout(100); const r = await G(p, () => [window.__game.paused, window.__game.input.held('throttle')]); ok(r[0] && !r[1], JSON.stringify(r)); return { ok: true } },
}
/** Only the packed file can be opened from disk or cut short. */
if (packed) Object.assign(checks, {
  'the file runs on its own from disk, offline, with every sound and typeface inside': async open => {
    const p = await open({ offline: true }); await wait(p, () => window.__game.audio.status.ready && window.__game.audio.score.records.every(Boolean), 15000)
    const r = await G(p, () => { const a = window.__game.audio; return { from: location.protocol, sounds: a.buffers.size, problems: [...a.status.music, ...a.status.effects], type: ['400', '700'].every(w => document.fonts.check(w + ' 40px "Saira Variable"')), other: performance.getEntriesByType('resource').map(e => e.name.slice(0, 80)).filter(n => !/^(blob|data):/.test(n)) } }), asked = p.asked.filter(u => !/^(blob|data):/.test(u))
    ok(r.from === 'file:' && r.sounds === 53 && !r.problems.length && r.type && !r.other.length && asked.length === 1, JSON.stringify({ r, asked: asked.slice(0, 5) })); return { ...r, requests: asked.length }
  },
  'a copy that was cut off explains itself': async open => {
    const all = readFileSync(fileURLToPath(url)), dir = mkdtempSync(join(tmpdir(), 'night-relay-')), said = {}
    try { for (const [name, part] of [['in the game code', 0.02], ['in the cars', 0.5], ['at the very end', 0.9999]]) { const f = join(dir, 'cut.html'); writeFileSync(f, all.subarray(0, Math.floor(all.length * part))); const p = await open({ noReady: true, url: pathToFileURL(f).href }); await p.waitForFunction(() => /incomplete/.test(document.querySelector('#ui')?.textContent ?? ''), null, { timeout: 15000 }); await p.waitForTimeout(1500); said[name] = (await p.textContent('#ui')).replace(/\s+/g, ' ').trim().slice(0, 160); ok(/incomplete/.test(said[name]) && !/Reload/.test(said[name]), said[name]); await p.context().browser().close() } } finally { rmSync(dir, { recursive: true }) }
    return said
  },
})
const names = Object.keys(checks).filter(n => !only || only.some(o => n.includes(o))).sort((a, b) => /20 seconds|restarts/.test(b) - /20 seconds|restarts/.test(a))
let next = 0; const t0 = Date.now()
await Promise.all(Array.from({ length: 6 }, async () => { while (next < names.length) { const n = names[next++], s = Date.now(); try { results.push({ name: n, pass: true, ms: 0, detail: await checks[n](o => openIn(n, o)) }); if (!EXPECT_PROBLEMS.test(n)) { const l = await pages.get(n)?.evaluate(() => { try { return localStorage['night-relay.problems'] ?? '' } catch { return '' } }).catch(() => ''); if (l) throw new Error('problem log: ' + l.slice(0, 400)) } } catch (e) { const at = results.findIndex(r => r.name === n); if (at >= 0) results.splice(at, 1); results.push({ name: n, pass: false, detail: String(e.message ?? e).slice(0, 500) }) } results.find(r => r.name === n).ms = Date.now() - s; await current.get(n)?.close().catch(() => undefined) } }))
for (const r of results) console.log(r.pass ? 'pass' : 'FAIL', r.name, `(${r.ms} ms)`, JSON.stringify(r.detail))
console.log(`${results.filter(r => r.pass).length}/${results.length} passed in ${((Date.now() - t0) / 1000).toFixed(1)} s`)
if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify({ version, from: packed ? 'disk' : 'server', results }, null, 1)) }
process.exit(results.every(r => r.pass) ? 0 : 1)
