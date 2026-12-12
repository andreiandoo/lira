import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildMarket } from '../src/data/market.js';
import { bestVenue, venueKey, venueOptions } from '../src/engine/venues.js';
import { syntheticRecords } from './fixtures.js';

const m = buildMarket(syntheticRecords());

test('duplicate hall names fold together', () => {
  assert.equal(venueKey('Art Rock Caffe'), venueKey('Art Rock Cafe'));
  assert.notEqual(venueKey('Sala Mare'), venueKey('Sala Mica'));
});

test('a regular hall of the right size wins', () => {
  const comps = m.shows.filter((s) => s.bucket === 'rock');
  const opts = venueOptions(m, 'concert', comps, 'cluj napoca', 400);
  assert.ok(opts.length >= 1);
  const best = bestVenue(opts)!;
  assert.equal(best.capacity, 450);
  assert.equal(best.fit, 'potrivită');
  assert.equal(bestVenue([]), null);
});
