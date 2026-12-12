import { config } from '../config.js';
import { haversineKm, type LatLng } from './geo.js';

export interface Leg {
  km: number;
  minutes: number;
}

export interface Route {
  legs: Leg[];
  /** Road geometry as [lat, lng] pairs, null when estimated. */
  shape: [number, number][] | null;
  source: 'drumuri' | 'estimat';
}

/** Straight line × 1.35 at 75 km/h: close enough for Romanian roads when no router answers. */
export function estimateRoute(points: LatLng[]): Route {
  const legs: Leg[] = [];
  for (let i = 1; i < points.length; i++) {
    const km = Math.round(haversineKm(points[i - 1], points[i]) * 1.35);
    legs.push({ km, minutes: Math.round((km / 75) * 60) });
  }
  return { legs, shape: null, source: 'estimat' };
}

/** A drive this long needs a travel day before the next show. */
export const LONG_DRIVE_KM = 450;
export function travelGapDays(a: LatLng | null, b: LatLng | null): number {
  return a && b && haversineKm(a, b) * 1.5 > LONG_DRIVE_KM ? 2 : 1;
}

const memo = new Map<string, { at: number; route: Route }>();
const MEMO_MS = 30 * 24 * 3_600_000;

/**
 * Road distances through all points in one request to an OSRM-compatible router
 * (ROUTING_URL). No router, an error or a bad answer: the estimate. Never throws.
 */
export async function routeThrough(points: LatLng[]): Promise<Route> {
  if (points.length < 2) return { legs: [], shape: null, source: 'estimat' };
  if (!config.routingUrl) return estimateRoute(points);
  const coords = points.map((p) => `${p.lng.toFixed(4)},${p.lat.toFixed(4)}`).join(';');
  const hit = memo.get(coords);
  if (hit && Date.now() - hit.at < MEMO_MS) return hit.route;
  try {
    const url = `${config.routingUrl.replace(/\/$/, '')}/route/v1/driving/${coords}?overview=simplified&geometries=geojson`;
    const res = await fetch(url, { headers: { 'User-Agent': 'lira-tour-planner' }, signal: AbortSignal.timeout(5000) });
    if (!res.ok) return estimateRoute(points);
    const body = (await res.json()) as {
      routes?: { legs?: { distance: number; duration: number }[]; geometry?: { coordinates?: [number, number][] } }[];
    };
    const r = body.routes?.[0];
    if (!r?.legs || r.legs.length !== points.length - 1) return estimateRoute(points);
    const route: Route = {
      legs: r.legs.map((l) => ({ km: Math.round(l.distance / 1000), minutes: Math.round(l.duration / 60) })),
      shape: r.geometry?.coordinates?.map(([lng, lat]) => [lat, lng] as [number, number]) ?? null,
      source: 'drumuri',
    };
    if (memo.size > 2000) memo.clear();
    memo.set(coords, { at: Date.now(), route });
    return route;
  } catch {
    return estimateRoute(points);
  }
}
