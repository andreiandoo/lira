import type { Market } from './data/market.js';
import { requireAdmin, requireUser } from './auth.js';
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

/**
 * Hall contacts: imported from the tics.ro venue list (file uploaded by an admin)
 * or typed by an admin. Shown only to signed-in users.
 */
export interface VenueContact {
  id: string;
  venueId: number;
  person: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  facebook: string | null;
  instagram: string | null;
  source: 'import' | 'admin';
  by: string;
  at: string;
}
export const venueContacts = table<VenueContact>('venue_contacts', 20000, 'refuse');

const clip = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const cleanUrl = (v: unknown) => {
  const s = clip(v, 300);
  if (!s) return null;
  const u = /^https?:\/\//i.test(s) ? s : 'https://' + s;
  try {
    const p = new URL(u);
    return p.protocol === 'https:' || p.protocol === 'http:' ? p.href : null;
  } catch {
    return null;
  }
};
const cleanEmail = (v: unknown) => {
  const s = clip(v, 200)?.toLowerCase() ?? null;
  return s && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s) ? s : null;
};
const cleanPhone = (v: unknown) => {
  const s = clip(v, 40);
  return s && /^[+\d][\d\s().\-/]{5,}$/.test(s) ? s : null;
};
function cleanContact(b: Record<string, unknown>) {
  return {
    person: clip(b.person, 120),
    phone: cleanPhone(b.phone),
    email: cleanEmail(b.email),
    website: cleanUrl(b.website),
    facebook: cleanUrl(b.facebook),
    instagram: cleanUrl(b.instagram),
  };
}
const hasAny = (c: ReturnType<typeof cleanContact>) => Object.values(c).some((v) => v !== null);
export const contactOf = (venueId: number) => {
  const c = venueContacts.find((r) => r.venueId === venueId);
  return c ? { person: c.person, phone: c.phone, email: c.email, website: c.website, facebook: c.facebook, instagram: c.instagram } : null;
};

/** Bulk import; `known` filters out venue ids the market data does not have (the CLI keeps them all). */
export function importContacts(rows: unknown[], by: string, known: (id: number) => boolean = () => true) {
  const now = new Date().toISOString();
  const manual = new Set(venueContacts.filter((r) => r.source === 'admin').map((r) => r.venueId));
  const fresh = new Map<number, VenueContact>();
  let unknown = 0;
  let empty = 0;
  for (const raw of rows.slice(0, 20000)) {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const venueId = Number(r.id ?? r.venue_id);
    if (!Number.isInteger(venueId) || venueId <= 0 || !known(venueId)) { unknown++; continue; }
    if (manual.has(venueId)) continue;
    const c = cleanContact(r);
    if (!hasAny(c)) { empty++; continue; }
    fresh.set(venueId, { id: String(venueId), venueId, ...c, source: 'import', by, at: now });
  }
  venueContacts.remove((r) => r.source === 'import' && fresh.has(r.venueId));
  venueContacts.insertMany([...fresh.values()]);
  return { imported: fresh.size, keptManual: manual.size, unknown, empty, total: venueContacts.all().length };
}

export async function adminApi(req: Req, res: Res, path: string, m: Market): Promise<boolean> {
  const M = req.method || 'GET';
  let x: RegExpMatchArray | null;

  // Contacts of the halls in a tour (any signed-in user).
  if (M === 'GET' && path === '/api/venues/contacts') {
    requireUser(req);
    const ids = String(new URL(req.url || '/', 'http://l').searchParams.get('ids') ?? '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 40);
    const all = venueContacts.all();
    const out: Record<number, ReturnType<typeof contactOf>> = {};
    for (const id of ids) {
      const c = all.find((r) => r.venueId === id);
      if (c) out[id] = { person: c.person, phone: c.phone, email: c.email, website: c.website, facebook: c.facebook, instagram: c.instagram };
    }
    json(res, 200, out);
    return true;
  }

  if (M === 'POST' && (x = path.match(/^\/api\/venues\/(\d{1,9})\/contact$/))) {
    const me = requireAdmin(req);
    const venueId = Number(x[1]);
    if (!m.venues.has(venueId)) throw new HttpError(404, 'Sală necunoscută.');
    const c = cleanContact(await readJson(req));
    venueContacts.remove((r) => r.venueId === venueId);
    if (hasAny(c)) venueContacts.insert({ id: String(venueId), venueId, ...c, source: 'admin', by: me.email, at: new Date().toISOString() });
    json(res, 200, { id: venueId, contact: contactOf(venueId) });
    return true;
  }

  // Bulk import: [{id, phone, email, website, facebook, instagram}] with tics.ro venue ids.
  // A contact an admin typed by hand is never overwritten by an import.
  if (M === 'POST' && path === '/api/venues/contacts/import') {
    const me = requireAdmin(req);
    const b = await readJson<{ rows?: unknown }>(req, 4 * 1024 * 1024);
    if (!Array.isArray(b.rows)) throw new HttpError(400, 'Trimite lista de săli (rows).');
    json(res, 200, importContacts(b.rows, me.email, (id) => m.venues.has(id)));
    return true;
  }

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
    const contacts = new Map(venueContacts.all().map((c) => [c.venueId, c]));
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
        contact: contacts.has(id) ? (({ person, phone, email, website, facebook, instagram, source }) => ({ person, phone, email, website, facebook, instagram, source }))(contacts.get(id)!) : null,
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
