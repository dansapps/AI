#!/bin/sh
# blender.sh, @version 3.0.0
# Runs one script inside Blender without opening a window:
#   ./blender.sh giant.py sculpt dress
here=$(cd "$(dirname "$0")" && pwd)
script=$here/$(basename "$1"); shift
blender -b --factory-startup --python-exit-code 1 --python-expr "import sys; sys.path.insert(0, '$here')" --python "$script" -- "$@"
