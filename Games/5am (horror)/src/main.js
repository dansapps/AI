// main.js
// @version 0.11.0
// Starts the game: creates each system, connects them to the event bus and runs
// the loop. To remove a system, delete its line here.

import { Mimic } from './ai/Mimic.js';
import { gatherWords } from './ai/Talks.js';
import { MimicBody } from './ai/body/MimicBody.js';
import { AudioManager } from './audio/AudioManager.js';
import { Breathing } from './audio/Breathing.js';
import { DoorSounds } from './audio/DoorSounds.js';
import { EveningSounds } from './audio/EveningSounds.js';
import { FlashlightClick } from './audio/FlashlightClick.js';
import { Footsteps } from './audio/Footsteps.js';
import { ItemSounds } from './audio/ItemSounds.js';
import { ReachSounds } from './audio/ReachSounds.js';
import { TruckSounds } from './audio/TruckSounds.js';
import audioConfig from './config/audio.json';
import firewoodConfig from './config/firewood.json';
import flashlightConfig from './config/flashlight.json';
import interactionConfig from './config/interaction.json';
import itemsConfig from './config/items.json';
import mimicBodyConfig from './config/mimic-body.json';
import mimicConfig from './config/mimic.json';
import playerConfig from './config/player.json';
import storyConfig from './config/story.json';
import talk from './config/talk.json';
import thoughts from './config/thoughts.json';
import tensionConfig from './config/tension.json';
import truckConfig from './config/truck.json';
import voices from './config/voices.json';
import worldConfig from './config/world.json';
import { DevPanel } from './core/DevPanel.js';
import { EventBus } from './core/EventBus.js';
import { Game } from './core/Game.js';
import { Input } from './core/Input.js';
import { Renderer } from './core/Renderer.js';
import { Screen } from './core/Screen.js';
import './core/screen.css';
import { startForest } from './events/startForest.js';
import { Chopping } from './interaction/Chopping.js';
import { Doors } from './interaction/Doors.js';
import { Drawers } from './interaction/Drawers.js';
import { Firewood } from './interaction/Firewood.js';
import { Hiding } from './interaction/Hiding.js';
import { Interactor } from './interaction/Interactor.js';
import { Inventory } from './interaction/Inventory.js';
import { Items } from './interaction/Items.js';
import { Notes } from './interaction/Notes.js';
import { Prompt } from './interaction/Prompt.js';
import { AxeArms } from './player/AxeArms.js';
import { BreathFog } from './player/BreathFog.js';
import { Caught } from './player/Caught.js';
import { Flashlight } from './player/Flashlight.js';
import { LeftHand } from './player/LeftHand.js';
import { PlayerController } from './player/PlayerController.js';
import { Captions } from './story/Captions.js';
import { Goal } from './story/Goal.js';
import { startEscape } from './story/startEscape.js';
import { Story } from './story/Story.js';
import { TalkBar } from './story/TalkBar.js';
import { Thoughts } from './story/Thoughts.js';
import { Heartbeat } from './tension/Heartbeat.js';
import { Tension } from './tension/Tension.js';
import { FogBeam } from './world/FogBeam.js';
import { World } from './world/World.js';

const canvas = document.getElementById('view');
const bus = new EventBus();
const input = new Input(canvas, bus, playerConfig.keys);

const game = new Game(bus, input);
const menu = new Screen(bus, input, game);

function createRenderer() {
  try {
    return new Renderer(canvas, bus);
  } catch (error) {
    console.error(error);
    menu.fail('This game needs WebGL 2. Try a current version of Chrome, Edge or Firefox with hardware acceleration turned on.');
    return null;
  }
}

async function start() {
  const renderer = createRenderer();
  if (!renderer) return;
  // It changes while the player sleeps, so nobody sees it.
  bus.on('story:time', ({ night }) => (renderer.exposure = (night < 1 ? worldConfig.evening : worldConfig.night).exposure));
  renderer.eyes = worldConfig.night.eyes;
  game.renderer = renderer;

  const world = game.add(new World(bus, renderer.scene, worldConfig, itemsConfig, truckConfig.road));
  // These come before the player, so a door has moved before the body meets it.
  const interactor = game.add(new Interactor(bus, input, interactionConfig.use));
  const doors = game.add(new Doors(bus, interactionConfig, playerConfig.body));
  const drawers = game.add(new Drawers(bus));
  const items = game.add(new Items(bus, itemsConfig));
  const inventory = game.add(new Inventory(bus, input, itemsConfig));
  const notes = game.add(new Notes(bus));
  const hiding = game.add(new Hiding(bus, interactionConfig.hiding));
  const leftHand = new LeftHand(bus, renderer.scene, renderer.camera, world.atmosphere);
  const firewood = game.add(new Firewood(bus, firewoodConfig));
  const chopping = game.add(new Chopping(bus, firewoodConfig, leftHand.wool));
  const escape = startEscape({ bus, game, input, config: truckConfig, bounds: worldConfig.bounds, captions: storyConfig.captions });
  const player = game.add(new PlayerController(bus, input, renderer.camera, playerConfig));
  const flashlight = game.add(new Flashlight(bus, renderer.scene, renderer.camera, flashlightConfig));
  renderer.glow = new FogBeam(flashlight.light, flashlight.beam, world.atmosphere, flashlightConfig.beam);
  game.add(leftHand);
  game.add(new BreathFog(bus, renderer.scene, playerConfig.breath.fog));
  game.add(new Prompt(bus, interactionConfig.hints, playerConfig.keys.press));
  // Asleep until something sends "mimic:wake".
  const words = gatherWords(voices, talk);
  const mimic = game.add(new Mimic(bus, mimicConfig, words));
  const mimicBody = game.add(new MimicBody(bus, renderer.scene, world.atmosphere, mimicBodyConfig, words.lines));
  const tension = game.add(new Tension(bus, tensionConfig));
  new Caught(bus, mimicConfig.caught);
  const audio = new AudioManager(bus, audioConfig);
  new Footsteps(bus, audio, audioConfig.footsteps);
  new Breathing(bus, audio, audioConfig.breathing);
  new FlashlightClick(bus, audio);
  new DoorSounds(bus, audio);
  new ItemSounds(bus, audio);
  new EveningSounds(bus, audio);
  new TruckSounds(bus, audio, audioConfig.truck);
  new Heartbeat(bus, audio, tensionConfig);
  game.add(new ReachSounds(bus, audio, audioConfig.mimicReach));
  const panel = game.add(new DevPanel(bus, renderer, __VERSION__));

  panel.row('Speed', () => `${player.state.speed.toFixed(1)} m/s`);
  panel.row('Movement', () => (player.state.gait === 'still' ? `still, ${player.state.stance === 'crouch' ? 'crouched' : 'standing'}` : player.state.gait));
  panel.row('Stamina', () => `${Math.round(player.state.stamina * 100)}%${player.state.exhausted ? ', exhausted' : ''}`);
  panel.row('Breathing', () => `${Math.round(player.breath.rate)} a minute`);
  panel.row('Battery', () => `${Math.round(flashlight.battery.level * 100)}%, ${Math.round(flashlight.battery.secondsLeft)} s of light left`);
  panel.row('Ground', () => (player.state.brush > 0.2 ? 'branches' : player.state.surface));
  panel.row('Steps heard from', () => `${player.state.noise.toFixed(0)} m`);
  let heard = 'nothing yet';
  bus.on('noise:made', ({ noise, source }) => (heard = `${source}, ${noise.toFixed(0)} m`));
  panel.row('Last noise heard from', () => heard);
  panel.row('Carrying', () => Object.entries(inventory.items).filter(([, count]) => count).map(([kind, count]) => `${count} ${kind}`).join(', ') || 'nothing');
  panel.row('Hiding', () => hiding.spot?.id ?? 'no');
  world.forest = startForest({ bus, game, audio, world, panel, camera: renderer.camera, sounds: audioConfig });

  const story = game.add(new Story(bus, storyConfig, { audio, world, player, flashlight, doors, drawers, items, inventory, notes, hiding, firewood, chopping, forest: world.forest, escape, talks: mimic.talks, mouth: () => mimicBody.mouth }));
  game.add(story.knock);
  game.add(story.guide);
  game.add(new Thoughts(bus, audio, thoughts));
  new Goal(bus);
  game.add(new Captions(bus));
  game.add(new TalkBar(bus, storyConfig.talk, playerConfig.keys.press));
  panel.row('Story', () => `${story.chapter}, ${Math.floor(story.hours)}:${String(Math.floor((story.hours % 1) * 60)).padStart(2, '0')}`);
  panel.row('Mimic', () => (mimic.active ? `${mimic.machine.name}, ${mimic.disguise.form === 'true' ? 'the monster' : `a man, ${Math.round(mimic.melt * 100)}% melted`}, ${mimic.distance.toFixed(0)} m away` : 'asleep'));
  panel.row('Its stage', () => `${mimic.boldness + 1} of ${mimicConfig.stages.length}${mimic.safe ? ', but the fire keeps it out' : ''}`);
  panel.row('To do', () => story.guide.step ?? 'nothing');
  panel.row('Fear', () => `${Math.round(tension.level * 100)}%`);
  panel.row('Fire', () => `${Math.round(firewood.fire.heat * 100)}%, ${firewood.fire.logs.length} logs on it, ${firewood.stacked} in the box`);

  // Testing help, only while the panel is open: a bolder mimic, and the next battery level.
  bus.on('input:action', ({ action }) => {
    if (action !== 'testMimic' || !panel.open || story.chapter !== 'night') return;
    const boldness = mimic.active ? (mimic.boldness + 1) % mimicConfig.stages.length : 0;
    bus.emit(boldness ? 'mimic:boldness' : 'mimic:wake', { boldness });
  });
  let tested = 0;
  bus.on('input:action', ({ action }) => {
    if (action !== 'testBattery' || !panel.open) return;
    tested = (tested + 1) % flashlightConfig.testLevels.length;
    flashlight.setBattery(flashlightConfig.testLevels[tested]);
  });

  await Promise.all([world.build(), audio.load(), mimicBody.load()]);
  story.begin('evening');
  if (__MIMIC_TEST__) {
    story.leads = false;
    story.begin('night', { standing: true });
    const { Testbed } = await import('./ai/Testbed.js');
    game.add(new Testbed(bus, { game, world, player, hiding, mimic, tension, panel, lines: words.lines }));
  }
  await renderer.warmUp();
  menu.ready();
  game.start();

  // For tests and for poking at the game from the browser console.
  window.horror = { version: __VERSION__, bus, game, input, player, flashlight, interactor, doors, drawers, items, inventory, notes, hiding, firewood, chopping, story, renderer, world, audio, panel, mimic, mimicBody, tension, escape };
}

start().catch((error) => {
  console.error(error);
  menu.fail('The game could not start. The browser console (F12) has the details.');
});
