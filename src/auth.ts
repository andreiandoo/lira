import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { HttpError, type Req, type Res } from './http.js';
import { newId, table } from './store.js';

export type Role = 'admin' | 'user';
export type Kind = 'artist' | 'agentie' | 'organizator' | 'altul';
const KINDS: Kind[] = ['artist', 'agentie', 'organizator', 'altul'];

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  kind: Kind;
  passwordHash: string;
  createdAt: string;
  lastLoginAt?: string;
  disabled?: boolean;
}

interface Session {
  id: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export const users = table<User>('users', 1000, 'refuse');
const sessions = table<Session>('sessions', 5000);

const SESSION_DAYS = 30;
const COOKIE = 'lira_sess';
const MIN_PW = 10;
const PW_CHARS = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const normEmail = (e: unknown) => String(e ?? '').trim().toLowerCase();
const validEmail = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) && e.length <= 200;

export function hashPassword(pw: string): string {
  const salt = randomBytes(16).toString('hex');
  return `scrypt$${salt}$${scryptSync(pw, salt, 64).toString('hex')}`;
}
export function checkPassword(pw: string, stored: string): boolean {
  const [alg, salt, hex] = stored.split('$');
  if (alg !== 'scrypt' || !salt || !hex) return false;
  const want = Buffer.from(hex, 'hex');
  const got = scryptSync(pw, salt, want.length);
  return want.length === got.length && timingSafeEqual(want, got);
}
export function generatePassword(): string {
  const b = randomBytes(14);
  return [...b].map((x) => PW_CHARS[x % PW_CHARS.length]).join('');
}

export function publicUser(u: User) {
  return { id: u.id, email: u.email, name: u.name, role: u.role, kind: u.kind, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt ?? null, disabled: !!u.disabled };
}
export type PublicUser = ReturnType<typeof publicUser>;

export function createUser(input: { email: unknown; name?: unknown; role?: unknown; kind?: unknown; password?: string }): { user: User; password: string } {
  const email = normEmail(input.email);
  if (!validEmail(email)) throw new HttpError(422, 'Email invalid.');
  if (users.find((u) => u.email === email)) throw new HttpError(422, 'Există deja un cont cu acest email.');
  const password = input.password ?? generatePassword();
  if (password.length < MIN_PW) throw new HttpError(422, 'Parola trebuie să aibă cel puțin 10 caractere.');
  const name = String(input.name ?? '').trim().slice(0, 80) || email;
  const user: User = {
    id: newId(),
    email,
    name,
    role: input.role === 'admin' ? 'admin' : 'user',
    kind: KINDS.includes(input.kind as Kind) ? (input.kind as Kind) : 'altul',
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };
  users.insert(user);
  return { user, password };
}

/* ---------- failed logins: 8 per email or per IP in 15 minutes ---------- */
const FAIL_WINDOW = 15 * 60_000;
const FAIL_MAX = 8;
const fails = new Map<string, number[]>();
function failCount(key: string, now: number): number {
  const xs = (fails.get(key) ?? []).filter((t) => now - t < FAIL_WINDOW);
  fails.set(key, xs);
  return xs.length;
}
function failNote(key: string, now: number) { fails.set(key, [...(fails.get(key) ?? []), now]); }

export function login(emailIn: unknown, password: unknown, ip: string): { user: User; token: string } {
  const now = Date.now();
  const email = normEmail(emailIn);
  if (failCount('e:' + email, now) >= FAIL_MAX || failCount('i:' + ip, now) >= FAIL_MAX)
    throw new HttpError(429, 'Prea multe încercări. Mai încearcă peste 15 minute.');
  const u = users.find((x) => x.email === email);
  if (!u || u.disabled || typeof password !== 'string' || !checkPassword(password, u.passwordHash)) {
    failNote('e:' + email, now);
    failNote('i:' + ip, now);
    throw new HttpError(401, 'Email sau parolă greșite.');
  }
  const iso = new Date(now).toISOString();
  sessions.remove((s) => s.expiresAt < iso);
  const token = randomBytes(32).toString('hex');
  sessions.insert({ id: token, userId: u.id, createdAt: iso, expiresAt: new Date(now + SESSION_DAYS * 864e5).toISOString() });
  users.update(u.id, { lastLoginAt: iso });
  return { user: u, token };
}

export function tokenOf(req: Req): string | null {
  const m = String(req.headers.cookie ?? '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`));
  return m ? m[1] : null;
}

export function currentUser(req: Req): User | null {
  const token = tokenOf(req);
  if (!token) return null;
  const s = sessions.find((x) => x.id === token);
  if (!s || s.expiresAt < new Date().toISOString()) return null;
  const u = users.find((x) => x.id === s.userId);
  return u && !u.disabled ? u : null;
}

export function setSessionCookie(req: Req, res: Res, token: string): void {
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`);
}

export function logout(req: Req, res: Res): void {
  const token = tokenOf(req);
  if (token) sessions.remove((s) => s.id === token);
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

export function changePassword(u: User, req: Req, current: unknown, next: unknown): void {
  if (typeof current !== 'string' || !checkPassword(current, u.passwordHash)) throw new HttpError(422, 'Parola actuală nu e corectă.');
  if (typeof next !== 'string' || next.length < MIN_PW) throw new HttpError(422, 'Parola nouă trebuie să aibă cel puțin 10 caractere.');
  if (next === current) throw new HttpError(422, 'Parola nouă e la fel ca cea actuală.');
  users.update(u.id, { passwordHash: hashPassword(next) });
  const keep = tokenOf(req);
  sessions.remove((s) => s.userId === u.id && s.id !== keep);
}

export function resetPassword(id: string): string {
  const u = users.find((x) => x.id === id);
  if (!u) throw new HttpError(404, 'Nu există.');
  const password = generatePassword();
  users.update(id, { passwordHash: hashPassword(password) });
  sessions.remove((s) => s.userId === id);
  return password;
}

export function setDisabled(me: User, id: string, disabled: boolean): User {
  if (me.id === id) throw new HttpError(422, 'Nu îți poți dezactiva propriul cont.');
  const u = users.update(id, { disabled });
  if (!u) throw new HttpError(404, 'Nu există.');
  return u;
}

export function requireUser(req: Req): User {
  const u = currentUser(req);
  if (!u) throw new HttpError(401, 'Intră în cont.');
  return u;
}
export function requireAdmin(req: Req): User {
  const u = requireUser(req);
  if (u.role !== 'admin') throw new HttpError(403, 'Doar pentru administratori.');
  return u;
}
