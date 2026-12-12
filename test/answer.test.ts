import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMarket } from '../src/data/market.js';
import { planShow } from '../src/engine/plan.js';
import { answerText, inventedNumbers, numbersIn } from '../src/nl/answer.js';
import { addDays, todayRo } from '../src/engine/text.js';
import { syntheticRecords } from './fixtures.js';

test('numbers and the no-new-numbers check', () => {
  assert.deepEqual(numbersIn('3 orașe, 12,5% și 1.5 lei'), ['3', '12.5', '1.5']);
  assert.deepEqual(inventedNumbers('Brașov 90%, 450 locuri', 'Brașov: 90%, sală de 450'), []);
  assert.deepEqual(inventedNumbers('Brașov 90%', 'Brașov 95%, sold out sigur'), ['95']);
});

test('answer text is written from the plan only', () => {
  const m = buildMarket(syntheticRecords());
  const r = planShow(m, { performer: 'a:1', month: addDays(todayRo(), 75).slice(0, 7), nCities: 3 });
  const t = answerText(r);
  assert.ok(t.startsWith('**Banda Test, '));
  assert.ok(t.includes('**Orașe**') && t.includes('**Preț**') && t.includes('**Limitele datelor**'));
  assert.ok(t.includes('Brașov (scor '));
});
