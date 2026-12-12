import type { Market, Show } from '../data/market.js';
import { getPerformer, KIND_PLURAL, summarize, type Performer, type PerformerSummary, type PlanKind } from './performers.js';
import { addDays, clamp, median, monthLabel, norm, quantile, round, weekday } from './text.js';
import { REGIONS, regionOfCity } from './regions.js';
import { cityGeo } from './geo.js';

export interface PlanInput {
  /** performer key from search ("a:<id>" or "o:<troupe>") */
  performer?: string;
  /** show type when there is no performer; defaults to the performer's own */
  kind?: PlanKind;
  /** genre bucket for concerts; overrides the performer's */
  genre?: string;
  /** "YYYY-MM" */
  month: string;
  cities?: string[];
  nCities?: number;
  region?: string;
}

export interface Anchor {
  kind: PlanKind;
  bucket: string | null;
  label: string;
  source: string;
}

export interface Comparables {
  shows: Show[];
  past: number;
  measured: number;
  widened: boolean;
}

export function monthEnd(month: string): string {
  const [y, mo] = month.split('-').map(Number);
  return new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10);
}

export function anchorOf(m: Market, input: PlanInput, p: Performer | null): Anchor {
  const kind: PlanKind = input.kind ?? p?.kind ?? 'concert';
  const bucket = kind === 'concert' ? (input.genre ?? p?.bucket ?? null) : null;
  const source = input.genre ? 'cerere' : p ? (p.type === 'trupă' ? 'spectacolele trupei' : 'spectacolele artistului') : input.kind ? 'cerere' : 'implicit';
  const label = kind === 'concert' ? (bucket ? `concerte ${m.buckets[bucket] ?? bucket}` : 'toate concertele') : KIND_PLURAL[kind];
  return { kind, bucket, label, source };
}

/** Same type of show (and, for concerts, the same genre); never the performer's own; single-day only. */
export function comparablesFor(m: Market, anchor: Anchor, own: Set<number>, until: string, caveats: string[]): Comparables {
  const sameKind = (s: Show) => s.kind === anchor.kind && !s.multiDay && !own.has(s.id) && s.day <= until && !!s.cityKey;
  let shows = m.shows.filter((s) => sameKind(s) && (!anchor.bucket || s.bucket === anchor.bucket));
  let widened = false;
  const past = shows.filter((s) => s.past).length;
  if (anchor.bucket && past < 15) {
    widened = true;
    shows = m.shows.filter(sameKind);
    caveats.push(`Prea puține concerte comparabile pe genul „${m.buckets[anchor.bucket] ?? anchor.bucket}” (${past} în trecut): am lărgit la toate concertele.`);
  }
  if (anchor.kind === 'concert' && !anchor.bucket) caveats.push('Genul nu e cunoscut: comparabilele sunt toate concertele.');
  return {
    shows,
    past: shows.filter((s) => s.past).length,
    measured: shows.filter((s) => s.fill !== null || s.perDay !== null).length,
    widened,
  };
}

export function performerOf(m: Market, input: PlanInput): { p: Performer | null; summary: PerformerSummary | null } {
  const p = input.performer ? getPerformer(m, input.performer) : null;
  return { p, summary: p ? summarize(m, p) : null };
}

export function comparableWindow(input: PlanInput): string {
  return addDays(monthEnd(input.month), 30);
}

export interface OwnShow {
  id: number;
  day: string;
  fill: number | null;
}

export interface CityRow {
  key: string;
  city: string;
  past: number;
  measured: number;
  medianFill: number | null;
  medianPerDay: number | null;
  soldOut: number;
  inMonth: number;
  /** the performer already plays here within ±90 days of the chosen month */
  performerRecent: string | null;
  /** the performer's own shows here (history and announced) */
  own: OwnShow[];
  ownMedianFill: number | null;
  thin: boolean;
  score: number;
  evidence: number[];
}

/**
 * City score 0-100: 50 for how many comparable shows the city had (square root, so the capital
 * does not flatten everyone else), 35 for how full the halls were, 15 for how fast tickets sold.
 * The performer's own measured history in the city moves the score by at most ±10.
 */
export function scoreCities(m: Market, comps: Show[], own: Show[], month: string): CityRow[] {
  const start = month + '-01';
  const end = monthEnd(month);
  const startTs = Date.parse(start + 'T00:00:00Z');
  const byCity = new Map<string, Show[]>();
  for (const s of comps) {
    const arr = byCity.get(s.cityKey) ?? [];
    arr.push(s);
    byCity.set(s.cityKey, arr);
  }
  const rows: CityRow[] = [];
  for (const [key, evs] of byCity) {
    const past = evs.filter((s) => s.past);
    const fills = past.map((s) => s.fill).filter((f): f is number => f !== null);
    const speeds = evs.map((s) => s.perDay).filter((x): x is number => x !== null);
    const ownHere = own.filter((s) => s.cityKey === key);
    const recent = ownHere.filter((s) => Math.abs(Date.parse(s.day + 'T00:00:00Z') - startTs) <= 90 * 86_400_000).map((s) => s.day);
    const ownFills = ownHere.filter((s) => s.past && s.fill !== null).map((s) => s.fill!);
    rows.push({
      key,
      city: m.cities.get(key) ?? key,
      past: past.length,
      measured: fills.length,
      medianFill: fills.length >= 3 ? round(median(fills), 0.01) : null,
      medianPerDay: speeds.length >= 3 ? round(median(speeds), 0.1) : null,
      soldOut: evs.filter((s) => s.soldOut).length,
      inMonth: evs.filter((s) => s.day >= start && s.day <= end).length,
      performerRecent: recent.length ? recent.sort()[recent.length - 1] : null,
      own: ownHere.map((s) => ({ id: s.id, day: s.day, fill: s.fill })),
      ownMedianFill: ownFills.length ? round(median(ownFills), 0.01) : null,
      thin: past.length < 3 || fills.length < 3,
      score: 0,
      evidence: evs.map((s) => s.id),
    });
  }
  const maxPast = Math.max(1, ...rows.map((r) => r.past));
  const maxFill = Math.max(0.0001, ...rows.map((r) => r.medianFill ?? 0));
  const maxSpeed = Math.max(0.0001, ...rows.map((r) => r.medianPerDay ?? 0));
  for (const r of rows) {
    let s = 50 * Math.sqrt(r.past / maxPast) + 35 * ((r.medianFill ?? 0) / maxFill) + 15 * ((r.medianPerDay ?? 0) / maxSpeed);
    if (r.ownMedianFill !== null && r.medianFill !== null) s += clamp(25 * (r.ownMedianFill - r.medianFill), -10, 10);
    r.score = Math.round(clamp(s, 0, 100));
  }
  return rows.sort((a, b) => b.score - a.score || b.past - a.past);
}

/** One line on why a city is where it is, in plain words. */
export function cityWhy(r: CityRow, kindPlural: string): string {
  const parts = [`${r.past} ${kindPlural} comparabile în ultimele luni`];
  if (r.medianFill !== null) parts.push(`sala plină de obicei ${Math.round(r.medianFill * 100)}% (din ${r.measured} măsurate)`);
  if (r.soldOut) parts.push(`${r.soldOut} sold out`);
  if (r.ownMedianFill !== null) parts.push(`la tine aici: ${Math.round(r.ownMedianFill * 100)}%`);
  return parts.join(', ');
}

export interface Choice {
  chosen: CityRow[];
  skippedRecent: string[];
  skippedSmall: string[];
}

/** Is there a hall in the city that already hosted comparable shows and fits the usual audience? */
function hasRoom(comps: Show[], cityKey: string, typical: number | null): boolean {
  if (typical === null) return true;
  return comps.some((s) => s.cityKey === cityKey && s.venue && !s.venue.pseudo && (s.venue.capacity ?? 0) >= typical * 0.6);
}

/**
 * Cities given by name are taken as they are, in that order. Otherwise: the best scores, without
 * cities with too little data, without cities where the performer already plays within ±90 days
 * (it would split the same audience) and without cities with no hall big enough.
 */
export function chooseCities(m: Market, rows: CityRow[], comps: Show[], input: PlanInput, typical: number | null, caveats: string[]): Choice {
  const n = Math.max(1, Math.min(input.nCities ?? 4, 12));
  const wanted = (input.cities ?? []).map(norm).filter(Boolean);
  if (wanted.length) {
    const chosen = wanted.map((k) => rows.find((r) => r.key === k) ?? emptyRow(m, k));
    for (const r of chosen) if (!r.past) caveats.push(`Pentru ${r.city} nu există spectacole comparabile în date.`);
    return { chosen, skippedRecent: [], skippedSmall: [] };
  }
  const region = input.region ? REGIONS.find((r) => r.key === input.region) ?? null : null;
  const pool = region ? rows.filter((r) => regionOfCity(m, r.key) === region.key) : rows;
  const ok = (r: CityRow) => !r.thin && !r.performerRecent;
  const chosen = pool.filter((r) => ok(r) && hasRoom(comps, r.key, typical)).slice(0, n);
  const skippedSmall = pool.filter((r) => ok(r) && !hasRoom(comps, r.key, typical)).slice(0, 4).map((r) => r.city);
  const skippedRecent = rows.filter((r) => !r.thin && r.performerRecent).slice(0, 6).map((r) => r.city);
  if (region && chosen.length < n) caveats.push(`În ${region.label} am găsit doar ${chosen.length} ${chosen.length === 1 ? 'oraș' : 'orașe'} cu destule date comparabile.`);
  if (skippedSmall.length) caveats.push(`Am sărit ${skippedSmall.join(', ')}: acolo nu a găzduit spectacole comparabile nicio sală destul de mare pentru publicul obișnuit.`);
  if (skippedRecent.length) caveats.push(`Am sărit orașele unde spectacolul e deja programat în ±90 de zile: ${skippedRecent.join(', ')}.`);
  return { chosen, skippedRecent, skippedSmall };
}

function emptyRow(m: Market, key: string): CityRow {
  return { key, city: m.cities.get(key) ?? key, past: 0, measured: 0, medianFill: null, medianPerDay: null, soldOut: 0, inMonth: 0, performerRecent: null, own: [], ownMedianFill: null, thin: true, score: 0, evidence: [] };
}

export type Fit = 'potrivită' | 'mică' | 'mare' | 'necunoscut';

export interface VenueRow {
  id: number;
  name: string;
  capacity: number | null;
  capacitySource: string | null;
  shows: number;
  medianFill: number | null;
  fit: Fit;
  lat: number | null;
  lng: number | null;
  evidence: number[];
}

export function fitOf(capacity: number | null, typical: number | null): Fit {
  if (capacity === null || typical === null) return 'necunoscut';
  if (capacity < typical * 0.6) return 'mică';
  if (capacity > typical * 1.8) return 'mare';
  return 'potrivită';
}

/** Halls that hosted comparable shows in the city: right size first, then the most used. Max 8. */
export function venuesIn(comps: Show[], cityKey: string, typical: number | null): VenueRow[] {
  const byVenue = new Map<number, Show[]>();
  for (const s of comps) {
    if (s.cityKey !== cityKey || !s.venue || s.venue.pseudo) continue;
    const arr = byVenue.get(s.venue.id) ?? [];
    arr.push(s);
    byVenue.set(s.venue.id, arr);
  }
  // Right size first, then unknown size; among too big and too small halls, the closest to the usual audience.
  const order: Record<Fit, number> = { 'potrivită': 0, necunoscut: 1, mare: 2, 'mică': 2 };
  const gap = (c: number | null) => (c && typical ? Math.abs(Math.log(c / typical)) : 0);
  return [...byVenue.values()]
    .map((evs) => {
      const v = evs[0].venue!;
      const fills = evs.map((s) => s.fill).filter((f): f is number => f !== null);
      return {
        id: v.id,
        name: v.name,
        capacity: v.capacity,
        capacitySource: v.capacitySource,
        shows: evs.length,
        medianFill: fills.length ? round(median(fills), 0.01) : null,
        fit: fitOf(v.capacity, typical),
        lat: v.lat,
        lng: v.lng,
        evidence: evs.map((s) => s.id),
      };
    })
    .sort((a, b) => order[a.fit] - order[b.fit] || (order[a.fit] === 2 ? gap(a.capacity) - gap(b.capacity) : 0) || b.shows - a.shows)
    .slice(0, 8);
}

export interface Conflict {
  day: string;
  shows: number[];
}

export interface Dates {
  conflicts: Conflict[];
  freeWeekends: string[];
}

/**
 * Evenings to avoid: days with a comparable show in the city in that month (as known today), plus
 * the performer's own shows there. Free weekends: Fridays and Saturdays with nothing comparable
 * two days before or after, not in the past.
 */
export function datesIn(m: Market, comps: Show[], own: Show[], cityKey: string, month: string): Dates {
  const start = month + '-01';
  const end = monthEnd(month);
  const inMonth = [...comps, ...own].filter((s) => s.cityKey === cityKey && s.day >= start && s.day <= end);
  const byDay = new Map<string, Set<number>>();
  for (const s of inMonth) byDay.set(s.day, (byDay.get(s.day) ?? new Set()).add(s.id));
  const busy = new Set<string>();
  for (const s of inMonth) for (let d = -2; d <= 2; d++) busy.add(addDays(s.day, d));
  const freeWeekends: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const w = weekday(d);
    if ((w === 5 || w === 6) && !busy.has(d) && d >= m.today) freeWeekends.push(d);
  }
  return {
    conflicts: [...byDay.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, ids]) => ({ day, shows: [...ids] })),
    freeWeekends,
  };
}

/** Festivals and very big shows in the whole country that month (they take the same audience). */
export function nationalBig(m: Market, month: string): number[] {
  const start = month + '-01';
  const end = monthEnd(month);
  return m.shows.filter((s) => s.music && s.day >= start && s.day <= end && (s.kind === 'festival' || (s.capacity ?? 0) >= 5000)).map((s) => s.id);
}

export const PRICE_KINDS: Record<string, string> = {
  standard: 'standard',
  early: 'early bird / presale',
  vip: 'VIP',
  reduced: 'redus (elevi/studenți)',
  group: 'grup / pachet',
  child: 'copii',
};

export interface PriceRow {
  kind: string;
  label: string;
  shows: number;
  p25: number | null;
  median: number | null;
  p75: number | null;
  fastShows: number;
  fastMedian: number | null;
}

export interface PriceAdvice {
  rows: PriceRow[];
  recommendation: { low: number; high: number; basis: string } | null;
}

/**
 * Prices per ticket kind at comparable shows (one median per show, so a show with 20 price tiers
 * counts once). Recommendation for the standard ticket: the middle half of prices at the shows
 * that sold fastest (top third by tickets/day or by fill), else the lower half of all prices.
 */
export function pricesFrom(comps: Show[], caveats: string[]): PriceAdvice {
  const speed = (s: Show) => s.perDay ?? (s.fill !== null ? s.fill * 100 : null);
  const speeds = comps.map(speed).filter((x): x is number => x !== null).sort((a, b) => a - b);
  const fastCut = quantile(speeds, 2 / 3) ?? Infinity;
  const rows: PriceRow[] = [];
  for (const [kind, label] of Object.entries(PRICE_KINDS)) {
    const per = comps.map((s) => ({ s, p: median(s.prices[kind] ?? []) })).filter((x): x is { s: Show; p: number } => x.p !== null);
    if (!per.length) continue;
    const ps = per.map((x) => x.p).sort((a, b) => a - b);
    const fast = per.filter((x) => (speed(x.s) ?? -1) >= fastCut).map((x) => x.p);
    rows.push({
      kind,
      label,
      shows: per.length,
      p25: round(quantile(ps, 0.25), 5),
      median: round(quantile(ps, 0.5), 5),
      p75: round(quantile(ps, 0.75), 5),
      fastShows: fast.length,
      fastMedian: round(median(fast), 5),
    });
  }
  const std = rows.find((r) => r.kind === 'standard');
  let recommendation: PriceAdvice['recommendation'] = null;
  if (std && std.shows >= 5) {
    const fp = comps
      .filter((s) => (speed(s) ?? -1) >= fastCut)
      .map((s) => median(s.prices.standard ?? []))
      .filter((x): x is number => x !== null)
      .sort((a, b) => a - b);
    if (fp.length >= 5) {
      recommendation = { low: round(quantile(fp, 0.25), 5)!, high: round(quantile(fp, 0.75), 5)!, basis: `prețul standard la cele ${fp.length} spectacole comparabile care s-au vândut cel mai bine (treimea de sus)` };
    } else {
      recommendation = { low: std.p25!, high: std.median!, basis: `prețul standard la ${std.shows} spectacole comparabile (prea puține vânzări măsurate ca să alegem doar ce s-a vândut bine)` };
    }
  } else caveats.push('Prea puține prețuri comparabile pentru o recomandare de preț.');
  return { rows, recommendation };
}

export interface Confidence {
  level: 'ridicată' | 'medie' | 'scăzută';
  reasons: string[];
}

/** How much the proposal rests on: measured shows overall and in each chosen city. */
export function confidenceOf(comps: Comparables, chosen: CityRow[], venues: Record<string, VenueRow[]>, kindPlural: string): Confidence {
  const weak = chosen.filter((r) => r.measured < 5).map((r) => r.city);
  const noCap = chosen.filter((r) => (venues[r.key] ?? []).every((v) => v.capacity === null)).map((r) => r.city);
  const reasons = [`${comps.measured} ${kindPlural} comparabile au vânzări măsurate`];
  if (weak.length) reasons.push(`puține măsurători în ${weak.join(', ')}`);
  if (noCap.length) reasons.push('unele săli fără capacitate cunoscută');
  const level = comps.measured >= 100 && !weak.length ? 'ridicată' : comps.measured >= 30 ? 'medie' : 'scăzută';
  return { level, reasons };
}

export function finalCaveats(m: Market, input: PlanInput, comps: Comparables, chosen: CityRow[], venues: Record<string, VenueRow[]>, typical: number | null, caveats: string[]): void {
  if (comps.measured < 10) caveats.push(`Vânzări măsurate doar la ${comps.measured} spectacole comparabile: semnalul de cerere e slab.`);
  if (chosen.some((r) => (venues[r.key] ?? []).length && (venues[r.key] ?? []).every((v) => v.capacity === null)))
    caveats.push('Unele săli nu au capacitate cunoscută: potrivirea pe mărime lipsește acolo.');
  if (input.month >= m.today.slice(0, 7)) caveats.push('Suprapunerile sunt cele cunoscute azi: o parte din spectacolele lunii nu sunt încă anunțate.');
  if (typical === null) caveats.push('Mărimea obișnuită a publicului nu e cunoscută: sălile nu sunt filtrate pe mărime.');
}

export interface EvidenceShow {
  id: number;
  title: string;
  city: string;
  day: string;
  venue: string | null;
  url: string;
  kind: string;
  fill: number | null;
  fillMethod: string | null;
  perDay: number | null;
  soldOut: boolean;
}

export interface ScheduleRow {
  key: string;
  city: string;
  day: string | null;
  why: string;
  venue: { id: number; name: string; capacity: number | null } | null;
}

export interface PlanResult {
  input: PlanInput;
  month: string;
  monthLabel: string;
  anchor: Anchor;
  performer: PerformerSummary | null;
  comparables: { total: number; past: number; measured: number; widened: boolean };
  cities: (CityRow & { why: string; region: string | null })[];
  chosen: string[];
  venues: Record<string, VenueRow[]>;
  dates: Record<string, Dates>;
  nationalBig: number[];
  prices: PriceAdvice;
  schedule: ScheduleRow[];
  confidence: Confidence;
  caveats: string[];
  geo: Record<string, { lat: number; lng: number }>;
  evidence: Record<number, EvidenceShow>;
  dataAsOf: string;
}

export function evidenceOf(s: Show): EvidenceShow {
  return {
    id: s.id,
    title: s.title,
    city: s.city,
    day: s.day,
    venue: s.venue?.name ?? null,
    url: s.url,
    kind: s.kind,
    fill: s.fill === null ? null : round(s.fill, 0.01),
    fillMethod: s.fillMethod,
    perDay: s.perDay === null ? null : round(s.perDay, 0.1),
    soldOut: s.soldOut,
  };
}

/** "Plan a show": cities, halls, evenings, price and confidence for one month. */
export function planShow(m: Market, input: PlanInput): PlanResult {
  if (!/^\d{4}-\d{2}$/.test(input.month)) throw new Error('Luna trebuie să fie de forma AAAA-LL.');
  const caveats: string[] = [];
  const { p, summary } = performerOf(m, input);
  const anchor = anchorOf(m, input, p);
  const own = p?.shows ?? [];
  const comps = comparablesFor(m, anchor, new Set(own.map((s) => s.id)), comparableWindow(input), caveats);
  const typical = summary?.typicalCapacity ?? null;
  const rows = scoreCities(m, comps.shows, own, input.month);
  const { chosen } = chooseCities(m, rows, comps.shows, input, typical, caveats);
  const kindPlural = KIND_PLURAL[anchor.kind];

  const venues: Record<string, VenueRow[]> = {};
  const dates: Record<string, Dates> = {};
  for (const r of chosen) {
    venues[r.key] = venuesIn(comps.shows, r.key, typical);
    dates[r.key] = datesIn(m, comps.shows, own, r.key, input.month);
  }
  const prices = pricesFrom(comps.shows, caveats);
  finalCaveats(m, input, comps, chosen, venues, typical, caveats);

  // One free Friday/Saturday per city, never the same evening twice.
  const taken = new Set<string>();
  const schedule: ScheduleRow[] = chosen.map((r) => {
    const day = dates[r.key].freeWeekends.find((d) => !taken.has(d)) ?? null;
    if (day) taken.add(day);
    const v = venues[r.key].find((x) => x.fit === 'potrivită') ?? venues[r.key][0] ?? null;
    return {
      key: r.key,
      city: r.city,
      day,
      why: day ? 'prima vineri sau sâmbătă fără alt spectacol de același fel în oraș (±2 zile)' : 'nicio vineri sau sâmbătă liberă în luna aleasă',
      venue: v ? { id: v.id, name: v.name, capacity: v.capacity } : null,
    };
  });
  schedule.sort((a, b) => (a.day ?? '9999').localeCompare(b.day ?? '9999'));

  const big = nationalBig(m, input.month);
  const shown = [...rows.slice(0, 12), ...chosen.filter((r) => !rows.slice(0, 12).includes(r))];
  const geoAll = cityGeo(m);
  const geo: PlanResult['geo'] = {};
  for (const k of [...shown.map((r) => r.key), ...own.filter((s) => !s.past).map((s) => s.cityKey)]) {
    const g = geoAll.get(k);
    if (g) geo[k] = g;
  }
  const ids = new Set<number>([
    ...chosen.flatMap((r) => r.evidence),
    ...Object.values(dates).flatMap((d) => d.conflicts.flatMap((c) => c.shows)),
    ...big,
    ...own.map((s) => s.id),
  ]);
  const evidence: Record<number, EvidenceShow> = {};
  for (const id of ids) {
    const s = m.byId.get(id);
    if (s) evidence[id] = evidenceOf(s);
  }

  return {
    input,
    month: input.month,
    monthLabel: monthLabel(input.month),
    anchor,
    performer: summary,
    comparables: { total: comps.shows.length, past: comps.past, measured: comps.measured, widened: comps.widened },
    cities: shown.map((r) => ({ ...r, evidence: r.evidence.slice(0, 40), why: cityWhy(r, kindPlural), region: regionOfCity(m, r.key) })),
    chosen: chosen.map((r) => r.key),
    venues,
    dates,
    nationalBig: big,
    prices,
    schedule,
    confidence: confidenceOf(comps, chosen, venues, kindPlural),
    caveats,
    geo,
    evidence,
    dataAsOf: m.meta.generated_at,
  };
}
