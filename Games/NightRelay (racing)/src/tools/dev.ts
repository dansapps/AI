import { QUALITY } from '../render/Pipeline.ts'
import { type CameraMode, type FrameInput, View } from '../render/View.ts'
import { idleInput, Simulation, type SimOptions } from '../sim/Simulation.ts'
import { DT } from '../data/tuning.ts'
import { TRACK, newLoc, type Branch } from '../track/TrackGraph.ts'

// Development inspection page: deterministic poses for captures. Not part of the shipped build.
const canvas = document.getElementById('c') as HTMLCanvasElement
const q = new URLSearchParams(location.search), view = new View(canvas, QUALITY[(q.get('q') ?? 'high') as keyof typeof QUALITY])
let sim = new Simulation({ seed: 1, difficulty: 'standard', mode: 'race', substitute: true })
const fit = () => view.resize(innerWidth, innerHeight, Number(q.get('pr') ?? 1), 1)
const input = idleInput()
import { U } from "../render/Shading.ts"
const base = (over: Partial<FrameInput> = {}): FrameInput => ({ sim, alpha: 1, dt: 1 / 60, simDt: 1 / 60, events: [], seat: { hfov: 78, height: 0, forward: 0, motion: true, lookSpeed: 1 }, look: { x: 0, y: 0, held: true, rear: false }, flash: 0, softThermal: false, cockpit: { mph: true, power: 1, antenna: 1, steer: sim.player.v.steer * (1 - 0.52 * Math.min(1, Math.max(0, (sim.player.v.speed - 16) / 46))), held: { scan: sim.player.cmd.scan, boost: sim.player.v.boosting, pulse: 0, decoy: 0, shield: 0, clearance: 0, slick: 0 }, highContrast: false, startPulse: false, place: sim.player.place, count: sim.cars.length }, ...over })
const api = {
  view, U, get sim() { return sim },
  start(o: Partial<SimOptions> = {}) { sim = new Simulation({ seed: 1, difficulty: 'standard', mode: 'race', substitute: true, ...o }); view.setSim(sim) },
  run(seconds: number, frames = 30) { const n = Math.round(seconds / DT); for (let i = 0; i < n; i++) { sim.step(input); if (i > n - frames * 2 && i % 2 === 0) { const ev: FrameInput['events'] = []; sim.drain(ev); view.frame(base({ events: ev })) } } return [sim.time.toFixed(2), sim.player.progress.toFixed(0), (sim.player.v.speed * 3.6).toFixed(0)] },
  place(i: number, p: number, lat: number, speed: number, branch: Branch = 'low') { const l = TRACK.fromProgress(p, branch, newLoc()); sim.cars[i].v.place(l.edge, l.s, lat, speed); sim.cars[i].progress = p; if (branch === 'up') sim.cars[i].reserved = true },
  frame(n = 1, over: Partial<FrameInput> = {}) { for (let i = 0; i < n; i++) view.frame(base(over)) },
  /** Finds objects that write NaN or infinity into the world target. */
  nan() {
    const rt = view.pipe.world, r = view.renderer, n = rt.width * rt.height, px = new Uint16Array(n * 4), f = (h: number) => (h & 0x7c00) === 0x7c00
    const scan = () => { r.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, px); let c = 0, at = -1; for (let i = 0; i < n * 4; i++) if (f(px[i])) { c++; at = i >> 2 } return [c, at % rt.width, Math.floor(at / rt.width)] }
    const all = scan(), out: unknown[] = [all]
    if (all[0]) for (const o of view.world.scene.children) { if (!o.visible) continue; o.visible = false; view.renderer.setRenderTarget(rt); view.renderer.render(view.world.scene, view.camera); const c = scan(); if (c[0] < all[0] * 0.5) out.push([o.name || o.type, c[0]]); o.visible = true }
    return out
  },
  mode(m: CameraMode) { view.mode = m }, input,
}
;(window as unknown as { __nr: typeof api }).__nr = api
fit(); addEventListener('resize', fit)
await view.init((s, k) => { document.title = `${Math.round(k * 100)}% ${s}` })
api.start(); api.frame(2); document.title = 'ready'
