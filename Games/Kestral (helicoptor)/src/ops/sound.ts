import type { Vector3, Camera } from 'three'
import { Vector3 as V } from 'three'
import { limit } from '../aircraft'
// Everything is computed; there are no recordings. Sounds reach the ear late, dull and from their side.
type Name = 'gun' | 'gun2' | 'boom' | 'boom2' | 'boom3' | 'puff' | 'rocket' | 'missile' | 'clank' | 'clank2' | 'thud' | 'crack' | 'tree' | 'cannon' | 'flare' | 'far' | 'blip' | 'deep'
export function createSound() {
  let ctx: AudioContext | undefined
  const buf = {} as Record<Name, AudioBuffer>
  let master: GainNode, sfx: GainNode, music: GainNode, echo: ConvolverNode, echoIn: GainNode, muffle: BiquadFilterNode
  let engine: { rotor: AudioBufferSourceNode; rg: GainNode; whine: OscillatorNode; wg: GainNode; wind: GainNode; wf: BiquadFilterNode; rf: BiquadFilterNode } | undefined
  let buzzG: GainNode, buzzO: OscillatorNode, buzzP: StereoPannerNode, warnG: GainNode, warnO: OscillatorNode
  const stems: { g: GainNode; to: number }[] = []
  const vol = { all: 0.6, music: 0.5 }
  let cam: Camera | undefined,
    voices = 0,
    calm = true,
    buzzNear = 1e9
  const eye = new V(),
    side = new V(),
    rel = new V()
  function make(sec: number, f: (t: number, i: number, st: { a: number; b: number; c: number; d: number }) => number, peak = 0.95) {
    const c = ctx!,
      n = Math.floor(sec * c.sampleRate),
      b = c.createBuffer(1, n, c.sampleRate),
      d = b.getChannelData(0),
      st = { a: 0, b: 0, c: 0, d: 0 }
    let m = 0
    for (let i = 0; i < n; i++) {
      d[i] = f(i / c.sampleRate, i, st)
      m = Math.max(m, Math.abs(d[i]))
    }
    const k = peak / (m || 1),
      tail = Math.min(n, 800)
    for (let i = 0; i < n; i++) d[i] *= k * Math.min(1, (n - i) / tail)
    return b
  }
  const nz = () => Math.random() * 2 - 1
  function boom(sec: number, low: number, grit: number) {
    // a crack, a rolling body and falling pieces
    const falls = Array.from({ length: 22 }, () => [0.15 + Math.random() * sec * 0.6, 0.1 + Math.random() * 0.5, 0.05 + Math.random() * 0.2])
    return make(sec, (t, _, s) => {
      const w = nz()
      s.a += (w - s.a) * (0.02 + 0.5 * Math.exp(-t * 9))
      s.b += (s.a - s.b) * (0.012 + 0.12 * Math.exp(-t * 3))
      s.c += (w - s.c) * 0.28
      let v = s.b * 7 * Math.exp(-t * (3.4 / sec) * 1.7) + s.a * 2.6 * Math.exp(-t * 6) + w * Math.exp(-t * 55) * 0.9
      v += Math.sin(2 * Math.PI * (low * t + (low * 1.7 * (1 - Math.exp(-t * 7))) / 7)) * Math.exp(-t * (4.6 / sec) * 1.4) * 1.25
      for (const f of falls) if (t > f[0] && t < f[0] + 0.2) v += s.c * f[1] * grit * Math.exp(-(t - f[0]) / f[2] / 0.4)
      return Math.tanh(v * 1.5)
    })
  }
  const ring = (freqs: number[], decay: number, sec: number, bite: number) =>
    make(sec, (t) => freqs.reduce((s, f, i) => s + Math.sin(2 * Math.PI * f * t + i) * Math.exp(-t * decay * (1 + i * 0.35)), 0) / freqs.length + nz() * Math.exp(-t * 160) * bite)
  async function start() {
    if (ctx) {
      void ctx.resume()
      return
    }
    ctx = new AudioContext()
    const c = ctx
    master = c.createGain()
    const comp = c.createDynamicsCompressor()
    comp.threshold.value = -14
    comp.ratio.value = 5
    comp.attack.value = 0.003
    comp.release.value = 0.16
    muffle = c.createBiquadFilter()
    muffle.type = 'lowpass'
    muffle.frequency.value = 20000
    muffle.connect(comp).connect(master).connect(c.destination)
    sfx = c.createGain()
    sfx.connect(muffle)
    music = c.createGain()
    music.connect(comp)
    // the valley answers
    echo = c.createConvolver()
    const ir = c.createBuffer(2, c.sampleRate * 3, c.sampleRate)
    for (let k = 0; k < 2; k++) {
      const d = ir.getChannelData(k)
      let l = 0
      const taps = [0.21, 0.37, 0.62, 0.95, 1.4].map((x) => x + Math.random() * 0.06)
      for (let i = 0; i < d.length; i++) {
        const t = i / c.sampleRate
        l += (nz() - l) * (0.35 * Math.exp(-t * 1.6) + 0.03)
        let e = Math.exp(-t * 3.2) * 0.4
        for (const x of taps) if (t > x) e += Math.exp(-(t - x) * 22) * 0.8 * Math.exp(-x * 1.3)
        d[i] = t < 0.03 ? 0 : l * e
      }
    }
    echo.buffer = ir
    echoIn = c.createGain()
    echoIn.gain.value = 0.55
    echoIn.connect(echo).connect(sfx)
    const gunShot = (f0: number) =>
      make(0.26, (t, _, s) => {
        const w = nz()
        s.a += (w - s.a) * (0.1 + 0.6 * Math.exp(-t * 60))
        s.b += (s.a - s.b) * 0.22
        return Math.tanh((Math.sin(2 * Math.PI * (52 * t + (f0 * (1 - Math.exp(-t * 34))) / 34)) * Math.exp(-t * 20) * 1.5 + s.a * Math.exp(-t * 26) * 1.6 + s.b * Math.exp(-t * 11) * 1.3 + w * Math.exp(-t * 210) * 0.8) * 1.7)
      })
    buf.gun = gunShot(250)
    buf.gun2 = gunShot(215)
    await breathe()
    buf.boom = boom(3.4, 34, 0.6)
    buf.boom2 = boom(2.8, 41, 0.9)
    await breathe()
    buf.boom3 = boom(4.6, 27, 0.7)
    buf.puff = make(0.7, (t, _, s) => {
      s.a += (nz() - s.a) * (0.05 + 0.4 * Math.exp(-t * 30))
      return Math.tanh(s.a * 5 * Math.exp(-t * 9) + Math.sin(2 * Math.PI * 70 * t) * Math.exp(-t * 14))
    })
    buf.cannon = boom(1.5, 48, 0.2)
    buf.rocket = make(1.5, (t, _, s) => {
      const w = nz()
      s.a += (w - s.a) * limit(0.7 - t * 0.5, 0.05, 1)
      s.b += (s.a - s.b) * 0.1
      return Math.tanh((s.a * Math.exp(-t * 2.6) * 1.2 + s.b * 4 * Math.exp(-t * 3.4) + w * Math.exp(-t * 50)) * 1.6)
    })
    buf.missile = make(2.4, (t, _, s) => {
      const w = nz(),
        on = t < 0.18 ? 0.25 : 1
      s.a += (w - s.a) * limit(0.62 - t * 0.2, 0.06, 1)
      s.b += (s.a - s.b) * 0.07
      return Math.tanh((s.a * Math.exp(-t * 1.5) * 1.2 + s.b * 6 * Math.exp(-t * 1.7)) * on * 1.6 + (t < 0.05 ? w * 0.5 : 0))
    })
    await breathe()
    buf.clank = ring([1870, 2630, 3410, 4720, 1210], 26, 0.28, 0.9)
    buf.clank2 = ring([1430, 2210, 3050, 3890, 980], 20, 0.34, 0.9)
    buf.thud = make(0.55, (t, _, s) => {
      s.a += (nz() - s.a) * 0.2
      return Math.tanh(Math.sin(2 * Math.PI * (58 * t + 3 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 11) * 1.4 + s.a * Math.exp(-t * 22) * 2 + (Math.sin(2 * Math.PI * 640 * t) + Math.sin(2 * Math.PI * 1130 * t)) * Math.exp(-t * 24) * 0.25)
    })
    buf.crack = make(0.24, (t, _, s) => {
      const w = nz()
      s.a += (w - s.a) * 0.6
      return w * Math.exp(-t * 330) * 1.2 + (w - s.a) * Math.exp(-t * 60) * 0.5 + Math.sin(2 * Math.PI * (2600 * t - 4200 * t * t)) * Math.exp(-t * 24) * 0.2
    })
    buf.tree = make(0.8, (t, _, s) => {
      s.a += (nz() - s.a) * 0.35
      return s.a * Math.exp(-t * 5.5) * (0.5 + 0.8 * (Math.sin(t * 160) > 0.2 ? 1 : 0.25)) + (Math.random() < 0.004 ? nz() * 2 * Math.exp(-t * 5) : 0)
    })
    buf.flare = make(0.7, (t, _, s) => {
      const k = Math.floor(t / 0.09),
        u = t - k * 0.09
      s.a += (nz() - s.a) * 0.3
      return k < 5 ? s.a * Math.exp(-u * 40) * 2 + Math.sin(2 * Math.PI * 120 * u) * Math.exp(-u * 50) : s.a * Math.exp(-u * 8) * 0.4
    })
    buf.far = make(0.4, (t, _, s) => {
      s.a += (nz() - s.a) * 0.06
      return s.a * 6 * Math.exp(-t * 14)
    })
    buf.blip = make(0.09, (t) => Math.sign(Math.sin(2 * Math.PI * 1480 * t)) * 0.4 * Math.exp(-t * 26) + Math.sin(2 * Math.PI * 2960 * t) * Math.exp(-t * 40) * 0.4)
    buf.deep = make(2.2, (t, _, s) => {
      s.a += (nz() - s.a) * 0.03
      return Math.tanh(Math.sin(2 * Math.PI * (38 * t + 2.2 * (1 - Math.exp(-t * 9)))) * Math.exp(-t * 2.1) * 1.4 + s.a * 3 * Math.exp(-t * 3))
    })
    await breathe()
    running()
    void compose()
  }
  const breathe = () => new Promise((r) => setTimeout(r))
  function running() {
    const c = ctx!
    // blades: a heavy slap with air behind it. One loop is ten beats.
    const beat = 1 / 12.5,
      loop = make(beat * 10, (t, _, s) => {
        const u = (t % beat) / beat,
          k = Math.floor(t / beat) % 5
        s.a += (nz() - s.a) * 0.09
        s.b += (nz() - s.b) * 0.4
        const e = Math.exp(-u * 5.5) * (1 - Math.exp(-u * 60)) * (0.86 + 0.14 * Math.sin(k * 2.4))
        return Math.tanh(Math.sin(2 * Math.PI * 41 * u * beat + 1.1 * Math.exp(-u * 8)) * e * 1.15 + s.a * 4.2 * (e + 0.16) + s.b * 0.28 * e)
      })
    // join the ends
    const d = loop.getChannelData(0)
    for (let i = 0; i < 400; i++) d[d.length - 1 - i] *= i / 400
    const rotor = c.createBufferSource(),
      rg = c.createGain(),
      rf = c.createBiquadFilter()
    rotor.buffer = loop
    rotor.loop = true
    rf.type = 'lowpass'
    rf.frequency.value = 1500
    rg.gain.value = 0
    rotor.connect(rf).connect(rg).connect(sfx)
    rotor.start()
    const whine = c.createOscillator(),
      wg = c.createGain()
    whine.type = 'triangle'
    whine.frequency.value = 900
    wg.gain.value = 0
    whine.connect(wg).connect(sfx)
    whine.start()
    const wn = c.createBufferSource(),
      wf = c.createBiquadFilter(),
      wind = c.createGain()
    wn.buffer = make(3, () => nz(), 0.8)
    wn.loop = true
    wf.type = 'bandpass'
    wf.frequency.value = 500
    wf.Q.value = 0.5
    wind.gain.value = 0
    wn.connect(wf).connect(wind).connect(sfx)
    wn.start()
    engine = { rotor, rg, whine, wg, wind, wf, rf }
    buzzO = c.createOscillator()
    buzzO.type = 'sawtooth'
    buzzO.frequency.value = 190
    const bf = c.createBiquadFilter()
    bf.type = 'bandpass'
    bf.frequency.value = 900
    bf.Q.value = 0.8
    buzzG = c.createGain()
    buzzG.gain.value = 0
    buzzP = c.createStereoPanner()
    buzzO.connect(bf).connect(buzzG).connect(buzzP).connect(sfx)
    buzzO.start()
    warnO = c.createOscillator()
    warnO.type = 'square'
    warnO.frequency.value = 1150
    const wl = c.createBiquadFilter()
    wl.type = 'lowpass'
    wl.frequency.value = 2600
    warnG = c.createGain()
    warnG.gain.value = 0
    warnO.connect(wl).connect(warnG).connect(sfx)
    warnO.start()
  }
  // Four layers of the same eight bars, rendered once and then mixed by how hot the fight is
  async function compose() {
    const c = ctx!,
      bpm = 126,
      q = 60 / bpm,
      bars = 8,
      len = bars * 4 * q,
      rate = c.sampleRate,
      roots = [38, 38, 34, 36, 38, 41, 34, 33],
      f = (m: number) => 440 * 2 ** ((m - 69) / 12)
    const render = async (play: (o: OfflineAudioContext, out: GainNode) => void) => {
      // twice the length, so that the tail of the end runs into the beginning
      const o = new OfflineAudioContext(2, Math.ceil(len * 2 * rate), rate),
        g = o.createGain()
      g.connect(o.destination)
      play(o, g)
      const long = await o.startRendering(),
        n = Math.floor(len * rate),
        b = c.createBuffer(2, n, rate)
      for (let k = 0; k < 2; k++) b.copyToChannel(long.getChannelData(k).slice(n, 2 * n), k)
      return b
    }
    const noise = (o: OfflineAudioContext) => {
      const b = o.createBuffer(1, rate, rate),
        d = b.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = nz()
      return b
    }
    const env = (g: AudioParam, t: number, a: number, peak: number, dec: number) => {
      g.setValueAtTime(0.0001, t)
      g.linearRampToValueAtTime(peak, t + a)
      g.exponentialRampToValueAtTime(0.0001, t + a + dec)
    }
    const tone = (o: OfflineAudioContext, out: AudioNode, type: OscillatorType, freq: number, t: number, a: number, peak: number, dec: number, cut = 0, det = 0) => {
      const x = o.createOscillator(),
        g = o.createGain()
      x.type = type
      x.frequency.value = freq
      x.detune.value = det
      env(g.gain, t, a, peak, dec)
      if (cut) {
        const l = o.createBiquadFilter()
        l.type = 'lowpass'
        l.frequency.setValueAtTime(cut * 2.4, t)
        l.frequency.exponentialRampToValueAtTime(cut, t + dec)
        x.connect(l).connect(g)
      } else x.connect(g)
      g.connect(out)
      x.start(t)
      x.stop(t + a + dec + 0.05)
    }
    const drum = (o: OfflineAudioContext, out: AudioNode, nb: AudioBuffer, t: number, freq: number, peak: number, dec: number, pan = 0) => {
      const x = o.createOscillator(),
        g = o.createGain(),
        p = o.createStereoPanner()
      p.pan.value = pan
      x.frequency.setValueAtTime(freq * 2.2, t)
      x.frequency.exponentialRampToValueAtTime(freq, t + 0.07)
      env(g.gain, t, 0.003, peak, dec)
      x.connect(g).connect(p).connect(out)
      x.start(t)
      x.stop(t + dec + 0.1)
      const s = o.createBufferSource(),
        l = o.createBiquadFilter(),
        h = o.createGain()
      s.buffer = nb
      l.type = 'lowpass'
      l.frequency.value = freq * 14
      env(h.gain, t, 0.001, peak * 0.5, 0.09)
      s.connect(l).connect(h).connect(p)
      s.start(t, Math.random() * 0.5, 0.2)
    }
    const all = (fn: (bar: number, t: number) => void) => {
      for (let r = 0; r < 2; r++) for (let b = 0; b < bars; b++) fn(b, (r * bars + b) * 4 * q)
    }
    const add = (b: AudioBuffer, level: number) => {
      const s = c.createBufferSource(),
        g = c.createGain()
      s.buffer = b
      s.loop = true
      g.gain.value = 0
      s.connect(g).connect(music)
      stems.push({ g, to: level })
      return s
    }
    const parts = [
      // wide, slow strings
      await render((o, out) =>
        all((b, t) => {
          for (const [iv, lv] of [[0, 0.1], [7, 0.075], [12, 0.06], [15, 0.05]] as const)
            for (const det of [-9, 0, 8]) tone(o, out, 'sawtooth', f(roots[b] + 12 + iv), t, q * 1.4, lv, q * 4.6, 620, det)
        }),
      ),
      // the engine of the piece: a low figure in sixteenths
      await render((o, out) =>
        all((b, t) => {
          const fig = [0, 0, 12, 0, 0, 10, 0, 7, 0, 0, 12, 0, 0, 3, 5, 3]
          fig.forEach((n, i) => tone(o, out, 'sawtooth', f(roots[b] + n), t + (i * q) / 4, 0.004, i % 4 ? 0.17 : 0.27, 0.15, 420, i % 2 ? 5 : -5))
          tone(o, out, 'sine', f(roots[b] - 12), t, 0.01, 0.4, q * 3.6)
        }),
      ),
      // drums
      await render((o, out) => {
        const nb = noise(o)
        all((b, t) => {
          for (const [s, l] of [[0, 1], [3, 0.55], [6, 0.8], [8, 0.95], [11, 0.55], [12, 0.75], [14, 0.6]]) drum(o, out, nb, t + (s * q) / 4, 52, 0.62 * l, 0.42, s % 3 ? 0.25 : -0.2)
          for (const [s, l] of [[4, 0.8], [12, 0.9], [15, b % 2 ? 0.7 : 0]]) if (l) drum(o, out, nb, t + (s * q) / 4, 128, 0.42 * l, 0.2, 0.1)
          if (b % 4 === 3) for (let i = 0; i < 8; i++) drum(o, out, nb, t + q * 2 + (i * q) / 4, 78 + i * 5, 0.18 + i * 0.045, 0.2, (i % 2 ? 1 : -1) * 0.4)
          for (let i = 0; i < 16; i++) {
            const s = o.createBufferSource(),
              h = o.createBiquadFilter(),
              g = o.createGain()
            s.buffer = nb
            h.type = 'highpass'
            h.frequency.value = 7500
            env(g.gain, t + (i * q) / 4, 0.001, i % 4 === 2 ? 0.1 : 0.045, 0.045)
            s.connect(h).connect(g).connect(out)
            s.start(t + (i * q) / 4, Math.random() * 0.5, 0.08)
          }
        })
      }),
      // short strings and brass for the worst moments
      await render((o, out) =>
        all((b, t) => {
          const up = [12, 15, 19, 15, 24, 19, 15, 19]
          for (let i = 0; i < 16; i++) tone(o, out, 'sawtooth', f(roots[b] + 12 + up[i % 8]), t + (i * q) / 4, 0.004, 0.075, 0.1, 1900, i % 2 ? 7 : -7)
          if (b % 2 === 0) for (const n of [0, 7, 12]) for (const det of [-6, 6]) tone(o, out, 'sawtooth', f(roots[b] + 12 + n), t, 0.05, 0.12, q * 1.9, 900, det)
          if (b % 2 === 1) for (const n of [0, 7, 12]) for (const s of [0, 1.5, 3]) tone(o, out, 'sawtooth', f(roots[b] + 12 + n), t + s * q, 0.02, 0.1, q * 0.6, 1300, 4)
        }),
      ),
    ].map((b, i) => add(b, [0.8, 0.75, 0.85, 0.7][i]))
    const t = c.currentTime + 0.1
    for (const p of parts) p.start(t)
  }
  const set = (p: AudioParam, x: number, k = 0.08) => p.setTargetAtTime(x, ctx!.currentTime, k)
  function play(name: Name, level: number, rate = 1, at?: Vector3 | null, o: { echo?: number; late?: boolean; dull?: number; near?: number } = {}) {
    if (!ctx || ctx.state !== 'running' || voices > 44) return
    let g = level,
      pan = 0,
      wait = 0,
      cut = 20000
    if (at && cam) {
      rel.copy(at).sub(eye)
      const dist = rel.length(),
        near = o.near ?? 40
      g *= near / (near + dist)
      if (g < 0.004) return
      pan = limit(rel.dot(side) / Math.max(dist, 1), -1, 1) * Math.min(0.85, dist / 30)
      if (o.late !== false) wait = Math.min(2.6, dist / 343)
      cut = Math.max(420, 16000 * Math.exp(-dist / 420))
    }
    const c = ctx,
      s = c.createBufferSource(),
      v = c.createGain(),
      p = c.createStereoPanner(),
      l = c.createBiquadFilter()
    s.buffer = buf[name]
    s.playbackRate.value = rate * (0.95 + Math.random() * 0.1)
    v.gain.value = g
    p.pan.value = pan
    l.type = 'lowpass'
    l.frequency.value = Math.min(cut, o.dull ?? 20000)
    s.connect(l).connect(v).connect(p).connect(sfx)
    if (o.echo) {
      const e = c.createGain()
      e.gain.value = o.echo
      p.connect(e).connect(echoIn)
    }
    voices++
    s.onended = () => voices--
    s.start(c.currentTime + wait)
  }
  let lastClank = 0,
    lastCrack = 0,
    lastGun = 0
  const now = () => ctx?.currentTime ?? 0
  return {
    start,
    get ctx() {
      return ctx
    },
    volume(all: number, mus: number) {
      vol.all = all
      vol.music = mus
      if (ctx) {
        set(master.gain, all)
        set(music.gain, mus)
      }
    },
    quiet() {
      if (!ctx || !engine) return
      set(engine.rg.gain, 0)
      set(engine.wg.gain, 0)
      set(engine.wind.gain, 0)
      set(buzzG.gain, 0)
      set(warnG.gain, 0, 0.01)
      calm = true
      for (const s of stems) set(s.g.gain, 0, 0.5)
    },
    // once per frame
    frame(c: Camera, m: { load: number; speed: number; alive: boolean; inside: boolean; heat: number; warn: number; slow: number; menu?: boolean }) {
      if (!ctx || !engine) return
      cam = c
      c.getWorldPosition(eye)
      side.set(1, 0, 0).applyQuaternion(c.quaternion)
      const on = m.alive ? 1 : 0,
        slow = m.slow
      set(master.gain, vol.all)
      set(music.gain, vol.music * 0.85)
      set(engine.rg.gain, on * (0.3 + m.load * 0.24) * (m.menu ? 0.5 : 1))
      set(engine.rf.frequency, m.inside ? 650 : 1100 + m.load * 1500)
      engine.rotor.playbackRate.setTargetAtTime((0.94 + m.load * 0.12) * (1 - slow * 0.55), ctx.currentTime, 0.1)
      set(engine.whine.frequency, (780 + m.load * 520) * (1 - slow * 0.5))
      set(engine.wg.gain, on * 0.012 * (0.5 + m.load))
      set(engine.wind.gain, limit(m.speed / 90, 0, 1.2) ** 2 * 0.3)
      set(engine.wf.frequency, 300 + m.speed * 9)
      set(buzzG.gain, buzzNear < 600 ? 0.22 * (30 / (30 + buzzNear)) * 2 : 0)
      buzzNear = 1e9
      set(muffle.frequency, slow > 0.05 ? 1400 : 20000, 0.12)
      // a seeker is closing in: faster and higher
      if (m.warn > 0 && m.alive) {
        const beat = 0.11 + (1 - m.warn) * 0.26,
          k = now() % beat < beat * 0.55
        warnO.frequency.value = 1050 + m.warn * 500
        set(warnG.gain, k ? 0.05 : 0, 0.004)
      } else set(warnG.gain, 0, 0.01)
      calm = false
      const h = m.heat,
        want = [m.menu ? 0.75 : 0.65 - h * 0.25, limit(h * 3, 0, 1) * 0.8, limit(h * 2.6 - 0.6, 0, 1), limit(h * 2.4 - 1.3, 0, 1)]
      stems.forEach((s, i) => set(s.g.gain, want[i] * s.to, 0.7))
    },
    gun(hot: boolean) {
      play(Math.random() < 0.5 ? 'gun' : 'gun2', 0.42, hot ? 1.12 : 1, null, { echo: 0.16 })
    },
    jam: () => play('clank2', 0.35, 0.5),
    enemyGun(p: Vector3, heavy = false) {
      if (now() - lastGun < 0.035) return
      lastGun = now()
      play('gun', heavy ? 0.75 : 0.5, heavy ? 0.85 : 1.25, p, { near: 60, echo: 0.1 })
    },
    cannon: (p: Vector3) => play('cannon', 1, 1, p, { near: 110, echo: 0.4 }),
    rocket: (p?: Vector3) => play('rocket', p ? 0.8 : 0.5, 1, p ?? null, { near: 60, echo: 0.1 }),
    missile: () => play('missile', 0.75, 1, null, { echo: 0.2 }),
    samLaunch: (p: Vector3) => play('missile', 1.1, 0.75, p, { near: 150, echo: 0.4 }),
    flare: () => play('flare', 0.5),
    boom(p: Vector3, size: number) {
      play(size > 2.2 ? 'boom3' : Math.random() < 0.5 ? 'boom' : 'boom2', limit(0.62 + size * 0.24, 0.4, 1.35), size < 1 ? 1.3 : 1, p, { near: 75 + size * 55, echo: 0.4 })
    },
    flakBurst: (p: Vector3, d: number) => play('puff', d < 40 ? 0.9 : 0.6, 0.8 + Math.random() * 0.3, p, { near: 45 }),
    clank(p: Vector3) {
      if (now() - lastClank < 0.05) return
      lastClank = now()
      play(Math.random() < 0.5 ? 'clank' : 'clank2', 0.34, 1, p, { near: 130, late: false })
    },
    crack(p: Vector3) {
      if (now() - lastCrack < 0.045) return
      lastCrack = now()
      play('crack', 0.55, 1, p, { near: 26, late: false })
    },
    hit: () => play('thud', 0.6, 0.95 + Math.random() * 0.2),
    crash() {
      play('thud', 1, 0.65)
      play('clank2', 0.6, 0.42)
    },
    tree: () => play('tree', 0.85),
    whoosh: (p: Vector3) => play('rocket', 0.9, 1.35, p, { near: 40, late: false }),
    lock: (n: number) => play('blip', 0.4, 0.8 + n * 0.14),
    blip: (r = 1) => play('blip', 0.22, r),
    radio: () => play('blip', 0.14, 0.62),
    aboard: () => play('blip', 0.4, 1.5),
    deep: () => play('deep', 0.9),
    buzz(p: Vector3, d: number) {
      if (!ctx || !buzzP || d > buzzNear) return
      buzzNear = d
      rel.copy(p).sub(eye)
      buzzP.pan.value = limit(rel.dot(side) / Math.max(1, rel.length()), -1, 1) * 0.8
      buzzO.frequency.value = 170 + 90 * limit(1 - d / 500, 0, 1)
    },
    thunder(delay: number, near: number) {
      setTimeout(() => play('boom3', 0.35 + near * 0.6, 0.55, null, { dull: 500 + near * 1500, echo: 0.5 }), delay * 1000)
    },
    get calm() {
      return calm
    },
  }
}
export type Sound = ReturnType<typeof createSound>
