// startForest.js
// @version 0.11.0
// Creates everything that makes the forest feel alive: wind, insects, silence,
// tricks, and what the mimic sounds like. One call in main.js starts it all.

import { gatherWords } from '../ai/Talks.js';
import { Ambience } from '../audio/Ambience.js';
import { Crickets } from '../audio/Crickets.js';
import { MimicSounds } from '../audio/MimicSounds.js';
import { MonsterSounds } from '../audio/MonsterSounds.js';
import { MimicVoice } from '../audio/MimicVoice.js';
import { Outdoors } from '../audio/Outdoors.js';
import { TalkSounds } from '../audio/TalkSounds.js';
import config from '../config/forest.json';
import talk from '../config/talk.json';
import voices from '../config/voices.json';
import { Hush } from './Hush.js';
import { ShiftingTrees } from './ShiftingTrees.js';
import { TrickDirector } from './TrickDirector.js';
import { distantNoise, followed, lamps, silence } from './tricks.js';
import { VoiceTest } from './VoiceTest.js';
import { Wind } from './Wind.js';

export function startForest({ bus, game, audio, world, panel, camera, sounds }) {
  const outdoors = new Outdoors(bus, audio, sounds.outdoors);
  const hush = game.add(new Hush(bus, config.hush));
  const wind = game.add(new Wind(bus, config.wind, world.atmosphere.uniforms.uWind));
  game.add(new Ambience(bus, audio, outdoors, sounds.ambience));
  const crickets = game.add(new Crickets(bus, outdoors, config.crickets, sounds.ambience.crickets));
  const voice = game.add(new MimicVoice(bus, audio, outdoors, gatherWords(voices, talk)));
  new MimicSounds(bus, outdoors, sounds.mimicBody);
  game.add(new MonsterSounds(bus, outdoors, sounds.monster));
  new TalkSounds(bus, audio, outdoors, sounds.talk);

  const kit = { bus, outdoors, terrain: world.terrain, config };
  // No knocking from the trees: whatever knocks out there at night is the monster (MonsterSounds.js).
  const noises = Object.fromEntries(Object.keys(config.noises).map((name) => [name, distantNoise(name, kit)]));
  const director = game.add(new TrickDirector(bus, config.director, [
    noises.branch,
    followed(kit),
    silence({ hush, config, branch: noises.branch }),
    noises.groan,
    lamps({ ...kit, centre: world.config.cabin, lit: () => world.lamps.light > 0 }),
    noises.owl,
    noises.howl,
  ]));
  // Moonlit shadows are only redrawn when something asks for it.
  const trees = game.add(new ShiftingTrees(bus, camera, config.shifting, () => (world.moon.shadow.needsUpdate = true)));
  bus.on('world:ready', () => trees.plant({ ...world, materials: world.forestMaterials }));
  bus.on('forest:shifted', ({ position }) => {
    if (Math.random() < config.shifting.heard) outdoors.play('groan', { ...position, y: position.y + 2 }, { bus: 'ambience', gain: 0.5, carry: 1.6 });
  });

  // Lines and keys of the test panel; the keys only work while it is open.
  const test = new VoiceTest(bus, voices);
  panel.row('Wind', () => `${Math.round(wind.strength * 100)}%`);
  panel.row('Silence', () => `${Math.round(hush.amount * 100)}%`);
  panel.row('Last trick (N: next)', () => director.last);
  panel.row('Trees moved', () => trees.moves);
  panel.row('Last voice (V: next)', () => test.last);
  bus.on('input:action', ({ action }) => {
    if (!panel.open) return;
    if (action === 'testTrick') {
      director.testNext();
      trees.testNext();
    }
    if (action === 'testVoice') test.next();
  });

  return { outdoors, hush, wind, crickets, voice, director, trees, test };
}
