#!/bin/bash
# build.sh, @version 4.0.0
# Makes all three models, in about 10 minutes with a good graphics card:
#
#   MAKEHUMAN=<folder> bash scripts/build.sh
#
# MAKEHUMAN is a folder with two public domain (CC0) downloads in it:
#   mh/   git clone https://github.com/makehumancommunity/makehuman
#   x/    makehuman_system_assets_cc0.zip, unpacked, from files.makehumancommunity.org/asset_packs
# Results land in game/v4, pictures/v4 and mimic-v4.blend next to this folder. Set
# MIMIC_WORK to put the in-between results (2 GB) on a faster disk, and MIMIC_CPU=1 to
# leave the graphics card alone.
set -e
here=$(cd "$(dirname "$0")" && pwd)
top=$(dirname "$here")
: "${MAKEHUMAN:?Set MAKEHUMAN first, see the top of this file}"
export MAKEHUMAN MIMIC_WORK=${MIMIC_WORK:-$top/work} PYTHONDONTWRITEBYTECODE=1
mkdir -p "$MIMIC_WORK"
step() {
  bash "$here/blender.sh" "$@" > "$MIMIC_WORK/log-$(basename "$1" .py)-$(basename "${2:-all}").txt" 2>&1 || { echo "failed: $*, see the logs in $MIMIC_WORK"; exit 1; }
}
cp "$here/poses.json" "$MIMIC_WORK/poses.json"
echo "Sculpting"
step walker.py dress-coat coat & a=$!; step walker.py person & b=$!; step walker.py hood legs pack & c=$!; step wendigo.py sculpt & d=$!
wait $a; wait $b; wait $c; wait $d
echo "Making the game models"
step walker.py low & a=$!; step wendigo.py low & b=$!
wait $a; wait $b
echo "Copying the sculpts onto them"
step walker.py bake
step walker.py bake-melt
step wendigo.py bake
step export.py "$top/game/v4"
echo "Writing the Blender file and the pictures"
step scene.py "$top/game/v4" "$top/mimic-v4.blend" "$top/pictures/v4"
echo "Done"
