#!/usr/bin/env bash
# Install FootPrint as a LIVE desktop app — human never types npm.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN_DIR="${XDG_BIN_HOME:-$HOME/.local/bin}"
APP_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
LIB_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/footprint-app"

mkdir -p "$BIN_DIR" "$APP_DIR" "$LIB_DIR"

# Ensure CAD client+server exist (Gaia/agent runs this — not the human)
if [[ ! -f "$ROOT/dist/server.js" || ! -f "$ROOT/dist/client/index.html" ]]; then
  echo "building FootPrint once…"
  (cd "$ROOT" && npm run build)
fi
if [[ ! -x "$ROOT/node_modules/electron/dist/electron" ]]; then
  echo "fetching electron runtime once…"
  (cd "$ROOT" && npm install electron@39.2.3 --no-save --no-fund --no-audit 2>/dev/null || npm install --no-fund --no-audit)
fi

# Stable app tree pointer (so PATH bin survives moving shells)
ln -sfn "$ROOT" "$LIB_DIR/current"

# PATH command: just `footprint`
install -m 0755 "$ROOT/scripts/footprint" "$BIN_DIR/footprint"
# Also short alias
ln -sfn "$BIN_DIR/footprint" "$BIN_DIR/FootPrint" 2>/dev/null || true

# .desktop — Exec is the bin, NEVER npm
cat > "$APP_DIR/footprint-gaia.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=FootPrint
GenericName=Gaia Earth CAD
Comment=One Earth · Three Pi-eyes — live GIS/CAD workstation
Exec=$BIN_DIR/footprint
Path=$ROOT
Icon=applications-gis
Terminal=false
Categories=Education;Science;Geography;Office;
Keywords=GIS;CAD;Earth;Gaia;OSINT;FootPrint;
StartupNotify=true
StartupWMClass=FootPrint
EOF

update-desktop-database "$APP_DIR" 2>/dev/null || true

echo "LIVE APP INSTALLED"
echo "  command : footprint"
echo "  menu    : FootPrint (applications)"
echo "  bin     : $BIN_DIR/footprint"
echo "  tree    : $LIB_DIR/current → $ROOT"
echo
echo "You type:  footprint"
echo "You type:  0 code"
