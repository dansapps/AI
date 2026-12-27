# How the missions and the graphics work

The flight simulator is described in [MODEL.md](MODEL.md). This is about everything around it.

## Source map

| File | Holds |
| --- | --- |
| `src/main.ts` | Screens (title, free-flight menu, flight, mission), settings, pause, results |
| `src/files.ts` | Reads files from the web server or from inside the single HTML file |
| `src/engine/air.ts` | Uniforms that every material sees, and the changes to three's shader chunks: haze coloured by the sky, mountain shadows, cloud shadows. `dress()` adds code to a standard material |
| `src/engine/sky.ts` | Scattering in the air, clouds with a body, sun, reflections, and `hours`: every time of day and weather with its numbers |
| `src/engine/surface.ts`, `ground.ts` | Ground textures computed at start; the land as patches whose detail falls with distance |
| `src/engine/forest.ts` | Trees: branches close by, pictures of the same tree from 81 directions further away |
| `src/engine/water.ts` | Waves, mirror image, shallows, foam, rings |
| `src/engine/post.ts` | Contact shadows, light shafts, motion blur, bloom, exposure, colour, lens effects |
| `src/engine/stage.ts` | Puts these together; quality levels |
| `src/fjord.ts`, `src/land.ts` | The fjord's heights, sites, roads and woods; the practice lake on the same renderer |
| `src/view.ts` | The civil helicopter and its cameras |
| `src/ops/battle.ts` | Units, weapons, damage, enemy behaviour. `spec` and `difficulties` hold the balance |
| `src/ops/flight.ts` | The direct flight model of the missions |
| `src/ops/missions.ts` | Missions as lists of tasks. A new one needs an entry in `list` and a branch in `build` |
| `src/ops/game.ts` | Runs a mission: input, camera, slow motion, checkpoints, score, rain and lightning |
| `src/ops/fx.ts`, `sound.ts`, `hud.ts` | Particles, tracers, debris and light; computed sound and music; the helmet display |

## Things to know

- three.js is patched through `T.ShaderChunk` in `air.ts`. After an update of three, `install()` stops with a message if the light loop has changed.
- Materials with their own `onBeforeCompile` must call `share(shader)`, or the haze has no values.
- `T.Vector4()` starts with w = 1. For slots that mean "off" at w = 0, say so.
- Collisions with the ground use the same triangles that are drawn.

## Art

```bash
python3 tools/fjord.py
blender -b -P tools/art/shrike.py --
blender -b -P tools/art/foes.py -- boar
```

`fjord.py` (numpy and gcc) lets rivers carve the mountains. The models are built and baked by Blender 5.3 from scripts, with `kit.py` as the shared toolbox. `foes.py` takes one name: boar, flak, sam, truck, boat, vulture, wasp, goliath or base. Add a `.png` path and `quick` for a picture without baking. Bake at most two at a time on a 16 GB card. Everything lands in `public/ops`. No model, texture or sound was downloaded.

## In the browser console

`kestrel.ops.begin('gorge', 1, 3)` starts a mission (light, gorge, left, stand) on a difficulty (0 to 2) at a task. `kestrel.ops.battle.player.god = true` makes the player safe.
