// game_poses.mjs
// @version 4.0.0
// Asks the game's own Motion.js how the mimic stands, runs and grabs, and writes
// the answers to poses.json, so Blender can show the models in the game's poses.
//
//   node game_poses.mjs <game folder> <poses.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [game, out] = process.argv.slice(2).map((p) => resolve(p));
const load = (path) => import(pathToFileURL(join(game, path)).href);
const THREE = await import(pathToFileURL(createRequire(join(game, 'package.json')).resolve('three')).href.replace('three.cjs', 'three.module.js'));
const { Motion } = await load('src/ai/body/Motion.js');
const { readModel } = await load('src/ai/body/model.js');
const config = JSON.parse(readFileSync(join(game, 'src/config/mimic-body.json'), 'utf8'));
const file = readFileSync(join(game, 'public/models/mimic.bin'));
const model = await readModel(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));

const shot = (form, act, { seconds = 3, speed = 0, step = 1.35, lookAt = null, unfold = form === 'true' ? 1 : 0, opening = null, melt = 0, hand = null } = {}) => {
  const motion = new Motion(model, config);
  if (opening) motion.openings = [opening];
  const state = { position: new THREE.Vector3(), yaw: 0, speed, stride: 0, form, unfold, act, lookAt: lookAt && new THREE.Vector3(...lookAt), melt, hand: hand && new THREE.Vector3(...hand) };
  for (let i = 0; i < seconds * 60; i++) {
    state.position.z -= speed / 60;
    state.stride += speed / 60 / step;
    motion.update(1 / 60, state);
  }
  const { rig } = motion;
  return { bones: rig.names, at: rig.at.map((v) => v.toArray()), turn: rig.facing.map((q) => q.toArray()), grow: [...rig.grow] };
};

const window = { kind: 'window', x: 0, z: -1.1, outX: 0, outZ: 0, width: 1.2, low: 1.41, high: 2.35 };
const poses = {
  'true stand': shot('true', 'stand'),
  'true walk': shot('true', 'move', { speed: 1.7, seconds: 3.2 }),
  'true run': shot('true', 'move', { speed: 5.6, step: 2.2, seconds: 3 }),
  'true run2': shot('true', 'move', { speed: 5.6, step: 2.2, seconds: 3.22 }),
  'true call': shot('true', 'call'),
  'true check': shot('true', 'check'),
  'true catch': shot('true', 'catch', { lookAt: [0.1, 1.5, -2.0] }),
  'true reach': shot('true', 'reach', { lookAt: [0.4, 1.3, -2.8] }),
  'true peek': shot('true', 'listen', { lookAt: [0.3, 2.0, -3.8], opening: window }),
  'hiker stand': shot('hiker', 'stand', { melt: 1 }), // the coat was hung in this pose
  'hiker person': shot('hiker', 'stand', { lookAt: [0.2, 1.65, -3] }),
  'hiker wave': shot('hiker', 'wave', { lookAt: [0.2, 1.65, -3], hand: [0.45, 1.52, -0.24] }),
  'hiker lean': shot('hiker', 'lean', { lookAt: [0.1, 1.5, -1.2] }),
  'hiker melted': shot('hiker', 'talk', { melt: 1, lookAt: [0.5, 1.6, -3] }),
  'hiker walk': shot('hiker', 'move', { speed: 1.1, step: 0.62, seconds: 3.1 }),
  'hiker look': shot('hiker', 'look', { lookAt: [0.4, 1.6, -3] }),
  'hiker behind': shot('hiker', 'look', { lookAt: [2.0, 1.6, 3.4], seconds: 6 }),
  'hiker call': shot('hiker', 'call'),
  'hiker reach': shot('hiker', 'reach', { lookAt: [0.3, 1.35, -0.85] }),
  'hiker listen': shot('hiker', 'listen'),
  'change 0.15': shot('true', 'stand', { unfold: 0.15 }),
  'change 0.3': shot('true', 'stand', { unfold: 0.3 }),
  'change 0.5': shot('true', 'stand', { unfold: 0.5 }),
  'change 0.8': shot('true', 'stand', { unfold: 0.8 }),
};
writeFileSync(out, JSON.stringify(poses));
console.log(Object.keys(poses).length, 'poses');
