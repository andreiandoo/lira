import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { buildMarket } from '../src/data/market.js';
import { readRecords } from '../src/data/read.js';
import { regionIn, regionOfCity } from '../src/engine/regions.js';
import { norm, dayLabel, median } from '../src/engine/text.js';
import { syntheticRecords } from './fixtures.js';

test('norm folds diacritics and punctuation', () => {
  assert.equal(norm('Cluj-Napoca'), 'cluj napoca');
  assert.equal(norm('Târgu Mureș'), 'targu mures');
  assert.equal(norm('Ştefan Bănică'), 'stefan banica');
});

test('dayLabel and median', () => {
  assert.equal(dayLabel('2027-09-03'), 'vin 3 sep');
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([]), null);
});

test('NDJSON reader skips bad lines', async () => {
  const { records, bad } = await readRecords(Readable.from(['{"t":"meta"}\n', 'nope\n', '{"x":1}\n']), false);
  assert.equal(records.length, 1);
  assert.equal(bad, 2);
});

test('market from the synthetic fixture', () => {
  const m = buildMarket(syntheticRecords());
  assert.ok(m.shows.length > 100);
  assert.equal(m.cities.get('cluj napoca'), 'Cluj-Napoca');
  const theatre = m.shows.filter((s) => s.kind === 'theater');
  assert.ok(theatre.length > 0 && theatre.every((s) => !s.music && s.organizer === 'Teatrul Test'));
  assert.ok(m.shows.every((s) => s.capacity !== null));
  assert.deepEqual(m.shows.find((s) => s.artistIds.includes(1))!.prices.standard, [115]);
});

test('regions', () => {
  const m = buildMarket(syntheticRecords());
  assert.equal(regionIn('turneu prin Ardeal')?.key, 'ardeal');
  assert.equal(regionIn('ceva la mare')?.key, 'dobrogea');
  assert.equal(regionOfCity(m, 'timisoara'), 'banat');
  assert.equal(regionOfCity(m, 'cluj napoca'), 'ardeal');
});
