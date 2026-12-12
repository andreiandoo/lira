import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMarket } from '../src/data/market.js';
import { findPerformers } from '../src/engine/performers.js';
import { fitOf, planShow } from '../src/engine/plan.js';
import { addDays, todayRo, weekday } from '../src/engine/text.js';
import { syntheticRecords } from './fixtures.js';

const m = buildMarket(syntheticRecords());
const month = addDays(todayRo(), 75).slice(0, 7);

test('finds artists and the theatre troupe', () => {
  assert.equal(findPerformers(m, 'banda')[0].key, 'a:1');
  const t = findPerformers(m, 'teatrul test')[0];
  assert.equal(t.type, 'trupă');
  assert.equal(t.kind, 'theater');
  assert.equal(findPerformers(m, 'comediant')[0].kind, 'standup');
});

test('concert: rock cities, own city skipped, Brașov boosted by own history', () => {
  const r = planShow(m, { performer: 'a:1', month, nCities: 3 });
  assert.equal(r.anchor.kind, 'concert');
  assert.equal(r.anchor.bucket, 'rock');
  assert.equal(r.chosen.length, 3);
  assert.ok(!r.chosen.includes('iasi'), 'Iași has an announced show of the band within ±90 days');
  assert.equal(r.chosen[0], 'brasov');
  assert.ok(r.caveats.some((c) => c.includes('Iași')));
  for (const s of r.schedule) if (s.day) assert.ok([5, 6].includes(weekday(s.day)));
  assert.equal(new Set(r.schedule.map((s) => s.day)).size, r.schedule.length);
});

test('stand-up: comparables are stand-up shows, Sibiu first', () => {
  const r = planShow(m, { performer: 'a:3', month, nCities: 2 });
  assert.equal(r.anchor.kind, 'standup');
  assert.equal(r.chosen[0], 'sibiu');
  assert.ok(Object.keys(r.evidence).every((id) => ['standup'].includes(r.evidence[Number(id)].kind)));
});

test('theatre: a troupe has no own shows in comparables, București first', () => {
  const r = planShow(m, { kind: 'theater', month, nCities: 2 });
  assert.equal(r.chosen[0], 'bucuresti');
  assert.ok(r.prices.recommendation);
});

test('cities given by name are kept in order', () => {
  const r = planShow(m, { performer: 'a:1', month, cities: ['Sibiu', 'cluj-napoca'] });
  assert.deepEqual(r.chosen, ['sibiu', 'cluj napoca']);
});

test('region filter', () => {
  const r = planShow(m, { performer: 'a:1', month, region: 'banat' });
  assert.deepEqual(r.chosen, ['timisoara']);
  assert.ok(r.caveats.some((c) => c.startsWith('În Banat am găsit doar 1 oraș')));
});

test('hall fit', () => {
  assert.equal(fitOf(450, 400), 'potrivită');
  assert.equal(fitOf(200, 400), 'mică');
  assert.equal(fitOf(1500, 400), 'mare');
  assert.equal(fitOf(null, 400), 'necunoscut');
});
