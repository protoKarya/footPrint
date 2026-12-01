#!/usr/bin/env bash
# Internal/dev shim — humans use `footprint` (install-live-app.sh).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
exec "$ROOT/scripts/footprint" "$@"
