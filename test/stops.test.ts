import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assignDates, busyDays, orderStops } from '../src/engine/stops.js';
import { weekday } from '../src/engine/text.js';

const G = {
  buc: { lat: 44.4268, lng: 26.1025 },
  ploiesti: { lat: 44.9416, lng: 26.0225 },
  brasov: { lat: 45.6427, lng: 25.5887 },
  cluj: { lat: 46.7712, lng: 23.6236 },
  timisoara: { lat: 45.7489, lng: 21.2087 },
};
const stop = (src: number, k: keyof typeof G, day?: string) => ({ src, cityKey: k, pt: G[k], day });

test('dated stops first, the rest by nearest neighbour from home', () => {
  const o = orderStops([stop(0, 'timisoara'), stop(1, 'ploiesti'), stop(2, 'cluj'), stop(3, 'brasov')], G.buc);
  assert.deepEqual(o.map((s) => s.cityKey), ['ploiesti', 'brasov', 'cluj', 'timisoara']);
  const d = orderStops([stop(0, 'ploiesti'), stop(1, 'cluj', '2027-05-07')], G.buc);
  assert.equal(d[0].cityKey, 'cluj');
});

test('free stops land on Friday or Saturday, skip busy days, long drives get a travel day', () => {
  const notes: string[] = [];
  const stops = [stop(0, 'ploiesti'), stop(1, 'timisoara')];
  const busy = (k: string) => (k === 'ploiesti' ? busyDays([{ cityKey: 'ploiesti', day: '2027-05-07' } as never], [], 'ploiesti', '2027-01-01') : new Set<string>());
  const d = assignDates(stops, { start: '2027-05-03', home: G.buc, minDaysBetween: 1, weekendsOnly: true, busy }, notes, (k) => k);
  for (const x of d) assert.ok([5, 6].includes(weekday(x.day)), x.day);
  assert.ok(d[0].day > '2027-05-09', 'Ploiești busy around 7 May: ' + d[0].day);
  assert.ok(d[1].day > d[0].day);
  const raw = assignDates(stops, { start: '2027-05-03', home: G.buc, minDaysBetween: 1, weekendsOnly: false, busy: () => new Set() }, notes, (k) => k);
  assert.deepEqual(raw.map((x) => x.day), ['2027-05-03', '2027-05-05']);
});
