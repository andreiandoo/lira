import type { Market, Show } from '../data/market.js';
import { addDays, daysBetween, median, norm } from './text.js';

/** One concert in an Oportunități list. */
export interface OppEvent {
  id: number;
  title: string;
  city: string;
  day: string;
  venue: string | null;
  url: string;
  platforms: number;
  genre: string | null;
  fill: number | null;
  perDay: number | null;
  capacity: number | null;
  price: number | null;
}
export interface HotEvent extends OppEvent { etaDays: number | null }
export interface RiskEvent extends OppEvent { daysTo: number }
export interface PricedEvent extends OppEvent { index: number; cohortMedian: number; cohort: number }
export interface Gap {
  city: string;
  cityKey: string;
  genre: string;
  bucket: string;
  fill: number;
  past: number;
  ahead: number;
  score: number;
  strong: boolean;
  evidence: number[];
}
export interface Opportunities {
  hot: HotEvent[];
  atRisk: RiskEvent[];
  underpriced: PricedEvent[];
  overpriced: PricedEvent[];
  gaps: Gap[];
  filters: { genres: { key: string; label: string }[]; cities: { key: string; name: string }[] };
  dataAsOf: string;
}

const TEST = /\b(test|demo|proba)\b/i;
const NYE = /revelion|new year|nye\b|-12-31/i;
export const MIN_PRICE = 20;
export const MAX_PRICE = 500;

/** Lowest standard ticket (RON, buyer price), else the lowest ticket of any kind; placeholders under 20 lei ignored. */
export function cheapest(s: Show): number | null {
  const pick = (xs: number[] | undefined) => (xs ?? []).filter((p) => p >= MIN_PRICE);
  let ps = pick(s.prices.standard);
  if (!ps.length) ps = Object.values(s.prices).flatMap(pick);
  return ps.length ? Math.round(Math.min(...ps)) : null;
}

const r2 = (x: number | null) => (x === null ? null : Math.round(x * 100) / 100);

export function oppEvent(m: Market, s: Show): OppEvent {
  return {
    id: s.id,
    title: s.title,
    city: s.city,
    day: s.day,
    venue: s.venue?.name ?? null,
    url: s.url,
    platforms: s.platforms,
    genre: s.bucket ? m.buckets[s.bucket] ?? s.bucket : null,
    fill: r2(s.fill),
    perDay: s.perDay === null ? null : Math.round(s.perDay * 10) / 10,
    capacity: s.capacity,
    price: cheapest(s),
  };
}

const cache = new WeakMap<Market, Map<string, Opportunities>>();

/** What is happening on the concert market now, in four questions. */
export function findOpportunities(m: Market, f: { genre?: string | null; city?: string | null } = {}): Opportunities {
  const genre = f.genre && m.buckets[f.genre] ? f.genre : null;
  const city = f.city ? norm(f.city) : null;
  const ck = `${genre ?? ''}|${city ?? ''}`;
  const byM = cache.get(m) ?? new Map<string, Opportunities>();
  cache.set(m, byM);
  const hit = byM.get(ck);
  if (hit) return hit;

  const today = m.today;
  const from = addDays(today, -183);
  const music = m.shows.filter((s) => s.music && s.kind === 'concert' && !s.multiDay && !TEST.test(s.title));
  const inScope = (s: Show) => (!genre || s.bucket === genre) && (!city || s.cityKey === city);
  const until = addDays(today, 120);
  const upcoming = music.filter((s) => s.day >= today && s.day <= until);
  const scoped = upcoming.filter(inScope);

  const hot = scoped
    .filter((s) => s.perDay !== null && s.perDay >= 1 && s.salesDays >= 3 && !s.soldOut)
    .sort((a, b) => b.perDay! - a.perDay!)
    .slice(0, 12)
    .map((s) => ({
      ...oppEvent(m, s),
      etaDays: s.capacity && s.fill !== null && s.perDay! > 0.05 ? Math.ceil((s.capacity * (1 - s.fill)) / s.perDay!) : null,
    }));

  const soon = addDays(today, 21);
  const atRisk = scoped
    .filter((s) => s.fill !== null && s.fill > 0.05 && s.fill < 0.45 && s.perDay !== null && s.day <= soon)
    .sort((a, b) => a.fill! - b.fill! || a.day.localeCompare(b.day))
    .slice(0, 12)
    .map((s) => ({ ...oppEvent(m, s), daysTo: daysBetween(today, s.day) }));

  // Price against the market: the same genre in the same city over the last six months.
  const cohorts = new Map<string, number[]>();
  for (const s of music) {
    if (!s.bucket || s.day < from) continue;
    const p = cheapest(s);
    if (p === null || p > MAX_PRICE) continue;
    const k = s.bucket + '|' + s.cityKey;
    const arr = cohorts.get(k) ?? [];
    arr.push(p);
    cohorts.set(k, arr);
  }
  const priced: PricedEvent[] = [];
  for (const s of scoped) {
    const p = cheapest(s);
    if (!s.bucket || p === null || p > MAX_PRICE || NYE.test(s.title) || NYE.test(s.day)) continue;
    const c = cohorts.get(s.bucket + '|' + s.cityKey) ?? [];
    if (c.length < 5) continue;
    const med = median(c)!;
    priced.push({ ...oppEvent(m, s), index: Math.round((100 * p) / med), cohortMedian: Math.round(med), cohort: c.length });
  }
  const underpriced = priced.filter((e) => e.index < 75).sort((a, b) => a.index - b.index).slice(0, 12);
  const overpriced = priced.filter((e) => e.index > 135).sort((a, b) => b.index - a.index).slice(0, 12);

  // Gaps: genres that fill up in a city, with little announced there in the next 60 days.
  const ahead60 = addDays(today, 60);
  const groups = new Map<string, { past: Show[]; ahead: number; city: string; cityKey: string; bucket: string }>();
  for (const s of music) {
    if (!s.bucket || !inScope(s)) continue;
    const k = s.bucket + '|' + s.cityKey;
    const g = groups.get(k) ?? { past: [], ahead: 0, city: s.city, cityKey: s.cityKey, bucket: s.bucket };
    if (s.day >= from && s.day < today && s.fill !== null) g.past.push(s);
    else if (s.day >= today && s.day <= ahead60) g.ahead++;
    groups.set(k, g);
  }
  const gaps: Gap[] = [];
  for (const g of groups.values()) {
    if (g.past.length < 5) continue;
    const fill = median(g.past.map((s) => s.fill!))!;
    if (fill < 0.5) continue;
    gaps.push({
      city: g.city,
      cityKey: g.cityKey,
      genre: m.buckets[g.bucket] ?? g.bucket,
      bucket: g.bucket,
      fill: r2(fill)!,
      past: g.past.length,
      ahead: g.ahead,
      score: Math.round(fill * 100 - g.ahead * 10),
      strong: fill >= 0.7 && g.ahead <= 1,
      evidence: g.past.slice(-20).map((s) => s.id),
    });
  }
  gaps.sort((a, b) => b.score - a.score);

  const gcount = new Map<string, number>();
  const ccount = new Map<string, { name: string; n: number }>();
  for (const s of upcoming) {
    if (s.bucket) gcount.set(s.bucket, (gcount.get(s.bucket) ?? 0) + 1);
    const c = ccount.get(s.cityKey) ?? { name: s.city, n: 0 };
    c.n++;
    ccount.set(s.cityKey, c);
  }
  const out: Opportunities = {
    hot,
    atRisk,
    underpriced,
    overpriced,
    gaps: gaps.slice(0, 15),
    filters: {
      genres: [...gcount.keys()].map((key) => ({ key, label: m.buckets[key] ?? key })).sort((a, b) => a.label.localeCompare(b.label, 'ro')),
      cities: [...ccount.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 40).map(([key, c]) => ({ key, name: c.name })),
    },
    dataAsOf: m.meta.generated_at,
  };
  byM.set(ck, out);
  return out;
}

