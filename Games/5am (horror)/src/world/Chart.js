// Chart.js
// @version 0.12.0
// Draws the forest as seen from above, from the real hills, trail and road, so no
// map in the game can be wrong. The lookout's round map and Walt's map in the cabin
// are both drawn with it. North, -z, is at the top.

import { PRINT } from './Paper.js';

// scale: pixels to a metre. middle: where on the canvas the middle of the world is.
export function createChart(pen, { terrain, scale, middle: [mx, my], paper, ink = '#3a3630', dark = '#26231f' }) {
  const at = ({ x, z }) => [mx + x * scale, my + z * scale];
  const line = (points, closed = false) => {
    pen.beginPath();
    points.forEach((p, i) => (i ? pen.lineTo(...at(p)) : pen.moveTo(...at(p))));
    if (closed) pen.closePath();
    pen.stroke();
  };
  return {
    at,
    line,

    // Height lines: a dot wherever a line is crossed between two neighbouring points.
    heights({ x0, x1, z0, z1 }, color, { step = 0.45, dot = 2.4 } = {}) {
      pen.fillStyle = color;
      const band = (x, z) => Math.floor(terrain.groundAt(x, z) / 0.6);
      for (let x = x0; x < x1; x += step) {
        for (let z = z0; z < z1; z += step) {
          const here = band(x, z);
          if (here !== band(x + step, z) || here !== band(x, z + step)) pen.fillRect(...at({ x, z }), dot, dot);
        }
      }
    },

    // The road as two lines, the trail in dashes and, if asked for, the side paths in dots.
    ways({ spurs = false, wide = 1 } = {}) {
      pen.strokeStyle = ink;
      pen.lineWidth = 9 * wide;
      line(terrain.lane);
      pen.strokeStyle = paper;
      pen.lineWidth = 4 * wide;
      line(terrain.lane);
      pen.strokeStyle = ink;
      pen.lineWidth = 3.4 * wide;
      pen.setLineDash([13 * wide, 9 * wide]);
      line(terrain.loop, true);
      if (spurs) {
        pen.setLineDash([5 * wide, 6 * wide]);
        terrain.spurs.forEach((spur) => line(spur));
      }
      pen.setLineDash([]);
    },

    // A black square with its name, so many pixels below it (above it, when negative).
    house(spot, name, below, { size = 27, half = 8 } = {}) {
      const [px, py] = at(spot);
      pen.fillStyle = dark;
      pen.textAlign = 'center';
      pen.fillRect(px - half, py - half, half * 2, half * 2);
      pen.font = `600 ${size}px ${PRINT}`;
      pen.fillText(name, px, py + below);
    },
  };
}
