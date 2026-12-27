# The fishing simulation

`angling.js` holds the rules and nothing else. It draws nothing, plays nothing and never touches the browser, so the same file runs in the game and in [`tools/fishsim.cjs`](../tools/fishsim.cjs). `bot.js` is a robot angler that presses the same buttons a person has, after a person's reaction time.

```
data/fishing.json ─┐
                   ├─ Angling.create(cfg, env, {hooks}) ─ step(dt), press(button, down), notch(±1)
the world (env) ───┘          │
                              └─ hooks ─ picture, sound, HUD, telemetry
```

- **`cfg`** is the tuning file.
- **`env`** answers questions about the world: depth, cover, current, wind, light, where the angler stands. The full list is above `create` in `angling.js`.
- **`hooks`** report what happened. `sim.hooks.on('onDragScream', speed => …)` adds a listener. `Angling.HOOKS` lists them all with their arguments.

## The loop

| State | What happens | Leads to |
| --- | --- | --- |
| `idle` | Read the water, change tackle, set the drag | `aiming` |
| `aiming` | The meter climbs and falls. Wind, timing and a lure that does not suit the rod spread the cast | `airborne` |
| `airborne` | A thrown weight in the wind. The splash frightens fish near it | `drifting` |
| `drifting` | The lure sinks and rides the current. A bow grows in the line | `retrieving`, `bite_tease` |
| `retrieving` | Steady, twitched, jigged or dragged along the bottom. Snags and floating weed | `drifting`, `bite_tease` |
| `bite_tease` | Tap, nibble, commit | `hookset`, or back to `drifting` |
| `hookset` | The sweep. Reaction, rod action, stretch and the bow in the line decide how well it holds | `fighting`, `drifting` |
| `fighting` | Line, drag, stamina, runs, jumps | `landing`, `resolved` |
| `landing` | The fish lies alongside: brace and heave, unless it makes a last dive | `fighting`, `resolved` |
| `resolved` | The account of the fight | `idle` |

`FLOW` in `angling.js` is that table. Any other change of state is refused.

The basket of the crane goes through the same states with rules of its own. `lower` takes the place of the cast, `basketStep` watches who swims in and out, `shutLid` takes the place of the hookset, and in `fighting` the only question is how fast it may come up (`hoistStep`). What lies in it is in `s.inside`; the `onBasket` hook reports `in`, `out`, `empty`, `shut` and `spill`.

For the crane the world answers three more questions: `boom()` where the cable hangs, and `shoal()` and `summon()` when the bait has been in the water for a while and something should turn up.

The three Mythical creatures are not simulated here. `seize()` puts one on the hook, `env.special(dt)` runs its fight, and the host ends it with `lose()`, `alongside()` and `lifted()`.

## Fish

Each fish is an agent: `patrol → curious → investigate → strike → hooked → thrash → breach → exhausted → escaped`. Thirty times a second it compares what draws it (`attraction()`) with what puts it off (`unease()`). There is no table of random bites. `attraction()` returns its parts by name, and the telemetry prints them, so you can always see why a fish did not take.

## The clock

`step(dt)` cuts any frame into steps of 1/120 s and never counts more than `sim.max_dt` of it. The same seed gives the same story, line for line.
