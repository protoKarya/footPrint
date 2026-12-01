#!/usr/bin/env bash
# Humans: just run `footprint`. This shim stays for Gaia scripts.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if command -v footprint >/dev/null 2>&1; then
  exec footprint "$@"
fi
exec "$ROOT/scripts/footprint" "$@"
