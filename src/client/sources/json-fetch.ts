// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Generic JSON fetch — RustScript Result, no throw (dogfood evidence).
 */
import type { Result } from '@protokarya/rustscript';
import { Ok, Err, isOk } from '@protokarya/rustscript';

export type JsonFetchError = {
  readonly url: string;
  readonly reason: string;
};

export async function fetchJson<T>(url: string): Promise<Result<T, JsonFetchError>> {
  try {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) {
      return Err({ url, reason: `http ${String(r.status)}` });
    }
    const d = (await r.json()) as T;
    return Ok(d);
  } catch (e: unknown) {
    const reason = e instanceof Error ? e.message : 'fetch failed';
    return Err({ url, reason });
  }
}

/** First Ok among URLs; Err of last failure if all miss. */
export async function fetchJsonFirst<T>(
  urls: readonly string[],
): Promise<Result<T, JsonFetchError>> {
  let last: JsonFetchError = { url: '', reason: 'no urls' };
  for (const url of urls) {
    const res = await fetchJson<T>(url);
    if (isOk(res)) return res;
    last = res.error;
  }
  return Err(last);
}
