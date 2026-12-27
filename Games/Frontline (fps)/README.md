# Frontline Protocol

![Frontline Protocol: 6v6 matches against bots on three maps](docs/demo.webp)

A local 3D, first-person, 6v6 hero shooter inspired by Overwatch 1.

It has all 32 Overwatch 1 hero archetypes (as original heroes), 18 maps across Escort (6), Control, Assault, and Hybrid, Quick Play and Competitive rules, Arcade modes, bots that use every kit, Play of the Game, and LAN multiplayer. It is **not yet at full Overwatch 1 parity**. [The parity tracker](docs/PARITY.md) records the remaining work and the limits of implemented mechanics.

## Play

**Open `frontline.html` in a desktop browser** (Chrome, Edge, or Firefox with WebGL). That single file is the whole game: no install, Node.js, server, or internet connection is needed. Copy it to any computer and double-click it.

Pick a hero, a **Mode · Map**, the **Rules**, and the bot difficulty, then choose **Play** for a 6v6 match against bots. **Practice Range** has six stationary targets that respawn. Settings, key bindings, and your career profile (level, per-hero stats) are saved in the browser.

- **Modes:** Escort (the featured mode; the menu opens on it), Control (best of three on three stages), Assault, Hybrid, and the Arcade modes Team Deathmatch, free-for-all Deathmatch, Elimination, Capture the Flag, and **Co-op wave defense** (four players hold a castle gate against eight waves; the bot difficulty setting scales the waves).
- **Rules:** Quick Play, Competitive (teams swap sides; the better attack wins), Mystery Heroes (a random hero every respawn), and No Limits (any lineup).
- **Hero Gallery** (top of the menu): 32 heroes × 11 skins (rare recolours, epic finishes, legendary costumes), golden weapons, victory poses, emotes, sprays, and voice lines. Each level-up awards a loot box (four items, at least one rare); duplicates and loot become credits for buying items directly. Golden weapons cost competitive points from Competitive matches.
- **Endorsements:** after a match, endorse up to three players (Sportsmanship, Shot caller, Good teammate). Bot teammates endorse standout games; your endorsement level (1–5) shows beside your name.
- **Custom game** (top of the menu): players per team, bot backfill, and respawn, ultimate, damage, and healing multipliers.

### Multiplayer from the single file (Direct Connect)

Choose **LAN Match → Direct Connect**. One player chooses **Host a match** and starts playing immediately. Each other player:

1. Chooses **Join a match**, which copies a *join code*, and sends it to the host by any chat or message.
2. The host presses **Esc**, pastes the join code under *Invite a player*, and sends back the *reply code* it creates.
3. The joining player pastes the reply code and presses **Connect**.

The host's browser runs the match for everyone (up to 12 players; bots fill the rest), so the host should keep their tab open. By default this only works on the same network and contacts no outside service. Ticking **Allow internet connections** (both players) adds a public STUN server so players on different networks can often connect; strict routers can still block it. Tick **Join as a spectator** to watch without taking a slot.

### Optional: dedicated server rooms

The Node server is still available for room codes and a host-independent match. It requires Node.js 22.12+:

```bash
bash start.sh
```

Open **http://localhost:3000**, or this machine's LAN address on port 3000 from other devices, then choose **LAN Match → Server room**. Leave the room code empty to create a room; others enter that code. `FRONTLINE_PORT=3001 npm start` selects another port.

## Controls

| Control | Action |
| --- | --- |
| WASD / mouse | Move / aim |
| Left / right mouse | Primary / secondary fire |
| Space | Jump; some heroes have aerial passives |
| T (hold) | Communication wheel (group up, need healing, ultimate status, …) |
| G (hold) | Cosmetics wheel: spray, voice line, emote, hello |
| Enter | Team chat |
| Shift / E | Hero abilities |
| Q | Ultimate at 100% charge |
| R | Reload |
| V or F | Quick melee |
| Ctrl or C | Crouch |
| H | Hero details and swap in spawn or while eliminated |
| Tab (hold) | Scoreboard |
| Escape | Pause / release the mouse |
| 1 / 2 as Solace | Staff / blaster |

Hero details describe every ability. Settings include sensitivity, field of view, volume, graphics quality, player name, voice callouts, invert look, crosshair style and colour, enemy colour, key bindings, and controller look speed. Standard gamepads work: sticks move and aim, triggers fire, bumpers use abilities, face buttons jump, crouch, reload, and use the ultimate.

## Implemented play

- 6v6 with 2-2-2 role lock (or custom team sizes); Assemble Your Team during preparation; heroes can be changed in spawn or while eliminated.
- 32 heroes with full kits, including transformations (mech/pilot, duplicate), deployables (turrets, teleporters, shield generators), destructible ice walls, freeze, hack, stealth, immortality, and amplification.
- Shared fixed-step simulation: headshots, armor, shields, temporary health, barriers, crowd control, damage-over-time, ultimate charge, environmental kills.
- Control on symmetric three-stage maps; Escort with distance-based payload speed, checkpoints, rollback, and forward spawns; two-point Assault; Hybrid; Competitive side swaps with progress and time-bank tie-breaks; Team Deathmatch, Elimination, Capture the Flag, Mystery Heroes, No Limits, and co-op wave defense.
- 18 maps (Escort: NIGHTFALL, REDROCK, FROSTLINE, HARBOR, MERIDIAN, SOLSTICE; Control: HELIOS, AURORA, SAKURA, NEON; Assault: SANCTUM, KUROMORI, IRONWORKS, ORBITAL; Hybrid: EASTBROOK, SILVER CITY, DUSTWATER, MIRAGE) with high ground and pits, the co-op arena RAVENCREST, and a practice range.
- Bots: 2.5D navigation, focus fire, retreating to heal, escaping telegraphed ultimates, regrouping, and responses to comms callouts.
- Death cam, Play of the Game, end-of-match cards, medals, career levels, per-hero records, a competitive skill rating, and full replays of solo matches (Watch Replay on the results screen).
- Multiplayer: Direct Connect (browser-hosted, WebRTC) and Node server rooms, compact snapshots, client-side movement prediction, team chat, comms wheel, and spectators.

## Development

```bash
npm install
npm run dev       # Vite on port 5173; solo game works immediately
npm start         # In a second terminal for LAN testing; socket proxy is configured
npm run check     # TypeScript
npm test          # Simulation and real WebSocket integration tests
npm run build     # Type-check, package dist/ for the server, and write the single-file frontline.html
npm run build:html  # Only rebuild frontline.html
```

The NAS filesystem does not support symlinks. `.npmrc` disables npm binary links; all scripts call actual entry points directly. Do not replace them with assumptions about `node_modules/.bin`.

The production server serves `dist/` and `/socket`. A plain static server can also serve `dist/` for solo play, but LAN rooms need the Node server. All application code and assets are local; the production client has no external API dependency.

Browser regression checks (they test `frontline.html` by default; set `FRONTLINE_TEST_URL=http://127.0.0.1:5173/?debug` to test the dev server):

```bash
npm run test:browser
```

The smoke test uses a Chromium installation already on this workstation. Set `FRONTLINE_CHROME` to another executable, or install Playwright's Chromium through `node node_modules/playwright/cli.js install chromium`. It checks real UI interactions, keyboard movement, mouse fire, damage, reload, scoreboard, hero swap, blink, pause/resume, and results. `?debug` explicitly enables local development inspection hooks; normal URLs do not expose them.

## Project layout

- `src/shared/` — hero definitions, maps, deterministic simulation, collision/navigation, objectives, and common types.
- `src/client/` — Three.js renderer, menus/HUD, input, sound, and network transport.
- `server/index.ts` — static HTTP server, WebSocket rooms, authoritative simulation.
- `tests/` — simulation, network integration, and browser smoke tests.
- `docs/PARITY.md` — target, remaining scope, and acceptance evidence.
- `docs/DEVELOPMENT.md` — current implementation decisions and continuation notes.

## Verification scope

The automated tests verify concrete combat interactions, objective transitions, bot engagement, and two live WebSocket clients. Browser tests exercise the actual controls. Passing these checks does not establish full parity, production Internet multiplayer readiness, final balance, or final art quality. The remaining work is tracked explicitly.
