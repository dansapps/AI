// gestures.js
// @version 0.11.0
// Where his hand goes while he talks, for "hand" in "mimic:moved". Whoever moves his
// body, on the trail or beside the truck, asks the same way.

const GLASS = 0.1; // metres his knuckles stay away from the middle of a window

// act: "wave", "offer", "point" or "knock". position, yaw: his. to: who he talks to.
// target: what he points at. pane: the window he knocks on, { x, y, z }. time: seconds
// since he began. Returns a point in the world, or null while his arms hang.
export function handAt(act, { position, yaw, to = null, target = null, pane = null, time = 0 }) {
  const reach = (goal, far, height) => {
    const away = Math.hypot(goal.x - position.x, goal.z - position.z) || 1;
    return { x: position.x + ((goal.x - position.x) / away) * far, y: position.y + height, z: position.z + ((goal.z - position.z) / away) * far };
  };
  if (act === 'wave') {
    // Beside his head, on his right, from side to side.
    if (time > 1.7) return null;
    const side = 0.44 + 0.09 * Math.sin(time * 11);
    return { x: position.x + Math.cos(yaw) * side - Math.sin(yaw) * 0.24, y: position.y + 1.52, z: position.z - Math.sin(yaw) * side - Math.cos(yaw) * 0.24 };
  }
  if (act === 'knock' && pane) {
    // Three raps: each a short way back from the glass and onto it again.
    if (time > 1.6) return null;
    const rap = time > 0.45 && time < 1.4 ? Math.max(0, Math.sin((time - 0.45) * Math.PI * 2 * 3.3)) * 0.09 : 0.05;
    const away = Math.hypot(pane.x - position.x, pane.z - position.z);
    return reach(pane, away - GLASS - rap, pane.y - position.y);
  }
  if (act === 'offer' && to) return reach(to, 0.56, 1.15);
  if (act === 'point' && target) return reach(target, 0.72, 1.42);
  return null;
}
