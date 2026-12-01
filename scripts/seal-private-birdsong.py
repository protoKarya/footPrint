#!/usr/bin/env python3
"""Seal private FootPrint plates via bearDog birdsong.encrypt (mitoBeacon)."""
from __future__ import annotations

import base64
import hashlib
import json
import socket
from datetime import datetime, timezone
from pathlib import Path

SOCK = Path("/run/membrane/beardog.sock")
FAMILY = "mitoBeacon"
ANCHOR_FP = "152a2ea507d142a4"

ROOT = Path(__file__).resolve().parents[3]
REALITY = ROOT / "protists/footPrint/public/data/reality"
OUT = ROOT / "infra/hud/site/public/data/sealed"
FP_OUT = ROOT / "protists/footPrint/public/data/sealed"

PRIVATE_FILES = [
    "brain-triad-lan.json",
    "brain-triad-lan.geojson",
    "upper-triad-cloud.json",
    "garage-satellite-plan.json",
    "house-inner-tri.geojson",
    "lan-wire-radio-cad.geojson",
    "flint7-garage-relay.json",
]


def call(method: str, params: dict) -> dict:
    s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    s.settimeout(30)
    s.connect(str(SOCK))
    s.sendall(json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}).encode() + b"\n")
    data = b""
    while True:
        chunk = s.recv(1 << 20)
        if not chunk:
            break
        data += chunk
        if b"\n" in data:
            break
    s.close()
    resp = json.loads(data.decode())
    if "error" in resp:
        raise RuntimeError(resp["error"])
    return resp["result"]


def main() -> None:
    if not SOCK.exists():
        raise SystemExit(f"bearDog socket missing: {SOCK}")

    plates: dict = {}
    missing: list[str] = []
    for name in PRIVATE_FILES:
        path = REALITY / name
        if not path.exists():
            missing.append(name)
            continue
        plates[name] = json.loads(path.read_text())

    bundle = {
        "type": "footprint-private-bundle",
        "v": 1,
        "family_id": FAMILY,
        "sealed_at": datetime.now(timezone.utc).isoformat(),
        "principle": "PRIVATE house signal — only mitoBeacon genetics open this",
        "talk_back": {
            "channel": "sealed/footprint-talkback-inbox.jsonl",
            "how": "Seal replies with birdsong.encrypt; append envelopes; eastGate decrypts",
        },
        "plates": plates,
        "missing": missing,
    }
    plain = json.dumps(bundle, separators=(",", ":"), ensure_ascii=False).encode()
    enc = call(
        "birdsong.encrypt",
        {"plaintext": base64.b64encode(plain).decode(), "family_id": FAMILY},
    )
    ct_b64 = enc["ciphertext"]
    dec = call("birdsong.decrypt", {"ciphertext": ct_b64, "family_id": FAMILY})
    if not dec.get("success"):
        raise SystemExit("roundtrip decrypt failed")
    ct = base64.b64decode(ct_b64)
    try:
        pk = call("auth.public_key", {})
    except Exception as exc:  # noqa: BLE001
        pk = {"unavailable": str(exc)}
    try:
        seed_fp = call("crypto.seed_fingerprint", {})
    except Exception as exc:  # noqa: BLE001
        seed_fp = {"unavailable": str(exc)}

    envelope = {
        "type": "beardog-birdsong-sealed",
        "v": 1,
        "alg": "birdsong.family-chacha20poly1305",
        "family_id": FAMILY,
        "anchor_fingerprint": ANCHOR_FP,
        "sealed_at": bundle["sealed_at"],
        "plaintext_blake2b16": hashlib.blake2b(plain, digest_size=16).hexdigest(),
        "ciphertext_blake2b16": hashlib.blake2b(ct, digest_size=16).hexdigest(),
        "ciphertext_bytes": len(ct),
        "plate_names": sorted(plates),
        "ciphertext": ct_b64,
        "issuer": {
            "gate": "eastGate",
            "did": pk.get("did"),
            "public_key": pk.get("public_key"),
            "seed_fingerprint": seed_fp,
        },
        "open_with": {
            "method": "birdsong.decrypt",
            "params": {"family_id": FAMILY, "ciphertext": "<this.ciphertext>"},
            "socket": str(SOCK),
        },
        "hud": {
            "look_down": "https://hud.primals.eco/",
            "path": "/data/sealed/footprint-private-sealed.json",
            "talk_back": "/data/sealed/footprint-talkback-inbox.jsonl",
        },
        "privacy": "ciphertext-only",
    }
    pointer = {
        "type": "sealed-pointer",
        "v": 1,
        "name": "footprint-private",
        "family_id": FAMILY,
        "sealed": "footprint-private-sealed.json",
        "talk_back": "footprint-talkback-inbox.jsonl",
        "ciphertext_blake2b16": envelope["ciphertext_blake2b16"],
        "plate_count": len(plates),
        "sealed_at": bundle["sealed_at"],
    }
    meta = {
        "type": "talkback-inbox-meta",
        "v": 1,
        "family_id": FAMILY,
        "created_at": bundle["sealed_at"],
        "how": "Append sealed reply lines; eastGate decrypts with birdsong.decrypt",
    }

    for d in (OUT, FP_OUT):
        d.mkdir(parents=True, exist_ok=True)
        (d / "footprint-private-sealed.json").write_text(json.dumps(envelope, indent=2) + "\n")
        (d / "index.json").write_text(json.dumps(pointer, indent=2) + "\n")
    inbox = OUT / "footprint-talkback-inbox.jsonl"
    if not inbox.exists():
        inbox.write_text(json.dumps(meta) + "\n")
    readme_src = OUT / "README.md"
    if not readme_src.exists():
        readme_src.write_text("# Sealed — see repo HUD sealed README\n")

    print(f"sealed {len(plates)} plates → {OUT}")
    print(f"ciphertext_blake2b16={envelope['ciphertext_blake2b16']}")


if __name__ == "__main__":
    main()
