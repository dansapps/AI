import { serve } from './server.mjs'
import { chromium } from 'playwright'
import fs from 'node:fs'
const out = process.argv[2] || 'evidence'
fs.mkdirSync(out, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.on('pageerror', console.error)
  await page.goto(await serve())
  await page.locator('#boot').waitFor({ state: 'detached', timeout: 60000 })
  await page.locator('#free').click()
  await page.locator('#location').click()
  await page.waitForTimeout(500)
  const shot = async (name) => {
    await page.waitForTimeout(560)
    await page.screenshot({ path: out + '/' + name + '.jpg', quality: 95 })
  }
  await shot('globe')
  await page.locator('#lake').click()
  await page.locator('#fly').click()
  await page.waitForFunction(() => window.kestrel.screen === 'flight')
  await page.waitForTimeout(800)
  await page.keyboard.press('u')
  await shot('cockpit')
  for (const [x, y, name] of [
    [180, 176, 'chin'],
    [351, 34, 'side'],
    [549, 32, 'rear'],
    [-148, 100, 'copilot'],
  ]) {
    await page.mouse.dblclick(600, 420)
    await page.mouse.move(600, 420)
    await page.mouse.down()
    await page.mouse.move(600 + x, 420 + y, { steps: 10 })
    await page.mouse.up()
    await shot(name)
  }
  await page.mouse.dblclick(600, 420)
  for (const key of ['clear', 'chase', 'orbit']) {
    await page.keyboard.press('c')
    await shot(key)
  }
  await page.keyboard.press('p')
  await page.click('#exit')
  await page.click('#opt1')
  await shot('morning')
  await page.click('#opt1')
  await shot('noon')
} finally {
  await browser.close()
}
