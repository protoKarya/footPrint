# FootPrint Desktop — ONE app · THREE Pi-eyes

One Electron window. Three panes. Same Earth body. Relaunch focuses this window.

## Run

```bash
npm install
npm run desktop          # build + launch ONE app
npm run eyes             # same — one app, three internal eyes
npm run desktop:install  # ~/.local/share/applications launcher
```

**Not** three browsers. Browser/HUD floating views stay optional for the HUD team.

## Layout (always)

| Pane | Eye | Default spot |
|------|-----|--------------|
| Left | `?eye=left` | Home BR · z18 |
| Center | `?eye=center` | MSU triad · z15 |
| Right | `?eye=right` | Michigan body · z8 |

Shared hub = the app’s own CAD server (`:3002` if free, else ephemeral).  
Peers paint on each map via `/ws/eyes`.

## Persist (`~/.config/FootPrint`)

| Path | Role |
|------|------|
| `projects/` | CAD projects |
| `cache/` | tiles + offline pack |
| `session.json` | window bounds · `triPane: true` |
| `places.json` / `tours.json` | bookmarks · tours |

## Single instance

`requestSingleInstanceLock` — second launch focuses the existing window.

## HUD / browser (floating, optional)

```bash
PORT=3002 npm start   # or use desktop’s :3002 when it owns the port
# http://127.0.0.1:8080/earth-eyes.html  — optional RIGHT mirror for HUD machines
```
