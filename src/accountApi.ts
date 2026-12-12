import {
  changePassword, createUser, currentUser, login, logout, publicUser, requireAdmin, requireUser, resetPassword, setDisabled, setSessionCookie, users, type User,
} from './auth.js';
import { clientIp, HttpError, json, readJson, type Req, type Res } from './http.js';
import { newId, table } from './store.js';

export interface HistoryRow {
  id: string;
  userId: string;
  at: string;
  q: string;
  understood: string[];
  artist: string | null;
  month: string | null;
  cities: string[];
  price: string | null;
}
export const history = table<HistoryRow>('history', 20000);

/** Writes one question to the asker's history (only for signed-in users). */
export function recordAsk(req: Req, q: string, r: { understood?: { label?: string; value?: string }[] | string[]; result?: unknown }): void {
  const u = currentUser(req);
  const x = r.result as { month?: string; performer?: { name?: string } | null; chosen?: string[]; cities?: { key: string; city: string }[]; prices?: { recommendation?: { low: number; high: number } | null } } | null;
  if (!u || !x) return;
  const names = new Map((x.cities ?? []).map((c) => [c.key, c.city]));
  const rec = x.prices?.recommendation;
  history.insert({
    id: newId(),
    userId: u.id,
    at: new Date().toISOString(),
    q: q.slice(0, 300),
    understood: (r.understood ?? []).map((c) => (typeof c === 'string' ? c : `${c.label ?? ''}: ${c.value ?? ''}`)).slice(0, 12),
    artist: x.performer?.name ?? null,
    month: x.month ?? null,
    cities: (x.chosen ?? []).map((k) => names.get(k) ?? k),
    price: rec ? `${rec.low}–${rec.high} lei` : null,
  });
}

const ID = '([a-z0-9]+)';

/** Account, admin and history routes. Returns false when the path is not one of them. */
export async function accountApi(req: Req, res: Res, path: string): Promise<boolean> {
  const M = req.method || 'GET';
  let m: RegExpMatchArray | null;

  if (M === 'POST' && path === '/api/login') {
    const b = await readJson<{ email?: unknown; password?: unknown }>(req);
    try {
      const { user, token } = login(b.email, b.password, clientIp(req));
      setSessionCookie(req, res, token);
      json(res, 200, publicUser(user));
    } catch (e) {
      const he = e instanceof HttpError ? e : new HttpError(401, 'Email sau parolă greșite.');
      json(res, he.status === 429 ? 429 : 401, { error: he.message });
    }
    return true;
  }
  if (M === 'POST' && path === '/api/logout') {
    logout(req, res);
    json(res, 200, {});
    return true;
  }
  if (M === 'GET' && path === '/api/me') {
    const u = currentUser(req);
    json(res, 200, u ? publicUser(u) : null);
    return true;
  }
  if (M === 'POST' && path === '/api/me/password') {
    const u = requireUser(req);
    const b = await readJson<{ current?: unknown; next?: unknown }>(req);
    changePassword(u, req, b.current, b.next);
    json(res, 200, {});
    return true;
  }

  /* ---------- history ---------- */
  if (path === '/api/history') {
    const u = requireUser(req);
    if (M === 'GET') {
      json(res, 200, history.filter((h) => h.userId === u.id).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 200));
      return true;
    }
    if (M === 'DELETE') {
      history.remove((h) => h.userId === u.id);
      json(res, 200, {});
      return true;
    }
  }
  if (M === 'DELETE' && (m = path.match(new RegExp(`^/api/history/${ID}$`)))) {
    const u = requireUser(req);
    const id = m[1];
    const n = history.remove((h) => h.id === id && h.userId === u.id);
    json(res, n ? 200 : 404, {});
    return true;
  }

  /* ---------- users (admin) ---------- */
  if (path === '/api/users') {
    requireAdmin(req);
    if (M === 'GET') {
      json(res, 200, users.all().map(publicUser).sort((a, b) => a.email.localeCompare(b.email)));
      return true;
    }
    if (M === 'POST') {
      const b = await readJson<{ email?: unknown; name?: unknown; role?: unknown; kind?: unknown }>(req);
      const { user, password } = createUser({ email: b.email, name: b.name, role: b.role, kind: b.kind });
      json(res, 200, { user: publicUser(user), password });
      return true;
    }
  }
  if (M === 'POST' && (m = path.match(new RegExp(`^/api/users/${ID}/(reset|disable|enable)$`)))) {
    const me = requireAdmin(req);
    const [, id, act] = m;
    if (act === 'reset') json(res, 200, { password: resetPassword(id) });
    else json(res, 200, publicUser(setDisabled(me, id, act === 'disable') as User));
    return true;
  }
  return false;
}
