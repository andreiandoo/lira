import type { Market } from './data/market.js';
import { requireAdmin } from './auth.js';
import { HttpError, json, readJson, type Req, type Res } from './http.js';
import { table } from './store.js';
import { median } from './engine/text.js';
import { resources } from './resources.js';

/** Hall capacities set by an admin; they win over the exported values everywhere. */
export interface VenueCapacityRow { id: string; venueId: number; capacity: number; by: string; at: string }
export const venueCapacity = table<VenueCapacityRow>('venue_capacity', 5000, 'refuse');

function setCapacity(m: Market, venueId: number, cap: number, source: string): void {
  const v = m.venues.get(venueId);
  if (!v) return;
  v.capacity = cap;
  v.capacitySource = source;
  for (const s of m.shows) if (s.venue?.id === venueId) s.capacity = cap;
}

/** After each data load: put the admins' numbers back on top. */
export function applyVenueOverrides(m: Market): void {
  for (const r of venueCapacity.all()) setCapacity(m, r.venueId, r.capacity, 'mine');
}

export async function adminApi(req: Req, res: Res, path: string, m: Market): Promise<boolean> {
  const M = req.method || 'GET';
  let x: RegExpMatchArray | null;

  if (M === 'GET' && path === '/api/resources') {
    requireAdmin(req);
    json(res, 200, resources());
    return true;
  }

  if (M === 'GET' && path === '/api/venues/review') {
    requireAdmin(req);
    const from = new Date(Date.now() - 183 * 864e5).toISOString().slice(0, 10);
    const per = new Map<number, typeof m.shows>();
    for (const s of m.shows) {
      if (!s.music || !s.venue || s.venue.pseudo || s.day < from) continue;
      per.set(s.venue.id, [...(per.get(s.venue.id) ?? []), s]);
    }
    const mine = new Set(venueCapacity.all().map((r) => r.venueId));
    const rows = [...per].sort((a, b) => b[1].length - a[1].length).slice(0, 80).map(([id, shows]) => {
      const v = m.venues.get(id)!;
      // What the stock says: the largest seat count seen for one show here.
      const est = shows.map((s) => (s.fill && s.fill > 0 && s.sold ? Math.round(s.sold / s.fill) : null)).filter((n): n is number => n !== null && n > 0);
      const max = est.length ? Math.max(...est) : null;
      const maxShow = max !== null ? shows.find((s) => s.fill && s.sold && Math.round(s.sold / s.fill) === max) : null;
      return {
        id,
        name: v.name || '#' + id,
        city: v.city,
        musicEvents: shows.length,
        capacity: v.capacity,
        source: mine.has(id) ? 'mine' : v.capacitySource,
        mine: mine.has(id),
        lat: v.lat,
        lng: v.lng,
        stock: est.length ? { events: est.length, min: Math.min(...est), median: Math.round(median(est)!), max, maxEvent: maxShow ? `${maxShow.title} (${maxShow.day})` : '' } : null,
      };
    });
    json(res, 200, rows);
    return true;
  }

  if (M === 'POST' && (x = path.match(/^\/api\/venues\/(\d{1,9})\/capacity$/))) {
    const me = requireAdmin(req);
    const venueId = Number(x[1]);
    if (!m.venues.has(venueId)) throw new HttpError(404, 'Sală necunoscută.');
    const b = await readJson<{ capacity?: unknown }>(req);
    venueCapacity.remove((r) => r.venueId === venueId);
    const raw = b.capacity;
    const cap = raw === null || raw === '' || raw === undefined ? null : Math.round(Number(raw));
    if (cap !== null && Number.isFinite(cap) && cap >= 10 && cap <= 100000) {
      venueCapacity.insert({ id: String(venueId), venueId, capacity: cap, by: me.email, at: new Date().toISOString() });
      setCapacity(m, venueId, cap, 'mine');
    }
    const v = m.venues.get(venueId)!;
    json(res, 200, { id: venueId, capacity: v.capacity, source: v.capacitySource });
    return true;
  }
  return false;
}
