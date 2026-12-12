import { config } from '../config.js';
import { median } from '../engine/text.js';

/** Private sales of an artist (ticketing analytics), only for the people who own the artist. */
export interface PrivateSales {
  kpis: { revenue: number; tickets: number; buyers: number; events: number; perEvent: number; avgPrice: number } | null;
  topCities: { city: string; tickets: number; buyers: number }[];
  sellThroughPct: number | null;
}

export interface ArtistLive {
  available: boolean;
  social: { platform: string; value: number }[];
  socialUpdatedAt: string | null;
  /** share of the final tickets already sold N days before the show (median over measured shows) */
  curve: { days: number; share: number; perDay: number | null }[];
  curveShows: number;
  priceWeeks: { week: string; price: number }[];
  privateSales: PrivateSales | null;
}

interface Raw {
  social?: { platform: string; value: number }[];
  social_updated_at?: string | null;
  sold_by_day?: { event_id: number; d: string; sold: number }[];
  price_weeks?: { week: string; price: number }[];
  tixello?: PrivateSales | null;
}

const memo = new Map<string, { at: number; value: Raw | null }>();
export const artistLiveEnabled = () => Boolean(config.artistLiveUrl && config.marketApiKey);

async function fetchRaw(artistId: number, eventIds: number[]): Promise<Raw | null> {
  if (!artistLiveEnabled()) return null;
  const ids = [...new Set(eventIds)].sort((a, b) => a - b).slice(0, 300);
  const key = artistId + ':' + ids.join(',');
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < 15 * 60_000) return hit.value;
  let value: Raw | null = null;
  try {
    const url = new URL(config.artistLiveUrl.replace('{id}', String(artistId)));
    if (ids.length) url.searchParams.set('events', ids.join(','));
    const res = await fetch(url, { headers: { Accept: 'application/json', 'X-Api-Key': config.marketApiKey }, signal: AbortSignal.timeout(8000) });
    if (res.ok) value = (await res.json()) as Raw;
    else if (res.status !== 404) console.warn(`artist live: HTTP ${res.status}`);
  } catch (e) {
    console.warn('artist live: ' + (e instanceof Error ? e.name : 'error'));
  }
  if (memo.size > 500) memo.clear();
  memo.set(key, { at: Date.now(), value });
  return value;
}

const POINTS = [60, 30, 14, 7, 3, 1];

/** From daily sold deltas of past shows: how much of the final count was sold N days before. */
export function salesCurve(rows: { event_id: number; d: string; sold: number }[], dayOf: Map<number, string>): { curve: ArtistLive['curve']; shows: number } {
  const by = new Map<number, Map<string, number>>();
  for (const r of rows) {
    if (!dayOf.has(r.event_id) || !(r.sold > 0)) continue;
    const m = by.get(r.event_id) ?? new Map<string, number>();
    m.set(r.d, (m.get(r.d) ?? 0) + r.sold);
    by.set(r.event_id, m);
  }
  const shares: number[][] = POINTS.map(() => []);
  const speeds: number[][] = POINTS.map(() => []);
  let shows = 0;
  for (const [id, days] of by) {
    const show = Date.parse(dayOf.get(id)! + 'T00:00:00Z');
    const total = [...days.values()].reduce((a, b) => a + b, 0);
    if (total < 20) continue;
    shows++;
    POINTS.forEach((n, i) => {
      const cut = show - n * 86_400_000;
      let before = 0;
      let week = 0;
      for (const [d, s] of days) {
        const t = Date.parse(d + 'T00:00:00Z');
        if (t <= cut) before += s;
        if (t <= cut && t > cut - 7 * 86_400_000) week += s;
      }
      shares[i].push(before / total);
      speeds[i].push(week / 7);
    });
  }
  if (shows < 2) return { curve: [], shows };
  return {
    curve: POINTS.map((days, i) => ({ days, share: Math.round(median(shares[i])! * 100) / 100, perDay: Math.round(median(speeds[i])! * 10) / 10 })),
    shows,
  };
}

/** Live details for an artist page; `owns` decides whether private sales are included. */
export async function artistLive(artistId: number, shows: { id: number; day: string; past: boolean }[], owns: boolean): Promise<ArtistLive> {
  const raw = await fetchRaw(artistId, shows.map((s) => s.id));
  if (!raw) return { available: false, social: [], socialUpdatedAt: null, curve: [], curveShows: 0, priceWeeks: [], privateSales: null };
  const { curve, shows: n } = salesCurve(raw.sold_by_day ?? [], new Map(shows.filter((s) => s.past).map((s) => [s.id, s.day])));
  return {
    available: true,
    social: (raw.social ?? []).filter((s) => s && typeof s.value === 'number'),
    socialUpdatedAt: raw.social_updated_at ?? null,
    curve,
    curveShows: n,
    priceWeeks: raw.price_weeks ?? [],
    privateSales: owns ? raw.tixello ?? null : null,
  };
}
