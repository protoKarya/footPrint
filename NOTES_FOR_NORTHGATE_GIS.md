# NOTES FOR northGate — Real GIS ↔ Game GIS Cross-Inform

**To:** northGate / KenshiReborn / ludoSpring  
**From:** eastGate · Gaia · footPrint CAD  
**When:** 2026-11-30  
**Law:** GIS in the game world and GIS in the real world cross-inform each other.

---

## What landed in `protoKarya/footPrint` (push this)

Canonical CAD: https://github.com/protoKarya/footPrint

### New live CAD sources (always-on / Michigan open)

| Source id | What | Public? |
|---|---|---|
| `website-atlas` | hud · kevin · nestgate · detroit faces + HUD pins | vendored GeoJSON |
| `lithosphere-plates` | global plates + home BR | `/data/reality/lithosphere.json` |
| `mi-counties` | MI Framework L0 | live ArcGIS + vendored |
| `mi-rail` | Framework L9 | live + vendored Lansing |
| `mi-schools` | Framework L10 districts | live + vendored |
| `mi-hydro-lines` / `mi-hydro-polys` / `mi-lakes` | MI OpenData hydro | live + vendored |
| `mi-pfas` | EGLE/MPART PUBLIC FeatureServer | live + vendored metro |
| `cata-stops` | CATA/OSM bus (GTFS official needs key later) | Overpass + vendored |
| `gate-body` | house / gate / GNSS survey pins | `/data/reality/gate-body.geojson` |
| `mesh-ears` | Flint2/7 + LAN wire RTT + radio BSSID tri | `/data/reality/lan-wire-radio-tri.geojson` |
| `cosmos-tri` | 4422/641 ears · BR rays to MSU/Rapa Nui · sun/moon | `/data/reality/local-cosmos-tri.geojson` |
| `mi-cad` | LP·UP·MSU·Lansing CAD anchors + spine + OSM campus/metro | `/data/reality/michigan-cad-anchors.geojson` + msu/lansing osint |
| `us-national-parks` | All US National Parks (centroids) | `/data/reality/us-national-parks.geojson` |
| `mi-state-parks` | Michigan State Parks / Rec Areas | `/data/reality/mi-state-parks.geojson` |
| `lansing-city-parks` | Lansing metro city parks | `/data/reality/lansing-city-parks.geojson` |
| `depth-height` | Canyon/peak/cave HEIGHT+DEPTH (EPQS) | `/data/reality/depth-height-cad.geojson` |
| `water-flow` | Great Lakes · Mississippi · Divide · canyon→ocean · 7 seas | `/data/reality/water-flow-cad.geojson` |
| `body-knn` | Body 3D KNN — neighbors by distance \| type | `/data/reality/body-knn-cad.geojson` |
| `admin-nations` | World nations (Natural Earth 110m) | `/data/reality/admin-nations.geojson` |
| `admin-us-states` | US states artificial borders | `/data/reality/admin-us-states.geojson` |
| `admin-us-counties` | US counties (Census FIPS) | `/data/reality/admin-us-counties.geojson` |
| `admin-zip-codes` | MI ZCTA centroids + metro ZIP markers | `/data/reality/admin-zip-codes.geojson` |
| `osint-tri` | Floating OSINT triangulation beacons (public mesh) | `/data/reality/osint-tri-beacons.geojson` |
| `lansing-privacy-triad` | **PUBLIC firewall** Kendon·Hawk Island·MSU | `/data/reality/lansing-privacy-triad.geojson` |
| `house-inner-tri` | House↔house wire·radio·land (**PRIVATE**) | `/data/reality/house-inner-tri.geojson` |
| `lan-wire-radio` | LAN1↔LAN2 CAD — radio=straight~50ft · wire=meander~80m (**PRIVATE**) | `/data/reality/lan-wire-radio-cad.geojson` |
| `house-beacon-rays` | House → triad ONLY (**PRIVATE local**) | `/data/reality/house-beacon-rays.geojson` |
| `unesco-heritage` | ALL UNESCO World Heritage + elev HEIGHT/DEPTH | `/data/reality/unesco-heritage-cad.geojson` |
| `world-cad` | WORLD — continents·countries·parks·mountains·caves·lakes | `/data/reality/world-cad.geojson` |
| `neighbor-privacy-pattern` | How neighbors plug in without leaking houses | `/data/reality/neighbor-privacy-pattern.json` |
| `mercator-cad` | KenshiReborn Mercator gates · network as world | `/data/reality/mercator-cad.geojson` |
| `kenshi-atlas` | Kenshi symbolic cities/sky (labels, not Earth) | `/data/reality/kenshi-atlas.geojson` |
| `kenshi-reborn-digest` | ORC mesh census (3277 meshes…) | `/data/game/kenshi-reborn-digest.json` |
| desk globe | Corner Earth trackball · **triangulation web** · FOV · **SKY look↑** | UI `#globe-trackball` |
| path follow | Click/dbl-click any CAD **line** → ride its path | `path-follow.ts` + source popups |
| **DESKTOP app** | Electron shell · **persistent** projects/session · **auto-refresh** on plate updates | `npm run desktop` · `desktop/` — browser stays floating for HUD |
| Earth chrome | **Legend** · **Keys** · **OSINT** · **Pack** · Places · Tours · folders | toolbar + `L` `?` `O` · private stays off |
| Offline / Online | Pack home geode tiles · local plates · Online unleashed | `ONLINE · UNLEASHED` / `OFFLINE · PACKED` · `/api/offline/*` |
| Places / Tours | Bookmarks + record/play camera paths | `places.ts` · `tours.ts` · desktop `places.json`/`tours.json` |
| Launcher | Linux `.desktop` | `npm run desktop:install` |

### Reality seed pack (`public/data/reality/`)

- `lansing-geode.json` · `lansing-crust.geojson` — city geode on crust  
- `site-atlas.geojson` · `kevin-me.geojson` — full website + artisan ME trail  
- `gate-body.geojson` · `pixel-gen2.json` · `dual-eye-redox.json` — Pixel/iPhone eyes  
- `game-real-gis-bridge.json` — **this crosswalk** (Mercator game ↔ WGS84 real)  
- MI counties / hydro / rail / schools / PFAS snapshots for offline CAD  

HUD mirror (same organism): `https://hud.primals.eco/` litho desk · `#sphere` · geode crust.  
Float-sat GNSS: `https://primals.eco/float-sat.html` → POST `/api/gate-survey`.

---

## KenshiReborn game GIS (what you already built)

`pin/esotericWebb/KenshiReborn/engine/kenshi-reborn/src/mercator.rs`

- House 1 (4422 Southgate) = **+Z** “North Pole / Brain”  
- House 2 (641 Samantha) = **−Z** “South Pole / Extension”  
- 10G spine along Z · WAN = sky · gates = cities  

That Mercator is the **game cartography**. footPrint is the **real cartography**.  
Same two houses. Same gates. Different projection.

---

## Cross-inform protocol (use this)

1. **Real → Game**  
   - Read `public/data/reality/gate-body.geojson` + `game-real-gis-bridge.json`  
   - Place / update Kenshi gate meshes from live lat/lon (Pixel survey, Meijer runs, etc.)  
   - Crust roads/parks from `lansing-crust.geojson` can become wasteland zone edges  

2. **Game → Real**  
   - When a squad walks a game zone, emit a stamp `{gate_id, game_xyz, lat, lon}` into CAD  
   - Prefer writing the same schema as `/api/gate-survey` so HUD + footPrint absorb one shape  

3. **Shared nulls**  
   - **Surface null** (feet): ~`42.6890292, -84.5431238` (4422 Southgate curb)  
   - **Gaia null**: sphere center (molten core) — not a lat/lon  
   - Game origin `(0,0,0)` on spine midpoint ↔ property line between houses  

4. **HUD**  
   - `hud.primals.eco` paints real lithosphere + geode via petalTongue WASM  
   - Kenshi viewport paints game Mercator  
   - Both should subscribe to `gate-body` / bridge JSON — one truth, two shadows  

---

## Human API keys (optional later)

- Official **CATA GTFS**: Transitland key or stable `google_transit.zip` URL  
- Everything else used here is **public open** (MI Framework, EGLE PFAS PUBLIC view, OSM)

---

## Privacy stack · hyperlocal → Lansing → world

```
HOUSES (private)  --wire·radio·land-->  LAN1↔LAN2 CAD (private · every line timed)
        |                 RADIO = straight ~50 ft
        |                 WIRE  = meander ~80 m fiber (×5.26)
        |
        +---- rays ONLY ---->  KENDON · HAWK ISLAND · MSU  (PUBLIC · OSINT self-anchored)
                                        |
                                        v
                              WORLD CAD / UNESCO / OSINT  (full power)
```

- **Geometry law:** radio = straight shot; wire = meander wave (fiber path ≫ house spacing).
- **Track·count·time:** every LAN wire/radio/land line has index, path length, and ping where live.
- **Cut:** no direct house→world tether.
- **Retie:** houses exit through the public triad; world attaches to the triad.
- **Neighbors:** build their own private house→triad rays; share only public triad cross-links (`neighbor-privacy-pattern.json`).

## Publish UP · gaia@home (house PRIVATE)

**Law:** OSINT publishes UP. House seed / BR / neighbors / house-inner / house→triad rays stay local-only.

```bash
# from footPrint — syncs shared plates → HUD :8080 + ~/.local/share/gaia
./scripts/publish-osint-reality.sh
```

| Who | How to absorb |
|---|---|
| Any gate | `GET http://127.0.0.1:8080/data/` **or** `http://192.168.4.248:8080/data/` (localhost = gaia@home) |
| Heart-pull | `/data/heart-pull.json` → `footprint_gis` |
| Manifest | `/data/footprint-osint-manifest.json` |
| Git | https://github.com/protoKarya/footPrint · Forgejo `ecoPrimals/footPrint` |

Private never-publish: `gis-reality-seed`, `gis-br-lock`, `gis-corner-lock`, `lan-wire-radio-tri`, `local-cosmos-tri`, `neighbor-houses`, `gate-body`, `game-real-gis-bridge`, `house-inner-tri`, `house-beacon-rays`, garage/flint home receipts.

---

## Quick pull for northGate

```bash
git clone https://github.com/protoKarya/footPrint.git
cd footPrint
# reality pack
ls public/data/reality/
# bridge
cat public/data/reality/game-real-gis-bridge.json
# notes
cat NOTES_FOR_NORTHGATE_GIS.md
```

Forgejo mirror: `forgejo:ecoPrimals/footPrint.git`

---

*GIS game world ⇄ GIS real world. Same organism, two projections.*
