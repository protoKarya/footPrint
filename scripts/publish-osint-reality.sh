#!/usr/bin/env bash
# Publish shared OSINT reality CAD → HUD + gaia data + gate /data (WAN).
# HOUSE stays private — denylist never leaves the footPrint working tree.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/public/data/reality"
ECO="${ECOPRIMALS_ROOT:-$(cd "$ROOT/../.." && pwd)}"
HUD="$ECO/infra/hud/site/public/data/reality"
SERVED="${HOME}/.local/share/gaia/data/reality"
GATE_DATA="$ECO/data/reality"
OPT_DATA="/opt/Gaia/data/reality"
DATA_ROOT="$(cd "$HUD/.." && pwd)"
GATE_ROOT="$ECO/data"

PRIVATE_GLOBS=(
  'gis-reality-seed.json'
  'gis-br-lock.json'
  'gis-corner-lock.json'
  'lan-wire-radio-tri.geojson'
  'lan-wire-radio-cad.geojson'
  'lan-wire-radio-cad-ingest.json'
  'lan1-lan2-wire-radio-tri.json'
  'local-cosmos-tri.geojson'
  'neighbor-houses.json'
  'neighborhood-membrane.json'
  'property-aerial.png'
  'game-real-gis-bridge.json'
  'gate-body.geojson'
  'kevin-me.geojson'
  'house-beacon-rays.geojson'
  'house-inner-tri.geojson'
  'house-inner-tri-ingest.json'
  'garage-*'
  'flint7-garage-relay.json'
  'flint-ears-garage-relay.geojson'
  'flint2-mikrotik-mesh-ears.json'
  'flint2-ap-live.json'
)

is_private() {
  local base="$1" g
  for g in "${PRIVATE_GLOBS[@]}"; do
    # shellcheck disable=SC2254
    case "$base" in
      $g) return 0 ;;
    esac
  done
  return 1
}

mkdir -p "$HUD" "$SERVED" "$GATE_DATA"
mkdir -p "$OPT_DATA" 2>/dev/null || true

copied=0
skipped=0
while IFS= read -r -d '' f; do
  base="$(basename "$f")"
  if is_private "$base"; then
    skipped=$((skipped + 1))
    continue
  fi
  cp -f "$f" "$HUD/$base"
  cp -f "$f" "$SERVED/$base"
  cp -f "$f" "$GATE_DATA/$base"
  if [[ -d "$OPT_DATA" ]]; then
    cp -f "$f" "$OPT_DATA/$base" 2>/dev/null || true
  fi
  copied=$((copied + 1))
done < <(find "$SRC" -maxdepth 1 -type f -print0)

export HUD DATA_ROOT GATE_ROOT OPT_DATA copied skipped
python3 <<'PY'
import json, os, shutil
from datetime import datetime, timezone
from pathlib import Path

hud = Path(os.environ["HUD"])
data_root = Path(os.environ["DATA_ROOT"])
gate_root = Path(os.environ["GATE_ROOT"])
opt_data = Path(os.environ.get("OPT_DATA") or "/opt/Gaia/data/reality")
copied = int(os.environ["copied"])
skipped = int(os.environ["skipped"])
plates = sorted(p.name for p in hud.iterdir() if p.suffix in {".geojson", ".json"})
manifest = {
  "ts": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
  "identity": "gaia@home",
  "principle": "OSINT UP · house PRIVATE · localhost is this body",
  "urls": {
    "localhost": "http://127.0.0.1:8080/data/reality/",
    "localhost_gate": "http://127.0.0.1:8443/data/reality/",
    "lan": "http://192.168.4.248:8080/data/reality/",
    "wan": "http://primals.eco/data/reality/",
    "repo": "https://github.com/protoKarya/footPrint",
    "forgejo": "forgejo:ecoPrimals/footPrint",
    "notes": "NOTES_FOR_NORTHGATE_GIS.md in footPrint",
  },
  "amalgamate": {
    "pull": "GET /data/reality/* + /data/footprint-osint-manifest.json",
    "heart": "GET /data/heart-pull.json → footprint_gis",
    "add": "gates/humans/agents may append OSINT plates; never house seed/BR/neighbors",
  },
  "private_never_publish": [
    "gis-reality-seed", "gis-br-lock", "gis-corner-lock",
    "lan-wire-radio-tri", "lan-wire-radio-cad", "lan1-lan2-wire-radio-tri", "local-cosmos-tri",
    "neighbor-houses", "game-real-gis-bridge", "gate-body", "kevin-me",
    "house-beacon-rays", "house-inner-tri", "garage-*", "property-aerial",
  ],
  "copied": copied,
  "skipped_private": skipped,
  "plate_count": len(plates),
  "plates": plates,
}
text = json.dumps(manifest, indent=2) + "\n"
targets = [
  data_root / "footprint-osint-manifest.json",
  Path.home() / ".local/share/gaia/data/footprint-osint-manifest.json",
  gate_root / "footprint-osint-manifest.json",
]
for t in targets:
  t.parent.mkdir(parents=True, exist_ok=True)
  t.write_text(text)
opt_root = opt_data.parent if opt_data.name == "reality" else opt_data
try:
  (opt_root / "footprint-osint-manifest.json").write_text(text)
except OSError:
  pass
print(f"manifest → {len(plates)} plates · {copied} copied · {skipped} private skipped")
PY

echo "published $copied OSINT → HUD · ~/.local/share/gaia · data/ · /opt/Gaia (skipped private=$skipped)"
