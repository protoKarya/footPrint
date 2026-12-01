# FootPrint Desktop

Persistent CAD workstation for Gaia. Browser/HUD stays floating on `:3002` / Vite.

## Run

```bash
npm install
npm run desktop          # build client+server, then Electron
# or after a build:
npm run desktop:run
```

## What persists (`~/.config/FootPrint` on Linux)

| Path | Role |
|------|------|
| `projects/` | CAD project JSON (seeded once from repo `projects/`) |
| `cache/` | tile/proxy cache |
| `session.json` | window bounds · map view · enabled layers · last project |

## Auto-refresh

Watches `public/data`, repo `data/`, desktop `projects/`, and `dist/client`.
Plate writes → soft re-fetch of enabled layers (no full reload).
Window focus also nudges a refresh.

## Earth chrome (Google Earth desktop parity)

| Control | Action |
|---------|--------|
| **Legend** / `L` | Map symbol legend (OSINT rings, locks, parks, globe) |
| **Keys** / `?` | Keyboard + mouse command guide |
| **OSINT** / `O` | Enable default **public** OSINT pack (house-private stays OFF) |
| **Online/Offline** | `ONLINE · UNLEASHED` vs `OFFLINE · CACHED` (local plates + proxy cache) |

First desktop launch with empty layers auto-loads the OSINT pack.

## HUD / browser

Leave floating for HUD teams:

```bash
npm run build && PORT=3002 npm start
# or npm run dev
```
