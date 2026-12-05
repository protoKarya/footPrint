// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Shared GeoJSON fetch — RustScript Result, no throw on missing plates.
 */
import type { Result } from '@protokarya/rustscript';
import { Ok, Err, isOk } from '@protokarya/rustscript';

export type GeoFetchError = {
  readonly url: string;
  readonly reason: string;
};

export async function fetchFeatureCollection(
  url: string,
): Promise<Result<GeoJSON.FeatureCollection, GeoFetchError>> {
  try {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) {
      return Err({ url, reason: `http ${String(r.status)}` });
    }
    const d = (await r.json()) as GeoJSON.FeatureCollection;
    if (!d || !Array.isArray(d.features)) {
      return Err({ url, reason: 'not a FeatureCollection' });
    }
    return Ok(d);
  } catch (e: unknown) {
    const reason = e instanceof Error ? e.message : 'fetch failed';
    return Err({ url, reason });
  }
}

/** First successful FeatureCollection among URLs; empty list if all miss. */
export async function loadFeaturesFromUrls(urls: readonly string[]): Promise<GeoJSON.Feature[]> {
  for (const url of urls) {
    const res = await fetchFeatureCollection(url);
    if (isOk(res) && res.value.features.length > 0) {
      return res.value.features;
    }
  }
  return [];
}

/** Concatenate features from every URL that resolves (MI CAD multi-plate). */
export async function loadFeaturesConcatUrls(
  urls: readonly string[],
): Promise<GeoJSON.Feature[]> {
  const out: GeoJSON.Feature[] = [];
  for (const url of urls) {
    const res = await fetchFeatureCollection(url);
    if (isOk(res) && res.value.features.length > 0) {
      out.push(...res.value.features);
    }
  }
  return out;
}
