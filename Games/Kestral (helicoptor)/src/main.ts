import { picker } from './picker'
import './style.css'
import {
  createIcons,
  Volume2,
  VolumeX,
  Keyboard,
  Settings2,
  ChevronDown,
  MapPin,
  Wind,
  Sunset,
  ArrowRight,
  Pause,
  PlaneTakeoff,
  Gauge,
  X,
  ArrowLeft,
} from 'lucide'
import { createView } from './view'
import { createStage } from './engine/stage'
import { hours } from './engine/sky'
import { ravenFjord, type Land } from './land'
import { loadModels } from './ops/models'
import { createSound } from './ops/sound'
import { createOps, nice, opsKeys, type OpsKeys, type OpsPrefs, type Ops, type Result } from './ops/game'
import { difficulties } from './ops/battle'
import { list } from './ops/missions'
import { step, start } from './physics'
import { hover } from './assist'
import { dt, kt, rad, limit } from './aircraft'
import { Pilot, defaults, settings } from './input'
import { practice, reservoir, type Provider } from './scenery'
import { sound } from './audio'
import { Telemetry } from './telemetry'
const $ = (id: string) => document.getElementById(id)!
const dialog = $('dialog') as HTMLDialogElement,
  canvas = $('sim') as HTMLCanvasElement
let menu = true,
  paused = false,
  overlay = true,
  muted = load('muted', false),
  debug = false,
  busy = false,
  dirty = true
const icons = () =>
  createIcons({
    icons: {
      Volume2,
      VolumeX,
      Keyboard,
      Settings2,
      ChevronDown,
      MapPin,
      Wind,
      Sunset,
      ArrowRight,
      Pause,
      PlaneTakeoff,
      Gauge,
      X,
      ArrowLeft,
    },
  })
let stage: ReturnType<typeof createStage>
try {
  stage = createStage(canvas)
} catch (error) {
  $('loadtext').textContent = 'WebGL 2 is required. Enable hardware acceleration and reload.'
  throw error
}
const view = createView(stage)
// Which screen is on: the title, the free-flight menu, a free flight, a mission
let screen: 'boot' | 'title' | 'home' | 'flight' | 'ops' = 'boot'
let ops: Ops | undefined,
  fjordLand: Land | undefined
const fight = createSound()
function load<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem('kestrel.' + key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}
function save(key: string, data: unknown) {
  try {
    localStorage.setItem('kestrel.' + key, JSON.stringify(data))
  } catch {}
}
const prefs = load('settings', settings()),
  pilot = new Pilot(prefs),
  log = new Telemetry()
const cfg = view.config,
  local = practice(view.local)
let area: Provider = local,
  ma: Provider | undefined,
  s = start(area, 0, -530),
  audio: ReturnType<typeof sound> | undefined
let last = 0,
  acc = 0,
  miss = 0,
  ph = 0,
  average = 16,
  slow = 0,
  fast = 0,
  warning = '',
  resetTrim = false
const prev = s.p.clone(),
  pq = s.q.clone()
const war: OpsPrefs & { level: number; music: number } = Object.assign(
  { sens: 1, invert: false, reduce: prefs.reduce, keys: { ...opsKeys }, fov: 62, level: 1, music: 0.5 },
  load('ops', {}),
)
war.keys = Object.assign({ ...opsKeys }, war.keys)
const labels = ['Start position', 'Time of day', 'Weather', 'Handling']
const choices = [
  ['Airborne', 'Helipad'],
  ['Morning', 'Noon', 'Golden hour', 'Dusk', 'Storm', 'Night'],
  ['Calm', 'Light breeze', 'Gusty'],
  ['Assisted', 'Manual'],
]
const options = load('options', [0, 2, 0, 0])
let auto = 1
let height = 244
let timer = 0
function hint(msg: string, time = 2800) {
  clearTimeout(timer)
  $('hint').textContent = msg
  $('hint').hidden = false
  timer = window.setTimeout(() => ($('hint').hidden = true), time)
}
function apply() {
  cfg.reduce = prefs.reduce
  cfg.fov = prefs.fov
  stage.cfg.quality = prefs.quality ? prefs.quality - 1 : auto
  stage.cfg.blur = !prefs.reduce
  war.reduce = prefs.reduce
  stage.resize()
  if (screen === 'flight') view.light(options[1], area, area === local)
  fight.volume(muted ? 0 : prefs.volume * 1.4, war.music)
  s.assisted = !options[3]
  save('settings', prefs)
  save('options', options)
  dirty = true
}
function home() {
  menu = true
  screen = 'home'
  $('title').hidden = true
  $('result').hidden = true
  showcase()
  paused = false
  pilot.clear()
  audio?.quiet()
  dialog.close()
  dirty = true
  $('sound').innerHTML = '<i data-lucide="' + (muted ? 'volume-x' : 'volume-2') + '"></i>'
  $('sound').title = muted ? 'Unmute sound' : 'Mute sound'
  $('location').querySelector('span')!.textContent = area.title
  $('desc').innerHTML =
    '<i data-lucide="map-pin"></i> ' +
    (area === fjordLand
      ? 'Mountains &nbsp;·&nbsp; Where the missions take place'
      : area === local
      ? 'New England &nbsp;·&nbsp; Local scenery'
      : area === ma
        ? 'Massachusetts &nbsp;·&nbsp; 10 km aerial survey'
        : 'Cesium World Terrain &nbsp;·&nbsp; Streaming')
  $('bar').innerHTML =
    labels
      .map(
        (v, i) =>
          '<button id="opt' +
          i +
          '"><i data-lucide="' +
          ['plane-takeoff', 'sunset', 'wind', 'gauge'][i] +
          '"></i><span><small>' +
          v +
          '</small>' +
          choices[i][options[i]] +
          '</span></button>',
      )
      .join('') + '<button id="fly">Fly <i data-lucide="arrow-right"></i></button>'
  labels.forEach(
    (_, i) =>
      ($('opt' + i).onclick = () => {
        if (i === 0 && area !== local)
          return hint('Checked ground starts are available at Practice Lake')
        options[i] = (options[i] + 1) % choices[i].length
        apply()
        home()
      }),
  )
  $('fly').onclick = fly
  icons()
  $('home').hidden = false
  $('flight').hidden = true
  $('debug').hidden = true
  $('credit').innerHTML = ''
}
function center() {
  cfg.yaw = cfg.pitch = 0
  cfg.distance = 12
  cfg.fov = prefs.fov
  cfg.reset = true
}
function resume() {
  if (s.crash) return fly()
  dialog.close()
  paused = false
  last = acc = 0
  prev.copy(s.p)
  pq.copy(s.q)
  pilot.clear()
  audio?.ctx.resume()
}
async function fly() {
  if (busy) return
  if (screen !== 'flight') {
    busy = true
    $('status').hidden = false
    $('status').textContent = 'Preparing ' + area.title + '…'
    await new Promise((r) => setTimeout(r, 40))
    try {
      await view.prepare(area, area === local)
    } finally {
      busy = false
      $('status').hidden = true
    }
    fight.quiet()
  }
  if (!audio)
    try {
      audio = sound()
    } catch {
      hint('Audio unavailable')
    }
  const [x, z, heading] = area.origin
  area.reset?.()
  if (!Number.isFinite(area.height(x, z))) return hint('Terrain not ready. Select the location again.')
  s = options[0] ? start(area, 0, 0, 0, 0) : start(area, x, z, height, 45 * kt, heading * rad)
  s.assisted = !options[3]
  menu = false
  log.log = []
  resetTrim = false
  miss = 0
  warning = ''
  const first = screen !== 'flight' || view.now !== area
  screen = 'flight'
  ops?.show(false)
  if (fjordLand) fjordLand.root.visible = false
  view.show(area)
  if (first) view.light(options[1], area, area === local)
  $('credit').innerHTML = area.credit
  $('home').hidden = true
  $('flight').hidden = false
  center()
  resume()
  hint(
    options[0]
      ? 'Hold W to lift off  ·  H to hold hover  ·  P for controls'
      : 'Arrows to steer  ·  W / S collective  ·  C camera  ·  P pause',
    4600,
  )
}
function panel(title: string, body: string, back = () => (menu || screen === 'title' ? dialog.close() : screen === 'ops' ? unhalt() : resume())) {
  dialog.innerHTML =
    '<h2>' + title + '<button id="close" aria-label="Close"><i data-lucide="x"></i></button></h2>' + body
  $('close').onclick = back
  if (!dialog.open) dialog.showModal()
  icons()
}
function pause(reason = 'Flight paused') {
  if (screen === 'ops') return halt(reason)
  if (menu || busy) return
  paused = true
  pilot.clear()
  audio?.quiet()
  $('hint').hidden = true
  panel(
    reason,
    '<p>' +
      area.title +
      ' &nbsp; / &nbsp; ' +
      choices[3][options[3]] +
      '</p><div class="actions"><button id="resume" class="primary">' +
      (s.crash ? 'Restart' : 'Resume') +
      '</button><button id="places">Location</button><button id="controls">Controls</button><button id="settings">Flight settings</button><button id="export">Export telemetry</button><button id="restart">Reset flight</button><button id="exit">Main menu</button></div>',
  )
  $('resume').onclick = resume
  $('restart').onclick = fly
  $('places').onclick = locations
  $('settings').onclick = setup
  $('controls').onclick = bindings
  $('export').onclick = () => log.download()
  $('exit').onclick = home
}
function back() {
  if (busy) return
  if (screen === 'ops') return halt()
  if (screen === 'title') return dialog.close()
  if (menu) dialog.close()
  else pause()
}
const select = (key: string, label: string, items: string[], value: number) =>
  '<label>' +
  label +
  '<select id="' +
  key +
  '">' +
  items
    .map(
      (v, i) => '<option value="' + i + '" ' + (value === i ? 'selected' : '') + '>' + v + '</option>',
    )
    .join('') +
  '</select></label>'
const range = (key: string, label: string, min: number, max: number, value: number, step = 1) =>
  '<label>' +
  label +
  '<input id="' +
  key +
  '" type="range" min="' +
  min +
  '" max="' +
  max +
  '" value="' +
  value +
  '" step="' +
  step +
  '"></label>'
const value = (id: string) => +($(id) as HTMLInputElement).value
function setup() {
  panel(
    'Flight settings',
    labels.map((v, i) => (i ? select('set' + i, v, choices[i], options[i]) : '')).join('') +
      select('quality', 'Graphics', ['Auto', 'Low', 'High', 'Ultra'], prefs.quality) +
      range('fov', 'Field of view', 45, 95, prefs.fov) +
      select('reduce', 'Motion', ['Normal', 'Reduced'], Number(prefs.reduce)) +
      range('vol', 'Volume', 0, 1, prefs.volume, 0.01) +
      range('mus', 'Music', 0, 1, war.music, 0.01) +
      range('sens', 'Mouse speed', 0.2, 3, war.sens, 0.05) +
      select('inv', 'Vertical aim', ['Normal', 'Inverted'], Number(war.invert)) +
      select('mute', 'Audio', ['On', 'Muted'], Number(muted)) +
      '<button class="primary" id="save">Apply settings</button>',
    back,
  )
  $('save').onclick = () => {
    for (let i = 1; i <= 3; i++) options[i] = value('set' + i)
    prefs.quality = value('quality')
    prefs.fov = value('fov')
    prefs.reduce = !!value('reduce')
    prefs.volume = value('vol')
    muted = !!value('mute')
    war.music = value('mus')
    war.sens = value('sens')
    war.invert = !!value('inv')
    save('ops', war)
    save('muted', muted)
    apply()
    if (screen === 'title') title()
    else if (menu) home()
    else pause()
  }
}
function pads() {
  try {
    return Array.from(navigator.getGamepads())
  } catch {
    return []
  }
}
function bindings() {
  const b = prefs.bindings
  panel(
    'Flight controls',
    '<p>Select a binding, then press a key. Shift + trim clears trim. Hold reset for one second.</p><div class="bindings">' +
      Object.entries(b)
        .map(
          ([k, v]) =>
            '<label>' +
            k.replace(/[A-Z]/g, (x) => ' ' + x.toLowerCase()) +
            '<button id="bind' +
            k +
            '">' +
            v.replace('Key', '') +
            '</button></label>',
        )
        .join('') +
      '</div><p>Drag to look, scroll to zoom and double-click to center. Use the left stick for cyclic, triggers for collective, shoulders for pedals and right stick to look.</p><details><summary>Gamepad and joystick calibration</summary>' +
      range('dead', 'Dead zone', 0, 0.45, prefs.dead, 0.01) +
      range('curve', 'Response curve', 0.6, 3, prefs.curve, 0.05) +
      Object.entries(prefs.axes)
        .map(
          ([k, c]) =>
            '<label>' +
            k +
            '<span><input aria-label="Device" type="number" min="0" max="7" id="device' +
            k +
            '" value="' +
            c.device +
            '"> <input aria-label="Axis" type="number" min="-1" max="30" id="axis' +
            k +
            '" value="' +
            c.axis +
            '"> <input id="inv' +
            k +
            '" type="checkbox" ' +
            (c.invert ? 'checked' : '') +
            '> Invert</span></label>',
        )
        .join('') +
      '<p>Device and axis numbers start at 0. Use −1 for default buttons. Center sticks, start calibration, then move each axis through its full range over five seconds.</p><button id="cal">Calibrate</button><button id="savepad">Save axes</button></details><button id="defaults">Restore defaults</button>',
    back,
  )
  for (const k in b)
    $('bind' + k).onclick = () => {
      $('bind' + k).textContent = 'Press key'
      window.addEventListener(
        'keydown',
        (e) => {
          e.preventDefault()
          e.stopImmediatePropagation()
          const other = Object.keys(b).find((a) => b[a] === e.code)
          if (other) b[other] = b[k]
          b[k] = e.code
          save('settings', prefs)
          bindings()
        },
        { once: true, capture: true },
      )
    }
  function storeAxes() {
    prefs.dead = value('dead')
    prefs.curve = value('curve')
    for (const [k, c] of Object.entries(prefs.axes)) {
      c.axis = value('axis' + k)
      c.device = value('device' + k)
      c.invert = ($('inv' + k) as HTMLInputElement).checked
    }
    save('settings', prefs)
  }
  $('savepad').onclick = () => {
    storeAxes()
    $('savepad').textContent = 'Saved'
  }
  $('cal').onclick = () => {
    storeAxes()
    const game = pads()
    if (!game.some(Boolean)) {
      $('cal').textContent = 'Connect a controller and press a button'
      return
    }
    const btn = $('cal')
    btn.textContent = 'Move all axes…'
    for (const c of Object.values(prefs.axes)) {
      const v = game[c.device]?.axes[c.axis]
      if (v !== undefined) c.min = c.max = c.center = v
    }
    const id = setInterval(() => {
      const p = pads()
      for (const c of Object.values(prefs.axes)) {
        const v = p[c.device]?.axes[c.axis]
        if (v !== undefined) {
          c.min = Math.min(c.min, v)
          c.max = Math.max(c.max, v)
        }
      }
    }, 30)
    setTimeout(() => {
      clearInterval(id)
      for (const c of Object.values(prefs.axes))
        if (c.max - c.min < 0.2) {
          c.min = -1
          c.max = 1
          c.center = 0
        }
      save('settings', prefs)
      btn.textContent = 'Calibration saved'
    }, 5000)
  }
  $('defaults').onclick = () => {
    prefs.bindings = { ...defaults }
    prefs.axes = settings().axes
    prefs.dead = 0.09
    prefs.curve = 1.45
    save('settings', prefs)
    bindings()
  }
}
type Place = [string, number, number, number]
const starts: Place[] = [
  ['Wachusett Reservoir', 42.372, -71.741, 32],
  ['Boston Harbor', 42.35, -71.015, 280],
  ['Cape Cod Canal', 41.759, -70.603, 235],
  ['White Mountains', 44.231, -71.391, 20],
  ['Swiss Alps', 46.526, 7.98, 140],
  ['Kauaʻi coast', 22.197, -159.644, 240],
]
let recent = load<Place[]>('recent', []),
  favorites = load<Place[]>('favorites', [])
async function change(what: string, place?: Place, feet = 800) {
  if (busy) return
  busy = true
  $('status').hidden = false
  $('status').textContent = 'Checking terrain…'
  const msg = dialog.open ? $('error') : null
  if (msg) msg.textContent = 'Checking terrain…'
  try {
    const next =
      what === 'lake'
        ? local
        : what === 'ma'
          ? (ma ??= await reservoir())
          : what === 'fjord'
            ? fjordLand!
            : await (await import('./world')).world(place![1], place![2], place![3], feet * 0.3048)
    if (area !== local && area !== ma && area !== fjordLand) {
      view.scene.remove(area.root)
      area.dispose?.()
    }
    const other = area !== next
    if (other) area.root.visible = false
    area = next
    if (!area.root.parent) view.scene.add(area.root)
    area.root.visible = false
    if (!menu && other) screen = 'home'
    if (place) {
      area.title = place[0]
      recent = [place, ...recent].slice(0, 4)
      save('recent', recent)
    }
    height = area === local ? 244 : area === ma ? 244 : Math.max(feet * 0.3048, area.origin[3] || 0)
    options[0] = 0
    save('last', { what, place, feet })
    busy = false
    save('options', options)
    if (menu) home()
    else {
      fly()
      if (!document.hasFocus() || document.hidden) pause('Focus lost')
    }
  } catch (e) {
    if (msg) msg.textContent = String(e)
    else hint(String(e), 6000)
  } finally {
    busy = false
    $('status').hidden = true
  }
}
function locations() {
  const places = starts.concat(favorites, recent)
  panel(
    'Choose location',
    '<div class="actions"><button id="lake">Practice Lake</button><button id="ma">Wachusett · local</button><button id="fjord">Raven Fjord</button></div><p>Practice Lake has two helipads. Wachusett covers 10 km of Massachusetts with USGS elevation and 2021 MassGIS aerials.</p><details open><summary>World · Cesium ion</summary><canvas id="globe" width="560" height="230"></canvas><select id="preset">' +
      places
        .map(
          ([name], i) =>
            '<option value="' +
            i +
            '">' +
            (i < 6 ? '' : i < 6 + favorites.length ? '★ ' : 'Recent · ') +
            name +
            '</option>',
        )
        .join('') +
      '</select><div class="coords">' +
      ['Latitude', 'Longitude', 'Heading °', 'Height ft']
        .map(
          (v, i) =>
            '<label>' +
            v +
            '<input id="c' +
            i +
            '" type="number" step="any" value="' +
            [42.372, -71.741, 32, 800][i] +
            '"></label>',
        )
        .join('') +
      '</div><div class="actions"><button id="favorite">Save favorite</button><button id="world">Load world</button></div><p>World needs a configured ion token and network access. Starts are checked for terrain clearance.</p></details><p id="error"></p>',
    back,
  )
  $('lake').onclick = () => change('lake')
  $('ma').onclick = () => change('ma')
  $('fjord').onclick = () => change('fjord')
  const draw = picker(
    $('globe') as HTMLCanvasElement,
    $('c0') as HTMLInputElement,
    $('c1') as HTMLInputElement,
  )
  $('preset').onchange = () => {
    places[value('preset')]
      .slice(1)
      .forEach((n, i) => (($('c' + i) as HTMLInputElement).value = String(n)))
    draw()
  }
  const place = (): Place => {
    let a = limit(value('c0'), -85, 85),
      b = limit(value('c1'), -180, 180)
    return [
      places.find((p) => p[1] === a && p[2] === b)?.[0] ?? a.toFixed(3) + '°, ' + b.toFixed(3) + '°',
      a,
      b,
      value('c2'),
    ]
  }
  $('favorite').onclick = () => {
    favorites = [place(), ...favorites].slice(0, 12)
    save('favorites', favorites)
    locations()
  }
  $('world').onclick = () => change('world', place(), limit(value('c3'), 150, 15000))
}
$('back').onclick = title
$('pause').onclick = () => pause()
$('gear').onclick = setup
$('keys').onclick = bindings
$('sound').onclick = () => {
  muted = !muted
  save('muted', muted)
  home()
}
$('location').onclick = locations
dialog.oncancel = (e) => {
  e.preventDefault()
  if (!busy) $('close').click()
}
onkeydown = (e) => {
  if (screen === 'ops') return opsKey(e)
  if (e.ctrlKey || e.metaKey || e.altKey || busy || screen !== 'flight' && screen !== 'home') return
  if (menu) {
    if (!dialog.open && e.code === 'Enter' && document.activeElement === document.body) fly()
    return
  }
  const b = prefs.bindings,
    k = e.code
  if (paused) {
    if (k === b.pause && !e.repeat) resume()
    return
  }
  if (Object.values(b).includes(k) || k === 'Escape') e.preventDefault()
  if (e.repeat) return
  pilot.down.add(k)
  if (k === b.camera) {
    cfg.mode = (cfg.mode + 1) % 4
    center()
    if (overlay) hint(['Cockpit', 'Clear view', 'Chase', 'Orbit'][cfg.mode], 1100)
  }
  if (k === b.overlays) {
    overlay = !overlay
    $('hint').hidden = true
    $('touch').hidden = !overlay
  }
  if (k === b.hover) hint(hover(s))
  if (k === b.pause || k === 'Escape') pause()
  if (k === b.fullscreen)
    (document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen()
    ).catch(() => hint('Fullscreen unavailable'))
  if (k === b.trim) {
    resetTrim = e.shiftKey
    if (!resetTrim) for (const key of ['bank', 'pitch', 'pedal'] as const) s.trim[key] = s.actual[key]
    hint(resetTrim ? 'Clearing trim' : 'Trim captured')
  }
  if (k === 'Backquote') debug = !debug
}
onkeyup = (e) => {
  pilot.down.delete(e.code)
  ops?.down.delete(e.code)
}
onblur = () => {
  if (!paused && screen !== 'boot') pause('Focus lost')
}
document.onvisibilitychange = () => {
  if (document.hidden && !paused) pause('Tab hidden')
}
ongamepaddisconnected = () => pause('Controller disconnected')
canvas.onpointerdown = (e) => {
  if (screen === 'ops') return opsButton(e, true)
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointerup = (e) => {
  if (screen === 'ops') opsButton(e, false)
}
canvas.oncontextmenu = (e) => e.preventDefault()
canvas.onpointermove = (e) => {
  if (screen === 'ops') {
    if (!paused && (document.pointerLockElement === canvas || free)) ops?.look(e.movementX, e.movementY)
    return
  }
  if (e.buttons && !paused) {
    cfg.yaw -= e.movementX * 0.004
    cfg.pitch = limit(cfg.pitch - e.movementY * 0.004, -1.18, 1.41)
  }
}
canvas.onwheel = (e) => {
  e.preventDefault()
  if (screen !== 'flight') return
  if (cfg.mode < 2) cfg.fov = limit(cfg.fov + e.deltaY * 0.025, 40, 98)
  else cfg.distance = limit(cfg.distance + e.deltaY * 0.012, 7.4, 45)
}
canvas.ondblclick = () => screen === 'flight' && center()
if (navigator.maxTouchPoints) {
  for (const k of ['bank', 'pedal'] as const) {
    const pad = document.createElement('div')
    pad.textContent = k === 'bank' ? 'Cyclic' : 'Lift / yaw'
    $('touch').append(pad)
    const vertical = k === 'bank' ? 'pitch' : 'collective'
    pad.onpointerdown = (e) => pad.setPointerCapture(e.pointerId)
    pad.onpointermove = (e) => {
      if (!pad.hasPointerCapture(e.pointerId)) return
      const r = pad.getBoundingClientRect()
      pilot.touch[k] = limit(1 - (2 * (e.clientX - r.left)) / r.width)
      pilot.touch[vertical] = limit((k === 'bank' ? -1 : 1) * (1 - (2 * (e.clientY - r.top)) / r.height))
    }
    pad.onlostpointercapture = () => {
      pilot.touch[k] = pilot.touch[vertical] = 0
    }
  }
}
function hud() {
  const vals = [
    s.air.length() / kt,
    Math.hypot(s.v.x, s.v.z) / kt,
    Math.round((360 - s.e.y / rad) % 360) % 360,
    Math.max(0, s.agl - 1.22) / 0.3048,
    s.v.y * 196.85,
    s.rpm,
    s.engine / 3100,
    s.actual.collective * 100,
  ]
  $('hud').hidden = $('pause').hidden = !overlay
  const x = s.v.x * Math.cos(s.e.y) - s.v.z * Math.sin(s.e.y),
    z = s.v.z * Math.cos(s.e.y) + s.v.x * Math.sin(s.e.y)
  $('hud').innerHTML =
    (vals[1] < 15
      ? '<div class="drift"><b style="transform:translate(' +
        limit(x * 4, -15, 15) +
        'px,' +
        limit(z * 4, -15, 15) +
        'px)"></b></div>'
      : '') +
    vals
      .map(
        (v, i) =>
          '<div><small>' +
          ['AIR KT', 'GS KT', 'HDG °', 'AGL FT', 'VS FPM', 'RPM', 'TQ %', 'COL %'][i] +
          '</small>' +
          Math.round(v) +
          '</div>',
      )
      .join('') +
    '<em>' +
    (s.hold ? 'HOLD' : s.contacts ? 'GROUND' : s.assisted ? 'ASSIST' : 'MANUAL') +
    '</em>'
}
addEventListener('resize', () => {
  stage.resize()
  dirty = true
})
// The machine and the fjord behind the menus
function showcase() {
  view.show(undefined)
  if (!fjordLand || !ops) return
  fjordLand.root.visible = true
  ops.stop()
  ops.show(true)
  if (!stage.lit || stage.mood !== hours.first) stage.hour(hours.first)
  fjordLand.enter(stage)
  stage.post.cut()
}
function tempo(delta: number) {
  average += 0.035 * (delta * 1000 - average)
  if (prefs.quality) return
  slow = average > 26 ? slow + delta : 0
  fast = average < 18 ? fast + delta : 0
  if ((slow > 3 && auto > 0) || (fast > 14 && auto < 1)) {
    auto = slow > 3 ? 0 : 1
    stage.cfg.quality = auto
    stage.resize()
    slow = fast = 0
  }
}
function frame(now: number) {
  requestAnimationFrame(frame)
  stage.cfg.blur = (screen === 'ops' || screen === 'flight') && !prefs.reduce
  if (screen === 'boot' || (paused && !dirty)) {
    last = 0
    return
  }
  dirty = false
  const delta = last ? Math.min(0.25, (now - last) * 0.001) : 0
  last = now
  if (screen !== 'flight') {
    if (!paused && delta) tempo(delta)
    if (screen === 'ops') {
      if (!paused) ops!.frame(delta)
    } else ops!.parade(Math.min(delta, 0.05), now * 0.001)
    stage.begin(paused ? 0 : delta, now * 0.001)
    fjordLand!.frame(stage)
    stage.render(delta, ops!.render)
    return
  }
  if (!menu && !paused) {
    const before = performance.now()
    const message = area.update?.(s, stage.cfg.quality) ?? ''
    if (area.rotation) {
      prev.copy(s.p)
      pq.copy(s.q)
      cfg.reset = true
      area.rotation = undefined
    }
    if (area.draw) {
      area.draw(view.camera, view.renderer, stage.cfg.quality)
      if ($('credit').dataset.rendered !== area.credit) {
        $('credit').innerHTML = area.credit
        $('credit').dataset.rendered = area.credit
      }
    }
    if (message && message !== warning) {
      warning = message
      hint(message, 5500)
    }
    if (message.startsWith('Stop')) {
      pause('Terrain unavailable')
      $('resume').textContent = 'Retry terrain'
      return
    }
    const edge = area.extent - Math.max(Math.abs(s.p.x), Math.abs(s.p.z))
    if (edge < 35) {
      pause('Coverage limit reached')
      $('resume').textContent = 'Restart flight'
      $('resume').onclick = fly
      return
    }
    if (edge < 350 && now > ph + 80) hint('Coverage edge · ' + Math.round(edge) + ' m')
    acc += Math.min(0.125, delta)
    miss += Math.max(0, delta - 0.125)
    const games = pads(),
      gp = games[0]
    if (gp) {
      const stick = (i: number) => (Math.abs(gp.axes[i]) > 0.15 ? gp.axes[i] : 0)
      cfg.yaw -= stick(2) * delta * 2
      cfg.pitch = limit(cfg.pitch - stick(3) * delta * 2, -1.18, 1.41)
    }
    while (acc >= dt) {
      prev.copy(s.p)
      pq.copy(s.q)
      if (resetTrim) for (const k of ['bank', 'pitch', 'pedal'] as const) s.trim[k] *= 0.975
      const grounded = s.contacts > 0
      step(s, pilot.read(s, games), area, options[2])
      log.record(s)
      acc -= dt
      if (!grounded && s.contacts && s.arrival && overlay) hint(s.arrival, 1600)
      if (pilot.held >= 1) {
        fly()
        break
      }
      if (s.crash) {
        pause(s.crash)
        break
      }
    }
    const cpu = performance.now() - before
    tempo(delta)
    if (now > ph + 80) {
      ph = now
      hud()
      $('debug').hidden = !debug
      if (debug) $('debug').textContent = log.debug(s, average, cpu, miss, area.title + ' ' + warning)
      if (!paused) audio?.update(s, cfg.mode, muted ? 0 : prefs.volume)
    }
  }
  view.render(s, area, prev, pq, acc / dt, delta)
  stage.begin(paused ? 0 : delta, s.tick / 120)
  stage.render(delta)
}
// ---- missions
let picked = 0,
  free = false,
  lastRun: { id: string; level: number } | undefined
function title() {
  menu = true
  screen = 'title'
  paused = false
  dialog.close()
  document.exitPointerLock?.()
  document.body.classList.remove('fight')
  audio?.quiet()
  for (const id of ['home', 'flight', 'result']) $(id).hidden = true
  $('debug').hidden = true
  $('credit').innerHTML = ''
  $('title').hidden = false
  showcase()
  $('tsound').innerHTML = '<i data-lucide="' + (muted ? 'volume-x' : 'volume-2') + '"></i>'
  $('tsound').title = muted ? 'Unmute sound' : 'Mute sound'
  $('tlevel').innerHTML = difficulties
    .map((d, i) => '<button role="radio" id="lv' + i + '" aria-checked="' + (i === war.level) + '">' + d.name + '</button>')
    .join('')
  difficulties.forEach(
    (_, i) =>
      ($('lv' + i).onclick = () => {
        war.level = i
        save('ops', war)
        title()
      }),
  )
  $('missions').innerHTML =
    list
      .map((m, i) => {
        const b = load<{ score: number; rank: string; done: boolean; wave: number } | null>('best.' + m.id + '.' + war.level, null)
        return (
          '<button id="m' + i + '">' + (b?.rank ? '<span class="rank">' + b.rank + ' · ' + b.score.toLocaleString('en-US') + '</span>' : '') +
          '<small>' + m.place + '</small><strong>' + m.name + '</strong></button>'
        )
      })
      .join('') + '<button id="free" class="free"><small>No enemies</small><strong>Free flight</strong></button>'
  const show = (i: number) => {
    picked = i
    const m = list[i]
    $('tplace').textContent = m ? 'MISSION ' + (i + 1) + ' · ' + m.place.toUpperCase() : 'NO ENEMIES'
    $('tname').textContent = m ? m.name : 'Free flight'
    $('tblurb').textContent = m ? m.blurb : 'The original simulator with its full flight model, on the lake, over Massachusetts or here in the fjord.'
  }
  list.forEach((_, i) => {
    const b = $('m' + i)
    b.onmouseenter = b.onfocus = () => show(i)
    b.onclick = () => mission(list[i].id)
  })
  $('free').onmouseenter = $('free').onfocus = () => show(9)
  $('free').onclick = () => void entry()
  show(picked)
  icons()
  dirty = true
}
let entered = false
async function entry() {
  home()
  if (entered) return
  entered = true
  const saved = load<{ what: string; place?: Place; feet?: number }>('last', { what: 'ma' })
  if (saved.what !== 'lake') await change(saved.what, saved.place, saved.feet)
}
function grab() {
  free = false
  try {
    const r = canvas.requestPointerLock({ unadjustedMovement: false }) as unknown as Promise<void> | undefined
    r?.catch?.(() => (free = true))
  } catch {
    free = true
  }
}
function mission(id: string, retry = false) {
  if (!ops) return
  void fight.start().then(() => fight.volume(muted ? 0 : prefs.volume * 1.4, war.music))
  menu = false
  paused = false
  screen = 'ops'
  dialog.close()
  $('title').hidden = $('result').hidden = $('hint').hidden = true
  $('flight').hidden = true
  document.body.classList.add('fight')
  view.show(undefined)
  fjordLand!.root.visible = true
  ops.show(true)
  lastRun = { id, level: war.level }
  if (retry) ops.retry()
  else ops.begin(id, war.level)
  grab()
  last = 0
}
function halt(reason = 'Paused') {
  if (!ops || ops.phase === 'off' || busy) return
  paused = true
  ops.release()
  fight.quiet()
  document.exitPointerLock?.()
  const m = list.find((k) => k.id === ops!.mission?.id)
  panel(
    reason,
    '<p>' + (m?.name ?? '') + ' &nbsp; / &nbsp; ' + difficulties[ops.level].name +
      '</p><div class="actions"><button id="resume" class="primary">Resume</button><button id="check">Restart from checkpoint</button><button id="again">Restart mission</button><button id="controls">Controls</button><button id="settings">Settings</button><button id="exit">Abort mission</button></div>',
    unhalt,
  )
  $('resume').onclick = unhalt
  $('check').onclick = () => mission(ops!.mission!.id, true)
  $('again').onclick = () => mission(ops!.mission!.id)
  $('controls').onclick = opsBindings
  $('settings').onclick = setup
  $('exit').onclick = title
}
function unhalt() {
  dialog.close()
  paused = false
  last = 0
  ops?.release()
  void fight.ctx?.resume()
  grab()
}
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && screen === 'ops' && !paused && !free && ops && ops.phase !== 'off') halt()
})
function opsButton(e: PointerEvent, on: boolean) {
  if (!ops || paused) return
  if (on && document.pointerLockElement !== canvas && !free) grab()
  if (e.button === 0 || (on ? e.buttons & 1 : false)) ops.mouse.fire = on ? !!(e.buttons & 1) : false
  if (e.button === 2) {
    if (!on && ops.mouse.lock) ops.mouse.loose = true
    ops.mouse.lock = on
  }
  // releasing one of two held buttons arrives as a move
  ops.mouse.fire = !!(e.buttons & 1)
}
addEventListener('mouseup', (e) => {
  if (screen !== 'ops' || !ops) return
  ops.mouse.fire = !!(e.buttons & 1)
  if (ops.mouse.lock && !(e.buttons & 2)) {
    ops.mouse.loose = true
    ops.mouse.lock = false
  }
})
addEventListener('mousedown', (e) => {
  if (screen !== 'ops' || !ops || paused || e.target !== canvas) return
  ops.mouse.fire = !!(e.buttons & 1)
  ops.mouse.lock = !!(e.buttons & 2)
})
function opsKey(e: KeyboardEvent) {
  if (!ops || paused) {
    if (paused && !e.repeat && (e.code === 'KeyP' || e.code === 'Escape') && dialog.open && $('resume')) {
      e.preventDefault()
      unhalt()
    }
    return
  }
  if (e.metaKey) return
  e.preventDefault()
  if (e.repeat) return
  if (e.code === 'Escape' || e.code === 'KeyP') return halt()
  if (e.code === 'F11') return void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})
  ops.down.add(e.code)
}
const keyNames: Record<keyof OpsKeys, string> = {
  forward: 'Forward', back: 'Backward', left: 'Left', right: 'Right', climb: 'Climb', descend: 'Descend', sprint: 'Sprint',
  rocket: 'Rockets', flare: 'Flares', drive: 'Overdrive', view: 'Camera',
}
function opsBindings() {
  panel(
    'Combat controls',
    '<div class="keys"><div>Aim <b>Mouse</b></div><div>Cannon <b>Left button</b></div><div>Missiles <b>Hold right, release</b></div>' +
      (Object.keys(keyNames) as (keyof OpsKeys)[]).map((k) => '<div>' + keyNames[k] + ' <button id="k' + k + '">' + nice(war.keys[k]) + '</button></div>').join('') +
      '</div><p>The nose follows your aim, and the helicopter keeps its height by itself. Without a mouse, the arrow keys aim and Enter fires.</p><p>Gamepad: sticks fly and aim, RT cannon, LT missiles, RB rockets, LB flares, A climb, B descend, X sprint, Y camera, press the right stick for Overdrive.</p><button id="kreset">Restore defaults</button>',
    back,
  )
  for (const k of Object.keys(keyNames) as (keyof OpsKeys)[])
    $('k' + k).onclick = () => {
      $('k' + k).textContent = 'Press a key'
      addEventListener(
        'keydown',
        (e) => {
          e.preventDefault()
          e.stopImmediatePropagation()
          if (e.code !== 'Escape') {
            const other = (Object.keys(keyNames) as (keyof OpsKeys)[]).find((a) => war.keys[a] === e.code)
            if (other) war.keys[other] = war.keys[k]
            war.keys[k] = e.code
            save('ops', war)
          }
          opsBindings()
        },
        { once: true, capture: true },
      )
    }
  $('kreset').onclick = () => {
    Object.assign(war.keys, opsKeys)
    save('ops', war)
    opsBindings()
  }
}
function result(r: Result) {
  document.exitPointerLock?.()
  document.body.classList.remove('fight')
  const m = list.find((k) => k.id === r.id)!,
    next = list[list.indexOf(m) + 1],
    mm = Math.floor(r.time / 60) + ':' + String(Math.floor(r.time % 60)).padStart(2, '0'),
    endless = r.id === 'stand'
  $('result').innerHTML =
    '<div class="label"><b></b> ' + m.name.toUpperCase() + ' · ' + difficulties[war.level].name.toUpperCase() + '</div><h2>' +
    (r.won ? 'Mission complete' : endless ? 'Wave ' + r.wave : 'Mission failed') + '</h2><p>' +
    (r.won ? (r.best ? 'A new best on this difficulty.' : 'Raven 1 is home.') : endless ? (r.best ? 'Your best stand so far.' : 'The base has fallen.') : r.reason + '.') +
    '</p><div class="sum"><dl><dt>Score</dt><dd>' + Math.round(r.score).toLocaleString('en-US') + '</dd><dt>Time</dt><dd>' + mm + '</dd><dt>Destroyed</dt><dd>' + r.kills + '</dd><dt>Accuracy</dt><dd>' + Math.round(r.accuracy * 100) + '%</dd></dl>' +
    (r.rank !== '–' ? '<div class="grade">' + r.rank + '</div>' : '') + '</div><div class="go">' +
    (r.won && next ? '<button class="primary" id="rnext">Next: ' + next.name + '</button>' : '') +
    (!r.won && !endless ? '<button class="primary" id="rcheck">Try again from checkpoint</button>' : '') +
    '<button id="ragain"' + (endless ? ' class="primary"' : '') + '>' + (endless ? 'Fly again' : 'Restart mission') + '</button><button id="rexit">Missions</button></div>'
  $('result').hidden = false
  fight.quiet()
  const on = (id: string, f: () => void) => {
    const b = document.getElementById(id)
    if (b) b.onclick = f
  }
  on('rnext', () => mission(next.id))
  on('rcheck', () => mission(r.id, true))
  on('ragain', () => mission(r.id))
  on('rexit', title)
  // the wreck or the victor stays in the picture
  screen = 'title'
  menu = true
  ops!.stop()
  ops!.show(r.won)
}
$('tsound').onclick = () => {
  muted = !muted
  save('muted', muted)
  fight.volume(muted ? 0 : prefs.volume * 1.4, war.music)
  title()
}
$('tkeys').onclick = opsBindings
$('tgear').onclick = setup
async function boot() {
  const bar = $('load').firstElementChild as HTMLElement,
    step = (n: number, t: string) => {
      bar.style.width = Math.round(n * 100) + '%'
      $('loadtext').textContent = t
    }
  const breathe = () => new Promise((r) => setTimeout(r, 20))
  apply()
  step(0.08, 'Raising the mountains')
  await breathe()
  fjordLand = await ravenFjord(stage, (n) => step(0.08 + n * 0.42, n < 0.5 ? 'Raising the mountains' : 'Planting the forest'))
  stage.scene.add(fjordLand.root)
  step(0.55, 'Rolling out the hangar')
  const models = await loadModels((n) => step(0.55 + n * 0.25, 'Rolling out the hangar'))
  await breathe()
  ops = createOps(stage, fjordLand, models, fight, $('ops') as HTMLCanvasElement, war, result)
  step(0.86, 'Waiting for the light')
  await breathe()
  screen = 'title'
  title()
  // every kind of material once, so that nothing stutters later
  for (const k of ['boar', 'flak', 'sam', 'truck', 'boat', 'vulture', 'wasp', 'goliath'] as const) ops.battle.add(k, -330, 3020, 0, { y: 55 })
  ops.parade(0.016, 1)
  stage.begin(0.016, 1)
  fjordLand.frame(stage)
  stage.render(0.016, ops.render)
  await breathe()
  ops.stop()
  step(1, 'Ready')
  $('boot').classList.add('gone')
  setTimeout(() => $('boot').remove(), 1000)
}
Object.assign(window, { kestrel: { get ops() { return ops }, stage, view, mission, title, get screen() { return screen }, get land() { return fjordLand }, fight } })
requestAnimationFrame(frame)
void boot().catch((e) => {
  $('loadtext').textContent = 'The game could not start: ' + (e as Error).message
  console.error(e)
})
void lastRun
