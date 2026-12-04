#!/usr/bin/env bash
# Dogfood: serve FootPrint SPA via petalTongue (NUCLEUS render primal).
# Open http://127.0.0.1:8096/index.html  (root / is petalTongue dashboard shell)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PT="${PETALTONGUE_BIN:-$ROOT/../../infra/plasmidBin/primals/x86_64-unknown-linux-musl/petaltongue}"
DOC="$ROOT/dist/client"
PORT="${FOOTPRINT_PT_PORT:-8096}"

if [[ ! -f "$DOC/index.html" ]]; then
  echo "building FootPrint…"
  (cd "$ROOT" && npm run build)
fi
mkdir -p "$DOC/data/reality"
cp -a "$ROOT/public/data/reality/footprint-compass-scene.json" "$DOC/data/reality/" 2>/dev/null || true

echo "petalTongue → FootPrint SPA  http://127.0.0.1:${PORT}/index.html"
exec "$PT" --family-id gaia-pi-footprint web --bind "127.0.0.1:${PORT}" --docroot "$DOC" --spa
