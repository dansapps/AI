# Night Relay: Glasswater Run

![Night Relay: chasing rivals through the rain from the driver's seat](docs/demo.webp)

A first-person espionage race for desktop browsers. Six cars, 8.4 km of storm-lit coast, and one rival's clearance to steal on the way.

TypeScript, Vite, Three.js and WebGL 2. Everything it needs is local. No login, CDN or service at run time.

## Play

Double-click `NightRelay.html`. That one file is the whole game, 31 MB with every car, sound and song inside. It needs no server, no internet and no other file, so you can copy it anywhere.

Use a current Chrome, Edge or Brave with hardware acceleration on.

The browser keeps your settings and best times. They stay when you replace or move the file. A game opened from a web address has its own, separate ones.

## Commands

Requires Node 22.12 or newer. `.npmrc` turns off bin links so installs also work on network shares without symlinks.

| Task | Command |
| --- | --- |
| Install pinned dependencies | `npm ci` |
| Development server | `npm run dev` |
| Type-check, build `dist/` and pack it into `NightRelay.html` | `npm run build` |
| Serve `dist/`, the same game as separate files for a web server | `npm run preview` |
| Simulation tests | `npm test` |
| Browser tests on `NightRelay.html` (needs Chrome) | `npm run test:browser` |
| 24 seeded AI-only races | `npm run races` |
| Does the field stay with a leading player? 40 races per case | `npm run chase` |
| 60-second performance measurement | `npm run perf` |
| Retake captures, with the clip | `CLIP=14 npm run captures` |
| Rebuild baked occlusion and sound effects | `npm run assets` |
| Rebuild the six cars and wheels (needs Blender 5.3, about 30 seconds) | `npm run cars` |

## Controls

Every action can be rebound in Settings, for keyboard and controller. There is also a layout with arrows to drive and all gadgets under one hand, and a one-button defense mode.

| Action | Keyboard | Controller |
| --- | --- | --- |
| Accelerate, brake or reverse | W, S | RT, LT |
| Steer | A, D | Left stick |
| Handbrake | Space | B |
| Signal reader (hold) | E | RB |
| Induction pulse | F | X |
| Echo decoy | Q | LB |
| Oil slick | T | D-pad left |
| Directional shield | R | Y |
| Overdrive (hold) | Shift | A |
| Borrowed clearance | C | D-pad up |
| Thermal visor | V | D-pad right |
| Wiper mode | X | Unassigned |
| Manual aero brake | Z | D-pad down |
| Next target | G | View |
| Look around | Drag the mouse | Right stick |
| Look back | Tab | Right stick press |
| Recover (hold one second) | Backspace | Left stick press |
| Pause | Esc | Menu |

## How a race works

- Finishing first wins, whatever else happens.
- The contract needs a recorded clearance and a top three finish. Hold the reader within 35 m of a steady rival for 1.5 seconds.
- A recording gives one pass. Spend it on the express road at the harbor split, or to break a lock. Spending it never erases the recording.
- Overdrive, pulse, oil, decoy, shield and visor share one 100-unit charge.
- An oil slick catches a car up to two seconds behind you. It takes half the grip and most of the drive from each tire that touches it for 1.6 seconds, which costs a few car lengths. Rain washes it away in 9 seconds; it lasts 14 in the tunnel. Rivals flash amber at the tail for 0.7 seconds before they drop theirs.
- The list on the left shows every gadget, its key and its state. A row lights up while using it would help. Turn it off under Settings, View.
- Rivals follow the same physics, energy and pass rules as you.
- Taking the lead does not end the fight. Rivals you have passed sit in your slipstream to save charge, then take turns trying to slingshot past. They drive closer to the limit to do it, but get no extra grip, power or charge. To race without this, turn off Settings, Driving, Keep the field together.

## If the picture stops

The game keeps a small problem log in the browser. Nothing is sent anywhere.

- If the graphics card drops the picture, the race is saved. **Continue the race** reloads the page and puts you back on the same moment, paused.
- If the browser stops drawing for more than 1.5 seconds, the race pauses and says so.
- An error in sound, overlay or events is logged and skipped. An error in the race or the picture shows a message with Restart.

**Settings > View > Problem log > Save report** writes `night-relay-report.json` with the log, the graphics driver name and the inputs of the last race. That is enough to replay it with F6 in development mode.

## Tuning

`src/data/tuning.json` holds vehicle, device, combat, difficulty, driver and weather values. It is checked at startup, and a bad value stops the game with a list of what to fix. The route is authored in `src/track/TrackGraph.ts`. After changing the vehicle, run `npm test` and `node scripts/pace.ts`.

How hard rivals chase a leading player is set per difficulty in `chase`. Check a change with `npm run chase`, which races stand-in players of known speed with the chase off and on.

| Value | Meaning |
| --- | --- |
| `limit` | Slowest and fastest driver's pace at full effort, where 1 is the clean reference lap. Above about 1.04 they start to hit walls. |
| `effort` | Cap on effort, 0 to 1 |
| `gap`, `spread` | Seconds the nearest hunter keeps to you, and the extra for each one behind it |
| `charge` | Battery needed before a passing move |
| `strike`, `rest` | Seconds a move may last without gaining, and the pause before the next |
| `resist` | Effort while you are alongside, before you are through |
| `settle` | How fast a rival eases off after passing you |
| `sprint` | Meters before the finish where nearby hunters go all in |

## Development tools

Add `?dev=1` to the address, also when the game is opened as a file.

| Key | Tool |
| --- | --- |
| Backquote | Live telemetry: AI plans, GPU cost per pass, pacing assistance |
| F2 | Free camera (I, K, J, L, U, O; Shift for speed) |
| F4, F6 | Save a run as an input recording, load one and replay it |

## Where things are

| Folder | Owns |
| --- | --- |
| `src/index.html`, `scripts/pack.ts` | The page, and the step that turns the build into one file |
| `src/sim` | Fixed 120 Hz world: chassis, contacts, equipment, race rules |
| `src/ai` | Rival drivers |
| `src/track` | Road graph, racing line, speed profile |
| `src/render` | World, cars, cockpit, glass, mirrors, effects, post-processing |
| `art` | Blender scripts for the cars: surfaces in `forms.py`, details per car in `cars.py`, export in `export.py` |
| `src/audio` | Buses, telemetry-driven effects, the supplied score module |
| `src/app`, `src/ui`, `src/input`, `src/core` | Game flow, menus, input, settings, shared helpers |
| `tests`, `scripts` | Checks, measurements, asset builders |
| `captures`, `reports` | Output from the running game and its tests |

See [docs/ASSETS.md](docs/ASSETS.md) for asset origins and [docs/TESTING.md](docs/TESTING.md) for what was measured and what was not.
