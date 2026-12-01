# FootPrint Desktop

Persistent CAD workstation for Gaia. Browser/HUD stays floating on `:3002` / Vite.

## Run

```bash
npm install
npm run desktop          # build client+server, then Electron
# or after a build:
npm run desktop:run
npm run desktop:install  # ~/.local/share/applications/footprint-gaia.desktop
```

## What persists (`~/.config/FootPrint` on Linux)

| Path | Role |
|------|------|
| `projects/` | CAD project JSON (seeded once from repo `projects/`) |
| `cache/` | tile/proxy cache + **offline pack** (`offline-pack.json`, `tiles/`) |
| `session.json` | window bounds · map view · enabled layers · last project |
| `places.json` | My Places bookmarks |
| `tours.json` | Recorded tours |

## Auto-refresh

Watches `public/data`, repo `data/`, desktop `projects/`, and `dist/client`.
Plate writes → soft re-fetch of enabled layers (no full reload).
Window focus also nudges a refresh.

## Earth chrome (Google Earth desktop parity)

| Control | Action |
|---------|--------|
| **Legend** / `L` | Map symbol legend |
| **Keys** / `?` | Keyboard + mouse guide |
| **OSINT** / `O` | Default **public** OSINT pack (house-private stays OFF) |
| **Pack** | Cache home-geode satellite+street tiles (z12–18) for offline |
| **Places** | My Places bookmarks (Add + in sidebar) |
| **Rec / Play / Stop** | Record and replay map tours |
| **Online/Offline** | `ONLINE · UNLEASHED` / `OFFLINE · CACHED` / `OFFLINE · PACKED` |

Data Sources sidebar uses **GE-style folders** (OSINT · Admin · Parks · Michigan · Local · Private).

## Three Pi-eyes (same Earth body)

| Eye | Surface | Default spot |
|-----|---------|--------------|
| **LEFT** | Desktop Electron | Home BR · z18 |
| **CENTER** | Browser `:3002/footprint/?eye=center` | MSU triad · z15 |
| **RIGHT** | HUD `http://127.0.0.1:8080/earth-eyes.html` | Michigan body · z8 |

Shared hub: `ws://127.0.0.1:3002/ws/eyes` · snapshot `GET /api/eyes`.  
Peer FOVs paint as colored markers on each map.

```bash
npm run eyes          # ensure hub · launch/open all three
npm run desktop:install
```

## HUD / browser

Leave floating for HUD teams:

```bash
npm run build && PORT=3002 npm start
# or npm run dev
```
