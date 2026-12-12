import type { Market, Show } from '../data/market.js';
import { median, norm, round } from './text.js';

/** The three kinds of show the planner plans. */
export type PlanKind = 'concert' | 'standup' | 'theater';
export const KIND_LABEL: Record<PlanKind, string> = { concert: 'concert', standup: 'stand-up', theater: 'teatru' };
export const KIND_PLURAL: Record<PlanKind, string> = { concert: 'concerte', standup: 'spectacole de stand-up', theater: 'spectacole de teatru' };

export const isPlanKind = (k: string): k is PlanKind => k === 'concert' || k === 'standup' || k === 'theater';

/**
 * Someone who goes on tour: an artist (from the artist list) or a theatre troupe, which in the
 * data is the organizer of its own shows. Key: "a:<id>" or "o:<normalized name>".
 */
export interface Performer {
  key: string;
  name: string;
  type: 'artist' | 'trupă';
  kind: PlanKind;
  bucket: string | null;
  shows: Show[];
}

export interface PerformerSummary {
  key: string;
  name: string;
  type: Performer['type'];
  kind: PlanKind;
  kindLabel: string;
  bucket: string | null;
  bucketLabel: string | null;
  shows: number;
  upcoming: number;
  measured: number;
  cities: number;
  typicalCapacity: number | null;
  usualPrice: number | null;
}

const OWN_SHOW = (s: Show) => !s.multiDay && s.kind !== 'festival';

function dominantKind(shows: Show[]): PlanKind | null {
  const c: Record<string, number> = {};
  for (const s of shows) if (isPlanKind(s.kind)) c[s.kind] = (c[s.kind] ?? 0) + 1;
  const best = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
  return best ? (best[0] as PlanKind) : null;
}

function dominantBucket(shows: Show[], fallback: string | null, buckets: Record<string, string>): string | null {
  const c: Record<string, number> = {};
  for (const s of shows) if (s.bucket) c[s.bucket] = (c[s.bucket] ?? 0) + 1;
  const best = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
  if (best) return best[0];
  const g = norm(fallback);
  return g && buckets[g] ? g : null;
}

interface Index {
  artists: Map<number, Show[]>;
  troupes: Map<string, { name: string; shows: Show[] }>;
}
const indexCache = new WeakMap<Market, Index>();

function index(m: Market): Index {
  const hit = indexCache.get(m);
  if (hit) return hit;
  const artists = new Map<number, Show[]>();
  const orgs = new Map<string, { name: string; shows: Show[] }>();
  for (const s of m.shows) {
    if (!OWN_SHOW(s)) continue;
    for (const a of s.artistIds) {
      const arr = artists.get(a) ?? [];
      arr.push(s);
      artists.set(a, arr);
    }
    if (s.organizer && (s.kind === 'theater' || s.kind === 'standup')) {
      const k = norm(s.organizer);
      const o = orgs.get(k) ?? { name: s.organizer, shows: [] };
      o.shows.push(s);
      orgs.set(k, o);
    }
  }
  // A troupe tours: its own theatre shows in at least 3 cities.
  const troupes = new Map<string, { name: string; shows: Show[] }>();
  for (const [k, o] of orgs) if (new Set(o.shows.map((s) => s.cityKey)).size >= 3) troupes.set(k, o);
  const out = { artists, troupes };
  indexCache.set(m, out);
  return out;
}

export function getPerformer(m: Market, key: string): Performer | null {
  const ix = index(m);
  if (key.startsWith('a:')) {
    const id = Number(key.slice(2));
    const a = m.artists.get(id);
    const shows = ix.artists.get(id) ?? [];
    if (!a || !shows.length) return null;
    const kind = dominantKind(shows) ?? 'concert';
    return { key, name: a.name, type: 'artist', kind, bucket: kind === 'concert' ? dominantBucket(shows, a.genre, m.buckets) : null, shows };
  }
  if (key.startsWith('o:')) {
    const t = ix.troupes.get(key.slice(2));
    if (!t) return null;
    return { key, name: t.name, type: 'trupă', kind: dominantKind(t.shows) ?? 'theater', bucket: null, shows: t.shows };
  }
  return null;
}

export function summarize(m: Market, p: Performer): PerformerSummary {
  const caps = p.shows.map((s) => s.capacity).filter((c): c is number => c !== null);
  const prices = p.shows.map((s) => median(s.prices.standard ?? [])).filter((x): x is number => x !== null);
  return {
    key: p.key,
    name: p.name,
    type: p.type,
    kind: p.kind,
    kindLabel: KIND_LABEL[p.kind],
    bucket: p.bucket,
    bucketLabel: p.bucket ? m.buckets[p.bucket] ?? p.bucket : null,
    shows: p.shows.length,
    upcoming: p.shows.filter((s) => !s.past).length,
    measured: p.shows.filter((s) => s.past && s.fill !== null).length,
    cities: new Set(p.shows.map((s) => s.cityKey)).size,
    typicalCapacity: round(median(caps), 50),
    usualPrice: round(median(prices), 5),
  };
}

/** Search by name: artists and theatre troupes, best match first, then by number of shows. */
export function findPerformers(m: Market, q: string, limit = 8): PerformerSummary[] {
  const nq = norm(q);
  if (nq.length < 2) return [];
  const ix = index(m);
  const hits: { key: string; score: number; n: number }[] = [];
  for (const [id, shows] of ix.artists) {
    const a = m.artists.get(id);
    if (!a) continue;
    const n = norm(a.name);
    const score = n === nq ? 3 : n.startsWith(nq) ? 2 : (' ' + n).includes(' ' + nq) ? 1 : 0;
    if (score) hits.push({ key: 'a:' + id, score, n: shows.length });
  }
  for (const [k, t] of ix.troupes) {
    const score = k === nq ? 3 : k.startsWith(nq) ? 2 : (' ' + k).includes(' ' + nq) ? 1 : 0;
    if (score) hits.push({ key: 'o:' + k, score, n: t.shows.length });
  }
  return hits
    .sort((a, b) => b.score - a.score || b.n - a.n)
    .slice(0, limit)
    .map((h) => summarize(m, getPerformer(m, h.key)!));
}

/** Performers named inside a free-text question (longest name wins). */
export function performerIn(m: Market, text: string): Performer | null {
  const t = ' ' + norm(text) + ' ';
  const ix = index(m);
  let best: { key: string; len: number; n: number } | null = null;
  const consider = (key: string, name: string, n: number) => {
    const nn = norm(name);
    if (nn.length < 3 || !t.includes(' ' + nn + ' ')) return;
    if (!best || nn.length > best.len || (nn.length === best.len && n > best.n)) best = { key, len: nn.length, n };
  };
  for (const [id, shows] of ix.artists) {
    const a = m.artists.get(id);
    if (a) consider('a:' + id, a.name, shows.length);
  }
  for (const [k, tr] of ix.troupes) consider('o:' + k, tr.name, tr.shows.length);
  const b = best as { key: string } | null;
  return b ? getPerformer(m, b.key) : null;
}
