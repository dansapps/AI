// tricksPage.js
// @version 0.6.0
// The test page for the forest's tricks and voices: the whole game, but you start
// outside the cabin with the test panel open, next to a lantern to flicker.
// Only vite.tricks.config.js uses this. It is not part of the game.

import * as THREE from 'three';
import '../main.js';

const START = { x: 3.2, z: 24.2, yaw: 118 };
const LANTERN = { x: 0.6, z: 25.2 };

document.querySelector('h1').textContent = 'Forest test 1';
document.querySelector('.lead').textContent = 'You start outside the cabin with the test panel open. N plays the next trick, V plays the next voice. Headphones help.';
for (const [name, key] of [['Next trick', 'N'], ['Next voice', 'V']]) {
  document.getElementById('keys').insertAdjacentHTML('beforeend', `<div><dt>${name}</dt><dd><kbd>${key}</kbd></dd></div>`);
}

function hangLantern({ world, bus }) {
  const { x, z } = LANTERN;
  const y = world.terrain.heightAt(x, z);
  const part = (geometry, options, height) => {
    const mesh = new THREE.Mesh(geometry, world.atmosphere.apply(new THREE.MeshStandardMaterial({ name: 'lantern', ...options })));
    mesh.position.set(x, y + height, z);
    world.scene.add(mesh);
    return mesh;
  };
  part(new THREE.CylinderGeometry(0.045, 0.06, 1.7, 8), { color: '#4a3b2c', roughness: 0.95 }, 0.85).castShadow = true;
  part(new THREE.CylinderGeometry(0.085, 0.1, 0.05, 12), { color: '#15171a', roughness: 0.6 }, 1.72);
  part(new THREE.ConeGeometry(0.12, 0.09, 12), { color: '#15171a', roughness: 0.6 }, 2.0);
  const glass = part(new THREE.CylinderGeometry(0.06, 0.075, 0.21, 12), { color: '#2b1c0c', emissive: '#ff9a45', emissiveIntensity: 1.6 }, 1.85);
  const light = new THREE.PointLight('#ffa155', 14, 15, 1.8);
  light.position.set(x, y + 1.9, z);
  world.scene.add(light);
  world.colliders.addPost(x, z, 0.08, y + 2);
  const lit = { light: light.intensity, glass: glass.material.emissiveIntensity };
  bus.on('lamps:power', ({ level }) => {
    light.intensity = lit.light * level;
    glass.material.emissiveIntensity = lit.glass * level;
  });
}

const wait = setInterval(async () => {
  const { horror } = window;
  if (!horror) return;
  clearInterval(wait);
  hangLantern(horror);
  await horror.renderer.warmUp(); // a new light changes every material; do it behind the menu
  const { player, world, panel } = horror;
  Object.assign(player.body.position, { x: START.x, z: START.z });
  player.yaw = (START.yaw * Math.PI) / 180;
  player.groundY = world.terrain.heightAt(START.x, START.z);
  // Opened on the first start, so that it does not cover the menu.
  const stop = horror.bus.on('game:state', ({ state }) => {
    if (state !== 'playing') return;
    panel.root.hidden = false;
    stop();
  });
  horror.testPage = true;
}, 50);
