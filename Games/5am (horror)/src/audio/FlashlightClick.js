// FlashlightClick.js
// @version 0.3.0
// The click of the flashlight's switch. A battery that dies makes no sound.

export class FlashlightClick {
  constructor(bus, audio) {
    bus.on('flashlight:switched', ({ on, reason }) => {
      if (reason !== 'died') audio.play(on ? 'flashlight-on' : 'flashlight-off', { pan: 0.25 });
    });
  }
}
