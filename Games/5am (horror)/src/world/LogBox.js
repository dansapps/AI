// LogBox.js
// @version 0.7.0
// The logs in the box by the hearth. The box itself is part of the furniture.

import { TILES } from './Cabin.js';
import { firewood, LOG_BOX } from './Furniture.js';
import { Pieces } from './Pieces.js';

const MOST = 12;

export function buildLogBox({ frame, floor, group, materials, solid }, seed) {
  const [x, , z] = LOG_BOX.at;
  const position = { ...frame.toWorld(x, z), y: floor + 0.3 };
  return {
    ...LOG_BOX,
    logs: new Pieces(group, { materials, tiles: TILES, most: MOST, seed: seed + 74, build: firewood }),
    position,
    target: { ...position, halfX: 0.27, halfY: 0.3, halfZ: 0.4, angle: frame.angle },
    solid: solid.logBox,
  };
}
