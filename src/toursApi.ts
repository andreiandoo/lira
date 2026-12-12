import { randomBytes } from 'node:crypto';
import { currentUser, requireUser } from './auth.js';
import { HttpError, json, readJson, type Req, type Res } from './http.js';
import { table } from './store.js';
import { cleanTourInput } from './tourInput.js';
import type { TourInput } from './engine/tour.js';

/**
 * Saved tours. Each belongs to one account; a tour the owner chose to share
 * can be opened by anyone who has its link (the id is 72 random bits).
 */
export interface TourSummary { shows: number; km: number; tickets: number; profit: number; cities: string[]; first: string | null; last: string | null }
export interface SavedTour {
  id: string;
  userId: string;
  name: string;
  performerName: string | null;
  input: TourInput;
  suggestions: string[];
  summary: TourSummary;
  shared: boolean;
  createdAt: string;
  updatedAt: string;
}

export const tours = table<SavedTour>('tours', 20000, 'refuse');
const PER_USER = 200;

const str = (v: unknown, max = 80) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v))) : 0);
const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

function cleanSummary(v: unknown, input: TourInput): TourSummary {
  const b = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return {
    shows: num(b.shows, 0, 50) || input.stops.length,
    km: num(b.km, 0, 100000),
    tickets: num(b.tickets, 0, 10_000_000),
    profit: num(b.profit, -1e9, 1e9),
    cities: input.stops.map((s) => s.city).slice(0, 20),
    first: day(b.first),
    last: day(b.last),
  };
}

const listItem = (t: SavedTour) => ({ id: t.id, name: t.name, performerName: t.performerName, summary: t.summary, shared: t.shared, updatedAt: t.updatedAt });
const full = (t: SavedTour, mine: boolean) => ({ ...listItem(t), input: t.input, suggestions: t.suggestions, mine });

export async function toursApi(req: Req, res: Res, path: string): Promise<boolean> {
  if (path !== '/api/tours' && !path.startsWith('/api/tours/')) return false;
  const M = req.method || 'GET';
  let x: RegExpMatchArray | null;

  if (M === 'GET' && path === '/api/tours') {
    const me = requireUser(req);
    const mine = tours.filter((t) => t.userId === me.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    json(res, 200, mine.map(listItem));
    return true;
  }

  if (M === 'POST' && path === '/api/tours') {
    const me = requireUser(req);
    const b = await readJson<Record<string, unknown>>(req);
    const input = cleanTourInput(b.tour);
    const now = new Date().toISOString();
    const fields = {
      name: str(b.name) ?? 'Turneul meu',
      performerName: str(b.performerName),
      input,
      suggestions: Array.isArray(b.suggestions) ? b.suggestions.slice(0, 8).map((c) => str(c)).filter((c): c is string => !!c) : [],
      summary: cleanSummary(b.summary, input),
      updatedAt: now,
    };
    const id = str(b.id, 20);
    const own = id ? tours.find((t) => t.id === id && t.userId === me.id) : undefined;
    if (own) {
      json(res, 200, full(tours.update(own.id, fields)!, true));
      return true;
    }
    if (tours.filter((t) => t.userId === me.id).length >= PER_USER) throw new HttpError(422, `Ai deja ${PER_USER} turnee salvate. Șterge din cele vechi.`);
    const t = tours.insert({ id: randomBytes(9).toString('base64url'), userId: me.id, shared: false, createdAt: now, ...fields });
    json(res, 201, full(t, true));
    return true;
  }

  if ((x = path.match(/^\/api\/tours\/([A-Za-z0-9_-]{6,20})(\/share)?$/))) {
    const id = x[1];
    if (M === 'GET' && !x[2]) {
      const me = currentUser(req);
      const t = tours.find((r) => r.id === id);
      if (!t || (t.userId !== me?.id && !t.shared)) throw new HttpError(404, 'Turneul nu există sau nu e trimis.');
      json(res, 200, full(t, t.userId === me?.id));
      return true;
    }
    const me = requireUser(req);
    const t = tours.find((r) => r.id === id && r.userId === me.id);
    if (!t) throw new HttpError(404, 'Turneul nu există.');
    if (M === 'POST' && x[2]) {
      const b = await readJson<{ shared?: unknown }>(req);
      json(res, 200, listItem(tours.update(id, { shared: b.shared === true })!));
      return true;
    }
    if (M === 'DELETE' && !x[2]) {
      tours.remove((r) => r.id === id);
      json(res, 200, { ok: true });
      return true;
    }
  }
  throw new HttpError(404, 'Nu există.');
}
