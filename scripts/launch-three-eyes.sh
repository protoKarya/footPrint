#!/usr/bin/env bash
# ONE FootPrint Desktop app — three Pi-eyes inside one window.
# Relaunch focuses the existing instance (single-instance lock).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export DISPLAY="${DISPLAY:-:1}"

echo "FootPrint ONE APP · three Pi-eyes (left·center·right)"
echo "relaunch = focus same window (does not open 3 apps)"

exec bash "$ROOT/scripts/run-desktop.sh" "$@"
