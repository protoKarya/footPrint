#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Enumerate · illuminate · triangulate ALL gates + IoT on the LAN.

Writes public/data/reality/lan-illuminate.geojson for FootPrint CAD.
No new cron — run directly when the organism needs a fresh pulse.
"""
from __future__ import annotations

import json
import re
import subprocess
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "data" / "reality" / "lan-illuminate.geojson"
HUD_OUT = Path("/home/eastgate/Development/ecoPrimals/infra/hud/site/public/data/reality/lan-illuminate.geojson")
OPT_OUT = Path("/opt/Gaia/data/reality/lan-illuminate.geojson")

OUI = {
    "04:f4:1c": "MikroTik",
    "94:83:c4": "GL.iNet",
    "84:47:09": "ASRock/PC",
    "38:32:7a": "LiteOn/NIC",
    "bc:fc:e7": "AMD/PC",
    "d4:80:8b": "Epson",
    "ec:75:0c": "TP-Link",
    "14:13:33": "Valve/Steam",
    "ec:c3:02": "AT&T",
}

# House pins — BR / H1 / garage / H2 from house-inner-tri
PINS = {
    "h1": (-84.543208, 42.6885563),
    "garage": (-84.5433364, 42.6886522),
    "h2": (-84.54339419225548, 42.688559690886436),
    "br": (-84.5432722, 42.68860425),
}

# Presence law (Kevin 2026-12-02):
#   on   = answering now (ICMP / known live)
#   off  = known body, dark this pulse — may be sleeping; CAN reappear
#   gone = retired pin / moved identity — do not expect return on this id
# "down" is ambiguous — prefer on|off|gone. Keep alive bool for old HUD.
PRESENCE = {
    "on": "answering now",
    "off": "known · silent · may sleep and return",
    "gone": "retired / moved · not expected back on this pin",
    "inv": "inventory · no IP to probe",
}

# AMOEBA RustDesk peers — GIS link for internal self triangulation
# (desktop capture channel alongside wire RTT)
RUSTDESK: dict[str, dict] = {
    "eastGate": {
        "rustdesk_id": "1092308114",
        "display": ":1 Xwayland+dummy HDMI",
        "relay": "192.168.4.244:21116",
        "channel": "rustdesk",
    },
    "sporeGate-nic2": {
        "rustdesk_id": "154703700",
        "display": ":0 dummy xorg",
        "relay": "192.168.4.244:21116",
        "channel": "rustdesk",
        "note": "RustDesk listens on .132 · DNS still .3",
    },
}

# Roster from whitePaper HARDWARE.md (Wave 226/244) + live moves.
# Pin law: HARDWARE Physical Topology · wire RTT class · radio fog.
# H1=4422 Southgate (RED/fore) · GARAGE midbrain (GREEN) · H2=641 Samantha (BLUE/hind)
# Optional roster key power="gone"|"off" forces presence (skip optimistic on).
ROSTER: list[dict] = [
    # ── HOUSE 1 infra ──
    dict(id="att-modem", name="ATT BGW · WAN mouth", ip="192.168.1.254", role="modem", house="h1", lobe="fore", colorLock="grey", kind="infra", media="wan", iface="wlp0s20f3", hardware="HARDWARE.md WAN"),
    dict(id="router", name="GL-MT6000 · Voice/Router", ip="192.168.4.1", role="router", house="h1", lobe="fore", colorLock="red", kind="infra", media="ethernet", hardware="HARDWARE.md / Flint Voice"),
    dict(id="mikrotik", name="MikroTik CRS310 · L2 spine", ip="192.168.4.2", role="switch", house="h1", lobe="fore", colorLock="red", kind="infra", media="ethernet", hardware="HARDWARE.md backbone"),
    dict(id="crs309", name="MikroTik CRS309 · SPINE-WAN", ip="162.226.225.148", role="switch-wan", house="h1", lobe="fore", colorLock="red", kind="infra", media="ethernet", hardware="ATT IP Passthrough", note="holds public IP · basement valley", iface="wlp0s20f3"),
    dict(id="gl-mt6000-att", name="GL-MT6000 · main-floor mountain", ip="192.168.1.192", role="router", house="h1", lobe="fore", colorLock="red", kind="radio", media="ethernet", iface="wlp0s20f3", note="wired to ATT upstairs"),
    dict(id="flint2", name="Flint2 · House1 ear", ip="192.168.4.131", role="ap", house="h1", lobe="fore", colorLock="red", kind="radio", media="wifi+ethernet", hardware="HARDWARE.md WiFi H1"),
    dict(id="xbox", name="Xbox · caldera", ip="192.168.4.123", role="iot-console", house="h1", lobe="fore", colorLock="cyan", kind="iot", media="ethernet", note="Microsoft a8:8c:3e"),
    dict(id="firetv-a", name="Amazon Fire TV A", ip="192.168.1.64", role="iot-tv", house="h1", lobe="fore", colorLock="orange", kind="iot", media="wifi", iface="wlp0s20f3"),
    dict(id="firetv-b", name="Amazon Fire TV B", ip="192.168.1.239", role="iot-tv", house="h1", lobe="fore", colorLock="orange", kind="iot", media="wifi", iface="wlp0s20f3"),
    dict(id="vizio-basement", name="Vizio Cast · Basement", ip="192.168.1.213", role="iot-tv", house="h1", lobe="fore", colorLock="orange", kind="iot", media="wifi", iface="wlp0s20f3", note="mDNS name Basement"),
    dict(id="nest-thermostat", name="Nest Thermostat", ip=None, role="iot-climate", house="h1", lobe="fore", colorLock="orange", kind="iot", media="wifi", note="inventory · not advertising this pulse"),
    dict(id="alexa-echo", name="Alexa / Echo", ip=None, role="iot-voice", house="h1", lobe="fore", colorLock="orange", kind="iot", media="wifi", note="inventory · not advertising this pulse"),
    # ── HOUSE 1 gates (HARDWARE: brain side) ──
    dict(id="eastGate", name="eastGate · BRAIN", ip="192.168.4.248", role="gate", house="h1", lobe="fore", colorLock="red", kind="gate", media="ethernet", hardware="HARDWARE.md Tier1", note="MOVED .244/.213 → .248 (live wire-local)"),
    dict(id="eastGate-old-244", name="eastGate OLD · .244", ip="192.168.4.244", role="gate-alias", house="h1", lobe="fore", colorLock="red", kind="gate-moved", media="ethernet", hardware="HARDWARE.md was .244", note="retired IP", power="gone"),
    dict(id="eastGate-old-213", name="eastGate OLD · .213 eno", ip="192.168.4.213", role="gate-alias", house="h1", lobe="fore", colorLock="red", kind="gate-moved", media="ethernet", hardware="HARDWARE.md eno1", note="retired IP", power="gone"),
    dict(id="northGate", name="northGate · HEART Polaris", ip="192.168.4.147", role="gate", house="h1", lobe="fore", colorLock="red", kind="gate", media="ethernet", hardware="HARDWARE.md Tier1 H1"),
    dict(id="northGate-alt", name="northGate alt NIC", ip="192.168.4.168", role="gate-nic", house="h1", lobe="fore", colorLock="red", kind="gate", media="ethernet", hardware="live NIC"),
    dict(id="sporeGate", name="sporeGate · FORGE", ip="192.168.4.3", role="gate", house="h1", lobe="fore", colorLock="red", kind="gate", media="ethernet", hardware="HARDWARE.md Tier1 H1"),
    dict(id="sporeGate-nic2", name="sporeGate NIC2 · RustDesk", ip="192.168.4.132", role="gate-nic", house="h1", lobe="fore", colorLock="red", kind="gate", media="ethernet", hardware="live NIC"),
    dict(id="graftGate", name="graftGate · Mac Mini M4", ip="192.168.4.107", role="gate", house="h1", lobe="fore", colorLock="red", kind="gate", media="ethernet", hardware="HARDWARE.md H1 Darwin"),
    dict(id="deckGate", name="deckGate · DISPLAY Steam Deck", ip="192.168.4.176", role="gate", house="h1", lobe="fore", colorLock="red", kind="gate", media="ethernet", hardware="HARDWARE.md mounted H1"),
    dict(id="pi500-a", name="Pi 500 A · bring-up", ip=None, role="gate", house="h1", lobe="fore", colorLock="red", kind="gate", media="ethernet", hardware="HARDWARE.md Tier3", note="bring-up pending"),
    dict(id="pi500-b", name="Pi 500 B · bring-up", ip=None, role="gate", house="h1", lobe="fore", colorLock="red", kind="gate", media="ethernet", hardware="HARDWARE.md Tier3", note="bring-up pending"),
    dict(id="pi500-c", name="Pi 500 C · bring-up", ip=None, role="gate", house="h1", lobe="fore", colorLock="red", kind="gate", media="ethernet", hardware="HARDWARE.md Tier3", note="bring-up pending"),
    # ── GARAGE midbrain (post-HARDWARE plant) ──
    dict(id="flint7", name="Flint7 · garage midbrain", ip="192.168.8.1", role="ap-relay", house="garage", lobe="mid", colorLock="green", kind="radio", media="rj45-tail", iface="eno1", hardware="garage plant 2026-12", note="TAIL on garage unmanaged SW · retire .8 island · flat .4.x"),
    dict(id="milkGate", name="milkGate · Jupiter2 RISC-V", ip="192.168.4.160", role="gate", house="garage", lobe="mid", colorLock="green", kind="gate", media="10GbE", hardware="HARDWARE.md Jupiter2 → garage MID", note="GO-BETWEEN fiber↔RJ45 · SFP to Omada · RJ45 to unmanaged SW"),
    # ── HOUSE 2 infra ──
    dict(id="jetstream", name="Omada/JetStream · H2 10G", ip="192.168.4.111", role="switch", house="h2", lobe="hind", colorLock="blue", kind="infra", media="10G-fiber", hardware="HARDWARE.md Omada SX3008F"),
    # ── HOUSE 2 gates (HARDWARE: extension / offline towers) ──
    dict(id="ironGate", name="ironGate · FORGE 2", ip="192.168.4.237", role="gate", house="h2", lobe="hind", colorLock="blue", kind="gate", media="ethernet", hardware="HARDWARE.md H2 towers", note="i9-14900K+5070 · H2 pin (was mislabeled NUC)"),
    dict(id="southGate", name="southGate · South Pole WS", ip="192.168.4.148", role="gate", house="h2", lobe="hind", colorLock="blue", kind="gate", media="ethernet", hardware="HARDWARE.md southGate-tower H2"),
    dict(id="strandGate", name="strandGate · Dual EPYC HPC", ip="192.168.4.169", role="gate", house="h2", lobe="hind", colorLock="blue", kind="gate", media="ethernet", hardware="HARDWARE.md Tier2 H2", note="offline power rebalance · off can return"),
    dict(id="biomeGate", name="biomeGate · HEART", ip="192.168.4.113", role="heart", house="h1", lobe="fore", colorLock="red", kind="gate", media="wifi", hardware="3970X+3090+125GB", note="HEART compute · mirror sporeGate/GOLGI · copper .47.99 · RustDesk 1744569415", power="on"),
    dict(id="westGate", name="westGate · ZFS archive", ip=None, role="gate", house="h2", lobe="hind", colorLock="blue", kind="gate", media="ethernet", hardware="HARDWARE.md Tier2 H2", note="50.7TB ZFS · cold · off", power="off"),
    dict(id="kinGate", name="kinGate · staging", ip=None, role="gate", house="h2", lobe="hind", colorLock="blue", kind="gate", media="ethernet", hardware="HARDWARE.md Tier2 H2"),
    dict(id="blueGate", name="blueGate · Windows expansion", ip="192.168.4.210", role="gate", house="h2", lobe="hind", colorLock="blue", kind="gate", media="ethernet", hardware="HARDWARE.md was .210", note="MOVED · .100 released to swiftGate"),
    dict(id="swiftGate", name="swiftGate · H2 Polaris", ip="192.168.4.100", role="gate", house="h2", lobe="hind", colorLock="blue", kind="gate", media="wifi", hardware="HARDWARE.md Wave244 H2", note="ASLEEP WiFi · off can wake", power="off"),
    dict(id="frameGate", name="frameGate · FACE Steam Frame", ip="192.168.4.181", role="gate", house="h2", lobe="hind", colorLock="blue", kind="gate", media="wifi", hardware="HARDWARE.md · was .9.203 Gaia WiFi", note="MOVED guest→LAN pin"),
    dict(id="grapheneGate", name="grapheneGate · LEFT EYE Pixel", ip="192.168.4.202", role="gate", house="h2", lobe="hind", colorLock="blue", kind="gate", media="wifi", hardware="HARDWARE.md · was .9.217", note="mobile · triangulate by radio RSSI"),
    # ── Remote (not house-pinned physically here) ──
    dict(id="flockGate", name="flockGate · brother NYC", ip=None, role="gate", house="h1", lobe="fore", colorLock="grey", kind="gate-remote", media="wan", hardware="HARDWARE.md Tier4", note="remote · not on property · off locally"),
    # ── IoT ──
    dict(id="epson-et2400", name="Epson ET-2400 · print mouth", ip="192.168.4.200", role="iot-printer", house="h1", lobe="fore", colorLock="orange", kind="iot", media="ethernet", hardware="HARDWARE inventory"),
    dict(id="epson-es400", name="Epson ES-400II · scan eye", ip=None, role="iot-scanner", house="h1", lobe="fore", colorLock="orange", kind="iot", media="usb", note="USB ADF on eastGate"),
    dict(id="logitech-brio", name="Logitech Brio · inner eye", ip=None, role="iot-camera", house="h1", lobe="fore", colorLock="orange", kind="iot", media="usb", note="USB webcam on eastGate"),
    dict(id="steam-link", name="Steam Link · cast", ip=None, role="iot-cast", house="h1", lobe="fore", colorLock="cyan", kind="iot", media="wifi", hardware="HARDWARE.md Steam Core"),
    dict(id="steam-controllers", name="Steam Controllers ×2 · hands", ip=None, role="iot-input", house="h1", lobe="fore", colorLock="cyan", kind="iot", media="bt", hardware="HARDWARE.md"),
    dict(id="ssid-aperture", name="SSID · Aperture Science", ip=None, role="radio-ssid", house="h1", lobe="fore", colorLock="gold", kind="radio", media="wifi-2g", note="roams H1↔garage↔H2"),
    dict(id="ssid-blackmesa", name="SSID · Black Mesa", ip=None, role="radio-ssid", house="h1", lobe="fore", colorLock="gold", kind="radio", media="wifi-5g"),
    dict(id="ssid-gaia", name="SSID · Gaia guest", ip=None, role="radio-ssid", house="h1", lobe="fore", colorLock="gold", kind="radio", media="wifi-guest", hardware="HARDWARE.md Gaia SSID"),
]


def ping_rtt(ip: str, n: int = 2, iface: str | None = None) -> dict:
    cmd = ["ping", "-c", str(n), "-W", "1"]
    if iface:
        cmd += ["-I", iface]
    cmd.append(ip)
    try:
        out = subprocess.check_output(cmd, text=True, stderr=subprocess.STDOUT)
    except subprocess.CalledProcessError as e:
        out = e.output or ""
        return {
            "alive": False,
            "avg_ms": None,
            "min_ms": None,
            "max_ms": None,
            "loss_pct": 100,
            "n": n,
        }
    times = [float(x) for x in re.findall(r"time=([0-9.]+)", out)]
    loss = 100
    m = re.search(r"(\d+)% packet loss", out)
    if m:
        loss = int(m.group(1))
    if not times:
        return {"alive": False, "avg_ms": None, "min_ms": None, "max_ms": None, "loss_pct": loss, "n": n}
    return {
        "alive": True,
        "avg_ms": round(sum(times) / len(times), 3),
        "min_ms": round(min(times), 3),
        "max_ms": round(max(times), 3),
        "loss_pct": loss,
        "n": n,
    }


def neigh_mac(ip: str) -> str | None:
    try:
        out = subprocess.check_output(["ip", "neigh", "show", ip], text=True)
    except Exception:
        return None
    m = re.search(r"lladdr ([0-9a-f:]{17})", out, re.I)
    return m.group(1).lower() if m else None


def vendor(mac: str | None) -> str | None:
    if not mac:
        return None
    return OUI.get(":".join(mac.split(":")[:3]), "unknown")


def pin_for(node: dict) -> tuple[float, float]:
    lon, lat = PINS.get(node["house"], PINS["br"])
    h = sum(ord(c) for c in node["id"])
    jlon = ((h % 9) - 4) * 0.000011
    jlat = ((h % 7) - 3) * 0.000009
    return lon + jlon, lat + jlat


def resolve_power(r: dict, ping_alive: bool | None) -> str:
    """Map probe + roster hint → on|off|gone|inv."""
    forced = r.get("power")
    if forced in ("gone", "off", "on", "inv"):
        # gone always sticks; off sticks unless probe says on
        if forced == "gone":
            return "gone"
        if forced == "off" and ping_alive is not True:
            return "off"
        if forced == "on":
            return "on"
        if forced == "inv":
            return "inv"
    if r.get("kind") == "gate-moved":
        return "gone"
    if ping_alive is True:
        return "on"
    if ping_alive is False:
        return "off"  # sleeping / dark — can reappear
    return "inv"


def probe() -> list[dict]:
    out: list[dict] = []
    for r in ROSTER:
        lon, lat = pin_for(r)
        row = {**r, "lon": lon, "lat": lat, "mac": None, "vendor": None}
        ip = r.get("ip")
        if ip and r.get("power") != "gone":
            row["ping"] = ping_rtt(ip, iface=r.get("iface"))
            row["mac"] = neigh_mac(ip)
            row["vendor"] = vendor(row["mac"])
            ping_alive = bool(row["ping"]["alive"])
        elif ip and r.get("power") == "gone":
            row["ping"] = {"alive": False, "avg_ms": None, "n": 0, "note": "gone-skip"}
            ping_alive = False
        else:
            # USB / SSID — present as known inventory, not ICMP
            row["ping"] = {"alive": None, "avg_ms": None, "n": 0, "note": "no-ip"}
            ping_alive = None
        power = resolve_power(r, ping_alive)
        row["power"] = power
        row["presence"] = PRESENCE.get(power, power)
        # legacy HUD field
        row["alive"] = True if power == "on" else False if power in ("off", "gone") else None
        rd = RUSTDESK.get(r["id"])
        if rd:
            row["rustdesk"] = rd
        out.append(row)
    return out


def tri_edges(nodes: list[dict]) -> list[dict]:
    """Triangulate: mesh among ON + BR spokes to off/gone/inv + lobe faces + RustDesk channel."""
    features: list[dict] = []
    on = [n for n in nodes if n.get("power") == "on"]
    # mesh among on
    for i, a in enumerate(on):
        for b in on[i + 1 :]:
            features.append(
                {
                    "type": "Feature",
                    "geometry": {
                        "type": "LineString",
                        "coordinates": [[a["lon"], a["lat"]], [b["lon"], b["lat"]]],
                    },
                    "properties": {
                        "id": f"tri-{a['id']}__{b['id']}",
                        "name": f"{a['id']} ↔ {b['id']}",
                        "kind": "lan-tri-edge",
                        "channel": "wire" if a.get("media") != "wifi" and b.get("media") != "wifi" else "mixed",
                        "from_id": a["id"],
                        "to_id": b["id"],
                        "rtt_a_ms": (a.get("ping") or {}).get("avg_ms"),
                        "rtt_b_ms": (b.get("ping") or {}).get("avg_ms"),
                        "power": "on",
                        "alive": True,
                        "private": True,
                    },
                }
            )
    # RustDesk peer mesh — second internal-self channel (desktop capture path)
    rd_peers = [n for n in nodes if n.get("rustdesk") and n.get("power") == "on"]
    for i, a in enumerate(rd_peers):
        for b in rd_peers[i + 1 :]:
            features.append(
                {
                    "type": "Feature",
                    "geometry": {
                        "type": "LineString",
                        "coordinates": [[a["lon"], a["lat"]], [b["lon"], b["lat"]]],
                    },
                    "properties": {
                        "id": f"rd-{a['id']}__{b['id']}",
                        "name": f"RustDesk {a['id']} ↔ {b['id']}",
                        "kind": "rustdesk-tri-edge",
                        "channel": "rustdesk",
                        "from_id": a["id"],
                        "to_id": b["id"],
                        "rustdesk_from": (a.get("rustdesk") or {}).get("rustdesk_id"),
                        "rustdesk_to": (b.get("rustdesk") or {}).get("rustdesk_id"),
                        "rtt_a_ms": (a.get("ping") or {}).get("avg_ms"),
                        "rtt_b_ms": (b.get("ping") or {}).get("avg_ms"),
                        "power": "on",
                        "alive": True,
                        "private": True,
                        "note": "AMOEBA desktop path · triangulate internal self with wire RTT",
                    },
                }
            )
    # dashed spokes from BR to off / gone / inv
    br_lon, br_lat = PINS["br"]
    for n in nodes:
        if n.get("power") == "on":
            continue
        power = n.get("power") or "off"
        features.append(
            {
                "type": "Feature",
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[br_lon, br_lat], [n["lon"], n["lat"]]],
                },
                "properties": {
                    "id": f"spoke-br__{n['id']}",
                    "name": f"BR → {n['id']} ({power})",
                    "kind": "lan-dark-spoke" if power != "gone" else "lan-gone-spoke",
                    "from_id": "br",
                    "to_id": n["id"],
                    "power": power,
                    "alive": False,
                    "private": True,
                },
            }
        )
    # lobe faces
    by_house = {"h1": [], "garage": [], "h2": []}
    for n in on:
        if n["house"] in by_house:
            by_house[n["house"]].append(n)
    for house, members in by_house.items():
        if len(members) < 2:
            continue
        coords = [[m["lon"], m["lat"]] for m in members]
        if len(coords) >= 3:
            ring = coords + [coords[0]]
            features.append(
                {
                    "type": "Feature",
                    "geometry": {"type": "Polygon", "coordinates": [ring]},
                    "properties": {
                        "id": f"face-{house}",
                        "name": f"{house.upper()} illuminate face",
                        "kind": "lan-illuminate-face",
                        "house": house,
                        "colorLock": {"h1": "red", "garage": "green", "h2": "blue"}[house],
                        "power": "on",
                        "alive": True,
                        "private": True,
                    },
                }
            )
    return features


def build_fc(nodes: list[dict]) -> dict:
    ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    on_n = sum(1 for n in nodes if n.get("power") == "on")
    off_n = sum(1 for n in nodes if n.get("power") == "off")
    gone_n = sum(1 for n in nodes if n.get("power") == "gone")
    inv_n = sum(1 for n in nodes if n.get("power") == "inv")
    features: list[dict] = []
    for n in nodes:
        power = n.get("power")
        props = {
            "id": n["id"],
            "name": n["name"],
            "kind": "lan-node",
            "role": n.get("role"),
            "node_kind": n.get("kind"),
            "ip": n.get("ip"),
            "mac": n.get("mac"),
            "vendor": n.get("vendor"),
            "house": n["house"],
            "lobe": n["lobe"],
            "colorLock": n["colorLock"],
            "media": n.get("media"),
            "power": power,
            "presence": n.get("presence"),
            "alive": n.get("alive"),  # legacy
            "ping": n.get("ping"),
            "note": n.get("note"),
            "hardware": n.get("hardware"),
            "rustdesk": n.get("rustdesk"),
            "pin_basis": "HARDWARE.md topology × wire RTT × radio fog × RustDesk",
            "private": True,
            "privacy": "house-inner",
            "illuminated_at": ts,
        }
        features.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [n["lon"], n["lat"]]},
                "properties": props,
            }
        )
    # BR control
    features.append(
        {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [PINS["br"][0], PINS["br"][1]]},
            "properties": {
                "id": "br",
                "name": "BR lock · illuminate control",
                "kind": "lan-node",
                "role": "control",
                "node_kind": "br",
                "house": "br",
                "lobe": "fore",
                "colorLock": "magenta",
                "power": "on",
                "presence": PRESENCE["on"],
                "alive": True,
                "private": True,
                "illuminated_at": ts,
            },
        }
    )
    features.extend(tri_edges(nodes))
    rd_on = [
        {
            "id": n["id"],
            "ip": n.get("ip"),
            "rustdesk_id": (n.get("rustdesk") or {}).get("rustdesk_id"),
            "lon": n["lon"],
            "lat": n["lat"],
            "rtt_ms": (n.get("ping") or {}).get("avg_ms"),
        }
        for n in nodes
        if n.get("rustdesk") and n.get("power") == "on"
    ]
    return {
        "type": "FeatureCollection",
        "name": "lan-illuminate",
        "meta": {
            "ts": ts,
            "private": True,
            "privacy": "house-inner",
            "principle": "ENUMERATE · ILLUMINATE · TRIANGULATE · on|off|gone (+ RustDesk self-tri)",
            "presence_law": PRESENCE,
            "on": on_n,
            "off": off_n,
            "gone": gone_n,
            "inventory_no_ip": inv_n,
            # legacy aliases
            "alive": on_n,
            "down": off_n,
            "total_roster": len(nodes),
            "colorLock": {"red": "FORE H1", "green": "MID garage", "blue": "HIND H2"},
            "on_ids": [n["id"] for n in nodes if n.get("power") == "on"],
            "off_ids": [n["id"] for n in nodes if n.get("power") == "off"],
            "gone_ids": [n["id"] for n in nodes if n.get("power") == "gone"],
            "alive_ids": [n["id"] for n in nodes if n.get("power") == "on"],
            "down_ids": [n["id"] for n in nodes if n.get("power") == "off"],
            "rustdesk_peers_on": rd_on,
        },
        "features": features,
    }


def house_summary(nodes: list[dict]) -> dict:
    empty = {"on": [], "off": [], "gone": [], "inv": []}
    by: dict[str, dict] = {
        "h1": {k: [] for k in empty},
        "garage": {k: [] for k in empty},
        "h2": {k: [] for k in empty},
    }
    for n in nodes:
        h = n.get("house")
        if h not in by:
            continue
        bucket = n.get("power") or "inv"
        if bucket not in by[h]:
            bucket = "inv"
        by[h][bucket].append(
            {
                "id": n["id"],
                "ip": n.get("ip"),
                "power": bucket,
                "rtt_ms": (n.get("ping") or {}).get("avg_ms"),
                "media": n.get("media"),
                "hardware": n.get("hardware"),
                "rustdesk": n.get("rustdesk"),
                "note": n.get("note"),
            }
        )
    return {
        "source": "HARDWARE.md × live wire/radio × RustDesk",
        "presence_law": PRESENCE,
        "houses": {
            "h1": {"name": "4422 Southgate · FOREBRAIN", "colorLock": "red", **by["h1"]},
            "garage": {"name": "Garage · MIDBRAIN", "colorLock": "green", **by["garage"]},
            "h2": {"name": "641 Samantha · HINDBRAIN", "colorLock": "blue", **by["h2"]},
        },
    }


def write_rustdesk_link(nodes: list[dict], ts: str) -> None:
    """Companion plate: RustDesk ↔ FootPrint GIS for internal self triangulation."""
    peers = []
    for n in nodes:
        rd = n.get("rustdesk")
        if not rd:
            continue
        peers.append(
            {
                "gate": n["id"],
                "ip": n.get("ip"),
                "power": n.get("power"),
                "lon": n["lon"],
                "lat": n["lat"],
                "house": n["house"],
                "lobe": n["lobe"],
                "rtt_ms": (n.get("ping") or {}).get("avg_ms"),
                **rd,
            }
        )
    on_peers = [p for p in peers if p.get("power") == "on"]
    edges = []
    for i, a in enumerate(on_peers):
        for b in on_peers[i + 1 :]:
            edges.append(
                {
                    "from": a["gate"],
                    "to": b["gate"],
                    "rustdesk_from": a.get("rustdesk_id"),
                    "rustdesk_to": b.get("rustdesk_id"),
                    "wire_rtt_ms": [a.get("rtt_ms"), b.get("rtt_ms")],
                    "channel": "rustdesk+wire",
                }
            )
    doc = {
        "ts": ts,
        "wave": "rustdesk-gis-link",
        "principle": "RustDesk desktop path × FootPrint GIS pins · further triangulate internal self",
        "presence_law": PRESENCE,
        "relay": {"hbbs": "192.168.4.244:21116", "note": "AMOEBA sovereign"},
        "peers": peers,
        "tri_edges": edges,
        "geojson": "/data/reality/lan-illuminate.geojson",
        "note": "off gates may sleep and reappear; gone pins stay retired",
    }
    path = OUT.parent / "rustdesk-gis-link.json"
    path.write_text(json.dumps(doc, indent=2) + "\n")
    # also refresh headless plate
    headless = {
        "ts": ts,
        "status": "LIVE",
        "presence_law": PRESENCE,
        "dummy_plug": "eastGate HDMI dummy → COSMIC Wayland + Xwayland :1",
        "gates": {
            p["gate"]: {
                "ip": p.get("ip"),
                "id": p.get("rustdesk_id"),
                "display": p.get("display"),
                "power": p.get("power"),
                "lon": p.get("lon"),
                "lat": p.get("lat"),
                "rtt_ms": p.get("rtt_ms"),
                "gis": "lan-illuminate",
            }
            for p in peers
        },
        "relay": doc["relay"],
        "tri_edges": edges,
        "next": "use RustDesk connect RTT + wire RTT on GIS edges for internal self tri",
    }
    (OUT.parent / "rustdesk-headless-gates.json").write_text(json.dumps(headless, indent=2) + "\n")
    print(f"wrote {path} · rustdesk peers={len(peers)} edges={len(edges)}")


def main() -> None:
    nodes = probe()
    fc = build_fc(nodes)
    summary = house_summary(nodes)
    summary["ts"] = fc["meta"]["ts"]
    summary["on"] = fc["meta"]["on"]
    summary["off"] = fc["meta"]["off"]
    summary["gone"] = fc["meta"]["gone"]
    summary["alive"] = fc["meta"]["on"]  # legacy
    summary["down"] = fc["meta"]["off"]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(fc, indent=2) + "\n")
    pins_path = OUT.parent / "hardware-house-pins.json"
    pins_path.write_text(json.dumps(summary, indent=2) + "\n")
    write_rustdesk_link(nodes, fc["meta"]["ts"])
    print(
        f"wrote {OUT} · on={fc['meta']['on']} off={fc['meta']['off']} "
        f"gone={fc['meta']['gone']} inv={fc['meta']['inventory_no_ip']}"
    )
    print(f"wrote {pins_path}")
    for house, block in summary["houses"].items():
        print(
            f"  {house}: on={len(block['on'])} off={len(block['off'])} "
            f"gone={len(block['gone'])} inv={len(block['inv'])} "
            f"→ {[x['id'] for x in block['on']]}"
        )
    print("ON:", ", ".join(fc["meta"]["on_ids"]))
    print("OFF (can return):", ", ".join(fc["meta"]["off_ids"]))
    print("GONE:", ", ".join(fc["meta"]["gone_ids"]))
    for dest in (HUD_OUT, OPT_OUT):
        try:
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text(json.dumps(fc, indent=2) + "\n")
            (dest.parent / "hardware-house-pins.json").write_text(json.dumps(summary, indent=2) + "\n")
            for name in ("rustdesk-gis-link.json", "rustdesk-headless-gates.json"):
                src = OUT.parent / name
                if src.exists():
                    (dest.parent / name).write_text(src.read_text())
            print(f"synced {dest}")
        except Exception as e:
            print(f"skip {dest}: {e}")


if __name__ == "__main__":
    main()
