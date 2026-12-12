import type { Market } from './data/market.js';
import { currentUser, requireAdmin, requireUser, users, type User } from './auth.js';
import { HttpError, json, readJson, type Req, type Res } from './http.js';
import { newId, table } from './store.js';
import { artistProfile } from './engine/artists.js';
import { alertDrafts, SEVERITY_ORDER, type AlertType, type Severity } from './engine/alerts.js';
import { findOpportunities } from './engine/opportunities.js';
import { getPerformer } from './engine/performers.js';
import { artistLive } from './data/artistLive.js';

export interface RosterRow { id: string; userId: string; key: string; addedAt: string }
export interface ClaimRow { id: string; userId: string; key: string; status: 'pending' | 'approved' | 'rejected'; at: string; decidedAt?: string; decidedBy?: string }
export interface AlertRow {
  id: string;
  userId: string;
  key: string;
  artistKey: string;
  artistName: string;
  type: AlertType;
  severity: Severity;
  title: string;
  body: string;
  eventIds: number[];
  url: string | null;
  createdAt: string;
  readAt: string | null;
}

export const roster = table<RosterRow>('roster', 5000, 'refuse');
export const claims = table<ClaimRow>('claims', 5000, 'refuse');
export const alerts = table<AlertRow>('alerts', 20000);
const MAX_ROSTER = 50;
const BASELINE_UNREAD = 5;

/** Performer key from the browser: "a:<id>" or "o:<name>", bounded. */
function keyOf(v: unknown): string {
  const k = typeof v === 'string' ? v.trim().slice(0, 120) : '';
  if (!/^(a:\d{1,9}|o:[a-z0-9&+ ]{2,110})$/.test(k)) throw new HttpError(422, 'Artist necunoscut.');
  return k;
}
function known(m: Market, key: string): string {
  const p = getPerformer(m, key);
  if (!p) throw new HttpError(422, 'Artist necunoscut.');
  return p.name;
}

/** Stores the new alerts of these performers for one user; the first look at a performer is a baseline. */
export function scanAlerts(m: Market, userId: string, keys: string[]): number {
  const mine = alerts.filter((a) => a.userId === userId);
  const seen = new Set(mine.map((a) => a.key));
  const now = new Date().toISOString();
  let n = 0;
  for (const key of keys) {
    const p = getPerformer(m, key);
    if (!p) continue;
    const fresh = alertDrafts(m, key).filter((d) => !seen.has(d.key));
    if (!fresh.length) continue;
    const baseline = !mine.some((a) => a.artistKey === key);
    const order = [...fresh].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
    const loud = new Set(baseline ? order.slice(0, BASELINE_UNREAD).map((d) => d.key) : order.map((d) => d.key));
    for (const d of fresh) {
      alerts.insert({ id: newId(), userId, artistKey: key, artistName: p.name, createdAt: now, readAt: loud.has(d.key) ? null : now, ...d });
      seen.add(d.key);
      n++;
    }
  }
  return n;
}

/** After each data refresh: every user with performers on their list. */
export function scanAllAlerts(m: Market): void {
  const by = new Map<string, string[]>();
  for (const r of roster.all()) by.set(r.userId, [...(by.get(r.userId) ?? []), r.key]);
  let n = 0;
  for (const [u, keys] of by) n += scanAlerts(m, u, keys);
  if (n) console.log(`Alerte noi: ${n}`);
}

const claimOf = (u: User, key: string) => claims.find((c) => c.userId === u.id && c.key === key);
const owns = (u: User | null, key: string) => !!u && (u.role === 'admin' || claimOf(u, key)?.status === 'approved');

/** Routes that read the market: artists, roster, claims, alerts, opportunities. False for other paths. */
export async function marketAccountApi(req: Req, res: Res, path: string, url: URL, m: Market): Promise<boolean> {
  const M = req.method || 'GET';
  let x: RegExpMatchArray | null;

  /* ---------- open to everyone ---------- */
  if (M === 'GET' && path === '/api/opportunities') {
    json(res, 200, findOpportunities(m, { genre: url.searchParams.get('genre')?.slice(0, 30), city: url.searchParams.get('city')?.slice(0, 60) }));
    return true;
  }
  if (M === 'GET' && path === '/api/artist') {
    const key = keyOf(url.searchParams.get('id'));
    const p = artistProfile(m, key);
    if (!p) throw new HttpError(404, 'Artist necunoscut.');
    const u = currentUser(req);
    const onList = !!u && !!roster.find((r) => r.userId === u.id && r.key === key);
    json(res, 200, { ...p, onList, claim: u ? claimOf(u, key)?.status ?? null : null, signedIn: !!u });
    return true;
  }
  if (M === 'GET' && path === '/api/artist/live') {
    const key = keyOf(url.searchParams.get('id'));
    const p = getPerformer(m, key);
    if (!p) throw new HttpError(404, 'Artist necunoscut.');
    if (!key.startsWith('a:')) {
      json(res, 200, { available: false });
      return true;
    }
    const u = currentUser(req);
    const own = owns(u, key);
    const live = await artistLive(Number(key.slice(2)), p.shows.map((s) => ({ id: s.id, day: s.day, past: s.past })), own);
    json(res, 200, { ...live, owns: own, signedIn: !!u });
    return true;
  }

  /* ---------- Artiștii mei ---------- */
  if (path === '/api/roster') {
    const u = requireUser(req);
    if (M === 'GET') {
      const rows = roster.filter((r) => r.userId === u.id).sort((a, b) => a.addedAt.localeCompare(b.addedAt));
      json(res, 200, rows.flatMap((r) => {
        const profile = artistProfile(m, r.key);
        return profile ? [{ rosterId: r.id, addedAt: r.addedAt, claim: claimOf(u, r.key)?.status ?? null, profile }] : [];
      }));
      return true;
    }
    if (M === 'POST') {
      const key = keyOf((await readJson<{ key?: unknown }>(req)).key);
      known(m, key);
      const had = roster.find((r) => r.userId === u.id && r.key === key);
      if (had) {
        json(res, 200, had);
        return true;
      }
      if (roster.filter((r) => r.userId === u.id).length >= MAX_ROSTER) throw new HttpError(422, `Maxim ${MAX_ROSTER} de artiști.`);
      const row = roster.insert({ id: newId(), userId: u.id, key, addedAt: new Date().toISOString() });
      scanAlerts(m, u.id, [key]);
      json(res, 200, row);
      return true;
    }
  }
  if (M === 'DELETE' && (x = path.match(/^\/api\/roster\/([a-z0-9]+)$/))) {
    const u = requireUser(req);
    const id = x[1];
    json(res, roster.remove((r) => r.id === id && r.userId === u.id) ? 200 : 404, {});
    return true;
  }

  /* ---------- "E artistul meu" ---------- */
  if (path === '/api/claims') {
    const u = requireUser(req);
    if (M === 'GET') {
      const rows = (u.role === 'admin' ? claims.all() : claims.filter((c) => c.userId === u.id)).sort((a, b) => b.at.localeCompare(a.at));
      const people = new Map(users.all().map((p) => [p.id, p]));
      json(res, 200, rows.map((c) => ({
        ...c,
        artistName: getPerformer(m, c.key)?.name ?? '—',
        userEmail: people.get(c.userId)?.email ?? '—',
        userName: people.get(c.userId)?.name ?? '',
      })));
      return true;
    }
    if (M === 'POST') {
      const key = keyOf((await readJson<{ key?: unknown }>(req)).key);
      known(m, key);
      const had = claimOf(u, key);
      if (had && had.status !== 'rejected') {
        json(res, 200, had);
        return true;
      }
      if (had) claims.remove((c) => c.id === had.id);
      const now = new Date().toISOString();
      const admin = u.role === 'admin';
      json(res, 200, claims.insert({ id: newId(), userId: u.id, key, status: admin ? 'approved' : 'pending', at: now, ...(admin ? { decidedAt: now, decidedBy: u.id } : {}) }));
      return true;
    }
  }
  if (M === 'POST' && (x = path.match(/^\/api\/claims\/([a-z0-9]+)\/decide$/))) {
    const me = requireAdmin(req);
    const b = await readJson<{ status?: unknown }>(req);
    const row = claims.update(x[1], { status: b.status === 'approved' ? 'approved' : 'rejected', decidedAt: new Date().toISOString(), decidedBy: me.id });
    if (!row) throw new HttpError(404, 'Nu există.');
    json(res, 200, row);
    return true;
  }

  /* ---------- Alerte ---------- */
  if (M === 'GET' && path === '/api/alerts') {
    const u = requireUser(req);
    scanAlerts(m, u.id, roster.filter((r) => r.userId === u.id).map((r) => r.key));
    const mine = alerts.filter((a) => a.userId === u.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])
      .slice(0, 300);
    json(res, 200, { unread: alerts.filter((a) => a.userId === u.id && !a.readAt).length, alerts: mine });
    return true;
  }
  if (M === 'GET' && path === '/api/alerts/count') {
    const u = currentUser(req);
    json(res, 200, { unread: u ? alerts.filter((a) => a.userId === u.id && !a.readAt).length : 0 });
    return true;
  }
  if (M === 'POST' && path === '/api/alerts/read') {
    const u = requireUser(req);
    const b = await readJson<{ ids?: unknown }>(req);
    const only = Array.isArray(b.ids) ? new Set(b.ids.filter((i): i is string => typeof i === 'string').slice(0, 500)) : null;
    const now = new Date().toISOString();
    const read = alerts.updateWhere((a) => a.userId === u.id && !a.readAt && (!only || only.has(a.id)), () => ({ readAt: now }));
    json(res, 200, { read });
    return true;
  }
  return false;
}
