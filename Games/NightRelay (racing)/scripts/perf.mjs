// Measured 60-second drive through traffic, rain and combat in the packed game.
//   node scripts/perf.mjs [NightRelay.html | url] [out.json]     SIZE=2560x1440  Q=high  SECONDS=60
import { chromium } from 'playwright'
import { execSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { browser, target } from './target.mjs'
const url = target(process.argv[2]), out = process.argv[3] ?? 'reports/perf.json', q = process.env.Q ?? 'high', secs = Number(process.env.SECONDS ?? 60)
const [w, h] = (process.env.SIZE ?? '2560x1440').split('x').map(Number)
const b = await chromium.launch({ ...browser, headless: true, args: ['--use-angle=gl-egl', '--use-gl=angle', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] })
const p = await b.newPage({ viewport: { width: w, height: h } }), errors = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)) })
await p.addInitScript(q => localStorage.setItem('night-relay.settings', JSON.stringify({ version: 3, quality: q, autoScale: false, uncapped: true })), q)
await p.goto(url + '?dev=1'); await p.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 60000 })
await p.evaluate(() => { const g = window.__game; g.begin('race', { seed: 3, substitute: true, difficulty: 'expert' }); g.ignite() }); await p.waitForTimeout(4000)
const r = await p.evaluate(async s => {
  const g = window.__game, T = g.view.pipe.timer; T.history.length = 0; g.frames.length = 0; const l0 = g.sim.time, long = []; const po = new PerformanceObserver(x => { for (const e of x.getEntries()) long.push(Math.round(e.duration)) }); try { po.observe({ entryTypes: ['longtask'] }) } catch { /* unsupported */ }
  await new Promise(k => setTimeout(k, s * 1000))
  const f = g.frames.slice().sort((a, b) => a - b), gpu = T.history.slice().sort((a, b) => a - b), at = (a, k) => +(a[Math.min(a.length - 1, Math.floor(a.length * k))] ?? NaN).toFixed(2), worst = f.slice(Math.floor(f.length * 0.99)), i = g.view.renderer.info, gl = g.view.renderer.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info')
  return { gpu: gl.getParameter(d.UNMASKED_RENDERER_WEBGL), resolution: `${g.view.pipe.w}x${g.view.pipe.h}`, renderScale: g.view.pipe.scale, preset: g.settings.quality, frames: f.length, simSeconds: +(g.sim.time - l0).toFixed(1), frameMedianMs: at(f, 0.5), frameP95Ms: at(f, 0.95), frameP99Ms: at(f, 0.99), fps1PercentLow: +(1000 / (worst.reduce((a, v) => a + v, 0) / worst.length)).toFixed(1), fpsMean: +(1000 * f.length / f.reduce((a, v) => a + v, 0)).toFixed(1), gpuMedianMs: at(gpu, 0.5), gpuP95Ms: at(gpu, 0.95), gpuPasses: Object.fromEntries(Object.entries(T.ms).map(([k, v]) => [k, +v.toFixed(3)])), drawCalls: i.render.calls, triangles: i.render.triangles, droppedSimSeconds: +g.loop.dropped.toFixed(3), longTasks: long.length, longestTaskMs: Math.max(0, ...long), textures: i.memory.textures, geometries: i.memory.geometries }
}, secs)
r.browser = b.version(); r.mode = 'headless Chrome, frame limit off'; r.errors = errors
try { r.driver = execSync('nvidia-smi --query-gpu=driver_version,name --format=csv,noheader').toString().trim() } catch { /* other GPU */ }
mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify(r, null, 1)); console.log(JSON.stringify(r, null, 1)); await b.close()
