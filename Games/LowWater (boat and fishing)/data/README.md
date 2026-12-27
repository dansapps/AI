# Tuning the fishing

Every number behind the fishing is in [`fishing.json`](fishing.json): how fish think, how the line behaves, what each rod, reel, line and lure is good at. No code has to change to adjust it.

1. Edit `fishing.json`.
2. Check it: `node tools/fishsim.cjs --check`
3. See what it does: `node tools/fishsim.cjs --balance` or `--bites` (a few seconds each)
4. Put it in the game: `python3 build.py`

[`fishing.schema.json`](fishing.schema.json) describes every setting. An editor that knows JSON Schema, such as VS Code, shows the descriptions as you type and marks mistakes.

Units are metres, seconds, kilograms and grams. Most other values run from 0 to 1.

## The parts

| Part | What it sets |
| --- | --- |
| `sim` | The clock: steps a second, and the most one slow frame may count for |
| `modes` | Multipliers for Arcade and Simulation, and gentler rules until the first fish is landed |
| `cast`, `splash` | The meter, how far and how straight a cast goes, how loudly a lure lands and how far that frightens fish |
| `retrieve`, `cadence` | The five speeds, and how the game reads what your hands are doing |
| `mind` | How interest and fear grow, what a change of pace is worth, how a spot wears out (`pressure`), how far off fish turn toward a lure (`hail`) |
| `bite`, `hookset` | What frightens a fish that has the lure in its mouth, and what makes the hook go in |
| `fight` | Pull, stamina, drag, the stretch of the tackle, slack, jumps, wear, cover, and the rounds of the legends |
| `landing` | The last dive, the meter, how many heaves |
| `snag`, `belly` | Catching on weeds, timber and rock; the bow that wind and current put in the line |
| `water`, `events` | Clarity, current, weeds, fallen trees and the barometer for each region; boils of baitfish, gusts and debris |
| `archetypes` | Nine temperaments. Every species has one |
| `rods`, `reels`, `lines`, `lures` | Tackle, each with what it gives up |
| `crane` | Fishing with the Ironside's crane: what the heavy hook and the basket are, what comes to them, how fast the basket may be winched up before its lid springs open |
| `species` | 76 fish: size, looks, waters, bait, temperament, and anything that sets one apart (`override`). `tier` is the rarity from 0 to 6; what is above 4 is too big for any rod to lift and only comes in with the Beast Catcher's net |

**Keep the order of the four tackle lists and of the species.** Saved games remember them by position. Add new ones at the end.

## Recipes

**Make fights shorter for everyone:** lower `fight.tire.base`. For giants only, lower `fight.tire.giant`.

**Make fish bolder:** raise `mind.gain`, or lower `mind.threshold`. For one temperament, raise its `curiosity` or lower its `wariness`.

**Give more time to strike:** raise `commit` in an archetype's `bite`, or `window` in `modes` for a whole mode.

**A species that jumps more than its relatives:**

```json
"override": {"fight": {"breach": 1.5}}
```

Numbers under `override.fight` multiply the archetype's. Everything else in `override` replaces it.

**A fuller basket:** raise `crane.basket.room`, or the first number of `crane.basket.shoal.size` for more fish at a time. `most_cm` is the longest fish that fits.

**Tackle for later:** `needs` on a rod or a line is how many Mythical fish must have been landed before the shop sells it. Leave it out and anyone can buy it.

**A new line:** add it at the end of `lines`. The check refuses a line, rod or reel that is at least as good as another in every way, so that each stays a choice.

## Watching it work

```bash
node tools/fishsim.cjs --fight "Northern Pike"
```

prints one fight blow by blow: every change of state, tension spike, run of the drag, jump and hookset.

```bash
node tools/fishsim.cjs --minutes 6 --lure "Copper spinner" --region 0
```

fishes the test lake for six minutes and prints why each fish did or did not want the lure. With `--basket` or `--crane` the same goes for the crane's two rigs. Add `--only state,tension,drag` to see less. `--help` lists the rest.

In the game, **F4** shows the same facts live.
