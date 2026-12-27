#!/usr/bin/env bash
# Starts LOWWATER in a Chromium-based browser.
#   bash play.sh            open the game directly (no server needed)
#   bash play.sh --serve    host it on this computer only, at http://localhost:8617
#   bash play.sh --build    rebuild index.html from src/ first
# BROWSER_BIN=/path/to/browser picks a specific browser.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

serve=0
for arg in "$@"; do
  case "$arg" in
    --serve) serve=1 ;;
    --build) python3 build.py ;;
    -h|--help) sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $arg (try --help)" >&2; exit 2 ;;
  esac
done
[[ -f index.html ]] || python3 build.py

browser="${BROWSER_BIN:-}"
if [[ -z "$browser" ]]; then
  for name in chromium google-chrome-stable google-chrome brave microsoft-edge-stable vivaldi-stable; do
    if command -v "$name" >/dev/null; then browser="$name"; break; fi
  done
fi

if (( serve )); then
  port="${PORT:-8617}"
  url="http://localhost:$port/"
  python3 -m http.server "$port" --bind 127.0.0.1 >/dev/null 2>&1 &
  server=$!
  trap 'kill "$server" 2>/dev/null || true' EXIT
  sleep 0.6
  kill -0 "$server" 2>/dev/null || { echo "Port $port is busy. Try PORT=8700 bash play.sh --serve" >&2; exit 1; }
else
  url="file://$(python3 -c 'import pathlib,urllib.parse;print(urllib.parse.quote(str(pathlib.Path("index.html").resolve())))')"
fi

if [[ -n "$browser" ]]; then
  "$browser" --new-window "$url" >/dev/null 2>&1 &
else
  echo "No Chromium-based browser found, using the default browser."
  xdg-open "$url" >/dev/null 2>&1 &
fi
echo "LOWWATER: $url"
if (( serve )); then echo "Press Ctrl+C to stop the server."; wait "$server"; fi
