# footPrint Cross-Learn · Unify (2026-11-30)

Back to GIS. Old org copies mined. Local `protists/footPrint` = working tree for **protoKarya/footPrint** (canonical).

## Copies found

| Location | Git remote / rev | Projects | Reality plates | Verdict |
|----------|------------------|----------|----------------|---------|
| **protists/footPrint** | github.com/protoKarya/footPrint @ e9f9824+ | southgate · lansing-scuffle · watering-hole | YES | **CANONICAL local** |
| pin/protoKarya/footPrint | forgejo:protoKarya @ e4e104a (Oct 9) | lansing-scuffle only | NO | **STALE PIN** — code/data lag |
| pin/ecoPrimals/footPrint | forgejo:ecoPrimals @ cc77ac0 (Nov 15) | lansing-scuffle · watering-hole | NO | **STALE PIN** — no southgate |
| hud …/commons/footPrint | stub | lansing-scuffle | NO | **STUB** |
| Gaia `/opt/Gaia/data/gut` | sense organ | — | live GIS gut | **FEED → reality/** |
| Gaia `gis-footprint.json` | sense | Nominatim houses + rich body | — | **CROSS-LEARN** — body yes, house coords NO |

## Old project compare

- `lansing-scuffle.json` — **identical** across all four trees (sha `02b80a4d4834`)
- `watering-hole.json` — **identical** NEW ↔ pin/ecoPrimals (sha `4961b7504483`)
- `southgate-samantha.json` — **only on NEW** (reality seed amalgamate 2026-11-30)

Lesson: old footPrint work already lives inside NEW for the two legacy projects. Nothing to merge there — only to **not lose** them when pinning.

## Gaia gut ↔ reality/

| Plate | State after unify |
|-------|-------------------|
| paint-lock seed / deep anchors / neighbors / overlay / 1920s / garage-satellite | synced |
| br-lock · corner-lock · far-anchors · hud-deeptime · wire-radio · neighborhood-membrane · flint7 garage receipts | **pulled into reality/** |
| `gis-reality-seed.json` | **merged** (kept `garage_plan`, paint-lock coords) |
| `gis-organism-body.json` | **new** — dual-WAN / gates / wifi rings from old `gis-footprint.json` with Nominatim coords marked deprecated |
| then-now plates | already present; catalog kept (8 plates) |

## Critical cross-learn

1. **MY POINT = REALITY** — `colorLock` + `cornerBR` in `gis-reality-seed.json` win.
2. `gis-footprint.json` / `gis-corner-lock.json` house pins still carry **Nominatim drift** (Emily/Cavanaugh era). Useful for network topology; dangerous for georef.
3. Wire≠radio axiom in `gis-wire-radio.json` belongs next to the radio-mesh rebuild (flint7 · 2×ATT · 2×Flint).
4. Stale pins under `pin/` must not be developed — refresh from origin or delete.

## Unify rule

```
Gaia gut (sense) ──absorb──► protists/footPrint/public/data/reality/
                                    │
                                    ▼
                         protoKarya/footPrint (push)
                                    │
                    ┌───────────────┼───────────────┐
                    ▼               ▼               ▼
               northGate HUD   footprint.primals.eco   ironGate
```

Do not open a second footPrint under ecoPrimals. Pins are mirrors only.
