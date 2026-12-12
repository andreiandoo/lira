import assert from 'node:assert/strict';
import { test } from 'node:test';
import { estimateRoute, routeThrough, travelGapDays } from '../src/engine/routing.js';

const buc = { lat: 44.4268, lng: 26.1025 };
const cluj = { lat: 46.7712, lng: 23.6236 };
const ploiesti = { lat: 44.9416, lng: 26.0225 };

test('estimated legs: straight line x 1.35 at 75 km/h', () => {
  const r = estimateRoute([buc, cluj, buc]);
  assert.equal(r.legs.length, 2);
  assert.ok(r.legs[0].km > 400 && r.legs[0].km < 450, String(r.legs[0].km));
  assert.equal(r.legs[0].minutes, Math.round((r.legs[0].km / 75) * 60));
  assert.equal(r.source, 'estimat');
});

test('a long drive needs a travel day', () => {
  assert.equal(travelGapDays(buc, cluj), 2);
  assert.equal(travelGapDays(buc, ploiesti), 1);
  assert.equal(travelGapDays(null, cluj), 1);
});

test('no router configured: estimate, never throws', async () => {
  const r = await routeThrough([buc, ploiesti]);
  assert.equal(r.source, 'estimat');
  assert.equal((await routeThrough([buc])).legs.length, 0);
});
