import { Simulation } from '../shared/simulation';
import { emptyInput, type GameOptions, type Input } from '../shared/types';
import type { Look } from '../shared/cosmetics';

// Match replays for local games. The simulation is deterministic for a given seed, so a recording only needs the
// human's input on every tick plus out-of-band actions (hero changes, comms); playback re-runs the whole match.
const BITS = ['fire', 'alt', 'jump', 'crouch', 'shift', 'ability', 'ultimate', 'reload', 'melee'] as const;
// Out-of-band actions; cosmetic ones (look, emote, spray, voice) replay so the recording looks like the match.
export type Action = { tick: number; kind: 'hero' | 'comms' | 'look' | 'emote' | 'spray' | 'voice'; value: string };
export type Recording = { options: GameOptions; player: { id: string; name: string; heroId: string; look?: Look }; inputs: number[]; actions: Action[] };
const STRIDE = 6;
export class Recorder {
  recording: Recording | null = null;
  start(options: GameOptions, player: Recording['player']) { this.recording = { options, player, inputs: [], actions: [] }; }
  input(input: Input) {
    if (!this.recording) return;
    let bits = 0; BITS.forEach((key, i) => { if (input[key]) bits |= 1 << i; });
    this.recording.inputs.push(bits, input.moveX, input.moveZ, input.yaw, input.pitch, input.weapon);
  }
  action(kind: Action['kind'], value: string) { if (this.recording) this.recording.actions.push({ tick: this.recording.inputs.length / STRIDE, kind, value }); }
  stop() { const r = this.recording; this.recording = null; return r; }
}
export class Playback {
  readonly sim: Simulation; private tick = 0;
  constructor(readonly recording: Recording) {
    const p = recording.player; this.sim = new Simulation(recording.options); this.sim.addPlayer(p.id, p.name, p.heroId, 0); if (p.look) this.sim.setLook(p.id, p.look); this.sim.fillBots();
  }
  get done() { return this.tick * STRIDE >= this.recording.inputs.length || this.sim.state.match.phase === 'finished'; }
  get progress() { return this.tick * STRIDE / Math.max(1, this.recording.inputs.length); }
  step() {
    if (this.done) return;
    const id = this.recording.player.id;
    for (const a of this.recording.actions) if (a.tick === this.tick) {
      if (a.kind === 'hero') this.sim.switchHero(id, a.value); else if (a.kind === 'comms') this.sim.comms(id, a.value); else if (a.kind === 'look') { try { this.sim.setLook(id, JSON.parse(a.value)); } catch { /* ignore */ } }
      else if (a.kind === 'emote') this.sim.emote(id, a.value); else if (a.kind === 'spray') this.sim.spray(id, a.value); else this.sim.voice(id, a.value);
    }
    const r = this.recording.inputs, o = this.tick * STRIDE, input: Input = { ...emptyInput(), moveX: r[o + 1], moveZ: r[o + 2], yaw: r[o + 3], pitch: r[o + 4], weapon: r[o + 5] };
    BITS.forEach((key, i) => { input[key] = (r[o] & (1 << i)) !== 0; });
    this.sim.step(1 / 60, new Map([[this.recording.player.id, input]])); this.tick++;
  }
}
