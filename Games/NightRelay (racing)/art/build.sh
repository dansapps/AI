#!/bin/bash
# Rebuild every car and wheel in parallel:  art/build.sh [output folder]
export PYTHONDONTWRITEBYTECODE=1
here=$(cd "$(dirname "$0")" && pwd); out=${1:-$here/../public/assets/cars}; mkdir -p "$out"; log=$(mktemp -d)
for c in wheels vesper vale rook kite moss lux; do blender -b --python "$here/export.py" -- $c "$out" > "$log/$c.txt" 2>&1 & done; wait
grep -hE "^RESULT|Error|Traceback" "$log"/*.txt
