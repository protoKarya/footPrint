#!/usr/bin/env bash
# Seal private FootPrint reality plates with bearDog BirdSong (mitoBeacon).
# Ciphertext lands in HUD public/data/sealed/ — safe to push; seed never travels.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
# script lives protists/footPrint/scripts → repo root is ../../..
ROOT="$(cd "$(dirname "$0")/.." && pwd)/../.."
ROOT="$(cd "$ROOT" && pwd)"
python3 "$ROOT/protists/footPrint/scripts/seal-private-birdsong.py"
echo "sealed → infra/hud/site/public/data/sealed/"
