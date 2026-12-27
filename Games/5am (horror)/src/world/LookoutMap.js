// LookoutMap.js
// @version 0.12.0
// The round map on the lookout's fire finder, drawn from the real trail, road
// and hills. In red pencil: the bearings the watcher took on whatever was calling,
// each a day later and closer to the tower than the last.

import * as THREE from 'three';
import { createChart } from './Chart.js';

const PIXELS = 1024;
const REACH = 58; // metres from the middle of the map to its edge

export function buildLookoutMap({ terrain, atmosphere, config }, radius) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PIXELS;
  const pen = canvas.getContext('2d');
  const paper = '#b9b08f';
  pen.fillStyle = paper;
  pen.fillRect(0, 0, PIXELS, PIXELS);
  const { at, line, heights, ways, house } = createChart(pen, { terrain, scale: PIXELS / 2 / REACH, middle: [PIXELS / 2, PIXELS / 2], paper });
  heights({ x0: -REACH, x1: REACH, z0: -REACH, z1: REACH }, 'rgb(120 82 48 / .55)');
  ways();
  const { cabin, places, road } = config;
  house(cabin, 'CABIN 4', -16);
  house(road.gate, 'GATE', 34);
  for (const { x, z, map } of Object.values(places)) if (map) house({ x, z }, map, 34);
  pen.font = '600 40px "National Park", "Trebuchet MS", sans-serif';
  pen.fillText('N', PIXELS / 2, 46);

  const { lookout } = places;
  pen.strokeStyle = pen.fillStyle = 'rgb(150 24 18 / .85)';
  pen.lineWidth = 3;
  pen.font = '46px "Reenie Beanie", "Segoe Print", cursive';
  for (const { x, z, day } of lookout.sightings) {
    line([lookout, { x, z }]);
    const [px, py] = at({ x, z });
    pen.beginPath();
    pen.arc(px, py, 9, 0, Math.PI * 2);
    pen.stroke();
    pen.fillText(day, px + 34, py - 10);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const material = atmosphere.apply(new THREE.MeshStandardMaterial({ name: 'paper', map: texture, roughness: 0.9 }));
  const map = new THREE.Mesh(new THREE.CircleGeometry(radius, 48).rotateX(-Math.PI / 2), material);
  map.name = 'map';
  map.receiveShadow = true;
  return map;
}
