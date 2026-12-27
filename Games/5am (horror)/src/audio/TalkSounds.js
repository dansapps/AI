// TalkSounds.js
// @version 0.9.0
// What a talk with the mimic sounds like, apart from its voice (MimicVoice.js):
// the player's own answers, its neck when the head turns too far round, and its
// knuckles on the window.

export class TalkSounds {
  // config: "talk" in audio.json
  constructor(bus, audio, outdoors, { you, gestures }) {
    // From nowhere in particular, as your own voice is.
    bus.on('talk:said', ({ by, line }) => by === 'player' && audio.play(`voice-${line}`, { bus: 'voices', ...you }));
    bus.on('talk:gesture', ({ act, position }) => {
      for (const [sound, gain, pitch, delay, carry] of gestures[act] ?? []) outdoors.play(sound, position, { gain, pitch, delay, carry, echo: 0.3 });
    });
  }
}
