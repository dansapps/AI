// npm run ops [-- file-or-url]   flies the missions with a test pilot, four at a time and faster than life
import { chromium } from 'playwright'
import { serve } from './server.mjs'
import assert from 'node:assert/strict'
import path from 'node:path'
const target = process.argv[2] ? (process.argv[2].includes('://') ? process.argv[2] : 'file://' + path.resolve(process.argv[2])) : await serve()
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
})
// Recruit must be winnable by a simple pilot that may use its checkpoints; the endless mission must get harder until it ends
const run = async (mission, level) => {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } }),
    errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)))
  await page.goto(target)
  await page.addScriptTag({ path: 'tools/bot.js' })
  await page.locator('#boot').waitFor({ state: 'detached', timeout: 60000 })
  await page.click('#lv' + level)
  await page.click('#m' + mission)
  await page.evaluate(() => (window.B = bot({ speed: 9 })))
  await page.waitForFunction(() => !!window.B.end, null, { timeout: 80000, polling: 300 }).catch(() => {})
  const r = await page.evaluate(() => ({ end: window.B.end, log: window.B.log, lowest: Math.round(window.B.minHull) }))
  await page.close()
  return { mission, level, ...r, errors }
}
try {
  const all = await Promise.all([run(0, 0), run(1, 0), run(2, 0), run(3, 1)])
  for (const r of all) {
    console.log(r.end?.split(' | ').slice(0, 9).join(' | ') ?? 'not finished: ' + r.log.at(-1), '\n   ' + r.log.join('\n   '))
    assert.deepEqual(r.errors, [])
  }
  for (const r of all.slice(0, 3)) assert.match(r.end ?? '', /Mission complete/)
  assert.match(all[3].end ?? '', /Wave [1-9]/)
  console.log('All missions passed')
} finally {
  await browser.close()
}
