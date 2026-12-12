import type { ForecastReport, ReportCase } from '../data/report.js';
import { median, round } from './text.js';

const pts = (x: number) => round(100 * x, 0.1)!;
const absErr = (c: ReportCase) => Math.abs(c.estimate - c.actual);

const GROUP_LABEL: Record<string, string> = {
  'sala|artist': 'știm și sala, și artistul',
  'sala|artist-nou': 'știm doar sala',
  'sala-noua|artist': 'știm doar artistul',
  'sala-noua|artist-nou': 'nu știm nici sala, nici artistul',
};

export interface GroupRow {
  label: string;
  n: number;
  error: number;
}

export interface Example {
  kind: 'plin' | 'prea mare' | 'ratat';
  id: number;
  title: string;
  url: string | null;
  city: string | null;
  venue: string | null;
  day: string;
  capacity: number | null;
  estimate: number;
  actual: number;
}

export interface Precision {
  available: boolean;
  version: string | null;
  headline: { error: number; medianDiff: number; tested: number; from: string; to: string; recent: number } | null;
  methods: { key: string; label: string; error: number; shown: boolean }[];
  points: [number, number][];
  band: { inBand: number; within15: number; bias: number } | null;
  examples: Example[];
  byKnown: GroupRow[];
  bySize: GroupRow[];
  byGenre: GroupRow[];
  bySource: { label: string; n: number; error: number; formula: number }[];
  nowcast: { days: number; model: number | null; stays: number | null }[];
  prices: { kind: string; n: number; ours: number; genre: number }[];
  biggestMisses: Example[];
  formula: { error: number; n: number } | null;
}

const NOT_A_CONCERT = /\b(sport|meci|copii|kids|fotbal|baschet|handbal)\b/i;

function example(c: ReportCase, kind: Example['kind']): Example {
  return { kind, id: c.id, title: c.title ?? '', url: c.url, city: c.city, venue: c.venue, day: c.day, capacity: c.capacity, estimate: round(c.estimate, 0.01)!, actual: round(c.actual, 0.01)! };
}

function groupRows(cases: ReportCase[], keyOf: (c: ReportCase) => string | null, min: number, labels: Record<string, string> = {}): GroupRow[] {
  const by = new Map<string, ReportCase[]>();
  for (const c of cases) {
    const k = keyOf(c);
    if (k === null) continue;
    by.set(k, [...(by.get(k) ?? []), c]);
  }
  return [...by.entries()]
    .filter(([, xs]) => xs.length >= min)
    .map(([k, xs]) => ({ label: labels[k] ?? k, n: xs.length, error: pts(xs.reduce((a, c) => a + absErr(c), 0) / xs.length) }));
}

/** Everything the accuracy page shows, from the estimate's test report. */
export function precision(report: ForecastReport | null, buckets: Record<string, string>): Precision {
  const empty: Precision = { available: false, version: null, headline: null, methods: [], points: [], band: null, examples: [], byKnown: [], bySize: [], byGenre: [], bySource: [], nowcast: [], prices: [], biggestMisses: [], formula: null };
  if (!report) return empty;
  const p = report.presale;
  const cases = p.cases.filter((c) => Number.isFinite(c.actual) && Number.isFinite(c.estimate));
  const shown = p.mae[p.shown];
  const formulaKey = p.mae.lira_fara_zi ? 'lira_fara_zi' : 'lira';
  const formula = p.mae[formulaKey] ? { error: p.mae[formulaKey].all, n: p.tested?.n ?? cases.length } : null;
  if (!shown || !cases.length) return { ...empty, version: report.version, formula };

  const W = Math.round(shown.all);
  const diffs = cases.map(absErr);
  const real = cases.filter((c) => c.title && c.genre && (c.capacity ?? 0) >= 150 && !NOT_A_CONCERT.test(c.title));
  const close = (c: ReportCase) => absErr(c) <= 0.1;
  const newest = (xs: ReportCase[]) => [...xs].sort((a, b) => b.day.localeCompare(a.day));
  const used = new Set<number>();
  const pick = (xs: ReportCase[], n: number, kind: Example['kind']) =>
    xs.filter((c) => !used.has(c.id)).slice(0, n).map((c) => (used.add(c.id), example(c, kind)));

  const methodKeys = [p.shown, 'naiv', formulaKey].filter((k, i, a) => p.mae[k] && a.indexOf(k) === i);
  const sizeOf = (c: ReportCase) => (c.capacity === null ? null : c.capacity < 300 ? 'sub 300 locuri' : c.capacity <= 1000 ? '300–1.000 locuri' : 'peste 1.000 locuri');

  return {
    available: true,
    version: report.version,
    headline: {
      error: W,
      medianDiff: Math.round(100 * median(diffs)!),
      tested: p.tested?.n ?? cases.length,
      from: p.tested?.from ?? cases[0].day,
      to: p.tested?.to ?? cases[cases.length - 1].day,
      recent: Math.round(shown.last20),
    },
    methods: methodKeys.map((k) => ({
      key: k,
      label: k === p.shown ? 'estimarea folosită' : k === 'naiv' ? 'o singură medie pentru toate concertele' : 'formula de la care am pornit',
      error: p.mae[k].all,
      shown: k === p.shown,
    })),
    points: cases.slice(-1500).map((c) => [round(c.estimate, 0.001)!, round(c.actual, 0.001)!]),
    band: {
      inBand: Math.round((100 * diffs.filter((d) => d <= W / 100).length) / diffs.length),
      within15: Math.round((100 * diffs.filter((d) => d <= 0.15).length) / diffs.length),
      bias: pts(cases.reduce((a, c) => a + c.estimate - c.actual, 0) / cases.length),
    },
    examples: [
      ...pick(newest(real.filter((c) => c.actual >= 0.9 && close(c))), 2, 'plin'),
      ...pick(newest(real.filter((c) => c.actual <= 0.4 && close(c))), 2, 'prea mare'),
      ...pick([...real].sort((a, b) => absErr(b) - absErr(a)), 1, 'ratat'),
    ],
    byKnown: groupRows(cases, (c) => c.group, 1, GROUP_LABEL),
    bySize: groupRows(cases, sizeOf, 1),
    byGenre: groupRows(cases, (c) => c.genre, 15, buckets).sort((a, b) => b.n - a.n).slice(0, 8),
    bySource: Object.entries(p.by_source ?? {}).map(([label, v]) => ({ label, n: v.n, error: v.model, formula: v.lira })),
    nowcast: (report.nowcast ?? []).filter((x) => [21, 14, 7, 3].includes(x.days)).map((x) => ({ days: x.days, model: x.mae, stays: x.stays })),
    prices: Object.entries(report.prices?.kinds ?? {})
      .filter(([, v]) => v.ours.n >= 30)
      .map(([kind, v]) => ({ kind, n: v.ours.n, ours: v.ours.err, genre: v.lira.err })),
    biggestMisses: [...cases].sort((a, b) => absErr(b) - absErr(a)).slice(0, 10).map((c) => example(c, 'ratat')),
    formula,
  };
}
