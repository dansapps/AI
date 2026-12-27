// node tools/play.mjs [-s 1600x900] [-e dist-url] '<async js with (page, shot, wait, ev)>'   drives the game in a real browser
import { createServer } from 'vite'
import { chromium } from 'playwright'
const args = process.argv.slice(2),
  opt = (k, d) => {
    const i = args.indexOf(k)
    return i < 0 ? d : args.splice(i, 2)[1]
  }
const [w, h] = opt('-s', '1600x900').split('x').map(Number)
let url = opt('-e', ''),
  server
if (!url) {
  server = await createServer({ server: { port: 0, hmr: false, watch: null }, logLevel: 'error' })
  await server.listen()
  url = server.resolvedUrls.local[0]
}
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--allow-file-access-from-files'] })
const page = await browser.newPage({ viewport: { width: w, height: h } })
let errors = 0
page.on('console', (m) => {
  if (/error|warning/i.test(m.type()) && !/GPU stall|AudioContext/.test(m.text()) && errors++ < 8) console.log('[' + m.type() + ']', m.text().slice(0, 700))
})
page.on('pageerror', (e) => errors++ < 8 && console.log('ERROR', e.message, (e.stack || '').split('\n').slice(1, 5).join('\n')))
await page.goto(url)
await page.addScriptTag({ path: 'tools/bot.js' })
const t0 = Date.now()
await page.waitForFunction(() => window.kestrel?.screen === 'title', null, { timeout: 50000 }).catch(() => console.log('no title'))
console.log('ready after', Date.now() - t0, 'ms')
const shot = (n) => page.screenshot({ path: 'shots/' + n + '.png' }),
  wait = (ms) => page.waitForTimeout(ms),
  ev = (f, a) => page.evaluate(f, a)
try {
  const r = await new Function('page', 'shot', 'wait', 'ev', 'return (async()=>{' + args[0] + '})()')(page, shot, wait, ev)
  if (r !== undefined) console.log(JSON.stringify(r, null, 1))
} catch (e) {
  console.log('FAILED', e.message)
}
console.log('errors', errors)
await browser.close()
await server?.close()
