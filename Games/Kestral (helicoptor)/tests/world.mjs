import { chromium } from 'playwright'
import { serve } from './server.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
const root = '.cache/world-test'
execFileSync('node', ['node_modules/vite/bin/vite.js', 'build', '--outDir', root], {
  env: { ...process.env, VITE_CESIUM_ION_TOKEN: 'test-fixture', VITE_ION_IMAGERY_ID: '123' },
})
const url = await serve(root)
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'],
})
try {
  const page = await browser.newPage()
  const errors = []
  let tiles = 0,
    photos = 0,
    reject = false
  page.on('pageerror', (e) => {
    console.log(e)
    errors.push(e.message)
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.log(msg.text().slice(0, 200))
  })
  await page.route('**/*', async (route) => {
    const u = new URL(route.request().url())
    const p = u.pathname
    const json = (data) => route.fulfill({ json: data, headers: { 'access-control-allow-origin': '*' } })
    if (p.includes('/endpoint')) {
      if (p.includes('/1/'))
        return json({
          url: url + 'terrain/',
          accessToken: 'simulation',
          type: 'TERRAIN',
          attributions: [{ html: 'Simulated heights' }],
        })
      if (p.includes('/123/'))
        return json({
          type: 'IMAGERY',
          externalType: 'URL_TEMPLATE',
          options: { url: url + 'photo/{z}/{x}/{y}.jpg', maximumLevel: 14 },
          attributions: [{ html: 'Test only' }],
        })
      return route.fulfill({
        status: 403,
        body: 'No buildings in test',
        headers: { 'access-control-allow-origin': '*' },
      })
    }
    if (!u.href.startsWith(url)) return route.abort()
    if (p.endsWith('/layer.json'))
      return json({
        tiles: ['{z}/{x}/{y}.terrain'],
        format: 'heightmap-1.0',
        version: '1.0',
        maxzoom: 10,
        available: Array.from({ length: 11 }, (_, i) => [
          { startX: 0, startY: 0, endX: 2 ** (i + 1) - 1, endY: 2 ** i - 1 },
        ]),
      })
    if (p.endsWith('.terrain')) {
      tiles++
      if (reject) return route.abort()
      const buf = Buffer.alloc(65 * 65 * 2 + 2)
      for (let i = 0; i < 65 * 65; i++) buf.writeUInt16LE(5700, 2 * i)
      await new Promise((r) => setTimeout(r, 120))
      return route.fulfill({ body: buf, contentType: 'application/octet-stream' })
    }
    if (p.startsWith('/photo/')) {
      photos++
      return route.fulfill({ path: 'public/wachusett/4-5.jpg', contentType: 'image/jpeg' })
    }
    return route.continue()
  })
  await page.addInitScript(() => localStorage.setItem('kestrel.last', JSON.stringify({ what: 'lake' })))
  await page.goto(url + 'heli/')
  const click = (id) => page.locator(id).click()
  await page.locator('#boot').waitFor({ state: 'detached', timeout: 60000 })
  await click('#free')
  await click('#location')
  await click('#world')
  await page.waitForTimeout(3500)
  console.log(
    'Terrain requests',
    tiles,
    'imagery',
    photos,
    'notice',
    await page.locator('#error').textContent(),
  )
  assert(photos > 0 && tiles > 0)
  assert.equal(await page.locator('dialog[open]').count(), 0)
  await click('#fly')
  await page.waitForFunction(() => window.kestrel.screen === 'flight')
  await page.waitForTimeout(2800)
  assert.match(await page.locator('#credit').textContent(), /Test only/)
  assert.match(await page.locator('#hud').textContent(), /AGL FT109[0-9]/)
  await page.keyboard.press('p')
  await click('#places')
  reject = true
  await page.locator('#preset').selectOption('1')
  await click('#world')
  await page.locator('#error:not(:empty)').waitFor()
  await page.locator('#status').waitFor({ state: 'hidden' })
  assert.match(await page.locator('#error').textContent(), /unavailable/)
  await click('#lake')
  await page.waitForFunction(() => window.kestrel.screen === 'flight' && document.getElementById('status').hidden)
  await page.waitForTimeout(500)
  assert.equal(await page.locator('#credit').textContent(), '')
  assert.deepEqual(errors, [])
  console.log(
    'Mock ion terrain, imagery, missing buildings, rejected location change and offline recovery passed',
  )
} finally {
  await browser.close()
}
