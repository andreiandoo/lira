import type { Market, Show } from '../data/market.js';
import type { PlanKind } from './performers.js';
import { fitOf, type Fit } from './plan.js';
import { norm } from './text.js';

export interface VenueOption {
  id: number;
  name: string;
  capacity: number | null;
  capacitySource: string | null;
  lat: number | null;
  lng: number | null;
  /** shows of the same kind (concert, stand-up, theatre) held there */
  kindShows: number;
  /** comparable shows (same genre or type) held there */
  similarShows: number;
  fit: Fit;
}

/** "Art Rock Caffe" and "Art Rock Cafe" are the same hall: letters and digits only, doubled letters folded. */
export const venueKey = (name: string) => norm(name).replace(/[^a-z0-9]/g, '').replace(/(.)\1+/g, '$1');

/** Halls in a city for this kind of show, duplicates merged. Regular halls first, then closest in size. */
export function venueOptions(m: Market, kind: PlanKind, comps: Show[], cityKey: string, typical: number | null): VenueOption[] {
  const similar = new Set(comps.map((s) => s.id));
  const byKey = new Map<string, VenueOption>();
  for (const s of m.shows) {
    const v = s.venue;
    if (s.cityKey !== cityKey || !v || v.pseudo || s.kind !== kind) continue;
    const key = venueKey(v.name);
    let o = byKey.get(key);
    if (!o) {
      o = { id: v.id, name: v.name, capacity: v.capacity, capacitySource: v.capacitySource, lat: v.lat, lng: v.lng, kindShows: 0, similarShows: 0, fit: 'necunoscut' };
      byKey.set(key, o);
    } else if (o.capacity === null && v.capacity !== null) {
      Object.assign(o, { id: v.id, name: v.name, capacity: v.capacity, capacitySource: v.capacitySource, lat: v.lat ?? o.lat, lng: v.lng ?? o.lng });
    }
    o.kindShows++;
    if (similar.has(s.id)) o.similarShows++;
  }
  const sizeGap = (c: number | null) => (c && typical ? Math.abs(Math.log(c / typical)) : 9);
  return [...byKey.values()]
    .map((o) => ({ ...o, fit: fitOf(o.capacity, typical) }))
    .sort(
      (a, b) =>
        Number(b.similarShows >= 2) - Number(a.similarShows >= 2) ||
        (typical ? sizeGap(a.capacity) - sizeGap(b.capacity) : 0) ||
        b.similarShows - a.similarShows ||
        b.kindShows - a.kindShows,
    );
}

/** The hall we propose: a regular hall of the right size, else the closest good enough choice. */
export function bestVenue(options: VenueOption[]): VenueOption | null {
  const sized = options.filter((o) => o.capacity !== null);
  const regular = sized.filter((o) => o.similarShows >= 2);
  return (
    regular.find((o) => o.fit === 'potrivită') ??
    sized.find((o) => o.similarShows >= 1 && o.fit === 'potrivită') ??
    sized.find((o) => o.fit === 'potrivită' && o.kindShows >= 2) ??
    [...regular].sort((a, b) => b.similarShows - a.similarShows)[0] ??
    sized.find((o) => o.fit === 'potrivită' && o.kindShows >= 3) ??
    sized[0] ??
    null
  );
}
