import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildMarket } from '../src/data/market.js';
import { syntheticRecords } from './fixtures.js';

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'lira-ins-'));
const { artistProfile } = await import('../src/engine/artists.js');
const { findOpportunities, cheapest } = await import('../src/engine/opportunities.js');
const { alertDrafts } = await import('../src/engine/alerts.js');
const { salesCurve } = await import('../src/data/artistLive.js');
const { scanAlerts, alerts, roster } = await import('../src/marketApi.js');

const m = buildMarket(syntheticRecords());

test('artist profile: counts match the shows, samples next to medians', () => {
  const p = artistProfile(m, 'a:1')!;
  assert.equal(p.name, 'Banda Test');
  assert.equal(p.upcoming, p.upcomingList.length);
  assert.ok(p.pastList.every((e) => e.day < m.today));
  assert.ok(p.upcomingList.every((e) => e.day >= m.today));
  assert.ok(p.fillSample >= 0 && (p.medianFill === null) === (p.fillSample === 0));
  assert.ok(p.topCities.length <= 5);
  assert.equal(artistProfile(m, 'a:999'), null);
});

test('opportunities: lists bounded and sorted, filters honoured', () => {
  const o = findOpportunities(m);
  for (const l of [o.hot, o.atRisk, o.underpriced, o.overpriced]) assert.ok(l.length <= 12);
  assert.ok(o.gaps.length <= 15);
  for (let i = 1; i < o.hot.length; i++) assert.ok(o.hot[i - 1].perDay! >= o.hot[i].perDay!);
  for (const e of o.atRisk) assert.ok(e.fill! > 0.05 && e.fill! < 0.45 && e.daysTo <= 21);
  for (const e of o.underpriced) assert.ok(e.index < 75);
  for (const e of o.overpriced) assert.ok(e.index > 135);
  for (const g of o.gaps) assert.ok(g.fill >= 0.5 && g.past >= 5);
  const rock = findOpportunities(m, { genre: 'rock', city: 'Cluj-Napoca' });
  for (const e of [...rock.hot, ...rock.atRisk]) assert.equal(e.city, 'Cluj-Napoca');
  assert.ok(o.filters.genres.length >= 1 && o.filters.cities.length >= 1);
});

test('cheapest: standard first, placeholders under 20 lei ignored', () => {
  const s = { ...m.shows[0], prices: { standard: [10, 80, 60], vip: [40] } };
  assert.equal(cheapest(s), 60);
  assert.equal(cheapest({ ...s, prices: { child: [15, 30] } }), 30);
  assert.equal(cheapest({ ...s, prices: {} }), null);
});

test('alerts: stable keys, own shows only in the future, first look is a baseline', () => {
  const d = alertDrafts(m, 'a:1');
  assert.equal(new Set(d.map((a) => a.key)).size, d.length);
  for (const a of d) assert.ok(a.title && a.body && !a.body.includes('undefined') && !a.body.includes('NaN'));
  const n1 = scanAlerts(m, 'u1', ['a:1']);
  assert.equal(n1, d.length);
  const mine = alerts.filter((a) => a.userId === 'u1');
  assert.ok(mine.filter((a) => !a.readAt).length <= 5, 'only the top 5 are unread on the first look');
  assert.equal(scanAlerts(m, 'u1', ['a:1']), 0, 'the same situation is not sent twice');
  assert.equal(roster.all().length, 0);
});

test('sales curve: share of final tickets N days before, needs two shows', () => {
  const day = new Map([[1, '2026-06-30'], [2, '2026-07-31']]);
  const rows = [
    { event_id: 1, d: '2026-05-01', sold: 50 }, { event_id: 1, d: '2026-06-25', sold: 50 },
    { event_id: 2, d: '2026-06-01', sold: 50 }, { event_id: 2, d: '2026-07-28', sold: 50 },
  ];
  const { curve, shows } = salesCurve(rows, day);
  assert.equal(shows, 2);
  assert.equal(curve.find((c) => c.days === 30)!.share, 0.5);
  assert.equal(curve.find((c) => c.days === 1)!.share, 1);
  assert.deepEqual(salesCurve(rows.slice(0, 2), day).curve, []);
});
