// Genuine cockpit captures and a short clip from the running game, rendered deterministically in parallel browsers.
//   node scripts/captures.mjs [NightRelay.html | url] [outdir]    SIZE=1920x1080  CLIP=1
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { browser, target } from './target.mjs'
const url = target(process.argv[2]), out = process.argv[3] ?? 'captures', [w, h] = (process.env.SIZE ?? '1920x1080').split('x').map(Number); mkdirSync(out, { recursive: true })
const args = ['--use-angle=gl-egl', '--use-gl=angle', '--ignore-gpu-blocklist', '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit']
async function page(seed, difficulty = 'standard', size = { width: w, height: h }) {
  const b = await chromium.launch({ ...browser, headless: true, args }), p = await b.newPage({ viewport: size }); await p.addInitScript(() => localStorage.setItem('night-relay.settings', JSON.stringify({ version: 3, seenHints: ['drive', 'boost', 'recover', 'pulse'] })))
  await p.goto(url + '?dev=1'); await p.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 40000 })
  await p.evaluate(([seed, d]) => { const g = window.__game; g.manual = true; g.begin('race', { seed, substitute: true, difficulty: d }); g.ignite(); window.__until = (f, settle = 24, max = 170) => { const s = g.sim, ok = g.fastForward(q => f(q), max); for (let i = 0; i < settle; i++) g.frame(1 / 60); return [ok, +s.time.toFixed(2), Math.round(s.player.progress)] } }, [seed, difficulty]); return { b, p }
}
const shot = async (name, seed, f, o = {}) => { const { b, p } = await page(seed, o.d, o.size); const r = await p.evaluate(`window.__until(${f}, ${o.settle ?? 24})`); await p.waitForTimeout(150); await p.screenshot({ path: `${out}/${name}.png` }); console.log(name, JSON.stringify(r)); await b.close() }
const near = 'const n = s.cars.slice(1).some(c => { const d = c.progress - s.player.progress, l = Math.abs(c.v.loc.lat - s.player.v.loc.lat); return '
const all = [
  () => shot('01-ferry-terminal', 3, '(s) => s.phase === "racing" && s.player.progress > 20'),
  () => shot('02-beside-a-rival', 3, `(s) => { ${near} d > 2 && d < 11 && l > 2.2 && c.v.loc.lat > s.player.v.loc.lat }); return n && s.time > 3 }`),
  () => shot('03-tunnel', 3, '(s) => s.player.progress > 2560'),
  () => shot('04-incoming-lock', 5, '(s) => s.threat && s.threat.left < 1.42 && s.player.progress > 700', { settle: 8 }),
  () => shot('05-bridge', 3, '(s) => s.player.progress > 5980'),
  () => shot('06-harbor-split', 4, '(s) => s.player.progress > 3490'),
  () => shot('07-relay-cliffs', 3, '(s) => s.player.progress > 7930'),
  () => shot('09-thermal-visor', 3, '(s) => { if (s.player.progress > 6400 && s.player.visor.state !== "active" && s.tick % 60 === 0) { s.player.visor.state = "active"; s.player.energy = 90 } return s.player.progress > 6520 }', { settle: 40 }),
  () => shot('08-ultrawide', 3, '(s) => s.player.progress > 1180', { size: { width: 3440, height: 1440 } }),
]
const jobs = process.env.ONLY ? all.filter(j => process.env.ONLY.split(',').some(k => String(j).includes(k))) : all
let n = 0; const t0 = Date.now(); await Promise.all(Array.from({ length: 4 }, async () => { while (n < jobs.length) await jobs[n++]() }))
if (process.env.CLIP) { // The clip is split across browsers. Every part replays the same seeded race to its own start tick.
  const fps = 30, sec = Number(process.env.CLIP) > 1 ? Number(process.env.CLIP) : 14, parts = 6, per = Math.ceil(fps * sec / parts), from = Number(process.env.FROM ?? 15), dir = `${out}/.frames`; mkdirSync(dir, { recursive: true })
  await Promise.all(Array.from({ length: parts }, async (_, k) => { const { b, p } = await page(3, 'standard', { width: 1280, height: 720 }); await p.evaluate(([from, k, per]) => { const g = window.__game; const at = Math.round((from + 2.4) * 120) + k * per * 4; g.fastForward(q => q.tick >= at - 200); while (g.sim.tick < Math.round((from + 2.4) * 120) + k * per * 4) g.frame(4 / 120) }, [from, k, per]); for (let i = 0; i < per; i++) { await p.evaluate(() => window.__game.frame(4 / 120)); await p.screenshot({ path: `${dir}/${String(k * per + i).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 92 }) } await b.close() }))
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', `${dir}/%05d.jpg`, '-c:v', 'libx264', '-crf', '25', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${out}/night-relay-drive.mp4`]); rmSync(dir, { recursive: true })
}
console.log(((Date.now() - t0) / 1000).toFixed(1) + ' s')
