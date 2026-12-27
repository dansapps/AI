// places.js
// @version 0.9.0
// The places out in the forest besides the cabin. Each is built by a script of
// its own, and stands where "places" in world.json puts it.
//
//   id                 its name in world.json, and "place" of anything that lies there in items.json
//   pad(plan)          the level ground it stands on, see Terrain.js
//   build(world, plan) draws it and makes it solid. Returns, or promises,
//                      { id, frame, floor, group }, like the cabin, and if it has any
//                      doors, drawers and hidingSpots in the shape Cabin.js gives them.
//                      A place with a dark room also gives, again like the cabin,
//                      indoors, contains and openings, and if it has other needs than the
//                      cabin near (how close its room takes over, in metres) and shelter
//                      (how much of the forest's sound it keeps out, 0 to 1); its first door is the one
//                      that lets light and sound in. The mimic looks and reaches in through
//                      every opening that is not a door, unless it says `beyond: true`:
//                      out of its reach, for example high above the ground

import { buildCamp, campPad } from './Camp.js';
import { buildHollowLog, logPad } from './HollowLog.js';
import { buildLookout, lookoutPad } from './Lookout.js';
import { buildShed, shedPad } from './Shed.js';

export const PLACES = [
  { id: 'shed', pad: shedPad, build: buildShed },
  { id: 'camp', pad: campPad, build: buildCamp },
  { id: 'lookout', pad: lookoutPad, build: buildLookout },
  { id: 'log', pad: logPad, build: buildHollowLog },
];
