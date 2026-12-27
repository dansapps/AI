# Horror game

![5 AM Horror: splitting wood in the evening, then a stranger at the truck window who is not what he seems](docs/demo.webp)

A first-person horror game set in a dense forest. You spend an evening in a cabin: split wood, light the fire, fall asleep on the couch. At 5 AM something outside breaks a branch, somebody says hello, and you know you have to get out of here.

There is one way out: your truck. It does not start, and a friendly man knocks on the window and asks for directions. Be nice to him. Somebody has taken the battery and the fuel, and the gate is locked. What you need is out there in the forest, and so is he. Every time you meet him there is a little less of him left.

You cannot fight what he turns into. It hears you, it sees your flashlight, and it can run as fast as you. Listen for the woodpecker, stay quiet, break its line of sight and hide.

## Play it

Open `index.html` in this folder with Chrome, Edge, Brave or Firefox on a computer. It is the newest version, and there is nothing to install. Every version is also kept in `builds/`.

| Do this | With |
| --- | --- |
| Move | W A S D, or the arrow keys |
| Look | Mouse |
| Sprint | Hold Shift while going forward |
| Crouch or stand | C |
| Ease a door open to peek | Hold E, or the left mouse button |
| Throw it open | Tap E, or click |
| Ease it shut, or slam it | Hold or tap Q, or the right mouse button |
| Take, read, search, get in, or lie down | E, or click |
| Swing the axe | Hold E to raise it, let go to strike |
| Fit the battery, pour the fuel, push the gate, turn the key | Hold E |
| Drive | W |
| Say something when somebody talks to you | 1, 2, 3 or 4, or say nothing |
| Lay a log on the fire, or strike a match | Tap E, or hold it |
| Put a note back, or get out | E, Q, or walk away |
| Flashlight on or off | F |
| Put in spare batteries | R |
| Open or fold the map, once you have taken it from the wall by the door | M |
| Look at what you carry | Hold Tab, or I |
| Pause and let go of the mouse, or start over from 5 AM | Esc |
| Test panel with live numbers | T |
| Step through battery levels, while the test panel is open | B |
| Play the forest's next trick, while the test panel is open | N |
| Play the mimic's next voice or sound, while the test panel is open | V |
| Take the hiker one stage further, while the test panel is open | H |

## Change it

You need [Node.js](https://nodejs.org) 22 or newer. The page starts from `game.html`; `index.html` is the finished game and is written by the release.

```
npm install        once
npm run dev        play while you edit; the page reloads by itself
npm test           fast checks of the rules (speeds, collisions, config)
npm run build      make dist/index.html
npm run play       play the build with real key presses in Chrome: everything in the cabin, the whole evening, nights with the mimic, talks with it, the places in the forest, the way out, then ten random minutes
npm run mimic      build and play the mimic's own test page, in dist-mimic/
npm run forest     the same for the forest's tricks and voices, in dist-tricks/
npm run build:escape    build a page that starts beside the truck with everything in your hands, in dist-escape/
npm run viewer     build a page to look at the mimic in both its forms, in dist-viewer/
npm run release 0.12.0   test, build, save builds/horror-game-v0.12.0.html and make it index.html
```

Most tuning needs no code. Speeds, stamina, the flashlight, the door, distances, sound levels, the look of the evening and the night, the fire, the notes, where each item lies, every moment of the story, the truck, and what the mimic hears, sees and dares are in `src/config/*.json`, with the units written at the top of each file.

## Versions

Every script has a version line at the top. `npm run release` raises it in the scripts that changed since the last release and leaves the others alone, so the number tells you when a script last changed. `builds/versions.json` lists them all, `CHANGELOG.md` says what changed, and git has a tag for each version, so any older copy can be brought back:

```
git show v0.1.0:src/player/Locomotion.js
```

`DEV_STATE.md` has the architecture, what works, known problems and the next steps. Licences are in `CREDITS.md`.
