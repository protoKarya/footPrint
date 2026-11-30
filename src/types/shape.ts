// SPDX-License-Identifier: AGPL-3.0-or-later
export const SHAPE_STATUSES = ['planned', 'in-progress', 'complete'] as const;
export type ShapeStatus = (typeof SHAPE_STATUSES)[number];

const SHAPE_STATUS_SET: ReadonlySet<string> = new Set(SHAPE_STATUSES);

export interface SerializedShapeProps extends Record<string, unknown> {
  readonly label?: string;
  readonly notes?: string;
  readonly status?: ShapeStatus;
  readonly color?: string;
  readonly createdAt?: string;
  readonly layerId?: string;
  readonly _entityId?: string;
  readonly _radius?: number;
  readonly _shapeType?: 'circle';
}

function optStr(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined;
}

/** GIS / engineering keys we fold into CAD meta for real-world specs. */
const GIS_SPEC_KEYS = [
  'address',
  'role',
  'osm_way',
  'area_sf',
  'acres',
  'length_ft',
  'setback_ft',
  'year_built',
  'floors',
  'power_mw',
  'type',
] as const;

function packGisSpecs(r: Record<string, unknown>): string | undefined {
  const lines: string[] = [];
  for (const k of GIS_SPEC_KEYS) {
    const v = r[k];
    if (v === undefined || v === null || v === '') continue;
    lines.push(`${k}: ${String(v)}`);
  }
  return lines.length > 0 ? lines.join('\n') : undefined;
}

/**
 * Parse untrusted JSON properties into a validated SerializedShapeProps.
 * GIS `name` → CAD `label`. Engineering fields packed into notes.
 */
export function parseSerializedShapeProps(raw: unknown): SerializedShapeProps {
  if (!raw || typeof raw !== 'object') return {};
  const r = raw as Record<string, unknown>;
  const status = optStr(r['status']);
  const out: Record<string, unknown> = {};
  const label = optStr(r['label']) ?? optStr(r['name']);
  if (label !== undefined) out['label'] = label;
  const notesExisting = optStr(r['notes']);
  const specs = packGisSpecs(r);
  const notes =
    notesExisting && specs ? `${notesExisting}\n${specs}` : (notesExisting ?? specs);
  if (notes !== undefined) out['notes'] = notes;
  if (status && SHAPE_STATUS_SET.has(status)) out['status'] = status;
  const color = optStr(r['color']);
  if (color !== undefined) out['color'] = color;
  const createdAt = optStr(r['createdAt']);
  if (createdAt !== undefined) out['createdAt'] = createdAt;
  const lid = optStr(r['layerId']);
  if (lid !== undefined) out['layerId'] = lid;
  const eid = optStr(r['_entityId']);
  if (eid !== undefined) out['_entityId'] = eid;
  if (r['_shapeType'] === 'circle') {
    out['_shapeType'] = 'circle';
    if (typeof r['_radius'] === 'number') out['_radius'] = r['_radius'];
  }
  // Preserve numeric engineering fields for round-trip / panel
  for (const k of ['area_sf', 'acres', 'length_ft', 'setback_ft'] as const) {
    if (typeof r[k] === 'number') out[k] = r[k];
  }
  return out;
}
