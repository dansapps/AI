// Truck.js
// @version 0.9.0
// Your old pickup: body, bed, cab, engine bay and everything that moves on it.
// It only builds them and moves them where it is told. What happens when they
// are used is up to TruckRepair.js, Cab.js and Escape.js.
//
// All measurements are the truck's own: x to its left (the driver's side), z
// towards its nose, y up from the ground, with 0,0,0 between its wheels.

import * as THREE from 'three';
import { MOVING } from '../core/layers.js';
import { createFrame, createRandom, degrees } from '../core/math.js';
import { TILES } from './Cabin.js';
import { Carpentry } from './Carpentry.js';
import { Pieces } from './Pieces.js';
import { fuelCan, truckBattery } from './Props.js';

const WHEEL = { radius: 0.37, front: 1.55, rear: -1.45, side: 0.8 };
const HALF = { x: 0.96, z: 2.52 };
const BELT = 1.16; // where the doors end and the windows begin
const TILT = 0.19; // how far the windows lean in
const RAKE = 0.7; // and the windshield back
const HOOD = { y: 1.165, z: 0.99 }; // its hinges
const DOOR = { x: 0.915, z: 0.9 };

const SAGE = [0.115, 0.175, 0.15];
const CREAM = [0.52, 0.47, 0.37];
const DARK = [0.03, 0.031, 0.032];
const STEEL = [0.16, 0.155, 0.15];
const CHROME = [0.42, 0.42, 0.42];
const RUBBER = [0.022, 0.022, 0.023];
const VINYL = [0.13, 0.085, 0.055];

// three.js breaks up the soft edge of a shadow with a pattern of dots. The ground
// hides it, smooth paint does not.
const SMOOTH_SHADOWS = THREE.ShaderChunk.shadowmap_pars_fragment.replaceAll('interleavedGradientNoise( gl_FragCoord.xy )', '0.12');

// Rust creeps up from the bottom edges and breaks out in spots; dust lies on top.
// uLift is how high a part's own zero is above the ground.
const WORN = {
  vertex: [
    ['varying vec3 vNightWorld;', 'varying vec3 vNightWorld;\nvarying vec3 vOwn;'],
    ['#include <uv_vertex>', '#include <uv_vertex>\nvOwn = position;'],
  ],
  fragment: [
    ['varying vec3 vNightWorld;', 'varying vec3 vNightWorld;\nvarying vec3 vOwn;\nuniform float uLift;'],
    ['#include <map_fragment>', `
      float rusty;
      {
        vec3 o = vOwn + vec3(0.0, uLift, 0.0);
        float broad = texture2D(uMistMap, vec2(o.z * 0.23 + o.x * 0.31, o.y * 0.37 + o.x * 0.11)).r;
        float fine = texture2D(uMistMap, vec2(o.z * 1.3 - o.x * 0.9, o.y * 1.7 + o.x)).r;
        float low = 1.0 - smoothstep(0.42, 0.86, o.y);
        rusty = smoothstep(0.62, 0.86, broad * 0.5 + fine * 0.5 + low * 0.2) * (0.55 + 0.45 * low);
        float upness = dot(normalize(vNormal), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        float dust = smoothstep(0.4, 1.0, upness) * (0.25 + 0.5 * broad) + low * 0.55 * fine;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.068, 0.05), clamp(dust, 0.0, 0.8));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.15, 0.062, 0.026), vec3(0.075, 0.034, 0.02), fine), rusty);
      }`],
    ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.95, rusty);'],
    ['#include <shadowmap_pars_fragment>', SMOOTH_SHADOWS],
  ],
};

function makeMaterials(atmosphere, shared) {
  const paint = (lift) => atmosphere.apply(new THREE.MeshStandardMaterial({ name: 'truck-paint', vertexColors: true, roughness: 0.4, metalness: 0.05, shadowSide: THREE.DoubleSide }), { ...WORN, uniforms: { uLift: { value: lift } } });
  const lens = (name, color, options = {}) => atmosphere.apply(new THREE.MeshStandardMaterial({ name, color, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.2, ...options }));
  return {
    ...shared,
    body: paint(0),
    hood: paint(HOOD.y),
    headlight: lens('truck-headlight', '#8d8f8c'),
    taillight: lens('truck-taillight', '#4a0a07'),
    gauges: lens('truck-gauges', '#ffffff', { map: gaugePicture(), emissiveMap: null }),
  };
}

// Speed, fuel and temperature, and beside them the dial of the radio.
function gaugePicture() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 256 });
  const c = canvas.getContext('2d');
  c.fillStyle = '#050505';
  c.fillRect(0, 0, 512, 256);
  c.strokeStyle = c.fillStyle = '#d8cfae';
  const dial = (x, y, r, marks, from, to) => {
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.stroke();
    marks.forEach((mark, i) => {
      const a = from + ((to - from) * i) / (marks.length - 1);
      const [s, k] = [Math.sin(a), -Math.cos(a)];
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(x + s * r * 0.8, y + k * r * 0.8);
      c.lineTo(x + s * r * 0.95, y + k * r * 0.95);
      c.stroke();
      c.font = `${Math.round(r * 0.24)}px sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(mark, x + s * r * 0.6, y + k * r * 0.6);
    });
  };
  dial(100, 88, 80, ['0', '20', '40', '60', '80'], -2.1, 2.1);
  dial(246, 88, 56, ['E', '', 'F'], -1.1, 1.1);
  dial(370, 88, 56, ['C', '', 'H'], -1.1, 1.1);
  // The radio: a strip of numbers.
  c.lineWidth = 2;
  c.strokeRect(6, 186, 500, 64);
  c.font = '26px sans-serif';
  ['55', '60', '70', '80', '100', '130', '160'].forEach((n, i) => {
    c.fillText(n, 46 + i * 70, 208);
    c.fillRect(45 + i * 70, 226, 2, 16);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// ------------------------------------------------------------------ pieces of sheet steel

// A plate seen from the side. outline(shape) draws it with z across and y up.
function plate(kit, material, x, thick, outline, options = {}) {
  const shape = new THREE.Shape();
  outline(shape);
  const bevel = Math.min(0.008, thick / 3);
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 14 });
  g.translate(0, 0, -(thick - bevel * 2) / 2).rotateY(-Math.PI / 2);
  kit.shape(material, g, [x, 0, 0], options);
}

const pipe = (kit, from, to, radius, tint = STEEL, material = 'iron', sides = 10) => kit.log(from, to, radius, { material, ends: material, tint, endTint: tint, sides, uneven: 0, bend: 0 });
const both = (build) => [-1, 1].forEach(build);
const block = (kit, material, size, at, tint, options) => kit.board(material, size, at, { tint, spread: 0.04, edge: 0.006, ...options });

// The opening round a wheel, going from its front end to its back end or the other way.
const arch = (shape, z, y, radius, backwards) => {
  const a = Math.asin((y - WHEEL.radius) / radius);
  if (backwards) shape.absarc(z, WHEEL.radius, radius, a, Math.PI - a, false);
  else shape.absarc(z, WHEEL.radius, radius, Math.PI - a, a, true);
};

function frameAndAxles(kit) {
  both((s) => {
    block(kit, 'iron', [0.07, 0.13, 4.6], [s * 0.42, 0.5, 0], [0.05, 0.035, 0.027]);
    block(kit, 'canvas', [0.03, 0.34, 0.92], [s * 0.6, 0.72, WHEEL.front], DARK); // the wheel wells
    block(kit, 'canvas', [0.03, 0.34, 0.92], [s * 0.6, 0.66, WHEEL.rear], DARK);
  });
  for (const z of [WHEEL.front, WHEEL.rear]) pipe(kit, [-0.72, WHEEL.radius, z], [0.72, WHEEL.radius, z], 0.045, [0.05, 0.04, 0.035]);
  pipe(kit, [0, 0.42, -1.4], [0, 0.5, 0.9], 0.04, [0.05, 0.04, 0.035]);
  pipe(kit, [-0.3, 0.36, 0.9], [-0.55, 0.36, -2.5], 0.03, [0.09, 0.045, 0.028]);
}

function bed(kit) {
  // Planks, grey from years of rain.
  for (let i = 0; i < 9; i++) block(kit, 'boards', [0.165, 0.03, 1.88], [(i - 4) * 0.172, 0.735, -1.42], [0.34, 0.32, 0.3], { spread: 0.25 });
  both((s) => {
    plate(kit, 'body', s * 0.93, 0.05, (p) => {
      p.moveTo(-0.47, 0.5);
      p.lineTo(-0.47, BELT);
      p.lineTo(-2.4, BELT);
      p.lineTo(-2.42, 0.56);
      p.lineTo(WHEEL.rear - 0.47, 0.5);
      arch(p, WHEEL.rear, 0.5, 0.48);
      p.lineTo(-0.47, 0.5);
    }, { tint: SAGE });
    block(kit, 'body', [0.02, 0.4, 1.92], [s * 0.81, 0.95, -1.43], SAGE);
    block(kit, 'body', [0.18, 0.035, 1.96], [s * 0.87, BELT, -1.43], SAGE, { edge: 0.012 });
    block(kit, 'body', [0.17, 0.24, 0.86], [s * 0.72, 0.84, WHEEL.rear], SAGE, { edge: 0.04 }); // over the wheels
    block(kit, 'body', [0.006, 0.17, 0.4], [s * 0.957, 0.98, -0.72], CREAM); // the light band, broken by the wheel arch line
    block(kit, 'body', [0.006, 0.17, 1.44], [s * 0.957, 0.98, -1.66], CREAM);
    block(kit, 'iron', [0.008, 0.014, 1.9], [s * 0.96, 0.885, -1.43], CHROME);
    block(kit, 'taillight', [0.13, 0.25, 0.03], [s * 0.86, 0.93, -2.425], 1);
    block(kit, 'iron', [0.15, 0.27, 0.02], [s * 0.86, 0.93, -2.418], CHROME);
  });
  block(kit, 'body', [1.66, 0.44, 0.035], [0, 0.95, -0.49], SAGE);
  // The tailgate, pressed steel with one broad panel in it.
  block(kit, 'body', [1.52, 0.46, 0.045], [0, 0.93, -2.405], SAGE, { edge: 0.012 });
  block(kit, 'body', [1.3, 0.22, 0.02], [0, 0.95, -2.428], CREAM, { edge: 0.008 });
  block(kit, 'iron', [0.16, 0.04, 0.03], [0, 1.1, -2.435], CHROME);
  block(kit, 'iron', [1.8, 0.13, 0.09], [0, 0.55, -2.48], [0.3, 0.3, 0.3], { edge: 0.02 });
  block(kit, 'body', [0.32, 0.15, 0.008], [0, 0.72, -2.438], CREAM); // number plate
  // What is left lying in it: a spare wheel, a coil of rope.
  kit.turned('canvas', [[0.19, -0.09], [0.33, -0.1], [0.365, -0.05], [0.365, 0.05], [0.33, 0.1], [0.19, 0.09]], [-0.28, 0.85, -1.95], { tint: RUBBER, sides: 28 });
  kit.shape('canvas', new THREE.TorusGeometry(0.15, 0.03, 8, 22).rotateX(Math.PI / 2), [0.42, 0.78, -0.86], { tint: [0.3, 0.24, 0.15] });
  kit.shape('canvas', new THREE.TorusGeometry(0.13, 0.03, 8, 22).rotateX(Math.PI / 2), [0.43, 0.825, -0.85], { tint: [0.28, 0.22, 0.14] });
}

function cab(kit) {
  block(kit, 'body', [1.86, 0.74, 0.04], [0, 0.79, -0.42], SAGE);
  block(kit, 'canvas', [1.78, 0.03, 1.36], [0, 0.5, 0.24], DARK); // floor
  block(kit, 'canvas', [0.32, 0.13, 1.2], [0, 0.56, 0.3], DARK, { edge: 0.05 });
  block(kit, 'body', [1.8, 0.72, 0.03], [0, 0.8, 0.95], SAGE);
  block(kit, 'body', [1.84, 0.03, 0.16], [0, 1.158, 0.93], SAGE, { edge: 0.008 }); // the ledge under the windshield
  both((s) => {
    block(kit, 'body', [0.07, 0.1, 1.4], [s * 0.915, 0.47, 0.24], SAGE); // sill
    block(kit, 'body', [0.05, 0.66, 0.11], [s * 0.915, 0.83, -0.385], SAGE);
    pipe(kit, [s * 0.905, BELT - 0.01, 0.965], [s * 0.79, 1.775, 0.455], 0.032, SAGE, 'body');
    pipe(kit, [s * 0.905, BELT - 0.01, -0.4], [s * 0.79, 1.775, -0.35], 0.045, SAGE, 'body');
    pipe(kit, [s * 0.79, 1.775, 0.455], [s * 0.79, 1.785, -0.35], 0.032, SAGE, 'body');
    // Wipers, sun visors.
    pipe(kit, [s * 0.1 + 0.05, 1.175, 0.955], [s * 0.1 + 0.52, 1.235, 0.925], 0.006, DARK, 'iron', 6);
    block(kit, 'canvas', [0.6, 0.02, 0.15], [s * 0.4, 1.728, 0.36], [0.2, 0.17, 0.13], { turn: [-0.25, 0, 0], edge: 0.008 });
  });
  pipe(kit, [-0.8, 1.77, 0.46], [0.8, 1.77, 0.46], 0.03, SAGE, 'body');
  pipe(kit, [-0.8, 1.77, -0.355], [0.8, 1.77, -0.355], 0.035, SAGE, 'body');
  kit.cushion('body', [1.72, 0.13, 0.98], [0, 1.815, 0.05], { round: 7, full: 0.16, dents: 0.003, step: 0.09, tint: CREAM, spread: 0 });
  block(kit, 'canvas', [1.56, 0.012, 0.8], [0, 1.758, 0.05], [0.24, 0.21, 0.17]); // headliner
  block(kit, 'glass', [1.62, 0.8, 0.008], [0, 1.468, 0.705], 1, { turn: [-RAKE, 0, 0], edge: 0 });
  block(kit, 'glass', [1.6, 0.58, 0.008], [0, 1.468, -0.378], 1, { turn: [0.08, 0, 0], edge: 0 });

  // Inside: a long bench, the dash, the column and the pedals.
  kit.cushion('canvas', [1.56, 0.2, 0.56], [0, 0.72, -0.06], { tint: VINYL, round: 7, full: 0.12, dents: 0.012 });
  kit.cushion('canvas', [1.56, 0.56, 0.15], [0, 0.98, -0.33], { tint: VINYL, round: 7, full: 0.1, dents: 0.01, turn: [-0.12, 0, 0] });
  for (const x of [-0.39, 0, 0.39]) block(kit, 'canvas', [0.012, 0.42, 0.012], [x, 0.98, -0.248], [0.07, 0.045, 0.03], { turn: [-0.12, 0, 0] });
  block(kit, 'body', [1.74, 0.26, 0.16], [0, 0.99, 0.86], SAGE, { edge: 0.02 });
  block(kit, 'canvas', [1.76, 0.05, 0.3], [0, 1.135, 0.8], DARK, { edge: 0.02 });
  block(kit, 'canvas', [0.52, 0.17, 0.06], [0.38, 1.03, 0.77], DARK, { edge: 0.012 });
  block(kit, 'canvas', [0.56, 0.02, 0.13], [0.38, 1.122, 0.735], DARK, { edge: 0.008 }); // a hood over the dials
  block(kit, 'canvas', [0.27, 0.09, 0.05], [-0.06, 0.985, 0.77], DARK, { edge: 0.008 }); // the radio
  both((s) => kit.turned('iron', [[0, 0.028], [0.013, 0.026], [0.015, 0], [0.012, -0.004]], [-0.06 + s * 0.155, 0.985, 0.77], { turn: [-Math.PI / 2, 0, 0], tint: CHROME, sides: 12 }));
  block(kit, 'body', [0.42, 0.15, 0.01], [-0.55, 0.99, 0.777], CREAM, { edge: 0.004 }); // glove box
  block(kit, 'iron', [0.04, 0.014, 0.014], [-0.55, 1.03, 0.765], CHROME);
  pipe(kit, [0.38, 0.98, 0.52], [0.38, 0.86, 0.9], 0.028, DARK);
  kit.turned('iron', [[0, 0.02], [0.016, 0.018], [0.017, 0]], [0.23, 0.925, 0.775], { turn: [-Math.PI / 2, 0, 0], tint: CHROME, sides: 14 }); // where the key goes
  block(kit, 'iron', [0.004, 0.022, 0.035], [0.23, 0.925, 0.735], [0.36, 0.25, 0.09], { edge: 0.001 });
  for (const [x, wide] of [[0.2, 0.05], [0.36, 0.08], [0.56, 0.06]]) block(kit, 'canvas', [wide, 0.1, 0.02], [x, 0.64, 0.82], DARK, { turn: [-0.5, 0, 0] });
  pipe(kit, [0.04, 0.6, 0.48], [0.08, 0.96, 0.36], 0.009, CHROME);
  kit.shape('canvas', new THREE.SphereGeometry(0.026, 12, 10), [0.08, 0.98, 0.355], { tint: DARK });
  // The faces of the dials, and the lit strip of the radio.
  const face = (w, h, at, [u0, v0, u1, v1]) => {
    const g = new THREE.PlaneGeometry(w, h).rotateY(Math.PI);
    const uv = g.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i));
    kit.shape('gauges', g, at, { spread: 0 });
  };
  face(0.46, 0.158, [0.38, 1.03, 0.738], [0, 0.305, 0.86, 1]);
  face(0.22, 0.034, [-0.06, 1.0, 0.743], [0, 0.01, 1, 0.285]);
}

function nose(kit) {
  both((s) => {
    plate(kit, 'body', s * 0.93, 0.05, (p) => {
      p.moveTo(0.91, 0.5);
      p.lineTo(WHEEL.front - 0.47, 0.5);
      arch(p, WHEEL.front, 0.5, 0.48);
      p.lineTo(2.4, 0.56);
      p.lineTo(2.43, 1.06);
      p.lineTo(2.38, 1.13);
      p.lineTo(0.91, BELT);
    }, { tint: SAGE });
    block(kit, 'body', [0.17, 0.03, 1.44], [s * 0.87, 1.142, 1.66], SAGE, { edge: 0.012, turn: [0.018, 0, 0] });
    block(kit, 'body', [0.006, 0.17, 1.44], [s * 0.957, 0.98, 1.65], CREAM);
    block(kit, 'iron', [0.008, 0.014, 1.48], [s * 0.96, 0.885, 1.65], CHROME);
    block(kit, 'canvas', [0.02, 0.5, 1.4], [s * 0.76, 0.86, 1.65], DARK); // inside of the wing
    kit.turned('headlight', [[0, 0.03], [0.05, 0.026], [0.088, 0.008], [0.092, 0]], [s * 0.72, 0.92, 2.425], { turn: [Math.PI / 2, 0, 0], sides: 24, spread: 0 });
    kit.shape('iron', new THREE.TorusGeometry(0.1, 0.014, 8, 28), [s * 0.72, 0.92, 2.43], { tint: CHROME });
    block(kit, 'body', [0.31, 0.3, 0.03], [s * 0.77, 0.93, 2.4], CREAM, { edge: 0.01 });
  });
  for (let i = 0; i < 6; i++) block(kit, 'iron', [1.18, 0.016, 0.03], [0, 0.81 + i * 0.048, 2.415], i % 5 ? STEEL : CHROME);
  for (let i = -3; i <= 3; i++) block(kit, 'iron', [0.012, 0.25, 0.012], [i * 0.17, 0.93, 2.405], STEEL);
  block(kit, 'body', [1.86, 0.06, 0.05], [0, 1.095, 2.4], CREAM, { edge: 0.012 });
  block(kit, 'body', [1.86, 0.2, 0.04], [0, 0.67, 2.39], SAGE, { edge: 0.012 });
  block(kit, 'iron', [1.94, 0.15, 0.09], [0, 0.54, 2.47], [0.33, 0.33, 0.33], { edge: 0.025 });

  // Under the hood.
  block(kit, 'iron', [1.1, 0.42, 0.06], [0, 0.88, 2.24], DARK); // radiator
  block(kit, 'iron', [0.46, 0.34, 0.72], [0, 0.74, 1.5], [0.075, 0.06, 0.05], { edge: 0.03 });
  both((s) => block(kit, 'iron', [0.15, 0.09, 0.62], [s * 0.2, 0.94, 1.5], [0.2, 0.09, 0.035], { turn: [0, 0, s * -0.35], edge: 0.025 }));
  kit.turned('iron', [[0, 0.09], [0.03, 0.088], [0.05, 0.075], [0.19, 0.07], [0.2, 0.055], [0.2, 0.012], [0.185, 0]], [0, 0.985, 1.52], { tint: [0.1, 0.1, 0.11], sides: 28 });
  kit.turned('iron', [[0, 0.03], [0.16, 0.025], [0.165, 0]], [0, 0.84, 2.0], { turn: [Math.PI / 2, 0, 0], tint: STEEL, sides: 20 }); // fan
  const hose = (points, radius) => kit.shape('canvas', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 18, radius, 8), [0, 0, 0], { tint: DARK });
  hose([[0.3, 1.0, 2.2], [0.32, 1.04, 2.0], [0.2, 0.99, 1.86]], 0.026);
  hose([[-0.36, 0.72, 2.2], [-0.32, 0.68, 2.0], [-0.2, 0.7, 1.86]], 0.026);
  // The tray for the battery, and its two cables.
  block(kit, 'iron', [0.31, 0.015, 0.22], [-0.52, 0.772, 1.92], [0.12, 0.055, 0.03]);
  both((s) => block(kit, 'iron', [0.31, 0.03, 0.01], [-0.52, 0.785, 1.92 + s * 0.108], [0.12, 0.055, 0.03]));
  hose([[-0.7, 0.98, 1.3], [-0.68, 1.0, 1.6], [-0.66, 0.82, 1.78], [-0.6, 0.8, 1.78]], 0.009);
  kit.shape('canvas', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.24, 0.9, 1.6], [-0.3, 0.98, 1.7], [-0.33, 0.84, 1.78], [-0.42, 0.8, 1.78]].map((p) => new THREE.Vector3(...p))), 18, 0.009, 8), [0, 0, 0], { tint: [0.2, 0.02, 0.015] });
  for (const x of [-0.6, -0.42]) block(kit, 'iron', [0.035, 0.02, 0.03], [x, 0.802, 1.78], [0.3, 0.28, 0.24]);
}

function filler(kit) {
  kit.turned('iron', [[0.034, 0.02], [0.04, 0.018], [0.042, -0.03]], [0.95, 0.98, -0.8], { turn: [0, 0, -Math.PI / 2], tint: DARK, sides: 18 });
}

function cap(kit) {
  kit.turned('iron', [[0, 0.03], [0.036, 0.028], [0.041, 0.018], [0.041, 0]], [0, 0, 0], { turn: [0, 0, -Math.PI / 2], tint: CHROME, sides: 18 });
}

// Its zero is at the hinges.
function hood(kit) {
  const long = 1.4;
  kit.cushion('hood', [1.6, 0.035, long], [0, 0.0, long / 2], { round: 14, full: 0.02, dents: 0.002, step: 0.1, tint: SAGE, spread: 0 });
  both((s) => block(kit, 'hood', [0.05, 0.022, long - 0.12], [s * 0.34, 0.02, long / 2], SAGE, { edge: 0.01 }));
  both((s) => block(kit, 'hood', [0.04, 0.03, long - 0.1], [s * 0.74, -0.022, long / 2], SAGE));
  block(kit, 'hood', [1.5, 0.03, 0.04], [0, -0.022, long - 0.05], SAGE);
  block(kit, 'hood', [1.2, 0.02, 0.05], [0, -0.022, long / 2], SAGE, { turn: [0, 0.5, 0] });
  block(kit, 'hood', [1.2, 0.02, 0.05], [0, -0.022, long / 2], SAGE, { turn: [0, -0.5, 0] });
}

// side 1 is the driver's. Its zero is on the ground under the hinges.
function door(kit, side) {
  const s = side;
  kit.within({ at: [-s * DOOR.x, 0, -DOOR.z] }, () => {
    plate(kit, 'body', s * 0.93, 0.05, (p) => {
      p.moveTo(0.895, 0.53);
      p.lineTo(0.895, BELT);
      p.lineTo(-0.32, BELT);
      p.lineTo(-0.32, 0.53);
    }, { tint: SAGE });
    block(kit, 'body', [0.006, 0.17, 1.19], [s * 0.957, 0.98, 0.287], CREAM);
    block(kit, 'iron', [0.008, 0.014, 1.2], [s * 0.96, 0.885, 0.287], CHROME);
    block(kit, 'iron', [0.03, 0.022, 0.13], [s * 0.973, 1.05, -0.22], CHROME, { edge: 0.008 });
    // Inside: a panel, an armrest, the crank for the window.
    block(kit, 'canvas', [0.03, 0.5, 1.1], [s * 0.888, 0.83, 0.28], VINYL, { edge: 0.01 });
    block(kit, 'canvas', [0.06, 0.05, 0.34], [s * 0.85, 0.97, 0.05], DARK, { edge: 0.018 });
    pipe(kit, [s * 0.865, 0.9, 0.45], [s * 0.855, 0.99, 0.5], 0.008, CHROME, 'iron', 8);
    // The window leans in.
    kit.within({ at: [s * 0.925, BELT, 0], turn: [0, 0, s * TILT] }, () => {
      const outline = (p, inset) => {
        const [i, k] = [inset, inset * 0.8];
        p.moveTo(0.895 - i * 1.7, k);
        p.lineTo(0.42 + i * -0.45, 0.6 - i);
        p.lineTo(-0.29 + i, 0.6 - i);
        p.lineTo(-0.32 + i, k);
        p.closePath();
      };
      plate(kit, 'body', 0, 0.035, (p) => {
        outline(p, 0);
        const hole = new THREE.Path();
        outline(hole, 0.04);
        p.holes.push(hole);
      }, { tint: SAGE });
      plate(kit, 'glass', 0, 0.006, (p) => outline(p, 0.035), { tint: 1 });
    });
  });
}

function mirrors(kit, s) { // on the driver's door, outside
  kit.within({ at: [-s * DOOR.x, 0, -DOOR.z] }, () => {
    pipe(kit, [s * 0.95, 1.1, 0.72], [s * 1.08, 1.26, 0.74], 0.008, CHROME, 'iron', 8);
    block(kit, 'iron', [0.13, 0.2, 0.03], [s * 1.1, 1.33, 0.75], CHROME, { edge: 0.012 });
  });
}

function wheel(kit) { // it rolls about x
  const turn = [0, 0, -Math.PI / 2];
  const r = WHEEL.radius;
  kit.turned('canvas', [[0.2, -0.1], [r - 0.045, -0.112], [r - 0.008, -0.085], [r, -0.05], [r, 0.05], [r - 0.008, 0.085], [r - 0.045, 0.112], [0.2, 0.1]], [0, 0, 0], { turn, tint: RUBBER, sides: 32 });
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2;
    block(kit, 'canvas', [0.19, 0.016, 0.034], [0, Math.cos(a) * (r + 0.002), Math.sin(a) * (r + 0.002)], RUBBER, { turn: [a, 0.3 * (i % 2 ? 1 : -1), 0], edge: 0.003 });
  }
  both((s) => {
    kit.turned('iron', [[0.205, s * 0.1], [0.19, s * 0.06], [0.1, s * 0.05], [0.075, s * 0.085], [0.04, s * 0.1], [0, s * 0.102]], [0, 0, 0], { turn, tint: [0.36, 0.34, 0.3], sides: 28 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      block(kit, 'iron', [0.02, 0.022, 0.022], [s * 0.066, Math.cos(a) * 0.12, Math.sin(a) * 0.12], STEEL);
    }
  });
}

function steering(kit) { // it turns about y; Truck.js tilts it
  kit.shape('canvas', new THREE.TorusGeometry(0.195, 0.0125, 10, 40).rotateX(Math.PI / 2), [0, 0, 0], { tint: DARK });
  kit.turned('canvas', [[0, 0.012], [0.045, 0.008], [0.05, -0.02], [0.03, -0.04]], [0, 0, 0], { tint: DARK, sides: 18 });
  for (const a of [0, 2.1, -2.1]) block(kit, 'iron', [0.024, 0.008, 0.16], [Math.sin(a + Math.PI) * 0.11, -0.004, Math.cos(a + Math.PI) * 0.11], STEEL, { turn: a });
}

// ------------------------------------------------------------------ the whole thing

const LIFT = new THREE.Vector3();
const TURN = new THREE.Quaternion();
const AXIS = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

export class Truck {
  #roll = 0; // how far the wheels have turned
  #steer = 0;

  constructor({ scene, terrain, colliders, atmosphere, config }, shared) {
    const plan = config.truck;
    this.plan = plan;
    this.terrain = terrain;
    this.colliders = colliders;
    this.atmosphere = atmosphere;
    this.half = HALF;
    this.road = config.road; // where it can go
    const materials = (this.materials = makeMaterials(atmosphere, shared));
    const random = createRandom(config.seed + 91);
    const make = (parent, at, ...builds) => {
      const kit = new Carpentry(random, TILES);
      for (const build of builds) build(kit);
      const object = kit.build(materials);
      object.position.set(...at);
      parent.add(object);
      return object;
    };
    this.group = new THREE.Group();
    this.group.name = 'truck';
    this.group.rotation.order = 'YXZ';
    make(this.group, [0, 0, 0], frameAndAxles, bed, cab, nose, filler);
    this.hood = make(this.group, [0, HOOD.y, HOOD.z], hood);
    this.doors = [1, -1].map((side) => ({ side, open: 0, object: make(this.group, [side * DOOR.x, 0, DOOR.z], (k) => door(k, side), (k) => mirrors(k, side)) }));
    this.cap = make(this.group, [0.975, 0.98, -0.8], cap);
    const column = new THREE.Group();
    column.position.set(0.38, 0.99, 0.5);
    column.rotation.x = -1.18; // leaning towards the driver
    this.group.add(column);
    this.steering = make(column, [0, 0, 0], steering);
    this.battery = make(this.group, [-0.52, 0.782, 1.92], truckBattery);
    this.can = make(this.group, [0, 0, 0], fuelCan);
    this.wheels = new Pieces(this.group, { materials, tiles: TILES, most: 4, seed: config.seed + 92, build: wheel });
    this.group.traverse((part) => part.isMesh && part.material === materials.glass && (part.renderOrder = 1));
    scene.add(this.group);
    this.reset();
  }

  // Back on its spot, as it was left: no battery, no fuel, everything shut and dark.
  reset() {
    const { x, z, turn } = this.plan;
    this.frame = createFrame({ x, z, turn });
    this.place({ x, z, heading: degrees(turn) });
    this.riding = false;
    this.solidify(true);
    this.floor = this.terrain.groundAt(x, z);
    this.battery.visible = this.can.visible = false;
    this.cap.visible = true;
    this.openHood(0);
    for (const one of this.doors) this.openDoor(one.side, 0);
    this.light({ head: 0, tail: 0, dash: 0 });
  }

  // On its own ground it is as solid as a wall. The windows let looks through, so
  // whoever sits inside can be seen, and grabbed.
  solidify(solid) {
    if (solid === Boolean(this.solid)) return;
    const { x, z } = this.plan;
    if (solid) this.solid = this.colliders.addBox({ x, z, halfX: HALF.x, halfZ: HALF.z, angle: this.frame.angle, base: this.terrain.groundAt(x, z) - 0.3, top: BELT + 0.33 });
    else {
      this.colliders.remove(this.solid);
      this.solid = null;
    }
  }

  // Stands it on the ground with its nose this way. lift, pitch and roll come on
  // top, for the bumps in the road. steer: how far the front wheels are turned.
  place({ x, z, heading, lift = 0, pitch = 0, roll = 0, steer = 0, travelled = 0 }) {
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const ground = (lx, lz) => this.terrain.groundAt(x + lx * cos + lz * sin, z - lx * sin + lz * cos);
    const [fl, fr, bl, br] = [[1, WHEEL.front], [-1, WHEEL.front], [1, WHEEL.rear], [-1, WHEEL.rear]].map(([s, lz]) => ground(s * WHEEL.side, lz));
    const base = WHEEL.front - WHEEL.rear;
    const rise = (fl + fr - bl - br) / 2 / base;
    this.group.position.set(x, (fl + fr + bl + br) / 4 + lift, z);
    this.group.rotation.set(-Math.atan(rise) - pitch, heading, Math.atan((fl + bl - fr - br) / 2 / (WHEEL.side * 2)) + roll);
    this.group.updateMatrixWorld();
    this.heading = heading;
    this.#roll = travelled / WHEEL.radius;
    this.#steer = steer;
    [[1, WHEEL.front], [-1, WHEEL.front], [1, WHEEL.rear], [-1, WHEEL.rear]].forEach(([s, lz], i) => {
      TURN.setFromAxisAngle(UP, i < 2 ? this.#steer : 0).multiply(new THREE.Quaternion().setFromAxisAngle(AXIS, this.#roll + i));
      this.wheels.place(i, LIFT.set(s * WHEEL.side, WHEEL.radius - lift * 0.8, lz), TURN);
    });
    this.steering.rotation.y = steer * 6;
  }

  // While it drives it must not leave its shadow behind on the road.
  set riding(riding) {
    this.group.traverse((part) => part.layers.set(riding ? MOVING : 0));
  }

  toWorld([x, y, z]) {
    return this.group.localToWorld(new THREE.Vector3(x, y, z));
  }

  // 0 shut, 1 all the way up.
  openHood(amount, angle = 52) {
    this.hood.rotation.x = -degrees(angle) * amount;
    this.hoodOpen = amount;
  }

  openDoor(side, amount, angle = 62) {
    const one = this.doors.find((d) => d.side === side);
    one.open = amount;
    one.object.rotation.y = -side * degrees(angle) * amount;
  }

  // The lamps you can see. What they light up is a matter of Escape.js.
  light({ head = this.lit.head, tail = this.lit.tail, dash = this.lit.dash }) {
    this.lit = { head, tail, dash };
    const { headlight, taillight, gauges } = this.materials;
    headlight.emissive.setRGB(1, 0.86, 0.62);
    headlight.emissiveIntensity = head * 5;
    taillight.emissive.setRGB(1, 0.05, 0.02);
    taillight.emissiveIntensity = tail * 0.9;
    gauges.emissive.setRGB(0.55, 0.85, 0.5);
    gauges.emissiveMap = gauges.map;
    gauges.emissiveIntensity = dash * 0.12;
  }
}
