// node tools/look.mjs [-q 1] [-s 1600x900] name:x,y,z,heading,pitch,fov,hour ...   pictures of the landscape
import { createServer } from 'vite'
import { chromium } from 'playwright'
const args = process.argv.slice(2),
  opt = (k, d) => {
    const i = args.indexOf(k)
    return i < 0 ? d : args.splice(i, 2)[1]
  }
const q = opt('-q', '1'),
  [w, h] = opt('-s', '1600x900').split('x').map(Number)
const server = await createServer({ server: { port: 0, hmr: false, watch: null }, logLevel: 'error' })
await server.listen()
const url = server.resolvedUrls.local[0]
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: w, height: h } })
let bad = 0,
  failed = false
page.on('console', (m) => {
  const t = m.text()
  if (/Failed to load|vite. Internal/.test(t) && !/favicon/.test(m.location().url)) failed = true
  if (m.type() === 'error' || /THREE|WebGL|GL_/.test(t)) if (bad++ < 6) console.log(t.slice(0, 1500))
})
page.on('pageerror', (e) => (failed = true) && console.log('ERROR', e.message, (e.stack || '').split('\n').slice(0, 5).join('\n')))
await page.goto(url + 'lab.html?q=' + q)
for (let i = 0; i < 150 && !failed; i++) {
  if (await page.evaluate(() => !!window.lab)) break
  await page.waitForTimeout(200)
}
if (failed || !(await page.evaluate(() => !!window.lab))) {
  console.log('the page did not start')
  await browser.close()
  process.exit(1)
}
for (const a of args) {
  const [name, rest] = a.split(':'),
    v = rest.split(',')
  const info = await page.evaluate(([x, y, z, yaw, pitch, fov, hour]) => window.lab.view(+x, +y, +z, +yaw, +pitch, +(fov || 60), 50, hour), v)
  await page.screenshot({ path: 'shots/' + name + '.png' })
  console.log(name, JSON.stringify(info))
}
await browser.close()
await server.close()
