import type { GameState } from '../shared/types';

// Snapshots arrive at 20 Hz; between them, clients advance heroes and projectiles along their last known velocity
// (dead reckoning) so motion stays smooth. The extrapolation is capped so a stalled connection does not drift.
export class Smoother {
  private latest: GameState | null = null;
  private received = 0;
  set(state: GameState) { this.latest = state; this.received = performance.now(); }
  clear() { this.latest = null; }
  get raw() { return this.latest; }
  // The match time the extrapolated view represents (sent with inputs for lag compensation).
  get viewTime() { return this.latest ? this.latest.match.time + Math.min(.1, (performance.now() - this.received) / 1000) : 0; }
  get state(): GameState | null {
    const s = this.latest; if (!s) return null;
    const t = Math.min(.1, (performance.now() - this.received) / 1000);
    if (t <= 0) return s;
    return {
      ...s,
      actors: s.actors.map(a => a.alive ? { ...a, pos: { x: a.pos.x + a.vel.x * t, y: Math.max(a.pos.y + a.vel.y * t, a.grounded ? a.pos.y : -100), z: a.pos.z + a.vel.z * t } } : a),
      projectiles: s.projectiles.map(p => ({ ...p, pos: { x: p.pos.x + p.vel.x * t, y: p.pos.y + p.vel.y * t, z: p.pos.z + p.vel.z * t } })),
    };
  }
}
