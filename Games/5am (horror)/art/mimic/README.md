# The mimic, made in Blender

Creature version 4, 2026-12-25: a friendly hiker, the same man melted, and the wendigo he turns into. Versions 3 and 3.1, the raincoat figure and the bark giant, are kept beside it.

| Folder or file | What |
| --- | --- |
| `mimic-v4.blend` | open this one: all three models on their skeletons, painted, with the game's poses to pick from |
| `pictures/v4/` | what they look like |
| `game/v4/` | the model and the nine pictures the game loads. They belong together; the code for them is in the game from 0.11.0 on |
| `scripts/` | makes all of the above; the scripts of 3.0 and 3.1 are in `old-scripts/` |

## In Blender

Open `mimic-v4.blend`. There are three collections, "Hiker", "Hiker, melted" and "Wendigo". Select a skeleton, go to Pose Mode, and choose one of the game's poses in the Action Editor (for example "Hiker: wave"). The bones are the game's 40 bones, so what you see is what the game does.

## Making them again

    MAKEHUMAN=<folder> bash scripts/build.sh

That needs Blender 5.3, ImageMagick and two free downloads; the top of `build.sh` says which. One step alone, for example only the head and hands:

    MAKEHUMAN=<folder> bash scripts/blender.sh walker.py person look

| Script | What it does |
| --- | --- |
| `skeleton.py` | the 40 bones, the same numbers as the game |
| `human.py` | an ordinary man out of MakeHuman's base mesh, face shapes, skin, eyes and brows |
| `person.py` | his look: beard, short hair, eyes, hands, the wool hat |
| `melt.py` | how he comes apart: where every point hangs in the end, and what is under the skin |
| `hiker.py`, `walker.py`, `cloth.py` | his clothes, boots and rucksack, and all his parts step by step |
| `wendigo.py` | the monster: shape, hide, bone, antlers, teeth, mane, and its game model |
| `clay.py`, `noise.py`, `paint.py` | digital clay, the mesh made from it, and its colours |
| `lowpoly.py`, `bake.py`, `export.py` | fewer triangles, the sculpt copied onto them as pictures, and the files the game loads |
| `scene.py`, `stage.py` | the `.blend`, the pictures, lights and cameras |
| `giant.py`, `true_form.py`, `rags.py`, `face.py` | the giant of version 3. Some helpers in them are still used |
| `game_poses.mjs` | asks the game how it holds each pose |

## Numbers

| | Hiker | Wendigo |
| --- | --- | --- |
| Height | 1.75 m (5 ft 9 in) | 3.6 m (12 ft), 4.5 m with its antlers |
| Triangles in the game | 45,000 | 61,000 |

A new version gets a new number: a new `.blend`, new folders in `pictures/` and `game/`, and the old ones stay.
