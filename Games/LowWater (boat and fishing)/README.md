# LOWWATER

![LowWater: across the lake at 70 mph, then a fight with a yellowfin tuna](docs/demo.webp)

A first-person fishing and boating adventure for a desktop browser. Start on a dock at sunrise, take a boat anywhere on the water, stop where it looks promising, walk to the bow and cast. Something large lives near the drowned clock tower.

## Play

**Windows, Mac or Linux:** copy `index.html` to the computer and double-click it. That one file is the whole game. Use Chrome, Edge or another Chromium-based browser; if it opens in something else, right-click the file and choose **Open with**.

Nothing needs to be installed and the game never goes online. You need a mouse, a keyboard and WebGL 2. A standard gamepad also works.

On Linux, `bash play.sh` finds a suitable browser for you. `bash play.sh --serve` hosts the game on this computer only, which helps if a browser restricts local files.

## The first five minutes

1. Choose **New Career**, then **Career**.
2. Press **E** to board, **E** again to take the helm, and **X** to start the engine.
3. Drive with **W A S D**. Follow the marker to Bellmouth Cove.
4. Press **G** to anchor. Once the boat slows, press **X** for quiet fishing, then **E** to stand up and walk to the bow.
5. Press **1** for the rod. Hold the left mouse button to draw the rod back and let go to cast. The meter shows how far it will go; **let go in the gold** for a perfect cast.
6. Hold the left button to reel. For carp and catfish, stop winding at the first tap. **Wait until the fish pulls the line away, then press the right button** to set the hook.
7. Let the fish run when it wants to and reel when it rests. Keep the tension between the two marks on the bar. **When it jumps, let go of both buttons.**
8. When the fish lies tired alongside, **hold the right mouse button** (or **F**) to load the rod. **Let go while the marker is in the gold** to heave it out of the water.

In **Settings → Sound** you can adjust the engines, water and wildlife, fishing cues, boat radio and ambient score separately. Try lowering the engines if you want to hear the first tap while the motor is running.

[CONTROLS.md](CONTROLS.md) lists every key and the gamepad layout.

## What is in it

- **Six regions**: a flooded mountain valley, an alpine lake, a cypress swamp, a sandstone canyon, a stormy coast and a volcanic deep. Each is over three kilometres across, up to 130 metres deep in the middle (250 in the Abyss), with a wide open centre and a dozen or two islands round the rim.
- **108 landmarks, eighteen to a region**, and a journal that writes each of them down when you come near: the day and the hour, a photograph taken at that moment, and what happened there. Finding all of them in one water pays a prize.
- **Ten boats**, from a paddled kayak to a 120 mph twin-engine sport boat, a hydrofoil, a 42-foot work boat with a crane and a 72-foot ship with a net for monsters. The motorboats have a centre console, and most have a hardtop. They climb onto plane, lean into turns and leave a real wake.
- **76 species** with their own shapes and markings, and nine temperaments. Bass wait in the weeds for something fast; carp want a quiet cast and a bait left alone; tarpon spend the fight in the air.
- **Fish that make up their own minds.** No dice decide a bite. Each one weighs your lure, how you work it, the light, the water and the weather against how much you have frightened it, and it remembers a lure it has seen too often.
- **Water that keeps its secrets.** You can see a few metres down, and below that it only gets darker.
- **Water worth reading**: weed beds, fallen trees, drop-offs, currents, gusts, clear and muddy water, a barometer that falls before a storm, and baitfish that boil at the surface with gulls over them.
- **Tackle with trade-offs.** Braid feels every touch but fish see it and rock cuts it. Mono forgives mistakes and softens the hookset. No piece is simply better than another.
- **Legendary fish**: hammerheads, great whites and other sharks, marlin, giant sturgeon and more. Each needs a big enough rod. On a smaller one the line breaks, and the game says which rod to use.
- **Four great creatures and one lake.** Two are Mythical: they come up under a boat that lies still over deep water, and lose patience in the end and attack it. The third, of the Storm class, waits for you to come to it. The fourth, of the World class, watches first.
  - **The Undertow**, a sea serpent, shows itself first as a long dark shape far down. It only takes a lure from the Titan rod or a bigger one, always gets away the first time, and tows and rocks the boat while it fights. Now and then it bursts out of the water with the small fish that was just nibbling at your lure.
  - **Jäger**, a squid of 68 metres and 700 tonnes, is its rival. About every eight minutes you can see its arms far off, as high as a house, dragging a great white or another big shark out of the water and then under. Its head never shows. When it comes to your boat it first circles thirty metres down in the dark, and all you can make out is one glowing eye. Then it wraps its arms round her and tries to take her down. To hook it you need the heaviest tackle. It fights in six stages, each of which asks for something else, and it gets away twice before it can be landed.
  - **The Angler**, 86 metres long, only comes at night. The first time it looks like a small island far off that is on no chart. Sail to it, and the island sinks and a mouth opens under your boat. After that it carries a blue light over the water, and whoever goes too close is chased. Once you have met it twice it can be beaten with a Storm class rod. Then it lies on its side at the surface, far too big for any line to lift.
  - **The sperm whale**, 136 metres long and covered in scars, gives one sign only: a line at the top of the screen. For three minutes after that nothing else in the lake dares to move. The second time you see it breathe, far off, a column of water thirty metres high. From the third time on it bursts out of the water, rams the boat and slides through under her, and circles far out before it comes again. No line holds it.
  - Now and then the Undertow and Jäger fight each other. The winner rules the lake for a while and comes more often.
- **The Ironside**, a boat with a huge crane that you can sit in and fish with: a heavy hook for one big fish, or a basket that comes up with a whole shoal of small ones. Big fish also tire sooner from its deck, and one key press winches them clear of the water.
- **The Beast Catcher**, a ship for what is too big to lift. A launcher in her bow throws a net of a hundred metres by four rockets. It comes down over the beast, is drawn shut round it, and the winches bring it alongside. A beaten Angler lies still for that; the whale drags the ship about for a minute first. She costs $100,000.
- **A radio on every boat.** Five stations make up their music as they go, so no song comes twice, and you can add music files of your own.
- **Birds and beasts**: gulls, ducks, herons, eagles that fish, deer at the water's edge, alligators in the swamp and dolphins off the coast.
- **Landing by hand** on every other boat: small fish swing aboard on the line and are held up in both hands, close enough to count the scales; big ones take two or three heaves, then leap clear of the water and crash back.
- **A line that behaves like one**: it bends over the rail and round the cabin, and a tired fish is led round the hull to your side.
- **Six local legends** that appear only in the right place and conditions, and fight in rounds.
- **Weather, seasons, and day and night** that change the water, the light and the bite. Clouds have real bodies: they glow at sunset, drift, throw their shadow on forests and mountains, and are mirrored by calm water and by the paint of your boat. In a thunderstorm bolts strike the hills, and the thunder takes as long to reach you as it should.
- **Sound made on the spot**, without a single recording: seven different engines, waves that knock and gurgle under a boat at rest, wind, leaves, crickets and frogs by night, rain that patters on the water and drums on the hardtop.
- **The sixth hour**, a trail of six clues around the flooded town.
- **Salvage** adrift in every region: crates, tackle boxes and messages in bottles.
- **Career progress** through 50 levels with 21 equipment and boat rewards, a lodge with trophies and an aquarium in which everything you keep swims about, the four monsters included, races, and turn-based local competition.
- **Seven ways to play**: Career, Arcade, Simulation, Legend Hunter, Free Exploration, Boat Challenges and Local Competition.

## Saves

Careers save by themselves into three slots in the browser. The browser ties them to the address you opened, so the file and `--serve` versions keep separate saves. Moving `index.html` to another folder, or clearing the browser's site data, starts you with empty slots. Use **Settings → Save slots → Export** for a backup.

Free Exploration, Boat Challenges and Local Competition are not saved.

## If it runs slowly

The first time it runs, the game lowers its graphics preset by itself if the picture is not smooth. After that it goes on watching: when the computer cannot keep up for a while it draws a little less, and it goes back up once there is time for it. **Settings → Keep it smooth by itself** turns that off. To change it, open **Settings → Graphics preset**, or lower **Resolution scale**. F3 shows the frame rate. If it is slow on every preset, check that the browser has hardware (graphics) acceleration switched on.

Measured on an RTX 5070 Ti at 2560×1440 with the frame cap off and nothing else using the card:

| Preset | Average | Slowest 1% of frames |
| --- | --- | --- |
| High, fifteen scenes in all six regions, three with a monster at the boat | 167 to 363 fps | 4.6 to 12 ms (60 fps needs 16.7) |
| Ultra, the same scenes | 133 to 307 fps | 5.5 to 19 ms |

In the first seconds after the start it is slower, because sounds are still being prepared. The longest single frame took 73 ms, once, right after changing region. Changing region takes about two seconds. No midrange card has been measured.

## Change it

**How the fishing plays** is set by one file of numbers, [data/fishing.json](data/fishing.json): fish, tackle, bites and fights. [data/README.md](data/README.md) explains it. After a change, check it and rebuild:

```bash
node tools/fishsim.cjs --check
```
```bash
python3 build.py
```

Everything else is in `src/`. The rules of the fishing are in `sim/`, apart from the graphics, and can be run without a browser.

[DEVELOPMENT.md](DEVELOPMENT.md) explains the code, the tests and what is still missing. [ASSET-LICENSES.md](ASSET-LICENSES.md) covers the library and fonts.
