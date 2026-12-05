#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Ingest NASA eclipse OSINT + moon-phase anchors → Earth was/is/now pin plate (AU golden rule).

Sources (public NASA GSFC — Espenak & Meeus Five Millennium catalogs):
  - Solar Besselian CSV
  - Lunar catalog ASCII
Local Meeus-ish moon phase at NOW + recent/next new·full moons.

t = days from observation NOW (null epoch). Spatial distances stay AU.
"""
from __future__ import annotations

import csv
import json
import math
import re
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "public" / "data" / "reality"
CACHE = ROOT / "public" / "data" / "cache" / "nasa-eclipse"
HUD = Path.home().parent / "eastgate" / "Development" / "ecoPrimals" / "infra" / "hud" / "site" / "public" / "data" / "reality"
# resolve eco root relative to footPrint
ECO = ROOT.parents[1]
HUD = ECO / "infra" / "hud" / "site" / "public" / "data" / "reality"

SOLAR_URL = "https://eclipse.gsfc.nasa.gov/eclipse_besselian_from_mysqldump2.csv"
LUNAR_URL = "https://eclipse.gsfc.nasa.gov/5MCLE/5MKLEcatalog.txt"

AU_M = 149_597_870_700.0
AU_KM = AU_M / 1000.0
LY_AU = 63241.077084
SYNODIC = 29.530588853
NEW_MOON_JD = 2451550.09765

# Celestial OUT (golden rule AU) — NOW ranges to zodiac landmarks
CELESTIAL_OUT = {
    "sagittarius": {
        "name": "Sagittarius · Sgr A*",
        "glyph": "♐",
        "ly": 26673.0,
        "note": "Galactic center direction",
    },
    "virgo": {
        "name": "Virgo · Spica (α Vir)",
        "glyph": "♍",
        "ly": 250.0,
        "note": "Brightest Virgo beacon",
    },
    "aquarius": {
        "name": "Aquarius · Sadalsuud (β Aqr)",
        "glyph": "♒",
        "ly": 537.0,
        "note": "Brightest Aquarius beacon",
    },
}

# Ancient triangulation pins — Earth was / is / now ground truth
PINS = {
    "br": {"name": "BR · Southgate×Samantha", "lat": 42.68860425, "lon": -84.5432722, "kind": "home"},
    "stonehenge": {"name": "Stonehenge", "lat": 51.1789, "lon": -1.8262, "kind": "ancient"},
    "skellig": {"name": "Skellig Michael", "lat": 51.7707, "lon": -10.5386, "kind": "ancient"},
    "rapa-nui": {"name": "Rapa Nui · Moai", "lat": -27.1127, "lon": -109.3497, "kind": "ancient"},
    "tiwanaku": {"name": "Tiwanaku", "lat": -16.5547, "lon": -68.6733, "kind": "ancient"},
}

NEAR_PIN_KM = 2800.0  # greatest-eclipse within this of a pin → keep
SOLAR_TYPES_KEEP = {"T", "A", "H", "P"}  # total / annular / hybrid / partial near pins
LUNAR_NEAR_TYPES = {"T", "T+", "T-", "P", "N"}  # keep near pins
# Global window around NOW for dense is/now coverage
YEAR_NOW_LO, YEAR_NOW_HI = 1950, 2050

# Triangulation fold — how many nearest eclipses per pin (solar + lunar each)
TRI_K_ECLIPSE = 5
# Ancient pin mesh edges (Stonehenge × Skellig × Moai × Tiwanaku × BR)
TRI_PIN_EDGES = (
    ("stonehenge", "skellig"),
    ("stonehenge", "tiwanaku"),
    ("stonehenge", "rapa-nui"),
    ("skellig", "tiwanaku"),
    ("rapa-nui", "tiwanaku"),
    ("rapa-nui", "skellig"),
    ("br", "stonehenge"),
    ("br", "skellig"),
    ("br", "rapa-nui"),
    ("br", "tiwanaku"),
)

# Passing celestial floaters — GIS jitter (sub-point + AU ranges). Halley NOW from MPC/vanbuitenen 2026-12-04.
FLOATERS = [
    {
        "id": "halley-now",
        "name": "1P/Halley · NOW",
        "kind": "floater-comet",
        "designation": "1P/Halley",
        "ra_h": 8 + 19 / 60 + 5.5 / 3600,
        "dec_deg": 2 + 32 / 60 + 6 / 3600,
        "delta_au": 34.441,
        "r_au": 34.999,
        "mag": 25.5,
        "when": "now",
        "note": "Outbound after 2023 aphelion · falling toward 2061 perihelion",
        "source": "MPC / vanbuitenen ephemeris 2026-12-04",
    },
    {
        "id": "halley-1986",
        "name": "1P/Halley · perihelion 1986",
        "kind": "floater-comet",
        "designation": "1P/Halley",
        "perihelion_utc": "1986-02-09T11:00:00Z",
        "q_au": 0.587,
        "earth_approach_au": 0.42,
        "when": "was",
        "note": "Last perihelion · GIS was-anchor",
        "source": "JPL / historical apparition",
    },
    {
        "id": "halley-2061",
        "name": "1P/Halley · perihelion 2061",
        "kind": "floater-comet",
        "designation": "1P/Halley",
        "perihelion_utc": "2061-07-28T15:00:00Z",
        "q_au": 0.571,
        "earth_approach_au": 0.48,
        "when": "is",
        "note": "Next return · Earth approach ~29 Jul 2061",
        "source": "JPL Horizons / MPC T=2061-07-30",
    },
    {
        "id": "halley-1066",
        "name": "1P/Halley · 1066 (Bayeux)",
        "kind": "floater-comet",
        "designation": "1P/Halley",
        "perihelion_utc": "1066-03-23T00:00:00Z",
        "when": "was",
        "note": "Historic was-pin · Battle of Hastings year",
        "source": "historical apparition table",
    },
    {
        "id": "hale-bopp-1997",
        "name": "C/1995 O1 Hale–Bopp",
        "kind": "floater-comet",
        "designation": "C/1995 O1",
        "perihelion_utc": "1997-04-01T00:00:00Z",
        "q_au": 0.914,
        "when": "was",
        "note": "Great comet floater · GIS jitter was",
        "source": "JPL SBDB",
    },
    {
        "id": "neowise-2020",
        "name": "C/2020 F3 NEOWISE",
        "kind": "floater-comet",
        "designation": "C/2020 F3",
        "perihelion_utc": "2020-07-03T00:00:00Z",
        "q_au": 0.295,
        "when": "was",
        "note": "Naked-eye floater · recent was jitter",
        "source": "JPL SBDB",
    },
    {
        "id": "encke-now",
        "name": "2P/Encke · short-period floater",
        "kind": "floater-comet",
        "designation": "2P/Encke",
        "period_yr": 3.3,
        "q_au": 0.33,
        "when": "is",
        "note": "Short-period jitter · ~3.3 yr returns",
        "source": "MPC orbital elements",
    },
]


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0088
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


def km_to_au(km: float) -> float:
    return km / AU_KM


def julian_date(dt: datetime) -> float:
    y0, m0 = dt.year, dt.month
    day = dt.day + (dt.hour + dt.minute / 60 + dt.second / 3600) / 24
    y, m = y0, m0
    if m <= 2:
        y -= 1
        m += 12
    a = y // 100
    b = 2 - a + a // 4
    return math.floor(365.25 * (y + 4716)) + math.floor(30.6001 * (m + 1)) + day + b - 1524.5


def moon_phase(dt: datetime) -> dict:
    jd = julian_date(dt)
    age = (jd - NEW_MOON_JD) % SYNODIC
    if age < 0:
        age += SYNODIC
    frac = (1 - math.cos(2 * math.pi * age / SYNODIC)) / 2
    t = age / SYNODIC
    if t < 0.03 or t >= 0.97:
        name, emoji = "new", "🌑"
    elif t < 0.22:
        name, emoji = "waxing crescent", "🌒"
    elif t < 0.28:
        name, emoji = "first quarter", "🌓"
    elif t < 0.47:
        name, emoji = "waxing gibbous", "🌔"
    elif t < 0.53:
        name, emoji = "full", "🌕"
    elif t < 0.72:
        name, emoji = "waning gibbous", "🌖"
    elif t < 0.78:
        name, emoji = "last quarter", "🌗"
    else:
        name, emoji = "waning crescent", "🌘"
    return {"age_days": round(age, 4), "fraction": round(frac, 4), "name": name, "emoji": emoji}


def nearest_new_moon(around: datetime, direction: int) -> datetime:
    """Find nearest new moon before (direction=-1) or after (direction=+1) around."""
    jd = julian_date(around)
    k = (jd - NEW_MOON_JD) / SYNODIC
    if direction < 0:
        k = math.floor(k)
    else:
        k = math.ceil(k)
    # refine: step until age wraps near 0
    best = around
    for i in range(-2, 8):
        cand_jd = NEW_MOON_JD + (k + i * direction) * SYNODIC
        # JD → approx datetime
        # Meeus: convert JD to calendar roughly via unix
        unix = (cand_jd - 2440587.5) * 86400.0
        cand = datetime.fromtimestamp(unix, tz=timezone.utc)
        if direction < 0 and cand <= around:
            best = cand
        if direction > 0 and cand >= around:
            return cand
    return best


def parse_dms_latlon(lat_s: str, lon_s: str) -> tuple[float, float] | None:
    """Parse NASA 24S / 22W style."""
    mlat = re.match(r"(\d+)([NS])", lat_s.strip())
    mlon = re.match(r"(\d+)([EW])", lon_s.strip())
    if not mlat or not mlon:
        return None
    lat = float(mlat.group(1)) * (1 if mlat.group(2) == "N" else -1)
    lon = float(mlon.group(1)) * (1 if mlon.group(2) == "E" else -1)
    return lat, lon


def nearest_pin(lat: float, lon: float) -> tuple[str, float]:
    best_id, best_km = "", 1e18
    for pid, p in PINS.items():
        d = haversine_km(lat, lon, p["lat"], p["lon"])
        if d < best_km:
            best_id, best_km = pid, d
    return best_id, best_km


def time_bucket(t_days: float) -> str:
    if abs(t_days) < 1.0:
        return "now"
    if abs(t_days) < 365.25 * 5:
        return "is"
    return "was"


def fetch(url: str, dest: Path) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 1000:
        print(f"cache hit {dest.name}")
        return dest
    print(f"fetch {url}")
    req = urllib.request.Request(url, headers={"User-Agent": "GaiaFootPrint/earth-pin OSINT"})
    with urllib.request.urlopen(req, timeout=120) as r, dest.open("wb") as f:
        while True:
            chunk = r.read(1 << 20)
            if not chunk:
                break
            f.write(chunk)
    print(f"saved {dest} ({dest.stat().st_size} bytes)")
    return dest


def ingest_solar(path: Path, now: datetime) -> list[dict]:
    feats = []
    with path.open(newline="", encoding="utf-8", errors="replace") as f:
        reader = csv.DictReader(f)
        for row in reader:
            try:
                year = int(float(row["year"]))
                month = int(float(row["month"]))
                day = int(float(row["day"]))
                lat = float(row["lat_dd_ge"])
                lon = float(row["lng_dd_ge"])
                etype = (row.get("eclipse_type") or "").strip()
            except (KeyError, ValueError):
                continue
            pin_id, pin_km = nearest_pin(lat, lon)
            in_window = YEAR_NOW_LO <= year <= YEAR_NOW_HI
            near = pin_km <= NEAR_PIN_KM
            # Keep: near any pin (all eras, non-empty type) OR total/annular/hybrid in now-window
            keep = False
            if near and etype:
                keep = True
            elif in_window and etype in {"T", "A", "H"}:
                keep = True
            if not keep:
                continue
            td = (row.get("td_ge") or "12:00:00").strip().strip('"')
            try:
                hh, mm, ss = [int(float(x)) for x in td.split(":")]
            except ValueError:
                hh, mm, ss = 12, 0, 0
            # astronomical year: negative = BCE (year 0 = 1 BCE)
            try:
                when = datetime(year if year > 0 else year + 1, month, day, hh, mm, min(ss, 59), tzinfo=timezone.utc)
            except ValueError:
                continue
            t_days = (when - now).total_seconds() / 86400.0
            mag = float(row.get("magnitude") or 0)
            feats.append(
                {
                    "type": "Feature",
                    "geometry": {"type": "Point", "coordinates": [round(lon, 5), round(lat, 5)]},
                    "properties": {
                        "id": f"solar-{year:05d}{month:02d}{day:02d}-{etype}",
                        "name": f"Solar {etype} {year}-{month:02d}-{day:02d}",
                        "kind": "eclipse-solar",
                        "eclipse_type": etype,
                        "magnitude": mag,
                        "when_utc": when.isoformat().replace("+00:00", "Z"),
                        "t_days": round(t_days, 3),
                        "time_pin": time_bucket(t_days),
                        "nearest_pin": pin_id,
                        "nearest_pin_km": round(pin_km, 1),
                        "nearest_pin_au": round(km_to_au(pin_km), 12),
                        "golden_rule": "AU",
                        "source": "NASA Five Millennium Solar (Besselian CSV)",
                        "saros": row.get("saros"),
                    },
                }
            )
    return feats


def ingest_lunar(path: Path, now: datetime) -> list[dict]:
    feats = []
    # Cat  Date... Lat Lng at end: 24S   22W
    line_re = re.compile(
        r"^\d{5}\s+(-?\d+)\s+(\w{3})\s+(\d{1,2})\s+(\d{1,2}):(\d{2}):(\d{2})\s+"
        r"[\d.]+\s+-?\d+\s+-?\d+\s+(\S+)\s+\S+\s+([-\d.]+)\s+([\d.]+)\s+([-\d.]+)"
        r".*?(\d{1,2}[NS])\s+(\d{1,3}[EW])\s*$"
    )
    months = {
        "Jan": 1,
        "Feb": 2,
        "Mar": 3,
        "Apr": 4,
        "May": 5,
        "Jun": 6,
        "Jul": 7,
        "Aug": 8,
        "Sep": 9,
        "Oct": 10,
        "Nov": 11,
        "Dec": 12,
    }
    with path.open(encoding="utf-8", errors="replace") as f:
        for line in f:
            m = line_re.match(line.rstrip())
            if not m:
                continue
            year = int(m.group(1))
            mon = months.get(m.group(2))
            if not mon:
                continue
            day = int(m.group(3))
            hh, mm, ss = int(m.group(4)), int(m.group(5)), int(m.group(6))
            etype = m.group(7)
            # pen_mag = float(m.group(9)); um_mag = float(m.group(10))
            coords = parse_dms_latlon(m.group(11), m.group(12))
            if not coords:
                continue
            lat, lon = coords
            pin_id, pin_km = nearest_pin(lat, lon)
            in_window = YEAR_NOW_LO <= year <= YEAR_NOW_HI
            near = pin_km <= NEAR_PIN_KM
            if not (near or (in_window and etype.startswith("T"))):
                continue
            try:
                when = datetime(year if year > 0 else year + 1, mon, day, hh, mm, ss, tzinfo=timezone.utc)
            except ValueError:
                continue
            t_days = (when - now).total_seconds() / 86400.0
            feats.append(
                {
                    "type": "Feature",
                    "geometry": {"type": "Point", "coordinates": [round(lon, 5), round(lat, 5)]},
                    "properties": {
                        "id": f"lunar-{year:05d}{mon:02d}{day:02d}-{etype}",
                        "name": f"Lunar {etype} {year}-{mon:02d}-{day:02d}",
                        "kind": "eclipse-lunar",
                        "eclipse_type": etype,
                        "when_utc": when.isoformat().replace("+00:00", "Z"),
                        "t_days": round(t_days, 3),
                        "time_pin": time_bucket(t_days),
                        "nearest_pin": pin_id,
                        "nearest_pin_km": round(pin_km, 1),
                        "nearest_pin_au": round(km_to_au(pin_km), 12),
                        "golden_rule": "AU",
                        "source": "NASA Five Millennium Lunar Catalog",
                    },
                }
            )
    return feats


def moon_phase_features(now: datetime) -> list[dict]:
    feats = []
    phase_now = moon_phase(now)
    # NOW pin at each ground pin
    for pid, p in PINS.items():
        feats.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [p["lon"], p["lat"]]},
                "properties": {
                    "id": f"moon-now-{pid}",
                    "name": f"☾ NOW · {p['name']}",
                    "kind": "moon-phase",
                    "time_pin": "now",
                    "t_days": 0.0,
                    "pin_id": pid,
                    "pin_kind": p["kind"],
                    "phase": phase_now["name"],
                    "phase_emoji": phase_now["emoji"],
                    "illumination": phase_now["fraction"],
                    "age_days": phase_now["age_days"],
                    "when_utc": now.isoformat().replace("+00:00", "Z"),
                    "golden_rule": "AU",
                    "source": "local Meeus-ish (FootPrint astro)",
                },
            }
        )
    # was / is moon anchors — last & next new/full (±3 cycles) at BR
    br = PINS["br"]
    for i in range(1, 4):
        for label, offset_frac in (("new", 0.0), ("full", 0.5)):
            for direction, when_word in ((-1, "was"), (1, "is")):
                base_jd = NEW_MOON_JD + math.floor((julian_date(now) - NEW_MOON_JD) / SYNODIC) * SYNODIC
                jd = base_jd + direction * i * SYNODIC + offset_frac * SYNODIC
                unix = (jd - 2440587.5) * 86400.0
                when = datetime.fromtimestamp(unix, tz=timezone.utc)
                t_days = (when - now).total_seconds() / 86400.0
                # skip if on wrong side of now
                if direction < 0 and t_days > 0:
                    continue
                if direction > 0 and t_days < 0:
                    continue
                ph = moon_phase(when)
                feats.append(
                    {
                        "type": "Feature",
                        "geometry": {"type": "Point", "coordinates": [br["lon"], br["lat"]]},
                        "properties": {
                            "id": f"moon-{when_word}-{label}-{i}",
                            "name": f"☾ {when_word.upper()} · {label} #{i}",
                            "kind": "moon-phase-anchor",
                            "time_pin": time_bucket(t_days),
                            "t_days": round(t_days, 3),
                            "phase": ph["name"],
                            "phase_emoji": ph["emoji"],
                            "illumination": ph["fraction"],
                            "when_utc": when.isoformat().replace("+00:00", "Z"),
                            "golden_rule": "AU",
                            "source": "local Meeus-ish (FootPrint astro)",
                        },
                    }
                )
    return feats


def gmst_deg(jd: float) -> float:
    t = (jd - 2451545.0) / 36525.0
    return (280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * t * t) % 360


def subpoint_ra_dec(ra_deg: float, dec_deg: float, dt: datetime) -> tuple[float, float]:
    """Where on Earth the RA/Dec is at zenith (floater GIS jitter)."""
    gst = gmst_deg(julian_date(dt))
    lon = ((ra_deg - gst + 180) % 360) - 180
    lat = max(-89.9, min(89.9, dec_deg))
    return lat, lon


def norm_lon(lon: float) -> float:
    return ((lon + 180) % 360) - 180


def line_feature(
    fid: str,
    name: str,
    kind: str,
    a: tuple[float, float],
    b: tuple[float, float],
    props: dict,
) -> dict:
    lon1, lat1 = a[1], a[0]
    lon2, lat2 = b[1], b[0]
    # unwrap lon for short path
    if abs(lon2 - lon1) > 180:
        if lon2 > lon1:
            lon1 += 360
        else:
            lon2 += 360
    km = haversine_km(a[0], a[1], b[0], b[1])
    base = {
        "id": fid,
        "name": name,
        "kind": kind,
        "distance_km": round(km, 2),
        "distance_au": round(km_to_au(km), 12),
        "golden_rule": "AU",
        **props,
    }
    return {
        "type": "Feature",
        "geometry": {
            "type": "LineString",
            "coordinates": [[norm_lon(lon1), lat1], [norm_lon(lon2), lat2]],
        },
        "properties": base,
    }


def celestial_out_features(now: datetime) -> list[dict]:
    br = PINS["br"]
    feats = []
    out = {}
    for key, meta in CELESTIAL_OUT.items():
        au = meta["ly"] * LY_AU
        out[key] = {
            "name": meta["name"],
            "glyph": meta["glyph"],
            "ly": meta["ly"],
            "au": round(au, 1),
            "au_scientific": f"{au:.3e}",
            "note": meta["note"],
        }
    feats.append(
        {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [br["lon"], br["lat"]]},
            "properties": {
                "id": "celestial-out-now",
                "name": "OUT · ♐ ♍ ♒ from Earth NOW",
                "kind": "celestial-out",
                "time_pin": "now",
                "t_days": 0.0,
                "when_utc": now.isoformat().replace("+00:00", "Z"),
                "golden_rule": "AU",
                "celestial": out,
                "source": "Hipparcos/GRAVITY distances · AU golden rule",
            },
        }
    )
    for pid, p in PINS.items():
        if pid == "br":
            continue
        feats.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [p["lon"], p["lat"]]},
                "properties": {
                    "id": f"earth-pin-{pid}",
                    "name": p["name"],
                    "kind": "earth-pin",
                    "pin_id": pid,
                    "time_pin": "was",
                    "t_days": None,
                    "note": "Ancient ground pin · triangulate OUT with eclipses + moon",
                    "golden_rule": "AU",
                    "source": "FootPrint earth pin set",
                },
            }
        )
    return feats


def floater_features(now: datetime) -> list[dict]:
    """Halley + transient comets as GIS floaters (sub-point / pin-jitter)."""
    feats = []
    br = PINS["br"]
    for f in FLOATERS:
        when_tag = f.get("when", "is")
        t_days = 0.0
        when_utc = now.isoformat().replace("+00:00", "Z")
        lat, lon = br["lat"], br["lon"]
        props_extra: dict = {
            "designation": f.get("designation"),
            "floater": True,
            "jitter": True,
        }
        if "ra_h" in f and "dec_deg" in f:
            ra_deg = float(f["ra_h"]) * 15.0
            dec = float(f["dec_deg"])
            lat, lon = subpoint_ra_dec(ra_deg, dec, now)
            props_extra.update(
                {
                    "ra_deg": round(ra_deg, 4),
                    "dec_deg": round(dec, 4),
                    "delta_au": f.get("delta_au"),
                    "r_au": f.get("r_au"),
                    "mag": f.get("mag"),
                    "placement": "sub-point (zenith locus)",
                }
            )
        elif "perihelion_utc" in f:
            when = datetime.fromisoformat(f["perihelion_utc"].replace("Z", "+00:00"))
            t_days = (when - now).total_seconds() / 86400.0
            when_utc = when.isoformat().replace("+00:00", "Z")
            # historic / future: jitter ring around BR by period index
            jitter_deg = (hash(f["id"]) % 700) / 100.0 - 3.5
            lat = br["lat"] + jitter_deg * 0.4
            lon = norm_lon(br["lon"] + jitter_deg)
            props_extra.update(
                {
                    "q_au": f.get("q_au"),
                    "earth_approach_au": f.get("earth_approach_au"),
                    "period_yr": f.get("period_yr"),
                    "placement": "BR jitter (apparition anchor)",
                }
            )
        else:
            jitter_deg = (hash(f["id"]) % 500) / 100.0 - 2.5
            lat = br["lat"] + jitter_deg * 0.5
            lon = norm_lon(br["lon"] - jitter_deg)
            props_extra.update({"q_au": f.get("q_au"), "period_yr": f.get("period_yr"), "placement": "BR jitter"})

        feats.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [round(lon, 5), round(lat, 5)]},
                "properties": {
                    "id": f["id"],
                    "name": f["name"],
                    "kind": f.get("kind", "floater-comet"),
                    "time_pin": time_bucket(t_days) if when_tag != "now" else "now",
                    "t_days": round(t_days, 3),
                    "when_utc": when_utc,
                    "note": f.get("note"),
                    "golden_rule": "AU",
                    "source": f.get("source", "floater catalog"),
                    **{k: v for k, v in props_extra.items() if v is not None},
                },
            }
        )
        # ray BR → floater (GIS jitter spoke)
        feats.append(
            line_feature(
                f"ray-br-{f['id']}",
                f"BR → {f['name']}",
                "tri-floater-ray",
                (br["lat"], br["lon"]),
                (lat, lon),
                {
                    "time_pin": "now" if when_tag == "now" else time_bucket(t_days),
                    "from": "br",
                    "to": f["id"],
                    "source": "floater triangulation",
                },
            )
        )
    return feats


def triangulation_fold(
    now: datetime,
    solar: list[dict],
    lunar: list[dict],
    moons: list[dict],
) -> list[dict]:
    """Fold moon phases + eclipses into pin triangulation rays."""
    feats: list[dict] = []
    # 1) Ancient / home pin mesh
    for a_id, b_id in TRI_PIN_EDGES:
        a, b = PINS[a_id], PINS[b_id]
        feats.append(
            line_feature(
                f"tri-pin-{a_id}-{b_id}",
                f"{a['name']} ↔ {b['name']}",
                "tri-pin-edge",
                (a["lat"], a["lon"]),
                (b["lat"], b["lon"]),
                {
                    "time_pin": "was",
                    "from": a_id,
                    "to": b_id,
                    "fold": "pin-mesh",
                    "source": "earth pin triangulation",
                },
            )
        )

    # 2) Per-pin → K nearest solar + lunar eclipses
    for pid, p in PINS.items():
        for label, pool in (("solar", solar), ("lunar", lunar)):
            scored = []
            for ecl in pool:
                coords = ecl["geometry"]["coordinates"]
                lon, lat = coords[0], coords[1]
                d = haversine_km(p["lat"], p["lon"], lat, lon)
                scored.append((d, ecl, lat, lon))
            scored.sort(key=lambda x: x[0])
            for rank, (d, ecl, lat, lon) in enumerate(scored[:TRI_K_ECLIPSE], start=1):
                ep = ecl["properties"]
                feats.append(
                    line_feature(
                        f"tri-{label}-{pid}-{ep['id']}",
                        f"{p['name']} → {ep['name']}",
                        f"tri-eclipse-{label}",
                        (p["lat"], p["lon"]),
                        (lat, lon),
                        {
                            "time_pin": ep.get("time_pin"),
                            "t_days": ep.get("t_days"),
                            "from": pid,
                            "to": ep["id"],
                            "knn_rank": rank,
                            "eclipse_type": ep.get("eclipse_type"),
                            "fold": "eclipse",
                            "source": "eclipse triangulation fold",
                        },
                    )
                )

    # 3) Moon NOW at each pin → BR (phase fold) + moon anchors → BR
    br = PINS["br"]
    for m in moons:
        mp = m["properties"]
        kind = mp["kind"]
        coords = m["geometry"]["coordinates"]
        lon, lat = coords[0], coords[1]
        if kind == "moon-phase" and mp.get("pin_id") and mp["pin_id"] != "br":
            feats.append(
                line_feature(
                    f"tri-moon-{mp['pin_id']}-br",
                    f"☾ {mp.get('phase_emoji', '')} {PINS[mp['pin_id']]['name']} → BR",
                    "tri-moon-phase",
                    (lat, lon),
                    (br["lat"], br["lon"]),
                    {
                        "time_pin": "now",
                        "t_days": 0.0,
                        "phase": mp.get("phase"),
                        "fold": "moon-phase",
                        "from": mp["pin_id"],
                        "to": "br",
                        "source": "moon phase triangulation fold",
                    },
                )
            )
        elif kind == "moon-phase-anchor":
            feats.append(
                line_feature(
                    f"tri-{mp['id']}-ring",
                    f"{mp['name']} · phase ring",
                    "tri-moon-anchor",
                    (br["lat"], br["lon"]),
                    (br["lat"] + 0.15, norm_lon(br["lon"] + (mp.get('t_days') or 0) * 0.002)),
                    {
                        "time_pin": mp.get("time_pin"),
                        "t_days": mp.get("t_days"),
                        "phase": mp.get("phase"),
                        "fold": "moon-anchor",
                        "source": "moon phase triangulation fold",
                    },
                )
            )
    return feats


def main() -> None:
    now = datetime.now(timezone.utc)
    CACHE.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    solar_path = fetch(SOLAR_URL, CACHE / "solar_besselian.csv")
    lunar_path = fetch(LUNAR_URL, CACHE / "lunar_5mkle.txt")

    print("ingest solar…")
    solar = ingest_solar(solar_path, now)
    print(f"  solar features {len(solar)}")
    print("ingest lunar…")
    lunar = ingest_lunar(lunar_path, now)
    print(f"  lunar features {len(lunar)}")
    moons = moon_phase_features(now)
    outs = celestial_out_features(now)
    print("floaters (Halley + transients)…")
    floaters = floater_features(now)
    print(f"  floater features {len(floaters)}")
    print("triangulation fold (pins × moon × eclipses)…")
    tris = triangulation_fold(now, solar, lunar, moons)
    print(f"  tri features {len(tris)}")

    features = outs + moons + floaters + tris + solar + lunar
    counts = {
        "earth_pin": sum(1 for f in features if f["properties"]["kind"] == "earth-pin"),
        "moon_phase": sum(1 for f in features if f["properties"]["kind"].startswith("moon")),
        "eclipse_solar": sum(1 for f in features if f["properties"]["kind"] == "eclipse-solar"),
        "eclipse_lunar": sum(1 for f in features if f["properties"]["kind"] == "eclipse-lunar"),
        "celestial_out": sum(1 for f in features if f["properties"]["kind"] == "celestial-out"),
        "floater": sum(1 for f in features if "floater" in f["properties"]["kind"] or f["properties"].get("floater")),
        "tri_edge": sum(1 for f in features if str(f["properties"]["kind"]).startswith("tri-")),
        "was": sum(1 for f in features if f["properties"].get("time_pin") == "was"),
        "is": sum(1 for f in features if f["properties"].get("time_pin") == "is"),
        "now": sum(1 for f in features if f["properties"].get("time_pin") == "now"),
    }

    fc = {
        "type": "FeatureCollection",
        "name": "earth-was-is-now",
        "properties": {
            "kind": "earth-was-is-now",
            "golden_rule": "AU",
            "time_null": 0,
            "dims": "3D spatial AU + 4th = t_days from NOW",
            "epoch_now": now.isoformat().replace("+00:00", "Z"),
            "principle": (
                "Earth WAS·IS·NOW — pin mesh × moon phases × solar/lunar eclipses; "
                "Halley+comet floaters jitter GIS; OUT ♐♍♒ in AU"
            ),
            "pins": {k: {"name": v["name"], "lat": v["lat"], "lon": v["lon"]} for k, v in PINS.items()},
            "celestial_out_au": {
                k: {"ly": v["ly"], "au": round(v["ly"] * LY_AU, 1)} for k, v in CELESTIAL_OUT.items()
            },
            "osint": {
                "solar": SOLAR_URL,
                "lunar": LUNAR_URL,
                "floaters": "Halley MPC/JPL + Hale–Bopp · NEOWISE · Encke",
                "acknowledgment": "NASA GSFC · Espenak & Meeus · MPC/JPL comet elements",
            },
            "counts": counts,
            "feature_count": len(features),
            "updated": now.isoformat().replace("+00:00", "Z"),
        },
        "features": features,
    }

    out = OUT_DIR / "earth-was-is-now.geojson"
    out.write_text(json.dumps(fc, separators=(",", ":")))
    print(f"wrote {out} ({out.stat().st_size} bytes) features={len(features)} {counts}")

    HUD.mkdir(parents=True, exist_ok=True)
    hud_out = HUD / "earth-was-is-now.geojson"
    hud_out.write_text(out.read_text())
    print(f"published {hud_out}")

    plate = {
        "cycle": "earth-was-is-now",
        "at": fc["properties"]["epoch_now"],
        "golden_rule": "AU",
        "moon_now": moon_phase(now),
        "celestial_out_au": fc["properties"]["celestial_out_au"],
        "halley_now_au": {"delta": 34.441, "r": 34.999, "perihelion_next": "2061-07-28"},
        "counts": counts,
        "data": "/data/reality/earth-was-is-now.geojson",
    }
    for dest in (
        OUT_DIR / "earth-was-is-now-plate.json",
        HUD / "earth-was-is-now-plate.json",
        ECO / "infra" / "hud" / "site" / "public" / "data" / "earth-was-is-now-plate.json",
    ):
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(json.dumps(plate, indent=2) + "\n")
        print(f"plate {dest}")


if __name__ == "__main__":
    main()

