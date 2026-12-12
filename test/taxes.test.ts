import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_TAXES, incomeTaxes, normalizeTaxes, splitTicket, ucmrRate } from '../src/engine/taxes.js';

const line = (s: ReturnType<typeof splitTicket>, k: string) => s.lines.find((l) => l.key === k)?.perTicket;

test('worked example: 100 lei ticket, 100 tickets, 5% commission', () => {
  const s = splitTicket(100, 100, 5, DEFAULT_TAXES);
  assert.equal(line(s, 'stamps'), 4.76);
  assert.equal(line(s, 'commission'), 5);
  assert.equal(line(s, 'vat'), 16.53);
  assert.equal(s.ucmrPct, 7);
  assert.equal(line(s, 'ucmr'), 5.51);
  assert.equal(line(s, 'showTax'), 1.9);
  assert.equal(s.netPerTicket, 66.29);
  assert.equal(s.netTotal, 6629);
  const sum = s.lines.reduce((a, l) => a + l.perTicket, 0) + s.netPerTicket;
  assert.ok(Math.abs(sum - 100) <= 0.02, String(sum));
});

test('stamp, VAT and monument variants', () => {
  assert.equal(line(splitTicket(100, 1, 5, { ...DEFAULT_TAXES, musicStampPct: 2 }), 'stamps'), 1.96);
  const noVat = splitTicket(100, 100, 5, { ...DEFAULT_TAXES, vatPayer: false });
  assert.equal(line(noVat, 'vat'), undefined);
  assert.ok(noVat.netPerTicket > 66.29);
  const mon = splitTicket(100, 100, 5, DEFAULT_TAXES, true);
  assert.ok(line(mon, 'monument')! > 0);
  assert.ok(mon.netPerTicket < 66.29);
  assert.equal(normalizeTaxes({ stamps: false }).musicStampPct, 0);
});

test('UCMR-ADA steps', () => {
  assert.equal(ucmrRate('concert', 400_000), 7);
  assert.equal(ucmrRate('concert', 600_000), 6.5);
  assert.equal(ucmrRate('concert', 6_000_000), 5.5);
  assert.equal(ucmrRate('festival', 15_000_000), 3);
  const sp = splitTicket(100, 100, 5, { ...DEFAULT_TAXES, eventKind: 'spectacol' });
  assert.equal(line(sp, 'ucmr'), undefined);
  assert.match(sp.lines[0].label, /Timbru teatral/);
});

test('income taxes by regime', () => {
  const p = incomeTaxes(10_000, 50_000, DEFAULT_TAXES);
  assert.deepEqual([p.incomeTax, p.profitAfterTax, p.dividendTax, p.netToOwners], [1600, 8400, 1344, 7056]);
  const m = incomeTaxes(-2000, 50_000, { ...DEFAULT_TAXES, incomeRegime: 'micro' });
  assert.deepEqual([m.incomeTax, m.dividendTax, m.netToOwners], [500, 0, -2500]);
  assert.equal(incomeTaxes(10_000, 0, { ...DEFAULT_TAXES, incomeRegime: 'none', dividendTaxPct: 0 }).netToOwners, 10_000);
});
