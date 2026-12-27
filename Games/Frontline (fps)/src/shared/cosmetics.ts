import { HEROES, ROSTER } from './heroes';

// Cosmetics: every unlockable is an id of the form `kind:hero:variant` (golden weapons are `golden:hero`).
// They change only how a hero looks or sounds, never how it plays. The catalog is shared so servers can validate
// what a player shows to others.
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export type ItemKind = 'skin' | 'spray' | 'voice' | 'pose' | 'emote' | 'golden';
// A skin recolours a hero's armour (primary), undersuit (secondary), and light panels (white); legendary skins add a
// piece of costume. Team-coloured light strips are never recoloured so allies and enemies stay readable.
export type Skin = { name: string; rarity: Rarity; primary?: string; secondary?: string; white?: string; metal?: number; extra?: 'crest' | 'horns' | 'halo' };
export const SKINS: Record<string, Skin> = {
  classic: { name: 'Classic', rarity: 'common' },
  verdant: { name: 'Verdant', rarity: 'rare', primary: '#5f9e6e' },
  crimson: { name: 'Crimson', rarity: 'rare', primary: '#b4483f' },
  cobalt: { name: 'Cobalt', rarity: 'rare', primary: '#4a6fc0' },
  sandstone: { name: 'Sandstone', rarity: 'rare', primary: '#c9a66b' },
  midnight: { name: 'Midnight', rarity: 'epic', primary: '#2b3446', secondary: '#11151d', white: '#56627a', metal: .6 },
  gilded: { name: 'Gilded', rarity: 'epic', primary: '#d6b25e', secondary: '#3a2a14', white: '#f3e6c4', metal: .85 },
  frostbite: { name: 'Frostbite', rarity: 'epic', primary: '#d7eef7', secondary: '#5d7f96', white: '#ffffff' },
  paladin: { name: 'Paladin', rarity: 'legendary', primary: '#c9ced6', secondary: '#4b3a26', white: '#e7c36a', metal: .9, extra: 'crest' },
  oni: { name: 'Oni', rarity: 'legendary', primary: '#2a2226', secondary: '#120d10', white: '#b8322c', metal: .3, extra: 'horns' },
  seraph: { name: 'Seraph', rarity: 'legendary', primary: '#f4f1ea', secondary: '#c9b27a', white: '#ffffff', metal: .4, extra: 'halo' },
};
export const SPRAYS = { icon: 'Portrait', emblem: 'Emblem', tag: 'Tag' } as const;
export const POSES = { stand: 'Standing', heroic: 'Heroic', salute: 'Salute', victory: 'Victory' } as const;
export const EMOTES = { wave: 'Wave', cheer: 'Cheer', dance: 'Dance' } as const;
// Two original lines for each hero plus one shared by its role.
const LINES: Record<string, [string, string]> = {
  bulwark: ['Hold the line with me!', 'My shield, your shelter.'], volt: ['Charging up!', 'Let the sparks fly.'], grav: ['Feel the pull.', 'I bend. I do not break.'],
  goliath: ['Reeling you in.', 'Big hook, bigger appetite.'], byte: ['Player one ready!', 'Watch me speedrun this.'], sentinel: ['Holding position.', 'Perimeter secured.'],
  eclipse: ['Mass and silence.', 'The orbit tightens.'], gyro: ['Spin to win!', 'Wheels hot.'], ranger: ['Pushing forward.', 'I have done this before.'],
  blink: ['Already here!', 'Blink and you miss me.'], wraith: ['From the shadows.', 'You will not see me twice.'], kestrel: ['Taking the high road.', 'Air support inbound.'],
  ronin: ['Steady hand, swift blade.', 'The path is clear.'], vesper: ['Patience pays.', 'In my sights.'], forge: ['Fresh off the anvil.', 'Turret is up and humming.'],
  marshal: ['The law has arrived.', 'Six shots, no waste.'], spur: ['Saddle up.', 'My partner has this.'], siege: ['Bzzt. Whirr.', 'Reconfiguring.'],
  gauntlet: ['Strength decides.', 'Brace yourself.'], mimic: ['Copying.', 'Learning by example.'], quiver: ['Breathe, draw, release.', 'Swift and silent.'],
  fuse: ['Kaboom time!', 'Something is about to go bang.'], rime: ['Cool your heels.', 'A little frost never hurt.'], glitch: ['Rewriting the rules.', 'Glitch in the system.'], lattice: ['Precision is beauty.', 'Everything in its place.'],
  solace: ['Back on your feet.', 'Healing on the way.'], tempo: ['Feel the rhythm!', 'Turn it up!'], oracle: ['Rest now.', 'Steady breathing, steady aim.'],
  zenith: ['Find your balance.', 'Calm is a weapon.'], prism: ['An interesting result.', 'Hypothesis confirmed.'], relay: ['Keep breathing.', 'You are not going down today.'],
  aegis: ['Armor up!', 'Fixed and ready.'],
};
const ROLE_LINE = { tank: 'I have got your back.', damage: 'One down.', support: 'Stay close to me.' } as const;
export const voiceLines = (heroId: string): string[] => { const h = HEROES[heroId]; return h ? [...(LINES[heroId] ?? ['Ready.', 'On it.']), ROLE_LINE[h.role]] : []; };

export type Item = { id: string; kind: ItemKind; hero: string; variant: string; name: string; rarity: Rarity };
// Owned from the start: the classic skin, the portrait spray, the first voice line, the standing pose, and the wave emote.
export const DEFAULTS: Record<Exclude<ItemKind, 'golden'>, string> = { skin: 'classic', spray: 'icon', voice: '0', pose: 'stand', emote: 'wave' };
export const ITEMS: Item[] = ROSTER.flatMap(h => [
  ...Object.entries(SKINS).map(([v, s]) => ({ id: `skin:${h.id}:${v}`, kind: 'skin' as const, hero: h.id, variant: v, name: s.name, rarity: s.rarity })),
  ...Object.entries(SPRAYS).map(([v, name]) => ({ id: `spray:${h.id}:${v}`, kind: 'spray' as const, hero: h.id, variant: v, name, rarity: 'common' as const })),
  ...voiceLines(h.id).map((line, i) => ({ id: `voice:${h.id}:${i}`, kind: 'voice' as const, hero: h.id, variant: String(i), name: `“${line}”`, rarity: 'common' as const })),
  ...Object.entries(POSES).map(([v, name]) => ({ id: `pose:${h.id}:${v}`, kind: 'pose' as const, hero: h.id, variant: v, name, rarity: v === 'stand' ? 'common' as const : 'rare' as const })),
  ...Object.entries(EMOTES).map(([v, name]) => ({ id: `emote:${h.id}:${v}`, kind: 'emote' as const, hero: h.id, variant: v, name, rarity: v === 'wave' ? 'common' as const : 'epic' as const })),
  { id: `golden:${h.id}`, kind: 'golden' as const, hero: h.id, variant: 'golden', name: 'Golden weapon', rarity: 'legendary' as const },
]);
export const ITEM = Object.fromEntries(ITEMS.map(i => [i.id, i])) as Record<string, Item>;
export const isDefault = (i: Item) => i.kind !== 'golden' && DEFAULTS[i.kind] === i.variant;
// Credits: prices in the hero gallery and what a duplicate from a loot box is worth.
export const PRICE: Record<Rarity, number> = { common: 25, rare: 75, epic: 250, legendary: 1000 };
export const DUPLICATE: Record<Rarity, number> = { common: 5, rare: 15, epic: 50, legendary: 200 };
// Golden weapons cost competitive points, earned only from Competitive matches.
export const GOLDEN_COST = 300;

// What other players see: validated before it is applied to a replicated hero.
// The endorsement level (1–5) is shown beside the player's name.
export type Look = { skin?: string; golden?: boolean; endorsement?: number };
export const cleanLook = (raw: unknown): Look => {
  const r = (raw ?? {}) as { skin?: unknown; golden?: unknown; endorsement?: unknown };
  return { skin: typeof r.skin === 'string' && SKINS[r.skin] ? r.skin : undefined, golden: r.golden === true, endorsement: typeof r.endorsement === 'number' && Number.isFinite(r.endorsement) ? Math.max(1, Math.min(5, Math.round(r.endorsement))) : undefined };
};
export const cleanEmote = (value: unknown) => typeof value === 'string' && value in EMOTES ? value : null;
export const cleanSpray = (value: unknown) => typeof value === 'string' && ITEM[value]?.kind === 'spray' ? value : null;
// Bots wear a stable skin chosen from their id, so every client draws them the same way.
export function botSkin(id: string, heroId: string): string {
  let h = 2166136261; for (const c of id + heroId) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const roll = (h >>> 0) % 100, pool = Object.keys(SKINS).filter(k => SKINS[k].rarity === (roll < 60 ? 'common' : roll < 88 ? 'rare' : roll < 97 ? 'epic' : 'legendary'));
  return pool[((h >>> 8) >>> 0) % pool.length];
}

// Endorsements: after a match you may commend up to three players.
export const ENDORSEMENTS = { sportsmanship: 'Sportsmanship', shotcaller: 'Shot caller', teammate: 'Good teammate' } as const;
export type Endorsement = keyof typeof ENDORSEMENTS;
