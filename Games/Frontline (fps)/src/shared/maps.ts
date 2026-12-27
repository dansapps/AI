import type { Box, Hole, MapDef, MapSet, Ramp, V3 } from './types';
import { v } from './math';

// Map authoring helpers. Coordinates: x across, z along the map (team 0 / attackers start at +z), y up.
const box = (x: number, z: number, w: number, d: number, h: number, style = 'building', base = 0): Box => ({ x, z, w, d, h, y: base + h / 2, style });
const cover = (x: number, z: number, w = 3, d = 1.2, h = 1.35) => box(x, z, w, d, h, 'cover');
const crate = (x: number, z: number, s = 1.5) => box(x, z, s, s, s, 'crate');
const pillar = (x: number, z: number, s = 1.2, h = 6) => box(x, z, s, s, h, 'pillar');
const platform = (x: number, z: number, w: number, d: number, h: number) => box(x, z, w, d, h, 'platform');
// A slab above head height (roofs, bridges, archway tops) that heroes can walk under.
const slab = (x: number, z: number, w: number, d: number, base: number, h = .8) => box(x, z, w, d, h, 'slab', base);
const ramp = (x: number, z: number, w: number, d: number, height: number, direction: 1 | -1, axis: 'x' | 'z' = 'z', base = 0): Ramp => ({ x, z, w, d, height, direction, axis, base });
const hole = (x: number, z: number, w: number, d: number): Hole => ({ x, z, w, d });
const pack = (x: number, z: number, large = false) => ({ pos: v(x, 0, z), amount: large ? 250 : 75 });
// Walls with doorways: each door is [center, width]; a lintel spans the door when the wall is tall.
function wallX(z: number, x1: number, x2: number, h: number, doors: [number, number][] = [], t = 1, style = 'wall'): Box[] {
  const out: Box[] = []; let at = x1;
  // Doorways are at least 4.4 m so heroes and the navigation grid both fit through.
  for (const [c, w] of [...doors].sort((a, b) => a[0] - b[0]).map(([c, w]) => [c, Math.max(w, 4.4)])) { if (c - w / 2 > at) out.push(box((at + c - w / 2) / 2, z, c - w / 2 - at, t, h, style)); if (h > 4.5) out.push(slab(c, z, w, t, 4, h - 4)); at = c + w / 2; }
  if (x2 > at) out.push(box((at + x2) / 2, z, x2 - at, t, h, style));
  return out;
}
function wallZ(x: number, z1: number, z2: number, h: number, doors: [number, number][] = [], t = 1, style = 'wall'): Box[] {
  return wallX(0, z1, z2, h, doors, t, style).map(b => ({ ...b, x, z: b.x, w: b.d, d: b.w }));
}
const perimeter = (w: number, d: number, h = 14) => [box(-w / 2 - 1, 0, 2, d + 4, h), box(w / 2 + 1, 0, 2, d + 4, h), box(0, -d / 2 - 1, w + 4, 2, h), box(0, d / 2 + 1, w + 4, 2, h)];
// Spawn room around (x, z) with doors on the side facing `toward` (+1 = +z, -1 = -z); two-way rooms also open at the back.
function spawnRoom(x: number, z: number, toward: 1 | -1, w = 15, d = 11, h = 6, twoWay = false): Box[] {
  const front = z + toward * d / 2, back = z - toward * d / 2;
  return [...wallX(front, x - w / 2, x + w / 2, h, [[x - 4, 3.2], [x + 4, 3.2]]), ...wallX(back, x - w / 2, x + w / 2, h, twoWay ? [[x, 4.4]] : []), ...wallZ(x - w / 2, Math.min(front, back), Math.max(front, back), h), ...wallZ(x + w / 2, Math.min(front, back), Math.max(front, back), h), slab(x, z, w, d, h - .1, .6)];
}
// Control arenas are point-symmetric about the origin so neither team has a positional advantage.
const mirror = <T extends { x: number; z: number }>(items: T[], flip?: (t: T) => Partial<T>) => [...items, ...items.map(t => ({ ...t, x: -t.x, z: -t.z, ...flip?.(t) }))];
const mirrorRamps = (ramps: Ramp[]) => mirror(ramps, r => ({ direction: -r.direction as 1 | -1 }));
const mirrorPacks = (packs: { pos: V3; amount: number }[]) => [...packs, ...packs.map(p => ({ ...p, pos: v(-p.pos.x, 0, -p.pos.z) }))];
function control(id: string, name: string, stage: string, theme: MapDef['theme'], location: string, tagline: string, half: { boxes: Box[]; ramps?: Ramp[]; packs: { pos: V3; amount: number }[]; holes?: Hole[] }, size = [72, 80]): MapDef {
  const [w, d] = size, spawnZ = d / 2 - 7;
  return { id, name, stage, theme, location, tagline, width: w, depth: d, boxes: [...perimeter(w, d), ...mirror([...spawnRoom(0, spawnZ, -1), ...half.boxes])], ramps: mirrorRamps(half.ramps ?? []), holes: mirror(half.holes ?? []), spawns: [v(0, 0, spawnZ), v(0, 0, -spawnZ)], points: [v(0, 0, 0)], route: [v(0, 0, 0), v(0, 0, 1)], packs: mirrorPacks(half.packs) };
}

const arenas: MapDef[] = [
  // ── HELIOS (Control, coastal island) ─────────────────────────────
  control('helios', 'HELIOS', 'LIGHTHOUSE', 'coast', 'AEGEAN COAST', 'Hold the heart of the city.', {
    boxes: [box(-22, 20, 12, 10, 8), box(23, 21, 9, 8, 7), box(-27, 4, 6, 9, 6), platform(-13, 9, 8, 6, 3.5), cover(-13, 5.7, 8, .5, 1), box(14, 12, 7, 6, 5), cover(0, 7, 5, 1.2), cover(6, 3.5, 1.2, 3), crate(-5, 3), crate(-6.4, 3.4, 1.2), pillar(10, 26, 1.4, 5), pillar(-8, 25, 1.4, 5), cover(4, 17, 4), box(-30, 14, 4, 4, 3)],
    ramps: [ramp(-13, 15.5, 4, 7, 3.5, -1)],
    holes: [hole(32, 6, 8, 16)],
    packs: [pack(-15, 25), pack(16, 16), pack(22, -6, true)],
  }),
  control('helios-ruins', 'HELIOS', 'RUINS', 'coast', 'AEGEAN COAST', 'Hold the heart of the city.', {
    boxes: [...[0, 1, 2, 3, 4, 5].map(i => pillar(Math.cos(i / 6 * Math.PI) * 9, Math.sin(i / 6 * Math.PI) * 9 + .01, 1.3, 5.5)), box(-20, 12, 14, 8, 7), platform(-20, 3, 10, 6, 3.2), cover(-17, 0.3, 6, .5, 1), box(20, 18, 10, 12, 9), box(4, 24, 8, 5, 4), cover(-6, 14, 4), cover(10, 9, 1.2, 4), crate(-1, 18), crate(14, 3)],
    ramps: [ramp(-29, 3, 6, 6, 3.2, -1, 'x')],
    packs: [pack(-12, 20), pack(26, 6, true), pack(6, 13)],
  }),
  control('helios-well', 'HELIOS', 'WELL', 'coast', 'AEGEAN COAST', 'Hold the heart of the city.', {
    boxes: [box(-18, 16, 12, 10, 8), box(18, 14, 10, 14, 6), platform(18, 3.5, 10, 7, 3.2), cover(15, .3, 4, .5, 1), cover(-5, 7, 4), cover(5.5, 5, 1.2, 3), crate(-10, 3), box(-26, -2, 6, 10, 5), pillar(-4, 22, 1.4, 6), pillar(6, 22, 1.4, 6), slab(1, 22, 11.4, 1.4, 6)],
    ramps: [ramp(18, -3.5, 6, 7, 3.2, 1)],
    holes: [hole(0, 0, 4, 4)],
    packs: [pack(-12, 22), pack(24, 22), pack(-24, 6, true)],
  }),
  // ── AURORA (Control, mountain monastery) ─────────────────────────
  control('aurora', 'AURORA', 'SHRINE', 'snow', 'HIMALAYAN MONASTERY', 'Find stillness in the storm.', {
    boxes: [pillar(6, 6, 1.2, 6), pillar(-6, 6, 1.2, 6), slab(0, 6, 13, 3, 6), cover(-3, 8.5, 4), box(-22, 18, 10, 10, 9), box(20, 22, 12, 8, 7), platform(12, 13, 10, 5, 3), cover(12, 10.6, 10, .5, 1), cover(0, 18, 6), crate(-12, 8), crate(-13.3, 9.2, 1.1)],
    ramps: [ramp(19.5, 13, 5, 5, 3, -1, 'x')],
    holes: [hole(-24, 2, 8, 10)],
    packs: [pack(-14, 22), pack(26, 14), pack(-8, 2, true)],
  }),
  control('aurora-village', 'AURORA', 'VILLAGE', 'snow', 'HIMALAYAN MONASTERY', 'Find stillness in the storm.', {
    boxes: [box(-14, 10, 10, 7, 6), box(14, 14, 8, 10, 8), box(-24, 22, 8, 8, 10), platform(0, 14, 8, 4, 3), cover(0, 11.7, 8, .5, 1), cover(-6, 4, 3), cover(7, 2, 1.2, 3), crate(-20, 4), crate(22, 3), box(26, 4, 6, 8, 5), ...wallX(20, -14, 14, 4, [[-8, 4.4], [8, 4.4]])],
    ramps: [ramp(-6.5, 14, 5, 4, 3, 1, 'x')],
    packs: [pack(-8, 20), pack(20, 24), pack(-28, 8, true)],
  }),
  control('aurora-sanctum', 'AURORA', 'SANCTUM', 'snow', 'HIMALAYAN MONASTERY', 'Find stillness in the storm.', {
    boxes: [...wallX(16, -20, 20, 7, [[-10, 4], [10, 4], [0, 4]]), pillar(5, 8, 1.4, 7), pillar(-5, 8, 1.4, 7), box(-26, 10, 6, 18, 8), box(25, 12, 6, 14, 6), platform(18, 4, 6, 6, 3), cover(-8, 3, 3), crate(8, 22), crate(-12, 24), cover(0, 24, 5)],
    ramps: [ramp(18, -2.5, 4, 7, 3, 1)],
    holes: [hole(-14, 0, 4, 8)],
    packs: [pack(-14, 20), pack(16, 22), pack(28, 1, true)],
  }),
  // ── SAKURA (Control, temple garden) ──────────────────────────────
  control('sakura', 'SAKURA', 'GARDEN', 'garden', 'TEMPLE GARDENS', 'Cross the stream. Take the shrine.', {
    boxes: [box(-22, 24, 12, 8, 7), box(22, 22, 10, 10, 9), pillar(-6, 6, 1, 4), pillar(6, 6, 1, 4), slab(0, 6, 13, 2, 4), cover(-3, 3.5, 3), crate(9, 2), box(-24, 4, 8, 10, 5), platform(18, 4, 8, 6, 3.2), cover(18, .8, 8, .5, 1), cover(0, 18, 6), crate(12, 16), crate(-12, 17)],
    ramps: [ramp(18, 10.5, 4, 7, 3.2, -1)],
    holes: [hole(-21, 12, 30, 2.4), hole(23, 12, 26, 2.4)],
    packs: [pack(-14, 20), pack(14, 28), pack(-29, -6, true)],
  }),
  control('sakura-market', 'SAKURA', 'MARKET', 'garden', 'TEMPLE GARDENS', 'Cross the stream. Take the shrine.', {
    boxes: [box(-16, 12, 8, 14, 6), box(16, 14, 8, 10, 7), slab(-9, 8, 6, 8, 3.6, .4), slab(9, 12, 6, 6, 3.6, .4), cover(-9, 5, 4), cover(9, 9, 4), crate(-2, 10), crate(2, 14), box(-27, 22, 6, 10, 8), box(26, 26, 8, 6, 6), cover(0, 22, 5), box(28, 4, 6, 8, 4), crate(-24, 4)],
    packs: [pack(-22, 14), pack(22, 22), pack(6, 23, true)],
  }),
  control('sakura-tower', 'SAKURA', 'TOWER', 'garden', 'TEMPLE GARDENS', 'Cross the stream. Take the shrine.', {
    boxes: [pillar(-7, 7, 1.4, 7), pillar(7, 7, 1.4, 7), slab(0, 7, 15.4, 3, 7), platform(-18, 10, 10, 6, 3.4), cover(-18, 6.8, 10, .5, 1), box(18, 16, 10, 12, 8), box(-24, 26, 8, 6, 6), cover(4, 14, 4), crate(-6, 16), cover(12, 2, 1.2, 4), crate(-28, 4)],
    ramps: [ramp(-18, 16.5, 4, 7, 3.4, -1)],
    packs: [pack(-10, 22), pack(26, 6), pack(-28, 14, true)],
  }),
  // ── NEON (Control, harbour megacity) ─────────────────────────────
  control('neon', 'NEON', 'DOWNTOWN', 'urban', 'HARBOUR MEGACITY', 'Own the streets.', {
    boxes: [box(-20, 20, 12, 12, 12), box(18, 22, 12, 8, 9), box(-26, 2, 8, 12, 7), box(24, 6, 8, 10, 6), platform(-10, 10, 10, 5, 3.4), cover(-10, 7.3, 10, .5, 1), cover(4, 6, 4), crate(10, 2), cover(-2, 16, 1.2, 4), crate(12, 14), slab(8, 22, 8, 4, 4.2), pillar(4.6, 20.6, 1, 4.2), pillar(11.4, 20.6, 1, 4.2)],
    ramps: [ramp(-1.5, 10, 7, 5, 3.4, -1, 'x')],
    packs: [pack(-12, 26), pack(28, 16), pack(-29, -10, true)],
  }),
  control('neon-sanctuary', 'NEON', 'SANCTUARY', 'urban', 'HARBOUR MEGACITY', 'Own the streets.', {
    boxes: [...[0, 1, 2, 3].map(i => pillar(Math.cos(i * Math.PI / 2 + .78) * 8, Math.sin(i * Math.PI / 2 + .78) * 8 + .01, 1.2, 6)), box(-18, 14, 10, 8, 6), box(18, 18, 12, 10, 8), box(0, 17, 8, 3, 4), cover(-8, 12, 4), cover(8, 10, 4), crate(-26, 6), crate(26, 2), cover(-14, 2, 1.2, 4)],
    holes: [hole(-29, 22, 6, 10)],
    packs: [pack(-10, 22), pack(22, 8), pack(24, -18, true)],
  }),
  control('neon-mech', 'NEON', 'MECH BASE', 'urban', 'HARBOUR MEGACITY', 'Own the streets.', {
    boxes: [box(-16, 16, 14, 10, 10), box(16, 14, 10, 12, 8), platform(-6, 6, 8, 6, 3.6), cover(-6, 2.8, 8, .5, 1), cover(8, 4, 4), crate(-20, 4), box(26, 26, 8, 8, 6), cover(0, 18, 6), crate(14, 24), pillar(-26, 26, 1.6, 6)],
    ramps: [ramp(-6, 12.5, 4, 7, 3.6, -1)],
    packs: [pack(-26, 18), pack(24, 4), pack(-6, 26, true)],
  }),
  // ── NIGHTFALL (Escort, night city) ───────────────────────────────
  {
    id: 'nightfall', name: 'NIGHTFALL', theme: 'night', location: 'TRANSIT DISTRICT', tagline: 'Bring the core home.', width: 72, depth: 150,
    boxes: [...perimeter(72, 150), ...spawnRoom(0, 66, -1), ...spawnRoom(24, -8, -1, 13, 10), ...spawnRoom(-24, 28, -1, 13, 10), ...spawnRoom(0, -66, 1),
      box(-22, 52, 20, 14, 10), box(22, 50, 16, 18, 12), cover(-4, 46, 4), crate(6, 44),
      box(-20, 40, 6, 6, 4), box(26, 30, 12, 14, 9), platform(-10, 32, 8, 5, 3.5), cover(-10, 29.2, 8, .5, 1),
      ...wallX(18, -36, -2, 8, [[-10, 4]]), ...wallX(18, 22, 36, 8), slab(10, 18, 24, 1.5, 6), box(-27, 8, 18, 8, 10),
      cover(16, 8, 1.2, 4), cover(8, -4, 4), box(-22, -4, 8, 6, 7), crate(10, -14), box(28, -24, 8, 12, 11), box(-26, -16, 10, 14, 8),
      platform(-14, -22, 6, 8, 3.2), cover(-11.2, -22, .5, 8, 1), box(16, -38, 10, 10, 8), box(-22, -40, 12, 10, 9), cover(-4, -36, 4), cover(10, -48, 4), crate(-12, -52), box(24, -54, 12, 10, 10), box(-24, -56, 10, 8, 7)],
    ramps: [ramp(-3.5, 32, 5, 5, 3.5, -1, 'x'), ramp(-14, -14, 6, 8, 3.2, -1)],
    spawns: [v(0, 0, 66), v(24, 0, -8)], spawnStages: [[v(-24, 0, 28), v(0, 0, -66)], [v(24, 0, -8), v(0, 0, -66)]],
    points: [], route: [v(0, 0, 56), v(0, 0, 42), v(12, 0, 30), v(12, 0, 12), v(0, 0, 0), v(-14, 0, -6), v(-4, 0, -28), v(4, 0, -44), v(0, 0, -58)],
    packs: [pack(-12, 44), pack(14, 40), pack(-29, 20, true), pack(30, 10), pack(-30, -6), pack(14, -26, true), pack(-6, -46), pack(30, -44)],
  },
  // ── REDROCK (Escort, desert canyon road) ─────────────────────────
  {
    id: 'redrock', name: 'REDROCK', theme: 'canyon', location: 'CANYON HIGHWAY', tagline: 'Keep the cargo rolling.', width: 72, depth: 150,
    boxes: [...perimeter(72, 150), ...spawnRoom(-20, 66, -1), ...spawnRoom(-24, 14, -1, 13, 10), ...spawnRoom(24, -20, -1, 13, 10), ...spawnRoom(0, -66, 1),
      box(14, 56, 18, 20, 7), box(-30, 44, 8, 12, 12), cover(-14, 46, 4), crate(4, 40), box(22, 34, 10, 8, 6), platform(12, 26, 10, 6, 3.4), cover(12, 23, 10, .5, 1),
      box(-12, 26, 8, 6, 5), pillar(-2, 14, 1.6, 6), pillar(10, 14, 1.6, 6), slab(4, 14, 13.6, 2, 6), box(26, 6, 10, 18, 10), cover(-6, 4, 1.2, 4), crate(6, -2),
      box(-26, -6, 12, 10, 8), platform(-10, -14, 8, 6, 3), cover(-10, -11, 8, .5, 1), box(14, -36, 10, 8, 7), box(-24, -32, 12, 10, 12), cover(4, -30, 4), crate(-8, -44), box(22, -52, 14, 12, 9), box(-22, -54, 12, 8, 7), cover(6, -54, 1.2, 4)],
    ramps: [ramp(19.5, 26, 5, 6, 3.4, -1, 'x'), ramp(-10, -20, 6, 6, 3, 1)],
    holes: [hole(32, 22, 6, 10), hole(-32, -18, 6, 8)],
    spawns: [v(-20, 0, 66), v(24, 0, -20)], spawnStages: [[v(-24, 0, 14), v(0, 0, -66)], [v(24, 0, -20), v(0, 0, -66)]],
    points: [], route: [v(-6, 0, 58), v(-4, 0, 38), v(4, 0, 20), v(4, 0, 6), v(-4, 0, -4), v(0, 0, -22), v(-4, 0, -40), v(0, 0, -58)],
    packs: [pack(-14, 54), pack(28, 44, true), pack(-30, 30), pack(18, 18), pack(-18, 4, true), pack(12, -12), pack(-30, -44), pack(12, -44, true)],
  },
  // ── SANCTUM (Assault, desert temple) ─────────────────────────────
  {
    id: 'sanctum', name: 'SANCTUM', theme: 'desert', location: 'SAHARA RESEARCH COMPLEX', tagline: 'Breach the ancient gate.', width: 72, depth: 140,
    boxes: [...perimeter(72, 140), ...spawnRoom(0, 61, -1), ...spawnRoom(26, 2, -1, 13, 10), ...spawnRoom(0, -26, 1, 13, 9), ...spawnRoom(0, -61, 1),
      box(-22, 46, 16, 14, 8), box(24, 44, 12, 18, 8), cover(-4, 40, 5), crate(8, 36),
      ...wallX(30, -36, -6, 9, [[-22, 4]]), ...wallX(30, 6, 36, 9, [[22, 4]]), slab(0, 30, 12, 1, 7),
      box(-24, 20, 10, 10, 6), platform(-24, 10, 10, 8, 3.5), cover(-21, 6, 8, .5, 1), cover(-6, 14, 1.2, 4), cover(6, 18, 4), pillar(10, 8, 1.5, 7), pillar(-10, 2, 1.5, 7), crate(14, 14),
      ...wallX(-12, -36, 36, 8, [[-24, 5], [0, 6], [24, 5]]), box(-26, -26, 12, 18, 9), box(26, -36, 12, 16, 9), platform(18, -24, 8, 6, 3.4), cover(18, -21, 8, .5, 1),
      cover(-6, -38, 4), cover(6, -44, 1.2, 4), pillar(-10, -50, 1.6, 8), pillar(10, -50, 1.6, 8), slab(0, -50, 21.6, 2, 8), crate(-16, -44), crate(16, -50)],
    ramps: [ramp(-24, 17.5, 6, 7, 3.5, -1), ramp(18, -30, 6, 6, 3.4, 1)],
    spawns: [v(0, 0, 61), v(0, 0, -26)], spawnStages: [[v(26, 0, 2), v(0, 0, -61)]],
    points: [v(0, 0, 8), v(0, 0, -44)], route: [v(0, 0, 8), v(0, 0, 9)],
    packs: [pack(-16, 36), pack(30, 34, true), pack(-30, 2), pack(14, 2), pack(-30, -16, true), pack(30, -20), pack(-14, -54), pack(20, -56, true)],
  },
  // ── KUROMORI (Assault, castle town) ──────────────────────────────
  {
    id: 'kuromori', name: 'KUROMORI', theme: 'garden', location: 'CASTLE TOWN', tagline: 'Storm the castle gate.', width: 72, depth: 140,
    boxes: [...perimeter(72, 140), ...spawnRoom(-10, 61, -1), ...spawnRoom(-26, 4, -1, 13, 10), ...spawnRoom(20, -22, 1, 13, 9), ...spawnRoom(0, -61, 1),
      box(16, 50, 18, 14, 7), box(-28, 46, 12, 12, 9), cover(-2, 44, 4), crate(-10, 38),
      ...wallX(28, -36, 36, 10, [[0, 7], [26, 4]]), slab(0, 28, 7, 1, 7), box(-20, 18, 12, 8, 6), platform(18, 16, 12, 8, 3.6), cover(18, 11.7, 12, .5, 1), cover(-6, 12, 4), cover(6, 8, 1.2, 4), crate(-14, 4), pillar(0, 18, 1.6, 6),
      box(-26, -12, 12, 12, 8), box(26, -6, 10, 10, 10), ...wallX(-18, -36, 6, 6, [[-12, 4]]), cover(14, -14, 4),
      box(-24, -38, 12, 10, 7), platform(-12, -46, 8, 6, 3), cover(-12, -42.8, 8, .5, 1), box(26, -46, 10, 14, 9), cover(4, -40, 4), crate(12, -50), pillar(-4, -52, 1.4, 6), pillar(6, -52, 1.4, 6), slab(1, -52, 11.4, 1.4, 6)],
    ramps: [ramp(18, 23, 6, 6, 3.6, -1), ramp(-12, -52, 6, 6, 3, 1)],
    spawns: [v(-10, 0, 61), v(20, 0, -22)], spawnStages: [[v(-26, 0, 4), v(0, 0, -61)]],
    points: [v(0, 0, 6), v(0, 0, -44)], route: [v(0, 0, 6), v(0, 0, 7)],
    packs: [pack(-18, 36), pack(28, 36, true), pack(-30, 18), pack(30, 6, true), pack(10, -24), pack(-30, -28), pack(-20, -54, true), pack(18, -56)],
  },
  // ── EASTBROOK (Hybrid, castle village) ───────────────────────────
  {
    id: 'eastbrook', name: 'EASTBROOK', theme: 'castle', location: 'BLACK FOREST', tagline: 'Take the castle. Hold the hall.', width: 72, depth: 150,
    boxes: [...perimeter(72, 150), ...spawnRoom(0, 66, -1), ...spawnRoom(26, 18, -1, 13, 10), ...spawnRoom(-24, -18, -1, 13, 10), ...spawnRoom(0, -66, 1),
      box(-22, 54, 16, 12, 9), box(22, 52, 14, 14, 7), cover(-6, 46, 4), crate(6, 42),
      ...wallX(36, -36, 36, 9, [[-4, 7], [-24, 4], [22, 4]]), slab(-4, 36, 8, 1, 7), platform(16, 30, 10, 6, 3.5), cover(16, 26.7, 10, .5, 1), box(-24, 26, 10, 10, 7), cover(4, 26, 1.2, 4), crate(-10, 22),
      box(-26, 6, 12, 14, 10), box(18, 2, 10, 10, 8), cover(-4, 8, 4), pillar(8, -6, 1.6, 7), pillar(-8, -8, 1.6, 7), crate(12, -16), box(26, -22, 12, 12, 9), platform(-8, -28, 10, 6, 3.4), cover(-8, -24.7, 10, .5, 1),
      ...wallX(-40, -36, 36, 10, [[0, 8], [-24, 4], [24, 4]]), slab(0, -40, 9, 1, 7), cover(-6, -50, 4), cover(8, -52, 1.2, 4), pillar(-10, -56, 1.8, 9), pillar(10, -56, 1.8, 9)],
    ramps: [ramp(23.5, 30, 5, 6, 3.5, -1, 'x'), ramp(-8, -34.5, 6, 7, 3.4, 1)],
    spawns: [v(0, 0, 66), v(26, 0, 18)], spawnStages: [[v(26, 0, 18), v(-24, 0, -18)], [v(-24, 0, -18), v(0, 0, -66)]],
    points: [v(-2, 0, 24)], route: [v(-2, 0, 24), v(-2, 0, 12), v(6, 0, 0), v(0, 0, -14), v(2, 0, -32), v(0, 0, -48), v(0, 0, -58)],
    packs: [pack(-12, 48), pack(30, 44, true), pack(-30, 32), pack(10, 18), pack(-30, -2, true), pack(30, -8), pack(-18, -34), pack(18, -50, true)],
  },
  // ── SILVER CITY (Hybrid, modern downtown) ────────────────────────
  {
    id: 'silvercity', name: 'SILVER CITY', theme: 'urban', location: 'COASTAL METROPOLIS', tagline: 'Escort the exhibit through downtown.', width: 72, depth: 150,
    boxes: [...perimeter(72, 150), ...spawnRoom(-14, 66, -1), ...spawnRoom(-26, 14, -1, 13, 10), ...spawnRoom(26, -22, -1, 13, 10), ...spawnRoom(0, -66, 1),
      box(16, 54, 20, 14, 12), box(-28, 48, 10, 10, 8), cover(0, 46, 4), crate(-8, 40),
      platform(-10, 30, 14, 6, 3.6), cover(-10, 26.7, 14, .5, 1), box(22, 30, 12, 10, 10), pillar(6, 34, 1.4, 6), cover(10, 22, 1.2, 4),
      box(24, 6, 12, 14, 9), box(-12, 2, 8, 8, 6), cover(4, 8, 4), crate(-24, -4), slab(2, -8, 20, 4, 6.5), pillar(-7, -8, 1.4, 6.5), pillar(11, -8, 1.4, 6.5),
      box(-24, -26, 14, 12, 11), platform(12, -34, 10, 6, 3.4), cover(12, -30.7, 10, .5, 1), cover(-12, -38, 4), box(26, -50, 10, 12, 8), box(-24, -52, 12, 10, 7), cover(6, -54, 1.2, 4), crate(-8, -50)],
    ramps: [ramp(-19.5, 30, 5, 6, 3.6, 1, 'x'), ramp(12, -40, 6, 6, 3.4, 1)],
    spawns: [v(-14, 0, 66), v(26, 0, -22)], spawnStages: [[v(-26, 0, 14), v(26, 0, -22)], [v(26, 0, -22), v(0, 0, -66)]],
    points: [v(2, 0, 38)], route: [v(2, 0, 38), v(2, 0, 24), v(-4, 0, 12), v(4, 0, -2), v(4, 0, -20), v(-4, 0, -34), v(0, 0, -48), v(0, 0, -58)],
    packs: [pack(-18, 56), pack(30, 42, true), pack(-30, 30), pack(14, 14), pack(-30, 0, true), pack(30, -10), pack(-12, -44), pack(20, -44, true)],
  },
  // ── FROSTLINE (Escort, mountain research station) ────────────────
  {
    id: 'frostline', name: 'FROSTLINE', theme: 'snow', location: 'ALPINE RESEARCH STATION', tagline: 'Deliver the core before the storm.', width: 72, depth: 150,
    boxes: [...perimeter(72, 150), ...spawnRoom(10, 66, -1), ...spawnRoom(-26, 20, -1, 13, 10), ...spawnRoom(26, -16, -1, 13, 10), ...spawnRoom(0, -66, 1),
      box(-18, 52, 18, 14, 8), box(26, 48, 10, 12, 10), cover(12, 42, 4), crate(-6, 36),
      box(16, 30, 10, 10, 7), platform(-10, 30, 8, 6, 3.4), cover(-10, 26.8, 8, .5, 1), cover(10, 16, 1.2, 4),
      box(-18, 4, 10, 14, 6), box(20, 2, 10, 10, 9), slab(2, 0, 10, 16, 4.6), pillar(-3.6, -7, 1, 4.6), pillar(7.6, -7, 1, 4.6), pillar(-3.6, 7, 1, 4.6), pillar(7.6, 7, 1, 4.6),
      cover(-8, -16, 4), box(-22, -30, 12, 12, 9), box(18, -36, 10, 8, 7), platform(10, -26, 8, 6, 3.2), cover(10, -22.8, 8, .5, 1), cover(-6, -44, 4), crate(8, -50), box(-24, -52, 10, 10, 8), box(24, -54, 10, 8, 6)],
    ramps: [ramp(-10, 36.5, 4, 7, 3.4, -1), ramp(10, -32.5, 4, 7, 3.2, 1)],
    spawns: [v(10, 0, 66), v(26, 0, -16)], spawnStages: [[v(-26, 0, 20), v(0, 0, -66)], [v(26, 0, -16), v(0, 0, -66)]],
    points: [], route: [v(2, 0, 56), v(2, 0, 40), v(-2, 0, 22), v(2, 0, 8), v(2, 0, -8), v(-2, 0, -24), v(2, 0, -42), v(0, 0, -58)],
    packs: [pack(-8, 48), pack(30, 32, true), pack(-30, 30), pack(14, 14), pack(-30, -12, true), pack(30, -26), pack(-12, -40), pack(16, -50, true)],
  },
  // ── IRONWORKS (Assault, night foundry) ───────────────────────────
  {
    id: 'ironworks', name: 'IRONWORKS', theme: 'night', location: 'NORTHERN FOUNDRY', tagline: 'Shut down the foundry.', width: 72, depth: 140,
    boxes: [...perimeter(72, 140), ...spawnRoom(0, 61, -1), ...spawnRoom(26, 6, -1, 13, 10), ...spawnRoom(-22, -24, 1, 13, 9), ...spawnRoom(0, -61, 1),
      box(-20, 46, 14, 12, 9), box(22, 44, 12, 14, 7), cover(-2, 40, 5), crate(10, 36),
      ...wallX(28, -36, 36, 8, [[-14, 6], [12, 6]]), box(0, 24, 10, 8, 6), platform(-22, 14, 10, 8, 3.6), cover(-19, 10, 8, .5, 1), cover(12, 14, 4), crate(4, 4), pillar(-6, 0, 1.6, 6),
      ...wallX(-14, -36, 36, 9, [[-6, 6], [16, 6]]), box(26, -26, 10, 12, 10), cover(6, -24, 4),
      slab(0, -46, 30, 18, 6, .8), pillar(-15, -38, 1.4, 6), pillar(15, -38, 1.4, 6), pillar(-15, -54, 1.4, 6), pillar(15, -54, 1.4, 6), cover(-6, -42, 4), cover(6, -50, 4), crate(-12, -48), box(-28, -46, 8, 12, 7), platform(24, -46, 8, 8, 3), cover(20, -46, .5, 8, 1)],
    ramps: [ramp(-22, 21, 6, 6, 3.6, -1), ramp(24, -38.5, 6, 7, 3, -1)],
    spawns: [v(0, 0, 61), v(-22, 0, -24)], spawnStages: [[v(26, 0, 6), v(0, 0, -61)]],
    points: [v(0, 0, 10), v(0, 0, -46)], route: [v(0, 0, 10), v(0, 0, 11)],
    packs: [pack(-12, 36), pack(30, 32, true), pack(-30, 2), pack(16, 2), pack(-30, -10, true), pack(30, -18), pack(-20, -56), pack(10, -58, true)],
  },
  // ── DUSTWATER (Hybrid, desert film town) ─────────────────────────
  {
    id: 'dustwater', name: 'DUSTWATER', theme: 'canyon', location: 'DESERT FILM STUDIOS', tagline: 'Roll the reel to the final stage.', width: 72, depth: 150,
    boxes: [...perimeter(72, 150), ...spawnRoom(-10, 66, -1), ...spawnRoom(24, 16, -1, 13, 10), ...spawnRoom(-24, -20, -1, 13, 10), ...spawnRoom(0, -66, 1),
      box(16, 52, 16, 12, 7), box(-28, 46, 8, 14, 9), cover(0, 44, 4), crate(-12, 38),
      box(-14, 30, 10, 6, 5), slab(-2, 24, 12, 6, 4.4), pillar(-7.4, 21.6, 1, 4.4), pillar(3.4, 21.6, 1, 4.4), cover(10, 28, 1.2, 4),
      box(-22, 2, 10, 14, 8), box(22, 0, 10, 8, 6), platform(10, -10, 8, 6, 3.2), cover(10, -6.8, 8, .5, 1), cover(-6, -6, 4), crate(4, -20),
      box(20, -32, 12, 10, 9), box(-22, -40, 10, 8, 6), cover(-6, -38, 4), cover(8, -48, 1.2, 4), box(-24, -54, 10, 8, 8), box(24, -54, 10, 10, 7)],
    ramps: [ramp(10, -16.5, 4, 7, 3.2, 1)],
    holes: [hole(33, 30, 6, 14)],
    spawns: [v(-10, 0, 66), v(24, 0, 16)], spawnStages: [[v(24, 0, 16), v(-24, 0, -20)], [v(-24, 0, -20), v(0, 0, -66)]],
    points: [v(-2, 0, 36)], route: [v(-2, 0, 36), v(-2, 0, 20), v(4, 0, 6), v(2, 0, -14), v(-4, 0, -26), v(2, 0, -42), v(0, 0, -58)],
    packs: [pack(-18, 56), pack(28, 40, true), pack(-30, 24), pack(14, 14), pack(-30, -8, true), pack(30, -14), pack(-12, -48), pack(14, -44, true)],
  },
  // ── HARBOR (Escort, canal port town) ─────────────────────────────
  {
    id: 'harbor', name: 'HARBOR', theme: 'coast', location: 'CANAL PORT', tagline: 'Ship the cargo through the canals.', width: 72, depth: 150,
    boxes: [...perimeter(72, 150), ...spawnRoom(-12, 66, -1), ...spawnRoom(26, 24, -1, 13, 10, 6, true), ...spawnRoom(-26, -12, -1, 13, 10, 6, true), ...spawnRoom(0, -66, 1),
      box(14, 54, 16, 12, 9), box(-28, 46, 8, 14, 10), cover(-4, 46, 4), crate(8, 40),
      box(-18, 30, 10, 8, 7), box(16, 38, 8, 6, 5), cover(10, 26, 1.2, 4), crate(-8, 22),
      box(-24, 2, 10, 12, 9), box(22, 0, 10, 10, 7), platform(10, -10, 8, 6, 3.2), cover(10, -6.8, 8, .5, 1), cover(-8, -4, 4),
      box(20, -32, 12, 10, 8), box(-22, -38, 10, 8, 6), cover(-6, -36, 4), cover(8, -46, 1.2, 4), box(-24, -54, 10, 8, 8), box(24, -54, 10, 10, 7)],
    ramps: [ramp(10, -16.5, 4, 7, 3.2, 1)],
    holes: [hole(-20, 11, 32, 3), hole(23, 11, 26, 3), hole(-21, -24, 30, 3), hole(22, -24, 28, 3)],
    spawns: [v(-12, 0, 66), v(26, 0, 24)], spawnStages: [[v(26, 0, 24), v(-26, 0, -12)], [v(-26, 0, -12), v(0, 0, -66)]],
    points: [], route: [v(0, 0, 56), v(2, 0, 36), v(4, 0, 11), v(2, 0, 0), v(-2, 0, -14), v(2, 0, -24), v(-2, 0, -42), v(0, 0, -58)],
    packs: [pack(-14, 52), pack(28, 44, true), pack(-30, 28), pack(16, 6), pack(-30, -8, true), pack(30, -14), pack(-12, -48), pack(16, -44, true)],
  },
  // ── ORBITAL (Assault, orbital research station) ──────────────────
  {
    id: 'orbital', name: 'ORBITAL', theme: 'urban', location: 'LUNAR RESEARCH STATION', tagline: 'Take the station, one module at a time.', width: 72, depth: 140,
    boxes: [...perimeter(72, 140), ...spawnRoom(0, 61, -1), ...spawnRoom(-26, 4, -1, 13, 10), ...spawnRoom(24, -24, 1, 13, 9), ...spawnRoom(0, -61, 1),
      box(-20, 46, 14, 12, 8), box(22, 46, 12, 12, 9), cover(-2, 42, 5), crate(10, 38),
      ...wallX(30, -36, 36, 8, [[-12, 6], [12, 6]]), slab(0, 18, 18, 10, 6, .6), pillar(-8, 14, 1.2, 6), pillar(8, 14, 1.2, 6), pillar(-8, 22, 1.2, 6), pillar(8, 22, 1.2, 6), cover(-4, 10, 4), cover(6, 6, 1.2, 4), platform(22, 10, 10, 8, 3.4), cover(18.2, 10, .5, 8, 1),
      ...wallX(-12, -36, 36, 8, [[-20, 5], [0, 6], [20, 5]]), box(-26, -26, 10, 12, 8), cover(-6, -26, 4),
      box(-24, -46, 10, 10, 7), box(26, -46, 8, 12, 9), platform(10, -38, 8, 6, 3), cover(10, -34.8, 8, .5, 1), cover(-6, -44, 4), crate(6, -52), pillar(-4, -50, 1.4, 5), pillar(14, -50, 1.4, 5)],
    ramps: [ramp(22, 17, 6, 6, 3.4, -1), ramp(10, -44.5, 4, 7, 3, 1)],
    spawns: [v(0, 0, 61), v(24, 0, -24)], spawnStages: [[v(-26, 0, 4), v(0, 0, -61)]],
    points: [v(0, 0, 8), v(0, 0, -44)], route: [v(0, 0, 8), v(0, 0, 9)],
    packs: [pack(-12, 36), pack(30, 34, true), pack(-30, 18), pack(30, 2, true), pack(-30, -16), pack(12, -20), pack(-16, -56, true), pack(20, -56)],
  },
  // ── MIRAGE (Hybrid, desert oasis city) ───────────────────────────
  {
    id: 'mirage', name: 'MIRAGE', theme: 'desert', location: 'OASIS CITY', tagline: 'Escort the relic across the oasis.', width: 72, depth: 150,
    boxes: [...perimeter(72, 150), ...spawnRoom(12, 66, -1), ...spawnRoom(-24, 18, -1, 13, 10), ...spawnRoom(26, -20, -1, 13, 10), ...spawnRoom(0, -66, 1),
      box(-16, 54, 16, 12, 8), box(28, 46, 8, 12, 10), cover(4, 44, 4), crate(-8, 40),
      pillar(-6, 30, 1.4, 6), pillar(6, 30, 1.4, 6), slab(0, 30, 13.4, 2, 6), box(16, 24, 8, 8, 6), cover(-12, 26, 1.2, 4),
      box(-22, 0, 10, 14, 9), box(20, 2, 10, 10, 7), platform(-10, -12, 8, 6, 3.4), cover(-10, -8.8, 8, .5, 1), cover(8, -6, 4), crate(4, -20),
      box(-20, -36, 12, 10, 8), box(22, -40, 10, 8, 6), cover(6, -36, 4), cover(-6, -48, 1.2, 4), box(-24, -54, 10, 8, 7), box(24, -56, 10, 8, 8)],
    ramps: [ramp(-10, -18.5, 4, 7, 3.4, 1)],
    spawns: [v(12, 0, 66), v(-24, 0, 18)], spawnStages: [[v(-24, 0, 18), v(26, 0, -20)], [v(26, 0, -20), v(0, 0, -66)]],
    points: [v(0, 0, 38)], route: [v(0, 0, 38), v(0, 0, 22), v(-2, 0, 6), v(2, 0, -6), v(-2, 0, -24), v(0, 0, -42), v(0, 0, -58)],
    packs: [pack(-4, 56), pack(-30, 34, true), pack(28, 30), pack(-14, 12), pack(30, -6, true), pack(-30, -20), pack(14, -48), pack(-14, -46, true)],
  },
  // ── MERIDIAN (Escort, orbital launch complex) ─────────────────────
  {
    id: 'meridian', name: 'MERIDIAN', theme: 'urban', location: 'ORBITAL LAUNCH COMPLEX', tagline: 'Deliver the guidance core to the launch pad.', width: 72, depth: 150,
    boxes: [...perimeter(72, 150), ...spawnRoom(8, 66, -1), ...spawnRoom(-26, 22, -1, 13, 10, 6, true), ...spawnRoom(26, -4, -1, 13, 10, 6, true), ...spawnRoom(0, -66, 1),
      // Plaza and hangars.
      box(-20, 52, 16, 12, 9), box(26, 52, 8, 12, 8), cover(-6, 44, 4), crate(8, 40), crate(9.4, 41.2, 1.2), platform(18, 34, 10, 6, 3.4), cover(18, 30.8, 10, .5, 1), box(-26, 38, 8, 8, 6),
      // Underpass and office blocks.
      box(-18, 10, 12, 10, 10), box(18, 10, 8, 8, 11), slab(2, 14, 14, 8, 5.5), pillar(-4.6, 10.5, 1.2, 5.5), pillar(8.6, 10.5, 1.2, 5.5), pillar(-4.6, 17.5, 1.2, 5.5), pillar(8.6, 17.5, 1.2, 5.5), cover(12, 22, 1.2, 4), cover(-8, 0, 4),
      platform(-12, -8, 8, 6, 3.2), cover(-12, -4.8, 8, .5, 1),
      // Launch pad approach.
      box(-24, -30, 10, 14, 8), box(22, -36, 10, 10, 7), cover(6, -30, 4), cover(-6, -44, 1.2, 4), crate(10, -48), box(-24, -54, 10, 8, 7), box(24, -54, 10, 8, 9)],
    ramps: [ramp(18, 40.5, 4, 7, 3.4, -1), ramp(-12, -14.5, 4, 7, 3.2, 1)],
    spawns: [v(8, 0, 66), v(26, 0, -4)], spawnStages: [[v(-26, 0, 22), v(0, 0, -66)], [v(26, 0, -4), v(0, 0, -66)]],
    points: [], route: [v(-2, 0, 56), v(2, 0, 40), v(2, 0, 24), v(2, 0, 6), v(-2, 0, -6), v(2, 0, -20), v(-2, 0, -40), v(0, 0, -58)],
    packs: [pack(-8, 52), pack(30, 40, true), pack(-30, 30), pack(15, 17), pack(-30, -4, true), pack(30, -14), pack(-12, -38), pack(14, -46, true)],
  },
  // ── SOLSTICE (Escort, terraced festival village at sunset) ────────
  {
    id: 'solstice', name: 'SOLSTICE', theme: 'garden', location: 'TERRACED VILLAGE', tagline: 'Carry the lantern through the festival streets.', width: 72, depth: 150,
    boxes: [...perimeter(72, 150), ...spawnRoom(-10, 66, -1), ...spawnRoom(24, 26, -1, 13, 10, 6, true), ...spawnRoom(-26, -6, -1, 13, 10, 6, true), ...spawnRoom(0, -66, 1),
      box(14, 54, 14, 12, 8), box(-26, 48, 8, 12, 9), cover(-10, 46, 4), crate(-12, 38), box(-14, 30, 10, 8, 6), platform(-24, 24, 8, 6, 3.4), cover(-24, 20.8, 8, .5, 1),
      // A festival gate spans the street between the shops.
      pillar(-5, 14, 1.2, 6), pillar(7, 14, 1.2, 6), slab(1, 14, 14, 1.6, 6, .8), box(18, 6, 10, 10, 8), box(-18, 8, 10, 8, 7), cover(8, -2, 1.2, 4), crate(-6, -6),
      platform(14, -18, 8, 6, 3.2), cover(14, -14.8, 8, .5, 1), box(26, -28, 8, 10, 8), box(-22, -32, 12, 10, 9), cover(-6, -30, 4), cover(8, -44, 4), crate(-10, -48), box(-24, -54, 10, 8, 7), box(22, -54, 12, 10, 8)],
    ramps: [ramp(-24, 30.5, 4, 7, 3.4, -1), ramp(14, -24.5, 4, 7, 3.2, 1)],
    spawns: [v(-10, 0, 66), v(-26, 0, -6)], spawnStages: [[v(24, 0, 26), v(0, 0, -66)], [v(-26, 0, -6), v(0, 0, -66)]],
    points: [], route: [v(0, 0, 56), v(-2, 0, 40), v(2, 0, 24), v(2, 0, 8), v(-2, 0, -8), v(0, 0, -24), v(-2, 0, -42), v(0, 0, -58)],
    packs: [pack(-14, 54), pack(28, 40, true), pack(-30, 36), pack(-8, 22), pack(30, 6, true), pack(-30, -22), pack(14, -34), pack(-14, -44, true)],
  },
  // ── RAVENCREST (Co-op wave defense, highland castle at night) ─────
  // Defenders spawn beside the gatehouse at +z; attackers pour through three breaches in the outer wall at -z.
  {
    id: 'ravencrest', name: 'RAVENCREST', theme: 'castle', location: 'HIGHLAND CASTLE', tagline: 'Hold the gate until dawn.', width: 64, depth: 100,
    boxes: [...perimeter(64, 100), ...spawnRoom(-18, 43, -1, 13, 10),
      // The gatehouse: two towers flank the gate set into the castle's back wall.
      box(4, 46, 4, 8, 11, 'pillar'), box(20, 46, 4, 8, 11, 'pillar'), box(12, 48.5, 12, 1, 8, 'gate'), slab(12, 46, 20, 8, 8, 1.2),
      // Ramparts on both flanks overlook the courtyard.
      platform(-26, 22, 8, 16, 3.6), platform(26, 18, 8, 14, 3.6), box(-22.4, 20, .6, 8, 1.1, 'cover', 3.6), box(22.4, 16, .6, 8, 1.1, 'cover', 3.6),
      cover(4, 31, 5), cover(-6, 25, 1.2, 4), crate(14, 27), crate(15.4, 28.2, 1.2), cover(-14, 32, 4),
      box(-12, 10, 8, 8, 5), box(14, 6, 7, 9, 6), cover(0, 14, 4), pillar(-3, 2, 1.4, 5), pillar(6, -2, 1.4, 5), crate(-20, 4), crate(22, -6),
      // A ruined inner wall splits the field; the outer wall has three breaches the waves pour through.
      ...wallX(-10, -32, 32, 3.2, [[-19, 6], [0, 9], [19, 6]], 1.2), cover(-10, -16, 4), cover(10, -18, 4), crate(-2, -22), box(-24, -20, 6, 6, 4), box(25, -18, 6, 8, 5),
      ...wallX(-31, -32, 32, 7, [[-20, 6], [0, 8], [20, 6]], 2)],
    ramps: [ramp(-26, 33, 5, 6, 3.6, -1), ramp(26, 28, 5, 6, 3.6, -1)],
    spawns: [v(-18, 0, 43), v(0, 0, -44)], doors: [v(-20, 0, -40), v(0, 0, -43), v(20, 0, -40)],
    points: [v(12, 0, 42.5)], route: [v(12, 0, 42.5), v(12, 0, 43)],
    packs: [pack(-29, 40), pack(28, 34, true), pack(0, 20), pack(-14, 2), pack(18, -4, true), pack(-28, -6)],
  },
  // ── Practice range ───────────────────────────────────────────────
  {
    id: 'range', name: 'PRACTICE RANGE', theme: 'coast', location: 'TRAINING GROUNDS', tagline: 'Test your hero.', width: 60, depth: 80,
    boxes: [...perimeter(60, 80), cover(-8, 6, 4), cover(8, 6, 4), box(-22, -20, 8, 8, 6), box(22, -20, 8, 8, 6), platform(18, 10, 8, 6, 3.2), cover(-4, -18, 3), crate(4, -18)],
    ramps: [ramp(18, 16, 4, 6, 3.2, -1)],
    spawns: [v(0, 0, 30), v(0, 0, -30)], points: [v(0, 0, 0)], route: [v(0, 0, 0), v(0, 0, 1)],
    packs: [pack(-20, 20), pack(20, 24, true)],
  },
];
export const MAPS: Record<string, MapDef> = Object.fromEntries(arenas.map(m => [m.id, m]));
export const MAP_SETS: Record<string, MapSet> = Object.fromEntries(([
  { id: 'helios', name: 'HELIOS', location: 'AEGEAN COAST', tagline: 'Hold the heart of the city.', mode: 'control', stages: ['helios', 'helios-ruins', 'helios-well'] },
  { id: 'aurora', name: 'AURORA', location: 'HIMALAYAN MONASTERY', tagline: 'Find stillness in the storm.', mode: 'control', stages: ['aurora', 'aurora-village', 'aurora-sanctum'] },
  { id: 'sakura', name: 'SAKURA', location: 'TEMPLE GARDENS', tagline: 'Cross the stream. Take the shrine.', mode: 'control', stages: ['sakura', 'sakura-market', 'sakura-tower'] },
  { id: 'neon', name: 'NEON', location: 'HARBOUR MEGACITY', tagline: 'Own the streets.', mode: 'control', stages: ['neon', 'neon-sanctuary', 'neon-mech'] },
  { id: 'nightfall', name: 'NIGHTFALL', location: 'TRANSIT DISTRICT', tagline: 'Bring the core home.', mode: 'escort', stages: ['nightfall'] },
  { id: 'redrock', name: 'REDROCK', location: 'CANYON HIGHWAY', tagline: 'Keep the cargo rolling.', mode: 'escort', stages: ['redrock'] },
  { id: 'frostline', name: 'FROSTLINE', location: 'ALPINE RESEARCH STATION', tagline: 'Deliver the core before the storm.', mode: 'escort', stages: ['frostline'] },
  { id: 'harbor', name: 'HARBOR', location: 'CANAL PORT', tagline: 'Ship the cargo through the canals.', mode: 'escort', stages: ['harbor'] },
  { id: 'meridian', name: 'MERIDIAN', location: 'ORBITAL LAUNCH COMPLEX', tagline: 'Deliver the guidance core to the launch pad.', mode: 'escort', stages: ['meridian'] },
  { id: 'solstice', name: 'SOLSTICE', location: 'TERRACED VILLAGE', tagline: 'Carry the lantern through the festival streets.', mode: 'escort', stages: ['solstice'] },
  { id: 'sanctum', name: 'SANCTUM', location: 'SAHARA RESEARCH COMPLEX', tagline: 'Breach the ancient gate.', mode: 'assault', stages: ['sanctum'] },
  { id: 'kuromori', name: 'KUROMORI', location: 'CASTLE TOWN', tagline: 'Storm the castle gate.', mode: 'assault', stages: ['kuromori'] },
  { id: 'ironworks', name: 'IRONWORKS', location: 'NORTHERN FOUNDRY', tagline: 'Shut down the foundry.', mode: 'assault', stages: ['ironworks'] },
  { id: 'orbital', name: 'ORBITAL', location: 'LUNAR RESEARCH STATION', tagline: 'Take the station, one module at a time.', mode: 'assault', stages: ['orbital'] },
  { id: 'eastbrook', name: 'EASTBROOK', location: 'BLACK FOREST', tagline: 'Take the castle. Hold the hall.', mode: 'hybrid', stages: ['eastbrook'] },
  { id: 'silvercity', name: 'SILVER CITY', location: 'COASTAL METROPOLIS', tagline: 'Escort the exhibit through downtown.', mode: 'hybrid', stages: ['silvercity'] },
  { id: 'dustwater', name: 'DUSTWATER', location: 'DESERT FILM STUDIOS', tagline: 'Roll the reel to the final stage.', mode: 'hybrid', stages: ['dustwater'] },
  { id: 'mirage', name: 'MIRAGE', location: 'OASIS CITY', tagline: 'Escort the relic across the oasis.', mode: 'hybrid', stages: ['mirage'] },
  { id: 'ravencrest', name: 'RAVENCREST', location: 'HIGHLAND CASTLE', tagline: 'Hold the gate until dawn.', mode: 'horde', stages: ['ravencrest'] },
] as MapSet[]).map(s => [s.id, s]));
export const mapsForMode = (mode: string) => Object.values(MAP_SETS).filter(s => s.mode === (['deathmatch', 'ffa', 'elimination', 'ctf'].includes(mode) ? 'control' : mode));
export const mapForMode = (mode: string) => mapsForMode(mode)[0]?.id ?? 'helios';
