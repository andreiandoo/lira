import type { Market } from '../data/market.js';

export interface LatLng {
  lat: number;
  lng: number;
}

/** Inside Romania (+ a margin): drops 0/0 and swapped coordinates. */
export const inRomania = (lat: number | null, lng: number | null): boolean =>
  lat !== null && lng !== null && lat > 43.5 && lat < 48.5 && lng > 20 && lng < 30.5;

const cache = new WeakMap<Market, Map<string, LatLng>>();

/** City coordinates = mean of its venues' coordinates (only points inside Romania). */
export function cityGeo(m: Market): Map<string, LatLng> {
  const hit = cache.get(m);
  if (hit) return hit;
  const acc = new Map<string, { lat: number; lng: number; n: number }>();
  for (const v of m.venues.values()) {
    if (!v.cityKey || !inRomania(v.lat, v.lng)) continue;
    const a = acc.get(v.cityKey) ?? { lat: 0, lng: 0, n: 0 };
    a.lat += v.lat!;
    a.lng += v.lng!;
    a.n++;
    acc.set(v.cityKey, a);
  }
  const out = new Map<string, LatLng>();
  for (const [k, a] of acc) out.set(k, { lat: a.lat / a.n, lng: a.lng / a.n });
  cache.set(m, out);
  return out;
}

/** Great-circle distance in km. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
