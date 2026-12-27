import type { DifficultyId } from '../data/tuning.ts'
import { DEFAULT_BINDINGS, type Bindings, sanitizeBindings } from '../input/Bindings.ts'

export interface Settings {
  version: 3
  quality: 'high' | 'balanced' | 'low'; autoScale: boolean; renderScale: number; uncapped: boolean; showFps: boolean
  hfov: number; seatHeight: number; seatForward: number; units: 'mph' | 'kmh'
  difficulty: DifficultyId; pacing: boolean; aeroManual: boolean; cornerAssist: boolean; stability: number; counterSteer: number; steerSpeed: number; padCurve: number; padDead: number; lookSpeed: number
  simpleDefense: boolean; reserveAssist: boolean; skipIntro: boolean
  master: number; music: number; engine: number; effects: number; warnings: number
  stableCamera: boolean; reducedMotion: boolean; highContrast: boolean; reducedRain: boolean; softThermal: boolean; captions: boolean; hudScale: number; gadgetList: boolean
  bindings: Bindings; seenHints: string[]
}
export const DEFAULTS: Settings = {
  version: 3, quality: 'high', autoScale: true, renderScale: 1, uncapped: false, showFps: false,
  hfov: 78, seatHeight: 0, seatForward: 0, units: 'mph',
  difficulty: 'standard', pacing: true, aeroManual: false, cornerAssist: false, stability: 1, counterSteer: 1, steerSpeed: 1, padCurve: 1.6, padDead: 0.12, lookSpeed: 1,
  simpleDefense: false, reserveAssist: false, skipIntro: false,
  master: 0.85, music: 0.7, engine: 0.8, effects: 0.85, warnings: 1,
  stableCamera: false, reducedMotion: false, highContrast: false, reducedRain: false, softThermal: false, captions: false, hudScale: 1, gadgetList: true,
  bindings: DEFAULT_BINDINGS, seenHints: [],
}
const RANGE: Partial<Record<keyof Settings, [number, number]>> = { renderScale: [0.5, 1], hfov: [60, 110], seatHeight: [-0.06, 0.06], seatForward: [-0.1, 0.1], stability: [0, 1], counterSteer: [0, 1], steerSpeed: [0.5, 1.6], padCurve: [1, 3], padDead: [0, 0.4], lookSpeed: [0.3, 2.5], master: [0, 1], music: [0, 1], engine: [0, 1], effects: [0, 1], warnings: [0, 1], hudScale: [0.8, 1.5] }
const ENUM: Partial<Record<keyof Settings, readonly string[]>> = { quality: ['high', 'balanced', 'low'], units: ['mph', 'kmh'], difficulty: ['touring', 'standard', 'expert'] }

/** Rebuilds settings field by field so a damaged or older save can never break the game. */
export function sanitize(raw: unknown): Settings {
  const o = { ...DEFAULTS, bindings: sanitizeBindings(null), seenHints: [] as string[] } as Settings, r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  for (const k of Object.keys(DEFAULTS) as (keyof Settings)[]) {
    const v = r[k], d = DEFAULTS[k]; if (k === 'version' || v === undefined) continue
    if (k === 'bindings') { o.bindings = sanitizeBindings(v); continue }
    if (k === 'seenHints') { o.seenHints = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 40) : []; continue }
    if (typeof v !== typeof d) continue
    if (typeof v === 'number') { const [a, b] = RANGE[k] ?? [-Infinity, Infinity]; if (Number.isFinite(v)) (o as unknown as Record<string, unknown>)[k] = Math.min(b, Math.max(a, v)) }
    else if (typeof v === 'string') { if (ENUM[k]?.includes(v)) (o as unknown as Record<string, unknown>)[k] = v }
    else (o as unknown as Record<string, unknown>)[k] = v
  }
  return o
}

export interface BestTimes { version: 1; race: Record<string, number>; trial: { low: number; up: number }; sectors: number[] }
const emptyBest = (): BestTimes => ({ version: 1, race: {}, trial: { low: 0, up: 0 }, sectors: [] })
const KEY = 'night-relay.settings', BEST = 'night-relay.best'
const read = (k: string): unknown => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') } catch { return null } }
const write = (k: string, v: unknown): void => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* Private mode: play without saving. */ } }

export const loadSettings = (): Settings => sanitize(read(KEY))
export const saveSettings = (s: Settings): void => write(KEY, s)
export function loadBest(): BestTimes {
  const b = emptyBest(), r = read(BEST) as Partial<BestTimes> | null; if (!r || r.version !== 1) return b
  const t = (v: unknown) => typeof v === 'number' && v > 20 && v < 3600 ? v : 0
  for (const [k, v] of Object.entries(r.race ?? {})) if (t(v)) b.race[k] = v
  b.trial = { low: t(r.trial?.low), up: t(r.trial?.up) }; b.sectors = Array.isArray(r.sectors) ? r.sectors.slice(0, 5).map(v => typeof v === 'number' && v > 3 && v < 900 ? v : 0) : []
  return b
}
export const saveBest = (b: BestTimes): void => write(BEST, b)
