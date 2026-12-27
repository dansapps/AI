// Paper.js
// @version 0.12.0
// Writes the notes: a typed letter, a page torn from a notebook, a
// ranger's log, a printed notice. Each becomes a picture that is used both where the note lies and when
// the player holds it up to read.

import * as THREE from 'three';

const TYPED = '"Special Elite", "Courier New", monospace';
export const HAND = '"Reenie Beanie", "Segoe Print", cursive';
export const PRINT = '"National Park", "Trebuchet MS", sans-serif';

// Sizes in metres, and how many pixels of picture a metre gets.
const STYLES = {
  typed: { width: 0.2, height: 0.27, paper: '#cfc6ae', draw: letter },
  hand: { width: 0.165, height: 0.225, paper: '#c9c2ae', draw: page },
  log: { width: 0.21, height: 0.28, paper: '#cdc7b0', draw: log },
  poster: { width: 0.29, height: 0.385, paper: '#d2cbb8', draw: poster },
};
const PIXELS_HIGH = 1200;

// Call once before drawing, or the lettering falls back to another typeface.
export async function loadLettering() {
  await Promise.all([TYPED, HAND, PRINT, `700 40px ${PRINT}`].map((font) => document.fonts.load(font.startsWith('700') ? font : `40px ${font}`)));
}

// An old empty sheet to draw on. fold() comes last: it creases the paper and the ink.
export function paperSheet({ width, height, paper }, random) {
  const canvas = document.createElement('canvas');
  canvas.height = PIXELS_HIGH;
  canvas.width = Math.round((PIXELS_HIGH * width) / height);
  const pen = canvas.getContext('2d');
  pen.textBaseline = 'alphabetic';
  aged(pen, canvas, paper, random);
  return { canvas, pen, fold: () => creases(pen, canvas, random) };
}

export function writePaper(note, random) {
  const { width, height, draw } = STYLES[note.style];
  const { canvas, pen, fold } = paperSheet(STYLES[note.style], random);
  draw(pen, canvas, note, random);
  fold();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, width, height };
}

// Breaks text into lines that fit, and draws them. Returns the next free height.
function write(pen, text, x, y, width, step, wobble = null) {
  let line = '';
  const put = () => {
    if (!line) return;
    if (wobble) wobble(line, x, y);
    else pen.fillText(line, x, y);
    y += step;
    line = '';
  };
  for (const word of text.split(' ')) {
    const longer = line ? `${line} ${word}` : word;
    if (pen.measureText(longer).width > width) {
      put();
      line = word;
    } else line = longer;
  }
  put();
  return y;
}

function letter(pen, { width: w }, { head, sub, text, signed }, random) {
  pen.fillStyle = '#2b2620';
  pen.textAlign = 'center';
  pen.font = `700 35px ${PRINT}`;
  pen.fillText(head, w / 2, 104);
  pen.font = `28px ${PRINT}`;
  pen.fillText(sub, w / 2, 144);
  pen.fillRect(80, 168, w - 160, 2);
  pen.textAlign = 'left';
  pen.font = `36px ${TYPED}`;
  let y = 242;
  for (const part of text) y = write(pen, part, 84, y, w - 160, 47) + 22;
  pen.font = `92px ${HAND}`;
  pen.fillStyle = '#1d2740';
  pen.save();
  pen.translate(w - 300, y + 56);
  pen.rotate(-0.06 + random.range(-0.02, 0.02));
  pen.fillText(signed, 0, 0);
  pen.restore();
}

function page(pen, { width: w, height: h }, { text, signed }, random) {
  pen.fillStyle = 'rgb(70 92 120 / .32)'; // ruled lines
  for (let y = 132; y < h - 40; y += 58) pen.fillRect(0, y, w, 2);
  pen.fillStyle = 'rgb(150 60 50 / .35)';
  pen.fillRect(92, 0, 2, h);
  pen.fillStyle = '#20232c';
  pen.font = `67px ${HAND}`;
  // Every line leans and drifts a little, as when you write fast.
  const hurried = (line, x, y) => {
    pen.save();
    pen.translate(x + random.range(-7, 9), y + random.range(-5, 4));
    pen.rotate(random.range(-0.013, 0.008));
    pen.fillText(line, 0, 0);
    pen.restore();
  };
  let y = 122;
  for (const part of text) y = write(pen, part, 112, y, w - 150, 58, hurried) + 29;
  hurried(signed, w - 190, Math.min(y + 24, h - 46));
  // Torn out along the left edge.
  pen.globalCompositeOperation = 'destination-out';
  pen.beginPath();
  pen.moveTo(0, 0);
  for (let e = 0; e <= h; e += 13) pen.lineTo(6 + random.next() ** 2 * 26, e);
  pen.lineTo(0, h);
  pen.fill();
  pen.globalCompositeOperation = 'source-over';
}

// A printed form, filled in day by day: dates in a column of their own.
function log(pen, { width: w, height: h }, { head, sub, entries, signed }, random) {
  pen.fillStyle = '#2f3a2c';
  pen.textAlign = 'left';
  pen.font = `700 33px ${PRINT}`;
  pen.fillText(head, 62, 84);
  pen.font = `27px ${PRINT}`;
  pen.fillText(sub, 62, 120);
  pen.fillRect(62, 138, w - 124, 3);
  pen.fillStyle = 'rgb(47 58 44 / .28)';
  for (let y = 192; y < h - 40; y += 49) pen.fillRect(62, y, w - 124, 1.5);
  pen.fillRect(206, 141, 2, h - 190);
  pen.fillStyle = '#1b2440';
  pen.font = `58px ${HAND}`;
  const steady = (line, x, y) => pen.fillText(line, x + random.range(-3, 4), y + random.range(-3, 2));
  let y = 186;
  for (const [date, text] of entries) {
    steady(date, 68, y);
    y = write(pen, text, 224, y, w - 290, 49, steady) + 14;
  }
  steady(signed, w - 190, Math.min(y + 34, h - 40));
}

function poster(pen, { width: w }, { head, sub, text }, random) {
  pen.fillStyle = '#7a1c14';
  pen.textAlign = 'center';
  pen.font = `700 176px ${PRINT}`;
  pen.fillText(head, w / 2, 190, w - 90);
  portrait(pen, w / 2, 452, random);
  pen.fillStyle = '#211d19';
  pen.font = `700 66px ${PRINT}`;
  pen.fillText(sub, w / 2, 776, w - 100);
  pen.font = `37px ${PRINT}`;
  let y = 842;
  for (const part of text) y = write(pen, part, w / 2, y, w - 150, 46) + 16;
}

// A bad photocopy: somebody in a hood, too dark to make out.
function portrait(pen, x, y, random) {
  const [w, h] = [400, 460];
  pen.save();
  pen.beginPath();
  pen.rect(x - w / 2, y - h / 2, w, h);
  pen.clip();
  const sky = pen.createLinearGradient(0, y - h / 2, 0, y + h / 2);
  sky.addColorStop(0, '#8d877a');
  sky.addColorStop(1, '#57534b');
  pen.fillStyle = sky;
  pen.fillRect(x - w / 2, y - h / 2, w, h);
  pen.filter = 'blur(5px)';
  const blob = (color, bx, by, rx, ry, turn = 0) => {
    pen.fillStyle = color;
    pen.beginPath();
    pen.ellipse(x + bx, y + by, rx, ry, turn, 0, Math.PI * 2);
    pen.fill();
  };
  for (let i = 0; i < 9; i++) { // trees behind
    pen.fillStyle = `rgb(40 38 34 / ${random.range(0.25, 0.6)})`;
    pen.fillRect(x - w / 2 + random.range(0, w), y - h / 2, random.range(8, 26), h);
  }
  blob('#a39c8a', 0, 238, 178, 178); // shoulders
  blob('#aaa391', 0, -8, 104, 128); // hood
  blob('#1d1b18', 0, 12, 70, 92); // the dark inside it
  blob('#5d574c', 2, 30, 45, 62); // something like a face
  blob('#25221e', -17, 14, 10, 7);
  blob('#25221e', 20, 14, 10, 7);
  pen.filter = 'none';
  for (let i = 0; i < 5200; i++) { // copier grain
    const v = random.next() < 0.5 ? 20 : 205;
    pen.fillStyle = `rgb(${v} ${v} ${v - 8} / ${random.range(0.05, 0.32)})`;
    pen.fillRect(x - w / 2 + random.range(0, w), y - h / 2 + random.range(0, h), 2.4, 2.4);
  }
  pen.restore();
}

function aged(pen, { width: w, height: h }, paper, random) {
  pen.fillStyle = paper;
  pen.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
    const [x, y, r] = [random.range(0, w), random.range(0, h), random.range(60, 320)];
    const stain = pen.createRadialGradient(x, y, 0, x, y, r);
    const [tone, strength] = random.next() < 0.6 ? ['96 74 40', random.range(0.02, 0.09)] : ['240 235 215', random.range(0.02, 0.1)];
    stain.addColorStop(0, `rgb(${tone} / ${strength})`);
    stain.addColorStop(1, `rgb(${tone} / 0)`);
    pen.fillStyle = stain;
    pen.fillRect(0, 0, w, h);
  }
  const edge = pen.createLinearGradient(0, 0, w, 0);
  edge.addColorStop(0, 'rgb(80 58 28 / .22)');
  edge.addColorStop(0.07, 'rgb(80 58 28 / 0)');
  edge.addColorStop(0.93, 'rgb(80 58 28 / 0)');
  edge.addColorStop(1, 'rgb(80 58 28 / .22)');
  pen.fillStyle = edge;
  pen.fillRect(0, 0, w, h);
}

// Folded twice and opened again.
function creases(pen, { width: w, height: h }, random) {
  for (const at of [h * random.range(0.32, 0.35), h * random.range(0.65, 0.68)]) {
    const fold = pen.createLinearGradient(0, at - 9, 0, at + 9);
    fold.addColorStop(0, 'rgb(40 30 15 / 0)');
    fold.addColorStop(0.46, 'rgb(40 30 15 / .2)');
    fold.addColorStop(0.54, 'rgb(255 250 235 / .3)');
    fold.addColorStop(1, 'rgb(255 250 235 / 0)');
    pen.fillStyle = fold;
    pen.fillRect(0, at - 9, w, 18);
  }
}
