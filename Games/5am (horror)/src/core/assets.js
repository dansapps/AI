// assets.js
// @version 0.1.0
// Finds and loads the files in public/textures and public/audio.
//
// In development they load over the network. In a build they are packed into the
// HTML file, so the whole game is one file. vite.config.js makes the list.

import * as THREE from 'three';
import files from 'virtual:game-files';

export const hasFile = (path) => path in files;

export const listFiles = (folder) => Object.keys(files).filter((path) => path.startsWith(`${folder}/`)).sort();

function urlOf(path) {
  if (!hasFile(path)) throw new Error(`Missing file: public/${path}`);
  return files[path];
}

export async function loadTexture(name, { srgb = true, repeat = true, anisotropy = 8 } = {}) {
  const texture = await new THREE.TextureLoader().loadAsync(urlOf(`textures/${name}.webp`));
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = anisotropy;
  return texture;
}

// Decoded by hand, because some pages may not fetch a data: address.
export async function loadBytes(path) {
  const url = urlOf(path);
  if (!url.startsWith('data:')) return (await fetch(url)).arrayBuffer();
  const text = atob(url.slice(url.indexOf(',') + 1));
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes.buffer;
}
