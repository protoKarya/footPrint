#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
if [[ ! -f dist/server.js ]]; then
  npm run build
fi
exec npx electron desktop/main.mjs --no-sandbox "$@"
