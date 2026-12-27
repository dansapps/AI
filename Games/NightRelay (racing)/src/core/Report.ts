import type { SimOptions } from '../sim/Simulation.ts'

/** Problem log and race rescue. Everything stays in this browser until the player saves a report. */
export interface Problem { at: string; kind: string; detail: string; progress: number; time: number; count: number }
/** Things that change the simulation from outside the input stream, stamped with the tick they apply to. */
export interface Mark { at: number; skip?: true; assists?: SimOptions['assists']; reserve?: boolean }
export interface SavedRace { opts: SimOptions; rows: number[]; marks: Mark[]; saved?: number }
interface Live { progress: number; time: number; frameAge: number; closed: boolean }

const LOG = 'night-relay.problems', LIVE = 'night-relay.live', RACE = 'night-relay.saved-race'
// By name, because a browser that blocks storage throws as soon as the object is touched.
type Shelf = 'localStorage' | 'sessionStorage'
const get = (s: Shelf, k: string): unknown => { try { return JSON.parse(window[s].getItem(k) ?? 'null') } catch { return null } }
const put = (s: Shelf, k: string, v: unknown): boolean => { try { if (v === null) window[s].removeItem(k); else window[s].setItem(k, JSON.stringify(v)); return true } catch { return false } }

export const loadProblems = (): Problem[] => { const l = get('localStorage', LOG); return Array.isArray(l) ? (l as Problem[]).filter(p => p && typeof p.kind === 'string').slice(-30) : [] }
export function addProblem(kind: string, detail: string, progress: number, time: number): void {
  const l = loadProblems(), last = l[l.length - 1]
  if (last && last.kind === kind && last.detail === detail) last.count++
  else l.push({ at: new Date().toISOString(), kind, detail: detail.slice(0, 600), progress: Math.round(progress), time: +time.toFixed(1), count: 1 })
  put('localStorage', LOG, l.slice(-30))
}

/** A small heartbeat while racing. If the page dies without a word, the next visit can still say where. */
export const markLive = (l: Live | null): void => { put('localStorage', LIVE, l) }
export function reviewLast(): void {
  const l = get('localStorage', LIVE) as Live | null; put('localStorage', LIVE, null); if (!l || typeof l.progress !== 'number') return
  if (!l.closed) addProblem('page ended without closing', 'The last race stopped with no normal exit: a hang, a crash or a killed browser.', l.progress, l.time)
  else if (l.frameAge > 1500) addProblem('closed while frozen', `No picture for ${(l.frameAge / 1000).toFixed(1)} s before the page was closed.`, l.progress, l.time)
}

export const saveRace = (r: SavedRace): boolean => put('sessionStorage', RACE, { ...r, saved: Date.now() })
export function takeRace(): SavedRace | null {
  const r = get('sessionStorage', RACE) as SavedRace | null; put('sessionStorage', RACE, null)
  return r && Array.isArray(r.rows) && r.opts && Date.now() - (r.saved ?? 0) < 30 * 60e3 ? { opts: r.opts, rows: r.rows, marks: Array.isArray(r.marks) ? r.marks : [] } : null
}
