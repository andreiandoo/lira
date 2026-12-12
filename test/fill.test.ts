import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Show } from '../src/data/market.js';
import { formulaFill } from '../src/engine/fill.js';
import { forecastShows } from '../src/data/forecast.js';

const show = (id: number, cityKey: string, fill: number, venue = 1): Show => ({ id, cityKey, fill, day: '2026-01-10', venue: { id: venue } } as unknown as Show);

test('hall first, then city, then country; own fill blended in', () => {
  const comps = [show(1, 'cluj', 0.9), show(2, 'cluj', 0.8), show(3, 'cluj', 0.7), show(4, 'iasi', 0.3, 2), show(5, 'iasi', 0.2, 2)];
  const v = formulaFill(comps, [], 'cluj', 1, '2026-06-01', 'Cluj', 'concerte');
  assert.equal(v.fill, 0.8);
  assert.match(v.factors[0], /aceeași sală/);
  const n = formulaFill(comps, [], 'iasi', 9, '2026-06-01', 'Iași', 'concerte');
  assert.equal(n.fill, 0.7);
  assert.match(n.factors[0], /puține date în Iași \(2\)/);
  const o = formulaFill(comps, [show(10, 'x', 0.4), show(11, 'x', 0.6)], 'cluj', 1, '2026-06-01', 'Cluj', 'concerte');
  assert.equal(o.fill, 0.65);
  assert.equal(o.source, 'formula');
});

test('no forecast API configured: null, the caller falls back', async () => {
  assert.equal(await forecastShows([{ day: '2027-01-01', city: 'Cluj', venue_id: null, artist_ids: [], bucket: null, capacity: null }]), null);
});
