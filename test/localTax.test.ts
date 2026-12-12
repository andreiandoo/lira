import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildTaxIndex, showTaxFor } from '../src/data/localTax.js';

// Invented rows in the registry's shape.
const t = buildTaxIndex([
  { city: 'Bacău', tax_rate: '0.50' },
  { city: 'Sector 1', tax_rate: '2.00' },
  { city: 'Sector 2', tax_rate: '2.00' },
  { city: 'Sector 3', tax_rate: '1.00' },
  { city: 'Bistriţa', tax_rate: '2.00' },
  { commune: 'Comuna Costinești', tax_rate: 1 },
  { city: 'Oradea', tax_rate: '0.00' },
  { city: 'Oradea', tax_rate: '3.00' },
  { city: 'Nicăieri', tax_rate: '45' },
]);

test('registry: first line wins, sectors become București, prefixes dropped', () => {
  assert.equal(showTaxFor('Bacău', null, 2, t).pct, 0.5);
  assert.equal(showTaxFor('București', null, 2, t).pct, 2);
  assert.equal(showTaxFor('Bistrița', null, 2, t).pct, 2);
  assert.equal(showTaxFor('Costinești', null, 2, t).pct, 1);
  assert.equal(showTaxFor('Oradea', null, 2, t).pct, 0);
  assert.match(showTaxFor('Oradea', null, 2, t).source, /registrul/);
});

test('order: yours, registry, known rate, default', () => {
  assert.deepEqual(showTaxFor('Bacău', 3, 2, t), { pct: 3, source: 'pus de tine' });
  assert.equal(showTaxFor('Timișoara', null, 2, t).pct, 0);
  assert.deepEqual(showTaxFor('Nicăieri', null, 2, t), { pct: 2, source: 'cota implicită din setări' });
});
