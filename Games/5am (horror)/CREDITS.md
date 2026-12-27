# Credits and licences

Everything here may be used in a game you give away or sell.

| What | From | Licence |
| --- | --- | --- |
| 3D engine | [three.js](https://threejs.org) 0.188 | MIT |
| Bark and spruce-needle photos behind the textures in `public/textures/` | [EZ-Tree](https://github.com/dgreenheck/ez-tree) 1.1.0 by Daniel Greenheck, which credits [TextureCan](https://www.texturecan.com/details/588/) for the pine bark and [Poly Haven](https://polyhaven.com) for the oak bark | MIT; TextureCan and Poly Haven are CC0 |
| Recordings behind the owls, howls, branches, knocks and the mimic's steps and unfolding in `public/audio/ambient/` and `public/audio/mimic/` | [game-sound-effects](https://www.npmjs.com/package/game-sound-effects) 0.2.6: Kenney, OpenGameArt and Freesound | CC0 |
| The model that spoke the lines in `public/audio/voices/` | [VoxCPM2](https://huggingface.co/openbmb/VoxCPM2) by OpenBMB | Apache 2.0; it is not part of the game, only the recordings made with it |
| The hiker's head, hands, skin, eyes, brows and teeth | [MakeHuman](http://www.makehumancommunity.org), base mesh and system assets | CC0 |
| Recordings behind the sounds in `public/audio/sfx/` | [game-sound-effects](https://www.npmjs.com/package/game-sound-effects) 0.2.6: Kenney, OpenGameArt and Freesound | CC0 |
| National Park typeface | [The National Park Project](https://github.com/benhoepner/National-Park) | SIL Open Font License 1.1 |
| Special Elite typeface, on the typed letter | [Astigmatic](https://fonts.google.com/specimen/Special+Elite) | Apache License 2.0 |
| Reenie Beanie typeface, for handwriting | [James Grieshaber](https://fonts.google.com/specimen/Reenie+Beanie) | SIL Open Font License 1.1 |

The fire, the match, the clock and the axe in `public/audio/sfx/` are also cut from those recordings; the crack of a splitting log is several of them laid together.

The voices belong to no real person: the model made each one up from a description, and `tools/prepare_voices.py` works on them after that. The monster's drumming, its scream and bite, and the breaking window are calculated by `tools/prepare_monster_sounds.py`. The wind, insects and creaking wood are calculated by `tools/prepare_forest_audio.py`, and the heartbeat by `tools/prepare_heartbeat.py`. The truck's engine, its starter and the road under its tyres are calculated by `tools/prepare_truck_sounds.py`, which also cuts the sounds of its doors, hood and fuel and of the gate from the recordings above. The moment the engine catches is one of those recordings.

The bark, needles and sounds were cut, layered and recoloured from those sources with the scripts in `tools/`. The leaf litter, trail, ferns, grass, boards, logs, stone, cloth and rug are drawn by `tools/prepare_textures.py`. The cabin and everything in it is modelled in code. The hiker's clothes, the way he melts, and the whole wendigo were made for this game in Blender 5.3, from nothing. The hiker himself is shaped from MakeHuman's man, and is nobody in particular.

## EZ-Tree licence

MIT License. Copyright (c) 2024 Daniel Greenheck

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
