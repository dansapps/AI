import { Simulation } from './simulation';
import { HEROES } from './heroes';
import { MAPS, mapForMode } from './maps';
import { emptyInput, type GameOptions, type GameState, type Input, type Mode, type Team } from './types';
import { ENDORSEMENTS } from './cosmetics';

// Transport-neutral match room shared by the Node WebSocket server and browser-hosted direct matches.
export type RoomMember = { id: string; input: Input; updated: number; send: (data: unknown) => void; spectator?: boolean };
export type JoinRequest = { rejoin?: unknown; mode?: unknown; mapId?: unknown; difficulty?: unknown; heroId?: unknown; name?: unknown; competitive?: unknown; mystery?: unknown; noLimits?: unknown; teamSize?: unknown; bots?: unknown; respawnScale?: unknown; ultScale?: unknown; damageScale?: unknown; healScale?: unknown; cooldownScale?: unknown; spectator?: unknown; look?: unknown };
export const roomOptions = (packet: JoinRequest, preparation = 12): GameOptions => {
  const mode: Mode = ['control', 'escort', 'assault', 'hybrid', 'deathmatch', 'elimination', 'ctf', 'ffa', 'horde'].includes(String(packet.mode)) ? packet.mode as Mode : 'control';
  const mapId = typeof packet.mapId === 'string' && MAPS[packet.mapId] ? packet.mapId : mapForMode(mode);
  const difficulty = ['casual', 'standard', 'veteran'].includes(String(packet.difficulty)) ? packet.difficulty as GameOptions['difficulty'] : 'standard';
  const range = (value: unknown, lo: number, hi: number, fallback: number) => typeof value === 'number' && Number.isFinite(value) ? Math.max(lo, Math.min(hi, value)) : fallback;
  const custom = { teamSize: Math.round(range(packet.teamSize, 1, 6, 6)), bots: packet.bots !== false, respawnScale: range(packet.respawnScale, .25, 3, 1), ultScale: range(packet.ultScale, .25, 5, 1), damageScale: range(packet.damageScale, .25, 4, 1), healScale: range(packet.healScale, .25, 4, 1), cooldownScale: range(packet.cooldownScale, .25, 2, 1) };
  return { mode, mapId, difficulty, preparation, ...custom, roleLock: packet.mystery !== true && packet.noLimits !== true, competitive: packet.competitive === true, mystery: packet.mystery === true, noLimits: packet.noLimits === true };
};
// Wire format: numbers are rounded to millimetres/milliseconds, which roughly halves the JSON size.
export const encode = (data: unknown) => JSON.stringify(data, (_key, value) => typeof value === 'number' && !Number.isInteger(value) ? Math.round(value * 1000) / 1000 : value);
export const cleanName = (name: unknown) => String(name ?? 'PLAYER').replace(/[<>\x00-\x1f]/g, '').slice(0, 20) || 'PLAYER';
export function cleanInput(data: Partial<Record<keyof Input, unknown>>): Input | null {
  const clean = emptyInput();
  for (const key of ['moveX', 'moveZ', 'yaw', 'pitch'] as const) { const value = data[key]; if (typeof value !== 'number' || !Number.isFinite(value)) return null; clean[key] = Math.max(-100000, Math.min(100000, value)); }
  for (const key of ['fire', 'alt', 'jump', 'crouch', 'shift', 'ability', 'ultimate', 'reload', 'melee'] as const) clean[key] = data[key] === true;
  clean.weapon = data.weapon === 1 ? 1 : data.weapon === 2 ? 2 : 0;
  if (typeof data.viewTime === 'number' && Number.isFinite(data.viewTime)) clean.viewTime = data.viewTime;
  return clean;
}
export class GameRoom {
  readonly sim: Simulation;
  readonly members = new Map<string, RoomMember>();
  idleSince = Date.now();
  private ticks = 0;
  // Players who dropped recently, by id: a bot holds their hero until they reconnect (within a minute).
  private departed = new Map<string, { name: string; at: number }>();
  canRejoin(id: unknown) { const d = typeof id === 'string' ? this.departed.get(id) : undefined; return !!d && Date.now() - d.at < 60000 && this.sim.state.actors.some(a => a.id === id && a.bot); }
  constructor(readonly code: string, options: GameOptions) { this.sim = new Simulation(options); this.sim.fillBots(); }
  // Replaces a bot on the less populated team; returns an error message when no compatible slot exists.
  join(id: string, packet: JoinRequest, send: (data: unknown) => void, maxPlayers = 12): string | null {
    if (this.canRejoin(id)) {
      const a = this.sim.state.actors.find(p => p.id === id)!; a.bot = false; a.name = this.departed.get(id)!.name; this.departed.delete(id); this.sim.setLook(id, packet.look);
      this.members.set(id, { id, input: emptyInput(), updated: Date.now(), send });
      send({ type: 'welcome', id, room: this.code, options: this.sim.options, state: this.sim.snapshot(), rejoined: true }); return null;
    }
    // Spectators receive snapshots and chat but occupy no hero slot.
    if (packet.spectator === true) {
      if ([...this.members.values()].filter(m => m.spectator).length >= 6) return 'This room already has 6 spectators.';
      this.members.set(id, { id, input: emptyInput(), updated: Date.now(), send, spectator: true });
      send({ type: 'welcome', id, room: this.code, options: this.sim.options, state: this.sim.snapshot(), spectator: true }); return null;
    }
    if ([...this.members.values()].filter(m => !m.spectator).length >= maxPlayers) return `This room is full (${maxPlayers} players).`;
    const counts = [0, 0];
    for (const m of this.members.values()) { const a = this.sim.state.actors.find(a => a.id === m.id); if (a) counts[a.team]++; }
    // Free-for-all players take any bot's seat (keeping its unique team) or a new seat of their own.
    if (this.sim.state.match.mode === 'ffa') {
      const heroChoice = typeof packet.heroId === 'string' && HEROES[packet.heroId] && !HEROES[packet.heroId].hidden ? packet.heroId : 'ranger', seat = this.sim.state.actors.find(a => a.bot);
      if (!seat && this.sim.state.actors.length >= 8) return 'This free-for-all is full (8 players).';
      const a = seat ?? this.sim.addPlayer(id, cleanName(packet.name), heroChoice, Math.max(1, ...this.sim.state.actors.map(p => p.team)) + 1 as Team);
      a.id = id; a.bot = false; a.name = cleanName(packet.name); a.heroId = heroChoice; this.sim.spawn(a); this.sim.setLook(id, packet.look);
      this.members.set(id, { id, input: emptyInput(), updated: Date.now(), send }); send({ type: 'welcome', id, room: this.code, options: this.sim.options, state: this.sim.snapshot() }); return null;
    }
    // Co-op: every player defends.
    const coop = this.sim.state.match.mode === 'horde';
    if (coop && counts[0] >= this.sim.teamSize) return `This co-op match is full (${this.sim.teamSize} players).`;
    const team: Team = coop || counts[0] <= counts[1] ? 0 : 1, heroId = typeof packet.heroId === 'string' && HEROES[packet.heroId] && !HEROES[packet.heroId].hidden ? packet.heroId : 'ranger';
    const slot = this.sim.state.actors.find(a => a.team === team && a.bot && this.sim.baseId(a) === heroId) ?? this.sim.state.actors.find(a => a.team === team && a.bot && HEROES[this.sim.baseId(a)].role === HEROES[heroId].role);
    // Without bot backfill, players take open seats until the team is full.
    const open = !slot && this.sim.state.actors.filter(a => a.team === team).length < this.sim.teamSize;
    if (!slot && !open) return 'Your team’s slots for that role are full. Choose a different role and join again.';
    if (!slot) { this.sim.addPlayer(id, cleanName(packet.name), heroId, team); this.sim.setLook(id, packet.look); this.members.set(id, { id, input: emptyInput(), updated: Date.now(), send }); send({ type: 'welcome', id, room: this.code, options: this.sim.options, state: this.sim.snapshot() }); return null; }
    slot.id = id; slot.bot = false; slot.name = cleanName(packet.name);
    if (!this.sim.state.actors.some(a => a.team === team && a.id !== id && this.sim.baseId(a) === heroId)) slot.heroId = heroId;
    this.sim.spawn(slot); this.sim.setLook(id, packet.look);
    this.members.set(id, { id, input: emptyInput(), updated: Date.now(), send });
    send({ type: 'welcome', id, room: this.code, options: this.sim.options, state: this.sim.snapshot() });
    return null;
  }
  input(id: string, data: unknown) { const m = this.members.get(id), clean = cleanInput((data ?? {}) as Record<string, unknown>); if (m && clean) { m.input = clean; m.updated = Date.now(); } }
  // Team chat and comms: chat text is cleaned and capped; comms must be one of the fixed callouts.
  chat(id: string, text: unknown, comms = false) {
    const a = this.sim.state.actors.find(p => p.id === id); if (!a) return;
    const clean = String(text ?? '').replace(/[<>\x00-\x1f]/g, '').trim().slice(0, 120); if (!clean) return;
    if (comms) this.sim.comms(id, clean);
    for (const m of this.members.values()) { const b = this.sim.state.actors.find(p => p.id === m.id); if (b?.team === a.team || m.spectator && !comms) m.send({ type: 'chat', from: a.name, hero: a.heroId, text: clean, comms }); }
  }
  // A hero change carries the look the player chose for the new hero.
  hero(id: string, heroId: unknown, look?: unknown) { const success = this.sim.switchHero(id, String(heroId)); if (success && look !== undefined) this.sim.setLook(id, look); this.members.get(id)?.send({ type: 'heroResult', success }); }
  // Emotes, sprays, voice lines, and look changes; the simulation validates each against the cosmetics catalog.
  cosmetic(id: string, kind: unknown, value: unknown) {
    if (this.members.get(id)?.spectator) return;
    if (kind === 'emote') this.sim.emote(id, value); else if (kind === 'spray') this.sim.spray(id, value); else if (kind === 'voice') this.sim.voice(id, value); else if (kind === 'look') this.sim.setLook(id, value);
  }
  // Endorsements go only to other people in the room (at most three per player per match); the receiver's own
  // profile keeps the count.
  private endorsed = new Map<string, Set<string>>();
  endorse(id: string, target: unknown, kind: unknown) {
    const from = this.sim.state.actors.find(a => a.id === id), to = typeof target === 'string' ? this.members.get(target) : undefined, given = this.endorsed.get(id) ?? new Set<string>();
    if (!from || !to || to.id === id || to.spectator || typeof kind !== 'string' || !(kind in ENDORSEMENTS) || given.has(to.id) || given.size >= 3) return;
    given.add(to.id); this.endorsed.set(id, given); to.send({ type: 'endorsed', from: from.name, kind });
  }
  // Messages every transport (server sockets, direct-connect peers) forwards once a member has joined.
  handle(id: string, packet: { type?: unknown; [key: string]: unknown }) {
    if (packet.type === 'input') this.input(id, packet.input); else if (packet.type === 'hero') this.hero(id, packet.heroId, packet.look);
    else if (packet.type === 'chat') this.chat(id, packet.text, packet.comms === true); else if (packet.type === 'cosmetic') this.cosmetic(id, packet.kind, packet.value);
    else if (packet.type === 'endorse') this.endorse(id, packet.target, packet.kind);
  }
  leave(id: string) {
    const member = this.members.get(id); if (!member || !this.members.delete(id)) return;
    const actor = this.sim.state.actors.find(a => a.id === id); if (actor && !member.spectator) this.departed.set(id, { name: actor.name, at: Date.now() });
    this.idleSince = Date.now();
    const a = this.sim.state.actors.find(a => a.id === id);
    if (a && this.sim.options.bots === false) this.sim.state.actors = this.sim.state.actors.filter(p => p !== a); else if (a) { a.bot = true; a.name = 'BACKFILL'; }
  }
  // Advances one fixed 60 Hz tick; members receive a snapshot every third tick.
  tick(local?: Map<string, Input>): GameState | null {
    this.ticks++;
    const inputs = new Map<string, Input>(local);
    for (const m of this.members.values()) if (!m.spectator) inputs.set(m.id, Date.now() - m.updated < 300 ? m.input : { ...emptyInput(), yaw: m.input.yaw, pitch: m.input.pitch });
    this.sim.step(1 / 60, inputs);
    if (this.ticks % 3 !== 0) return null;
    // Snapshots carry only recent events; clients skip ids they have already seen, so a dropped snapshot loses nothing.
    const state = this.sim.snapshot(), now = this.sim.state.match.time; state.events = state.events.filter(e => e.time > now - .75);
    for (const m of this.members.values()) m.send({ type: 'state', state });
    return state;
  }
}
