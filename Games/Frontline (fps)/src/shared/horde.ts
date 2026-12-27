import { add, flatDist, v } from './math';
import type { Actor, GameState, MapDef, Team, V3 } from './types';

// Co-op wave defense (the seasonal event mode): four defenders hold a gate while scripted waves of husks and
// champions attack from the far end of the arena. The run is lost when the gate falls and won when every wave is cleared.
export const CHAMPIONS: Record<string, { heroId: string; name: string; toughness: number }> = {
  brute: { heroId: 'goliath', name: 'THE BRUTE', toughness: 2 },
  shade: { heroId: 'wraith', name: 'THE SHADE', toughness: 2 },
  witch: { heroId: 'solace', name: 'THE WITCH', toughness: 1.25 },
  sapper: { heroId: 'fuse', name: 'THE SAPPER', toughness: 1.5 },
  tyrant: { heroId: 'bulwark', name: 'THE IRON TYRANT', toughness: 4 },
};
export const HORDE_WAVES: { husks: number; champions?: string[] }[] = [
  { husks: 8 }, { husks: 12 }, { husks: 12, champions: ['brute'] }, { husks: 16, champions: ['sapper'] },
  { husks: 14, champions: ['shade', 'witch'] }, { husks: 20, champions: ['brute', 'sapper'] }, { husks: 20, champions: ['shade', 'witch', 'brute'] },
  { husks: 14, champions: ['tyrant', 'witch', 'sapper'] },
];
export const GATE_HEALTH = 5000;
// At most this many attackers are alive at once; the rest wait their turn.
const CROWD = 12;
// Gate damage: a husk that reaches the gate detonates; champions and bosses batter it while standing at it.
const DETONATION = 150, BATTER = 25;

// The parts of the simulation the director drives.
export type HordeHost = { state: GameState; map: MapDef; random: () => number; time: number; options: { difficulty: string };
  addPlayer(id: string, name: string, heroId: string, team: Team, bot?: boolean): Actor; nextId(): number;
  event(type: string, pos: V3, details?: Record<string, unknown>): void; kill(target: Actor, source?: Actor, kind?: string): void;
  area(a: Actor, pos: V3, radius: number, damage: number, healing?: number, kind?: string): void };

type Spawn = { at: number; heroId: string; name: string; toughness: number };
export class HordeDirector {
  private queue: Spawn[] = [];
  private clock = 0;
  constructor(private sim: HordeHost) {
    sim.state.match.horde = { wave: 0, waves: HORDE_WAVES.length, left: 0, total: 0, gate: GATE_HEALTH, gateMax: GATE_HEALTH, pause: 0 };
  }
  // Harder settings bring more and sturdier attackers.
  private get strength() { return this.sim.options.difficulty === 'casual' ? .75 : this.sim.options.difficulty === 'veteran' ? 1.15 : 1; }
  get gate(): V3 { return this.sim.state.match.objective; }
  private start(wave: number) {
    const h = this.sim.state.match.horde!, plan = HORDE_WAVES[wave - 1], s = this.strength;
    h.wave = wave; h.pause = 0; this.clock = 0; this.queue = [];
    const husks = Math.round(plan.husks * (s > 1 ? 1.15 : s < 1 ? .8 : 1));
    for (let i = 0; i < husks; i++) this.queue.push({ at: 1 + i * 1.25, heroId: 'husk', name: 'HUSK', toughness: s });
    (plan.champions ?? []).forEach((key, i) => { const c = CHAMPIONS[key]; this.queue.push({ at: 4 + i * 9, heroId: c.heroId, name: c.name, toughness: c.toughness * s }); });
    this.queue.sort((a, b) => a.at - b.at);
    h.total = h.left = this.queue.length;
    const boss = plan.champions?.find(k => k === 'tyrant');
    this.sim.event('announce', this.gate, { text: boss ? `FINAL WAVE · ${CHAMPIONS[boss].name} APPROACHES` : `WAVE ${wave}` });
  }
  // A spot at a random entrance, spread out so a group does not spawn inside itself.
  door(): V3 {
    const doors = this.sim.map.doors?.length ? this.sim.map.doors : [this.sim.map.spawns[1]], d = doors[Math.floor(this.sim.random() * doors.length)];
    return add(d, v((this.sim.random() - .5) * 3, 0, (this.sim.random() - .5) * 3));
  }
  step(dt: number) {
    const s = this.sim.state, m = s.match, h = m.horde!;
    if (m.phase !== 'playing') return;
    // Fallen attackers linger briefly for their death animation, then leave the arena.
    s.actors = s.actors.filter(a => a.team === 0 || a.alive || this.sim.time - (a.status.diedAt ?? 0) < 4);
    if (h.wave === 0) { this.start(1); return; }
    if (h.pause > 0) { h.pause = Math.max(0, h.pause - dt); if (h.pause === 0) this.start(h.wave + 1); return; }
    this.clock += dt;
    const attackers = s.actors.filter(a => a.team === 1 && a.alive);
    while (this.queue.length && this.queue[0].at <= this.clock && attackers.length < CROWD) {
      const next = this.queue.shift()!, a = this.sim.addPlayer(`${next.heroId === 'husk' ? 'husk' : 'champion'}-${this.sim.nextId()}`, next.name, next.heroId, 1, true);
      a.toughness = next.toughness; attackers.push(a);
    }
    // Attackers at the gate: husks detonate against it, champions batter it.
    for (const a of attackers) {
      if (!a.alive || flatDist(a.pos, this.gate) > 4) continue;
      if (a.heroId === 'husk') {
        h.gate = Math.max(0, h.gate - DETONATION * this.strength);
        this.sim.area(a, add(a.pos, v(0, 1, 0)), 3.5, 40, 0, 'detonate'); this.sim.kill(a, undefined, 'detonate');
      } else h.gate = Math.max(0, h.gate - BATTER * dt * (a.heroId === CHAMPIONS.tyrant.heroId ? 2 : 1) * this.strength);
    }
    h.left = this.queue.length + attackers.filter(a => a.alive).length;
    if (h.gate <= 0) { m.winner = 1; m.phase = 'finished'; this.sim.event('announce', this.gate, { text: 'THE GATE HAS FALLEN' }); return; }
    if (h.left === 0) {
      if (h.wave >= h.waves) { m.winner = 0; m.phase = 'finished'; m.score[0] = h.wave; this.sim.event('announce', this.gate, { text: 'VICTORY · THE GATE HOLDS' }); return; }
      m.score[0] = h.wave; h.pause = 10; this.sim.event('announce', this.gate, { text: 'WAVE CLEARED' });
    }
  }
}
