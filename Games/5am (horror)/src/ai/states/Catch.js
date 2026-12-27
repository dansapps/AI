// Catch.js
// @version 0.8.0
// It has the player. Caught.js shows what that is like, the story takes over
// from "mimic:caught", and the mimic stays as it is until "mimic:wake" or
// "mimic:sleep".

import { yawTo } from '../Mover.js';

export const Catch = {
  enter(m) {
    m.mover.stop();
    m.mover.speed = 0;
    m.announceCatch();
  },

  update(m) {
    m.act = 'catch';
    m.lookAt = { ...m.player.eye };
    m.mover.face(yawTo(m.mover.position, m.window?.opening ?? m.player.position));
    return null;
  },

  exit(m) {
    m.lookAt = null;
  },
};
