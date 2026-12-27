// onlyAtNight.js
// @version 0.9.0
// In the evening nothing is wrong yet, so some things only get a look and a
// line. From 5 AM on they do what they are for.

// thing: as the Interactor wants it. line: what the player says to it in the evening.
export function onlyAtNight(bus, thing, line) {
  let early = false;
  bus.on('story:chapter', ({ chapter }) => (early = chapter === 'evening'));
  return Object.create(thing, {
    words: { value: () => (early ? { name: thing.words().name, use: { tap: 'look' } } : thing.words()) },
    tap: { value: (key) => (early ? bus.emit('use:say', { text: line }) : thing.tap?.(key)) },
    hold: { value: (key, dt) => !early && thing.hold?.(key, dt) },
  });
}
