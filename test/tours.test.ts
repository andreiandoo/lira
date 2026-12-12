import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'lira-tours-'));
const auth = await import('../src/auth.js');
const { toursApi } = await import('../src/toursApi.js');
const { importContacts, venueContacts } = await import('../src/adminApi.js');

/** A request/response pair good enough for the route handlers. */
function call(method: string, path: string, token: string | null, body?: unknown) {
  const req = Object.assign(Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]), {
    method,
    url: path,
    headers: { ...(token ? { cookie: `lira_sess=${token}` } : {}), 'content-type': 'application/json' },
    socket: { remoteAddress: '127.0.0.1' },
  });
  const out = { status: 0, body: null as unknown };
  const res = { writeHead: (s: number) => { out.status = s; }, end: (d: string) => { out.body = JSON.parse(d); }, setHeader: () => {} };
  return toursApi(req as never, res as never, path).then(() => out, (e: { status: number; message: string }) => ({ status: e.status, body: { error: e.message } }));
}

const mk = (email: string) => {
  const { password } = auth.createUser({ email, name: email });
  return auth.login(email, password, '1.2.3.4').token;
};

test('tours: save, list, share, open by link, delete; only the owner can change it', async () => {
  const a = mk('a@lira.test');
  const b = mk('b@lira.test');
  const tour = { stops: [{ city: 'Cluj-Napoca' }, { city: 'Iași', venueId: 12 }], kind: 'concert', settings: { people: 4 } };

  assert.equal((await call('POST', '/api/tours', null, { tour })).status, 401, 'saving needs an account');
  const saved = await call('POST', '/api/tours', a, { name: 'Primăvară', tour, summary: { shows: 2, km: 900, tickets: 500, profit: 1200 } });
  assert.equal(saved.status, 201);
  const id = (saved.body as { id: string }).id;
  assert.match(id, /^[A-Za-z0-9_-]{12}$/);

  const upd = await call('POST', '/api/tours', a, { id, name: 'Primăvară 2', tour });
  assert.equal((upd.body as { id: string; name: string }).id, id, 'same id updates in place');
  assert.equal((await call('GET', '/api/tours', a)).body instanceof Array && ((await call('GET', '/api/tours', a)).body as unknown[]).length, 1);
  assert.deepEqual((await call('GET', '/api/tours', b)).body, [], 'another account sees none');

  assert.equal((await call('GET', '/api/tours/' + id, null)).status, 404, 'not shared yet');
  assert.equal((await call('POST', `/api/tours/${id}/share`, b, { shared: true })).status, 404, 'only the owner shares');
  await call('POST', `/api/tours/${id}/share`, a, { shared: true });
  const open = await call('GET', '/api/tours/' + id, null);
  assert.equal(open.status, 200);
  assert.equal((open.body as { mine: boolean }).mine, false);
  assert.equal((open.body as { input: { stops: unknown[] } }).input.stops.length, 2);

  assert.equal((await call('DELETE', '/api/tours/' + id, b)).status, 404, 'only the owner deletes');
  const bs = await call('POST', '/api/tours', b, { id, name: 'furat', tour });
  assert.notEqual((bs.body as { id: string }).id, id, 'saving with someone else\'s id makes a new tour');
  assert.equal((await call('DELETE', '/api/tours/' + id, a)).status, 200);
  assert.equal((await call('GET', '/api/tours/' + id, null)).status, 404);
});

test('hall contacts: import cleans values and keeps contacts typed by an admin', () => {
  venueContacts.insert({ id: '7', venueId: 7, person: 'Ana', phone: null, email: null, website: null, facebook: null, instagram: null, source: 'admin', by: 'x', at: '' });
  const r = importContacts([
    { id: 1, phone: '+40 721 000 000', email: 'BOOKING@Sala.ro', website: 'sala.ro' },
    { id: 2, website: 'javascript:alert(1)', email: 'nu-e-email' },
    { id: 7, phone: '0700000000' },
    { id: 'x' },
  ], 'test');
  assert.equal(r.imported, 1);
  assert.equal(r.empty, 1, 'bad url and bad email are dropped, nothing left');
  assert.equal(r.unknown, 1);
  const c = venueContacts.find((x) => x.venueId === 1)!;
  assert.equal(c.email, 'booking@sala.ro');
  assert.equal(c.website, 'https://sala.ro/');
  assert.equal(venueContacts.find((x) => x.venueId === 7)!.phone, null, 'manual contact untouched');
});
