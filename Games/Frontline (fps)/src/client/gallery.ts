import { HEROES, ROSTER } from '../shared/heroes';
import { EMOTES, GOLDEN_COST, ITEM, ITEMS, POSES, SKINS, type Item, type ItemKind, type Rarity } from '../shared/cosmetics';
import type { Collection, BoxItem } from './collection';
import type { Studio } from './render';

// Hero gallery (browse, preview, buy, and equip cosmetics) and loot box opening.
export type GalleryContext = {
  modal(html: string): void; close(): void; toast(text: string): void; esc(s: string): string;
  portraits: Record<string, string>; studio: Studio; collection: Collection; say(text: string, hero: string): void; changed(): void;
};
export const RARITY_COLOR: Record<Rarity, string> = { common: '#c9d4d9', rare: '#5cb3ff', epic: '#c77dff', legendary: '#f5b941' };
const TABS: [ItemKind, string][] = [['skin', 'SKINS'], ['emote', 'EMOTES'], ['pose', 'VICTORY POSES'], ['spray', 'SPRAYS'], ['voice', 'VOICE LINES'], ['golden', 'WEAPON']];

// Spray art is drawn on a canvas; portrait sprays finish drawing when the portrait image loads (a 'drawn' event fires).
const sprayCache = new Map<string, HTMLCanvasElement>();
export function sprayCanvas(id: string, portraits: Record<string, string>, fresh = false): HTMLCanvasElement | null {
  const item = ITEM[id]; if (!item || item.kind !== 'spray') return null;
  if (!fresh && sprayCache.has(id)) { const c = sprayCache.get(id)!, copy = document.createElement('canvas'); copy.width = c.width; copy.height = c.height; copy.getContext('2d')!.drawImage(c, 0, 0); return copy; }
  const hero = HEROES[item.hero], c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
  g.lineJoin = 'round';
  if (item.variant === 'icon') {
    g.fillStyle = hero.color; g.beginPath(); g.arc(128, 116, 104, 0, Math.PI * 2); g.fill(); g.fillStyle = '#16222e'; g.beginPath(); g.arc(128, 116, 92, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f5f1e6'; g.font = '900 30px Arial'; g.textAlign = 'center'; g.fillText(hero.name, 128, 246);
    const img = new Image(); img.onload = () => { g.save(); g.beginPath(); g.arc(128, 116, 90, 0, Math.PI * 2); g.clip(); g.drawImage(img, 28, 10, 200, 225); g.restore(); c.dispatchEvent(new Event('drawn')); sprayCache.set(id, c); }; img.src = portraits[hero.id];
  } else if (item.variant === 'emblem') {
    g.translate(128, 128); g.fillStyle = hero.color; g.strokeStyle = '#16222e'; g.lineWidth = 10;
    g.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 - Math.PI / 2; g.lineTo(Math.cos(a) * 110, Math.sin(a) * 110); } g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#16222e'; g.font = '900 120px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(hero.name[0], 0, 8);
    g.strokeStyle = '#f5f1e6'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 80, .3, 1.2); g.stroke(); g.beginPath(); g.arc(0, 0, 80, Math.PI + .3, Math.PI + 1.2); g.stroke();
    sprayCache.set(id, c);
  } else {
    g.translate(128, 132); g.rotate(-.18); g.font = 'italic 900 100px Arial'; const size = Math.min(80, 100 * 210 / g.measureText(hero.name).width);
    g.font = `italic 900 ${size}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 14; g.strokeStyle = '#16222e'; g.strokeText(hero.name, 0, 0); g.fillStyle = hero.color; g.fillText(hero.name, 0, 0);
    g.fillStyle = hero.color; for (let i = -3; i <= 3; i++) { const x = i * 26 + 6, l = 12 + (i * i * 7) % 30; g.fillRect(x, 28, 5, l); g.beginPath(); g.arc(x + 2.5, 28 + l, 4, 0, Math.PI * 2); g.fill(); }
    sprayCache.set(id, c);
  }
  return c;
}

// The image shown for an item: the hero in that skin, pose, or with that emote; sprays draw their own art.
export function itemImage(ctx: GalleryContext, item: Item): string {
  if (item.kind === 'skin') return ctx.studio.portrait(item.hero, { skin: item.variant }, 'stand', true);
  if (item.kind === 'pose') return ctx.studio.portrait(item.hero, ctx.collection.look(item.hero), item.variant, true);
  if (item.kind === 'emote') return ctx.studio.portrait(item.hero, ctx.collection.look(item.hero), item.variant, true);
  if (item.kind === 'golden') return ctx.studio.portrait(item.hero, { ...ctx.collection.look(item.hero), golden: true }, 'heroic', true);
  return ctx.portraits[item.hero];
}

export function openGallery(ctx: GalleryContext, heroId: string, tab: ItemKind = 'skin', preview?: string) {
  const { collection: col, esc } = ctx, hero = HEROES[heroId], items = ITEMS.filter(i => i.hero === heroId && i.kind === tab);
  const shown = preview ? ITEM[preview] : undefined, progress = col.progress(heroId), e = col.equipped(heroId);
  const previewSrc = shown && shown.kind !== 'spray' && shown.kind !== 'voice' ? itemImage(ctx, shown) : ctx.studio.portrait(heroId, col.look(heroId), e.pose, true);
  const state = (i: Item) => col.isEquipped(i.id) ? `<b class="equipped">${i.kind === 'golden' ? 'ON' : 'EQUIPPED'}</b>` : col.owns(i.id) ? `<button data-equip="${i.id}" class="secondary">${i.kind === 'golden' ? 'TURN ON' : 'EQUIP'}</button>`
    : `<button data-buy="${i.id}" class="secondary" ${col.canAfford(i.id) ? '' : 'disabled'}>${i.kind === 'golden' ? `✦ ${GOLDEN_COST}` : `◈ ${col.price(i.id)}`}</button>`;
  ctx.modal(`<button class="close" id="close-gallery" aria-label="Close hero gallery">×</button>
    <span class="eyebrow">HERO GALLERY · <b>◈ ${col.state.credits.toLocaleString()} CREDITS</b> · <b>✦ ${col.state.points} COMPETITIVE POINTS</b></span>
    <div class="gallery">
      <div class="gallery-heroes">${ROSTER.map(h => `<button data-gallery-hero="${h.id}" class="${h.id === heroId ? 'active' : ''}" title="${h.name}" style="--hero-color:${h.color}"><img src="${ctx.portraits[h.id]}" alt="${h.name}"></button>`).join('')}</div>
      <div class="gallery-preview" style="--hero-color:${hero.color}"><img src="${previewSrc}" alt=""><h2>${hero.name}</h2><small>${progress.owned} / ${progress.total} UNLOCKED</small>${shown ? `<span style="color:${RARITY_COLOR[shown.rarity]}">${esc(shown.name)} · ${shown.rarity.toUpperCase()}</span>` : ''}</div>
      <div class="gallery-side">
        <div class="gallery-tabs">${TABS.map(([k, label]) => `<button data-tab="${k}" class="${k === tab ? 'active' : ''}">${label}</button>`).join('')}</div>
        <div class="gallery-items">${items.map(i => `<div class="gallery-item ${col.owns(i.id) ? '' : 'locked'} ${preview === i.id ? 'previewing' : ''}" style="--rarity:${RARITY_COLOR[i.rarity]}"><button class="gallery-name" data-preview="${i.id}">${i.kind === 'spray' ? `<span class="spray-slot" data-spray="${i.id}"></span>` : ''}<span>${esc(i.name)}</span><small>${i.rarity.toUpperCase()}${i.kind === 'voice' ? ' · ▶ PLAY' : ''}</small></button>${state(i)}</div>`).join('')}</div>
        ${tab === 'golden' ? `<p class="muted">Golden weapons cost competitive points: ${GOLDEN_COST} each. Win Competitive matches to earn 10 (3 for a draw).</p>` : tab === 'emote' || tab === 'spray' || tab === 'voice' ? `<p class="muted">In a match, hold <kbd>G</kbd> and point at SPRAY, VOICE LINE, or EMOTE.</p>` : ''}
      </div>
    </div>
    <button id="gallery-boxes" class="primary" ${col.state.boxes ? '' : 'disabled'}>OPEN LOOT BOX (${col.state.boxes})</button>`);
  document.querySelectorAll<HTMLElement>('[data-spray]').forEach(slot => { const c = sprayCanvas(slot.dataset.spray!, ctx.portraits); if (c) slot.append(c); });
  document.getElementById('close-gallery')!.onclick = () => ctx.close();
  document.getElementById('gallery-boxes')!.onclick = () => openBox(ctx, () => openGallery(ctx, heroId, tab));
  document.querySelectorAll<HTMLElement>('[data-gallery-hero]').forEach(b => b.onclick = () => openGallery(ctx, b.dataset.galleryHero!, tab));
  document.querySelectorAll<HTMLElement>('[data-tab]').forEach(b => b.onclick = () => openGallery(ctx, heroId, b.dataset.tab as ItemKind));
  document.querySelectorAll<HTMLElement>('[data-preview]').forEach(b => b.onclick = () => { const item = ITEM[b.dataset.preview!]; if (item.kind === 'voice') ctx.say(item.name.replace(/[“”]/g, ''), item.hero); openGallery(ctx, heroId, tab, item.id); });
  document.querySelectorAll<HTMLElement>('[data-equip]').forEach(b => b.onclick = () => { col.equip(b.dataset.equip!); ctx.changed(); openGallery(ctx, heroId, tab, b.dataset.equip!); });
  document.querySelectorAll<HTMLElement>('[data-buy]').forEach(b => b.onclick = () => { const id = b.dataset.buy!; if (col.buy(id)) { col.equip(id); ctx.toast(`Unlocked ${ITEM[id].name} for ${hero.name}.`); ctx.changed(); } openGallery(ctx, heroId, tab, id); });
}

// Loot boxes: four cards flip over in turn; duplicates show the credits they were worth.
export function openBox(ctx: GalleryContext, done: () => void) {
  const items = ctx.collection.openBox(); if (!items) { done(); return; }
  const best = items.reduce<Rarity>((r, x) => { const order: Rarity[] = ['common', 'rare', 'epic', 'legendary']; return x.item && order.indexOf(x.item.rarity) > order.indexOf(r) ? x.item.rarity : r; }, 'common');
  const card = (x: BoxItem, i: number) => {
    if (!x.item) return `<div class="loot-card" style="--rarity:${RARITY_COLOR.common};--delay:${i * .35}s"><div class="loot-art credits">◈</div><b>${x.credits} CREDITS</b><small>CURRENCY</small></div>`;
    const it = x.item, label = { skin: 'SKIN', spray: 'SPRAY', voice: 'VOICE LINE', pose: 'VICTORY POSE', emote: 'EMOTE', golden: 'WEAPON' }[it.kind];
    return `<div class="loot-card ${it.rarity}" style="--rarity:${RARITY_COLOR[it.rarity]};--delay:${i * .35}s"><div class="loot-art">${it.kind === 'spray' ? `<span class="spray-slot" data-spray="${it.id}"></span>` : `<img src="${itemImage(ctx, it)}" alt="">`}</div><b>${ctx.esc(it.name)}</b><small>${HEROES[it.hero].name} · ${label}</small><em>${x.duplicate ? `DUPLICATE · +${x.credits} ◈` : 'NEW'}</em></div>`;
  };
  ctx.modal(`<span class="eyebrow">LOOT BOX · ${ctx.collection.state.boxes} LEFT · ◈ ${ctx.collection.state.credits.toLocaleString()}</span><h2 style="color:${RARITY_COLOR[best]}">${best === 'legendary' ? 'LEGENDARY!' : best === 'epic' ? 'EPIC!' : 'LOOT BOX'}</h2>
    <div class="loot">${items.map(card).join('')}</div>
    <div class="loot-actions"><button id="box-again" class="primary" ${ctx.collection.state.boxes ? '' : 'disabled'}>OPEN ANOTHER (${ctx.collection.state.boxes})</button><button id="box-done" class="secondary">DONE</button></div>`);
  document.querySelectorAll<HTMLElement>('.loot [data-spray]').forEach(slot => { const c = sprayCanvas(slot.dataset.spray!, ctx.portraits); if (c) slot.append(c); });
  ctx.changed();
  document.getElementById('box-again')!.onclick = () => openBox(ctx, done);
  document.getElementById('box-done')!.onclick = done;
}
