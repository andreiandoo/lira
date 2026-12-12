import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allow } from '../src/limits.js';

test('per-IP limit opens again after an hour', () => {
  const t = 1_000_000_000;
  assert.ok(allow('x', 2, t));
  assert.ok(allow('x', 2, t + 1));
  assert.equal(allow('x', 2, t + 2), false);
  assert.ok(allow('y', 2, t + 2), 'other IPs are not affected');
  assert.ok(allow('x', 2, t + 3_600_001));
});
