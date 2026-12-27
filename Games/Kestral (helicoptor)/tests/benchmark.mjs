import { serve } from './server.mjs'
import { chromium } from 'playwright'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: [
    '--no-sandbox',
    '--enable-gpu',
    '--use-angle=gl',
    '--ignore-gpu-blocklist',
    '--enable-precise-memory-info',
  ],
})
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
page.on('pageerror', console.error)
await page.addInitScript(() => localStorage.setItem('kestrel.last', JSON.stringify({ what: 'lake' })))
await page.goto(process.argv[2] || (await serve()))
await page.locator('#boot').waitFor({ state: 'detached', timeout: 60000 })
await page.click('#free')
await page.click('#fly')
await page.waitForFunction(() => window.kestrel.screen === 'flight')
console.log(
  await page.evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2')
    return [
      navigator.userAgent,
      gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
    ]
  }),
)
await page.waitForTimeout(2000)
await page.evaluate(() => {
  window.deltas = []
  window.memory = []
  let last = 0
  function measure(now) {
    if (last) deltas.push(now - last)
    last = now
    requestAnimationFrame(measure)
  }
  requestAnimationFrame(measure)
})
for (let i = 0; i < Number(process.env.SAMPLES || 60); i++) {
  await page.waitForTimeout(10000)
  console.log(
    i,
    await page.evaluate(() => {
      memory.push(Math.round(performance.memory.usedJSHeapSize / 1048576))
      return [
        deltas.length,
        ...[0.5, 0.95].map((f) => [...deltas].sort((a, b) => a - b)[Math.floor(f * deltas.length)]),
        memory.at(-1),
        document.getElementById('hud').textContent,
        document.querySelector('dialog[open] h2')?.innerText,
      ]
    }),
  )
  if (i % 10 === 9 && i < 59) {
    await page.keyboard.down('r')
    await page.waitForTimeout(1150)
    await page.keyboard.up('r')
  }
}
console.log(
  await page.evaluate(() => {
    deltas.sort((a, b) => a - b)
    return {
      frames: deltas.length,
      median: deltas[Math.floor(deltas.length / 2)],
      p95: deltas[Math.floor(deltas.length * 0.95)],
      memory,
    }
  }),
)
await browser.close()
