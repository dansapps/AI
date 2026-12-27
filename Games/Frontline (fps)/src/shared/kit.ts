import type { Simulation } from './simulation';
import type { Actor, Field, Input, Projectile, V3 } from './types';

// Hero kits beyond the original core are registered here so each hero's rules live in its own module (src/shared/kits/).
// The simulation calls these hooks at fixed points; every hook is optional.
export type BotContext = {
  target?: Actor; enemies: Actor[]; injured: Actor[]; allies: Actor[]; dead: Actor[];
  distance: number; enemyDistance: number; think: boolean; goal: V3; setGoal: (goal: V3) => void;
};
export type Kit = {
  // Activates an alt/shift/E ability by id; returns true when it was used and should start its cooldown.
  ability?(sim: Simulation, a: Actor, id: string, input: Input, slot: number): boolean;
  // Activates the ultimate; returns false to keep the charge (for example when no target is available).
  ultimate?(sim: Simulation, a: Actor, id: string): boolean;
  // Handles primary fire completely when it returns true.
  primary?(sim: Simulation, a: Actor, input: Input): boolean;
  // Runs every tick while alive, including while stunned.
  passive?(sim: Simulation, a: Actor, input: Input, dt: number): void;
  // Runs after the standard velocity and gravity update and before collision, so it can override velocity.
  move?(sim: Simulation, a: Actor, input: Input, dt: number): void;
  speed?(sim: Simulation, a: Actor, input: Input): number;
  // Adjusts damage taken by this hero before shields and health absorb it.
  incoming?(sim: Simulation, target: Actor, amount: number, source: Actor | undefined, kind: string): number;
  // Called when damage would eliminate this hero; return true when the hero survives in another form.
  lethal?(sim: Simulation, a: Actor, source: Actor | undefined, kind: string): boolean;
  died?(sim: Simulation, a: Actor, source: Actor | undefined): void;
  bot?(sim: Simulation, a: Actor, input: Input, ctx: BotContext): void;
  // Returns true when this hero's active ability intercepts an enemy projectile on its current path segment.
  absorbs?(sim: Simulation, a: Actor, p: Projectile, travel: number): boolean;
  // Initializes hero resources when spawning or transforming into this hero.
  spawned?(sim: Simulation, a: Actor): void;
  reloaded?(sim: Simulation, a: Actor): void;
  // Magazine size when it depends on the hero's current configuration.
  ammo?(a: Actor, time: number): number;
  // Short HUD line describing a hero-specific resource; must be a pure function of replicated state.
  hud?(a: Actor, time: number): string;
  // Alt-fire ability ids that repeat while the button is held.
  held?: string[];
  // Statuses during which primary fire is unavailable.
  busy?: string[];
  healer?: boolean;
};
export type ProjectileKind = {
  tick?(sim: Simulation, p: Projectile, owner: Actor, dt: number): void;
  // Returns true when the projectile is spent; false keeps it alive (bouncing, sticking, piercing).
  impact?(sim: Simulation, p: Projectile, owner: Actor, hit: Actor | null, headshot: boolean): boolean;
  passBarriers?: boolean; headshot?: boolean; hitAllies?: boolean;
  // ghost projectiles pass through heroes; phase projectiles pass through walls.
  ghost?: boolean; phase?: boolean;
};
export type FieldKind = {
  tick?(sim: Simulation, f: Field, owner: Actor, dt: number): void;
  // Height of the shootable body above the field position, for deployables with hp.
  body?: number; size?: number;
};
export const KITS: Record<string, Kit> = {};
export const PROJECTILES: Record<string, ProjectileKind> = {};
export const FIELDS: Record<string, FieldKind> = {};
