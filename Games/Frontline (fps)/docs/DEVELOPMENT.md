# Development state

## 2026-10-22 — initial playable implementation

- User explicitly chose `/home/dan/tnas/game` as the project location.
- No previous game source was found. The project was created locally; nothing was published to an external hosting service.
- Stack: TypeScript, Vite, Three.js, Node HTTP, `ws`. No runtime remote assets or service calls.
- NAS mount rejects symlinks. `.npmrc` has `bin-links=false`; package scripts use package entry points directly. Package lock is saved.
- Core rules are in `src/shared/simulation.ts`; both the solo client and authoritative server import the same implementation. Bots use grid A* and role-specific behavior.
- Roster: 4 tanks, 7 damage, 5 supports; 16 total. All are selectable and have implemented ability dispatch. Approximation details are explicit in PARITY.md.
- Static client is packaged into `dist/`. `start.sh` is the user-facing launcher.

## Verification and fixes

Behavioral checks cover team composition, hitscan headshots/armor/credit, friendly fire, walls, barrier interception, energy barriers, healing/antiheal, blink charges, recall, hero swapping, respawn delay, objective transitions, overtime, all hero kits staying finite, and bots reaching a fight. Network coverage uses real WebSocket connections to the production server implementation.

Observed defects fixed during implementation:

- Changing heroes while eliminated no longer bypasses the respawn timer.
- Regenerating shields are tracked independently, so missing base health does not regenerate.
- Phased/invulnerable movement forms cannot deal quick-melee damage.
- Direct rocket impacts preserve full direct damage; projectile splash is checked against map geometry.
- Eligible non-explosive projectiles can headshot.
- Escape explicitly releases pointer lock, including headless Chromium.
- Menu title/layout was corrected after browser testing found the roster intercepting the Practice button.
- Menu and portrait cameras now face the hero models correctly.
- First-person weapon scale reduced after screenshot review.
- Enemy nameplates respect walls in both local and network play unless recon is active.

## Runtime and handoff notes

- Development URL: port 5173. WebSocket requests proxy to port 3000.
- Production URL: port 3000. `/health` reports room/player counts.
- Other devices on the LAN open this machine's own address on port 3000.
- Server lifetimes belong to the launching shell. No system service, scheduler, firewall, or reverse-proxy configuration was changed.
- Local settings and match totals live in browser localStorage. LAN room state is in memory and expires after an empty-room grace period.
- `?debug` enables a local inspection object for browser regression tests; normal URLs do not expose it.

## Continuation

Keep the original parity objective active. The current test suite proves only the interactions it exercises. Do not equate 16 archetypes or four basic objective state machines with completion of the full request. See PARITY.md for concrete incomplete areas and suggested next actions.

## 2026-10-23 — single-file build, direct connect, full 32-hero roster

- **Single HTML file.** `scripts/build-html.mjs` (`npm run build:html`, also part of `npm run build`) bundles the client with Vite and inlines JS/CSS into `frontline.html`. It runs from `file://` with no server, install, or network access. The browser smoke test targets this file by default.
- **Direct Connect multiplayer.** `src/client/direct.ts`: one browser hosts the authoritative `GameRoom`; peers join over WebRTC data channels (reliable `control` + unreliable `fast`). Signaling is a manual copy/paste of deflate-compressed SDP codes (`FP1.` prefix); no STUN/TURN or signaling service (`iceServers: []`), so it is LAN-only by design.
- **Shared room logic.** `src/shared/room.ts` (`GameRoom`, input sanitizing, join/leave/backfill) is used by both `server/index.ts` and the browser host.
- **Kit hook architecture.** `src/shared/kit.ts` defines optional per-hero hooks (ability, ultimate, primary, passive, move, speed, incoming, lethal, died, absorbs, spawned, reloaded, ammo, bot, hud) plus registries for projectile kinds and field (deployable) kinds. New heroes live in `src/shared/kits/<id>.ts`; the original 16 remain in `simulation.ts`.
- **Core additions:** destructible temporary walls (`state.walls`), shootable deployables (`Field.hp`), bouncing/ghost/phase projectiles, amplification matrices, hero forms (`Hero.hidden/base`, `Actor.baseHero`, `Simulation.revertForm`), chill/freeze, burn, regen, hack, invisibility, reveal, immortality, unstoppable.
- **16 new heroes** (BYTE, SENTINEL, ECLIPSE, GYRO, MARSHAL, SPUR, SIEGE, GAUNTLET, MIMIC, QUIVER, FUSE, RIME, GLITCH, LATTICE, RELAY, AEGIS) with models, first-person weapons, HUD resources, bots, and behavioral tests in `tests/heroes.test.ts`.
- **Fixes found while testing:** sub-frame key/mouse taps were dropped (input is now latched and merged until consumed); fixed-step timers lost a tick to floating-point remainders (weapons fired ~14% slow); menu controls were covered at short viewports (layout check now spans 15 viewport sizes); font-dependent glyph icons replaced with inline SVG.

Known issues and next steps:
- Control rounds 2/3 on HELIOS use off-centre points with asymmetric cover; mirrored bot matches favour team 1 (~69%). Needs symmetric per-round sub-maps.
- Bots do not retreat, seek health packs, or dodge telegraphed ultimates (e.g. self-destruct).
- Remote players see 20 Hz snapshots without interpolation.

Tooling on this workstation (not part of the project): Node 24 at `~/voice-diagram/.tools/node-v24.21.0-linux-x64/bin`; headless Chromium is Playwright's `chrome-headless-shell` with libraries from `~/voice-diagram/.tools/sysroot` (`LD_LIBRARY_PATH`) and fonts via `FONTCONFIG_FILE`.

## 2026-10-23 (later) — maps, modes, lifecycle, feel

- 8 maps / 12 arenas + practice range (`src/shared/maps.ts`), symmetric Control stages, pits with environmental kills, forward spawns, 2.5D bot navigation. Layout invariants in `tests/maps.test.ts`.
- Competitive attack/defense rules, Team Deathmatch and Elimination (`tests/modes.test.ts`).
- Bots: focus fire, retreat, hazard escape, regrouping/cohesion, react to comms. Bot inputs are decided from one snapshot and update order alternates per tick.
- Assemble Your Team, death cam, Play of the Game, top cards, medals; particles, death topple, synthesized per-weapon audio, footsteps, speech callouts; viewer-relative ally/enemy colours; key rebinding, controller, crosshair and enemy-colour settings; team chat and comms wheel; compact snapshots, dead reckoning and client-side movement prediction.
- Side bias: mirrored bot Control matches favoured team 1 (~62%). Causes found and fixed: update order (bots now decide from one snapshot, order alternates per tick), unrotated spawn formations, and fixed A* tie-breaking that sent both teams down the same flank (now shuffled with the seeded RNG). Re-measured at 35–45 over 80 games (p≈0.3).
- Later additions: Capture the Flag, four more maps (SAKURA, FROSTLINE, IRONWORKS, DUSTWATER), VOLT cone arcs, BULWARK pin carry, travelling GOLIATH hook, and reading pointer-lock state directly from the document (the change event can lag the lock).
- The browser smoke test can time out when the machine is saturated by other jobs; it passes reliably when idle.

## 2026-10-23 (continued) — modes, maps, network, replays

- Free-for-all Deathmatch gives every player a unique team number at runtime (2, 3, …); code that indexes by team (spawns, scores) is guarded for `mode === 'ffa'`.
- Custom games (`GameOptions.teamSize/bots/respawnScale/ultScale/damageScale/healScale/cooldownScale`), Mystery Heroes, No Limits, spectators (`RoomMember.spectator`), reconnection (`GameRoom.canRejoin`, 60 s), opt-in public STUN for Direct Connect.
- Lag compensation: inputs carry `viewTime`; `Simulation.positionAt` rewinds heroes (history every 3 ticks) for hitscan; projectiles start advanced by the lag.
- The browser host's simulation runs from a Web Worker timer so a backgrounded host tab does not freeze the match.
- Replays: local matches use a random seed and record per-tick input (`src/client/replay.ts`); playback re-simulates deterministically. Anything that mutates state outside `step()`/`switchHero()`/`comms()` would break replays — keep new player actions inside the simulation or record them as actions.
- Beam damage ignores armor; turret ~46 DPS; SENTINEL 400 HP; GYRO bots leave ball form in weapon range.
- Navigation grid caveat: cell centres fall on even or odd coordinates depending on map size; corridors narrower than ~4 m between a wall and a pit may have no walkable cell. The map diagnostics in `tests/maps.test.ts` catch this for objectives and spawns.

## 2026-10-23 (continued) — co-op wave defense, Escort focus

- Co-op (`mode: 'horde'`, `src/shared/horde.ts`): team 0 is four defenders (`teamSize` is 4); team 1 is spawned by `HordeDirector` from `MapDef.doors`, never respawns, and is removed 4 s after death. Husks (hidden hero + `kits/husk.ts`) walk to the gate and detonate within 4 m (150 gate damage); champions are normal heroes with `Actor.toughness` (damage taken is divided by it; ultimates charge at half rate) and batter the gate while standing at it. Wave state for clients is `match.horde`.
- In co-op the bot difficulty scales the waves only; allied bots always aim at the standard level. Bot surveys (4 bot defenders, 6 seeds): casual wins 6/6, standard about half, veteran rarely — wave 5 (SHADE + WITCH) was the cliff and was softened.
- Escort is the featured mode: the menu opens on NIGHTFALL and lists Escort first. On 2026-10-23 the user asked to keep the other modes but focus new work on Escort, endorsements and cosmetics, map detail, BYTE/GYRO balance, and art/animation.
- The castle theme was too dark (near-black vertical faces under ACES tone mapping); its hemisphere light and wall/roof colours were raised. Debug `view(id)` keeps the human's camera angles, so screenshots taken through it can point at the sky — place the local player instead for QA shots.
- Cosmetics (`src/shared/cosmetics.ts` catalog, `src/client/collection.ts` storage, `src/client/gallery.ts` UI, `Studio` in `render.ts` for portraits in any skin/pose): items are `kind:hero:variant`. Only `Actor.skin/golden/endorsement` replicate (validated by `cleanLook`); emotes, sprays, and voice lines are simulation events (`Simulation.emote/spray/voice`, rate-limited) so every client and replay sees them. `GameRoom.handle` routes every post-join message for both the Node server and the Direct Connect host.
- Bot skins come from `botSkin(id, heroId)` (a hash), not the simulation RNG, so adding cosmetics did not change any seeded match.
- Night-themed spawn-room interiors (NIGHTFALL) are near black, like the castle theme was; revisit with the Escort map-detail pass.
- Escort map detail lives in `src/client/dressing.ts` (roads, lamps, checkpoint arches, delivery bay, themed payloads with a push-radius ring and state beacon, rooftop props, shop signs, skylines, landmarks). Everything there is visual only; the arena's 14 m outer walls hide low objects outside, so landmarks stand tall or on mounds. Mesh helpers moved to `src/client/meshes.ts`.
- Animation: models have knee groups (`Model.knees`); the walk cycle advances by distance travelled; `Model.cast` drives throw/ultimate/melee gestures from events; third-person and death cameras are pulled in front of walls (`GameRenderer.unblocked`) and hide the local model when the camera is tight.
- Balance survey (`scratchpad/balance.ts` pattern: N seeded bot matches across all core maps, per-hero win rate of the fielding team): before tuning, BYTE 67%, FORGE 66%, GRAV 34%, GLITCH 34%, AEGIS 38%, GYRO 49% (160 matches). Changes: BYTE 550 HP / 350 armor and boosters 15; FORGE turret 12 per shot; GRAV beam 10 and bubbles convert 0.4 energy per damage; AEGIS inspire 20/s; GLITCH bots use the translocator. Paired re-runs with the same seeds were not stable (bot matches diverge chaotically; ±8% swings), so judge changes on fresh seeds and look for consistent outliers.
- Kill attribution (`scratchpad/killkinds.ts`): 25% of BYTE's eliminations were Self-destruct and its Defense Matrix ate ~460 projectiles per match. Second round: Self-destruct falls from 1000 (≤10 m) to 300 (20 m); Call Mech costs 500; Matrix range 8 m, narrower cone, 1.67 s; fusion pellets 1.8. GRAV bots now bubble whoever is under fire and throw grenades (34% → 45%). GLITCH bots hack only sturdy targets and stealth less. SIEGE sentry 13 per round. GYRO adaptive shield base 150 and a 20-damage ram at rolling speed.
- The payload heals escorting attackers (10 HP/s within 5 m), as in OW1.
- Third round and controlled checks (seeds 5000–5099, 100 matches): BYTE 56% at baseline; disabling Matrix or eject each drops it ~4 points, so both stay. BYTE pellets 10. SIEGE ironclad 10% (68% → 56%). GLITCH 9 damage and opens fire from stealth inside 12 m. GYRO cannons 5.5, and its bot had been flipping between ball and mech at 16 m (half its life in ball form, unable to shoot); separate roll/unroll thresholds raised it from 31% to 38% on the same seeds. Single-hero win rates with 20–90 games swing ±8% between runs; GLITCH and GYRO remain the weakest bot heroes.
- Fourth round, GLITCH time use (`scratchpad/glitchdiag.ts`: one GLITCH forced onto each team, seeds 5000–5011): the bot was stealthed 50–80% of its life and firing only 7–30%, because the stealth trigger (no enemy within 30 m) fires most of the time and bots walk to the objective, not the enemy, so it walked around invisible holding fire. A stealthed GLITCH with over 90 HP now sets its goal to its target within 35 m and opens fire inside 18 m (inside 14 m tested slightly worse). Damage per 10 minutes on the same seeds: 3,300 / 10,300 / 7,700 before, 7,200 / 10,900 / 10,000 after; stealth share fell to 46–65%. Still well below the ~20,000 of most damage heroes, so GLITCH stays the weakest bot hero.
- Third-person muzzle flash: a small bright star at each model's barrel tip (hero colour for beams), shown for 60 ms after `status.fired` changes.

