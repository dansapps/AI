// TrailMap.js
// @version 0.12.0
// Walt's map of the trail, which hangs beside the cabin door: a printed map drawn from
// the real forest, and on it, in red pencil, where he keeps what a truck may need. The
// player can take it along (see Notes.js). While it is open it shows where they are and
// which way they look, and what they have found is crossed out.

import * as THREE from 'three';
import { createChart } from './Chart.js';
import { HAND, paperSheet, PRINT } from './Paper.js';

const SHEET = { width: 0.262, height: 0.3, paper: '#cbc5a8' };
const FRAME = { x: 44, y: 128, width: 960, height: 1028 }; // of the drawing, in pixels
const WEST = -54; // metres: the left edge of the drawing
const NORTH = -42; // and its top
const SCALE = 10.2; // pixels to a metre
const WOODS = '#b4b78f';
const RED = '#ac170d';
const BLUE = '#1748c4';

// marks: [{ at: a place in world.json or "truck", text, kind, above }]. kind: what is found
// there. above: the words go over the place instead of under its name.
export function drawTrailMap({ terrain, config }, { head, sub, text, signed, marks }, random) {
  const sheet = paperSheet(SHEET, random);
  const { pen, canvas } = sheet;
  const { width: w } = canvas;
  const chart = createChart(pen, { terrain, scale: SCALE, middle: [FRAME.x - WEST * SCALE, FRAME.y - NORTH * SCALE], paper: '#d8d2b6' });
  const { at, heights, ways } = chart;

  pen.fillStyle = '#2f3a2c';
  pen.textAlign = 'left';
  pen.font = `700 58px ${PRINT}`;
  pen.fillText(head, FRAME.x, 78);
  pen.font = `28px ${PRINT}`;
  pen.fillText(sub, FRAME.x, 114);

  pen.save();
  pen.beginPath();
  pen.rect(FRAME.x, FRAME.y, FRAME.width, FRAME.height);
  pen.clip();
  pen.globalAlpha = 0.45;
  pen.fillStyle = WOODS;
  pen.fillRect(FRAME.x, FRAME.y, FRAME.width, FRAME.height);
  pen.globalAlpha = 1;
  const right = WEST + FRAME.width / SCALE;
  const bottom = NORTH + FRAME.height / SCALE;
  heights({ x0: WEST, x1: right, z0: NORTH, z1: bottom }, 'rgb(112 84 50 / .3)', { step: 0.4, dot: 2.2 });
  ways({ spurs: true, wide: 1.7 });
  pen.restore();
  pen.strokeStyle = '#2f3a2c';
  pen.lineWidth = 3;
  pen.strokeRect(FRAME.x, FRAME.y, FRAME.width, FRAME.height);

  // Words keep a little of the paper round them, so that no line runs through them.
  const words = (string, x, y, { font, color, align = 'center', turn = 0, halo = 12 }) => {
    pen.save();
    pen.font = font;
    pen.textAlign = align;
    pen.lineJoin = 'round';
    const half = pen.measureText(string).width / 2;
    const inside = align === 'center' ? Math.min(Math.max(x, FRAME.x + half + 12), FRAME.x + FRAME.width - half - 12) : x;
    pen.translate(inside, y);
    pen.rotate(turn);
    pen.strokeStyle = '#c6c3a4';
    pen.lineWidth = halo;
    pen.strokeText(string, 0, 0);
    pen.fillStyle = color;
    pen.fillText(string, 0, 0);
    pen.restore();
    return { x: align === 'center' ? inside : inside + half, half };
  };
  const printed = { font: `700 32px ${PRINT}`, color: '#26231f' };
  const pencil = { font: `86px ${HAND}`, color: RED, halo: 14 };
  const house = (spot, name, below) => {
    const [x, y] = at(spot);
    pen.fillStyle = '#26231f';
    pen.fillRect(x - 11, y - 11, 22, 22);
    words(name, x, y + below, printed);
  };
  const { cabin, places, road, truck } = config;
  house(cabin, 'CABIN 4', -24);
  for (const { x, z, name } of Object.values(places)) if (name) house({ x, z }, name, 46);
  const [gx, gy] = at(road.gate);
  pen.fillStyle = '#26231f';
  pen.fillRect(gx - 26, gy - 4, 52, 8);
  words('ROAD GATE', gx + 40, gy + 12, { ...printed, align: 'left' });
  words('TO THE HIGHWAY', FRAME.x + FRAME.width - 22, FRAME.y + FRAME.height - 20, { ...printed, font: `600 26px ${PRINT}`, align: 'right' });
  const north = [FRAME.x + FRAME.width - 52, FRAME.y + 84];
  words('N', north[0], north[1] + 44, { ...printed, font: `700 44px ${PRINT}` });
  pen.fillStyle = '#26231f';
  pen.beginPath();
  pen.moveTo(north[0], north[1] - 62);
  pen.lineTo(north[0] + 17, north[1]);
  pen.lineTo(north[0], north[1] - 12);
  pen.lineTo(north[0] - 17, north[1]);
  pen.fill();

  // What Walt added by hand.
  const ring = (x, y, radius) => {
    pen.strokeStyle = RED;
    pen.lineWidth = 5;
    pen.beginPath();
    for (let a = 0; a <= 6.9; a += 0.15) pen.lineTo(x + Math.cos(a - 1.2) * (radius + a * 0.9), y + Math.sin(a - 1.2) * (radius - 2 + a * 0.6));
    pen.stroke();
  };
  const crossings = marks.map(({ at: id, text: what, kind, above }) => {
    const isTruck = id === 'truck';
    const [x, y] = at(isTruck ? truck : places[id]);
    ring(x, y, isTruck ? 20 : 26);
    const [tx, ty] = isTruck ? [x + 42, y + 20] : [x, y + (above ? -52 : 112)];
    const { x: middle, half } = words(what, tx, ty, { ...pencil, align: isTruck ? 'left' : 'center', turn: random.range(-0.035, 0.01) });
    return { kind, from: [middle - half - 8, ty - 18], to: [middle + half + 8, ty - 30] };
  });
  const lines = [...text, signed];
  lines.forEach((string, i) => words(string, 208, 1000 + i * 62, { ...pencil, font: `70px ${HAND}`, align: 'left' }));
  sheet.fold();

  // The picture the player sees: the map as it was, and on top of it what changes.
  const shown = document.createElement('canvas');
  shown.width = w;
  shown.height = canvas.height;
  const top = shown.getContext('2d');
  const texture = new THREE.CanvasTexture(shown);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  // position, yaw: where the player is, or nothing. found: a set of kinds.
  const update = ({ position = null, yaw = 0, found = new Set() } = {}) => {
    top.drawImage(canvas, 0, 0);
    top.lineCap = 'round';
    top.strokeStyle = BLUE;
    top.lineWidth = 7;
    for (const { kind, from, to } of crossings) {
      if (!kind || !found.has(kind)) continue;
      top.beginPath();
      top.moveTo(...from);
      top.lineTo(...to);
      top.stroke();
    }
    if (position) {
      const [x, y] = at(position);
      top.save();
      top.translate(Math.min(Math.max(x, FRAME.x + 24), FRAME.x + FRAME.width - 24), Math.min(Math.max(y, FRAME.y + 24), FRAME.y + FRAME.height - 24));
      top.rotate(-yaw); // yaw 0 looks along -z, up on the map
      top.beginPath();
      top.moveTo(0, -40);
      top.lineTo(26, 28);
      top.lineTo(0, 14);
      top.lineTo(-26, 28);
      top.closePath();
      top.strokeStyle = '#f6f1dc';
      top.lineWidth = 13;
      top.lineJoin = 'round';
      top.stroke();
      top.fillStyle = BLUE;
      top.fill();
      top.restore();
    }
    texture.needsUpdate = true;
  };
  update();
  return { texture, width: SHEET.width, height: SHEET.height, update };
}
