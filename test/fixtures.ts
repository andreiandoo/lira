/**
 * Synthetic market for tests: real Romanian cities, invented venues, performers and shows.
 * No record here comes from real data.
 */
import type { RawRecord } from '../src/data/types.js';
import { addDays, todayRo } from '../src/engine/text.js';

export const CITIES = [
  { city: 'București', county: 'București', lat: 44.43, lng: 26.1 },
  { city: 'Cluj-Napoca', county: 'Cluj', lat: 46.77, lng: 23.6 },
  { city: 'Iași', county: 'Iași', lat: 47.16, lng: 27.59 },
  { city: 'Timișoara', county: 'Timiș', lat: 45.75, lng: 21.23 },
  { city: 'Brașov', county: 'Brașov', lat: 45.65, lng: 25.6 },
  { city: 'Sibiu', county: 'Sibiu', lat: 45.8, lng: 24.15 },
  { city: 'Constanța', county: 'Constanța', lat: 44.18, lng: 28.63 },
];

/** Deterministic pseudo-random numbers (same fixture on every run). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

export interface FixtureOptions {
  today?: string;
  seed?: number;
}

export function syntheticRecords(opts: FixtureOptions = {}): RawRecord[] {
  const today = opts.today ?? todayRo();
  const r = rng(opts.seed ?? 7);
  const out: RawRecord[] = [];
  out.push({
    t: 'meta', generated_at: today + 'T08:00:00+00:00', window_from: addDays(today, -180) + ' 00:00:00', window_to: addDays(today, 400) + ' 00:00:00',
    base_url: 'https://example.test', ml: { type_threshold: 0.5, genre_threshold: 0.75, model_version: 'test' },
    metrics: { version: 'test', buckets: { rock: 'rock', pop: 'pop', folk: 'folk / etno' } },
  });

  let venueId = 1;
  const venues: { id: number; city: string; cap: number; kind: 'club' | 'theatre' }[] = [];
  for (const c of CITIES) {
    for (const [kind, cap] of [['club', 450], ['theatre', 300], ['club', 1200]] as const) {
      const id = venueId++;
      venues.push({ id, city: c.city, cap, kind });
      out.push({ t: 'venue', id, name: `${kind === 'club' ? 'Clubul' : 'Sala'} Test ${id}`, city: c.city, county: c.county, lat: c.lat, lng: c.lng, capacity: cap, seatmap_capacity: null, country: 'RO' });
      out.push({ t: 'venue_capacity', venue_id: id, value: cap, source: 'manual', evidence: null });
    }
  }
  out.push({ t: 'artist', id: 1, name: 'Banda Test', slug: 'banda-test', genre: 'rock', genres: ['rock'] });
  out.push({ t: 'artist', id: 2, name: 'Solista Test', slug: 'solista-test', genre: 'folk', genres: [] });
  out.push({ t: 'artist', id: 3, name: 'Comediant Test', slug: 'comediant-test', genre: null, genres: [] });

  let id = 1;
  let listingId = 1;
  let ticketId = 1;
  const add = (p: { day: string; city: string; kind: string; bucket: string | null; artist?: number; organizer?: string; fill: number | null; price: number; title?: string }) => {
    const v = venues.find((x) => x.city === p.city && (p.kind === 'theater' || p.kind === 'standup' ? x.kind === 'theatre' : x.kind === 'club'))!;
    const eid = id++;
    const music = p.kind === 'concert';
    out.push({
      t: 'event', id: eid, title: p.title ?? `Spectacol ${eid}`, url: `/eveniment/test-${eid}`, event_type: p.kind, genre: p.bucket,
      starts_at: `${p.day} 20:00:00`, ends_at: null, city: p.city, venue_id: v.id, organizer_id: null, organizer_name: p.organizer ?? 'Organizator Test',
      artist_name: p.artist ? ['', 'Banda Test', 'Solista Test', 'Comediant Test'][p.artist] : null, artist_ids: p.artist ? [p.artist] : [],
      status: p.day < today ? 'past' : 'active', series_id: null, country: 'RO', tags: [], descr: null,
      ml_type: p.kind, ml_type_conf: 0.9, ml_genre: p.bucket, ml_genre_conf: 0.9,
    });
    const lid = listingId++;
    out.push({ t: 'listing', id: lid, event_id: eid, platform: 'platforma-test', url: 'https://example.test', status: 'active', has_seat_map: true });
    out.push({ t: 'ticket', id: ticketId++, listing_id: lid, name: 'Acces general', kind: 'standard', price: p.price, service_fee: 0, total_price: p.price, currency: 'RON', availability: 'available', quantity_available: null });
    out.push({
      t: 'metrics', event_id: eid, music, bucket: music ? p.bucket : null, music_source: 'tip platformă', bucket_source: 'gen platformă',
      sold: p.fill != null ? Math.round(p.fill * v.cap) : 0, per_day: p.fill != null ? Math.round(p.fill * v.cap) / 30 : null, days: 30,
      method: p.fill != null ? 'hartă locuri' : null, fill: p.fill, fill_method: p.fill != null ? 'hartă locuri' : null, sold_out: (p.fill ?? 0) >= 0.99,
      capacity_estimate: null, fill_forecast: null, fill_forecast_lo: null, fill_forecast_hi: null, fill_forecast_days: null,
    });
    return eid;
  };

  // Past market: rock sells best in Brașov and Cluj, theatre best in București, stand-up best in Sibiu.
  const rockFill: Record<string, number> = { 'București': 0.55, 'Cluj-Napoca': 0.8, 'Iași': 0.6, 'Timișoara': 0.65, 'Brașov': 0.9, 'Sibiu': 0.5, 'Constanța': 0.4 };
  const theatreFill: Record<string, number> = { 'București': 0.85, 'Cluj-Napoca': 0.7, 'Iași': 0.55, 'Timișoara': 0.6, 'Brașov': 0.5, 'Sibiu': 0.45, 'Constanța': 0.5 };
  const standupFill: Record<string, number> = { 'București': 0.7, 'Cluj-Napoca': 0.75, 'Iași': 0.4, 'Timișoara': 0.8, 'Brașov': 0.5, 'Sibiu': 0.95, 'Constanța': 0.6 };
  for (const c of CITIES) {
    for (let k = 0; k < 6; k++) {
      const d = addDays(today, -20 - Math.floor(r() * 150));
      add({ day: d, city: c.city, kind: 'concert', bucket: 'rock', fill: Math.min(1, rockFill[c.city] + (r() - 0.5) * 0.1), price: 80 + Math.round(r() * 60) });
      add({ day: addDays(d, 3), city: c.city, kind: 'theater', bucket: null, organizer: 'Teatrul Test', title: `Piesa ${k}`, fill: Math.min(1, theatreFill[c.city] + (r() - 0.5) * 0.1), price: 70 });
      add({ day: addDays(d, 5), city: c.city, kind: 'standup', bucket: null, artist: k === 0 ? 3 : undefined, fill: Math.min(1, standupFill[c.city] + (r() - 0.5) * 0.1), price: 90 });
    }
    add({ day: addDays(today, -40), city: c.city, kind: 'concert', bucket: 'folk', artist: 2, fill: 0.7, price: 110 });
  }
  // Banda Test: two past shows, one future show in Iași (to test "already playing nearby").
  add({ day: addDays(today, -60), city: 'Brașov', kind: 'concert', bucket: 'rock', artist: 1, fill: 0.95, price: 115 });
  add({ day: addDays(today, -90), city: 'Timișoara', kind: 'concert', bucket: 'rock', artist: 1, fill: 0.3, price: 115 });
  add({ day: addDays(today, 70), city: 'Iași', kind: 'concert', bucket: 'rock', artist: 1, fill: null, price: 120 });
  // Upcoming competition: a rock show in Cluj 100 days from now.
  add({ day: addDays(today, 100), city: 'Cluj-Napoca', kind: 'concert', bucket: 'rock', fill: null, price: 100 });
  return out;
}
