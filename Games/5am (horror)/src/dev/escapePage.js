// escapePage.js
// @version 0.9.0
// The test page for the truck and the way out. It is the whole game, but every
// night begins on your feet beside the truck, with the battery, the fuel and the
// key already in your hands. The mimic wakes a little later.

import '../main.js';

const START = { x: 2.6, z: 38.2 }; // in front of the truck, looking back at it
const ITEMS = { truckBattery: 1, fuelCan: 1, gateKey: 1 };
const WAKES = { after: 25, boldness: 1 };

document.title = 'Truck and escape test';
document.querySelector('#screen h1').textContent = 'Truck and escape test';
document.querySelector('#screen .lead').textContent = 'You carry the battery, the fuel and the gate key. The truck is right in front of you. Get out before it finds you.';
document.getElementById('skip').hidden = true;

const ready = setInterval(() => {
  const { horror } = window;
  if (!horror) return;
  clearInterval(ready);
  const { bus, game, inventory, player, story, world } = horror;
  let left = Infinity;

  const begin = story.begin.bind(story);
  story.begin = () => {
    begin('night', { standing: true });
    const { x, z } = world.truck.plan;
    player.stand({ ...START, yaw: (Math.atan2(START.x - x, START.z - z) * 180) / Math.PI });
    inventory.reset(ITEMS);
    left = WAKES.after;
  };
  game.add({
    update(dt) {
      if (game.state !== 'playing' || story.chapter !== 'night') return;
      left -= dt;
      if (left > 0) return;
      left = Infinity;
      bus.emit('mimic:wake', { boldness: WAKES.boldness });
    },
  });
  story.begin();
}, 50);
