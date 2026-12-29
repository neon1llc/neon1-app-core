// packages/tokens/test/line-check.test.js - What counts as a miss. The measuring itself runs in each product's browser checks.

import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMIT, lineRun, misses } from '../src/tools/line-check.mjs';

const row = (off, more = {}) => ({ words: 'menu', off, what: 'svg', path: 'li > svg', ...more });

test('a drawing past the limit is a miss once for its place, by its worst reading', () => {
  assert.deepEqual(misses([row(1), row(-2), row(LIMIT)]).map((m) => m.off), [-2]);
});

test('one that says why it is off is not a miss', () => assert.deepEqual(misses([row(5, { why: 'between two lines' })]), []));

test('a run that measured nothing fails', async () => assert.ok(await lineRun([[]], { least: 1 })));
