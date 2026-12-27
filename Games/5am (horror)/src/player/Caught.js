// Caught.js
// @version 0.11.0
// Being caught, as the player sees it. In the open the view is torn round to the
// mimic's face and lifted up to it; out of a hollow log it is dragged first. Where only its arm gets in, the hand pulls
// the player out of hiding and to the window. It holds on until another
// "player:guide", which is up to whoever decides what comes after.

// A pose for "player:guide": there, facing that.
const facing = ({ x, y, z }, to, seconds) => ({
  x, y, z, seconds: Math.max(0.05, seconds),
  yaw: Math.atan2(x - to.x, z - to.z),
  pitch: Math.atan2(to.y - y, Math.hypot(to.x - x, to.z - z)),
});

// So many metres from `from`, on the way to `to`.
const along = (from, to, metres, y) => {
  const away = Math.hypot(to.x - from.x, to.z - from.z) || 1;
  return { x: from.x + ((to.x - from.x) / away) * metres, y, z: from.z + ((to.z - from.z) / away) * metres };
};

export class Caught {
  #eye = { x: 0, y: 0, z: 0 };

  constructor(bus, config) {
    this.config = config;
    bus.on('player:moved', ({ eye }) => (this.#eye = eye));
    bus.on('mimic:caught', (grip) => bus.emit('player:guide', { path: grip.path ?? (grip.window ? this.#pulled(grip) : this.#lifted(grip)), stay: { yaw: 0, pitch: 0 } }));
  }

  #pulled({ position, window, spot, seconds }) {
    const { turn, out, pull, before } = this.config;
    const wall = Math.hypot(window.x - position.x, window.z - position.z);
    const from = spot ? { ...spot.front, y: spot.front.y ?? this.#eye.y } : this.#eye;
    const first = spot ? out : turn;
    const at = (metres) => along(position, window, wall + metres, window.y - 0.1);
    return [facing(from, window, first), facing(at(before[0]), window, pull), facing(at(before[1]), window, seconds - first - pull)];
  }

  #lifted({ position, spot, seconds }) {
    const { turn, out, pull, face, held } = this.config;
    const from = spot ? { ...spot.front, y: spot.front.y ?? this.#eye.y } : this.#eye;
    const first = spot ? out : turn;
    const its = along(position, from, face.ahead, position.y + face.height);
    const at = (metres) => along(position, from, metres, position.y + held.height);
    return [facing(from, its, first), facing(at(held.ahead[0]), its, pull), facing(at(held.ahead[1]), its, seconds - first - pull)];
  }
}
