import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanTourInput } from '../src/tourInput.js';

test('tour input keeps known fields only and bounds every number', () => {
  const t = cleanTourInput({
    performer: 'a:1',
    stops: [{ city: 'Cluj', day: '2027-13-01', tickets: -5, price: 1e9, evil: '<script>' }, { city: '' }, ...Array(40).fill({ city: 'Iași' })],
    settings: { people: 9999, taxes: { vatRate: 99, eventKind: 'rm -rf' }, __proto__: { polluted: true } },
    extra: 'x',
  });
  assert.equal(t.stops.length, 19);
  assert.equal(t.stops[0].day, undefined);
  assert.equal(t.stops[0].tickets, 0);
  assert.equal(t.stops[0].price, 10_000);
  assert.ok(!('evil' in t.stops[0]));
  assert.equal(t.settings!.people, 200);
  assert.equal(t.settings!.taxes!.vatRate, 30);
  assert.equal(t.settings!.taxes!.eventKind, undefined);
  assert.ok(!('extra' in t));
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
});

test('no cities: 400', () => {
  assert.throws(() => cleanTourInput({ stops: [] }), /cel puțin un oraș/);
  assert.throws(() => cleanTourInput('nope'), /cel puțin un oraș/);
});
