# Overwatch 1 parity tracker

## Objective and baseline

User objective: **“develop a game similar to Overwatch1. Please make this game as close to parity as possible.”**

Baseline: late Overwatch 1 (32 heroes, 2-2-2 role lock, Control / Assault / Escort / Hybrid, Quick Play and Competitive rules). Hero identities, names, art, and voice lines are original; the table maps each hero to the archetype it plays. Numbers are approximations of late-OW1 values, not patch-exact.

Distribution goal added on 2026-10-23: the whole game ships as a single `frontline.html` that runs from disk with no install, server, or network access. Multiplayer from that file uses browser-to-browser Direct Connect on a LAN; a Node server remains available for room-code play.

## Roster — 32 / 32 playable

“Playable” means the kit is implemented in the shared simulation with behavioral tests (`tests/simulation.test.ts`, `tests/heroes.test.ts`), bots that use it, a distinct model, a first-person weapon, and HUD state. It does not mean frame-exact timing or hitboxes.

| Archetype | Hero | Implemented kit | Known fidelity gaps |
| --- | --- | --- | --- |
| Reinhardt | BULWARK | Hammer, barrier, charge that pins and carries the first enemy (300-damage slam; others knocked aside), fire strike, shatter | Hammer sweep arc |
| Winston | VOLT | Tesla cannon arcing to up to 3 enemies in a cone, leap, dome, primal | — |
| Zarya | GRAV | Beam + energy, grenade, self/ally bubbles, graviton | Exact energy curve |
| Roadhog | GOLIATH | Scrap gun/burst, travelling chain hook (40 m/s, 20 m), breather, whole hog | — |
| D.Va | BYTE | Fusion cannons, defense matrix, boosters, micro missiles, self-destruct, eject/pilot, call mech | Matrix does not eat beams |
| Orisa | SENTINEL | Fusion driver, halt!, fortify, protective barrier, supercharger | Barrier is flat, not curved |
| Sigma | ECLIPSE | Paired hyperspheres, floating/recallable barrier, kinetic grasp → shields, accretion, gravitic flux | Flux target preview |
| Wrecking Ball | GYRO | Quad cannons, ball form with momentum, grappling swing, fireball ram, piledriver, adaptive shield, minefield | Swing is planar; no ceiling grapples |
| Soldier: 76 | RANGER | Rifle, helix, sprint, biotic field, visor | Recoil pattern |
| Tracer | BLINK | Pistols, 3 blinks, recall, pulse bomb | — |
| Reaper | WRAITH | Shotguns + lifesteal, wraith, shadow step, death blossom | Teleport preview |
| Pharah | KESTREL | Rockets, jets, hover, concussive, barrage | — |
| Genji | RONIN | Shuriken/fan, swift strike reset, deflect, double jump/climb, blade | — |
| Widowmaker | VESPER | Charged scope, grapple, venom mine, infra sight | — |
| Torbjörn | FORGE | Rivets, turret, overload, molten core | Turret repair |
| Cassidy | MARSHAL | Revolver, fan the hammer, combat roll (reload), flashbang, deadeye lock-on | — |
| Ashe | SPUR | Hip/ADS rifle, coach gun, dynamite + burn, robot partner | Dynamite can't be shot early |
| Bastion | SIEGE | Recon / sentry (separate ammo, ironclad) / tank configurations, self-repair | — |
| Doomfist | GAUNTLET | Regenerating hand cannon, charged rocket punch + wall slam, seismic slam, uppercut, best-defense shields, meteor | — |
| Echo | MIMIC | Tri-shot, sticky bolts, flight, focusing beam (×4 below 50%), duplicate any enemy hero (reverts on lethal damage), glide | — |
| Hanzo | QUIVER | Drawn arrows with drop, sonic arrow reveal, storm arrows, dragonstrike through walls, lunge, climb | — |
| Junkrat | FUSE | Bouncing frags, 2-charge concussion mine (self-boost), steel trap, steerable rip-tire (third-person), total mayhem | Tire wall climbing is simplified |
| Mei | RIME | Freeze stream → freeze, icicle, cryo-freeze, destructible ice wall (lifts heroes), blizzard | — |
| Sombra | GLITCH | SMG, channelled hack (blocks abilities), stealth, translocator, EMP, opportunist | Health-pack hacking |
| Symmetra | LATTICE | Ramping beam (3 levels), charged orb, 3-charge sentries (slow), two-way teleporter, photon barrier | Teleporting projectiles |
| Mercy | SOLACE | Staff, boost, guardian, resurrect, valkyrie | — |
| Lúcio | TEMPO | Sonic, boop, auras, amp, sound barrier, wall ride | — |
| Ana | ORACLE | Rifle heal/damage, sleep, biotic grenade, nano | — |
| Zenyatta | ZENITH | Orbs/volley, harmony, discord, transcendence | — |
| Moira | PRISM | Heal resource, drain, fade, orbs, coalescence | — |
| Baptiste | RELAY | 3-round burst, healing grenades, regenerative burst, immortality field, amplification matrix (doubles shots through it), exo boots | — |
| Brigitte | AEGIS | Flail sweeps, inspire, barrier shield + bash, whip shot, 3-charge repair packs, rally armor | — |

## Systems and evidence

| Requirement | Status | Evidence |
| --- | --- | --- |
| First-person 3D movement and combat | Implemented | Browser smoke test drives keyboard/mouse; fixed-step timers verified exact (0.1 s = 6 ticks) |
| 6v6, 2-2-2, no duplicate heroes, role-lock swaps | Implemented | Simulation tests; Assemble Your Team overlay |
| Damage model: armor, shields, temporary health, immortality, anti-heal, boosts, crowd control | Implemented | Hero tests cover armor, fortify, freeze, hack, sleep, stun, rooted, burn, regen, immortality |
| Control: best of 3 on three symmetric sub-maps | Implemented | `tests/maps.test.ts` checks point symmetry and stage rotation |
| Escort: distance-based payload speed, checkpoints, rollback, overtime, payload heals escorting attackers (10 HP/s) | Implemented (featured mode) | Objective and map tests; payload faces its route, with a push-radius ring and beacon that show moving / contested / stopped |
| Assault: captured ticks persist, A→B with forward spawns | Implemented | Objective tests, spawn-stage test |
| Hybrid: capture then escort | Implemented | Objective tests |
| Competitive rules (side swap, out-score win, progress then time-bank tie-break, draw) | Implemented | `tests/modes.test.ts` |
| Arcade modes | Team Deathmatch, free-for-all Deathmatch (8 players, final blows), Elimination, Capture the Flag, Mystery Heroes, No Limits, and a co-op wave-defense event (4 defenders, 8 waves of husks and champions, final boss; difficulty scales the waves) | `tests/modes.test.ts`; bot soaks (standard: bot teams win about half of co-op runs) |
| Custom games | Team size 1v1–6v6, bot backfill on/off, respawn / ultimate / damage / healing multipliers | `tests/modes.test.ts` |
| Maps | 18 maps / 26 arenas + a co-op arena (RAVENCREST) + practice range (6 Escort, 4 each for Control, Assault, Hybrid; Control maps have 3 stages) | Layout invariants per arena (open spawns/packs, reachable objectives, clear payload route) |
| Environmental kills | Implemented (pits on HELIOS, AURORA, SAKURA streams, NEON, REDROCK, HARBOR canals, DUSTWATER) | Pit test credits last attacker |
| Verticality | Platforms reachable by ramps; bots use 2.5D navigation | Navigation stores per-cell floor heights |
| Bots | Full kits, focus fire, retreat to packs/healers, hazard escape, regrouping, team cohesion | Soak tests: matches complete on every map with no invalid state |
| Multiplayer | Node WebSocket rooms and serverless Direct Connect (WebRTC; LAN by default, optional public STUN for internet play); compact snapshots, dead reckoning, client-side movement prediction, lag-compensated hitscan and projectiles, automatic reconnection to server rooms, spectators, team chat and comms wheel | `tests/network.test.ts`, `tests/prediction.test.ts`, lag-compensation test | `tests/network.test.ts`; smoke test plays a real two-browser Direct Connect match |
| Match lifecycle | Assemble Your Team, prep phase, death cam on killer, Play of the Game replay, top-performance cards, medals, draws, full match replays of local games (deterministic re-simulation from recorded inputs; any player's view, 1–4× speed) | `tests/replay.test.ts`; browser checks of POTG, results, and replay |
| Presentation | Procedural hero models with alternate forms, first-person weapons, particles, death topple, themed maps; animation: speed-matched walk cycle with knee bends and body bob, landing dip, idle breathing, hit flinch, support hand on long guns, throw / ultimate / melee gestures, emotes, third-person muzzle flashes; first-person weapon sway and a reload dip-and-roll | Screenshot reviews |
| Map detail | Payload routes have a road, curbs, street lamps (light pools at night), lettered checkpoint arches, and a delivery bay; themed payloads (power core, ore hauler, drill rig, cargo container) face along the route; buildings get lit windows on dark maps, rooftop equipment, and shop signs; themed skylines (lit towers, mesas, mountains, sea and hills) and Escort landmarks beyond the walls (elevated train, cranes and ships, windmill and trestle, radar ridge and cable car) | Screenshot reviews of all four Escort maps |
| Audio | Synthesized per-weapon sounds, footsteps (enemies audible within 18 m), spoken announcer, ultimate, and voice lines via browser speech (each hero keeps its own system voice when several are installed), with subtitles | — |
| Settings / accessibility | Sensitivity, FOV, volume, graphics, invert look, crosshair style/colour, enemy colour, key rebinding, controller support | — |
| Player features | Career profile with XP levels and per-hero records; competitive skill rating with placements and Bronze–Grandmaster tiers (bot difficulty follows rating); On Fire meter; segmented health bar; Deadeye lock-on markers | — |
| Cosmetics | Hero Gallery: per hero 11 skins (classic, 4 rare, 3 epic, 3 legendary with costume pieces), golden weapon (competitive points), 4 victory poses, 3 emotes, 3 sprays, 3 voice lines; loot boxes per level (4 items, ≥1 rare, duplicates → credits); credits shop; skins replicate to other players; cosmetics wheel in matches; bots wear stable random skins | `tests/cosmetics.test.ts`; screenshot reviews |
| Endorsements | Up to 3 per match (Sportsmanship / Shot caller / Good teammate; opponents only Sportsmanship); sent to other people in server and Direct Connect rooms; endorsement level 1–5 with decay; bot teammates endorse standout games | `tests/cosmetics.test.ts` |

## Remaining gaps (largest first)

1. **Network reach:** Direct Connect cannot traverse strict NATs (no TURN relay); there are no dedicated internet servers or matchmaking.
2. **Map count and detail:** OW1 shipped ~20+ maps with hand-built art; this build has 18 block-built maps with procedural set dressing (densest on Escort maps).
3. **Art and animation:** procedural bevelled-block models with hand-keyed procedural motion; no skeletal rigs, mocap, or hand-built art.
4. **Voice:** browser speech synthesis instead of recorded voice lines; quality depends on the system's voices.
5. **Arcade breadth:** OW1 rotated many more arcade variants (e.g. Lúcioball, other seasonal events); the core ones, a Total Mayhem preset, and one co-op event exist.
6. **Meta features:** online accounts, matchmaking against people, replays of networked matches, highlight intros and player icons; the collection is stored per browser.
7. **Balance:** numbers approximate OW1 and were tuned from 5 bot-vs-bot surveys (~800 matches): BYTE (was ~70%), SIEGE, GRAV, and GYRO were adjusted; in the latest checks BYTE sits mid-50s, GYRO and GLITCH remain the weakest with bots (~30–40%). No human play data.

Do not mark the thread goal complete from this tracker; every row above still has fidelity work.
