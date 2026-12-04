// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * RGB Pi-eye triad — INSIDE House 1 (4422), not yard-adjacent.
 * Cardinal seats: R=SOUTH (Polaris) · G=EAST (eastGate) · B=WEST (biomeGate)
 * → missing cardinal NORTH is found from the RGB compass.
 */
export type EyeRole = 'left' | 'center' | 'right';
export type Cardinal = 'N' | 'E' | 'S' | 'W';

export type GateEyeSpot = {
  lat: number;
  lng: number;
  zoom: number;
  label: string;
  gate: string;
  ip: string;
  organ: string;
  rgb: 'R' | 'G' | 'B';
  color: string;
  /** This eye's owned direction — used to FIND north on the map. */
  cardinal: Cardinal;
  /**
   * CSS/map clockwise rotation (deg) so this eye's cardinal faces TOP of pane.
   * S→180 · E→-90 · W→90. MAP NORTH is still geographic; HUD rose tracks it.
   */
  viewRotationDeg: number;
};

/** House 1 control — BR lock mid RED+GREEN (gis-br-lock). Interior triad orbits this. */
export const HOUSE1_BR = {
  lat: 42.68860425,
  lng: -84.5432722,
  name: '4422 Southgate · BR interior',
} as const;

/** ~1.2 m in degrees at this latitude */
const M_LAT = 1 / 111_320;
const M_LON = 1 / (111_320 * Math.cos((HOUSE1_BR.lat * Math.PI) / 180));
const D = 1.2; // meters — mild interior offset

/** LAN2 / House 2 — CROSS target from House 1 RGB. */
export const LAN2_CROSS_TARGET = {
  id: 'lan2-h2',
  name: '641 Samantha · LAN2 · HINDBRAIN',
  lat: 42.688559690886436,
  lng: -84.54339419225548,
} as const;

/**
 * INSIDE the house around BR:
 * - R Polaris sits SOUTH of BR (under Polaris → south)
 * - G eastGate sits EAST of BR
 * - B biomeGate sits WEST of BR
 */
export const GATE_EYE_SPOTS: Record<EyeRole, GateEyeSpot> = {
  left: {
    gate: 'northGate/POLARIS',
    ip: '192.168.4.147',
    organ: 'HEART',
    rgb: 'R',
    color: '#e74c3c',
    cardinal: 'S',
    viewRotationDeg: 180, // South faces up — Polaris looks south
    lat: HOUSE1_BR.lat - D * M_LAT, // south
    lng: HOUSE1_BR.lng,
    zoom: 21,
    label: 'LEFT · R · POLARIS · S',
  },
  center: {
    gate: 'eastGate',
    ip: '192.168.4.248',
    organ: 'BRAIN',
    rgb: 'G',
    color: '#2ecc71',
    cardinal: 'E',
    viewRotationDeg: -90, // East faces up
    lat: HOUSE1_BR.lat,
    lng: HOUSE1_BR.lng + D * M_LON, // east
    zoom: 21,
    label: 'CENTER · G · eastGate · E',
  },
  right: {
    gate: 'biomeGate',
    ip: '192.168.4.114',
    organ: 'HEART',
    rgb: 'B',
    color: '#3498db',
    cardinal: 'W',
    viewRotationDeg: 90, // West faces up
    lat: HOUSE1_BR.lat,
    lng: HOUSE1_BR.lng - D * M_LON, // west
    zoom: 21,
    label: 'RIGHT · B · biomeGate · W',
  },
};

/** True map bearing (deg clockwise from north) for a cardinal. */
export function cardinalBearingDeg(cardinal: Cardinal): number {
  switch (cardinal) {
    case 'N':
      return 0;
    case 'E':
      return 90;
    case 'S':
      return 180;
    case 'W':
      return 270;
  }
}

/** Meters along a cardinal from a seat — short directionality arrow. */
export function cardinalEndpoint(
  lat: number,
  lng: number,
  cardinal: Cardinal,
  meters = 4,
): [number, number] {
  const dLat = meters * M_LAT;
  const dLon = meters * M_LON;
  switch (cardinal) {
    case 'N':
      return [lat + dLat, lng];
    case 'S':
      return [lat - dLat, lng];
    case 'E':
      return [lat, lng + dLon];
    case 'W':
      return [lat, lng - dLon];
  }
}

/** North tip above BR — derived: opposite Polaris south. */
export function findNorthMarker(): { lat: number; lng: number } {
  return {
    lat: HOUSE1_BR.lat + D * M_LAT * 2,
    lng: HOUSE1_BR.lng,
  };
}

/** Opposite cardinal (BACK vector). */
export function backCardinal(cardinal: Cardinal): Cardinal {
  switch (cardinal) {
    case 'N':
      return 'S';
    case 'S':
      return 'N';
    case 'E':
      return 'W';
    case 'W':
      return 'E';
  }
}

export type SharedCompassRay = {
  role: EyeRole;
  rgb: 'R' | 'G' | 'B';
  color: string;
  face: Cardinal;
  back: Cardinal;
  faceBearingDeg: number;
  backBearingDeg: number;
  /** Pane rotation that puts FACE up; overlay + undo → MAP north. */
  viewRotationDeg: number;
  gate: string;
};

/**
 * Overlay all 3 Pi-eyes as-is → BACK vectors form peace/birdfoot:
 *   R/Polaris face S → BACK N  (stem ↑ when north-aligned)
 *   G/eastGate face E → BACK W (left arm)
 *   B/biomeGate face W → BACK E (right arm)
 * Rotate until stem = MAP NORTH → that figure IS the shared compass.
 */
export function sharedCompassRays(): SharedCompassRay[] {
  return (Object.keys(GATE_EYE_SPOTS) as EyeRole[]).map((role) => {
    const eye = GATE_EYE_SPOTS[role];
    const back = backCardinal(eye.cardinal);
    return {
      role,
      rgb: eye.rgb,
      color: eye.color,
      face: eye.cardinal,
      back,
      faceBearingDeg: cardinalBearingDeg(eye.cardinal),
      backBearingDeg: cardinalBearingDeg(back),
      viewRotationDeg: eye.viewRotationDeg,
      gate: eye.gate,
    };
  });
}

/** Angle between two bearings (smallest arc, deg). */
export function bearingDeltaDeg(a: number, b: number): number {
  let d = Math.abs(a - b) % 360;
  if (d > 180) d = 360 - d;
  return d;
}

export type SharedCompassAnalysis = {
  shape: 'peace-birdfoot';
  law: string;
  rays: SharedCompassRay[];
  /** Face angles between R↔G, G↔B, B↔R */
  faceAnglesDeg: { rg: number; gb: number; br: number };
  /** Back angles (same orthogonal set) */
  backAnglesDeg: { rg: number; gb: number; br: number };
  /** Rotate composite so R-back (N stem) is MAP north — already 0° when true. */
  rotateToNorthDeg: number;
  northStem: { rgb: 'R'; back: 'N'; bearingDeg: number };
};

export function analyzeSharedCompass(): SharedCompassAnalysis {
  const rays = sharedCompassRays();
  const r = rays.find((x) => x.rgb === 'R')!;
  const g = rays.find((x) => x.rgb === 'G')!;
  const b = rays.find((x) => x.rgb === 'B')!;
  return {
    shape: 'peace-birdfoot',
    law:
      'Overlay 3 eyes as-is · BACK vectors = peace/birdfoot · rotate until R-back stem = MAP NORTH · that is the shared compass',
    rays,
    faceAnglesDeg: {
      rg: bearingDeltaDeg(r.faceBearingDeg, g.faceBearingDeg),
      gb: bearingDeltaDeg(g.faceBearingDeg, b.faceBearingDeg),
      br: bearingDeltaDeg(b.faceBearingDeg, r.faceBearingDeg),
    },
    backAnglesDeg: {
      rg: bearingDeltaDeg(r.backBearingDeg, g.backBearingDeg),
      gb: bearingDeltaDeg(g.backBearingDeg, b.backBearingDeg),
      br: bearingDeltaDeg(b.backBearingDeg, r.backBearingDeg),
    },
    // R back is already N (0°) — no extra rotate needed when bearings are true map
    rotateToNorthDeg: (360 - (r.backBearingDeg % 360)) % 360,
    northStem: { rgb: 'R', back: 'N', bearingDeg: r.backBearingDeg },
  };
}
