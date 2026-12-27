# Merging the mimic made in Blender

Creature version 3, 2026-12-25. Made against main at 23d8710 (0.7.0 with the mimic merged). Everything here replaces a file of the same path, or is new. The 40 bones, `poses.js` and `mimic-body.json` stay as they are, so new poses (talk, tilt, wave, point) work without changes.

| File | What |
| --- | --- |
| `public/models/mimic.bin` | both bodies, 1.6 MB (was 3.1). New layout, zipped |
| `public/textures/mimic-hiker-*.webp`, `mimic-true-*.webp` | six new pictures, 1.9 MB: colour (`paint`), bumps (`normal`), and shade, wetness and bark (`surface`) |
| `src/ai/body/model.js` | reads the new layout. `readModel` is now async |
| `src/ai/body/hide.js` | the skin uses the pictures; the change is new, see below |
| `src/ai/body/MimicBody.js` | loads the pictures, and shows both bodies during the change |
| `src/ai/body/Rig.js`, `Motion.js` | a few lines, see below. If `Motion.js` has changed since, put these lines in by hand |
| `tests/mimic-body.test.js` | `await readModel(...)`, and the function round it is `async` |
| `viewer.html` | says creature version 3 |

Delete `tools/sculpt_mimic.py`: it writes the old layout, and the scripts in `art/mimic/scripts` take its place. With these files the built game is 12.9 MB, 0.4 MB more than with the old body (the limit for a page is 16 MB).

The version lines say 0.7.0, so the version test passes; `release.js` stamps them.

The lines in `Rig.js`: a second array `this.reach = new Float32Array(bones.length)` after `this.grow`, and `setGrowth()` uses `this.reach[i]` instead of `this.grow[i]`. In `Motion.js`, at the end of `#grow`, in place of `rig.setGrowth();`:

    // The small head rides up on the swelling chest before it swells itself.
    rig.reach.set(rig.grow);
    for (const i of [rig.index.neck, rig.index.head]) rig.reach[i] = Math.max(rig.grow[i], rig.grow[rig.index.chest]);
    rig.setGrowth();

## What is different in the game

- The change from hiker to giant. Before, the hiker was swapped for a folded giant. Now the giant swells inside the raincoat, and the coat tears open with a raw edge where the body under it has grown. The hiker's own small head rides on top of the huge body for a moment, before it swells too. `state.unfold` works as before, both ways.
- `lips` opens the hiker's mouth: small teeth above and below, dark behind them.
- The hood is a piece of its own on the head bone. It covers the collar, so the head can turn 150 degrees without wringing the coat.
- The hiker's coat was simulated in the pose `stand` of `hiker`, so its folds are right there. With an arm raised the sleeve creases at the armpit.

## Checks

On main at 23d8710 with these files: all 338 unit tests passed, and so did `mimic.mjs` on the mimic's test page, `play.mjs`, `things.mjs` and `endure.mjs`. Also looked at on a GeForce RTX 5070 Ti in the viewer page. Not measured: the frame rate, on any card. There are about as many triangles as before.

`evening.mjs` needs one line, or it can fail at "the hearth is cold" (it did in 5 of 6 late runs here). The check reads the hearth before the first frame has run, when it still shows the embers of the night (heat 0.13). That was so before too; with these files the first frame takes longer in the test's software rendering, so the check loses the race more often. Before `check('it is still light, ...` put:

    await play(0.1);

With that line it passed (one run). The game itself is not at fault.

## Simplifications, for DEV_STATE.md

- Cloth does not move by itself: the coat, the straps and the rags follow the bones.
- The hiker has three fingers and a thumb on each hand. That is meant.
- The branches on the giant's back are stiff and pass through trees and the edge of the roof.

## Text for CHANGELOG.md

- The mimic was made anew in Blender. The lost hiker has a real raincoat with buttons and pockets, a rucksack, wet hair, and a face that is almost right. Come close and look at the hands.
- The true form is muscle, bark and roots, 12 feet tall, with a mouth full of human teeth under the hiker's small face. It still wears what is left of the raincoat.
- When it changes, it bursts out of the coat instead of growing out of a copy of itself.

## For CREDITS.md

The mimic's models and their pictures were made for this game in Blender 5.3, from nothing. No outside material.
