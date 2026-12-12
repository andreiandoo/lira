/**
 * Records of the market data export (one JSON object per line, field `t` = record type).
 * Field names follow the export exactly. Derived numbers (music/genre, sold, fill, capacity)
 * arrive ready in `metrics` and `venue_capacity`: this app reads them, it does not recompute them.
 */

export interface RawMeta {
  t: 'meta';
  generated_at: string;
  window_from: string;
  window_to: string;
  base_url: string;
  notes?: string;
  ml?: { type_threshold: number; genre_threshold: number; model_version: string };
  metrics?: { version: string; buckets: Record<string, string> };
}

export interface RawVenue {
  t: 'venue';
  id: number;
  name: string;
  city: string | null;
  county: string | null;
  lat: number | null;
  lng: number | null;
  capacity: number | null;
  seatmap_capacity: number | null;
  country: string;
}

export interface RawArtist {
  t: 'artist';
  id: number;
  name: string;
  slug: string;
  genre: string | null;
  genres: string[];
}

export interface RawEvent {
  t: 'event';
  id: number;
  title: string;
  url: string;
  event_type: string;
  genre: string | null;
  starts_at: string; // Europe/Bucharest wall clock, "YYYY-MM-DD HH:MM:SS"
  ends_at: string | null;
  city: string | null;
  venue_id: number | null;
  organizer_id: number | null;
  organizer_name: string | null;
  artist_name: string | null;
  artist_ids: number[];
  status: 'past' | 'active' | 'cancelled' | string;
  series_id: number | null;
  country: string;
  tags: string[];
  descr: string | null;
  ml_type: string;
  ml_type_conf: number;
  ml_genre: string | null;
  ml_genre_conf: number | null;
}

export interface RawListing {
  t: 'listing';
  id: number;
  event_id: number;
  platform: string;
  url: string;
  status: string;
  has_seat_map: boolean;
}

export type TicketKind = 'standard' | 'early' | 'vip' | 'reduced' | 'child' | 'group' | 'donation' | 'pass';

export interface RawTicket {
  t: 'ticket';
  id: number;
  listing_id: number;
  name: string;
  kind: TicketKind | string;
  price: number;
  service_fee: number | null;
  total_price: number | null;
  currency: string;
  availability: string;
  quantity_available: number | null;
}

export interface RawMetrics {
  t: 'metrics';
  event_id: number;
  music: boolean;
  bucket: string | null;
  music_source: string;
  bucket_source: string;
  sold: number;
  per_day: number | null;
  days: number;
  method: string | null;
  fill: number | null; // 0..1
  fill_method: string | null;
  sold_out: boolean;
  capacity_estimate: number | null;
  fill_forecast: number | null;
  fill_forecast_lo: number | null;
  fill_forecast_hi: number | null;
  fill_forecast_days: number | null;
}

export interface RawVenueCapacity {
  t: 'venue_capacity';
  venue_id: number;
  value: number;
  source: string;
  evidence: unknown;
}

export type RawRecord = RawMeta | RawVenue | RawArtist | RawEvent | RawListing | RawTicket | RawMetrics | RawVenueCapacity;
