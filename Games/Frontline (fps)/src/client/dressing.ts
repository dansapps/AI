import * as THREE from 'three';
import type { Box, MapDef, V3 } from '../shared/types';
import { MAP_SETS } from '../shared/maps';
import { routeLength, routePoint } from '../shared/math';
import { cube, cylinder, glow, mat, plaque, sphere } from './meshes';

// Set dressing: purely visual detail added around a map's playable geometry. Nothing here collides or blocks shots.
// Roads, street lamps, and checkpoint arches follow payload routes; buildings get lit windows, rooftop equipment, and
// shop signs; a themed skyline surrounds the arena.
export type DressTheme = { theme: string; building: string; trim: string; roof: string; window: string; accent: string; horizon: string; dark?: boolean; ground: string };
type Open = (x: number, z: number, r: number) => boolean;
const hash = (...n: number[]) => { let h = 2166136261; for (const v of n) h = Math.imul(h ^ Math.round(v * 10), 16777619); return (h >>> 0) / 4294967296; };
const ROAD: Record<string, string> = { night: '#343d4b', urban: '#5b636b', canyon: '#9c7351', desert: '#b19873', snow: '#a9b5bf', coast: '#8b918f', garden: '#857c70', castle: '#4f4c47' };
const PAVED = ['night', 'urban', 'coast', 'garden'];
const SIGNS: Record<string, string[]> = {
  night: ['NOODLES', 'HOTEL', 'TRANSIT', 'ARCADE', '24 HR', 'RAMEN', 'METRO', 'CAFÉ'], urban: ['MARKET', 'BANK', 'PHARMACY', 'OFFICES', 'BAKERY', 'LIBRARY'],
  canyon: ['GENERAL STORE', 'SALOON', 'GARAGE', 'MOTEL', 'ASSAY OFFICE', 'DINER'], desert: ['BAZAAR', 'SPICES', 'TEA HOUSE', 'TEXTILES', 'STUDIO 3', 'CANTINA'],
  snow: ['LAB 2', 'DEPOT', 'MESS HALL', 'OBSERVATORY', 'GEAR', 'COMMS'], coast: ['TAVERNA', 'HARBOUR MASTER', 'FISH MARKET', 'GELATO', 'FERRY', 'BAKERY'],
  garden: ['TEA', 'SHRINE SHOP', 'NOODLES', 'SWEETS', 'INN', 'BATHS'], castle: ['SMITHY', 'INN', 'APOTHECARY', 'GUILD', 'STABLES', 'CHAPEL'],
};
// A soft additive disc of light on the ground, for lamps on dark maps.
let poolTexture: THREE.CanvasTexture | null = null;
function lightPool(hex: string, radius: number) {
  if (!poolTexture) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, grad = g.createRadialGradient(64, 64, 0, 64, 64, 64); grad.addColorStop(0, 'rgba(255,255,255,.85)'); grad.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = grad; g.fillRect(0, 0, 128, 128); poolTexture = new THREE.CanvasTexture(c); }
  const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 24), new THREE.MeshBasicMaterial({ color: hex, map: poolTexture, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.rotation.x = -Math.PI / 2; return m;
}
// Checkpoints along a payload route, as fractions of its length (matching the objective rules).
function checkpointMarks(map: MapDef) { const mode = MAP_SETS[map.id]?.mode; return map.checkpoints ?? (mode === 'hybrid' ? [.5] : mode === 'escort' ? [1 / 3, 2 / 3] : []); }
function along(route: V3[], k: number) { const p = routePoint(route, k), q = routePoint(route, Math.min(1, k + .01)), r = routePoint(route, Math.max(0, k - .01)); const yaw = Math.atan2(q.x - r.x, q.z - r.z); return { p, yaw, side: { x: Math.cos(yaw), z: -Math.sin(yaw) } }; }

export function dressRoute(stage: THREE.Group, world: THREE.Group, map: MapDef, t: DressTheme, open: Open) {
  if (map.route.length <= 2) return;
  const road = mat(ROAD[t.theme] ?? t.ground, .05, .95), line = mat(t.theme === 'night' ? '#cdd6e2' : '#e7e2cf', .05, .8), curb = mat(t.trim, .05, .85);
  const paved = PAVED.includes(t.theme);
  for (let i = 1; i < map.route.length; i++) {
    const a = map.route[i - 1], b = map.route[i], dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
    const strip = cube(stage, (a.x + b.x) / 2, .012, (a.z + b.z) / 2, 6.4, .02, length, road); strip.rotation.y = yaw; strip.castShadow = false;
    if (paved) for (const s of [-1, 1]) { const edge = cube(stage, (a.x + b.x) / 2 + Math.cos(yaw) * s * 2.95, .026, (a.z + b.z) / 2 - Math.sin(yaw) * s * 2.95, .12, .02, length, line); edge.rotation.y = yaw; edge.castShadow = false; }
    // Curbs in 2 m pieces, left out wherever they would cut through cover or walls.
    if (paved) for (let d = 1; d < length - 1; d += 2) for (const s of [-1, 1]) {
      const x = a.x + dx * d / length + Math.cos(yaw) * s * 3.35, z = a.z + dz * d / length - Math.sin(yaw) * s * 3.35;
      if (!open(x, z, .2)) continue; const c = cube(stage, x, .07, z, .3, .14, 2.02, curb); c.rotation.y = yaw; c.castShadow = false;
    }
    if (i < map.route.length - 1) { const joint = cylinder(stage, b.x, .012, b.z, 3.2, .02, road, 20); joint.castShadow = false; }
  }
  // Street lamps every 15 m, alternating sides; dark maps get pools of light beneath them.
  const length = routeLength(map.route), warm = t.dark ? '#ffd9a0' : '#fff2cf';
  for (let d = 6, n = 0; d < length - 4; d += 15, n++) {
    const { p, side } = along(map.route, d / length), s = n % 2 ? 1 : -1, x = p.x + side.x * s * 4.6, z = p.z + side.z * s * 4.6;
    if (!open(x, z, .7)) continue;
    const pole = mat('#2f3640', .7, .3); cylinder(stage, x, 2.5, z, .09, 5, pole, 8); cylinder(stage, x, .15, z, .22, .3, pole, 8);
    const arm = cube(stage, x - side.x * s * .55, 4.95, z - side.z * s * .55, .1, .1, 1.2, pole); arm.rotation.y = Math.atan2(side.x, side.z);
    cube(stage, x - side.x * s * 1.05, 4.82, z - side.z * s * 1.05, .42, .14, .42, glow(warm));
    if (t.dark) { const pool = lightPool(warm, 3.4); pool.position.set(x - side.x * s * 1, .03, z - side.z * s * 1); world.add(pool); }
  }
  // Checkpoint arches span the road; the destination gets a receiving bay.
  checkpointMarks(map).forEach((mark, i) => {
    const { p, yaw, side } = along(map.route, mark), frame = mat(t.trim, .4, .5), light = glow(t.accent);
    for (const s of [-1, 1]) { const x = p.x + side.x * s * 5.4, z = p.z + side.z * s * 5.4; const post = cube(stage, x, 3.1, z, .6, 6.2, .6, frame); post.rotation.y = yaw; cube(stage, x, 6.25, z, .8, .2, .8, light); }
    const beam = cube(stage, p.x, 6.55, p.z, 11.6, .6, .5, frame); beam.rotation.y = yaw; const strip = cube(stage, p.x, 6.2, p.z, 10.6, .08, .52, light); strip.rotation.y = yaw;
    for (const s of [-1, 1]) { const sign = plaque(stage, `CHECKPOINT ${String.fromCharCode(65 + i)}`, p.x + Math.sin(yaw) * s * .27, 6.55, p.z + Math.cos(yaw) * s * .27, 4.6, .52, '#1d2a35', t.accent); sign.rotation.y = yaw + (s < 0 ? Math.PI : 0); }
  });
  const end = map.route[map.route.length - 1], prev = map.route[map.route.length - 2], yaw = Math.atan2(end.x - prev.x, end.z - prev.z);
  const bay = new THREE.Group(); bay.position.set(end.x, 0, end.z); bay.rotation.y = yaw; stage.add(bay);
  cube(bay, 0, .03, 0, 7, .06, 7, mat(t.trim, .3, .6)); for (const s of [-1, 1]) { cube(bay, s * 3.6, 2, 2.6, .5, 4, .5, mat(t.trim, .4, .5)); cube(bay, s * 3.6, 4.1, 2.6, .7, .2, .7, glow(t.accent)); }
  cube(bay, 0, 4.2, 2.6, 7.7, .45, .45, mat(t.trim, .4, .5)); const s2 = plaque(bay, 'DELIVERY', 0, 4.2, 2.36, 3.4, .4, '#1d2a35', t.accent); s2.rotation.y = Math.PI;
  for (const x of [-2.6, 2.6]) for (const z of [-2.6, 2.6]) cube(bay, x, .07, z, .9, .02, .2, glow(t.accent));
}

// The payload's body, themed per map: a power core cart, an ore hauler, a drill rig, or a cargo container.
export function buildPayload(group: THREE.Group, t: DressTheme) {
  // State feedback (recoloured every frame by the renderer): a ring at the 5 m push radius and a beacon on top.
  const ring = new THREE.Mesh(new THREE.RingGeometry(4.75, 5, 48), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .5, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .05; ring.name = 'pushRing'; group.add(ring);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(.18, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' })); beacon.position.set(-.9, 3.1, 1.4); beacon.name = 'beacon'; group.add(beacon); cylinder(group, -.9, 2.5, 1.4, .04, 1.2, mat('#2f3640'), 6);
  const chassis = mat('#3a4652', .6, .4), trim = mat('#c9c0a8', .5, .45), wheel = mat('#1e2933', .3, .7), lamp = glow('#fff1c8');
  cube(group, 0, .55, 0, 2.6, .5, 3.8, chassis); cube(group, 0, .85, 0, 2.7, .1, 3.9, trim);
  for (const s of [-1, 1]) for (const z of [-1.25, 0, 1.25]) { const w = cylinder(group, s * 1.25, .4, z, .4, .3, wheel, 14); w.rotation.z = Math.PI / 2; }
  for (const s of [-1, 1]) { cube(group, s * .9, .65, 1.92, .3, .18, .05, lamp); cube(group, s * .9, .65, -1.92, .3, .18, .05, glow('#ff5a4a')); }
  if (t.theme === 'night' || t.theme === 'urban') {
    cylinder(group, 0, 1.6, 0, .8, 1.4, mat('#536775', .7, .3), 16); const core = cylinder(group, 0, 1.75, 0, .5, 1.25, glow('#69dfee'), 16); core.name = 'spin';
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; cylinder(group, Math.cos(a) * .85, 1.6, Math.sin(a) * .85, .07, 1.5, trim, 6); }
    cylinder(group, 0, 2.55, 0, .6, .15, trim, 16); cylinder(group, .9, 1.6, -1.4, .05, 1.6, chassis, 6); sphere(group, .9, 2.45, -1.4, .1, glow('#ff6b5e'));
  } else if (t.theme === 'canyon' || t.theme === 'desert') {
    cube(group, 0, 1.45, -.2, 2.4, 1.1, 2.8, mat('#8a6a45', .3, .7)); cube(group, 0, 1.45, -.2, 2.1, 1.0, 2.5, mat('#4a3826', .1, .9));
    for (let i = 0; i < 9; i++) sphere(group, (i % 3 - 1) * .6, 1.95 + (i % 2) * .12, -1 + Math.floor(i / 3) * .7, .35, mat(i % 4 ? '#b06b3c' : '#d9b16a', .2, .8));
    cube(group, 0, 1.4, 1.55, 2.2, .9, .6, mat('#c9763c', .4, .5)); cube(group, 0, 1.55, 1.86, 1.4, .3, .05, mat('#9fc4cf', .8, .2));
  } else if (t.theme === 'snow') {
    for (const s of [-1, 1]) { const tank = cylinder(group, s * .65, 1.35, .6, .45, 2, mat('#d8dde0', .6, .3), 14); tank.rotation.x = Math.PI / 2; }
    cube(group, 0, 1.5, -1.1, 1.6, 1.2, 1.4, mat('#c9763c', .4, .5)); const mast = cube(group, 0, 2.6, -1.1, .3, 2.4, .3, chassis); mast.name = 'spin';
    const drill = new THREE.Mesh(new THREE.ConeGeometry(.35, 1, 12), mat('#9aa3a8', .9, .25)); drill.rotation.x = Math.PI; drill.position.set(0, 1.4, -2.1); group.add(drill);
    sphere(group, 0, 3.9, -1.1, .14, glow('#ff6b5e'));
  } else {
    const box = cube(group, 0, 1.75, 0, 2.4, 1.9, 3.6, mat(t.theme === 'castle' ? '#6b4f35' : '#c45a3c', .4, .5));
    for (let z = -1.5; z <= 1.5; z += .5) for (const s of [-1, 1]) cube(box, s * 1.21, 0, z, .04, 1.8, .12, mat(t.theme === 'castle' ? '#3a3d42' : '#9a4730', .4, .5));
    cube(group, 0, 2.75, 0, 2.5, .1, 3.7, trim); sphere(group, 0, 2.95, 1.4, .12, glow('#ffd36b'));
  }
}

// Building details: lit windows on dark maps, rooftop equipment, and shop signs over front doors.
export function dressBuilding(stage: THREE.Group, b: Box, t: DressTheme, front: [number, number]) {
  const top = b.y + b.h / 2, r = hash(b.x, b.z), r2 = hash(b.z, b.x, 3);
  if (b.w > 3.5 && b.d > 3.5) {
    const kit = t.theme === 'night' || t.theme === 'urban' ? ['tank', 'ac', 'antenna'] : t.theme === 'canyon' || t.theme === 'desert' ? ['solar', 'tank', 'ac'] : t.theme === 'snow' ? ['dish', 'chimney', 'ac'] : ['chimney', 'tank', 'ac'];
    const item = kit[Math.floor(r * kit.length)], x = b.x - b.w * .22, z = b.z + b.d * .2, metal = mat('#7f8a90', .6, .4);
    if (item === 'tank') { cylinder(stage, x, top + 1.5, z, .9, 1.8, mat('#6b5a48', .2, .8), 12); for (const s of [-1, 1]) cylinder(stage, x + s * .6, top + .3, z, .08, .6, metal, 6); }
    else if (item === 'ac') { for (let i = 0; i < 2; i++) { cube(stage, x + i * 1.3, top + .45, z, 1, .7, .8, metal); cylinder(stage, x + i * 1.3, top + .82, z, .3, .04, mat('#2f3640'), 12); } }
    else if (item === 'antenna') { cylinder(stage, x, top + 2.5, z, .06, 5, metal, 6); for (let k = 0; k < 3; k++) cube(stage, x, top + 1.8 + k * 1.1, z, 1.2 - k * .3, .05, .05, metal); sphere(stage, x, top + 5.05, z, .12, glow('#ff5a4a')); }
    else if (item === 'solar') { const p = cube(stage, x, top + .6, z, 2.4, .08, 1.6, mat('#2b3f63', .8, .2)); p.rotation.x = -.35; cube(stage, x, top + .3, z, .1, .6, .1, metal); }
    else if (item === 'dish') { const dish = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3), mat('#e6eaec', .3, .5)); dish.position.set(x, top + 1.4, z); dish.rotation.x = -.9; dish.castShadow = true; stage.add(dish); cylinder(stage, x, top + .6, z, .1, 1.2, metal, 6); }
    else { cube(stage, x, top + 1, z, .7, 2, .7, mat(t.trim, .05, .9)); cube(stage, x, top + 2.05, z, .9, .15, .9, mat(t.roof, .2, .7)); }
  }
  // A sign over the front door on roughly half of the buildings.
  const [fx, fz] = front, names = SIGNS[t.theme] ?? SIGNS.urban;
  if (r2 < .55 && b.h > 3.5) {
    const name = names[Math.floor(r2 * 1000) % names.length], x = b.x + fx * (b.w / 2 + .14), z = b.z + fz * (b.d / 2 + .14);
    const sign = plaque(stage, name, x, 3.25, z, Math.min(3.6, (fx ? b.d : b.w) * .7), .6, t.dark ? '#1b2633' : '#f5efe0', t.dark ? t.accent : t.trim);
    sign.rotation.y = Math.atan2(fx, fz);
  }
}

// A themed skyline beyond the arena walls: towers with lit windows, mesas, mountains, or sea and hills.
export function dressSkyline(world: THREE.Group, map: MapDef, t: DressTheme) {
  const extent = Math.max(map.width, map.depth) / 2 + 8, far = mat(t.horizon, 0, 1);
  const add = (m: THREE.Mesh) => { m.castShadow = false; m.receiveShadow = false; world.add(m); return m; };
  let lit: THREE.Material | null = null;
  if (t.theme === 'night' || t.theme === 'urban') {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d')!; g.fillStyle = t.horizon; g.fillRect(0, 0, 64, 128);
    for (let y = 4; y < 128; y += 8) for (let x = 4; x < 64; x += 8) if (hash(x, y) < (t.theme === 'night' ? .45 : .2)) { g.fillStyle = t.theme === 'night' ? (hash(y, x) < .5 ? '#ffd58a' : '#9fd0ff') : '#cfe3f2'; g.fillRect(x, y, 4, 5); }
    const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; lit = new THREE.MeshBasicMaterial({ map: tex, color: t.theme === 'night' ? '#ffffff' : '#b9c6d2' });
  }
  for (let i = 0; i < 40; i++) {
    const angle = i / 40 * Math.PI * 2, radius = extent + 28 + (i % 5) * 9, h = hash(i, 7), x = Math.cos(angle) * radius, z = Math.sin(angle) * radius;
    if (lit) { const w = 8 + h * 10, height = 18 + h * 50, geo = new THREE.BoxGeometry(w, height, w); const uv = geo.attributes.uv as THREE.BufferAttribute; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * w / 8, uv.getY(k) * height / 16); const m = add(new THREE.Mesh(geo, lit)); m.position.set(x, height / 2 - 2, z); m.rotation.y = h * 3; }
    else if (t.theme === 'canyon' || t.theme === 'desert') { const w = 18 + h * 16, height = 10 + h * 18; for (let k = 0; k < 3; k++) { const m = add(cube(world, x, -2 + height * (k + .5) / 3, z, w * (1 - k * .18), height / 3, w * (.8 - k * .12), mat(k % 2 ? t.horizon : t.trim, 0, 1))); m.rotation.y = h * 2; } }
    else if (t.theme === 'snow' || t.theme === 'castle') { const r = 16 + h * 22, height = 25 + h * 45, m = add(new THREE.Mesh(new THREE.ConeGeometry(r, height, 7), far)); m.position.set(x * 1.15, height / 2 - 3, z * 1.15); m.rotation.y = h * 5; const cap = add(new THREE.Mesh(new THREE.ConeGeometry(r * .38, height * .38, 7), mat('#eef3f7', 0, .9))); cap.position.set(x * 1.15, height * .81 - 3, z * 1.15); cap.rotation.y = h * 5; }
    else { const r = 14 + h * 18, m = add(new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), mat(t.theme === 'garden' ? '#7d8f6a' : '#8fa08a', 0, 1))); m.scale.y = .45 + h * .3; m.position.set(x * 1.1, -4, z * 1.1); }
  }
  if (t.theme === 'coast') { const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), mat('#3f7f9a', .3, .25)); sea.rotation.x = -Math.PI / 2; sea.position.y = -.6; world.add(sea); }
}

// Landmarks beyond the arena walls that give each Escort map its own silhouette.
export function dressLandmarks(world: THREE.Group, map: MapDef) {
  // The arena's 14 m outer walls hide anything low outside, so landmarks stand tall or on raised ground.
  const g = new THREE.Group(); world.add(g); const W = map.width / 2, D = map.depth / 2;
  const mound = (x: number, z: number, r: number, h: number, hex: string) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r * .7, r, h, 9), mat(hex, 0, 1)); m.position.set(x, h / 2 - 1, z); g.add(m); };
  const steel = mat('#4f5a63', .7, .4), rust = mat('#a4502f', .4, .6), white = mat('#e9ecee', .2, .6);
  if (map.id === 'harbor') {
    // Dock cranes along both quays, a lighthouse out at sea, and ships at anchor.
    for (const [x, z, s] of [[W + 16, -30, 1], [W + 16, 20, 1], [-W - 16, 40, -1]] as const) {
      for (const dx of [-3, 3]) for (const dz of [-3, 3]) cube(g, x + dx, 14, z + dz, .8, 28, .8, rust);
      cube(g, x, 28.5, z, 8, 1.2, 8, rust); cube(g, x - s * 8, 30, z, 26, 1.4, 1.6, rust); cube(g, x + s * 4, 31.5, z, 4, 3, 4, mat('#d9b14a', .4, .5)); cylinder(g, x - s * 18, 22, z, .05, 16, steel, 4); cube(g, x - s * 18, 13.4, z, 2.4, 2.4, 6, mat('#3f6f8c', .4, .5));
    }
    cylinder(g, -W - 70, 14, -D - 40, 3, 28, white, 16); cylinder(g, -W - 70, 28.5, -D - 40, 3.4, 1, mat('#c84a3a'), 16); cylinder(g, -W - 70, 30.5, -D - 40, 1.8, 3, glow('#fff3c4'), 12);
    for (const [x, z, r] of [[W + 70, -80, .4], [-W - 90, 30, 2], [W + 110, 60, 1.2]] as const) { const ship = new THREE.Group(); ship.position.set(x, 0, z); ship.rotation.y = r; g.add(ship); cube(ship, 0, 1.5, 0, 9, 3, 40, mat('#2f4858', .4, .5)); cube(ship, 0, 4.5, -14, 7, 4, 8, white); for (let i = 0; i < 4; i++) cube(ship, 0, 4, -4 + i * 6, 7.5, 3, 5, mat(['#c45a3c', '#3f7f9a', '#d9b14a', '#5f9e6e'][i], .4, .5)); }
  } else if (map.id === 'nightfall') {
    // An elevated train line runs past the district, with a train stopped on it.
    const x = W + 22; for (let z = -D - 30; z <= D + 30; z += 20) { cube(g, x, 13, z, 1.6, 26, 1.6, steel); } cube(g, x, 26.6, 0, 6, 1.2, map.depth + 70, mat('#2b3442', .5, .5));
    for (let i = 0; i < 4; i++) { const car = cube(g, x, 29, -30 + i * 17, 3.2, 3.6, 16, mat('#c9d2db', .5, .4)); for (let k = -6; k <= 6; k += 2.4) cube(car, 1.62, .4, k, .04, 1, 1.6, glow('#ffd58a')); cube(car, 1.63, -1.2, 0, .03, .25, 15.6, glow('#64dbed')); }
    const sign = plaque(g, 'NIGHTFALL TRANSIT', -W - 30, 34, 0, 26, 5, '#1b2633', '#64dbed'); sign.rotation.y = Math.PI / 2;
  } else if (map.id === 'redrock') {
    // A water tower and windmill outside town, and a timber rail trestle across the canyon.
    const x = -W - 18, z = 30, wood = mat('#6e4a30', .1, .9); mound(x, z - 10, 26, 12, '#9c6a4a'); mound(W + 50, 0, 12, 14, '#8a5a3c');
    const lift = new THREE.Group(); lift.position.y = 11; g.add(lift); const hi = lift;
    for (const dx of [-2, 2]) for (const dz of [-2, 2]) cube(hi, x + dx, 6, z + dz, .5, 12, .5, wood); cylinder(hi, x, 14, z, 4, 5, wood, 14); const cap = new THREE.Mesh(new THREE.ConeGeometry(4.4, 2.2, 14), mat('#7a3e2b')); cap.position.set(x, 17.6, z); hi.add(cap);
    cube(hi, x, 7, z - 22, .5, 14, .5, steel); const mill = new THREE.Group(); mill.position.set(x + .4, 14, z - 22); hi.add(mill); for (let i = 0; i < 8; i++) { const blade = cube(mill, 0, 0, 0, .1, 4, .6, white); blade.rotation.x = i / 8 * Math.PI * 2; blade.translateY(2); }
    for (let k = -6; k <= 6; k++) { const px = W + 50, pz = k * 14; cube(g, px, 16, pz, 1, 32, 1, wood); cube(g, px, 16, pz, .4, 32, 9, wood).rotation.x = .3; } cube(g, W + 50, 32.4, 0, 3, .8, 190, wood);
  } else if (map.id === 'frostline') {
    // A radar dome and dishes on the ridge, and a cable car line climbing the mountain.
    mound(W + 36, -24, 30, 18, '#dfe7ec');
    const dome = new THREE.Mesh(new THREE.SphereGeometry(7, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), white); dome.position.set(W + 40, 25, -40); g.add(dome); cylinder(g, W + 40, 21, -40, 7.2, 8, mat('#9aa3a8', .5, .4), 20);
    for (const z of [-10, 10]) { const dish = new THREE.Mesh(new THREE.SphereGeometry(4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3), white); dish.position.set(W + 30, 26, z); dish.rotation.z = .9; g.add(dish); cylinder(g, W + 30, 21, z, .3, 8, steel, 6); }
    for (let i = 0; i < 4; i++) { const px = -W - 20 - i * 26, py = 6 + i * 12; cube(g, px, py / 2, D - 20, 1.2, py, 1.2, steel); cube(g, px, py, D - 20, 4, .5, .5, steel); }
    const cable = cube(g, -W - 59, 25, D - 20, 82, .12, .12, mat('#2f3640')); cable.rotation.z = -Math.atan2(36, 78); const gondola = cube(g, -W - 50, 22, D - 20, 2.6, 2.2, 2, mat('#c84a3a', .4, .5)); cube(gondola, 0, .3, 1.01, 2, .9, .02, glow('#fff3c4'));
  } else if (map.id === 'meridian') {
    // A rocket stands on its launch gantry past the final checkpoint.
    const x = 18, z = -D - 46; mound(x, z, 24, 3, '#8c949c');
    const body = cylinder(g, x, 30, z, 4, 52, white, 20); for (let k = 0; k < 4; k++) cylinder(body, 0, -20 + k * 12, 0, 4.05, 1.2, mat('#2f3640'), 20);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(4, 10, 20), white); nose.position.set(x, 61, z); g.add(nose); for (const a of [0, 2.1, 4.2]) { const fin = cube(g, x + Math.cos(a) * 4.2, 7, z + Math.sin(a) * 4.2, .5, 9, 3, mat('#c84a3a')); fin.rotation.y = -a; }
    for (const dx of [-3, 3]) for (const dz of [-3, 3]) cube(g, x + 11 + dx, 31, z + dz, .7, 62, .7, rust); for (let y = 6; y < 62; y += 6) cube(g, x + 11, y, z, 7, .4, 7, rust); for (let y = 14; y < 56; y += 14) cube(g, x + 6, y, z, 6, .5, 1, steel); sphere(g, x + 11, 63, z, .6, glow('#ff5a4a'));
  } else if (map.id === 'solstice') {
    // A pagoda on the hill above the village; strings of festival lanterns cross the street.
    const x = W + 40, z = 10, wood = mat('#6b2f2a', .1, .8), roofTile = mat('#3a3f4b', .3, .6); mound(x, z, 30, 16, '#7d8f6a');
    for (let k = 0; k < 5; k++) { const w = 12 - k * 2, y = 16 + k * 5; cube(g, x, y + 1.5, z, w * .7, 3, w * .7, wood); const roof = new THREE.Mesh(new THREE.ConeGeometry(w * .75, 2.2, 4), roofTile); roof.position.set(x, y + 4, z); roof.rotation.y = Math.PI / 4; g.add(roof); }
    cylinder(g, x, 44, z, .15, 5, mat('#c9a35c', .7, .3), 6);
    const route = map.route, len = routeLength(route), red = glow('#ff7a4a'), gold = glow('#ffd36b'), cord = mat('#2f2a28');
    for (let d = 12; d < len - 8; d += 22) { const { p, yaw, side } = along(route, d / len); const c = cube(g, p.x, 7.4, p.z, 14, .05, .05, cord); c.rotation.y = yaw; for (let k = -3; k <= 3; k++) { const l = sphere(g, p.x + side.x * k * 2, 7.05 - Math.cos(k / 3) * .1, p.z + side.z * k * 2, .28, k % 2 ? gold : red); l.scale.y = 1.3; } }
  }
  g.traverse(o => { if (o instanceof THREE.Mesh) { o.castShadow = false; o.receiveShadow = false; } });
}
