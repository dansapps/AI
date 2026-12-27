// Signs.js
// @version 0.9.0
// Wooden signs beside the trail, with routed letters and an arrow, so the player
// knows which way leads where. What they say and where they stand is under
// "signs" in world.json.

import * as THREE from 'three';
import { createFrame, createRandom, degrees } from '../core/math.js';
import { TILES } from './Cabin.js';
import { Carpentry } from './Carpentry.js';
import { loadLettering, PRINT } from './Paper.js';

const LONG = 0.98; // a board
const HIGH = 0.165;
const THICK = 0.036;
const GAP = 0.035; // between two boards
const EDGE = 0.008; // bare wood around the painted face
const POST = 0.062; // how far behind the boards its middle is
const PIXELS = 1100; // of picture for a metre of board

// Brown paint, worn down to the grain, and letters cut into it.
function drawBoard(pen, y, w, h, { words, arrow }, random) {
  pen.save();
  pen.beginPath();
  pen.rect(0, y, w, h);
  pen.clip();
  pen.fillStyle = '#33241a';
  pen.fillRect(0, y, w, h);
  for (let i = 0; i < 150; i++) { // grain
    const light = random.next() < 0.45;
    pen.fillStyle = light ? `rgb(120 98 74 / ${random.range(0.03, 0.17)})` : `rgb(12 8 5 / ${random.range(0.05, 0.26)})`;
    pen.fillRect(random.range(-200, w), y + random.range(0, h), random.range(120, w), random.range(0.8, 2.6));
  }
  const middle = y + h * 0.53;
  const tip = h * 0.36; // room for the arrow
  const margin = h * 0.4;
  const long = h * 0.78;
  const left = arrow === 'left';
  const from = left ? margin + long + margin * 0.8 : margin;
  const room = w - margin * 2 - (arrow ? long + margin * 0.8 : 0);
  pen.font = `700 ${Math.round(h * 0.62)}px ${PRINT}`;
  pen.textBaseline = 'middle';
  pen.lineCap = pen.lineJoin = 'round';
  const cut = (color, dx, dy) => {
    pen.fillStyle = pen.strokeStyle = color;
    pen.textAlign = left ? 'left' : 'right';
    pen.fillText(words, (left ? from : from + room) + dx, middle + dy, room);
    if (!arrow) return;
    // Drawn pointing right, round its own middle.
    const half = arrow === 'ahead' ? h * 0.3 : long / 2;
    pen.save();
    pen.translate((left ? margin + long / 2 : w - margin - long / 2) + dx, y + h / 2 + dy);
    pen.rotate({ right: 0, left: Math.PI, ahead: -Math.PI / 2 }[arrow]);
    pen.lineWidth = h * 0.095;
    pen.beginPath();
    pen.moveTo(-half, 0);
    pen.lineTo(half, 0);
    pen.moveTo(half - tip * 0.8, -tip * 0.72);
    pen.lineTo(half, 0);
    pen.lineTo(half - tip * 0.8, tip * 0.72);
    pen.stroke();
    pen.restore();
  };
  cut('#120b07', -h * 0.014, -h * 0.02); // the shaded edge of the cut
  cut('#c2b283', 0, 0);
  for (let i = 0; i < 90; i++) { // flaked paint and lichen
    const [x, at, r] = [random.range(0, w), y + random.range(0, h), random.range(1, 5)];
    pen.fillStyle = random.next() < 0.7 ? `rgb(38 27 19 / ${random.range(0.3, 0.9)})` : `rgb(118 128 96 / ${random.range(0.15, 0.5)})`;
    pen.beginPath();
    pen.ellipse(x, at, r * random.range(0.8, 2.6), r, 0, 0, Math.PI * 2);
    pen.fill();
  }
  pen.restore();
}

export async function buildSigns({ scene, terrain, colliders, atmosphere, config }, materials) {
  await loadLettering();
  const { signs } = config;
  const random = createRandom(config.seed + 83);
  const boards = signs.flatMap(({ boards, back = [] }) => [...boards, ...back]).map(([words, arrow]) => ({ words, arrow }));

  // All the painted faces share one picture, one below the other.
  const [w, h] = [Math.round((LONG - EDGE * 2) * PIXELS), Math.round((HIGH - EDGE * 2) * PIXELS)];
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h * boards.length;
  const pen = canvas.getContext('2d');
  boards.forEach((board, i) => drawBoard(pen, i * h, w, h, board, random));
  const picture = new THREE.CanvasTexture(canvas);
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 8;
  const paint = atmosphere.apply(new THREE.MeshStandardMaterial({ name: 'sign', map: picture, vertexColors: true, roughness: 0.86 }));

  const kit = new Carpentry(random, TILES);
  let row = 0;
  const nail = (list, high) => list.forEach((_, i) => {
    const y = high - HIGH / 2 - i * (HIGH + GAP);
    const turn = [0, 0, degrees(random.range(-1.3, 1.3))];
    kit.board('boards', [LONG, HIGH, THICK], [0, y, 0.008], { tint: [0.36, 0.29, 0.23], turn, edge: 0.006 });
    for (const x of [-0.03, 0.03]) kit.turned('iron', [[0, 0.004], [0.008, 0.003], [0.009, 0]], [x, y + 0.045, 0.026], { turn: [Math.PI / 2, 0, 0], tint: [0.2, 0.18, 0.16], sides: 8 });
    const face = new THREE.PlaneGeometry(LONG - EDGE * 2, HIGH - EDGE * 2);
    const { uv } = face.attributes;
    for (let v = 0; v < uv.count; v++) uv.setY(v, 1 - (row + 1 - uv.getY(v)) / boards.length);
    kit.shape('sign', face, [0, y, 0.008 + THICK / 2 + 0.0015], { turn, spread: 0.05 });
    row++;
  });
  for (const sign of signs) {
    const frame = createFrame(sign);
    const ground = terrain.groundAt(sign.x, sign.z);
    const high = 1.02 + sign.boards.length * (HIGH + GAP);
    // Old posts lean a little.
    kit.within({ at: [sign.x, ground, sign.z], turn: [degrees(random.range(-2, 2)), frame.angle, degrees(random.range(-2.5, 2.5))] }, () => {
      kit.log([0, -0.35, -POST], [0, high + 0.09, -POST], 0.06, { tint: [0.5, 0.46, 0.42], sides: 14 });
      nail(sign.boards, high);
      if (sign.back) kit.within({ at: [0, 0, -POST * 2], turn: Math.PI }, () => nail(sign.back, high));
    });
    colliders.addPost(sign.x, sign.z, 0.08, ground + high);
  }
  const group = kit.build({ ...materials, sign: paint });
  group.name = 'signs';
  scene.add(group);
  return group;
}
