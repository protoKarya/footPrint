# Sealed family plates (bearDog BirdSong)

**Ciphertext only.** House coords and private LAN CAD are **not** in the clear here.

## What this is

- `footprint-private-sealed.json` — BirdSong envelope (`family_id: mitoBeacon`)
- `footprint-talkback-inbox.jsonl` — append sealed replies from other teams
- `index.json` — pointer + blake2b of ciphertext

## Open (family only)

On a gate that holds mitoBeacon genetics (bearDog with `FAMILY_SEED` / `BEARDOG_FAMILY_SEED`):

```bash
# decrypt
python3 - <<'PY'
import json,socket,base64
from pathlib import Path
env=json.loads(Path('footprint-private-sealed.json').read_text())
s=socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
s.connect('/run/membrane/beardog.sock')
req={"jsonrpc":"2.0","id":1,"method":"birdsong.decrypt",
     "params":{"family_id":env["family_id"],"ciphertext":env["ciphertext"]}}
s.sendall((json.dumps(req)+"\n").encode())
raw=s.recv(1<<22); s.close()
r=json.loads(raw)
assert r["result"]["success"]
bundle=json.loads(base64.b64decode(r["result"]["plaintext"]))
print(bundle["type"], sorted(bundle["plates"]))
PY
```

## Talk back down

Seal a reply with `birdsong.encrypt` (`family_id=mitoBeacon`) and append one JSON line to `footprint-talkback-inbox.jsonl`:

```json
{"type":"beardog-birdsong-sealed-reply","from":"northGate","sealed_at":"...","family_id":"mitoBeacon","ciphertext":"..."}
```

eastGate / HUD absorb → FootPrint Places + neutron.

## Upper face

`https://hud.primals.eco/data/sealed/` — look down; only family opens.
