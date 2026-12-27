# Kestrel • progress

## Version 2, 26 December 2026

Combat missions, a new mountain landscape and a new renderer for everything. See [README](README.md) for playing and [DEVELOPMENT](DEVELOPMENT.md) for how it is built.

| Check | Result |
| --- | --- |
| Missions | A test pilot using the normal inputs finished First Light, Gorge Run and No One Left on Recruit and reached wave 6 of Last Stand on Veteran, on the single file opened from disk. [Log](evidence/missions.txt) |
| Combat controls | Every mouse and keyboard control through real events, in Brave. [Log](evidence/controls.txt) |
| Flight model | Unchanged. All physics tests pass, and the recorded circuit lands and lifts off as before. |
| Free flight, world fixture | Both browser tests pass after they were taught the new title screen. |
| Frame time | Depot fight for 14 s in Brave, headless, 2560 x 1440, High, RTX 5070 Ti: 16.7 ms median, 16.8 ms at the 99th percentile with a 60 Hz limit. Work on the graphics card 8.7 ms median, 14.1 ms at the 99th percentile. JS heap 179 MB. |
| Start | 5 s from disk in Brave until the title screen |

Pictures: [title](evidence/title.jpg), [gorge](evidence/gorge.jpg), [storm](evidence/storm.jpg), [depot](evidence/depot.jpg).

Not checked: how it feels in a hand and how it sounds (the sound was only computed, never heard), a real gamepad in the missions, Windows, other graphics cards, touch screens in the missions. The missions need a mouse, a keyboard or a gamepad.

# Version 1: the flight simulator

## What runs

1. **First flight** — Strict TypeScript, 120 Hz rigid body, actuator-only assistance, governor, blade-element disk and dynamic inflow, trim solver, four skid probes, structures, water and clearance checks. Practice Lake includes an airfield and two pads. First tests exposed creep and a trim solve contaminated by contact. Added bristle friction and solved clear of the ground before placing the aircraft on the pad.
2. **Real places** — Processed 49 official MassGIS archives and a USGS height crop. Inspected the mosaic and flew Wachusett at 032°. The optional Cesium integration shares the Three.js renderer and uses ECEF tile transforms, origin changes and immutable height grids. See [model notes](MODEL.md).
3. **Presentation** — Original lofted H41, skids, rotor head, cockpit, animated controls, four views, Web Audio and three lighting presets. Added a masked reservoir surface, fixed a pillar across the pilot sightline, reframed the tail on phones, cleared the pad approaches and corrected the globe's tile order. Limited the full-stick assisted demand after long inputs overpowered the leveling loop.
4. **Delivery** — Vite static build, locally bundled runtime assets, tests, replay, CSV, notices and deployment instructions. Run from this directory using the [README](README.md).

## Verification

| Check | Result |
| --- | --- |
| Manual trim, 100 m over flat datum | Both initial accelerations below 0.00001 in SI units. 13.226 kN, 197.225 kW, 400 RPM. Normalized longitudinal 0, lateral 0.07064, pedal 0.36977, collective 0.58258. Left bank 2.62°. |
| Cruise and hold | 45 kt start, +0.141 m vertical change in 60 s. Calm hold 30 s max horizontal 0.0013 m and vertical 0.00001 m. Pilot override passed. |
| Manual collective after 0.6 s | Fixed pedal gave 15.47 kN, 398.04 RPM, 4.689 kN·m, right yaw 0.395°. Left pedal reversed yaw. Sustained overload reached 351.9 RPM. |
| Airflow | Near / far hover power at equal density 175.06 / 197.22 kW. Smooth 0–40 kt sweep. 20 kt headwind and forward flight produced equal modeled power. |
| Contacts | Parked 60 s with lever down, 1.18 mm lateral displacement. Two contacts before four on both level and 8% slope. Hard impact, water strike and restart passed. |
| Determinism | Seeded 60 s replay at 30, 60 and 144 Hz gave zero measured position and attitude divergence. ECEF round trip passed. |
| Browser | Built root and subpath, no external local requests, input, audio unlock, resize, fullscreen, focus loss, pause/resume, keyboard reset, synthetic gamepad disconnect, missing token and offline fallback passed. |
| Circuit | Controlled display clock, 1366 × 768 production Chromium. Virtual gamepad and H input through normal application controls. Peak 40.68 kt, bank 8.21°, 0.58 m/s touchdown within 0.05 m of pad center, subsequent liftoff. Inspected low, side, chase, pilot and landing frames. The last cosmetic change added mounting geometry under the pedals. |

[Physics log](evidence/physics.txt) · [Circuit CSV](evidence/flight.csv) · [Input recording](evidence/route.json) · [Browser log](evidence/circuit-browser.txt) · [Smoke tests](evidence/smoke.txt)

## Known limitations and next tests

- No live ion credentials. The SDK fixture exercised terrain and image loading, building denial, rejected transitions and recovery. The six world starts, actual OSM layer, long-distance network behavior and quota consumption remain unverified. Next, fly the Boston preset and at least two 3 km origin transitions with an approved token. Check water-mask availability at coastlines and limit request density if necessary.
- Recheck integrated GPUs, physical joysticks, touchscreen input and non-Chromium browsers. Device calibration and touch mappings are implemented. Only virtual controllers and desktop hardware have been exercised. Audio unlock was tested programmatically.
- Trees and streamed structures are visual. Unknown lakes may be missed where masks are unavailable. Practice structures use simple safety volumes. The survey's approximate water line and imagery can disagree with elevation. Do not rely on rooftop contact. Vortex-ring behavior is approximate. Autorotation and optional Google sightseeing are omitted.

## Performance

[Frame and heap samples](evidence/performance.csv) cover six production runs of 60, 270, 100, 60, 80 and 30 seconds on the same Practice Lake cruise route. Tests used headless Chromium 159, Linux, hardware ANGLE OpenGL ES on an NVIDIA RTX 5070 Ti, 1920 × 1080, Auto and one-times pixel ratio. The runs span tuning iterations, with periodic one-second R resets on long runs. The 600 seconds of sampling exclude time spent holding R. 36,161 animation frames including reset intervals were measured. Each run ended at a 16.7 ms median, with 16.7–16.8 ms p95. JS heap ranged from 125 to 138 MiB and ended each run at 125–127 MiB. These are animation callback intervals and JS allocations, not direct GPU render time or total process memory.

Several benchmark processes were terminated or lost the browser before ten uninterrupted minutes. The longest percentile series lasted 270 seconds. A continuous ten-minute soak and a one-hour global flight remain open. Run `npm run benchmark` on an uninterrupted host and compare against the CSV.
