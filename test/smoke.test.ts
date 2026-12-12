import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../src/config.js';

test('config has safe defaults without a .env', () => {
  assert.equal(typeof config.port, 'number');
  assert.equal(config.claudeModel.length > 0, true);
});
