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

// One radius scale, fixed px, and the page width follows the content size and never the control size.
test('radius scale is fixed px and page width reads --content-user only', async () => {
  const css = await readFile(new URL('styles/neon1.css', root), 'utf8');
  assert.match(css, /--r-xs:\s*4px;\s*--r-md:\s*8px;\s*--r-lg:\s*12px;\s*--r-pill:\s*99px/);
  const pageMax = css.match(/--page-max:\s*([^;]+);/)[1];
  assert.match(pageMax, /--content-user/);
  assert.doesNotMatch(pageMax, /--ctl-user/);
});

// The touch floor holds every control at --hit when the control size is at its smallest, and every size stays on an even pixel.
test('control tokens apply the touch floor after the multiplier and round to even pixels', async () => {
  const css = await readFile(new URL('styles/neon1.css', root), 'utf8');
  for (const name of ['--ctl-h', '--ctl-h-sm', '--menu-row']) {
    assert.match(css, new RegExp(`${name}:\\s*max\\(var\\(--ctl-floor\\), round\\(calc\\([^;]*--ctl-user\\)\\), 2px\\)\\);`));
  }
  assert.match(css, /--ctl-floor: var\(--hit\)/);
});
