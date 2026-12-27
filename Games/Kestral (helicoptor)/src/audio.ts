import type { State } from './physics'
import { A } from './aircraft'
export function sound() {
  const ctx = new AudioContext(),
    master = ctx.createGain(),
    filter = ctx.createBiquadFilter()
  filter.connect(master)
  master.connect(ctx.destination)
  master.gain.value = 0
  const tone = (type: OscillatorType, f: number, v: number) => {
    const o = ctx.createOscillator(),
      g = ctx.createGain()
    o.type = type
    o.frequency.value = f
    g.gain.value = v
    o.connect(g)
    g.connect(filter)
    o.start()
    return { o, g }
  }
  const rotor = tone('triangle', 20, 0.1),
    slap = tone('sawtooth', 40, 0.05),
    gear = tone('sine', 642, 0.012),
    engine = tone('triangle', 1300, 0.01)
  // Harmonics of the blade-pass impulse and a separate narrow transmission band.
  const harmonics = Float32Array.from({ length: 23 }, (_, i) =>
    i === 0 ? 0 : (0.48 + Math.exp(-((i - 4) ** 2) / 7)) / (1 + i * 0.29),
  )
  rotor.o.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(harmonics.length), harmonics))
  const data = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate),
    samples = data.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  const noise = ctx.createBufferSource(),
    air = ctx.createBiquadFilter(),
    gust = ctx.createGain(),
    pulse = ctx.createGain()
  air.frequency.value = 370
  noise.buffer = data
  noise.loop = true
  noise.connect(air)
  air.connect(gust)
  gust.connect(filter)
  noise.start()
  rotor.o.connect(pulse)
  pulse.gain.value = 0.12
  pulse.connect(gust.gain)
  const band = ctx.createBiquadFilter(),
    whine = ctx.createGain(),
    pan = ctx.createStereoPanner()
  band.type = 'bandpass'
  band.frequency.value = 1510
  band.Q.value = 3.5
  noise.connect(band)
  band.connect(whine)
  whine.connect(filter)
  filter.disconnect()
  filter.connect(pan)
  pan.connect(master)
  const set = (p: AudioParam, x: number) => p.setTargetAtTime(x, ctx.currentTime, 0.065)
  return {
    ctx,
    quiet() {
      set(master.gain, 0)
    },
    update(s: State, mode: number, volume: number) {
      const f = (A.blades * s.rpm) / 60,
        load = s.engine / A.engine
      set(band.frequency, 1140 + load * 655)
      set(whine.gain, 0.041 + load * 0.115)
      set(pan.pan, Math.tanh(s.air.x / 25) * 0.18)
      set(master.gain, volume)
      set(filter.frequency, mode === 0 ? 950 : 3500)
      set(rotor.o.frequency, f)
      set(slap.o.frequency, 2 * f)
      set(gear.o.frequency, f * 32)
      set(engine.o.frequency, 840 + 520 * load)
      set(rotor.g.gain, 0.15 + 0.22 * load)
      set(slap.g.gain, 0.036 + 0.079 * load)
      set(pulse.gain, 0.16 + load * 0.25)
      set(gust.gain, 0.25 + s.air.length() * 0.017)
      set(air.frequency, 340 + s.air.length() * 16)
    },
  }
}
