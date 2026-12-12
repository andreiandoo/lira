import { norm, todayRo } from '../engine/text.js';
import type { RawArtist, RawEvent, RawListing, RawMeta, RawMetrics, RawRecord, RawTicket, RawVenue } from './types.js';

/** Show types the planner understands. Everything else stays in the market as context only. */
export type ShowKind = 'concert' | 'standup' | 'theater' | 'festival' | 'classical' | 'other' | string;

export interface Venue {
  id: number;
  name: string;
  city: string | null;
  cityKey: string;
  county: string | null;
  lat: number | null;
  lng: number | null;
  capacity: number | null;
  capacitySource: string | null;
  /** venue named like its city ("București"): never a real hall */
  pseudo: boolean;
}

export interface Show {
  id: number;
  title: string;
  url: string;
  day: string;
  month: string;
  time: string;
  past: boolean;
  multiDay: boolean;
  city: string;
  cityKey: string;
  venue: Venue | null;
  organizer: string | null;
  artistIds: number[];
  artistName: string | null;
  kind: ShowKind;
  music: boolean;
  bucket: string | null;
  sold: number;
  perDay: number | null;
  /** days of sales measured */
  salesDays: number;
  fill: number | null;
  fillMethod: string | null;
  soldOut: boolean;
  capacity: number | null;
  forecast: { fill: number; lo: number | null; hi: number | null } | null;
  /** RON buyer prices (total incl. fees) per ticket kind, only plausible values */
  prices: Record<string, number[]>;
  /** RON prices of tickets still on sale, per kind */
  onSale: Record<string, number[]>;
  platforms: number;
}

export interface Artist {
  id: number;
  name: string;
  genre: string | null;
  genres: string[];
}

export interface Market {
  meta: RawMeta;
  today: string;
  shows: Show[];
  byId: Map<number, Show>;
  venues: Map<number, Venue>;
  artists: Map<number, Artist>;
  cities: Map<string, string>;
  buckets: Record<string, string>;
  platforms: number;
  source: string;
  loadedAt: string;
}

const NON_RO = (e: RawEvent) => e.country && e.country !== 'RO';

export function buildMarket(records: RawRecord[], source = 'fișier', loadedAt = new Date().toISOString()): Market {
  let meta: RawMeta | null = null;
  const rawVenues: RawVenue[] = [];
  const rawEvents: RawEvent[] = [];
  const listings = new Map<number, RawListing>();
  const ticketsByEvent = new Map<number, RawTicket[]>();
  const metrics = new Map<number, RawMetrics>();
  const venueCap = new Map<number, { value: number; source: string }>();
  const artists = new Map<number, Artist>();
  const pendingTickets: RawTicket[] = [];

  for (const r of records) {
    switch (r.t) {
      case 'meta': meta = r; break;
      case 'venue': rawVenues.push(r); break;
      case 'artist': artists.set(r.id, { id: r.id, name: (r as RawArtist).name, genre: r.genre, genres: r.genres || [] }); break;
      case 'event': rawEvents.push(r); break;
      case 'listing': listings.set(r.id, r); break;
      case 'ticket': pendingTickets.push(r); break;
      case 'metrics': metrics.set(r.event_id, r); break;
      case 'venue_capacity': venueCap.set(r.venue_id, { value: r.value, source: r.source }); break;
    }
  }
  if (!meta) throw new Error('Datele nu au înregistrarea meta.');

  const platformsByEvent = new Map<number, Set<string>>();
  const allPlatforms = new Set<string>();
  for (const l of listings.values()) {
    allPlatforms.add(l.platform);
    const s = platformsByEvent.get(l.event_id) ?? new Set<string>();
    s.add(l.platform);
    platformsByEvent.set(l.event_id, s);
  }
  for (const t of pendingTickets) {
    const l = listings.get(t.listing_id);
    if (!l) continue;
    const arr = ticketsByEvent.get(l.event_id) ?? [];
    arr.push(t);
    ticketsByEvent.set(l.event_id, arr);
  }

  const venues = new Map<number, Venue>();
  for (const v of rawVenues) {
    const cityKey = norm(v.city);
    const cap = venueCap.get(v.id);
    const pseudo = !!cityKey && norm(v.name) === cityKey;
    venues.set(v.id, {
      id: v.id,
      name: v.name,
      city: v.city,
      cityKey,
      county: v.county,
      lat: v.lat,
      lng: v.lng,
      capacity: pseudo ? null : cap?.value ?? null,
      capacitySource: pseudo ? null : cap?.source ?? null,
      pseudo,
    });
  }

  const typeThreshold = meta.ml?.type_threshold ?? Infinity;
  const today = todayRo();
  const base = (meta.base_url || '').replace(/\/$/, '');
  const cities = new Map<string, string>();
  const shows: Show[] = [];

  for (const e of rawEvents) {
    if (e.status === 'cancelled' || !e.starts_at || NON_RO(e)) continue;
    const venue = e.venue_id != null ? venues.get(e.venue_id) ?? null : null;
    const city = e.city ?? venue?.city ?? '';
    const cityKey = norm(city);
    if (cityKey && !cities.has(cityKey)) cities.set(cityKey, city);
    const m = metrics.get(e.id);
    const day = e.starts_at.slice(0, 10);
    let kind: ShowKind = e.event_type && e.event_type !== 'other' ? e.event_type : e.ml_type_conf >= typeThreshold ? e.ml_type : 'other';
    if (kind === 'other' && m?.music) kind = 'concert';
    const prices: Record<string, number[]> = {};
    const onSale: Record<string, number[]> = {};
    for (const t of ticketsByEvent.get(e.id) ?? []) {
      if ((t.currency || 'RON') !== 'RON') continue;
      const p = t.total_price ?? t.price;
      if (!(p >= 10 && p <= 3000)) continue;
      (prices[t.kind] ??= []).push(p);
      if (t.availability !== 'sold_out' && t.availability !== 'unavailable') (onSale[t.kind] ??= []).push(p);
    }
    const hours = e.ends_at ? (Date.parse(e.ends_at.replace(' ', 'T') + 'Z') - Date.parse(e.starts_at.replace(' ', 'T') + 'Z')) / 3_600_000 : 0;
    shows.push({
      id: e.id,
      title: e.title,
      url: e.url.startsWith('http') ? e.url : base + e.url,
      day,
      month: day.slice(0, 7),
      time: e.starts_at.slice(11, 16),
      past: day < today,
      multiDay: hours > 30,
      city,
      cityKey,
      venue,
      organizer: e.organizer_name,
      artistIds: e.artist_ids || [],
      artistName: e.artist_name,
      kind,
      music: m?.music ?? false,
      bucket: m?.bucket ?? null,
      sold: m?.sold ?? 0,
      perDay: m?.per_day ?? null,
      salesDays: m?.days ?? 0,
      fill: m?.fill ?? null,
      fillMethod: m?.fill_method ?? null,
      soldOut: m?.sold_out ?? false,
      capacity: venue?.capacity ?? m?.capacity_estimate ?? null,
      forecast: m?.fill_forecast != null ? { fill: m.fill_forecast, lo: m.fill_forecast_lo, hi: m.fill_forecast_hi } : null,
      prices,
      onSale,
      platforms: platformsByEvent.get(e.id)?.size ?? 0,
    });
  }
  shows.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.id - b.id));

  return {
    meta,
    today,
    shows,
    byId: new Map(shows.map((s) => [s.id, s])),
    venues,
    artists,
    cities,
    buckets: meta.metrics?.buckets ?? {},
    platforms: allPlatforms.size,
    source,
    loadedAt,
  };
}
