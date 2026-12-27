import type { GameEvent, GameState } from '../shared/types';

// Play of the Game: keeps a rolling buffer of match frames and the best-scoring highlight window seen so far.
// Scoring favours eliminations (with multikill bonuses), environmental kills, ultimates, and resurrects.
export type Highlight = { actor: string; score: number; start: number; end: number; frames: GameState[] };
const BEFORE = 8, AFTER = 3, RATE = .1;
export class Highlights {
  private buffer: GameState[] = [];
  private points = new Map<string, { t: number; pts: number }[]>();
  private kills = new Map<string, number[]>();
  private pending: Omit<Highlight, 'frames'> | null = null;
  private lastSample = -1; private lastEvent = 0;
  best: Highlight | null = null;
  reset() { this.buffer = []; this.points.clear(); this.kills.clear(); this.pending = null; this.best = null; this.lastSample = -1; this.lastEvent = 0; }
  record(state: GameState) {
    const t = state.match.time;
    // Co-op attackers are not eligible: the play goes to a defender.
    for (const e of state.events) if (e.id > this.lastEvent) { this.lastEvent = e.id; if (state.match.mode !== 'horde' || e.team === 0) this.score(e, t); }
    if (t - this.lastSample >= RATE) {
      this.lastSample = t; this.buffer.push(structuredClone(state));
      while (this.buffer.length && this.buffer[0].match.time < t - BEFORE - AFTER - 1) this.buffer.shift();
    }
    if (this.pending && t >= this.pending.end) {
      const p = this.pending; this.pending = null;
      const frames = this.buffer.filter(f => f.match.time >= p.start && f.match.time <= p.end);
      if (frames.length > 10 && (!this.best || p.score >= this.best.score)) this.best = { ...p, frames };
    }
  }
  // Ends the match: a highlight still waiting for its closing seconds is kept with the frames available.
  finish() {
    if (this.pending) { const p = this.pending; const frames = this.buffer.filter(f => f.match.time >= p.start); if (frames.length > 10 && (!this.best || p.score >= this.best.score)) this.best = { ...p, end: frames[frames.length - 1].match.time, frames }; this.pending = null; }
    return this.best;
  }
  private score(e: GameEvent, t: number) {
    if (!e.actor) return;
    let pts = 0;
    if (e.type === 'elimination' && e.target !== e.actor) {
      const recent = (this.kills.get(e.actor) ?? []).filter(k => t - k < 5); recent.push(t); this.kills.set(e.actor, recent);
      pts = 100 + 70 * (recent.length - 1) + (e.kind === 'environment' ? 60 : 0);
    } else if (e.type === 'ultimate') pts = 40;
    else if (e.type === 'resurrect') pts = 90;
    if (!pts) return;
    const list = (this.points.get(e.actor) ?? []).filter(p => t - p.t < BEFORE); list.push({ t, pts }); this.points.set(e.actor, list);
    const total = list.reduce((sum, p) => sum + p.pts, 0);
    if (total < 180) return;
    if (this.pending?.actor === e.actor) { this.pending.score = Math.max(this.pending.score, total); this.pending.end = t + AFTER; return; }
    const bar = Math.max(this.best?.score ?? 0, this.pending?.score ?? 0);
    if (total > bar) this.pending = { actor: e.actor, score: total, start: Math.max(0, list[0].t - 2), end: t + AFTER };
  }
}
// Interpolates two recorded frames so replays at 10 Hz still move smoothly.
export function blend(a: GameState, b: GameState, k: number): GameState {
  const lerp = (x: number, y: number) => x + (y - x) * k;
  const angle = (x: number, y: number) => { let d = y - x; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return x + d * k; };
  return { ...b, actors: b.actors.map(n => { const o = a.actors.find(p => p.id === n.id); return o && o.alive === n.alive ? { ...n, pos: { x: lerp(o.pos.x, n.pos.x), y: lerp(o.pos.y, n.pos.y), z: lerp(o.pos.z, n.pos.z) }, yaw: angle(o.yaw, n.yaw), pitch: lerp(o.pitch, n.pitch) } : n; }),
    projectiles: b.projectiles.map(n => { const o = a.projectiles.find(p => p.id === n.id); return o ? { ...n, pos: { x: lerp(o.pos.x, n.pos.x), y: lerp(o.pos.y, n.pos.y), z: lerp(o.pos.z, n.pos.z) } } : n; }) };
}
