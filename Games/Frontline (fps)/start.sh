#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
if ! command -v node >/dev/null 2>&1; then
  printf 'Node.js 22.12 or newer is required. Install Node, then run this launcher again.\n' >&2
  exit 1
fi
if [ ! -f node_modules/vite/bin/vite.js ] || [ ! -f node_modules/tsx/dist/cli.mjs ]; then
  npm ci --no-audit --no-fund
fi
npm run build
exec node node_modules/tsx/dist/cli.mjs server/index.ts
