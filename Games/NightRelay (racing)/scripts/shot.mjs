// Capture frames from the dev page on the real GPU.  node scripts/shot.mjs url outdir 'name::js' ...
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
const [url, out, ...steps] = process.argv.slice(2); mkdirSync(out, { recursive: true })
const [w, h] = (process.env.SIZE ?? '1600x900').split('x').map(Number)
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=gl-egl', '--use-gl=angle', '--ignore-gpu-blocklist', '--enable-gpu', '--disable-frame-rate-limit', '--disable-gpu-vsync', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] })
const p = await b.newPage({ viewport: { width: w, height: h } }), log = []
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') log.push(m.type() + ': ' + m.text().slice(0, 900)) }); p.on('pageerror', e => log.push('pageerror: ' + e.message + ' ' + (e.stack ?? '').split('\n').slice(1, 4).join(' ')))
const t0 = Date.now(); await p.goto(url)
try { await p.waitForFunction(() => document.title === 'ready' || document.documentElement.dataset.ready === '1', null, { timeout: 45000 }) } catch { log.push('not ready: ' + await p.title()) }
console.log('ready after', Date.now() - t0, 'ms')
for (const s of steps) { const i = s.indexOf('::'), name = s.slice(0, i), js = s.slice(i + 2); try { const r = await p.evaluate(js); if (r !== undefined) console.log(name, JSON.stringify(r)); if (!name.startsWith('-')) await p.screenshot({ path: `${out}/${name}.png` }) } catch (e) { log.push(name + ' failed: ' + String(e).slice(0, 400)) } }
console.log([...new Set(log)].slice(0, 14).join('\n')); await b.close()
