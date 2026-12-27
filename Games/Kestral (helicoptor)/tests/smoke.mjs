import { chromium } from 'playwright'
import { serve } from './server.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const base = await serve(process.argv[2] || 'dist')
const out = process.argv[3] || 'evidence'
fs.mkdirSync(out, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'],
})
try {
  for (const path of ['', 'heli/']) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const errors = [],
      requests = [],
      external = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error' && msg.text().includes('WebGL')) errors.push(msg.text())
    })
    page.on('request', (r) => requests.push(r.url()))
    await page.route('**/*', (route) => {
      if (!route.request().url().startsWith(base)) {
        external.push(route.request().url())
        return route.abort()
      }
      return route.continue()
    })
    await page.addInitScript((practice) => {
      if (practice) localStorage.setItem('kestrel.last', JSON.stringify({ what: 'lake' }))
      const Context = window.AudioContext
      window.AudioContext = class extends Context {
        constructor(...args) {
          super(...args)
          window.audio = this
        }
      }
    }, !!path)
    const shot = (name) => page.screenshot({ path: out + '/' + name + '.jpg', quality: 95 })
    const text = (id) => page.locator(id).textContent()
    const click = (id) => page.locator(id).click()
    const press = (key) => page.keyboard.press(key)
    const delay = (t) => page.waitForTimeout(t)
    const flying = () => page.waitForFunction(() => window.kestrel.screen === 'flight' && document.getElementById('status').hidden, null, { timeout: 40000 })
    await page.goto(base + path)
    await page.locator('#boot').waitFor({ state: 'detached', timeout: 60000 })
    await click('#free')
    await page.locator('#fly').waitFor()
    await page.locator('#status').waitFor({ state: 'hidden' })
    await delay(550)
    if (!path) {
      assert.match(await text('#location'), /Wachusett/)
      await shot('welcome')
      await click('#fly')
      await flying()
      await delay(550)
      assert.match(await text('#credit'), /MassGIS/)
      assert.match(await text('#hud'), /HDG °32/)
      await press('u')
      await delay(380)
      await shot('wachusett')
      await press('c')
      await delay(1350)
      await shot('clear')
      await press('u')
      await press('p')
      await click('#places')
      await delay(450)
      await shot('locations')
      await click('#world')
      await page.locator('#error:not(:empty)').waitFor()
      assert.match(await text('#error'), /token|terrain/i)
      await click('#lake')
      await flying()
      await delay(450)
      assert.match(await text('#hud'), /HDG °0/)
      assert.equal(await text('#credit'), '')
      console.log('Real survey, credits, missing token and provider switch passed')
    } else {
      assert(!requests.some((u) => u.includes('/wachusett/')))
      await page.setViewportSize({ width: 390, height: 844 })
      await delay(450)
      await shot('phone')
      await page.setViewportSize({ width: 1366, height: 768 })
      await delay(260)
      await press('Enter')
      await flying()
      await delay(460)
      assert.equal(await page.evaluate(() => window.audio.state), 'running')
      await press('h')
      await delay(60)
      assert.match(await text('#hint'), /Slow down/)
      await press('f')
      await delay(380)
      assert(await page.evaluate(() => !!document.fullscreenElement))
      await press('f')
      await delay(150)
      await page.keyboard.down('ArrowRight')
      await delay(1200)
      await page.keyboard.up('ArrowRight')
      await press('Backquote')
      await delay(300)
      assert.match(await text('#debug'), /Forces/)
      await page.evaluate(() => window.dispatchEvent(new Event('blur')))
      assert.match(await text('dialog h2'), /Focus/)
      const old = await text('#debug')
      await delay(600)
      assert.equal(await text('#debug'), old)
      await press('p')
      await delay(250)
      assert.notEqual(await text('#debug'), old)
      await page.evaluate(() => window.dispatchEvent(new Event('gamepaddisconnected')))
      assert.match(await text('dialog h2'), /disconnected/)
      await click('#controls')
      await click('#bindraise')
      await press('i')
      assert.equal(await text('#bindraise'), 'I')
      await click('#defaults')
      await click('#close')
      await click('#settings')
      await page.locator('#quality').selectOption('1')
      await click('#save')
      await click('#resume')
      await press('Backquote')
      await delay(200)
      await page.keyboard.down('r')
      await delay(1350)
      await page.keyboard.up('r')
      await delay(250)
      assert.match(await text('#hud'), /HDG °0/)
      await press('p')
      await click('#places')
      await page.route('**/wachusett/manifest.json', (r) => r.abort())
      await click('#ma')
      await page.locator('#error:not(:empty)').waitFor()
      assert.equal(await page.locator('dialog[open]').count(), 1)
      await click('#lake')
      await delay(250)
      await page.context().setOffline(true)
      await page.keyboard.down('w')
      await delay(450)
      await page.keyboard.up('w')
      await delay(550)
      assert.doesNotMatch(await text('#hud'), /COL %43/)
      console.log(
        'Keyboard, resize, fullscreen, audio, focus, disconnect, calibration UI, reset, request rejection, offline play passed',
      )
    }
    assert.deepEqual(external, [])
    assert.deepEqual(errors, [])
    console.log('Verified', base + path, 'without external requests or script errors')
    await page.close()
  }
} finally {
  await browser.close()
}
