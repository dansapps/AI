// layers.js
// @version 0.9.0
// Two kinds of things, because shadows are expensive. The flashlight redraws its
// shadows every frame, so everything is in them. The moon and the fire redraw
// theirs only now and then, so anything that moves has to stay out of them: put
// it on the MOVING layer and work out its shadow another way, as Atmosphere.js
// does for the door leaf.

export const MOVING = 1;

// Only in the shadows of the moon and the fire, and not drawn itself. The forest
// uses it for simple copies of trees whose shadow falls where you can see it.
export const SHADOW_ONLY = 2; // a shadow camera with any layer of its own stops borrowing the main camera's

export function moving(object) {
  object.traverse((part) => part.layers.set(MOVING));
}

export function onlyStillThings(light) {
  light.shadow.camera.layers.enable(SHADOW_ONLY);
}
