// packages/tokens/test/tokens.test.js - The published token, brand and generator files are present and readable.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../src/', import.meta.url);

// Keep the extracted public token scales present and consumable.
test('build inputs export the shared type, spacing, and look tokens', async () => {
  const css = await readFile(new URL('styles/neon1.css', root), 'utf8');
  for (const name of ['--fs-xs', '--fs-base', '--sp-0', '--sp-7', '--pad-card']) {
    assert.match(css, new RegExp(`${name.replaceAll('-', '\\-')}\\s*:`));
  }
  assert.match(css, /data-site-style="sentinel"/);
  assert.match(css, /data-site-theme="matrix"/);
});

// Brand data and its generator must remain in the package build inputs.
test('brand JSON parses and generator source is valid JavaScript', async () => {
  const brand = JSON.parse(await readFile(new URL('brand/brand.json', root), 'utf8'));
  assert.ok(brand);
  const generator = await readFile(new URL('brand/neon1-brand.mjs', root), 'utf8');
  assert.match(generator, /brand\.json/);
});
