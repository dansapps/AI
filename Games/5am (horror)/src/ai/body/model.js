// model.js
// @version 0.11.0
// Reads public/models/mimic.bin, which art/mimic/scripts/export.py writes from
// Blender: a line of JSON that says what is where, then plain arrays, all of it
// inside one gzip.

import * as THREE from 'three';

const ARRAYS = { int8: Int8Array, uint8: Uint8Array, int16: Int16Array, uint16: Uint16Array, uint32: Uint32Array };

async function unzip(buffer) {
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

// An array is stored one component after the other, each number as the difference
// from the one before, first all low bytes, then all high ones. That packs smaller.
function read(bytes, { at, count, width, type }) {
  const out = new ARRAYS[type](count);
  const size = out.BYTES_PER_ELEMENT;
  const length = count / width;
  for (let c = 0; c < width; c++) {
    let value = 0;
    for (let i = 0; i < length; i++) {
      let step = 0;
      for (let b = 0; b < size; b++) step |= bytes[at + b * count + c * length + i] << (8 * b);
      value = (value + step) | 0;
      out[i * width + c] = value; // wraps round to the size of the number
    }
  }
  return out;
}

export async function readModel(packed) {
  const zipped = new DataView(packed).getUint16(0) === 0x1f8b;
  const buffer = zipped ? await unzip(packed) : packed;
  const view = new DataView(buffer);
  if (view.getUint32(0) !== 0x4d494d43) throw new Error('mimic.bin is not a mimic model');
  const size = view.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, size)));
  const bytes = new Uint8Array(buffer, 8 + size);

  // Lengths are stored as whole numbers of a small step; turn them back into metres.
  const metres = (entry, scale) => {
    const whole = read(bytes, entry);
    const out = new Float32Array((whole.length / 4) * 3);
    for (let i = 0, o = 0; i < whole.length; i += 4) for (let k = 0; k < 3; k++) out[o++] = (whole[i + k] / 32767) * scale;
    return new THREE.BufferAttribute(out, 3);
  };

  const geometry = (mesh) => {
    const g = new THREE.BufferGeometry();
    g.setIndex(new THREE.BufferAttribute(read(bytes, mesh.index), 1));
    for (const name of ['position', 'aGrain', 'aFold', 'aMelt', 'aBlink']) if (mesh[name]) g.setAttribute(name, metres(mesh[name], mesh.scale));
    for (const name of ['normal', 'tangent', 'skinWeight', 'aGrainNormal', 'aKind', 'aMeltNormal', 'aMeltTangent']) if (mesh[name]) g.setAttribute(name, new THREE.BufferAttribute(read(bytes, mesh[name]), 4, true)); // 0 to 1, or -1 to 1
    g.setAttribute('uv', new THREE.BufferAttribute(read(bytes, mesh.uv), 2, true));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(read(bytes, mesh.skinIndex), 4));
    return g;
  };
  return { ...header, hiker: geometry(header.meshes.hiker), true: geometry(header.meshes.true) };
}
