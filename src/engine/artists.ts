import type { Market, Show } from '../data/market.js';
import { getPerformer, summarize, type Performer, type PerformerSummary } from './performers.js';
import { cheapest } from './opportunities.js';
import { addDays, median, round } from './text.js';

/** One show on an artist page. */
export interface ArtistEvent {
  id: number;
  day: string;
  city: string;
  venue: string | null;
  capacity: number | null;
  title: string;
  url: string;
  platforms: number;
  priceFrom: number | null;
  fill: number | null;
  fillMethod: string | null;
  forecast: { fill: number; lo: number | null; hi: number | null } | null;
  perDay: number | null;
  soldOut: boolean;
}

/** An artist (or troupe) in numbers; every median comes with the size of its sample. */
export interface ArtistProfile extends PerformerSummary {
  genre: string;
  past6m: number;
  upcoming90: number;
  topCities: { city: string; n: number }[];
  nextShow: ArtistEvent | null;
  lastShow: ArtistEvent | null;
  capacitySample: number;
  medianPrice: number | null;
  priceSample: number;
  medianFill: number | null;
  fillSample: number;
  medianPerDay: number | null;
  speedSample: number;
  soldOut: number;
  market: { medianPrice: number | null; medianFill: number | null; events: number };
  upcomingList: ArtistEvent[];
  pastList: ArtistEvent[];
}

const r2 = (x: number | null) => (x === null ? null : Math.round(x * 100) / 100);

function event(s: Show): ArtistEvent {
  return {
    id: s.id,
    day: s.day,
    city: s.city,
    venue: s.venue?.name ?? null,
    capacity: s.capacity,
    title: s.title,
    url: s.url,
    platforms: s.platforms,
    priceFrom: cheapest(s),
    fill: r2(s.fill),
    fillMethod: s.fillMethod,
    forecast: s.forecast,
    perDay: s.perDay === null ? null : Math.round(s.perDay * 10) / 10,
    soldOut: s.soldOut,
  };
}

const cache = new WeakMap<Market, Map<string, ArtistProfile | null>>();

export function artistProfile(m: Market, key: string): ArtistProfile | null {
  const byM = cache.get(m) ?? new Map<string, ArtistProfile | null>();
  cache.set(m, byM);
  if (byM.has(key)) return byM.get(key)!;
  const p = getPerformer(m, key);
  const out = p ? build(m, p) : null;
  byM.set(key, out);
  return out;
}

function build(m: Market, p: Performer): ArtistProfile {
  const today = m.today;
  const from = addDays(today, -183);
  const own = [...p.shows].sort((a, b) => a.day.localeCompare(b.day) || a.time.localeCompare(b.time));
  const past = own.filter((s) => s.day >= from && s.day < today);
  const up = own.filter((s) => s.day >= today);
  const caps = own.map((s) => s.capacity).filter((c): c is number => c !== null);
  const prices = own.map((s) => median(s.prices.standard ?? [])).filter((x): x is number => x !== null);
  const fills = own.filter((s) => s.day < today && s.fill !== null).map((s) => s.fill!);
  const speeds = own.map((s) => s.perDay).filter((x): x is number => x !== null);
  const cityN = new Map<string, number>();
  for (const s of own) cityN.set(s.city, (cityN.get(s.city) ?? 0) + 1);
  const last = own.filter((s) => s.day < today).at(-1);

  // Context: the same kind of show (genre for concerts) over the same six months.
  const peers = m.shows.filter((s) => s.day >= from && (p.bucket ? s.music && s.bucket === p.bucket : s.kind === p.kind));
  const peerPrices = peers.map((s) => median(s.prices.standard ?? [])).filter((x): x is number => x !== null);
  const peerFills = peers.filter((s) => s.day < today && s.fill !== null).map((s) => s.fill!);

  const sum = summarize(m, p);
  return {
    ...sum,
    genre: sum.bucketLabel ?? sum.kindLabel,
    past6m: past.length,
    upcoming90: up.filter((s) => s.day <= addDays(today, 90)).length,
    topCities: [...cityN.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([city, n]) => ({ city, n })),
    nextShow: up[0] ? event(up[0]) : null,
    lastShow: last ? event(last) : null,
    capacitySample: caps.length,
    medianPrice: round(median(prices), 5),
    priceSample: prices.length,
    medianFill: r2(median(fills)),
    fillSample: fills.length,
    medianPerDay: round(median(speeds), 0.1),
    speedSample: speeds.length,
    soldOut: own.filter((s) => s.soldOut).length,
    market: { medianPrice: round(median(peerPrices), 5), medianFill: r2(median(peerFills)), events: peers.length },
    upcomingList: up.slice(0, 60).map(event),
    pastList: past.slice(-60).reverse().map(event),
  };
}
