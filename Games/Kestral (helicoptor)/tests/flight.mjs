import { serve } from './server.mjs'
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const out = process.argv[3] || 'evidence'
fs.mkdirSync(out, { recursive: true })
execFileSync('node', ['node_modules/tsx/dist/cli.mjs', 'tests/circuit.ts', out + '/route.json'])
const route = JSON.parse(fs.readFileSync(out + '/route.json'))
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, acceptDownloads: true })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.addInitScript(() => {
    localStorage.setItem('kestrel.last', JSON.stringify({ what: 'lake' }))
    const gp = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 8 }, () => ({ value: 0 })) }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [gp] })
    const raf = window.requestAnimationFrame.bind(window)
    window.index = 0
    window.stopAt = -1
    window.active = false
    window.requestAnimationFrame = (cb) => {
      if (cb.name !== window.fn && window.fn) return raf(cb)
      if (!window.fn) window.fn = cb.name
      return raf((now) => {
        if (!window.active) return cb(now)
        if (window.index >= window.stopAt) {
          window.resumeFrame = () => window.requestAnimationFrame(cb)
          return
        }
        if (window.index < 0) {
          window.index++
          cb(1000)
          return
        }
        const [tick, x, y, yaw, lift, hold] = window.frames[window.index++]
        Object.assign(gp.axes, { 0: x, 1: y })
        gp.buttons[4].value = Math.max(0, yaw)
        gp.buttons[5].value = Math.max(0, -yaw)
        gp.buttons[6].value = Math.max(0, -lift)
        gp.buttons[7].value = Math.max(0, lift)
        if (hold && !window.holding) {
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH' }))
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyH' }))
        }
        window.holding = hold
        cb(1000.00001 + ((tick + 4) * 1000) / 120)
      })
    }
  })
  await page.goto(process.argv[2] || (await serve()))
  await page.locator('#boot').waitFor({ state: 'detached', timeout: 60000 })
  await page.locator('#free').click()
  await page.locator('#fly').waitFor()
  await page.waitForTimeout(650)
  await page.screenshot({ path: out + '/menu.jpg', quality: 94 })
  await page.evaluate((frames) => {
    window.frames = frames
    document.getElementById('opt0').click()
    document.getElementById('fly').click()
  }, route)
  // the landscape takes a moment; the controlled clock starts with the flight
  await page.waitForFunction(() => window.kestrel.screen === 'flight' && document.getElementById('status').hidden, null, { timeout: 40000 })
  await page.keyboard.press('p')
  await page.locator('#restart').waitFor()
  await page.evaluate(() => {
    window.index = -1
    window.active = true
    document.getElementById('restart').click()
  })
  async function advance(t, name) {
    await page.evaluate((t) => {
      window.stopAt = t * 30
      if (window.resumeFrame) {
        const f = window.resumeFrame
        window.resumeFrame = null
        f()
      }
    }, t)
    await page.waitForFunction(() => !!window.resumeFrame, null, { polling: 50, timeout: 90000 })
    console.log(
      t,
      await page.locator('#hud').textContent(),
      await page.locator('dialog[open]').count(),
      errors,
    )
    assert.equal(await page.locator('dialog[open]').count(), 0)
    if (name) await page.screenshot({ path: out + '/' + name + '.jpg', quality: 94 })
  }
  await advance(1, 'pad')
  await page.keyboard.press('c')
  await page.keyboard.press('c')
  await advance(8, 'hover')
  await advance(37, 'bank')
  await page.keyboard.press('c')
  await page.keyboard.press('c')
  await advance(59, 'approach')
  await page.keyboard.press('c')
  await page.keyboard.press('c')
  await advance(72, 'flare')
  await advance(91, 'second-hover')
  await page.keyboard.press('c')
  await page.mouse.move(700, 390)
  await page.mouse.down()
  await page.mouse.move(598, 344, { steps: 5 })
  await page.mouse.up()
  await advance(99, 'low')
  await advance(108, 'landing')
  assert.match(await page.locator('#hud').textContent(), /GROUND/)
  await advance(124, 'departure')
  assert.doesNotMatch(await page.locator('#hud').textContent(), /GROUND/)
  await page.keyboard.press('p')
  const file = page.waitForEvent('download')
  await page.locator('#export').evaluate((e) => e.click())
  await (await file).saveAs(out + '/flight.csv')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
