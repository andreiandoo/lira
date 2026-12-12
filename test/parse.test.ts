import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMarket } from '../src/data/market.js';
import { monthIn, parseRequest } from '../src/nl/parse.js';
import { syntheticRecords } from './fixtures.js';

const m = buildMarket(syntheticRecords());
const today = '2026-12-05';

test('months, "mai" as a month only after in/luna/din', () => {
  assert.equal(monthIn('Banda Test, martie', today).month, '2027-03');
  assert.equal(monthIn('în mai', today).month, '2027-05');
  assert.equal(monthIn('vreau mai multe concerte', today).month, null);
  assert.equal(monthIn('decembrie', today).month, '2026-12');
  assert.equal(monthIn('aprilie 2028', today).month, '2028-04');
});

test('seasons', () => {
  assert.deepEqual(monthIn('primăvara viitoare', today), { month: '2027-03', season: true });
  assert.equal(monthIn('la vară', '2026-03-01').month, '2026-06');
  assert.equal(monthIn('iarna', today).month, '2026-12');
});

test('performer, tour size and cities', () => {
  const p = parseRequest(m, 'Banda Test, septembrie, turneu de 4 orașe', today);
  assert.equal(p.input?.performer, 'a:1');
  assert.equal(p.input?.nCities, 4);
  const c = parseRequest(m, 'Banda Test în Cluj și Iași, martie', today);
  assert.deepEqual(c.input?.cities, ['cluj napoca', 'iasi']);
});

test('troupe, stand-up and genre without a performer', () => {
  assert.equal(parseRequest(m, 'Teatrul Test, octombrie', today).input?.performer, 'o:teatrul test');
  assert.equal(parseRequest(m, 'stand-up în aprilie', today).input?.kind, 'standup');
  const r = parseRequest(m, 'concert rock prin Ardeal în aprilie, trei orașe', today);
  assert.equal(r.input?.genre, 'rock');
  assert.equal(r.input?.region, 'ardeal');
  assert.equal(r.input?.nCities, 3);
});

test('named cities beat the region; missing month is reported', () => {
  assert.equal(parseRequest(m, 'rock în Sibiu, prin Ardeal, martie', today).input?.region, undefined);
  const p = parseRequest(m, 'Banda Test turneu', today);
  assert.equal(p.input, null);
  assert.deepEqual(p.missing, ['luna']);
});

test('Claude fills only the gaps, validated on data', async () => {
  const { completeWith } = await import('../src/nl/parse.js');
  const p = parseRequest(m, 'vreau ceva frumos', today);
  const r = completeWith(m, p, { performer: 'Trupa Care Nu Exista', kind: null, genre: 'rock', month: '2027-05', cities: ['București', 'Atlantida'], n_cities: 2, region: null });
  assert.equal(r.input?.month, '2027-05');
  assert.equal(r.input?.genre, 'rock');
  assert.equal(r.input?.performer, undefined);
  assert.deepEqual(r.input?.cities, ['bucuresti']);
  assert.ok(r.understood.every((l) => l.endsWith('(AI)')));
  const k = completeWith(m, parseRequest(m, 'concert rock în aprilie 2027', today), { performer: null, kind: null, genre: 'jazz', month: '2027-09', cities: [], n_cities: null, region: null });
  assert.equal(k.input?.month, '2027-04');
  assert.equal(k.input?.genre, 'rock');
});
