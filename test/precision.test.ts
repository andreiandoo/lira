import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ForecastReport, ReportCase } from '../src/data/report.js';
import { precision } from '../src/engine/precision.js';

// Invented test cases in the report's shape.
const cases: ReportCase[] = Array.from({ length: 60 }, (_, i) => {
  const actual = (i % 10) / 10 + 0.05;
  const estimate = i === 59 ? 0.1 : actual + (i % 3 === 0 ? 0.05 : -0.1);
  return { id: i + 1, title: `Concert Test ${i}`, url: null, day: `2026-0${1 + (i % 9)}-10`, city: 'Cluj-Napoca', venue: 'Sala Test', genre: i % 2 ? 'rock' : 'pop', capacity: 200 + i * 30, method: 'hartă locuri', actual, estimate, old: 0.5, group: i % 2 ? 'sala|artist' : 'sala-noua|artist-nou' };
});
const report: ForecastReport = {
  version: 'test',
  presale: {
    tested: { from: '2026-01-10', to: '2026-09-10', n: 60 },
    mae: { model_artist: { all: 24.3, last20: 22.1, bias: -2, in15: 40 }, naiv: { all: 29, last20: 29, bias: 0, in15: 30 }, lira_fara_zi: { all: 27.8, last20: 28, bias: 1, in15: 33 } },
    labels: {},
    shown: 'model_artist',
    by_source: { 'hartă locuri': { n: 60, lira: 30, model: 24 } },
    interval: null,
    typical_error: { all: 24.3 },
    cases,
  },
  prices: null,
  nowcast: [{ days: 7, mae: 12, stays: 15, pace: 14, test: 100 }],
};

test('headline, methods, band and examples from the report', () => {
  const p = precision(report, { rock: 'rock', pop: 'pop' });
  assert.equal(p.available, true);
  assert.equal(p.headline!.error, 24);
  assert.equal(p.methods[0].shown, true);
  assert.equal(p.methods.length, 3);
  assert.equal(p.points.length, 60);
  assert.ok(p.band!.inBand > 90);
  assert.ok(p.examples.some((e) => e.kind === 'ratat' && e.id === 60));
  assert.equal(new Set(p.examples.map((e) => e.id)).size, p.examples.length);
  assert.equal(p.byKnown.length, 2);
  assert.equal(p.byGenre.length, 2);
  assert.equal(p.nowcast[0].days, 7);
});

test('no report: nothing to show, no crash', () => {
  assert.equal(precision(null, {}).available, false);
  assert.equal(precision({ ...report, presale: { ...report.presale, cases: [] } }, {}).formula!.error, 27.8);
});
