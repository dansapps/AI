// Clock.js
// @version 0.7.0
// The hands of the clock on the mantelpiece. They show the hour of the story.

import * as THREE from 'three';
import { moving } from '../core/layers.js';

const FACE = { at: [-2.98, 1.595, 0.15], out: 0.051 }; // the middle of the dial, which faces into the room

export class Clock {
  #seconds = 0;

  hours = 5;
  running = true;

  constructor(bus, cabin) {
    this.bus = bus;
    this.group = new THREE.Group();
    this.group.position.set(FACE.at[0] + FACE.out, FACE.at[1], FACE.at[2]);
    this.group.rotation.y = Math.PI / 2;
    const hand = (long, wide, lift) => {
      const shape = new THREE.BoxGeometry(wide, long, 0.001).translate(0, long / 2 - 0.008, lift);
      shape.setAttribute('color', new THREE.BufferAttribute(new Float32Array(shape.attributes.position.count * 3).fill(0.012), 3));
      const mesh = new THREE.Mesh(shape, cabin.materials.paint);
      this.group.add(mesh);
      return mesh;
    };
    this.hour = hand(0.045, 0.006, 0);
    this.minute = hand(0.064, 0.004, 0.0015);
    moving(this.group);
    cabin.group.add(this.group);
    this.position = { ...cabin.frame.toWorld(FACE.at[0], FACE.at[2]), y: cabin.floor + FACE.at[1] };
    bus.on('story:time', ({ hours }) => (this.hours = hours));
  }

  update(dt) {
    this.#seconds += dt;
    if (this.#seconds >= 1) {
      this.#seconds %= 1;
      if (this.running) this.bus.emit('clock:tick', { position: this.position });
    }
    this.hour.rotation.z = -(this.hours / 12) * Math.PI * 2;
    this.minute.rotation.z = -(this.hours % 1) * Math.PI * 2;
  }
}
