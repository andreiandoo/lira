import type { Market, Show } from '../data/market.js';
import { getPerformer, KIND_PLURAL, summarize, type Performer, type PerformerSummary, type PlanKind } from './performers.js';
import { addDays } from './text.js';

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
