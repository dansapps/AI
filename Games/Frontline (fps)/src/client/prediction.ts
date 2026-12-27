import { Simulation } from '../shared/simulation';
import { MAPS } from '../shared/maps';
import type { Actor, GameState, Input } from '../shared/types';

// Client-side prediction for network clients: the local hero moves immediately using the shared movement rules,
// then eases toward the authoritative position. Large disagreements (knockback, teleports, respawns) snap.
export class Predictor {
  private sim: Simulation | null = null; private arena = ''; private me: Actor | null = null;
  reset() { this.me = null; }
  apply(state: GameState, playerId: string, input: Input, dt: number): GameState {
    const server = state.actors.find(a => a.id === playerId);
    if (!server || !server.alive || state.match.phase === 'finished') { this.me = null; return state; }
    if (!this.sim || this.arena !== state.match.mapId) { this.sim = new Simulation({ mode: state.match.mode, mapId: state.match.mapId, difficulty: 'standard' }); this.sim.map = MAPS[state.match.mapId] ?? this.sim.map; this.arena = state.match.mapId; this.me = null; }
    const sim = this.sim;
    // Only the local hero exists in the prediction world, so predicted charges or landings can never touch other heroes.
    sim.state.match = { ...state.match }; sim.state.walls = state.walls; sim.state.fields = []; sim.state.barriers = []; sim.state.events = [];
    const predicted = this.me && this.me.heroId === server.heroId ? this.me : structuredClone(server);
    const local: Actor = { ...structuredClone(server), pos: predicted.pos, vel: predicted.vel, grounded: predicted.grounded, lastInput: predicted.lastInput };
    sim.state.actors = [local]; sim.predictMove(local, input, Math.min(dt, .05));
    const error = Math.hypot(server.pos.x - local.pos.x, server.pos.y - local.pos.y, server.pos.z - local.pos.z);
    const blend = error > 3 ? 1 : Math.min(1, dt * 5);
    local.pos = { x: local.pos.x + (server.pos.x - local.pos.x) * blend, y: local.pos.y + (server.pos.y - local.pos.y) * blend, z: local.pos.z + (server.pos.z - local.pos.z) * blend };
    if (error > 3) { local.vel = { ...server.vel }; local.grounded = server.grounded; }
    this.me = local;
    return { ...state, actors: state.actors.map(a => a.id === playerId ? { ...a, pos: local.pos, vel: local.vel, grounded: local.grounded } : a) };
  }
}
