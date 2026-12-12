import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'lira-auth-'));
const { table, storeDir } = await import('../src/store.js');
const auth = await import('../src/auth.js');

const req = (token?: string) => ({ headers: token ? { cookie: `lira_sess=${token}` } : {} }) as never;

test('store: insert, update, remove, survives a reload from disk', () => {
  const t = table<{ id: string; n: number }>('t1', 3);
  t.insert({ id: 'a', n: 1 });
  t.insert({ id: 'b', n: 2 });
  t.update('a', { n: 5 });
  assert.equal(t.find((r) => r.id === 'a')?.n, 5);
  assert.equal(t.remove((r) => r.id === 'b'), 1);
  const disk = JSON.parse(readFileSync(join(storeDir(), 't1.json'), 'utf8'));
  assert.deepEqual(disk, [{ id: 'a', n: 5 }]);
});

test('store: cap is enforced', () => {
  const t = table<{ id: string }>('t2', 2);
  t.insert({ id: 'a' });
  t.insert({ id: 'b' });
  t.insert({ id: 'c' });
  assert.deepEqual(t.all().map((r) => r.id), ['b', 'c'], 'logs drop the oldest');
  const u = table<{ id: string }>('t2u', 1, 'refuse');
  u.insert({ id: 'a' });
  assert.throws(() => u.insert({ id: 'b' }), 'accounts are never dropped');
});

test('store: a broken file comes back from the daily backup', () => {
  const t = table<{ id: string }>('t3', 10);
  t.insert({ id: 'x' });
  const old = join(storeDir(), 'backups', '2026-01-01');
  mkdirSync(old, { recursive: true });
  writeFileSync(join(old, 't3.json'), '[{"id":"x"}]');
  writeFileSync(join(storeDir(), 't3.json'), '{ not json');
  const again = table<{ id: string }>('t3', 10);
  assert.deepEqual(again.all().map((r) => r.id), ['x']);
  assert.ok(readdirSync(storeDir()).some((f) => f.startsWith('t3.json.corrupt-')), 'the broken file is kept aside');
});

test('passwords: hashed with a salt, checked, never stored plain', () => {
  const h1 = auth.hashPassword('o parolă bună 123');
  const h2 = auth.hashPassword('o parolă bună 123');
  assert.notEqual(h1, h2);
  assert.ok(auth.checkPassword('o parolă bună 123', h1));
  assert.ok(!auth.checkPassword('alta', h1));
  assert.ok(!h1.includes('bună'));
  assert.equal(auth.generatePassword().length, 14);
});

test('accounts: create, sign in, session, wrong password, limiter', () => {
  const { user, password } = auth.createUser({ email: ' Ana@Exemplu.RO ', name: 'Ana', kind: 'artist' });
  assert.equal(user.email, 'ana@exemplu.ro');
  assert.equal(user.role, 'user');
  assert.throws(() => auth.createUser({ email: 'ana@exemplu.ro' }), /există/i);
  assert.throws(() => auth.createUser({ email: 'nu-e-email' }));
  assert.ok(!('passwordHash' in auth.publicUser(user)));

  const { token } = auth.login('ana@exemplu.ro', password, '1.1.1.1');
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.equal(auth.currentUser(req(token))?.id, user.id);
  assert.equal(auth.currentUser(req('0'.repeat(64))), null);
  assert.throws(() => auth.requireAdmin(req(token)), (e: { status: number }) => e.status === 403);

  for (let i = 0; i < 8; i++) assert.throws(() => auth.login('ana@exemplu.ro', 'greșit', '2.2.2.2'), (e: { status: number }) => e.status === 401);
  assert.throws(() => auth.login('ana@exemplu.ro', password, '3.3.3.3'), (e: { status: number }) => e.status === 429);
});

test('accounts: password change closes the other sessions, reset and disable lock out', () => {
  const { user, password } = auth.createUser({ email: 'bogdan@exemplu.ro', role: 'admin' });
  const a = auth.login('bogdan@exemplu.ro', password, '4.4.4.4').token;
  const b = auth.login('bogdan@exemplu.ro', password, '4.4.4.4').token;
  auth.changePassword(user, req(a), password, 'parola-noua-lunga');
  assert.ok(auth.currentUser(req(a)));
  assert.equal(auth.currentUser(req(b)), null);
  assert.throws(() => auth.changePassword(user, req(a), 'greșit', 'altceva-lung-123'));

  const other = auth.createUser({ email: 'carmen@exemplu.ro' });
  const t = auth.login('carmen@exemplu.ro', other.password, '5.5.5.5').token;
  const fresh = auth.resetPassword(other.user.id);
  assert.equal(auth.currentUser(req(t)), null);
  assert.ok(auth.login('carmen@exemplu.ro', fresh, '5.5.5.5'));
  auth.setDisabled(user, other.user.id, true);
  assert.throws(() => auth.login('carmen@exemplu.ro', fresh, '5.5.5.5'));
  assert.throws(() => auth.setDisabled(user, user.id, true), 'an admin cannot switch themselves off');
});
