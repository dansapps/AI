// Playback only. The two supplied stereo recordings have different tempi.
// Use the game's shared AudioContext. Its owner handles resume, suspension and shutdown.
const CUES = [
  { name: 'Slipstream.mp3', period: 66.666667 },
  { name: 'Break-Contact.mp3', period: 61.395349 }
]
const JOIN = 0.30
const clamp = (v) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0))

// Blend the outgoing 40 ms into the matching lead-in. Leave the source files intact.
function prepareLoop(buffer, seconds) {
  const rate = buffer.sampleRate
  const start = Math.round(JOIN * rate)
  const end = start + Math.round(seconds * rate)
  const length = Math.round(0.04 * rate)
  if (end > buffer.length) throw new Error('Wrong recording or incomplete cue')
  for (let n = 0; n < buffer.numberOfChannels; ++n) {
    const channel = buffer.getChannelData(n)
    for (let i = 0; i < length; ++i) {
      const t = i / (length - 1)
      const j = end - length + i
      channel[j] = channel[j] * (1 - t) + channel[start - length + i] * t
    }
  }
  return { buffer, loopStart: start / rate, loopEnd: end / rate }
}

export class NightRelayScore {
  constructor(context, output = context.destination, folder = './audio/music/') {
    this.ctx = context
    this.folder = new URL(folder, document.baseURI)
    this.bus = context.createGain()
    this.duck = context.createGain()
    this.bus.connect(this.duck).connect(output)
    this.bus.gain.value = 0.8
    this.channels = CUES.map(() => {
      const g = context.createGain()
      g.gain.value = 0
      g.connect(this.bus)
      return g
    })
    this.sources = [null, null]
    this.records = [null, null]
    this.errors = []
    this.running = false
    this.disposed = false
    this.generation = 0
    this.chased = false
    this.timer = 0
    this.state = 'off'
    this.abort = new AbortController()
  }

  // Preload at the menu. No playback until start() is called from a user gesture.
  load() {
    if (this.disposed) throw new Error('Score was disposed')
    return this.loading ??= Promise.all(CUES.map(async ({ name, period }, index) => {
      try {
        const response = await fetch(new URL(name, this.folder), { signal: this.abort.signal })
        if (!response.ok) throw new Error('HTTP ' + response.status)
        const decoded = await this.ctx.decodeAudioData(await response.arrayBuffer())
        if (!this.disposed) this.records[index] = prepareLoop(decoded, period)
      } catch (error) {
        if (!this.disposed) this.errors.push(name + ' — ' + String(error))
      }
    })).then(() => this.errors.slice())
  }

  async start() {
    if (this.disposed) throw new Error('Score was disposed')
    if (this.running) return this.errors.slice()
    const id = ++this.generation
    await Promise.all([this.ctx.resume(), this.load()])
    if (id !== this.generation || this.disposed) return this.errors.slice()
    this.running = true
    this._play(0)
    this._mix()
    return this.errors.slice()
  }
  _play(index) {
    const rec = this.records[index]
    if (!rec || this.sources[index]) return
    const src = this.ctx.createBufferSource()
    src.buffer = rec.buffer
    src.loop = true
    src.loopStart = rec.loopStart
    src.loopEnd = rec.loopEnd
    src.connect(this.channels[index])
    src.start()
    this.sources[index] = src
  }
  setVolume(value) {
    this.bus.gain.setTargetAtTime(clamp(value), this.ctx.currentTime, 0.025)
  }
  setWarning(active) {
    const now = this.ctx.currentTime
    this.duck.gain.setTargetAtTime(active ? 0.63 : 1, now, active ? 0.018 : 0.12)
  }
  setPursuit(active) {
    this.chased = Boolean(active)
    this._mix()
  }
  // Send on actual committed threat or combat events, never on every render frame.
  engage() {
    this.timer = Math.max(this.timer, this.timer > 0 ? 6 : 8)
    this._mix()
  }
  update(dtSeconds) {
    if (!this.running || !(dtSeconds > 0) || !Number.isFinite(dtSeconds)) return
    this.timer = Math.max(0, this.timer - dtSeconds)
    this._mix()
  }
  _mix() {
    if (!this.running) return
    const next = this.timer > 0 ? 'combat' : this.chased ? 'pursuit' : 'cruise'
    if (next === this.state) return
    const combat = next === 'combat' && !!this.records[1]
    if (combat) this._play(1)
    // Combat master is roughly 4.5 LU louder. Keep it about 1.5 LU above pursuit.
    // Quick handoff on attack avoids prolonged overlap of two different beats.
    const targets = [combat ? 0 : next === 'cruise' ? 0.23 : 0.50, combat ? 0.355 : 0]
    const fromFight = this.state === 'combat'
    this.state = next
    const now = this.ctx.currentTime
    this.channels.forEach((g, i) => {
      const time = combat ? (i ? 0.023 : 0.032) : fromFight ? (i ? 0.12 : 0.19) : 0.14
      g.gain.setTargetAtTime(targets[i], now, time)
    })
  }
  stop() {
    ++this.generation
    this.running = false
    this.chased = false
    this.timer = 0
    this.state = 'off'
    const now = this.ctx.currentTime
    this.sources.forEach((src, i) => {
      if (src) { src.stop(); src.disconnect() }
      this.sources[i] = null
      this.channels[i].gain.cancelScheduledValues(now)
      this.channels[i].gain.setValueAtTime(0, now)
    })
    this.duck.gain.cancelScheduledValues(now)
    this.duck.gain.setValueAtTime(1, now)
  }
  dispose() {
    if (this.disposed) return
    this.stop()
    this.disposed = true
    this.abort.abort()
    this.channels.forEach(g => g.disconnect())
    this.bus.disconnect()
    this.duck.disconnect()
    this.records.fill(null)
  }
}
