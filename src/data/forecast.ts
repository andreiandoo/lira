import { config } from '../config.js';

export interface ForecastShow {
  day: string;
  city: string | null;
  venue_id: number | null;
  artist_ids: number[];
  bucket: string | null;
  capacity: number | null;
}

export interface UsualPrice {
  median: number;
  p25: number;
  p75: number;
  n: number;
  source: 'artist' | 'sala' | 'vecini' | 'gen';
  comparables?: { id: number; title: string | null; day: string; city: string | null; venue: string | null; price: number; url: string | null }[];
}

export interface Forecast {
  fill: number;
  typicalError: number;
  lo: number;
  hi: number;
  /** what pushed the estimate up or down, in fill points (already ×100) */
  factors: Record<string, number>;
  comparables: { id: number; title: string | null; day: string; city: string | null; venue: string | null; capacity: number | null; fill: number; url: string | null }[];
  prices: Partial<Record<'standard' | 'early' | 'vip', UsualPrice>>;
}

/** Factor names from the estimate, in plain Romanian. */
export const FACTOR_LABEL: Record<string, string> = {
  city_genre: 'genul în orașul ăsta',
  city: 'orașul',
  genre: 'genul',
  venue: 'sala',
  venue_known: 'sala e cunoscută',
  artist: 'artistul',
  artist_known: 'artistul e cunoscut',
  log_capacity: 'mărimea sălii',
  capacity_known: 'capacitatea e cunoscută',
  log_price: 'prețul biletului',
  price_known: 'prețul e cunoscut',
  log_followers: 'urmăritorii artistului',
  followers_known: 'urmăritorii sunt cunoscuți',
  weekend: 'weekend',
  seat_map: 'sală cu locuri numerotate',
  artist_recent: 'cum s-a vândut ultimul concert al artistului față de estimare',
};

const memo = new Map<string, { at: number; value: (Forecast | null)[] }>();

export const forecastEnabled = () => Boolean(config.forecastUrl && config.marketApiKey);

/**
 * One request for all stops. Null when the API is off, slow (8 s) or wrong: the caller
 * then uses its own fallback formula. Never throws, never logs the key.
 */
export async function forecastShows(shows: ForecastShow[]): Promise<(Forecast | null)[] | null> {
  if (!forecastEnabled() || !shows.length) return null;
  const key = JSON.stringify(shows);
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < 15 * 60_000) return hit.value;
  try {
    const res = await fetch(config.forecastUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Api-Key': config.marketApiKey },
      body: JSON.stringify({ shows: shows.slice(0, 60) }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.warn(`forecast: HTTP ${res.status}`);
      return null;
    }
    const body = (await res.json()) as { shows?: Record<string, unknown>[] };
    if (!Array.isArray(body.shows) || body.shows.length !== Math.min(shows.length, 60)) return null;
    const value = body.shows.map((r): Forecast | null => {
      const fill = Number(r.fill);
      if (!Number.isFinite(fill)) return null;
      return {
        fill,
        typicalError: Number(r.typical_error) || 25,
        lo: Number(r.lo) || 0,
        hi: Number(r.hi) || 1,
        factors: (r.factors as Record<string, number>) ?? {},
        comparables: Array.isArray(r.comparables) ? (r.comparables as Forecast['comparables']) : [],
        prices: (r.prices && !Array.isArray(r.prices) ? r.prices : {}) as Forecast['prices'],
      };
    });
    if (memo.size > 500) memo.clear();
    memo.set(key, { at: Date.now(), value });
    return value;
  } catch (e) {
    console.warn('forecast: ' + (e instanceof Error ? e.name : 'error'));
    return null;
  }
}
