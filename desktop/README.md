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

## HUD / browser

Leave floating for HUD teams:

```bash
npm run build && PORT=3002 npm start
# or npm run dev
```
