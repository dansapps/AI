// poses.js
// @version 0.11.0
// How the mimic holds itself, as plain numbers. Turns are [x, y, z] in degrees and
// written for the right side; the left side mirrors them unless it has its own.
//
//   x  spine: minus leans forward.  arm: plus swings forward.  head: minus looks down
//   y  plus turns left              z  plus tips to its left (an arm: plus lifts it)
//
//   drop, ahead   how far the hips sink and move forward, in metres
//   head, arm     relative to the whole creature, so a bow does not drag them along
//   elbow         how far the forearm folds forward
//   curl          fingers, 0 straight to 1 a fist
//   jaw           the big jaw, 0 shut to 1 as wide as it goes
//   lips          the small mouth in the face
//
// Each act is added to "base" of the same form.

export const POSES = {
  // As long as he is a person he stands like one. The more he comes apart, the more of
  // "hiker" is in it.
  man: {
    base: { spine: [-1, 0, 0.6], chest: [-2, 0, -0.8], neck: [-3, 0, 0], head: [-1, 0, 1], arm: [5, 0, -33], armL: [3, 0, -32], elbow: 15, elbowL: 19, curl: 0.34, drop: 0.012, ahead: 0, apart: 1.0, jaw: 0, lips: 0 },
    stand: {},
    move: { chest: [-2, 0, 0], drop: 0.018 },
    listen: { neck: [0, 0, -4], head: [2, 0, -8] },
    look: {},
    call: { chest: [3, 0, 0], neck: [3, 0, 0], head: [9, 0, 0] },
    talk: { chest: [1, 0, 0], head: [2, 0, -1.5] },
    tilt: { neck: [0, 0, -5], head: [1, 0, -13] },
    wave: { chest: [2, 0, 2], head: [3, 0, -4], curl: -0.28 },
    point: { chest: [1, 0, 0], head: [2, 0, 0], curl: 0.16 },
    offer: { chest: [-2, 0, 0], head: [2, 0, 3], curl: -0.05 },
    knock: { chest: [-9, 0, 0], spine: [-6, 0, 0], neck: [2, 0, -3], head: [2, 0, -5], curl: 0.85 },
    lean: { spine: [-11, 0, 0], chest: [-9, 0, 0], neck: [6, 0, 0], head: [2, 0, -3], drop: 0.03 },
  },
  hiker: {
    // Slack, a little stooped, the arms hanging as if nobody was using them.
    base: { spine: [-2, 0, 0.8], chest: [-5, 0, 0.5], neck: [-6, 0, 0], head: [-13, 0, 2], arm: [1, 0, -33], armL: [-1, 0, -31.5], elbow: 3, elbowL: 7, curl: 0.16, drop: 0.012, ahead: 0, apart: 0.76, jaw: 0, lips: 0 },
    stand: {},
    move: { chest: [-3, 0, 0], head: [2, 0, -2], drop: 0.02 },
    listen: { neck: [0, 0, -12], head: [6, 0, -30] },
    look: { head: [7, 0, -4], neck: [0, 0, -3] },
    call: { chest: [5, 0, 0], neck: [5, 0, 0], head: [22, 0, 3], lips: 0.8 },
    // Talking to the player. Its arm goes where "hand" in "mimic:moved" says.
    talk: { chest: [3, 0, 0], neck: [4, 0, 0], head: [9, 0, 0] },
    tilt: { chest: [3, 0, 0], neck: [2, 0, -14], head: [6, 0, -34] },
    point: { chest: [3, 0, 0], neck: [4, 0, 0], head: [9, 0, 5], curl: 0.1 },
    offer: { chest: [-3, 0, 0], neck: [4, 0, 0], head: [9, 0, 8], curl: -0.05 },
    wave: { chest: [3, 0, 0], neck: [3, 0, 0], head: [9, 0, -16], curl: -0.1 },
    lean: { spine: [-13, 0, 0], chest: [-11, 0, 0], neck: [6, 0, -6], head: [6, 0, -18], drop: 0.04, lips: 0.25 },
    knock: { chest: [-4, 0, 0], neck: [2, 0, -5], head: [6, 0, -9], curl: 0.75 },
    reach: { chest: [-6, 0, 0], head: [8, 0, 6], curl: -0.1, lips: 0.35 },
    check: { spine: [-20, 0, 0], chest: [-22, 0, 0], head: [-18, 0, 14], drop: 0.12 },
    catch: { chest: [-6, 0, 0], head: [10, 0, 0], curl: -0.1, lips: 1 },
  },
  true: {
    // Stooped under its antlers, the arms hanging so low that the claws nearly touch the ground.
    base: { spine: [-11, 0, 1.5], chest: [-19, 0, 1], neck: [16, 0, 0], head: [-8, 0, -4], arm: [6, 8, -26], armL: [-2, 8, -25], elbow: 26, elbowL: 34, curl: 0.20, drop: 0.12, ahead: 0.02, apart: 1.05, jaw: 0.06, lips: 0 },
    stand: {},
    move: { spine: [-4, 0, 0], chest: [-5, 0, 0], drop: 0.08 },
    listen: { spine: [-8, 5, 0], chest: [-8, 8, 0], head: [6, 0, 30], arm: [14, 0, 4], elbow: 22, drop: 0.20, curl: -0.08 },
    look: { spine: [4, 0, 0], chest: [4, 0, 0], head: [2, 0, -8], arm: [4, 0, 5], drop: 0.02 },
    call: { spine: [10, 0, 0], chest: [16, 0, 0], neck: [12, 0, 0], head: [30, 0, 0], arm: [-16, 0, 22], elbow: 6, curl: -0.25, jaw: 0.95 },
    reach: { spine: [-12, 0, 0], chest: [-12, -10, 0], head: [2, 0, -12], drop: 0.12, curl: -0.18, jaw: 0.5 },
    check: { spine: [-24, 0, 0], chest: [-24, 0, 0], neck: [8, 0, 0], head: [-12, 0, 24], arm: [36, 0, 12], elbow: 34, drop: 0.80, ahead: -0.14, jaw: 0.25 },
    catch: { spine: [2, 0, 0], chest: [2, 0, 0], neck: [2, 0, 0], head: [25, 0, 6], drop: 0.40, ahead: -0.20, curl: 0.1, jaw: 1 },
    lean: { spine: [-22, 0, 0], chest: [-24, 0, 0], neck: [14, 0, 0], head: [-2, 0, -10], arm: [22, 0, 10], elbow: 24, drop: 0.62, ahead: -0.16, jaw: 0.45 },
    // Squatting at a window with one shoulder against it. Mixed in while it reaches
    // through a wall, not chosen as an act. Written for the right arm.
    through: { spine: [-20, 16, 8], chest: [-22, 38, 20], neck: [4, -14, 6], head: [0, 0, 8], arm: [-10, 0, -8], elbow: 24, curl: 0.1, drop: 0.7, ahead: -0.2, apart: 1.35, jaw: 0.75 },
    // Bent down to look in through a window, head on one side.
    peek: { spine: [-24, 0, 2], chest: [-26, 0, 6], neck: [10, 0, 6], head: [0, 0, 16], arm: [16, 0, 12], armL: [6, 0, 20], elbow: 30, elbowL: 46, curl: 0.05, drop: 0.6, ahead: -0.2, apart: 1.3, jaw: 0.22 },
    // Running on hands and hooves. Mixed in by speed, not chosen as an act.
    fours: { spine: [-20, 0, 0], chest: [-14, 0, 0], neck: [6, 0, 0], head: [6, 0, 0], arm: [46, 0, 8], elbow: 4, curl: 0.30, drop: 0.50, ahead: -0.16, jaw: 0.6 },
  },
};

// The change, as moments on the way from hiker (0) to true form (1). These replace
// the pose of either form, by `hold`.
export const CHANGE = [
  { at: 0.00, hold: 0 },
  { at: 0.05, hold: 0.7, spine: [-3, 0, 0], chest: [-9, 0, 4], neck: [-10, 0, -10], head: [-34, 0, -20], arm: [-4, 0, -30], elbow: 4, curl: 0.5, drop: 0.03, jaw: 0, lips: 0.2 },
  { at: 0.20, hold: 1, spine: [13, 0, -3], chest: [24, 0, -5], neck: [16, 0, 8], head: [46, 0, 12], arm: [-34, 0, 12], armL: [-20, 0, -14], elbow: 34, curl: -0.25, drop: 0.12, ahead: -0.05, jaw: 0, lips: 1 },
  { at: 0.36, hold: 1, spine: [8, 10, 6], chest: [16, 12, 8], neck: [10, 0, -8], head: [34, 10, -16], arm: [12, 0, 46], armL: [-24, 0, 6], elbow: 16, elbowL: 52, curl: -0.3, drop: 0.30, ahead: -0.05, jaw: 0.1, lips: 1 },
  { at: 0.56, hold: 1, spine: [-30, -6, 0], chest: [-34, -8, -4], neck: [-10, 0, 0], head: [-34, -8, 12], arm: [52, 0, 2], armL: [60, 0, -6], elbow: 12, elbowL: 18, curl: 0.1, drop: 0.74, ahead: -0.12, jaw: 0.25, lips: 1 },
  { at: 0.70, hold: 1, spine: [-32, 0, 0], chest: [-34, 0, 0], neck: [-6, 0, 0], head: [-20, 0, 0], arm: [56, 0, 4], elbow: 14, curl: 0.2, drop: 0.70, ahead: -0.14, jaw: 0.4, lips: 1 },
  { at: 0.87, hold: 1, spine: [2, 0, 0], chest: [4, 0, 0], neck: [6, 0, 0], head: [20, 0, 0], arm: [-12, 0, 26], elbow: 30, curl: -0.2, drop: 0.04, ahead: 0, jaw: 1, lips: 1 },
  { at: 1.00, hold: 0 },
];
