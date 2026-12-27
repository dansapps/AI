# NIGHT RELAY
## Master build prompt for a first-person 3D espionage racer

Act as the lead gameplay engineer, vehicle dynamics programmer, technical artist, environment artist, AI programmer and audio implementer on this project. Build the playable game in the working directory. If the folder contains this brief and companion audio, preserve those files when creating the project. Write the source, author the assets, run the project, inspect real gameplay captures, fix problems, and leave a reproducible build. Make implementation decisions independently. Keep an **original** fiction, vehicle design, routes, interface, sounds and visual identity throughout.

Your target is the experience of driving a high-end concept car in an espionage action film. I want to feel the tires load up on a wet bend, see a rival fill the mirror, reach for a switch on the wheel and hear the soundtrack explode as the attack begins. The experience should be accessible to someone who enjoys arcade racers and has never played a driving simulator.

**Prioritize, in order, the feel of driving, the view from the driver's seat, opponents worth racing, the spy gadgets, and the timing of combat and music.** Aim for AAA-quality art direction in a small, highly finished playable race. Spend detail where a driver sees it. Keep the first route playable through every milestone. Do not stop at a plan, cinematic, menu, tech demo, or graybox.

### 1. What the first minute should feel like

Open inside a left-hand-drive, graphite grand tourer at a rolling start on the rain-slick Glasswater coast. The starter button pulses softly. One press wakes the cluster, sweeps the needles and unfolds a small physical antenna behind the passenger-side glass. The car's nose rises as the player accelerates. Hand over control in under three seconds and let repeat players skip the sequence.

Five rival cars stretch out along three lanes. A pearl coupe with an amber aerial moves into the lane to your right. A bar on the right A-pillar fills as you match speed. Hold the scanner paddle. Its transmitter tone rises, the amber bar clicks solid and a green route briefly lights up on the dashboard map. You have borrowed the rival's clearance.

Now a dark fastback closes from behind. You see its split headlights in your actual mirror before a triangular amber warning appears on that side. The fastback commits to an attack. The heavy track hits, a rear lock indicator starts closing and a guarded switch flips up under your left thumb. Throw a decoy. Its paired red lights peel toward the other lane, the pursuer follows for a heartbeat, and you drive through the space it leaves. A rival who sees that trick twice may catch on.

Ahead, the express lane peels off above the harbor. Use the clearance to save time, or stay low in the tunnel and keep it as an emergency defense for the bridge. Both roads must be fun. All these moments must result from live inputs, AI, track geometry and game events. If the player overtakes early, misses a scan or evades an attack, let the story change. Never force a collision or take the wheel to stage a shot.

### 2. Product and engineering constraints

- Build for a desktop browser on Linux and Windows using TypeScript with strict checks, Vite, Three.js and WebGL 2. Provide an HTML entry point and a bundled local build. Use npm, pin mutually compatible dependency versions and commit a lockfile. Keep the real-time loop out of UI framework state.
- Target a desktop RTX 5070 Ti-class GPU for the high preset. Aim for 60 fps at 2560 × 1440 with a 1920 × 1080 balanced preset, scalable graphics and uncapped rendering as an option. These are test targets. Only claim results measured on the actual test hardware.
- Ship all runtime models, textures, shaders, fonts and sound locally. A local static server should be sufficient after the build. No login, paid API, CDN or external service at runtime. Retain existing user files. Keep real-world vehicle brands and third-party franchise assets out of the game.
- Use real 3D road geometry, grade, banking, suspension, depth, lighting, mirrors, rival cars and a full cabin. Every drivable surface must exist in world space. No scrolling road texture as a substitute for driving. Provide a development-only free camera to inspect the construction.
- Start with one complete point-to-point event, six cars including the player, a pre-race cockpit, a brief interactive tutorial, a finish screen, restart, pause, settings, and a separate time trial. A polished three-minute race is the production benchmark. Add other events only after meeting the quality gates below.

### 3. The race and the spy objective

The event is **Glasswater Run**. The primary goal is simple. Beat the field to the offshore transmission station. Position determines the racing result. The optional spy contract asks you to record a rival's clearance and finish in the top three. Award separate medals for race victory, completed contract and a clean run. Show the actual finish margin, best sector, successful defenses, overtakes, contact count and personal best. A missed scan must never invalidate a race victory.

Give each run one clearance slot. The scanner has unlimited attempts until the first success. A successful capture permanently marks the contract condition complete for this run. It also grants one electronic pass. Spending it never erases the evidence. The driver can use the pass at the express entrance or burn it to cancel a committed hostile lock. AI drivers also need a recorded pass to take the express lane. Do not allow both. If the pass is gone, keep ordinary countermeasures available. Show `RECORDED` and `PASS READY` as distinct states.

Teach by doing. Show a single short hint at the first genuine opportunity. Give the player a useful early scan window by placing the initial field close together, holding predictable lines for the first bend and preventing attacks for the first 15 seconds. Present prompts with the active input device's binding. Do not ask a new driver to read paragraphs at speed.

### 4. Art direction and the player car

Build an original hybrid grand tourer, the **Vesper R9**. A low, long hood frames the road between raised fender peaks. The cabin has a thin horizontal strip of satin alloy, tightly grained charcoal leather, dark woven composite, a knurled amber selector ring and a small number of ivory backlit labels. Its instruments use warm white for speed, cyan for available equipment, amber for a developing threat and red for imminent impact. Pair color with silhouette, motion or text.

- Model a complete near-field interior. Separate the steering rim, hub, spokes, paddles, switch guards, needles, vent vanes, A-pillars, mirrors, wipers and hands. Use millimeter-scale bevels on machined edges so highlights travel over them. Make glass, rubber, brushed metal, leather, paint and carbon fiber look different under the same moving light.
- Use a physically based metal/roughness pipeline. Provide correctly oriented normals, UVs with consistent texel density, tangent-space normal maps, packed occlusion/roughness/metalness, and deliberate roughness variation. Use sRGB for color and emissive textures and linear data for masks and normals. Check tone mapping and output conversion exactly once.
- Build a proper instrument binnacle with a recessed screen, analog power needle and bright, instantly readable speed. Embed the tactical display in the center stack. Put a small bearing strip in the mirror housing. Keep essential cues within a short glance of the road. Keep the wheel below the driver's sightline to the road, with the cluster visible through its upper opening.
- Animate a left and right gloved hand, wrists and forearms with a rig or constrained joints. Attach hands to grip sockets, solve elbow targets, limit wrist twist, and use thumb and finger poses on device triggers. Tie visible wheel angle to the steering rack with a reduced game-friendly rotation range. Add fingertip movement, switch travel and return springs. Eliminate clipping at full lock and under braking.
- Every highlighted control must operate the underlying simulated system. A thumb press compresses a button, the illuminated ring responds, the device fires and the ring reports cooldown. A failed command gives one specific reason such as `NO LOCK`, `CHARGING` or `PASS USED`. The animation never delays the underlying command.
- In the garage, let a mouse user look around, hover and click actual 3D switches using a camera ray and simple invisible pick colliders. Include a parked diagnostic mode to test gadgets against simulated contacts. While driving, direct hotkeys and controller buttons activate the same commands. Aiming at a tiny switch must always be optional.

### 5. Camera, glass, mirrors and environmental lighting

Use a stable driver's eye point just behind the wheel. Seat height, forward offset and field of view are adjustable. Start near 78 degrees **horizontal** at 16:9. If your engine uses vertical FOV, convert with `v = 2 atan(tan(h / 2) / aspect)` in radians. Preserve a playable composition on ultrawide monitors. Use an interior pass where necessary to prevent near-plane clipping, matching projection and motion across passes.

- Apply damped, small head movements from measured acceleration, brake load and lateral forces. Cap motion near 3 cm, pitch at 1.3 degrees and roll at 1.8 degrees as starting values. Keep the horizon legible over crests. Limit boost widening to 4 degrees and offer a completely stable camera. Include left/right glance, a rear look, spring return and adjustable sensitivity. Never rotate the camera toward an enemy automatically.
- Render a real rear-facing view to a texture on the mirror. Use the correct lateral orientation exactly once. A car overtaking on the driver's left must appear on that side and then leave the mirror into the correct blind spot. Use simplified world layers and omit recursive mirrors. On High, use two side views as well. Stagger updates, start at 30 Hz for the center and 15–20 Hz for side views, and increase near a close pass if the budget permits.
- Simulate rain with a windshield-space water mask. Spawn beads, merge some into streaks and advect them upward at speed. Clear the actual swept arcs using previous and current wiper transforms. Leave a thin wet edge and let droplets repopulate. Do not let distortion cover braking markers. Slow accumulation under cover, keep residual beads, and return to rain at the tunnel mouth. Include automatic, manual and reduced-rain modes.
- Use a storm-blue sky, a warm horizon, sodium tunnel fixtures and cold white bridge lights. Moving lights must sweep across the driver's knuckles, instrument glass and brushed trim. Give headlights real road projection with a shaped cutoff. Let red brake lamps light mist and wet pavement behind rivals. Rain spray comes from tire contact and depends on speed and road moisture.
- Use prefiltered environment lighting with local probes blended between open road, tunnel and bridge. Bake static occlusion and indirect light where possible. Use bounded dynamic shadows near the car, projected lights for distant traffic, wet-surface roughness variation and reflection fallbacks off screen. Wet asphalt should retain aggregate texture and painted lines. Avoid turning every surface into a mirror.
- Keep a readable black level. Control exposure across tunnel transitions, use restrained bloom for bright sources and apply motion blur only to fast-moving world pixels that have valid motion vectors. Exclude text, cockpit and rain mask. Disable expensive effects cleanly on lower settings. Avoid permanent depth-of-field blur, artificial lens dirt and heavy color fringing.

### 6. Build the route as a physical place

Author a road graph with center splines, boundary widths, bank, grade, friction, lighting zones, weather cover, junctions, braking cues and checkpoint gates. Sample by distance in meters with an arc-length lookup. Use a parallel-transport frame for smooth normals, then apply authored bank. Generate road strips, shoulders, markings, rumble strips, tunnel shell and barriers from consistent frames. Check seams, normals, UV tiling, collision and junction edges by driving them in both directions during development.

| Main route distance | Environment and driving challenge | What the player learns |
| --- | --- | --- |
| 0–0.65 km | Ferry terminal, broad wet straight, cranes, tug lights and a sweeping right | Accelerate, read the cluster, find a scan target |
| 0.65–2.15 km | Elevated waterfront road with three lanes, spray and an open left bend | Match speed, hold a scan and watch the mirror |
| 2.15–3.55 km | Amber service tunnel, dry apex, changing light rhythm, one downhill braking zone | Defend the first committed attack or pass out of range |
| 3.55–5.35 km | Two real branches with separate geometry, a lower port road and a high express ramp | Spend the pass for a faster line or keep it for defense |
| 5.35–7.40 km | Exposed cable bridge, wind gusts telegraphed by windsocks, fast S bends | Read side attacks, draft, choose when to boost |
| 7.40–8.40 km | Cliffside approach, one tightening bend and the lit relay station straight | Make a final pass under braking or win the drag race |

Place readable signs roughly 250 m and 100 m before the branch, with an earlier preview on the navigation display. The express ramp should save roughly 2–4 seconds with a good line, with an extra braking demand at its exit. Give an unqualified driver a visible, gently diverging bypass. Never materialize a gate in front of a car. Merge lanes with clear sight lines and AI gap checks. Make the lower road competitive with drafting opportunities.

Compute standings using ordered route gates and a monotonic progress mapping shared between the two branches. Compare actual line-crossing times at the finish by interpolating between simulation ticks. Prevent shortcut exploits by validating the checkpoint sequence. Never snap a car to the wrong elevation at an overpass. Keep route graph identity and a local search window alongside the nearest spline point.

Build landmarks with silhouettes distinguishable at speed. Use expansion joints, drainage grates, layered rock, navigation lights, ferry wakes, flexing flags and reflective chevrons where they reinforce motion and orientation. Give the driver at least two seconds to read major changes at the intended approach speed. Vary the scenery without hiding the racing line.

### 7. Vehicle dynamics that reward skill and forgive mistakes

Use SI units internally. Start near 1,550 kg, 2.75 m wheelbase and 1.65 m track width. Tune a 0–100 km/h time around 4 seconds, a 255 km/h normal top speed and a short boost ceiling near 285 km/h. Default to mph with a km/h option. Calibrate these on a measured straight in the game.

- Use a fixed 120 Hz physics step with an accumulator and interpolation between previous and current transforms. Bound catch-up work to eight substeps, track dropped time in diagnostics, and clear the accumulator on resume. Sample continuous controls per tick, queue edges once and avoid consuming a tap twice in multiple substeps.
- Implement a rigid chassis with four suspension contact probes or an equivalent stable vehicle model. Use spring and damper forces per contact, load-sensitive grip, braking weight transfer, limited body roll, aerodynamic drag, rolling resistance and a low-speed stabilization path. Use a collision hull independent of the visual mesh. Use a single authoritative physics world, such as Rapier 3D with custom tire forces. Keep the local physics and rendering origins aligned. For a long route, center the world near its midpoint or rebase the entire simulation consistently at sector boundaries.
- At each tire project contact velocity into its local rolling and lateral directions. Compute a slip angle from lateral velocity and a bounded forward speed. Blend a low-speed kinematic solution into dynamic handling between roughly 3 and 10 m/s. Limit combined drive, brake and lateral force to a friction ellipse based on normal load and local grip. Avoid double-counting gravity, contact impulses or body lean.
- Begin with a dry grip coefficient near 1.15 and wet grip near 0.98. Tune for a readable, progressive breakaway. Use mild traction control, ABS, countersteer assistance and yaw damping. A short handbrake tap rotates the car briefly, then rear grip returns smoothly. A driver should be able to recover by easing off and steering forward.
- Keyboard steering should build over about 150 ms, return smoothly and react faster on reversal. Preserve fine control with small taps. Use an analog dead zone and adjustable response curve for pads. Reduce available steering lock with speed. Provide optional corner-speed assistance triggered by the upcoming curvature and actual brake distance. Preserve direct control over lane choice.
- Simulate seven forward gears with torque curves, automatic shifts, shift hysteresis, a short torque dip and RPM tied to wheel speed. Model slipstreaming behind a nearby car through a small bounded drag reduction. Make a clean draft-and-pass possible without a gadget.
- Use swept collision detection for fast vehicles. Resolve glancing hits along the barrier tangent, with sparks tied to contact energy. A scrape should cost a little speed. A heavy hit should cost time and briefly jolt the camera when motion effects are enabled, then return control smoothly. Keep powered steering and braking available at all times.
- Auto-recover if overturned or genuinely stuck. Manual recovery requires a deliberate hold. Rejoin at the last safe, correctly oriented point with clear space, a rolling speed and a short transparent ghost interval. Prevent gaining route progress by resetting. Keep recorded evidence and spent resources consistent.

### 8. Gadgets and combat

Design combat around gaining a car length, interrupting a pass or escaping a lock. The car remains controllable. No instant elimination, permanent engine failure, forced spin animations or repeated stun chains. Effects apply equally to rival cars. Treat all devices as fictional in-game systems.

| Equipment and position | Input and behavior | Initial tuning and counterplay |
| --- | --- | --- |
| **Signal reader**, right paddle | Hold to record the most stable rival ahead or alongside. Show link quality on the corresponding A-pillar. | Remain within 35 m, with clear sight and less than 12 m/s relative speed for 1.5 s. Allow 0.4 s of interruption, then decay gradually. Free. |
| **Induction pulse**, right thumb | Tap to disrupt the marked car's boost and briefly reduce its drive torque. A thin blue arc lands on the target's rear coil. | 25 energy, 4 s cooldown, 65 m range, 12° half-angle. About 25% less torque for 1.4 s. Break sight or shield to counter. |
| **Echo decoy**, guarded left switch | Release a luminous false contact behind the car. Break a compatible incoming lock and lure a susceptible pursuer toward a safe open lane. | 20 energy, 6 s cooldown, 2 s lifetime. Do not draw AI through traffic or barriers. Later attempts become less convincing to that driver. |
| **Directional shield**, wheel hub | Tap to protect the sector facing the most imminent indicated attack. A moving rim light shows the protected side. | 30 energy, 8 s cooldown, 1.6 s duration, blocks one attack. A well-timed block within 0.3 s of impact refunds 10 energy. |
| **Overdrive**, throttle paddle | Hold for added drive torque, stronger induction noise and a rising strip of white light across the cluster. Release to preserve charge. | 22 energy/s, maximum 2.5 s continuously, 3 s thermal rest. No instant velocity jump. Poor timing can carry you wide. |
| **Thermal visor**, overhead rocker | Outline rival heat signatures, lane edges and the safe route in heavy spray. Animate a transparent combiner rising into place. | 5 energy/s, press again to lower. Depth-test outlines. Never reveal a vehicle through a wall. Provide a low-contrast option. |
| **Borrowed clearance**, center selector | A context-sensitive press reserves the express route during the marked approach. Otherwise it breaks an active lock, even with a depleted battery. | One pass per successful race capture. At the fork, a live lock takes priority. Preview the exact action before committing. No effect and no charge on an invalid command. |
| **Active aero brake**, rear of the wheel | Fast braking raises two rear aero blades seen in the mirror and increases straight-line deceleration. Add a manual braking mode for skilled players. | Above 120 km/h, ramp aero drag over 0.25 s and retract on throttle. Avoid sudden yaw or an abrupt stop. |

Use a shared 100-unit capacitor. Regenerate 9 per second after 1.25 seconds without active drain. Award a small bounded bonus for a clean close pass, with a per-opponent cooldown. Give the scanner, wipers and ordinary brakes independent power. Make boost versus defense a visible choice. Include a selectable assist that reserves the last 20 units for a decoy. Prevent negative charge, unintended auto-repeat and overlapping refunds.

Build a common device state machine with ready, acquiring, active, cooldown and unavailable states. Validate energy, cooldown, target, line of sight and race phase before committing. Resolve same-tick defenses before attacks. Dispatch an event with timing and reason codes. Let geometry, lamps, audio and HUD read the same state. Never let a UI animation cause damage or subtract charge.

Use soft targeting so the driver can watch the road. Score candidates by heading error, distance, line of sight and lock stability. Retain the current target briefly through turbulence. Only swap to a clearly better candidate or an explicit cycle command. Show target and range before activation. A hidden or invalid target cannot be hit through a wall, at a different elevation or on another branch.

### 9. Input map

Every driving action must work without a mouse. Provide full rebinding, keyboard rollover-friendly alternatives and controller hot-plugging. Bind by physical control and show platform-appropriate glyphs. These are recommended defaults.

| Action | Keyboard | Standard gamepad |
| --- | --- | --- |
| Accelerate and brake or reverse | W and S | RT and LT |
| Steer | A and D | Left stick |
| Handbrake | Space | B |
| Scan | E held | RB held |
| Disruptor | F | X |
| Decoy | Q | LB |
| Shield | R | Y |
| Overdrive | Left Shift | A |
| Borrowed clearance | C | D-pad up |
| Visor | V | D-pad right |
| Wiper cycle | X | D-pad left |
| Manual aero brake | Z | D-pad down |
| Look around and recenter | Mouse drag and release | Right stick and release |
| Rear view | Tab held while driving | Right stick press |
| Recovery | Backspace held 1 s | Left stick press held 1 s |
| Pause | Escape | Menu |

Let the driver select automatic or manual aero braking in the garage. Use an automatic aero brake by default. Support an alternate one-handed gadget layout and a simplified mode that picks decoy or shield with one defense button. Never require a simultaneous three-button chord to handle the first encounter. Clear held inputs on blur or disconnect. Suppress browser defaults only while the driving view has focus.

### 10. Five AI opponents with readable habits

A good rival can surprise the player, make a credible mistake and be beaten with practice. Build actual race drivers. They must brake for the same corners, use the same road surface, operate within the same vehicle limits and spend energy when using equipment. They may fight one another. The player should see a battle already happening ahead.

| Driver | Recognition at 150 m | Characteristic behavior | How to beat them |
| --- | --- | --- | --- |
| Vale | Pearl coupe, amber fin | Clean apexes, early lift, good exits | Show the nose on entry and brake a little later |
| Rook | Black fastback, split headlights | Drafts and commits to a rear pulse | Save a decoy, then accelerate as Rook pulls out |
| Kite | Blue narrow-tail GT | Goes outside and boosts at corner exit | Defend the exit with a clean line |
| Moss | Dark green wagon, vertical lamps | Protects charge and blocks obvious attacks | Wait until the shield expires |
| Lux | Copper mid-engine car, three short light bars | Changes branches and takes calculated risks on the brakes | Stay close and take the cleaner route |

**Driving algorithm**

1. Precompute a feasible racing line and offset candidates on each branch. Use local curvature κ, friction μ and gravity g to estimate an initial corner speed, `v ≈ sqrt(μg / max(abs(κ), ε))`. Limit it with actual grip, bank, crest load, vehicle limits and a driver confidence factor. A backward braking pass should enforce `v_i² ≤ v_next² + 2 a_brake Δs`. Run a forward pass for available acceleration.
2. Track steering with a speed-dependent look-ahead, starting near `clamp(6 + 0.45 × speed_mps, 8, 42)` meters. Combine curvature feed-forward with lateral error and yaw correction. Track longitudinal speed with bounded feedback, anti-windup and brake/throttle hysteresis. Prevent rapid pedal oscillation.
3. Around 10 times per second, predict nearby trajectories 1.5–2.5 seconds ahead. Score left, right, hold, draft, defend, yield and alternate-route candidates by estimated progress, overlap risk, required grip, blocked sightline, remaining energy and personality. Use oriented swept footprints, lane boundaries and safe merge gaps. Abort an unsafe pass. Keep a decision long enough to prevent weaving unless safety changes.
4. Run tactical decisions at about 5 Hz with a seeded random stream per driver. Delay reactions to observable changes. Drivers observe line of sight, mirrors, sounds and last seen position. They cannot inspect the player's input queue, exact remaining battery or future trajectory. Small believable mistakes include lifting early, missing an apex or taking an extra moment to rejoin.
5. Use one shared attack reservation against the player on Standard. Other opponents can still race and fight one another. If two request an attack, grant it to the one with a clear firing solution. Cancel and release the reservation on lost sight, cooldown, separation or a resolved attack. A credible incoming shot gets directional mirror lights and a filling countdown. Give the driver a chance to break the lock through skill alone.

| Tuning | Touring | Standard, initial default | Expert |
| --- | --- | --- | --- |
| Target pace relative to a validated clean reference | 87–92% | 93–97% | 97–100% |
| Reaction delay | 450–650 ms | 280–450 ms | 180–300 ms |
| Minimum attack warning | 2.2 s | 1.6 s | 1.1 s |
| Time protected after taking a hit | 6 s | 4 s | 3 s |
| Minimum time between attacks aimed at the player | 12 s | 8 s | 5 s |

These are playtest starting values. Give a beginner a reasonable shot at a podium after a few runs. Use the pace percentages to calibrate clean sector time against the reference, with target time equal to reference time divided by the pace fraction. Avoid applying the same reduction twice. If the field stretches excessively on Standard, allow the leader to choose a conservative braking margin that costs at most 2% of intended pace on the next sector. Never teleport, grant artificial grip, read player inputs or add speed beyond the car's physical capability. Disable pacing assistance for time trials and allow it to be switched off. Record any interventions in the development overlay.

### 11. Music changes when the fight becomes real

Treat the score as part of the driver's threat information. Use the two supplied original stereo mixes. The first has space for engine detail. The second should feel like a sudden change in the stakes. They are independent tracks with different rhythms, so use a fast handoff on attack. Do not stack them as synchronized stems.

| Situation | Sound and behavior |
| --- | --- |
| Garage | Quiet. Let the player hear individual mechanical actions. |
| Rolling start and open road | Bring in **Slipstream** at low level. Let its bass and short brass phrases carry the espionage mood. |
| Pursuit | As a hostile rival settles into attack range, raise Slipstream. Back off only after sustained separation. A harmless overtake is not a threat. |
| Committed attack | On the first genuine hostile lock, successful player attack or confirmed combat hit, bring in **Break Contact** immediately. Its distorted guitars and rapid drums should arrive while the player can still respond. |
| Extended fight | Hold combat for at least 8 seconds on entry. Each subsequent combat event extends the remaining duration to at least 6 seconds. Never restart the cue on each shot. |
| Escape | When the combat hold expires, release to pursuit or cruise depending on the actual race. Let the engine and weather come back into focus. |
| Finish | Fade the music bus over about 1.2 seconds before cleaning up playback. Let the result screen breathe. |

**When the companion files are present**, integrate `src/audio/NightRelayScore.mjs` with its TypeScript declaration. Keep the two case-sensitive assets under `public/audio/music/Slipstream.mp3` and `public/audio/music/Break-Contact.mp3`. The module uses a short loop-seam blend, calibrated gain, independent threat timers and a separate ducking stage. It handles playback only. The game owns the AudioContext, the master mix and race events.

```ts
// Example for src/main.ts in Vite. Set the public base correctly for subfolder deployment.
import { NightRelayScore } from './audio/NightRelayScore.mjs'

const context = new AudioContext()
const master = context.createGain()
master.connect(context.destination)
const folder = new URL(import.meta.env.BASE_URL + 'audio/music/', document.baseURI)
const score = new NightRelayScore(context, master, folder.href)
void score.load()

// Invoke from the start button or equivalent user gesture. Do not block racing on audio.
function onStartPress() {
  void score.start().then(errors => errors.forEach(e => console.warn(e)))
    .catch(error => console.warn('Audio unavailable', error))
}
```

Bind the following calls to real game events. Do not instantiate the score each time a scene renders.

- Call `score.setPursuit(true)` when a hostile car within 75 m has clear sight and attack intent for 0.6 s. Clear after the last pursuer loses sight or leaves a 100 m envelope for 2.5 s. Ignore remote AI fights unless the player is involved.
- Call `score.engage()` once per confirmed combat event involving the player. A drive-by, target preview, cooldown failure or wall scrape must not trigger it.
- Call `score.update(dtSeconds)` once per simulated interval while racing. Use seconds. Do not also advance it from the rendering loop.
- Use `score.setWarning(true)` briefly on the initial warning sound and release with `score.setWarning(false)` after about 0.35 s. The mix ducks by about 4 dB to preserve warning intelligibility. Keep the visual countdown visible through the full warning. Feed `score.setVolume(0…1)` from the player's music slider.
- Suspend the shared audio context during pause or lost focus and resume on a player gesture. Fade before `score.stop()` on race reset, preserve user volume and call `score.dispose()` at final teardown. Keep a single active instance. Test repeated races.
- If only this text was provided, implement the same playback interface and a local file picker for the player's two supplied tracks. Support a missing cue gracefully, show an honest asset status in settings and keep the game playable. Do not source outside songs, synthesize music in code or apply the bundled loop points to recordings with different durations.

For nonmusical audio, use available original or appropriately licensed recordings. If assets are missing, expose the integration hooks, record the gaps and keep gameplay functional. Mix separate buses for engine, rivals, tires, impacts, equipment, weather, warnings and score. Crossfade RPM and load layers. Tie tire squeal to slip, rain to cover, wind to speed, gear changes to torque interruption and tunnel reflections to location. Attenuate exterior sounds through the cabin. Use positional audio for overtaking cars and a clear centered fallback for warnings. Avoid clipping and preserve important cues when the player mutes music.

### 12. Build structure, performance and workflow

Organize the code around ownership of state. The following responsibilities can be separate modules or closely related files.

| System | Responsibilities |
| --- | --- |
| Race director | Grid, countdown, race clock, checkpoints, contract evidence, pass spending, finish ordering, results and reset |
| Fixed simulation | Per-tick input, chassis, contact, collision, status effects, resource spending and deterministic event order |
| Track graph | Arc-length sampling, branches, banking, lanes, checkpoints, scene sectors and safe reset positions |
| Driver AI | Perception, local trajectories, personality, driving controls and attack reservations |
| Cockpit | Instruments, gloved hands, controls, camera, glass, wipers, mirror views and accessible cue duplication |
| Render world | Meshes, lighting and probe volumes, materials, particles, LOD, instancing, post-processing and dynamic resolution |
| Audio | Shared context, buses, telemetry-driven effects, the supplied music controller and cleanup |
| Persistence and tools | Validated, versioned local settings, best times, input recordings, telemetry, test sessions and screenshots |

Use typed domain events such as `ScanCompleted`, `PassSpent`, `LockCommitted`, `AttackDeflected`, `PulseHit`, `BranchEntered` and `RaceFinished`. Include simulation tick, participants and unique event ID. Separate simulation from rendering. Store tunable values in validated data so a designer can change a cooldown, AI style or weather zone without rewriting the simulation.

**Art production**

- Create an asset inventory on day one. Identify which vehicle, interior, environment, motion and sound assets exist. Author missing meshes and material sets using the available modeling tools, such as Blender with repeatable export scripts, or carefully constructed procedural mesh generation. Budget a dedicated pass for topology, UVs, normals, bevels, material variation and proper scale.
- Prefer named glTF/GLB nodes for pivots, grip sockets, camera anchors, steering, wipers, aero blades, suspension and displays. Check transforms on import. Use mesh and texture compression where supported, mipmaps and anisotropic road filtering. Bundle any needed decoders locally.
- Do not leave cars as boxes with wheels. Verify body curvature in reflected strip lights, recessed wheel arches, sidewall thickness, brake rotors, lenses with internal depth, moving suspension, illuminated brake bars and distinct silhouette at distance. Prioritize the player cabin first, the rival rear three-quarter view second and road materials third.
- Keep an asset ledger with origin, permission, modifications and missing pieces. If a production-quality asset is unavailable, make the strongest original replacement possible, expose the replacement path and report the remaining limitation honestly.

**Performance**

Treat 16.67 ms as the 60 Hz frame budget. Measure CPU and GPU separately. Begin with a GPU allocation around 8 ms for world and lighting, 2.5 ms for the cockpit and glass, 2 ms for mirrors, 2 ms for post-processing and the rest as margin. Track the cost of each pass. Use GPU timings where supported. Label estimates clearly.

Batch road furniture using instancing, pool spray and sparks, prewarm shaders, stream or prebuild adjacent sectors, and cull by road visibility and camera frustum. Keep the next branch and rear-mirror sectors resident. Choose LOD by projected size with hysteresis. Avoid large allocations and texture uploads in the hot path. Update instrument textures only when content changes. Test a full race with mirrors turned on.

Cap pixel ratio and scale the world before lowering cockpit readability. Reduce reflection resolution, particle density, distant shadows and side-mirror refresh before cutting car detail or critical warnings. Smooth automatic scale changes and use an optional fixed-resolution setting for comparison. Never change physics rate, reaction times or attack frequency to recover rendering performance.

### 13. Build in this order, then verify

1. **Prove driving.** Build a short handling strip with a straight, both opening and tightening bends, a wet patch, a crest, barriers, one rival and a temporary seat camera. Verify acceleration, braking, controllable sliding, passing and reset. Save measured telemetry.
2. **Prove the visuals.** Take 500 m of the actual route to final visual quality with the full Vesper cockpit, one finished rival, wipers, mirror, near-field lighting, wet asphalt and tunnel entry. Inspect actual driver-seat captures at normal speed and paused. Rework scale, lighting and materials before multiplying the scene.
3. **Prove the interaction.** Implement the scan, the pass choice, an enemy lock, a successful decoy, a failed defense, overdrive and the combat-music transition. The driver must be able to complete the encounter with either a keyboard or a controller.
4. **Finish the race.** Extend to the complete 8.4 km route with both branches, five distinct AI drivers, all devices, progress, scoring, time trial and restart. Include the garage, assist options and a short practice encounter.
5. **Polish and test.** Tune difficulty using repeated runs. Fix the three worst visual defects and three worst handling or fairness issues found during testing. Run regression checks after fixes. Continue through these stages without waiting for approval at each milestone.

**Acceptance tests**

- Run one recorded input sequence at 30, 60 and 120 render fps on the same build and seed. Compare checkpoint order, finish time, energy and final position. Investigate a difference greater than a simulation tick or 0.5 m under controlled test conditions. Pause for 20 seconds and ensure the race clock, AI, battery, wipers and audio hold their state.
- Run at least 20 seeded AI-only races with a substitute driver in the player slot. Log finish rates, stuck cars, collisions, passes, gap distribution, branch choice, attack spacing and recovery. Use these to find logic errors. Test beginner accessibility separately with human play when available.
- Confirm a rival cannot shoot through a wall, gain energy during pause, merge into an occupied lane, hit a protected car, or reserve two simultaneous attacks on Standard. Verify each warning meets its minimum duration and every legitimate defense can succeed.
- Try an interrupted scan, a scan with no battery, an already-spent pass, a failed clearance request, taking each branch, entering in last place, finishing first without scanning and resetting immediately before the fork. Verify the race result and spy result independently.
- Check the mirror with a deliberately placed car on each side. Check hand and steering alignment, wet-to-dry transitions, wiper masks, spray occlusion and legibility at 1080p, 1440p and ultrawide. Verify keyboard-only use, gamepad disconnect, remapping, reduced motion, high contrast, and a silent run.
- Test music with a real input gesture, repeated combat triggers, extended fights beyond both loop points, missing files, pause, restart and a muted music slider. Ensure no double playback, clipped warnings or brief silence at a loop seam.
- Capture a repeatable 60-second drive through traffic, rain and combat. Report measured median and 95th-percentile frame time, 1% low fps, active resolution, render scale, browser and hardware. Test ten restarts for growing memory, event handlers, duplicate audio or lingering physics bodies. Distinguish automated checks, manual inspection and untested targets.

### 14. What to deliver

Leave complete source and assets, lockfile, a production build, a short README with exact install, development, build, preview and test commands, plus controls, tunable settings and asset credits. Provide actual gameplay captures from the cockpit in the ferry terminal, close beside a rival, through the tunnel, during an incoming lock and on the bridge. Capture a short driving clip if the environment supports it. Use genuine output from the running game.

Report what was built, what was tested, where to start the game and which items remain below target. State any missing assets, unavailable test hardware or incomplete features. If environment limits prevent a specific test, run the remaining checks and supply a repeatable method to verify that test later.

The final quality check is a drive. I should be able to read a rival's intent in the mirror, make a split-second choice with my thumb, hear the fight erupt, feel the car settle into the bend, and win by driving well.

