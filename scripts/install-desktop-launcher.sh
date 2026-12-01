#!/usr/bin/env bash
# Install FootPrint Desktop launcher into ~/.local/share/applications/
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
mkdir -p "$APP_DIR"
chmod +x "$ROOT/scripts/run-desktop.sh"

RUNNER="$ROOT/scripts/run-desktop.sh"
DESKTOP_DST="$APP_DIR/footprint-gaia.desktop"

cat > "$DESKTOP_DST" <<EOF
[Desktop Entry]
Type=Application
Name=FootPrint Desktop
GenericName=Gaia CAD Earth
Comment=Persistent FootPrint GIS/CAD workstation — offline packs, Places, Tours
Exec=$RUNNER
Path=$ROOT
Icon=applications-gis
Terminal=false
Categories=Education;Science;Geography;
Keywords=GIS;CAD;Earth;Gaia;OSINT;
StartupNotify=true
EOF

update-desktop-database "$APP_DIR" 2>/dev/null || true
echo "installed: $DESKTOP_DST"
echo "run: $RUNNER"
