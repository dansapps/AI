export type Team = 0 | 1;
export type Role = 'tank' | 'damage' | 'support';
// deathmatch (team) and elimination are Arcade modes played on the symmetric Control arenas.
// ffa is free-for-all deathmatch: every player gets a unique team number at runtime (2, 3, …).
// horde is the co-op event: four defenders (team 0) hold a gate against scripted waves (team 1).
export type Mode = 'control' | 'escort' | 'assault' | 'hybrid' | 'practice' | 'deathmatch' | 'elimination' | 'ctf' | 'ffa' | 'horde';
export const ARCADE: Mode[] = ['deathmatch', 'ffa', 'elimination', 'ctf', 'horde'];
// Capture the Flag: flags[t] belongs to team t; carrier is an actor id or ''.
export type Flag = { home: V3; pos: V3; carrier: string; dropped: number };
// Communication wheel callouts, clockwise from the top.
export const COMMS = ['GROUP UP', 'ULTIMATE STATUS', 'ATTACK', 'THANKS', 'NEED HEALING', 'HELLO', 'DEFEND', 'ACKNOWLEDGED'];
export type V3 = { x: number; y: number; z: number };
export type Ability = { id: string; name: string; description: string; cooldown: number };
export type Weapon = {
  name: string; type: 'hitscan' | 'projectile' | 'melee' | 'beam' | 'heal';
  damage: number; rate: number; ammo: number; reload: number; range: number;
  spread?: number; pellets?: number; speed?: number; splash?: number; heal?: number; headshot?: number;
};
export type Hero = {
  id: string; name: string; role: Role; title: string; color: string; description: string;
  health: number; armor: number; shields: number; speed: number; radius: number; height: number;
  weapon: Weapon; alt: Ability; shift: Ability; e: Ability; ultimate: Ability;
  ultCost: number; passive: string; icon: string;
  // Alternate forms (a mech pilot, for example) are hidden from the roster and resolve to their base hero for selection rules.
  hidden?: boolean; base?: string;
};
export type Input = {
  moveX: number; moveZ: number; yaw: number; pitch: number;
  fire: boolean; alt: boolean; jump: boolean; crouch: boolean;
  shift: boolean; ability: boolean; ultimate: boolean; reload: boolean; melee: boolean; weapon: number;
  // Network clients report the match time they were looking at, for lag-compensated hitscan.
  viewTime?: number;
};
export type Stats = { eliminations: number; deaths: number; assists: number; damage: number; healing: number; blocked: number; objective: number };
export type Actor = {
  id: string; name: string; heroId: string; team: Team; bot: boolean;
  pos: V3; vel: V3; yaw: number; pitch: number; grounded: boolean;
  hp: number; shieldHp: number; overhealth: number; ammo: number; ult: number; cooldowns: number[];
  reload: number; fireTimer: number; meleeTimer: number; respawn: number; alive: boolean;
  status: Record<string, number>; stats: Stats; lastDamage: number;
  barrier: number; charges: number; chargeTimer: number; energy: number;
  target: string | null; beamTarget: string | null; lastInput: Input;
  history: { time: number; pos: V3; hp: number }[];
  contributors: Record<string, number>;
  // Set while a hero temporarily plays as another form; the actor returns to this hero afterwards.
  baseHero?: string;
  // Damage taken is divided by this (co-op champions and bosses); it survives respawns and resurrection.
  toughness?: number;
  // Cosmetics chosen by the player (see cosmetics.ts); they change only how the hero is drawn.
  skin?: string; golden?: boolean; endorsement?: number;
};
export type Projectile = {
  id: number; owner: string; team: Team; pos: V3; vel: V3; life: number;
  damage: number; radius: number; splash: number; kind: string; gravity: number; heal: number;
  bounces?: number; target?: string; data?: number; hits?: string[];
};
export type Field = {
  id: number; owner: string; team: Team; pos: V3; radius: number; life: number;
  kind: string; strength: number;
  // Deployables (turrets, teleporters, drones) can be shot; hp is absent for intangible areas.
  hp?: number; maxHp?: number; yaw?: number; vel?: V3; target?: string; data?: number; link?: number; timer?: number;
};
export type Barrier = {
  id: number; owner: string; team: Team; pos: V3; yaw: number;
  hp: number; maxHp: number; width: number; height: number; radius: number; life: number; attached: boolean;
  vel?: V3; kind?: string;
};
export type GameEvent = {
  id: number; time: number; type: string; pos: V3; end?: V3;
  actor?: string; target?: string; value?: number; text?: string; team?: Team; kind?: string;
};
export type Box = { x: number; y: number; z: number; w: number; h: number; d: number; style: string };
// Temporary destructible geometry created by abilities; it blocks movement and shots like map boxes.
export type Wall = Box & { id: number; owner: string; team: Team; hp: number; life: number };
// A ramp rises along +axis (direction 1) or -axis (direction -1) from `base` to `base + height`.
export type Ramp = { x: number; z: number; w: number; d: number; height: number; direction: 1 | -1; axis?: 'x' | 'z'; base?: number };
// Open pits: there is no floor inside, and heroes who fall in are eliminated.
export type Hole = { x: number; z: number; w: number; d: number };
export type Theme = 'coast' | 'night' | 'desert' | 'snow' | 'garden' | 'castle' | 'urban' | 'canyon';
// One playable arena. Control maps have one arena per round (stage); other modes use a single arena.
// For attack/defense arenas, spawns are [attack, defense]; spawnStages replace them as the attack progresses.
export type MapDef = {
  id: string; name: string; location: string; tagline: string; theme: Theme;
  width: number; depth: number; boxes: Box[]; ramps: Ramp[]; spawns: [V3, V3];
  points: V3[]; route: V3[]; packs: { pos: V3; amount: number }[];
  holes?: Hole[]; spawnStages?: [V3, V3][]; checkpoints?: number[]; stage?: string;
  // Co-op arenas: where attacking waves enter.
  doors?: V3[];
};
// A selectable map: its mode and the arena ids played in order (three rounds for Control).
export type MapSet = { id: string; name: string; location: string; tagline: string; mode: Exclude<Mode, 'practice'>; stages: string[] };
export type Match = {
  mode: Mode; mapId: string; phase: 'prepare' | 'playing' | 'roundEnd' | 'finished';
  time: number; phaseTimer: number; remaining: number; round: number;
  score: [number, number]; progress: [number, number]; owner: Team | -1;
  capture: number; capturing: Team | -1; contested: boolean;
  overtime: number; overtimeActive: boolean; objectiveIndex: number;
  payload: number; checkpoint: number; attacker: Team; winner: Team | -1;
  objective: V3; payloadIdle: number;
  // Current spawn rooms by team, replicated so clients can draw them.
  spawns: [V3, V3]; stage: number;
  // Competitive attack/defense: each team attacks once (half 1 and 2); attempts record each team's attack by team index.
  competitive: boolean; half: number; attempts: (Attempt | null)[];
  flags: Flag[];
  horde?: Horde;
};
// Co-op wave state shown to every client: the current wave, how many attackers remain in it, the gate's health, and the
// countdown between waves.
export type Horde = { wave: number; waves: number; left: number; total: number; gate: number; gateMax: number; pause: number };
export type Attempt = { score: number; progress: number; bank: number; complete: boolean };
export type GameState = {
  tick: number; actors: Actor[]; projectiles: Projectile[]; fields: Field[]; barriers: Barrier[]; walls: Wall[];
  events: GameEvent[]; packs: number[]; match: Match;
};
export type GameOptions = { mode: Mode; mapId: string; difficulty: 'casual' | 'standard' | 'veteran'; seed?: number; preparation?: number; roleLock?: boolean; competitive?: boolean;
  // Arcade modifiers: mystery heroes (random hero on every spawn) and no limits (duplicates allowed, no role lock).
  mystery?: boolean; noLimits?: boolean;
  // Custom game settings: players per team, bot backfill, and scaling for respawn time, ultimate charge, damage, and healing.
  teamSize?: number; bots?: boolean; respawnScale?: number; ultScale?: number; damageScale?: number; healScale?: number; cooldownScale?: number };
export const emptyInput = (): Input => ({ moveX: 0, moveZ: 0, yaw: 0, pitch: 0, fire: false, alt: false, jump: false, crouch: false, shift: false, ability: false, ultimate: false, reload: false, melee: false, weapon: 0 });
