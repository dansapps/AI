// Props.js
// @version 0.12.0
// The small things the player can take, open or read, placed as items.json says:
// "place" names the building whose metres count, and without it that is the cabin.
// It only builds them. What happens when they are used is up to src/interaction.

import * as THREE from 'three';
import { createFrame, createRandom, degrees } from '../core/math.js';
import { Carpentry } from './Carpentry.js';
import { loadLettering, writePaper } from './Paper.js';
import { drawTrailMap } from './TrailMap.js';

const BRASS = [0.36, 0.25, 0.09];

// Two big cells, lying side by side, 13 cm long in all.
export function batteries(kit) {
  for (const [x, z, roll] of [[-0.018, 0, 0.4], [0.018, 0.006, 2.1]]) {
    kit.within({ at: [x, 0.0165, z], turn: [Math.PI / 2, 0, roll] }, () => {
      kit.turned('paint', [[0, -0.03], [0.0155, -0.03], [0.0165, -0.028], [0.0165, 0.012]], [0, 0, 0], { tint: [0.03, 0.03, 0.032], sides: 18, spread: 0 });
      kit.turned('paint', [[0.0165, 0.012], [0.0165, 0.026], [0.0155, 0.0285]], [0, 0, 0], { tint: [0.5, 0.24, 0.05], sides: 18, spread: 0 });
      kit.turned('iron', [[0.0155, 0.0285], [0.006, 0.029], [0.005, 0.0325], [0, 0.033]], [0, 0, 0], { tint: [0.4, 0.38, 0.34], sides: 18 });
    });
  }
}

export function brassKey(kit) {
  const pipe = (points, radius, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed), 24, radius, 8, closed);
  const bow = Array.from({ length: 10 }, (_, i) => [Math.cos((i / 10) * Math.PI * 2) * 0.0105, 0, 0.026 + Math.sin((i / 10) * Math.PI * 2) * 0.0085]);
  kit.shape('iron', pipe(bow, 0.0019, true), [0, 0.003, 0], { tint: BRASS });
  kit.log([0, 0.003, 0.018], [0, 0.003, -0.026], 0.0022, { material: 'iron', ends: null, tint: BRASS, sides: 8, uneven: 0, bend: 0 });
  for (const [z, long] of [[-0.022, 0.009], [-0.0145, 0.007]]) kit.board('iron', [long, 0.0022, 0.0042], [long / 2, 0.003, z], { tint: BRASS, edge: 0.0004 });
}

// The one the truck needs. 0,0,0 is the middle of its underside, as for the can.
export function truckBattery(kit) {
  const shell = [0.022, 0.022, 0.024];
  const [w, h, d] = [0.26, 0.2, 0.17];
  const part = (material, size, at, tint, more = {}) => kit.board(material, size, at, { tint, edge: 0.004, spread: 0.02, ...more });
  part('paint', [w, h - 0.035, d], [0, (h - 0.035) / 2, 0], shell, { edge: 0.006 });
  part('paint', [w + 0.012, 0.03, d + 0.012], [0, h - 0.045, 0], shell, { edge: 0.005 });
  part('paint', [w - 0.02, 0.022, d - 0.05], [0, h - 0.026, -0.012], shell);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) part('paint', [0.006, h - 0.07, 0.006], [-0.108 + i * 0.027, (h - 0.07) / 2, s * (d / 2 + 0.002)], shell, { edge: 0.002 });
  for (let i = 0; i < 6; i++) kit.turned('paint', [[0, 0.006], [0.01, 0.006], [0.012, 0]], [-0.085 + i * 0.034, h - 0.016, -0.012], { tint: [0.24, 0.16, 0.02], sides: 12 });
  for (const [x, tint] of [[-0.098, [0.22, 0.02, 0.014]], [0.098, [0.03, 0.03, 0.032]]]) {
    kit.turned('paint', [[0.017, 0], [0.017, 0.005], [0.009, 0.005]], [x, h - 0.031, 0.062], { tint, sides: 16 });
    kit.turned('iron', [[0.0095, 0], [0.0085, 0.021], [0.006, 0.023], [0, 0.023]], [x, h - 0.03, 0.062], { tint: [0.3, 0.29, 0.28], sides: 16 });
  }
  // The maker's label, scuffed.
  part('paint', [0.19, 0.075, 0.002], [0, 0.082, d / 2 + 0.0055], [0.36, 0.27, 0.05], { edge: 0 });
  part('paint', [0.19, 0.022, 0.001], [0, 0.103, d / 2 + 0.007], [0.24, 0.025, 0.015], { edge: 0 });
  for (const [x, long] of [[-0.05, 0.07], [0.045, 0.09]]) part('paint', [long, 0.006, 0.001], [x, 0.068, d / 2 + 0.007], [0.04, 0.035, 0.03], { edge: 0 });
  // A rope strap to lift it by.
  const strap = new THREE.CatmullRomCurve3([[-0.128, h - 0.05, -0.01], [-0.115, h + 0.02, -0.012], [-0.05, h + 0.05, -0.02], [0.05, h + 0.045, -0.022], [0.115, h + 0.018, -0.014], [0.128, h - 0.05, -0.01]].map((p) => new THREE.Vector3(...p)));
  kit.shape('paint', new THREE.TubeGeometry(strap, 26, 0.0058, 7), [0, 0, 0], { tint: [0.13, 0.1, 0.06] });
}

// A steel can, the spout at its +x end.
export function fuelCan(kit) {
  const red = [0.25, 0.022, 0.014];
  const worn = (n, p) => (p.y < 0.03 || p.y > 0.385 ? [0.14, 0.035, 0.02] : red);
  const [w, h, d] = [0.34, 0.4, 0.165];
  kit.cushion('paint', [w, h, d], [0, h / 2, 0], { tint: worn, round: 9, full: 0.015, dents: 0.004, step: 0.035, spread: 0.02 });
  // The pressed X on each side, and the seam round its edge.
  for (const s of [-1, 1]) for (const lean of [-1, 1]) kit.board('paint', [0.33, 0.022, 0.008], [0, 0.195, s * (d / 2 - 0.002)], { tint: [0.22, 0.02, 0.013], turn: [0, 0, lean * 0.83], edge: 0.003, spread: 0.02 });
  // Three grips side by side, so that two people can share the weight.
  for (const z of [-0.045, 0, 0.045]) {
    const grip = new THREE.CatmullRomCurve3([[-0.135, 0.385, z], [-0.115, 0.435, z], [0.0, 0.442, z], [0.035, 0.435, z], [0.055, 0.385, z]].map((p) => new THREE.Vector3(...p)));
    kit.shape('paint', new THREE.TubeGeometry(grip, 22, 0.0085, 8), [0, 0, 0], { tint: red });
  }
  // The spout with its lever cap.
  kit.within({ at: [0.125, 0.385, 0], turn: [0, 0, -0.5] }, () => {
    kit.turned('iron', [[0.034, 0], [0.032, 0.03], [0.037, 0.034], [0.037, 0.05], [0.03, 0.056], [0, 0.058]], [0, 0, 0], { tint: [0.14, 0.13, 0.12], sides: 20 });
    kit.board('iron', [0.075, 0.007, 0.018], [-0.02, 0.063, 0], { tint: [0.14, 0.13, 0.12], edge: 0.002 });
  });
}

// The key to the road gate, hanging from its ring: a long key and a wooden tag
// with a stripe of red paint. 0,0,0 is its middle, and it faces +z.
export function gateKey(kit) {
  const steel = [0.2, 0.19, 0.17];
  const ring = new THREE.TorusGeometry(0.013, 0.0013, 6, 24);
  kit.shape('iron', ring, [0, 0.045, 0], { tint: steel });
  kit.shape('iron', new THREE.TorusGeometry(0.0095, 0.0024, 7, 20), [-0.006, 0.026, 0.002], { tint: BRASS });
  kit.log([-0.006, 0.017, 0.002], [-0.012, -0.036, 0.002], 0.0027, { material: 'iron', ends: null, tint: BRASS, sides: 8, uneven: 0, bend: 0 });
  for (const [y, long] of [[-0.032, 0.013], [-0.024, 0.009]]) kit.board('iron', [long, 0.0052, 0.0026], [-0.012 - long / 2, y, 0.002], { tint: BRASS, edge: 0.0005 });
  kit.within({ at: [0.012, 0.0, -0.002], turn: [0, 0, 0.2] }, () => {
    kit.board('paint', [0.026, 0.066, 0.006], [0, -0.004, 0], { tint: [0.42, 0.3, 0.17], edge: 0.002, spread: 0.02 });
    kit.board('paint', [0.0262, 0.016, 0.0064], [0, -0.024, 0], { tint: [0.34, 0.03, 0.02], edge: 0.002, spread: 0.02 });
    kit.log([0, 0.028, 0], [-0.008, 0.04, 0.001], 0.0012, { material: 'iron', ends: null, tint: steel, sides: 6, uneven: 0, bend: 0 });
  });
}

const MODELS = { batteries, brassKey, truckBattery, fuelCan, gateKey };

function paperMaterial(atmosphere, texture) {
  return atmosphere.apply(new THREE.MeshStandardMaterial({ name: 'paper', map: texture, roughness: 0.94, side: THREE.DoubleSide, alphaTest: 0.5 }));
}

// Returns what world:ready passes on: { loose, pockets, drawers, notes }, each
// with its place in the world.
export async function buildProps({ atmosphere, cabin, places, config, terrain }, items) {
  await loadLettering();
  const random = createRandom(config.seed + 51);
  const { materials } = cabin;
  const buildings = new Map([cabin, ...places].map((building) => [building.id, building]));
  const homeOf = (thing) => buildings.get(thing.place ?? 'cabin');
  const toWorld = (thing, [x, y, z] = thing.at) => {
    const { frame, floor } = homeOf(thing);
    return { ...frame.toWorld(x, z), y: floor + y };
  };

  const make = (build) => {
    const kit = new Carpentry(random, {});
    build(kit);
    return kit.build(materials);
  };
  // A thing in a drawer rides along with it, and is reached once it is open.
  const drawerOf = (thing) => homeOf(thing).drawers?.find((d) => d.id === thing.in);
  const place = (object, thing, lift = 0) => {
    const drawer = drawerOf(thing);
    const [x, y, z] = thing.at;
    object.position.set(x, y + lift, z);
    object.rotation.y = degrees(thing.turn ?? 0);
    (drawer ?? homeOf(thing)).group.add(object);
    if (!drawer) return { at: toWorld(thing), inside: null };
    const inner = createFrame({ x: drawer.at[0], z: drawer.at[2], turn: drawer.turn });
    const { slide } = items.drawers.find((d) => d.id === thing.in);
    const spot = inner.toWorld(x, z + slide);
    return { at: toWorld(thing, [spot.x, drawer.at[1] + y, spot.z]), inside: thing.in };
  };

  const loose = items.loose.map((thing) => {
    const object = make(MODELS[thing.kind]);
    return { id: thing.id, kind: thing.kind, object, ...place(object, thing) };
  });

  const notes = items.notes.map((note) => {
    const paper = note.style === 'map' ? drawTrailMap({ terrain, config }, note, random) : writePaper(note, random);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(paper.width, paper.height), paperMaterial(atmosphere, paper.texture));
    if (note.lies === 'flat') sheet.geometry.rotateX(-Math.PI / 2);
    sheet.receiveShadow = true;
    if (note.lies === 'wall') {
      const board = make((kit) => kit.board('boards', [paper.width + 0.08, paper.height + 0.08, 0.02], [0, 0, 0], { tint: [0.42, 0.38, 0.34] }));
      const turn = degrees(note.turn ?? 0); // the board is behind the paper
      place(board, { ...note, at: [note.at[0] - Math.sin(turn) * 0.013, note.at[1], note.at[2] - Math.cos(turn) * 0.013] });
    }
    return { id: note.id, name: note.name, keep: note.keep ?? false, object: sheet, paper, wall: note.lies === 'wall', turn: homeOf(note).frame.angle + degrees(note.turn ?? 0), ...place(sheet, note, 0.002) };
  });

  const pockets = items.pockets.map((pocket) => ({ ...pocket, at: toWorld(pocket) }));
  const drawers = items.drawers.map((drawer) => {
    const { frame, drawers: made } = homeOf(drawer);
    const built = made.find((d) => d.id === drawer.id);
    return { ...drawer, object: built.group, at: toWorld(drawer, built.at), turn: frame.angle + degrees(built.turn), half: built.half, front: built.front, solid: built.solid };
  });
  return { loose, pockets, drawers, notes };
}
