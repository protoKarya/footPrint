# FootPrint × NUCLEUS redox — dogfood the nucleus

**Date**: 2026-12-04 · **Cycle**: 3 (re-eval & redox MORE) · **Law**: ≤1000 lines / module

## Verdict

FootPrint is a **protist**. petalTongue renders/serves; nestGate owns CAS + `footprint.*`;
songBird will own the GIS proxy. Express is a thinning shell — not the product.

## Cycle 3 deltas

| Peel | Before | After |
|------|--------|-------|
| `server.ts` | 619 | **240** → `cas-routes` · `project-routes` · `proxy-routes` |
| CAS | inline Express | `GET /api/cas/footprint/ping` dogfoods nestGate |
| Manifest endpoints | buried in 832L defaults | `manifest-endpoints.ts` (51) |
| Dogfood client | petal only | petal scene + CAS health + footprint.ping |
| Serve script | ad-hoc | `scripts/serve-footprint-petal.sh` → `:8096/index.html` |

## nestGate methods we use

`health.*` · `content.put/get/list` (CAS) · **`footprint.save/get/list/delete/history`** (project surface)
· `storage.store` (long-term peel)

MCP door still gates `footprint.list` — use Neural API / `/api/cas/footprint/ping` from the shell.

## Module budget (hot)

All under 1000. Express shell 240 · cas 196 · proxy 164 · globe paint pieces ≤381.

## Next peel (cycle 4)

1. Wire `storage.save` path: project POST → nestGate `footprint.save` (drop local FS when green)
2. songBird drawbridge replaces `/ext` proxy
3. petalTongue SPA root `/` → FootPrint index (not dashboard shell)
4. Ungate `visualization.render.scene` on squirrel MCP allowlist
