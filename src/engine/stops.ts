import type { Show } from '../data/market.js';
import { haversineKm, type LatLng } from './geo.js';
import { addDays, daysBetween, weekday } from './text.js';
import { travelGapDays } from './routing.js';

export interface StopPoint {
  src: number;
  cityKey: string;
  pt: LatLng | null;
  day?: string;
}

const far = (a: LatLng | null, b: LatLng | null) => (a && b ? haversineKm(a, b) : 1e6);

function loopKm(anchor: LatLng, tail: StopPoint[], home: LatLng | null): number {
  let km = 0;
  let prev = anchor;
  for (const s of tail) (km += haversineKm(prev, s.pt!)), (prev = s.pt!);
  return km + (home ? haversineKm(prev, home) : 0);
}

/**
 * Stops with a fixed date come first, by date. The rest follow nearest-neighbour from the
 * last dated stop (or home), then 2-opt on that tail as a loop back home.
 */
export function orderStops<T extends StopPoint>(stops: T[], home: LatLng | null): T[] {
  const dated = stops.filter((s) => s.day).sort((a, b) => a.day!.localeCompare(b.day!));
  const free = stops.filter((s) => !s.day);
  const anchor = dated.length ? dated[dated.length - 1].pt : home;
  const tail: T[] = [];
  let at = anchor;
  while (free.length) {
    let best = 0;
    for (let i = 1; i < free.length; i++) if (far(at, free[i].pt) < far(at, free[best].pt)) best = i;
    const [next] = free.splice(best, 1);
    tail.push(next);
    at = next.pt ?? at;
  }
  if (anchor && tail.length > 2 && tail.every((s) => s.pt)) {
    let improved = true;
    while (improved) {
      improved = false;
      for (let i = 0; i < tail.length - 1; i++)
        for (let k = i + 1; k < tail.length; k++) {
          const cand = [...tail.slice(0, i), ...tail.slice(i, k + 1).reverse(), ...tail.slice(k + 1)];
          if (loopKm(anchor, cand, home) + 0.5 < loopKm(anchor, tail, home)) tail.splice(0, tail.length, ...cand), (improved = true);
        }
    }
  }
  return [...dated, ...tail];
}

/** Days to avoid in a city: similar shows ±2 days, the performer's own shows ±14 days. */
export function busyDays(comps: Show[], own: Show[], cityKey: string, today: string): Set<string> {
  const out = new Set<string>();
  const mark = (day: string, r: number) => {
    for (let d = -r; d <= r; d++) out.add(addDays(day, d));
  };
  for (const s of comps) if (s.cityKey === cityKey && s.day >= today) mark(s.day, 2);
  for (const s of own) if (s.cityKey === cityKey && s.day >= today) mark(s.day, 14);
  return out;
}

export interface DatedStop {
  day: string;
  dateSource: 'ales de tine' | 'propus';
}

export interface DateRules {
  start: string;
  home: LatLng | null;
  minDaysBetween: number;
  weekendsOnly: boolean;
  busy: (cityKey: string) => Set<string>;
  /** Extra days forced before a stop (after real road distances are known). */
  forced?: Map<number, number>;
}

/** Walks the stops in order and gives each a day; free stops get the first good Friday/Saturday. */
export function assignDates(stops: StopPoint[], r: DateRules, notes: string[], cityName: (k: string) => string): DatedStop[] {
  const step = Math.max(1, r.minDaysBetween);
  const taken = new Set<string>();
  const out: DatedStop[] = [];
  let cursor = r.start;
  let prevPt = r.home;
  let prevDay: string | null = null;
  stops.forEach((s, i) => {
    const gap = Math.max(step, travelGapDays(prevPt, s.pt), r.forced?.get(s.src) ?? 1);
    if (prevDay && addDays(prevDay, gap) > cursor) cursor = addDays(prevDay, gap);
    let day: string;
    let dateSource: DatedStop['dateSource'];
    if (s.day) {
      day = s.day;
      dateSource = 'ales de tine';
      if (i > 0 && gap > 1 && prevDay && daysBetween(prevDay, day) < gap)
        notes.push(`${cityName(s.cityKey)}: drum lung de la oprirea anterioară; cu data aleasă nu rămâne o zi de drum.`);
    } else {
      dateSource = 'propus';
      const busy = r.busy(s.cityKey);
      let fallback: string | null = null;
      let found: string | null = null;
      for (let d = 0; d <= 120 && !found; d++) {
        const c = addDays(cursor, d);
        if (taken.has(c)) continue;
        if (r.weekendsOnly && ![5, 6].includes(weekday(c))) continue;
        fallback ??= c;
        if (!busy.has(c)) found = c;
      }
      day = found ?? fallback ?? cursor;
    }
    taken.add(day);
    out.push({ day, dateSource });
    cursor = addDays(day, step);
    prevDay = day;
    prevPt = s.pt ?? prevPt;
  });
  return out;
}
