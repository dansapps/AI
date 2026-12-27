# LOWWATER development notes

Updated 25 December 2026. The game is complete enough to play from the first dock to the last legend. The gaps against the original request are listed under **Not done**.

`PROJECT-BRIEF.txt` is the full request. Its sections 25 to 28 set the priorities, tests and deliverables.

## Build

```bash
python3 build.py
bash play.sh
```

`build.py` joins `data/fishing.json`, `sim/angling.js` and everything in `src/`, `lib/` and `icon.svg` into one `index.html`. Never edit `index.html` by hand.

- All files in `src/*.js` are joined in name order into **one module scope**. Two files cannot declare the same top-level name.
- Check syntax before building: `cat sim/angling.js src/*.js | node --check`.
- Adding `#seed=1` to the address fixes the random seed and turns career saving off.
- The project sits on a network share that ignores the executable flag, so start scripts with `bash`.

## The fishing

How the fishing works is kept apart from how it looks and sounds:

| Where | What |
| --- | --- |
| `data/fishing.json` | Every number: fish, temperaments, tackle, bites, fights, water, weather events. [How to change it](data/README.md) |
| `data/fishing.schema.json` | What each setting means and what it may be |
| `sim/angling.js` | The rules: states, casting, the lure, fish minds, bites, hooksets, line and drag, landing. [How it is built](sim/README.md) |
| `sim/bot.js` | A robot angler with human reaction times, for balancing and for tests |
| `tools/fishsim.cjs` | Runs the rules without a browser: a session, one fight, the balance of every species, the time to a bite |
| `src/09b-habitat.js` | The water it asks about, and what shows of it |
| `src/10-fishing.js` | Everything between the two: what the rules may ask of the world, and what the game does when they report something |

In the game, F4 shows what the rules are thinking.

## Source map

| File | Holds |
| --- | --- |
| `00-core` | Renderer, shared uniforms, geometry helpers, `batch()` and `dispose()`, settings, region data |
| `01-sky` | Sky, haze, sun, weather and time. `decorate()` adds shader code to standard materials |
| `01b-clouds` | Clouds with a body, worked out into a round map of the sky that is redrawn strip by strip twice a second; their shadow on land and water (`sunny()`); and what paint, chrome and glass mirror (`polished()`) |
| `01c-lightning` | Branched bolts at a real distance, light inside the clouds, and thunder that arrives late (`throwBolt()`) |
| `02-water` | Wave function, mirror and depth passes, water shader, post-processing with drops on the lens |
| `02b-spray` | Droplets, mist and crown sheets on the graphics card; `burst()` for a full splash |
| `02e-lens` | Contact shadows, the glow round bright things and shafts of sunlight, each worked out on a smaller copy of the picture |
| `02d-geyser` | Columns of water thirty metres high (`spout()`) and rings of water (`ringUp()`), worked out in the shader from the moment they began |
| `02c-wake` | The boat's wake as a ribbon drawn into a small map, foam patches, spray sheets off the hull, `slam()` for a hard landing |
| `03-terrain` | The lake (`LAKE`, `EDGE`, `CHART`), region layout, islands, waterfall channel, the ground under landmarks (`bases`), the mountains, ground and rock shaders (`hillside()` for everything more than a few metres away), reefs |
| `04-forest` | Near trees, distant tree images, ground cover, reeds, `boulder()` |
| `04b-lawn` | A meadow of single blades and flowers round the viewer, placed by the graphics card |
| `05-marina`, `05b-lodge` | Docks and shared wood and metal; the lodge, fireplace, trophies and aquarium |
| `06-hull` | Ten boats on one hull, the centre console and hardtop (`cab`, at true scale), live gauges, hands on the wheel, and `rings`: what a fishing line can touch |
| `06b-crane` | The Ironside's crane: model, working gear on deck, and `poseCrane()`, which finds the joint angles and swings the hook |
| `06d-catcher` | What stands on the Beast Catcher: platform and launcher in the bow, gantry and net drum over the stern, two booms |
| `06c-wear` | Hull condition for each boat, the marks left by blows, and mending them |
| `07-motion` | Walking, boarding, boat physics, hull contacts, cameras |
| `08-species`, `08b-anatomy` | Species and tackle from the tuning file, which rod each fish needs (`holds()`); fish bodies, skins and fins |
| `08c-shark` | Shark bodies, jaws and the hammerhead, used by `fishModel()` for the ids in `sharkSpec` |
| `08d-myth` | The Undertow: a 24 m body skinned over 40 points, and a still copy for the lodge |
| `08g-aquarium` | How fish swim (`swimSkin()`, for the lake and the tank), and the aquarium in the lodge: `stockTank()`, `swimTank()`, a living Undertow and a living Jäger of its own |
| `08f-jaeger` | Jäger: mantle, fins, head and beak, ten arms that are chains of points with momentum (`looseArm()`, `laidArm()`, `followArms()`), and the skin over them |
| `08e-trophy` | The detailed fish used from the moment it leaves the water: body, jaws, fins and eyes, the skin painter, wet materials, `surroundings()` for reflections, and `readyTrophy()`, which builds it during the fight |
| `09-school` | Which fish are about and where they start, how giants cruise, who is drawn to which rod (`appeal()`), beginner's luck, legend conditions, drawing them |
| `09b-habitat` | Weed beds, fallen trees, `structureAt()`, currents, clarity, the barometer; weeds, drifting leaves and boils on screen |
| `10-fishing` | The `angling` object, `act()`, what sounds, messages and shaking each report causes, the two buttons and the wheel, catch rewards |
| `10b-haul` | How a lift looks: `stageLift()`, the gauge, and the swing, rise, breach and flop |
| `10c-myth` | The Undertow: when it comes, how it moves, luck, bite, its own fight (`mythFight()`), leaps, its shape under the water, and the shadows of other giants |
| `10c2-titan` | How something of that size swims, leaps and rocks the boat while it is on the line, and how the line and its strength behave. Both monsters use it |
| `10d-crane` | Lifting a fish with the crane, the picture afterwards, and dropping it back |
| `10e-raid` | What the Undertow does to boats and small fish: the knock, the raid (ram, bite, lift) and the fish it steals off the line: `mythHungry()` rolls for each one, `feastPath()` lays its way out of the water and back, `feastBeats()` is what happens on it. `mythBlow()` and `biteSpot()` serve Jäger too |
| `10g-rigger` | Fishing with the crane: the seat, the hook and the basket, how the boom follows the view, and the picture of a full basket |
| `10h-jaeger` | Jäger at the boat: when it comes, luck and tackle, circling, the touch, the grip and the slam, contact with the hull (`squidClear()`, `armClear()`), foam, ink |
| `10i-kraken` | Its fight: `jaegerStages`, `jaegerFight()`, the two escapes, how it hangs on the line, the leap, the picture of the catch, and what the screen says |
| `08a-hide` | Skin for the giants: `hideSheet()` makes a sculpted sheet, `beastHide()` its material with relief in four sizes, and `flexible()` bends it on the graphics card |
| `08h-angler` | The Angler, 86 m long: body, jaws and teeth, the stalk with its light (`swingEsca()`), the island on its back, `anglerPoint()` for any place on it, and the small one for the lodge |
| `08i-whale` | The sperm whale, 136 m long: body, jaw, flippers and flukes, its scars, and `whaleSpine()` and `whalePoint()` for any place on it |
| `10k-angler` | Its nights: `anglerSpot()` finds a place for it, `anglerThink()` decides, `anglerSwim()` moves it, `anglerMaw()` and `anglerSnag()` are the first visit, `anglerFight()` the tow and the three stages, `anglerBeaten()` how it ends up at the surface, and `anglerQuarry` what the net has to know |
| `10m-net` | The great net: the launcher (`takeLauncher()`, `netAim()`, `fireNet()`), the cloth (`netStep()`), drawing it shut and winding it in, and the picture of the catch |
| `10n-whale` | The whale's visits: `whaleThink()` decides, `whaleSwim()` moves it, `whaleStrike()` and `whaleUnder()` are a run at the boat, `whaleFight()` the minute in the net; `truce()` keeps everybody else away |
| `10j-hunt` | What it does far off: `huntSpot()` finds open water in view, `huntSwim()` stages the shark, `clashSwim()` and `clashSerpent()` the fight with the Undertow |
| `11-tackle` | 18 lures, catch presentation |
| `11a-hands` | Both hands: the surface grown round its bones, the skeleton, the grips (`barGrip()`, `knobGrip()`, `cradle()`), and `aimArm()`, which limits the wrist |
| `11b-rod` | Ten rods, four reels, rod bending, the casting stroke, where each hand goes |
| `11c-line` | The path of the line round the boat and docks (`routeLine()`), keeping fish and lures off them (`keepOff()`), leading a tired fish round to the angler (`plotCourse()`), and drawing the line |
| `12-sound` | Engine, lake and fishing volume controls, bite cues, reel loops and synthesized fallback effects |
| `12g-engines`, `12h-lake` | How the engines and the sounds of the lake are mixed: what is heard where, and how loud |
| `12i-works` | Where they are computed: seven engines stroke by stroke, water, wind, leaves, surf, crickets, frogs, splashes made of single drops, thunder. One function, a copy of which runs in a background thread (`askCrew()`) |
| `10f-contact` | The monster as a solid body against the hull: `touchHull()` pushes the boat in the frame they touch and keeps every part outside; `stagger()` throws the angler about |
| `12c-calls` | Bird and dolphin calls, built from pitch lines and overtones |
| `18b-birds` | Bird models: feathered wings, spread and folded poses, blended on the graphics card |
| `18c-wildlife` | How birds live: rafts, perches, waders, soaring, groups passing by, the V overhead, the eagle's hunt |
| `18d-beasts` | Deer and elk, alligators, dolphins |
| `12b-rain` | Rain, built from single drops into four loops |
| `12d-radio` | Five stations that write their own songs, and the instruments they play them on. The whole file runs in a worker |
| `12e-stereo` | The radio on every boat: model, dial, how it sounds from where you stand, your own music files (kept in IndexedDB), and how it sinks away when a monster is near |
| `12f-voices` | Sounds that are prepared once and then played back: the voices of Jäger, the Angler and the whale, the net launcher, horn and starter, the low rumble while a monster is near, and the echo from the hills (`backOf`) |
| `13-career` | Saves and their checks, economy, races, competition |
| `14-instruments` | Chart, sonar, side scan, on-screen display |
| `15-menu`, `16-outfitters`, `17-actions` | Menus, shop, journal pages, input |
| `16b-atlas` | The landmark journal: finding a place, its queued 448 × 252 offscreen photograph (`surveyShot()`, encoded asynchronously and kept in IndexedDB), its page, and zooming the chart |
| `18a-places` | The nine newer landmarks of every region, in fifteen kinds, and the stories of all 108 |
| `18-adventure` | Regional structures, wildlife, rain, snow, lightning |
| `19-secrets` | Salvage, the six clues, level rewards, landing ring, loading card, gamepad |
| `20-telemetry` | The F4 overlay |
| `21-pace` | An even picture: the clock, gliding between two steps, keeping compiled shaders, compiling early, drawing less when the computer cannot keep up |
| `99-main` | Region changes, start and end of a session, fixed 120 Hz step, frame loop |

Positions are in metres and north is −Z. The player is always in one of three states: `foot`, `deck` or `drive`. Species ids start at 0. Rarity 3 is Legendary, 4 Mythical, 5 Storm class and 6 World class. The six local legends are ids 54 to 59 in region order; use `named(def)` to test for them, because `tier === 3` includes every other giant. The great creatures are `MYTH` (72, the Undertow), `JAEGER` (73), `ANGLER` (74) and `WHALE` (75). None is ever part of `school`.

### Things that are easy to break

- A material copies the list of shared uniforms when it is made. A new one must stand in `shared` in `00-core.js` from the start; if it is added later, what was made before never hears of it. The water once read garbage for its cloud shadows that way, and only lines straight below the boat gave it away.
- Edges are drawn with four samples to a pixel, and then a value from the corners of a triangle can be taken a little outside of it. `pow()` and `sqrt()` of such a value need a `max(0.,…)`, or black specks run along the outline. `looks clean` searches for them.
- Relief on land comes from `uRelief`, which holds the slope of the noise beside the noise itself (`trig()`, `slant()`). `bump()`, which compares neighbouring pixels, breaks into dots on slopes seen edge-on; use it only for small things close by.
- The sky map is drawn from where the viewer was a moment ago. `skyShow()` tells the shaders how far wind and viewer have moved since. Whoever jumps in time or space must let the map start again: `renderSky()` notices changes of region, weather and hour.
- The dome is drawn after everything solid. Something new that is far away must write its depth, or the sky paints over it.
- Contact shadows read the depth exactly in the middle of a pixel. Half a pixel beside it a flat deck looks ribbed.
- `std()` hooks every material it makes: shiny ones mirror the sky, all of them lie in the shadow of the clouds. `decorate()` puts its own hook in place of that one.
- Rain and birds are prepared in small steps, a few milliseconds a frame; engines, lake, splashes and thunder in a background thread, because the large arrays they need made the browser stop to tidy its memory. `soundWorks()` must not use anything from outside itself. A loop has to hold whole waves or be laid over its own beginning.
- Changing how many lights are visible recompiles every material and causes a hitch. Fade lights instead of hiding them.
- `fishCache` keeps one model per species and variant on purpose. All other geometry must be freed when the region changes.
- Rendering, buoyancy and floating objects must all use the same `wave()`.
- New save fields need a default in `newGame()` and a check in `validate()`. Older saves must still load.
- On its first run the game steps the graphics preset down if frames are slow (`tuneGraphics()` in `17-actions.js`). `prefs.tuned` records that this is settled.
- Windows browsers translate shaders to DirectX. Keep loop lengths fixed and use `textureLod` inside loops.
- Spray is drawn into `w.layer` after the water, with its own depth test. Droplets put in the main scene vanish behind deep water.
- `tempo` slows the world for a big splash. Anything measured in real time must use the clock, not `dt`.
- The console sits on the centreline, and both sides of every hull must match. `boat.block` is the floor space it takes up; walking and `takeHold()` both use it.
- The wake map's alpha channel is height and adds up; its colours keep the strongest value. The water shader, vertex and fragment, reads it through `trackUV()`.
- Painting a species for the first time takes 15 to 40 ms and then holds up the graphics card. `paintLocals()` does it for all that live in a region behind the loading card. Rare colourings are left to `warmFish()`, behind open menus, and `poseFish()` puts them off above 7 m/s.
- Anything first shown during play compiles its shaders then, which can stop the picture for a tenth of a second. The rod, weeds and baitfish are shown once behind the loading card (`curtain`), and `readyShaders()` compiles the rest there. Do the same for anything new. The `smooth shaders` test counts what is still compiled later.
- The library throws a compiled shader away when nothing uses it any more. `keepShaders()` counts one extra use for each, once a frame. Without it every change of rod compiled the same four again.
- The simulation runs at 120 steps a second and no screen does. `drawBetween()` sets back what the picture follows by the part of the step still to come, draws, and puts it forward again. Anything new that the camera follows and that moves in `update()` belongs in `glideRead()`, or it judders at 144 Hz. What moves in `draw()` does not.
- One value that is not a number stays in a spring for good. `poseRig()` starts its springs again if that happens; `checked()` looks over every prepared sound, because one such value in the sound chain silences the game.
- The rod is a chain of 72 joints solved every frame in `bendRod()`. Its stiffness and damping are tuned together; raise one alone and it whips or shakes.
- `fishery` is the state object of the simulation, and it is never replaced. Read it freely; change it only through `angling`. Anything the picture wants to remember about this cast goes in `fishery.view` and about this lift in `fishery.stage`; both are thrown away for you.
- `fishery.state` has ten values. For drawing, use `act()`, which groups them.
- Saved games remember tackle and species by position. Add to the end of those lists in the tuning file and never reorder them.
- What the simulation is told about the water must be what the player sees. Weeds are drawn from `weedAt()`, and `structureAt()` answers from the same function; keep it that way.
- The monsters live in `beast`, `jaeger`, `angler` and `whale`, not in `school`. The whale is not part of `foe()`: ask `whaleNear()`, or `lurking()` for any of them. While `truce()` holds nobody else may come. `foe()` is the one at the boat; they never come together. When one is hooked, `fishery.target` is a stand-in with `special: true`, no model and index −1, so check for `f.special` before touching `school[f.i]` or `f.model`. The fights run in `mythFight()`, `jaegerFight()` and `anglerFight()`, not in the simulation. However one ends, `monsterFree()` must be reached; the `onStop` and `onLost` listeners do that.
- `titanStep()` moves whatever is on the line and `titanRock()` the boat. The Undertow's body follows the path its head has taken (`tug.trail`); Jäger's hangs from its beak. Do not set the position of either directly during a fight, or it jumps.
- Jäger's arms are laid out by a pose, and the points then follow that pose. If an arm goes through something, correct the pose (`clear` in `followArms()` does this first), not only the points: a pose inside the hull drags the arm back in every frame.
- Jäger's body is modelled small and drawn `BIG` (3) times larger, but its arms are in real metres. For a place on the body use `spineAt()`; do not add offsets to `J.at` by hand. The arms are worked out in `raw` and shown through `pts`, which follows a little later so that no tip ever jumps. Set both when you move an arm at once.
- `dragDown()` does not take the deck below the water, and leaves out what the waves have already taken. The water is kept out of the hull by a mask, so a deck below the surface would stand dry in a hole.
- In the fight the angler must see the line. Arms may lie on the boat only where `inView()` and `between()` allow it.
- Jäger's body is an arc of a circle: `spineOf()` bends the mantle, and rings, fins and plates turn with it. `squidSteer()` steers it like a ship, and `squidTurn()` limits how fast it may turn and how quickly that may change. Set its direction through them. Turned directly it spins on the spot like a model on a stick.
- The Angler's light is the lamp over the aquarium in the lodge (`lodgeLamp`), borrowed by `anglerLamp()` and given back when the lodge is near. A light of its own would compile every material again.
- How far one can see into the water is set by `extinction` in `02-water`. It grows faster than the depth, so the first half metre stays clear. What must be seen in the dark needs `setGlow()`: there are three, set again every frame, for an eye, a lamp or a soft glow.
- `announce()` and `notify()` wait their turn. `alarm()` in `19-secrets` clears the queue first; use it when the player has to act at once.
- The mouth of the Angler opens as far as each boat needs (`anglerRoom()`), and its bite as far as the hull is thick (`BITE`). A new or wider hull has to pass the `angler maw` and `angler through` tests, or teeth go through it. In the fight `b.keep` holds the whole head off the boat, not only the mouth; and it leaves a boat it is wrapped round by dropping straight down first.
- `squidMarks` compares each part of its body with the frame before to find what breaks the surface. After moving it a long way at once, call `squidPlace()`.
- The Undertow takes one small fish in ten (`APPETITE` in `10e-raid`; `game.spared` counts the ones it has left alone since). The test harness switches that off, or another suite would now and then lose its fish. `Object.assign(APPETITE,appetite)` switches it on again.
- `feastPath()` lays the whole way out of the water and back before the leap, and begins it with the body as it lies. If the boat, a dock, the player or a slope is in the way seven times over, there is no leap and it swallows the fish under water.
- `jaeger.state` is also `hunt` or `clash` while it is far off. Use `foe()` or `lurking()` for anything that should only happen at the boat.
- The giants are modelled in one pose and bent in the vertex shader (`angFlex`, `whaleFlex`). The same sum exists in JavaScript (`angBent()`, `whaleSpine()`), and whoever changes one must change the other: collisions and tests go by the second. A body that is almost straight needs the first terms of the series instead of `sin(q)/b`, or the graphics card loses its digits and the skin breaks into steps.
- `smoothstep()` in JavaScript does not work with its limits reversed, unlike in GLSL. Write `1-smoothstep(x,low,high)`.
- The lake is drawn from `LAKE`, its limits are `EDGE` and the chart shows `CHART`. Terrain is stored in chunks with a fine and a coarse version; `cull()` swaps them. A landmark that stands on the bottom or on a rock of its own gets that from `bases`, which has to be filled before the terrain is built.
- What only the net can bring in (`tier > 4`) is caught through a *quarry*: an object that says whether it is up, where its body is (`sections()`), whether it can be held (`ripe()`), and what happens at each stage. Add one to `quarryNow()` for a new creature.
- The net is a cloth of 1369 points. It collides with a body given as 26 sections. Once it is shut it no longer moves by itself: every knot keeps its place on the body (`bindNet()`).
- The range of a throw is read from the button in `netAim()`. It has to be read before the pressure is let off.
- `game.afloat` is the Angler that lies beaten at the surface. `anglerReset()` puts it back after a change of boat, a trip to the menu or a reload.
- Outlines in `rings` must not reach into one another. A line that lies on one of them inside the next is led straight through that.
- Everything on a boat sits on the centreline or in pairs. The `hulls` test measures it.
- All monsters and the water shader's deep-shadow loop are drawn once behind the loading screen (`mythWarm()`, `jaegerWarm()`, `anglerWarm()`, `whaleWarm()`). Without that, its first appearance stalls the picture.
- `deep` holds the points of the shape under the water, and `deepCount` how many of them count. A negative half-width starts a new line. The shader measures against the line of sight, so the shape lines up with the body from any angle.
- Each side of the hull is wound its own way in `band()`, so that every face points outward. If one side is flipped it still draws, but half the boat falls into shadow.
- The first hull station must stay on the centreline (half-width 0), or the bow opens up. Points on the outer skin come from `boat.shell()`.
- There is one left hand (`rodKit.left`) and one right (`rodKit.right`). `poseArms()` moves the left between the crank, the foregrip and the butt. For a new pose add a seat there, not another hand.
- Hands are worked out for a right hand in millimetres and mirrored for a left. A grip is found by bending each finger until it touches (`closeFingers()`), so give it the real shape of the thing. `aimArm()` never bends a wrist past its limits; if an arm points the wrong way, turn the hand, not the limits.
- The hand surface takes about 150 ms to grow, once, behind the loading card.
- The detailed fish is built in about nine small steps, one to a frame, from `readyTrophy()`. The skin is painted in five strips, because painting it in one go held up the picture at every bite. Anything that shows a fish out of the water must go through `trophyFor()`, and `dropTrophy()` must follow, or its two painted textures stay in memory. It has been in the scene before it reaches the hands, so reset its position when you hang it on something else.
- `trophyWarm()` keeps one set of its materials for good. Without them the library throws the compiled shaders away after each catch and the next one stutters.
- `rings` must bulge outward all the way round when seen from above; a dent makes parts of the hull vanish for the line. Blocks (cabin, posts, roof) are settled before the rail. If you change a hull or add something tall, run the `line` tests.
- A fish hanging right below the rail or the edge of a dock is led along the shortest swim to water where the line, not just the straight distance, is within `reachOf()`. If there is no such water it is landed from the nearest place it can get to: `stuck` counts the seconds a worn-out fish has made no headway, and two are enough. Without that, some spots leave a beaten fish hanging for ever.
- When the line slips from one edge of the boat to another its length jumps. The simulation gives or takes that much line (`run_length`), or the jump would snap it.
- `release_in` counts down between letting go of the button and the lure leaving the rod. The state is already `airborne` in that time, so check `throwing()` before using the lure's position.
- The background blur on the catch screen (`uSoft`) only blurs what is more than 1.5 m away.
- A fish recovers on an easy line and may spit the hook on a slack one, so a test that stops reeling will see it get away. `lab.beat()` in the harness gives you one that is already worn out.
- `boat.load` leans the boat under a weight and fades by itself. Set it every step for as long as the weight is there.
- The crane's angles are in the boat's frame, with 0 toward the bow. It must rest on the centreline, or the boat stops being even from side to side.
- Mouse capture arrives late. `pointerlockchange` hands it back if a menu has opened in the meantime.

## Tests

`sim` checks the rules on their own in five seconds and needs only Node. The other suites drive the real game in headless Chromium through Playwright. Most use real mouse and keyboard input; some set up a situation directly, through `lab` in the harness, to reach it quickly.

```bash
npm i --no-save playwright-core
```
```bash
bash tests/run-all.sh
```

On this computer Playwright is already installed elsewhere, so this works without `npm`:

```bash
NODE_PATH=/home/dan/Documents/Codex/2026-12-23/new-chat/work/node_modules bash tests/run-all.sh
```

Screenshots go to `/tmp/lowwater-tests` unless `LW_OUT` is set.

| Suite | Covers |
| --- | --- |
| `sim` | The tuning file; every state and only the allowed changes between them; the clock; what fish want and fear; bites, hooksets, drag, breaking, slack, jumps, wear, snags, landing; that all reports arrive; balance |
| `polish` | Frame deadlines, photo mode, controller disconnects, remapped hints, volume controls, spatial audio and underwater cues |
| `first` | Dock to first catch with real input |
| `fishing` | Casts in four directions, striking too soon, too late and on time, line break, slack, snags, a jump, landing, photo, release, blocked actions while the line is out |
| `water` | Three parts: `habitat` (weeds, timber, rock and current in every region, what is drawn against what the rules know, snags, where fish lie), `events` (boil, gulls, drifting debris, barometer, gusts), `screen` (telemetry, HUD, the wheel, drag and line sounds, shop, field guide) |
| `landing` | Four parts: `timing` (good, early, late, tap, pause, never letting go), `big` (two heaves, the leap, slow motion, gamepad), `tackle` (all 40 rod and reel pairings), `hulls` (every boat and the dock) |
| `fights` | Two parts, `common` and `giants`: how long fights last in the game's own water, and that a locked drag loses most big fish |
| `giants` | Each Legendary fish against a rod one size too light and the lightest that fits; who bites on a small and a big rod |
| `myth` | Four parts: `visits` (when it comes, what it does, what sends it away), `fight` (the first escape, then a catch from two boats), `smooth` (how evenly it moves on the line, and how far the boat rolls), `luck` (the odds, the journal, old saves) |
| `jaeger` | `visits` (when it comes, that it wants the Titan rod, the deep electric reel and the titanium leader or better and says which is missing), `raid` (the touch, the attack, tearing free), `escapes` (the first two attempts), `catch:<boat>` (all six stages, the heaves, the reward), `stages` (that each stage rewards the right thing and only that, how far down it drags three boats, and that the line stays in view), `hunt` (forty minutes of hunts, the clash, room for it in every region), `pages` (journal, luck, old and damaged saves), `touch:<boats>` (smooth movement, and that no part of it goes through a boat) |
| `net` | `ship` (price, size, both sides alike), `throw` (the launcher, the range, a miss), `angler` (three throws at a beaten Angler, the winch, the reward), `afloat` (how long it lies there, saves, an Angler that has not been beaten) |
| `whale` | `watch` (one line on the screen and three minutes of peace), `spout` (the second visit), `ram:<boats>` (the third, and that no part of it goes through a hull), `net` (one minute of struggle, the reward), `pages` (journal, collection, saves) |
| `places` | `<regions>` (every landmark can be reached, is written down with a photograph, and pays), `lake:<regions>` (how big, open and deep the water is), `journal` (pages, chart, saves) |
| `angler` | `island` (when it comes, the first visit, the mouth under the boat), `crane` (one cast, a minute's tow), `light` (the second visit, the chase at full throttle, the shaking), `catch:<boat>` (which rod it takes, the three stages, and that it then lies at the surface), `maw:<boats>` (that no tooth goes through a hull), `through:<boats>` (that no other part of it does either, while it comes, bites and leaves), `pages` (journal, collection, saves) |
| `crane` | `lift`: small fish by hand; five giants lifted from three places on deck; the picture, the drop, and folding for speed. `rig`: climbing in and out, the hook, the basket, the lid, spilling, and the haul on deck |
| `radio` | `bands`: every station rendered and measured for loudness, clipping, gaps and repeats. `aboard`: the radio on every boat, stations, volume, your own files, static, saving |
| `raid` | Four parts: `knock` (the first visit), `raid` (the attack, damage, repair, driving off, saves), `meal` (which fish are eaten, how often, the leap with the fish, and what the lure camera sees), `feast` (sixty meals round every boat and the dock: it touches nothing and leaves nothing behind) |
| `models` | `bows` fires rays at every hull to find holes; `hands` measures the wrists and the grip on the crank in every pose with every reel |
| `line` | `still:<boats>` lays the line from six places on deck to 72 points round the hull and fires rays along it to find anything solid in the way; `fight:<boats>` plays fish and lures from every side; `dock` does the edge of the dock, and plays fish from the dock and from a boat lying at it |
| `smooth` | Four parts: `rod` (the rod and both hands are always in view, also after the basket and during a zoom), `glide` (how evenly things move at 60, 144 and 165 Hz), `shaders` (that nothing is compiled in the middle of play), `ease` (that it draws less on a slow computer and more again later) |
| `aquarium` | Everything in the tank swims, moves its fins and stays inside the glass; what it costs; that nothing is left in memory |
| `looks` | Four parts: `sky` (how much of it each weather covers, how often it is redrawn), `bolt` (lightning and its thunder), `meadow` (where grass grows and where not), `clean:<regions>` (no broken numbers in the picture, in every direction and light) |
| `sounds` | Two parts: `engines` (whole, seamless, every stroke in its place; the right loop at the right speed), `lake` (all other prepared sounds, and when and where they are heard) |
| `voices` | The prepared sounds: complete, sound, level and smooth; how many run at once; the fade of the radio |
| `tackle` | The rods and lines beyond the Titan class: price, who may buy them, how much they help, saves |
| `cast` | The meter, a perfect and an early cast, distance against the meter, cancelling, a lob onto the deck |
| `caught` | `models` builds every detailed fish and checks that nothing is left in memory; `hands` checks where the fingers are on eleven fish, straight and turned; `frame` checks that every fish stays inside the picture and shows its tail, in five shapes of window |
| `wildlife` | Birds and animals in every region: who lives where, that none passes through the ground or the boat, fright, night and storm, cost |
| `rain` | That the loops are made of separate drops, differ between the ears and swell; roof against open deck; heavy, light and none |
| `docking` | Travel, dock, step off and reboard |
| `steering` | On open water, every boat's top speed, equal turning and lean both ways, straightening up, reversing and a storm at full throttle; the wake on both sides, and its fading |
| `hulls` | In three parts: both sides of every boat match with the helm in the middle, pull-away, walkable deck, grounding |
| `races` | Four parts: each course in six boats at simulated speed; `contact` for ramming, scraping, beaching and 100 flat-out runs at the shore |
| `legends` | Water route, condition, bite, fight and three heaves for all six |
| `saves` | Export, import, 16 damaged or hostile files, full storage, reload, free mode, key clashes |
| `clues`, `rewards` | Salvage, the clue trail, level rewards, side scan, landing ring |
| `systems` | Sonar against the real lake bed and fish, gradual storm and dusk, gamepad, key changes, competition |
| `travel` | All regions, and memory over repeated travel |
| `menus` | Overlap and overflow in every panel at three window sizes |
| `quality` | The first-run graphics step on imitated slow machines |
| `shipped` | The unmodified `index.html` |
| `extra`, `world` | Earlier suites, still valid |
| `bench` | Frame times. Run it alone, with nothing else using the graphics card |

### Results, 25 December 2026, afternoon: the serpent and the fish on your line

- **Why nobody saw it.** The rule still worked, but a robot that fished all six regions at the game's own pace had only 13 bites an hour that the serpent could have taken: the rest were Legendary, in water too shallow, or fell in the three minutes after the whale has looked. At 3% that is one meal in two and a half hours. And by day a meal looked like a splash and nothing else, because the serpent stayed two metres down.
- **Now** it takes one small fish in ten (`APPETITE`), likelier the longer it has gone without; half of all waits are over after 9 bites, 95 in 100 after 20. With lures that suit the water the robot had 52 bites an hour, 27 of them open to the serpent, and lost 12 fish to it in 5.6 hours: one every 28 minutes.
- **The leap.** Out of the water with the fish in its teeth, 3.3 m high, 1.65 seconds in the air, over and back in, the whole body following. The fish is thrown up at the top and swallowed. Working out the way takes about 2 ms, once. In 650 meals round all ten boats and the docks, in all six regions, it never touched a boat, always got its fish and always went away again. Every part of the model, fins and horns included, stayed at least 0.95 m from every hull when the lure lay right beside the boat; there it often has no room to leap and swallows the fish under water.
- **Speed.** Three meals in a row at 2560×1440 on High ran at 265 pictures a second without a limit, against 287 without the serpent, with single pictures of 21 to 38 ms; at 60 a second not one came late.
- `run-all.sh` has 134 parts, one of them new. In the full run on exactly this version 131 passed. The other three, `landing hulls`, `legends 2` and `smooth ease`, depend on timing and passed every time when they were repeated on their own.

### Results, 25 December 2026, later: picture and sound

- `run-all.sh` has 133 parts, 8 of them new. In the last full run 128 passed; the other five passed when they were repeated, one of them after a correction (in four of seven attacks a tooth of the Angler leaned up to 36 cm over the rail of the Beast Catcher; now it stays half a metre off). After that run the computing of engines, lake, splashes and thunder was moved to a background thread, and only the parts about sound and a selection of the others were run again.
- **Speed** at 2560×1440 on High, the version before against this one, means of two runs each: helm 209 and 188, chase 203 and 170, rod on deck 275 and 230, thunderstorm 276 and 258, night 288 and 264, weeds 264 and 248, under water 496 and 298, Jäger at the boat 179 and 165, in the Angler's mouth 299 and 247, the whale in the net 260 and 250 pictures a second. By graphics card time alone a picture costs between 25 and 60% more than before.
- **Open:** in the first seconds after the start, while the voices of the creatures are prepared, single pictures take 20 to 40 ms, and under water some take 10 to 20. At 60 pictures a second that was two late ones in 13 seconds.
- **Memory** over six trips through all regions levels off at 450 MB. **Vulkan**: no errors in any region. **Robots**: four hours of game time in all regions, nothing stuck.

### Results, 25 December 2026: a bigger lake, the Beast Catcher, floating giants, the sperm whale

- `run-all.sh` has 125 parts, 26 of them new. In the last full run 119 passed. Of the other six, two had found small faults (the Angler's lower teeth went 1 cm too deep into the new ship, and the whale could be netted while it was still under her), one compared Jäger's depth with the old, shallower number, and three failed by chance: a robot's bad luck with a fish, a bite that took too long to come, and birds that were louder than light rain. All six passed when they were repeated on the corrected build.
- **The lake.** 8.5 km² of water in Blackpine instead of 2.7, 3.7 by 3.5 km, 133 m deep in the middle instead of 89, with 13 islands. A circle of open water more than a kilometre in radius fits into every region. The whale has room in 64 to 78% of the water, in Cypress Hollow in 36%. A region is built in about two seconds, as before, and memory levels off at 391 MB instead of 443. Bites come as often as in the old lake at the same depth.
- **Landmarks.** All 108 can be reached by boat, are found, and get a photograph each.
- **The Angler** is 86 m long instead of 43. Its island lies 280 to 450 m from the boat. The mouth reaches the boat 3.4 seconds after the island has gone, and its teeth stay at least 0.14 m from every hull; in the bite they go in no deeper than half a metre. The robot wears it out in 72 to 92 seconds; then it floats for fifteen minutes.
- **Jäger** circles 25 to 31 m down, and over deep water nothing of him shows but the eye.
- **The net.** It opens to a hundred metres in one and a half to two seconds and comes down in two more. A robot that throws when the ring turns green held the circling whale in 21 of 24 throws. The first version always flew to the shortest range, whatever the button did, and no test had looked; `net throw` does now.
- **The whale** was sent at all ten boats. It rams three or four times in two to four minutes, passes under for about eleven seconds each time and rolls the boat between 14 and 24 degrees to either side. Of all the points checked on its body, none was more than 5 cm inside a hull, after its brow and its path had been corrected. In the net it drags the ship about 420 m in 60 seconds.
- **A fault in the skin.** The Angler and the whale showed steps and sparkles in their skin whenever their body was nearly straight: a division by a very small number in the shader. Both now use the first terms of the series there.
- **Speed** at 2560×1440 on High, the last release against this one, each the mean of two runs in turn on an RTX 5070 Ti:

  | Scene | Before | Now |
  | --- | --- | --- |
  | Dock | 316 | 290 |
  | Helm, moving | 235 | 220 |
  | Chase, moving | 231 | 214 |
  | Rod on deck | 306 | 280 |
  | Thunderstorm | 316 | 292 |
  | Night | 325 | 300 |
  | Weeds and a boil | 312 | 290 |
  | Underwater | 571 | 533 |
  | Jäger at the boat | 162 | 182 |
  | In the Angler's mouth | 285 | 301 |
  | The whale in the net | – | 266 |

  That is 5% slower on average, for three times as much lake.
- **Shaders.** Nothing about the whale is compiled during play. Buying the Beast Catcher compiles five programs while the shop is still open.
- **Robots** played three and a half hours of game time in all six regions, with all four monsters coming far more often than usual: no broken numbers, nothing stuck, never two monsters at once.
- **Vulkan**: the whale, the net, the tow and the floating Angler rendered without errors in all six regions.

### Results, 24 December 2026, at night: the Angler, darker water, a bigger Jäger

- `run-all.sh` has 99 parts, 11 of them for the Angler. In the last full run all 99 passed. One line was changed after it, the direction in which a tow starts; `angler crane`, `angler island`, `angler through:7,8`, `sim` and `shipped` were repeated on the finished build and passed.
- **The water.** How much of the light from something under water still reaches the eye, in percent, looking steeply down from the deck. Worked out from the shader, not measured on the screen:

  | | 1 m | 2 m | 3 m | 4 m | 6 m | 10 m |
  | --- | --- | --- | --- | --- | --- | --- |
  | Blackpine, before | 76 | 58 | 45 | 35 | 22 | 8 |
  | Blackpine, now | 63 | 31 | 13 | 5 | 1 | 0 |
  | Glacier Peak, before | 90 | 80 | 72 | 65 | 53 | 35 |
  | Glacier Peak, now | 80 | 53 | 32 | 18 | 5 | 0 |
  | Cypress Hollow, before | 45 | 21 | 10 | 5 | 1 | 0 |
  | Cypress Hollow, now | 28 | 5 | 1 | 0 | 0 | 0 |

  Redstone Canyon and Stormbreak lie between Blackpine and Glacier Peak; the Abyss is a little darker than Blackpine. The rules of the fishing, and what fish can see, are unchanged.
- **Jäger** is 68 m long instead of 45. While it circles, its eye is 10 to 14 m down (it was 1.4 to 2.9), and lit: it was there to be seen in every one of 103 samples. Its body bends into every turn and never turns faster than 0.52 radians a second. The same robot needs 235 to 260 seconds from the Aluminum 640 and 176 from the Ironside, as before. It pays between $30,000 and $43,000, usually about $36,000.
- **The Angler's fight** takes the same robot 95 seconds from the Aluminum 640 and 74 from the Ironside: 38, 34 and 23 seconds for the three stages, and 30, 26 and 18. It pays between $50,000 and $66,000, usually about $57,000. A robot that never lets go loses the line.
- **The tow** lasts 60 seconds and covers about 420 m, through deep water only. The island on its back stays at least 4.9 m ahead of the bow.
- **The chase.** With open water ahead, it stays 17 m behind the Aluminum 640 on average and 15 m behind the pontoon boat, both at full throttle, and gives up after 23 or 24 seconds. The hydrofoil has left it behind after 9. A kayak or a boat that stays where it is gets caught.
- **Through the boat.** It looked right in pictures and was not: a check of every part of the Angler against the hull, every fourth step, found its body coming up through the crane boat when the hook caught, its jaws in wide boats when it let go, its head in the hull while it was landed, and its teeth 1.7 m deep in the deck when it bit. Now nothing of it enters any of the nine boats, and in the bite the teeth go no deeper than half a metre. `angler through` repeats this.
- **Found by the tests:** far from the harbour the blue light went out in the moment it appeared, because its position was still the old one.
- **Storms.** On the coast the waves were added to the pull of both monsters, and the deck could be half a metre below the sea around it. `dragDown()` now leaves out what the waves have already taken. In calm water nothing changed: the deck comes down to 2 cm above the surface.
- **Speed** at 2560×1440 on High, the last release against this one, each the mean of two alternating runs on an RTX 5070 Ti:

  | Scene | Before | Now |
  | --- | --- | --- |
  | Dock | 284 | 294 |
  | Helm, moving | 214 | 212 |
  | Chase, moving | 213 | 212 |
  | Rod on deck | 289 | 280 |
  | Thunderstorm | 308 | 302 |
  | Night | 310 | 308 |
  | Weeds and a boil | 296 | 297 |
  | Underwater | 546 | 536 |
  | Jäger at the boat | 178 | 183 |
  | The boat in its mouth | – | 261 |

  That is the same speed: the difference is less than 1% on average, and two runs of the same version differ by up to 20%. One run over all scenes: High 195 to 371 fps, the slowest 1% of frames 3.8 to 8.1 ms; Ultra 160 to 284 fps, the slowest 1% of frames 4.4 to 14.0 ms.
- **Shaders.** Nothing about the Angler is compiled once the loading card has gone. A tour of the usual scenes left two small programs for shadows and three for the crane's seat, as before.
- **Memory** over six trips through all six regions: 428, 442, 442, 442, 443 and 443 MB, with 683 geometries, 83 textures and 109 shader programs throughout. The last release levelled off at 433 MB.
- **Robots**: over three hours of game time in all six regions on the finished build, mostly at night and with all three monsters coming far more often than usual: 403 casts, 38 meetings with the Angler, which was landed in four regions, no broken numbers, nothing stuck, never two monsters at once, no browser errors.
- **Vulkan**: the glowing eye, the blue light, the bite and the mouth rendered without errors in all six regions.

### Results, 24 December 2026, late: the kraken, the living aquarium, an even picture

- `run-all.sh` has 88 parts. In the last full run against the finished build 86 passed. The other two were run again on their own: `landing hulls` passed three times out of three. `smooth glide` was at fault itself, because it fished with a starter rod and sometimes lost the fish it was measuring; put right, it passed six times out of six, and it fails against the release before.
- **The rod and both hands could vanish for good.** Closing the lid of the crane's basket left the simulation in `hookset` without a `drive` value. The rod's spring turned into not-a-number and stayed there until the page was loaded again. Fixed at the cause and in `poseRig()`. Robots fishing with rod and crane drew 86,400 frames; it was missing in eight of them, each time for a single frame while something else was being taken in hand. It also stays in view now while the camera zooms in on a jump.
- **An even picture.** How much the speed changes from one picture to the next, in percent of the usual speed. 95 of 100 pictures are at or below the number:

  | What moves | Before, 144 Hz | Now, 144 Hz | Before, 60 Hz | Now, 60 Hz |
  | --- | --- | --- | --- | --- |
  | Walking on deck | 146 | 3 | 13 | 4 |
  | The view during a fight | 180 | 3 | 5 | 11 |
  | The end of the line | 52 | 2 | 3 | 9 |
  | A lure being reeled in | 120 | 0 | 0 | 0 |
  | Driving | 16 | 0 | 6 | 1 |
  | The view with the Undertow on the line | 184 | 1 | 140 | 2 |
  | The tip of one of Jäger's arms | 21 | 2 | 10 | 5 |

- **Shaders.** The last release compiled 76 programs after the loading card had gone, up to eleven in one moment, and compiled the same four again at every change of rod. Now it compiles them behind the card. A tour of the usual scenes left one to three small ones for shadows, and when many boats were tried one after another, three for the crane's seat. A first version of this kept every program for good, 21 more with each tour of the regions; hand-written ones are let go again, and the number stays at 96.
- **Speed** at 2560×1440 on High, the last release against this one, each the mean of two alternating runs on an RTX 5070 Ti:

  | Scene | Before | Now |
  | --- | --- | --- |
  | Dock | 250 | 293 |
  | Helm, moving | 240 | 229 |
  | Chase, moving | 251 | 232 |
  | Rod on deck | 269 | 324 |
  | Thunderstorm | 264 | 326 |
  | Night | 280 | 349 |
  | Weeds and a boil | 272 | 327 |
  | Underwater | 576 | 586 |
  | Jäger at the boat | 202 | 192 |

  That is 10% faster on average: with the boat nearly still, shadows and reflections are now redrawn in turn, each in every second picture. Driving is 5 to 8% slower, and so is Jäger at the boat, at twice the size and with more detail. One run over all scenes: High 191 to 412 fps, the slowest 1% of frames 3.3 to 7.6 ms; Ultra 168 to 298 fps, the slowest 1% of frames 4.9 to 8.2 ms. In real time, from the moment Jäger arrived until well into the fight, none of 2,198 frames took longer than 25 ms, the worst 24 (4 of 2,121 before).
- **Jäger's fight**, played by the same robot as before: 260 seconds from the Aluminum 640 and 178 from the Ironside (241 and 176 before). It pays between $31,000 and $42,000, depending on size and on how well it was fought, and usually about $36,000.
- **Dragged under.** On all nine boats, over two to four fights each, the deck came down from about half a metre above the water to between 1 and 9 cm, and never below it. No arm hid the line for more than 1% of the time, after a fault on three boats had been put right, and the top of Jäger's head stayed 0.95 m under water.
- **Movement.** Jäger's body changes speed by less than 10 m/s² in 95% of all frames at the boat, and never by more than 46 (16 and 55 before). The largest jump in the speed of an arm from one frame to the next fell from 178 to 51 m/s while it lashes the deck. Fewer than 1 in 1000 of the points checked along the arms were inside a hull.
- **Sound**, measured, not heard: when a monster came near, the loudness of the radio used to go up and down, 24 in total within half a minute where 1 is full volume; now it fades once, by 0.7. The flutter of Jäger's call fell from 27% to 15%, of its scream from 19% to 9%. During an attack 35 sounds are started each second instead of 69, the radio's notes included.
- **Found by the new tests:** where a hunt began over shallow water the lake bed lifted Jäger until its head showed. It keeps to deep water now, and is held under in any case.
- **Memory** over six trips through all six regions: 418, 432, 432, 432, 432 and 433 MB, with 654 geometries, 79 or 80 textures and 96 shader programs throughout. The last release levelled off at 412 MB; the prepared sounds take up about 20.
- **Robots**: 98 minutes of game time in all six regions, over 200 casts, no broken numbers and no browser errors.

### Results, 24 December 2026: the radio, the crane, and Jäger

- `run-all.sh` has 81 parts. In the last full run against the finished build 80 passed. `myth fight` did not, because it took the boat's distance from the start at the end of the fight, and the Undertow had towed it round in a circle. With the test put right it passed three times out of three on the same build. Fish, birds and weather are random in these tests, so a part can still fail by bad luck: run it again on its own before looking for a fault.
- **Jäger's fight**, played by a robot that reacts in about a fifth of a second and does what the screen says:

  | Stage | Aluminum 640 | Ironside |
  | --- | --- | --- |
  | 1 The haul | 41 s | 29 s |
  | 2 Black water | 35 s | 25 s |
  | 3 Arms aboard | 44 s | 33 s |
  | 4 The whirl | 30 s | 21 s |
  | 5 The rage | 60 s | 43 s |
  | 6 The deep | 32 s | 24 s |
  | Together | 241 s | 176 s |

  The Undertow takes about 145 and 92 seconds in the same hands. The first attempt ends after 74 seconds, the second after 147. A robot that never lets go of the buttons loses the line at the first stroke.
- **Doing the right thing counts.** How fast it tires when the angler does what the stage asks for, against doing the opposite at the same line tension: the haul 4 times as fast, black water and the whirl only when facing the line, arms aboard 23 times, the rage 2 times, the deep 13 times.
- **The attack** lasts 67 seconds, rolls the Aluminum 640 to 16 degrees on both sides and takes 16% off the hull.
- **Hunts** came 473, 477, 502 and 469 seconds after each other. From 143 of 144 random places in all six regions there was open water in view for one. In the shallow swamp another count found it from about five places in six; it then simply comes a little later.
- **Old faults found on the way**, all fixed: taking in the line during a monster's last leap left it hanging there for ever, and no fish would bite until the game was started again; a boat could bounce off the shore 2 m/s faster than it came; the Undertow could leap toward the boat. Over 36 whole fights from two boats its head no longer came within half a metre of the hull at the surface; it leapt 9 or 10 times a fight and dived under the keel 2 or 3 times.
- **Smoothness.** At the boat, Jäger's body changes speed by less than 16 m/s² in 95% of all frames and never by more than 55. The Undertow's head on the line used to be thrown about with up to 4,629 m/s²; now it stays below 30 in 95% of all frames. The boat it tows rolls between −8 and +11 degrees, more than twenty times in 70 seconds; before it was 2 degrees, once.
- **Contact.** On all nine boats no part of Jäger's body entered a hull. Of all the points checked along its arms, fewer than 2 in 1000 were inside one.
- **The basket**, left down for 25 seconds, comes up with 5 or 6 fish and 23 kg on average. Eight seconds is too short (2 fish), forty too long (2 or 3, the rest have eaten and gone). Winched at full speed without a pause it keeps 10 of 34. A steady hand lands 99% of the giants on the hook, a novice 86%.
- **The radio**: all five stations play at −17 to −19 dB with no clipping and no gaps, and 30 songs in a row on each were all different. It was measured, not heard.
- **Frame rate** at 2560×1440 on High, the last release against this one, each the mean of two alternating runs on an RTX 5070 Ti:

  | Scene | Before | Now |
  | --- | --- | --- |
  | Dock | 276 | 266 |
  | Helm, moving | 255 | 248 |
  | Chase view, moving | 266 | 256 |
  | Rod on deck | 276 | 273 |
  | Thunderstorm | 284 | 282 |
  | Night | 301 | 287 |
  | Weeds and a boil | 286 | 274 |

  That is 3% slower on average. With Jäger holding on to the boat it ran at 216 fps. One run over all scenes: High 212 to 334 fps, the slowest 1% of frames 2.5 to 6.8 ms; Ultra 190 to 304 fps, 2.8 to 20.6 ms. In real time, from the moment it arrived to the end of the fight, 4 of 2,121 frames took longer than 25 ms, the worst 35. Taken just before the last corrections to how the monsters move, which draw nothing new.
- **Memory** over six trips through all six regions: 395, 401, 411, 412, 412 and 411 MB, with 678 geometries and 76 or 77 textures throughout. The last release levelled off at 408 MB.
- **Robots**: in all six regions, from every boat, with rod and crane, and with both monsters coming far more often than usual, they fished for about four hours of game time: over 700 casts, no broken numbers, no browser errors.
- **Vulkan**: Jäger at the boat, a hunt, a clash, the crane and a storm at night in all six regions rendered without errors.

### Results, 24 December 2026: the fishing simulation

- `run-all.sh` has 65 parts. In the full run against the finished build 64 passed. `water habitat` did not, because its boat had anchored in a patch of weed too small for the test's casts to land in. With the test put right it passed eight times out of eight on the same build. Fish, birds and weather are random in these tests, so a part can still fail by bad luck: run it again on its own before looking for a fault. `quality` imitates slow computers and can fail if the machine is overloaded.
- **Who wins a fight**, from the headless runner: 40 fights with every species, each on the lightest tackle that suits it, from a full cast.

  | Angler | Lands | Rules | A steady angler lands |
  | --- | --- | --- | --- |
  | novice | 82% | Arcade | 99% |
  | steady | 97% | Career | 97% |
  | expert | 97% | Simulation | 93% |

- **How long it takes**, median and slowest of the fights a steady angler wins in Career. A novice lands the six named legends between 40% and 83% of the time:

  | Fish | Median | Slowest | Fish | Median | Slowest |
  | --- | --- | --- | --- | --- | --- |
  | Bluegill | 9 s | 11 s | Blue Marlin | 57 s | 69 s |
  | Rainbow Trout | 18 s | 23 s | Great White Shark | 106 s | 143 s |
  | Largemouth Bass | 25 s | 33 s | Hammerhead Shark | 127 s | 230 s |
  | Northern Pike | 38 s | 52 s | Leviathan | 232 s | 299 s |
  | Lake Sturgeon | 46 s | 67 s | The Hour Hand | 115 s | 146 s |
  | Channel Catfish | 57 s | 85 s | Stormbreaker | 234 s | 433 s |

- **In the game's own water**, hooked at 24 m: Largemouth Bass 8 to 12 s, Northern Pike 14 to 18 s, Flathead Catfish 38 to 52 s, Lake Sturgeon 29 to 36 s, Blue Marlin 18 to 57 s, Great White Shark 61 to 86 s, Leviathan 136 to 170 s. Of 448 fights with giants a steady hand won 427. With the drag locked and both buttons held, all 336 were lost.
- **How long until something bites**, median seconds over 24 trips, each kind of fish in a lake of its own and with a lure that suits both it and the retrieve:

  | Temperament | Steady | Twitch | Jig | Bottom | Still | The wrong lure |
  | --- | --- | --- | --- | --- | --- | --- |
  | ambush | 13 | 8 | 23 | 70 | over 150 | 19 |
  | acrobat | 9 | 8 | 10 | 108 | 20 | 14 |
  | chaser | 9 | 8 | 10 | 44 | 121 | 22 |
  | bottom | 69 | over 150 | 33 | 51 | 12 | over 150 |
  | panfish | 28 | 7 | 13 | 36 | 7 | over 150 |
  | sipper | 10 | 7 | 12 | 13 | 8 | 64 |
  | sprinter | 8 | 7 | 10 | 43 | over 150 | 14 |
  | scavenger | 98 | over 150 | over 150 | 97 | 7 | over 150 |

  In the game's mixed waters the starter lure, wound in steadily at Blackpine, had 15 bites in 16 casts and five minutes.
- **Water**: weeds cover 5% of Blackpine and 19% of Cypress Hollow, and 5 to 46 fallen trees lie in each region. The water where ambush fish hold scores 0.86 for cover, against 0.29 for the lake as a whole.
- **Robots** fished all six regions for almost eleven hours of game time with every kind of tackle, landing, releasing and moving about: 2,171 casts, no illegal change of state, no broken numbers, no browser errors.
- **The catch**: all 72 fish that are held up or lie beside the boat stay inside the picture with the tail in view, at four sizes from the smallest to the largest the game makes, each turned three ways: 864 views at 1920×970, none cut off. The `frame` test repeats this with up to fifteen of them at 1280×720, 1280×1024, 2560×1080 and 820×1100. Five giants of record size, up to 13.5 m, also fit when they hang from the crane.
- **Cost**: one step of the simulation takes 30 to 60 microseconds, against 14 for the old fight, and there are 120 a second. Weeds, drift and boils take 0.03 ms a frame, birds and animals 0.09.
- **Frame rate** at 2560×1440 on High, the last release against this one, each the mean of two alternating runs on an RTX 5070 Ti:

  | Scene | Before | Now |
  | --- | --- | --- |
  | Dock | 278 | 255 |
  | Helm, moving | 239 | 212 |
  | Chase view, moving | 254 | 258 |
  | Rod on deck | 281 | 271 |
  | Thunderstorm | 298 | 280 |
  | Night | 319 | 298 |

  That is about 6% slower on average. One run over twelve scenes: High 238 to 326 fps, the slowest 1% of frames 4.4 to 6.5 ms; Ultra 230 to 292 fps, 4.7 to 8.2 ms. Under water it is about twice as fast. All of this was measured just before the last change, which only moves the camera for very large catches.
- **Hitches**: the first look at the rod used to stop the picture for 108 ms, and each new kind of fish for 15 to 40. Both are now prepared behind the loading card, and the worst frame while playing was 19 ms. In exchange the game opens 0.9 s later here (5.5 s against 4.6, starting the browser included).
- **Memory** over eight trips through all six regions: 393, 399, 408, 408, 409, 407, 407 and 408 MB, with 602 geometries and 70 or 71 textures throughout. The last release levelled off at 389 MB.
- **Vulkan**: weeds, the lure camera, a fight, a catch and a storm at night in all six regions rendered without errors.

### Earlier measurements that still hold

- **The line and the boat.** 432 stances to a boat: six places on deck, fish at 24 bearings and three distances. Stances in which a tight line passed through some part of the boat:

  | Boat | Before | Now |
  | --- | --- | --- |
  | Aluminum 640 | 59 | 1 |
  | Pontoon | 115 | 2 |
  | Offshore 32 | 156 | 3 |
  | Ironside crane boat | 206 | 4 |

  The other five have 0 to 3 now; the counts change by a few from run to run. In 288 fights started from every side of all nine boats, no fish entered a hull, all could be landed, and they took as long as before. So could 48 more hooked from the dock and from the crane boat lying at it.
- **Casting**: with a perfect cast, lures land within half a metre of the number on the meter. The rod reaches the back of its swing at about 2 radians, and the lure leaves 0.13 to 0.17 seconds after the button is let go.
- **Hands**: the wrist never bends more than 46 degrees in any pose, on the move included. Finger and thumb stay within 4 mm of the crank knob all the way round. On eleven held fish from 17 to 111 cm the nearest finger was within 5 mm of the skin, and no part of a hand sank more than 8 mm into a fish at any turn.
- **The detailed fish** takes about 15 ms to build, spread over about nine frames of the fight. The longest frame at a bite was 17 to 21 ms in twelve bites, against 4 to 20 ms before. Both versions also had a single frame of 55 to 72 ms now and then. Sixteen catches in a row left nothing extra in memory. The game opens about a quarter of a second later than it did (3.2 s against 3.0 here).
- **Rain**, heavy, as rendered outside the browser. Spikiness is the kurtosis of the signal; steady noise scores 3:

  | | Before | Now |
  | --- | --- | --- |
  | Spikiness | 2.7 | 6.9 |
  | Likeness of the two ears (1 is identical) | 1.00 | 0.56 |
  | Loudest to quietest tenth of a second | 0.4 dB | 4.7 dB |

- **Frame rate** at 2560×1440 on High before and after all of this, each the mean of two alternating runs with the card idle. The first six rows were taken before the last fixes to fish near docks:

  | Scene | Before | After |
  | --- | --- | --- |
  | Dock | 303 | 291 |
  | Helm, moving | 285 | 277 |
  | Chase view, moving | 289 | 289 |
  | Rod on deck | 323 | 312 |
  | Thunderstorm | 334 | 320 |
  | Night | 345 | 337 |
  | A fight, from the bite | 358 | 348 |
  | A catch held up | 428 | 398 |

  One run of the finished build over all eleven scenes: High 293 to 401 fps, slowest 1% of frames 2.9 to 5.3 ms; Ultra 260 to 339 fps, 3.4 to 7.7 ms.
- **Frame rate** at 2560×1440 on High before and after the raids and new bows, each the mean of two alternating runs with the card idle: dock 326 and 323, helm moving 306 and 311, chase moving 321 and 318, rod on deck 353 and 347, thunderstorm 366 and 358, night 379 and 380 fps. In a full raid in real time with a fish on the line, 3 of 3919 frames took longer than 25 ms, the worst 50 ms.
- **Raids**: 13 blows in 63 seconds took 12.5% off the hull. In the runs on four boats no part of the monster passed through a hull. The first visit's knock does no damage.
- **Models**: rays fired at the front of all nine hulls found no holes. The same check found faults on every boat in the build before.
- **The Mythical fight**: it broke away after 79 seconds the first time, and was landed after 137 seconds from the Aluminum 640 and 86 from the crane boat.
- **The crane boat** reaches 64 mph, takes 4.1 s to 80% of that and turns in a radius of 84 m. A hammerhead was ready to lift in 34 seconds from it, against 85 from the Offshore 32. The autopilot finished two courses inside the target time and the slalom in 70 s against 62.
- **Frame rate** at 2560×1440 on High before and after this work, each the mean of two alternating runs:

  | Scene | Before | After |
  | --- | --- | --- |
  | Dock | 271 | 260 |
  | Helm, moving | 249 | 254 |
  | Chase view, moving | 271 | 268 |
  | Rod on deck | 301 | 322 |
  | Thunderstorm | 303 | 331 |
  | Night | 333 | 323 |

  Runs of the same version differ by up to 20%, so none of these differences mean anything. With the monster at the surface the frame rate was 285, against 349 without it.
- **Boats** before and after the rebuild of the hulls, on open water. The turn is held for four seconds at full throttle:

  | Boat | Before, mph | Now, mph | 80% of top speed | Turn radius |
  | --- | --- | --- | --- | --- |
  | Aluminum 640 | 25 | 62 | 3.7 s | 33 m |
  | Fishing kayak | 7 | 9 | 1.9 s | 4 m |
  | Largemouth Pro | 65 | 86 | 3.8 s | 57 m |
  | Pontoon | 31 | 50 | 4.1 s | 37 m |
  | Riptide 95 | 95 | 120 | 4.1 s | 180 m |
  | Offshore 32 | 52 | 76 | 4.1 s | 111 m |
  | Delta airboat | 47 | 70 | 3.4 s | 31 m |
  | Volt hydrofoil | 82 | 105 | 3.8 s | 156 m |

- **Frame rate** at 2560×1440 on High, RTX 5070 Ti, uncapped, before and after the new boats and wake. Each figure is the mean of two alternating runs, taken just before fish painting was put off at speed:

  | Scene | Before | After |
  | --- | --- | --- |
  | Dock | 261 | 258 |
  | Helm, moving | 232 | 246 |
  | Chase view, moving | 237 | 235 |
  | Rod on deck | 242 | 273 |

- **Stutter**: a 26-second run at up to 120 mph had 46 frames slower than 18 ms, the worst 88 ms, before fish painting was put off at speed. Afterwards it had one, the first frame of the test.
- **Frame rate** earlier the same day, before and after the new rod, spray and landing. Each figure is the mean of three alternating runs, with a web browser using some of the card:

  | Scene | Before | After |
  | --- | --- | --- |
  | Dock | 295 | 272 |
  | Helm, moving | 257 | 254 |
  | Chase view, moving | 252 | 257 |
  | Rod on deck | 306 | 300 |

- A marlin's leap with both splashes ran at 244 to 290 fps. The slowest single frame was 21 ms, on the first leap only.
- Measured earlier the same day, before the new landing: High 246 to 357 fps across eleven scenes, Ultra 204 to 268 fps in Blackpine. The build all this work started from averaged 314 fps in four scenes against 269 then, so the added detail cost about 14%.
- With other programs using 40 to 90% of the card, High fell to between 100 and 280 fps.
- 96 changes of rod and reel and 60 large splashes left memory unchanged.
- **Courses** can be finished inside the new target times (50, 62 and 38 s) by a simple autopilot in the five boats tested, except the slalom in the Offshore 32. There it steered into the clock tower, backed off twice and took 65 s.
- All six regions with a boat at speed, and a full landing of the largest legend, also rendered without errors through Vulkan.

## Not done

- **Terrain does not stream.** Each region is built whole in two to four seconds behind a loading card.
- **Regions share a layout.** The marina, the nine older landmarks and the largest islands sit in much the same places; terrain shape, the nine newer landmarks, structures, plants and light differ.
- **The line ignores small parts.** It goes round the hull, cabin, posts, roof, motors, crane and fan cage, but not cleats, antennas or stowed rods. In about one stance in 250, nearly always from the bow to a fish straight behind the stern, a stretch of it still touches something. On the Beast Catcher it is about one in 14: where the rod itself is held into the console or the net drum.
- **Sonar** has 2D and side scan. Forward-facing and 3D mapping are missing.
- **Only Blackpine has a full clue trail.** The other regions have a journal page and their legend.
- **Fish in the same water do not hunt each other.** They notice boils, but a pike will not chase the perch beside it.
- **Weeds, currents and trees are the same for everyone.** They come from the region, not from the season.
- **Competition** is turn-based on one computer. There are no computer-controlled rivals.
- **Rendering**: no cascaded shadow maps, temporal anti-aliasing or WebGPU path. The mountains more than two kilometres away have painted forests, not trees.
- **Only the Undertow's head avoids land.** Its tail can drag across a sandbar or the edge of an island if a fight goes close to one.
- **Jäger's arms pass through each other** and, for a moment now and then, through the edge of a roof or the side of a boat: fewer than 2 in 1000 of the points checked.
- **The net passes through small things** on a beast, such as the dead tree on the Angler's island, its stalk and old harpoons.
- **Not tested**: Windows and DirectX (checked through OpenGL and Vulkan on Linux only), a physical gamepad (the standard interface was simulated), midrange graphics cards, sessions of several hours, how the game feels to a new player, and how any of the sound really sounds: it was measured, not heard. The engines in particular were judged by their spectra only.

## Next steps

1. Watch someone new play the first ten minutes. Tune the bite and the first fights in `data/fishing.json`; nothing else has to change.
2. Give Glacier Peak and Stormbreak their own marina and landmark layout in `layout()` (`03-terrain.js`).
3. Add a clue trail to one more region, using `trail` and `plantClues()` in `19-secrets.js` as the pattern.
4. Play it on a Windows computer with a midrange graphics card, look at how long the loading card stays (the new sky and ground shaders are long, and DirectX translates slowly), and adjust the Medium preset.
5. Something for the Ragnarok rod (`rod` 9) and the star-iron cable. The whale, the only World class creature so far, is caught with the net and needs neither.
