// startEscape.js
// @version 0.11.0
// Creates everything about the truck and the way out. One call in main.js starts
// it, before the player is added, so the seat has moved before the eyes do.

import { Cab } from '../interaction/Cab.js';
import { GateLock } from '../interaction/GateLock.js';
import { TruckRepair } from '../interaction/TruckRepair.js';
import { Shards } from '../world/Shards.js';
import { Escape } from './Escape.js';

export function startEscape({ bus, game, input, config, bounds, captions }) {
  const repair = game.add(new TruckRepair(bus, config));
  const gate = game.add(new GateLock(bus, config, bounds));
  const cab = game.add(new Cab(bus, config, { repair, gate }));
  game.add(new Shards(bus));
  const escape = game.add(new Escape(bus, input, config, { cab, captions }));
  return {
    repair, gate, cab, escape,
    // Everything as it was at the start of the night. Story.begin calls it.
    reset() {
      escape.reset();
      cab.reset();
      repair.reset();
      gate.reset();
    },
  };
}
