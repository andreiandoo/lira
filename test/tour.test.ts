import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildMarket } from '../src/data/market.js';
import { addDays, todayRo, weekday } from '../src/engine/text.js';
import { planTour } from '../src/engine/tour.js';
import { syntheticRecords } from './fixtures.js';

const m = buildMarket(syntheticRecords());
const start = addDays(todayRo(), 60);

test('concert tour: ordered from home, weekend dates, halls, money adds up', async () => {
  const t = await planTour(m, { performer: 'a:1', start, stops: [{ city: 'Timișoara' }, { city: 'Brașov' }, { city: 'Cluj-Napoca' }] });
  assert.equal(t.kind, 'concert');
  assert.deepEqual(t.stops.map((s) => s.city), ['Brașov', 'Cluj-Napoca', 'Timișoara']);
  for (const s of t.stops) {
    assert.ok([5, 6].includes(s.weekday), s.day);
    assert.ok(s.venue.capacity);
    assert.equal(s.fillSource, 'formula');
    assert.equal(s.cost.total, s.cost.fuel + s.cost.accommodation + s.cost.perDiem + s.cost.production + s.cost.artistFee + s.cost.extra);
    assert.equal(s.profit, s.revenue - s.cost.total);
  }
  assert.ok(t.stops[0].legKm > 0, 'from București');
  assert.ok(t.stops.at(-1)!.returnKm > 0, 'back home');
  assert.equal(t.totals.profit, t.totals.revenue - t.totals.cost);
  assert.ok(t.caveats.some((c) => c.includes('formula simplă')));
});

test('your price, your date and a percent deal', async () => {
  const day = addDays(start, 10);
  const t = await planTour(m, {
    performer: 'a:1',
    start,
    stops: [{ city: 'Sibiu', day, tickets: 200, venueCost: 3000 }],
    settings: { ticketPrice: 100, dealType: 'percent', artistPct: 50 },
  });
  const s = t.stops[0];
  assert.equal(s.day, day);
  assert.equal(s.dateSource, 'ales de tine');
  assert.equal(s.tickets, 200);
  assert.equal(s.price, 100);
  assert.equal(s.cost.artistFee, Math.round(s.revenue * 0.5));
  assert.ok(s.breakEven! > 0);
});

test('stand-up tour uses the theatre stamp and no copyright fee', async () => {
  const t = await planTour(m, { performer: 'a:3', start, stops: [{ city: 'Iași' }, { city: 'Constanța' }] });
  assert.equal(t.kind, 'standup');
  const keys = t.stops[0].taxes.lines.map((l) => l.key);
  assert.ok(!keys.includes('ucmr'));
  assert.ok(weekday(t.stops[0].day) >= 5);
});
