import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildMarket } from '../src/data/market.js';
import { homeData, renderHome } from '../src/home.js';
import { syntheticRecords } from './fixtures.js';

const m = buildMarket(syntheticRecords());

test('front page data: every fixture county, counts add up, no event detail', () => {
  const d = homeData(m);
  assert.deepEqual(Object.keys(d.D).sort(), ['B', 'BV', 'CJ', 'CT', 'IS', 'SB', 'TM']);
  const sum = Object.values(d.D).reduce((a, c) => a + c.g.all[0], 0);
  assert.equal(sum, d.total);
  for (const c of Object.values(d.D)) {
    assert.ok(c.top.length <= 3);
    for (const [, pct] of c.top) assert.ok(pct >= 0 && pct <= 100);
    for (const days of Object.values(c.up)) assert.deepEqual(days, [...days].sort((a, b) => a - b));
  }
  const text = JSON.stringify(d);
  for (const s of m.shows.slice(0, 50)) assert.ok(!text.includes(s.title), 'no show titles on the front page');
});

test('front page: data block replaced, "<" escaped', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lira-home-'));
  const f = join(dir, 'home.html');
  writeFileSync(f, '<html><script type="application/json" id="lira-data">{}</script></html>');
  const d = { ...homeData(m), at: '</script><b>' };
  const out = renderHome(f, d);
  assert.ok(!out.includes('</script><b>'));
  assert.ok(out.includes('\\u003c/script>'));
  assert.equal(out.match(/<\/script>/g)?.length, 1);
});
