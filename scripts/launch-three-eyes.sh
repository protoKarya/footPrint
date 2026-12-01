#!/usr/bin/env bash
# Launch 3 Pi-eyes on one Earth body — left desktop · center browser · right HUD
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export DISPLAY="${DISPLAY:-:1}"

# Shared eyes hub = footPrint :3002
if ! curl -sf -o /dev/null http://127.0.0.1:3002/api/health; then
  echo "starting footPrint hub on :3002…"
  (cd "$ROOT" && PORT=3002 node dist/server.js > /tmp/footprint-hub-3002.log 2>&1 &)
  for i in $(seq 1 30); do
    curl -sf -o /dev/null http://127.0.0.1:3002/api/health && break
    sleep 0.3
  done
fi

# LEFT — Desktop
if ! pgrep -f 'electron desktop/main.mjs' >/dev/null 2>&1; then
  echo "launching LEFT eye (desktop)…"
  (cd "$ROOT" && nohup bash scripts/run-desktop.sh > /tmp/fp-desktop-launch.log 2>&1 &)
else
  echo "LEFT eye (desktop) already running"
fi

# CENTER — browser CAD
CENTER="http://127.0.0.1:3002/footprint/?eye=center&eyesHub=http://127.0.0.1:3002"
# RIGHT — HUD wrapper
RIGHT="http://127.0.0.1:8080/earth-eyes.html"

open_url() {
  local url="$1"
  if command -v xdg-open >/dev/null; then
    xdg-open "$url" >/dev/null 2>&1 || true
  elif command -v gio >/dev/null; then
    gio open "$url" >/dev/null 2>&1 || true
  else
    echo "open: $url"
  fi
}

sleep 2
echo "opening CENTER eye → $CENTER"
open_url "$CENTER"
sleep 1
echo "opening RIGHT eye (HUD) → $RIGHT"
open_url "$RIGHT"

echo "eyes hub: http://127.0.0.1:3002/api/eyes"
curl -sS http://127.0.0.1:3002/api/eyes | head -c 500; echo
