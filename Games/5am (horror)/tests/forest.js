// forest.js
// @version 0.8.0
// The real forest and cabin without a browser: everything in the same place, with
// blank pictures. Used to test how the mimic moves and to run many hunts quickly.

import * as THREE from 'three';
import itemsConfig from '../src/config/items.json';
import worldConfig from '../src/config/world.json';
import { EventBus } from '../src/core/EventBus.js';
import { World } from '../src/world/World.js';

const nothing = new Proxy(() => nothing, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : nothing), set: () => true });

globalThis.document ??= {
  fonts: { load: async () => [] },
  createElement: () => ({ width: 0, height: 0, getContext: () => nothing }),
  createElementNS: () => {
    const listeners = {};
    return {
      addEventListener: (name, call) => (listeners[name] = call),
      removeEventListener: () => {},
      set src(_) {
        queueMicrotask(() => listeners.load?.call(this));
      },
    };
  },
};

let made = null;

const make = () => new Promise((done, fail) => {
  const bus = new EventBus();
  const world = new World(bus, new THREE.Scene(), worldConfig, itemsConfig);
  bus.on('world:ready', (ready) => done({ ...ready, world }));
  world.build().catch(fail);
});

// Resolves to what "world:ready" announces, plus the World itself. Everyone
// shares one forest; ask for your own if you are going to change it.
export function realForest({ own = false } = {}) {
  if (own) return make();
  made ??= make();
  return made;
}
