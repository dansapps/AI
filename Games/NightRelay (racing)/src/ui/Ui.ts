import './style.css'
import type { Settings } from '../core/Store.ts'
import { type Action, ACTION_LABEL, ACTIONS, DEFAULT_BINDINGS, keyName, LEFT_HAND_BINDINGS, padName } from '../input/Bindings.ts'
import type { Input } from '../input/Input.ts'
import { SECTOR_NAMES } from '../track/TrackGraph.ts'

type Kid = Node | string | null | undefined | false
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) { if (v === undefined || v === false) continue; if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v as EventListener); else if (k === 'class') e.className = String(v); else if (k === 'html') e.innerHTML = String(v); else e.setAttribute(k, v === true ? '' : String(v)) }
  for (const k of kids) if (k) e.append(k)
  return e
}
export const clock = (t: number): string => !(t > 0) ? '–' : `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}`
const ORD = ['', 'st', 'nd', 'rd', 'th', 'th', 'th']

export interface ResultView { mode: 'race' | 'trial' | 'practice'; place: number; count: number; time: number; margin: string; best: number; isBest: boolean; sector: { name: string; time: number } | null; defenses: number; oiled: number; overtakes: number; contacts: number; walls: number; medals: { victory: boolean; contract: boolean; clean: boolean; evidence: boolean }; recoveries: number }
export interface Gadget { id: string; key: string; name: string; state: 'ready' | 'wait' | 'low' | 'on' | 'off'; fill: number; info: string; hot: boolean }
export interface UiHooks { start(mode: 'race' | 'trial' | 'practice'): void; garage(): void; menu(): void; resume(): void; restart(): void; changed(): void; sound(n: 'ui-move' | 'ui-press'): void; attack(): void; assets(): string[]; problems(): { count: number; last: string }; report(): void }

/** Menus and overlay. Race logic never lives here. */
export class Ui {
  readonly root: HTMLElement; readonly hud: HTMLElement; private layer: HTMLElement
  private s: Settings; private hooks: UiHooks; private input: Input; private back: (() => void) | null = null
  screen = ''
  private r = {} as { pos: HTMLElement; time: HTMLElement; ahead: HTMLElement; behind: HTMLElement; call: HTMLElement; hint: HTMLElement; note: HTMLElement; go: HTMLElement; threat: HTMLElement; caption: HTMLElement; recover: HTMLElement; dev: HTMLElement; fps: HTMLElement; box: HTMLElement }
  private cache = new Map<HTMLElement, string>()

  constructor(root: HTMLElement, s: Settings, input: Input, hooks: UiHooks) {
    this.root = root; this.s = s; this.input = input; this.hooks = hooks
    const r = this.r; this.hud = h('div', { id: 'hud' }); this.hud.style.display = 'none'
    r.pos = h('div', { class: 'pos' }); r.time = h('div', { class: 'time' }); r.ahead = h('div', { class: 'gap' }); r.behind = h('div', { class: 'gap' }); r.box = h('div', { class: 'race' }, r.pos, r.time, r.ahead, r.behind)
    r.hint = h('div', { class: 'hint' }); r.note = h('div', { class: 'note', role: 'status' }); r.go = h('div', { class: 'go' }); r.call = h('div', { class: 'call' }, r.go, r.hint, r.note)
    r.threat = h('div', { class: 'threat', html: '<svg viewBox="-50 -50 100 100"><path d="M0 -40L38 28H-38Z" fill="rgba(8,6,3,.75)" stroke="#ffab2e" stroke-width="5" stroke-linejoin="round"/><path class="fill" d="M0 -40L38 28H-38Z" fill="#ffab2e" opacity=".85"/><path d="M0 -40L38 28H-38Z" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><text y="17"></text><text y="47" style="font-size:14px"></text></svg>' })
    r.caption = h('div', { class: 'caption' }); r.recover = h('div', { class: 'recover' }, h('i')); r.fps = h('div', { class: 'fps' }); r.dev = h('div', { id: 'dev' })
    this.hud.append(r.box, r.call, r.threat, r.caption, r.recover); this.layer = h('div'); root.replaceChildren(this.hud, this.layer, r.fps, r.dev)
    for (const e of [r.hint, r.note, r.go, r.caption, r.recover]) e.style.display = 'none'
    addEventListener('keydown', e => this.keys(e)); this.apply()
  }
  apply(): void { this.root.style.setProperty('--hud', String(this.s.hudScale)); this.root.classList.toggle('contrast', this.s.highContrast) }
  private set(e: HTMLElement, html: string): void { if (this.cache.get(e) === html) return; this.cache.set(e, html); e.innerHTML = html }
  private show(e: HTMLElement, on: boolean): void { const v = on ? '' : 'none'; if (e.style.display !== v) e.style.display = v }

  private mount(name: string, node: HTMLElement | null, back: (() => void) | null = null): void { this.screen = name; this.back = back; this.input.onCapture = null; this.layer.replaceChildren(...(node ? [node] : [])); const f = node?.querySelector<HTMLElement>('[data-first]'); f?.focus({ preventScroll: true }) }
  close(): void { this.mount('', null) }

  private keys(e: KeyboardEvent): void {
    if (!this.screen || this.input.onCapture) return
    if (e.code === 'Enter' && !this.layer.contains(document.activeElement)) { const f = this.layer.querySelector<HTMLElement>('[data-first]'); if (f) { e.preventDefault(); f.click() } return }
    if (e.code === 'Escape' && this.back) { e.preventDefault(); this.hooks.sound('ui-press'); this.back(); return }
    const a = document.activeElement as HTMLElement | null, range = a instanceof HTMLInputElement
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp' || (!range && (e.code === 'ArrowRight' || e.code === 'ArrowLeft'))) { e.preventDefault(); this.move(e.code === 'ArrowDown' || e.code === 'ArrowRight' ? 1 : -1) }
  }
  private move(d: number): void { const l = [...this.layer.querySelectorAll<HTMLElement>('button, input, a[href]')].filter(x => x.offsetParent !== null); if (!l.length) return; const i = l.indexOf(document.activeElement as HTMLElement); const n = l[(i + d + l.length) % l.length]; n?.focus(); n?.scrollIntoView({ block: 'nearest' }); this.hooks.sound('ui-move') }
  /** Gamepad navigation for menus. */
  pad(b: number): void {
    if (!this.screen) return
    // A click on empty space drops focus; take it back before acting.
    if (!this.layer.contains(document.activeElement)) { const f = this.layer.querySelector<HTMLElement>('[data-first]'); f?.focus(); if (b !== 0 && b !== 9 && b !== 1) return }
    const a = document.activeElement as HTMLElement | null
    if (b === 13) this.move(1); else if (b === 12) this.move(-1); else if (b === 1) { this.hooks.sound('ui-press'); this.back?.() }
    else if (a instanceof HTMLInputElement && (b === 14 || b === 15)) { a.value = String(Number(a.value) + (b === 15 ? 1 : -1) * Number(a.step) * 4); a.dispatchEvent(new Event('input')) }
    else if (b === 14 || b === 15) this.move(b === 15 ? 1 : -1); else if (b === 0 || b === 9) a?.click()
  }
  private item(label: string, note: string, f: () => void, o: { first?: boolean; primary?: boolean } = {}): HTMLElement { return h('button', { class: 'item' + (o.primary ? ' primary' : ''), 'data-first': o.first, onclick: () => { this.hooks.sound('ui-press'); f() } }, label, note ? h('small', {}, note) : null) }

  boot(): (s: string, k: number) => void { const p = h('p', { class: 'lede' }), i = h('i'); this.mount('boot', h('div', { class: 'screen boot' }, h('div', { class: 'column' }, h('h1', {}, 'Night', h('b', {}, 'Relay')), h('div', { style: 'height:1.4rem' }), p, h('div', { class: 'bar' }, i)))); return (s, k) => { p.textContent = s; i.style.width = `${k * 100}%` } }
  fail(title: string, body: string): void { this.mount('error', h('div', { class: 'screen boot' }, h('div', { class: 'column' }, h('div', { class: 'error' }, h('h2', {}, title), h('p', {}, body))))) }

  menu(best: string): void {
    const s = this.s, note = { touring: 'Slower rivals and long warnings.', standard: 'Rivals within a few percent of a clean lap.', expert: 'Full pace and little time to react.' }
    const p = h('small', {}, note[s.difficulty])
    this.mount('menu', h('div', { class: 'screen scrim' }, h('div', { class: 'column' },
      h('h1', {}, 'Night', h('b', {}, 'Relay')), h('div', { class: 'blade' }),
      h('p', { class: 'lede' }, 'Glasswater Run. Beat five rivals to the relay station, 8.4 km up a storm-lit coast. Record one of them on the way for the contract.'),
      h('div', { class: 'menu' }, this.item('Race', best, () => this.hooks.start('race'), { first: true, primary: true }), this.item('Time trial', 'No rivals, pass included', () => this.hooks.start('trial')), this.item('Practice encounter', 'Scan, decoy, boost', () => this.hooks.start('practice')), this.item('Garage', 'Try every switch', () => this.hooks.garage()), this.item('Settings', '', () => this.settings('Driving', () => this.hooks.menu()))),
      h('div', { style: 'margin-top:1.3rem' }, this.seg('Difficulty', ['touring', 'standard', 'expert'], ['Touring', 'Standard', 'Expert'], s.difficulty, v => { s.difficulty = v as Settings['difficulty']; p.textContent = note[s.difficulty]; this.hooks.changed() }), h('div', { style: 'color:var(--mute);margin-top:-.6rem' }, p)),
      h('div', { class: 'foot', html: 'Headphones recommended. Full keyboard and controller support.' }))))
  }
  private seg(label: string, vals: string[], names: string[], cur: string, f: (v: string) => void): HTMLElement { const g = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label }); vals.forEach((v, i) => g.append(h('button', { role: 'radio', 'aria-checked': v === cur ? 'true' : 'false', onclick: (e: Event) => { for (const b of g.children) b.setAttribute('aria-checked', 'false'); (e.currentTarget as HTMLElement).setAttribute('aria-checked', 'true'); this.hooks.sound('ui-press'); f(v) } }, names[i]))); return g }

  /** Shown instead of a silent, frozen picture. */
  trouble(title: string, body: string, acts: [string, () => void][]): void { this.mount('trouble', h('div', { class: 'screen scrim' }, h('div', { class: 'column' }, h('h2', {}, title), h('div', { class: 'blade' }), h('p', { class: 'lede' }, body), h('div', { class: 'menu' }, ...acts.map(([t, f], i) => this.item(t, '', f, { first: i === 0, primary: i === 0 })))))) }

  pause(why = ''): void { this.mount('pause', h('div', { class: 'screen scrim' }, h('div', { class: 'column' }, h('h2', {}, 'Paused'), h('div', { class: 'blade' }), why ? h('p', { class: 'lede' }, why) : null, h('div', { class: 'menu' }, this.item('Resume', '', () => this.hooks.resume(), { first: true, primary: true }), this.item('Restart', '', () => this.hooks.restart()), this.item('Settings', '', () => this.settings('Driving', () => this.pause(why))), this.item('Leave race', '', () => this.hooks.menu())))), () => this.hooks.resume()) }

  results(v: ResultView): void {
    const st: [string, string][] = [['Race time', clock(v.time)]]
    if (v.mode === 'race') st.push([v.place === 1 ? 'Winning margin' : 'Behind the winner', v.margin])
    st.push([v.isBest ? 'New personal best' : 'Personal best', clock(v.best)]); if (v.sector) st.push(['Best sector', `${v.sector.name}, ${v.sector.time.toFixed(2)} s`])
    if (v.mode !== 'trial') st.push(['Successful defenses', String(v.defenses)], ['Overtakes', String(v.overtakes)])
    if (v.oiled) st.push(['Rivals caught by your oil', String(v.oiled)])
    st.push(['Contacts', `${v.contacts} car, ${v.walls} barrier`])
    const medal = (on: boolean, t: string, sub: string, d: string) => h('div', { class: 'medal' + (on ? ' won' : '') }, h('div', { html: `<svg viewBox="0 0 24 24" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">${d}</svg>` }), h('b', {}, t), h('small', {}, sub))
    const m = v.medals, title = v.mode === 'trial' ? 'Time trial complete' : v.mode === 'practice' ? 'Practice complete' : v.place === 1 ? 'You reached the station first' : v.place <= 3 ? 'Podium finish' : 'Finished'
    this.mount('results', h('div', { class: 'screen scrim' }, h('div', { class: 'column', style: 'width:min(37rem,94vw)' },
      h('div', { class: 'result' }, v.mode === 'race' ? h('div', { class: 'big', html: `${v.place}<sup>${ORD[v.place]}</sup>` }) : null, h('div', {}, h('h2', {}, title), h('div', { style: 'color:var(--mute)' }, v.mode === 'race' ? `of ${v.count} on Glasswater Run` : 'Glasswater Run'))), h('div', { class: 'blade' }),
      v.mode === 'race' ? h('div', { class: 'medals' }, medal(m.victory, 'Race victory', m.victory ? 'Won' : 'Finish first', '<path d="M7 3h10v6a5 5 0 0 1-10 0zM7 5H3c0 4 2 5 4 5M17 5h4c0 4-2 5-4 5M12 14v4M8 21h8l-1-3H9z"/>'), medal(m.contract, 'Contract', m.contract ? 'Delivered' : m.evidence ? 'Recorded, but needs a top three finish' : 'Record a rival and finish top three', '<path d="M12 2l8 3v6c0 5-3.4 9-8 11-4.600-2-8-6-8-11V5zM8.500 12l2.500 2.500 4.500-5"/>'), medal(m.clean, 'Clean run', m.clean ? 'No contact' : 'No car, barrier or recovery', '<path d="M12 3l2.600 5.600 6.100.7-4.500 4.200 1.200 6L12 16.500 6.600 19.500l1.200-6L3.300 9.300l6.100-.7z"/>')) : null,
      h('dl', { class: 'stats' }, ...st.flatMap(([a, b]) => [h('dt', {}, a), h('dd', { 'data-k': a }, b)])),
      h('div', { class: 'menu' }, this.item('Run it again', '', () => this.hooks.restart(), { first: true, primary: true }), this.item('Settings', '', () => this.settings('Driving', () => this.results(v))), this.item('Main menu', '', () => this.hooks.menu())))), () => this.hooks.menu())
  }
  updateMargin(t: string): void { const d = this.layer.querySelector<HTMLElement>('[data-k="Winning margin"]'); if (d) d.textContent = t }

  garage(): void { this.mount('garage', h('div', {}, h('div', { class: 'garagebar' }, h('span', {}, 'Drag to look around. Click or hold any lit control to try it against the parked cars.'), h('button', { class: 'small', onclick: () => this.hooks.attack() }, 'Simulate an incoming lock'), h('button', { class: 'small', onclick: () => this.settings('Driving', () => this.garage()) }, 'Settings'), h('button', { class: 'small', 'data-first': true, onclick: () => this.hooks.menu() }, 'Back'))), () => this.hooks.menu()) }
  private tipEl: HTMLElement | null = null
  tip(t: { x: number; y: number; label: string; key: string } | null): void { if (!t) { this.tipEl?.remove(); this.tipEl = null; return } if (!this.tipEl) this.root.append(this.tipEl = h('div', { class: 'tip' })); this.set(this.tipEl, `${t.label}<small>${t.key}</small>`); this.tipEl.style.left = t.x + 'px'; this.tipEl.style.top = t.y + 'px' }
  /** The kit card sits beside the wheel until the starter is pressed. It never catches the pointer. */
  ready(kit: { key: string; name: string; what: string }[]): void { this.mount('ready', h('div', { class: 'kitcard' }, h('h3', {}, 'Your kit'), h('dl', {}, ...kit.flatMap(k => [h('dt', { html: k.key }), h('dd', {}, h('b', {}, k.name), h('span', {}, k.what))])))) }
  private rackRows = new Map<string, { row: HTMLElement; key: HTMLElement; info: HTMLElement; bar: HTMLElement; sig: string }>(); private rackEl: HTMLElement | null = null
  /** Every gadget with its key and state. A row lights up while using it would help. */
  rack(charge: number, list: Gadget[] | null): void {
    if (!this.rackEl) { this.rackEl = h('div', { class: 'rack' }); this.hud.append(this.rackEl) }
    this.show(this.rackEl, !!list); if (!list) return
    const all: Gadget[] = [{ id: 'charge', key: '', name: 'Charge', state: charge < 20 ? 'low' : 'on', fill: charge / 100, info: String(Math.round(charge)), hot: false }, ...list]
    for (const g of all) {
      let r = this.rackRows.get(g.id)
      if (!r) { const key = h('span', { class: 'cap' }), info = h('small'), bar = h('i'), row = h('div', {}, key, h('b', {}, g.name), info, bar); r = { row, key, info, bar, sig: '' }; this.rackRows.set(g.id, r); this.rackEl.append(row) }
      const f = Math.round(g.fill * 50) / 50, sig = `${g.key}|${g.state}|${f}|${g.info}|${g.hot}`; if (sig === r.sig) continue
      r.sig = sig; r.row.className = `g ${g.id === 'charge' ? 'charge ' : ''}${g.state}${g.hot ? ' hot' : ''}`; this.set(r.key, g.key); if (r.info.textContent !== g.info) r.info.textContent = g.info; r.bar.style.transform = `scaleX(${f})`
    }
  }

  settings(tab: string, back: () => void): void {
    const s = this.s, rec = s as unknown as Record<string, number | boolean | string>, rows = h('div', { class: 'rows' }), save = () => { this.apply(); this.hooks.changed() }
    const row = (t: string, p: string, c: HTMLElement) => rows.append(h('div', { class: 'row' }, h('div', {}, h('b', {}, t), p ? h('p', {}, p) : null), h('div', { class: 'val' }, c)))
    const range = (k: keyof Settings, t: string, p: string, a: number, b: number, step: number, f: (v: number) => string) => { const o = h('output', {}, f(rec[k] as number)), i = h('input', { type: 'range', min: a, max: b, step, value: rec[k], 'aria-label': t, oninput: () => { rec[k] = Number(i.value); o.textContent = f(Number(i.value)); save() } }); const w = h('div', { class: 'val', style: 'width:100%' }, i, o); row(t, p, w) }
    const flag = (k: keyof Settings, t: string, p: string) => { const b: HTMLElement = h('button', { class: 'switch', role: 'switch', 'aria-checked': String(rec[k]), 'aria-label': t, onclick: () => { rec[k] = !rec[k]; b.setAttribute('aria-checked', String(rec[k])); this.hooks.sound('ui-press'); save() } }); row(t, p, b) }
    const pick = (k: keyof Settings, t: string, p: string, v: string[], n: string[]) => { const e = this.seg(t, v, n, String(rec[k]), x => { rec[k] = x; save() }); e.style.margin = '0'; e.style.width = '100%'; row(t, p, e) }
    const pct = (v: number) => `${Math.round(v * 100)}%`
    const pages: Record<string, () => void> = {
      Driving: () => {
        pick('units', 'Speed units', '', ['mph', 'kmh'], ['mph', 'km/h']); flag('aeroManual', 'Manual aero brake', 'Off lets the blades rise by themselves under hard braking.'); flag('cornerAssist', 'Corner speed assist', 'Brakes for you only when the stopping distance demands it.')
        range('stability', 'Stability help', 'Calms the car when it starts to slide.', 0, 1, 0.05, pct); range('counterSteer', 'Countersteer help', '', 0, 1, 0.05, pct); range('steerSpeed', 'Keyboard steering speed', '', 0.5, 1.6, 0.05, pct); range('padCurve', 'Stick response curve', 'Higher values give finer control near center.', 1, 3, 0.1, v => v.toFixed(1)); range('padDead', 'Stick dead zone', '', 0, 0.4, 0.01, pct)
        flag('simpleDefense', 'One-button defense', 'The decoy control picks decoy or shield for you.'); flag('reserveAssist', 'Keep a defense reserve', 'Stops overdrive and attacks from using the last 20 charge.'); flag('pacing', 'Keep the field together', 'Rivals you have passed push harder to stay with you, in the same car with the same grip. On Standard a runaway leader also eases off a little. Never used in time trials.'); flag('skipIntro', 'Skip the start-up sequence', '')
      },
      View: () => {
        pick('quality', 'Graphics preset', 'High targets 1440p, Balanced 1080p.', ['high', 'balanced', 'low'], ['High', 'Balanced', 'Low']); flag('autoScale', 'Automatic render scale', 'Lowers world resolution under load. The cabin always stays sharp.'); range('renderScale', 'Maximum render scale', '', 0.5, 1, 0.05, pct); flag('uncapped', 'Uncapped rendering', 'Draws as fast as possible instead of matching the display.'); flag('showFps', 'Show frame rate', ''); flag('gadgetList', 'Gadget list', 'Every gadget with its key, lit when it would help.')
        range('hfov', 'Field of view', 'Horizontal, measured at 16:9.', 60, 110, 1, v => `${v}°`); range('seatHeight', 'Seat height', '', -0.06, 0.06, 0.005, v => `${(v * 100).toFixed(1)} cm`); range('seatForward', 'Seat position', 'Positive moves you toward the wheel.', -0.1, 0.1, 0.005, v => `${(v * 100).toFixed(1)} cm`); range('lookSpeed', 'Look sensitivity', '', 0.3, 2.5, 0.05, pct)
        const q = this.hooks.problems(); row('Problem log', q.count ? `${q.count} recorded. ${q.last} Stays on this computer.` : 'Nothing recorded.', h('button', { class: 'small', onclick: () => { this.hooks.sound('ui-press'); this.hooks.report() } }, 'Save report'))
      },
      Controls: () => {
        rows.append(h('div', { class: 'actions' }, h('button', { class: 'small', onclick: () => { s.bindings = structuredClone(DEFAULT_BINDINGS); save(); this.settings(tab, back) } }, 'Default layout'), h('button', { class: 'small', onclick: () => { s.bindings = structuredClone(LEFT_HAND_BINDINGS); save(); this.settings(tab, back) } }, 'Arrows to drive, gadgets on one hand')))
        for (const a of ACTIONS) { const b = s.bindings[a], mk = (txt: string, f: (r: { key?: string; pad?: number }) => boolean) => { const x: HTMLElement = h('button', { class: 'small', onclick: () => { if (x.classList.contains('wait')) return; x.classList.add('wait'); x.textContent = 'Press'; setTimeout(() => { this.input.onCapture = r => { if (r.key === 'Escape' && a !== 'pause') { this.input.onCapture = null; this.settings(tab, back); return } if (!f(r)) return; this.input.onCapture = null; save(); this.settings(tab, back) } }, 60) } }, txt || 'Unbound'); return x }
          const free = (k: 'keys' | 'pad', v: string | number) => { for (const o of ACTIONS) if (o !== a) (s.bindings[o][k] as (string | number)[]) = (s.bindings[o][k] as (string | number)[]).filter(q => q !== v) }
          row(ACTION_LABEL[a], '', h('div', { class: 'val' }, mk(b.keys.map(keyName).join('  '), r => { if (!r.key) return false; free('keys', r.key); b.keys = [r.key]; return true }), a === 'left' || a === 'right' ? h('span', { style: 'min-width:4.5rem;text-align:center;color:var(--mute)' }, 'Left stick') : mk(b.pad.map(i => padName(i, this.input.padId)).join('  '), r => { if (r.pad === undefined) return false; free('pad', r.pad); b.pad = [r.pad]; return true }))) }
      },
      Sound: () => { range('master', 'Master volume', '', 0, 1, 0.01, pct); range('music', 'Music', '', 0, 1, 0.01, pct); range('engine', 'Engines', '', 0, 1, 0.01, pct); range('effects', 'Effects and weather', '', 0, 1, 0.01, pct); range('warnings', 'Warnings', 'Kept separate so a silent score never hides a threat.', 0, 1, 0.01, pct); for (const l of this.hooks.assets()) rows.append(h('p', { style: 'color:var(--mute);margin:.6rem 0 0' }, l)) },
      Comfort: () => { flag('stableCamera', 'Stable camera', 'Removes head movement, boost widening and impact jolts.'); flag('reducedMotion', 'Reduced motion', 'Also removes motion blur and light flashes.'); flag('highContrast', 'High contrast display', ''); flag('reducedRain', 'Reduced rain on the glass', ''); flag('softThermal', 'Soft thermal visor', ''); flag('captions', 'Sound captions', 'Text for important sounds.'); range('hudScale', 'Overlay size', '', 0.8, 1.5, 0.05, pct); rows.append(h('div', { class: 'actions' }, h('button', { class: 'small', onclick: () => { s.seenHints = []; save(); this.hooks.sound('ui-press') } }, 'Show driving hints again'))) },
    }
    const tabs = h('div', { class: 'tabs', role: 'tablist' }, ...Object.keys(pages).map(k => h('button', { role: 'tab', 'aria-selected': String(k === tab), 'data-first': k === tab, onclick: () => { this.hooks.sound('ui-press'); this.settings(k, back) } }, k)))
    ;(pages[tab] ?? pages.Driving)()
    this.mount('settings', h('div', { class: 'screen panel' }, h('div', { class: 'column' }, h('h2', {}, 'Settings'), tabs, rows, h('div', { class: 'actions' }, h('button', { class: 'small', onclick: () => { this.hooks.sound('ui-press'); back() } }, 'Back')))), back)
  }

  // ---- Race overlay ----
  race(o: { on: boolean; pos: string; time: string; ahead: string; behind: string; hint: string; note: { t: string; k: string } | null; go: string; caption: string; recover: number; fps: string }): void {
    const r = this.r; this.show(this.hud, o.on); this.show(r.fps, !!o.fps); if (o.fps) this.set(r.fps, o.fps); if (!o.on) return
    this.set(r.pos, o.pos); this.set(r.time, o.time); this.set(r.ahead, o.ahead); this.set(r.behind, o.behind)
    this.show(r.hint, !!o.hint); if (o.hint) this.set(r.hint, o.hint); this.show(r.note, !!o.note); if (o.note) { this.set(r.note, o.note.t); r.note.className = 'note ' + o.note.k } this.show(r.go, !!o.go); if (o.go) this.set(r.go, o.go); this.show(r.caption, !!o.caption); if (o.caption) this.set(r.caption, o.caption)
    this.show(r.recover, o.recover > 0.05); (r.recover.firstChild as HTMLElement).style.width = `${o.recover * 100}%`
  }
  threat(t: { bearing: number; left: number; duration: number; name: string } | null): void {
    const e = this.r.threat; if (!t) { if (e.style.display !== 'none') e.style.display = 'none'; return }
    // Side threats sit at that edge of the view, rear threats low and to their side.
    const s = Math.sin(t.bearing), front = Math.cos(t.bearing) > 0.3, x = 50 + s * (front ? 30 : 40) + (Math.abs(s) < 0.15 && !front ? (s < 0 ? -22 : 22) : 0), y = front ? 30 : 47, k = 1 - t.left / t.duration
    e.style.display = 'block'; e.style.left = `${x}%`; e.style.top = `${y}%`; e.classList.toggle('hot', t.left < 0.55); const p = e.querySelector<SVGPathElement>('path.fill')!, yy = 28 - 68 * k, w = 38 * (1 - k); p.setAttribute('d', `M${-w} ${yy}L${w} ${yy}L38 28H-38Z`)
    const tx = e.querySelectorAll('text'); tx[0].textContent = t.left.toFixed(1); tx[1].textContent = t.name.toUpperCase()
  }
  dev(t: string): void { this.show(this.r.dev, !!t); if (t) { this.r.dev.style.display = 'block'; this.r.dev.textContent = t } }
}
void ACTIONS; void SECTOR_NAMES
export type { Action }
