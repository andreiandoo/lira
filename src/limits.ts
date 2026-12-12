/** Sliding one-hour window per key (IP). Keeps a public site from spending the Claude budget. */
const hits = new Map<string, number[]>();

export function allow(key: string, perHour: number, now = Date.now()): boolean {
  const since = now - 3_600_000;
  const arr = (hits.get(key) ?? []).filter((t) => t > since);
  if (arr.length >= perHour) {
    hits.set(key, arr);
    return false;
  }
  arr.push(now);
  hits.set(key, arr);
  if (hits.size > 10_000) for (const [k, v] of hits) if (!v.some((t) => t > since)) hits.delete(k);
  return true;
}
