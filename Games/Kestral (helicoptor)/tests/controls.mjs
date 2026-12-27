// npm run controls [-- file-or-url]   every combat control through real mouse and keyboard events
import { chromium } from 'playwright'
import { serve } from './server.mjs'
import assert from 'node:assert/strict'
import path from 'node:path'
const target = process.argv[2] ? (process.argv[2].includes('://') ? process.argv[2] : 'file://' + path.resolve(process.argv[2])) : await serve()
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }),
    errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)))
  await page.goto(target)
  await page.locator('#boot').waitFor({ state: 'detached', timeout: 60000 })
  const wait = (t) => page.waitForTimeout(t)
  await page.click('#m0')
  await page.mouse.move(640, 360)
  await wait(500)
  // hover in sight of the depot, looking straight at a tank
  const aim = () =>
    page.evaluate(() => {
      const k = window.kestrel,
        o = k.ops,
        u = o.battle.units.find((u) => u.goal && u.alive),
        c = k.stage.camera.position,
        m = u.mid
      o.aim.yaw = Math.atan2(-(m.x - c.x), -(m.z - c.z))
      o.aim.pitch = Math.atan2(m.y - c.y, Math.hypot(m.x - c.x, m.z - c.z))
    })
  await page.evaluate(() => {
    const k = window.kestrel,
      o = k.ops
    o.begin('light', 1, 2)
    const f = o.battle.player.f
    f.p.set(1700, k.land.map.height(1700, 1290) + 110, 1290)
    f.v.set(0, 0, 0)
    window.guard = setInterval(() => (o.battle.player.god = true), 30)
  })
  for (let i = 0; i < 12; i++) {
    await aim()
    await wait(80)
  }
  const get = (f) => page.evaluate(f)
  const p = () => get(() => { const b = window.kestrel.ops.battle, q = b.player, f = q.f; return { mine: b.shots.filter((s) => s.mine).length, rockets: q.rockets, missiles: q.missiles, flares: q.flares, locks: q.locks.length, heat: q.heat, x: f.p.x, y: f.p.y, z: f.p.z, vx: f.v.x, vz: f.v.z, boost: f.boost, view: window.kestrel.ops.view, yaw: window.kestrel.ops.aim.yaw, over: q.over, flying: b.rockets.filter((r) => r.mine && r.target).length } })
  const say = (t) => console.log('ok ', t)
  // aim
  let a = await p()
  await page.mouse.move(740, 360, { steps: 5 })
  await wait(120)
  let b = await p()
  assert(Math.abs(a.yaw - b.yaw) > 0.1, 'the mouse does not aim')
  say('mouse aims')
  await aim()
  await wait(150)
  // cannon
  await page.mouse.down()
  await wait(500)
  b = await p()
  assert(b.mine > 0 && b.heat > 0.02, 'the cannon is silent')
  await page.mouse.up()
  await wait(1400)
  b = await p()
  assert.equal(b.mine, 0, 'the cannon does not stop')
  say('left button fires and stops')
  // missiles, while the cannon is fired as well
  await aim()
  await wait(120)
  await page.mouse.down({ button: 'right' })
  await wait(900)
  b = await p()
  assert(b.locks > 0, 'no lock')
  const locks = b.locks
  await page.mouse.down()
  await wait(200)
  await page.mouse.up()
  b = await p()
  assert(b.locks > 0, 'firing the cannon dropped the lock')
  await page.mouse.up({ button: 'right' })
  await wait(250)
  b = await p()
  assert(b.missiles < 3.6 && b.locks === 0, 'the missiles did not leave')
  say('right button locks ' + locks + ' and releases')
  const key = async (code, ms) => {
    await page.keyboard.down(code)
    await wait(ms)
    const r = await p()
    await page.keyboard.up(code)
    return r
  }
  assert((await key('KeyE', 300)).rockets < 13, 'no rockets')
  assert((await key('KeyF', 120)).flares < 3, 'no flares')
  say('rockets and flares')
  a = await p()
  b = await key('Space', 900)
  assert(b.y > a.y + 4, 'no climb')
  a = await p()
  b = await key('KeyC', 700)
  await wait(100)
  assert((await p()).y < b.y + 6, 'no descent')
  for (const k of ['KeyW', 'KeyS', 'KeyA', 'KeyD']) {
    a = await p()
    b = await key(k, 900)
    assert(Math.hypot(b.vx - a.vx, b.vz - a.vz) > 4, k + ' does not push')
    await wait(500)
  }
  say('flying in all directions')
  await page.keyboard.down('ShiftLeft')
  b = await key('KeyW', 900)
  await page.keyboard.up('ShiftLeft')
  assert(b.boost < 0.95, 'no sprint')
  await get(() => (window.kestrel.ops.battle.player.drive = 1))
  assert((await key('KeyQ', 200)).over > 0, 'no overdrive')
  say('sprint and overdrive')
  for (const v of [1, 2, 0]) {
    assert.equal((await key('KeyV', 120)).view, v)
    await wait(120)
  }
  say('three cameras')
  await page.keyboard.press('Escape')
  await page.locator('#resume').waitFor()
  a = await p()
  await wait(400)
  assert.equal((await p()).z, a.z, 'the world moves on while paused')
  await page.locator('#resume').click()
  await wait(400)
  assert.equal(await page.locator('dialog[open]').count(), 0)
  await get(() => window.dispatchEvent(new Event('blur')))
  await page.locator('#exit').click()
  await page.locator('#missions').waitFor()
  say('pause, resume and abort')
  assert.deepEqual(errors, [])
  console.log('All controls passed')
} finally {
  await browser.close()
}
