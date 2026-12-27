// Renders every non-musical sound of the game to public/audio/sfx as 16-bit WAV.  node scripts/build-audio.ts
// All sounds are synthesized here. Replace any file with a recording of the same name and loop length.
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Rng } from '../src/core/math.ts'

const SR = 48000, dir = fileURLToPath(new URL('../public/audio/sfx/', import.meta.url)), TAU = Math.PI * 2
mkdirSync(dir, { recursive: true })
type Buf = Float32Array
const manifest: Record<string, { file: string; loop: boolean; seconds: number }> = {}
const buf = (s: number): Buf => new Float32Array(Math.round(s * SR))
function save(name: string, b: Buf, peak: number, loop = false): void {
  let m = 0, dc = 0; for (const v of b) dc += v; dc /= b.length; for (let i = 0; i < b.length; i++) { b[i] -= loop ? dc : 0; m = Math.max(m, Math.abs(b[i])) }
  const o = Buffer.alloc(44 + b.length * 2); o.write('RIFF', 0); o.writeUInt32LE(36 + b.length * 2, 4); o.write('WAVEfmt ', 8); o.writeUInt32LE(16, 16); o.writeUInt16LE(1, 20); o.writeUInt16LE(1, 22); o.writeUInt32LE(SR, 24); o.writeUInt32LE(SR * 2, 28); o.writeUInt16LE(2, 32); o.writeUInt16LE(16, 34); o.write('data', 36); o.writeUInt32LE(b.length * 2, 40)
  const n = loop ? 0 : Math.min(240, b.length); for (let i = 0; i < b.length; i++) { const f = i >= b.length - n ? (b.length - i) / n : 1; o.writeInt16LE(Math.round(Math.max(-1, Math.min(1, b[i] / (m || 1) * peak * f)) * 32767), 44 + i * 2) }
  writeFileSync(dir + name + '.wav', o); manifest[name] = { file: name + '.wav', loop, seconds: +(b.length / SR).toFixed(4) }
}
/** State-variable filter. */
class Svf { lo = 0; bp = 0; run(x: number, f: number, q: number): number { const g = Math.tan(Math.PI * Math.min(f, SR * 0.45) / SR), k = 1 / q, a = 1 / (1 + g * (g + k)), hp = (x - this.lo - (g + k) * this.bp) * a, v1 = g * hp, bp = v1 + this.bp; this.bp = v1 + bp; const v2 = g * bp, lo = v2 + this.lo; this.lo = v2 + lo; this.h = hp; this.b = bp; this.l = lo; return lo } h = 0; b = 0; l = 0 }
const loopify = (b: Buf, fade = 0.25): Buf => { const n = Math.round(fade * SR), o = new Float32Array(b.length - n); for (let i = 0; i < o.length; i++) o[i] = b[i]; for (let i = 0; i < n; i++) { const t = i / n; o[i] = b[i] * Math.sqrt(t) + b[o.length + i] * Math.sqrt(1 - t) } return o }

// ---- Engine: eight firing pulses per cycle through exhaust and intake resonances, wrapped around an exact loop. ----
function engine(rpm: number, load: boolean, seed: number, cyl = 8): Buf {
  const cycle = 120 / rpm, cycles = Math.max(4, Math.round(1.1 / cycle)), n = Math.round(cycles * cycle * SR), out = new Float32Array(n), rng = new Rng(seed)
  const amp = Array.from({ length: cyl }, () => 0.82 + rng.next() * 0.36), off = Array.from({ length: cyl }, () => (rng.next() - 0.5) * 0.06)
  const modes = load ? [[72, 26, 1.0], [148, 34, 0.95], [262, 52, 0.75], [455, 80, 0.5], [790, 150, 0.33], [1350, 260, 0.2], [2400, 500, 0.12]] : [[64, 20, 1.0], [128, 30, 0.62], [235, 55, 0.3], [420, 100, 0.13], [900, 260, 0.05]]
  const shift = 0.86 + rpm / 8000 * 0.42
  for (let c = 0; c < cycles; c++) for (let k = 0; k < cyl; k++) {
    const t0 = ((c + (k + off[k]) / cyl) * cycle * SR + n) % n, a = amp[k] * (0.94 + rng.next() * 0.12), len = Math.min(n, Math.round(0.05 * SR)), i0 = Math.ceil(t0)
    for (let i = 0; i < len; i++) { const t = (i + i0 - t0) / SR; let v = 0; for (const [f, bw, g] of modes) v += Math.sin(TAU * f * shift * t) * Math.exp(-bw * 2.2 * t) * g; const att = 1 - Math.exp(-t * (load ? 9000 : 3500)); out[(i0 + i) % n] += v * a * att }
  }
  // Order content that carries pitch, combustion hiss, then gentle saturation.
  const f1 = rpm / 60, ph = Array.from({ length: 24 }, () => rng.next() * TAU), nz = new Svf(), nb = new Float32Array(n); for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) { nz.run(rng.next() * 2 - 1, 1800 + rpm * 0.25, 0.8); if (pass) nb[i] = nz.b }
  let m = 0; for (const v of out) m = Math.max(m, Math.abs(v))
  for (let i = 0; i < n; i++) {
    const t = i / SR; let v = out[i] / m
    for (let h = 1; h <= 12; h++) v += Math.sin(TAU * f1 * h * t * 0.5 * (cyl / 4) + ph[h]) * (load ? 0.2 : 0.12) / h
    const fire = 0.5 + 0.5 * Math.cos(TAU * f1 * cyl / 2 * t); v += nb[i] * fire * (load ? 0.36 : 0.13)
    out[i] = Math.tanh(v * (load ? 2.1 : 1.25))
  }
  return out
}
const RPM = [1100, 2100, 3300, 4700, 6200, 7800]
RPM.forEach((r, i) => { save(`engine-on-${i}`, engine(r, true, 11 + i), 0.8, true); save(`engine-off-${i}`, engine(r, false, 31 + i), 0.7, true) })
save('rival-a', engine(3600, true, 71, 8), 0.8, true); save('rival-b', engine(3600, true, 72, 6), 0.8, true)

// ---- Continuous beds ----
function noise(sec: number, seed: number, f: (r: Rng, s: Svf[], t: number) => number, fade = 0.4): Buf { const b = buf(sec + fade), r = new Rng(seed), s = Array.from({ length: 6 }, () => new Svf()); for (let i = 0; i < 9600; i++) f(r, s, 0); for (let i = 0; i < b.length; i++) b[i] = f(r, s, i / SR); return loopify(b, fade) }
const w = (r: Rng) => r.next() * 2 - 1
{ let drip = 0, dv = 0; save('rain', noise(4, 1, (r, s) => { const x = w(r); s[0].run(x, 5200, 0.6); s[1].run(x, 900, 0.7); if (r.next() < 0.0022) { drip = 1; dv = 900 + r.next() * 2600 } drip *= 0.9965; s[2].run(drip * w(r), dv, 5); return s[0].h * 0.22 + s[1].b * 0.3 + s[2].b * 0.9 }), 0.6, true) }
save('wind', noise(5, 2, (r, s, t) => { const x = w(r), m = 0.75 + 0.25 * Math.sin(TAU * t * 0.4) * Math.sin(TAU * t * 0.6 + 1); s[0].run(x, 420 * m, 0.9); s[1].run(x, 1500 * m, 1.4); return s[0].l * 1.2 + s[1].b * 0.3 }), 0.7, true)
save('tire-roll', noise(3, 3, (r, s) => { const x = w(r); s[0].run(x, 260, 0.9); s[1].run(x, 780, 1.1); return s[0].l + s[1].b * 0.4 }), 0.7, true)
save('tire-wet', noise(3, 4, (r, s) => { const x = w(r); s[0].run(x, 3400, 0.7); s[1].run(x, 7600, 0.7); return s[0].b * 0.8 + s[1].b * 0.5 }), 0.6, true)
save('tire-squeal', (() => { const L = 1.6, b = buf(L), r = new Rng(5), s = new Svf(), s2 = new Svf(); for (let p = 0; p < 2; p++) for (let i = 0; i < b.length; i++) { const t = i / SR, wob = 1 + 0.018 * Math.sin(TAU * 5 / L * t) + 0.012 * Math.sin(TAU * 11 / L * t); const x = w(r); s.run(x, 940 * wob, 22); s2.run(x, 1530 * wob, 26); if (p) b[i] = Math.tanh((s.b * 0.5 + s2.b * 0.35) * 0.7) } return loopify(b, 0.2) })(), 0.6, true)
save('scrape', noise(2, 6, (r, s, t) => { const x = w(r) * (0.6 + 0.4 * Math.abs(Math.sin(TAU * 17 * t) * Math.sin(TAU * 23 * t))); s[0].run(x, 1900, 3); s[1].run(x, 4300, 5); s[2].run(x, 520, 2); return s[0].b * 0.5 + s[1].b * 0.4 + s[2].b * 0.7 }, 0.3), 0.7, true)
save('tunnel-air', noise(4, 7, (r, s) => { const x = w(r); s[0].run(x, 110, 2.2); s[1].run(x, 230, 3); return s[0].l + s[1].b * 0.5 }), 0.6, true)
save('overdrive', noise(1.5, 8, (r, s, t) => { const x = w(r); s[0].run(x, 2600, 6); s[1].run(x, 1300, 3); return s[0].b * 0.7 + s[1].b * 0.4 + Math.sin(TAU * 1480 * t) * 0.12 + Math.sin(TAU * 2220 * t) * 0.06 }, 0.25), 0.55, true)

// ---- One-shots ----
const shot = (name: string, sec: number, peak: number, seed: number, f: (t: number, r: Rng, s: Svf[]) => number) => { const b = buf(sec), r = new Rng(seed), s = Array.from({ length: 5 }, () => new Svf()); for (let i = 0; i < b.length; i++) b[i] = f(i / SR, r, s); save(name, b, peak) }
const env = (t: number, a: number, d: number) => t < 0 ? 0 : (1 - Math.exp(-t / a)) * Math.exp(-t / d)
const sweep = (t: number, f0: number, f1: number, d: number) => Math.sin(TAU * (f1 * t + (f0 - f1) * d * (1 - Math.exp(-t / d))))
for (const [i, f] of [1, 0.8, 1.25].entries()) shot(`impact-${i}`, 0.9, 0.9, 20 + i, (t, r, s) => { const x = w(r); s[0].run(x, 380 * f, 0.8); s[1].run(x, 2300 * f, 4); return Math.tanh(sweep(t, 150 * f, 42, 0.04) * env(t, 0.001, 0.16) * 1.4 + s[0].l * env(t, 0.001, 0.1) * 1.5 + s[1].b * env(t, 0.0005, 0.07) + Math.sin(TAU * 612 * f * t) * env(t, 0.001, 0.13) * 0.16 + (t > 0.1 ? s[1].b * env(t - 0.1, 0.002, 0.18) * 0.25 : 0)) })
shot('contact', 0.5, 0.8, 24, (t, r, s) => { s[0].run(w(r), 620, 1); return Math.tanh(sweep(t, 190, 70, 0.03) * env(t, 0.001, 0.07) * 1.3 + s[0].l * env(t, 0.001, 0.06) * 1.6) })
shot('shift-up', 0.3, 0.6, 25, (t, r, s) => { s[0].run(w(r), 1500, 1.5); return sweep(t, 160, 70, 0.02) * env(t, 0.001, 0.045) + s[0].b * env(t, 0.001, 0.03) * 0.6 + s[0].b * env(t - 0.07, 0.001, 0.03) * 0.7 })
shot('shift-down', 0.45, 0.6, 26, (t, r, s) => { s[0].run(w(r), 900, 1.2); const pop = (d: number) => env(t - d, 0.0015, 0.03); return sweep(t, 130, 60, 0.03) * env(t, 0.001, 0.05) + s[0].l * (pop(0.05) + pop(0.12) * 0.7 + pop(0.21) * 0.5) * 2 })
shot('starter', 2.2, 0.8, 27, (t, r, s) => { const c = t < 0.75 ? 0.5 + 0.5 * Math.sin(TAU * 11 * t) : 0; s[0].run(w(r), 700, 2); const crank = (Math.sin(TAU * 96 * t) * 0.4 + s[0].b * 0.5) * c * (1 - Math.exp(-t * 30)); const q = t - 0.72, rev = q > 0 ? Math.tanh((Math.sin(TAU * (74 * q + 34 * (1 - Math.exp(-q * 7)) / 7 * 1)) + 0.6 * Math.sin(TAU * 2 * (74 * q + 34 * (1 - Math.exp(-q * 7)) / 7)) + s[0].b * 0.5) * 1.6) * (Math.exp(-q * 1.7) * (1 - Math.exp(-q * 40))) : 0; return crank * 0.5 + rev })
shot('click', 0.09, 0.5, 28, (t, r, s) => { s[0].run(w(r), 3600, 5); return s[0].b * env(t, 0.0002, 0.006) + Math.sin(TAU * 1750 * t) * env(t, 0.0002, 0.008) * 0.5 + s[0].b * env(t - 0.03, 0.0002, 0.005) * 0.5 })
shot('guard', 0.18, 0.55, 29, (t, r, s) => { s[0].run(w(r), 2400, 4); return s[0].b * (env(t, 0.0003, 0.008) + env(t - 0.055, 0.0003, 0.014) * 1.3) + Math.sin(TAU * 880 * t) * env(t - 0.055, 0.0004, 0.02) * 0.5 })
shot('paddle', 0.1, 0.4, 30, (t, r, s) => { s[0].run(w(r), 1700, 3); return s[0].b * env(t, 0.0003, 0.009) + Math.sin(TAU * 420 * t) * env(t, 0.0005, 0.016) * 0.6 })
shot('servo', 1.1, 0.35, 31, (t, r, s) => { s[0].run(w(r), 2300, 4); const f = 620 + 160 * Math.min(1, t * 2); return (Math.sin(TAU * f * t) * 0.4 + Math.sin(TAU * f * 2.01 * t) * 0.2 + s[0].b * 0.35) * (1 - Math.exp(-t * 40)) * (t < 0.92 ? 1 : Math.exp(-(t - 0.92) * 60)) + s[0].b * env(t - 0.93, 0.0004, 0.02) * 2 })
shot('wiper', 0.62, 0.34, 32, (t, r, s) => { s[0].run(w(r), 900 + 500 * Math.sin(t * 5), 1.4); return s[0].b * Math.sin(Math.PI * Math.min(1, t / 0.6)) ** 0.7 + Math.sin(TAU * 74 * t) * env(t - 0.55, 0.002, 0.03) * 0.8 })
shot('joint', 0.22, 0.6, 33, (t, r, s) => { s[0].run(w(r), 240, 1); const d = t - 0.045; return sweep(t, 110, 58, 0.02) * env(t, 0.001, 0.03) + (d > 0 ? sweep(d, 100, 54, 0.02) * env(d, 0.001, 0.035) * 0.9 : 0) + s[0].l * env(t, 0.001, 0.05) * 0.5 })
shot('pulse-fire', 0.8, 0.85, 34, (t, r, s) => { s[0].run(w(r), 5200 * Math.exp(-t * 4) + 700, 3); return Math.tanh(sweep(t, 2100, 90, 0.07) * env(t, 0.002, 0.2) * 1.2 + s[0].b * env(t, 0.001, 0.16) * (0.6 + 0.4 * Math.sin(TAU * 73 * t))) })
shot('pulse-hit', 1.1, 0.9, 35, (t, r, s) => { s[0].run(w(r), 3000 * Math.exp(-t * 3) + 300, 2.2); const bz = Math.sign(Math.sin(TAU * 60 * t)) * Math.exp(-t * 3); return Math.tanh(sweep(t, 420, 38, 0.09) * env(t, 0.001, 0.28) * 1.6 + s[0].b * env(t, 0.001, 0.25) * (0.5 + 0.5 * bz)) })
shot('decoy', 0.9, 0.7, 36, (t, r, s) => { s[0].run(w(r), 1200 + 3800 * t, 2.5); return s[0].b * env(t, 0.015, 0.22) + (Math.sin(TAU * (520 + 900 * t) * t) + Math.sin(TAU * (524 + 905 * t) * t)) * env(t, 0.01, 0.25) * 0.35 + sweep(t, 210, 70, 0.03) * env(t, 0.001, 0.06) })
shot('oil-drop', 0.8, 0.7, 48, (t, r, s) => { s[0].run(w(r), 500 + 700 * Math.exp(-t * 5), 1.6); s[1].run(w(r), 2600, 2); const gl = Math.sin(TAU * (150 + 70 * Math.sin(t * 34)) * t) * env(t, 0.01, 0.18) * 0.5; return s[0].b * env(t, 0.006, 0.24) * 1.4 + s[1].b * env(t, 0.004, 0.05) * 0.5 + gl + sweep(t, 170, 60, 0.03) * env(t, 0.001, 0.05) })
shot('oil-hit', 1.0, 0.8, 49, (t, r, s) => { s[0].run(w(r), 900 + 260 * Math.sin(t * 21), 5); s[1].run(w(r), 340, 1.2); return s[0].b * env(t, 0.02, 0.4) * 1.1 + s[1].b * env(t, 0.003, 0.12) * 1.3 + sweep(t, 120, 48, 0.05) * env(t, 0.002, 0.1) })
shot('shield', 0.9, 0.6, 37, (t, r, s) => { s[0].run(w(r), 2600, 9); return (Math.sin(TAU * 392 * t) + Math.sin(TAU * 588.6 * t) * 0.7 + Math.sin(TAU * 1177 * t) * 0.25) * env(t, 0.05, 0.3) * 0.5 + s[0].b * env(t, 0.03, 0.18) * 0.5 })
shot('deflect', 1.2, 0.85, 38, (t, r, s) => { s[0].run(w(r), 4200, 6); return Math.tanh([523, 871, 1409, 2210, 3170].reduce((a, f, i) => a + Math.sin(TAU * f * t) * env(t, 0.0008, 0.42 / (1 + i * 0.6)) / (1 + i * 0.7), 0) * 0.9 + s[0].b * env(t, 0.0005, 0.05) * 1.4 + sweep(t, 240, 60, 0.03) * env(t, 0.001, 0.09)) })
shot('scan-lock', 0.55, 0.6, 39, (t, r, s) => { s[0].run(w(r), 3200, 5); return s[0].b * env(t, 0.0003, 0.007) * 1.4 + Math.sin(TAU * 1318 * t) * env(t - 0.03, 0.002, 0.06) * 0.5 + Math.sin(TAU * 1760 * t) * env(t - 0.12, 0.002, 0.13) * 0.55 })
shot('deny', 0.26, 0.45, 40, t => (Math.sin(TAU * 196 * t) + 0.4 * Math.sin(TAU * 392 * t)) * (env(t, 0.002, 0.035) + env(t - 0.11, 0.002, 0.045)))
shot('pass', 0.8, 0.55, 41, (t, r, s) => { s[0].run(w(r), 2400, 4); return s[0].b * env(t, 0.0003, 0.01) * 1.3 + Math.sin(TAU * 659 * t) * env(t - 0.05, 0.004, 0.12) * 0.5 + Math.sin(TAU * 988 * t) * env(t - 0.17, 0.004, 0.22) * 0.5 })
shot('warn', 0.3, 0.85, 42, t => Math.tanh((Math.sin(TAU * 932 * t) + 0.5 * Math.sin(TAU * 1864 * t) + 0.25 * Math.sin(TAU * 2796 * t)) * 1.3) * (env(t, 0.002, 0.04) + env(t - 0.1, 0.002, 0.06)))
shot('warn-tick', 0.1, 0.7, 43, t => (Math.sin(TAU * 1245 * t) + 0.4 * Math.sin(TAU * 2490 * t)) * env(t, 0.001, 0.02))
shot('go', 0.5, 0.6, 44, t => (Math.sin(TAU * 880 * t) + 0.3 * Math.sin(TAU * 1760 * t)) * env(t, 0.003, 0.14)); shot('count', 0.25, 0.5, 45, t => Math.sin(TAU * 440 * t) * env(t, 0.003, 0.06))
shot('ui-move', 0.05, 0.25, 46, t => Math.sin(TAU * 1100 * t) * env(t, 0.0005, 0.008)); shot('ui-press', 0.12, 0.4, 47, (t, r, s) => { s[0].run(w(r), 2600, 3); return s[0].b * env(t, 0.0003, 0.008) + Math.sin(TAU * 660 * t) * env(t, 0.001, 0.025) * 0.6 })
{ const n = Math.round(SR * 0.1), b = new Float32Array(n * 5), f = 740; for (let i = 0; i < b.length; i++) { const t = i / SR; b[i] = Math.sin(TAU * f * t) * (0.6 + 0.4 * Math.sin(TAU * 20 * t)) + 0.3 * Math.sin(TAU * f * 1.5 * t) } save('scan-tone', b, 0.5, true) }
// Impulse response for tunnel reflections
{ const b = buf(1.5), r = new Rng(50), s = new Svf(); for (let i = 0; i < b.length; i++) { const t = i / SR; s.run(w(r), 2600 * Math.exp(-t * 1.6) + 260, 0.7); b[i] = s.l * Math.exp(-t * 3.4) * (1 - Math.exp(-t * 90)) } for (const [d, g] of [[0.021, 0.7], [0.034, 0.55], [0.052, 0.45], [0.079, 0.3]]) b[Math.round(d * SR)] += g; save('tunnel-ir', b, 0.7) }
writeFileSync(dir + 'manifest.json', JSON.stringify(manifest, null, 1)); console.log(Object.keys(manifest).length, 'sounds,', (Object.values(manifest).reduce((a, m) => a + m.seconds, 0) * SR * 2 / 1e6).toFixed(1), 'MB')
