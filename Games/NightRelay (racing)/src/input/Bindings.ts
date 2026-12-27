export const ACTIONS = ['throttle', 'brake', 'left', 'right', 'handbrake', 'scan', 'pulse', 'decoy', 'shield', 'slick', 'overdrive', 'clearance', 'visor', 'wiper', 'aero', 'rear', 'cycle', 'recover', 'pause'] as const
export type Action = typeof ACTIONS[number]
export const ACTION_LABEL: Record<Action, string> = { throttle: 'Accelerate', brake: 'Brake and reverse', left: 'Steer left', right: 'Steer right', handbrake: 'Handbrake', scan: 'Signal reader', pulse: 'Induction pulse', decoy: 'Echo decoy', shield: 'Directional shield', slick: 'Oil slick', overdrive: 'Overdrive', clearance: 'Borrowed clearance', visor: 'Thermal visor', wiper: 'Wiper mode', aero: 'Manual aero brake', rear: 'Look back', cycle: 'Next target', recover: 'Recover car', pause: 'Pause' }
export interface Binding { keys: string[]; pad: number[] }
export type Bindings = Record<Action, Binding>
const b = (keys: string[], ...pad: number[]): Binding => ({ keys, pad })
/** Physical key codes, so the layout stays in place on any keyboard. Pad numbers follow the standard mapping. */
export const DEFAULT_BINDINGS: Bindings = {
  throttle: b(['KeyW', 'ArrowUp'], 7), brake: b(['KeyS', 'ArrowDown'], 6), left: b(['KeyA', 'ArrowLeft']), right: b(['KeyD', 'ArrowRight']), handbrake: b(['Space'], 1),
  scan: b(['KeyE'], 5), pulse: b(['KeyF'], 2), decoy: b(['KeyQ'], 4), shield: b(['KeyR'], 3), overdrive: b(['ShiftLeft', 'ShiftRight'], 0),
  clearance: b(['KeyC'], 12), visor: b(['KeyV'], 15), wiper: b(['KeyX']), slick: b(['KeyT'], 14), aero: b(['KeyZ'], 13), rear: b(['Tab'], 11), cycle: b(['KeyG'], 8), recover: b(['Backspace'], 10), pause: b(['Escape'], 9),
}
/** Arrows drive, and every gadget sits under the left hand's home position. */
export const LEFT_HAND_BINDINGS: Bindings = {
  ...DEFAULT_BINDINGS, throttle: b(['ArrowUp'], 7), brake: b(['ArrowDown'], 6), left: b(['ArrowLeft']), right: b(['ArrowRight']), handbrake: b(['ControlRight', 'KeyB'], 1),
  scan: b(['KeyF'], 5), pulse: b(['KeyD'], 2), decoy: b(['KeyS'], 4), shield: b(['KeyA'], 3), overdrive: b(['Space'], 0), clearance: b(['KeyE'], 12), visor: b(['KeyW'], 15), wiper: b(['KeyQ']), slick: b(['KeyX'], 14), aero: b(['KeyC'], 13), rear: b(['Tab'], 11), cycle: b(['KeyR'], 8),
}
export function sanitizeBindings(raw: unknown): Bindings {
  const o = {} as Bindings, r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, { keys?: unknown; pad?: unknown }>
  for (const a of ACTIONS) { const v = r[a], d = DEFAULT_BINDINGS[a]; o[a] = { keys: Array.isArray(v?.keys) ? v.keys.filter((x): x is string => typeof x === 'string' && x.length < 24).slice(0, 3) : [...d.keys], pad: Array.isArray(v?.pad) ? v.pad.filter((x): x is number => Number.isInteger(x) && x >= 0 && x < 20).slice(0, 2) : [...d.pad] } }
  // Saves from before the oil slick: give it free controls. Its pad button used to belong to the wipers.
  if (raw && typeof raw === 'object' && !r.slick) {
    const used = (k: string) => ACTIONS.some(a => a !== 'slick' && o[a].keys.includes(k)); o.slick.keys = ['KeyT', 'KeyB', 'KeyH', 'KeyN', 'KeyY'].filter(k => !used(k)).slice(0, 1)
    if (o.wiper.pad.includes(14)) o.wiper.pad = []; else if (ACTIONS.some(a => a !== 'slick' && o[a].pad.includes(14))) o.slick.pad = []
  }
  if (!o.pause.keys.length) o.pause.keys = ['Escape']
  return o
}
const NAMES: Record<string, string> = { Space: 'Space', ShiftLeft: 'L Shift', ShiftRight: 'R Shift', ControlLeft: 'L Ctrl', ControlRight: 'R Ctrl', AltLeft: 'L Alt', AltRight: 'R Alt', Tab: 'Tab', Backspace: 'Backspace', Escape: 'Esc', Enter: 'Enter', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\' }
let layout: Map<string, string> | null = null
/** Use the printed legend for the player's own keyboard layout where the browser provides it. */
export async function loadLayout(): Promise<void> { try { const k = (navigator as unknown as { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } }).keyboard; if (k) layout = await k.getLayoutMap() } catch { layout = null } }
export function keyName(code: string): string { if (NAMES[code]) return NAMES[code]; const l = layout?.get(code); if (l && l.trim()) return l.toUpperCase(); return code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ') }
const XBOX = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'D-pad ↑', 'D-pad ↓', 'D-pad ←', 'D-pad →', 'Guide']
const PS = ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', 'D-pad ↑', 'D-pad ↓', 'D-pad ←', 'D-pad →', 'PS']
export function padName(i: number, id: string): string { return (/sony|playstation|dualsense|dualshock|054c/i.test(id) ? PS : XBOX)[i] ?? `Button ${i + 1}` }
