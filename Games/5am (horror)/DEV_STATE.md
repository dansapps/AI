# Development state

Read this first when picking the project up. Updated after every milestone.

- Version: **0.12.0** (2026-12-26)
- Phase: **4 of 4 is playable from start to finish**, and 0.11.0 retold the night on buzz's wishes: a friendly man who comes apart, a wendigo, talks with choices, a scene at the truck, guidance. What is left is what real players say, see "Next steps".
- Approved plan (story, monster, folders): https://claude.ai/artifact/SDyWNTnh1oWCzgzay8Waj6
- Rule: no next phase until the current one runs cleanly without critical errors.

## Architecture

Three.js 0.188, plain JavaScript modules, built by Vite into one HTML file.

**Systems never call each other.** They announce events on the bus (`src/core/EventBus.js`), and other systems listen. The bus holds the full list of event names; an unknown name throws, so typos show at once. `src/main.js` creates the systems and connects them, and is the only file that knows them all.

**Numbers live in `src/config/*.json`**, not in code: speeds, stamina, the flashlight, noise distances, head-bob, sound levels, the forest and the night. Units are written at the top of each file.

**Each frame** `Game.js` calls `update(dt, game)` on every system in the order `main.js` added them (world, use keys, doors, drawers, items, inventory, notes, hiding, player, flashlight, left hand, breath fog, hints, test panel, then the forest: silence, wind, ambience, insects, voices, tricks, moving trees; the axe and the firewood come with the things you use; the mimic, its body and the fear come after the player, and the story and the words on the screen last). The use keys and the doors come before the player, so a door has moved before the body meets it. Nothing updates while the game is paused. Then `Renderer.js` draws the scene, measures how bright it is (eye adaptation), adds the light in the fog (`FogBeam.js`) and runs the lens pass (film curve, grain, vignette, edge blur, loss of colour in the dark).

**There is no HUD.** Whatever the player should feel goes through `screen:effect { source, vignette, blur, drain, sway, lids, black }`; strengths from several sources add up. The battery shows in the light itself.

| Event | Sent by | Used by |
| --- | --- | --- |
| `game:state` | Game | Screen, AudioManager |
| `story:begin` with `chapter` | Screen (both buttons, and after a win) | Story |
| `story:chapter`: evening, night, caught or escape, with `fresh` for a new game | Story | anything that differs between them; on `fresh` Talks and Thoughts forget what has been said |
| `story:think` with `name`, `after`, `again`, `now` | Story, Guide, TalkBar, Knock | Thoughts, which answers with `story:thought` when it is heard |
| `story:objective` with `text` | Guide | Goal |
| `story:escaped` | Escape, on a black screen | Screen, which goes back to the start |
| `story:time` with `night` 0 to 1 and `hours` | Story | World (sky, sun, moon), Renderer through main.js, Clock |
| `story:caption` | Radio | Captions |
| `input:action`, `input:released` | Input | PlayerController, Flashlight, DevPanel, Game |
| `settings:changed` | Screen | PlayerController, AudioManager, Renderer |
| `world:ready` with the cabin, places, doors, hiding spots and props | World | PlayerController, Interactor, Doors, Drawers, Items, Notes, Hiding, LeftHand, Mimic, MimicBody |
| `world:changed` | ShiftingTrees | Mimic (measures its ways there again) |
| `player:moved` (every frame) | PlayerController | World (moon shadow, forest pieces, which building's dark room counts), Interactor, Doors, AudioManager (ears), Flashlight, BreathFog, Mimic |
| `use:offer`, `use:withdraw` | Doors, Drawers, Items, Notes, Hiding | Interactor |
| `use:focus`, `use:done` | Interactor | Prompt |
| `use:say` | Drawers, Items, Inventory, Chopping, Firewood, Story | Prompt |
| `hands:busy` | Chopping, Firewood, Couch | Flashlight (the hand goes down, F does nothing) |
| `axe:taken`, `axe:raised`, `axe:swung`, `axe:hit` | Chopping | EveningSounds; Story counts the splits |
| `wood:set`, `wood:landed`, `wood:taken`, `wood:stacked`, `wood:carried` | Chopping, Firewood | EveningSounds, LeftHand; Story counts the logs |
| `fire:fed`, `fire:match`, `fire:heat` (while it changes) | Firewood | EveningSounds, Hearth |
| `fire:changed` with `burning` | Firewood | Story; Mimic, which stays out of the cabin while it burns |
| `clock:tick` | Clock | EveningSounds |
| `couch:used` | Couch | EveningSounds |
| `item:taken`, `pocket:searched` | Items | Inventory, ItemSounds, Objectives |
| `item:used` | TruckRepair, GateLock | Inventory, Objectives |
| `inventory:changed`, `inventory:shown` | Inventory | Drawers (has the key?); LeftHand, ItemSounds |
| `drawer:*` | Drawers | Items and Notes (what is inside), ItemSounds |
| `note:opened`, `note:closed` | Notes, for the map too | LeftHand, Flashlight, ItemSounds; Story (a thought about the map) |
| `player:guide` | Hiding, Chopping, Couch, Caught | PlayerController, Notes |
| `player:arrived`, `player:wish` | PlayerController | Hiding, Chopping, Couch |
| `player:jolt` | Chopping | PlayerController (the view jumps) |
| `player:hidden` with the spot | Hiding | Flashlight, Mimic |
| `hiding:moved` | Hiding | ItemSounds; Mimic, which may have seen it |
| `flashlight:swap` | Inventory | Flashlight, ItemSounds |
| `door:started`, `door:moved`, `door:creaked`, `door:stopped` | Doors | DoorSounds, World (light through the doorway) |
| `noise:made` with `noise` in metres | Doors, Drawers, Hiding, Chopping, Firewood | Mimic, test panel |
| `truck:*`, `gate:*` | TruckRepair, GateLock, Cab, Ignition, Escape, Knock (`truck:window`) | TruckSounds, Shards, Knock (`truck:key`), Story (`truck:started`, `truck:hood`), Escape |
| `player:carry` | Escape | PlayerController (the seat moves, and the player with it) |
| `flashlight:lend` | Escape | Flashlight (its one spotlight becomes the headlights) |
| `player:shelter` from 0 outdoors to 1 shut in | World | Outdoors, so walls muffle the forest |
| `forest:wind`, `forest:hush` (every frame) | Wind, Hush | Ambience, Crickets; trees through the wind uniform |
| `forest:trick`, `forest:noise`, `forest:shifted` | TrickDirector, tricks, ShiftingTrees | test panel, sounds |
| `forest:tricks` with `allowed` | Story: not before you wake at 5 AM | TrickDirector |
| `lamps:power` | the trick with the lamps | Lamps |
| `mimic:wake`, `mimic:boldness`, `mimic:sleep` | Story | Mimic, TrickDirector; Tension and Interactor start afresh |
| `mimic:revealed` | Mimic (states/Hunt.js), once he turns into the monster | Story (the last stage for the rest of the night), MonsterSounds |
| `mimic:scream`, `mimic:chirp` | Hunt and Knock; MonsterSounds | MonsterSounds; Story (a thought about a woodpecker) |
| `mimic:moved` (every frame while it is awake) | Mimic; Stranger in the evening, Knock at the truck and Escape on the drive, while the mimic sleeps | MimicBody, MimicSounds, MonsterSounds, ReachSounds, Tension, Hush, Crickets, TrickDirector, Guide |
| `mimic:state` | Mimic | nobody yet; it is there for tests |
| `mimic:call` with `pitch` | Mimic, Knock; Story for the first hello; VoiceTest | MimicVoice, which answers with `mimic:spoke`; MimicBody moves his lips to that |
| `talk:started`, `talk:said`, `talk:gesture`, `talk:offered`, `talk:ended` | Mimic (states/Talk.js), Knock | TalkBar, TalkSounds, PlayerController (the view closes in); `talk:ended` also brings a thought for the player |
| `talk:answered` with `index` | TalkBar (keys 1 to 4) | Mimic, Knock |
| `mimic:footstep`, `mimic:form` | Mimic, VoiceTest | MimicSounds |
| `mimic:caught` | Mimic, Escape | Story (black, then 5 AM again), Caught (the view), Flashlight (stutters on), ReachSounds; Hiding, Interactor, Chopping, Firewood and Couch let go of the player |
| `tension:level` (every frame), `tension:beat` | Tension | Flashlight (the hand shakes); Heartbeat |
| `player:footstep` with `noise` in metres | PlayerController | Footsteps, Crickets, the steps that follow you, Mimic |
| `player:breath` with `noise` in metres | PlayerController | Breathing, BreathFog, Mimic |
| `player:stance`, `player:exhausted` | PlayerController | nobody; the mimic gets the same from `player:moved` |
| `flashlight:beam` (every frame) | Flashlight | BreathFog, LeftHand, World, Mimic, MimicBody |
| `flashlight:switched` | Flashlight | FlashlightClick |
| `screen:effect` | PlayerController, source `exertion`; Sleep, source `eyelids`, and Stranger, source `blink`, with `lids`; Tension, source `fear`; Story, source `caught`, and Escape, source `escape`, with `black` | Renderer |

## Files

```
index.html, vite.config.js, package.json
README.md, CHANGELOG.md, CREDITS.md, DEV_STATE.md
builds/                    one HTML file per version, versions.json lists every script's version
public/audio/sfx/          footsteps, branches, twigs, breathing, doors, drawers, paper, batteries, axe, logs, fire, clock, couch, radio, heartbeat
public/audio/ambient/      wind, insects, owl, howl, knocks, creaking trees
public/audio/voices/, mimic/   what the mimic says, Walt on the radio; its steps and its body
public/models/mimic.bin    both bodies of the mimic
public/textures/           bark, ground, ferns, grass, needles, wood, logs, stone, cloth, rug; the mimic's colour, relief and wetness
src/main.js                creates and connects the systems
src/config/                player, flashlight, interaction, items, firewood, story, world, forest, voices, talk, audio, mimic, mimic-body, tension, truck (.json)
src/core/
  EventBus.js              the event list and the bus
  Game.js                  loop; menu, playing and paused
  Input.js                 keys and mouse into named actions
  Renderer.js              drawing, eye adaptation, lens pass, automatic sharpness on slow machines
  Screen.js, screen.css    start and pause screen, settings
  DevPanel.js              the T panel; panel.row(name, read) adds a line
  layers.js                which things are in which shadows
  assets.js, math.js       loading; shared number helpers
src/ai/
  Mimic.js                 the monster: what it knows, which state it is in, where it is
  states/                  Patrol, Investigate, Lure, Stalk, Visit, Talk, Hunt, Search, Catch; one file each
  StateMachine.js          the switch between them
  Senses.js                hearing, sight, the flashlight beam, and knowing when it is looked at
  PathFinder.js, Mover.js  ways between the trees for both sizes; weight
  Disguise.js, Voices.js  man or monster, and what strains him; what is called and from where
  gestures.js              where his hand goes when he waves, points or knocks
  Conversation.js          runs one talk: lines, pauses, gestures, questions, silence (tested alone)
  Talks.js                 which talk comes next; none is ever held twice
  AtWindow.js              looking and reaching into a building
  body/                    MimicBody (what you see), Motion, poses, Rig (40 bones), hide (skin), GroundShade, model (reads mimic.bin)
  Testbed.js               only on the mimic's own test page
src/tension/
  Tension.js               fear from 0 to 1, and what it does to the view
  Heartbeat.js             the heart you hear
src/interaction/
  Interactor.js            what the player looks at within reach; taps and holds of the two use keys
  Doors.js                 every door in the world: solid leaf, noise, people in the way
  Door.js                  how a hinged door turns (tested alone)
  Items.js                 things to take, pockets to search
  Inventory.js             what the player carries, changing batteries
  Drawers.js               drawers that slide, and their locks
  Notes.js                 picking a note up and putting it back; Walt's map, which is taken along
  Hiding.js                getting into the wardrobe or under the bed, and out
  Chopping.js              taking the axe, raising it, striking; rounds that split
  Firewood.js              carrying logs, the box, laying them on the fire, the match
  Fire.js                  how a fire catches, burns its logs and dies down (tested alone)
  TruckRepair.js, GateLock.js   the hood, the battery and the fuel; the padlock and pushing the gate
  Cab.js, Ignition.js      getting in and out of the truck; the key
  onlyAtNight.js           a thing that only gets a line in the evening
  aim.js                   where the view meets a small thing or a box
  Prompt.js                the dot, hints that go away once learned, and short lines
src/player/
  PlayerController.js      controls, camera, footstep and breath events
  Locomotion.js            speeds, weight, slopes, crouch, collisions (no drawing, tested alone)
  HeadBob.js               camera movement from steps
  Stamina.js               how much running is left, exhaustion, speed limits (tested alone)
  Breath.js                the rhythm of breathing that sound, camera and fog follow
  BreathFog.js             the visible breath
  Flashlight.js            switch, beam, where it points, how it shakes
  Battery.js               drain, dimming, flicker, dying (tested alone)
  FlashlightModel.js       the gloved hand and the flashlight you see
  LeftHand.js              the other hand: holds a note up, shows what you carry, or hugs an armful of logs
  AxeArms.js               both arms and the axe
  Caught.js                what being caught looks like
  handShapes.js            the rounded shapes both hands are made of
src/audio/
  AudioManager.js          loads and plays every sound, places it in 3D
  Footsteps.js, Breathing.js, FlashlightClick.js, DoorSounds.js, ItemSounds.js, EveningSounds.js, TruckSounds.js   pick the right sound for an event
  Outdoors.js              what distance, trees and the cabin's walls do to a sound; use it for anything heard from the forest
  Ambience.js, Crickets.js wind and insects
  MimicVoice.js, MimicSounds.js, TalkSounds.js   its voice; its steps and its unfolding; your answers, its neck and its knuckles
  ReachSounds.js           the mimic at a window, heard from inside, and the grab
  MonsterSounds.js         the drumming in its throat and its scream
src/events/
  startForest.js           creates all of these; one line in main.js calls it
  Wind.js, Hush.js         how hard it blows, how silent it is
  TrickDirector.js, tricks.js   when a trick comes, and which
  ShiftingTrees.js         trees that move only while they are off screen
  VoiceTest.js             the V key of the test panel
src/story/
  Story.js                 evening, sleep, night, capture: sets the scene for each, wakes the mimic, starts over
  Guide.js, Goal.js        the next step, the objective in the corner, one reminder for each (tested alone)
  Thoughts.js              what the player thinks aloud, one at a time (tested alone)
  Knock.js                 the man at the window of the truck, and both ways it ends (tested alone)
  Objectives.js            what the player has found of what they need, and what is still missing (tested alone)
  Couch.js, Sleep.js       sitting and lying down; closing eyes, the branch, waking
  Radio.js, Captions.js    talks over the radio, and their words on the screen
  TalkBar.js               the bar with his words and up to four things to say
  Stranger.js              somebody in the trees in the evening, gone once you look away
  startEscape.js, Escape.js, Drive.js   the drive: the engine catches, the chase, the long road, the end
src/world/
  World.js                 puts forest, cabin, places, sky and moonlight together
  places.js                the list of places besides the cabin
  Shed.js, Camp.js, Crawler.js   the ranger's shed; the logging camp and its rusted machine
  Lookout.js, LookoutMap.js, HollowLog.js   the tower with its round map; the log to crawl into
  TrailMap.js, Chart.js    Walt's map from the cabin, with the player on it; what both maps are drawn with
  Building.js, Rust.js     what small buildings share; rusty paint
  Signs.js                 wooden signs beside the trail
  Truck.js, NightRoad.js   the pickup; the long road out, north of the map
  Shards.js                the window of the driver's door, and what is left of it
  Daylight.js              sunset to night: sun, moon, sky and fog
  Lamps.js, Clock.js       the three lanterns; the clock's hands
  Yard.js, LogBox.js       chopping block, axe, rounds and split logs; the box by the fireplace
  Pieces.js                many copies of one shape that move one by one
  Terrain.js               height of the ground, floors, trail and road
  Colliders.js             posts, boxes, logs and branches to bump into; lines of sight
  Cabin.js, Furniture.js   the cabin, its porch and everything in it
  Props.js, Paper.js       the small things from items.json; drawing the letters, pages and notices
  Carpentry.js             boards, logs, stone, cloth and turned wood, joined into one mesh per material
  Hearth.js, Flames.js, Gate.js   logs, embers, flames and their light; the locked gate on the road
  Forest.js, Plants.js, Scatter.js   where plants go, their shapes, drawing thousands cheaply
  Canopy.js                where the sky is open, so the trail is the one pale thing between dark trees
  Atmosphere.js, Sky.js    fog, ground mist, wind, the dark indoors, the door's shadow; stars and moon
  FogBeam.js               fog lit up by the flashlight, with shadows in it
tests/
  *.test.js                fast checks (npm test)
  play.mjs                 plays the build in a real browser: moving, the door, stamina, the flashlight, pausing
  things.mjs               the same for the notes, the drawer, batteries and both hiding places
  evening.mjs              the whole evening with real keys, from splitting wood to waking at 5 AM
  night.mjs                nights with the mimic: its call, the fire, being caught in five ways, finding things, starting over, ten random minutes
  places.mjs, west.mjs     walks through the shed and the camp, the lookout and the log
  talk.mjs                 every way into a talk and out of it, his skin, the window, the change and the capture
  scene.mjs, scene-scram.mjs   from waking to the truck, with the man told the way or told to scram
  look.mjs                 takes pictures of him in any pose, stage and light
  escape.mjs, escape-caught.mjs   the truck and the drive; being caught at every step of it, and the level of every sound of the truck
  whole.mjs                the way out in one go on foot: cabin, shed, camp, lookout, truck, gate, road
  endure.mjs               the whole trail, a trip to the gate, and ten random minutes
  forest.mjs               every trick and voice, with the sound measured, on its own test page (npm run forest)
  mimic.mjs                every key of the mimic's own test page, a hunt with its sounds, the capture (npm run mimic)
  hunt.js, forest.js       whole hunts in the real forest without a browser, for the fast checks
  nights.js                whole nights with made-up players, from the yard until the engine runs, for balance
  browser.mjs, helpers.js  shared set-up
  shoot.mjs                takes pictures of the build from chosen spots
tools/                     release.js, and the scripts that made the textures and sounds
viewer.html, src/viewer/   a page to look at the mimic in both forms (npm run viewer); not part of the game
```

`src/dev/escapePage.js` is the truck's own test page (`npm run build:escape`).

Every folder of the approved plan exists now. Added to it: `tools/`, `public/textures/`, `public/models/`, `public/audio/mimic/`, `src/config/audio.json`, `src/dev/` and `src/viewer/` (test pages for one part of the game), `CREDITS.md`.

## Good to know before you build on this

- **Map.** The cabin is at (-4, 20), turned 37 degrees, floor 0.42 m above its yard. The trail starts at (4, 27.5) and comes back to (-8, 30.5). A road leaves the yard at (1, 27) and ends at the locked gate at (2, 45.7). The moon stands at azimuth 15, over the road.
- **Buildings** are planned in their own metres and set down with `createFrame({ x, z, turn })` from `math.js`. Local +z of the cabin faces the porch.
- **Ground.** `terrain.heightAt` includes floors, `groundAt` does not. `surfaceAt` can be `leaves`, `dirt`, `boards` or `rug`.
- **Walls.** `colliders.addBox` and `moveBox` for walls, furniture and doors. `colliders.firstHit(a, b)` is 1 when nothing solid stands between two points; it sees through windows, over tables and under beds.
- **The room.** `world:ready` brings `cabin` with `contains(x, z)` and `openings`, plus `doors`, `hidingSpots` and `props`. What a hiding spot holds is at `HIDING` in `Cabin.js`.
- **Using things.** Send `use:offer` with a thing; the top of `Interactor.js` says what a thing is. `use` opens and takes, `undo` closes and puts down.
- **New things to find.** A new kind goes under `kinds` in `items.json` with a model of the same name in `Props.js`; where it lies goes under `loose`. A new note needs only an entry under `notes`: Paper.js draws it.
- **Moving the player.** Send `player:guide` with a list of poses for the eyes. With `stay` the player remains there and can look round by that much; without it they walk on from the last pose. `player:arrived` says when it is done. The axe, the couch, hiding places, the truck and the capture use it.
- **Places.** A building in the forest is one entry in `PLACES` (`places.js`) with its spot under `places` in `world.json`. It returns the same shape as the cabin, so doors, drawers, hiding places, the dark indoors and the mimic at its windows work there without more code. Things that lie in it name it with `place` in `items.json`.
- **What there is to find** is under `needs` in `story.json`: the kinds, and the spot they all have to go to. `Objectives` counts them, whether carried or already used, and `goal` is the nearest thing still missing. Each find sends `mimic:boldness`. `night.restless` makes it bolder without any find. In the evening these things stay where they are and only get a line (`evening` in `items.json`).
- **The figure in the trees.** `Stranger.js` borrows the mimic's body by sending `mimic:moved` itself, so it only works while the mimic sleeps. In the console, `horror.story.stranger.expect()` brings her at once.
- **The truck.** `truck.json` holds every number and line. `Story` steps back on `truck:started`, and `Escape.js` tells the rest up to `story:escaped`. The headlights are the flashlight's spotlight, because a second one would cost time on every leaf.
- **Side paths** are `trail.spurs` in `world.json`, by the place they lead to. Nothing grows on them. A sign can stand where one begins.
- **The mimic** runs one state at a time and only does what `mimic.json` allows at its stage, 0 to 3: a lost man, a man whose skin runs, what is left of him, the monster. `melt` says how far he has come apart; it creeps on by itself (`meltPerSecond`) and never goes back. Until stage 2 he cannot hurt anybody. At stage 2 the talk "unveiled" ends in the change; at stage 3 he changes as soon as he is seen within `turnsWithin`, or unseen after `turns` seconds. In the console, `horror.mimic.machine.go('hunt')` starts a hunt at once, and `horror.mimic.spare = 0` ends the 20 seconds in which it leaves you alone.
- **The talk.** Every talk is in `talk.json`: parts with lines, pauses and gestures, up to four answers and what silence does; the top of the file explains it. A question is a part that comes back to `ask`, where only what has not been asked is offered. New lines: add them to `talk.json`, `voices.json` or `thoughts.json`, then run `tools/prepare_voices.py`, which speaks them and writes their lengths and the movement of his mouth into the file.
- **The truck scene** is `Knock.js` with the talk "directions" and `knock` in `story.json`. It waits for the engine not to start, and keeps `cab.dead` true until it is over, so the engine cannot start before. Once he has been told the way, `Story` remembers it (`met`) until a new game, also after captures.
- **Nobody nags.** buzz asked twice for fewer repeated lines. Each step says once where to go, has one reminder after a long while, and notices being lost once. Anything more about the way belongs on the map (`Notes.js`, `TrailMap.js`), never in a spoken line.
- **Stamina** is meant to be generous (buzz, 0.12.0): 30 s of running, nothing felt for the first 12, and never less than 10 s once it is back. `lateEffort` in `player.json` keeps the start of a run easy; tests/stamina.test.js holds it to that.
- **What to do next** is worked out by `Guide.js` from `Story.facts`, never from a script, so things may be found in any order. Texts, thoughts and hints are under `guide` in `story.json`.
- **The mimic's body** was made in Blender 5.3 and comes as `public/models/mimic.bin` and nine `mimic-*.webp` pictures. The Blender file and the scripts are in `art/mimic/` (version 4). Both bodies share 40 bones, so a pose in `poses.js` works for both; "man" and "hiker" are the same body before and after he has come apart. `aMelt` moves the points of his head and hands to where they hang in the end, and `hide.js` blends the two sets of pictures by `uMelt`. `aBlink` shuts his eyes. During the change both bodies are drawn: the monster swells inside the coat, and the coat tears (`uGrow`, one number per bone). The light on his strap is worked out in his own shader and lights nothing else; when he changes it falls and shows the monster from below. `npm run viewer` shows every pose.
- **Balance.** `NIGHTS=100 npx vitest run tests/nights.test.js --silent=false` plays 100 nights for each of three kinds of player, in about a minute, and says how many got out, at which stage the others were caught, and which hunts they escaped. Aim: one in three gets out, and somebody escapes about every second hunt. What moves it most: `speed`, `giveUp` and `searchPoints` of each stage, `move.brushSlow` and `move.squeeze.slow`, and `hunt.rears.seconds`, all in `mimic.json`. 100 nights are still a small number: the share changes by 5 either way from luck alone.
- **Being caught.** `mimic:caught` says how long the grab takes. Whatever holds the player has to let go on it, as Chopping, Firewood, Couch and Hiding do. The story then goes black, sends the mimic to sleep and begins the night again. On the mimic's test page `story.leads` is false, because that page starts over by itself.
- **The wood is kept.** The logs in the box and the rounds in the yard at 5 AM are the ones you wake up to after every capture.
- **Starting over.** Send `story:begin` with `chapter` "evening" or "night". `Story.begin` puts back everything that can change, by calling `reset()` on each system. A new system that keeps something needs a `reset()` there too.
- **Testing the night.** `horror.story.begin('night', { standing: true })` in the browser console puts you on your feet at 5 AM at once, with the mimic asleep. The browser checks start that way, except `evening.mjs` and `night.mjs`. With the test panel open, M wakes the mimic or makes it bolder.
- **The hour.** `story.json` says how far each finished task moves the evening along. The sky follows from `evening.steps` in `world.json`.
- **The fire.** A log burns for `burn` seconds in `firewood.json`, one after another. On embers a new one catches by itself after `catches` seconds.
- **Lights** must exist from the start and be turned off with intensity 0. Adding one later makes three.js rebuild every material, which freezes the picture.
- **Shadows.** The moon and the fire redraw theirs only now and then. Anything that moves goes on the `MOVING` layer (`layers.js`) and is only in the flashlight's shadows. The door leaf's shadow in moonlight and firelight is worked out per pixel in `Atmosphere.js`.
- Every material in the world goes through `atmosphere.apply`, or it will ignore the fog and the dark indoors.

## Being built on branches

Nothing at the moment. Bundles arrive in `/mnt/project-files/branches/`, each with its own MERGE.md, and are merged here.

## Done: 0.12.0, on buzz's wishes

- [x] Running lasts 30 seconds, stays easy for the first 12, and comes back quickly
- [x] Nobody says "off to my right" any more: one reminder for each step, and being lost is noticed once
- [x] Walt's map beside the cabin door, with the battery, the fuel and the gate key on it; M opens it anywhere, and an arrow shows the player

Checked: all fast checks, all browser checks, 90 nights with made-up players (40 got out, 27 before), and pictures of the map by flashlight, in the dark and on the wall. Not checked: the three new recordings by ear, and how a real person finds the new running.

## Done: 0.11.0, on buzz's wishes

- [x] The hiker looks like a person at first, is friendly, then melts and in the end turns into the monster for good
- [x] A new monster, a wendigo, that drums like a woodpecker
- [x] Up to four things to say to him, none offered twice, and nobody repeats the player's words
- [x] 5 AM: a branch, a hello, "I gotta get out of here", the truck, and nobody about until long after
- [x] The man at the window of the truck, who can be told the way or sent off
- [x] An objective, thoughts that say where to go, and hints about the way
- [x] A darker night

Checked: all fast checks, among them every way through every talk, the way to all three places by the hints alone, and whole nights with made-up players (28 of 90 got out); all browser checks; and every shader on three graphics back ends. Nobody has listened to the new voices yet: they were chosen by their length and pitch.

## Done: Phase 4

- [x] Three things to find, in four new places in the forest: the ranger's shed, the logging camp, the fire lookout; the hollow log is a place to hide
- [x] The mimic gets bolder with each thing found, and in the end shows its true form
- [x] The truck: battery, fuel, the gate, the key, the drive, the ending
- [x] Being caught at any point starts the night over cleanly; winning leads back to the start screen, which tells how it went
- [x] A denser, darker forest with side paths and signs
- [x] The figure in the yellow raincoat in the evening, and what Walt says about her
- [x] The mimic talks: go near it, and it tries to be a person. Three talks tell the story of Ruth, her sister and Walt; you answer with 1 and 2, or say nothing. It comes to the window when you stay in, waits for you on the trail, and says your own words back to you
- [x] Both bodies of the mimic made anew in Blender, and a change that bursts out of the raincoat
- [x] Balance, as far as made-up players can tell: the giant rises and calls before it charges, walks off at once when it gives up, and has a harder time between the trees

Checked for 0.10.0: all fast checks, among them 15 whole nights; and all the browser checks of 0.9.0 again. The new body was looked at from all sides, in every pose, step by step through the change, in a talk with and without the flashlight, at a window, during the capture, at dusk and behind the truck. No console errors. Of 330 made-up nights (110 of each kind), 104 got out: 35 of 110 who answer it, 41 who walk away from it, 28 who shine at it and run.

Checked for 0.9.0: all fast checks; the evening with the figure and the call to Walt; nights with the mimic; every way into a talk and out of it; all four places; the truck, being caught at every step of it, and the drive; the whole way from the couch to the road on foot in one go; ten random minutes; both test pages. No console errors.

## Done: Phase 3

- [x] The mimic roams between random spots with random pauses, never on a fixed path
- [x] It investigates what it hears (steps, breath, doors, dropped logs), each as far as that noise carries, and the beam of the flashlight
- [x] It copies human voices to draw you out of the cabin, and from the second stage on it stalks you in disguise
- [x] It hunts when it is sure, searches where you were heading and the hiding places nearby when it loses you, and gives up after a while
- [x] It stays out while the fire burns; without a fire it looks in at the windows and reaches in
- [x] Two bodies: the lost hiker in the yellow raincoat, and the true form, 12 feet tall
- [x] Fear: heartbeat, narrowing and swaying view, a shaking hand
- [x] Being caught, black, your own voice, and 5 AM again with everything in its place

Checked for 0.8.0: all fast checks; nights with the mimic, being caught in the yard, with the axe raised, with an armful of logs, while changing batteries and in the wardrobe; ten random minutes with it hunting; both test pages; and all the browser checks of 0.7.0 again. No console errors.

## Done: Phase 2

- [x] The cabin with porch and furniture, windows that let moonlight in, embers in the hearth, yard, road and gate
- [x] Using things: look, tap or hold, two keys, hints that disappear
- [x] The door: ease it open to peek, throw it open, ease it shut, slam it; noise in metres for each; solid; pushes and is pushed
- [x] Things to take, search, unlock and read; spare batteries; your left hand shows what you carry
- [x] The forest: wind, insects, silence, distant noises, steps that follow you, trees that move while you look away; the mimic's voices, waiting for Phase 3
- [x] Hiding in the wardrobe and under the bed, with `player:hidden` and the noise of getting in and out
- [x] The evening: splitting wood, carrying and stacking it, the fire, lanterns, sunset, Walt on the radio, the couch, waking at 5 AM, starting over

Checked for 0.7.0: all fast checks, the whole evening with real keys, and all the browser checks of 0.6.0 again, no console errors.

Checked for 0.6.0: all fast checks, every trick and voice with the sound measured, and all the browser checks of 0.5.0 again on the merged game.

Checked for 0.5.0: all fast checks, everything in the cabin used with real keys, and all the checks of 0.4.0 again.

Checked for 0.4.0: all fast checks, every control with real keys and mouse buttons in Chrome, a walk from the couch to the gate and back, the whole trail, ten minutes of random input, no console errors.

## Done: Phase 1

- [x] Event bus, loop, input, start and pause screen, settings, test panel
- [x] Test forest with trail, moonlight, fog and wind
- [x] Walk, sprint, crouch with weight; slopes, branches, sliding round trees, crouching under a trunk
- [x] Head-bob from real steps; footsteps by ground, speed and branches
- [x] Stamina, exhaustion with slower movement, breathing that follows effort, visible breath, narrowed view
- [x] Flashlight: switch, narrow beam with falloff, battery drain, dimming, flicker, dying, shaking hand

Checked for 0.3.0: all fast checks, every control with real keys and mouse in Chrome, a walk round the whole trail, ten minutes of random input, no console errors.

## Simplifications

- What he and the player say is written on the bar; what is called from the trees is not, on purpose. You answer with fixed lines, not with your microphone. During a talk he always knows where you are.
- His lips follow how loud each recording is, not its sounds.
- The antlers and the long skull are stiff and pass through trees and roofs. While it reaches in through a window it lays its skull along the wall.
- The light on his strap lights only him, and after it has fallen only the monster and a patch of ground.
- At the truck he and the window follow a script, not his senses.
- The light of the three lanterns is worked out per pixel. It throws no shadows and does not fall out through the windows. You cannot switch them on or off: they burn in the evening and are dead at 5 AM.
- There is nothing to light in the yard, so chopping in the dark needs patience: the flashlight cannot be held together with the axe or the logs.
- "Skip to 5 AM" gives you six logs in the box and two rounds left to split. If you play the evening, you keep what you stacked.
- Logs that lie in the yard get their moon shadow the next time that shadow is redrawn, a few steps later.
- Trees that moved during the night are not put back when you start over.
- At 5 AM Walt does not answer on the radio in the cabin.
- The three things always lie in the same places. They take no room, do not slow you down, and you can carry all of them at once.
- To stand on the trail ahead of you it uses where you really are and which way you look. Further than 26 m away it never goes slower than 4.2 m/s, or it would not keep up with somebody who walks on.
- The figure in the evening can be missed: she comes after the second round is split and waits until you look. A twig cracks now and then to make you turn round. The porch posts do not count as being in the way when the game decides whether you saw her.
- The shed is not safe. The mimic reaches in at its window, about 2.9 m into a room 3.4 m long. In the camp it looks into the lockers from the edge of the roof, and at the lookout it reaches in through the doorway, 4 m from the middle of its body. It never enters.
- At the hollow log it bends down and looks in. If it finds you it drags you out; it does not reach in.
- The ground knows one height for each spot, so poles and braces close off the space under the tower and its stair.
- No steering in the truck. W is the gas, and it finds its way. No hands on the wheel, the mirrors show nothing, the needles do not move.
- The mimic behind the truck follows a script, not its senses, and its boldness makes no difference there.
- Walt's line on the radio of the truck is one recording played three times, on purpose.
- Half-grown trees stop your view, but only their trunks stop the mimic's. The picture of where the sky is open is made once, so trees that move at night do not change it.
- Far trees are drawn as a simpler shape beyond 12 m at night and 20 m in the evening. Fog hides the change, but a sharp eye may see it in the evening.
- The mimic knows roughly where you are, within 13 m, to choose where to roam and call from. To notice, chase or find you it uses only its senses.
- Walls and trees do not muffle what it hears, and fallen logs do not block what it sees.
- It never enters a building. Without a fire it looks and reaches in through the windows, 4 m from the middle of its body. In the cabin the middle of the room and the end with the hearth are out of its reach. It ignores the door, open or shut, because the porch is too low for it.
- With an arm in the window it cannot see. The hand goes where it last saw or heard you.
- Windows do not break: the arm comes through the sash and the glass. Elsewhere its limbs pass through trees and furniture.
- It has no shadow in moonlight or firelight. Dark patches on the ground stand in for it. The flashlight does give it a shadow.
- Its coat, straps and rags do not move like cloth: they follow the bones. With an arm raised the sleeve creases at the armpit. All its movement is computed, none recorded. While you watch the hiker it can freeze in the middle of a step.
- When it catches you, the view follows a fixed path and does not look out for trees or beams.
- The balance comes from made-up players (`tests/nights.js`). They know where everything is and find their way at once, so a real first night takes longer and is harder. They listen for its steps, hide, run through gaps and wait until it has gone, which a real player has to learn first. Nobody has played it yet.
- There is no controller support, so fear is felt through sound and picture only, not through rumble.
- A drawer slides through whatever stands in front of it, the player included.
- There is one kind of door. It knows about the player's body, not about other bodies.
- The breaths are made by giving noise the colouring measured from a short recording of real tired breathing, because that recording has a hum behind it (`tools/prepare_audio.py`).
- Obstacles are upright posts, straight logs and soft branches. There is no jumping, climbing or falling, by design.
- All voices are computer-generated and reshaped into shouts. Real recordings would be scarier: replace the .mp3 of the same name in `public/audio/voices/` and correct its `seconds` in `voices.json`.
- Trees do not block sound. Distance, echo and the cabin's walls do.
- Trees move at random spots near the player, not at scripted moments. The view decides what counts as on screen, not what stands in front, so they move less often than they could. The moonlit shadow of a tall tree behind you can change in view.
- The trick with the lamps needs burning lamps. The tricks begin at 5 AM, when the lanterns are out, so for now you only see it on the test page.

## Known problems

- Checked only on a machine without a graphics card, so the real frame rate is unknown. The picture gets less sharp by itself when frames come late; the T panel shows both numbers.
- The sounds were checked by their waveforms and levels, the forest's and the voices also by a sound-recognition and a speech model, not by ear.
- If a page is not allowed to capture the mouse, the game falls back to holding a mouse button to look.
- Very thin branches can sparkle in the beam at low picture sharpness.

## Next steps

1. Ask buzz how it plays: whether the voices sound right, how dark it is, how hard the monster is, whether it is clear what to do.
2. Change the balance to what buzz says, and check it with `tests/nights.js`.
3. If walking causes small hitches on a real graphics card: the frame that redraws the moon's shadows draws about three times as many pieces as a normal one (`SHADOW_REACH` and `SHADOW_STEP` in `World.js`, `view.chunk` in `world.json`).
4. The main build of this game lives in the claude.ai project "HorrorGame". 0.11.0 and 0.12.0 were made in this folder from 0.10.0 and have to be merged there.
