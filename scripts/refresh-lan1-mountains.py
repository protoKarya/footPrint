#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""LAN1 → local mountains · valleys · volcanoes · pits.

Enumerate ALL LAN1 devices (gates + MikroTik CRS310/CRS309 + IoT),
triangulate wire RTT + radio RSSI in 2D, then lift to an oblique with
OUTER (ATT/Flint main-floor ridge) vs INNER (basement spine coil).

Elevation is the house itself: main floor ABOVE basement = detectable Δz.
"""
from __future__ import annotations

import json
import math
import re
import subprocess
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "public" / "data" / "reality"
HUD_DIR = Path("/home/eastgate/Development/ecoPrimals/infra/hud/site/public/data/reality")
OPT_DIR = Path("/opt/Gaia/data/reality")
CENSUS_CACHE = Path("/tmp/lan1-census/full_census.json")
WIFI_CACHE = Path("/tmp/lan1-census/wifi.txt")
ATT_CACHE = Path("/tmp/lan1-census/att_devices.json")
RTT_CACHE = Path("/tmp/lan1-census/rtt_key.json")

# House pins (lon, lat)
PINS = {
    "h1": (-84.543208, 42.6885563),
    "garage": (-84.5433364, 42.6886522),
    "h2": (-84.54339419225548, 42.688559690886436),
    "br": (-84.5432722, 42.68860425),
}

# Local relief — moles into mountains
FLOOR_BASEMENT_M = 0.0
FLOOR_MAIN_M = 3.05  # ~10 ft residential story
FLOOR_ATTIC_M = 5.5

# meters per degree (approx at Lansing lat)
M_PER_DEG_LAT = 111_320.0
M_PER_DEG_LON = 82_000.0  # cos(42.69°) ≈ 0.73


def meters_offset(lon: float, lat: float, east_m: float, north_m: float) -> tuple[float, float]:
    return lon + east_m / M_PER_DEG_LON, lat + north_m / M_PER_DEG_LAT


def ping_rtt(ip: str, n: int = 2, iface: str | None = None) -> dict:
    cmd = ["ping", "-c", str(n), "-W", "1"]
    if iface:
        cmd += ["-I", iface]
    cmd.append(ip)
    try:
        out = subprocess.check_output(cmd, text=True, stderr=subprocess.STDOUT)
    except subprocess.CalledProcessError as e:
        out = e.output or ""
    times = [float(x) for x in re.findall(r"time=([0-9.]+)", out)]
    loss = 100
    m = re.search(r"(\d+)% packet loss", out)
    if m:
        loss = int(m.group(1))
    if not times:
        return {"alive": False, "avg_ms": None, "loss_pct": loss}
    return {
        "alive": True,
        "avg_ms": round(sum(times) / len(times), 3),
        "min_ms": round(min(times), 3),
        "max_ms": round(max(times), 3),
        "loss_pct": loss,
    }


def neigh_mac(ip: str) -> str | None:
    try:
        out = subprocess.check_output(["ip", "neigh", "show", ip], text=True)
    except Exception:
        return None
    m = re.search(r"lladdr ([0-9a-f:]{17})", out, re.I)
    return m.group(1).lower() if m else None


def rssi_to_m(signal: int, n: float = 2.7, tx: int = 20) -> float:
    """Log-distance path-loss → rough indoor metres from AP RSSI."""
    if signal >= 0:
        return 0.5
    d = 10 ** ((tx - signal) / (10.0 * n))
    return round(max(0.5, min(d, 80.0)), 2)


def rtt_to_path_m(rtt_ms: float | None) -> float | None:
    """LAN RTT is mostly switch delay; treat as relative closeness, not fiber length.
    Map 0.05–6 ms → 0.5–25 m synthetic path weight for CAD.
    """
    if rtt_ms is None:
        return None
    # clamp + soft scale
    return round(0.5 + min(max(rtt_ms, 0.05), 8.0) * 3.0, 2)


# ── roster: EVERYTHING on LAN1 we know ──────────────────────────────
# floor: basement | main | attic
# landform: volcano | mountain | ridge | valley | pit | caldera | fumarole | flank
ROSTER: list[dict] = [
    # OUTER ridge — main floor
    dict(
        id="att-modem",
        name="ATT BGW · VOLCANO (WAN mouth)",
        ip="192.168.1.254",
        role="modem",
        kind="infra",
        floor="main",
        z_m=FLOOR_MAIN_M,
        landform="volcano",
        media="wan",
        house="h1",
        colorLock="grey",
        iface="wlp0s20f3",
        xy_m=(2.0, 6.5),
        note="main floor ABOVE basement · public IP erupts here",
    ),
    dict(
        id="gl-mt6000",
        name="GL-MT6000 · MOUNTAIN (Flint voice / main-floor tether)",
        ip="192.168.1.192",
        role="router",
        kind="radio",
        floor="main",
        z_m=FLOOR_MAIN_M,
        landform="mountain",
        media="ethernet+wifi",
        house="h1",
        colorLock="red",
        iface="wlp0s20f3",
        xy_m=(1.5, 5.8),
        note="wired to ATT on main floor · Gaia .4.1 face currently dark",
    ),
    dict(
        id="gl-lan-face",
        name="GL br-lan · .4.1 (dark face)",
        ip="192.168.4.1",
        role="router-lan",
        kind="infra",
        floor="main",
        z_m=FLOOR_MAIN_M,
        landform="pit",
        media="ethernet",
        house="h1",
        colorLock="grey",
        xy_m=(1.2, 5.5),
        note="expected Gaia gateway · DOWN after ATT reboot",
    ),
    dict(
        id="aperture-near",
        name="Aperture ear · NEAR ridge (Ch8)",
        ip=None,
        role="ap",
        kind="radio",
        floor="main",
        z_m=FLOOR_MAIN_M,
        landform="ridge",
        media="wifi-2g",
        house="h1",
        colorLock="gold",
        xy_m=(0.5, 5.0),
        bssid="A2:90:DA:71:99:EC",
        note="main-floor Flint radio · tether end A",
    ),
    dict(
        id="black-mesa",
        name="Black Mesa · router 5G voice",
        ip=None,
        role="ap",
        kind="radio",
        floor="main",
        z_m=FLOOR_MAIN_M,
        landform="ridge",
        media="wifi-5g",
        house="h1",
        colorLock="gold",
        xy_m=(1.8, 5.9),
        bssid="26:AE:4C:EA:51:AE",
    ),
    dict(
        id="aperture-far",
        name="Aperture ear · FAR (other tether)",
        ip=None,
        role="ap",
        kind="radio",
        floor="basement",
        z_m=FLOOR_BASEMENT_M + 0.4,
        landform="flank",
        media="wifi-2g",
        house="h1",
        colorLock="gold",
        xy_m=(-3.5, -1.0),
        bssid="B2:B3:95:26:BE:3E",
        note="weaker ear · may be basement/other end",
    ),
    # INNER valley — basement spine
    dict(
        id="crs310",
        name="MikroTik CRS310 · VALLEY spine L2",
        ip="192.168.4.2",
        role="switch",
        kind="infra",
        floor="basement",
        z_m=FLOOR_BASEMENT_M,
        landform="valley",
        media="ethernet",
        house="h1",
        colorLock="red",
        xy_m=(0.0, 0.0),
        note="LAN1 backbone · basement floor",
    ),
    dict(
        id="crs309",
        name="MikroTik CRS309 · VALLEY WAN (passthrough)",
        ip="162.226.225.148",
        role="switch-wan",
        kind="infra",
        floor="basement",
        z_m=FLOOR_BASEMENT_M,
        landform="valley",
        media="ethernet",
        house="h1",
        colorLock="red",
        xy_m=(0.8, 0.4),
        alt_ip="192.168.4.2-wan",
        note="holds public IP via ATT IP Passthrough · basement",
        ping_ip=None,  # public IP may not ICMP from inside cleanly
        alive_hint=True,
    ),
    dict(
        id="eastGate",
        name="eastGate · BRAIN (valley floor)",
        ip="192.168.4.248",
        role="gate",
        kind="gate",
        floor="basement",
        z_m=FLOOR_BASEMENT_M,
        landform="valley",
        media="ethernet",
        house="h1",
        colorLock="red",
        xy_m=(-1.2, -0.6),
    ),
    dict(
        id="northGate",
        name="northGate · HEART Polaris (valley)",
        ip="192.168.4.147",
        role="gate",
        kind="gate",
        floor="basement",
        z_m=FLOOR_BASEMENT_M,
        landform="valley",
        media="ethernet",
        house="h1",
        colorLock="red",
        xy_m=(2.5, -1.5),
    ),
    dict(
        id="northGate-alt",
        name="northGate alt NIC",
        ip="192.168.4.168",
        role="gate-nic",
        kind="gate",
        floor="basement",
        z_m=FLOOR_BASEMENT_M,
        landform="valley",
        media="ethernet",
        house="h1",
        colorLock="red",
        xy_m=(2.7, -1.3),
    ),
    dict(
        id="sporeGate",
        name="sporeGate · FORGE (valley)",
        ip="192.168.4.3",
        role="gate",
        kind="gate",
        floor="basement",
        z_m=FLOOR_BASEMENT_M,
        landform="valley",
        media="ethernet",
        house="h1",
        colorLock="red",
        xy_m=(-2.0, 0.8),
    ),
    dict(
        id="sporeGate-nic2",
        name="sporeGate NIC2",
        ip="192.168.4.132",
        role="gate-nic",
        kind="gate",
        floor="basement",
        z_m=FLOOR_BASEMENT_M,
        landform="valley",
        media="ethernet",
        house="h1",
        colorLock="red",
        xy_m=(-2.2, 1.0),
    ),
    dict(
        id="xbox",
        name="Xbox · CALDERA (gaming pit)",
        ip="192.168.4.123",
        role="iot-console",
        kind="iot",
        floor="basement",
        z_m=FLOOR_BASEMENT_M,
        landform="caldera",
        media="ethernet",
        house="h1",
        colorLock="cyan",
        xy_m=(1.5, -2.5),
        note="Microsoft OUI a8:8c:3e · UPnP client · Open NAT needs CRS309 IGD",
    ),
    dict(
        id="xbox-att-stale",
        name="Xbox ATT lease · .1.188 (stale)",
        ip="192.168.1.188",
        role="iot-console",
        kind="iot",
        floor="basement",
        z_m=FLOOR_BASEMENT_M,
        landform="pit",
        media="wifi",
        house="h1",
        colorLock="grey",
        iface="wlp0s20f3",
        xy_m=(1.7, -2.7),
        note="ATT remembers · currently off on ATT LAN",
    ),
    # IoT — living flanks
    dict(
        id="firetv-a",
        name="Amazon Fire TV · fumarole A",
        ip="192.168.1.64",
        role="iot-tv",
        kind="iot",
        floor="main",
        z_m=FLOOR_MAIN_M,
        landform="fumarole",
        media="wifi",
        house="h1",
        colorLock="orange",
        iface="wlp0s20f3",
        xy_m=(-1.0, 4.0),
    ),
    dict(
        id="firetv-b",
        name="Amazon Fire TV · fumarole B",
        ip="192.168.1.239",
        role="iot-tv",
        kind="iot",
        floor="main",
        z_m=FLOOR_MAIN_M,
        landform="fumarole",
        media="wifi",
        house="h1",
        colorLock="orange",
        iface="wlp0s20f3",
        xy_m=(3.0, 4.2),
    ),
    dict(
        id="vizio-basement",
        name="Vizio Cast · Basement (valley TV)",
        ip="192.168.1.213",
        role="iot-tv",
        kind="iot",
        floor="basement",
        z_m=FLOOR_BASEMENT_M,
        landform="valley",
        media="wifi",
        house="h1",
        colorLock="orange",
        iface="wlp0s20f3",
        xy_m=(-0.5, -3.0),
        note="mDNS name literally 'Basement' · CastTV.local / Sony BDP share",
    ),
    dict(
        id="sony-bdp",
        name="Sony BDP · bluray flank",
        ip="192.168.1.213",
        role="iot-bluray",
        kind="iot",
        floor="basement",
        z_m=FLOOR_BASEMENT_M,
        landform="flank",
        media="wifi",
        house="h1",
        colorLock="orange",
        iface="wlp0s20f3",
        xy_m=(-0.3, -3.2),
        skip_ping=True,  # same IP as vizio-basement
    ),
    dict(
        id="nest-thermostat",
        name="Nest Thermostat · sense (inventory)",
        ip=None,
        role="iot-climate",
        kind="iot",
        floor="main",
        z_m=FLOOR_MAIN_M,
        landform="fumarole",
        media="wifi",
        house="h1",
        colorLock="orange",
        xy_m=(0.0, 3.5),
        note="not advertising on mDNS/ATT ON this pulse · known house IoT",
    ),
    dict(
        id="alexa-echo",
        name="Alexa / Echo · voice (inventory)",
        ip=None,
        role="iot-voice",
        kind="iot",
        floor="main",
        z_m=FLOOR_MAIN_M,
        landform="fumarole",
        media="wifi",
        house="h1",
        colorLock="orange",
        xy_m=(0.8, 3.8),
        note="not advertising this pulse · known house IoT",
    ),
    dict(
        id="epson-et2400",
        name="Epson ET-2400 · print mouth",
        ip="192.168.4.200",
        role="iot-printer",
        kind="iot",
        floor="basement",
        z_m=FLOOR_BASEMENT_M,
        landform="pit",
        media="ethernet",
        house="h1",
        colorLock="orange",
        xy_m=(-3.0, -0.5),
    ),
    dict(
        id="graftGate",
        name="graftGate · Mac Mini",
        ip="192.168.4.107",
        role="gate",
        kind="gate",
        floor="basement",
        z_m=FLOOR_BASEMENT_M,
        landform="pit",
        media="ethernet",
        house="h1",
        colorLock="red",
        xy_m=(3.5, 0.5),
    ),
    dict(
        id="deckGate",
        name="deckGate · Steam Deck display",
        ip="192.168.4.176",
        role="gate",
        kind="gate",
        floor="main",
        z_m=FLOOR_MAIN_M,
        landform="pit",
        media="ethernet",
        house="h1",
        colorLock="red",
        xy_m=(-2.5, 4.5),
        note="mounted display · currently dark",
    ),
    # Dark pits toward mid/hind
    dict(
        id="milkGate",
        name="milkGate · midbrain PIT",
        ip="192.168.4.160",
        role="gate",
        kind="gate",
        floor="basement",
        z_m=FLOOR_BASEMENT_M,
        landform="pit",
        media="10GbE",
        house="garage",
        colorLock="green",
        xy_m=(8.0, 2.0),
    ),
    dict(
        id="omada",
        name="Omada/JetStream · H2 PIT",
        ip="192.168.4.111",
        role="switch",
        kind="infra",
        floor="basement",
        z_m=FLOOR_BASEMENT_M,
        landform="pit",
        media="10G-fiber",
        house="h2",
        colorLock="blue",
        xy_m=(12.0, 0.0),
    ),
    dict(
        id="flint7",
        name="Flint7 · garage (dark)",
        ip="192.168.1.207",
        role="ap",
        kind="radio",
        floor="basement",
        z_m=FLOOR_BASEMENT_M,
        landform="pit",
        media="wifi",
        house="garage",
        colorLock="green",
        iface="wlp0s20f3",
        xy_m=(7.0, 1.5),
    ),
    # Self wifi face on ATT
    dict(
        id="eastgate-wifi",
        name="eastGate WiFi face on ATT",
        ip="192.168.1.194",
        role="gate-wifi",
        kind="gate",
        floor="basement",
        z_m=FLOOR_BASEMENT_M + 0.5,
        landform="flank",
        media="wifi",
        house="h1",
        colorLock="red",
        iface="wlp0s20f3",
        xy_m=(-1.0, 0.0),
        note="radio climb toward main-floor ATT",
    ),
    dict(
        id="polaris-wifi",
        name="POLARIS WiFi on ATT",
        ip="192.168.1.231",
        role="gate-wifi",
        kind="gate",
        floor="basement",
        z_m=FLOOR_BASEMENT_M,
        landform="flank",
        media="wifi",
        house="h1",
        colorLock="red",
        iface="wlp0s20f3",
        xy_m=(2.8, -1.0),
    ),
    dict(
        id="spore-wifi",
        name="sporeGate WiFi on ATT",
        ip="192.168.1.187",
        role="gate-wifi",
        kind="gate",
        floor="basement",
        z_m=FLOOR_BASEMENT_M,
        landform="flank",
        media="wifi",
        house="h1",
        colorLock="red",
        iface="wlp0s20f3",
        xy_m=(-1.8, 1.2),
    ),
]


def load_wifi() -> dict[str, dict]:
    """bssid → {ssid, signal, chan, freq}"""
    out: dict[str, dict] = {}
    if not WIFI_CACHE.exists():
        return out
    for line in WIFI_CACHE.read_text().splitlines():
        # SSID:BSSID_escaped:SIGNAL:CHAN:FREQ:...
        parts = line.split(":")
        if len(parts) < 5:
            continue
        # reassemble BSSID with escaped colons
        # nmcli -t: SSID:AA\:BB\:CC\:DD\:EE\:FF:SIGNAL:CHAN:FREQ:SEC:DEV
        m = re.match(
            r"^(.*?):((?:[0-9A-Fa-f]{2}\\:){5}[0-9A-Fa-f]{2}):(\d+):(\d+):([^:]+)",
            line,
        )
        if not m:
            continue
        ssid, bssid_esc, sig, chan, freq = m.groups()
        bssid = bssid_esc.replace("\\:", ":").upper()
        out[bssid] = {
            "ssid": ssid,
            "signal": int(sig),
            "chan": int(chan),
            "freq": freq.strip(),
            "dist_m_est": rssi_to_m(int(sig)),
        }
    return out


def probe_nodes(wifi: dict[str, dict]) -> list[dict]:
    base_lon, base_lat = PINS["h1"]
    nodes: list[dict] = []
    seen_ips: set[str] = set()
    for r in ROSTER:
        east_m, north_m = r.get("xy_m", (0.0, 0.0))
        # slight lift of main-floor nodes northward on map for visual ridge
        if r.get("floor") == "main":
            north_m = north_m + 0.0
        lon, lat = meters_offset(base_lon, base_lat, east_m, north_m)
        row = {
            **r,
            "lon": lon,
            "lat": lat,
            "mac": None,
            "ping": {"alive": None, "avg_ms": None},
            "alive": None,
            "radio": None,
            "rtt_path_m_est": None,
        }
        bssid = r.get("bssid")
        if bssid and bssid.upper() in wifi:
            row["radio"] = wifi[bssid.upper()]
            row["alive"] = True
        ip = r.get("ip")
        if ip and not r.get("skip_ping"):
            if ip in seen_ips and r.get("skip_ping") is not False:
                # allow shared IP display but don't double-ping
                pass
            iface = r.get("iface")
            if ip.startswith("192.168.1.") and not iface:
                iface = "wlp0s20f3"
            # CRS309 public — mark from ATT hint
            if r.get("alive_hint") and r.get("ping_ip") is None and ip.startswith("162."):
                row["ping"] = {"alive": True, "avg_ms": None, "note": "ATT passthrough ON"}
                row["alive"] = True
            else:
                row["ping"] = ping_rtt(ip, iface=iface)
                row["alive"] = bool(row["ping"]["alive"])
                row["mac"] = neigh_mac(ip)
                row["rtt_path_m_est"] = rtt_to_path_m(row["ping"].get("avg_ms"))
            seen_ips.add(ip)
        elif r.get("alive") is None and row.get("alive") is None:
            row["alive"] = None  # inventory
        nodes.append(row)
    return nodes


def wire_mesh(nodes: list[dict]) -> list[dict]:
    feats: list[dict] = []
    alive = [n for n in nodes if n.get("alive") is True and n.get("ip")]
    for i, a in enumerate(alive):
        for b in alive[i + 1 :]:
            # only same-subnet-ish wire edges for clean 2D
            a_lan = (a.get("ip") or "").startswith("192.168.4.")
            b_lan = (b.get("ip") or "").startswith("192.168.4.")
            a_att = (a.get("ip") or "").startswith("192.168.1.")
            b_att = (b.get("ip") or "").startswith("192.168.1.")
            channel = "wire" if (a_lan and b_lan) or (a.get("media", "").startswith("eth") and b.get("media", "").startswith("eth")) else "mixed"
            if a_att and b_att:
                channel = "radio" if "wifi" in (a.get("media") or "") or "wifi" in (b.get("media") or "") else "outer-wire"
            ra = (a.get("ping") or {}).get("avg_ms")
            rb = (b.get("ping") or {}).get("avg_ms")
            feats.append(
                {
                    "type": "Feature",
                    "geometry": {
                        "type": "LineString",
                        "coordinates": [[a["lon"], a["lat"]], [b["lon"], b["lat"]]],
                    },
                    "properties": {
                        "id": f"wire2d-{a['id']}__{b['id']}",
                        "name": f"{a['id']} ↔ {b['id']}",
                        "kind": "lan1-wire-2d",
                        "channel": channel,
                        "from_id": a["id"],
                        "to_id": b["id"],
                        "rtt_a_ms": ra,
                        "rtt_b_ms": rb,
                        "path_m_est": rtt_to_path_m(((ra or 0) + (rb or 0)) / 2 if ra or rb else None),
                        "floor_a": a.get("floor"),
                        "floor_b": b.get("floor"),
                        "private": True,
                    },
                }
            )
    return feats


def radio_rays(nodes: list[dict], observer: dict) -> list[dict]:
    """Radio 2D: rays from eastGate wifi observer to heard APs."""
    feats: list[dict] = []
    for n in nodes:
        rad = n.get("radio")
        if not rad:
            continue
        feats.append(
            {
                "type": "Feature",
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[observer["lon"], observer["lat"]], [n["lon"], n["lat"]]],
                },
                "properties": {
                    "id": f"radio2d-{observer['id']}__{n['id']}",
                    "name": f"RSSI {n['id']} ← {observer['id']}",
                    "kind": "lan1-radio-2d",
                    "channel": "radio",
                    "signal": rad.get("signal"),
                    "ssid": rad.get("ssid"),
                    "chan": rad.get("chan"),
                    "dist_m_est": rad.get("dist_m_est"),
                    "floor_a": observer.get("floor"),
                    "floor_b": n.get("floor"),
                    "private": True,
                },
            }
        )
        # range ring
        d = rad.get("dist_m_est") or 5
        # approximate circle as polygon
        ring = []
        for k in range(24):
            ang = 2 * math.pi * k / 24
            lon, lat = meters_offset(n["lon"], n["lat"], d * math.cos(ang), d * math.sin(ang))
            ring.append([lon, lat])
        ring.append(ring[0])
        feats.append(
            {
                "type": "Feature",
                "geometry": {"type": "Polygon", "coordinates": [ring]},
                "properties": {
                    "id": f"radio-ring-{n['id']}",
                    "name": f"{n['id']} radio ~{d} m",
                    "kind": "lan1-radio-ring",
                    "channel": "radio",
                    "dist_m_est": d,
                    "signal": rad.get("signal"),
                    "private": True,
                },
            }
        )
    return feats


def oblique_relief(nodes: list[dict]) -> list[dict]:
    """OUTER ridge vs INNER valley + vertical elevation axes."""
    feats: list[dict] = []
    by_id = {n["id"]: n for n in nodes}

    def pt(n: dict) -> list[float]:
        return [n["lon"], n["lat"]]

    # OUTER spine polyline (main floor)
    outer_ids = ["att-modem", "gl-mt6000", "aperture-near", "black-mesa", "firetv-a", "firetv-b"]
    outer = [by_id[i] for i in outer_ids if i in by_id]
    if len(outer) >= 2:
        feats.append(
            {
                "type": "Feature",
                "geometry": {"type": "LineString", "coordinates": [pt(n) for n in outer]},
                "properties": {
                    "id": "oblique-outer-ridge",
                    "name": "OUTER spine · main-floor ridge (ATT→Flint→ears→TVs)",
                    "kind": "lan1-oblique-outer",
                    "channel": "outer",
                    "floor": "main",
                    "z_m": FLOOR_MAIN_M,
                    "landform": "mountain",
                    "private": True,
                },
            }
        )

    # INNER coil (basement)
    inner_ids = ["crs310", "crs309", "sporeGate", "eastGate", "xbox", "northGate", "vizio-basement"]
    inner = [by_id[i] for i in inner_ids if i in by_id]
    if len(inner) >= 2:
        feats.append(
            {
                "type": "Feature",
                "geometry": {"type": "LineString", "coordinates": [pt(n) for n in inner]},
                "properties": {
                    "id": "oblique-inner-coil",
                    "name": "INNER coil · basement valley (Tik→gates→Xbox→TV)",
                    "kind": "lan1-oblique-inner",
                    "channel": "inner",
                    "floor": "basement",
                    "z_m": FLOOR_BASEMENT_M,
                    "landform": "valley",
                    "private": True,
                },
            }
        )

    # Vertical elevation axes: valley node → main-floor counterpart
    pairs = [
        ("crs310", "att-modem", "spine→volcano Δz"),
        ("crs310", "gl-mt6000", "spine→mountain Δz"),
        ("eastGate", "aperture-near", "brain→near-ear Δz"),
        ("xbox", "firetv-a", "caldera→fumarole Δz"),
        ("vizio-basement", "firetv-b", "basement-TV→main-TV Δz"),
    ]
    for a_id, b_id, label in pairs:
        a, b = by_id.get(a_id), by_id.get(b_id)
        if not a or not b:
            continue
        dz = abs((b.get("z_m") or 0) - (a.get("z_m") or 0))
        # slant distance if we also have horizontal estimate
        dx = (b.get("xy_m", (0, 0))[0] - a.get("xy_m", (0, 0))[0])
        dy = (b.get("xy_m", (0, 0))[1] - a.get("xy_m", (0, 0))[1])
        horiz = math.hypot(dx, dy)
        slant = round(math.hypot(horiz, dz), 2)
        feats.append(
            {
                "type": "Feature",
                "geometry": {"type": "LineString", "coordinates": [pt(a), pt(b)]},
                "properties": {
                    "id": f"elev-{a_id}__{b_id}",
                    "name": f"{label}",
                    "kind": "lan1-elevation-axis",
                    "channel": "oblique",
                    "from_id": a_id,
                    "to_id": b_id,
                    "z_a_m": a.get("z_m"),
                    "z_b_m": b.get("z_m"),
                    "delta_z_m": round(dz, 2),
                    "horiz_m": round(horiz, 2),
                    "slant_m": slant,
                    "landform": "relief-axis",
                    "private": True,
                    "note": "ATT/Flint ABOVE basement — elevation IS distance",
                },
            }
        )

    # Mountain / valley face polygons
    main_pts = [pt(n) for n in nodes if n.get("floor") == "main" and n.get("alive") is not False]
    base_pts = [pt(n) for n in nodes if n.get("floor") == "basement" and n.get("alive") is True]
    if len(main_pts) >= 3:
        ring = main_pts + [main_pts[0]]
        feats.append(
            {
                "type": "Feature",
                "geometry": {"type": "Polygon", "coordinates": [ring]},
                "properties": {
                    "id": "face-mountain-main",
                    "name": "MOUNTAIN face · main floor",
                    "kind": "lan1-landform-face",
                    "landform": "mountain",
                    "z_m": FLOOR_MAIN_M,
                    "colorLock": "gold",
                    "private": True,
                },
            }
        )
    if len(base_pts) >= 3:
        ring = base_pts + [base_pts[0]]
        feats.append(
            {
                "type": "Feature",
                "geometry": {"type": "Polygon", "coordinates": [ring]},
                "properties": {
                    "id": "face-valley-basement",
                    "name": "VALLEY face · basement",
                    "kind": "lan1-landform-face",
                    "landform": "valley",
                    "z_m": FLOOR_BASEMENT_M,
                    "colorLock": "red",
                    "private": True,
                },
            }
        )
    return feats


def build_fc(nodes: list[dict], wifi: dict[str, dict]) -> dict:
    ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    features: list[dict] = []
    for n in nodes:
        props = {
            "id": n["id"],
            "name": n["name"],
            "kind": "lan1-node",
            "role": n.get("role"),
            "node_kind": n.get("kind"),
            "ip": n.get("ip"),
            "mac": n.get("mac"),
            "house": n.get("house"),
            "floor": n.get("floor"),
            "z_m": n.get("z_m"),
            "landform": n.get("landform"),
            "colorLock": n.get("colorLock"),
            "media": n.get("media"),
            "alive": n.get("alive"),
            "ping": n.get("ping"),
            "radio": n.get("radio"),
            "rtt_path_m_est": n.get("rtt_path_m_est"),
            "xy_m": list(n.get("xy_m") or ()),
            "note": n.get("note"),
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

    observer = next((n for n in nodes if n["id"] == "eastgate-wifi"), None) or next(
        (n for n in nodes if n["id"] == "eastGate"), None
    )
    features.extend(wire_mesh(nodes))
    if observer:
        features.extend(radio_rays(nodes, observer))
    features.extend(oblique_relief(nodes))

    alive = [n["id"] for n in nodes if n.get("alive") is True]
    down = [n["id"] for n in nodes if n.get("alive") is False]
    inv = [n["id"] for n in nodes if n.get("alive") is None]
    return {
        "type": "FeatureCollection",
        "name": "lan1-mountains",
        "meta": {
            "ts": ts,
            "private": True,
            "privacy": "house-inner",
            "principle": "ENUMERATE · TRIANGULATE 2D wire/radio · OBLIQUE outer/inner · ELEVATION = house relief",
            "mantra": "molehills → mountains · valleys · volcanoes · pits",
            "floors_m": {"basement": FLOOR_BASEMENT_M, "main": FLOOR_MAIN_M, "attic": FLOOR_ATTIC_M},
            "delta_z_main_minus_basement_m": FLOOR_MAIN_M - FLOOR_BASEMENT_M,
            "alive": len(alive),
            "down": len(down),
            "inventory": len(inv),
            "alive_ids": alive,
            "down_ids": down,
            "inventory_ids": inv,
            "wifi_aps_heard": list(wifi.keys()),
            "landforms": {
                "volcano": "ATT WAN mouth (main floor)",
                "mountain": "Flint/GL main-floor tether",
                "ridge": "Aperture / Black Mesa radio ears",
                "valley": "CRS310+CRS309+gates basement spine",
                "caldera": "Xbox gaming pit",
                "fumarole": "Fire TV / Nest / Alexa IoT vents",
                "pit": "dark / midbrain / H2 sinks",
            },
        },
        "features": features,
    }


def write_json(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2) + "\n")


def main() -> None:
    wifi = load_wifi()
    # refresh wifi if empty
    if not wifi:
        try:
            subprocess.run(
                ["nmcli", "d", "wifi", "rescan", "ifname", "wlp0s20f3"],
                check=False,
                capture_output=True,
            )
            out = subprocess.check_output(
                [
                    "nmcli",
                    "-t",
                    "-f",
                    "SSID,BSSID,SIGNAL,CHAN,FREQ,SECURITY,DEVICE",
                    "dev",
                    "wifi",
                    "list",
                    "ifname",
                    "wlp0s20f3",
                ],
                text=True,
            )
            WIFI_CACHE.parent.mkdir(parents=True, exist_ok=True)
            WIFI_CACHE.write_text(out)
            wifi = load_wifi()
        except Exception as e:
            print(f"wifi refresh skip: {e}")

    nodes = probe_nodes(wifi)
    fc = build_fc(nodes, wifi)

    census = {
        "ts": fc["meta"]["ts"],
        "alive": [
            {
                "id": n["id"],
                "ip": n.get("ip"),
                "rtt_ms": (n.get("ping") or {}).get("avg_ms"),
                "floor": n.get("floor"),
                "z_m": n.get("z_m"),
                "landform": n.get("landform"),
                "media": n.get("media"),
            }
            for n in nodes
            if n.get("alive") is True
        ],
        "down": [n["id"] for n in nodes if n.get("alive") is False],
        "inventory": [n["id"] for n in nodes if n.get("alive") is None],
        "delta_z_m": FLOOR_MAIN_M - FLOOR_BASEMENT_M,
        "outer": "ATT+Flint+ears main floor mountain",
        "inner": "CRS310+CRS309+gates+Xbox basement valley",
    }

    out_geo = OUT_DIR / "lan1-mountains.geojson"
    out_census = OUT_DIR / "lan1-full-census.json"
    write_json(out_geo, fc)
    write_json(out_census, census)
    print(
        f"wrote {out_geo} · alive={fc['meta']['alive']} down={fc['meta']['down']} inv={fc['meta']['inventory']}"
    )
    print(f"Δz main−basement = {fc['meta']['delta_z_main_minus_basement_m']} m")
    print("ALIVE:", ", ".join(fc["meta"]["alive_ids"]))
    print("DOWN:", ", ".join(fc["meta"]["down_ids"]))
    print("INV:", ", ".join(fc["meta"]["inventory_ids"]))

    for dest_dir in (HUD_DIR, OPT_DIR):
        try:
            write_json(dest_dir / "lan1-mountains.geojson", fc)
            write_json(dest_dir / "lan1-full-census.json", census)
            print(f"synced {dest_dir}")
        except Exception as e:
            print(f"skip {dest_dir}: {e}")


if __name__ == "__main__":
    main()
