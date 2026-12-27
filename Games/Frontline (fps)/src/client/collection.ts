import { DEFAULTS, DUPLICATE, ENDORSEMENTS, GOLDEN_COST, ITEM, ITEMS, PRICE, isDefault, type Endorsement, type Item, type ItemKind, type Look, type Rarity } from '../shared/cosmetics';

// The player's collection, stored in this browser: unlocked cosmetics, what each hero has equipped, currencies,
// unopened loot boxes, and endorsements received.
type Equip = Partial<Record<Exclude<ItemKind, 'golden'>, string>> & { golden?: boolean };
export type CollectionState = {
  owned: string[]; equipped: Record<string, Equip>; credits: number; points: number; boxes: number;
  endorsements: Record<Endorsement, number>; endorsePoints: number;
};
export type BoxItem = { item: Item | null; credits: number; duplicate: boolean };
const KEY = 'frontline-collection';
function load(): CollectionState {
  let saved: Partial<CollectionState> | null = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { saved = null; }
  // Every profile starts with three loot boxes to open.
  return { owned: [], equipped: {}, credits: 0, points: 0, boxes: 3, endorsements: { sportsmanship: 0, shotcaller: 0, teammate: 0 }, endorsePoints: 0, ...(saved ?? {}) };
}
const ODDS: [Rarity, number][] = [['legendary', .025], ['epic', .085], ['rare', .3]];
export class Collection {
  state = load();
  private owned = new Set(this.state.owned);
  save() { this.state.owned = [...this.owned]; try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch { /* Private browsing: the collection lasts for this session. */ } }
  owns(id: string) { const item = ITEM[id]; return !!item && (isDefault(item) || this.owned.has(id)); }
  // The equipped variant of each kind for a hero, falling back to the defaults.
  equipped(hero: string) { const e = this.state.equipped[hero] ?? {}; return { skin: e.skin ?? DEFAULTS.skin, spray: e.spray ?? DEFAULTS.spray, voice: e.voice ?? DEFAULTS.voice, pose: e.pose ?? DEFAULTS.pose, emote: e.emote ?? DEFAULTS.emote, golden: !!e.golden }; }
  look(hero: string): Look & { endorsement: number } { const e = this.equipped(hero); return { skin: e.skin, golden: e.golden, endorsement: this.endorsementLevel }; }
  equip(id: string) {
    const item = ITEM[id]; if (!item || !this.owns(id)) return false;
    const e = this.state.equipped[item.hero] ??= {};
    if (item.kind === 'golden') e.golden = !e.golden; else e[item.kind] = item.variant;
    this.save(); return true;
  }
  isEquipped(id: string) { const item = ITEM[id]; if (!item) return false; const e = this.equipped(item.hero); return item.kind === 'golden' ? e.golden : e[item.kind] === item.variant; }
  // Credits buy anything except golden weapons, which cost competitive points.
  price(id: string) { const item = ITEM[id]; return item.kind === 'golden' ? GOLDEN_COST : PRICE[item.rarity]; }
  canAfford(id: string) { const item = ITEM[id]; return item.kind === 'golden' ? this.state.points >= GOLDEN_COST : this.state.credits >= PRICE[item.rarity]; }
  buy(id: string) {
    const item = ITEM[id]; if (!item || this.owns(id) || !this.canAfford(id)) return false;
    if (item.kind === 'golden') this.state.points -= GOLDEN_COST; else this.state.credits -= PRICE[item.rarity];
    this.owned.add(id); this.save(); return true;
  }
  grantBoxes(n: number) { if (n > 0) { this.state.boxes += n; this.save(); } }
  addPoints(n: number) { if (n > 0) { this.state.points += n; this.save(); } }
  // Four items, at least one rare or better. Unowned items are favoured; duplicates convert to credits.
  openBox(random = Math.random): BoxItem[] | null {
    if (this.state.boxes <= 0) return null;
    this.state.boxes--;
    const rolls: Rarity[] = Array.from({ length: 4 }, (): Rarity => { const r = random(); let acc = 0; for (const [rarity, p] of ODDS) { acc += p; if (r < acc) return rarity; } return 'common'; });
    if (!rolls.some(r => r !== 'common')) rolls[Math.floor(random() * 4)] = 'rare';
    const out: BoxItem[] = rolls.map(rarity => {
      // A common slot is sometimes a small pile of credits instead of an item.
      if (rarity === 'common' && random() < .15) return { item: null, credits: 25, duplicate: false };
      const pool = ITEMS.filter(i => i.rarity === rarity && i.kind !== 'golden' && !isDefault(i)), fresh = pool.filter(i => !this.owned.has(i.id));
      const from = fresh.length && random() < .8 ? fresh : pool, item = from[Math.floor(random() * from.length)];
      if (this.owned.has(item.id)) return { item, credits: DUPLICATE[rarity], duplicate: true };
      this.owned.add(item.id); return { item, credits: 0, duplicate: false };
    });
    this.state.credits += out.reduce((sum, x) => sum + x.credits, 0);
    this.save(); return out;
  }
  // Endorsement level 1–5 follows recent endorsements: each match decays the total by a tenth.
  get endorsementLevel() { const p = this.state.endorsePoints; return p >= 14 ? 5 : p >= 9 ? 4 : p >= 5 ? 3 : p >= 2 ? 2 : 1; }
  receiveEndorsement(kind: string) { if (!(kind in ENDORSEMENTS)) return; this.state.endorsements[kind as Endorsement]++; this.state.endorsePoints += 1; this.save(); }
  decayEndorsements() { this.state.endorsePoints = Math.round(this.state.endorsePoints * .9 * 100) / 100; this.save(); }
  progress(hero: string) { const all = ITEMS.filter(i => i.hero === hero && i.kind !== 'golden'); return { owned: all.filter(i => this.owns(i.id)).length, total: all.length }; }
}
