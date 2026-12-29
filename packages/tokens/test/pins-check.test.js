// packages/tokens/test/pins-check.test.js - A product that holds two versions of a shared package, or one that is out of date, is told so.

import test from 'node:test';
import assert from 'node:assert/strict';
import { behind, pinned } from '../src/tools/pins-check.mjs';

test('one package in two versions is found, and other packages and ranges are left alone', () => {
  const found = pinned([
    ['tokens/package.json', { devDependencies: { '@neon1llc/portal': '0.2.2' } }],
    ['apps/web/package.json', { dependencies: { '@neon1llc/portal': '0.3.5', react: '19.2.0', '@neon1llc/ui': '*' } }],
  ]);
  assert.deepEqual(found, { '@neon1llc/portal': { '0.2.2': ['tokens/package.json'], '0.3.5': ['apps/web/package.json'] } });
});

test('a pin is behind from the day the first newer version came out, and a side line never counts as newer', () => {
  const times = { created: '2026-12-01T00:00:00Z', '0.3.12': '2026-12-20T00:00:00Z', '0.3.13': '2026-12-21T00:00:00Z', '0.3.12-keep.8': '2026-12-28T00:00:00Z', '0.3.20': '2026-12-27T00:00:00Z' };
  const now = Date.parse('2026-12-29T12:00:00Z');
  assert.deepEqual(behind('0.3.12-keep.8', times, now), { newest: '0.3.20', days: 8 });
  assert.equal(behind('0.3.20', times, now), null);
});
